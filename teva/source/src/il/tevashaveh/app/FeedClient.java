package il.tevashaveh.app;

import org.json.JSONArray;
import org.json.JSONObject;
import org.xmlpull.v1.XmlPullParser;
import org.xmlpull.v1.XmlPullParserFactory;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.io.PushbackInputStream;
import java.net.HttpURLConnection;
import java.net.SocketTimeoutException;
import java.net.URL;
import java.net.URLDecoder;
import java.net.Socket;
import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.URLEncoder;
import java.net.UnknownHostException;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.zip.GZIPInputStream;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

/**
 * Client for the Israeli supermarket price-transparency feeds.
 *
 * Adapters:
 *  - "shufersal": prices.shufersal.co.il category listings with signed blob links.
 *  - "carrefour": prices.carrefour.co.il index page with an inlined JS file list.
 *  - "cerberus":  url.publishedprices.co.il (Rami Levy / Yochananof / Osher Ad),
 *                 session login with csrftoken + cookies, username selects the chain.
 *
 * Every public method returns a JSONObject and never throws: failures come back
 * as {ok:false, error:"<Hebrew message>"} so the JS side can show them as-is.
 *
 * File objects: {name, url, kind, chainId, subchain, store, date}
 *   kind is the filename kind verbatim: PriceFull / PromoFull / Price / Promo / Stores.
 *   subchain/store are the raw zero-padded strings from the filename ("" when absent),
 *   date is yyyyMMdd.
 */
public final class FeedClient {

    private FeedClient() {}

    private static final String UA =
            "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) "
                    + "Chrome/120.0 Mobile Safari/537.36 Shaveh/2.5";
    private static final int CONNECT_TIMEOUT_MS = 10000;
    private static final int READ_TIMEOUT_MS = 45000;

    private static final Pattern FILE_NAME = Pattern.compile(
            "^(PriceFull|PromoFull|Price|Promo|Stores)(\\d+)(.*)\\.(gz|xml)$",
            Pattern.CASE_INSENSITIVE);
    private static final Pattern FILE_NAME_ANYWHERE = Pattern.compile(
            "(PriceFull|PromoFull|StoresFull|Stores|Price|Promo)\\d[0-9A-Za-z\\-]*\\.(?:gz|xml)",
            Pattern.CASE_INSENSITIVE);

    // ------------------------------------------------------------------ API

    /** List feed files for an adapter. storeId (shufersal only) may be "" / null. */
    public static JSONObject list(String adapter, String username, String storeId) {
        // No blind retry here: v2.2 diagnostics showed retries doubling every
        // timeout into a 27-minute sync. The JS side retries DNS failures
        // once at the end of the queue, and per-chain caps bound the rest.
        if ("cerberus".equals(adapter)) {
            synchronized (CERBERUS_LOCK) { return listOnce(adapter, username, storeId); }
        }
        return listOnce(adapter, username, storeId);
    }

    private static JSONObject listOnce(String adapter, String username, String storeId) {
        try {
            JSONArray files;
            if ("shufersal".equals(adapter)) {
                files = listShufersal(storeId);
            } else if ("carrefour".equals(adapter)) {
                files = listCarrefour();
            } else if ("cerberus".equals(adapter)) {
                files = listCerberusAny(username);
            } else if ("bina".equals(adapter)) {
                files = listBina(username);
            } else if ("laib".equals(adapter)) {
                files = listLaib(username);
            } else if ("hazihinam".equals(adapter)) {
                files = listHaziHinam();
            } else if ("superpharm".equals(adapter)) {
                files = listSuperPharm();
            } else if ("wolt".equals(adapter)) {
                files = listWolt();
            } else if ("nativ".equals(adapter)) {
                files = listNativ();
            } else {
                return error("רשת לא מוכרת: " + adapter);
            }
            JSONObject out = new JSONObject();
            out.put("ok", true);
            out.put("files", files);
            out.put("error", "");
            return out;
        } catch (Exception e) {
            return error(hebrewError(e));
        }
    }

    /**
     * Download + gunzip + parse a store's PriceFull and/or PromoFull.
     * Either URL may be empty/null to skip that half. ok=true when at least one
     * requested half succeeded; error then carries the other half's failure.
     */
    public static JSONObject syncStore(String adapter, String username,
                                       String priceUrl, String promoUrl) {
        if ("cerberus".equals(adapter)) {
            synchronized (CERBERUS_LOCK) { return syncStoreInner(adapter, username, priceUrl, promoUrl); }
        }
        return syncStoreInner(adapter, username, priceUrl, promoUrl);
    }

    private static JSONObject syncStoreInner(String adapter, String username,
                                       String priceUrl, String promoUrl) {
        long t0 = System.currentTimeMillis();
        JSONArray items = new JSONArray();
        JSONArray promos = new JSONArray();
        StringBuilder err = new StringBuilder();
        Session session = null;
        try {
            if (priceUrl != null && !priceUrl.isEmpty()) {
                try {
                    if (session == null && !priceUrl.startsWith("ftp://")) {
                        session = "cerberus".equals(adapter) ? cerberusLogin(username) : new Session();
                    }
                    items = parseItems(openFeedStream(session, username, priceUrl));
                    if (items.length() == 0) err.append("קובץ המחירים חזר בלי מוצרים");
                } catch (Exception e) {
                    err.append("מחירים: ").append(hebrewError(e));
                }
            }
            if (promoUrl != null && !promoUrl.isEmpty()) {
                try {
                    if (session == null && !promoUrl.startsWith("ftp://")) {
                        session = "cerberus".equals(adapter) ? cerberusLogin(username) : new Session();
                    }
                    promos = parsePromos(openFeedStream(session, username, promoUrl));
                } catch (Exception e) {
                    if (err.length() > 0) err.append(" · ");
                    err.append("מבצעים: ").append(hebrewError(e));
                }
            }
        } catch (Exception e) {
            err.append(hebrewError(e));
        }
        JSONObject out = new JSONObject();
        try {
            out.put("ok", items.length() > 0);
            out.put("items", items);
            out.put("promos", promos);
            out.put("error", err.toString());
            out.put("diag", adapter + " items=" + items.length() + " promos=" + promos.length()
                    + " ms=" + (System.currentTimeMillis() - t0));
        } catch (Exception ignored) {}
        return out;
    }

    /** Download + parse a Stores file. */
    public static JSONObject stores(String adapter, String username, String storesUrl) {
        if ("cerberus".equals(adapter)) {
            synchronized (CERBERUS_LOCK) { return storesInner(adapter, username, storesUrl); }
        }
        return storesInner(adapter, username, storesUrl);
    }

    private static JSONObject storesInner(String adapter, String username, String storesUrl) {
        try {
            if (storesUrl == null || storesUrl.isEmpty()) return error("לא נבחר קובץ סניפים");
            Session session = storesUrl.startsWith("ftp://") ? null
                    : ("cerberus".equals(adapter) ? cerberusLogin(username) : new Session());
            JSONArray stores = parseStores(openFeedStream(session, username, storesUrl));
            if (stores.length() == 0) return error("קובץ הסניפים חזר ריק");
            JSONObject out = new JSONObject();
            out.put("ok", true);
            out.put("stores", stores);
            out.put("error", "");
            return out;
        } catch (Exception e) {
            return error(hebrewError(e));
        }
    }

    /** Promo-only download+parse (background job). Throws on failure. */
    public static JSONArray fetchPromos(String adapter, String username, String promoUrl)
            throws Exception {
        if ("cerberus".equals(adapter)) {
            synchronized (CERBERUS_LOCK) { return fetchPromosInner(adapter, username, promoUrl); }
        }
        return fetchPromosInner(adapter, username, promoUrl);
    }

    private static JSONArray fetchPromosInner(String adapter, String username, String promoUrl)
            throws Exception {
        Session session = promoUrl != null && promoUrl.startsWith("ftp://") ? null
                : ("cerberus".equals(adapter) ? cerberusLogin(username) : new Session());
        return parsePromos(openFeedStream(session, username, promoUrl));
    }


