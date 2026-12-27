package il.salchacham.app;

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
import android.os.Build;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.HashSet;
import java.util.Set;

/**
 * Background promo watch: every ~12h (network required, persisted across
 * reboot) download the latest PromoFull for each configured store and notify
 * about promotions on watched barcodes that were not seen before.
 *
 * Config (SharedPreferences "bg" / "config", written by JS via saveBgConfig):
 *   {stores:[{adapter, username, subchain, storeId, chainName, storeName}],
 *    watched:[barcode, ...],
 *    seen:[promoKey, ...]}        promoKey = chainId|storeId|promoId|code
 *    (same format the JS side uses; v2.4 mismatched formats, so seen
 *    never matched and the same promo re-alerted every ~12h)
 * New alerts are also appended to prefs "pendingAlerts" (JSON array) for the
 * JS side to read via getPendingAlerts().
 */
public class PriceCheckJobService extends JobService {

    public static final String PREFS = "bg";
    public static final String KEY_CONFIG = "config";
    public static final String KEY_PENDING = "pendingAlerts";
    private static final int JOB_ID = 4711;
    private static final String CHANNEL = "price_alerts";
    private static final int MAX_SEEN = 3000;
    private static final int MAX_PENDING = 100;

    /** Schedule (or refresh) the periodic job. Safe to call on every config save. */
    public static void schedule(Context context) {
        try {
            JobScheduler js = (JobScheduler) context.getSystemService(Context.JOB_SCHEDULER_SERVICE);
            if (js == null) return;
            long interval = 12L * 60 * 60 * 1000;
            JobInfo job = new JobInfo.Builder(JOB_ID,
                    new ComponentName(context, PriceCheckJobService.class))
                    .setPeriodic(interval, 2L * 60 * 60 * 1000)
                    .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
                    .setPersisted(true)
                    .setRequiresBatteryNotLow(true)
                    .build();
            js.schedule(job);
        } catch (Exception ignored) {}
    }

    public static void showNotification(Context context, String title, String body) {
        try {
            NotificationManager nm = (NotificationManager)
                    context.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) return;
            if (Build.VERSION.SDK_INT >= 26) {
                nm.createNotificationChannel(new NotificationChannel(
                        CHANNEL, "מבצעי סל־חכם", NotificationManager.IMPORTANCE_HIGH));
            }
            Intent open = new Intent(context, MainActivity.class);
            open.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            PendingIntent pi = PendingIntent.getActivity(context,
                    (int) (System.currentTimeMillis() % 100000), open,
                    PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            Notification n = new Notification.Builder(context, CHANNEL)
                    .setSmallIcon(android.R.drawable.ic_dialog_info)
                    .setContentTitle(title)
                    .setContentText(body)
                    .setStyle(new Notification.BigTextStyle().bigText(body))
                    .setContentIntent(pi)
                    .setAutoCancel(true)
                    .build();
            nm.notify((int) (System.currentTimeMillis() % 100000), n);
        } catch (Exception ignored) {}
    }

    @Override
    public boolean onStartJob(final JobParameters params) {
        new Thread(() -> {
            try {
                runCheck();
            } catch (Exception ignored) {
                // Never crash the job; next periodic run retries.
            } finally {
                jobFinished(params, false);
            }
        }).start();
        return true; // work continues on the background thread
    }

    @Override
    public boolean onStopJob(JobParameters params) {
        return true; // reschedule if the system stops us early
    }

    private void runCheck() throws Exception {
        SharedPreferences prefs = getSharedPreferences(PREFS, MODE_PRIVATE);
        String configJson = prefs.getString(KEY_CONFIG, "");
        if (configJson == null || configJson.isEmpty()) return;
        JSONObject config = new JSONObject(configJson);
        JSONArray stores = config.optJSONArray("stores");
        JSONArray watchedArr = config.optJSONArray("watched");
        if (stores == null || watchedArr == null || watchedArr.length() == 0) return;

        Set<String> watched = new HashSet<>();
        for (int i = 0; i < watchedArr.length(); i++) {
            String code = FeedClient.normId(watchedArr.optString(i, ""));
            if (!code.isEmpty()) watched.add(code);
        }
        if (watched.isEmpty()) return;

        JSONArray seenArr = config.optJSONArray("seen");
        if (seenArr == null) seenArr = new JSONArray();
        Set<String> seen = new HashSet<>();
        for (int i = 0; i < seenArr.length(); i++) seen.add(seenArr.optString(i, ""));

        JSONArray pending;
        try {
            pending = new JSONArray(prefs.getString(KEY_PENDING, "[]"));
        } catch (Exception e) {
            pending = new JSONArray();
        }

        boolean changed = false;
        for (int s = 0; s < stores.length(); s++) {
            JSONObject store = stores.optJSONObject(s);
            if (store == null || store.optBoolean("nation", false)) continue;
            try {
                changed |= checkStore(store, watched, seen, seenArr, pending);
            } catch (Exception ignored) {
                // One chain being down must not block the others.
            }
        }

        if (changed) {
            // Trim seen to the most recent entries.
            while (seenArr.length() > MAX_SEEN) seenArr.remove(0);
            while (pending.length() > MAX_PENDING) pending.remove(0);
            config.put("seen", seenArr);
            prefs.edit()
                    .putString(KEY_CONFIG, config.toString())
                    .putString(KEY_PENDING, pending.toString())
                    .apply();
        }
    }

