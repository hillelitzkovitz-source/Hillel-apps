package il.atim.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;

import javax.net.ssl.SSLSocket;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.HashMap;
import java.util.Map;
import org.json.JSONObject;
import javax.net.ssl.SSLSocketFactory;

/**
 * Battery-light background check for the encrypted couple sync.
 * The native side only knows the hashed channel topic — it cannot decrypt
 * anything. It compares the partner's retained ciphertext hash with the
 * last one the app already handled, and posts a discreet notification
 * (no details) when a new update is waiting for approval.
 */
public class SyncCheckJobService extends JobService {
    private static final int JOB_ID = 4202;
    private static final String PREFS = "atim_sync";
    private volatile boolean cancelled = false;

    public static void schedule(Context ctx) {
        SharedPreferences p = ctx.getSharedPreferences(PREFS, MODE_PRIVATE);
        if (p.getString("channel", null) == null) return;
        JobScheduler js = (JobScheduler) ctx.getSystemService(JOB_SCHEDULER_SERVICE);
        if (js == null) return;
        JobInfo info = new JobInfo.Builder(JOB_ID, new ComponentName(ctx, SyncCheckJobService.class))
                .setPeriodic(30 * 60 * 1000L, 10 * 60 * 1000L)
                .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
                .setPersisted(true)
                .build();
        js.schedule(info);
    }

    public static void cancel(Context ctx) {
        JobScheduler js = (JobScheduler) ctx.getSystemService(JOB_SCHEDULER_SERVICE);
        if (js != null) js.cancel(JOB_ID);
    }

    @Override public boolean onStartJob(JobParameters params) {
        cancelled = false;
        new Thread(() -> {
            boolean ok = check();
            jobFinished(params, !ok);
        }).start();
        return true;
    }

    @Override public boolean onStopJob(JobParameters params) {
        cancelled = true;
        return true;
    }

    private boolean check() {
        SharedPreferences p = getSharedPreferences(PREFS, MODE_PRIVATE);
        String channel = p.getString("channel", null);
        String device = p.getString("device", "");
        String handled = p.getString("handledHash", "");
        String notified = p.getString("notifiedHash", "");
        if (channel == null) return true;
        // HTTPS on port 443 first: MQTT ports (8883/8886) are often blocked
        // by network filtering, regular HTTPS usually passes.
        String[] httpsHosts = {"https://ntfy.sh", "https://ntfy.envs.net"};
        for (String host : httpsHosts) {
            if (cancelled) return true;
            try {
                String hash = fetchHttpsPartnerHash(host, channel, device);
                if (hash == null) continue;
                if (!hash.equals(handled) && !hash.equals(notified)) {
                    notifyPending();
                    p.edit().putString("notifiedHash", hash).apply();
                }
                return true;
            } catch (Exception ignored) { }
        }
        String[][] brokers = {{"test.mosquitto.org", "8886"}, {"broker.emqx.io", "8883"}, {"broker.hivemq.com", "8883"}};
        for (String[] b : brokers) {
            if (cancelled) return true;
            try {
                String hash = fetchPartnerHash(b[0], Integer.parseInt(b[1]), channel, device);
                if (hash == null) continue;
                if (!hash.equals(handled) && !hash.equals(notified)) {
                    notifyPending();
                    p.edit().putString("notifiedHash", hash).apply();
                }
                return true;
            } catch (Exception ignored) { }
        }
        return false;
    }

    /** Poll the HTTPS relay (chunked encrypted blob) and hash the partner's latest complete blob. */
    private String fetchHttpsPartnerHash(String host, String channel, String device) throws Exception {
        String topic = "atim-" + channel.substring(channel.indexOf('/') + 1);
        HttpURLConnection c = (HttpURLConnection) new URL(host + "/" + topic + "/json?poll=1&since=12h").openConnection();
        c.setConnectTimeout(8000);
        c.setReadTimeout(10000);
        if (c.getResponseCode() != 200) return null;
        ByteArrayOutputStream bos = new ByteArrayOutputStream();
        try (InputStream in = c.getInputStream()) {
            byte[] buf = new byte[8192]; int n;
            while ((n = in.read(buf)) > 0) { bos.write(buf, 0, n); if (bos.size() > 4_000_000) break; }
        }
        Map<String, String[]> parts = new HashMap<>();
        Map<String, Integer> totals = new HashMap<>();
        String found = null;
        for (String line : bos.toString("UTF-8").split("\n")) {
            if (line.trim().isEmpty()) continue;
            try {
                JSONObject m = new JSONObject(line);
                if (!"message".equals(m.optString("event"))) continue;
                JSONObject chunk = new JSONObject(m.optString("message"));
                String d = chunk.optString("d");
                if (d.isEmpty() || d.equals(device)) continue;
                String key = d + ":" + chunk.optString("id");
                int total = chunk.optInt("n", 0), idx = chunk.optInt("i", -1);
                if (total <= 0 || idx < 0 || idx >= total) continue;
                String[] arr = parts.get(key);
                if (arr == null) { arr = new String[total]; parts.put(key, arr); totals.put(key, total); }
                arr[idx] = chunk.optString("data");
                boolean complete = true;
                StringBuilder blob = new StringBuilder();
                for (String part : arr) { if (part == null) { complete = false; break; } blob.append(part); }
                if (complete) found = sha256Hex(blob.toString().getBytes(StandardCharsets.UTF_8));
            } catch (Exception ignored) { }
        }
        return found;
    }

