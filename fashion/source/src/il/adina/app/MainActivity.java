package il.adina.app;
import android.Manifest;
import android.app.Activity;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;

public class MainActivity extends Activity {
    private WebView web;
    private static final String ORIGIN = "https://app.adina.local";

    public class Bridge {
        // Real installed versionCode, so the update check can never drift from the manifest.
        @JavascriptInterface public int versionCode() {
            try {
                android.content.pm.PackageInfo pi = getPackageManager().getPackageInfo(getPackageName(), 0);
                return (int) (Build.VERSION.SDK_INT >= 28 ? pi.getLongVersionCode() : pi.versionCode);
            } catch (Exception e) { return 0; }
        }
        private File apkFile(String name) {
            String safe = (name == null || name.isEmpty()) ? "update.apk" : name.replaceAll("[^A-Za-z0-9._-]", "_");
            File dir = new File(getCacheDir(), "updates"); dir.mkdirs();
            return new File(dir, safe);
        }
        @JavascriptInterface public String beginApk(String name) {
            try { File f = apkFile(name); if (f.exists()) f.delete(); f.createNewFile(); return "ok"; }
            catch (Exception e) { return "err:" + e.getMessage(); }
        }
        @JavascriptInterface public String appendApkChunk(String name, String b64) {
            try (FileOutputStream o = new FileOutputStream(apkFile(name), true)) {
                o.write(Base64.decode(b64, Base64.DEFAULT)); return "ok";
            } catch (Exception e) { return "err:" + e.getMessage(); }
        }
        @JavascriptInterface public String installSavedApk(final String name) {
            try {
                File f = apkFile(name);
                Uri uri = Uri.parse("content://il.adina.app.apkprovider/" + f.getName());
                Intent i = new Intent(Intent.ACTION_VIEW);
                i.setDataAndType(uri, "application/vnd.android.package-archive");
                i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(i); return "ok";
            } catch (Exception e) { return "err:" + e.getMessage(); }
        }
        @JavascriptInterface public boolean canInstall() {
            return Build.VERSION.SDK_INT < 26 || getPackageManager().canRequestPackageInstalls();
        }
        @JavascriptInterface public void openInstallSettings() {
            try { startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                    Uri.parse("package:" + getPackageName()))); } catch (Exception ignored) {}
        }
        @JavascriptInterface public boolean openExternal(String url) {
            try {
                if (url == null || !url.startsWith("https://")) return false;
                startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url))); return true;
            } catch (Exception e) { return false; }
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
                    String name = "adina-app" + (version == null || version.isEmpty() ? "" : "-" + version) + ".apk";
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
                    final Uri uri = Uri.parse("content://il.adina.app.apkprovider/share/" + dst.getName());
                    final String label = "וֵלָה VELE" + (version == null || version.isEmpty() ? "" : " " + version);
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
                i.putExtra(Intent.EXTRA_TEXT, "וֵלָה VELE\nhttps://raw.githubusercontent.com/hillelitzkovitz-source/Hillel-Apps/main/fashion/version.json");
                startActivity(Intent.createChooser(i, "שתף APK"));
            } catch (Exception ignored) {}
        }

        @JavascriptInterface public void shareText(String text) {
            try {
                Intent i = new Intent(Intent.ACTION_SEND);
                i.setType("text/plain"); i.putExtra(Intent.EXTRA_TEXT, text);
                startActivity(Intent.createChooser(i, "שיתוף"));
            } catch (Exception ignored) {}
        }
        @JavascriptInterface public void requestNotifyPermission() {
            runOnUiThread(() -> {
                if (Build.VERSION.SDK_INT >= 33 &&
                    checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED)
                    requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, 7);
            });
        }
        @JavascriptInterface public boolean notificationsEnabled() {
            NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
            return nm != null && nm.areNotificationsEnabled();
        }
        // Personal agent watch list: sale/search URLs the background job hashes
        // for changes (battery-light, same 6h job). Stored on device only.
        @JavascriptInterface public void setWatchUrls(String json) {
            getSharedPreferences("sale_watch", MODE_PRIVATE).edit().putString("urls", json).apply();
            UpdateCheckJobService.schedule(MainActivity.this);
        }
        @JavascriptInterface public void notify(String title, String body) {
            NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
            if (nm == null) return;
            nm.createNotificationChannel(new NotificationChannel("sales", "מבצעים וחדש", NotificationManager.IMPORTANCE_DEFAULT));
            nm.notify((int)(System.currentTimeMillis() % 100000),
                new Notification.Builder(MainActivity.this, "sales")
                    .setSmallIcon(getApplicationInfo().icon)
                    .setContentTitle(title).setContentText(body)
                    .setStyle(new Notification.BigTextStyle().bigText(body))
                    .setAutoCancel(true).build());
        }
    }

    @Override protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        UpdateCheckJobService.schedule(this);
        web = new WebView(this);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        web.addJavascriptInterface(new Bridge(), "AndroidBridge");
        web.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest req) {
                Uri uri = req.getUrl();
                if (!"app.adina.local".equals(uri.getHost())) return null;
                String path = uri.getPath(); if (path == null || path.equals("/")) path = "/index.html";
                String asset = path.substring(1);
                try {
                    InputStream in = getAssets().open(asset);
                    String mime = asset.endsWith(".html") ? "text/html"
                        : asset.endsWith(".js") ? "text/javascript"
                        : asset.endsWith(".css") ? "text/css"
                        : asset.endsWith(".png") ? "image/png" : "application/octet-stream";
                    return new WebResourceResponse(mime, "UTF-8", in);
                } catch (Exception e) {
                    return new WebResourceResponse("text/plain", "UTF-8",
                        new ByteArrayInputStream("not found".getBytes()));
                }
            }
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest req) {
                String url = req.getUrl().toString();
                if (url.startsWith(ORIGIN)) return false;
                try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url))); } catch (Exception ignored) {}
                return true;
            }
        });
        setContentView(web);
        web.loadUrl(ORIGIN + "/index.html");
    }

    @Override protected void onResume() {
        super.onResume();
        if (web != null) web.evaluateJavascript("window.__onAppResume&&window.__onAppResume()", null);
    }

    @Override public void onBackPressed() {
        if (web != null) {
            web.evaluateJavascript("(window.__handleBack?window.__handleBack():false)", value -> {
                if (!"true".equals(value)) finish();
            });
        } else finish();
    }
}
