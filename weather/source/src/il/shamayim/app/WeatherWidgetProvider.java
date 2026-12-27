package il.shamayim.app;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.view.View;
import android.widget.RemoteViews;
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

// Home-screen widget: one or two favorite cities, daily forecast + next
// hours. Refresh is driven by WidgetUpdateJobService (JobScheduler, ~3h,
// network + battery-not-low, no wake lock), never by a frequent
// updatePeriodMillis. Tapping a city opens the app on that city.
public class WeatherWidgetProvider extends AppWidgetProvider {
    static final String PREFS = "widget_cities";
    static final String DEF_NAME = "פתח תקווה–גבעת שמואל";
    static final double DEF_LAT = 32.084, DEF_LON = 34.887;

    static class City {
        String name; double lat, lon; boolean set;
        City(String n, double la, double lo, boolean s) { name = n; lat = la; lon = lo; set = s; }
    }

    static City city(Context ctx, int slot) {
        SharedPreferences p = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        if (slot == 1) {
            return new City(p.getString("c1_name", DEF_NAME),
                    Double.longBitsToDouble(p.getLong("c1_lat", Double.doubleToLongBits(DEF_LAT))),
                    Double.longBitsToDouble(p.getLong("c1_lon", Double.doubleToLongBits(DEF_LON))), true);
        }
        String n = p.getString("c2_name", "");
        return new City(n,
                Double.longBitsToDouble(p.getLong("c2_lat", 0)),
                Double.longBitsToDouble(p.getLong("c2_lon", 0)), n != null && !n.isEmpty());
    }

    static void setCity(Context ctx, int slot, String name, double lat, double lon) {
        SharedPreferences.Editor e = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit();
        String k = slot == 1 ? "c1" : "c2";
        if (name == null || name.isEmpty()) {
            e.remove(k + "_name").remove(k + "_lat").remove(k + "_lon");
        } else {
            e.putString(k + "_name", name)
             .putLong(k + "_lat", Double.doubleToLongBits(lat))
             .putLong(k + "_lon", Double.doubleToLongBits(lon));
        }
        e.apply();
        WidgetUpdateJobService.schedule(ctx);
        WidgetUpdateJobService.scheduleOnce(ctx);
    }

    static String citiesJson(Context ctx) {
        try {
            JSONArray a = new JSONArray();
            for (int slot = 1; slot <= 2; slot++) {
                City c = city(ctx, slot);
                JSONObject o = new JSONObject();
                o.put("name", c.set ? c.name : "");
                o.put("lat", c.lat); o.put("lon", c.lon);
                a.put(o);
            }
            return a.toString();
        } catch (Exception e) { return "[]"; }
    }

    @Override public void onEnabled(Context ctx) {
        WidgetUpdateJobService.schedule(ctx);
        WidgetUpdateJobService.scheduleOnce(ctx);
    }

    @Override public void onUpdate(Context ctx, AppWidgetManager mgr, int[] ids) {
        final PendingResult pending = goAsync();
        final Context app = ctx.getApplicationContext();
        new Thread(() -> {
            try { updateAll(app); } catch (Exception ignored) {}
            pending.finish();
        }).start();
    }

