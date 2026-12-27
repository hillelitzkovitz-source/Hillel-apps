package il.shnayimmikra.app;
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
import java.util.Calendar;

// Battery-light background update check: the OS JobScheduler runs this at
// most every ~6 hours inside a 2-hour flex window, only with network and
// battery-not-low, coalesced with other jobs. No wake lock, no foreground
// service, no polling. One tiny HTTPS GET of version.json, then it stops.
public class UpdateCheckJobService extends JobService {
    static final int JOB_PERIODIC = 991001;
    static final int JOB_ONCE = 991002;
    static final int JOB_PROGRESS = 991003;
    private static final String VERSION_URL = "https://raw.githubusercontent.com/hillelitzkovitz-source/Hillel-Apps/main/shnayim-mikra/version.json";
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
            if (js.getPendingJob(JOB_PROGRESS) == null) {
                JobInfo.Builder pb = new JobInfo.Builder(JOB_PROGRESS, comp)
                        .setRequiresBatteryNotLow(true).setPersisted(true);
                if (Build.VERSION.SDK_INT >= 24) pb.setPeriodic(12L*60*60*1000, 3L*60*60*1000);
                else pb.setPeriodic(12L*60*60*1000);
                js.schedule(pb.build());
            }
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
                try { if (params.getJobId() == JOB_PROGRESS) progressOnce(); else checkOnce(); } catch (Exception e) { retry = false; }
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


    // Weekly progress banner: silent, low importance, battery-light (12h job,
    // no network, no wake lock). Never shown on Shabbat (Fri 15:00 - Sat 20:00
    // guard window); a gentle reminder Thu/Fri morning if incomplete, once a week.
    static boolean shabbatGuard() {
        Calendar c = Calendar.getInstance();
        int d = c.get(Calendar.DAY_OF_WEEK), h = c.get(Calendar.HOUR_OF_DAY);
        return (d == Calendar.FRIDAY && h >= 15) || (d == Calendar.SATURDAY && h < 20);
    }
    public static void showProgress(Context ctx) {
        try {
            NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) return;
            SharedPreferences p = ctx.getSharedPreferences("weekly_progress", MODE_PRIVATE);
            if (!p.getBoolean("enabled", true) || shabbatGuard() || !nm.areNotificationsEnabled()) {
                nm.cancel(9911); return;
            }
            String name = p.getString("parsha", "");
            if (name.isEmpty()) return;
            int pct = Math.max(0, Math.min(100, p.getInt("pct", 0)));
            String channel = "weekly_progress";
            nm.createNotificationChannel(new NotificationChannel(channel, "התקדמות שבועית", NotificationManager.IMPORTANCE_LOW));
            Intent open = ctx.getPackageManager().getLaunchIntentForPackage(ctx.getPackageName());
            if (open == null) open = new Intent(ctx, MainActivity.class);
            open.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            PendingIntent tap = PendingIntent.getActivity(ctx, 9911, open,
                    PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            Notification n = new Notification.Builder(ctx, channel)
                    .setSmallIcon(ctx.getApplicationInfo().icon)
                    .setContentTitle("שניים מקרא · פרשת " + name)
                    .setContentText(pct >= 100 ? "הושלם השבוע, כל הכבוד" : "הושלמו " + pct + "% מהפרשה")
                    .setProgress(100, pct, false)
                    .setContentIntent(tap).setOngoing(true).setOnlyAlertOnce(true)
                    .setShowWhen(false).build();
            nm.notify(9911, n);
        } catch (Exception ignored) {}
    }
    private void progressOnce() {
        showProgress(this);
        try {
            if (shabbatGuard()) return;
            Calendar c = Calendar.getInstance();
            int d = c.get(Calendar.DAY_OF_WEEK), h = c.get(Calendar.HOUR_OF_DAY);
            boolean remindDay = (d == Calendar.THURSDAY) || (d == Calendar.FRIDAY && h < 12);
            if (!remindDay) return;
            SharedPreferences p = getSharedPreferences("weekly_progress", MODE_PRIVATE);
            int pct = p.getInt("pct", 0);
            String week = p.getString("week", "");
            if (pct >= 100 || week.isEmpty() || week.equals(p.getString("reminded_week", ""))) return;
            NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null || !nm.areNotificationsEnabled()) return;
            String channel = "weekly_reminder";
            nm.createNotificationChannel(new NotificationChannel(channel, "תזכורת שניים מקרא", NotificationManager.IMPORTANCE_DEFAULT));
            Intent open = getPackageManager().getLaunchIntentForPackage(getPackageName());
            if (open == null) open = new Intent(this, MainActivity.class);
            open.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            PendingIntent tap = PendingIntent.getActivity(this, 9912, open,
                    PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            Notification n = new Notification.Builder(this, channel)
                    .setSmallIcon(getApplicationInfo().icon)
                    .setContentTitle("עוד לא סיימת שניים מקרא")
                    .setContentText("פרשת " + p.getString("parsha", "") + " · הושלמו " + pct + "%")
                    .setContentIntent(tap).setAutoCancel(true).build();
            nm.notify(9912, n);
            p.edit().putString("reminded_week", week).apply();
        } catch (Exception ignored) {}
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

}
