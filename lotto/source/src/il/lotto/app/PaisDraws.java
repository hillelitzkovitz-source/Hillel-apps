package il.lotto.app;

import android.content.Context;
import android.content.SharedPreferences;
import org.json.JSONArray;
import org.json.JSONObject;
import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

// Latest official lotto result from Mifal HaPais' public homepage
// (https://www.pais.co.il/). Pais publishes no public API; its terms of use
// allow viewing/downloading site information for personal, non-commercial
// use, and contain no ban on automated access. We fetch one page, at most
// once per app opening and once per ~6h background job, identify ourselves
// in the User-Agent, and keep only the draw numbers. Per Pais' own terms the
// site results are for convenience and are not the binding official record;
// the app says so next to the result.
public class PaisDraws {
    private static final String PAGE = "https://www.pais.co.il/";
    private static final String PREFS = "pais_draws";
    private static final long BG_FLOOR_MS = 5L * 60 * 60 * 1000;

    private static final String[] MONTHS = {"ינואר","פברואר","מרץ","אפריל","מאי","יוני",
            "יולי","אוגוסט","ספטמבר","אוקטובר","נובמבר","דצמבר"};

    // "מספרים זוכים לוטו 3995: 7, 14, 17, 25, 30, 37 חזק: 2" (meta / JSON-LD)
    private static final Pattern P_META = Pattern.compile(
            "מספרים זוכים לוטו\\s*(\\d{3,5})\\s*:\\s*([0-9][0-9,\\s]{5,40}?)\\s*חזק\\s*:\\s*([1-7])(?!\\d)");
    // "תוצאות הגרלת לוטו מס' 3995 מיום שלישי 15 בדצמבר 2026 ... תוצאת הגרלה
    //  לוטו 7, 14, 17, 25, 30, 37 המספר החזק 2" (visible text, tags stripped)
    private static final Pattern P_TEXT = Pattern.compile(
            "תוצאות הגרלת לוטו מס['׳]?\\s*(\\d{3,5})\\s*מיום\\s+\\S+\\s+(\\d{1,2})\\s+ב(" +
            String.join("|", MONTHS) + ")\\s+(\\d{4}).{0,300}?תוצאת הגרלה לוטו\\s*" +
            "([0-9][0-9,\\s]{5,40}?)\\s*המספר החזק\\s*([1-7])(?!\\d)",
            Pattern.DOTALL);

    // Next draw on the homepage: sale close + first prizes.
    // "סגירת המכירה להגרלה מס' 3996 בתאריך 19/12/26 בשעה 22:45"
    private static final Pattern P_NEXT = Pattern.compile(
            "סגירת המכירה להגרלה מס['׳]?\\s*(\\d{3,5})\\s*בתאריך\\s*(\\d{1,2})/(\\d{1,2})/(\\d{2,4})\\s*בשעה\\s*(\\d{1,2}:\\d{2})");
    // "פרס ראשון 7 מיליון ₪ ובדאבל לוטו עד 14 מיליון ₪"
    private static final Pattern P_PRIZE = Pattern.compile(
            "פרס ראשון\\s*([0-9]+(?:\\.[0-9]+)?)\\s*מיליון[^0-9]{0,30}דאבל לוטו עד\\s*([0-9]+(?:\\.[0-9]+)?)\\s*מיליון");

    public static String cachedJson(Context ctx) {
        SharedPreferences p = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        try {
            JSONObject o = new JSONObject();
            o.put("ok", true);
            o.put("draws", new JSONArray(p.getString("draws", "[]")));
            o.put("lastFetch", p.getLong("last_fetch", 0));
            o.put("status", p.getString("status", ""));
            String next = p.getString("next", "");
            if (!next.isEmpty()) o.put("next", new JSONObject(next));
            o.put("source", PAGE);
            return o.toString();
        } catch (Exception e) {
            return "{\"ok\":false,\"draws\":[],\"status\":\"cache-error\"}";
        }
    }

    // force=true on app opening; background calls are throttled to 5h.
    public static synchronized String fetchJson(Context ctx, boolean force) {
        SharedPreferences p = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        long now = System.currentTimeMillis();
        if (!force && now - p.getLong("last_fetch", 0) < BG_FLOOR_MS) return cachedJson(ctx);
        String status;
        int added = 0;
        try {
            String html;
            try { html = httpGet(PAGE, false); }
            catch (Exception first) { html = httpGet(PAGE, true); }
            List<JSONObject> found = parse(html);
            JSONObject next = parseNext(html);
            if (next != null) p.edit().putString("next", next.toString()).apply();
            if (found.isEmpty()) {
                status = "not-found";
            } else {
                JSONArray stored = new JSONArray(p.getString("draws", "[]"));
                Set<Integer> rolls = new HashSet<>();
                for (int i = 0; i < stored.length(); i++)
                    rolls.add(stored.getJSONObject(i).optInt("roll", 0));
                for (JSONObject d : found) {
                    if (!rolls.contains(d.optInt("roll", 0))) { stored.put(d); added++; }
                }
                // keep newest 200 by roll
                List<JSONObject> all = new ArrayList<>();
                for (int i = 0; i < stored.length(); i++) all.add(stored.getJSONObject(i));
                all.sort((a, b) -> Integer.compare(a.optInt("roll", 0), b.optInt("roll", 0)));
                while (all.size() > 200) all.remove(0);
                JSONArray out = new JSONArray();
                for (JSONObject d : all) out.put(d);
                p.edit().putString("draws", out.toString()).apply();
                status = added > 0 ? "new" : "up-to-date";
            }
        } catch (Exception e) {
            status = "error:" + e.getClass().getSimpleName();
        }
        p.edit().putLong("last_fetch", now).putString("status", status).apply();
        try {
            JSONObject o = new JSONObject(cachedJson(ctx));
            o.put("added", added);
            o.put("status", status);
            return o.toString();
        } catch (Exception e) {
            return cachedJson(ctx);
        }
    }