    /**
     * Live search on nizat.com (Nitzat Haduvdevan) — the store's own public
     * search page, one request per user search, no login, no bypass.
     * Parses the schema.org JSON-LD ItemList the page itself publishes
     * (name, brand, image, price ILS, product URL). Terms checked
     * 2026-12-29: no anti-automation clause found; no robots.txt.
     * Returns {ok, items:[{name,brand,price,url,image}], error}.
     */
    public static JSONObject nizatSearch(String query) {
        try {
            String q = query == null ? "" : query.trim();
            if (q.length() < 2) return error("חיפוש קצר מדי");
            if (q.length() > 80) q = q.substring(0, 80);
            String url = "https://www.nizat.com/productslist.aspx?wsearch="
                    + URLEncoder.encode(q, "UTF-8") + "&prodfilters=";
            HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
            c.setConnectTimeout(CONNECT_TIMEOUT_MS);
            c.setReadTimeout(READ_TIMEOUT_MS);
            c.setRequestProperty("User-Agent", UA);
            c.setRequestProperty("Accept-Language", "he-IL,he;q=0.9");
            int code = c.getResponseCode();
            if (code != 200) return error("האתר של ניצת החזיר " + code);
            ByteArrayOutputStream bos = new ByteArrayOutputStream();
            try (InputStream in = c.getInputStream()) {
                byte[] buf = new byte[16384]; int n, total = 0;
                while ((n = in.read(buf)) > 0) {
                    total += n; if (total > 4_000_000) break;
                    bos.write(buf, 0, n);
                }
            }
            String html = bos.toString("UTF-8");
            JSONArray items = new JSONArray();
            Matcher m = Pattern.compile(
                "<script type=\"application/ld\\+json\">(.*?)</script>",
                Pattern.DOTALL).matcher(html);
            while (m.find()) {
                JSONObject d;
                try { d = new JSONObject(m.group(1).trim()); }
                catch (Exception e) { continue; }
                if (!"ItemList".equals(d.optString("@type"))) continue;
                JSONArray list = d.optJSONArray("itemListElement");
                if (list == null) continue;
                for (int i = 0; i < list.length() && items.length() < 40; i++) {
                    JSONObject it = list.optJSONObject(i);
                    JSONObject prod = it == null ? null : it.optJSONObject("item");
                    if (prod == null) continue;
                    String name = prod.optString("name", "").trim();
                    JSONObject offers = prod.optJSONObject("offers");
                    double price = offers == null ? 0 : offers.optDouble("price", 0);
                    if (name.isEmpty() || price <= 0) continue;
                    JSONObject o = new JSONObject();
                    o.put("name", name);
                    JSONObject brand = prod.optJSONObject("brand");
                    o.put("brand", brand == null ? "" : brand.optString("name", ""));
                    o.put("price", price);
                    o.put("url", prod.optString("url", ""));
                    o.put("image", prod.optString("image", ""));
                    items.put(o);
                }
            }
            JSONObject out = new JSONObject();
            out.put("ok", true);
            out.put("items", items);
            return out;
        } catch (Exception e) {
            return error(hebrewError(e));
        }
    }

    public static JSONObject error(String message) {
        JSONObject out = new JSONObject();
        try {
            out.put("ok", false);
            out.put("error", message == null ? "שגיאה לא ידועה" : message);
        } catch (Exception ignored) {}
        return out;
    }

    /** Clean Hebrew message for the JS side; never leaks a stack trace. */
    public static String hebrewError(Exception e) {
        if (e instanceof FeedException) return e.getMessage();
        String detail = e.getClass().getSimpleName()
                + (e.getMessage() != null ? ": " + truncate(e.getMessage(), 160) : "");
        if (e instanceof UnknownHostException) {
            return "אין חיבור לשרת הרשת (" + detail + ")";
        }
        if (e instanceof SocketTimeoutException) {
            return "השרת של הרשת לא הגיב בזמן (" + detail + ")";
        }
        return "טעינת הנתונים מהרשת נכשלה (" + detail + ")";
    }

    private static String truncate(String t, int max) {
        return t == null ? "" : (t.length() > max ? t.substring(0, max) + "…" : t);
    }

    public static class FeedException extends Exception {
        public FeedException(String message) { super(message); }
    }

    // ------------------------------------------------------------- filename

    /** Parse a feed filename into a file object, or null if it is not one. */
    static JSONObject fileObject(String name, String url) {
        if (name == null) return null;
        Matcher m = FILE_NAME.matcher(name.trim());
        if (!m.matches()) return null;
        String kind = canonicalKind(m.group(1));
        String chainId = m.group(2);
        String rest = m.group(3); // e.g. -001-001-20261220-030000
        String subchain = "", store = "", date = "";
        List<String> parts = new ArrayList<>();
        if (rest != null) {
            for (String part : rest.split("-")) if (!part.isEmpty()) parts.add(part);
        }
        // Parse from the right: ...-yyyyMMdd-HHmmss, ...-yyyyMMddHHmm, or ...-yyyyMMdd.
        // Before that: [store] (3-segment) or [subchain, store] (5-segment).
        List<String> before = new ArrayList<>(parts);
        if (!before.isEmpty()) {
            String last = before.get(before.size() - 1);
            String prev = before.size() > 1 ? before.get(before.size() - 2) : "";
            if (last.matches("\\d{12}")) {
                date = last.substring(0, 8);
                before.remove(before.size() - 1);
            } else if (last.matches("\\d{6}") && prev.matches("\\d{8}")) {
                date = prev;
                before.remove(before.size() - 1);
                before.remove(before.size() - 1);
            } else if (last.matches("\\d{8}")) {
                date = last;
                before.remove(before.size() - 1);
            }
        }
        if (before.size() >= 2) {
            subchain = before.get(before.size() - 2);
            store = before.get(before.size() - 1);
        } else if (before.size() == 1) {
            store = before.get(0);
        }
        JSONObject o = new JSONObject();
        try {
            o.put("name", name.trim());
            o.put("url", url == null ? "" : url);
            o.put("kind", kind);
            o.put("chainId", chainId);
            o.put("subchain", subchain);
            o.put("store", store);
            o.put("date", date);
        } catch (Exception ignored) {}
        return o;
    }

    private static String canonicalKind(String k) {
        if (k.equalsIgnoreCase("PriceFull")) return "PriceFull";
        if (k.equalsIgnoreCase("PromoFull")) return "PromoFull";
        if (k.equalsIgnoreCase("StoresFull")) return "StoresFull";
        if (k.equalsIgnoreCase("Stores")) return "Stores";
        if (k.equalsIgnoreCase("Price")) return "Price";
        return "Promo";
    }

    /** "001" -> "1", "000" -> "0", "" -> "". For comparing ids across sources. */
    public static String normId(String id) {
        if (id == null) return "";
        String t = id.trim();
        if (!t.matches("\\d+")) return t;
        int i = 0;
        while (i < t.length() - 1 && t.charAt(i) == '0') i++;
        return t.substring(i);
    }

    // ------------------------------------------------------------ shufersal

    private static JSONArray listShufersal(String storeId) throws Exception {
        String sid = (storeId == null || storeId.trim().isEmpty()) ? "0" : storeId.trim();
        boolean filtered = !"0".equals(sid);
        JSONArray out = new JSONArray();
        Set<String> seen = new LinkedHashSet<>();
        Session session = new Session();
        int[] cats = {2, 4, 5}; // PriceFull, PromoFull, Stores
        for (int cat : cats) {
            int maxPages = cat == 5 ? 1 : (filtered ? 3 : 40); // all branches nationwide
            for (int page = 1; page <= maxPages; page++) {
                String url = "https://prices.shufersal.co.il/FileObject/UpdateCategory"
                        + "?catID=" + cat + "&storeId=" + URLEncoder.encode(sid, "UTF-8")
                        + (page > 1 ? "&page=" + page : "");
                String html = session.getText(url);
                int added = 0;
                Matcher hm = Pattern.compile("href\\s*=\\s*[\"']([^\"']+)[\"']",
                        Pattern.CASE_INSENSITIVE).matcher(html);
                while (hm.find()) {
                    String href = hm.group(1).replace("&amp;", "&");
                    if (!href.toLowerCase(Locale.US).contains(".gz")) continue;
                    String name = fileNameFromUrl(href);
                    JSONObject fo = fileObject(name, href);
                    if (fo == null || !seen.add(name)) continue;
                    out.put(fo);
                    added++;
                }
                if (added == 0) break; // no new files: last page (or paging unsupported)
            }
        }
        if (out.length() == 0) {
            throw new FeedException("לא נמצאו קבצי מחירים באתר שופרסל כרגע. נסה שוב מאוחר יותר.");
        }
        return out;
    }

    private static String fileNameFromUrl(String url) {
        String u = url;
        int q = u.indexOf('?');
        if (q >= 0) u = u.substring(0, q);
        int slash = u.lastIndexOf('/');
        String name = slash >= 0 ? u.substring(slash + 1) : u;
        try { name = URLDecoder.decode(name, "UTF-8"); } catch (Exception ignored) {}
        return name;
    }

    // ------------------------------------------------------------ carrefour

