package il.nutripulse.app;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.SharedPreferences;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.MediaStore;
import android.provider.Settings;
import android.content.ContentValues;
import android.os.Environment;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import java.io.File;
import java.io.FileOutputStream;
import android.view.View;
import android.view.Window;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

public class MainActivity extends Activity {
    private WebView webView;
    private ValueCallback<Uri[]> fileCallback;
    private static final int FILE_REQ = 1001;
    private static final int CAMERA_REQ = 1002;
    private static final int CAMERA_SCAN_REQ = 1003;
    private static final int SCAN_REQ = 1004;
    private static final String PREFS = "nutripulse";
    private static final String PREF_CAMERA_ASKED = "camera_permission_asked";
    private PermissionRequest pendingPermission;
    private Uri pendingPhotoUri;
    private SyncBridge syncBridge;

    public interface JsCallback {
        void call(String fn, String arg);
        void callJson(String fn, String json);
    }

    private JsCallback jsCallback() {
        return new JsCallback() {
            @Override public void call(String fn, String arg) {
                String a = arg == null ? "" : arg.replace("\\", "\\\\").replace("'", "\\'")
                        .replace("\n", " ");
                runOnUiThread(() -> {
                    if (webView != null) webView.evaluateJavascript(
                            "window." + fn + "&&window." + fn + "('" + a + "')", null);
                });
            }
            @Override public void callJson(String fn, String json) {
                runOnUiThread(() -> {
                    if (webView != null) webView.evaluateJavascript(
                            "window." + fn + "&&window." + fn + "(" + json + ")", null);
                });
            }
        };
    }

    public class Bridge {
        /** Real installed version from PackageManager, for diagnostics. */
        @JavascriptInterface
        public String getAppVersion() {
            try {
                android.content.pm.PackageInfo pi =
                        getPackageManager().getPackageInfo(getPackageName(), 0);
                long code = android.os.Build.VERSION.SDK_INT >= 28
                        ? pi.getLongVersionCode() : pi.versionCode;
                return pi.versionName + " (" + code + ")";
            } catch (Exception e) {
                return "";
            }
        }

        /** Share this app's current installation file (no personal data). */
        @JavascriptInterface
        public boolean shareApk() {
            new Thread(() -> {
                try {
                    String version = "";
                    try {
                        version = getPackageManager()
                                .getPackageInfo(getPackageName(), 0).versionName;
                    } catch (Exception ignored) {}
                    java.io.File src = new java.io.File(getApplicationInfo().sourceDir);
                    java.io.File dir = new java.io.File(getCacheDir(), "shared");
                    if (!dir.exists()) dir.mkdirs();
                    String name = "Pulse" + (version == null || version.isEmpty()
                            ? "" : "-" + version) + ".apk";
                    java.io.File dst = new java.io.File(dir, name);
                    try (java.io.FileInputStream in = new java.io.FileInputStream(src);
                         java.io.FileOutputStream out = new java.io.FileOutputStream(dst)) {
                        byte[] buf = new byte[65536];
                        int n;
                        while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
                    }
                    Uri uri = Uri.parse("content://il.nutripulse.app.shareprovider/shared/" + name);
                    runOnUiThread(() -> {
                        try {
                            Intent i = new Intent(Intent.ACTION_SEND);
                            i.setType("application/vnd.android.package-archive");
                            i.putExtra(Intent.EXTRA_STREAM, uri);
                            i.putExtra(Intent.EXTRA_SUBJECT, "תזונה חכמה");
                            i.putExtra(Intent.EXTRA_TEXT,
                                    "תזונה חכמה — קובץ התקנה. פתחו והתקינו.");
                            i.setClipData(android.content.ClipData.newRawUri("תזונה חכמה", uri));
                            i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                            startActivity(Intent.createChooser(i, "שתף את האפליקציה"));
                        } catch (Exception e) {
                            shareApkFallback();
                        }
                    });
                } catch (Exception e) {
                    runOnUiThread(this::shareApkFallback);
                }
            }).start();
            return true;
        }

