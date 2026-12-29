package il.shamayim.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import org.json.JSONArray;
import org.json.JSONObject;
import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.TimeZone;

// Smart weather alerts, checked from the existing battery-light widget job
// (~3h, network + battery-not-low). Model-derived, labeled as such; official
// IMS warnings need a token and stay a link in the app. Each alert type
// fires at most once per day.
public class WeatherAlerts {
    private static final String PREFS = "weather_alerts";
    private static final String CHANNEL = "weather_alerts";

    public static String prefsJson(Context ctx) {
        SharedPreferences p = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        return p.getString("prefs", "{\"rain\":true,\"heat\":true,\"wind\":true,\"air\":true}");
    }

    public static void savePrefs(Context ctx, String json, String name, double lat, double lon) {
        ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
                .putString("prefs", json).putString("place", name)
                .putFloat("lat", (float) lat).putFloat("lon", (float) lon).apply();
    }

    public static void check(Context ctx) {
        try {
            SharedPreferences p = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
            JSONObject prefs = new JSONObject(prefsJson(ctx));
            double lat = p.getFloat("lat", 32.084f), lon = p.getFloat("lon", 34.887f);
            String place = p.getString("place", "פתח תקווה–גבעת שמואל");
            String base = "latitude=" + lat + "&longitude=" + lon + "&timezone=Asia%2FJerusalem";
            JSONObject fc = getJson("https://api.open-meteo.com/v1/forecast?" + base
                    + "&hourly=temperature_2m,precipitation,precipitation_probability,wind_gusts_10m&forecast_days=2");
            if (fc == null) return;
            JSONObject h = fc.getJSONObject("hourly");
            JSONArray time = h.getJSONArray("time");
            int j0 = 0;
            String nowHour = new SimpleDateFormat("yyyy-MM-dd'T'HH", Locale.US)
                    .format(new Date());
            // device may not be in IL tz; compare by position: forecast starts
            // at local midnight IL, so find the hour closest to now via offset
            long offsetSec = fc.optLong("utc_offset_seconds", 7200);
            long ilNow = System.currentTimeMillis() / 1000 + offsetSec;
            String ilHour = new SimpleDateFormat("yyyy-MM-dd'T'HH", Locale.US)
                    .format(new Date(ilNow * 1000));
            SimpleDateFormat utc = new SimpleDateFormat("yyyy-MM-dd'T'HH", Locale.US);
            utc.setTimeZone(TimeZone.getTimeZone("UTC"));
            ilHour = utc.format(new Date(ilNow * 1000));
            for (int j = 0; j < time.length(); j++)
                if (time.getString(j).startsWith(ilHour)) { j0 = j; break; }

            double rain12 = 0; int probMax = 0; double gustMax = 0, tMax = -99, tMin = 99;
            JSONArray rain = h.getJSONArray("precipitation");
            JSONArray prob = h.optJSONArray("precipitation_probability");
            JSONArray gust = h.getJSONArray("wind_gusts_10m");
            JSONArray temp = h.getJSONArray("temperature_2m");
            for (int j = j0; j < Math.min(j0 + 12, time.length()); j++) {
                rain12 += rain.optDouble(j, 0);
                if (prob != null) probMax = Math.max(probMax, prob.optInt(j, 0));
                gustMax = Math.max(gustMax, gust.optDouble(j, 0));
            }
            for (int j = j0; j < Math.min(j0 + 24, time.length()); j++) {
                tMax = Math.max(tMax, temp.optDouble(j, -99));
                tMin = Math.min(tMin, temp.optDouble(j, 99));
            }
            if (prefs.optBoolean("rain", true) && (rain12 >= 2 || probMax >= 75))
                notifyOnce(ctx, "rain", "🌧️ גשם צפוי ב" + place,
                        "ב־12 השעות הקרובות: כ־" + Math.round(rain12 * 10) / 10.0
                                + " מ״מ, סיכוי עד " + probMax + "%. כדאי מטרייה.");
            if (prefs.optBoolean("wind", true) && gustMax >= 60)
                notifyOnce(ctx, "wind", "💨 משבי רוח חזקים ב" + place,
                        "משבים עד " + Math.round(gustMax) + " קמ״ש ב־12 השעות הקרובות.");
            if (prefs.optBoolean("heat", true) && tMax >= 36)
                notifyOnce(ctx, "heat", "🥵 חום קיצוני ב" + place,
                        "עד " + Math.round(tMax) + "° ביממה הקרובה. מים וצל.");
            if (prefs.optBoolean("heat", true) && tMin <= 2)
                notifyOnce(ctx, "cold", "🥶 קור עז ב" + place,
                        "עד " + Math.round(tMin) + "° ביממה הקרובה.");
            if (prefs.optBoolean("air", true)) {
                JSONObject aq = getJson("https://air-quality-api.open-meteo.com/v1/air-quality?" + base
                        + "&hourly=european_aqi,dust&forecast_days=2");
                if (aq != null) {
                    JSONObject ah = aq.getJSONObject("hourly");
                    JSONArray at = ah.getJSONArray("time");
                    int a0 = 0;
                    for (int j = 0; j < at.length(); j++)
                        if (at.getString(j).startsWith(ilHour)) { a0 = j; break; }
                    double aqiMax = 0, dustMax = 0;
                    JSONArray aqi = ah.getJSONArray("european_aqi");
                    JSONArray dust = ah.getJSONArray("dust");
                    for (int j = a0; j < Math.min(a0 + 24, at.length()); j++) {
                        aqiMax = Math.max(aqiMax, aqi.optDouble(j, 0));
                        dustMax = Math.max(dustMax, dust.optDouble(j, 0));
                    }
                    if (aqiMax > 100 || dustMax >= 80)
                        notifyOnce(ctx, "air", "😷 אוויר ירוד ב" + place,
                                "מדד איכות אוויר עד " + Math.round(aqiMax)
                                        + ", אבק עד " + Math.round(dustMax)
                                        + ". רגישים: פחות מאמץ בחוץ.");
                }
            }
        } catch (Exception ignored) {}
    }