    private static JSONArray listCarrefour() throws Exception {
        Session session = new Session();
        String base = "https://prices.carrefour.co.il/";
        String today = new SimpleDateFormat("yyyyMMdd", Locale.US).format(new Date());
        String yesterday = new SimpleDateFormat("yyyyMMdd", Locale.US)
                .format(new Date(System.currentTimeMillis() - 86400000L));
        StringBuilder all = new StringBuilder();
        Exception lastErr = null;
        for (String u : new String[]{base, base + "?p=./" + today, base + "?p=./" + yesterday}) {
            try { all.append(session.getText(u)).append("\n"); }
            catch (Exception e) { lastErr = e; }
            if (all.toString().contains("PriceFull")) break;
        }
        if (all.length() == 0 && lastErr != null) throw lastErr;
        String html = all.toString();

        // The page inlines a JS files array plus a date path variable (yyyyMMdd).
        String path = null;
        Matcher pm = Pattern.compile(
                "(?:path|dir|folder|datePath)\\s*[:=]\\s*[\"'](\\d{8})[\"']",
                Pattern.CASE_INSENSITIVE).matcher(html);
        if (pm.find()) path = pm.group(1);
        if (path == null) {
            Matcher dm = Pattern.compile("(20\\d{6})").matcher(html);
            if (dm.find()) path = dm.group(1);
        }
        if (path == null) {
            path = new SimpleDateFormat("yyyyMMdd", Locale.US).format(new Date());
        }

        JSONArray out = new JSONArray();
        Set<String> seen = new LinkedHashSet<>();
        // Capture quoted strings that look like feed filenames, with optional dir prefix.
        Matcher fm = Pattern.compile(
                "[\"']((?:[A-Za-z0-9_\\-]+/)?(?:PriceFull|PromoFull|Price|Promo|Stores)"
                        + "\\d[0-9A-Za-z\\-]*\\.(?:gz|xml))[\"']",
                Pattern.CASE_INSENSITIVE).matcher(html);
        while (fm.find()) {
            String rel = fm.group(1);
            String name = rel.substring(rel.lastIndexOf('/') + 1);
            if (!seen.add(name)) continue;
            String url = rel.contains("/") ? base + rel : base + path + "/" + name;
            JSONObject fo = fileObject(name, url);
            if (fo != null) out.put(fo);
        }
        if (out.length() == 0) {
            // Fallback: any feed filename anywhere in the page text.
            Matcher am = FILE_NAME_ANYWHERE.matcher(html);
            while (am.find()) {
                String name = am.group(0);
                if (!seen.add(name)) continue;
                JSONObject fo = fileObject(name, base + path + "/" + name);
                if (fo != null) out.put(fo);
            }
        }
        if (out.length() == 0) {
            throw new FeedException("לא נמצאו קבצי מחירים באתר קרפור כרגע. נסה שוב מאוחר יותר.");
        }
        return out;
    }

    // ------------------------------------------------------------- cerberus

    private static final String CERBERUS = "https://url.publishedprices.co.il";
    /** One Cerberus session at a time, across all threads (sync workers +
     *  background job): parallel FTPS logins from one IP get throttled/
     *  timed out by the NCR server, which is how all Cerberus chains
     *  failed together while every other platform worked. */
    private static final Object CERBERUS_LOCK = new Object();

    // username encoding: "user" or "user|password|folder" (public portal logins).
    private static String[] cerberusParts(String username) {
        String[] parts = (username == null ? "" : username).split("\\|", -1);
        return new String[]{parts.length > 0 ? parts[0].trim() : "",
                parts.length > 1 ? parts[1] : "",
                parts.length > 2 && !parts[2].isEmpty() ? parts[2] : "/"};
    }
    private static String cerberusFolder(String username) { return cerberusParts(username)[2]; }

    /** Log in (username selects the chain) and return the session. */
    private static Session cerberusLogin(String username) throws Exception {
        String[] cred = cerberusParts(username);
        if (cred[0].isEmpty()) {
            throw new FeedException("חסר שם משתמש לרשת הזו.");
        }
        Session s = new Session();
        String loginPage = s.getText(CERBERUS + "/login");
        String token = extractCsrf(loginPage);
        if (token == null) {
            throw new FeedException("לא הצלחנו להתחבר לשרת הרשת. נסה שוב מאוחר יותר.");
        }
        Map<String, String> form = new LinkedHashMap<>();
        form.put("r", "");
        form.put("username", cred[0]);
        form.put("password", cred[1]);
        form.put("Submit", "Sign in");
        form.put("csrftoken", token);
        // The portal form posts to /login/user; some deployments accept
        // /login. Try both, verifying each by loading /file: a live
        // session shows the file page (with its own csrftoken), a rejected
        // login bounces back to the login form.
        // Verified live by israeli-prices: POST /login/user with fields
        // r/username/password/Submit/csrftoken; success redirects to
        // /file and the csrftoken ROTATES in that response body. The dir
        // call must use the rotated token from the same cookie session.
        String after = s.postText(CERBERUS + "/login/user", form);
        String rotated = extractCsrf(after);
        if (rotated == null || (after != null && after.contains("login/user")
                && !after.contains("/file/json/dir"))) {
            // One retry with a fresh login-page token (session may have
            // expired between GET and POST).
            String again = s.getText(CERBERUS + "/login");
            String t2 = extractCsrf(again);
            if (t2 != null) {
                form.put("csrftoken", t2);
                after = s.postText(CERBERUS + "/login/user", form);
                rotated = extractCsrf(after);
            }
        }
        if (rotated == null) {
            throw new FeedException("ההתחברות לשרת הרשת נדחתה (שם משתמש "
                    + cred[0] + ", שלב web/login)");
        }
        s.csrf = rotated;
        return s;
    }

    private static JSONArray listCerberus(Session s, String folder) throws Exception {
        String token = s.csrf;
        if (token == null) {
            String filePage = s.getText(CERBERUS + "/file");
            token = extractCsrf(filePage);
        }
        if (token == null) {
            throw new FeedException("ההתחברות לשרת הרשת נכשלה (אין csrftoken, שלב web/dir)");
        }
        JSONArray out = new JSONArray();
        Set<String> seen = new LinkedHashSet<>();
        String[] searches = {"", "PriceFull", "PromoFull", "Stores"};
        String lastError = "";
        int aaRows = -1;
        for (String search : searches) {
            for (int start = 0; start < 1; start++) { // one 100k page
                // Exact verified form: only these four fields. Extra
                // DataTables params / wrong cd returned empty aaData.
                Map<String, String> form = new LinkedHashMap<>();
                form.put("iDisplayLength", "100000");
                form.put("sSearch", search);
                form.put("cd", folder == null || folder.isEmpty() ? "/" : folder);
                form.put("csrftoken", token);
                String json;
                try {
                    json = s.postText(CERBERUS + "/file/json/dir", form);
                } catch (Exception e) {
                    lastError = hebrewError(e);
                    break;
                }
                int added = 0;
                // Parse aaData rows properly (fname field), and only fall
                // back to scanning the raw JSON if that yields nothing.
                java.util.List<String> rowNames = new ArrayList<>();
                try {
                    JSONObject root = new JSONObject(json);
                    org.json.JSONArray aa = root.optJSONArray("aaData");
                    if (aa != null) {
                        aaRows = Math.max(aaRows, aa.length());
                        for (int i = 0; i < aa.length(); i++) {
                            JSONObject row = aa.optJSONObject(i);
                            if (row != null) {
                                String fn = row.optString("fname", "");
                                if (!fn.isEmpty()) rowNames.add(fn);
                            } else {
                                org.json.JSONArray arr = aa.optJSONArray(i);
                                if (arr != null && arr.length() > 0) rowNames.add(arr.optString(0, ""));
                            }
                        }
                    }
                } catch (Exception ignored) {}
                if (rowNames.isEmpty() && json != null) {
                    Matcher mm = FILE_NAME_ANYWHERE.matcher(json);
                    while (mm.find()) rowNames.add(mm.group(0));
                }
                for (String rawName : rowNames) {
                    Matcher m = FILE_NAME_ANYWHERE.matcher(rawName == null ? "" : rawName);
                    if (!m.find()) continue;
                    String name = m.group(0);
                    if (!seen.add(name)) continue;
                    String prefix = (folder == null || "/".equals(folder)) ? ""
                            : folder.replaceAll("^/+|/+$", "") + "/";
                    JSONObject fo = fileObject(name, CERBERUS + "/file/d/" + prefix + name);
                    if (fo != null) { out.put(fo); added++; }
                }
                if (added == 0) break;
                if (search.isEmpty() && out.length() > 0) {
                    // Full listing works; still continue paging this search only.
                }
            }
            boolean hasPriceFull = false;
            for (int i = 0; i < out.length(); i++) {
                if ("PriceFull".equals(out.optJSONObject(i).optString("kind"))) { hasPriceFull = true; break; }
            }
            if (hasPriceFull && search.isEmpty()) break;
        }
        if (out.length() == 0) {
            throw new FeedException("רשימת הקבצים באתר הרשת ריקה (שלב web/dir, aaData="
                    + aaRows + " שורות, cd=" + folder + ")"
                    + (lastError.isEmpty() ? "" : " (" + lastError + ")"));
        }
        return out;
    }