    /** Minimal MQTT 3.1.1 over TLS: CONNECT, SUBSCRIBE channel/+, read retained. */
    private String fetchPartnerHash(String host, int port, String channel, String device) throws Exception {
        SSLSocketFactory f = (SSLSocketFactory) SSLSocketFactory.getDefault();
        try (SSLSocket s = (SSLSocket) f.createSocket(host, port)) {
            s.setSoTimeout(10000);
            s.startHandshake();
            OutputStream out = s.getOutputStream();
            InputStream in = s.getInputStream();
            ByteArrayOutputStream vh = new ByteArrayOutputStream();
            writeUtf(vh, "MQTT"); vh.write(4); vh.write(2); vh.write(0); vh.write(30);
            writeUtf(vh, "atim-bg-" + device);
            writePacket(out, 0x10, vh.toByteArray());
            int[] head = readPacket(in);
            if (head == null || (head[0] >> 4) != 2) return null;
            ByteArrayOutputStream sub = new ByteArrayOutputStream();
            sub.write(0); sub.write(1);
            writeUtf(sub, channel + "/+"); sub.write(1);
            writePacket(out, 0x82, sub.toByteArray());
            long deadline = System.currentTimeMillis() + 9000;
            String found = null;
            while (System.currentTimeMillis() < deadline && !cancelled) {
                int[] pkt = readPacket(in);
                if (pkt == null) break;
                if ((pkt[0] >> 4) != 3) continue;
                byte[] body = lastBody;
                int tl = ((body[0] & 255) << 8) | (body[1] & 255);
                String topic = new String(body, 2, tl, StandardCharsets.UTF_8);
                int off = 2 + tl;
                int qos = (pkt[0] >> 1) & 3;
                if (qos > 0) off += 2;
                if (topic.equals(channel + "/" + device)) continue;
                if (off >= body.length) continue;
                byte[] payload = new byte[body.length - off];
                System.arraycopy(body, off, payload, 0, payload.length);
                found = sha256Hex(payload);
            }
            try { writePacket(out, 0xE0, new byte[0]); } catch (Exception ignored) { }
            return found;
        }
    }

    private byte[] lastBody;
    private int[] readPacket(InputStream in) throws Exception {
        int h = in.read();
        if (h < 0) return null;
        int mult = 1, len = 0, b;
        do {
            b = in.read();
            if (b < 0) return null;
            len += (b & 127) * mult; mult *= 128;
        } while ((b & 128) != 0);
        if (len > 2_000_000) return null;
        lastBody = new byte[len];
        int read = 0;
        while (read < len) {
            int n = in.read(lastBody, read, len - read);
            if (n < 0) return null;
            read += n;
        }
        return new int[]{h};
    }

    private void writePacket(OutputStream out, int type, byte[] payload) throws Exception {
        out.write(type);
        int n = payload.length;
        do {
            int d = n % 128; n /= 128;
            if (n > 0) d |= 128;
            out.write(d);
        } while (n > 0);
        out.write(payload);
        out.flush();
    }

    private void writeUtf(ByteArrayOutputStream o, String s) throws Exception {
        byte[] b = s.getBytes(StandardCharsets.UTF_8);
        o.write((b.length >> 8) & 255); o.write(b.length & 255); o.write(b);
    }

    private String sha256Hex(byte[] data) throws Exception {
        byte[] d = MessageDigest.getInstance("SHA-256").digest(data);
        StringBuilder sb = new StringBuilder();
        for (byte x : d) sb.append(String.format("%02x", x));
        return sb.toString();
    }

    private void notifyPending() {
        NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        if (nm == null) return;
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel ch = new NotificationChannel("atim_sync", "מים טהורים", NotificationManager.IMPORTANCE_DEFAULT);
            ch.setDescription("עדכונים ממתינים לאישור");
            nm.createNotificationChannel(ch);
        }
        Intent open = new Intent(this, MainActivity.class);
        open.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent pi = PendingIntent.getActivity(this, 3, open,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Notification.Builder b = Build.VERSION.SDK_INT >= 26
                ? new Notification.Builder(this, "atim_sync")
                : new Notification.Builder(this);
        b.setSmallIcon(android.R.drawable.ic_dialog_info)
                .setContentTitle("מים טהורים")
                .setContentText("יש עדכון ממתין לאישור")
                .setContentIntent(pi)
                .setAutoCancel(true);
        try { nm.notify(4203, b.build()); } catch (Exception ignored) { }
    }
}
