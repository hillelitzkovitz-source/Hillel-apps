package il.tarshomet.app;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.IBinder;
import org.json.JSONArray;
import org.json.JSONObject;
import java.io.*;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.Locale;

/** Foreground transcription job: keeps running when the user leaves the app,
 *  persists progress/result to a file, notifies when done. */
public class TranscribeService extends Service {
    public static final String ACTION_START = "il.tarshomet.app.TRANSCRIBE_START";
    public static final String ACTION_CANCEL = "il.tarshomet.app.TRANSCRIBE_CANCEL";
    private static final String CHANNEL = "transcribe";
    private static final int NOTIF_ID = 4711;
    private volatile boolean cancelled = false;
    private volatile HttpURLConnection activeConn = null;
    private Thread worker = null;

    public static File stateFile(File filesDir) { return new File(filesDir, "transcribe-job.json"); }

    public IBinder onBind(Intent i) { return null; }

    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent == null) { stopSelf(); return START_NOT_STICKY; }
        if (ACTION_CANCEL.equals(intent.getAction())) {
            cancelled = true;
            HttpURLConnection c = activeConn;
            if (c != null) { try { c.disconnect(); } catch (Exception ignored) {} }
            writeState("error", "התמלול בוטל.", 0, "", intent.getStringExtra("engine"), intent.getStringExtra("display"));
            stopForeground(true); stopSelf();
            return START_NOT_STICKY;
        }
        final String engine = nz(intent.getStringExtra("engine"), "gemini");
        final String name = nz(intent.getStringExtra("name"), "");
        final String key = nz(intent.getStringExtra("key"), "");
        final String mime = nz(intent.getStringExtra("mime"), "audio/mp4");
        final String display = nz(intent.getStringExtra("display"), "הקלטה");
        final String prompt = nz(intent.getStringExtra("prompt"), "");
        cancelled = false;
        ensureChannel();
        Notification n = buildNotif("מתמלל: " + display, "אפשר לצאת מהאפליקציה, התמלול ממשיך ברקע", true, 0);
        try {
            if (Build.VERSION.SDK_INT >= 34) startForeground(NOTIF_ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC);
            else startForeground(NOTIF_ID, n);
        } catch (Exception e) {
            writeState("error", "לא ניתן להפעיל תמלול ברקע: " + e.getMessage(), 0, "", engine, display);
            stopSelf(); return START_NOT_STICKY;
        }
        writeState("running", "מתחיל תמלול…", 1, "", engine, display);
        worker = new Thread(() -> runJob(engine, name, key, mime, display, prompt));
        worker.start();
        return START_NOT_STICKY;
    }

    private void runJob(String engine, String name, String key, String mime, String display, String prompt) {
        try {
            File dir = new File(getFilesDir(), "audio"); dir.mkdirs();
            File file = new File(dir, name.replaceAll("[^A-Za-z0-9._-]", "_"));
            if (!file.exists() || file.length() == 0) throw new Exception("הקובץ לא נמצא במכשיר. בחר את ההקלטה שוב.");
            String text;
            if ("deepgram".equals(engine)) text = deepgram(file, key, mime, display);
            else if ("groq".equals(engine)) text = groq(file, key, mime, display);
            else text = new GeminiTranscriber(listener(engine, display)).transcribe(file, key, mime, display, prompt, dir);
            if (cancelled) throw new Exception("התמלול בוטל.");
            if (text == null || text.trim().isEmpty()) throw new Exception("המנוע לא החזיר תמלול.");
            writeState("done", "התמלול מוכן", 100, text, engine, display);
            notifyDone("התמלול מוכן", display + " — פתח את ביקורת בונה לתרשומת");
        } catch (Exception e) {
            String m = cancelled ? "התמלול בוטל." : (e.getMessage() == null ? "התמלול נכשל." : e.getMessage());
            writeState("error", m, 0, "", engine, display);
            if (!cancelled) notifyDone("התמלול נכשל", m);
        } finally {
            activeConn = null;
            stopForeground(true);
            stopSelf();
        }
    }

    private GeminiTranscriber.Listener listener(final String engine, final String display) {
        return new GeminiTranscriber.Listener() {
            public void progress(String stage, int pct) {
                writeState("running", stage, pct, "", engine, display);
                updateNotif("מתמלל: " + display, stage, pct);
            }
            public boolean cancelled() { return cancelled; }
            public void setActiveConn(HttpURLConnection c) { activeConn = c; }
        };
    }

    // ---- Deepgram Nova-3: Hebrew model, diarization included, up to 2GB ----
    private String deepgram(File file, String key, String mime, String display) throws Exception {
        String url = "https://api.deepgram.com/v1/listen?model=nova-3&language=he"
            + "&diarize_model=latest&punctuate=true&smart_format=true&utterances=true";
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        activeConn = c;
        c.setConnectTimeout(30000); c.setReadTimeout(1800000);
        c.setRequestMethod("POST"); c.setDoOutput(true);
        c.setRequestProperty("Authorization", "Token " + key.trim());
        c.setRequestProperty("Content-Type", mime);
        c.setFixedLengthStreamingMode(file.length());
        upload(c, file, "מעלה ל־Deepgram", "deepgram", display);
        int code = c.getResponseCode();
        String body = GeminiTranscriber.readAll(code < 300 ? c.getInputStream() : c.getErrorStream());
        c.disconnect();
        if (code >= 300) throw new Exception(deepgramError(code, body));
        writeState("running", "מעבד תמלול…", 95, "", "deepgram", display);
        JSONObject j = new JSONObject(body);
        JSONObject res = j.optJSONObject("results");
        JSONArray utts = res == null ? null : res.optJSONArray("utterances");
        StringBuilder sb = new StringBuilder();
        if (utts != null) {
            for (int i = 0; i < utts.length(); i++) {
                JSONObject u = utts.getJSONObject(i);
                String t = u.optString("transcript", "").trim();
                if (t.isEmpty()) continue;
                sb.append('[').append(fmtT(u.optDouble("start", 0))).append("] דובר ")
                  .append(u.optInt("speaker", 0) + 1).append(": ").append(t).append('\n');
            }
        }
        if (sb.length() == 0 && res != null) {
            JSONArray ch = res.optJSONArray("channels");
            if (ch != null && ch.length() > 0) {
                JSONArray alt = ch.getJSONObject(0).optJSONArray("alternatives");
                if (alt != null && alt.length() > 0) sb.append(alt.getJSONObject(0).optString("transcript", ""));
            }
        }
        return sb.toString().trim();
    }

    private String deepgramError(int code, String body) {
        String msg = "";
        try { msg = new JSONObject(body).optString("err_msg", ""); } catch (Exception ignored) {}
        if (code == 401 || code == 403) return "מפתח Deepgram לא תקין. בדוק אותו בהגדרות.";
        if (code == 402) return "נגמר הקרדיט החינמי ב־Deepgram. עבור ל־Groq או Gemini בהגדרות.";
        if (code == 429) return "Deepgram עמוס כרגע. נסה שוב בעוד כמה דקות.";
        return "Deepgram נכשל (" + code + ")" + (msg.isEmpty() ? "" : ": " + msg);
    }

    // ---- Groq Whisper large-v3: free daily quota, 25MB on free tier ----
    private String groq(File file, String key, String mime, String display) throws Exception {
        if (file.length() > 24L * 1048576)
            throw new Exception("ב־Groq החינמי המגבלה כ־25MB. להקלטה גדולה השתמש ב־Deepgram או Gemini.");
        String boundary = "----tarshomet" + System.currentTimeMillis();
        HttpURLConnection c = (HttpURLConnection) new URL("https://api.groq.com/openai/v1/audio/transcriptions").openConnection();
        activeConn = c;
        c.setConnectTimeout(30000); c.setReadTimeout(900000);
        c.setRequestMethod("POST"); c.setDoOutput(true); c.setChunkedStreamingMode(65536);
        c.setRequestProperty("Authorization", "Bearer " + key.trim());
        c.setRequestProperty("Content-Type", "multipart/form-data; boundary=" + boundary);
        try (OutputStream out = c.getOutputStream()) {
            field(out, boundary, "model", "whisper-large-v3");
            field(out, boundary, "language", "he");
            field(out, boundary, "response_format", "verbose_json");
            String head = "--" + boundary + "\r\nContent-Disposition: form-data; name=\"file\"; filename=\""
                + display.replaceAll("[\"\\\\]", "_") + "\"\r\nContent-Type: " + mime + "\r\n\r\n";
            out.write(head.getBytes(StandardCharsets.UTF_8));
            long sent = 0, total = file.length();
            try (InputStream in = new FileInputStream(file)) {
                byte[] buf = new byte[65536]; int n;
                while ((n = in.read(buf)) > 0) {
                    if (cancelled) throw new Exception("התמלול בוטל.");
                    out.write(buf, 0, n); sent += n;
                    int pct = total > 0 ? (int) Math.min(90, sent * 90 / total) : 0;
                    writeState("running", "מעלה ל־Groq " + pct + "%", pct, "", "groq", display);
                }
            }
            out.write(("\r\n--" + boundary + "--\r\n").getBytes(StandardCharsets.UTF_8));
        }
        int code = c.getResponseCode();
        String body = GeminiTranscriber.readAll(code < 300 ? c.getInputStream() : c.getErrorStream());
        c.disconnect();
        if (code >= 300) {
            if (code == 401) throw new Exception("מפתח Groq לא תקין. בדוק אותו בהגדרות.");
            if (code == 429) throw new Exception("נגמרה מכסת Groq החינמית להיום או עומס. נסה מחר או עבור ל־Deepgram/Gemini.");
            String msg = "";
            try { msg = new JSONObject(body).optJSONObject("error") == null ? "" :
                new JSONObject(body).getJSONObject("error").optString("message", ""); } catch (Exception ignored) {}
            throw new Exception("Groq נכשל (" + code + ")" + (msg.isEmpty() ? "" : ": " + msg));
        }
        JSONObject j = new JSONObject(body);
        JSONArray segs = j.optJSONArray("segments");
        StringBuilder sb = new StringBuilder();
        if (segs != null) {
            for (int i = 0; i < segs.length(); i++) {
                JSONObject s = segs.getJSONObject(i);
                String t = s.optString("text", "").trim();
                if (!t.isEmpty()) sb.append('[').append(fmtT(s.optDouble("start", 0))).append("] דובר: ").append(t).append('\n');
            }
        }
        if (sb.length() == 0) sb.append(j.optString("text", ""));
        return sb.toString().trim();
    }

    private void field(OutputStream out, String boundary, String name, String value) throws Exception {
        out.write(("--" + boundary + "\r\nContent-Disposition: form-data; name=\"" + name + "\"\r\n\r\n"
            + value + "\r\n").getBytes(StandardCharsets.UTF_8));
    }

    private void upload(HttpURLConnection c, File file, String stage, String engine, String display) throws Exception {
        long sent = 0, total = file.length(); int lastPct = -1;
        try (OutputStream out = c.getOutputStream(); InputStream in = new FileInputStream(file)) {
            byte[] buf = new byte[65536]; int n;
            while ((n = in.read(buf)) > 0) {
                if (cancelled) throw new Exception("התמלול בוטל.");
                out.write(buf, 0, n); sent += n;
                int pct = total > 0 ? (int) Math.min(90, sent * 90 / total) : 0;
                if (pct != lastPct) {
                    lastPct = pct;
                    writeState("running", stage + " " + pct + "%", pct, "", engine, display);
                    updateNotif("מתמלל: " + display, stage + " " + pct + "%", pct);
                }
            }
        }
        writeState("running", "השרת מתמלל… אפשר לצאת מהאפליקציה", 92, "", engine, display);
        updateNotif("מתמלל: " + display, "השרת מתמלל…", 92);
    }

    private static String fmtT(double sec) {
        int s = (int) Math.max(0, sec);
        return String.format(Locale.ROOT, "%02d:%02d", s / 60, s % 60);
    }
    private static String nz(String s, String d) { return s == null || s.isEmpty() ? d : s; }

    private synchronized void writeState(String state, String stage, int pct, String text, String engine, String display) {
        try {
            JSONObject j = new JSONObject();
            j.put("state", state); j.put("stage", stage); j.put("pct", pct);
            j.put("text", text == null ? "" : text);
            j.put("engine", engine == null ? "" : engine);
            j.put("display", display == null ? "" : display);
            j.put("at", System.currentTimeMillis());
            File tmp = new File(getFilesDir(), "transcribe-job.tmp");
            try (FileOutputStream o = new FileOutputStream(tmp)) {
                o.write(j.toString().getBytes(StandardCharsets.UTF_8));
            }
            tmp.renameTo(stateFile(getFilesDir()));
        } catch (Exception ignored) {}
    }

    private void ensureChannel() {
        NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        if (nm != null) nm.createNotificationChannel(
            new NotificationChannel(CHANNEL, "תמלול ברקע", NotificationManager.IMPORTANCE_DEFAULT));
    }
    private Notification buildNotif(String title, String text, boolean ongoing, int pct) {
        Intent open = new Intent(this, MainActivity.class);
        open.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent pi = PendingIntent.getActivity(this, 0, open,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Notification.Builder b = new Notification.Builder(this, CHANNEL)
            .setSmallIcon(android.R.drawable.stat_sys_upload)
            .setContentTitle(title).setContentText(text)
            .setContentIntent(pi).setOngoing(ongoing).setOnlyAlertOnce(true);
        if (ongoing) b.setProgress(100, Math.max(0, Math.min(100, pct)), pct <= 0);
        return b.build();
    }
    private void updateNotif(String title, String text, int pct) {
        NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        if (nm != null && nm.areNotificationsEnabled()) nm.notify(NOTIF_ID, buildNotif(title, text, true, pct));
    }
    private void notifyDone(String title, String text) {
        NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        if (nm != null && nm.areNotificationsEnabled()) nm.notify(NOTIF_ID + 1, buildNotif(title, text, false, 100));
    }
}
