package il.ivchunbayit.app;

import android.Manifest;
import android.app.Activity;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.speech.tts.TextToSpeech;
import java.util.Locale;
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
import android.provider.Settings;
import android.util.Base64;
import java.io.File;
import java.util.ArrayList;
import java.util.List;
import java.io.FileOutputStream;

public class MainActivity extends Activity {
    private WebView webView;
    private String sharedText = null;
    private String sharedSubject = null;
    private TextToSpeech tts = null;
    private boolean pageLoaded = false;
    private ValueCallback<Uri[]> fileCallback;
    private Uri captureUri = null;
    private boolean ttsReady = false;
    private final List<String> ttsQueue = new ArrayList<>();
    private static final int FILE_REQ = 1001;
    private static final int CAMERA_REQ = 1002;
    private PermissionRequest pendingPermission;

    public class Bridge {
        @JavascriptInterface
        public void vibrate(int ms) {
            try {
                Vibrator v = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
                if (v != null) v.vibrate(VibrationEffect.createOneShot(ms, VibrationEffect.DEFAULT_AMPLITUDE));
            } catch (Exception ignored) {}
        }
        @JavascriptInterface
        public void notify(String title, String body) {
            try {
                if (Build.VERSION.SDK_INT >= 33
                        && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                    requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, 1003);
                }
                NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
                if (nm == null) return;
                String channel = "timers";
                if (Build.VERSION.SDK_INT >= 26) {
                    nm.createNotificationChannel(new NotificationChannel(channel, "טיימרים", NotificationManager.IMPORTANCE_HIGH));
                }
                Notification n = new Notification.Builder(MainActivity.this, channel)
                        .setSmallIcon(android.R.drawable.ic_dialog_info)
                        .setContentTitle(title).setContentText(body)
                        .setAutoCancel(true).build();
                nm.notify((int) (System.currentTimeMillis() % 100000), n);
            } catch (Exception ignored) {}
        }
        @JavascriptInterface
        public String getClipboard() {
            try {
                ClipboardManager cm = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
                if (cm != null && cm.hasPrimaryClip()) {
                    ClipData cd = cm.getPrimaryClip();
                    if (cd != null && cd.getItemCount() > 0) {
                        CharSequence t = cd.getItemAt(0).coerceToText(MainActivity.this);
                        return t != null ? t.toString() : "";
                    }
                }
            } catch (Exception ignored) {}
            return "";
        }
        @JavascriptInterface
        public String getSharedText() {
            String t = sharedText; sharedText = null;
            return t != null ? t : "";
        }
        @JavascriptInterface
        public String getSharedSubject() {
            String t = sharedSubject; sharedSubject = null;
            return t != null ? t : "";
        }
        @JavascriptInterface
        public void speak(final String text) { speakInternal(text, true); }
        @JavascriptInterface
        public void speakQueue(final String text) { speakInternal(text, false); }
        @JavascriptInterface
        public void stopSpeak() {
            runOnUiThread(() -> {
                ttsQueue.clear();
                try { if (tts != null) tts.stop(); } catch (Exception ignored) {}
            });
        }
        private void speakInternal(final String text, final boolean flush) {
            runOnUiThread(() -> {
                try {
                    if (flush) ttsQueue.clear();
                    if (tts != null && ttsReady) {
                        tts.speak(text, flush ? TextToSpeech.QUEUE_FLUSH : TextToSpeech.QUEUE_ADD, null, "step");
                        return;
                    }
                    ttsQueue.add(text);
                    if (tts == null) {
                        tts = new TextToSpeech(MainActivity.this, status -> {
                            if (status == TextToSpeech.SUCCESS && tts != null) {
                                int lang = tts.setLanguage(new Locale("he", "IL"));
                                if (lang == TextToSpeech.LANG_MISSING_DATA
                                        || lang == TextToSpeech.LANG_NOT_SUPPORTED) {
                                    Toast.makeText(MainActivity.this,
                                            "אין קול עברית במכשיר — אפשר להתקין בהגדרות הטקסט לדיבור",
                                            Toast.LENGTH_LONG).show();
                                }
                                ttsReady = true;
                                boolean first = true;
                                for (String q : ttsQueue) {
                                    tts.speak(q, first ? TextToSpeech.QUEUE_FLUSH : TextToSpeech.QUEUE_ADD, null, "step");
                                    first = false;
                                }
                                ttsQueue.clear();
                            } else {
                                ttsQueue.clear();
                            }
                        });
                    }
                } catch (Exception ignored) {}
            });
        }

