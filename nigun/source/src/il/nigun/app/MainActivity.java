package il.nigun.app;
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
import android.webkit.WebChromeClient;
import android.database.Cursor;
import android.provider.MediaStore;
import android.content.ContentUris;
import org.json.JSONObject;
import org.json.JSONArray;
import java.io.*;
import java.lang.reflect.Method;

public class MainActivity extends Activity {
    private WebView web;
    private static final String ORIGIN = "https://app.nigun.local";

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
                Uri uri = Uri.parse("content://il.nigun.app.apkprovider/" + apkFile(name).getName());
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
                    File apk = apkFile("nigun-app.apk");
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
                    c.setRequestProperty("User-Agent", "NigunApp updater");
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
                if (!"https".equals(u.getScheme())) return;
                startActivity(new Intent(Intent.ACTION_VIEW, u));
            } catch (Exception ignored) {}
        }

        // Fetch public text (YouTube channel RSS / oEmbed) without CORS limits.

        @JavascriptInterface public void notifyEvent(String title, String text) {
            try {
                android.app.NotificationManager nm =
                    (android.app.NotificationManager) getSystemService(NOTIFICATION_SERVICE);
                if (nm == null || !nm.areNotificationsEnabled()) return;
                if (Build.VERSION.SDK_INT >= 26)
                    nm.createNotificationChannel(new android.app.NotificationChannel(
                        "events", "הופעות", android.app.NotificationManager.IMPORTANCE_DEFAULT));
                android.app.Notification.Builder b = Build.VERSION.SDK_INT >= 26
                    ? new android.app.Notification.Builder(MainActivity.this, "events")
                    : new android.app.Notification.Builder(MainActivity.this);
                b.setSmallIcon(android.R.drawable.ic_dialog_info)
                 .setContentTitle(title).setContentText(text).setAutoCancel(true);
                nm.notify(9200 + Math.abs(title.hashCode() % 500), b.build());
            } catch (Exception ignored) {}
        }

        @JavascriptInterface public void fetchText(String url, String cbId) {
            new Thread(() -> {
                boolean ok=false; String out=""; int code=0;
                try {
                    Uri u=Uri.parse(url); String h=u.getHost()==null?"":u.getHost();
                    if(!(h.endsWith("youtube.com")||h.endsWith("ytimg.com")||h.endsWith("googleapis.com")))
                        throw new Exception("host not allowed");
                    java.net.HttpURLConnection c=(java.net.HttpURLConnection)new java.net.URL(url).openConnection();
                    c.setConnectTimeout(12000); c.setReadTimeout(20000);
                    c.setRequestProperty("User-Agent","Mozilla/5.0 (Android) NigunApp");
                    code=c.getResponseCode();
                    InputStream in=code>=200&&code<300?c.getInputStream():c.getErrorStream();
                    StringBuilder sb=new StringBuilder();
                    if(in!=null) try(BufferedReader r=new BufferedReader(new InputStreamReader(in,"UTF-8"))){
                        char[] buf=new char[8192]; int n;
                        while((n=r.read(buf))>0){sb.append(buf,0,n); if(sb.length()>900000)break;}
                    }
                    out=sb.toString(); ok=code>=200&&code<300;
                } catch(Exception e){ out=String.valueOf(e.getMessage()); }
                js("window.__fetchResult&&__fetchResult("+q(cbId)+","+ok+","+code+","+q(out)+")");
            }).start();
        }
        @JavascriptInterface public boolean audioPermission() {
            String perm = Build.VERSION.SDK_INT>=33 ? Manifest.permission.READ_MEDIA_AUDIO
                        : Manifest.permission.READ_EXTERNAL_STORAGE;
            return checkSelfPermission(perm)==PackageManager.PERMISSION_GRANTED;
        }
        @JavascriptInterface public void requestAudioPermission() {
            runOnUiThread(() -> {
                String perm = Build.VERSION.SDK_INT>=33 ? Manifest.permission.READ_MEDIA_AUDIO
                            : Manifest.permission.READ_EXTERNAL_STORAGE;
                if(checkSelfPermission(perm)!=PackageManager.PERMISSION_GRANTED)
                    requestPermissions(new String[]{perm}, 11);
            });
        }
        // User's own music files from MediaStore, with artist/album metadata.
        @JavascriptInterface public String localSongs() {
            try {
                JSONArray arr=new JSONArray();
                String[] proj={MediaStore.Audio.Media._ID,MediaStore.Audio.Media.TITLE,
                    MediaStore.Audio.Media.ARTIST,MediaStore.Audio.Media.ALBUM,
                    MediaStore.Audio.Media.ALBUM_ID,MediaStore.Audio.Media.DURATION,
                    MediaStore.Audio.Media.YEAR};
                try(Cursor cur=getContentResolver().query(MediaStore.Audio.Media.EXTERNAL_CONTENT_URI,
                        proj, MediaStore.Audio.Media.IS_MUSIC+"!=0", null,
                        MediaStore.Audio.Media.ARTIST+" ASC, "+MediaStore.Audio.Media.ALBUM+" ASC, "+MediaStore.Audio.Media.TITLE+" ASC")){
                    if(cur!=null) while(cur.moveToNext() && arr.length()<4000){
                        JSONObject o=new JSONObject();
                        o.put("id",cur.getLong(0)); o.put("title",cur.getString(1));
                        o.put("artist",cur.getString(2)); o.put("album",cur.getString(3));
                        o.put("albumId",cur.getLong(4)); o.put("duration",cur.getLong(5));
                        o.put("year",cur.getInt(6));
                        arr.put(o);
                    }
                }
                return arr.toString();
            } catch(Exception e){ return "[]"; }
        }

        @JavascriptInterface public void playNative(String url, String title, String artist, String art, String kind) {
            String src = "local".equals(kind) ? url.replace("https://app.nigun.local/song/", "") : url;
            PlaybackService.play(MainActivity.this, src, title, artist, art, kind);
        }
        @JavascriptInterface public void nativeToggle() { PlaybackService.toggle(MainActivity.this); }
        @JavascriptInterface public void stopNative() { PlaybackService.stop(MainActivity.this); }
        @JavascriptInterface public void setWidgetState(String title, String artist, String art,
                boolean playing, String kind, String source) {
            getSharedPreferences("widget", MODE_PRIVATE).edit()
                .putString("title", title).putString("artist", artist)
                .putString("art", art).putBoolean("playing", playing)
                .putString("kind", kind).putString("source", source).apply();
            Widgets.refreshAll(MainActivity.this);
        }
        @JavascriptInterface public void setNewToday(String title, String artist, String art, int count) {
            getSharedPreferences("widget", MODE_PRIVATE).edit()
                .putString("newTitle", title).putString("newArtist", artist)
                .putInt("newCount", count).apply();
            Widgets.refreshAll(MainActivity.this);
        }
        @JavascriptInterface public void setCatalogForWidgets(String channelsJson, String radioJson) {
            getSharedPreferences("widget", MODE_PRIVATE).edit()
                .putString("channelsJson", channelsJson)
                .putString("radioJson", radioJson).apply();
            DailyUpdateJobService.schedule(MainActivity.this);
        }
        // Real offline download, only for sources the app marks as free/public-domain.
        // The file is fetched from the official source at the user's tap and kept
        // in app-private storage; nothing is redistributed.
        @JavascriptInterface public void downloadSong(String url, String fileName, String cbId) {
            new Thread(() -> {
                boolean ok=false; String out="";
                try {
                    Uri u=Uri.parse(url); String h=u.getHost()==null?"":u.getHost();
                    if(!(h.endsWith("happy.org.il")||h.endsWith("breslev.org")||h.endsWith("archive.org")))
                        throw new Exception("מקור לא מאושר להורדה");
                    java.io.File dir=new java.io.File(getFilesDir(),"downloads");
                    if(!dir.exists()) dir.mkdirs();
                    String safe=fileName.replaceAll("[^A-Za-z0-9._-]","_");
                    if(!safe.endsWith(".mp3")) safe+=".mp3";
                    java.io.File dest=new java.io.File(dir,safe);
                    java.net.HttpURLConnection c=(java.net.HttpURLConnection)new java.net.URL(url).openConnection();
                    c.setConnectTimeout(15000); c.setReadTimeout(60000);
                    c.setInstanceFollowRedirects(true);
                    c.setRequestProperty("User-Agent","Mozilla/5.0 (Android) NigunApp");
                    int code=c.getResponseCode();
                    if(code<200||code>=300) throw new Exception("HTTP "+code);
                    try(InputStream in=c.getInputStream();
                        java.io.FileOutputStream fos=new java.io.FileOutputStream(dest)){
                        byte[] buf=new byte[16384]; int n; long total=0;
                        while((n=in.read(buf))>0){fos.write(buf,0,n);total+=n;
                            if(total>60L*1024*1024) throw new Exception("קובץ גדול מדי");}
                    }
                    if(dest.length()<10000) throw new Exception("הקובץ שהתקבל קטן מדי");
                    ok=true; out=dest.getAbsolutePath();
                } catch(Exception e){ out=String.valueOf(e.getMessage()); }
                js("window.__downloadResult&&__downloadResult("+q(cbId)+","+ok+","+q(out)+")");
            }).start();
        }
        @JavascriptInterface public String downloadedFiles() {
            try {
                JSONArray arr=new JSONArray();
                java.io.File dir=new java.io.File(getFilesDir(),"downloads");
                java.io.File[] fs=dir.listFiles();
                if(fs!=null) for(java.io.File f:fs){
                    JSONObject o=new JSONObject();
                    o.put("name",f.getName()); o.put("path",f.getAbsolutePath());
                    o.put("size",f.length()); arr.put(o);
                }
                return arr.toString();
            } catch(Exception e){ return "[]"; }
        }
        @JavascriptInterface public boolean deleteDownload(String path) {
            try {
                java.io.File dir=new java.io.File(getFilesDir(),"downloads");
                java.io.File f=new java.io.File(path);
                if(!f.getCanonicalPath().startsWith(dir.getCanonicalPath())) return false;
                return f.delete();
            } catch(Exception e){ return false; }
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
                if (cm != null) cm.setPrimaryClip(android.content.ClipData.newPlainText("nigun", text));
            });
        }
    }

    @Override protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        UpdateCheckJobService.schedule(this);
        DailyUpdateJobService.schedule(this);
        web = new WebView(this);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        web.setWebChromeClient(new WebChromeClient());
        web.addJavascriptInterface(new Bridge(), "AndroidBridge");
        web.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest req) {
                Uri uri = req.getUrl();
                if (!"app.nigun.local".equals(uri.getHost())) return null;
                String path = uri.getPath(); if (path == null || path.equals("/")) path = "/index.html";
                try {
                    if (path.startsWith("/song/")) {
                        long id = Long.parseLong(path.substring(6));
                        Uri cu = ContentUris.withAppendedId(MediaStore.Audio.Media.EXTERNAL_CONTENT_URI, id);
                        InputStream in = getContentResolver().openInputStream(cu);
                        String mime = getContentResolver().getType(cu);
                        return new WebResourceResponse(mime==null?"audio/mpeg":mime, null, in);
                    }
                    if (path.startsWith("/art/")) {
                        long id = Long.parseLong(path.substring(5));
                        Uri cu = ContentUris.withAppendedId(Uri.parse("content://media/external/audio/albumart"), id);
                        InputStream in = getContentResolver().openInputStream(cu);
                        return new WebResourceResponse("image/jpeg", null, in);
                    }
                } catch (Exception e) {
                    return new WebResourceResponse("text/plain","UTF-8",new ByteArrayInputStream(new byte[0]));
                }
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
                // Stay inside the app: never bounce out to YouTube or a browser.
                return true;
            }
        });
        setContentView(web);
        web.loadUrl(ORIGIN + "/index.html");
        handleWidgetIntent(getIntent());
    }

    @Override protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleWidgetIntent(intent);
    }
    private void handleWidgetIntent(Intent intent) {
        if (intent == null) return;
        String action = intent.getStringExtra("widgetAction");
        if (action == null || action.isEmpty()) return;
        web.postDelayed(() -> js("window.__widgetAction&&__widgetAction(" + q(action) + ")"), 900);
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
