package il.otzrot.app;

import android.Manifest;
import android.app.Activity;
import android.content.ContentValues;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.provider.Settings;
import android.util.Base64;
import java.io.File;
import java.io.FileOutputStream;
import android.view.Window;
import android.webkit.GeolocationPermissions;
import android.webkit.PermissionRequest;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import java.io.OutputStream;
import java.io.InputStream;
import java.io.ByteArrayOutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import org.json.JSONArray;
import org.json.JSONObject;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.List;
import java.nio.charset.StandardCharsets;

public class MainActivity extends Activity {
    private WebView webView;
    private ValueCallback<Uri[]> fileCallback;
    private static final int FILE_REQ = 1001;
    private static final int LOC_REQ = 1002;
    private String pendingGeoOrigin;
    private GeolocationPermissions.Callback pendingGeoCallback;
    private boolean pendingOpenUpdate;
    private PermissionRequest pendingCameraRequest;
    private static final int CAMERA_REQ = 1003;

    public class Bridge {
        @JavascriptInterface
        public void saveTextFile(String name, String content) {
            runOnUiThread(() -> {
                try {
                    String safe = name.replaceAll("[\\\\/:*?\"<>|]", "-");
                    if (Build.VERSION.SDK_INT >= 29) {
                        ContentValues v = new ContentValues();
                        v.put(MediaStore.Downloads.DISPLAY_NAME, safe);
                        v.put(MediaStore.Downloads.MIME_TYPE, "text/plain");
                        v.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
                        Uri uri = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
                        try (OutputStream os = getContentResolver().openOutputStream(uri)) {
                            os.write(content.getBytes(StandardCharsets.UTF_8));
                        }
                    } else {
                        java.io.File f = new java.io.File(
                            Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS), safe);
                        try (java.io.FileOutputStream os = new java.io.FileOutputStream(f)) {
                            os.write(content.getBytes(StandardCharsets.UTF_8));
                        }
                    }
                    Toast.makeText(MainActivity.this, "הקובץ נשמר בתיקיית ההורדות", Toast.LENGTH_LONG).show();
                } catch (Exception e) {
                    Toast.makeText(MainActivity.this, "שמירת הקובץ נכשלה", Toast.LENGTH_LONG).show();
                }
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
                final Uri uri = Uri.parse("content://il.otzrot.app.apkprovider/" + f.getName());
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



        private void updateCallback(final String js) {
            runOnUiThread(() -> { if (webView != null) webView.evaluateJavascript(js, null); });
        }
        private void updateProgress(int pct, String msg) {
            updateCallback("window.__updateProgress&&window.__updateProgress(" + pct + "," + JSONObject.quote(msg) + ")");
        }
        private void updateDone(boolean ok, String msg) {
            updateCallback("window.__updateDone&&window.__updateDone(" + ok + "," + JSONObject.quote(msg) + ")");
        }

        /* Native update download: the ONLY update path. Downloads the
           base64 (or binary) payload from this app's own GitHub folder,
           decodes it in Java, verifies SHA-256 and opens the installer.
           A .b64 URL is never handed to a browser. Accepts every field
           name version.json has ever used: apkBase64Parts, apkBase64Url,
           apkBase64, apkUrl, downloadUrl. */
        @JavascriptInterface
        public void downloadAndInstallUpdate(final String manifestJson) {
            new Thread(() -> {
                try {
                    JSONObject v = new JSONObject(manifestJson);
                    List<String> urls = new ArrayList<>();
                    boolean base64 = false;
                    JSONArray parts = v.optJSONArray("apkBase64Parts");
                    if (parts != null && parts.length() > 0) {
                        base64 = true;
                        for (int i = 0; i < parts.length(); i++) urls.add(parts.getString(i));
                    } else {
                        String u = v.optString("apkBase64Url", "");
                        if (u.isEmpty()) u = v.optString("apkBase64", "");
                        if (!u.isEmpty()) { base64 = true; urls.add(u); }
                        else {
                            u = v.optString("apkUrl", "");
                            if (u.isEmpty()) u = v.optString("downloadUrl", "");
                            if (!u.isEmpty()) {
                                String clean = u.split("\\?")[0].toLowerCase();
                                base64 = clean.endsWith(".b64");
                                urls.add(u);
                            }
                        }
                    }
                    if (urls.isEmpty()) throw new Exception("אין קישור הורדה בקובץ הגרסה");
                    String prefix = "https://raw.githubusercontent.com/hillelitzkovitz-source/Hillel-Apps/main/jewish/";
                    for (String u : urls)
                        if (!u.startsWith(prefix))
                            throw new Exception("קישור העדכון אינו מהמקור הרשמי של האפליקציה");
                    String name = "otzrot-" + v.optString("versionName", "update") + ".apk";
                    File out = apkFile(name);
                    MessageDigest digest = MessageDigest.getInstance("SHA-256");
                    long written = 0;
                    try (FileOutputStream fos = new FileOutputStream(out, false)) {
                        for (int idx = 0; idx < urls.size(); idx++) {
                            String u = urls.get(idx);
                            HttpURLConnection c = (HttpURLConnection) new URL(
                                u + (u.contains("?") ? "&" : "?") + "t=" + System.currentTimeMillis()).openConnection();
                            c.setConnectTimeout(20000); c.setReadTimeout(60000);
                            c.setRequestProperty("Cache-Control", "no-cache");
                            int code = c.getResponseCode();
                            if (code < 200 || code >= 300) throw new Exception("הורדה נכשלה (HTTP " + code + ")");
                            long total = c.getContentLengthLong();
                            InputStream raw = c.getInputStream();
                            InputStream in = base64
                                ? new android.util.Base64InputStream(raw, Base64.DEFAULT) : raw;
                            byte[] buf = new byte[16384]; int n; long gotRaw = 0;
                            // Progress is approximate for base64 (decoded ~= 3/4 of encoded).
                            while ((n = in.read(buf)) > 0) {
                                fos.write(buf, 0, n); digest.update(buf, 0, n); written += n;
                                gotRaw += base64 ? (n * 4L / 3L) : n;
                                if (total > 0) {
                                    int pct = 5 + (int) Math.min(70,
                                        (idx * 70L + 70L * Math.min(1.0, (double) gotRaw / total)) / urls.size());
                                    updateProgress(pct, "מוריד את העדכון…");
                                }
                            }
                            in.close(); c.disconnect();
                        }
                    }
                    if (written == 0) throw new Exception("הקובץ שהורד ריק");
                    updateProgress(82, "מאמת את הקובץ…");
                    String expected = v.optString("sha256", "").trim().toLowerCase();
                    if (!expected.isEmpty()) {
                        StringBuilder hex = new StringBuilder();
                        for (byte b : digest.digest()) hex.append(String.format("%02x", b));
                        if (!hex.toString().equals(expected)) {
                            out.delete();
                            throw new Exception("אימות הקובץ נכשל — ההורדה פגומה. נסה שוב.");
                        }
                    }
                    updateProgress(100, "פותח את ההתקנה — אשר כדי לעדכן מעל הקיים. הנתונים נשמרים.");
                    String res = installSavedApk(name);
                    if (!"ok".equals(res)) throw new Exception("לא ניתן לפתוח את ההתקנה");
                    updateDone(true, "ההתקנה נפתחה");
                } catch (Exception e) {
                    updateDone(false, String.valueOf(e.getMessage()));
                }
            }).start();
        }

        /* Live prayer-times + place geocoding fetch (kipa / amud.cloud / Nominatim).
           Host allowlist only; result returned via window.__nativeFetchResult. */
        @JavascriptInterface
        public void fetchUrl(final String url, final String callbackId) {
            new Thread(() -> {
                String result = null; String error = null;
                try {
                    URL u = new URL(url);
                    String host = u.getHost();
                    if (!"https".equals(u.getProtocol()) ||
                        !(host.equals("www.kipa.co.il") || host.equals("kipa.co.il") || host.equals("amud.cloud") || host.equals("nominatim.openstreetmap.org")))
                        throw new Exception("host not allowed");
                    HttpURLConnection c = (HttpURLConnection) u.openConnection();
                    c.setRequestProperty("User-Agent", "OtzrotApp/1.5 (Android; prayer times lookup)");
                    c.setRequestProperty("Accept", "text/html,application/json");
                    c.setConnectTimeout(15000); c.setReadTimeout(20000);
                    c.setInstanceFollowRedirects(true);
                    int code = c.getResponseCode();
                    InputStream in = code >= 200 && code < 300 ? c.getInputStream() : c.getErrorStream();
                    ByteArrayOutputStream bos = new ByteArrayOutputStream();
                    byte[] buf = new byte[8192]; int n, total = 0;
                    while (in != null && (n = in.read(buf)) > 0) {
                        total += n; if (total > 1500000) throw new Exception("too large");
                        bos.write(buf, 0, n);
                    }
                    if (code < 200 || code >= 300) throw new Exception("HTTP " + code);
                    result = new String(bos.toByteArray(), StandardCharsets.UTF_8);
                } catch (Exception e) { error = String.valueOf(e.getMessage()); }
                final String js = "window.__nativeFetchResult&&window.__nativeFetchResult("
                    + JSONObject.quote(callbackId) + ","
                    + (result == null ? "null" : JSONObject.quote(result)) + ","
                    + (error == null ? "null" : JSONObject.quote(error)) + ")";
                runOnUiThread(() -> { if (webView != null) webView.evaluateJavascript(js, null); });
            }).start();
        }

        @JavascriptInterface public void shareApk() { ApkShare.share(MainActivity.this); }
        @JavascriptInterface
        public void shareText(String title, String text) {
            runOnUiThread(() -> {
                Intent i = new Intent(Intent.ACTION_SEND);
                i.setType("text/plain");
                i.putExtra(Intent.EXTRA_SUBJECT, title);
                i.putExtra(Intent.EXTRA_TEXT, text);
                startActivity(Intent.createChooser(i, "שיתוף"));
            });
        }
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        pendingOpenUpdate = getIntent() != null
            && getIntent().getBooleanExtra("open_update", false);
        UpdateCheckJobService.schedule(this);
        maybeAskUpdateNotifications();
        requestWindowFeature(Window.FEATURE_NO_TITLE);
        webView = new WebView(this);
        webView.setBackgroundColor(0xFF0B1226);
        setContentView(webView);

        WebSettings s = webView.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setAllowFileAccess(true);
        s.setAllowContentAccess(false);
        s.setGeolocationEnabled(true);
        s.setLoadWithOverviewMode(true);
        s.setUseWideViewPort(true);
        s.setBuiltInZoomControls(false);
        s.setSupportZoom(false);
        webView.addJavascriptInterface(new Bridge(), "AndroidBridge");

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                if (url == null || url.startsWith("file:///android_asset/")
                        || url.startsWith("about:") || url.startsWith("data:")) return false;
                // Update payloads are NEVER opened in a browser: a raw
                // .b64/.apk/version.json link would show base64 text
                // instead of installing. Route back into the in-app
                // native update flow.
                String low = url.toLowerCase();
                if (low.contains("raw.githubusercontent.com/hillelitzkovitz-source/hillel-apps/main/jewish/")
                        || low.split("\\?")[0].endsWith(".b64")) {
                    Toast.makeText(MainActivity.this,
                        "העדכון מתבצע מתוך האפליקציה", Toast.LENGTH_LONG).show();
                    view.evaluateJavascript(
                        "window.__openUpdate&&window.__openUpdate()", null);
                    return true;
                }
                // כל קישור חיצוני (ספריא, Waze, Moovit, מפות, חיוג) נפתח מחוץ
                // ל־WebView: כך לא נתקעים באתר חיצוני בלי ניווט חזרה, וגשר
                // ה־JS (שמירת קבצים/התקנת עדכון) לא חשוף לדפי אינטרנט.
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
                } catch (Exception e) {
                    Toast.makeText(MainActivity.this, "האפליקציה החיצונית לא נמצאה במכשיר", Toast.LENGTH_LONG).show();
                }
                return true;
            }
        });

        // (onPageFinished handled via pendingOpenUpdate check in onResume/load below)
        webView.setWebChromeClient(new WebChromeClient() {
            // Tefillin mirror: camera permission is requested only when the
            // user taps "open camera" in the page (getUserMedia). Video
            // only, never audio, nothing recorded or saved by the app.
            @Override
            public void onPermissionRequest(final PermissionRequest request) {
                boolean wantsVideo = false;
                for (String r : request.getResources())
                    if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(r)) wantsVideo = true;
                if (!wantsVideo) { request.deny(); return; }
                if (checkSelfPermission(Manifest.permission.CAMERA)
                        == PackageManager.PERMISSION_GRANTED) {
                    request.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE});
                } else {
                    pendingCameraRequest = request;
                    requestPermissions(new String[]{Manifest.permission.CAMERA}, CAMERA_REQ);
                }
            }
            @Override
            public void onPermissionRequestCanceled(PermissionRequest request) {
                if (pendingCameraRequest == request) pendingCameraRequest = null;
            }
            @Override
            public void onGeolocationPermissionsShowPrompt(String origin, GeolocationPermissions.Callback callback) {
                if (checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
                        || checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED) {
                    callback.invoke(origin, true, false);
                } else {
                    pendingGeoOrigin = origin;
                    pendingGeoCallback = callback;
                    requestPermissions(new String[]{Manifest.permission.ACCESS_FINE_LOCATION,
                        Manifest.permission.ACCESS_COARSE_LOCATION}, LOC_REQ);
                }
            }

            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (fileCallback != null) fileCallback.onReceiveValue(null);
                fileCallback = callback;
                Intent intent = new Intent(Intent.ACTION_GET_CONTENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                String[] types = params.getAcceptTypes();
                String mime = "*/*";
                if (types != null) for (String t : types) {
                    // accept=".json,application/json" עלול להגיע כ־".json" — לא MIME תקין
                    if (t != null && t.contains("/")) { mime = t.trim(); break; }
                }
                intent.setType(mime);
                try {
                    startActivityForResult(Intent.createChooser(intent, "בחירת קובץ"), FILE_REQ);
                } catch (Exception e) {
                    fileCallback = null;
                    Toast.makeText(MainActivity.this, "לא נמצאה אפליקציה לבחירת קובץ", Toast.LENGTH_SHORT).show();
                    return false;
                }
                return true;
            }
        });

        if (savedInstanceState != null) webView.restoreState(savedInstanceState);
        else webView.loadUrl("file:///android_asset/index.html");
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        if (intent != null && intent.getBooleanExtra("open_update", false)
                && webView != null)
            webView.evaluateJavascript("window.__openUpdate&&window.__openUpdate()", null);
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(requestCode, permissions, results);
        if (requestCode == CAMERA_REQ && pendingCameraRequest != null) {
            boolean granted = results.length > 0
                && results[0] == PackageManager.PERMISSION_GRANTED;
            if (granted) pendingCameraRequest.grant(
                new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE});
            else pendingCameraRequest.deny();
            pendingCameraRequest = null;
            return;
        }
        if (requestCode == LOC_REQ && pendingGeoCallback != null) {
            boolean granted = results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED;
            pendingGeoCallback.invoke(pendingGeoOrigin, granted, false);
            if (!granted) Toast.makeText(this, "בלי מיקום אפשר לבחור עיר ידנית", Toast.LENGTH_LONG).show();
            pendingGeoCallback = null;
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == FILE_REQ && fileCallback != null) {
            Uri[] result = null;
            if (resultCode == RESULT_OK && data != null && data.getData() != null)
                result = new Uri[]{data.getData()};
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
        // Let the JS navigation stack decide: it returns true when it handled
        // the press (closed a modal, went to the previous screen / home tab),
        // and false only at the root screen, where Back exits the app.
        webView.evaluateJavascript("window.appBack&&appBack()", value -> {
            if (!"true".equals(value)) MainActivity.super.onBackPressed();
        });
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        if (webView != null) webView.saveState(outState);
    }

    @Override
    protected void onPause() {
        super.onPause();
        if (webView != null) webView.onPause(); // עוצר טיימרים ברקע (סוללה)
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (webView != null) {
            webView.onResume();
            webView.evaluateJavascript(
                    "window.__onAppResume&&window.__onAppResume()", null);
            if (pendingOpenUpdate) {
                pendingOpenUpdate = false;
                webView.postDelayed(() -> webView.evaluateJavascript(
                    "window.__openUpdate&&window.__openUpdate()", null), 2200);
            }
        }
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
