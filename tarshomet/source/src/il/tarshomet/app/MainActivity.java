package il.tarshomet.app;
import android.Manifest;
import android.app.Activity;
import android.content.ClipData;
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
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.io.*;
import java.util.ArrayList;
import java.util.Locale;

public class MainActivity extends Activity {
    private WebView web;
    private static final String ORIGIN = "https://app.tarshomet.local";
    private SpeechRecognizer recognizer;
    private boolean liveWanted = false;
    private MediaRecorder recorder;
    private String recordingName = "";
    private MediaPlayer player;

    private String pendingShared = null;
    private volatile boolean transcribeCancelled = false;
    private volatile HttpURLConnection activeConn = null;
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
        // Real installed versionCode, so the update check can never drift from the manifest.
        @JavascriptInterface public int versionCode() {
            try {
                android.content.pm.PackageInfo pi = getPackageManager().getPackageInfo(getPackageName(), 0);
                return (int) (Build.VERSION.SDK_INT >= 28 ? pi.getLongVersionCode() : pi.versionCode);
            } catch (Exception e) { return 0; }
        }
        /** One-tap share of the currently installed APK (no personal data). */
        @JavascriptInterface public void shareApk() {
            runOnUiThread(() -> {
                try {
                    String vn = "";
                    try { vn = getPackageManager().getPackageInfo(getPackageName(), 0).versionName; }
                    catch (Exception ignored) {}
                    File src = new File(getApplicationInfo().sourceDir);
                    File dir = new File(getCacheDir(), "shared_apk");
                    if (!dir.exists()) dir.mkdirs();
                    File dst = new File(dir, "Mevaker" + (vn == null || vn.isEmpty() ? "" : "-" + vn) + ".apk");
                    try (java.io.FileInputStream in = new java.io.FileInputStream(src);
                         java.io.FileOutputStream out = new java.io.FileOutputStream(dst)) {
                        byte[] buf = new byte[65536]; int n;
                        while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
                    }
                    if (!dst.exists() || dst.length() == 0) throw new Exception("empty apk copy");
                    Uri uri = Uri.parse("content://il.tarshomet.app.fileprovider/shared_apk/" + Uri.encode(dst.getName()));
                    Intent i = new Intent(Intent.ACTION_SEND);
                    i.setType("application/vnd.android.package-archive");
                    i.putExtra(Intent.EXTRA_STREAM, uri);
                    i.putExtra(Intent.EXTRA_SUBJECT, "מבקר");
                    i.putExtra(Intent.EXTRA_TEXT, "מבקר — להתקנה");
                    i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    i.setClipData(ClipData.newUri(getContentResolver(), "מבקר", uri));
                    startActivity(Intent.createChooser(i, "שתף את האפליקציה"));
                } catch (Exception e) {
                    try {
                        Intent i = new Intent(Intent.ACTION_SEND);
                        i.setType("text/plain");
                        i.putExtra(Intent.EXTRA_SUBJECT, "מבקר");
                        i.putExtra(Intent.EXTRA_TEXT, "מבקר — קישור עדכון רשמי: https://raw.githubusercontent.com/hillelitzkovitz-source/Hillel-Apps/main/tarshomet/version.json");
                        startActivity(Intent.createChooser(i, "שתף את האפליקציה"));
                    } catch (Exception ignored) {}
                }
            });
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
                Uri uri = Uri.parse("content://il.tarshomet.app.apkprovider/" + apkFile(name).getName());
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
                i.setType("*/*");
                i.putExtra(Intent.EXTRA_MIME_TYPES, new String[]{"audio/*","video/mp4","application/ogg"});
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
        @JavascriptInterface public void pickMemoFiles() {
            runOnUiThread(() -> {
                Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                i.setType("*/*");
                i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
                i.putExtra(Intent.EXTRA_MIME_TYPES, new String[]{
                    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
                    "text/plain"});
                startActivityForResult(i, 24);
            });
        }
        @JavascriptInterface public void pickTranscriptFile() {
            runOnUiThread(() -> {
                Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                i.setType("*/*");
                i.putExtra(Intent.EXTRA_MIME_TYPES, new String[]{
                    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
                    "text/plain", "application/x-subrip"});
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
                int n = 0; while (n < len) { int k = r.read(buf, n, len - n); if (k <= 0) break; n += k; }
                if (n <= 0) return "";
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

        // ---- native Gemini upload + transcribe (no WebView fetch: no CORS, real progress, timeouts, cancel) ----
        private void upProgress(String stage, int pct) {
            js("window.__upProgress&&__upProgress(" + q(stage) + "," + pct + ")");
        }
        private String httpErrorHe(int code, String body) {
            if (code == 400) return "הבקשה נדחתה (400). בדוק שהמפתח נכון ושהקובץ הוא הקלטת שמע תקינה.";
            if (code == 401 || code == 403) return "המפתח לא התקבל (" + code + "). בדוק את מפתח Gemini בהגדרות, או צור מפתח חדש חינמי ב־AI Studio.";
            if (code == 404) return "המודל או הקובץ לא נמצא (404). נסה שוב.";
            if (code == 429) return "הגעת למכסת Gemini החינמית כרגע (429). חכה כמה דקות ונסה שוב.";
            if (code >= 500) return "שרת Gemini עמוס כרגע (" + code + "). נסה שוב בעוד כמה דקות.";
            return "שגיאת שרת " + code + (body == null || body.isEmpty() ? "" : ": " + body.substring(0, Math.min(200, body.length())));
        }
        private String readAll(InputStream in) throws Exception {
            ByteArrayOutputStream bos = new ByteArrayOutputStream();
            byte[] buf = new byte[65536]; int n;
            while ((n = in.read(buf)) > 0) bos.write(buf, 0, n);
            return bos.toString("UTF-8");
        }
        @JavascriptInterface public String testGeminiKey(String apiKey) {
            final String key = apiKey == null ? "" : apiKey.replaceAll("\\s+", "");
            if (key.isEmpty()) return "err:הדבק מפתח קודם.";
            new Thread(() -> {
                try {
                    HttpURLConnection c = (HttpURLConnection) new URL(
                        "https://generativelanguage.googleapis.com/v1beta/models?pageSize=1").openConnection();
                    c.setConnectTimeout(20000); c.setReadTimeout(30000);
                    c.setRequestProperty("x-goog-api-key", key);
                    int code = c.getResponseCode();
                    String b = ""; try { b = readAll(code < 300 ? c.getInputStream() : c.getErrorStream()); } catch (Exception ignored) {}
                    c.disconnect();
                    if (code >= 200 && code < 300) {
                        JSONObject tb = new JSONObject().put("contents", new org.json.JSONArray().put(
                            new JSONObject().put("parts", new org.json.JSONArray()
                                .put(new JSONObject().put("text", "ענה במילה אחת: תקין")))));
                        geminiGenerate(key, tb);
                        js("window.__keyTest&&__keyTest(true," + q("המפתח תקין ועובד ✅") + ")");
                    }
                    else
                        js("window.__keyTest&&__keyTest(false," + q(httpErrorHe(code, b)) + ")");
                } catch (Exception e) {
                    js("window.__keyTest&&__keyTest(false," + q("לא ניתן לבדוק כרגע. בדוק אינטרנט ונסה שוב.") + ")");
                }
            }).start();
            return "ok";
        }
        private String geminiGenerate(String apiKey, JSONObject body) throws Exception {
            return geminiGenerate(apiKey, body, new String[]{"gemini-helium", "gemini-3.8-flash", "gemini-3.5-flash-lite"});
        }
        private String geminiGenerate(String apiKey, JSONObject body, String[] models) throws Exception {
            Exception last = null;
            for (String model : models) {
                HttpURLConnection gen = (HttpURLConnection) new URL(
                    "https://generativelanguage.googleapis.com/v1beta/models/" + model + ":generateContent").openConnection();
                activeConn = gen;
                gen.setConnectTimeout(30000); gen.setReadTimeout(900000);
                gen.setRequestMethod("POST"); gen.setDoOutput(true);
                gen.setRequestProperty("Content-Type", "application/json");
                gen.setRequestProperty("x-goog-api-key", apiKey.replaceAll("\\s+", ""));
                byte[] gb = body.toString().getBytes(StandardCharsets.UTF_8);
                gen.setFixedLengthStreamingMode(gb.length);
                try (OutputStream o = gen.getOutputStream()) { o.write(gb); }
                int gc = gen.getResponseCode();
                String resp = "";
                try { resp = readAll(gc >= 200 && gc < 300 ? gen.getInputStream() : gen.getErrorStream()); } catch (Exception ignored) {}
                gen.disconnect();
                if (gc >= 200 && gc < 300) {
                    org.json.JSONArray cands = new JSONObject(resp).optJSONArray("candidates");
                    StringBuilder text = new StringBuilder();
                    if (cands != null && cands.length() > 0 && cands.optJSONObject(0).optJSONObject("content") != null) {
                        org.json.JSONArray parts = cands.optJSONObject(0).optJSONObject("content").optJSONArray("parts");
                        if (parts != null) for (int i = 0; i < parts.length(); i++)
                            text.append(parts.optJSONObject(i).optString("text"));
                    }
                    if (!text.toString().trim().isEmpty()) return text.toString();
                    last = new Exception("Gemini לא החזיר טקסט. נסה שוב.");
                } else {
                    last = new Exception(httpErrorHe(gc, resp));
                    if (gc != 404 && gc != 429 && gc != 503 && !(gc == 400 && !resp.contains("API_KEY_INVALID"))) throw last;
                }
            }
            throw last != null ? last : new Exception("Gemini נכשל. נסה שוב.");
        }
        @JavascriptInterface public String startGeminiText(String apiKey, String prompt, String requestId) {
            if (apiKey == null || apiKey.trim().isEmpty()) return "err:אין מפתח Gemini בהגדרות.";
            if (prompt == null || prompt.trim().isEmpty()) return "err:אין טקסט לעיבוד.";
            new Thread(() -> {
                try {
                    JSONObject body = new JSONObject().put("contents", new org.json.JSONArray().put(
                        new JSONObject().put("parts", new org.json.JSONArray()
                            .put(new JSONObject().put("text", prompt)))))
                        .put("generationConfig", new JSONObject().put("maxOutputTokens", 8192));
                    String text = geminiGenerate(apiKey, body);
                    js("window.__geminiTextDone&&__geminiTextDone(" + q(requestId) + "," + q(text) + ",'')");
                } catch (Exception e) {
                    String m = e.getMessage() == null ? "Gemini נכשל. בדוק אינטרנט ומפתח ונסה שוב." : e.getMessage();
                    js("window.__geminiTextDone&&__geminiTextDone(" + q(requestId) + ",''," + q(m) + ")");
                } finally { activeConn = null; }
            }).start();
            return "ok";
        }
        @JavascriptInterface public void cancelTranscribe() {
            transcribeCancelled = true;
            HttpURLConnection c = activeConn;
            if (c != null) { try { c.disconnect(); } catch (Exception ignored) {} }
        }
        @JavascriptInterface public String startGeminiTranscribe(String name, String apiKey, String mime, String display, String prompt) {
            final File file = new File(audioDir(), safe(name));
            if (!file.exists() || file.length() == 0) return "err:הקובץ לא נמצא במכשיר. בחר את ההקלטה שוב.";
            if (apiKey == null || apiKey.trim().isEmpty()) return "err:אין מפתח Gemini בהגדרות.";
            transcribeCancelled = false;
            new Thread(() -> {
                try {
                    long size = file.length();
                    upProgress("מתחבר ל־Gemini…", 0);
                    // 1) start resumable upload
                    HttpURLConnection start = (HttpURLConnection) new URL(
                        "https://generativelanguage.googleapis.com/upload/v1beta/files").openConnection();
                    activeConn = start;
                    start.setConnectTimeout(30000); start.setReadTimeout(60000);
                    start.setRequestMethod("POST"); start.setDoOutput(true);
                    start.setRequestProperty("x-goog-api-key", apiKey.replaceAll("\\s+", ""));
                    start.setRequestProperty("X-Goog-Upload-Protocol", "resumable");
                    start.setRequestProperty("X-Goog-Upload-Command", "start");
                    start.setRequestProperty("X-Goog-Upload-Header-Content-Length", String.valueOf(size));
                    start.setRequestProperty("X-Goog-Upload-Header-Content-Type", mime);
                    start.setRequestProperty("Content-Type", "application/json");
                    byte[] meta = new JSONObject().put("file",
                        new JSONObject().put("display_name", display == null ? "recording" : display))
                        .toString().getBytes(StandardCharsets.UTF_8);
                    start.setFixedLengthStreamingMode(meta.length);
                    try (OutputStream o = start.getOutputStream()) { o.write(meta); }
                    int sc = start.getResponseCode();
                    if (sc < 200 || sc >= 300) {
                        String b = ""; try { b = readAll(start.getErrorStream()); } catch (Exception ignored) {}
                        throw new Exception(httpErrorHe(sc, b));
                    }
                    String uploadUrl = start.getHeaderField("x-goog-upload-url");
                    start.disconnect();
                    if (uploadUrl == null || uploadUrl.isEmpty()) throw new Exception("Gemini לא החזיר כתובת העלאה. נסה שוב.");
                    // 2) upload in 4MB chunks, retry each chunk, real byte progress
                    final int CH = 4 * 1048576;
                    JSONObject fileInfo = null;
                    try (RandomAccessFile raf = new RandomAccessFile(file, "r")) {
                        long off = 0;
                        while (off < size) {
                            if (transcribeCancelled) throw new Exception("ההעלאה בוטלה.");
                            int len = (int) Math.min(CH, size - off);
                            byte[] chunk = new byte[len];
                            raf.seek(off); raf.readFully(chunk);
                            boolean last = off + len >= size;
                            Exception lastErr = null; boolean done = false;
                            for (int attempt = 1; attempt <= 3 && !done; attempt++) {
                                if (transcribeCancelled) throw new Exception("ההעלאה בוטלה.");
                                try {
                                    HttpURLConnection up = (HttpURLConnection) new URL(uploadUrl).openConnection();
                                    activeConn = up;
                                    up.setConnectTimeout(30000); up.setReadTimeout(180000);
                                    up.setRequestMethod("POST"); up.setDoOutput(true);
                                    up.setRequestProperty("X-Goog-Upload-Offset", String.valueOf(off));
                                    up.setRequestProperty("X-Goog-Upload-Command", last ? "upload, finalize" : "upload");
                                    up.setFixedLengthStreamingMode(len);
                                    try (OutputStream o = up.getOutputStream()) { o.write(chunk); }
                                    int uc = up.getResponseCode();
                                    if (uc >= 200 && uc < 300) {
                                        if (last) fileInfo = new JSONObject(readAll(up.getInputStream())).optJSONObject("file");
                                        done = true;
                                    } else {
                                        String b = ""; try { b = readAll(up.getErrorStream()); } catch (Exception ignored) {}
                                        if (uc < 500 && uc != 429) throw new Exception(httpErrorHe(uc, b));
                                        lastErr = new Exception(httpErrorHe(uc, b));
                                    }
                                    up.disconnect();
                                } catch (java.io.IOException e) {
                                    if (transcribeCancelled) throw new Exception("ההעלאה בוטלה.");
                                    lastErr = new Exception("בעיית רשת בהעלאה. בדוק אינטרנט ונסה שוב.");
                                }
                                if (!done && attempt < 3) Thread.sleep(2000L * attempt);
                            }
                            if (!done) throw lastErr != null ? lastErr : new Exception("העלאת חלק מהקובץ נכשלה. נסה שוב.");
                            off += len;
                            upProgress("מעלה את ההקלטה…", (int) Math.round(off * 100.0 / size));
                        }
                    }
                    if (fileInfo == null || fileInfo.optString("uri").isEmpty())
                        throw new Exception("ההעלאה לא הושלמה אצל Gemini. נסה שוב.");
                    // 3) wait for processing (max ~5 min)
                    upProgress("ההקלטה עלתה, Gemini מעבד אותה…", 100);
                    long deadline = System.currentTimeMillis() + 300000;
                    while ("PROCESSING".equals(fileInfo.optString("state"))) {
                        if (transcribeCancelled) throw new Exception("התמלול בוטל.");
                        if (System.currentTimeMillis() > deadline)
                            throw new Exception("עיבוד הקובץ אצל Gemini מתארך מדי. נסה שוב בעוד כמה דקות.");
                        Thread.sleep(3000);
                        HttpURLConnection chk = (HttpURLConnection) new URL(
                            "https://generativelanguage.googleapis.com/v1beta/" + fileInfo.optString("name")).openConnection();
                        activeConn = chk;
                        chk.setConnectTimeout(30000); chk.setReadTimeout(60000);
                        chk.setRequestProperty("x-goog-api-key", apiKey.replaceAll("\\s+", ""));
                        if (chk.getResponseCode() >= 200 && chk.getResponseCode() < 300)
                            fileInfo = new JSONObject(readAll(chk.getInputStream()));
                        chk.disconnect();
                    }
                    if ("FAILED".equals(fileInfo.optString("state")))
                        throw new Exception("עיבוד הקובץ נכשל אצל Gemini. בדוק שהקובץ הוא שמע תקין ונסה שוב.");
                    // 4) transcribe
                    upProgress("מתמלל בעברית… הקלטה ארוכה יכולה לקחת כמה דקות", 100);
                    JSONObject body = new JSONObject().put("contents", new org.json.JSONArray().put(
                        new JSONObject().put("parts", new org.json.JSONArray()
                            .put(new JSONObject().put("text", prompt))
                            .put(new JSONObject().put("file_data", new JSONObject()
                                .put("mime_type", mime).put("file_uri", fileInfo.optString("uri")))))));
                    String text = geminiGenerate(apiKey, body, new String[]{"gemini-transcribe-1", "gemini-helium", "gemini-3.5-flash-lite"});
                    js("window.__transcribeDone&&__transcribeDone(" + q(text) + ")");
                } catch (Exception e) {
                    String m = transcribeCancelled ? "התמלול בוטל." :
                        (e.getMessage() == null ? "התמלול נכשל. בדוק אינטרנט ומפתח ונסה שוב." : e.getMessage());
                    js("window.__transcribeError&&__transcribeError(" + q(m) + ")");
                } finally { activeConn = null; }
            }).start();
            return "ok";
        }
        // ---- share files (docx / txt / audio) ----
        @JavascriptInterface public String saveSharedFile(String name, String b64) {
            try {
                File dir = new File(getCacheDir(), "shared"); dir.mkdirs();
                String clean = (name == null ? "file.docx" : name).replaceAll("[\\/:*?\"<>|]", " ").trim();
                File f = new File(dir, clean);
                try (FileOutputStream o = new FileOutputStream(f)) { o.write(Base64.decode(b64, Base64.DEFAULT)); }
                return f.getName();
            } catch (Exception e) { return "err:" + e.getMessage(); }
        }
        @JavascriptInterface public String shareFiles(String namesJson, String title) {
            try {
                org.json.JSONArray arr = new org.json.JSONArray(namesJson);
                java.util.ArrayList<Uri> uris = new java.util.ArrayList<>();
                for (int i = 0; i < arr.length(); i++) {
                    uris.add(Uri.parse("content://il.tarshomet.app.apkprovider/" + Uri.encode(arr.getString(i))));
                }
                Intent i = new Intent(Intent.ACTION_SEND_MULTIPLE);
                i.setType("application/vnd.openxmlformats-officedocument.wordprocessingml.document");
                i.putParcelableArrayListExtra(Intent.EXTRA_STREAM, uris);
                i.putExtra(Intent.EXTRA_SUBJECT, title);
                i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                startActivity(Intent.createChooser(i, "שיתוף תמלול ותרשומת"));
                return "ok";
            } catch (Exception e) { return "err:" + e.getMessage(); }
        }
        @JavascriptInterface public String shareFile(String name, String mime, String title) {
            try {
                String safeName = name;
                Uri uri = Uri.parse("content://il.tarshomet.app.apkprovider/" + Uri.encode(safeName));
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
        if (req == 24) {
            if (res != RESULT_OK || data == null) return;
            java.util.List<Uri> uris = new java.util.ArrayList<>();
            if (data.getClipData() != null) {
                for (int k = 0; k < data.getClipData().getItemCount(); k++)
                    uris.add(data.getClipData().getItemAt(k).getUri());
            } else if (data.getData() != null) uris.add(data.getData());
            new Thread(() -> {
                for (Uri uri : uris) {
                    try {
                        String display = "תרשומת";
                        try (Cursor c = getContentResolver().query(uri, null, null, null, null)) {
                            if (c != null && c.moveToFirst()) {
                                int ni = c.getColumnIndex(OpenableColumns.DISPLAY_NAME);
                                if (ni >= 0 && c.getString(ni) != null) display = c.getString(ni);
                            }
                        }
                        String text = extractStyleText(uri, display);
                        if (text.length() > 120000) text = text.substring(0, 120000);
                        final String t = text, d = display;
                        js("window.__memoFile&&__memoFile(" + q(t) + "," + q(d) + ")");
                    } catch (Exception e) { /* skip unreadable file */ }
                }
            }).start();
            return;
        }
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
                        if (ni >= 0 && c.getString(ni) != null) display = c.getString(ni);
                        if (si >= 0 && !c.isNull(si)) size = c.getLong(si);
                    }
                }
                String mime = getContentResolver().getType(uri);
                String ext = ".m4a";
                String low = display.toLowerCase(Locale.ROOT);
                if (low.endsWith(".mp3")) ext = ".mp3";
                else if (low.endsWith(".wav")) ext = ".wav";
                else if (low.endsWith(".ogg") || low.endsWith(".opus")) ext = ".opus";
                else if (low.endsWith(".aac")) ext = ".aac";
                else if (low.endsWith(".mp4")) ext = ".mp4";
                String name = "imp-" + System.currentTimeMillis() + ext;
                js("window.__copyProgress&&__copyProgress(0," + size + ")");
                long copied = 0; long lastReport = 0;
                try (InputStream in = getContentResolver().openInputStream(uri);
                     FileOutputStream out = new FileOutputStream(new File(audioDir(), name))) {
                    if (in == null) throw new Exception("לא ניתן לקרוא את הקובץ שנבחר");
                    byte[] buf = new byte[65536]; int n;
                    while ((n = in.read(buf)) > 0) {
                        out.write(buf, 0, n); copied += n;
                        long now = System.currentTimeMillis();
                        if (now - lastReport > 400) { lastReport = now;
                            js("window.__copyProgress&&__copyProgress(" + copied + "," + size + ")"); }
                    }
                }
                long realSize = new File(audioDir(), name).length();
                if (realSize == 0) throw new Exception("הקובץ שנבחר ריק או לא נקרא");
                js("window.__picked&&__picked(" + q(name) + "," + q(display) + "," + realSize + "," + q(mime == null ? "" : mime) + ")");
            } catch (Exception e) {
                js("window.__picked&&__picked('','',0," + q("err:" + e.getMessage()) + ")");
            }
        }).start();
    }


