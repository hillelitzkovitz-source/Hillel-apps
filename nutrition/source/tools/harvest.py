#!/usr/bin/env python3
# קצירת אינדקס מוצרים ישראלי מקבצי שקיפות המחירים הרשמיים + OFF ישראל + צמרת.
# פלט: tools/results/harvest-products.json + harvest-report.json
import gzip, io, json, os, re, sys, time, urllib.request, urllib.parse, http.cookiejar
import xml.etree.ElementTree as ET
from concurrent.futures import ThreadPoolExecutor

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
UA = "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36"
APP_UA = "TzunaChachama/1.6 (hillelitzkovitz@gmail.com)"
FILE_RE = re.compile(r"(PriceFull)\d[0-9A-Za-z\-]*\.(?:gz|xml)", re.I)

def opener():
    cj = http.cookiejar.CookieJar()
    return urllib.request.build_opener(urllib.request.HTTPCookieProcessor(cj))

def fetch(op, url, data=None, ua=UA, timeout=45, headers=None):
    h = {"User-Agent": ua}
    if headers: h.update(headers)
    req = urllib.request.Request(url, data=data, headers=h)
    with op.open(req, timeout=timeout) as r:
        return r.read()

def fetch_text(op, url, data=None, ua=UA, timeout=45):
    return fetch(op, url, data, ua, timeout).decode("utf-8", "replace")

# ---------- listing adapters: return [(filename,url)] PriceFull only ----------
def list_shufersal():
    op = opener(); out = {}
    for page in range(1, 41):
        url = "https://prices.shufersal.co.il/FileObject/UpdateCategory?catID=2&storeId=0" + (f"&page={page}" if page > 1 else "")
        html = fetch_text(op, url)
        added = 0
        for href in re.findall(r'href\s*=\s*["\']([^"\']+)["\']', html, re.I):
            href = href.replace("&amp;", "&")
            if ".gz" not in href.lower(): continue
            name = urllib.parse.unquote(href.split("?")[0].rsplit("/", 1)[-1])
            if name not in out and FILE_RE.match(name):
                out[name] = href; added += 1
        if added == 0: break
    return list(out.items())

def list_bina(prefix):
    op = opener(); base = f"https://{prefix}.binaprojects.com"; out = {}
    data = urllib.parse.urlencode({"WStore": "", "WDate": "", "WFileType": "4"}).encode()
    txt = fetch_text(op, base + "/MainIO_Hok.aspx", data)
    for name in re.findall(r'"FileNm"\s*:\s*"([^"]+)"', txt):
        name = name.strip()
        if FILE_RE.match(name): out[name] = base + "/Download/" + name
    return list(out.items())

def list_laib(chain_id, slug):
    op = opener(); base = "https://laibcatalog.co.il"
    try: fetch_text(op, f"{base}/{slug}/index.html")
    except Exception: pass
    try: fetch_text(op, f"{base}/webapi/api/getbranches?edi={chain_id}")
    except Exception: pass
    txt = fetch_text(op, f"{base}/webapi/api/getfiles?edi={chain_id}")
    out = {}
    for name in FILE_RE.findall(txt) and [m.group(0) for m in FILE_RE.finditer(txt)]:
        out[name] = f"{base}/webapi/{chain_id}/{name}"
    return list(out.items())

def list_carrefour():
    op = opener(); base = "https://prices.carrefour.co.il/"
    import datetime
    html = ""
    for suffix in ["", "?p=./" + datetime.date.today().strftime("%Y%m%d"),
                   "?p=./" + (datetime.date.today() - datetime.timedelta(days=1)).strftime("%Y%m%d")]:
        try: html += fetch_text(op, base + suffix) + "\n"
        except Exception: pass
        if "PriceFull" in html: break
    m = re.search(r"(?:path|dir|folder|datePath)\s*[:=]\s*[\"'](\d{8})[\"']", html, re.I) or re.search(r"(20\d{6})", html)
    path = m.group(1) if m else datetime.date.today().strftime("%Y%m%d")
    out = {}
    for rel in re.findall(r"[\"']((?:[A-Za-z0-9_\-]+/)?PriceFull\d[0-9A-Za-z\-]*\.(?:gz|xml))[\"']", html, re.I):
        name = rel.rsplit("/", 1)[-1]
        out[name] = base + rel if "/" in rel else f"{base}{path}/{name}"
    if not out:
        for name in [m.group(0) for m in FILE_RE.finditer(html)]:
            out[name] = f"{base}{path}/{name}"
    return list(out.items())

