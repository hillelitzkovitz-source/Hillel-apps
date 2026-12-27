# וֵלָה VELE — CHANGELOG

Package: `il.adina.app`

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
