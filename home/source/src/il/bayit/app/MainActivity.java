package il.bayit.app;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.provider.Settings;
import android.util.Base64;
import android.view.Window;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.util.HashMap;
import java.util.Map;

public class MainActivity extends Activity {
    private WebView webView;
    private boolean pageLoaded = false;
    private static final int CAMERA_REQ = 2002;
    private static final int SCAN_REQ = 2004;
    private static final int LOCATION_REQ = 2005;
    private static final int CHUNK_CHARS = 180000;
    private static final String APP_ORIGIN = "https://app.bayit.local";

    public class Bridge {
        /** Real installed version from PackageManager, for diagnostics. */
        @JavascriptInterface
        public String appVersion() {
            try {
                PackageInfo pi = getPackageManager().getPackageInfo(getPackageName(), 0);
                long vc = Build.VERSION.SDK_INT >= 28
                        ? pi.getLongVersionCode() : pi.versionCode;
                return pi.versionName + " (vc" + vc + ")";
            } catch (Exception e) { return ""; }
        }
        @JavascriptInterface
        public void vibrate(int ms) {
            try {
                Vibrator v = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
                if (v != null) v.vibrate(VibrationEffect.createOneShot(ms, VibrationEffect.DEFAULT_AMPLITUDE));
            } catch (Exception ignored) {}
        }

        /* ---- launching the family's other apps ---- */
        @JavascriptInterface
        public boolean isInstalled(String pkg) {
            try { getPackageManager().getPackageInfo(pkg, 0); return true; }
            catch (Exception e) { return false; }
        }
        @JavascriptInterface
        public long installedVersionCode(String pkg) {
            try {
                PackageInfo pi = getPackageManager().getPackageInfo(pkg, 0);
                if (Build.VERSION.SDK_INT >= 28) return pi.getLongVersionCode();
                return pi.versionCode;
            } catch (Exception e) { return -1; }
        }
        @JavascriptInterface
        public String installedVersionName(String pkg) {
            try {
                PackageInfo pi = getPackageManager().getPackageInfo(pkg, 0);
                return pi.versionName != null ? pi.versionName : "";
            } catch (Exception e) { return ""; }
        }
        @JavascriptInterface
        public boolean launchAppWithBarcode(String pkg, String barcode) {
            try {
                Intent i = getPackageManager().getLaunchIntentForPackage(pkg);
                if (i == null) return false;
                if (barcode != null && !barcode.isEmpty()) {
                    i.putExtra("barcode", barcode);
                    i.setData(Uri.parse("bayit://product/" + Uri.encode(barcode)));
                }
                i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(i);
                return true;
            } catch (Exception e) { return false; }
        }
        @JavascriptInterface
        public boolean launchApp(String pkg) {
            try {
                Intent i = getPackageManager().getLaunchIntentForPackage(pkg);
                if (i == null) return false;
                i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(i);
                return true;
            } catch (Exception e) { return false; }
        }

        /* ---- self / other-app update install (base64 payload -> installer) ---- */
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
        public String installSavedApk(final String name) {
            try {
                File f = apkFile(name);
                if (!f.exists() || f.length() == 0) return "error:missing";
                final Uri uri = Uri.parse("content://il.bayit.app.apkprovider/" + f.getName());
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

        /* ---- reminders (persisted so BootReceiver can reschedule) ---- */
        @JavascriptInterface
        public boolean scheduleReminder(String key, String title, String body, long atMs) {
            try {
                SharedPreferences p = getSharedPreferences("reminders", MODE_PRIVATE);
                JSONArray arr;
                try { arr = new JSONArray(p.getString("list", "[]")); } catch (Exception e) { arr = new JSONArray(); }
                JSONArray kept = new JSONArray();
                for (int i = 0; i < arr.length(); i++) {
                    JSONObject o = arr.optJSONObject(i);
                    if (o != null && !key.equals(o.optString("key"))) kept.put(o);
                }
                JSONObject o = new JSONObject();
                o.put("key", key); o.put("title", title); o.put("body", body); o.put("at", atMs);
                kept.put(o);
                p.edit().putString("list", kept.toString()).apply();
                return ReminderReceiver.schedule(MainActivity.this, key, title, body, atMs);
            } catch (Exception e) { return false; }
        }
        @JavascriptInterface
        public void cancelReminder(String key) {
            try {
                SharedPreferences p = getSharedPreferences("reminders", MODE_PRIVATE);
                JSONArray arr;
                try { arr = new JSONArray(p.getString("list", "[]")); } catch (Exception e) { arr = new JSONArray(); }
                JSONArray kept = new JSONArray();
                for (int i = 0; i < arr.length(); i++) {
                    JSONObject o = arr.optJSONObject(i);
                    if (o != null && !key.equals(o.optString("key"))) kept.put(o);
                }
                p.edit().putString("list", kept.toString()).apply();
                AlarmManager am = (AlarmManager) getSystemService(Context.ALARM_SERVICE);
                if (am != null) am.cancel(ReminderReceiver.pending(MainActivity.this, key, "", ""));
            } catch (Exception ignored) {}
        }
        @JavascriptInterface
        public void requestNotifyPermission() {
            runOnUiThread(() -> {
                try {
                    if (Build.VERSION.SDK_INT >= 33
                            && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)
                                    != PackageManager.PERMISSION_GRANTED) {
                        requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, 1003);
                    }
                } catch (Exception ignored) {}
            });
        }
        @JavascriptInterface
        public void notify(String title, String body) {
            try {
                NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
                if (nm == null) return;
                String channel = "reminders";
                if (Build.VERSION.SDK_INT >= 26) {
                    nm.createNotificationChannel(new NotificationChannel(channel, "תזכורות", NotificationManager.IMPORTANCE_HIGH));
                }
                Notification n = new Notification.Builder(MainActivity.this, channel)
                        .setSmallIcon(android.R.drawable.ic_dialog_info)
                        .setContentTitle(title).setContentText(body)
                        .setAutoCancel(true).build();
                nm.notify((int) (System.currentTimeMillis() % 100000), n);
            } catch (Exception ignored) {}
        }