    // Called on a background thread (JobService / goAsync thread).
    static void updateAll(Context ctx) {
        AppWidgetManager mgr = AppWidgetManager.getInstance(ctx);
        int[] ids = mgr.getAppWidgetIds(new ComponentName(ctx, WeatherWidgetProvider.class));
        if (ids == null || ids.length == 0) return;
        String[] lines1 = fetchLines(ctx, 1);
        City c2 = city(ctx, 2);
        String[] lines2 = c2.set ? fetchLines(ctx, 2) : null;
        String updated = "";
        SharedPreferences p = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        long at = p.getLong("last_ok", 0);
        if (at > 0) {
            SimpleDateFormat f = new SimpleDateFormat("HH:mm", Locale.forLanguageTag("he-IL"));
            f.setTimeZone(TimeZone.getTimeZone("Asia/Jerusalem"));
            updated = "עודכן " + f.format(new Date(at)) + " · הקשה פותחת את רוחות השמיים";
        }
        for (int id : ids) {
            RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.widget_weather);
            fill(ctx, v, 1, lines1);
            v.setViewVisibility(R.id.city2_block, c2.set ? View.VISIBLE : View.GONE);
            v.setViewVisibility(R.id.widget_divider, c2.set ? View.VISIBLE : View.GONE);
            if (c2.set) fill(ctx, v, 2, lines2);
            v.setTextViewText(R.id.widget_updated, updated);
            v.setOnClickPendingIntent(R.id.widget_root, openIntent(ctx, 1, 9101));
            v.setOnClickPendingIntent(R.id.city1_block, openIntent(ctx, 1, 9102));
            if (c2.set) v.setOnClickPendingIntent(R.id.city2_block, openIntent(ctx, 2, 9103));
            mgr.updateAppWidget(id, v);
        }
    }

    private static PendingIntent openIntent(Context ctx, int slot, int code) {
        City c = city(ctx, slot);
        Intent i = new Intent(ctx, MainActivity.class);
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        i.putExtra("widget_name", c.name);
        i.putExtra("widget_lat", c.lat);
        i.putExtra("widget_lon", c.lon);
        return PendingIntent.getActivity(ctx, code, i,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static void fill(Context ctx, RemoteViews v, int slot, String[] lines) {
        City c = city(ctx, slot);
        int nameId = slot == 1 ? R.id.city1_name : R.id.city2_name;
        int mainId = slot == 1 ? R.id.city1_main : R.id.city2_main;
        int dayId = slot == 1 ? R.id.city1_day : R.id.city2_day;
        int hoursId = slot == 1 ? R.id.city1_hours : R.id.city2_hours;
        v.setTextViewText(nameId, "🌦️ " + c.name);
        if (lines == null) {
            v.setTextViewText(mainId, "--°");
            v.setTextViewText(dayId, "אין חיבור כרגע — הקשה לפתיחת האפליקציה");
            v.setTextViewText(hoursId, "");
            return;
        }
        v.setTextViewText(mainId, lines[0]);
        v.setTextViewText(dayId, lines[1]);
        v.setTextViewText(hoursId, lines[2]);
    }

    // Returns {main, dayLine, hoursLine}; on failure returns the last good
    // cached lines for that slot, or null if there are none yet.
    private static String[] fetchLines(Context ctx, int slot) {
        City c = city(ctx, slot);
        SharedPreferences p = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        try {
            String url = "https://api.open-meteo.com/v1/forecast?latitude=" + c.lat + "&longitude=" + c.lon
                    + "&timezone=Asia%2FJerusalem"
                    + "&current=temperature_2m,weather_code,is_day"
                    + "&hourly=temperature_2m,precipitation_probability,precipitation,weather_code,is_day"
                    + "&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max"
                    + "&forecast_days=2";
            HttpURLConnection conn = (HttpURLConnection) new URL(url).openConnection();
            conn.setConnectTimeout(10000); conn.setReadTimeout(10000);
            StringBuilder sb = new StringBuilder();
            try (BufferedReader r = new BufferedReader(new InputStreamReader(conn.getInputStream(), StandardCharsets.UTF_8))) {
                String line; while ((line = r.readLine()) != null) sb.append(line);
            } finally { conn.disconnect(); }
            JSONObject j = new JSONObject(sb.toString());
            JSONObject cur = j.getJSONObject("current");
            JSONObject hourly = j.getJSONObject("hourly");
            JSONObject daily = j.getJSONObject("daily");
            int code = cur.optInt("weather_code", 0);
            boolean isDay = cur.optInt("is_day", 1) == 1;
            String main = icon(code, isDay) + " " + Math.round(cur.optDouble("temperature_2m", 0)) + "°";
            // Today's daily row (index of today's Asia/Jerusalem date).
            SimpleDateFormat df = new SimpleDateFormat("yyyy-MM-dd", Locale.US);
            df.setTimeZone(TimeZone.getTimeZone("Asia/Jerusalem"));
            String today = df.format(new Date());
            JSONArray dTime = daily.getJSONArray("time");
            int di = 0;
            for (int i = 0; i < dTime.length(); i++) if (today.equals(dTime.optString(i))) di = i;
            double tmin = daily.getJSONArray("temperature_2m_min").optDouble(di, 0);
            double tmax = daily.getJSONArray("temperature_2m_max").optDouble(di, 0);
            double rainSum = daily.getJSONArray("precipitation_sum").optDouble(di, 0);
            double rainProb = daily.getJSONArray("precipitation_probability_max").optDouble(di, 0);
            String day = text(code) + " · היום " + Math.round(tmin) + "°–" + Math.round(tmax) + "°"
                    + (rainSum >= 0.1 ? " · גשם כ־" + trim1(rainSum) + " מ״מ" : rainProb >= 20 ? " · סיכוי גשם " + Math.round(rainProb) + "%" : " · בלי גשם");
            // Next 4 hours from the current hour.
            SimpleDateFormat hf = new SimpleDateFormat("yyyy-MM-dd'T'HH", Locale.US);
            hf.setTimeZone(TimeZone.getTimeZone("Asia/Jerusalem"));
            String nowHour = hf.format(new Date());
            JSONArray hTime = hourly.getJSONArray("time");
            int hi = 0;
            for (int i = 0; i < hTime.length(); i++) if (hTime.optString(i).startsWith(nowHour)) hi = i;
            JSONArray hTemp = hourly.getJSONArray("temperature_2m");
            JSONArray hProb = hourly.getJSONArray("precipitation_probability");
            JSONArray hPrec = hourly.getJSONArray("precipitation");
            StringBuilder hours = new StringBuilder();
            for (int k = 1; k <= 4 && hi + k < hTime.length(); k++) {
                int i = hi + k;
                if (hours.length() > 0) hours.append("   ");
                hours.append(hTime.optString(i).substring(11, 16)).append(" ")
                     .append(Math.round(hTemp.optDouble(i, 0))).append("°");
                double pr = hProb.isNull(i) ? 0 : hProb.optDouble(i, 0);
                double mm = hPrec.isNull(i) ? 0 : hPrec.optDouble(i, 0);
                if (mm >= 0.1) hours.append(" 💧").append(trim1(mm));
                else if (pr >= 20) hours.append(" 💧").append(Math.round(pr)).append("%");
            }
            String[] lines = {main, day, hours.toString()};
            p.edit().putString("cache" + slot, new JSONArray(lines).toString())
                    .putLong("last_ok", System.currentTimeMillis()).apply();
            return lines;
        } catch (Exception e) {
            try {
                String cached = p.getString("cache" + slot, "");
                if (!cached.isEmpty()) {
                    JSONArray a = new JSONArray(cached);
                    return new String[]{a.optString(0), a.optString(1), a.optString(2)};
                }
            } catch (Exception ignored) {}
            return null;
        }
    }

    private static String trim1(double v) {
        double r = Math.round(v * 10) / 10.0;
        return r == Math.floor(r) ? String.valueOf((long) r) : String.valueOf(r);
    }

    private static String text(int c) {
        switch (c) {
            case 0: return "בהיר"; case 1: return "בהיר בעיקר"; case 2: return "מעונן חלקית";
            case 3: return "מעונן"; case 45: case 48: return "ערפל";
            case 51: case 53: case 55: case 56: case 57: return "טפטוף";
            case 61: return "גשם קל"; case 63: return "גשם"; case 65: return "גשם חזק";
            case 66: case 67: return "גשם קפוא";
            case 71: case 73: case 75: case 77: case 85: case 86: return "שלג";
            case 80: case 81: return "ממטרים"; case 82: return "ממטרים עזים";
            case 95: case 96: case 99: return "סופת רעמים";
            default: return "תחזית";
        }
    }

    private static String icon(int c, boolean day) {
        switch (c) {
            case 0: case 1: return day ? "☀️" : "🌙";
            case 2: return day ? "⛅" : "☁️";
            case 3: return "☁️";
            case 45: case 48: return "🌫️";
            case 51: case 53: case 55: case 56: case 57: case 80: case 81: return "🌦️";
            case 61: case 63: case 65: case 66: case 67: return "🌧️";
            case 71: case 73: case 77: case 85: case 86: return "🌨️";
            case 75: return "❄️";
            case 82: case 95: case 96: case 99: return "⛈️";
            default: return "🌡️";
        }
    }
}
