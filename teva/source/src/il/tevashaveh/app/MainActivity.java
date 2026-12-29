package il.tevashaveh.app;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.provider.MediaStore;
import android.provider.Settings;
import android.util.Base64;
import android.view.Window;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

/**
 * קנייה אורגנית shell: a WebView over assets/index.html plus the window.Android
 * bridge. Feed downloads/parsing run natively in FeedClient (the chain
 * servers do not send CORS headers, and cerberus needs a cookie session).
 *
 * Async feed calls (feedList / feedSyncStore / feedStores) deliver their JSON
 * result chunked as base64 of UTF-8:
 *   window.__feedChunk(cbId, base64Chunk, isLast)
 * JS concatenates the chunks, base64-decodes and JSON.parses.
 */
public class MainActivity extends Activity {
    private WebView webView;
    private boolean pageLoaded = false;
    private ValueCallback<Uri[]> fileCallback;
    private static final int FILE_REQ = 1001;
    private static final int CAMERA_REQ = 1002;
    private static final int NOTIFY_REQ = 1003;
    private static final int SCAN_REQ = 1004;
    private static final int CHUNK_CHARS = 180 * 1024;
    private static final int LOCATION_REQ = 1005;

    public class Bridge {
        /** Real installed version for the diagnostics screen. */
        @JavascriptInterface
        public String appVersion() {
            try {
                android.content.pm.PackageInfo pi =
                        getPackageManager().getPackageInfo(getPackageName(), 0);
                long code = Build.VERSION.SDK_INT >= 28
                        ? pi.getLongVersionCode() : pi.versionCode;
                return pi.versionName + " (" + code + ")";
            } catch (Exception e) {
                return "unknown";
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
                    String name = "KniyaOrganit" + (version == null || version.isEmpty()
                            ? "" : "-" + version) + ".apk";
                    java.io.File dst = new java.io.File(dir, name);
                    try (java.io.FileInputStream in = new java.io.FileInputStream(src);
                         java.io.FileOutputStream out = new java.io.FileOutputStream(dst)) {
                        byte[] buf = new byte[65536];
                        int n;
                        while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
                    }
                    Uri uri = Uri.parse("content://il.tevashaveh.app.shareprovider/shared/" + name);
                    runOnUiThread(() -> {
                        try {
                            Intent i = new Intent(Intent.ACTION_SEND);
                            i.setType("application/vnd.android.package-archive");
                            i.putExtra(Intent.EXTRA_STREAM, uri);
                            i.putExtra(Intent.EXTRA_SUBJECT, "קנייה אורגנית");
                            i.putExtra(Intent.EXTRA_TEXT,
                                    "קנייה אורגנית — קובץ התקנה. פתחו והתקינו.");
                            i.setClipData(android.content.ClipData.newRawUri("קנייה אורגנית", uri));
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
                i.putExtra(Intent.EXTRA_SUBJECT, "קנייה אורגנית");
                i.putExtra(Intent.EXTRA_TEXT, "קנייה אורגנית — קישור עדכון רשמי: https://raw.githubusercontent.com/hillelitzkovitz-source/Hillel-Apps/main/teva/version.json");
                startActivity(Intent.createChooser(i, "שתף את האפליקציה"));
            } catch (Exception e) {
                Toast.makeText(MainActivity.this, "השיתוף נכשל", Toast.LENGTH_SHORT).show();
            }
        }

        @JavascriptInterface
        public void vibrate(int ms) {
            try {
                Vibrator v = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
                if (v != null) {
                    v.vibrate(VibrationEffect.createOneShot(
                            Math.max(1, ms), VibrationEffect.DEFAULT_AMPLITUDE));
                }
            } catch (Exception ignored) {}
        }

        @JavascriptInterface
        public void notify(String title, String body) {
            PriceCheckJobService.showNotification(MainActivity.this,
                    title == null ? "קנייה אורגנית" : title, body == null ? "" : body);
        }

        @JavascriptInterface
        public boolean hasNotifyPermission() {
            if (Build.VERSION.SDK_INT < 33) return true;
            return checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)
                    == PackageManager.PERMISSION_GRANTED;
        }

        @JavascriptInterface
        public void requestNotifyPermission() {
            runOnUiThread(() -> {
                try {
                    if (Build.VERSION.SDK_INT >= 33 && !hasNotifyPermission()) {
                        requestPermissions(
                                new String[]{Manifest.permission.POST_NOTIFICATIONS}, NOTIFY_REQ);
                    }
                } catch (Exception ignored) {}
            });
        }


        /** One-shot GPS/network location -> window.__onLocation(lat, lon, error) */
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

        @JavascriptInterface
        public void shareText(String text) {
            runOnUiThread(() -> {
                try {
                    Intent i = new Intent(Intent.ACTION_SEND);
                    i.setType("text/plain");
                    i.putExtra(Intent.EXTRA_TEXT, text == null ? "" : text);
                    startActivity(Intent.createChooser(i, "שיתוף"));
                } catch (Exception ignored) {}
            });
        }

        /** Save a text file to Downloads. Returns "ok:Downloads/<name>" or "error". */
        @JavascriptInterface
        public String saveTextFile(String name, String content) {
            try {
                String safe = (name == null || name.isEmpty()) ? "teva-shaveh.json"
                        : name.replaceAll("[^A-Za-z0-9._-]", "_");
                byte[] bytes = content == null ? new byte[0]
                        : content.getBytes(StandardCharsets.UTF_8);
                if (Build.VERSION.SDK_INT >= 29) {
                    ContentValues cv = new ContentValues();
                    cv.put(MediaStore.Downloads.DISPLAY_NAME, safe);
                    cv.put(MediaStore.Downloads.MIME_TYPE,
                            safe.endsWith(".json") ? "application/json" : "text/plain");
                    cv.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
                    Uri uri = getContentResolver().insert(
                            MediaStore.Downloads.EXTERNAL_CONTENT_URI, cv);
                    if (uri == null) return "error";
                    try (OutputStream out = getContentResolver().openOutputStream(uri)) {
                        if (out == null) return "error";
                        out.write(bytes);
                    }
                    return "ok:Downloads/" + safe;
                }
                File dir = getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
                if (dir == null) return "error";
                if (!dir.exists()) dir.mkdirs();
                File f = new File(dir, safe);
                try (FileOutputStream out = new FileOutputStream(f)) {
                    out.write(bytes);
                }
                return "ok:" + f.getAbsolutePath();
            } catch (Exception e) {
                return "error";
            }
        }

        @JavascriptInterface
        public boolean openExternal(String url) {
            try {
                Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
                i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(i);
                return true;
            } catch (Exception e) {
                return false;
            }
        }

        @JavascriptInterface
        public void openAppSettings() {
            runOnUiThread(() -> {
                try {
                    Intent i = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                            Uri.parse("package:" + getPackageName()));
                    i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    startActivity(i);
                } catch (Exception e) {
                    try { startActivity(new Intent(Settings.ACTION_SETTINGS)); }
                    catch (Exception ignored) {}
                }
            });
        }

        // ---------------------------------------------------- APK self-update

        private File apkFile(String name) {
            String safe = (name == null || name.isEmpty()) ? "update.apk"
                    : name.replaceAll("[^A-Za-z0-9._-]", "_");
            if (!safe.endsWith(".apk")) safe += ".apk";
            File dir = new File(getCacheDir(), "updates");
            if (!dir.exists()) dir.mkdirs();
            return new File(dir, safe);
        }

        @JavascriptInterface
        public boolean canInstallApks() {
            try {
                if (Build.VERSION.SDK_INT >= 26) {
                    return getPackageManager().canRequestPackageInstalls();
                }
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
            try {
                try (FileOutputStream out = new FileOutputStream(apkFile(name), false)) {
                    // truncate/create
                }
                return "ok";
            } catch (Exception e) {
                return "error:" + e.getMessage();
            }
        }

        @JavascriptInterface
        public String appendApkChunk(String name, String base64Chunk) {
            try {
                byte[] bytes = Base64.decode(base64Chunk, Base64.DEFAULT);
                try (FileOutputStream out = new FileOutputStream(apkFile(name), true)) {
                    out.write(bytes);
                }
                return "ok";
            } catch (Exception e) {
                return "error:" + e.getMessage();
            }
        }

        @JavascriptInterface
        public String installSavedApk(final String name) {
            try {
                File f = apkFile(name);
                if (!f.exists() || f.length() == 0) return "error:missing";
                final Uri uri = Uri.parse(
                        "content://il.tevashaveh.app.apkprovider/" + f.getName());
                runOnUiThread(() -> {
                    try {
                        Intent i = new Intent(Intent.ACTION_VIEW);
                        i.setDataAndType(uri, "application/vnd.android.package-archive");
                        i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION
                                | Intent.FLAG_ACTIVITY_NEW_TASK);
                        startActivity(i);
                    } catch (Exception e) {
                        Toast.makeText(MainActivity.this,
                                "לא ניתן לפתוח את ההתקנה", Toast.LENGTH_LONG).show();
                    }
                });
                return "ok";
            } catch (Exception e) {
                return "error:" + e.getMessage();
            }
        }

        // ------------------------------------------------------- barcode scan

        @JavascriptInterface
        public boolean hasNativeScanner() { return true; }

        /** Result: window.__onBarcode(code); failure: window.__onBarcodeError(kind). */
        @JavascriptInterface
        public void startBarcodeScan() {
            runOnUiThread(() -> {
                if (checkSelfPermission(Manifest.permission.CAMERA)
                        == PackageManager.PERMISSION_GRANTED) {
                    launchScanner();
                    return;
                }
                // Hebrew rationale first, then the system permission dialog.
                new AlertDialog.Builder(MainActivity.this)
                        .setTitle("סריקת ברקוד")
                        .setMessage("כדי לסרוק ברקוד של מוצר, קנייה אורגנית צריכה גישה למצלמה. "
                                + "התמונה לא נשמרת ולא נשלחת לשום מקום — הזיהוי נעשה במכשיר עצמו. "
                                + "תמיד אפשר גם להקליד את הברקוד ידנית.")
                        .setPositiveButton("המשך", (d, w) -> {
                            getSharedPreferences("scan", MODE_PRIVATE).edit()
                                    .putBoolean("cameraAsked", true).apply();
                            requestPermissions(
                                    new String[]{Manifest.permission.CAMERA}, CAMERA_REQ);
                        })
                        .setNegativeButton("ביטול", (d, w) -> deliverScanError("cancelled"))
                        .setOnCancelListener(d -> deliverScanError("cancelled"))
                        .show();
            });
        }

        // ------------------------------------------------------------ feeds

        /** Async: window.__feedChunk(cbId, base64Chunk, isLast) with {ok, files, error}. */
        @JavascriptInterface
        public void feedList(final String adapter, final String username,
                             final String storeId, final String cbId) {
            new Thread(() -> deliverFeedResult(cbId,
                    FeedClient.list(adapter, username, storeId))).start();
        }

        /** Async: {ok, items, promos, error}. Either URL may be "". */
        @JavascriptInterface
        public void feedSyncStore(final String adapter, final String username,
                                  final String priceUrl, final String promoUrl,
                                  final String cbId) {
            new Thread(() -> deliverFeedResult(cbId,
                    FeedClient.syncStore(adapter, username, priceUrl, promoUrl))).start();
        }

        /** Async: {ok, stores, error}. */
        @JavascriptInterface
        public void feedStores(final String adapter, final String username,
                               final String storesUrl, final String cbId) {
            new Thread(() -> deliverFeedResult(cbId,
                    FeedClient.stores(adapter, username, storesUrl))).start();
        }

        /** Async: {ok, items, error} — live nizat.com search (public page). */
        @JavascriptInterface
        public void feedNizat(final String query, final String cbId) {
            new Thread(() -> deliverFeedResult(cbId,
                    FeedClient.nizatSearch(query))).start();
        }

        // ------------------------------------------------- background watch

        /** Store the watch config and (re)schedule the periodic price check. */
        @JavascriptInterface
        public String saveBgConfig(String json) {
            try {
                if (json == null || json.isEmpty()) return "error";
                JSONObject cfg = new JSONObject(json); // validate before storing
                // Union the seen-promo keys with the stored config: the JS
                // side rewrites this config often and must not erase keys
                // the background job recorded (that re-alerted promos).
                try {
                    String old = getSharedPreferences(PriceCheckJobService.PREFS, MODE_PRIVATE)
                            .getString(PriceCheckJobService.KEY_CONFIG, "");
                    if (old != null && !old.isEmpty()) {
                        org.json.JSONArray oldSeen = new JSONObject(old).optJSONArray("seen");
                        org.json.JSONArray newSeen = cfg.optJSONArray("seen");
                        java.util.LinkedHashSet<String> union = new java.util.LinkedHashSet<>();
                        if (newSeen != null) for (int i = 0; i < newSeen.length(); i++)
                            union.add(newSeen.optString(i, ""));
                        if (oldSeen != null) for (int i = 0; i < oldSeen.length(); i++)
                            union.add(oldSeen.optString(i, ""));
                        org.json.JSONArray merged = new org.json.JSONArray();
                        for (String k : union) if (!k.isEmpty()) merged.put(k);
                        while (merged.length() > 3000) merged.remove(0);
                        cfg.put("seen", merged);
                    }
                } catch (Exception ignored) {}
                getSharedPreferences(PriceCheckJobService.PREFS, MODE_PRIVATE).edit()
                        .putString(PriceCheckJobService.KEY_CONFIG, cfg.toString())
                        .apply();
                PriceCheckJobService.schedule(MainActivity.this);
                return "ok";
            } catch (Exception e) {
                return "error";
            }
        }

        /** JSON array string of alerts since last read; clears the queue. */
        @JavascriptInterface
        public String getPendingAlerts() {
            try {
                SharedPreferences prefs =
                        getSharedPreferences(PriceCheckJobService.PREFS, MODE_PRIVATE);
                String pending = prefs.getString(PriceCheckJobService.KEY_PENDING, "[]");
                prefs.edit().remove(PriceCheckJobService.KEY_PENDING).apply();
                return pending == null || pending.isEmpty() ? "[]" : pending;
            } catch (Exception e) {
                return "[]";
            }
        }
    }

