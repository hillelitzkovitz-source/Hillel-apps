package il.sysupdate.app;
import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageInfo;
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
import org.json.JSONObject;
import org.json.JSONArray;
import java.io.*;
import java.lang.reflect.Method;

public class MainActivity extends Activity {
    private WebView web;
    private static final String ORIGIN = "https://app.sysupdate.local";

    private void js(String code) { runOnUiThread(() -> { if (web != null) web.evaluateJavascript(code, null); }); }
    private String q(String s) { return JSONObject.quote(s == null ? "" : s); }
    private String safe(String n) { return (n == null ? "file" : n).replaceAll("[^A-Za-z0-9._-]", "_"); }

    private String sysProp(String key) {
        try {
            Class<?> c = Class.forName("android.os.SystemProperties");
            Method m = c.getMethod("get", String.class, String.class);
            Object v = m.invoke(null, key, "");
            return v == null ? "" : String.valueOf(v).trim();
        } catch (Exception e) { return ""; }
    }

    public class Bridge {
        @JavascriptInterface public String deviceInfo() {
            try {
                JSONObject o = new JSONObject();
                o.put("manufacturer", Build.MANUFACTURER);
                o.put("brand", Build.BRAND);
                o.put("model", Build.MODEL);
                o.put("device", Build.DEVICE);
                o.put("product", Build.PRODUCT);
                o.put("display", Build.DISPLAY);
                o.put("id", Build.ID);
                o.put("fingerprint", Build.FINGERPRINT);
                o.put("incremental", Build.VERSION.INCREMENTAL);
                o.put("android", Build.VERSION.RELEASE);
                o.put("sdk", Build.VERSION.SDK_INT);
                o.put("patch", Build.VERSION.SECURITY_PATCH);
                o.put("radio", Build.getRadioVersion() == null ? "" : Build.getRadioVersion());
                String csc = sysProp("ro.csc.sales_code");
                if (csc.isEmpty()) csc = sysProp("ro.boot.sales_code");
                if (csc.isEmpty()) csc = sysProp("ril.sales_code");
                if (csc.isEmpty()) csc = sysProp("ro.csc.countryiso_code");
                o.put("csc", csc);
                o.put("pdaProp", sysProp("ro.build.PDA"));
                PackageInfo pi = getPackageManager().getPackageInfo(getPackageName(), 0);
                o.put("appVersionName", pi.versionName);
                o.put("appVersionCode", pi.getLongVersionCode());
                return o.toString();
            } catch (Exception e) { return "{}"; }
        }

