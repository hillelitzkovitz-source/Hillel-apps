## 1.7.1 (versionCode 14) — 2026-12-29
- רק מותגים מהעולם: הוסרו כל החנויות/המותגים המקומיים (פולקה דוט, אירית, מקימי, משכית, Alora, אורית וזהבה, רנה, Ronen Chen, Miss Lagotte, מקימי נערות, STORY, Razili, בגיר). נשארו מותגי עולם עם משלוח ישיר מאומת לישראל וחנויות ישראליות רשמיות של מותגי עולם (Factory 54, Jacadi, BOSS).
- נוספו מותגי עולם מאומתים: Vestiaire Collective, LOEWE, Patrizia Pepe, Massimo Dutti ישראל (נשים וגברים), Paul Smith גברים. סה״כ 45 חנויות: ליעל 19, לילדות 10, לגברים 16.
- אותו package וחתימה — עדכון על הקיים, פרופילים ומועדפים נשמרים.

## 1.7.0 (versionCode 13) — 2026-12-29
- הרחבה עד הסוף בכל המדורים: 54 חנויות מאומתות חי (היו 24). נשים בישראל: פולקה דוט, אירית, מקימי, משכית, Alora, אורית וזהבה, רנה, Ronen Chen; Miss Lagotte נוספה כקולקציות וחנויות בישראל (אין חנות אונליין, אומת). נשים מחו״ל עם משלוח ישיר לישראל: Temperley London, Michael Kors, Browns, Italist, Antonioli, THE OUTNET. ילדות: EIRENE (אירן), Monnalisa, Kenzo Kids, Luisaviaroma Kids, Dinossi, מקימי נערות. גברים: בגיר, BOSS ישראל, T.M. Lewin, Hawes & Curtis, Spier & MacKay, THE OUTNET, Browns, Antonioli, Italist.
- כל קישור קטגוריה נבדק חי באתר הרשמי ונעול קהל וקטגוריה; מחלקה כללית מסומנת ככזו. חנויות בלי משלוח ישיר מאומת לישראל או בלי חנות אונליין לא נוספו.
- אותו package וחתימה — עדכון על הקיים, פרופילים ומועדפים נשמרים.

## 1.6.1
- הורדת עדכון עם אחוזי התקדמות, טיפול בתקיעה ותיקוני יציבות.

# הסטייליסטית — CHANGELOG

Package: `il.adina.app`

## 1.6.0 (versionCode 11) — 2026-12-27
- שם חדש: הסטייליסטית (במקום וֵלָה VELE), בעיצוב המאושר: שזיף עמוק, זהב שמפניה, שנהב ורוד אבקתי, לוגו קשת עם שמלה.
- מותגים צנועים בלבד ליעל, לילדות ולגברים; בלי Fox/Renuar ובלי רשתות מהירות. רק חנויות שכבר אומת ששולחות ישירות לישראל.
- קישורי קטגוריה מדויקים לפי קהל (מחלקה נעולת־קהל בכל חנות; חנות בלי מחלקה מאומתת לקטגוריה מושמטת ממנה). תוקן קישור הסייל של STORY גברים שהצביע על סייל כללי.
- לא מוצג מחיר סופי משוער: המחיר הסופי כולל משלוח ומסים נקבע רק בקופת החנות.
- אותו package וחתימה — עדכון על הקיים, פרופילים ומועדפים נשמרים.

## 1.5.3 (versionCode 10) — 2026-12-27
Package: `il.adina.app`
- תיקון חלון העדכון: בדיקה אוטומטית פעם אחת בפתיחה בלבד, ״אחר כך״/סגירה משתיקים את אותה גרסה ליום, בדיקה ידנית תמיד מציגה. גרסה מותקנת נקראת מאנדרואיד.

## 1.5.2 (versionCode 9) — 2026-12-27
Package: `il.adina.app`
- נוסף כפתור ״שתף APK״ (הגדרות/אודות): שיתוף קובץ ההתקנה הנוכחי מ־sourceDir דרך provider עם file_paths והרשאת קריאה זמנית; בכשל — קישור עדכון רשמי. בלי נתונים אישיים.

## 1.5.0 (versionCode 7) — 2026-12-27
- Deep live scan of every store/category/audience (page titles and products
  opened, not just HTTP 200). Root cause of mixed results: free-text search
  without gender in the URL, plus generic "tops" departments that include
  bodysuits/camis/bralettes. Every link is now a gender-locked category
  department verified live; free-text search remains only where the URL
  itself locks audience and returned correct results (Farfetch IL
  women/men/girls, Jacadi girls, Tartine, Childrensalon).
- Men's chinos/shirt/suit and women's skirt/dress/blouse/knit/coat verified
  per store; stores without a verified department for a category are
  omitted for that category instead of linking wrong (SSENSE/Luisaviaroma/
  Moda knit-coat-top gaps, STORY men suit, Sandro men chinos).
- Revolve removed: its search does not open and no verifiable category URL
  exists. Added Sandro Men (shirts, suits, en-il). Tommy Hilfiger, Polo
  Ralph Lauren, Lacoste, BOSS, Calvin Klein, Diesel: no standalone
  official Israeli site, Ralph Lauren does not ship to Israel directly —
  official in Israel through Factory 54, now stated in the app.
- No signing file, alias or password in this tree, ever.

## 1.4.0 (versionCode 6) — 2026-12-27
- Fixed category→options→query mapping for women and girls: a skirt shows
  length only (no sleeve/neckline), a coat shows coat-length only (no
  midi/maxi), top/knit show sleeve only (no length); changing category
  resets options so they never leak between categories.
- Short precise queries in each site's language; modesty words removed from
  queries (they returned zero/error results) and shown as an on-item
  checklist instead. Hebrew queries capped at 2-3 terms (Israeli Shopify
  search ORs terms — the cause of skirt searches returning blouses).
  Free text can no longer inject another category noun.
- Direct category departments where free-text search is broken
  (Net-a-Porter, SSENSE, Luisaviaroma fixed from en-il 404 to /en/ paths,
  Mytheresa). Removed Shopbop (search lands on home/404), Luisaviaroma and
  SSENSE kids (no verifiable girls category URL).
- Added men: white button-down shirts, skinny cotton chinos (not jeans,
  not slim), full two/three-piece suits — Israel (Factory 54, STORY) and
  abroad with verified direct shipping to Israel (Farfetch, Mytheresa,
  SSENSE, Moda Operandi, Luisaviaroma shirts). Men's profile/sizes,
  saved searches and the sale agent include men; agent still skips Shabbat
  (Fri 15:00-Sat, native job).
- Binary logo/icons are not in this text snapshot; they live in the local
  project. No signing file, alias or password in this tree, ever.

## 1.3.0 (versionCode 5)
- Girls link fixes, direct categories at Factory 54/STORY, more top stores.
