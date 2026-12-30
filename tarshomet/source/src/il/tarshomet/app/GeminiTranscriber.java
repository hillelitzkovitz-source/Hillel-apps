package il.tarshomet.app;

import android.media.AudioFormat;
import android.media.MediaCodec;
import android.media.MediaExtractor;
import android.media.MediaFormat;
import android.media.MediaCodecInfo;
import android.media.MediaMuxer;
import android.media.MediaMetadataRetriever;
import org.json.JSONArray;
import org.json.JSONObject;
import java.io.BufferedOutputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.io.RandomAccessFile;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/**
 * File transcription through Gemini.
 *
 * Primary path: the dedicated speech model gemini-transcribe-1, which is
 * served by the Interactions API (POST /v1beta/interactions, background +
 * polling) and NOT by generateContent. Sending it to generateContent is
 * rejected with HTTP 400 even when the API key is perfectly valid.
 *
 * Fallback path: generateContent with gemini-helium, then
 * gemini-3.5-flash-lite, using the standard fileData/mimeType/fileUri part.
 *
 * The real container/codec is detected from the file itself (magic bytes +
 * MediaExtractor), never trusted from the extension or the picker MIME.
 * Unsupported formats (AMR, 3GPP, CAF, WMA, MKV, ALAC, ...) and any
 * mime/codec rejection from Google trigger a local conversion to mono
 * 16 kHz WAV (MediaExtractor + MediaCodec), a re-upload and one retry.
 * The original recording is never modified or deleted.
 *
 * Every Google error body is parsed and surfaced in Hebrew with the real
 * reason; a valid key is never blamed for a format/model/quota failure.
 */
public class GeminiTranscriber {
    public interface Listener {
        void progress(String stage, int pct);
        boolean cancelled();
        void setActiveConn(HttpURLConnection c);
    }

    private static final String BASE = "https://generativelanguage.googleapis.com/v1beta";
    private static final String UPLOAD_URL = "https://generativelanguage.googleapis.com/upload/v1beta/files";
    private static final long MAX_UPLOAD_BYTES = 2L * 1024 * 1024 * 1024; // Gemini Files API limit
    private static final long DIARIZATION_MAX_MS = 15L * 60 * 1000;

    private final Listener listener;
    private volatile String stage = "";
    private volatile int pct = 0;
    private volatile boolean heartbeatOn = false;
    private long chunkGranularity = 8388608L; // Google default; updated from response header

    public GeminiTranscriber(Listener listener) { this.listener = listener; }

    // ---------------------------------------------------------------- errors
    static class GeminiException extends Exception {
        int code = 0;
        String body = "";
        String googleMsg = "";
        boolean mimeError, authError, permissionError, quotaError, modelError, tooLargeError, cancelledError;
        GeminiException(String message) { super(message); }
    }

    private static String truncate(String s, int max) {
        if (s == null) return "";
        s = s.trim();
        return s.length() <= max ? s : s.substring(0, max).trim() + "…";
    }

    /** Extract error.message / status / details-reason from a Google error body. */
    private static String[] parseGoogleError(String body) {
        String msg = "", status = "", reason = "";
        if (body != null && !body.trim().isEmpty()) {
            try {
                JSONObject root = new JSONObject(body);
                JSONObject err = root.optJSONObject("error");
                if (err != null) {
                    msg = err.optString("message", "");
                    status = err.optString("status", "");
                    JSONArray details = err.optJSONArray("details");
                    if (details != null) {
                        for (int i = 0; i < details.length(); i++) {
                            JSONObject d = details.optJSONObject(i);
                            if (d == null) continue;
                            if (!d.optString("reason", "").isEmpty()) reason = d.optString("reason");
                            if (msg.isEmpty() && !d.optString("message", "").isEmpty())
                                msg = d.optString("message");
                        }
                    }
                }
                if (msg.isEmpty()) msg = root.optString("message", "");
            } catch (Exception ignored) { /* not JSON: fall through to raw body */ }
            if (msg.isEmpty()) {
                try { msg = findErrorMessage(new JSONObject(body), 0); } catch (Exception ignored) {}
            }
            if (msg.isEmpty() && !body.trim().startsWith("{") && !body.trim().startsWith("[")) {
                String raw = body.replaceAll("<[^>]+>", " ").replaceAll("\\s+", " ").trim();
                if (!raw.isEmpty() && raw.length() < 500) msg = raw;
            }
        }
        return new String[]{msg, status, reason};
    }


    /** Recursively find a human error message in nested Interaction JSON. */
    private static String findErrorMessage(Object o, int depth) {
        if (o == null || depth > 8) return "";
        if (o instanceof JSONObject) {
            JSONObject j = (JSONObject) o;
            Object err = j.opt("error");
            if (err instanceof JSONObject) {
                String m = ((JSONObject) err).optString("message", "");
                if (!m.isEmpty()) return m;
            } else if (err instanceof String && !((String) err).isEmpty()) return (String) err;
            String st = j.optString("status", j.optString("state", "")).toLowerCase(Locale.ROOT);
            if (st.equals("failed") || st.equals("error")) {
                String m = j.optString("message", j.optString("detail", ""));
                if (!m.isEmpty()) return m;
            }
            java.util.Iterator<String> keys = j.keys();
            while (keys.hasNext()) {
                String m = findErrorMessage(j.opt(keys.next()), depth + 1);
                if (!m.isEmpty()) return m;
            }
        } else if (o instanceof JSONArray) {
            JSONArray a = (JSONArray) o;
            for (int i = 0; i < a.length(); i++) {
                String m = findErrorMessage(a.opt(i), depth + 1);
                if (!m.isEmpty()) return m;
            }
        }
        return "";
    }

    /**
     * Build a Hebrew error that names the real reason from Google's body.
     * model/formatLabel may be null when not relevant.
     */
    static GeminiException fromHttp(int code, String body, String model, String formatLabel) {
        String[] parsed = parseGoogleError(body);
        String msg = parsed[0], status = parsed[1], reason = parsed[2];
        String hay = ((body == null ? "" : body) + " " + msg + " " + status + " " + reason)
                .toLowerCase(Locale.ROOT);
        String shortMsg = truncate(msg, 280);

        GeminiException e = new GeminiException("");
        e.code = code; e.body = body == null ? "" : body; e.googleMsg = msg;
        e.authError = hay.contains("api_key_invalid") || hay.contains("api key not valid")
                || hay.contains("api key expired") || code == 401;
        e.mimeError = hay.contains("mime") || hay.contains("unsupported audio")
                || hay.contains("unsupported format") || hay.contains("unsupported file")
                || hay.contains("unsupported media") || hay.contains("unsupported_media")
                || hay.contains("invalid audio") || hay.contains("audio format")
                || hay.contains("codec")
                || (hay.contains("format") && hay.contains("not supported"))
                || (hay.contains("format") && hay.contains("unsupported"));
        e.quotaError = code == 429 || hay.contains("resource_exhausted") || hay.contains("quota")
                || hay.contains("rate limit") || hay.contains("too many requests");
        e.permissionError = !e.authError && (code == 403 || hay.contains("permission_denied")
                || hay.contains("permission denied") || hay.contains("not authorized")
                || hay.contains("api key") && hay.contains("blocked"));
        e.modelError = hay.contains("model") && (code == 404 || hay.contains("not_found")
                || hay.contains("not found") || hay.contains("does not exist")
                || hay.contains("not supported") || hay.contains("not available"));
        e.tooLargeError = code == 413 || hay.contains("too large") || hay.contains("file size")
                || hay.contains("exceeds the maximum") || hay.contains("maximum file")
                || hay.contains("payload size") || hay.contains("too long")
                || (hay.contains("duration") && (hay.contains("exceed") || hay.contains("maximum")
                    || hay.contains("too")));

        String text;
        if (e.authError) {
            text = "מפתח Gemini אינו תקין (API_KEY_INVALID). בדוק שהעתקת את המפתח המלא מ־Google AI Studio "
                    + "והדבק אותו רק בהגדרות האפליקציה — אל תשלח מפתח בצ׳אט."
                    + (shortMsg.isEmpty() ? "" : " הודעת Google: " + shortMsg);
        } else if (e.mimeError) {
            text = "פורמט השמע" + (formatLabel == null || formatLabel.isEmpty() ? "" : " שזוהה (" + formatLabel + ")")
                    + " אינו נתמך אצל Gemini"
                    + (shortMsg.isEmpty() ? "." : ": " + shortMsg);
        } else if (e.quotaError) {
            text = "הגעת למכסת Gemini כרגע (429)"
                    + (shortMsg.isEmpty() ? "." : ": " + shortMsg)
                    + " חכה כמה דקות ונסה שוב.";
        } else if (e.tooLargeError) {
            text = "הקובץ גדול או ארוך מדי ל־Gemini"
                    + (shortMsg.isEmpty() ? "." : ": " + shortMsg)
                    + " נסה לחתוך את ההקלטה לחלקים קצרים יותר ולתמלל כל חלק בנפרד.";
        } else if (e.permissionError) {
            text = "אין הרשאה למפתח הזה אצל Google (403)"
                    + (shortMsg.isEmpty() ? "." : ": " + shortMsg)
                    + " בדוק שהמפתח שייך לפרויקט שבו Gemini API מופעל, או צור מפתח חדש חינמי ב־AI Studio.";
        } else if (e.modelError) {
            text = "המודל" + (model == null || model.isEmpty() ? "" : " " + model)
                    + " לא נמצא או אינו זמין למפתח הזה (404)"
                    + (shortMsg.isEmpty() ? "." : ": " + shortMsg);
        } else if (code == 404) {
            text = "המשאב לא נמצא אצל Google (404)"
                    + (shortMsg.isEmpty() ? "." : ": " + shortMsg)
                    + " נסה שוב.";
        } else if (code >= 500) {
            text = "שרת Gemini עמוס או תקול כרגע (" + code + ")"
                    + (shortMsg.isEmpty() ? "." : ": " + shortMsg)
                    + " נסה שוב בעוד כמה דקות.";
        } else if (code == 400) {
            text = "Google דחה את הבקשה (400)"
                    + (shortMsg.isEmpty() ? " בלי פירוט נוסף." : ": " + shortMsg);
        } else if (code > 0) {
            text = "שגיאת Google (" + code + ")"
                    + (shortMsg.isEmpty() ? "." : ": " + shortMsg);
        } else {
            text = "התמלול נכשל אצל Gemini"
                    + (shortMsg.isEmpty() ? "." : ": " + shortMsg);
        }
        GeminiException out = new GeminiException(text);
        out.code = e.code; out.body = e.body; out.googleMsg = e.googleMsg;
        out.mimeError = e.mimeError; out.authError = e.authError;
        out.permissionError = e.permissionError; out.quotaError = e.quotaError;
        out.modelError = e.modelError; out.tooLargeError = e.tooLargeError;
        return out;
    }