    /**
     * Cerberus chains: the documented scraper route is FTP
     * (url.retail.publishedprices.co.il, chain username, usually empty
     * password); the web file listing returns an empty aaData for many
     * clients. Try FTP first, fall back to the web listing, and report both
     * failures precisely.
     */
    private static JSONArray listCerberusAny(String username) throws Exception {
        // v2.5: FTPS attempt ladder first (see Ftp), then the web listing
        // with cd variants; both failures reported with exact stages.
        String ftpError;
        try {
            JSONArray files = listCerberusFtp(username);
            if (files.length() > 0) return files;
            ftpError = "רשימת הקבצים בשרת ה־FTPS ריקה";
        } catch (Exception e) {
            ftpError = hebrewError(e);
        }
        if (ftpError.contains("שלב greet") || ftpError.contains("שלב connect")
                || ftpError.contains("FTP closed") || ftpError.contains("connection closed")
                || ftpError.contains("Connection refused")) {
            // Whole Cerberus server refusing connections, not this chain's
            // login. Marker lets JS trip a circuit breaker for the family
            // instead of retrying every chain against a closed door.
            throw new FeedException("CERBERUS_CLOSED: שרת הרשתות סוגר חיבורים כרגע"
                    + " — לא שגיאת התחברות (" + ftpError + ")");
        }
        try {
            Session s = cerberusLogin(username);
            String folder = cerberusFolder(username);
            String user = cerberusParts(username)[0];
            // cd variants seen across Cerberus deployments; an empty
            // listing for one cd must not end the web route.
            java.util.LinkedHashSet<String> cds = new java.util.LinkedHashSet<>();
            cds.add(folder);
            cds.add("/"); // cd=/<username> returns empty; root is correct
            Exception webLast = null;
            for (String cd : cds) {
                try {
                    JSONArray files = listCerberus(s, cd);
                    if (files.length() > 0) return files;
                } catch (Exception webErr) {
                    webLast = webErr;
                }
            }
            throw webLast != null ? webLast
                    : new FeedException("רשימת הקבצים באתר הרשת ריקה (שלב web/dir)");
        } catch (Exception e) {
            throw new FeedException("שרת הרשת לא החזיר קבצים (FTPS: " + ftpError
                    + " · אתר: " + hebrewError(e) + ")");
        }
    }

    private static final String CERBERUS_FTP_HOST = "url.retail.publishedprices.co.il";

    /**
     * Explicit FTPS client (Cerberus), v2.5 rework after 2.4 still failed
     * on device. Differences from 2.4, each aimed at a concrete failure:
     *  - Data connections go to the control connection's own IP address
     *    (like Python ftplib), never a fresh DNS lookup of the hostname:
     *    re-resolving could pick IPv6 while the server's passive listener
     *    is IPv4, and the EPSV attempt then timed out with no PASV retry.
     *  - PASV (explicit IPv4) is tried before EPSV, and a failed data
     *    stage retries the whole transfer on a fresh session with the
     *    other passive mode, then with PROT P (encrypted data).
     *  - SNI is set explicitly; TLS 1.2/1.3 only.
     *  - NLST first (simplest), then MLSD, then LIST.
     *  - Downloads are read fully and the 226 reply consumed, so price +
     *    promo can share one session instead of two logins.
     * Stage + attempt are tracked so diagnostics name the exact failure.
     */
    static final class Ftp {
        private Socket control;
        private java.net.InetAddress controlAddr;
        private BufferedReader in;
        private OutputStream out;
        private javax.net.ssl.SSLContext sslContext;
        private boolean tls;
        String stage = "connect";
        String attempt = "";

        void connect(String user, String pass, String prot) throws Exception {
            stage = "resolve";
            controlAddr = resolveIpv4(CERBERUS_FTP_HOST);
            control = new Socket();
            stage = "connect";
            control.connect(new java.net.InetSocketAddress(controlAddr, 21), 8000);
            control.setSoTimeout(15000);
            control.setTcpNoDelay(true);
            out = control.getOutputStream();
            // Plaintext phase read byte-wise, unbuffered: a BufferedReader
            // could buffer bytes past the AUTH reply that are then lost
            // when the SSLSocket layers over the raw socket.
            java.io.InputStream rawIn = control.getInputStream();
            stage = "greet";
            int greet = readReplyRaw(rawIn);
            if (greet >= 400) throw new FeedException("שרת ה־FTP דחה את החיבור (שלב greet, קוד " + greet + ")");
            stage = "AUTH TLS";
            out.write("AUTH TLS\r\n".getBytes("UTF-8"));
            out.flush();
            int auth = readReplyRaw(rawIn);
            if (auth == 234) {
                sslContext = javax.net.ssl.SSLContext.getInstance("TLS");
                sslContext.init(null, null, null);
                javax.net.ssl.SSLSocket sock = (javax.net.ssl.SSLSocket)
                        sslContext.getSocketFactory().createSocket(
                                control, CERBERUS_FTP_HOST, 21, true);
                applyTlsParams(sock);
                sock.setSoTimeout(15000);
                stage = "TLS handshake";
                sock.startHandshake();
                control = sock;
                tls = true;
                in = new BufferedReader(new InputStreamReader(control.getInputStream(), "UTF-8"));
                out = control.getOutputStream();
            } else if (auth >= 400) {
                throw new FeedException("השרת דחה AUTH TLS (קוד " + auth + ")");
            }
            stage = "USER";
            int userCode = command("USER " + user);
            if (userCode == 331 || userCode == 332) {
                stage = "PASS";
                int code = command("PASS " + (pass == null ? "" : pass));
                if (code >= 400) throw new FeedException("ההתחברות לשרת ה־FTPS נדחתה (שלב PASS, קוד " + code + ", משתמש " + user + ")");
            } else if (userCode >= 400) {
                throw new FeedException("ההתחברות לשרת ה־FTPS נדחתה (שלב USER, קוד " + userCode + ", משתמש " + user + ")");
            }
            // Exact scraper behaviour: NO PBSZ/PROT/OPTS at all — clear
            // data channel by omission is the server default. Only the
            // later ladder rungs negotiate PROT explicitly.
            if (tls && !"N".equals(prot)) {
                stage = "PBSZ";
                command("PBSZ 0");
                stage = "PROT " + prot;
                int pc = command("PROT " + prot);
                if (pc >= 400) throw new FeedException("השרת דחה PROT " + prot + " (קוד " + pc + ")");
            }
            stage = "login-ok";
        }

        private static java.net.InetAddress resolveIpv4(String host) throws Exception {
            java.net.InetAddress[] all = java.net.InetAddress.getAllByName(host);
            for (java.net.InetAddress a : all) {
                if (a instanceof java.net.Inet4Address) return a;
            }
            return all[0];
        }

        private void applyTlsParams(javax.net.ssl.SSLSocket sock) {
            try {
                javax.net.ssl.SSLParameters params = sock.getSSLParameters();
                params.setServerNames(java.util.Collections.singletonList(
                        new javax.net.ssl.SNIHostName(CERBERUS_FTP_HOST)));
                sock.setSSLParameters(params);
            } catch (Exception ignored) {}
            try { sock.setEnabledProtocols(new String[]{"TLSv1.2", "TLSv1.3"}); }
            catch (Exception ignored) {}
        }

        private int readReplyRaw(java.io.InputStream raw) throws Exception {
            String line = readLineRaw(raw);
            if (line == null) throw new IOException("FTP closed");
            int code = line.length() >= 3 ? parseIntSafe(line.substring(0, 3)) : 0;
            if (line.length() > 3 && line.charAt(3) == '-') {
                String end = line.substring(0, 3) + " ";
                while ((line = readLineRaw(raw)) != null) {
                    if (line.startsWith(end)) break;
                }
            }
            return code;
        }

        private static String readLineRaw(java.io.InputStream raw) throws Exception {
            StringBuilder sb = new StringBuilder();
            int b;
            boolean any = false;
            while ((b = raw.read()) != -1) {
                any = true;
                if (b == '\n') break;
                if (b != '\r') sb.append((char) b);
                if (sb.length() > 4096) break;
            }
            return any ? sb.toString() : null;
        }

        private int readReply() throws Exception {
            String line = in.readLine();
            if (line == null) throw new IOException("FTP closed");
            int code = line.length() >= 3 ? parseIntSafe(line.substring(0, 3)) : 0;
            if (line.length() > 3 && line.charAt(3) == '-') {
                String end = line.substring(0, 3) + " ";
                while ((line = in.readLine()) != null) {
                    if (line.startsWith(end)) break;
                }
            }
            return code;
        }

        private int command(String cmd) throws Exception {
            out.write((cmd + "\r\n").getBytes("UTF-8"));
            out.flush();
            return readReply();
        }

