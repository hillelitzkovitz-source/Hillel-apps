package il.adina.app;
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
import android.content.pm.PackageInfo;
import android.os.Build;
import org.json.JSONObject;
import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;

// Battery-light background update check: the OS JobScheduler runs this at
// most every ~6 hours inside a 2-hour flex window, only with network and
// battery-not-low, coalesced with other jobs. No wake lock, no foreground
// service, no polling. One tiny HTTPS GET of version.json, then it stops.
public class UpdateCheckJobService extends JobService {
    static final int JOB_PERIODIC = 991001;
    static final int JOB_ONCE = 991002;
    private static final String VERSION_URL = "https://raw.githubusercontent.com/hillelitzkovitz-source/Hillel-Apps/main/fashion/version.json";
    private static final String PREFS = "update_notify";
    private Thread worker;

    public static void schedule(Context ctx) {
        try {
            JobScheduler js = (JobScheduler) ctx.getSystemService(Context.JOB_SCHEDULER_SERVICE);
            if (js == null) return;
            if (js.getPendingJob(JOB_PERIODIC) != null) return; // never reset the clock on launch
            ComponentName comp = new ComponentName(ctx, UpdateCheckJobService.class);
            JobInfo.Builder b = new JobInfo.Builder(JOB_PERIODIC, comp)
                    .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
                    .setRequiresBatteryNotLow(true)
                    .setPersisted(true);
            if (Build.VERSION.SDK_INT >= 24) b.setPeriodic(6L*60*60*1000, 2L*60*60*1000);
            else b.setPeriodic(6L*60*60*1000);
            js.schedule(b.build());
        } catch (Exception ignored) {}
    }

    public static void scheduleOnceAfterBoot(Context ctx) {
        try {
            JobScheduler js = (JobScheduler) ctx.getSystemService(Context.JOB_SCHEDULER_SERVICE);
            if (js == null) return;
            schedule(ctx);
            if (js.getPendingJob(JOB_ONCE) != null) return;
            ComponentName comp = new ComponentName(ctx, UpdateCheckJobService.class);
            js.schedule(new JobInfo.Builder(JOB_ONCE, comp)
                    .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
                    .setRequiresBatteryNotLow(true)
                    .setMinimumLatency(5L*60*1000)
                    .setOverrideDeadline(60L*60*1000)
                    .build());
        } catch (Exception ignored) {}
    }

    @Override public boolean onStartJob(final JobParameters params) {
        worker = new Thread(new Runnable() {
            @Override public void run() {
                boolean retry = false;
                try { checkOnce(); } catch (Exception e) { retry = false; }
                try { checkSales(); } catch (Exception ignored) {}
                jobFinished(params, retry);
            }
        });
        worker.start();
        return true;
    }

    @Override public boolean onStopJob(JobParameters params) {
        if (worker != null) worker.interrupt();
        return false;
    }

    private void checkOnce() throws Exception {
        SharedPreferences p = getSharedPreferences(PREFS, MODE_PRIVATE);
        if (!p.getBoolean("enabled", true)) return;
        long now = System.currentTimeMillis();
        // Hard floor: never check more than once per 5 hours, whatever wakes us.
        if (now - p.getLong("last_check", 0) < 5L*60*60*1000) return;
        p.edit().putLong("last_check", now).apply();
        HttpURLConnection c = (HttpURLConnection) new URL(VERSION_URL + "?t=" + now).openConnection();
        c.setConnectTimeout(10000); c.setReadTimeout(10000);
        c.setRequestProperty("Cache-Control", "no-cache");
        StringBuilder sb = new StringBuilder();
        try (BufferedReader r = new BufferedReader(new InputStreamReader(c.getInputStream(), StandardCharsets.UTF_8))) {
            String line; while ((line = r.readLine()) != null) sb.append(line);
        } finally { c.disconnect(); }
        JSONObject v = new JSONObject(sb.toString());
        int remote = v.optInt("versionCode", 0);
        String remoteName = v.optString("versionName", "");
        PackageInfo pi = getPackageManager().getPackageInfo(getPackageName(), 0);
        long mine = Build.VERSION.SDK_INT >= 28 ? pi.getLongVersionCode() : pi.versionCode;
        if (remote <= mine) return;
        if (p.getInt("last_notified", 0) == remote) return; // once per version
        String appName = getApplicationInfo().loadLabel(getPackageManager()).toString();
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null || !nm.areNotificationsEnabled()) return;
        String channel = "app_updates";
        nm.createNotificationChannel(new NotificationChannel(channel, "עדכוני אפליקציה", NotificationManager.IMPORTANCE_DEFAULT));
        Intent open = getPackageManager().getLaunchIntentForPackage(getPackageName());
        if (open == null) open = new Intent(this, MainActivity.class);
        open.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent tap = PendingIntent.getActivity(this, 9910, open,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Notification n = new Notification.Builder(this, channel)
                .setSmallIcon(getApplicationInfo().icon)
                .setContentTitle("יש עדכון חדש ל" + appName)
                .setContentText("גרסה " + remoteName + " מוכנה. לחץ לפתיחה ועדכון.")
                .setContentIntent(tap)
                .setAutoCancel(true)
                .build();
        nm.notify(9910, n);
        p.edit().putInt("last_notified", remote).apply();
    }

