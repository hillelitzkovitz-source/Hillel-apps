package il.shnayimmikra.app;
import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.OpenableColumns;
import android.provider.Settings;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.os.Handler;
import android.os.Looper;
import android.util.Base64;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import org.json.JSONObject;
import java.io.*;
import java.util.Locale;

public class MainActivity extends Activity {
    private WebView web;
    private static final String ORIGIN = "https://app.shnayimmikra.local";
    // Every origin an older build may have used for localStorage. The old
    // progress lives under exactly one of them; sweeping all of them (merge
    // only) is what makes the import work regardless of which build a user
    // is upgrading from. Order: known-good first.
    private static final String[] LEGACY_URLS = {
        "https://app.local/legacy.html",
        "http://app.local/legacy.html",
        "https://localhost/legacy.html",
        "http://localhost/legacy.html",
        "https://appassets.androidplatform.net/assets/legacy.html",
        "file:///android_asset/legacy.html"
    };
    private final java.util.List<String> legacyParts = new java.util.ArrayList<>();
    private int legacyStep = 0;
    private final Handler legacyHandler = new Handler(Looper.getMainLooper());
    private Runnable legacyTimeout;
    private String legacyJson = "";
    private String pendingSaveText = null;

    private void js(String code) { runOnUiThread(() -> { if (web != null) web.evaluateJavascript(code, null); }); }
    private String q(String s) { return JSONObject.quote(s == null ? "" : s); }
    private String safe(String n) { return (n == null ? "file" : n).replaceAll("[^A-Za-z0-9._-]", "_"); }