        /** Open a passive data socket. mode = "PASV" (trust advertised IP,
         *  like the scraper), "PASV-CTL" (control IP), or "EPSV". */
        private Socket passive(String mode, String prot) throws Exception {
            stage = mode;
            java.net.InetAddress addr;
            int port;
            if (mode.startsWith("EPSV")) {
                out.write("EPSV\r\n".getBytes("UTF-8"));
                out.flush();
                String line = in.readLine();
                if (line == null) throw new IOException("FTP closed (שלב EPSV)");
                Matcher em = Pattern.compile("\\(\\|\\|\\|(\\d+)\\|\\)").matcher(line);
                if (!em.find()) throw new FeedException("EPSV נדחה: " + truncate(line, 120));
                addr = controlAddr; // same IP as control, like ftplib
                port = Integer.parseInt(em.group(1));
            } else {
                out.write("PASV\r\n".getBytes("UTF-8"));
                out.flush();
                String line = in.readLine();
                if (line == null) throw new IOException("FTP closed (שלב PASV)");
                Matcher m = Pattern.compile("\\((\\d+),(\\d+),(\\d+),(\\d+),(\\d+),(\\d+)\\)").matcher(line);
                if (!m.find()) throw new FeedException("PASV נדחה: " + truncate(line, 120));
                // Scraper: trust_server_pasv_ipv4_address=True — connect to
                // the advertised IP (may be a different data node).
                addr = "PASV-CTL".equals(mode) ? controlAddr
                        : java.net.InetAddress.getByName(
                        m.group(1) + "." + m.group(2) + "." + m.group(3) + "." + m.group(4));
                port = Integer.parseInt(m.group(5)) * 256 + Integer.parseInt(m.group(6));
            }
            stage = mode + "-connect";
            Socket data = new Socket();
            data.connect(new java.net.InetSocketAddress(addr, port), 10000);
            data.setSoTimeout(30000);
            data.setTcpNoDelay(true);
            if (tls && "P".equals(prot)) {
                stage = "PROT P handshake";
                javax.net.ssl.SSLSocket sock = (javax.net.ssl.SSLSocket)
                        sslContext.getSocketFactory().createSocket(
                                data, CERBERUS_FTP_HOST, port, true);
                applyTlsParams(sock);
                sock.setSoTimeout(30000);
                sock.startHandshake();
                return sock;
            }
            return data;
        }

        /** Run one transfer command and read the whole data channel. */
        private byte[] transfer(String cmd, String mode, String prot) throws Exception {
            stage = cmd.split(" ")[0];
            Socket data = passive(mode, prot);
            stage = cmd.split(" ")[0] + "-data";
            out.write((cmd + "\r\n").getBytes("UTF-8"));
            out.flush();
            int prelim = readReply(); // 150/125 before data, or an error
            if (prelim >= 400) {
                try { data.close(); } catch (Exception ignored) {}
                throw new FeedException(cmd.split(" ")[0] + " נדחה (קוד " + prelim + ")");
            }
            ByteArrayOutputStream buf = new ByteArrayOutputStream();
            try (InputStream din = data.getInputStream()) {
                byte[] chunk = new byte[65536];
                int n;
                while ((n = din.read(chunk)) > 0) buf.write(chunk, 0, n);
            }
            try { data.close(); } catch (Exception ignored) {}
            stage = cmd.split(" ")[0] + "-226";
            readReply(); // 226 transfer complete
            return buf.toByteArray();
        }

        List<String> list(String folder, String mode, String prot) throws Exception {
            stage = "CWD";
            String dir = (folder == null || folder.isEmpty()) ? "/" : folder;
            int cwd = command("CWD " + dir);
            if (cwd >= 400 && !"/".equals(dir)) {
                cwd = command("CWD /");
            }
            if (cwd >= 400) throw new FeedException("תיקיית ה־FTP לא נמצאה (קוד " + cwd + ")");
            command("TYPE A"); // listing under TYPE A, like the scraper
            Exception last = null;
            for (String cmd : new String[]{"MLSD", "NLST", "LIST"}) {
                try {
                    byte[] raw = transfer(cmd, mode, prot);
                    List<String> names = new ArrayList<>();
                    Matcher m = FILE_NAME_ANYWHERE.matcher(new String(raw, "UTF-8"));
                    while (m.find()) names.add(m.group(0));
                    if (!names.isEmpty()) return names;
                    last = new FeedException(cmd + " החזיר רשימה ריקה");
                } catch (FeedException e) {
                    // Command rejected/empty: session is still in sync, try next.
                    last = e;
                }
            }
            throw last != null ? last : new FeedException("רשימת קבצים ריקה");
        }

        byte[] downloadBytes(String path, String mode, String prot) throws Exception {
            String clean = path.replaceAll("^/+", "");
            int slash = clean.lastIndexOf('/');
            stage = "CWD";
            if (slash > 0) {
                int cwd = command("CWD /" + clean.substring(0, slash));
                if (cwd >= 400) throw new FeedException("תיקיית ה־FTP לא נמצאה (קוד " + cwd + ")");
                clean = clean.substring(slash + 1);
            } else {
                command("CWD /");
            }
            command("TYPE I");
            byte[] raw = transfer("RETR " + clean, mode, prot);
            if (raw.length == 0) throw new FeedException("הקובץ חזר ריק מהשרת");
            return raw;
        }

        void closeQuietly() {
            try { if (control != null) control.close(); } catch (Exception ignored) {}
        }

        private static int parseIntSafe(String s) {
            try { return Integer.parseInt(s.trim()); } catch (Exception e) { return 0; }
        }
    }

    /** Attempt ladder: PASV/PROT C, EPSV/PROT C, PASV/PROT P, EPSV/PROT P.
     *  Auth-stage failures abort the ladder (retrying won't fix credentials);
     *  data-stage failures move to the next rung on a fresh session. */
    private static final String[][] FTP_ATTEMPTS = {
            {"PASV", "N"}, {"PASV-CTL", "N"}, {"EPSV", "N"}, {"PASV", "C"}};

    private static boolean isAuthStage(String stage) {
        return stage != null && (stage.startsWith("AUTH") || stage.startsWith("USER")
                || stage.startsWith("PASS") || stage.startsWith("greet")
                || stage.startsWith("TLS handshake"));
    }

    private static JSONArray listCerberusFtp(String username) throws Exception {
        String[] cred = cerberusParts(username);
        if (cred[0].isEmpty()) throw new FeedException("חסר שם משתמש לרשת הזו.");
        StringBuilder errors = new StringBuilder();
        for (String[] att : FTP_ATTEMPTS) {
            Ftp ftp = new Ftp();
            ftp.attempt = att[0] + ("N".equals(att[1]) ? "/ללא PROT" : "/PROT " + att[1]);
            try {
                ftp.connect(cred[0], cred[1], att[1]);
                List<String> names = ftp.list(cred[2], att[0], att[1]);
                JSONArray out = new JSONArray();
                Set<String> seen = new LinkedHashSet<>();
                String prefix = (cred[2] == null || "/".equals(cred[2]))
                        ? "" : cred[2].replaceAll("^/+|/+$", "") + "/";
                for (String name : names) {
                    if (!seen.add(name)) continue;
                    JSONObject fo = fileObject(name, "ftp:///" + prefix + name);
                    if (fo != null) out.put(fo);
                }
                if (out.length() > 0) return out;
                if (errors.length() > 0) errors.append(" · ");
                errors.append(ftp.attempt).append(": רשימה ריקה");
            } catch (Exception e) {
                if (errors.length() > 0) errors.append(" · ");
                errors.append(ftp.attempt).append(" שלב ").append(ftp.stage)
                        .append(": ").append(hebrewError(e));
                // Server closed before greeting (21.12 device diag +
                // independent ECONNREFUSED same morning): more rungs only
                // hammer a refusing server. Stop after the first.
                if (isAuthStage(ftp.stage) || "greet".equals(ftp.stage)
                        || "connect".equals(ftp.stage)) break;
            } finally {
                ftp.closeQuietly();
            }
        }
        throw new FeedException("FTPS נכשל (" + errors + ")");
    }

    private static InputStream ftpDownload(String username, String path) throws Exception {
        String[] cred = cerberusParts(username);
        StringBuilder errors = new StringBuilder();
        for (String[] att : FTP_ATTEMPTS) {
            Ftp ftp = new Ftp();
            ftp.attempt = att[0] + ("N".equals(att[1]) ? "/ללא PROT" : "/PROT " + att[1]);
            try {
                ftp.connect(cred[0], cred[1], att[1]);
                byte[] raw = ftp.downloadBytes(path, att[0], att[1]);
                return new java.io.ByteArrayInputStream(raw);
            } catch (Exception e) {
                if (errors.length() > 0) errors.append(" · ");
                errors.append(ftp.attempt).append(" שלב ").append(ftp.stage)
                        .append(": ").append(hebrewError(e));
                if (isAuthStage(ftp.stage)) break;
            } finally {
                ftp.closeQuietly();
            }
        }
        throw new FeedException("הורדת FTPS נכשלה בכל הניסיונות (" + errors + ")");
    }

    // ------------------------------------------------------------------ bina
    // {prefix}.binaprojects.com — POST /MainIO_Hok.aspx listing, /Download/<name>
    private static JSONArray listBina(String prefix) throws Exception {
        if (prefix == null || prefix.trim().isEmpty()) throw new FeedException("חסר מזהה רשת.");
        String base = "https://" + prefix.trim() + ".binaprojects.com";
        Session session = new Session();
        JSONArray out = new JSONArray();
        Set<String> seen = new LinkedHashSet<>();
        // 1=stores, 4=PriceFull, 5=PromoFull (current day, capped 1000 each)
        for (String type : new String[]{"1", "4", "5"}) {
            Map<String, String> form = new LinkedHashMap<>();
            form.put("WStore", ""); form.put("WDate", ""); form.put("WFileType", type);
            String json = session.postText(base + "/MainIO_Hok.aspx", form);
            Matcher m = Pattern.compile("\"FileNm\"\\s*:\\s*\"([^\"]+)\"").matcher(json);
            while (m.find()) {
                String name = m.group(1).trim();
                if (!seen.add(name)) continue;
                JSONObject fo = fileObject(name, base + "/Download/" + name);
                if (fo != null) out.put(fo);
            }
        }
        if (out.length() == 0) throw new FeedException("לא נמצאו קבצי מחירים בשרת הרשת כרגע.");
        return out;
    }

