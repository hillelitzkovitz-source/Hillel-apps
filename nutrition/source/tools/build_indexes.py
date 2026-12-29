#!/usr/bin/env python3
# בונה assets/il-index.js + off-index.js + tzameret.js מהקציר + האינדקס הישן.
import json, os, re, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
R = os.path.join(ROOT, "tools", "results")

def load_old():
    txt = open(os.path.join(ROOT, "tools/before/il-index.js"), encoding="utf-8").read()
    m = re.search(r"window\.IL_INDEX_ITEMS=(\{.*\});?\s*$", txt, re.S)
    return json.loads(m.group(1))

def clean_name(n):
    n = re.sub(r"\s+", " ", str(n or "")).strip(" -–—|")
    return n

def main():
    old = load_old()
    harvest = json.load(open(os.path.join(R, "harvest-products.json"), encoding="utf-8"))
    merged = {}
    # ישן קודם (מוצרים שהופסקו עדיין מזוהים בסריקה), חדש דורס שם/כמות/יצרן
    for code, v in old.items():
        merged[code] = [clean_name(v[0]), v[1] if len(v) > 1 else 0, ""]
    new_codes = 0
    for code, (name, qty, manu, _src) in harvest.items():
        name, manu = clean_name(name), clean_name(manu)
        if code not in merged:
            merged[code] = [name, qty or 0, manu]; new_codes += 1
        else:
            p = merged[code]
            if name and (len(name) >= len(p[0]) or not p[0]): p[0] = name
            if qty: p[1] = qty
            if manu: p[2] = manu
    # ניקוי: שם ריק / קוד קצר מדי / יצרן שכבר בשם
    out = {}
    for code, (name, qty, manu) in merged.items():
        if len(code) < 8 or not name: continue
        if manu and manu in name: manu = ""
        if manu and len(manu) > 28: manu = ""
        if qty and qty > 10000: qty = qty // 1000 if qty % 1000 == 0 else 0
        entry = [name]
        if qty or manu: entry.append(int(qty) if qty else 0)
        if manu: entry.append(manu)
        out[code] = entry
    out = dict(sorted(out.items()))
    header = ("/* אינדקס ברקודים ישראלי: ברקוד -> [שם, גרם/מ\"ל, יצרן].\n"
              "   נבנה 2026-12-29 מקבצי שקיפות המחירים הרשמיים (PriceFull) של הרשתות\n"
              "   הנגישות + האינדקס הקודם מ־2026-12-20. %d מוצרים. */\n" % len(out))
    with open(os.path.join(ROOT, "assets/il-index.js"), "w", encoding="utf-8") as f:
        f.write(header + "window.IL_INDEX_ITEMS=" +
                json.dumps(out, ensure_ascii=False, separators=(",", ":")) + ";\n")
    print("IL index", len(out), "new codes", new_codes,
          "with manu", sum(1 for v in out.values() if len(v) > 2 and v[2]),
          "size", os.path.getsize(os.path.join(ROOT, "assets/il-index.js")))

    # OFF ישראל
    off_path = os.path.join(R, "off-il.json")
    if os.path.exists(off_path):
        off = json.load(open(off_path, encoding="utf-8"))
        # רק מוצרים עם שם עברי או ערכים/תמונה — בלי זבל
        keep = {}
        for code, v in off.items():
            hebrew = any("\u0590" <= c <= "\u05ff" for c in v["name"])
            if not (hebrew or v["kcal"] is not None): continue
            keep[code] = {k: v[k] for k in ("name", "brand", "img", "qty", "kcal", "p", "c", "f",
                                             "sugar", "fiber", "sodium", "nutri") if v.get(k) not in (None, "")}
            for k in ("kcal", "p", "c", "f"):
                keep[code].setdefault(k, None)
        header = ("/* Open Food Facts — מוצרים המסומנים ישראל: ערכים ל־100 + תמונה (ODbL).\n"
                  "   נאסף 2026-12-29. %d מוצרים. */\n" % len(keep))
        with open(os.path.join(ROOT, "assets/off-index.js"), "w", encoding="utf-8") as f:
            f.write(header + "window.OFF_INDEX=" +
                    json.dumps(keep, ensure_ascii=False, separators=(",", ":")) + ";\n")
        print("OFF index", len(keep), "size", os.path.getsize(os.path.join(ROOT, "assets/off-index.js")))

    # צמרת
    tz = json.load(open(os.path.join(R, "tzameret.json"), encoding="utf-8"))
    header = ("/* מאגר צמרת — משרד הבריאות: [שם, קק\"ל, חלבון, פחמימות, שומן, סיבים, סוכרים, נתרן] ל־100 גרם.\n"
              "   נאסף 2026-12-29 מ־data.gov.il. %d מזונות גנריים (בלי ברקודים). */\n" % len(tz))
    with open(os.path.join(ROOT, "assets/tzameret.js"), "w", encoding="utf-8") as f:
        f.write(header + "window.TZAMERET=" +
                json.dumps(tz, ensure_ascii=False, separators=(",", ":")) + ";\n")
    print("TZ", len(tz), "size", os.path.getsize(os.path.join(ROOT, "assets/tzameret.js")))

if __name__ == "__main__":
    main()