    public class Bridge {
        private File apkFile(String name) {
            File dir = new File(getCacheDir(), "updates"); dir.mkdirs();
            return new File(dir, safe(name == null || name.isEmpty() ? "update.apk" : name));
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
        @JavascriptInterface public String installSavedApk(String name) {
            try {
                Uri uri = Uri.parse("content://il.shnayimmikra.app.apkprovider/" + apkFile(name).getName());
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
        @JavascriptInterface public void requestNotifyPermission() {
            runOnUiThread(() -> {
                if (Build.VERSION.SDK_INT >= 33 &&
                    checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED)
                    requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, 7);
            });
        }
        @JavascriptInterface public void setWeeklyProgress(String parsha, int pct, String week) {
            getSharedPreferences("weekly_progress", MODE_PRIVATE).edit()
                .putString("parsha", parsha == null ? "" : parsha)
                .putInt("pct", pct).putString("week", week == null ? "" : week).apply();
            UpdateCheckJobService.showProgress(MainActivity.this);
            ProgressWidgetProvider.refresh(MainActivity.this);
        }
        @JavascriptInterface public void setProgressNotifyEnabled(boolean on) {
            getSharedPreferences("weekly_progress", MODE_PRIVATE).edit().putBoolean("enabled", on).apply();
            UpdateCheckJobService.showProgress(MainActivity.this);
        }

        @JavascriptInterface public void setReminders(boolean dailyOn, String dailyTime,
                boolean preOn, int preDay, String preTime) {
            getSharedPreferences(ReminderReceiver.PREFS, MODE_PRIVATE).edit()
                .putBoolean("daily_on", dailyOn).putString("daily_time", dailyTime)
                .putBoolean("pre_on", preOn).putInt("pre_day", preDay)
                .putString("pre_time", preTime).apply();
            ReminderReceiver.scheduleAll(MainActivity.this);
        }
        @JavascriptInterface public void setShabbatWindow(double startMs, double endMs) {
            getSharedPreferences(ReminderReceiver.PREFS, MODE_PRIVATE).edit()
                .putLong("shabbat_start", (long) startMs)
                .putLong("shabbat_end", (long) endMs).apply();
        }
        @JavascriptInterface public void requestLocation() {
            runOnUiThread(() -> {
                if (checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION)
                        != PackageManager.PERMISSION_GRANTED) {
                    requestPermissions(new String[]{Manifest.permission.ACCESS_COARSE_LOCATION,
                            Manifest.permission.ACCESS_FINE_LOCATION}, 8);
                } else fetchLocation();
            });
        }
        @JavascriptInterface public String legacyData() { return legacyJson; }
        @JavascriptInterface public void saveLegacy(String json) {
            runOnUiThread(() -> {
                if (legacyTimeout != null) legacyHandler.removeCallbacks(legacyTimeout);
                if (json != null && !json.isEmpty()) legacyParts.add(json);
                legacyStep++;
                loadNextLegacy();
            });
        }
        @JavascriptInterface public boolean notificationsEnabled() {
            android.app.NotificationManager nm = (android.app.NotificationManager) getSystemService(NOTIFICATION_SERVICE);
            return nm != null && nm.areNotificationsEnabled();
        }
        @JavascriptInterface public void openUrl(String url) {
            try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url))); } catch (Exception ignored) {}
        }
        @JavascriptInterface public void shareApk() { ApkShare.share(MainActivity.this); }
        @JavascriptInterface public void shareText(String text) {
            try {
                Intent i = new Intent(Intent.ACTION_SEND);
                i.setType("text/plain"); i.putExtra(Intent.EXTRA_TEXT, text);
                startActivity(Intent.createChooser(i, "שיתוף"));
            } catch (Exception ignored) {}
        }
        // Real installed versionCode, so the update check can never drift from the manifest.
        @JavascriptInterface public int versionCode() {
            try {
                android.content.pm.PackageInfo pi = getPackageManager().getPackageInfo(getPackageName(), 0);
                return (int) (Build.VERSION.SDK_INT >= 28 ? pi.getLongVersionCode() : pi.versionCode);
            } catch (Exception e) { return 0; }
        }
        @JavascriptInterface public String updateUrl() { return ""; }
        @JavascriptInterface public void setSecure(boolean on) {
            runOnUiThread(() -> {
                if (on) getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
                else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_SECURE);
            });
        }
        // Save a text file chosen by the user (backup export, stays on device unless user shares it).
        @JavascriptInterface public void saveTextFile(String name, String text) {
            pendingSaveText = text;
            runOnUiThread(() -> {
                Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                i.setType("application/json");
                i.putExtra(Intent.EXTRA_TITLE, safe(name));
                startActivityForResult(i, 31);
            });
        }
        @JavascriptInterface public void pickTextFile() {
            runOnUiThread(() -> {
                Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                i.setType("*/*");
                startActivityForResult(i, 32);
            });
        }
    }


    private void fetchLocation() {
        try {
            LocationManager lm = (LocationManager) getSystemService(LOCATION_SERVICE);
            if (lm == null) { js("window.__locationResult&&__locationResult(null,null,'no')"); return; }
            Location best = null;
            for (String prov : new String[]{LocationManager.GPS_PROVIDER, LocationManager.NETWORK_PROVIDER}) {
                try {
                    Location l = lm.getLastKnownLocation(prov);
                    if (l != null && (best == null || l.getTime() > best.getTime())) best = l;
                } catch (Exception ignored) {}
            }
            if (best != null && System.currentTimeMillis() - best.getTime() < 30L * 60 * 1000) {
                js("window.__locationResult&&__locationResult(" + best.getLatitude() + "," + best.getLongitude() + ",null)");
                return;
            }
            final boolean[] done = {false};
            LocationListener listener = new LocationListener() {
                public void onLocationChanged(Location l) {
                    if (done[0]) return; done[0] = true;
                    try { lm.removeUpdates(this); } catch (Exception ignored) {}
                    js("window.__locationResult&&__locationResult(" + l.getLatitude() + "," + l.getLongitude() + ",null)");
                }
                public void onProviderDisabled(String p) {}
                public void onProviderEnabled(String p) {}
                public void onStatusChanged(String p, int st, Bundle ex) {}
            };
            boolean asked = false;
            for (String prov : new String[]{LocationManager.NETWORK_PROVIDER, LocationManager.GPS_PROVIDER}) {
                try { if (lm.isProviderEnabled(prov)) {
                    lm.requestLocationUpdates(prov, 0, 0, listener, Looper.getMainLooper()); asked = true;
                } } catch (Exception ignored) {}
            }
            if (!asked) { js("window.__locationResult&&__locationResult(null,null,'off')"); return; }
            new Handler(Looper.getMainLooper()).postDelayed(() -> {
                if (!done[0]) { done[0] = true;
                    try { lm.removeUpdates(listener); } catch (Exception ignored) {}
                    js("window.__locationResult&&__locationResult(null,null,'timeout')"); }
            }, 15000);
        } catch (Exception e) {
            js("window.__locationResult&&__locationResult(null,null,'err')");
        }
    }
    @Override public void onRequestPermissionsResult(int req, String[] perms, int[] res) {
        super.onRequestPermissionsResult(req, perms, res);
        if (req == 8) {
            if (res.length > 0 && res[0] == PackageManager.PERMISSION_GRANTED) fetchLocation();
            else js("window.__locationResult&&__locationResult(null,null,'denied')");
        }
    }

    @Override protected void onActivityResult(int req, int res, Intent data) {
        super.onActivityResult(req, res, data);
        if (req == 31) {
            if (res != RESULT_OK || data == null || data.getData() == null || pendingSaveText == null) {
                js("window.__fileSaved&&__fileSaved(false)"); pendingSaveText = null; return;
            }
            final String text = pendingSaveText; pendingSaveText = null;
            final Uri uri = data.getData();
            new Thread(() -> {
                try (OutputStream o = getContentResolver().openOutputStream(uri)) {
                    o.write(text.getBytes("UTF-8"));
                    js("window.__fileSaved&&__fileSaved(true)");
                } catch (Exception e) { js("window.__fileSaved&&__fileSaved(false)"); }
            }).start();
            return;
        }
        if (req == 32) {
            if (res != RESULT_OK || data == null || data.getData() == null) {
                js("window.__filePicked&&__filePicked('')"); return;
            }
            final Uri uri = data.getData();
            new Thread(() -> {
                try (InputStream in = getContentResolver().openInputStream(uri);
                     ByteArrayOutputStream bos = new ByteArrayOutputStream()) {
                    byte[] buf = new byte[65536]; int n;
                    while ((n = in.read(buf)) > 0) { bos.write(buf, 0, n); if (bos.size() > 8000000) break; }
                    js("window.__filePicked&&__filePicked(" + q(bos.toString("UTF-8")) + ")");
                } catch (Exception e) { js("window.__filePicked&&__filePicked('')"); }
            }).start();
        }
    }

    private void loadNextLegacy() {
        if (legacyStep >= LEGACY_URLS.length) {
            legacyJson = "[" + String.join(",", legacyParts) + "]";
            web.loadUrl(ORIGIN + "/index.html");
            return;
        }
        // If an origin never answers (e.g. file:// blocked), move on.
        final int step = legacyStep;
        legacyTimeout = () -> {
            if (legacyStep == step) { legacyStep++; loadNextLegacy(); }
        };
        legacyHandler.postDelayed(legacyTimeout, 1500);
        web.loadUrl(LEGACY_URLS[legacyStep]);
    }

    @Override protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        UpdateCheckJobService.schedule(this);
        ReminderReceiver.scheduleAll(this);
        web = new WebView(this);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        Bridge bridge = new Bridge();
        web.addJavascriptInterface(bridge, "AndroidBridge");
        web.addJavascriptInterface(bridge, "Android");
        web.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest req) {
                Uri uri = req.getUrl();
                String host = uri.getHost();
                if (!"app.shnayimmikra.local".equals(host) && !"app.local".equals(host)
                        && !"localhost".equals(host)
                        && !"appassets.androidplatform.net".equals(host)) return null;
                String path = uri.getPath(); if (path == null || path.equals("/")) path = "/index.html";
                if (path.startsWith("/assets/")) path = path.substring(7);
                String asset = path.substring(1);
                try {
                    InputStream in = getAssets().open(asset);
                    String mime = asset.endsWith(".html") ? "text/html"
                        : asset.endsWith(".js") ? "text/javascript"
                        : asset.endsWith(".css") ? "text/css"
                        : asset.endsWith(".json") ? "application/json"
                        : asset.endsWith(".png") ? "image/png" : "application/octet-stream";
                    return new WebResourceResponse(mime, "UTF-8", in);
                } catch (Exception e) {
                    return new WebResourceResponse("text/plain", "UTF-8",
                        new ByteArrayInputStream("not found".getBytes()));
                }
            }
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest req) {
                String url = req.getUrl().toString();
                if (url.startsWith(ORIGIN) || url.contains("app.local/legacy")
                        || url.contains("localhost/legacy")
                        || url.contains("appassets.androidplatform.net/assets/legacy")) return false;
                try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url))); } catch (Exception ignored) {}
                return true;
            }
        });
        s.setAllowFileAccess(true);
        setContentView(web);
        loadNextLegacy();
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
