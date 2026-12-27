package il.shnayimmikra.app;
import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import java.util.Calendar;

// Battery-light reminders: one inexact alarm window (30 min) per reminder,
// no wake lock held, no polling, no network. Never fires on Shabbat: the
// app stores the coming candle-lighting / motzei window and any alarm that
// lands inside it is skipped and moved to the next cycle.
public class ReminderReceiver extends BroadcastReceiver {
    static final String PREFS = "reminders";
    private static final int REQ_DAILY = 9921, REQ_PRE = 9922;

    public static void scheduleAll(Context ctx) {
        schedule(ctx, "daily", REQ_DAILY);
        schedule(ctx, "pre", REQ_PRE);
    }

    private static PendingIntent pi(Context ctx, String type, int req) {
        Intent i = new Intent(ctx, ReminderReceiver.class);
        i.putExtra("type", type);
        return PendingIntent.getBroadcast(ctx, req, i,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static int[] hm(String t, int dh, int dm) {
        try {
            String[] p = (t == null ? "" : t).split(":");
            return new int[]{Integer.parseInt(p[0]), Integer.parseInt(p[1])};
        } catch (Exception e) { return new int[]{dh, dm}; }
    }

    private static void schedule(Context ctx, String type, int req) {
        try {
            AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
            if (am == null) return;
            SharedPreferences p = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
            boolean daily = "daily".equals(type);
            boolean on = p.getBoolean(daily ? "daily_on" : "pre_on", true);
            PendingIntent intent = pi(ctx, type, req);
            am.cancel(intent);
            if (!on) return;
            int[] t = hm(p.getString(daily ? "daily_time" : "pre_time", "20:00"), 20, 0);
            Calendar c = Calendar.getInstance();
            c.set(Calendar.HOUR_OF_DAY, t[0]); c.set(Calendar.MINUTE, t[1]);
            c.set(Calendar.SECOND, 0); c.set(Calendar.MILLISECOND, 0);
            long now = System.currentTimeMillis();
            if (daily) {
                while (c.getTimeInMillis() <= now || c.get(Calendar.DAY_OF_WEEK) == Calendar.SATURDAY)
                    c.add(Calendar.DAY_OF_YEAR, 1);
            } else {
                int day = p.getInt("pre_day", Calendar.THURSDAY); // 5=Thu, 6=Fri
                while (c.get(Calendar.DAY_OF_WEEK) != day || c.getTimeInMillis() <= now)
                    c.add(Calendar.DAY_OF_YEAR, 1);
            }
            // Inexact 30-minute window: the OS coalesces it with other work.
            am.setWindow(AlarmManager.RTC_WAKEUP, c.getTimeInMillis(), 30L * 60 * 1000, intent);
        } catch (Exception ignored) {}
    }

    static boolean inShabbat(Context ctx) {
        SharedPreferences p = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        long now = System.currentTimeMillis();
        long start = p.getLong("shabbat_start", 0), end = p.getLong("shabbat_end", 0);
        if (start > 0 && end > start && now >= start && now <= end) return true;
        return UpdateCheckJobService.shabbatGuard();
    }

    @Override public void onReceive(Context ctx, Intent intent) {
        String type = intent == null ? "daily" : intent.getStringExtra("type");
        if (type == null) type = "daily";
        try {
            if (!inShabbat(ctx)) notify(ctx, type);
        } catch (Exception ignored) {}
        schedule(ctx, type, "daily".equals(type) ? REQ_DAILY : REQ_PRE);
    }

    private void notify(Context ctx, String type) {
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null || !nm.areNotificationsEnabled()) return;
        SharedPreferences w = ctx.getSharedPreferences("weekly_progress", Context.MODE_PRIVATE);
        String parsha = w.getString("parsha", "");
        int pct = Math.max(0, Math.min(100, w.getInt("pct", 0)));
        boolean daily = "daily".equals(type);
        if (daily && pct >= 100) return; // done this week: no daily nagging
        String channel = "reading_reminders";
        nm.createNotificationChannel(new NotificationChannel(channel, "תזכורות קריאה",
                NotificationManager.IMPORTANCE_DEFAULT));
        Intent open = ctx.getPackageManager().getLaunchIntentForPackage(ctx.getPackageName());
        if (open == null) open = new Intent(ctx, MainActivity.class);
        open.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        int id = daily ? 9921 : 9922;
        PendingIntent tap = PendingIntent.getActivity(ctx, id, open,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        String title, text;
        if (pct >= 100) {
            title = "שניים מקרא הושלם ✓";
            text = "פרשת " + parsha + " נקראה כולה. שבת שלום";
        } else if (daily) {
            title = "זמן שניים מקרא";
            text = "פרשת " + parsha + " · הושלמו " + pct + "%, נשארו " + (100 - pct) + "%";
        } else {
            title = "לפני שבת · סטטוס קריאה";
            text = "פרשת " + parsha + " · הושלמו " + pct + "%, נשארו " + (100 - pct) + "% להשלמה";
        }
        Notification n = new Notification.Builder(ctx, channel)
                .setSmallIcon(ctx.getApplicationInfo().icon)
                .setContentTitle(title).setContentText(text)
                .setProgress(100, pct, false)
                .setContentIntent(tap).setAutoCancel(true).build();
        nm.notify(id, n);
    }
}