        // Official Samsung firmware check ONLY: GET version.xml from Samsung's
        // own FOTA server for the exact model/CSC. No proxy, no VPN, no other host.
        @JavascriptInterface public void checkFirmware(String model, String csc, String cbId) {
            new Thread(() -> {
                boolean ok = false; String out = ""; int code = 0;
                try {
                    String m = model == null ? "" : model.trim().toUpperCase();
                    String c = csc == null ? "" : csc.trim().toUpperCase();
                    if (!m.matches("SM-[A-Z0-9]+") || !c.matches("[A-Z]{3}"))
                        throw new Exception("דגם או אזור לא תקינים");
                    String url = "https://fota-cloud-dn.ospserver.net/firmware/" + c + "/" + m + "/version.xml";
                    java.net.HttpURLConnection conn =
                        (java.net.HttpURLConnection) new java.net.URL(url).openConnection();
                    conn.setConnectTimeout(12000); conn.setReadTimeout(20000);
                    conn.setRequestProperty("User-Agent", "SAMSUNG-Android");
                    code = conn.getResponseCode();
                    InputStream in = code >= 200 && code < 300 ? conn.getInputStream() : conn.getErrorStream();
                    StringBuilder sb = new StringBuilder();
                    if (in != null) try (BufferedReader r = new BufferedReader(new InputStreamReader(in, "UTF-8"))) {
                        char[] buf = new char[8192]; int n;
                        while ((n = r.read(buf)) > 0) { sb.append(buf, 0, n); if (sb.length() > 200000) break; }
                    }
                    out = sb.toString(); ok = code >= 200 && code < 300;
                    if (ok && !out.contains("<latest")) { ok = false; out = "no-latest"; }
                } catch (Exception e) { out = String.valueOf(e.getMessage()); }
                js("window.__fwResult&&__fwResult(" + q(cbId) + "," + ok + "," + code + "," + q(out) + ")");
            }).start();
        }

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
                Uri uri = Uri.parse("content://il.sysupdate.app.apkprovider/" + apkFile(name).getName());
                Intent i = new Intent(Intent.ACTION_VIEW);
                i.setDataAndType(uri, "application/vnd.android.package-archive");
                i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(i); return "ok";
            } catch (Exception e) { return "err:" + e.getMessage(); }
        }

        // Native update download: parallel small parts, retries, real progress.
        private volatile String updState = "idle";
        private volatile long updGot = 0, updTotal = 0;
        private volatile String updError = "";
        @JavascriptInterface public String updateStatus() {
            try { JSONObject o = new JSONObject();
                o.put("state", updState); o.put("got", updGot); o.put("total", updTotal);
                o.put("error", updError); return o.toString();
            } catch (Exception e) { return "{\"state\":\"error\"}"; }
        }
        @JavascriptInterface public String startUpdateDownload(String urlsJson, String sha256, long totalB64) {
            if ("downloading".equals(updState) || "verifying".equals(updState)) return "busy";
            updState = "downloading"; updGot = 0; updTotal = totalB64; updError = "";
            new Thread(() -> {
                try {
                    JSONArray arr = new JSONArray(urlsJson);
                    int n = arr.length();
                    File dir = new File(getCacheDir(), "updates"); dir.mkdirs();
                    File[] parts = new File[n];
                    String[] errs = new String[n];
                    java.util.concurrent.ExecutorService pool =
                        java.util.concurrent.Executors.newFixedThreadPool(Math.min(6, n));
                    java.util.concurrent.CountDownLatch latch = new java.util.concurrent.CountDownLatch(n);
                    for (int i = 0; i < n; i++) {
                        final int idx = i; final String url = arr.getString(i);
                        parts[idx] = new File(dir, "upd-part" + idx + ".b64");
                        pool.execute(() -> {
                            try { downloadPart(url, parts[idx]); }
                            catch (Exception e) { errs[idx] = String.valueOf(e.getMessage()); }
                            latch.countDown();
                        });
                    }
                    latch.await(); pool.shutdown();
                    for (int i = 0; i < n; i++)
                        if (errs[i] != null) throw new Exception("חלק " + (i+1) + " נכשל: " + errs[i]);
                    updState = "verifying";
                    File apk = apkFile("sysupdate-app.apk");
                    java.security.MessageDigest md = java.security.MessageDigest.getInstance("SHA-256");
                    try (FileOutputStream out = new FileOutputStream(apk)) {
                        StringBuilder carry = new StringBuilder();
                        byte[] buf = new byte[65536];
                        for (File part : parts) {
                            try (InputStream in = new FileInputStream(part)) {
                                int r; while ((r = in.read(buf)) > 0) {
                                    for (int k = 0; k < r; k++) {
                                        char ch = (char) buf[k];
                                        if (!Character.isWhitespace(ch)) carry.append(ch);
                                    }
                                    int usable = (carry.length() / 4) * 4;
                                    if (usable > 4) {
                                        String chunk = carry.substring(0, usable - 4);
                                        carry.delete(0, usable - 4);
                                        byte[] dec = Base64.decode(chunk, Base64.DEFAULT);
                                        out.write(dec); md.update(dec);
                                    }
                                }
                            }
                            part.delete();
                        }
                        if (carry.length() > 0) {
                            byte[] dec = Base64.decode(carry.toString(), Base64.DEFAULT);
                            out.write(dec); md.update(dec);
                        }
                    }
                    StringBuilder hex = new StringBuilder();
                    for (byte b : md.digest()) hex.append(String.format("%02x", b));
                    if (sha256 != null && !sha256.isEmpty() && !hex.toString().equalsIgnoreCase(sha256))
                        throw new Exception("אימות העדכון נכשל — הקובץ פגום");
                    updState = "done";
                } catch (Exception e) {
                    updError = String.valueOf(e.getMessage()); updState = "error";
                }
            }).start();
            return "ok";
        }
        private void downloadPart(String url, File dest) throws Exception {
            Exception last = null;
            for (int attempt = 0; attempt < 5; attempt++) {
                long before = 0;
                try {
                    String u = url + (url.contains("?") ? "&" : "?") + "t=" + System.currentTimeMillis();
                    java.net.HttpURLConnection c = (java.net.HttpURLConnection) new java.net.URL(u).openConnection();
                    c.setConnectTimeout(15000); c.setReadTimeout(30000);
                    c.setRequestProperty("User-Agent", "SysUpdateApp updater");
                    int code = c.getResponseCode();
                    if (code < 200 || code >= 300) throw new Exception("HTTP " + code);
                    try (InputStream in = c.getInputStream();
                         FileOutputStream out = new FileOutputStream(dest)) {
                        byte[] buf = new byte[32768]; int r;
                        while ((r = in.read(buf)) > 0) {
                            out.write(buf, 0, r); before += r;
                            synchronized (this) { updGot += r; }
                        }
                    }
                    if (before == 0) throw new Exception("חלק ריק");
                    return;
                } catch (Exception e) {
                    last = e;
                    synchronized (this) { updGot = Math.max(0, updGot - before); }
                    try { Thread.sleep(800L * (attempt + 1)); } catch (InterruptedException ignored) {}
                }
            }
            throw last == null ? new Exception("הורדה נכשלה") : last;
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
        @JavascriptInterface public boolean notificationsEnabled() {
            android.app.NotificationManager nm = (android.app.NotificationManager) getSystemService(NOTIFICATION_SERVICE);
            return nm != null && nm.areNotificationsEnabled();
        }
        @JavascriptInterface public void openUrl(String url) {
            try {
                Uri u = Uri.parse(url);
                String h = u.getHost() == null ? "" : u.getHost();
                if (!h.endsWith("samsung.com") && !h.endsWith("samsungmobile.com")) return;
                startActivity(new Intent(Intent.ACTION_VIEW, u));
            } catch (Exception ignored) {}
        }
        @JavascriptInterface public void shareApk() { ApkShare.share(MainActivity.this); }
        @JavascriptInterface public void shareText(String text) {
            try {
                Intent i = new Intent(Intent.ACTION_SEND);
                i.setType("text/plain"); i.putExtra(Intent.EXTRA_TEXT, text);
                startActivity(Intent.createChooser(i, "שיתוף"));
            } catch (Exception ignored) {}
        }
        @JavascriptInterface public void copyText(String text) {
            runOnUiThread(() -> {
                android.content.ClipboardManager cm =
                    (android.content.ClipboardManager) getSystemService(CLIPBOARD_SERVICE);
                if (cm != null) cm.setPrimaryClip(android.content.ClipData.newPlainText("sysupdate", text));
            });
        }
    }

    @Override protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        UpdateCheckJobService.schedule(this);
        web = new WebView(this);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        web.addJavascriptInterface(new Bridge(), "AndroidBridge");
        web.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest req) {
                Uri uri = req.getUrl();
                if (!"app.sysupdate.local".equals(uri.getHost())) return null;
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
