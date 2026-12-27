package il.hiyuch.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Build;

/** Fires a timer notification even when the app is backgrounded or closed. */
public class TimerReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        try {
            // Shabbat mode: skip reminders Friday 16:00+ and all Saturday.
            if (intent.getBooleanExtra("skipShabbat", false)) {
                java.util.Calendar c = java.util.Calendar.getInstance();
                int dow = c.get(java.util.Calendar.DAY_OF_WEEK);
                if (dow == java.util.Calendar.SATURDAY
                        || (dow == java.util.Calendar.FRIDAY
                            && c.get(java.util.Calendar.HOUR_OF_DAY) >= 16)) return;
            }
            String title = intent.getStringExtra("title");
            String body = intent.getStringExtra("body");
            if (title == null) title = "חיוך רחב";
            if (body == null) body = "הטיימר הסתיים";
            NotificationManager nm = (NotificationManager)
                    context.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) return;
            String channel = "timers";
            if (Build.VERSION.SDK_INT >= 26) {
                nm.createNotificationChannel(new NotificationChannel(
                        channel, "טיימרים", NotificationManager.IMPORTANCE_HIGH));
            }
            Intent open = new Intent(context, MainActivity.class);
            open.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            PendingIntent pi = PendingIntent.getActivity(context, 0, open,
                    PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            Notification n = new Notification.Builder(context, channel)
                    .setSmallIcon(android.R.drawable.ic_dialog_info)
                    .setContentTitle(title)
                    .setContentText(body)
                    .setContentIntent(pi)
                    .setAutoCancel(true)
                    .setDefaults(Notification.DEFAULT_ALL)
                    .build();
            nm.notify((int) (System.currentTimeMillis() % 100000), n);
        } catch (Exception ignored) {}
    }
}