    /** Hebrew message for a bare HTTP failure (used by the key test too). */
    static String httpErrorHe(int code, String body) {
        return fromHttp(code, body, null, null).getMessage();
    }

    private static GeminiException cancelled() {
        GeminiException e = new GeminiException("התמלול בוטל.");
        e.cancelledError = true;
        return e;
    }

    private void checkCancelled() throws GeminiException {
        if (listener != null && listener.cancelled()) throw cancelled();
    }

    private void progress(String s, int p) {
        stage = s; pct = p;
        if (listener != null) listener.progress(s, p);
    }

    private void startHeartbeat() {
        heartbeatOn = true;
        Thread t = new Thread(() -> {
            while (heartbeatOn) {
                try { Thread.sleep(20000); } catch (InterruptedException ignored) { return; }
                if (heartbeatOn && listener != null && !stage.isEmpty())
                    listener.progress(stage, pct);
            }
        });
        t.setDaemon(true);
        t.start();
    }

    // ------------------------------------------------------------ HTTP helpers
    static String readAll(InputStream in) throws Exception {
        if (in == null) return "";
        ByteArrayOutputStream bos = new ByteArrayOutputStream();
        byte[] buf = new byte[65536]; int n;
        while ((n = in.read(buf)) > 0) bos.write(buf, 0, n);
        return bos.toString("UTF-8");
    }