    private void handleSharedIntent(Intent intent) {
        if (intent == null || !Intent.ACTION_SEND.equals(intent.getAction())) return;
        String text = intent.getStringExtra(Intent.EXTRA_TEXT);
        Uri stream = intent.getParcelableExtra(Intent.EXTRA_STREAM);
        if (text != null && text.trim().length() > 0) {
            String t = text.length() > 300000 ? text.substring(0, 300000) : text;
            pendingShared = "window.__sharedTranscript&&__sharedTranscript(" + q(t) + "," + q("") + ")";
            js(pendingShared);
            return;
        }
        if (stream != null) {
            new Thread(() -> {
                try {
                    String display = "תמלול משותף";
                    try (Cursor c = getContentResolver().query(stream, null, null, null, null)) {
                        if (c != null && c.moveToFirst()) {
                            int ni = c.getColumnIndex(OpenableColumns.DISPLAY_NAME);
                            if (ni >= 0 && c.getString(ni) != null) display = c.getString(ni);
                        }
                    }
                    String t = extractStyleText(stream, display);
                    if (t.length() > 300000) t = t.substring(0, 300000);
                    pendingShared = "window.__sharedTranscript&&__sharedTranscript(" + q(t) + "," + q(display) + ")";
                    js(pendingShared);
                } catch (Exception e) {
                    pendingShared = "window.__sharedTranscript&&__sharedTranscript(''," + q("err") + ")";
                    js(pendingShared);
                }
            }).start();
        }
    }

    @Override protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleSharedIntent(intent);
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
                if (!"app.tarshomet.local".equals(uri.getHost())) return null;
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
            @Override public void onPageFinished(WebView v, String url) {
                if (pendingShared != null) js(pendingShared);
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
        handleSharedIntent(getIntent());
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