    // Personal sale agent: hash the public sale/search pages Yael saved;
    // if a page changed since last check, one gentle notification.
    // Same battery-light job, no scraping of product data, no Shabbat.
    private void checkSales() throws Exception {
        java.util.Calendar cal = java.util.Calendar.getInstance();
        int dow = cal.get(java.util.Calendar.DAY_OF_WEEK);
        int hour = cal.get(java.util.Calendar.HOUR_OF_DAY);
        if (dow == java.util.Calendar.SATURDAY) return;
        if (dow == java.util.Calendar.FRIDAY && hour >= 15) return;
        SharedPreferences p = getSharedPreferences("sale_watch", MODE_PRIVATE);
        String urlsJson = p.getString("urls", "[]");
        org.json.JSONArray arr = new org.json.JSONArray(urlsJson);
        if (arr.length() == 0) return;
        long now = System.currentTimeMillis();
        if (now - p.getLong("last_sale_check", 0) < 5L*60*60*1000) return;
        p.edit().putLong("last_sale_check", now).apply();
        int changed = 0; String firstName = "";
        for (int i = 0; i < Math.min(arr.length(), 12); i++) {
            org.json.JSONObject o = arr.optJSONObject(i); if (o == null) continue;
            String url = o.optString("url", ""); String name = o.optString("name", "חיפוש שמור");
            if (!url.startsWith("https://")) continue;
            try {
                HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
                c.setConnectTimeout(8000); c.setReadTimeout(8000);
                c.setRequestProperty("User-Agent", "Mozilla/5.0 (Android) AdinaApp");
                c.setInstanceFollowRedirects(true);
                long hash = 1125899906842597L; int total = 0;
                try (java.io.InputStream in = c.getInputStream()) {
                    byte[] buf = new byte[8192]; int n;
                    while ((n = in.read(buf)) > 0 && total < 400000) {
                        total += n;
                        for (int k = 0; k < n; k += 7) hash = hash * 31 + buf[k];
                    }
                } finally { c.disconnect(); }
                String key = "h_" + Math.abs(url.hashCode());
                long old = p.getLong(key, 0);
                p.edit().putLong(key, hash).apply();
                if (old != 0 && old != hash) { changed++; if (firstName.isEmpty()) firstName = name; }
            } catch (Exception ignored) {}
        }
        if (changed == 0) return;
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null || !nm.areNotificationsEnabled()) return;
        String channel = "sales";
        nm.createNotificationChannel(new NotificationChannel(channel, "מבצעים וחדש", NotificationManager.IMPORTANCE_DEFAULT));
        Intent open = getPackageManager().getLaunchIntentForPackage(getPackageName());
        if (open == null) open = new Intent(this, MainActivity.class);
        open.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent tap = PendingIntent.getActivity(this, 9911, open,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Notification n = new Notification.Builder(this, channel)
                .setSmallIcon(getApplicationInfo().icon)
                .setContentTitle("וֵלָה: יתכן חדש או סייל")
                .setContentText(changed == 1 ? ("השתנה: " + firstName) : (changed + " חיפושים שמורים השתנו"))
                .setContentIntent(tap).setAutoCancel(true).build();
        nm.notify(9911, n);
    }
}
