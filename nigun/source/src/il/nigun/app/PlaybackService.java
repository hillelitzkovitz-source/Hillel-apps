package il.nigun.app;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.media.AudioAttributes;
import android.media.MediaPlayer;
import android.net.Uri;
import android.os.Build;
import android.os.IBinder;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;

// Background playback for radio streams and the user's own local files.
// YouTube clips are never played here (official embed only, visible player).
public class PlaybackService extends Service {
    public static final String ACT_PLAY = "il.nigun.app.PLAY";
    public static final String ACT_TOGGLE = "il.nigun.app.TOGGLE";
    public static final String ACT_STOP = "il.nigun.app.STOP";
    public static final String ACT_NEXT_RADIO = "il.nigun.app.NEXT_RADIO";
    private MediaPlayer player;
    private String title = "", artist = "", art = "", kind = "", source = "";

    public static void play(Context ctx, String source, String title, String artist, String art, String kind) {
        Intent i = new Intent(ctx, PlaybackService.class);
        i.setAction(ACT_PLAY);
        i.putExtra("source", source); i.putExtra("title", title);
        i.putExtra("artist", artist); i.putExtra("art", art); i.putExtra("kind", kind);
        if (Build.VERSION.SDK_INT >= 26) ctx.startForegroundService(i); else ctx.startService(i);
    }
    public static void toggle(Context ctx) {
        Intent i = new Intent(ctx, PlaybackService.class); i.setAction(ACT_TOGGLE);
        try { if (Build.VERSION.SDK_INT >= 26) ctx.startForegroundService(i); else ctx.startService(i); }
        catch (Exception ignored) {}
    }
    public static void stop(Context ctx) {
        Intent i = new Intent(ctx, PlaybackService.class); i.setAction(ACT_STOP);
        try { ctx.startService(i); } catch (Exception ignored) {}
    }

    @Override public IBinder onBind(Intent intent) { return null; }

    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent == null) return START_NOT_STICKY;
        String action = intent.getAction() == null ? "" : intent.getAction();
        if (ACT_PLAY.equals(action)) {
            source = intent.getStringExtra("source");
            title = nz(intent.getStringExtra("title"));
            artist = nz(intent.getStringExtra("artist"));
            art = nz(intent.getStringExtra("art"));
            kind = nz(intent.getStringExtra("kind"));
            startPlayback();
        } else if (ACT_TOGGLE.equals(action)) {
            if (player != null) {
                try {
                    if (player.isPlaying()) { player.pause(); saveState(false); }
                    else { player.start(); saveState(true); }
                    showNotification(player.isPlaying());
                    Widgets.refreshAll(this);
                } catch (Exception ignored) {}
            } else {
                // Nothing loaded: resume last radio/local from widget state.
                SharedPreferences p = getSharedPreferences("widget", MODE_PRIVATE);
                String src = p.getString("source", "");
                String k = p.getString("kind", "");
                if (!src.isEmpty() && ("radio".equals(k) || "local".equals(k))) {
                    source = src; kind = k;
                    title = p.getString("title", ""); artist = p.getString("artist", "");
                    art = p.getString("art", "");
                    startPlayback();
                } else stopSelf();
            }
        } else if (ACT_NEXT_RADIO.equals(action)) {
            nextRadio();
        } else if (ACT_STOP.equals(action)) {
            stopPlayback(); saveState(false); Widgets.refreshAll(this); stopSelf();
        }
        return START_STICKY;
    }

    private void nextRadio() {
        try {
            SharedPreferences p = getSharedPreferences("widget", MODE_PRIVATE);
            org.json.JSONArray arr = new org.json.JSONArray(p.getString("radioJson", "[]"));
            if (arr.length() == 0) { stopSelf(); return; }
            int idx = p.getInt("radioIdx", -1);
            idx = (idx + 1) % arr.length();
            org.json.JSONObject r = arr.getJSONObject(idx);
            p.edit().putInt("radioIdx", idx).apply();
            source = r.optString("url"); title = r.optString("name");
            artist = "רדיו חי"; art = ""; kind = "radio";
            startPlayback();
        } catch (Exception e) { stopSelf(); }
    }

    private void startPlayback() {
        stopPlayback();
        showNotification(true);
        saveState(true);
        Widgets.refreshAll(this);
        new Thread(() -> {
            try {
                MediaPlayer mp = new MediaPlayer();
                mp.setAudioAttributes(new AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_MEDIA)
                        .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build());
                if ("local".equals(kind)) {
                    long id = Long.parseLong(source);
                    Uri uri = android.content.ContentUris.withAppendedId(
                            android.provider.MediaStore.Audio.Media.EXTERNAL_CONTENT_URI, id);
                    mp.setDataSource(this, uri);
                } else {
                    mp.setDataSource(source);
                }
                mp.setOnPreparedListener(m -> { try { m.start(); } catch (Exception ignored) {} });
                mp.setOnErrorListener((m, what, extra) -> { saveState(false); Widgets.refreshAll(this); return true; });
                mp.prepareAsync();
                player = mp;
            } catch (Exception e) {
                saveState(false); Widgets.refreshAll(this);
            }
        }).start();
        loadArtAsync();
    }

    private void stopPlayback() {
        if (player != null) {
            try { player.stop(); } catch (Exception ignored) {}
            try { player.release(); } catch (Exception ignored) {}
            player = null;
        }
    }

    private void saveState(boolean playing) {
        getSharedPreferences("widget", MODE_PRIVATE).edit()
                .putString("title", title).putString("artist", artist)
                .putString("art", art).putString("kind", kind)
                .putString("source", source == null ? "" : source)
                .putBoolean("playing", playing).apply();
    }

    private void loadArtAsync() {
        if (art == null || !art.startsWith("http")) return;
        new Thread(() -> {
            try {
                HttpURLConnection c = (HttpURLConnection) new URL(art).openConnection();
                c.setConnectTimeout(8000); c.setReadTimeout(8000);
                try (InputStream in = c.getInputStream()) {
                    Bitmap b = BitmapFactory.decodeStream(in);
                    if (b != null) {
                        Widgets.artBitmap = b;
                        Widgets.refreshAll(this);
                    }
                }
            } catch (Exception ignored) {}
        }).start();
    }

    private void showNotification(boolean playing) {
        NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        if (Build.VERSION.SDK_INT >= 26 && nm != null) {
            nm.createNotificationChannel(new NotificationChannel(
                    "playback", "ניגון", NotificationManager.IMPORTANCE_LOW));
        }
        Intent open = new Intent(this, MainActivity.class);
        PendingIntent pi = PendingIntent.getActivity(this, 1, open,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Intent tog = new Intent(this, PlaybackService.class); tog.setAction(ACT_TOGGLE);
        PendingIntent pt = PendingIntent.getService(this, 2, tog,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Notification.Builder b = Build.VERSION.SDK_INT >= 26
                ? new Notification.Builder(this, "playback") : new Notification.Builder(this);
        b.setSmallIcon(android.R.drawable.ic_media_play)
                .setContentTitle(title.isEmpty() ? "שיר חדש" : title)
                .setContentText(artist)
                .setContentIntent(pi)
                .setOngoing(playing)
                .addAction(new Notification.Action.Builder(null, playing ? "השהה" : "נגן", pt).build());
        try { startForeground(42, b.build()); } catch (Exception ignored) {}
    }

    private String nz(String s) { return s == null ? "" : s; }

    @Override public void onDestroy() { stopPlayback(); super.onDestroy(); }
}