        private void shareApkFallback() {
            try {
                Intent i = new Intent(Intent.ACTION_SEND);
                i.setType("text/plain");
                i.putExtra(Intent.EXTRA_SUBJECT, "תזונה חכמה");
                i.putExtra(Intent.EXTRA_TEXT, "תזונה חכמה — קישור עדכון רשמי: https://raw.githubusercontent.com/hillelitzkovitz-source/Hillel-Apps/main/nutrition/version.json");
                startActivity(Intent.createChooser(i, "שתף את האפליקציה"));
            } catch (Exception e) {
                Toast.makeText(MainActivity.this, "השיתוף נכשל", Toast.LENGTH_SHORT).show();
            }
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
                FileOutputStream out = new FileOutputStream(apkFile(name), false);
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
                final Uri uri = Uri.parse("content://il.nutripulse.app.apkprovider/" + f.getName());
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
        /** Native barcode scanner (ZXing). Returns a status string for JS:
         *  "launched" | "permission" (rationale/request shown) | "error". */
        @JavascriptInterface
        public String scanBarcode() {
            final String[] status = {"launched"};
            runOnUiThread(() -> {
                if (checkSelfPermission(Manifest.permission.CAMERA)
                        == PackageManager.PERMISSION_GRANTED) {
                    launchScanner();
                } else {
                    status[0] = "permission";
                    requestCameraForScan();
                }
            });
            // Permission state is known synchronously; report it accurately.
            if (checkSelfPermission(Manifest.permission.CAMERA)
                    != PackageManager.PERMISSION_GRANTED) {
                return "permission";
            }
            return status[0];
        }
        @JavascriptInterface
        public boolean hasCameraPermission() {
            return checkSelfPermission(Manifest.permission.CAMERA)
                    == PackageManager.PERMISSION_GRANTED;
        }
        @JavascriptInterface
        public void openAppSettings() {
            runOnUiThread(() -> {
                try {
                    Intent i = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                            Uri.parse("package:" + getPackageName()));
                    i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    startActivity(i);
                } catch (Exception ignored) {}
            });
        }
        /** USDA key: user-entered only, private storage excluded from
         *  Android backup (res/xml/backup_rules.xml), never exported. */
        @JavascriptInterface
        public String getUsdaKey() {
            return getSharedPreferences("secrets", MODE_PRIVATE)
                    .getString("usda_key", "");
        }
        @JavascriptInterface
        public void setUsdaKey(String key) {
            getSharedPreferences("secrets", MODE_PRIVATE).edit()
                    .putString("usda_key", key == null ? "" : key.trim()).apply();
        }
        /** Save a text file (backup JSON / CSV) to Downloads. Blob-URL
         *  downloads do nothing in a WebView, so JS routes through here.
         *  Returns "ok" (saved), "shared" (chooser shown, pre-API 29),
         *  or "error". */
        @JavascriptInterface
        public String saveTextFile(String name, String mime, String text) {
            String safe = safeFileName(name);
            try {
                if (Build.VERSION.SDK_INT >= 29) {
                    ContentValues cv = new ContentValues();
                    cv.put(MediaStore.Downloads.DISPLAY_NAME, safe);
                    cv.put(MediaStore.Downloads.MIME_TYPE,
                            mime == null ? "application/octet-stream" : mime);
                    cv.put(MediaStore.Downloads.RELATIVE_PATH,
                            Environment.DIRECTORY_DOWNLOADS);
                    Uri uri = getContentResolver().insert(
                            MediaStore.Downloads.EXTERNAL_CONTENT_URI, cv);
                    if (uri == null) return "error";
                    try (java.io.OutputStream out =
                                 getContentResolver().openOutputStream(uri)) {
                        out.write(text.getBytes("UTF-8"));
                    }
                    return "ok";
                }
                return shareTextFile(name, mime, text).equals("ok") ? "shared" : "error";
            } catch (Exception e) { return "error"; }
        }
        @JavascriptInterface
        public String shareTextFile(String name, String mime, String text) {
            try {
                String safe = safeFileName(name);
                File dir = new File(getCacheDir(), "shared");
                if (!dir.exists()) dir.mkdirs();
                File f = new File(dir, safe);
                try (FileOutputStream out = new FileOutputStream(f)) {
                    out.write(text.getBytes("UTF-8"));
                }
                Uri uri = Uri.parse("content://il.nutripulse.app.apkprovider/shared/" + safe);
                runOnUiThread(() -> {
                    Intent i = new Intent(Intent.ACTION_SEND);
                    i.setType(mime == null ? "application/octet-stream" : mime);
                    i.putExtra(Intent.EXTRA_STREAM, uri);
                    i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    try {
                        startActivity(Intent.createChooser(i, "שיתוף קובץ"));
                    } catch (Exception e) {
                        Toast.makeText(MainActivity.this, "לא נמצאה אפליקציה לשיתוף",
                                Toast.LENGTH_SHORT).show();
                    }
                });
                return "ok";
            } catch (Exception e) { return "error"; }
        }
        private String safeFileName(String name) {
            String safe = (name == null || name.isEmpty()) ? "file.txt"
                    : name.replaceAll("[^A-Za-z0-9._-]", "_");
            if (safe.startsWith(".")) safe = "file" + safe;
            return safe;
        }
        /** Decode a barcode from a base64 image natively (ZXing).
         *  Returns the code, "" if none found, or "error:<msg>". */
        @JavascriptInterface
        public String decodeBarcodeImage(String base64) {
            return BarcodeDecoderUtil.decodeBase64Image(base64);
        }
    }

