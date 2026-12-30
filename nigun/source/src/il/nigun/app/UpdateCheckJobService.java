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
    private static final String[] VERSION_URLS = {
        "https://raw.githubusercontent.com/hillelitzkovitz-source/Hillel-Apps/main/nigun/version.json",
        "https://cdn.jsdelivr.net/gh/hillelitzkovitz-source/Hillel-Apps@main/nigun/version.json"
    };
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
        StringBuilder sb = null;
        Exception lastErr = null;
        for (String base : VERSION_URLS) {
            HttpURLConnection c = null;
            try {
                c = (HttpURLConnection) new URL(base + "?t=" + now).openConnection();
                c.setConnectTimeout(10000); c.setReadTimeout(10000);
                c.setRequestProperty("Cache-Control", "no-cache");
                StringBuilder cur = new StringBuilder();
                try (BufferedReader r = new BufferedReader(new InputStreamReader(c.getInputStream(), StandardCharsets.UTF_8))) {
                    String line; while ((line = r.readLine()) != null) cur.append(line);
                }
                sb = cur; break;
            } catch (Exception e) { lastErr = e; }
            finally { if (c != null) c.disconnect(); }
        }
        if (sb == null) throw lastErr != null ? lastErr : new Exception("version fetch failed");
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

}
