package il.mashechzer.app;

import android.app.Activity;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.print.PrintManager;
import android.provider.MediaStore;
import android.provider.Settings;
import android.util.Base64;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;
import java.io.File;
import java.io.FileOutputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;

/** Native shell: WebView + minimal bridge (share/call/copy, in-app APK update,
 *  backup/document files via a private content provider, printing).
 *  No camera/mic/notification permissions: photo picking uses the system
 *  picker/camera intents, which need no permission. */
public class MainActivity extends Activity {
    private WebView webView;
    private boolean pageLoaded = false;
    private boolean backInFlight = false;
    private ValueCallback<Uri[]> fileCallback;
    private Uri pendingCaptureUri;
    private File pendingCaptureFile;
    private static final int FILE_REQ = 1001;
    private static final String AUTHORITY = "il.mashechzer.app.apkprovider";

    private File dirFile(String dir, String name) {
        String safe = (name == null || name.isEmpty()) ? "file" : name.replaceAll("[^A-Za-z0-9._-]", "_");
        File d = new File(getCacheDir(), dir);
        if (!d.exists()) d.mkdirs();
        return new File(d, safe);
    }
    private Uri uriFor(String dir, File f) {
        return Uri.parse("content://" + AUTHORITY + "/" + dir + "/" + f.getName());
    }

    public class Bridge {
        /** One-tap share of the currently installed APK (no personal data). */
        @JavascriptInterface public void shareApk() {
            runOnUiThread(() -> {
                try {
                    String vn = "";
                    try { vn = getPackageManager().getPackageInfo(getPackageName(), 0).versionName; }
                    catch (Exception ignored) {}
                    File src = new File(getApplicationInfo().sourceDir);
                    File dir = new File(getCacheDir(), "shared_apk");
                    if (!dir.exists()) dir.mkdirs();
                    File dst = new File(dir, "MasChacham" + (vn == null || vn.isEmpty() ? "" : "-" + vn) + ".apk");
                    try (java.io.FileInputStream in = new java.io.FileInputStream(src);
                         java.io.FileOutputStream out = new java.io.FileOutputStream(dst)) {
                        byte[] buf = new byte[65536]; int n;
                        while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
                    }
                    if (!dst.exists() || dst.length() == 0) throw new Exception("empty apk copy");
                    Uri uri = Uri.parse("content://il.mashechzer.app.fileprovider/shared_apk/" + Uri.encode(dst.getName()));
                    Intent i = new Intent(Intent.ACTION_SEND);
                    i.setType("application/vnd.android.package-archive");
                    i.putExtra(Intent.EXTRA_STREAM, uri);
                    i.putExtra(Intent.EXTRA_SUBJECT, "מס־חכם");
                    i.putExtra(Intent.EXTRA_TEXT, "מס־חכם — להתקנה");
                    i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    i.setClipData(ClipData.newUri(getContentResolver(), "מס־חכם", uri));
                    startActivity(Intent.createChooser(i, "שתף את האפליקציה"));
                } catch (Exception e) {
                    try {
                        Intent i = new Intent(Intent.ACTION_SEND);
                        i.setType("text/plain");
                        i.putExtra(Intent.EXTRA_SUBJECT, "מס־חכם");
                        i.putExtra(Intent.EXTRA_TEXT, "מס־חכם — קישור עדכון רשמי: https://raw.githubusercontent.com/hillelitzkovitz-source/Hillel-Apps/main/tax/version.json");
                        startActivity(Intent.createChooser(i, "שתף את האפליקציה"));
                    } catch (Exception ignored) {}
                }
            });
        }