    private void launchScanner() {
        try {
            startActivityForResult(
                    new Intent(this, BarcodeScannerActivity.class), SCAN_REQ);
        } catch (Exception e) {
            jsCallback().call("onNativeBarcodeError", "unsupported");
        }
    }

    /** Hebrew rationale before the first camera request; graceful
     *  settings path when permanently denied (common on Xiaomi). */
    private void requestCameraForScan() {
        SharedPreferences prefs = getSharedPreferences(PREFS, MODE_PRIVATE);
        boolean askedBefore = prefs.getBoolean(PREF_CAMERA_ASKED, false);
        boolean canAskAgain = !askedBefore
                || shouldShowRequestPermissionRationale(Manifest.permission.CAMERA);
        if (!canAskAgain) {
            new AlertDialog.Builder(this)
                    .setTitle("הרשאת מצלמה חסומה")
                    .setMessage("המצלמה חסומה לתזונה חכמה בהגדרות המכשיר, ולכן אי אפשר לסרוק ברקוד. "
                            + "אפשר לאשר מצלמה בהגדרות האפליקציה (הרשאות ← מצלמה), "
                            + "או להזין את הברקוד ידנית / לבחור תמונה מהגלריה.")
                    .setPositiveButton("פתיחת הגדרות", (d, w) -> {
                        try {
                            Intent i = new Intent(
                                    Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                                    Uri.parse("package:" + getPackageName()));
                            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                            startActivity(i);
                        } catch (Exception ignored) {}
                    })
                    .setNegativeButton("הזנה ידנית", null)
                    .show();
            jsCallback().call("onNativeBarcodeError", "permission");
            return;
        }
        new AlertDialog.Builder(this)
                .setTitle("📷 סריקת ברקוד")
                .setMessage("כדי לסרוק את הברקוד של המוצר, תזונה חכמה צריכה גישה למצלמה. "
                        + "המצלמה משמשת רק לסריקה במכשיר — שום תמונה לא נשמרת ולא נשלחת לשום מקום. "
                        + "במסך הבא אשרו ״אפשר״. בלי הרשאה אפשר תמיד להזין ברקוד ידנית.")
                .setPositiveButton("המשך", (d, w) -> {
                    prefs.edit().putBoolean(PREF_CAMERA_ASKED, true).apply();
                    requestPermissions(
                            new String[]{Manifest.permission.CAMERA}, CAMERA_SCAN_REQ);
                })
                .setNegativeButton("לא עכשיו", (d, w) ->
                        jsCallback().call("onNativeBarcodeError", "permission"))
                .show();
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        UpdateCheckJobService.schedule(this);
        maybeAskUpdateNotifications();
        requestWindowFeature(Window.FEATURE_NO_TITLE);

        webView = new WebView(this);
        webView.setBackgroundColor(0xFF070B16);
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
        // Respect the system font-size accessibility setting.
        float fontScale = getResources().getConfiguration().fontScale;
        s.setTextZoom(Math.max(85, Math.min(160, Math.round(100 * fontScale))));

        webView.addJavascriptInterface(new Bridge(), "AndroidBridge");
        syncBridge = new SyncBridge(this, jsCallback());
        webView.addJavascriptInterface(syncBridge, "SyncBridge");
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                if (url != null && url.startsWith("file:///android_asset/")) {
                    return false; // the bundled app itself
                }
                if (url != null && (url.startsWith("http://")
                        || url.startsWith("https://"))) {
                    try {
                        startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
                    } catch (Exception ignored) {}
                }
                // Any other scheme (file:, javascript:, intent:, ...) is
                // blocked: remote content must never run with our bridges.
                return true;
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onPermissionRequest(final PermissionRequest request) {
                // Barcode scanning is native (ZXing); the web layer never
                // needs camera/mic. Deny everything instead of granting
                // whatever a page asks for.
                request.deny();
            }

            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback,
                                             FileChooserParams params) {
                if (fileCallback != null) fileCallback.onReceiveValue(null);
                fileCallback = callback;
                // <input capture> (meal/product photo): open the camera,
                // writing to a cache file served by ApkProvider.
                if (params.isCaptureEnabled()) {
                    try {
                        File dir = new File(getCacheDir(), "photos");
                        if (!dir.exists()) dir.mkdirs();
                        String name = "photo-" + System.currentTimeMillis() + ".jpg";
                        File photo = new File(dir, name);
                        pendingPhotoUri = Uri.parse(
                                "content://il.nutripulse.app.apkprovider/photos/" + name);
                        Intent cam = new Intent(MediaStore.ACTION_IMAGE_CAPTURE);
                        cam.putExtra(MediaStore.EXTRA_OUTPUT, pendingPhotoUri);
                        cam.addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION
                                | Intent.FLAG_GRANT_READ_URI_PERMISSION);
                        startActivityForResult(cam, FILE_REQ);
                        return true;
                    } catch (Exception e) {
                        pendingPhotoUri = null; // fall through to the picker
                    }
                }
                Intent intent = new Intent(Intent.ACTION_GET_CONTENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                // accept=".json,application/json" arrives as [".json", ...]:
                // extensions are not MIME types and an invalid type makes
                // the picker show nothing, so map/filter them.
                java.util.List<String> mimes = new java.util.ArrayList<>();
                String[] types = params.getAcceptTypes();
                if (types != null) {
                    for (String t : types) {
                        if (t == null) continue;
                        t = t.trim().toLowerCase();
                        if (t.equals(".json")) mimes.add("application/json");
                        else if (t.equals(".csv")) mimes.add("text/csv");
                        else if (t.contains("/")) mimes.add(t);
                    }
                }
                if (mimes.size() == 1) {
                    intent.setType(mimes.get(0));
                } else if (mimes.size() > 1) {
                    intent.setType("*/*");
                    intent.putExtra(Intent.EXTRA_MIME_TYPES,
                            mimes.toArray(new String[0]));
                } else {
                    intent.setType("*/*");
                }
                try {
                    startActivityForResult(Intent.createChooser(intent, "בחירת קובץ"), FILE_REQ);
                } catch (Exception e) {
                    fileCallback = null;
                    Toast.makeText(MainActivity.this, "לא נמצאה אפליקציה לבחירת קובץ",
                            Toast.LENGTH_SHORT).show();
                    return false;
                }
                return true;
            }
        });

        if (savedInstanceState == null
                || webView.restoreState(savedInstanceState) == null) {
            webView.loadUrl("file:///android_asset/index.html");
        }
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(requestCode, permissions, results);
        if (syncBridge != null) {
            boolean granted = results.length > 0;
            for (int r : results) {
                if (r != PackageManager.PERMISSION_GRANTED) granted = false;
            }
            syncBridge.onPermissionResult(requestCode, granted);
        }
        if (requestCode == CAMERA_SCAN_REQ) {
            if (results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED) {
                launchScanner();
            } else {
                // Denied (possibly permanently on Xiaomi): Hebrew dialog
                // with settings path + JS error state, manual entry stays.
                requestCameraForScan();
            }
        }
        if (requestCode == CAMERA_REQ && pendingPermission != null) {
            if (results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED) {
                pendingPermission.grant(pendingPermission.getResources());
            } else {
                pendingPermission.deny();
                Toast.makeText(this, "בלי הרשאת מצלמה אפשר להזין ברקוד ידנית",
                        Toast.LENGTH_LONG).show();
            }
            pendingPermission = null;
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == SCAN_REQ) {
            if (resultCode == RESULT_OK && data != null
                    && data.getStringExtra(BarcodeScannerActivity.EXTRA_CODE) != null) {
                jsCallback().call("onNativeBarcode",
                        data.getStringExtra(BarcodeScannerActivity.EXTRA_CODE));
            } else {
                String err = data == null ? "cancelled"
                        : data.getStringExtra(BarcodeScannerActivity.EXTRA_ERROR);
                jsCallback().call("onNativeBarcodeError",
                        err == null ? "cancelled" : err);
            }
        }
        if (requestCode == FILE_REQ && fileCallback != null) {
            Uri[] result = null;
            if (resultCode == RESULT_OK) {
                if (data != null && data.getData() != null) {
                    result = new Uri[]{data.getData()};
                } else if (pendingPhotoUri != null) {
                    result = new Uri[]{pendingPhotoUri};
                }
            }
            pendingPhotoUri = null;
            fileCallback.onReceiveValue(result);
            fileCallback = null;
        }
    }

    @Override
    public void onBackPressed() {
        if (webView == null) {
            super.onBackPressed();
            return;
        }
        // Let the web app handle Back first (close sheet/modal, return from a
        // sub-screen/tab to home). Only when window.appBack() does not return
        // true (already at the root, or JS unavailable) do we exit.
        webView.evaluateJavascript("window.appBack&&window.appBack()",
                value -> {
                    if (!"true".equals(value)) {
                        MainActivity.super.onBackPressed();
                    }
                });
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        if (webView != null) webView.saveState(outState);
    }

    @Override
    protected void onPause() {
        if (syncBridge != null) syncBridge.onAppPause();
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (syncBridge != null) syncBridge.onAppResume();
        if (webView != null) webView.evaluateJavascript(
                "window.__onAppResume&&window.__onAppResume()", null);
    }

    @Override
    protected void onDestroy() {
        if (syncBridge != null) syncBridge.destroy();
        if (webView != null) {
            webView.destroy();
            webView = null;
        }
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