    private static void notifyOnce(Context ctx, String type, String title, String body) {
        SharedPreferences p = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        SimpleDateFormat df = new SimpleDateFormat("yyyy-MM-dd", Locale.US);
        df.setTimeZone(TimeZone.getTimeZone("Asia/Jerusalem"));
        String key = "sent_" + type + "_" + df.format(new Date());
        if (p.getBoolean(key, false)) return;
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null || !nm.areNotificationsEnabled()) return;
        if (android.os.Build.VERSION.SDK_INT >= 26)
            nm.createNotificationChannel(new NotificationChannel(CHANNEL,
                    "התראות מזג אוויר", NotificationManager.IMPORTANCE_DEFAULT));
        Intent open = new Intent(ctx, MainActivity.class);
        open.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent pi = PendingIntent.getActivity(ctx, type.hashCode(), open,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Notification.Builder b = android.os.Build.VERSION.SDK_INT >= 26
                ? new Notification.Builder(ctx, CHANNEL) : new Notification.Builder(ctx);
        b.setSmallIcon(android.R.drawable.ic_dialog_info)
                .setContentTitle(title).setContentText(body)
                .setStyle(new Notification.BigTextStyle().bigText(body
                        + "\nנגזר מהמודלים, לא אזהרה רשמית של השמ״ט."))
                .setContentIntent(pi).setAutoCancel(true);
        nm.notify(7300 + Math.abs(type.hashCode() % 100), b.build());
        p.edit().putBoolean(key, true).apply();
    }

    private static JSONObject getJson(String url) {
        try {
            HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
            c.setConnectTimeout(10000); c.setReadTimeout(15000);
            StringBuilder sb = new StringBuilder();
            try (BufferedReader r = new BufferedReader(
                    new InputStreamReader(c.getInputStream(), StandardCharsets.UTF_8))) {
                char[] buf = new char[8192]; int n;
                while ((n = r.read(buf)) > 0) sb.append(buf, 0, n);
            }
            c.disconnect();
            return new JSONObject(sb.toString());
        } catch (Exception e) { return null; }
    }
}