    // ------------------------------------------------------------------ laib
    // laibcatalog.co.il — GET /webapi/api/getfiles?edi=<chainId>, /webapi/<chainId>/<name>
    // username encoding: "edi" or "edi|spaSlug" (victory / mshuk / hcohen)
    private static JSONArray listLaib(String username) throws Exception {
        String[] parts = (username == null ? "" : username).split("\\|", -1);
        String chainId = parts[0].trim();
        String slug = parts.length > 1 ? parts[1].trim() : "";
        if (chainId.isEmpty()) throw new FeedException("חסר מזהה רשת.");
        String base = "https://laibcatalog.co.il";
        Session session = new Session();
        // Warm up the SPA first so cookies/Referer look like the real page.
        if (!slug.isEmpty()) {
            try { session.getText(base + "/" + slug + "/index.html"); } catch (Exception ignored) {}
        }
        try { session.getText(base + "/webapi/api/getbranches?edi="
                + URLEncoder.encode(chainId, "UTF-8")); } catch (Exception ignored) {}
        String enc = URLEncoder.encode(chainId, "UTF-8");
        String[] urls = {
            base + "/webapi/api/getfiles?edi=" + enc,
            base + "/webapi/api/getfiles?edi=" + enc + "&branch=",
            base + "/webapi/api/getfiles?edi=" + enc + "&branch=0",
            base + "/webapi/api/getfiles?edi=" + enc + "&type=",
        };
        Exception last = null;
        for (String url : urls) {
            try {
                String json = session.getText(url);
                JSONArray out = new JSONArray();
                Set<String> seen = new LinkedHashSet<>();
                Matcher m = FILE_NAME_ANYWHERE.matcher(json);
                while (m.find()) {
                    String name = m.group(0).trim();
                    if (!seen.add(name)) continue;
                    JSONObject fo = fileObject(name, base + "/webapi/" + chainId + "/" + name);
                    if (fo != null) out.put(fo);
                }
                if (out.length() > 0) return out;
                last = new FeedException("לא נמצאו קבצי מחירים בשרת הרשת כרגע.");
            } catch (Exception e) {
                last = e;
            }
        }
        throw last != null ? last : new FeedException("לא נמצאו קבצי מחירים בשרת הרשת כרגע.");
    }

    // ------------------------------------------------------------- hazihinam
    private static JSONArray listHaziHinam() throws Exception {
        Session session = new Session();
        JSONArray out = new JSONArray();
        Set<String> seen = new LinkedHashSet<>();
        // t: 3=stores, 1=price (incl. PriceFull), 2=promo
        String[][] plan = {{"3", "3"}, {"1", "30"}, {"2", "20"}}; // all branches
        Exception lastErr = null;
        for (String[] step : plan) {
            String t = step[0];
            int maxPage = Integer.parseInt(step[1]);
            for (int page = 1; page <= maxPage; page++) {
                String html;
                try {
                    html = session.getText("https://shop.hazi-hinam.co.il/Prices?t=" + t + "&p=" + page);
                } catch (Exception e) { lastErr = e; break; }
                int added = 0;
                Matcher m = Pattern.compile("href=\"(https://[^\"]+?\\.(?:gz|xml)[^\"]*)\"",
                        Pattern.CASE_INSENSITIVE).matcher(html);
                while (m.find()) {
                    String url = m.group(1).replace("&amp;", "&");
                    String name = fileNameFromUrl(url);
                    if (!seen.add(name)) continue;
                    JSONObject fo = fileObject(name, url);
                    if (fo != null) { out.put(fo); added++; }
                }
                if (added == 0) break;
            }
        }
        if (out.length() == 0) {
            throw new FeedException("לא נמצאו קבצי מחירים באתר חצי חינם"
                    + (lastErr != null ? " (" + hebrewError(lastErr) + ")" : ""));
        }
        return out;
    }

    // ------------------------------------------------------------ superpharm
    private static JSONArray listSuperPharm() throws Exception {
        Session session = new Session();
        String base = "https://prices.super-pharm.co.il";
        String httpBase = "http://prices.super-pharm.co.il";
        JSONArray out = new JSONArray();
        Set<String> seen = new LinkedHashSet<>();
        for (String cat : new String[]{"Stores", "PriceFull", "PromoFull"}) {
            for (int page = 1; page <= 40; page++) { // all branches; breaks when a page adds nothing
                String html;
                try {
                    html = session.getText(base + "/?Category-equals=" + cat + "&page=" + page);
                } catch (Exception e) {
                    html = session.getText(httpBase + "/?Category-equals=" + cat + "&page=" + page);
                }
                int added = 0;
                Matcher m = Pattern.compile("href=\"(/Download/[^\"]+)\"",
                        Pattern.CASE_INSENSITIVE).matcher(html);
                while (m.find()) {
                    String path = m.group(1).replace("&amp;", "&");
                    String name = fileNameFromUrl(path);
                    if (!seen.add(name)) continue;
                    JSONObject fo = fileObject(name, base + path);
                    if (fo != null) { out.put(fo); added++; }
                }
                if (added == 0) break;
            }
        }
        if (out.length() == 0) throw new FeedException("לא נמצאו קבצי מחירים באתר סופר פארם כרגע.");
        return out;
    }

    // ------------------------------------------------------------------ wolt
    private static JSONArray listWolt() throws Exception {
        Session session = new Session();
        String base = "https://wm-gateway.wolt.com/isr-prices/public/v1";
        JSONArray out = new JSONArray();
        Set<String> seen = new LinkedHashSet<>();
        // Dated listing pages (yyyy-MM-dd.html), today back 3 days, as the
        // documented scraper does; index.html alone returned 403 on device.
        java.text.SimpleDateFormat df = new java.text.SimpleDateFormat("yyyy-MM-dd", Locale.US);
        String lastErr = "";
        for (int back = 0; back <= 3 && out.length() == 0; back++) {
            String day = df.format(new Date(System.currentTimeMillis() - back * 86400000L));
            try {
                String html = session.getText(base + "/" + day + ".html");
                Matcher m = FILE_NAME_ANYWHERE.matcher(html);
                while (m.find()) {
                    String name = m.group(0);
                    if (!seen.add(name)) continue;
                    JSONObject fo = fileObject(name, base + "/" + name);
                    if (fo != null) out.put(fo);
                }
            } catch (Exception e) { lastErr = hebrewError(e); }
        }
        if (out.length() == 0) {
            try {
                String html = session.getText(base + "/index.html");
                Matcher m = FILE_NAME_ANYWHERE.matcher(html);
                while (m.find()) {
                    String name = m.group(0);
                    if (!seen.add(name)) continue;
                    JSONObject fo = fileObject(name, base + "/" + name);
                    if (fo != null) out.put(fo);
                }
            } catch (Exception e) { lastErr = hebrewError(e); }
        }
        if (out.length() == 0) throw new FeedException(
                "וולט חוסמת גישה ישירה כרגע (403)" + (lastErr.isEmpty() ? "" : " — " + lastErr));
        return out;
    }

    // ------------------------------------------------------------- nativ
    // נתיב החסד publishes at app.netiv-hesed.com/?Date=yyyy-MM-dd (gov.il
    // listing); rows link to the price files. "יש" is a Shufersal subchain
    // and arrives inside the Shufersal files, not a separate feed.
    private static JSONArray listNativ() throws Exception {
        Session session = new Session();
        String base = "https://app.netiv-hesed.com/";
        JSONArray out = new JSONArray();
        Set<String> seen = new LinkedHashSet<>();
        java.text.SimpleDateFormat df = new java.text.SimpleDateFormat("yyyy-MM-dd", Locale.US);
        String lastErr = "";
        String[] dateUrls = new String[7];
        for (int back = 0; back <= 2; back++) {
            String day = df.format(new Date(System.currentTimeMillis() - back * 86400000L));
            dateUrls[back] = base + "?Date=" + day;
        }
        dateUrls[3] = base;
        dateUrls[4] = base + "?date=" + df.format(new Date());
        dateUrls[5] = base + "?Date=" + new java.text.SimpleDateFormat("dd/MM/yyyy", Locale.US).format(new Date());
        dateUrls[6] = base + "?Date=" + new java.text.SimpleDateFormat("dd-MM-yyyy", Locale.US).format(new Date());
        for (String pageUrl : dateUrls) {
            if (out.length() > 0) break;
            try {
                String html = session.getText(pageUrl);
                if (html != null && (html.contains("Attention Required")
                        || html.contains("cf-error") || html.contains("Just a moment"))) {
                    lastErr = "האתר חוסם גישה אוטומטית (Cloudflare)";
                    continue;
                }
                // href with either quote, .gz/.xml/.zip, or a price-file
                // name anywhere in the link (download endpoints often
                // hide the extension).
                Matcher m = Pattern.compile(
                        "(?:href|data-url|action)\\s*=\\s*[\"'\"]([^\"'\"]+)[\"'\"]",
                        Pattern.CASE_INSENSITIVE).matcher(html == null ? "" : html);
                while (m.find()) {
                    String href = m.group(1).replace("&amp;", "&");
                    String low = href.toLowerCase(Locale.US);
                    if (!(low.contains(".gz") || low.contains(".xml") || low.contains(".zip")
                            || low.contains("pricefull") || low.contains("promofull")
                            || low.contains("stores"))) continue;
                    String name = fileNameFromUrl(href);
                    if (!seen.add(name)) continue;
                    String url = href.startsWith("http") ? href
                            : new URL(new URL(base), href).toString();
                    JSONObject fo = fileObject(name, url);
                    if (fo != null) out.put(fo);
                }
            } catch (Exception e) { lastErr = hebrewError(e); }
        }
        if (out.length() == 0) throw new FeedException(
                "לא נמצאו קבצי מחירים באתר נתיב החסד כרגע"
                        + (lastErr.isEmpty() ? "" : " (" + lastErr + ")"));
        return out;
    }