    private HttpURLConnection open(String url, String apiKey, int readTimeoutMs) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        if (listener != null) listener.setActiveConn(c);
        c.setConnectTimeout(30000);
        c.setReadTimeout(readTimeoutMs);
        if (apiKey != null) c.setRequestProperty("x-goog-api-key", apiKey.replaceAll("\\s+", ""));
        return c;
    }

    private String postJson(String url, String apiKey, JSONObject body, int readTimeoutMs,
                            String model, String formatLabel) throws Exception {
        long[] waits = {5000, 15000, 30000};
        for (int attempt = 0; ; attempt++) {
            try {
                return postJsonOnce(url, apiKey, body, readTimeoutMs, model, formatLabel);
            } catch (GeminiException e) {
                boolean transientErr = e.code == 429 || e.code >= 500;
                if (!transientErr || attempt >= waits.length) throw e;
                progress("שרת Gemini עמוס כרגע. מנסה שוב בעוד "
                        + (waits[attempt] / 1000) + " שניות…", 100);
                long until = System.currentTimeMillis() + waits[attempt];
                while (System.currentTimeMillis() < until) {
                    checkCancelled();
                    Thread.sleep(Math.min(500, until - System.currentTimeMillis()));
                }
            }
        }
    }

    private String postJsonOnce(String url, String apiKey, JSONObject body, int readTimeoutMs,
                            String model, String formatLabel) throws Exception {
        checkCancelled();
        HttpURLConnection c = open(url, apiKey, readTimeoutMs);
        try {
            c.setRequestMethod("POST"); c.setDoOutput(true);
            c.setRequestProperty("Content-Type", "application/json");
            byte[] bytes = body.toString().getBytes(StandardCharsets.UTF_8);
            c.setFixedLengthStreamingMode(bytes.length);
            try (OutputStream o = c.getOutputStream()) { o.write(bytes); }
            int code = c.getResponseCode();
            String resp = "";
            try { resp = readAll(code >= 200 && code < 300 ? c.getInputStream() : c.getErrorStream()); }
            catch (Exception ignored) {}
            if (code < 200 || code >= 300) throw fromHttp(code, resp, model, formatLabel);
            return resp;
        } catch (IOException e) {
            checkCancelled();
            throw new GeminiException("בעיית רשת מול Gemini. בדוק אינטרנט ונסה שוב.");
        } finally { c.disconnect(); }
    }

    // ------------------------------------------------------- format detection
    static class AudioInfo {
        String mime = "";        // normalized MIME to declare to Gemini
        String format = "";      // human label, e.g. "M4A", "OGG/Opus", "AMR-NB"
        String codec = "";       // MediaExtractor codec MIME, if known
        long durationMs = -1;
        boolean supported = false;
    }

    private static boolean startsWith(byte[] b, int off, String s) {
        if (b.length < off + s.length()) return false;
        for (int i = 0; i < s.length(); i++) if (b[off + i] != (byte) s.charAt(i)) return false;
        return true;
    }

    private static boolean containsAscii(byte[] b, String s) {
        outer:
        for (int i = 0; i + s.length() <= b.length; i++) {
            for (int j = 0; j < s.length(); j++)
                if (b[i + j] != (byte) s.charAt(j)) continue outer;
            return true;
        }
        return false;
    }

    private static String friendlyCodec(String codec) {
        if (codec == null) return "";
        switch (codec) {
            case "audio/mp4a-latm": return "AAC";
            case "audio/mpeg": return "MP3";
            case "audio/opus": return "Opus";
            case "audio/vorbis": return "Vorbis";
            case "audio/flac": case "audio/x-flac": return "FLAC";
            case "audio/amr-nb": return "AMR-NB";
            case "audio/amr-wb": return "AMR-WB";
            case "audio/3gpp": return "AMR (3GPP)";
            case "audio/alac": return "ALAC";
            case "audio/raw": return "PCM";
            case "audio/g711-alaw": return "G.711 A-law";
            case "audio/g711-mlaw": return "G.711 μ-law";
            case "audio/ac3": return "AC-3";
            case "audio/eac3": return "E-AC-3";
            case "audio/vnd.dts": case "audio/vnd.dts.hd": return "DTS";
            default: return codec;
        }
    }

    private static boolean codecNeedsConversion(String codec) {
        if (codec == null || codec.isEmpty()) return false;
        return codec.equals("audio/amr-nb") || codec.equals("audio/amr-wb")
                || codec.equals("audio/3gpp") || codec.equals("audio/alac")
                || codec.startsWith("audio/g711") || codec.equals("audio/ac3")
                || codec.equals("audio/eac3") || codec.startsWith("audio/vnd.dts")
                || codec.equals("audio/qcelp") || codec.equals("audio/evrc")
                || codec.equals("audio/gsm") || codec.equals("audio/x-ms-wma");
    }

    /** Probe duration + first audio codec with MediaExtractor / retriever. */
    private static void probe(File file, AudioInfo info) {
        MediaExtractor ex = new MediaExtractor();
        try {
            ex.setDataSource(file.getAbsolutePath());
            for (int i = 0; i < ex.getTrackCount(); i++) {
                MediaFormat f = ex.getTrackFormat(i);
                String mime = f.getString(MediaFormat.KEY_MIME);
                if (mime != null && mime.startsWith("audio/")) {
                    info.codec = mime;
                    if (f.containsKey(MediaFormat.KEY_DURATION))
                        info.durationMs = f.getLong(MediaFormat.KEY_DURATION) / 1000;
                    break;
                }
            }
        } catch (Exception ignored) {
        } finally { try { ex.release(); } catch (Exception ignored) {} }
        if (info.durationMs <= 0) {
            MediaMetadataRetriever r = new MediaMetadataRetriever();
            try {
                r.setDataSource(file.getAbsolutePath());
                String d = r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION);
                if (d != null) info.durationMs = Long.parseLong(d);
            } catch (Exception ignored) {
            } finally { try { r.release(); } catch (Exception ignored) {} }
        }
    }

    /**
     * Detect the real format from magic bytes first, then the extractor
     * codec; extension / picker MIME are only a last resort. Supported
     * (declared as-is): MP3, WAV, OGG (Vorbis/Opus), Opus, FLAC, AAC,
     * MP4, M4A, WebM, AIFF. Everything else is converted locally to WAV.
     */
    static AudioInfo detect(File file, String hintMime, String display) {
        AudioInfo info = new AudioInfo();
        byte[] head = new byte[8192];
        int headLen = 0;
        try (FileInputStream in = new FileInputStream(file)) {
            int n;
            while (headLen < head.length && (n = in.read(head, headLen, head.length - headLen)) > 0)
                headLen += n;
        } catch (Exception ignored) {}
        byte[] h = new byte[headLen];
        System.arraycopy(head, 0, h, 0, headLen);
        probe(file, info);

        String name = ((display == null ? "" : display) + " " + file.getName()).toLowerCase(Locale.ROOT);
        String hint = hintMime == null ? "" : hintMime.toLowerCase(Locale.ROOT).split(";")[0].trim();

        if ((startsWith(h, 0, "RIFF") || startsWith(h, 0, "RF64")) && startsWith(h, 8, "WAVE")) {
            info.format = "WAV"; info.mime = "audio/wav"; info.supported = true;
        } else if (startsWith(h, 0, "FORM") && (startsWith(h, 8, "AIFF") || startsWith(h, 8, "AIFC"))) {
            info.format = "AIFF"; info.mime = "audio/aiff"; info.supported = true;
        } else if (startsWith(h, 0, "fLaC")) {
            info.format = "FLAC"; info.mime = "audio/flac"; info.supported = true;
        } else if (startsWith(h, 0, "OggS")) {
            if (containsAscii(h, "OpusHead")) info.format = "OGG/Opus";
            else if (containsAscii(h, "vorbis")) info.format = "OGG/Vorbis";
            else info.format = "OGG";
            info.mime = "audio/ogg"; info.supported = true;
            if ("audio/flac".equals(info.codec) || "audio/x-flac".equals(info.codec))
                info.supported = false; // FLAC-in-OGG: convert rather than risk a rejection
        } else if (startsWith(h, 0, "#!AMR-WB")) {
            info.format = "AMR-WB"; info.mime = "audio/amr"; info.supported = false;
        } else if (startsWith(h, 0, "#!AMR")) {
            info.format = "AMR-NB"; info.mime = "audio/amr"; info.supported = false;
        } else if (startsWith(h, 0, "caff")) {
            info.format = "CAF"; info.mime = "audio/x-caf"; info.supported = false;
        } else if (h.length >= 16
                && (h[0] & 0xFF) == 0x30 && (h[1] & 0xFF) == 0x26 && (h[2] & 0xFF) == 0xB2
                && (h[3] & 0xFF) == 0x75 && (h[4] & 0xFF) == 0x8E && (h[5] & 0xFF) == 0x66
                && (h[6] & 0xFF) == 0xCF && (h[7] & 0xFF) == 0x11) {
            info.format = "WMA"; info.mime = "audio/x-ms-wma"; info.supported = false;
        } else if (h.length >= 12 && startsWith(h, 4, "ftyp")) {
            String brand = new String(h, 8, 4, StandardCharsets.US_ASCII);
            String b = brand.trim().toLowerCase(Locale.ROOT);
            if (b.startsWith("m4a") || b.startsWith("m4b") || b.startsWith("m4p")) {
                info.format = "M4A"; info.mime = "audio/m4a"; info.supported = true;
            } else if (b.startsWith("3gp") || b.startsWith("3g2")) {
                info.format = "3GPP (3GP)"; info.mime = "video/3gpp"; info.supported = false;
            } else if (b.equals("qt")) {
                info.format = "MOV"; info.mime = "video/quicktime"; info.supported = false;
            } else {
                info.format = "MP4"; info.mime = "audio/m4a"; info.supported = true;
            }
            // Opus/Vorbis/FLAC inside an MP4 container is routinely rejected:
            // convert proactively instead of burning an upload on a 400.
            if (info.supported && ("audio/opus".equals(info.codec)
                    || "audio/vorbis".equals(info.codec)
                    || "audio/flac".equals(info.codec) || "audio/x-flac".equals(info.codec)))
                info.supported = false;
        } else if (h.length >= 4 && (h[0] & 0xFF) == 0x1A && (h[1] & 0xFF) == 0x45
                && (h[2] & 0xFF) == 0xDF && (h[3] & 0xFF) == 0xA3) {
            if (containsAscii(h, "matroska") || name.contains(".mkv") || name.contains(".mka")) {
                info.format = "MKV"; info.mime = "audio/x-matroska"; info.supported = false;
            } else {
                info.format = "WebM"; info.mime = "audio/webm"; info.supported = true;
            }
        } else if (startsWith(h, 0, "ID3")) {
            info.format = "MP3"; info.mime = "audio/mpeg"; info.supported = true;
        } else if (h.length >= 3 && (h[0] & 0xFF) == 0xFF && (h[1] & 0xE0) == 0xE0) {
            int layer = (h[1] >> 1) & 0x03;
            if (layer == 0) { // ADTS AAC
                info.format = "AAC"; info.mime = "audio/aac"; info.supported = true;
            } else {
                info.format = "MP3"; info.mime = "audio/mpeg"; info.supported = true;
            }
        } else if (!info.codec.isEmpty()) {
            // Unknown container: trust the extractor codec.
            switch (info.codec) {
                case "audio/mpeg": info.format = "MP3"; info.mime = "audio/mpeg"; info.supported = true; break;
                case "audio/mp4a-latm": case "audio/aac":
                    info.format = "AAC"; info.mime = "audio/aac"; info.supported = true; break;
                case "audio/opus": info.format = "Opus"; info.mime = "audio/opus"; info.supported = true; break;
                case "audio/vorbis": info.format = "OGG/Vorbis"; info.mime = "audio/ogg"; info.supported = true; break;
                case "audio/flac": case "audio/x-flac":
                    info.format = "FLAC"; info.mime = "audio/flac"; info.supported = true; break;
                case "audio/raw":
                    if (name.contains(".aif")) { info.format = "AIFF"; info.mime = "audio/aiff"; info.supported = true; }
                    else if (name.contains(".wav")) { info.format = "WAV"; info.mime = "audio/wav"; info.supported = true; }
                    else { info.format = "PCM"; info.mime = "audio/raw"; info.supported = false; }
                    break;
                default:
                    info.format = friendlyCodec(info.codec);
                    info.mime = info.codec; info.supported = false;
            }
        } else {
            // Last resort: extension, then picker MIME hint.
            if (name.contains(".mp3")) { info.format = "MP3"; info.mime = "audio/mpeg"; info.supported = true; }
            else if (name.contains(".wav")) { info.format = "WAV"; info.mime = "audio/wav"; info.supported = true; }
            else if (name.contains(".flac")) { info.format = "FLAC"; info.mime = "audio/flac"; info.supported = true; }
            else if (name.contains(".aif")) { info.format = "AIFF"; info.mime = "audio/aiff"; info.supported = true; }
            else if (name.contains(".opus")) { info.format = "Opus"; info.mime = "audio/opus"; info.supported = true; }
            else if (name.contains(".ogg") || name.contains(".oga")) { info.format = "OGG"; info.mime = "audio/ogg"; info.supported = true; }
            else if (name.contains(".aac")) { info.format = "AAC"; info.mime = "audio/aac"; info.supported = true; }
            else if (name.contains(".m4a")) { info.format = "M4A"; info.mime = "audio/m4a"; info.supported = true; }
            else if (name.contains(".mp4")) { info.format = "MP4"; info.mime = "audio/m4a"; info.supported = true; }
            else if (name.contains(".webm")) { info.format = "WebM"; info.mime = "audio/webm"; info.supported = true; }
            else if (name.contains(".amr")) { info.format = "AMR"; info.mime = "audio/amr"; info.supported = false; }
            else if (name.contains(".3gp")) { info.format = "3GPP (3GP)"; info.mime = "video/3gpp"; info.supported = false; }
            else if (hint.equals("audio/mpeg") || hint.equals("audio/mp3")) { info.format = "MP3"; info.mime = "audio/mpeg"; info.supported = true; }
            else if (hint.equals("audio/wav") || hint.equals("audio/x-wav") || hint.equals("audio/wave")) { info.format = "WAV"; info.mime = "audio/wav"; info.supported = true; }
            else if (hint.equals("audio/ogg")) { info.format = "OGG"; info.mime = "audio/ogg"; info.supported = true; }
            else if (hint.equals("audio/opus")) { info.format = "Opus"; info.mime = "audio/opus"; info.supported = true; }
            else if (hint.equals("audio/flac") || hint.equals("audio/x-flac")) { info.format = "FLAC"; info.mime = "audio/flac"; info.supported = true; }
            else if (hint.equals("audio/aac")) { info.format = "AAC"; info.mime = "audio/aac"; info.supported = true; }
            else if (hint.equals("audio/mp4") || hint.equals("audio/m4a") || hint.equals("audio/x-m4a")) { info.format = "M4A"; info.mime = "audio/m4a"; info.supported = true; }
            else if (hint.equals("audio/webm")) { info.format = "WebM"; info.mime = "audio/webm"; info.supported = true; }
            else if (hint.equals("audio/aiff") || hint.equals("audio/x-aiff")) { info.format = "AIFF"; info.mime = "audio/aiff"; info.supported = true; }
            else if (!hint.isEmpty()) { info.format = hint; info.mime = hint; info.supported = false; }
            else { info.format = "לא ידוע"; info.mime = "application/octet-stream"; info.supported = false; }
        }

        if (info.supported && codecNeedsConversion(info.codec)) {
            info.supported = false;
            info.format = info.format + "/" + friendlyCodec(info.codec);
        }
        return info;
    }

    private static String fmtDuration(long ms) {
        if (ms <= 0) return "";
        long s = ms / 1000;
        return String.format(Locale.ROOT, "%d:%02d", s / 60, s % 60);
    }

    // ------------------------------------------------------------- WAV convert
    /** Streaming linear resampler to mono 16 kHz PCM16, writing WAV data. */
    private static class WavWriter {
        private final int inputRate;
        private final BufferedOutputStream out;
        private float[] buf = new float[65536];
        private int head = 0, tail = 0;      // valid samples are buf[head..tail)
        private long bufStartAbs = 0;        // absolute index of buf[head]
        private long totalReceived = 0;
        private double nextOutPos = 0;       // in absolute input-sample coordinates
        private final byte[] outBuf = new byte[16384];
        private int outLen = 0;
        long dataBytes = 0;

        WavWriter(int inputRate, OutputStream out) {
            this.inputRate = inputRate > 0 ? inputRate : 16000;
            this.out = new BufferedOutputStream(out, 65536);
        }

        void add(float[] samples, int n) throws IOException {
            if (n <= 0) return;
            if (tail + n > buf.length) {
                int valid = tail - head;
                if (valid + n > buf.length) {
                    float[] bigger = new float[Math.max(buf.length * 2, valid + n)];
                    System.arraycopy(buf, head, bigger, 0, valid);
                    buf = bigger;
                } else {
                    System.arraycopy(buf, head, buf, 0, valid);
                }
                head = 0; tail = valid;
            }
            System.arraycopy(samples, 0, buf, tail, n);
            tail += n;
            totalReceived += n;
            drain(false);
        }

        private float sampleAt(long abs) {
            return buf[head + (int) (abs - bufStartAbs)];
        }

        private void drain(boolean finish) throws IOException {
            double step = inputRate / 16000.0;
            while (true) {
                long idx = (long) Math.floor(nextOutPos);
                if (!finish && idx + 1 >= totalReceived) break;
                if (finish && (totalReceived == 0 || nextOutPos > totalReceived - 1)) break;
                float s0 = sampleAt(idx);
                float s1 = idx + 1 < totalReceived ? sampleAt(idx + 1) : s0;
                double frac = nextOutPos - idx;
                double v = s0 + (s1 - s0) * frac;
                if (v > 1) v = 1; else if (v < -1) v = -1;
                int pcm = (int) Math.round(v * 32767);
                outBuf[outLen++] = (byte) (pcm & 0xFF);
                outBuf[outLen++] = (byte) ((pcm >> 8) & 0xFF);
                dataBytes += 2;
                if (outLen >= outBuf.length - 2) { out.write(outBuf, 0, outLen); outLen = 0; }
                nextOutPos += step;
            }
            long dropTo = (long) Math.floor(nextOutPos);
            long drop = dropTo - bufStartAbs;
            if (drop > 32768) {
                head += (int) drop;
                bufStartAbs = dropTo;
                if (head >= tail) { head = 0; tail = 0; }
            }
        }

        void finish() throws IOException {
            drain(true);
            if (outLen > 0) { out.write(outBuf, 0, outLen); outLen = 0; }
            out.flush();
            out.close();
        }
    }

    private static float decodeAlaw(int a) {
        a ^= 0x55;
        int sign = a & 0x80;
        int exponent = (a >> 4) & 0x07;
        int mantissa = a & 0x0F;
        int sample = exponent == 0 ? (mantissa << 4) + 8
                : ((mantissa << 4) + 0x108) << (exponent - 1);
        return (sign != 0 ? sample : -sample) / 32768f;
    }

    private static float decodeMulaw(int u) {
        u = ~u & 0xFF;
        int sign = u & 0x80;
        int exponent = (u >> 4) & 0x07;
        int mantissa = u & 0x0F;
        int sample = (((mantissa << 3) + 0x84) << exponent) - 0x84;
        return (sign != 0 ? -sample : sample) / 32768f;
    }

    /** Convert decoded PCM frames (any channel count / encoding) to mono floats. */
    private static float[] toMono(ByteBuffer bb, int bytes, int channels, int pcmEncoding) {
        if (channels < 1) channels = 1;
        bb.order(ByteOrder.LITTLE_ENDIAN);
        int bytesPerSample = pcmEncoding == AudioFormat.ENCODING_PCM_FLOAT ? 4
                : pcmEncoding == AudioFormat.ENCODING_PCM_8BIT ? 1 : 2;
        int frames = bytes / (bytesPerSample * channels);
        float[] mono = new float[frames];
        for (int i = 0; i < frames; i++) {
            double sum = 0;
            for (int ch = 0; ch < channels; ch++) {
                int pos = (i * channels + ch) * bytesPerSample;
                if (pcmEncoding == AudioFormat.ENCODING_PCM_FLOAT) sum += bb.getFloat(pos);
                else if (pcmEncoding == AudioFormat.ENCODING_PCM_8BIT)
                    sum += ((bb.get(pos) & 0xFF) - 128) / 128.0;
                else sum += bb.getShort(pos) / 32768.0;
            }
            mono[i] = (float) (sum / channels);
        }
        return mono;
    }

    /**
     * Decode the original locally to mono 16 kHz WAV. The original file is
     * only read, never changed. A partial converted file is removed on
     * cancel/failure; the finished converted file is removed by the caller.
     */
    File convertToWav(File original, AudioInfo info, File workDir) throws Exception {
        workDir.mkdirs();
        File wav = new File(workDir, "conv-" + System.currentTimeMillis() + ".wav");
        MediaExtractor extractor = new MediaExtractor();
        MediaCodec codec = null;
        boolean ok = false;
        try {
            try {
                extractor.setDataSource(original.getAbsolutePath());
            } catch (Exception e) {
                throw new GeminiException("לא ניתן לקרוא את הקובץ (פורמט " + info.format
                        + ") במכשיר הזה, ולכן גם לא להמיר אותו. נסה קובץ MP3 / M4A / WAV / OGG.");
            }
            int track = -1;
            MediaFormat format = null;
            for (int i = 0; i < extractor.getTrackCount(); i++) {
                MediaFormat f = extractor.getTrackFormat(i);
                String mime = f.getString(MediaFormat.KEY_MIME);
                if (mime != null && mime.startsWith("audio/")) { track = i; format = f; break; }
            }
            if (track < 0 || format == null)
                throw new GeminiException("לא נמצא ערוץ שמע בקובץ (פורמט " + info.format
                        + "). בחר הקלטת שמע תקינה (MP3 / M4A / WAV / OGG).");
            extractor.selectTrack(track);
            String codecMime = format.getString(MediaFormat.KEY_MIME);
            int sampleRate = format.containsKey(MediaFormat.KEY_SAMPLE_RATE)
                    ? format.getInteger(MediaFormat.KEY_SAMPLE_RATE) : 16000;
            int channels = format.containsKey(MediaFormat.KEY_CHANNEL_COUNT)
                    ? format.getInteger(MediaFormat.KEY_CHANNEL_COUNT) : 1;
            long durationMs = info.durationMs;
            if (durationMs <= 0 && format.containsKey(MediaFormat.KEY_DURATION))
                durationMs = format.getLong(MediaFormat.KEY_DURATION) / 1000;
            long deadline = System.currentTimeMillis()
                    + Math.min(60L * 60 * 1000, Math.max(20L * 60 * 1000, durationMs * 3 / 2));

            progress("ממיר מקומית ל־WAV מונו 16kHz (פורמט " + info.format + " אינו נתמך ישירות)…", 0);

            FileOutputStream fos = new FileOutputStream(wav);
            fos.write(new byte[44]); // WAV header placeholder, patched at the end
            WavWriter writer = new WavWriter(sampleRate, fos);
            long lastReport = 0;

            boolean rawPcm = "audio/raw".equals(codecMime);
            boolean g711 = codecMime != null && codecMime.startsWith("audio/g711");
            if (rawPcm || g711) {
                int pcmEncoding = format.containsKey(MediaFormat.KEY_PCM_ENCODING)
                        ? format.getInteger(MediaFormat.KEY_PCM_ENCODING)
                        : AudioFormat.ENCODING_PCM_16BIT;
                ByteBuffer sampleBuf = ByteBuffer.allocate(1024 * 1024);
                while (true) {
                    checkCancelled();
                    if (System.currentTimeMillis() > deadline)
                        throw new GeminiException("ההמרה המקומית של ההקלטה התארכה מדי. נסה קובץ קצר יותר.");
                    sampleBuf.clear();
                    int size = extractor.readSampleData(sampleBuf, 0);
                    if (size < 0) break;
                    if (g711) {
                        float[] mono = new float[size / Math.max(1, channels)];
                        for (int i = 0; i < mono.length; i++) {
                            double sum = 0;
                            for (int ch = 0; ch < Math.max(1, channels); ch++) {
                                int b = sampleBuf.get(i * Math.max(1, channels) + ch) & 0xFF;
                                sum += "audio/g711-alaw".equals(codecMime) ? decodeAlaw(b) : decodeMulaw(b);
                            }
                            mono[i] = (float) (sum / Math.max(1, channels));
                        }
                        writer.add(mono, mono.length);
                    } else {
                        float[] mono = toMono(sampleBuf, size, channels, pcmEncoding);
                        writer.add(mono, mono.length);
                    }
                    long now = System.currentTimeMillis();
                    if (durationMs > 0 && now - lastReport > 1000) {
                        lastReport = now;
                        int p = (int) Math.min(99, extractor.getSampleTime() / 1000 * 100 / durationMs);
                        progress("ממיר מקומית ל־WAV מונו 16kHz…", p);
                    }
                    if (!extractor.advance()) break;
                }
            } else {
                try {
                    codec = MediaCodec.createDecoderByType(codecMime);
                } catch (Exception e) {
                    throw new GeminiException("אין במכשיר מפענח לפורמט " + info.format
                            + " (" + friendlyCodec(codecMime) + "), ולכן לא ניתן להמיר אותו מקומית. "
                            + "המר את ההקלטה ל־MP3 / M4A / WAV ונסה שוב.");
                }
                codec.configure(format, null, null, 0);
                codec.start();
                MediaCodec.BufferInfo bufferInfo = new MediaCodec.BufferInfo();
                boolean inputDone = false, outputDone = false;
                int outRate = sampleRate, outChannels = channels;
                int pcmEncoding = AudioFormat.ENCODING_PCM_16BIT;
                while (!outputDone) {
                    checkCancelled();
                    if (System.currentTimeMillis() > deadline)
                        throw new GeminiException("ההמרה המקומית של ההקלטה התארכה מדי. נסה קובץ קצר יותר.");
                    if (!inputDone) {
                        int inIndex = codec.dequeueInputBuffer(10000);
                        if (inIndex >= 0) {
                            ByteBuffer inBuf = codec.getInputBuffer(inIndex);
                            int size = inBuf == null ? -1 : extractor.readSampleData(inBuf, 0);
                            if (size < 0) {
                                codec.queueInputBuffer(inIndex, 0, 0, 0,
                                        MediaCodec.BUFFER_FLAG_END_OF_STREAM);
                                inputDone = true;
                            } else {
                                codec.queueInputBuffer(inIndex, 0, size,
                                        Math.max(0, extractor.getSampleTime()), 0);
                                extractor.advance();
                            }
                        }
                    }
                    int outIndex = codec.dequeueOutputBuffer(bufferInfo, 10000);
                    if (outIndex == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) {
                        MediaFormat outFormat = codec.getOutputFormat();
                        if (outFormat.containsKey(MediaFormat.KEY_SAMPLE_RATE))
                            outRate = outFormat.getInteger(MediaFormat.KEY_SAMPLE_RATE);
                        if (outFormat.containsKey(MediaFormat.KEY_CHANNEL_COUNT))
                            outChannels = outFormat.getInteger(MediaFormat.KEY_CHANNEL_COUNT);
                        if (outFormat.containsKey(MediaFormat.KEY_PCM_ENCODING))
                            pcmEncoding = outFormat.getInteger(MediaFormat.KEY_PCM_ENCODING);
                        if (writer.totalReceived == 0 && outRate != sampleRate)
                            writer = new WavWriter(outRate, fos);
                    } else if (outIndex >= 0) {
                        if (bufferInfo.size > 0) {
                            ByteBuffer outBuf = codec.getOutputBuffer(outIndex);
                            if (outBuf != null) {
                                outBuf.position(bufferInfo.offset);
                                outBuf.limit(bufferInfo.offset + bufferInfo.size);
                                ByteBuffer slice = outBuf.slice();
                                float[] mono = toMono(slice, bufferInfo.size, outChannels, pcmEncoding);
                                writer.add(mono, mono.length);
                            }
                            long now = System.currentTimeMillis();
                            if (durationMs > 0 && now - lastReport > 1000) {
                                lastReport = now;
                                int p = (int) Math.min(99,
                                        bufferInfo.presentationTimeUs / 1000 * 100 / durationMs);
                                progress("ממיר מקומית ל־WAV מונו 16kHz…", p);
                            }
                        }
                        codec.releaseOutputBuffer(outIndex, false);
                        if ((bufferInfo.flags & MediaCodec.BUFFER_FLAG_END_OF_STREAM) != 0)
                            outputDone = true;
                    }
                }
            }
            writer.finish();
            if (writer.dataBytes == 0)
                throw new GeminiException("ההמרה המקומית לא הפיקה שמע מהקובץ (פורמט " + info.format
                        + "). בדוק שההקלטה תקינה ונסה שוב.");
            // Patch the WAV header now that the data size is known.
            try (RandomAccessFile raf = new RandomAccessFile(wav, "rw")) {
                ByteBuffer header = ByteBuffer.allocate(44).order(ByteOrder.LITTLE_ENDIAN);
                header.put("RIFF".getBytes(StandardCharsets.US_ASCII));
                header.putInt((int) (36 + writer.dataBytes));
                header.put("WAVE".getBytes(StandardCharsets.US_ASCII));
                header.put("fmt ".getBytes(StandardCharsets.US_ASCII));
                header.putInt(16);
                header.putShort((short) 1);      // PCM
                header.putShort((short) 1);      // mono
                header.putInt(16000);
                header.putInt(32000);            // byte rate
                header.putShort((short) 2);      // block align
                header.putShort((short) 16);     // bits per sample
                header.put("data".getBytes(StandardCharsets.US_ASCII));
                header.putInt((int) writer.dataBytes);
                raf.seek(0);
                raf.write(header.array());
            }
            if (info.durationMs <= 0) info.durationMs = writer.dataBytes / 32; // 16kHz mono PCM16
            progress("ההמרה ל־WAV הושלמה", 100);
            ok = true;
            return wav;
        } catch (GeminiException e) {
            throw e;
        } catch (Exception e) {
            checkCancelled();
            throw new GeminiException("ההמרה המקומית של ההקלטה (פורמט " + info.format + ") נכשלה: "
                    + truncate(e.getMessage() == null ? e.toString() : e.getMessage(), 200)
                    + " נסה קובץ MP3 / M4A / WAV / OGG.");
        } finally {
            if (codec != null) {
                try { codec.stop(); } catch (Exception ignored) {}
                try { codec.release(); } catch (Exception ignored) {}
            }
            try { extractor.release(); } catch (Exception ignored) {}
            if (!ok && wav.exists()) wav.delete(); // partial conversion only; original untouched
        }
    }


    private static String convertedDisplayName(String display) {
        String base = display == null || display.isEmpty() ? "recording" : display;
        int dot = base.lastIndexOf('.');
        if (dot > 0) base = base.substring(0, dot);
        return base + ".wav";
    }

    /**
     * Decode locally, then encode AAC in an M4A container — a format and
     * MIME type (audio/m4a) the transcription model documents as supported.
     * The intermediate WAV is deleted; the original is never touched.
     */
    File convertToM4a(File original, AudioInfo info, File workDir) throws Exception {
        File wav = convertToWav(original, info, workDir);
        File m4a = new File(workDir, "conv-" + System.currentTimeMillis() + ".m4a");
        MediaCodec encoder = null;
        MediaMuxer muxer = null;
        boolean ok = false;
        try {
            progress("מקודד ל־M4A…", 0);
            MediaFormat fmt = MediaFormat.createAudioFormat("audio/mp4a-latm", 16000, 1);
            fmt.setInteger(MediaFormat.KEY_BIT_RATE, 64000);
            fmt.setInteger(MediaFormat.KEY_AAC_PROFILE,
                    MediaCodecInfo.CodecProfileLevel.AACObjectLC);
            fmt.setInteger(MediaFormat.KEY_MAX_INPUT_SIZE, 16384);
            encoder = MediaCodec.createEncoderByType("audio/mp4a-latm");
            encoder.configure(fmt, null, null, MediaCodec.CONFIGURE_FLAG_ENCODE);
            encoder.start();
            muxer = new MediaMuxer(m4a.getAbsolutePath(), MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4);
            int track = -1;
            boolean muxStarted = false, inputDone = false, outputDone = false;
            long ptsUs = 0;
            MediaCodec.BufferInfo bi = new MediaCodec.BufferInfo();
            try (FileInputStream in = new FileInputStream(wav)) {
                byte[] skip = new byte[44];
                int skipped = 0;
                while (skipped < 44) {
                    int n = in.read(skip, skipped, 44 - skipped);
                    if (n < 0) break;
                    skipped += n;
                }
                byte[] pcm = new byte[8192];
                int pcmLen = 0;
                while (!outputDone) {
                    checkCancelled();
                    if (!inputDone) {
                        int idx = encoder.dequeueInputBuffer(10000);
                        if (idx >= 0) {
                            ByteBuffer ib = encoder.getInputBuffer(idx);
                            ib.clear();
                            if (pcmLen == 0) pcmLen = in.read(pcm);
                            if (pcmLen < 0) {
                                encoder.queueInputBuffer(idx, 0, 0, ptsUs,
                                        MediaCodec.BUFFER_FLAG_END_OF_STREAM);
                                inputDone = true;
                            } else {
                                int n = Math.min(pcmLen, ib.remaining());
                                ib.put(pcm, 0, n);
                                encoder.queueInputBuffer(idx, 0, n, ptsUs, 0);
                                ptsUs += n * 1000000L / 32000L; // mono 16kHz PCM16
                                if (n < pcmLen) {
                                    System.arraycopy(pcm, n, pcm, 0, pcmLen - n);
                                    pcmLen -= n;
                                } else pcmLen = 0;
                            }
                        }
                    }
                    int outIdx = encoder.dequeueOutputBuffer(bi, 10000);
                    if (outIdx == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) {
                        track = muxer.addTrack(encoder.getOutputFormat());
                        muxer.start();
                        muxStarted = true;
                    } else if (outIdx >= 0) {
                        ByteBuffer ob = encoder.getOutputBuffer(outIdx);
                        if (ob != null && bi.size > 0 && muxStarted
                                && (bi.flags & MediaCodec.BUFFER_FLAG_CODEC_CONFIG) == 0) {
                            ob.position(bi.offset);
                            ob.limit(bi.offset + bi.size);
                            muxer.writeSampleData(track, ob, bi);
                        }
                        encoder.releaseOutputBuffer(outIdx, false);
                        if ((bi.flags & MediaCodec.BUFFER_FLAG_END_OF_STREAM) != 0)
                            outputDone = true;
                    }
                }
            }
            if (!muxStarted || m4a.length() < 1024)
                throw new GeminiException("ההמרה המקומית ל־M4A לא הפיקה קובץ תקין. נסה קובץ MP3 / M4A / WAV / OGG.");
            AudioInfo check = detect(m4a, "audio/m4a", m4a.getName());
            if (!check.supported || !"audio/m4a".equals(check.mime))
                throw new GeminiException("הקובץ שהומר אינו M4A תקין. נסה קובץ MP3 / M4A / WAV / OGG.");
            progress("ההמרה ל־M4A הושלמה", 100);
            ok = true;
            return m4a;
        } catch (GeminiException e) {
            throw e;
        } catch (Exception e) {
            checkCancelled();
            throw new GeminiException("ההמרה המקומית ל־M4A נכשלה. נסה קובץ MP3 / M4A / WAV / OGG.");
        } finally {
            if (encoder != null) {
                try { encoder.stop(); } catch (Exception ignored) {}
                try { encoder.release(); } catch (Exception ignored) {}
            }
            if (muxer != null) {
                try { muxer.stop(); } catch (Exception ignored) {}
                try { muxer.release(); } catch (Exception ignored) {}
            }
            if (wav.exists()) wav.delete();
            if (!ok && m4a.exists()) m4a.delete();
        }
    }

    // ------------------------------------------------------------------ upload
    /** Resumable Files API upload with real byte progress; waits until ACTIVE. */
    private JSONObject upload(File file, String mime, String display, String apiKey,
                              String formatLabel) throws Exception {
        long size = file.length();
        if (size > MAX_UPLOAD_BYTES) {
            GeminiException e = new GeminiException("הקובץ גדול מדי ל־Gemini ("
                    + String.format(Locale.ROOT, "%.1f", size / 1073741824.0)
                    + "GB, המגבלה כ־2GB). חתוך את ההקלטה לחלקים ולתמלל כל חלק בנפרד.");
            e.tooLargeError = true;
            throw e;
        }
        progress("מתחבר ל־Gemini…", 0);
        HttpURLConnection start = open(UPLOAD_URL, apiKey, 60000);
        String uploadUrl;
        try {
            start.setRequestMethod("POST"); start.setDoOutput(true);
            start.setRequestProperty("X-Goog-Upload-Protocol", "resumable");
            start.setRequestProperty("X-Goog-Upload-Command", "start");
            start.setRequestProperty("X-Goog-Upload-Header-Content-Length", String.valueOf(size));
            start.setRequestProperty("X-Goog-Upload-Header-Content-Type", mime);
            start.setRequestProperty("Content-Type", "application/json");
            byte[] meta = new JSONObject().put("file", new JSONObject()
                    .put("display_name", display == null || display.isEmpty() ? "recording" : display))
                    .toString().getBytes(StandardCharsets.UTF_8);
            start.setFixedLengthStreamingMode(meta.length);
            try (OutputStream o = start.getOutputStream()) { o.write(meta); }
            int sc = start.getResponseCode();
            if (sc < 200 || sc >= 300) {
                String b = ""; try { b = readAll(start.getErrorStream()); } catch (Exception ignored) {}
                throw fromHttp(sc, b, null, formatLabel);
            }
            uploadUrl = start.getHeaderField("x-goog-upload-url");
            // Google requires every non-final chunk to be a multiple of this
            // granularity (8388608 = 8MB); 4MB chunks are rejected with 400.
            try {
                String g = start.getHeaderField("x-goog-upload-chunk-granularity");
                if (g != null) chunkGranularity = Math.max(1L, Long.parseLong(g.trim()));
            } catch (Exception ignored) {}
        } catch (IOException e) {
            checkCancelled();
            throw new GeminiException("בעיית רשת בהתחברות ל־Gemini. בדוק אינטרנט ונסה שוב.");
        } finally { start.disconnect(); }
        if (uploadUrl == null || uploadUrl.isEmpty())
            throw new GeminiException("Gemini לא החזיר כתובת העלאה. נסה שוב.");

        // Chunk size must be a multiple of Google's granularity (8MB);
        // the final chunk may be smaller. 4MB chunks got a 400.
        final int CH = (int) Math.min(Integer.MAX_VALUE - 8,
                Math.max(chunkGranularity, ((8L * 1048576 + chunkGranularity - 1) / chunkGranularity) * chunkGranularity));
        JSONObject fileInfo = null;
        try (RandomAccessFile raf = new RandomAccessFile(file, "r")) {
            long off = 0;
            while (off < size) {
                checkCancelled();
                int len = (int) Math.min(CH, size - off);
                byte[] chunk = new byte[len];
                raf.seek(off); raf.readFully(chunk);
                boolean last = off + len >= size;
                Exception lastErr = null; boolean done = false;
                for (int attempt = 1; attempt <= 3 && !done; attempt++) {
                    checkCancelled();
                    HttpURLConnection up = null;
                    try {
                        up = open(uploadUrl, null, 180000);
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
                            GeminiException ge = fromHttp(uc, b, null, formatLabel);
                            if (uc < 500 && uc != 429) throw ge;
                            lastErr = ge;
                        }
                    } catch (IOException e) {
                        checkCancelled();
                        lastErr = new GeminiException("בעיית רשת בהעלאה. בדוק אינטרנט ונסה שוב.");
                    } finally { if (up != null) up.disconnect(); }
                    if (!done && attempt < 3) Thread.sleep(2000L * attempt);
                }
                if (!done) throw lastErr != null ? lastErr
                        : new GeminiException("העלאת חלק מהקובץ נכשלה. נסה שוב.");
                off += len;
                progress("מעלה את ההקלטה ל־Gemini…", (int) Math.round(off * 100.0 / size));
            }
        }
        if (fileInfo == null || fileInfo.optString("uri").isEmpty())
            throw new GeminiException("ההעלאה לא הושלמה אצל Gemini. נסה שוב.");

        progress("ההקלטה עלתה, Gemini מעבד אותה…", 100);
        long deadline = System.currentTimeMillis() + 300000;
        while ("PROCESSING".equals(fileInfo.optString("state"))) {
            checkCancelled();
            if (System.currentTimeMillis() > deadline)
                throw new GeminiException("עיבוד הקובץ אצל Gemini מתארך מדי. נסה שוב בעוד כמה דקות.");
            Thread.sleep(3000);
            HttpURLConnection chk = open(BASE + "/" + fileInfo.optString("name"), apiKey, 60000);
            try {
                int code = chk.getResponseCode();
                if (code >= 200 && code < 300)
                    fileInfo = new JSONObject(readAll(chk.getInputStream()));
            } catch (IOException ignored) {
                checkCancelled();
            } finally { chk.disconnect(); }
        }
        if ("FAILED".equals(fileInfo.optString("state"))) {
            String detail = "";
            JSONObject err = fileInfo.optJSONObject("error");
            if (err != null) detail = err.optString("message", "");
            GeminiException e = new GeminiException("עיבוד הקובץ נכשל אצל Gemini"
                    + (formatLabel == null ? "" : " (פורמט " + formatLabel + ")")
                    + (detail.isEmpty() ? "." : ": " + truncate(detail, 280)));
            e.mimeError = true; // almost always an unsupported container/codec: convert + retry
            throw e;
        }
        return fileInfo;
    }

    // ------------------------------------------------- Interactions (primary)
    private static String joinChunks(List<String> chunks) {
        StringBuilder sb = new StringBuilder();
        for (String raw : chunks) {
            if (raw == null) continue;
            String chunk = raw;
            if (chunk.trim().isEmpty()) continue;
            if (sb.length() == 0) { sb.append(chunk); continue; }
            char lastChar = sb.charAt(sb.length() - 1);
            String trimmed = chunk.trim();
            boolean segmentStart = trimmed.matches("^(\\[?\\d{1,2}:\\d{2}.*|דובר[^:]{0,20}:.*|Speaker[^:]{0,20}:.*)$");
            if (lastChar == '\n' || chunk.startsWith("\n")) sb.append(chunk);
            else if (segmentStart) sb.append('\n').append(trimmed);
            else if (trimmed.startsWith(".") || trimmed.startsWith(",") || trimmed.startsWith("?")
                    || trimmed.startsWith("!") || trimmed.startsWith(":") || trimmed.startsWith(")"))
                sb.append(trimmed);
            else if (lastChar == ' ') sb.append(trimmed);
            else sb.append(' ').append(trimmed);
        }
        return sb.toString().trim();
    }

    private static void collectContentText(Object content, List<String> out) {
        if (content instanceof String) { out.add((String) content); return; }
        if (content instanceof JSONArray) {
            JSONArray arr = (JSONArray) content;
            for (int i = 0; i < arr.length(); i++) {
                JSONObject item = arr.optJSONObject(i);
                if (item == null) continue;
                String t = item.optString("text", "");
                if (!t.isEmpty()) out.add(t);
                else if (item.has("content")) collectContentText(item.opt("content"), out);
            }
        } else if (content instanceof JSONObject) {
            JSONObject o = (JSONObject) content;
            String t = o.optString("text", "");
            if (!t.isEmpty()) out.add(t);
            else if (o.has("content")) collectContentText(o.opt("content"), out);
        }
    }

    /** REST output: output_text, and/or steps[].content[] text. */
    private static String extractInteractionText(JSONObject root) {
        String direct = root.optString("output_text", "");
        if (direct.trim().isEmpty()) direct = root.optString("outputText", "");
        if (!direct.trim().isEmpty()) return direct.trim();
        List<String> chunks = new ArrayList<>();
        JSONArray steps = root.optJSONArray("steps");
        if (steps != null) {
            for (int i = 0; i < steps.length(); i++) {
                JSONObject step = steps.optJSONObject(i);
                if (step == null) continue;
                if (step.has("content")) collectContentText(step.opt("content"), chunks);
                else if (!step.optString("text", "").isEmpty()) chunks.add(step.optString("text"));
                else if (!step.optString("output_text", "").isEmpty())
                    chunks.add(step.optString("output_text"));
            }
        }
        if (chunks.isEmpty()) {
            Object output = root.opt("output");
            if (output == null) output = root.opt("outputs");
            collectContentText(output, chunks);
        }
        if (chunks.isEmpty()) { // generateContent-shaped fallback, just in case
            JSONArray cands = root.optJSONArray("candidates");
            if (cands != null && cands.length() > 0) {
                JSONObject content = cands.optJSONObject(0) == null ? null
                        : cands.optJSONObject(0).optJSONObject("content");
                if (content != null) collectContentText(content.optJSONArray("parts"), chunks);
            }
        }
        return joinChunks(chunks);
    }

    private String transcribeInteractions(String apiKey, String fileUri, AudioInfo info) throws Exception {
        JSONObject mode = new JSONObject()
                .put("type", "verbatim")
                .put("timestamp_granularities", new JSONArray().put("word"));
        // Speaker diarization is only supported up to 15 minutes; with an
        // unknown duration it is omitted rather than risking a rejection.
        if (info.durationMs > 0 && info.durationMs <= DIARIZATION_MAX_MS)
            mode.put("diarization_mode", "speaker");
        JSONObject body = new JSONObject()
                .put("model", "gemini-transcribe-1")
                .put("input", new JSONArray().put(new JSONObject()
                        .put("type", "audio")
                        .put("uri", fileUri)
                        .put("mime_type", info.mime)))
                .put("generation_config", new JSONObject().put("transcription_config",
                        new JSONObject()
                                .put("language_codes", new JSONArray().put("he-IL"))
                                .put("mode", mode)))
                .put("background", true);

        progress("מתמלל בעברית… הקלטה ארוכה יכולה לקחת כמה דקות", 100);
        String resp = postJson(BASE + "/interactions", apiKey, body, 120000,
                "gemini-transcribe-1", info.format);
        JSONObject root = new JSONObject(resp);
        String text = extractInteractionText(root);
        String status = root.optString("status", root.optString("state", "")).toLowerCase(Locale.ROOT);
        if (!text.isEmpty() && (status.isEmpty() || status.equals("completed")
                || status.equals("succeeded") || status.equals("success") || status.equals("done")))
            return text;
        if (status.equals("failed") || status.equals("error"))
            throw fromHttp(0, resp, "gemini-transcribe-1", info.format);

        String id = root.optString("id", "");
        if (id.isEmpty()) id = root.optString("name", "");
        if (id.isEmpty()) {
            JSONObject nested = root.optJSONObject("interaction");
            if (nested != null) id = nested.optString("id", nested.optString("name", ""));
        }
        if (id.isEmpty())
            throw new GeminiException("Gemini לא החזיר מזהה תמלול. תשובת Google: "
                    + truncate(resp, 280));
        String pollUrl = id.startsWith("interactions/")
                ? BASE + "/" + id
                : BASE + "/interactions/" + id;

        long budget = info.durationMs > 0
                ? Math.min(3L * 60 * 60 * 1000, Math.max(30L * 60 * 1000, info.durationMs * 2))
                : 60L * 60 * 1000;
        long deadline = System.currentTimeMillis() + budget;
        int transientErrors = 0;
        while (true) {
            checkCancelled();
            if (System.currentTimeMillis() > deadline)
                throw new GeminiException("התמלול אצל Gemini מתארך מדי (מעל "
                        + (budget / 60000) + " דקות). נסה שוב, או חתוך את ההקלטה לחלקים.");
            for (int i = 0; i < 8; i++) { // ~4s, interruptible by cancel
                checkCancelled();
                Thread.sleep(500);
            }
            progress("מתמלל בעברית… הקלטה ארוכה יכולה לקחת כמה דקות", 100);
            HttpURLConnection c = open(pollUrl, apiKey, 60000);
            String pollResp;
            int code;
            try {
                code = c.getResponseCode();
                pollResp = readAll(code >= 200 && code < 300 ? c.getInputStream() : c.getErrorStream());
            } catch (IOException e) {
                checkCancelled();
                if (++transientErrors > 5)
                    throw new GeminiException("בעיית רשת בבדיקת מצב התמלול מול Gemini. בדוק אינטרנט ונסה שוב.");
                continue;
            } finally { c.disconnect(); }
            if (code < 200 || code >= 300) {
                if ((code >= 500 || code == 429) && ++transientErrors <= 5) continue;
                throw fromHttp(code, pollResp, "gemini-transcribe-1", info.format);
            }
            transientErrors = 0;
            JSONObject poll = new JSONObject(pollResp);
            String st = poll.optString("status", poll.optString("state", "")).toLowerCase(Locale.ROOT);
            if (st.equals("completed") || st.equals("succeeded") || st.equals("success")
                    || st.equals("done")) {
                String t = extractInteractionText(poll);
                if (t.isEmpty())
                    throw new GeminiException("Gemini סיים את התמלול בלי להחזיר טקסט. נסה שוב.");
                return t;
            }
            if (st.equals("failed") || st.equals("error"))
                throw fromHttp(0, pollResp, "gemini-transcribe-1", info.format);
            if (st.equals("cancelled") || st.equals("canceled")) {
                checkCancelled();
                throw new GeminiException("התמלול בוטל אצל Gemini. נסה שוב.");
            }
            if (st.isEmpty()) {
                String t = extractInteractionText(poll);
                if (!t.isEmpty()) return t;
            }
            // queued / in_progress / processing / running: keep polling
        }
    }

    // ---------------------------------------------- generateContent (fallback)
    private String generateContentOnce(String apiKey, String model, JSONObject body,
                                       String formatLabel) throws Exception {
        String resp = postJson(BASE + "/models/" + model + ":generateContent",
                apiKey, body, 900000, model, formatLabel);
        JSONObject root = new JSONObject(resp);
        JSONArray cands = root.optJSONArray("candidates");
        List<String> chunks = new ArrayList<>();
        if (cands != null && cands.length() > 0 && cands.optJSONObject(0) != null) {
            JSONObject content = cands.optJSONObject(0).optJSONObject("content");
            if (content != null) collectContentText(content.optJSONArray("parts"), chunks);
        }
        String text = joinChunks(chunks);
        if (text.isEmpty()) {
            JSONObject feedback = root.optJSONObject("promptFeedback");
            String block = feedback == null ? "" : feedback.optString("blockReason", "");
            throw new GeminiException(block.isEmpty()
                    ? "Gemini (" + model + ") לא החזיר טקסט. נסה שוב."
                    : "Gemini (" + model + ") חסם את הבקשה: " + block);
        }
        return text;
    }

    /** Text generation with model fallback; auth/permission errors stop at once. */
    static String generateText(String apiKey, JSONObject body, String[] models,
                               Listener listener) throws Exception {
        GeminiTranscriber t = new GeminiTranscriber(listener);
        Exception last = null;
        for (String model : models) {
            try {
                return t.generateContentOnce(apiKey, model, body, null);
            } catch (GeminiException e) {
                if (e.cancelledError || e.authError || e.permissionError) throw e;
                last = e;
            }
        }
        throw last != null ? last : new GeminiException("Gemini נכשל. נסה שוב.");
    }

    private int maxOutputTokens(long durationMs) {
        if (durationMs <= 0) return 32768;
        long minutes = (durationMs + 59999) / 60000;
        long tokens = minutes * 450; // dense Hebrew speech, with headroom
        if (tokens < 8192) tokens = 8192;
        if (tokens > 65536) tokens = 65536;
        return (int) tokens;
    }

    private String transcribeGenerateContent(String apiKey, String fileUri, AudioInfo info,
                                             String prompt) throws Exception {
        String[] models = {"gemini-helium", "gemini-3.5-flash-lite"};
        int tokens = maxOutputTokens(info.durationMs);
        Exception last = null;
        for (String model : models) {
            checkCancelled();
            progress("מתמלל בעברית במנוע גיבוי (" + model + ")…", 100);
            int attemptTokens = tokens;
            while (true) {
                JSONObject body = new JSONObject()
                        .put("contents", new JSONArray().put(new JSONObject().put("parts",
                                new JSONArray()
                                        .put(new JSONObject().put("fileData", new JSONObject()
                                                .put("mimeType", info.mime)
                                                .put("fileUri", fileUri)))
                                        .put(new JSONObject().put("text", prompt)))))
                        .put("generationConfig", new JSONObject()
                                .put("maxOutputTokens", attemptTokens)
                                .put("temperature", 0));
                try {
                    return generateContentOnce(apiKey, model, body, info.format);
                } catch (GeminiException e) {
                    if (e.cancelledError || e.authError || e.permissionError || e.mimeError) throw e;
                    String hay = (e.body + " " + e.googleMsg).toLowerCase(Locale.ROOT);
                    if (attemptTokens > 8192 && (hay.contains("maxoutputtokens")
                            || hay.contains("output token"))) {
                        attemptTokens = 8192; // model cap is lower: retry same model
                        continue;
                    }
                    last = e;
                    break;
                }
            }
        }
        throw last != null ? last : new GeminiException("מנוע הגיבוי של Gemini נכשל. נסה שוב.");
    }

    // ------------------------------------------------------------- orchestrate
    /**
     * Full flow: detect -> (convert if unsupported) -> upload -> Interactions
     * -> generateContent fallback. A mime/codec rejection at any stage
     * converts the original to WAV, re-uploads and retries the whole chain
     * once. The original file is never deleted.
     */
    public String transcribe(File original, String apiKey, String hintMime,
                             String display, String prompt, File workDir) throws Exception {
        AudioInfo info = detect(original, hintMime, display);
        String dur = fmtDuration(info.durationMs);
        progress("זוהה פורמט " + info.format
                + (info.codec.isEmpty() ? "" : " (" + friendlyCodec(info.codec) + ")")
                + (dur.isEmpty() ? "" : ", אורך " + dur)
                + ". מתחבר ל־Gemini…", 0);
        File[] stale = workDir.listFiles((dir, name) -> name.startsWith("conv-") && (name.endsWith(".wav") || name.endsWith(".m4a")));
        if (stale != null) for (File f : stale) f.delete();
        startHeartbeat();
        File converted = null;
        try {
            boolean didConvert = false;
            File workFile = original;
            AudioInfo workInfo = info;
            while (true) {
                try {
                    if (!workInfo.supported && !didConvert) {
                        converted = convertToWav(original, info, workDir);
                        didConvert = true;
                        workFile = converted;
                        workInfo = wavInfo(info);
                    }
                    String uploadName = didConvert ? convertedDisplayName(display) : display;
                    JSONObject fileInfo = upload(workFile, workInfo.mime, uploadName, apiKey,
                            workInfo.format);
                    String fileUri = fileInfo.optString("uri");
                    try {
                        return transcribeInteractions(apiKey, fileUri, workInfo);
                    } catch (GeminiException primary) {
                        if (primary.cancelledError || primary.authError
                                || primary.permissionError) throw primary;
                        checkCancelled();
                        try {
                            return transcribeGenerateContent(apiKey, fileUri, workInfo, prompt);
                        } catch (GeminiException fallback) {
                            if (fallback.cancelledError || fallback.authError
                                    || fallback.permissionError || fallback.mimeError)
                                throw fallback;
                            throw new GeminiException("התמלול לא הצליח כרגע. "
                                    + fallback.getMessage());
                        }
                    }
                } catch (GeminiException e) {
                    checkCancelled();
                    if (e.mimeError && !didConvert) {
                        progress("Gemini דחה את פורמט " + info.format
                                + ". ממיר מקומית ל־WAV ומנסה שוב…", 0);
                        converted = convertToWav(original, info, workDir);
                        didConvert = true;
                        workFile = converted;
                        workInfo = wavInfo(info);
                        continue;
                    }
                    if (e.mimeError && didConvert)
                        throw new GeminiException(e.getMessage()
                                + " (גם אחרי המרה מקומית ל־M4A, העלאה מחדש וניסיון נוסף. נסה קובץ MP3 / M4A אחר.)");
                    throw e;
                }
            }
        } finally {
            heartbeatOn = false;
            if (converted != null && converted.exists()) converted.delete();
        }
    }

    private static AudioInfo wavInfo(AudioInfo original) {
        AudioInfo w = new AudioInfo();
        w.mime = "audio/wav";
        w.format = "WAV (הומר מ־" + original.format + ")";
        w.codec = "audio/raw";
        w.durationMs = original.durationMs;
        w.supported = true;
        return w;
    }
}