        /* ---- misc ---- */
        @JavascriptInterface
        public boolean openExternal(String url) {
            try {
                Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
                i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(i);
                return true;
            } catch (Exception e) { return false; }
        }
        @JavascriptInterface public void shareApk() { ApkShare.share(MainActivity.this); }
        @JavascriptInterface
        public void shareText(String title, String text) {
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
        public String saveTextFile(String name, String content) {
            try {
                String safe = (name == null || name.isEmpty()) ? "bayit-backup.json"
                        : name.replaceAll("[^A-Za-z0-9._-]", "_");
                byte[] bytes = content == null ? new byte[0]
                        : content.getBytes(java.nio.charset.StandardCharsets.UTF_8);
                if (Build.VERSION.SDK_INT >= 29) {
                    android.content.ContentValues cv = new android.content.ContentValues();
                    cv.put(android.provider.MediaStore.Downloads.DISPLAY_NAME, safe);
                    cv.put(android.provider.MediaStore.Downloads.MIME_TYPE, "application/json");
                    cv.put(android.provider.MediaStore.Downloads.RELATIVE_PATH,
                            android.os.Environment.DIRECTORY_DOWNLOADS);
                    Uri uri = getContentResolver().insert(
                            android.provider.MediaStore.Downloads.EXTERNAL_CONTENT_URI, cv);
                    if (uri == null) return "error";
                    try (java.io.OutputStream out = getContentResolver().openOutputStream(uri)) {
                        if (out == null) return "error";
                        out.write(bytes);
                    }
                    return "ok";
                }
                File dir = getExternalFilesDir(android.os.Environment.DIRECTORY_DOWNLOADS);
                if (dir == null) return "error";
                if (!dir.exists()) dir.mkdirs();
                try (FileOutputStream out = new FileOutputStream(new File(dir, safe))) {
                    out.write(bytes);
                }
                return "ok";
            } catch (Exception e) { return "error"; }
        }

        /* ---- native barcode scanner (ZXing, never WebView camera) ---- */
        @JavascriptInterface
        public boolean hasNativeScanner() { return true; }
        @JavascriptInterface
        public void startBarcodeScan() {
            runOnUiThread(() -> {
                if (checkSelfPermission(Manifest.permission.CAMERA)
                        == PackageManager.PERMISSION_GRANTED) {
                    launchScanner();
                    return;
                }
                new AlertDialog.Builder(MainActivity.this)
                        .setTitle("סריקת ברקוד")
                        .setMessage("כדי לסרוק מוצר, בית צריכה גישה למצלמה. "
                                + "התמונה לא נשמרת ולא נשלחת לשום מקום — הזיהוי במכשיר. "
                                + "אפשר גם להקליד שם או ברקוד.")
                        .setPositiveButton("המשך", (d, w) ->
                                requestPermissions(new String[]{Manifest.permission.CAMERA}, CAMERA_REQ))
                        .setNegativeButton("ביטול", (d, w) -> deliverScanError("cancelled"))
                        .setOnCancelListener(d -> deliverScanError("cancelled"))
                        .show();
            });
        }

        /* ---- price feeds (same official sources as שווה) ---- */
        @JavascriptInterface
        public void feedList(final String adapter, final String username,
                             final String storeId, final String cbId) {
            new Thread(() -> deliverFeedResult(cbId,
                    FeedClient.list(adapter, username, storeId))).start();
        }
        @JavascriptInterface
        public void feedSyncStore(final String adapter, final String username,
                                  final String priceUrl, final String promoUrl,
                                  final String cbId) {
            new Thread(() -> deliverFeedResult(cbId,
                    FeedClient.syncStore(adapter, username, priceUrl, promoUrl))).start();
        }
        @JavascriptInterface
        public void feedStores(final String adapter, final String username,
                               final String storesUrl, final String cbId) {
            new Thread(() -> deliverFeedResult(cbId,
                    FeedClient.stores(adapter, username, storesUrl))).start();
        }

        /* ---- one-shot location for nearby prices ---- */
        @JavascriptInterface
        public void requestLocation() {
            runOnUiThread(() -> {
                try {
                    boolean fine = checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION)
                            == PackageManager.PERMISSION_GRANTED;
                    boolean coarse = checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION)
                            == PackageManager.PERMISSION_GRANTED;
                    if (!fine && !coarse) {
                        requestPermissions(new String[]{
                                Manifest.permission.ACCESS_FINE_LOCATION,
                                Manifest.permission.ACCESS_COARSE_LOCATION}, LOCATION_REQ);
                        return;
                    }
                    deliverLocation();
                } catch (Exception e) {
                    evalLocation(0, 0, "לא הצלחנו לאתר מיקום");
                }
            });
        }
    }

    private void launchScanner() {
        try {
            startActivityForResult(new Intent(this, BarcodeScannerActivity.class), SCAN_REQ);
        } catch (Exception e) { deliverScanError("error"); }
    }
    private void deliverScanError(String kind) {
        if (webView != null) {
            webView.evaluateJavascript(
                    "if(window.__onBarcodeError)window.__onBarcodeError("
                            + JSONObject.quote(kind == null ? "cancelled" : kind) + ");", null);
        }
    }
    private void deliverFeedResult(final String cbId, JSONObject result) {
        final String base64;
        try {
            String json = result == null
                    ? FeedClient.error("שגיאה לא ידועה").toString()
                    : result.toString();
            base64 = Base64.encodeToString(json.getBytes(java.nio.charset.StandardCharsets.UTF_8),
                    Base64.NO_WRAP);
        } catch (Exception e) { return; }
        runOnUiThread(() -> {
            if (webView == null) return;
            int len = base64.length();
            if (len == 0) {
                webView.evaluateJavascript(feedChunkJs(cbId, "", true), null);
                return;
            }
            for (int start = 0; start < len; start += CHUNK_CHARS) {
                int end = Math.min(len, start + CHUNK_CHARS);
                webView.evaluateJavascript(
                        feedChunkJs(cbId, base64.substring(start, end), end >= len), null);
            }
        });
    }
    private String feedChunkJs(String cbId, String chunk, boolean isLast) {
        return "if(window.__feedChunk)window.__feedChunk("
                + JSONObject.quote(cbId == null ? "" : cbId) + ","
                + JSONObject.quote(chunk) + "," + isLast + ");";
    }
    private void evalLocation(double lat, double lon, String err) {
        if (webView != null) {
            webView.evaluateJavascript("if(window.__onLocation)window.__onLocation("
                    + lat + "," + lon + "," + JSONObject.quote(err == null ? "" : err) + ");", null);
        }
    }
    private void deliverLocation() {
        try {
            android.location.LocationManager lm =
                    (android.location.LocationManager) getSystemService(Context.LOCATION_SERVICE);
            android.location.Location best = null;
            if (lm != null) {
                for (String provider : new String[]{
                        android.location.LocationManager.GPS_PROVIDER,
                        android.location.LocationManager.NETWORK_PROVIDER}) {
                    try {
                        android.location.Location l = lm.getLastKnownLocation(provider);
                        if (l != null && (best == null || l.getTime() > best.getTime())) best = l;
                    } catch (Exception ignored) {}
                }
            }
            if (best != null && System.currentTimeMillis() - best.getTime() < 30 * 60 * 1000L) {
                evalLocation(best.getLatitude(), best.getLongitude(), "");
                return;
            }
            if (lm == null) { evalLocation(0, 0, "אין שירות מיקום"); return; }
            final android.location.LocationListener listener = new android.location.LocationListener() {
                @Override public void onLocationChanged(android.location.Location l) {
                    try { lm.removeUpdates(this); } catch (Exception ignored) {}
                    evalLocation(l.getLatitude(), l.getLongitude(), "");
                }
                @Override public void onProviderDisabled(String p) {}
                @Override public void onProviderEnabled(String p) {}
                @Override public void onStatusChanged(String p, int st, Bundle ex) {}
            };
            boolean started = false;
            for (String provider : new String[]{
                    android.location.LocationManager.GPS_PROVIDER,
                    android.location.LocationManager.NETWORK_PROVIDER}) {
                try {
                    if (lm.isProviderEnabled(provider)) {
                        lm.requestSingleUpdate(provider, listener, android.os.Looper.getMainLooper());
                        started = true;
                    }
                } catch (Exception ignored) {}
            }
            if (!started) {
                if (best != null) evalLocation(best.getLatitude(), best.getLongitude(), "");
                else evalLocation(0, 0, "המיקום כבוי במכשיר");
            } else {
                final android.location.Location fallback = best;
                new android.os.Handler(getMainLooper()).postDelayed(() -> {
                    try { lm.removeUpdates(listener); } catch (Exception ignored) {}
                    if (fallback != null) evalLocation(fallback.getLatitude(), fallback.getLongitude(), "");
                    else evalLocation(0, 0, "המיקום לא הגיב");
                }, 8000);
            }
        } catch (Exception e) {
            evalLocation(0, 0, "לא הצלחנו לאתר מיקום");
        }
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        boolean granted = grantResults != null && grantResults.length > 0
                && grantResults[0] == PackageManager.PERMISSION_GRANTED;
        if (requestCode == CAMERA_REQ) {
            if (granted) launchScanner();
            else deliverScanError("denied");
        } else if (requestCode == LOCATION_REQ) {
            if (granted) deliverLocation();
            else evalLocation(0, 0, "אין הרשאת מיקום");
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == SCAN_REQ) {
            String code = data != null
                    ? data.getStringExtra(BarcodeScannerActivity.EXTRA_CODE) : null;
            if (resultCode == RESULT_OK && code != null && !code.isEmpty()) {
                if (webView != null) {
                    webView.evaluateJavascript(
                            "if(window.__onBarcode)window.__onBarcode("
                                    + JSONObject.quote(code) + ");", null);
                }
            } else {
                String err = data != null
                        ? data.getStringExtra(BarcodeScannerActivity.EXTRA_ERROR) : null;
                deliverScanError(err != null ? err : "cancelled");
            }
        }
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        UpdateCheckJobService.schedule(this);
        maybeAskUpdateNotifications();
        requestWindowFeature(Window.FEATURE_NO_TITLE);
        webView = new WebView(this);
        webView.setBackgroundColor(0xFF2A1A12);
        setContentView(webView);
        WebSettings s = webView.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setAllowFileAccess(true);
        s.setLoadWithOverviewMode(true);
        s.setUseWideViewPort(true);
        s.setBuiltInZoomControls(false);
        s.setSupportZoom(false);
        webView.addJavascriptInterface(new Bridge(), "AndroidBridge");
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                try {
                    Uri uri = request.getUrl();
                    if (uri != null && "app.bayit.local".equals(uri.getHost())) {
                        String path = uri.getPath();
                        if (path == null || "/".equals(path)) path = "/index.html";
                        String asset = path.startsWith("/") ? path.substring(1) : path;
                        String mime = asset.endsWith(".html") ? "text/html"
                                : asset.endsWith(".js") ? "application/javascript"
                                : asset.endsWith(".css") ? "text/css" : "application/octet-stream";
                        InputStream in = getAssets().open(asset);
                        Map<String, String> headers = new HashMap<>();
                        headers.put("Access-Control-Allow-Origin", "*");
                        return new WebResourceResponse(mime, "UTF-8", 200, "OK", headers, in);
                    }
                } catch (Exception ignored) {}
                return null;
            }
            @Override
            public void onPageFinished(WebView view, String url) { pageLoaded = true; }
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                if (url != null && (url.startsWith("http://") || url.startsWith("https://"))
                        && !url.contains("app.bayit.local")) {
                    try {
                        startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
                        return true;
                    } catch (Exception ignored) { return false; }
                }
                return false;
            }
        });
        webView.setWebChromeClient(new WebChromeClient());
        if (savedInstanceState != null) webView.restoreState(savedInstanceState);
        else webView.loadUrl(APP_ORIGIN + "/index.html");
    }

    @Override
    public void onBackPressed() {
        if (webView == null || !pageLoaded) { super.onBackPressed(); return; }
        webView.evaluateJavascript("window.appBack&&appBack()", value -> {
            if (!"true".equals(value) && !isFinishing()) super.onBackPressed();
        });
    }

    @Override
    protected void onPause() {
        super.onPause();
        if (webView != null) webView.onPause();
    }
    @Override
    protected void onResume() {
        if (webView != null) webView.onResume();
        super.onResume();
        if (webView != null) {
            webView.evaluateJavascript("window.__onAppResume&&window.__onAppResume()", null);
        }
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