def list_hazihinam():
    op = opener(); out = {}
    for page in range(1, 31):
        html = fetch_text(op, f"https://shop.hazi-hinam.co.il/Prices?t=1&p={page}")
        added = 0
        for url in re.findall(r'href="(https://[^"]+?\.(?:gz|xml)[^"]*)"', html, re.I):
            url = url.replace("&amp;", "&")
            name = urllib.parse.unquote(url.split("?")[0].rsplit("/", 1)[-1])
            if name not in out and FILE_RE.match(name):
                out[name] = url; added += 1
        if added == 0: break
    return list(out.items())

def list_superpharm():
    op = opener(); out = {}
    for page in range(1, 41):
        html = fetch_text(op, f"https://prices.super-pharm.co.il/?Category-equals=PriceFull&page={page}")
        added = 0
        for path in re.findall(r'href="(/Download/[^"]+)"', html, re.I):
            path = path.replace("&amp;", "&")
            name = urllib.parse.unquote(path.split("?")[0].rsplit("/", 1)[-1])
            if name not in out and FILE_RE.match(name):
                out[name] = "https://prices.super-pharm.co.il" + path; added += 1
        if added == 0: break
    return list(out.items())

def list_nativ():
    import datetime
    op = opener(); base = "https://app.netiv-hesed.com/"; out = {}
    for back in range(3):
        day = (datetime.date.today() - datetime.timedelta(days=back)).isoformat()
        try: html = fetch_text(op, base + "?Date=" + day)
        except Exception: continue
        for href in re.findall(r'(?:href|data-url)\s*=\s*["\']([^"\']+)["\']', html, re.I):
            href = href.replace("&amp;", "&")
            name = urllib.parse.unquote(href.split("?")[0].rsplit("/", 1)[-1])
            if FILE_RE.match(name):
                out[name] = href if href.startswith("http") else urllib.parse.urljoin(base, href)
        if out: break
    return list(out.items())

def list_wolt():
    import datetime
    op = opener(); base = "https://wm-gateway.wolt.com/isr-prices/public/v1"; out = {}
    for back in range(4):
        day = (datetime.date.today() - datetime.timedelta(days=back)).isoformat()
        try: html = fetch_text(op, f"{base}/{day}.html")
        except Exception: continue
        for name in [m.group(0) for m in FILE_RE.finditer(html)]:
            out[name] = f"{base}/{name}"
        if out: break
    return list(out.items())

CERBERUS = "https://url.publishedprices.co.il"
def csrf(html):
    for p in [r'<meta[^>]*name=["\']csrftoken["\'][^>]*content=["\']([^"\']+)["\']',
              r'name=["\']csrftoken["\'][^>]*value=["\']([^"\']+)["\']',
              r'csrftoken["\']?\s*[:=]\s*["\']([A-Za-z0-9\-_]+)["\']']:
        m = re.search(p, html, re.I)
        if m: return m.group(1)
    return None

def list_cerberus(username, password=""):
    op = opener()
    token = csrf(fetch_text(op, CERBERUS + "/login"))
    if not token: raise Exception("no csrf on login page")
    form = {"r": "", "username": username, "password": password, "Submit": "Sign in", "csrftoken": token}
    after = fetch_text(op, CERBERUS + "/login/user", urllib.parse.urlencode(form).encode())
    rotated = csrf(after)
    if not rotated:
        token = csrf(fetch_text(op, CERBERUS + "/login"))
        form["csrftoken"] = token
        after = fetch_text(op, CERBERUS + "/login/user", urllib.parse.urlencode(form).encode())
        rotated = csrf(after)
    if not rotated: raise Exception("login rejected / no rotated csrf")
    form2 = {"iDisplayLength": "100000", "sSearch": "PriceFull", "cd": "/", "csrftoken": rotated}
    txt = fetch_text(op, CERBERUS + "/file/json/dir", urllib.parse.urlencode(form2).encode())
    out = {}
    try:
        aa = json.loads(txt).get("aaData") or []
        for row in aa:
            fn = row.get("fname", "") if isinstance(row, dict) else (row[0] if row else "")
            m = FILE_RE.search(fn or "")
            if m: out[m.group(0)] = CERBERUS + "/file/d/" + m.group(0)
    except Exception:
        pass
    if not out:
        for name in [m.group(0) for m in FILE_RE.finditer(txt)]:
            out[name] = CERBERUS + "/file/d/" + name
    # שומרים את ה־opener המחובר להורדה
    list_cerberus.opener = op
    return list(out.items())