    /** Returns true when a new alert was recorded. */
    private boolean checkStore(JSONObject store, Set<String> watched, Set<String> seen,
                               JSONArray seenArr, JSONArray pending) throws Exception {
        String adapter = store.optString("adapter", "");
        String username = store.optString("username", "");
        String subchain = FeedClient.normId(store.optString("subchain", ""));
        String storeId = FeedClient.normId(store.optString("storeId", ""));
        String chainId = store.optString("chainId", "");
        String chainName = store.optString("chainName", "");
        String storeName = store.optString("storeName", "");

        JSONObject listing = FeedClient.list(adapter, username, storeId);
        if (!listing.optBoolean("ok", false)) return false;
        JSONArray files = listing.optJSONArray("files");
        if (files == null) return false;

        JSONObject latest = latestPromoFile(files, subchain, storeId);
        if (latest == null) return false;

        JSONArray promos = FeedClient.fetchPromos(adapter, username, latest.optString("url", ""));
        boolean changed = false;
        for (int i = 0; i < promos.length(); i++) {
            JSONObject promo = promos.optJSONObject(i);
            if (promo == null) continue;
            JSONArray items = promo.optJSONArray("items");
            if (items == null) continue;
            for (int j = 0; j < items.length(); j++) {
                JSONArray item = items.optJSONArray(j);
                if (item == null || item.length() == 0) continue;
                String code = item.optString(0, "");
                if (!watched.contains(FeedClient.normId(code))) continue;
                String promoId = promo.optString("id", "");
                String key = (chainId.isEmpty() ? chainName : chainId)
                        + "|" + storeId + "|" + promoId + "|" + code;
                if (seen.contains(key)) continue;
                seen.add(key);
                seenArr.put(key);

                String desc = promo.optString("desc", "");
                String where = (chainName + " " + storeName).trim();
                String body = (desc + (where.isEmpty() ? "" : " · " + where)).trim();
                showNotification(this, "מבצע חדש על מוצר במעקב", body);

                JSONObject alert = new JSONObject();
                alert.put("ts", System.currentTimeMillis());
                alert.put("title", "מבצע חדש על מוצר במעקב");
                alert.put("body", body);
                alert.put("chainId", chainId);
                alert.put("promoKey", key);
                alert.put("chainName", chainName);
                alert.put("storeName", storeName);
                alert.put("storeId", storeId);
                alert.put("promoId", promoId);
                alert.put("code", code);
                alert.put("desc", desc);
                pending.put(alert);
                changed = true;
            }
        }
        return changed;
    }

    /** Newest PromoFull matching subchain/store (ids compared zero-insensitively). */
    private JSONObject latestPromoFile(JSONArray files, String subchain, String storeId) {
        JSONObject best = null;
        String bestStamp = "";
        for (int i = 0; i < files.length(); i++) {
            JSONObject f = files.optJSONObject(i);
            if (f == null || !"PromoFull".equals(f.optString("kind", ""))) continue;
            if (!storeId.isEmpty()
                    && !storeId.equals(FeedClient.normId(f.optString("store", "")))) continue;
            if (!subchain.isEmpty()
                    && !subchain.equals(FeedClient.normId(f.optString("subchain", "")))) continue;
            // date + full name (name carries the time) sorts chronologically.
            String stamp = f.optString("date", "") + f.optString("name", "");
            if (best == null || stamp.compareTo(bestStamp) > 0) {
                best = f;
                bestStamp = stamp;
            }
        }
        return best;
    }
}
