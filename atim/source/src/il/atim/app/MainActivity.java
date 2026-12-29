package il.atim.app;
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
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.util.Base64;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.webkit.WebChromeClient;
import android.webkit.JsResult;
import android.webkit.JsPromptResult;
import android.app.AlertDialog;
import android.content.SharedPreferences;
import android.widget.EditText;
import org.json.JSONObject;
import java.io.*;
import java.util.Locale;

public class MainActivity extends Activity {
    private WebView web;
    private static final String ORIGIN = "https://app.local"; // original origin: keeps pre-1.3.0 localStorage data
    private TextToSpeech tts;
    private boolean ttsReady = false;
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
                Uri uri = Uri.parse("content://il.atim.app.apkprovider/" + apkFile(name).getName());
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
        @JavascriptInterface public boolean notificationsEnabled() {
            android.app.NotificationManager nm = (android.app.NotificationManager) getSystemService(NOTIFICATION_SERVICE);
            return nm != null && nm.areNotificationsEnabled();
        }
        @JavascriptInterface public void openUrl(String url) {
            try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url))); } catch (Exception ignored) {}
        }
        @JavascriptInterface public void shareText(String text) {
            try {
                Intent i = new Intent(Intent.ACTION_SEND);
                i.setType("text/plain"); i.putExtra(Intent.EXTRA_TEXT, text);
                startActivity(Intent.createChooser(i, "שיתוף"));
            } catch (Exception ignored) {}
        }
        // Legacy bridge expected by the original Atim web app.
        @JavascriptInterface public int versionCode() {
            try { return (int) getPackageManager().getPackageInfo(getPackageName(), 0).getLongVersionCode(); }
            catch (Exception e) { return 5; }
        }
        // Share the installed APK itself (no user data): copy sourceDir to cache, share via provider.
        @JavascriptInterface public String shareApk() {
            try {
                File src = new File(getApplicationInfo().sourceDir);
                File dir = new File(getCacheDir(), "updates"); dir.mkdirs();
                String vn = getPackageManager().getPackageInfo(getPackageName(), 0).versionName;
                File dst = new File(dir, "atim-" + vn + ".apk");
                try (InputStream in = new FileInputStream(src); OutputStream out = new FileOutputStream(dst)) {
                    byte[] buf = new byte[65536]; int n;
                    while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
                }
                Uri uri = Uri.parse("content://il.atim.app.apkprovider/" + dst.getName());
                Intent i = new Intent(Intent.ACTION_SEND);
                i.setType("application/vnd.android.package-archive");
                i.putExtra(Intent.EXTRA_STREAM, uri);
                i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                runOnUiThread(() -> startActivity(Intent.createChooser(i, "שיתוף מים טהורים")));
                return "ok";
            } catch (Exception e) { return "err:" + e.getMessage(); }
        }
        @JavascriptInterface public void setReminders(String jsonTimes) {
            try {
                org.json.JSONArray arr = new org.json.JSONArray(jsonTimes);
                long[] times = new long[arr.length()];
                for (int i = 0; i < arr.length(); i++) times[i] = arr.optLong(i);
                ReminderReceiver.scheduleAll(MainActivity.this, times);
            } catch (Exception ignored) {}
        }
        @JavascriptInterface public void clearReminders() { ReminderReceiver.clearAll(MainActivity.this); }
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
        // Encrypted couple sync: native side stores only the hashed channel
        // (never the pairing secret) for the discreet background check.
        @JavascriptInterface public void setSyncChannel(String channel, String device, String handledHash) {
            SharedPreferences p = getSharedPreferences("atim_sync", MODE_PRIVATE);
            p.edit().putString("channel", channel).putString("device", device)
                    .putString("handledHash", handledHash == null ? "" : handledHash).apply();
            SyncCheckJobService.schedule(MainActivity.this);
            requestNotifyPermission();
        }
        @JavascriptInterface public void clearSyncChannel() {
            getSharedPreferences("atim_sync", MODE_PRIVATE).edit().clear().apply();
            SyncCheckJobService.cancel(MainActivity.this);
        }
        // Hebrew text-to-speech for verse reading; utterance id echoes back to JS.
        @JavascriptInterface public String speak(String text, String utteranceId, float rate) {
            if (tts == null || !ttsReady) return "not-ready";
            runOnUiThread(() -> {
                tts.setSpeechRate(rate <= 0 ? 0.85f : rate);
                Bundle params = new Bundle();
                tts.speak(text, TextToSpeech.QUEUE_FLUSH, params, utteranceId);
            });
            return "ok";
        }
        @JavascriptInterface public void stopSpeak() {
            runOnUiThread(() -> { if (tts != null) tts.stop(); });
        }
        @JavascriptInterface public boolean ttsAvailable() { return ttsReady; }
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

    @Override protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        UpdateCheckJobService.schedule(this);
        tts = new TextToSpeech(this, status -> {
            if (status == TextToSpeech.SUCCESS) {
                int r = tts.setLanguage(new Locale("he", "IL"));
                ttsReady = r != TextToSpeech.LANG_MISSING_DATA && r != TextToSpeech.LANG_NOT_SUPPORTED;
                tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                    @Override public void onStart(String id) { js("window.__ttsStart&&__ttsStart(" + q(id) + ")"); }
                    @Override public void onDone(String id) { js("window.__ttsDone&&__ttsDone(" + q(id) + ")"); }
                    @Override public void onError(String id) { js("window.__ttsDone&&__ttsDone(" + q(id) + ")"); }
                });
            }
            js("window.__ttsReady&&__ttsReady(" + ttsReady + ")");
        });
        web = new WebView(this);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        Bridge bridge = new Bridge();
        web.addJavascriptInterface(bridge, "AndroidBridge");
        web.addJavascriptInterface(bridge, "Android");
        // Without a WebChromeClient, JS confirm/prompt die silently in WebView
        // (this broke backup restore on the other device). Provide real dialogs.
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onJsAlert(WebView v, String url, String msg, JsResult result) {
                new AlertDialog.Builder(MainActivity.this).setMessage(msg)
                        .setPositiveButton("אישור", (d, w) -> result.confirm())
                        .setOnCancelListener(d -> result.cancel()).show();
                return true;
            }
            @Override public boolean onJsConfirm(WebView v, String url, String msg, JsResult result) {
                new AlertDialog.Builder(MainActivity.this).setMessage(msg)
                        .setPositiveButton("אישור", (d, w) -> result.confirm())
                        .setNegativeButton("ביטול", (d, w) -> result.cancel())
                        .setOnCancelListener(d -> result.cancel()).show();
                return true;
            }
            @Override public boolean onJsPrompt(WebView v, String url, String msg, String def, JsPromptResult result) {
                EditText input = new EditText(MainActivity.this);
                new AlertDialog.Builder(MainActivity.this).setMessage(msg).setView(input)
                        .setPositiveButton("אישור", (d, w) -> result.confirm(input.getText().toString()))
                        .setNegativeButton("ביטול", (d, w) -> result.cancel())
                        .setOnCancelListener(d -> result.cancel()).show();
                return true;
            }
        });
        web.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest req) {
                Uri uri = req.getUrl();
                if (!"app.local".equals(uri.getHost()) && !"app.atim.local".equals(uri.getHost())) return null; // atim.local only for one-time data migration
                String path = uri.getPath(); if (path == null || path.equals("/")) path = "/index.html";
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

    @Override protected void onDestroy() {
        if (tts != null) { tts.stop(); tts.shutdown(); }
        super.onDestroy();
    }

    @Override public void onBackPressed() {
        if (web != null) {
            web.evaluateJavascript("(window.__handleBack?window.__handleBack():false)", value -> {
                if (!"true".equals(value)) finish();
            });
        } else finish();
    }
}