    private static String extractCsrf(String html) {
        if (html == null) return null;
        String[] patterns = {
            "<meta[^>]*name=[\"']csrftoken[\"'][^>]*content=[\"']([^\"']+)[\"']",
            "<meta[^>]*content=[\"']([^\"']+)[\"'][^>]*name=[\"']csrftoken[\"']",
            "name=[\"']csrftoken[\"'][^>]*value=[\"']([^\"']+)[\"']",
            "value=[\"']([^\"']+)[\"'][^>]*name=[\"']csrftoken[\"']",
            "csrftoken[\"']?\\s*[:=]\\s*[\"']([A-Za-z0-9\\-_]+)[\"']"
        };
        for (String p : patterns) {
            Matcher m = Pattern.compile(p, Pattern.CASE_INSENSITIVE).matcher(html);
            if (m.find()) return m.group(1);
        }
        return null;
    }

    // ----------------------------------------------------------------- HTTP

    /** Minimal HTTP session: manual cookie jar + manual redirect following. */
    static final class Session {
        private final Map<String, String> cookies = new LinkedHashMap<>();
        String csrf = null; // Cerberus rotated csrftoken, when logged in

        String getText(String url) throws Exception {
            return readText(open("GET", url, null));
        }

        String postText(String url, Map<String, String> form) throws Exception {
            return readText(open("POST", url, form));
        }

        /** Open a (redirect-followed) response stream; caller closes it. */
        InputStream openStream(String url) throws Exception {
            HttpURLConnection conn = open("GET", url, null);
            return conn.getInputStream();
        }

        private String readText(HttpURLConnection conn) throws Exception {
            try (InputStream in = conn.getInputStream()) {
                ByteArrayOutputStream buf = new ByteArrayOutputStream();
                byte[] chunk = new byte[16384];
                int n;
                while ((n = in.read(chunk)) > 0) buf.write(chunk, 0, n);
                String charset = charsetOf(conn.getContentType());
                return new String(buf.toByteArray(), charset);
            } finally {
                conn.disconnect();
            }
        }

        private String charsetOf(String contentType) {
            if (contentType != null) {
                Matcher m = Pattern.compile("charset=([A-Za-z0-9\\-_]+)",
                        Pattern.CASE_INSENSITIVE).matcher(contentType);
                if (m.find()) return m.group(1);
            }
            return "UTF-8";
        }

        private HttpURLConnection open(String method, String url,
                                       Map<String, String> form) throws Exception {
            String currentUrl = url;
            String currentMethod = method;
            Map<String, String> currentForm = form;
            for (int hop = 0; hop <= 5; hop++) {
                HttpURLConnection conn = (HttpURLConnection) new URL(currentUrl).openConnection();
                conn.setInstanceFollowRedirects(false);
                conn.setConnectTimeout(CONNECT_TIMEOUT_MS);
                conn.setReadTimeout(READ_TIMEOUT_MS);
                conn.setRequestMethod(currentMethod);
                conn.setRequestProperty("User-Agent", UA);
                conn.setRequestProperty("Accept", "*/*");
                conn.setRequestProperty("Accept-Language", "he-IL,he;q=0.9");
                // Several chain portals (Cerberus especially) hang or return an
                // empty listing without a same-site Referer on POSTs.
                try {
                    URL u = new URL(currentUrl);
                    String origin = u.getProtocol() + "://" + u.getHost();
                    conn.setRequestProperty("Referer", origin + "/");
                    conn.setRequestProperty("Origin", origin);
                } catch (Exception ignored) {}
                if ("POST".equals(currentMethod)) {
                    conn.setRequestProperty("X-Requested-With", "XMLHttpRequest");
                }
                if (!cookies.isEmpty()) {
                    StringBuilder sb = new StringBuilder();
                    for (Map.Entry<String, String> e : cookies.entrySet()) {
                        if (sb.length() > 0) sb.append("; ");
                        sb.append(e.getKey()).append('=').append(e.getValue());
                    }
                    conn.setRequestProperty("Cookie", sb.toString());
                }
                if (currentForm != null) {
                    StringBuilder body = new StringBuilder();
                    for (Map.Entry<String, String> e : currentForm.entrySet()) {
                        if (body.length() > 0) body.append('&');
                        body.append(URLEncoder.encode(e.getKey(), "UTF-8"))
                            .append('=')
                            .append(URLEncoder.encode(e.getValue(), "UTF-8"));
                    }
                    byte[] bytes = body.toString().getBytes(StandardCharsets.UTF_8);
                    conn.setDoOutput(true);
                    conn.setRequestProperty("Content-Type",
                            "application/x-www-form-urlencoded; charset=UTF-8");
                    conn.setRequestProperty("Content-Length", String.valueOf(bytes.length));
                    try (OutputStream out = conn.getOutputStream()) {
                        out.write(bytes);
                    }
                }
                int status = conn.getResponseCode();
                captureCookies(conn);
                if (status == 301 || status == 302 || status == 303
                        || status == 307 || status == 308) {
                    String location = conn.getHeaderField("Location");
                    conn.disconnect();
                    if (location == null || hop == 5) {
                        throw new IOException("HTTP " + status + " without location");
                    }
                    currentUrl = new URL(new URL(currentUrl), location).toString();
                    if (status != 307 && status != 308) {
                        currentMethod = "GET";
                        currentForm = null;
                    }
                    continue;
                }
                if (status < 200 || status >= 300) {
                    conn.disconnect();
                    throw new IOException("HTTP " + status);
                }
                return conn;
            }
            throw new IOException("too many redirects");
        }

        private void captureCookies(HttpURLConnection conn) {
            List<String> setCookies = conn.getHeaderFields().get("Set-Cookie");
            if (setCookies == null) return;
            for (String sc : setCookies) {
                if (sc == null) continue;
                String pair = sc.split(";", 2)[0].trim();
                int eq = pair.indexOf('=');
                if (eq > 0) cookies.put(pair.substring(0, eq).trim(), pair.substring(eq + 1).trim());
            }
        }
    }

    /** Download a feed file and transparently unwrap gzip/zip by magic bytes. */
    private static InputStream openFeedStream(Session session, String username, String url) throws Exception {
        InputStream raw = url != null && url.startsWith("ftp://")
                ? ftpDownload(username, url.substring("ftp://".length()))
                : session.openStream(url);
        PushbackInputStream pb = new PushbackInputStream(raw, 2);
        int b1 = pb.read();
        int b2 = pb.read();
        if (b2 != -1) pb.unread(b2);
        if (b1 != -1) pb.unread(b1);
        if (b1 == 0x1f && b2 == 0x8b) {
            return new GZIPInputStream(pb, 65536);
        }
        if (b1 == 'P' && b2 == 'K') {
            ZipInputStream zip = new ZipInputStream(pb);
            ZipEntry entry;
            while ((entry = zip.getNextEntry()) != null) {
                if (!entry.isDirectory()) return zip;
            }
            throw new FeedException("קובץ המחירים שהתקבל ריק. נסה שוב מאוחר יותר.");
        }
        return pb;
    }

    // ----------------------------------------------------------- XML parsing

    private static XmlPullParser newParser(InputStream in) throws Exception {
        XmlPullParserFactory factory = XmlPullParserFactory.newInstance();
        factory.setNamespaceAware(false);
        XmlPullParser parser = factory.newPullParser();
        parser.setInput(in, null); // encoding from the XML declaration
        return parser;
    }

