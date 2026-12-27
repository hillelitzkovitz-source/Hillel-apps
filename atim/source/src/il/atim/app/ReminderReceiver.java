package il.atim.app;
import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import org.json.JSONArray;

// Discreet reminders: neutral text only, hidden on the lock screen.
// Times are stored on-device; no dates or details leave the phone.
public class ReminderReceiver extends BroadcastReceiver {
    static final String PREFS = "discreet_reminders";
    static final int BASE_ID = 4200;

    public static void scheduleAll(Context ctx, long[] times) {
        SharedPreferences p = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        int old = p.getInt("count", 0);
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        for (int i = 0; i < old; i++) am.cancel(pending(ctx, BASE_ID + i));
        JSONArray arr = new JSONArray();
        int n = 0;
        for (long t : times) {
            if (t <= System.currentTimeMillis() || n >= 40) continue;
            arr.put(t);
            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, t, pending(ctx, BASE_ID + n));
            n++;
        }
        p.edit().putInt("count", n).putString("times", arr.toString()).apply();
    }

    public static void rescheduleFromPrefs(Context ctx) {
        try {
            SharedPreferences p = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
            JSONArray arr = new JSONArray(p.getString("times", "[]"));
            long[] times = new long[arr.length()];
            for (int i = 0; i < arr.length(); i++) times[i] = arr.optLong(i);
            scheduleAll(ctx, times);
        } catch (Exception ignored) {}
    }

    public static void clearAll(Context ctx) { scheduleAll(ctx, new long[0]); }

    private static PendingIntent pending(Context ctx, int id) {
        Intent i = new Intent(ctx, ReminderReceiver.class);
        return PendingIntent.getBroadcast(ctx, id, i,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    @Override public void onReceive(Context ctx, Intent intent) {
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null || !nm.areNotificationsEnabled()) return;
        String channel = "discreet_reminders";
        NotificationChannel ch = new NotificationChannel(channel, "תזכורות", NotificationManager.IMPORTANCE_DEFAULT);
        ch.setLockscreenVisibility(Notification.VISIBILITY_SECRET);
        nm.createNotificationChannel(ch);
        Intent open = ctx.getPackageManager().getLaunchIntentForPackage(ctx.getPackageName());
        if (open == null) open = new Intent(ctx, MainActivity.class);
        open.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent tap = PendingIntent.getActivity(ctx, 4201, open,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Notification pub = new Notification.Builder(ctx, channel)
                .setSmallIcon(ctx.getApplicationInfo().icon)
                .setContentTitle("תזכורת אישית").build();
        Notification n = new Notification.Builder(ctx, channel)
                .setSmallIcon(ctx.getApplicationInfo().icon)
                .setContentTitle("תזכורת אישית")
                .setContentText("יש משהו לבדוק באפליקציה.")
                .setVisibility(Notification.VISIBILITY_SECRET)
                .setPublicVersion(pub)
                .setContentIntent(tap).setAutoCancel(true).build();
        nm.notify((int) (System.currentTimeMillis() % 100000) + 5000, n);
    }
}
