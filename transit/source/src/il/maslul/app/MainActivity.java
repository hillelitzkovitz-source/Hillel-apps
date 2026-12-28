package il.maslul.app;
import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.media.MediaPlayer;
import android.media.MediaRecorder;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.OpenableColumns;
import android.provider.Settings;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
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
import java.util.ArrayList;
import java.util.Locale;

public class MainActivity extends Activity {
    private WebView web;
    private static final String ORIGIN = "https://app.maslul.local";
    private SpeechRecognizer recognizer;
    private boolean liveWanted = false;
    private MediaRecorder recorder;
    private String recordingName = "";
    private MediaPlayer player;

    private void js(String code) { runOnUiThread(() -> { if (web != null) web.evaluateJavascript(code, null); }); }
    private String q(String s) { return JSONObject.quote(s == null ? "" : s); }
    private File audioDir() { File d = new File(getFilesDir(), "audio"); d.mkdirs(); return d; }
    private String safe(String n) { return (n == null ? "file" : n).replaceAll("[^A-Za-z0-9._-]", "_"); }

    private void startRecognizer() {
        if (!liveWanted) return;
        runOnUiThread(() -> {
            try {
                if (!SpeechRecognizer.isRecognitionAvailable(this)) {
                    js("window.__speech&&__speech('error'," + q("זיהוי דיבור אינו זמין במכשיר זה. נסה ייבוא קובץ עם מפתח אישי.") + ")");
                    liveWanted = false; return;
                }
                if (recognizer != null) { try { recognizer.destroy(); } catch (Exception ignored) {} }
                recognizer = SpeechRecognizer.createSpeechRecognizer(this);
                recognizer.setRecognitionListener(new RecognitionListener() {
                    public void onReadyForSpeech(Bundle p) { js("window.__speech&&__speech('ready','')"); }
                    public void onBeginningOfSpeech() {}
                    public void onRmsChanged(float v) { js("window.__speech&&__speech('rms','" + v + "')"); }
                    public void onBufferReceived(byte[] b) {}
                    public void onEndOfSpeech() {}
                    public void onError(int e) {
                        // 6/7 = no speech / no match: keep listening silently.
                        if (liveWanted && (e == 6 || e == 7 || e == 8)) {
                            web.postDelayed(() -> startRecognizer(), 350);
                        } else if (liveWanted) {
                            js("window.__speech&&__speech('error'," + q("שגיאת זיהוי דיבור (" + e + "). בדוק הרשאת מיקרופון ואינטרנט.") + ")");
                            liveWanted = false;
                        }
                    }
                    public void onResults(Bundle r) {
                        ArrayList<String> list = r.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
                        if (list != null && !list.isEmpty())
                            js("window.__speech&&__speech('final'," + q(list.get(0)) + ")");
                        if (liveWanted) web.postDelayed(() -> startRecognizer(), 250);
                    }
                    public void onPartialResults(Bundle r) {
                        ArrayList<String> list = r.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
                        if (list != null && !list.isEmpty())
                            js("window.__speech&&__speech('partial'," + q(list.get(0)) + ")");
                    }
                    public void onEvent(int t, Bundle p) {}
                });
                Intent i = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
                i.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
                i.putExtra(RecognizerIntent.EXTRA_LANGUAGE, "he-IL");
                i.putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, "he-IL");
                i.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
                i.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1);
                i.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, 1800);
                i.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS, 1200);
                recognizer.startListening(i);
            } catch (Exception e) {
                js("window.__speech&&__speech('error'," + q("לא ניתן להפעיל זיהוי דיבור: " + e.getMessage()) + ")");
                liveWanted = false;
            }
        });
    }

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
                Uri uri = Uri.parse("content://il.maslul.app.apkprovider/" + apkFile(name).getName());
                Intent i = new Intent(Intent.ACTION_VIEW);
                i.setDataAndType(uri, "application/vnd.android.package-archive");
                i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(i); return "ok";
            } catch (Exception e) { return "err:" + e.getMessage(); }
        }

        // ---- native update download: parallel parts, retries, real progress.
        // WebView fetch of multi-MB base64 stalled on devices (2026-12-28);
        // native HttpURLConnection with small parts + retries is reliable.
        private volatile String updState = "idle"; // idle|downloading|verifying|done|error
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
                    File apk = apkFile("maslul-app.apk");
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
                                    // keep last group for possible padding at very end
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
                    c.setRequestProperty("User-Agent", "MaslulApp updater");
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
            try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url))); } catch(Exception ignored){}
        }
        // POST to whitelisted open-data hosts that send no CORS headers
        // (Overpass), so address interpolation can read street geometry and
        // known house numbers. Result returns via window.__httpResult(id, ok, body).
        @JavascriptInterface public void httpPost(String url, String body, String cbId) {
            new Thread(() -> {
                boolean ok = false; String out = "";
                try {
                    java.net.URL u = new java.net.URL(url);
                    String host = u.getHost();
                    boolean govmap = "www.govmap.gov.il".equals(host);
                    if (!govmap && !"overpass-api.de".equals(host) && !"overpass.kumi.systems".equals(host))
                        throw new Exception("host not allowed");
                    java.net.HttpURLConnection c = (java.net.HttpURLConnection) u.openConnection();
                    c.setRequestMethod("POST");
                    c.setConnectTimeout(8000); c.setReadTimeout(20000);
                    c.setDoOutput(true);
                    if (govmap) {
                        c.setRequestProperty("Content-Type", "application/json; charset=UTF-8");
                        c.setRequestProperty("Origin", "https://www.govmap.gov.il");
                        c.setRequestProperty("Referer", "https://www.govmap.gov.il/");
                        c.setRequestProperty("User-Agent", "Mozilla/5.0 (Linux; Android) MaslulApp/1.2");
                    } else {
                        c.setRequestProperty("Content-Type", "application/x-www-form-urlencoded; charset=UTF-8");
                        c.setRequestProperty("User-Agent", "MaslulApp/1.2 (transit address search)");
                    }
                    try (OutputStream os = c.getOutputStream()) {
                        os.write((body == null ? "" : body).getBytes("UTF-8"));
                    }
                    int code = c.getResponseCode();
                    InputStream in = code >= 200 && code < 300 ? c.getInputStream() : c.getErrorStream();
                    StringBuilder sb = new StringBuilder();
                    if (in != null) try (BufferedReader r = new BufferedReader(new InputStreamReader(in, "UTF-8"))) {
                        char[] buf = new char[8192]; int n;
                        while ((n = r.read(buf)) > 0) { sb.append(buf, 0, n); if (sb.length() > 4000000) break; }
                    }
                    out = sb.toString(); ok = code >= 200 && code < 300;
                } catch (Exception e) { out = String.valueOf(e.getMessage()); }
                js("window.__httpResult&&__httpResult(" + q(cbId) + "," + ok + "," + q(out) + ")");
            }).start();
        }
        
        // ---- departure reminders (AlarmManager, persisted, boot-safe) ----
        @JavascriptInterface public String scheduleReminder(int id, long atMs, String title, String body) {
            return ReminderReceiver.schedule(MainActivity.this, id, atMs, title, body);
        }
        @JavascriptInterface public void cancelReminder(int id) {
            ReminderReceiver.cancel(MainActivity.this, id);
        }
        @JavascriptInterface public boolean canExactAlarm() {
            if (Build.VERSION.SDK_INT < 31) return true;
            android.app.AlarmManager am = (android.app.AlarmManager) getSystemService(ALARM_SERVICE);
            return am != null && am.canScheduleExactAlarms();
        }
        @JavascriptInterface public void openExactAlarmSettings() {
            try {
                if (Build.VERSION.SDK_INT >= 31)
                    startActivity(new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM,
                            Uri.parse("package:" + getPackageName())));
            } catch (Exception ignored) {}
        }
        @JavascriptInterface public void shareApk() { ApkShare.share(MainActivity.this); }
        @JavascriptInterface public void requestLocation() { runOnUiThread(() -> startLocation()); }
        @JavascriptInterface public void startWatch() { runOnUiThread(() -> startWatchNative()); }
        @JavascriptInterface public void stopWatch() { runOnUiThread(() -> stopWatchNative()); }
        @JavascriptInterface public void startCompass() { runOnUiThread(() -> startCompassNative()); }
        @JavascriptInterface public void stopCompass() { runOnUiThread(() -> stopCompassNative()); }
        @JavascriptInterface public void shareText(String text) {
            try {
                Intent i = new Intent(Intent.ACTION_SEND);
                i.setType("text/plain"); i.putExtra(Intent.EXTRA_TEXT, text);
                startActivity(Intent.createChooser(i, "שיתוף"));
            } catch (Exception ignored) {}
        }
        // ---- speech ----
        @JavascriptInterface public String startLive() {
            if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
                requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, 11);
                return "need-permission";
            }
            liveWanted = true; startRecognizer(); return "ok";
        }
        @JavascriptInterface public void stopLive() {
            liveWanted = false;
            runOnUiThread(() -> { if (recognizer != null) { try { recognizer.stopListening(); recognizer.destroy(); } catch (Exception ignored) {} recognizer = null; } });
        }
        // ---- recording ----
        @JavascriptInterface public String startRecording() {
            if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
                requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, 11);
                return "need-permission";
            }
            try {
                recordingName = "rec-" + System.currentTimeMillis() + ".m4a";
                recorder = new MediaRecorder();
                recorder.setAudioSource(MediaRecorder.AudioSource.MIC);
                recorder.setOutputFormat(MediaRecorder.OutputFormat.MPEG_4);
                recorder.setAudioEncoder(MediaRecorder.AudioEncoder.AAC);
                recorder.setAudioEncodingBitRate(64000);
                recorder.setAudioSamplingRate(44100);
                recorder.setOutputFile(new File(audioDir(), recordingName).getAbsolutePath());
                recorder.prepare(); recorder.start();
                return recordingName;
            } catch (Exception e) { return "err:" + e.getMessage(); }
        }
        @JavascriptInterface public String stopRecording() {
            try {
                if (recorder != null) { recorder.stop(); recorder.release(); recorder = null; }
                return recordingName;
            } catch (Exception e) { recorder = null; return "err:" + e.getMessage(); }
        }
        @JavascriptInterface public void pickAudio() {
            runOnUiThread(() -> {
                Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                i.setType("audio/*");
                startActivityForResult(i, 21);
            });
        }
        @JavascriptInterface public void pickStyleFile() {
            runOnUiThread(() -> {
                Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                i.setType("*/*");
                i.putExtra(Intent.EXTRA_MIME_TYPES, new String[]{
                    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
                    "text/plain"});
                startActivityForResult(i, 22);
            });
        }
        @JavascriptInterface public void pickTranscriptFile() {
            runOnUiThread(() -> {
                Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                i.setType("*/*");
                i.putExtra(Intent.EXTRA_MIME_TYPES, new String[]{
                    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
                    "text/plain"});
                startActivityForResult(i, 23);
            });
        }
        @JavascriptInterface public long fileSize(String name) {
            File f = new File(audioDir(), safe(name));
            return f.exists() ? f.length() : -1;
        }
        @JavascriptInterface public String readChunk(String name, int offset, int len) {
            try (RandomAccessFile r = new RandomAccessFile(new File(audioDir(), safe(name)), "r")) {
                byte[] buf = new byte[len]; r.seek(offset);
                int n = r.read(buf); if (n <= 0) return "";
                return Base64.encodeToString(buf, 0, n, Base64.NO_WRAP);
            } catch (Exception e) { return ""; }
        }
        @JavascriptInterface public String playAudio(String name) {
            try {
                stopAudio();
                player = new MediaPlayer();
                player.setDataSource(new File(audioDir(), safe(name)).getAbsolutePath());
                player.prepare(); player.start();
                player.setOnCompletionListener(mp -> js("window.__audioDone&&__audioDone()"));
                return "ok";
            } catch (Exception e) { return "err:" + e.getMessage(); }
        }
        @JavascriptInterface public void stopAudio() {
            try { if (player != null) { player.stop(); player.release(); player = null; } } catch (Exception ignored) { player = null; }
        }
        // ---- share files (docx / txt / audio) ----
        @JavascriptInterface public String saveSharedFile(String name, String b64) {
            try {
                File dir = new File(getCacheDir(), "shared"); dir.mkdirs();
                File f = new File(dir, safe(name));
                try (FileOutputStream o = new FileOutputStream(f)) { o.write(Base64.decode(b64, Base64.DEFAULT)); }
                return f.getName();
            } catch (Exception e) { return "err:" + e.getMessage(); }
        }
        @JavascriptInterface public String shareFile(String name, String mime, String title) {
            try {
                String safeName = safe(name);
                Uri uri = Uri.parse("content://il.maslul.app.apkprovider/" + Uri.encode(safeName));
                Intent i = new Intent(Intent.ACTION_SEND);
                i.setType(mime); i.putExtra(Intent.EXTRA_STREAM, uri);
                i.putExtra(Intent.EXTRA_SUBJECT, title);
                i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                startActivity(Intent.createChooser(i, "שיתוף קובץ"));
                return "ok";
            } catch (Exception e) { return "err:" + e.getMessage(); }
        }
    }

    private String extractStyleText(Uri uri, String display) throws Exception {
        String low = display.toLowerCase(Locale.ROOT);
        if (low.endsWith(".docx")) {
            try (InputStream in = getContentResolver().openInputStream(uri);
                 java.util.zip.ZipInputStream zip = new java.util.zip.ZipInputStream(in)) {
                java.util.zip.ZipEntry e;
                while ((e = zip.getNextEntry()) != null) {
                    if ("word/document.xml".equals(e.getName())) {
                        ByteArrayOutputStream bos = new ByteArrayOutputStream();
                        byte[] buf = new byte[65536]; int n;
                        while ((n = zip.read(buf)) > 0) bos.write(buf, 0, n);
                        String xml = bos.toString("UTF-8");
                        xml = xml.replaceAll("</w:p>", "\n");
                        xml = xml.replaceAll("<w:tab[^>]*/>", "\t");
                        xml = xml.replaceAll("<[^>]+>", "");
                        xml = xml.replace("&lt;", "<").replace("&gt;", ">")
                                 .replace("&quot;", "\"").replace("&apos;", "'")
                                 .replace("&amp;", "&");
                        return xml.trim();
                    }
                }
            }
            return "";
        }
        try (InputStream in = getContentResolver().openInputStream(uri);
             ByteArrayOutputStream bos = new ByteArrayOutputStream()) {
            byte[] buf = new byte[65536]; int n;
            while ((n = in.read(buf)) > 0) bos.write(buf, 0, n);
            return bos.toString("UTF-8").trim();
        }
    }

    @Override protected void onActivityResult(int req, int res, Intent data) {
        super.onActivityResult(req, res, data);
        if (req == 22 || req == 23) {
            if (res != RESULT_OK || data == null || data.getData() == null) return;
            Uri uri = data.getData();
            new Thread(() -> {
                try {
                    String display = "דוגמה";
                    try (Cursor c = getContentResolver().query(uri, null, null, null, null)) {
                        if (c != null && c.moveToFirst()) {
                            int ni = c.getColumnIndex(OpenableColumns.DISPLAY_NAME);
                            if (ni >= 0) display = c.getString(ni);
                        }
                    }
                    String text = extractStyleText(uri, display);
                    int cap = req == 23 ? 300000 : 60000;
                    if (text.length() > cap) text = text.substring(0, cap);
                    js(req == 23 ? "window.__transcriptFile&&__transcriptFile(" + q(text) + "," + q(display) + ")" : "window.__styleFile&&__styleFile(" + q(text) + "," + q(display) + ")");
                } catch (Exception e) {
                    js(req == 23 ? "window.__transcriptFile&&__transcriptFile(''," + q("err") + ")" : "window.__styleFile&&__styleFile(''," + q("err") + ")");
                }
            }).start();
            return;
        }
        if (req != 21 || res != RESULT_OK || data == null || data.getData() == null) {
            if (req == 21) js("window.__picked&&__picked('','',0,'')");
            return;
        }
        Uri uri = data.getData();
        new Thread(() -> {
            try {
                String display = "audio"; long size = 0;
                try (Cursor c = getContentResolver().query(uri, null, null, null, null)) {
                    if (c != null && c.moveToFirst()) {
                        int ni = c.getColumnIndex(OpenableColumns.DISPLAY_NAME);
                        int si = c.getColumnIndex(OpenableColumns.SIZE);
                        if (ni >= 0) display = c.getString(ni);
                        if (si >= 0 && !c.isNull(si)) size = c.getLong(si);
                    }
                }
                String mime = getContentResolver().getType(uri);
                String ext = ".m4a";
                String low = display.toLowerCase(Locale.ROOT);
                if (low.endsWith(".mp3")) ext = ".mp3";
                else if (low.endsWith(".wav")) ext = ".wav";
                else if (low.endsWith(".ogg") || low.endsWith(".opus")) ext = ".ogg";
                else if (low.endsWith(".aac")) ext = ".aac";
                else if (low.endsWith(".mp4")) ext = ".mp4";
                String name = "imp-" + System.currentTimeMillis() + ext;
                try (InputStream in = getContentResolver().openInputStream(uri);
                     FileOutputStream out = new FileOutputStream(new File(audioDir(), name))) {
                    byte[] buf = new byte[65536]; int n;
                    while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
                }
                long realSize = new File(audioDir(), name).length();
                js("window.__picked&&__picked(" + q(name) + "," + q(display) + "," + realSize + "," + q(mime == null ? "" : mime) + ")");
            } catch (Exception e) {
                js("window.__picked&&__picked('','',0," + q("err:" + e.getMessage()) + ")");
            }
        }).start();
    }


    @Override protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        setIntent(i);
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
                if (!"app.maslul.local".equals(uri.getHost())) return null;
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
            @Override public void onPageFinished(WebView v, String url) {
            }
        });
        setContentView(web);
        web.loadUrl(ORIGIN + "/index.html");
    }

    @Override protected void onResume() {
        super.onResume();
        if (web != null) web.evaluateJavascript("window.__onAppResume&&window.__onAppResume()", null);
    }


    private android.location.LocationListener locListener;
    private android.location.Location locBest;
    private boolean locDelivered;
    private long locStarted;
    // Exact location: never settle for the first (usually coarse network) fix or a
    // stale last-known one. Collect fixes from every provider, deliver as soon as
    // accuracy is good, keep refining and re-deliver improvements for ~20s.
    private void startLocation() {
        boolean fine = checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED;
        boolean coarse = checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED;
        if (!fine) { // approximate-only permission puts the user a street away; ask for precise
            requestPermissions(new String[]{Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION}, 21);
            if (!coarse) return;
        }
        try {
            final android.location.LocationManager lm = (android.location.LocationManager) getSystemService(LOCATION_SERVICE);
            stopLocation();
            locBest = null; locDelivered = false; locStarted = System.currentTimeMillis();
            // Seed with a fresh, accurate last-known fix only (<=60s old, <=30m).
            for (String prov : lm.getProviders(true)) {
                try { android.location.Location l = lm.getLastKnownLocation(prov);
                      if (l != null && locStarted - l.getTime() < 60000 && l.hasAccuracy() && l.getAccuracy() <= 30
                          && (locBest == null || l.getAccuracy() < locBest.getAccuracy())) locBest = l;
                } catch (Exception ignored) {}
            }
            if (locBest != null) { locDelivered = true; deliverLocation(locBest, false); }
            locListener = new android.location.LocationListener() {
                public void onLocationChanged(android.location.Location l) {
                    if (l == null || !l.hasAccuracy()) return;
                    boolean better = locBest == null || l.getAccuracy() < locBest.getAccuracy()
                        || (System.currentTimeMillis() - locBest.getTime() > 15000 && l.getAccuracy() <= locBest.getAccuracy() + 10);
                    if (better) locBest = l;
                    long waited = System.currentTimeMillis() - locStarted;
                    if (!locDelivered && (l.getAccuracy() <= 30 || waited > 6000)) {
                        locDelivered = true; deliverLocation(locBest, false);
                    } else if (locDelivered && better && l.getAccuracy() <= 30) {
                        deliverLocation(locBest, false); // refined fix replaces the coarse one
                    }
                    if (locBest.getAccuracy() <= 12) { stopLocation(); deliverLocation(locBest, true); }
                }
                public void onProviderDisabled(String p) {}
                public void onProviderEnabled(String p) {}
                public void onStatusChanged(String p, int st, Bundle b) {}
            };
            boolean any = false;
            java.util.List<String> provs = new java.util.ArrayList<>(java.util.Arrays.asList(
                android.location.LocationManager.GPS_PROVIDER, android.location.LocationManager.NETWORK_PROVIDER));
            if (android.os.Build.VERSION.SDK_INT >= 31) provs.add(android.location.LocationManager.FUSED_PROVIDER);
            for (String prov : provs) {
                try { if (lm.isProviderEnabled(prov)) { lm.requestLocationUpdates(prov, 0, 0, locListener); any = true; } } catch (Exception ignored) {}
            }
            if (!any) {
                if (locBest != null) { deliverLocation(locBest, true); }
                else { // fall back to any last-known, however old, rather than nothing
                    android.location.Location fb = null;
                    for (String prov : lm.getProviders(true)) {
                        try { android.location.Location l = lm.getLastKnownLocation(prov);
                              if (l != null && (fb == null || l.getTime() > fb.getTime())) fb = l; } catch (Exception ignored) {}
                    }
                    if (fb != null) deliverLocation(fb, true); else js("window.__locErr&&__locErr('off')");
                }
                stopLocation(); return;
            }
            new android.os.Handler(android.os.Looper.getMainLooper()).postDelayed(() -> {
                if (locListener != null) {
                    stopLocation();
                    if (locBest != null) deliverLocation(locBest, true);
                    else if (!locDelivered) js("window.__locErr&&__locErr('timeout')");
                }
            }, 20000);
        } catch (Exception e) { js("window.__locErr&&__locErr('error')"); }
    }
    private void stopLocation() {
        try { if (locListener != null) ((android.location.LocationManager) getSystemService(LOCATION_SERVICE)).removeUpdates(locListener); } catch (Exception ignored) {}
        locListener = null;
    }
    private android.location.LocationListener watchListener;
    private void startWatchNative() {
        if (checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) != PackageManager.PERMISSION_GRANTED
            && checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[]{Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION}, 21);
            return;
        }
        stopWatchNative();
        android.location.LocationManager lm = (android.location.LocationManager) getSystemService(LOCATION_SERVICE);
        watchListener = new android.location.LocationListener() {
            public void onLocationChanged(android.location.Location l) {
                if (l.hasAccuracy() && l.getAccuracy() > 80) return;
                js("window.__gps&&__gps(" + l.getLatitude() + "," + l.getLongitude() + "," +
                   (l.hasAccuracy() ? l.getAccuracy() : -1) + "," + (l.hasBearing() ? l.getBearing() : -1) + ")");
            }
            public void onStatusChanged(String p, int st, Bundle e) {}
            public void onProviderEnabled(String p) {}
            public void onProviderDisabled(String p) {}
        };
        for (String prov : new String[]{android.location.LocationManager.GPS_PROVIDER, android.location.LocationManager.NETWORK_PROVIDER}) {
            try { if (lm.isProviderEnabled(prov)) lm.requestLocationUpdates(prov, 2000, 3, watchListener); } catch (Exception ignored) {}
        }
    }
    private void stopWatchNative() {
        try {
            if (watchListener != null) {
                android.location.LocationManager lm = (android.location.LocationManager) getSystemService(LOCATION_SERVICE);
                lm.removeUpdates(watchListener); watchListener = null;
            }
        } catch (Exception ignored) {}
    }
    private android.hardware.SensorManager sensorMgr;
    private android.hardware.SensorEventListener compassListener;
    private float lastHeading = -999;
    private void startCompassNative() {
        stopCompassNative();
        sensorMgr = (android.hardware.SensorManager) getSystemService(SENSOR_SERVICE);
        if (sensorMgr == null) return;
        android.hardware.Sensor rot = sensorMgr.getDefaultSensor(android.hardware.Sensor.TYPE_ROTATION_VECTOR);
        if (rot == null) { js("window.__compassErr&&__compassErr('no-sensor')"); return; }
        compassListener = new android.hardware.SensorEventListener() {
            public void onSensorChanged(android.hardware.SensorEvent e) {
                float[] m = new float[9]; float[] o = new float[3];
                android.hardware.SensorManager.getRotationMatrixFromVector(m, e.values);
                android.hardware.SensorManager.getOrientation(m, o);
                float heading = (float) Math.toDegrees(o[0]);
                if (heading < 0) heading += 360;
                if (Math.abs(heading - lastHeading) >= 2) {
                    lastHeading = heading;
                    js("window.__compass&&__compass(" + heading + ")");
                }
            }
            public void onAccuracyChanged(android.hardware.Sensor sensor, int acc) {}
        };
        sensorMgr.registerListener(compassListener, rot, android.hardware.SensorManager.SENSOR_DELAY_UI);
    }
    private void stopCompassNative() {
        try { if (sensorMgr != null && compassListener != null) sensorMgr.unregisterListener(compassListener); } catch (Exception ignored) {}
        compassListener = null; lastHeading = -999;
    }
    private void deliverLocation(android.location.Location l, boolean fin) {
        js("window.__loc&&__loc(" + l.getLatitude() + "," + l.getLongitude() + "," + (l.hasAccuracy() ? l.getAccuracy() : -1) + "," + fin + ")");
    }
    @Override public void onRequestPermissionsResult(int code, String[] perms, int[] res) {
        super.onRequestPermissionsResult(code, perms, res);
        if (code == 21) {
            boolean ok = false;
            for (int r : res) if (r == PackageManager.PERMISSION_GRANTED) ok = true;
            if (ok) startLocation(); else js("window.__locErr&&__locErr('denied')");
        }
    }

    @Override public void onBackPressed() {
        if (web != null) {
            web.evaluateJavascript("(window.__handleBack?window.__handleBack():false)", value -> {
                if (!"true".equals(value)) finish();
            });
        } else finish();
    }
}
