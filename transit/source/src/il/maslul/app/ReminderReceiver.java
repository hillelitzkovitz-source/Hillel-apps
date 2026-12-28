package il.maslul.app;
import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import org.json.JSONArray;
import org.json.JSONObject;

// Departure reminders ("צא עכשיו"): one-shot alarms persisted in
// SharedPreferences so they survive reboot (rescheduled on BOOT_COMPLETED).
// Exact alarm when the user granted it; otherwise an inexact
// allow-while-idle alarm (still fires, may drift a few minutes) — never
// silently dropped.
public class ReminderReceiver extends BroadcastReceiver {
    static final String PREFS = "leave_reminders";
    static final String KEY = "items"; // JSONArray of {id, at, title, body}

    private static PendingIntent pi(Context ctx, int id, String title, String body) {
        Intent i = new Intent(ctx, ReminderReceiver.class);
        i.setAction("il.maslul.app.LEAVE_REMINDER");
        i.putExtra("id", id);
        i.putExtra("title", title);
        i.putExtra("body", body);
        return PendingIntent.getBroadcast(ctx, 770000 + id, i,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    /** Returns "exact", "inexact" or "err:...". */
    public static String schedule(Context ctx, int id, long atMs, String title, String body) {
        try {
            save(ctx, id, atMs, title, body);
            return arm(ctx, id, atMs, title, body);
        } catch (Exception e) { return "err:" + e.getMessage(); }
    }

    private static String arm(Context ctx, int id, long atMs, String title, String body) {
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return "err:no-alarm-service";
        PendingIntent p = pi(ctx, id, title, body);
        boolean exact = Build.VERSION.SDK_INT < 31 || am.canScheduleExactAlarms();
        if (exact) {
            try {
                am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, atMs, p);
                return "exact";
            } catch (SecurityException ignored) { /* fall through to inexact */ }
        }
        am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, atMs, p);
        return "inexact";
    }

    public static void cancel(Context ctx, int id) {
        try {
            AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
            if (am != null) am.cancel(pi(ctx, id, "", ""));
            JSONArray items = load(ctx), keep = new JSONArray();
            for (int i = 0; i < items.length(); i++) {
                JSONObject o = items.optJSONObject(i);
                if (o != null && o.optInt("id") != id) keep.put(o);
            }
            ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
                    .putString(KEY, keep.toString()).apply();
        } catch (Exception ignored) {}
    }

    /** Re-arm future reminders after reboot; drop ones already past. */
    public static void rescheduleAll(Context ctx) {
        try {
            JSONArray items = load(ctx), keep = new JSONArray();
            long now = System.currentTimeMillis();
            for (int i = 0; i < items.length(); i++) {
                JSONObject o = items.optJSONObject(i);
                if (o == null) continue;
                long at = o.optLong("at");
                if (at > now) {
                    arm(ctx, o.optInt("id"), at, o.optString("title"), o.optString("body"));
                    keep.put(o);
                }
            }
            ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
                    .putString(KEY, keep.toString()).apply();
        } catch (Exception ignored) {}
    }

    private static JSONArray load(Context ctx) {
        try {
            String s = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY, "[]");
            return new JSONArray(s == null ? "[]" : s);
        } catch (Exception e) { return new JSONArray(); }
    }

    private static void save(Context ctx, int id, long atMs, String title, String body) throws Exception {
        JSONArray items = load(ctx), keep = new JSONArray();
        for (int i = 0; i < items.length(); i++) {
            JSONObject o = items.optJSONObject(i);
            if (o != null && o.optInt("id") != id && o.optLong("at") > System.currentTimeMillis())
                keep.put(o);
        }
        JSONObject o = new JSONObject();
        o.put("id", id); o.put("at", atMs); o.put("title", title); o.put("body", body);
        keep.put(o);
        SharedPreferences.Editor ed =
                ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit();
        ed.putString(KEY, keep.toString()).apply();
    }

    @Override public void onReceive(Context ctx, Intent intent) {
        if (Intent.ACTION_BOOT_COMPLETED.equals(intent.getAction())
                || "android.intent.action.QUICKBOOT_POWERON".equals(intent.getAction())) {
            rescheduleAll(ctx);
            return;
        }
        int id = intent.getIntExtra("id", 1);
        String title = intent.getStringExtra("title");
        String body = intent.getStringExtra("body");
        if (title == null || title.isEmpty()) title = "⏰ צא עכשיו";
        if (body == null) body = "";
        cancel(ctx, id); // one-shot: remove from the persisted list
        try {
            NotificationManager nm =
                    (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null || !nm.areNotificationsEnabled()) return;
            String channel = "leave_reminders";
            if (Build.VERSION.SDK_INT >= 26) {
                NotificationChannel ch = new NotificationChannel(
                        channel, "תזכורות יציאה", NotificationManager.IMPORTANCE_HIGH);
                ch.setDescription("מתי לצאת למסלול שתכננת");
                ch.enableVibration(true);
                nm.createNotificationChannel(ch);
            }
            Intent open = new Intent(ctx, MainActivity.class);
            open.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            PendingIntent tap = PendingIntent.getActivity(ctx, 780000 + id, open,
                    PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            Notification.Builder b = Build.VERSION.SDK_INT >= 26
                    ? new Notification.Builder(ctx, channel)
                    : new Notification.Builder(ctx);
            b.setSmallIcon(android.R.drawable.ic_dialog_map)
             .setContentTitle(title)
             .setContentText(body)
             .setStyle(new Notification.BigTextStyle().bigText(body))
             .setContentIntent(tap)
             .setAutoCancel(true)
             .setCategory(Notification.CATEGORY_REMINDER)
             .setPriority(Notification.PRIORITY_HIGH)
             .setDefaults(Notification.DEFAULT_ALL);
            nm.notify(790000 + id, b.build());
        } catch (Exception ignored) {}
    }
}