        private File apkFile(String name) {
            String safe = (name == null || name.isEmpty()) ? "update.apk" : name.replaceAll("[^A-Za-z0-9._-]", "_");
            if (!safe.endsWith(".apk")) safe += ".apk";
            File dir = new File(getCacheDir(), "updates");
            if (!dir.exists()) dir.mkdirs();
            return new File(dir, safe);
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
                    try { startActivity(new Intent(Settings.ACTION_SECURITY_SETTINGS)); } catch (Exception ignored) {}
                }
            });
        }
        @JavascriptInterface
        public String beginApk(String name) {
            try {
                File f = apkFile(name);
                FileOutputStream out = new FileOutputStream(f, false);
                out.close();
                return "ok";
            } catch (Exception e) { return "error:" + e.getMessage(); }
        }
        @JavascriptInterface
        public String appendApkChunk(String name, String base64Chunk) {
            try {
                byte[] bytes = Base64.decode(base64Chunk, Base64.DEFAULT);
                FileOutputStream out = new FileOutputStream(apkFile(name), true);
                out.write(bytes);
                out.close();
                return "ok";
            } catch (Exception e) { return "error:" + e.getMessage(); }
        }
        @JavascriptInterface
        public String saveApkBase64(String name, String base64) {
            String r = beginApk(name);
            if (!"ok".equals(r)) return r;
            return appendApkChunk(name, base64);
        }
        @JavascriptInterface
        public String installSavedApk(final String name) {
            try {
                File f = apkFile(name);
                if (!f.exists() || f.length() == 0) return "error:missing";
                final Uri uri = Uri.parse("content://il.ivchunbayit.app.apkprovider/updates/" + f.getName());
                runOnUiThread(() -> {
                    try {
                        Intent i = new Intent(Intent.ACTION_VIEW);
                        i.setDataAndType(uri, "application/vnd.android.package-archive");
                        i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                        startActivity(i);
                    } catch (Exception e) {
                        Toast.makeText(MainActivity.this, "לא ניתן לפתוח את ההתקנה", Toast.LENGTH_LONG).show();
                    }
                });
                return "ok";
            } catch (Exception e) { return "error:" + e.getMessage(); }
        }

        /** שתף APK: מעתיק את קובץ ההתקנה הנוכחי (sourceDir) ל-cache ומשתף
         *  דרך ה-provider עם הרשאת קריאה זמנית. בלי נתוני משתמש.
         *  בכשל — משתף את קישור העדכון הרשמי. */
        @JavascriptInterface
        public void shareApk() {
            new Thread(() -> {
                try {
                    String version = "";
                    try { version = getPackageManager().getPackageInfo(getPackageName(), 0).versionName; } catch (Exception ignored) {}
                    java.io.File src = new java.io.File(getApplicationInfo().sourceDir);
                    java.io.File dir = new java.io.File(getCacheDir(), "share");
                    if (!dir.exists()) dir.mkdirs();
                    String name = "ivchun-app" + (version == null || version.isEmpty() ? "" : "-" + version) + ".apk";
                    java.io.File dst = new java.io.File(dir, name);
                    java.io.File tmp = new java.io.File(dir, name + ".tmp");
                    try (java.io.InputStream in = new java.io.FileInputStream(src);
                         java.io.OutputStream out = new java.io.FileOutputStream(tmp)) {
                        byte[] buf = new byte[65536]; int n;
                        while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
                    }
                    if (tmp.length() != src.length() || tmp.length() == 0) throw new java.io.IOException("copy mismatch");
                    if (dst.exists()) dst.delete();
                    if (!tmp.renameTo(dst)) throw new java.io.IOException("rename failed");
                    final Uri uri = Uri.parse("content://il.ivchunbayit.app.apkprovider/share/" + dst.getName());
                    final String label = "אבחון־פרו" + (version == null || version.isEmpty() ? "" : " " + version);
                    runOnUiThread(() -> {
                        try {
                            Intent i = new Intent(Intent.ACTION_SEND);
                            i.setType("application/vnd.android.package-archive");
                            i.putExtra(Intent.EXTRA_STREAM, uri);
                            i.putExtra(Intent.EXTRA_SUBJECT, label);
                            i.putExtra(Intent.EXTRA_TEXT, label);
                            i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                            i.setClipData(android.content.ClipData.newUri(getContentResolver(), label, uri));
                            startActivity(Intent.createChooser(i, "שתף APK"));
                        } catch (Exception e) { shareApkFallback(); }
                    });
                } catch (Exception e) {
                    runOnUiThread(() -> shareApkFallback());
                }
            }).start();
        }
        private void shareApkFallback() {
            try {
                Intent i = new Intent(Intent.ACTION_SEND);
                i.setType("text/plain");
                i.putExtra(Intent.EXTRA_TEXT, "אבחון־פרו\nhttps://raw.githubusercontent.com/hillelitzkovitz-source/Hillel-Apps/main/ivchun/version.json");
                startActivity(Intent.createChooser(i, "שתף APK"));
            } catch (Exception ignored) {}
        }


        @JavascriptInterface
        public void shareText(final String title, final String text) {
            runOnUiThread(() -> {
                try {
                    Intent i = new Intent(Intent.ACTION_SEND);
                    i.setType("text/plain");
                    i.putExtra(Intent.EXTRA_SUBJECT, title);
                    i.putExtra(Intent.EXTRA_TEXT, text);
                    startActivity(Intent.createChooser(i, title));
                } catch (Exception ignored) {}
            });
        }
        @JavascriptInterface
        public void openUrl(final String url) {
            runOnUiThread(() -> {
                try {
                    Uri uri = Uri.parse(url);
                    String scheme = uri.getScheme();
                    if (!"https".equals(scheme) && !"http".equals(scheme)
                            && !"tel".equals(scheme) && !"mailto".equals(scheme)) return;
                    startActivity(new Intent(Intent.ACTION_VIEW, uri));
                } catch (Exception ignored) {}
            });
        }
        @JavascriptInterface
        public void printPage(final String jobName) {
            runOnUiThread(() -> {
                try {
                    android.print.PrintManager pm = (android.print.PrintManager)
                            getSystemService(Context.PRINT_SERVICE);
                    if (pm != null && webView != null) {
                        pm.print(jobName == null ? "ivchun-bayit" : jobName,
                                webView.createPrintDocumentAdapter(jobName), null);
                    }
                } catch (Exception ignored) {}
            });
        }
        @JavascriptInterface
        public String saveTextFile(String name, String mime, String base64) {
            try {
                String safe = (name == null || name.isEmpty()) ? "file.txt"
                        : name.replaceAll("[^A-Za-z0-9._-]", "_");
                byte[] bytes = Base64.decode(base64, Base64.DEFAULT);
                if (Build.VERSION.SDK_INT >= 29) {
                    android.content.ContentValues cv = new android.content.ContentValues();
                    cv.put(android.provider.MediaStore.Downloads.DISPLAY_NAME, safe);
                    cv.put(android.provider.MediaStore.Downloads.MIME_TYPE,
                            mime == null ? "text/plain" : mime);
                    cv.put(android.provider.MediaStore.Downloads.RELATIVE_PATH,
                            android.os.Environment.DIRECTORY_DOWNLOADS + "/IvchunBayit");
                    Uri uri = getContentResolver().insert(
                            android.provider.MediaStore.Downloads.EXTERNAL_CONTENT_URI, cv);
                    if (uri == null) return "error:insert";
                    java.io.OutputStream out = getContentResolver().openOutputStream(uri);
                    out.write(bytes); out.close();
                    return "ok:Downloads/IvchunBayit/" + safe;
                }
                File dir = new File(getExternalFilesDir(null), "downloads");
                if (!dir.exists()) dir.mkdirs();
                File f = new File(dir, safe);
                FileOutputStream out = new FileOutputStream(f);
                out.write(bytes); out.close();
                return "ok:" + f.getAbsolutePath();
            } catch (Exception e) { return "error:" + e.getMessage(); }
        }
        @JavascriptInterface
        public void keepAwake(boolean on) {
            runOnUiThread(() -> {
                if (on) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            });
        }
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        UpdateCheckJobService.schedule(this);
        maybeAskUpdateNotifications();
        requestWindowFeature(Window.FEATURE_NO_TITLE);
        webView = new WebView(this);
        webView.setBackgroundColor(0xFFF4F7F7);
        setContentView(webView);
        WebSettings s = webView.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setAllowFileAccess(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setLoadWithOverviewMode(true);
        s.setUseWideViewPort(true);
        s.setBuiltInZoomControls(false);
        s.setSupportZoom(false);
        webView.addJavascriptInterface(new Bridge(), "AndroidBridge");
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageFinished(WebView view, String url) {
                pageLoaded = true;
                deliverSharedText();
            }
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                if (url != null && (url.startsWith("http://") || url.startsWith("https://"))
                        && !url.contains("openfoodfacts.org")
                        && !url.contains("generativelanguage.googleapis.com")) {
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
                // No in-page camera/mic use: photo capture is delegated to the
                // camera app via ACTION_IMAGE_CAPTURE, which needs no permission.
                request.deny();
            }
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (fileCallback != null) fileCallback.onReceiveValue(null);
                fileCallback = callback;
                captureUri = null;
                try {
                    if (params.isCaptureEnabled()) {
                        File dir = new File(getCacheDir(), "captures");
                        if (!dir.exists()) dir.mkdirs();
                        File photo = new File(dir, "capture_" + System.currentTimeMillis() + ".jpg");
                        captureUri = Uri.parse("content://il.ivchunbayit.app.apkprovider/captures/" + photo.getName());
                        Intent cam = new Intent(android.provider.MediaStore.ACTION_IMAGE_CAPTURE);
                        cam.putExtra(android.provider.MediaStore.EXTRA_OUTPUT, captureUri);
                        cam.addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION
                                | Intent.FLAG_GRANT_READ_URI_PERMISSION);
                        cam.setClipData(ClipData.newRawUri("capture", captureUri));
                        startActivityForResult(cam, FILE_REQ);
                        return true;
                    }
                    Intent intent = new Intent(Intent.ACTION_GET_CONTENT);
                    intent.addCategory(Intent.CATEGORY_OPENABLE);
                    String[] types = params.getAcceptTypes();
                    List<String> mimes = new ArrayList<>();
                    if (types != null) for (String t : types) {
                        if (t == null || t.isEmpty()) continue;
                        if (t.contains("/")) mimes.add(t);
                        else if (t.equals(".pdf")) mimes.add("application/pdf");
                        else if (t.equals(".txt")) mimes.add("text/plain");
                        else if (t.equals(".json")) mimes.add("application/json");
                    }
                    if (mimes.size() == 1) intent.setType(mimes.get(0));
                    else if (mimes.size() > 1) {
                        intent.setType("*/*");
                        intent.putExtra(Intent.EXTRA_MIME_TYPES, mimes.toArray(new String[0]));
                    } else intent.setType("*/*");
                    if (params.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE)
                        intent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
                    startActivityForResult(Intent.createChooser(intent, "בחירה מהגלריה"), FILE_REQ);
                } catch (Exception e) {
                    fileCallback = null;
                    captureUri = null;
                    Toast.makeText(MainActivity.this, "לא נמצאה אפליקציה לבחירת תמונה", Toast.LENGTH_SHORT).show();
                    return false;
                }
                return true;
            }
        });
        captureShareIntent(getIntent());
        if (savedInstanceState != null) webView.restoreState(savedInstanceState);
        else webView.loadUrl("file:///android_asset/index.html");
    }

    private void captureShareIntent(Intent intent) {
        try {
            if (intent != null && Intent.ACTION_SEND.equals(intent.getAction())
                    && "text/plain".equals(intent.getType())) {
                sharedText = intent.getStringExtra(Intent.EXTRA_TEXT);
                sharedSubject = intent.getStringExtra(Intent.EXTRA_SUBJECT);
            }
        } catch (Exception ignored) {}
    }
    private void deliverSharedText() {
        if (webView != null && pageLoaded && sharedText != null && !sharedText.isEmpty()) {
            webView.evaluateJavascript(
                "if(window.onSharedText)window.onSharedText();", null);
        }
    }
    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        captureShareIntent(intent);
        deliverSharedText();
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(requestCode, permissions, results);
        if (requestCode == CAMERA_REQ && pendingPermission != null) {
            if (results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED)
                pendingPermission.grant(pendingPermission.getResources());
            else {
                pendingPermission.deny();
                Toast.makeText(this, "בלי מצלמה אפשר לבחור תמונה מהגלריה", Toast.LENGTH_LONG).show();
            }
            pendingPermission = null;
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == FILE_REQ && fileCallback != null) {
            Uri[] result = null;
            if (resultCode == RESULT_OK) {
                if (captureUri != null) {
                    result = new Uri[]{captureUri};
                } else if (data != null && data.getClipData() != null && data.getClipData().getItemCount() > 0) {
                    result = new Uri[data.getClipData().getItemCount()];
                    for (int i = 0; i < result.length; i++)
                        result[i] = data.getClipData().getItemAt(i).getUri();
                } else if (data != null && data.getData() != null) {
                    result = new Uri[]{data.getData()};
                }
            }
            fileCallback.onReceiveValue(result);
            fileCallback = null;
            captureUri = null;
        }
    }

    @Override
    public void onBackPressed() {
        // JS owns the in-app back stack: window.appBack() returns true when it
        // handled the press (modal/step back, client screen/tab -> home).
        // Only at the root (or on the PIN lock screen) does it return false
        // and the activity exits.
        if (webView == null || !pageLoaded) { super.onBackPressed(); return; }
        webView.evaluateJavascript("window.appBack&&appBack()",
                value -> { if (!"true".equals(value)) exitApp(); });
    }
    private void exitApp() { super.onBackPressed(); }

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
        if (tts != null) { try { tts.stop(); tts.shutdown(); } catch (Exception ignored) {} tts = null; }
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