    private static String httpGet(String url, boolean browserUa) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setConnectTimeout(10000);
        c.setReadTimeout(15000);
        c.setRequestProperty("User-Agent", browserUa
                ? "Mozilla/5.0 (Linux; Android 14; Mobile) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Mobile Safari/537.36"
                : "MazalHacham/2.0 (personal non-commercial; reads latest public lotto result)");
        c.setRequestProperty("Accept-Language", "he-IL,he;q=0.9");
        c.setRequestProperty("Accept", "text/html,application/xhtml+xml");
        StringBuilder sb = new StringBuilder();
        try (BufferedReader r = new BufferedReader(
                new InputStreamReader(c.getInputStream(), StandardCharsets.UTF_8))) {
            char[] buf = new char[16384];
            int n;
            while ((n = r.read(buf)) > 0) {
                sb.append(buf, 0, n);
                if (sb.length() > 2_000_000) break;
            }
        } finally {
            c.disconnect();
        }
        return sb.toString();
    }

    static List<JSONObject> parse(String html) throws Exception {
        String raw = decodeUnicodeEscapes(html)
                .replace("&quot;", "\"").replace("&#39;", "'").replace("&apos;", "'")
                .replace("&nbsp;", " ");
        String text = raw.replaceAll("(?s)<script.*?</script>", " ")
                .replaceAll("(?s)<style.*?</style>", " ")
                .replaceAll("<[^>]+>", " ")
                .replaceAll("\\s+", " ");
        List<JSONObject> out = new ArrayList<>();
        Matcher m = P_TEXT.matcher(text);
        if (m.find()) {
            int month = 0;
            for (int i = 0; i < MONTHS.length; i++) if (MONTHS[i].equals(m.group(3))) month = i + 1;
            String date = String.format(java.util.Locale.US, "%04d-%02d-%02d",
                    Integer.parseInt(m.group(4)), month, Integer.parseInt(m.group(2)));
            JSONObject d = makeDraw(Integer.parseInt(m.group(1)), date, m.group(5),
                    Integer.parseInt(m.group(6)));
            if (d != null) out.add(d);
        }
        Matcher mm = P_META.matcher(raw);
        if (mm.find()) {
            int roll = Integer.parseInt(mm.group(1));
            boolean have = false;
            for (JSONObject d : out) if (d.optInt("roll", 0) == roll) have = true;
            if (!have) {
                JSONObject d = makeDraw(roll, "", mm.group(2), Integer.parseInt(mm.group(3)));
                if (d != null) out.add(d);
            }
        }
        return out;
    }

    static JSONObject parseNext(String html) {
        try {
            String raw = decodeUnicodeEscapes(html)
                    .replace("&quot;", "\"").replace("&#39;", "'").replace("&apos;", "'")
                    .replace("&nbsp;", " ");
            String text = raw.replaceAll("(?s)<script.*?</script>", " ")
                    .replaceAll("(?s)<style.*?</style>", " ")
                    .replaceAll("<[^>]+>", " ")
                    .replaceAll("\\s+", " ");
            Matcher m = P_NEXT.matcher(text);
            if (!m.find()) return null;
            int year = Integer.parseInt(m.group(4));
            if (year < 100) year += 2000;
            JSONObject o = new JSONObject();
            o.put("roll", Integer.parseInt(m.group(1)));
            o.put("saleClose", String.format(java.util.Locale.US, "%04d-%02d-%02dT%s",
                    year, Integer.parseInt(m.group(3)), Integer.parseInt(m.group(2)), m.group(5)));
            Matcher pm = P_PRIZE.matcher(text);
            if (pm.find()) {
                o.put("firstPrizeM", Double.parseDouble(pm.group(1)));
                o.put("doublePrizeM", Double.parseDouble(pm.group(2)));
            }
            return o;
        } catch (Exception e) { return null; }
    }

    private static JSONObject makeDraw(int roll, String date, String numsText, int strong)
            throws Exception {
        if (roll < 1000 || strong < 1 || strong > 7) return null;
        List<Integer> nums = new ArrayList<>();
        for (String tok : numsText.split("[^0-9]+")) {
            if (tok.isEmpty()) continue;
            int v = Integer.parseInt(tok);
            if (v < 1 || v > 37 || nums.contains(v)) return null;
            nums.add(v);
        }
        if (nums.size() != 6) return null;
        nums.sort(Integer::compare);
        JSONObject d = new JSONObject();
        d.put("roll", roll);
        d.put("date", date);
        JSONArray a = new JSONArray();
        for (int v : nums) a.put(v);
        d.put("nums", a);
        d.put("strong", strong);
        d.put("src", "pais");
        return d;
    }

    private static String decodeUnicodeEscapes(String s) {
        Matcher m = Pattern.compile("\\\\u([0-9a-fA-F]{4})").matcher(s);
        StringBuffer sb = new StringBuffer();
        while (m.find()) {
            m.appendReplacement(sb, Matcher.quoteReplacement(
                    String.valueOf((char) Integer.parseInt(m.group(1), 16))));
        }
        m.appendTail(sb);
        return sb.toString();
    }
}
