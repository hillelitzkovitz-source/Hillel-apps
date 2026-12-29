#!/usr/bin/env python3
# OFF ישראל (ערכים+תמונה אופליין) + צמרת מלאה. פלט tools/results/off-il.json, tzameret.json
import json, os, time, urllib.request, urllib.parse
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
APP_UA = "TzunaChachama/1.6 (hillelitzkovitz@gmail.com)"

def get(url, ua=APP_UA, timeout=60):
    req = urllib.request.Request(url, headers={"User-Agent": ua})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.loads(r.read().decode("utf-8", "replace"))

def harvest_tz():
    base = "https://data.gov.il/api/3/action/datastore_search?resource_id=c3cb0630-0650-46c1-a068-82d575c094b2"
    rows, offset = [], 0
    while True:
        d = get(f"{base}&limit=1000&offset={offset}", ua="Mozilla/5.0")
        recs = d["result"]["records"]
        if not recs: break
        rows += recs; offset += len(recs)
        print("tz", offset, "/", d["result"].get("total"), flush=True)
        if len(recs) < 1000: break
    out = []
    for r in rows:
        name = str(r.get("shmmitzrach") or "").strip()
        kcal = r.get("food_energy")
        if not name or kcal in (None, ""): continue
        def g(k):
            v = r.get(k)
            return None if v in (None, "") else round(float(v), 2)
        out.append([name, g("food_energy"), g("protein"), g("carbohydrates"), g("total_fat"),
                    g("total_dietary_fiber"), g("total_sugars"), g("sodium")])
    json.dump(out, open(os.path.join(ROOT, "tools/results/tzameret.json"), "w"), ensure_ascii=False)
    print("TZ total", len(out))
    return len(out)

def harvest_off():
    fields = "code,product_name,product_name_he,brands,image_front_small_url,quantity,nutriments,nutriscore_grade"
    products = {}
    page = 1
    while True:
        url = ("https://world.openfoodfacts.org/api/v2/search?countries_tags_en=israel"
               f"&page_size=1000&page={page}&fields={fields}")
        for attempt in range(6):
            try:
                d = get(url); break
            except Exception as e:
                wait = 20 * (attempt + 1)
                print(f"OFF page {page} attempt {attempt}: {e} — wait {wait}s", flush=True)
                time.sleep(wait)
        else:
            print("OFF giving up at page", page); break
        ps = d.get("products") or []
        print("off page", page, len(ps), "count", d.get("count"), flush=True)
        for p in ps:
            code = "".join(c for c in str(p.get("code") or "") if c.isdigit())
            name = (p.get("product_name_he") or p.get("product_name") or "").strip()
            if len(code) < 8 or not name: continue
            n = p.get("nutriments") or {}
            def g(k):
                v = n.get(k)
                return None if v is None else round(float(v), 2)
            products[code] = {
                "name": name, "brand": (p.get("brands") or "").strip(),
                "img": (p.get("image_front_small_url") or "").replace("http://", "https://"),
                "qty": (p.get("quantity") or "").strip(),
                "kcal": g("energy-kcal_100g"), "p": g("proteins_100g"),
                "c": g("carbohydrates_100g"), "f": g("fat_100g"),
                "sugar": g("sugars_100g"), "fiber": g("fiber_100g"),
                "sodium": g("sodium_100g"), "nutri": (p.get("nutriscore_grade") or "").lower(),
            }
        if page >= (d.get("page_count") or 1) or not ps: break
        page += 1
        time.sleep(8)  # כבוד ל־rate limit של OFF
    json.dump(products, open(os.path.join(ROOT, "tools/results/off-il.json"), "w"), ensure_ascii=False)
    with_kcal = sum(1 for v in products.values() if v["kcal"] is not None)
    with_img = sum(1 for v in products.values() if v["img"])
    hebrew = sum(1 for v in products.values() if any("\u0590" <= c <= "\u05ff" for c in v["name"]))
    print(f"OFF total {len(products)} kcal {with_kcal} img {with_img} hebrew {hebrew}")
    return len(products)

if __name__ == "__main__":
    import sys
    if "tz" in sys.argv: harvest_tz()
    if "off" in sys.argv: harvest_off()