    /** Deliver a feed JSON result to JS as base64 chunks (~180KB each). */
    private void deliverFeedResult(final String cbId, JSONObject result) {
        final String base64;
        try {
            String json = result == null
                    ? FeedClient.error("שגיאה לא ידועה").toString()
                    : result.toString();
            base64 = Base64.encodeToString(json.getBytes(StandardCharsets.UTF_8),
                    Base64.NO_WRAP);
        } catch (Exception e) {
            return;
        }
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

    // ------------------------------------------------------------ lifecycle

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        UpdateCheckJobService.schedule(this);
        maybeAskUpdateNotifications();
        requestWindowFeature(Window.FEATURE_NO_TITLE);
        webView = new WebView(this);
        webView.setBackgroundColor(0xFF0E1512);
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
        webView.addJavascriptInterface(new Bridge(), "Android");
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageFinished(WebView view, String url) {
                pageLoaded = true;
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                // All web links open outside; the app itself is local assets only.
                if (url != null && (url.startsWith("http://") || url.startsWith("https://"))) {
                    try {
                        startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
                        return true;
                    } catch (Exception ignored) {
                        return false;
                    }
                }
                return false;
            }
        });
        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onPermissionRequest(final PermissionRequest request) {
                // Barcode scanning is native; the WebView never needs the camera.
                runOnUiThread(() -> {
                    boolean wantsCamera = false;
                    for (String r : request.getResources()) {
                        if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(r)) {
                            wantsCamera = true;
                        }
                    }
                    if (wantsCamera && checkSelfPermission(Manifest.permission.CAMERA)
                            != PackageManager.PERMISSION_GRANTED) {
                        request.deny();
                    } else {
                        request.grant(request.getResources());
                    }
                });
            }

            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback,
                                             FileChooserParams params) {
                if (fileCallback != null) fileCallback.onReceiveValue(null);
                fileCallback = callback;
                Intent intent = new Intent(Intent.ACTION_GET_CONTENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                String[] types = params.getAcceptTypes();
                java.util.List<String> mimes = new java.util.ArrayList<>();
                if (types != null) {
                    for (String t : types) {
                        if (t != null && t.contains("/")) mimes.add(t.trim());
                    }
                }
                if (mimes.size() == 1) {
                    intent.setType(mimes.get(0));
                } else {
                    intent.setType("*/*");
                    if (!mimes.isEmpty()) {
                        intent.putExtra(Intent.EXTRA_MIME_TYPES, mimes.toArray(new String[0]));
                    }
                }
                try {
                    startActivityForResult(
                            Intent.createChooser(intent, "בחירת קובץ"), FILE_REQ);
                } catch (Exception e) {
                    fileCallback = null;
                    Toast.makeText(MainActivity.this,
                            "לא נמצאה אפליקציה לבחירת קובץ", Toast.LENGTH_SHORT).show();
                    return false;
                }
                return true;
            }
        });
        if (savedInstanceState != null) webView.restoreState(savedInstanceState);
        else webView.loadUrl("file:///android_asset/index.html");
    }

    private void launchScanner() {
        try {
            startActivityForResult(new Intent(this, BarcodeScannerActivity.class), SCAN_REQ);
        } catch (Exception e) {
            deliverScanError("unsupported");
        }
    }

    private void deliverScanError(String kind) {
        if (webView != null) {
            webView.evaluateJavascript(
                    "if(window.__onBarcodeError)window.__onBarcodeError("
                            + JSONObject.quote(kind) + ");", null);
        }
    }

    private void evalLocation(double lat, double lon, String err) {
        final String js = "window.__onLocation&&window.__onLocation(" + lat + "," + lon + ","
                + JSONObject.quote(err == null ? "" : err) + ")";
        runOnUiThread(() -> { try { webView.evaluateJavascript(js, null); } catch (Exception ignored) {} });
    }

    @SuppressWarnings("MissingPermission")
    private void deliverLocation() {
        try {
            LocationManager lm = (LocationManager) getSystemService(Context.LOCATION_SERVICE);
            Location best = null;
            for (String provider : new String[]{LocationManager.GPS_PROVIDER,
                    LocationManager.NETWORK_PROVIDER, LocationManager.PASSIVE_PROVIDER}) {
                try {
                    Location l = lm.getLastKnownLocation(provider);
                    if (l != null && (best == null || l.getTime() > best.getTime())) best = l;
                } catch (Exception ignored) {}
            }
            if (best != null && System.currentTimeMillis() - best.getTime() < 10 * 60 * 1000) {
                evalLocation(best.getLatitude(), best.getLongitude(), "");
                return;
            }
            final LocationListener listener = new LocationListener() {
                @Override public void onLocationChanged(Location l) {
                    try { lm.removeUpdates(this); } catch (Exception ignored) {}
                    evalLocation(l.getLatitude(), l.getLongitude(), "");
                }
            };
            boolean asked = false;
            for (String provider : new String[]{LocationManager.GPS_PROVIDER,
                    LocationManager.NETWORK_PROVIDER}) {
                try {
                    if (lm.isProviderEnabled(provider)) {
                        lm.requestLocationUpdates(provider, 0, 0, listener);
                        asked = true;
                    }
                } catch (Exception ignored) {}
            }
            if (!asked) {
                if (best != null) evalLocation(best.getLatitude(), best.getLongitude(), "");
                else evalLocation(0, 0, "המיקום כבוי במכשיר");
                return;
            }
            final Location fallback = best;
            new android.os.Handler(getMainLooper()).postDelayed(() -> {
                try { lm.removeUpdates(listener); } catch (Exception ignored) {}
                /* timeout חייב לענות ל־JS, אחרת ״מאתר מיקום…״ נתקע לנצח */
                if (fallback != null) evalLocation(fallback.getLatitude(), fallback.getLongitude(), "");
                else evalLocation(0, 0, "המיקום לא הגיב");
            }, 8000);
        } catch (Exception e) {
            evalLocation(0, 0, "לא הצלחנו לאתר מיקום");
        }
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions,
                                           int[] results) {
        super.onRequestPermissionsResult(requestCode, permissions, results);
        if (requestCode == LOCATION_REQ) {
            boolean granted = false;
            for (int r : results) if (r == PackageManager.PERMISSION_GRANTED) granted = true;
            if (granted) deliverLocation();
            else evalLocation(0, 0, "לא אושרה הרשאת מיקום");
            return;
        }
        if (requestCode != CAMERA_REQ) return;
        if (results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED) {
            launchScanner();
            return;
        }
        boolean askedBefore = getSharedPreferences("scan", MODE_PRIVATE)
                .getBoolean("cameraAsked", false);
        boolean permanent = askedBefore
                && !shouldShowRequestPermissionRationale(Manifest.permission.CAMERA);
        if (permanent) {
            // Permanently denied: offer the app settings page directly.
            new AlertDialog.Builder(this)
                    .setTitle("הרשאת מצלמה חסומה")
                    .setMessage("הרשאת המצלמה חסומה לקנייה אורגנית. אפשר לאפשר אותה בהגדרות ← "
                            + "אפליקציות ← קנייה אורגנית ← הרשאות ← מצלמה. "
                            + "בינתיים אפשר להקליד את הברקוד ידנית.")
                    .setPositiveButton("פתח הגדרות", (d, w) -> {
                        try {
                            Intent i = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                                    Uri.parse("package:" + getPackageName()));
                            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                            startActivity(i);
                        } catch (Exception ignored) {}
                    })
                    .setNegativeButton("סגור", null)
                    .show();
        }
        deliverScanError(permanent ? "permanent" : "denied");
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == SCAN_REQ) {
            String code = data != null
                    ? data.getStringExtra(BarcodeScannerActivity.EXTRA_BARCODE) : null;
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
            return;
        }
        if (requestCode == FILE_REQ && fileCallback != null) {
            Uri[] result = null;
            if (resultCode == RESULT_OK && data != null && data.getData() != null) {
                result = new Uri[]{data.getData()};
            }
            fileCallback.onReceiveValue(result);
            fileCallback = null;
        }
    }

    @Override
    public void onBackPressed() {
        if (webView == null || !pageLoaded) {
            super.onBackPressed();
            return;
        }
        // Let the web app consume Back; exit only at its root screen.
        webView.evaluateJavascript("window.appBack&&appBack()", value -> {
            if (!"true".equals(value) && !isFinishing()) {
                super.onBackPressed();
            }
        });
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (webView != null) {
            webView.evaluateJavascript(
                    "window.__onAppResume&&window.__onAppResume()", null);
        }
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        if (webView != null) webView.saveState(outState);
    }

    @Override
    protected void onDestroy() {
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