    /** items: [[code, name, manuf, qty, unit, price, unitPrice, weighted], ...] */
    static JSONArray parseItems(InputStream in) throws Exception {
        JSONArray items = new JSONArray();
        try (InputStream stream = in) {
            XmlPullParser p = newParser(stream);
            int event = p.getEventType();
            while (event != XmlPullParser.END_DOCUMENT) {
                if (event == XmlPullParser.START_TAG && "Item".equalsIgnoreCase(p.getName())) {
                    Map<String, String> f = readFields(p, "Item");
                    JSONArray row = new JSONArray();
                    row.put(trim(f.get("ItemCode")));
                    row.put(trim(f.get("ItemName")));
                    row.put(trim(f.get("ManufactureName")));
                    // Quantity is the pack amount (e.g. 500), UnitOfMeasure its unit (גרם).
                    String qty = f.containsKey("Quantity") ? f.get("Quantity") : f.get("UnitQty");
                    row.put(numOrText(qty));
                    row.put(trim(f.get("UnitOfMeasure")));
                    row.put(num(f.get("ItemPrice")));
                    row.put(num(f.get("UnitOfMeasurePrice")));
                    row.put(isTrue(f.get("bIsWeighted")) ? 1 : 0);
                    items.put(row);
                    event = p.getEventType();
                    continue;
                }
                event = p.next();
            }
        }
        return items;
    }

    /**
     * promos: [{id, desc, start, end, minItems, club, coupon, restrictions, remarks,
     *           minPurchaseAmount, discountType,
     *           items: [[code, minQty, discountRate, discountedPrice, maxQty], ...]}]
     */
    static JSONArray parsePromos(InputStream in) throws Exception {
        JSONArray promos = new JSONArray();
        try (InputStream stream = in) {
            XmlPullParser p = newParser(stream);
            int event = p.getEventType();
            while (event != XmlPullParser.END_DOCUMENT) {
                if (event == XmlPullParser.START_TAG
                        && "Promotion".equalsIgnoreCase(p.getName())) {
                    promos.put(readPromotion(p));
                    event = p.getEventType();
                    continue;
                }
                event = p.next();
            }
        }
        return promos;
    }

    private static JSONObject readPromotion(XmlPullParser p) throws Exception {
        Map<String, String> f = new HashMap<>();
        JSONArray items = new JSONArray();
        String minPurchaseAmount = "";
        String discountType = "";
        int event = p.next();
        while (event != XmlPullParser.END_DOCUMENT) {
            if (event == XmlPullParser.END_TAG && "Promotion".equalsIgnoreCase(p.getName())) {
                break;
            }
            if (event == XmlPullParser.START_TAG) {
                String tag = p.getName();
                if ("PromotionItem".equalsIgnoreCase(tag)) {
                    Map<String, String> it = readFields(p, "PromotionItem");
                    JSONArray row = new JSONArray();
                    row.put(trim(it.get("ItemCode")));
                    row.put(num(it.get("MinQty")));
                    row.put(num(it.get("DiscountRate")));
                    row.put(num(it.get("DiscountedPrice")));
                    row.put(num(it.get("MaxQty")));
                    items.put(row);
                    event = p.getEventType();
                    continue;
                }
                if (isLeafPromoField(tag)) {
                    f.put(tag, safeNextText(p));
                    event = p.getEventType();
                    continue;
                }
                if ("MinPurchaseAmount".equalsIgnoreCase(tag) && minPurchaseAmount.isEmpty()) {
                    minPurchaseAmount = safeNextText(p);
                    event = p.getEventType();
                    continue;
                }
                if ("DiscountType".equalsIgnoreCase(tag) && discountType.isEmpty()) {
                    discountType = safeNextText(p);
                    event = p.getEventType();
                    continue;
                }
            }
            event = p.next();
        }
        JSONObject o = new JSONObject();
        o.put("id", trim(firstNonEmpty(f.get("PromotionID"), f.get("PromotionId"))));
        o.put("desc", trim(f.get("PromotionDescription")));
        o.put("start", trim(f.get("PromotionStartDateTime")));
        o.put("end", trim(f.get("PromotionEndDateTime")));
        o.put("minItems", num(f.get("MinNoOfItemOffered")));
        o.put("club", trim(f.get("ClubID")));
        o.put("coupon", isTrue(f.get("AdditionalIsCoupon")) ? 1 : 0);
        o.put("restrictions", trim(f.get("AdditionalRestrictions")));
        o.put("remarks", trim(f.get("Remarks")));
        o.put("minPurchaseAmount", num(minPurchaseAmount));
        o.put("discountType", trim(discountType));
        o.put("items", items);
        return o;
    }

    private static boolean isLeafPromoField(String tag) {
        return "PromotionID".equalsIgnoreCase(tag)
                || "PromotionDescription".equalsIgnoreCase(tag)
                || "PromotionStartDateTime".equalsIgnoreCase(tag)
                || "PromotionEndDateTime".equalsIgnoreCase(tag)
                || "MinNoOfItemOffered".equalsIgnoreCase(tag)
                || "ClubID".equalsIgnoreCase(tag)
                || "AdditionalIsCoupon".equalsIgnoreCase(tag)
                || "AdditionalRestrictions".equalsIgnoreCase(tag)
                || "Remarks".equalsIgnoreCase(tag);
    }

    /** stores: [[subchainId, subchainName, storeId, name, address, city], ...] */
    static JSONArray parseStores(InputStream in) throws Exception {
        JSONArray stores = new JSONArray();
        try (InputStream stream = in) {
            XmlPullParser p = newParser(stream);
            String subId = "", subName = "";
            int event = p.getEventType();
            while (event != XmlPullParser.END_DOCUMENT) {
                if (event == XmlPullParser.START_TAG) {
                    String tag = p.getName();
                    if ("SubChainID".equalsIgnoreCase(tag)) {
                        subId = safeNextText(p).trim();
                        event = p.getEventType();
                        continue;
                    }
                    if ("SubChainName".equalsIgnoreCase(tag)) {
                        subName = safeNextText(p).trim();
                        event = p.getEventType();
                        continue;
                    }
                    if ("Store".equalsIgnoreCase(tag)) {
                        Map<String, String> f = readFields(p, "Store");
                        JSONArray row = new JSONArray();
                        row.put(firstNonEmpty(trim(f.get("SubChainID")), subId));
                        row.put(firstNonEmpty(trim(f.get("SubChainName")), subName));
                        row.put(trim(f.get("StoreID")));
                        row.put(trim(f.get("StoreName")));
                        row.put(trim(f.get("Address")));
                        row.put(firstNonEmpty(trim(f.get("CityName")), trim(f.get("City"))));
                        row.put(num(firstNonEmpty(f.get("Latitude"), f.get("Lat"))));
                        row.put(num(firstNonEmpty(f.get("Longitude"), f.get("Lng"))));
                        row.put(trim(f.get("ZipCode"))); // index 8: area fallback for distance
                        stores.put(row);
                        event = p.getEventType();
                        continue;
                    }
                }
                event = p.next();
            }
        }
        return stores;
    }

    /**
     * Read the leaf fields of the element the parser is positioned on (START_TAG),
     * consuming through its END_TAG. Nested containers are descended into, so
     * fields at any depth inside are collected (last value wins).
     */
    private static Map<String, String> readFields(XmlPullParser p, String endTag) throws Exception {
        Map<String, String> fields = new HashMap<>();
        int depth = 1;
        int event = p.next();
        while (event != XmlPullParser.END_DOCUMENT && depth > 0) {
            if (event == XmlPullParser.START_TAG) {
                String tag = p.getName();
                // Peek: leaf tags hold text; containers hold more tags. nextText()
                // throws on nested tags, so try it and fall back to descending.
                try {
                    fields.put(tag, p.nextText());
                    event = p.getEventType(); // END_TAG of the leaf
                } catch (Exception nested) {
                    depth++;
                    event = p.getEventType();
                }
                if (event == XmlPullParser.END_DOCUMENT) break;
                event = p.next();
                continue;
            }
            if (event == XmlPullParser.END_TAG) {
                depth--;
                if (depth == 0) break;
            }
            event = p.next();
        }
        return fields;
    }

    private static String safeNextText(XmlPullParser p) {
        try {
            String t = p.nextText();
            return t == null ? "" : t;
        } catch (Exception e) {
            return "";
        }
    }

    // -------------------------------------------------------------- helpers

    private static String trim(String s) {
        return s == null ? "" : s.trim();
    }

    private static String firstNonEmpty(String a, String b) {
        return (a != null && !a.isEmpty()) ? a : (b == null ? "" : b);
    }

    private static boolean isTrue(String s) {
        if (s == null) return false;
        String t = s.trim();
        return t.equals("1") || t.equalsIgnoreCase("true");
    }

    /** Numeric value as double; 0 when missing/unparseable. */
    private static double num(String s) {
        if (s == null) return 0;
        try {
            return Double.parseDouble(s.trim().replace(",", ""));
        } catch (Exception e) {
            return 0;
        }
    }

    /** Number when parseable, otherwise the original text (qty can be textual). */
    private static Object numOrText(String s) {
        if (s == null) return 0;
        String t = s.trim();
        try {
            return Double.parseDouble(t.replace(",", ""));
        } catch (Exception e) {
            return t;
        }
    }
}
