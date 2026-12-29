#!/usr/bin/env python3
# מעבר שני: שופרסל כל הסניפים, Bina יותר סניפים (סובלני לקריאה חלקית),
# וולט בנתיב הנכון, Cerberus דרך curl. ממזג לתוך harvest-products.json.
import http.client, json, os, re, subprocess, time, urllib.parse
from concurrent.futures import ThreadPoolExecutor
import harvest as H

ROOT = H.ROOT
products = json.load(open(os.path.join(ROOT, "tools/results/harvest-products.json"), encoding="utf-8"))
report = []

def fetch_partial(op, url, data=None, timeout=60):
    for attempt in range(3):
        try:
            return H.fetch(op, url, data, timeout=timeout)
        except http.client.IncompleteRead as e:
            if e.partial and len(e.partial) > 5000:
                return e.partial
            time.sleep(2)
        except Exception:
            if attempt == 2: raise
            time.sleep(2)

def merge(items):
    new = 0
    for code, (name, qty, manu) in items.items():
        if code not in products:
            products[code] = [name, qty, manu, 1]; new += 1
        else:
            p = products[code]; p[3] += 1
            if len(name) > len(p[0]): p[0] = name
            if qty and not p[1]: p[1] = qty
            if manu and not p[2]: p[2] = manu
    return new

def run_chain(name, files, max_stores=None):
    t0 = time.time()
    picked = H.pick_stores(files, max_stores or 100000)
    def dl(args):
        fname, url = args
        try:
            raw = fetch_partial(H.opener(), url, timeout=90)
            return H.parse_pricefull(raw), None
        except Exception as e:
            return {}, f"{type(e).__name__}: {e}"
    new = errs = 0
    with ThreadPoolExecutor(max_workers=8) as ex:
        for items, err in ex.map(dl, picked):
            if err: errs += 1
            new += merge(items)
    r = {"chain": name, "files": len(files), "storesFetched": len(picked),
         "newProducts": new, "errors": errs, "totalSoFar": len(products),
         "sec": round(time.time() - t0, 1)}
    report.append(r); print(r, flush=True)
    save()

def save():
    json.dump(products, open(os.path.join(ROOT, "tools/results/harvest-products.json"), "w"), ensure_ascii=False)
    json.dump(report, open(os.path.join(ROOT, "tools/results/harvest2-report.json"), "w"), ensure_ascii=False, indent=1)

def list_bina_partial(prefix):
    op = H.opener(); base = f"https://{prefix}.binaprojects.com"; out = {}
    data = urllib.parse.urlencode({"WStore": "", "WDate": "", "WFileType": "4"}).encode()
    txt = fetch_partial(op, base + "/MainIO_Hok.aspx", data).decode("utf-8", "replace")
    for name in re.findall(r'"FileNm"\s*:\s*"([^"]+)"', txt):
        name = name.strip()
        if H.FILE_RE.match(name): out[name] = base + "/Download/" + name
    return list(out.items())

def list_wolt_fixed():
    import datetime
    op = H.opener(); base = "https://wm-gateway.wolt.com/isr-prices/public/v1"; out = {}
    for back in range(3):
        day = (datetime.date.today() - datetime.timedelta(days=back)).isoformat()
        try: html = H.fetch_text(op, f"{base}/{day}.html")
        except Exception: continue
        for href in re.findall(r'href="([^"]+)"', html):
            name = href.rsplit("/", 1)[-1]
            if H.FILE_RE.match(name):
                out[name] = base + "/" + href.lstrip("/")
        if out: break
    return list(out.items())

def curl(args, timeout=90):
    r = subprocess.run(["curl", "-s", "-m", str(timeout), "-A", H.UA] + args,
                       capture_output=True, timeout=timeout + 30)
    return r.stdout

def cerberus_chain(name, user, pw):
    t0 = time.time()
    jar = f"/tmp/cerb-{user}.cookies"
    try: os.remove(jar)
    except Exception: pass
    html = curl(["-c", jar, H.CERBERUS + "/login"]).decode("utf-8", "replace")
    token = H.csrf(html)
    if not token: raise Exception("no csrf")
    form = urllib.parse.urlencode({"r": "", "username": user, "password": pw,
                                   "Submit": "Sign in", "csrftoken": token})
    after = curl(["-b", jar, "-c", jar, "-d", form, H.CERBERUS + "/login/user"]).decode("utf-8", "replace")
    rotated = H.csrf(after)
    if not rotated: raise Exception("login rejected")
    form2 = urllib.parse.urlencode({"iDisplayLength": "100000", "sSearch": "PriceFull",
                                    "cd": "/", "csrftoken": rotated})
    txt = curl(["-b", jar, "-d", form2, H.CERBERUS + "/file/json/dir"], timeout=120).decode("utf-8", "replace")
    files = {}
    try:
        for row in (json.loads(txt).get("aaData") or []):
            fn = row.get("fname", "") if isinstance(row, dict) else (row[0] if row else "")
            m = H.FILE_RE.search(fn or "")
            if m: files[m.group(0)] = H.CERBERUS + "/file/d/" + m.group(0)
    except Exception:
        for nm in [m.group(0) for m in H.FILE_RE.finditer(txt)]:
            files[nm] = H.CERBERUS + "/file/d/" + nm
    picked = H.pick_stores(list(files.items()), 6)
    new = errs = 0
    for fname, url in picked:
        raw = curl(["-b", jar, url], timeout=120)
        try:
            new += merge(H.parse_pricefull(raw))
        except Exception as e:
            errs += 1; print("  dl err", fname, e, flush=True)
        time.sleep(1)
    r = {"chain": name + " (Cerberus)", "files": len(files), "storesFetched": len(picked),
         "newProducts": new, "errors": errs, "totalSoFar": len(products),
         "sec": round(time.time() - t0, 1)}
    report.append(r); print(r, flush=True); save()

if __name__ == "__main__":
    import sys
    what = sys.argv[1] if len(sys.argv) > 1 else "all"
    if what in ("all", "shuf"):
        run_chain("שופרסל — כל הסניפים", H.list_shufersal())
    if what in ("all", "bina"):
        for name, prefix in [("סופר ברקת", "superbareket"), ("שפע ברכת השם", "shefabirkathashem"),
                             ("משנת יוסף", "ktshivuk"), ("מעיין 2000", "maayan2000"),
                             ("שוק העיר", "shuk-hayir"), ("קינג סטור", "kingstore"),
                             ("סופר ספיר", "supersapir"), ("זול ובגדול", "zolvebegadol"),
                             ("סיטי מרקט", "citymarketkiryatgat"), ("גוד פארם", "goodpharm")]:
            try: run_chain(name + " — הרחבה", list_bina_partial(prefix), 30)
            except Exception as e:
                report.append({"chain": name, "ok": False, "error": str(e)}); print(report[-1], flush=True); save()
    if what in ("all", "wolt"):
        try: run_chain("וולט מרקט", list_wolt_fixed())
        except Exception as e:
            report.append({"chain": "וולט", "ok": False, "error": str(e)}); print(report[-1], flush=True); save()
    if what in ("all", "cerberus"):
        for name, user, pw in H.CERBERUS_CHAINS:
            try:
                cerberus_chain(name, user, pw)
            except Exception as e:
                report.append({"chain": name + " (Cerberus)", "ok": False, "error": str(e)})
                print(report[-1], flush=True); save()
                if "login" in str(e) or "csrf" in str(e):
                    print("stopping cerberus family", flush=True); break
            time.sleep(3)
    print("TOTAL", len(products))