# ---------- parse PriceFull ----------
def parse_pricefull(raw):
    if raw[:2] == b"\x1f\x8b":
        raw = gzip.decompress(raw)
    items = {}
    # XML יכול להיות ענק; iterparse
    for event, el in ET.iterparse(io.BytesIO(raw), events=("end",)):
        if el.tag.rsplit("}", 1)[-1].lower() == "item":
            d = {}
            for ch in el:
                d[ch.tag.rsplit("}", 1)[-1]] = (ch.text or "").strip()
            code = re.sub(r"\D", "", d.get("ItemCode", ""))
            name = re.sub(r"\s+", " ", d.get("ItemName", "")).strip()
            if len(code) >= 8 and name:
                qty = 0
                try:
                    q = float(d.get("Quantity") or 0)
                    unit = d.get("UnitOfMeasure", "")
                    if unit in ("ק\"ג", "קג", "ליטר", "ל'"): qty = int(q * 1000) if q <= 20 else int(q)
                    elif unit in ("גרם", "מ\"ל", "מל", "ג'", "גר", "גרמים"): qty = int(q)
                except Exception: pass
                manu = re.sub(r"\s+", " ", d.get("ManufactureName", "") or d.get("ManufacturerName", "")).strip()
                items[code] = [name, qty, manu]
            el.clear()
    return items

def pick_stores(files, n):
    """בחירת קבצים מגוונת: לפי מזהה סניף שונה, האחרונים בתאריך."""
    by_store = {}
    for name, url in files:
        m = re.match(r"PriceFull(\d+)-(\d+)-(\d+)-(\d+)-(\d+)", name, re.I)
        key = (m.group(1), m.group(2), m.group(3)) if m else (name,)
        stamp = (m.group(4) + m.group(5)) if m else ""
        if key not in by_store or stamp > by_store[key][0]:
            by_store[key] = (stamp, name, url)
    vals = sorted(by_store.values())
    if len(vals) <= n: return [(v[1], v[2]) for v in vals]
    step = len(vals) / n
    return [(vals[int(i * step)][1], vals[int(i * step)][2]) for i in range(n)]

CHAINS = [
    ("שופרסל (כולל יש/דיל/BE/גרין)", lambda: list_shufersal(), 70),
    ("סופר ברקת", lambda: list_bina("superbareket"), 6),
    ("שפע ברכת השם", lambda: list_bina("shefabirkathashem"), 6),
    ("משנת יוסף", lambda: list_bina("ktshivuk"), 6),
    ("מעיין 2000", lambda: list_bina("maayan2000"), 6),
    ("שוק העיר", lambda: list_bina("shuk-hayir"), 6),
    ("קינג סטור", lambda: list_bina("kingstore"), 6),
    ("סופר ספיר", lambda: list_bina("supersapir"), 6),
    ("זול ובגדול", lambda: list_bina("zolvebegadol"), 6),
    ("סיטי מרקט", lambda: list_bina("citymarketkiryatgat"), 6),
    ("גוד פארם", lambda: list_bina("goodpharm"), 6),
    ("ויקטורי", lambda: list_laib("7290696200003", "victory"), 8),
    ("מחסני השוק", lambda: list_laib("7290661400001", "mshuk"), 8),
    ("ח. כהן", lambda: list_laib("7290455000004", "hcohen"), 8),
    ("קרפור / מגה", list_carrefour, 10),
    ("חצי חינם", list_hazihinam, 10),
    ("סופר פארם", list_superpharm, 12),
    ("נתיב החסד", list_nativ, 8),
    ("וולט מרקט", list_wolt, 6),
]
CERBERUS_CHAINS = [
    ("רמי לוי", "RamiLevi", ""), ("יוחננוף", "yohananof", ""), ("אושר עד", "osherad", ""),
    ("פרש מרקט", "freshmarket", ""), ("סטופ מרקט", "Stop_Market", ""), ("פוליצר", "politzer", ""),
    ("דור אלון", "doralon", ""), ("סאלח דבאח", "SalachD", "12345"), ("ילו", "Paz_bo", "paz468"),
]

