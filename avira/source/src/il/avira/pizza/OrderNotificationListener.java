package il.avira.pizza;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import android.os.Bundle;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;
import org.json.JSONArray;
import org.json.JSONObject;

/** Optional, user-approved listener on the dedicated orders phone.
 *  Only WhatsApp notifications that look like an Avira bon are queued
 *  locally for the station screen; nothing leaves the device. */
public class OrderNotificationListener extends NotificationListenerService {
    static final String PREFS = "order_inbox";
    static final String KEY = "queue";

    @Override
    public void onNotificationPosted(StatusBarNotification sbn) {
        try {
            String pkg = sbn.getPackageName();
            if (!"com.whatsapp".equals(pkg) && !"com.whatsapp.w4b".equals(pkg)) return;
            Bundle ex = sbn.getNotification().extras;
            String title = str(ex.getCharSequence(Notification.EXTRA_TITLE));
            String text = str(ex.getCharSequence(Notification.EXTRA_BIG_TEXT));
            if (text.isEmpty()) text = str(ex.getCharSequence(Notification.EXTRA_TEXT));
            String all = title + "\n" + text;
            if (!all.contains("אווירא") || !all.contains("בון הזמנה")) return;
            SharedPreferences p = getSharedPreferences(PREFS, MODE_PRIVATE);
            JSONArray q;
            try { q = new JSONArray(p.getString(KEY, "[]")); } catch (Exception e) { q = new JSONArray(); }
            // de-dupe identical bon text
            for (int i = 0; i < q.length(); i++) {
                if (text.equals(q.optJSONObject(i) != null ? q.optJSONObject(i).optString("text") : "")) return;
            }
            JSONObject o = new JSONObject();
            o.put("id", "n" + sbn.getPostTime());
            o.put("at", sbn.getPostTime());
            o.put("title", title);
            o.put("text", text);
            q.put(o);
            while (q.length() > 50) q.remove(0);
            p.edit().putString(KEY, q.toString()).apply();
            notifyNewOrder();
        } catch (Exception ignored) {}
    }

    private String str(CharSequence c) { return c == null ? "" : c.toString(); }

    private void notifyNewOrder() {
        try {
            NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
            if (nm == null) return;
            String ch = "avira_orders";
            if (Build.VERSION.SDK_INT >= 26) {
                NotificationChannel c = new NotificationChannel(ch, "הזמנות אווירא",
                        NotificationManager.IMPORTANCE_HIGH);
                c.setDescription("הזמנה חדשה בעמדת ההזמנות");
                nm.createNotificationChannel(c);
            }
            Intent i = new Intent(this, MainActivity.class);
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
            PendingIntent pi = PendingIntent.getActivity(this, 77, i,
                    PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            Notification.Builder b = Build.VERSION.SDK_INT >= 26
                    ? new Notification.Builder(this, ch) : new Notification.Builder(this);
            b.setSmallIcon(android.R.drawable.ic_dialog_info)
                    .setContentTitle("הזמנה חדשה באווירא 🍕")
                    .setContentText("נכנס בון הזמנה בוואטסאפ — פתחו את עמדת ההזמנות להדפסה")
                    .setContentIntent(pi).setAutoCancel(true)
                    .setDefaults(Notification.DEFAULT_ALL);
            nm.notify(7701, b.build());
        } catch (Exception ignored) {}
    }
}
