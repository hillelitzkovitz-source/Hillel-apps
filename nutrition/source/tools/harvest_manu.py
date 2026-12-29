#!/usr/bin/env python3
# מעבר יצרנים+כמויות: מדגם סניפים מכל רשת נגישה, ממזג manu/qty מתוקן.
import json, os, time
from concurrent.futures import ThreadPoolExecutor
import harvest as H
import harvest2 as H2

ROOT = H.ROOT
products = H2.products

def run(name, files, n):
    picked = H.pick_stores(files, n)
    def dl(args):
        fname, url = args
        try:
            return H.parse_pricefull(H2.fetch_partial(H.opener(), url, timeout=90)), None
        except Exception as e:
            return {}, str(e)
    manu_new = qty_fixed = errs = 0
    with ThreadPoolExecutor(max_workers=8) as ex:
        for items, err in ex.map(dl, picked):
            if err: errs += 1
            for code, (nm, qty, manu) in items.items():
                p = products.get(code)
                if p is None:
                    products[code] = [nm, qty, manu, 1]; continue
                if manu and not p[2]:
                    p[2] = manu; manu_new += 1
                if qty and qty != p[1]:
                    p[1] = qty; qty_fixed += 1
                elif not qty and p[1] and p[1] < 30:
                    p[1] = 0; qty_fixed += 1
    print(name, "stores", len(picked), "manu+", manu_new, "qtyFixed", qty_fixed, "errs", errs, flush=True)
    H2.save()

if __name__ == "__main__":
    run("שופרסל", H.list_shufersal(), 90)
    for name, prefix in [("סופר ברקת", "superbareket"), ("שפע ברכת השם", "shefabirkathashem"),
                         ("משנת יוסף", "ktshivuk"), ("מעיין 2000", "maayan2000"),
                         ("שוק העיר", "shuk-hayir"), ("קינג סטור", "kingstore"),
                         ("סופר ספיר", "supersapir"), ("זול ובגדול", "zolvebegadol"),
                         ("סיטי מרקט", "citymarketkiryatgat"), ("גוד פארם", "goodpharm")]:
        try: run(name, H2.list_bina_partial(prefix), 14)
        except Exception as e: print(name, "FAIL", e, flush=True)
    try: run("וולט", H2.list_wolt_fixed(), 37)
    except Exception as e: print("וולט FAIL", e, flush=True)
    print("with manu", sum(1 for v in products.values() if v[2]), "/", len(products))