def download_parse(args):
    name, url, op = args
    try:
        raw = fetch(op or opener(), url, timeout=90)
        return name, parse_pricefull(raw), None
    except Exception as e:
        return name, {}, f"{type(e).__name__}: {e}"

def main():
    products = {}   # code -> [name, qty, manu, sources]
    report = []
    for chain_name, lister, nstores in CHAINS:
        t0 = time.time()
        try:
            files = lister()
            picked = pick_stores(files, nstores)
            new = 0
            with ThreadPoolExecutor(max_workers=6) as ex:
                for fname, items, err in ex.map(download_parse, [(f, u, None) for f, u in picked]):
                    for code, (name, qty, manu) in items.items():
                        if code not in products:
                            products[code] = [name, qty, manu, 1]; new += 1
                        else:
                            p = products[code]; p[3] += 1
                            if len(name) > len(p[0]): p[0] = name
                            if qty and not p[1]: p[1] = qty
                            if manu and not p[2]: p[2] = manu
            report.append({"chain": chain_name, "ok": True, "files": len(files),
                           "storesFetched": len(picked), "newProducts": new,
                           "totalSoFar": len(products), "sec": round(time.time() - t0, 1)})
            print(report[-1], flush=True)
        except Exception as e:
            report.append({"chain": chain_name, "ok": False, "error": f"{type(e).__name__}: {e}",
                           "sec": round(time.time() - t0, 1)})
            print(report[-1], flush=True)
    # Cerberus — בעדינות, רשת אחת בכל פעם, עצירה אם השרת סוגר
    for chain_name, user, pw in CERBERUS_CHAINS:
        t0 = time.time()
        try:
            files = list_cerberus(user, pw)
            picked = pick_stores(files, 5)
            op = getattr(list_cerberus, "opener", None)
            new = 0; errs = []
            for fname, url in picked:   # סדרתי, לא מקבילי
                _, items, err = download_parse((fname, url, op))
                if err: errs.append(err)
                for code, (name, qty, manu) in items.items():
                    if code not in products:
                        products[code] = [name, qty, manu, 1]; new += 1
                    else:
                        p = products[code]; p[3] += 1
                        if len(name) > len(p[0]): p[0] = name
                        if qty and not p[1]: p[1] = qty
                        if manu and not p[2]: p[2] = manu
                time.sleep(1)
            report.append({"chain": chain_name + " (Cerberus)", "ok": new > 0 or not errs,
                           "files": len(files), "storesFetched": len(picked),
                           "newProducts": new, "totalSoFar": len(products),
                           "errors": errs[:2], "sec": round(time.time() - t0, 1)})
            print(report[-1], flush=True)
            time.sleep(3)
        except Exception as e:
            report.append({"chain": chain_name + " (Cerberus)", "ok": False,
                           "error": f"{type(e).__name__}: {e}", "sec": round(time.time() - t0, 1)})
            print(report[-1], flush=True)
            if "login" in str(e) or "csrf" in str(e):
                print("Cerberus login failing — stopping family to avoid hammering", flush=True)
                break
    os.makedirs(os.path.join(ROOT, "tools", "results"), exist_ok=True)
    json.dump(products, open(os.path.join(ROOT, "tools", "results", "harvest-products.json"), "w"), ensure_ascii=False)
    json.dump(report, open(os.path.join(ROOT, "tools", "results", "harvest-report.json"), "w"), ensure_ascii=False, indent=1)
    print("TOTAL", len(products))

if __name__ == "__main__":
    main()