        @JavascriptInterface
        public void vibrate(int ms) {
            try {
                Vibrator v = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
                if (v != null) v.vibrate(VibrationEffect.createOneShot(
                        Math.max(1, Math.min(ms, 500)), VibrationEffect.DEFAULT_AMPLITUDE));
            } catch (Exception ignored) {}
        }
        @JavascriptInterface
        public void openUrl(final String url) {
            runOnUiThread(() -> {
                try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url))); }
                catch (Exception e) { Toast.makeText(MainActivity.this, "לא ניתן לפתוח את הקישור", Toast.LENGTH_SHORT).show(); }
            });
        }
        @JavascriptInterface
        public void shareText(final String text) {
            runOnUiThread(() -> {
                try {
                    Intent i = new Intent(Intent.ACTION_SEND);
                    i.setType("text/plain");
                    i.putExtra(Intent.EXTRA_TEXT, text);
                    startActivity(Intent.createChooser(i, "שיתוף"));
                } catch (Exception ignored) {}
            });
        }
        @JavascriptInterface
        public void copyText(final String text) {
            runOnUiThread(() -> {
                try {
                    ClipboardManager cm = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
                    if (cm != null) cm.setPrimaryClip(ClipData.newPlainText("mashechzer", text));
                    Toast.makeText(MainActivity.this, "הועתק", Toast.LENGTH_SHORT).show();
                } catch (Exception ignored) {}
            });
        }
        @JavascriptInterface
        public void printPage(final String title) {
            runOnUiThread(() -> {
                try {
                    PrintManager pm = (PrintManager) getSystemService(Context.PRINT_SERVICE);
                    if (pm != null && webView != null)
                        pm.print(title == null ? "מסמך" : title,
                                webView.createPrintDocumentAdapter(title == null ? "מסמך" : title), null);
                } catch (Exception e) {
                    Toast.makeText(MainActivity.this, "ההדפסה נכשלה", Toast.LENGTH_SHORT).show();
                }
            });
        }
        /* ---- generic files in cache/shared (backups, documents) ---- */
        @JavascriptInterface
        public String beginFile(String name) {
            try { new FileOutputStream(dirFile("shared", name), false).close(); return "ok"; }
            catch (Exception e) { return "error:" + e.getMessage(); }
        }
        @JavascriptInterface
        public String appendFileChunk(String name, String base64Chunk) {
            try {
                FileOutputStream out = new FileOutputStream(dirFile("shared", name), true);
                out.write(Base64.decode(base64Chunk, Base64.DEFAULT));
                out.close(); return "ok";
            } catch (Exception e) { return "error:" + e.getMessage(); }
        }
        @JavascriptInterface
        public String openSavedFile(final String name, final String mime) {
            final File f = dirFile("shared", name);
            if (!f.exists() || f.length() == 0) return "error:missing";
            runOnUiThread(() -> {
                try {
                    Intent i = new Intent(Intent.ACTION_VIEW);
                    i.setDataAndType(uriFor("shared", f),
                            mime == null || mime.isEmpty() ? "*/*" : mime);
                    i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                    startActivity(i);
                } catch (Exception e) {
                    Toast.makeText(MainActivity.this, "לא נמצאה אפליקציה לפתיחת הקובץ", Toast.LENGTH_LONG).show();
                }
            });
            return "ok";
        }
        @JavascriptInterface
        public String shareSavedFile(final String name, final String mime) {
            final File f = dirFile("shared", name);
            if (!f.exists()) return "error:missing";
            runOnUiThread(() -> {
                try {
                    Intent i = new Intent(Intent.ACTION_SEND);
                    i.setType(mime == null || mime.isEmpty() ? "*/*" : mime);
                    i.putExtra(Intent.EXTRA_STREAM, uriFor("shared", f));
                    i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    startActivity(Intent.createChooser(i, "שמירה / שיתוף קובץ"));
                } catch (Exception ignored) {}
            });
            return "ok";
        }
        /** Blob downloads do nothing in a WebView; route backups to the share sheet. */
        @JavascriptInterface
        public String downloadText(String name, String content, String mime) {
            try {
                File f = dirFile("shared", name);
                FileOutputStream out = new FileOutputStream(f, false);
                out.write((content == null ? "" : content).getBytes(StandardCharsets.UTF_8));
                out.close();
                return shareSavedFile(f.getName(), mime);
            } catch (Exception e) { return "error:" + e.getMessage(); }
        }
        /* ---- in-app APK update (cache/updates) ---- */
        private File apkFile(String name) {
            String safe = (name == null || name.isEmpty()) ? "update.apk"
                    : name.replaceAll("[^A-Za-z0-9._-]", "_");
            if (!safe.endsWith(".apk")) safe += ".apk";
            return dirFile("updates", safe);
        }
        @JavascriptInterface
        public boolean canInstallApks() {
            try {
                if (Build.VERSION.SDK_INT >= 26) return getPackageManager().canRequestPackageInstalls();
            } catch (Exception ignored) {}
            return true;
        }
        @JavascriptInterface
        public void openInstallSettings() {
            runOnUiThread(() -> {
                try {
                    Intent i = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                            Uri.parse("package:" + getPackageName()));
                    i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    startActivity(i);
                } catch (Exception e) {
                    try { startActivity(new Intent(Settings.ACTION_SECURITY_SETTINGS)); }
                    catch (Exception ignored) {}
                }
            });
        }
        @JavascriptInterface
        public String beginApk(String name) {
            try { new FileOutputStream(apkFile(name), false).close(); return "ok"; }
            catch (Exception e) { return "error:" + e.getMessage(); }
        }
        @JavascriptInterface
        public String appendApkChunk(String name, String base64Chunk) {
            try {
                FileOutputStream out = new FileOutputStream(apkFile(name), true);
                out.write(Base64.decode(base64Chunk, Base64.DEFAULT));
                out.close(); return "ok";
            } catch (Exception e) { return "error:" + e.getMessage(); }
        }
        @JavascriptInterface
        public String installSavedApk(final String name) {
            final File f = apkFile(name);
            if (!f.exists() || f.length() == 0) return "error:missing";
            runOnUiThread(() -> {
                try {
                    Intent i = new Intent(Intent.ACTION_VIEW);
                    i.setDataAndType(uriFor("updates", f), "application/vnd.android.package-archive");
                    i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                    startActivity(i);
                } catch (Exception e) {
                    Toast.makeText(MainActivity.this, "לא ניתן לפתוח את ההתקנה", Toast.LENGTH_LONG).show();
                }
            });
            return "ok";
        }
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        UpdateCheckJobService.schedule(this);
        maybeAskUpdateNotifications();
        requestWindowFeature(Window.FEATURE_NO_TITLE);
        // Client data on screen: block screenshots / recents thumbnails.
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        webView = new WebView(this);
        webView.setBackgroundColor(0xFF0D0A07);
        setContentView(webView);
        WebSettings s = webView.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setAllowFileAccess(true);
        s.setAllowFileAccessFromFileURLs(false);
        s.setAllowUniversalAccessFromFileURLs(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        s.setMediaPlaybackRequiresUserGesture(true);
        s.setLoadWithOverviewMode(true);
        s.setUseWideViewPort(true);
        s.setBuiltInZoomControls(false);
        s.setSupportZoom(false);
        webView.addJavascriptInterface(new Bridge(), "AndroidBridge");
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageFinished(WebView view, String url) { pageLoaded = true; }
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                if (url != null && (url.startsWith("http://") || url.startsWith("https://")
                        || url.startsWith("tel:") || url.startsWith("waze://")
                        || url.startsWith("geo:") || url.startsWith("mailto:"))) {
                    try {
                        startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
                        return true;
                    } catch (Exception ignored) { return false; }
                }
                return false;
            }
        });
        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onPermissionRequest(final PermissionRequest request) {
                request.deny(); /* no camera/mic use inside the WebView */
            }
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback,
                                             FileChooserParams params) {
                if (fileCallback != null) fileCallback.onReceiveValue(null);
                fileCallback = callback;
                List<String> mimes = new ArrayList<>();
                boolean wantsImage = false;
                String[] types = params.getAcceptTypes();
                if (types != null) for (String t : types) {
                    if (t == null) continue;
                    for (String part : t.split(",")) {
                        part = part.trim();
                        if (part.contains("/")) {
                            mimes.add(part);
                            if (part.startsWith("image/")) wantsImage = true;
                        }
                    }
                }
                Intent pick = new Intent(Intent.ACTION_GET_CONTENT);
                pick.addCategory(Intent.CATEGORY_OPENABLE);
                if (mimes.size() == 1) pick.setType(mimes.get(0));
                else if (mimes.size() > 1) {
                    pick.setType("*/*");
                    pick.putExtra(Intent.EXTRA_MIME_TYPES, mimes.toArray(new String[0]));
                } else pick.setType("*/*");
                Intent chooser = Intent.createChooser(pick, "בחירת קובץ");
                if (wantsImage) {
                    try {
                        pendingCaptureFile = dirFile("shared",
                                "capture-" + System.currentTimeMillis() + ".jpg");
                        pendingCaptureUri = uriFor("shared", pendingCaptureFile);
                        Intent cam = new Intent(MediaStore.ACTION_IMAGE_CAPTURE);
                        cam.putExtra(MediaStore.EXTRA_OUTPUT, pendingCaptureUri);
                        cam.addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION
                                | Intent.FLAG_GRANT_READ_URI_PERMISSION);
                        cam.setClipData(ClipData.newRawUri("capture", pendingCaptureUri));
                        chooser.putExtra(Intent.EXTRA_INITIAL_INTENTS, new Intent[]{cam});
                    } catch (Exception ignored) {
                        pendingCaptureFile = null; pendingCaptureUri = null;
                    }
                }
                try {
                    startActivityForResult(chooser, FILE_REQ);
                } catch (Exception e) {
                    fileCallback = null;
                    Toast.makeText(MainActivity.this, "לא נמצאה אפליקציה לבחירת קובץ",
                            Toast.LENGTH_SHORT).show();
                    return false;
                }
                return true;
            }
        });
        if (savedInstanceState != null) webView.restoreState(savedInstanceState);
        else webView.loadUrl("file:///android_asset/index.html");
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == FILE_REQ && fileCallback != null) {
            Uri[] result = null;
            if (resultCode == RESULT_OK && data != null && data.getData() != null)
                result = new Uri[]{data.getData()};
            else if (resultCode == RESULT_OK && pendingCaptureFile != null
                    && pendingCaptureFile.exists() && pendingCaptureFile.length() > 0)
                result = new Uri[]{pendingCaptureUri};
            fileCallback.onReceiveValue(result);
            fileCallback = null;
            pendingCaptureFile = null; pendingCaptureUri = null;
        }
    }

    @Override
    public void onBackPressed() {
        // JS owns the in-app back stack: window.appBack() returns true when it
        // handled the press; only at the root (false) does the app exit.
        if (webView == null || !pageLoaded) { super.onBackPressed(); return; }
        if (backInFlight) return;
        backInFlight = true;
        webView.evaluateJavascript("window.appBack&&appBack()", value -> {
            backInFlight = false;
            if (!"true".equals(value)) MainActivity.super.onBackPressed();
        });
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (webView != null && pageLoaded)
            webView.evaluateJavascript("window.__onAppResume&&window.__onAppResume()", null);
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        if (webView != null) webView.saveState(outState);
    }

    @Override
    protected void onDestroy() {
        if (webView != null) { webView.destroy(); webView = null; }
        super.onDestroy();
    }

    // Gentle one-time Hebrew explanation before the Android 13+ notification permission.
    private void maybeAskUpdateNotifications() {
        try {
            if (android.os.Build.VERSION.SDK_INT < 33) return;
            if (checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS)
                    == android.content.pm.PackageManager.PERMISSION_GRANTED) return;
            android.content.SharedPreferences p = getSharedPreferences("update_notify", MODE_PRIVATE);
            if (p.getBoolean("asked", false)) return;
            p.edit().putBoolean("asked", true).apply();
            new android.app.AlertDialog.Builder(this)
                .setTitle("להודיע כשיש עדכון?")
                .setMessage("האפליקציה יכולה לבדוק פעם בכמה שעות, בלי לזלול סוללה, ולהציג התראה בשורת המשימות כשיצא עדכון חדש. אפשר לכבות בכל זמן בהגדרות ההתראות של האפליקציה.")
                .setPositiveButton("אפשר התראות", (d, w) -> requestPermissions(
                    new String[]{android.Manifest.permission.POST_NOTIFICATIONS}, 9911))
                .setNegativeButton("לא עכשיו", null)
                .show();
        } catch (Exception ignored) {}
    }
}
