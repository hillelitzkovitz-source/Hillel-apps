package il.nigun.app;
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
import android.graphics.BitmapFactory;
import android.os.Build;
import org.json.JSONArray;
import org.json.JSONObject;
import java.io.BufferedReader;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.TimeZone;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

// Automatic daily refresh: pulls each official artist channel's public RSS
// feed, finds today's new singles/clips, updates the widget and notifies
// once. The user does nothing.
public class DailyUpdateJobService extends JobService {
    public static final String ACT_REFRESH_NOW = "il.nigun.app.REFRESH_NOW";
    private static final int JOB_ID = 9101;

    public static void schedule(Context ctx) {
        try {
            JobScheduler js = (JobScheduler) ctx.getSystemService(JOB_SCHEDULER_SERVICE);
            if (js == null) return;
            JobInfo job = new JobInfo.Builder(JOB_ID,
                    new ComponentName(ctx, DailyUpdateJobService.class))
                    .setPeriodic(12L * 3600 * 1000, 2L * 3600 * 1000)
                    .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
                    .setRequiresBatteryNotLow(true)
                    .setPersisted(true)
                    .build();
            js.schedule(job);
        } catch (Exception ignored) {}
    }

    public static void refreshNow(Context ctx) {
        new Thread(() -> refresh(ctx)).start();
    }

    @Override public boolean onStartJob(JobParameters params) {
        new Thread(() -> { refresh(this); jobFinished(params, false); }).start();
        return true;
    }
    @Override public boolean onStopJob(JobParameters params) { return true; }

    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null && ACT_REFRESH_NOW.equals(intent.getAction())) refreshNow(this);
        return START_NOT_STICKY;
    }

    private static String fetch(String url) {
        try {
            HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
            c.setConnectTimeout(12000); c.setReadTimeout(20000);
            c.setRequestProperty("User-Agent", "Mozilla/5.0 (Android) NigunApp");
            if (c.getResponseCode() < 200 || c.getResponseCode() >= 300) return null;
            StringBuilder sb = new StringBuilder();
            try (BufferedReader r = new BufferedReader(new InputStreamReader(c.getInputStream(), "UTF-8"))) {
                char[] buf = new char[8192]; int n;
                while ((n = r.read(buf)) > 0) { sb.append(buf, 0, n); if (sb.length() > 900000) break; }
            }
            return sb.toString();
        } catch (Exception e) { return null; }
    }

    public static void refresh(Context ctx) {
        try {
            SharedPreferences p = ctx.getSharedPreferences("widget", MODE_PRIVATE);
            JSONArray channels = new JSONArray(p.getString("channelsJson", "[]"));
            if (channels.length() == 0) return;
            long cutoff = System.currentTimeMillis() - 48L * 3600 * 1000;
            String bestTitle = "", bestArtist = "", bestId = "";
            long bestAt = 0; int count = 0;
            Pattern idP = Pattern.compile("<yt:videoId>([^<]+)</yt:videoId>");
            Pattern tP = Pattern.compile("<title>([^<]+)</title>");
            Pattern dP = Pattern.compile("<published>([^<]+)</published>");
            SimpleDateFormat fmt = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss", Locale.US);
            fmt.setTimeZone(TimeZone.getTimeZone("UTC"));
            for (int i = 0; i < channels.length(); i++) {
                JSONObject ch = channels.getJSONObject(i);
                String channel = ch.optString("channel");
                if (channel.startsWith("@")) {
                    String cached = p.getString("uc_" + channel, "");
                    if (!cached.isEmpty()) channel = cached;
                    else {
                        String html = fetch("https://www.youtube.com/" + channel);
                        if (html != null) {
                            Matcher cm = Pattern.compile("\"channelId\":\"(UC[0-9A-Za-z_-]{22})\"").matcher(html);
                            if (cm.find()) {
                                channel = cm.group(1);
                                p.edit().putString("uc_" + ch.optString("channel"), channel).apply();
                            }
                        }
                    }
                }
                if (!channel.startsWith("UC")) continue;
                String xml = fetch("https://www.youtube.com/feeds/videos.xml?channel_id=" + channel);
                if (xml == null) continue;
                String[] entries = xml.split("<entry>");
                for (int e = 1; e < entries.length; e++) {
                    Matcher im = idP.matcher(entries[e]);
                    Matcher tm = tP.matcher(entries[e]);
                    Matcher dm = dP.matcher(entries[e]);
                    if (!im.find() || !tm.find() || !dm.find()) continue;
                    long at;
                    try { at = fmt.parse(dm.group(1).substring(0, 19)).getTime(); }
                    catch (Exception ex) { continue; }
                    if (at < cutoff) continue;
                    count++;
                    if (at > bestAt) {
                        bestAt = at; bestId = im.group(1);
                        bestTitle = unescape(tm.group(1));
                        bestArtist = ch.optString("name");
                    }
                }
            }
            if (bestId.isEmpty()) return;
            String prevId = p.getString("newVideoId", "");
            p.edit().putString("newTitle", bestTitle)
                    .putString("newArtist", bestArtist)
                    .putString("newVideoId", bestId)
                    .putInt("newCount", count)
                    .putLong("newAt", System.currentTimeMillis()).apply();
            try {
                HttpURLConnection c = (HttpURLConnection) new URL(
                        "https://i.ytimg.com/vi/" + bestId + "/hqdefault.jpg").openConnection();
                c.setConnectTimeout(8000); c.setReadTimeout(8000);
                try (InputStream in = c.getInputStream()) {
                    Widgets.newArtBitmap = BitmapFactory.decodeStream(in);
                }
            } catch (Exception ignored) {}
            Widgets.refreshAll(ctx);
            if (!bestId.equals(prevId) && !prevId.isEmpty()) notifyNew(ctx, bestTitle, bestArtist);
        } catch (Exception ignored) {}
    }

    private static String unescape(String s) {
        return s.replace("&amp;", "&").replace("&quot;", "\"")
                .replace("&#39;", "'").replace("&lt;", "<").replace("&gt;", ">");
    }

    private static void notifyNew(Context ctx, String title, String artist) {
        try {
            NotificationManager nm = (NotificationManager) ctx.getSystemService(NOTIFICATION_SERVICE);
            if (nm == null || !nm.areNotificationsEnabled()) return;
            if (Build.VERSION.SDK_INT >= 26) {
                nm.createNotificationChannel(new NotificationChannel(
                        "new_songs", "שירים חדשים", NotificationManager.IMPORTANCE_DEFAULT));
            }
            Intent open = new Intent(ctx, MainActivity.class);
            open.putExtra("widgetAction", "new");
            PendingIntent pi = PendingIntent.getActivity(ctx, 55, open,
                    PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            Notification.Builder b = Build.VERSION.SDK_INT >= 26
                    ? new Notification.Builder(ctx, "new_songs") : new Notification.Builder(ctx);
            b.setSmallIcon(android.R.drawable.ic_media_play)
                    .setContentTitle("✦ שיר חדש: " + artist)
                    .setContentText(title)
                    .setContentIntent(pi).setAutoCancel(true);
            nm.notify(9102, b.build());
        } catch (Exception ignored) {}
    }
}
