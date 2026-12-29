/* בית 2.0.0 — מנוע סריקה אחת: כשרות + תזונה + רעיונות מתכון.
   IIFE יחיד שמגדיר window.BayitScan בלבד — בלי גלובלים אחרים,
   כדי לא להתנגש עם app.js של בית.

   מקורות (מותאם מפולס ומחותם, לא מומצא):
   - אינדקס ישראלי מובנה (window.IL_INDEX_ITEMS, נטען בעצלנות מ-il-index.js):
     ברקוד -> [שם עברי, גודל אריזה] מקבצי שקיפות המחירים הרשמיים. שם וגודל בלבד.
   - Open Food Facts API v2: ערכים תזונתיים, רכיבים, אלרגנים, תמונה, labels_tags.
   - צמרת (משרד הבריאות, data.gov.il): אין בה ברקודים מסחריים; משמשת רק
     להערכה מסומנת לפי שם כשאין ערכים בכלל. לעולם לא מוצגת כערכי תווית.
   - כשרות: רק מסימון אמיתי ב-labels/ingredients של OFF. אין סימון -> 'unknown'
     בכנות. הכיסוי של סימוני כשרות ב-OFF חלקי מאוד, במיוחד במוצרים ישראליים —
     היעדר סימון אינו אומר שהמוצר לא כשר. זה כלי עזר, לא פסק הלכה.

   API:
   - BayitScan.loadIlIndex([src]) -> Promise<object>  טוען il-index.js פעם אחת
     (ברירת מחדל 'il-index.js' יחסית לדף). נכשל -> {} ואפשר לנסות שוב.
   - BayitScan.lookupBarcode(code) -> Promise<product>
       {code, name, brand, size, sizeGrams, image|null,
        nutrition:{kcal,protein,carbs,fat,sugar,sodium,fiber,per:'100 גרם'},
        nutriscore:'a'..'e'|null, ingredients:'', allergens:[עברית],
        labels:[עברית], labelsTags:[גולמי מ-OFF], categories:[גולמי],
        source, estimated, estimateNote|null, offFound, ilFound, found, offline}
       ערכים חסרים הם null (לא 0, לא מומצאים). sodium במ"ג, השאר בגרם,
       הכול ל-100 גרם. image=null כשל-OFF אין תמונה (ה-UI מצייר כרטיס מעוצב).
       lookupBarcode לא טוען את האינדקס בעצמו — קראו loadIlIndex() קודם
       (או לפני הסריקה הראשונה) כדי שהשם העברי יהיה זמין גם אופליין.
   - BayitScan.searchByName(q) -> Promise<[{code,name,brand,size,image,source}]>
       מועמדים מהאינדקס הישראלי (אם נטען) + חיפוש OFF, בלי כפילויות ברקוד.
   - BayitScan.kashrut(product, standards) ->
       {status:'match'|'doubt'|'unknown'|'no', reasons:[עברית],
        hechsherFound:id|null, type:'milchig'|'fleishig'|'pareve'|null}
       standards={accepted:[ids], chalavYisrael, bishulYisrael, glatt, pesach}
       (נתמך גם pesachStrict כמו בחותם). בלי standards -> DEFAULT_STANDARDS.
       'match' רק כשההכשר הספציפי מזוהה ומקובל וכל הקפדה שהוגדרה מסומנת
       במפורש או לא רלוונטית; 'doubt' כשיש סימון כשרות אבל אי אפשר לאמת
       מול הסטנדרטים; 'no' כשיש סימון מפורש נגד (לא כשר / הכשר לא מקובל /
       חלב נכרי מול הקפדת חלב ישראל / חמץ מול פסח); 'unknown' כשאין סימון.
   - BayitScan.recipeIdeas(product) -> [{title, query}]  רעיונות בלבד, לא מתכון.
   - BayitScan.HECHSHERIM / BayitScan.DEFAULT_STANDARDS — כמו בחותם. */
(function (global) {
  'use strict';

  /* ---------- הכשרים וסטנדרטים (מחותם: data.js + defaults ב-app.js) ---------- */
  var HECHSHERIM = [
    { id: 'rabanut', name: 'רבנות ראשית / מקומית', type: 'רבנות', desc: 'הכשר של הרבנות הראשית לישראל או רבנות מקומית. רמת ההידור משתנה ממקום למקום.' },
    { id: 'rabanut-mehadrin', name: 'רבנות מהדרין', type: 'רבנות', desc: 'הכשר רבנות ברמת מהדרין, עם דרישות מחמירות יותר מהרגיל.' },
    { id: 'eda', name: 'בד״צ העדה החרדית', type: 'בד״צ', desc: 'מההכשרים המחמירים והמוכרים ביותר בישראל, בעיקר במגזר החרדי.' },
    { id: 'beit-yosef', name: 'בד״צ בית יוסף', type: 'בד״צ', desc: 'הכשר בד״צ בית יוסף, נפוץ בציבור הספרדי, על פי פסקי מרן.' },
    { id: 'chatam-sofer', name: 'חוג חתם סופר', type: 'בד״צ', desc: 'הכשר חוג חתם סופר (בני ברק / פתח תקווה).' },
    { id: 'machpud', name: 'בד״צ יורה דעה (מחפוד)', type: 'בד״צ', desc: 'הכשר הרב מחפוד, נפוץ בבשר ועופות.' },
    { id: 'landau', name: 'הרב לנדא', type: 'בד״צ', desc: 'הכשר הרב לנדא מבני ברק, מחמיר ומוכר.' },
    { id: 'shearit', name: 'שארית ישראל', type: 'בד״צ', desc: 'הכשר שארית ישראל, נפוץ במגזר הליטאי.' },
    { id: 'belz', name: 'בד״צ מחזיקי הדת (בעלז)', type: 'בד״צ', desc: 'הכשר חסידות בעלז.' },
    { id: 'ou', name: 'OU', type: 'חו״ל', desc: 'הכשר אמריקאי מרכזי (Orthodox Union). סמל: האות U בתוך עיגול.' },
    { id: 'ok', name: 'OK', type: 'חו״ל', desc: 'הכשר אמריקאי (OK Kosher). סמל: האותיות OK בתוך עיגול.' },
    { id: 'star-k', name: 'Star-K', type: 'חו״ל', desc: 'הכשר אמריקאי מבולטימור. סמל: כוכב עם האות K.' },
    { id: 'kof-k', name: 'Kof-K', type: 'חו״ל', desc: 'הכשר אמריקאי. סמל: האות K בתוך עיגול עם שם הארגון.' },
    { id: 'klbd', name: 'KLBD (לונדון)', type: 'חו״ל', desc: 'הכשר בית הדין של לונדון.' },
    { id: 'other', name: 'הכשר אחר', type: 'אחר', desc: 'הכשר שאינו ברשימה — רשום את שמו בהערות המוצר.' }
  ];
  var DEFAULT_STANDARDS = {
    accepted: ['rabanut', 'rabanut-mehadrin', 'eda', 'beit-yosef', 'ou', 'ok', 'star-k'],
    chalavYisrael: false, bishulYisrael: false, glatt: false,
    pesach: false, pesachStrict: false, waiting: '6h'
  };
  function hechsherName(id) {
    for (var i = 0; i < HECHSHERIM.length; i++) if (HECHSHERIM[i].id === id) return HECHSHERIM[i].name;
    return id || 'לא צוין';
  }

  /* ---------- עזרים (מפולס) ---------- */
  function normHe(s) {
    return String(s || '').toLowerCase()
      .replace(/[\u0591-\u05C7]/g, '') /* ניקוד */
      .replace(/[ךםןףץ]/g, function (c) { return { 'ך': 'כ', 'ם': 'מ', 'ן': 'נ', 'ף': 'פ', 'ץ': 'צ' }[c]; })
      .replace(/["'׳״`.,()\-/]/g, ' ').replace(/\s+/g, ' ').trim();
  }
  function fetchT(url, ms) {
    if (typeof fetch !== 'function') return Promise.reject(new Error('no fetch'));
    if (typeof AbortController === 'undefined') return fetch(url);
    var c = new AbortController();
    var t = setTimeout(function () { c.abort(); }, ms || 12000);
    return fetch(url, { signal: c.signal }).then(
      function (r) { clearTimeout(t); return r; },
      function (e) { clearTimeout(t); throw e; });
  }
  function num(v) { if (v == null || v === '') return null; var n = +v; return isFinite(n) ? n : null; }
  function r1(v) { return v == null ? null : Math.round(v * 10) / 10; }
  function https(u) { return u ? String(u).replace(/^http:\/\//, 'https://') : null; }
  function barcodeVariants(code) {
    code = String(code || '').replace(/\D/g, '');
    var out = [code], noLead = code.replace(/^0+/, '');
    if (noLead && noLead !== code) out.push(noLead);
    if (code.length === 12) out.push('0' + code);                 /* UPC-A -> EAN-13 */
    if (code.length === 13 && code[0] === '0') out.push(code.slice(1)); /* EAN-13 -> UPC-A */
    if (noLead.length === 12) out.push('0' + noLead);
    return out.filter(function (v, i) { return v && out.indexOf(v) === i; });
  }
  function parseQuantityGrams(q) { /* "500 g"->500, "1 L"->1000, "33 cl"->330, אחרת null */
    var m = String(q || '').toLowerCase().match(/(\d+(?:[.,]\d+)?)\s*(kg|ק"ג|g|גרם|ml|מ"ל|l|ליטר|cl)/);
    if (!m) return null;
    var v = parseFloat(m[1].replace(',', '.'));
    if (m[2] === 'kg' || m[2] === 'ק"ג' || m[2] === 'l' || m[2] === 'ליטר') v *= 1000;
    if (m[2] === 'cl') v *= 10;
    return v >= 1 && v <= 10000 ? Math.round(v) : null;
  }

  /* ---------- אינדקס ישראלי: טעינה עצלה פעם אחת ---------- */
  var ilPromise = null;
  function ilIndex() {
    var idx = global.IL_INDEX_ITEMS;
    return (idx && typeof idx === 'object') ? idx : null;
  }
  function loadIlIndex(src) {
    var ready = ilIndex();
    if (ready) return Promise.resolve(ready);
    if (ilPromise) return ilPromise;
    if (typeof document === 'undefined' || !document.createElement) return Promise.resolve({});
    ilPromise = new Promise(function (resolve) {
      var sc = document.createElement('script');
      sc.src = src || 'il-index.js';
      sc.onload = function () { resolve(ilIndex() || {}); };
      sc.onerror = function () { ilPromise = null; resolve({}); }; /* מותר לנסות שוב */
      (document.head || document.documentElement).appendChild(sc);
    });
    return ilPromise;
  }
  function ilLookup(code) {
    var idx = ilIndex(); if (!idx) return null;
    var variants = barcodeVariants(code);
    for (var i = 0; i < variants.length; i++) {
      var hit = idx[variants[i]];
      if (hit && hit[0]) return { code: variants[i], name: String(hit[0]), qty: num(hit[1]) };
    }
    return null;
  }

  /* ---------- Open Food Facts ---------- */
  var OFF_FIELDS = 'code,product_name,product_name_he,brands,quantity,' +
    'image_front_url,image_url,image_front_small_url,data_sources,data_sources_tags,nutriscore_grade,' +
    'ingredients_text,ingredients_text_he,allergens,allergens_tags,' +
    'labels_tags,categories_tags,nutriments';
  var LABEL_HE = {
    'kosher': 'כשר', 'kosher-for-passover': 'כשר לפסח', 'kosher-mehadrin': 'כשר למהדרין',
    'chalav-yisrael': 'חלב ישראל', 'vegan': 'טבעוני', 'vegetarian': 'צמחוני',
    'organic': 'אורגני', 'gluten-free': 'ללא גלוטן', 'no-added-sugar': 'ללא סוכר מוסף',
    'no-preservatives': 'ללא חומרים משמרים', 'pareve': 'פרווה', 'parve': 'פרווה'
  };
  var ALLERGEN_HE = {
    'milk': 'חלב', 'eggs': 'ביצים', 'gluten': 'גלוטן', 'soybeans': 'סויה', 'soy': 'סויה',
    'peanuts': 'בוטנים', 'nuts': 'אגוזים', 'sesame-seeds': 'שומשום', 'sesame': 'שומשום',
    'fish': 'דגים', 'crustaceans': 'סרטנים', 'molluscs': 'רכיכות', 'celery': 'סלרי',
    'mustard': 'חרדל', 'sulphur-dioxide-and-sulphites': 'סולפיטים', 'lupin': 'תורמוס'
  };
  function stripTag(t) { return String(t || '').replace(/^[a-z]{2}:/, ''); }
  function labelsToHe(tags) {
    var out = [];
    (tags || []).forEach(function (t) {
      var k = stripTag(t).toLowerCase();
      if (LABEL_HE[k]) { if (out.indexOf(LABEL_HE[k]) < 0) out.push(LABEL_HE[k]); }
      else if (/(kosher|kashrut|hechsher|badatz|passover)/.test(k)) {
        var pretty = k.replace(/-/g, ' ');
        if (out.indexOf(pretty) < 0) out.push(pretty); /* סימון כשרות גולמי — לא מסתירים */
      }
    });
    return out;
  }
  function allergensToHe(p) {
    var out = [];
    (p.allergens_tags || []).forEach(function (t) {
      var k = stripTag(t).toLowerCase(), he = ALLERGEN_HE[k] || k.replace(/-/g, ' ');
      if (he && out.indexOf(he) < 0) out.push(he);
    });
    if (!out.length && p.allergens) {
      String(p.allergens).split(/[,;]/).forEach(function (a) {
        a = stripTag(a).trim(); if (a && out.indexOf(a) < 0) out.push(a);
      });
    }
    return out;
  }
  function nutritionFromOff(p) {
    var n = (p && p.nutriments) || {};
    return {
      kcal: num(n['energy-kcal_100g']) == null ? null : Math.round(num(n['energy-kcal_100g'])),
      protein: r1(num(n['proteins_100g'])),
      carbs: r1(num(n['carbohydrates_100g'])),
      fat: r1(num(n['fat_100g'])),
      sugar: r1(num(n['sugars_100g'])),
      /* נתרן במ"ג: OFF נותן גרם; אם יש רק מלח — נתרן ≈ מלח/2.5 (כמו בפולס) */
      sodium: n['sodium_100g'] != null ? Math.round(+n['sodium_100g'] * 1000)
        : (n['salt_100g'] != null ? Math.round(+n['salt_100g'] / 2.5 * 1000) : null),
      fiber: r1(num(n['fiber_100g'])),
      per: '100 גרם'
    };
  }
  function emptyNutrition() {
    return { kcal: null, protein: null, carbs: null, fat: null, sugar: null, sodium: null, fiber: null, per: '100 גרם' };
  }
  function hasAnyNutrition(n) {
    return n && (n.kcal != null || n.protein != null || n.carbs != null || n.fat != null);
  }
  /* מחזיר {product} / {notfound:true} / {offline:true} — מבחין בין "לא קיים" ל"אין חיבור" */
  function fetchOffProduct(code) {
    var variants = barcodeVariants(code), offline = false, i = 0;
    function next() {
      if (i >= variants.length) return Promise.resolve(offline ? { offline: true } : { notfound: true });
      var v = variants[i++];
      return fetchT('https://world.openfoodfacts.org/api/v2/product/' + v + '.json?fields=' + OFF_FIELDS, 12000)
        .then(function (res) {
          if (res.status === 404) return next();
          if (!res.ok) { offline = true; return next(); }
          return res.json().then(function (data) {
            if (data && data.status === 1 && data.product) return { product: data.product };
            return next();
          });
        })
        .catch(function () { offline = true; return next(); });
    }
    return next();
  }

  /* ---------- הערכת צמרת לפי שם (מסומנת, לעולם לא ערכי תווית) ---------- */
  function parseTzameret(r) {
    function g(x) { return r[x] == null || r[x] === '' ? null : +r[x]; }
    return {
      name: String(r.shmmitzrach || '').trim(),
      kcal: g('food_energy'), protein: g('protein'), carbs: g('carbohydrates'),
      fat: g('total_fat'), fiber: g('total_dietary_fiber'), sodium: g('sodium'), sugar: null
    };
  }
  function tzameretEstimate(name) {
    var stop = { 'גרם': 1, 'גר': 1, 'מל': 1, 'ליטר': 1, 'קג': 1, 'יח': 1, 'יחידות': 1, 'מארז': 1, 'בטעם': 1, 'עם': 1, 'של': 1, 'אורגני': 1, 'טבעי': 1, 'תוצרת': 1 };
    /* מילות חיפוש בכתיב המקורי (צמרת לא מבינה "לבנ" במקום "לבן"),
       ניקוד ההתאמה בנרמול עברי */
    var words = String(name || '').toLowerCase()
      .replace(/["'׳״`.,()\-/]/g, ' ').split(/\s+/)
      .filter(function (w) { return w.length > 1 && !/^\d+$/.test(w) && !stop[normHe(w)]; })
      .slice(0, 3);
    if (!words.length) return Promise.resolve(null);
    var normWords = words.map(normHe);
    var queries = [words.join(' '), words.slice(0, 2).join(' '), words[0]]
      .filter(function (q, i, a) { return q && a.indexOf(q) === i; });
    function attempt(i) {
      if (i >= queries.length) return Promise.resolve(null);
      var url = 'https://data.gov.il/api/3/action/datastore_search' +
        '?resource_id=c3cb0630-0650-46c1-a068-82d575c094b2&limit=20&q=' +
        encodeURIComponent(queries[i]);
      return fetchT(url, 12000).then(function (res) {
        if (!res.ok) return null;
        return res.json();
      }).then(function (data) {
        var records = data ? ((((data.result || {}).records) || [])
          .map(parseTzameret).filter(function (f) { return f.name && f.kcal != null; })) : [];
        var best = null, bestScore = 0;
        records.forEach(function (f) {
          var nn = normHe(f.name), toks = nn.split(' '), score = 0;
          normWords.forEach(function (w) {
            if (toks[0] === w) score += 4;
            else if (toks.indexOf(w) >= 0) score += 2;
            else if (nn.indexOf(w) >= 0) score += 1;
          });
          score -= Math.min(2, toks.length * 0.15); /* מעדיפים את המאכל הגנרי הפשוט */
          if (score > bestScore) { bestScore = score; best = f; }
        });
        if (bestScore >= 2) return best;
        return attempt(i + 1); /* מצמצמים את החיפוש ומנסים שוב */
      }).catch(function () { return attempt(i + 1); });
    }
    return attempt(0);
  }

  /* ---------- lookupBarcode ---------- */
  function skeleton(code) {
    return {
      code: code, name: '', brand: '', size: '', sizeGrams: null, image: null, imageKind: null, userImage: null,
      nutrition: emptyNutrition(), nutriscore: null, ingredients: '',
      allergens: [], labels: [], labelsTags: [], categories: [],
      source: '', estimated: false, estimateNote: null,
      offFound: false, ilFound: false, found: false, offline: false
    };
  }
  function lookupBarcode(rawCode) {
    var code = String(rawCode || '').replace(/\D/g, '');
    var out = skeleton(code);
    if (code.length < 8) {
      out.source = 'ברקוד לא תקין — צריך לפחות 8 ספרות';
      out.error = 'invalid-barcode';
      return Promise.resolve(out);
    }
    var il = ilLookup(code);
    if (il) {
      out.ilFound = true; out.found = true; out.name = il.name;
      if (il.qty) { out.size = il.qty + ' גרם'; out.sizeGrams = il.qty; }
    }
    return fetchOffProduct(code).then(function (off) {
      if (off.offline) out.offline = true;
      var p = off.product || null;
      if (p) {
        out.offFound = true; out.found = true;
        var offName = String(p.product_name_he || p.product_name || '').trim();
        /* שם עברי מהאינדקס גובר על שם OFF שאינו עברי (כמו בפולס) */
        if (offName && (!out.name || /[\u0590-\u05FF]/.test(offName))) out.name = offName;
        out.brand = String(p.brands || '').trim();
        if (p.quantity) out.size = String(p.quantity).trim();
        var grams = parseQuantityGrams(p.quantity);
        if (grams) out.sizeGrams = grams;
        /* תמונה: יצרן רשמי בלבד כתמונה ראשית; צילום משתמש נשמר בנפרד ומסומן */
        var kind = (global.ProductImages && global.ProductImages.kindFromOff(p)) || null;
        var imgUrl = https(p.image_front_url || p.image_url || p.image_front_small_url || '');
        out.imageKind = kind;
        if (kind === 'producer') out.image = imgUrl;
        else if (imgUrl) out.userImage = imgUrl;
        var grade = String(p.nutriscore_grade || '').toLowerCase();
        out.nutriscore = /^[a-e]$/.test(grade) ? grade : null;
        out.ingredients = String(p.ingredients_text_he || p.ingredients_text || '').trim();
        out.allergens = allergensToHe(p);
        out.labelsTags = (p.labels_tags || []).slice();
        out.labels = labelsToHe(p.labels_tags);
        out.categories = (p.categories_tags || []).map(stripTag);
        out.nutrition = nutritionFromOff(p);
      }
      if (!out.sizeGrams) { /* גיבוי: גודל מתוך שם המוצר, למשל "חלב 2 ליטר" */
        var fromName = parseQuantityGrams(((il && il.name) || '') + ' ' + out.name);
        if (fromName) {
          out.sizeGrams = fromName;
          if (!out.size) out.size = fromName >= 1000 && fromName % 1000 === 0
            ? (fromName / 1000) + ' ליטר/ק״ג' : fromName + ' גרם';
        }
      }
      out.source = out.offFound
        ? 'Open Food Facts' + (out.ilFound ? ' + מאגר מוצרים ישראלי' : '')
        : out.ilFound ? 'מאגר מוצרים ישראלי (שם וגודל בלבד)'
        : out.offline ? 'לא נמצא במאגר הישראלי, ואין חיבור למאגר העולמי כרגע'
        : 'לא נמצא במאגרים';
      /* אין שום ערך תזונתי אבל יש שם -> הערכת צמרת מסומנת.
         אם יש ערכים חלקיים מ-OFF לא מערבבים בהם הערכה. */
      if (out.name && !hasAnyNutrition(out.nutrition)) {
        return tzameretEstimate(out.name).then(function (est) {
          if (est) {
            out.nutrition = {
              kcal: est.kcal == null ? null : Math.round(est.kcal), protein: r1(est.protein), carbs: r1(est.carbs), fat: r1(est.fat),
              sugar: r1(est.sugar), sodium: est.sodium == null ? null : Math.round(est.sodium), fiber: r1(est.fiber), per: '100 גרם'
            };
            out.estimated = true;
            out.estimateNote = 'הערכה לפי ״' + est.name + '״ ממאגר צמרת (משרד הבריאות) — לא מערכי התווית של המוצר';
            out.source += ' · ערכים: הערכת צמרת';
          }
          return out;
        });
      }
      return out;
    });
  }

  /* ---------- searchByName ---------- */
  function ilSearch(q, limit) {
    var idx = ilIndex(); if (!idx) return [];
    var nq = normHe(q), toks = nq.split(' ').filter(Boolean);
    if (!toks.length) return [];
    var scored = [];
    for (var code in idx) {
      if (!Object.prototype.hasOwnProperty.call(idx, code)) continue;
      var name = String(idx[code][0] || ''), nn = normHe(name);
      var ok = toks.every(function (t) { return nn.indexOf(t) >= 0; });
      if (!ok) continue;
      var score = nn.indexOf(nq) === 0 ? 3 : (nn.indexOf(nq) >= 0 ? 2 : 1);
      scored.push({ score: score, code: code, name: name, qty: num(idx[code][1]) });
    }
    scored.sort(function (a, b) { return b.score - a.score || a.name.length - b.name.length; });
    return scored.slice(0, limit || 15).map(function (h) {
      return {
        code: h.code, name: h.name, brand: '',
        size: h.qty ? h.qty + ' גרם' : '', image: null, source: 'מאגר מוצרים ישראלי'
      };
    });
  }
  function searchByName(q) {
    q = String(q || '').trim();
    if (q.length < 2) return Promise.resolve([]);
    var results = ilSearch(q, 15);
    var byCode = {};
    results.forEach(function (r) { byCode[r.code] = r; });
    var url = 'https://world.openfoodfacts.org/cgi/search.pl?search_terms=' +
      encodeURIComponent(q) + '&search_simple=1&action=process&json=1&page_size=10&fields=' +
      'code,product_name,product_name_he,brands,quantity,image_front_url,image_front_small_url,data_sources,data_sources_tags';
    return fetchT(url, 12000).then(function (res) {
      if (!res.ok) return results;
      return res.json().then(function (data) {
        ((data && data.products) || []).forEach(function (p) {
          var code = String(p.code || '').replace(/\D/g, '');
          var name = String(p.product_name_he || p.product_name || '').trim();
          if (!code || !name) return;
          var kind2 = (global.ProductImages && global.ProductImages.kindFromOff(p)) || null;
          var image = kind2 === 'producer'
            ? https(p.image_front_url || p.image_front_small_url || '') : null;
          if (byCode[code]) { /* אותו מוצר: משלימים תמונת יצרן/מותג מה-OFF, לא מכפילים */
            if (!byCode[code].image && image) byCode[code].image = image;
            if (!byCode[code].brand && p.brands) byCode[code].brand = String(p.brands).trim();
            return;
          }
          var cand = {
            code: code, name: name, brand: String(p.brands || '').trim(),
            size: String(p.quantity || '').trim(), image: image, source: 'Open Food Facts'
          };
          byCode[code] = cand; results.push(cand);
        });
        return results;
      });
    }).catch(function () { return results; }); /* אופליין: מה שיש מהאינדקס המקומי */
  }

  /* ---------- כשרות: רק מסימון אמיתי ב-labels/ingredients של OFF ---------- */
  /* סדר חשוב: בד״צים ספציפיים לפני "מהדרין"/"רבנות" כלליים. */
  var HECHSHER_PATTERNS = [
    ['eda', /eda[-\s]?haredit|badatz[-\s]?eda|העדה החרדית/],
    ['beit-yosef', /beit[-\s]?yosef|בית יוסף/],
    ['chatam-sofer', /chatam[-\s]?sofer|חתם סופר/],
    ['machpud', /machpud|yoreh[-\s]?deah|מחפוד|יורה דעה/],
    ['landau', /landau|הרב לנדא|לנדא/],
    ['shearit', /shearit|שארית ישראל/],
    ['belz', /belz|מחזיקי הדת|בעלז/],
    ['klbd', /klbd|london beth din|בית הדין לונדון/],
    ['star-k', /star[-\s]?k/],
    ['kof-k', /kof[-\s]?k/],
    ['ou', /(^|[^a-z])ou([^a-z]|$)|orthodox union/],
    ['ok', /(^|[^a-z])ok([^a-z]|$)|ok kosher/],
    ['rabanut-mehadrin', /(rabanut|rabbinate|רבנות)[^|]{0,30}(mehadrin|מהדרין)|(mehadrin|מהדרין)[^|]{0,30}(rabanut|rabbinate|רבנות)/],
    ['rabanut', /rabanut|rabbinate|רבנות/]
  ];
  function kashrut(product, standards) {
    var st = standards || DEFAULT_STANDARDS;
    var accepted = Array.isArray(st.accepted) ? st.accepted : DEFAULT_STANDARDS.accepted;
    var pesachStrict = !!(st.pesach || st.pesachStrict);
    var p = product || {};
    /* תומך גם בתוצאת lookupBarcode וגם באובייקט OFF גולמי */
    var tags = (p.labelsTags || p.labels_tags || []).map(function (t) { return stripTag(t).toLowerCase(); });
    var labels = (p.labels || []).map(function (l) { return String(l).toLowerCase(); });
    var ingredients = String(p.ingredients || p.ingredients_text || '').toLowerCase();
    var hay = tags.join('|') + '|' + labels.join('|') + '|' + ingredients;

    /* סוג: ממילות סימון ב-labels/ingredients, וחלבי גם מאלרגן חלב של OFF */
    var type = null;
    if (/(^|[^a-z])(pareve|parve)([^a-z]|$)|פרווה/.test(hay)) type = 'pareve';
    else if (/(^|[^a-z])(fleishig|meat)([^a-z]|$)|בשרי/.test(hay)) type = 'fleishig';
    else if (/(^|[^a-z])(milchig|dairy)([^a-z]|$)|חלבי/.test(hay)) type = 'milchig';
    var allergens = (p.allergens || []).join('|').toLowerCase();
    if (!type && /(חלב|milk)/.test(allergens)) type = 'milchig';

    var reasons = [];
    if (/(non[-\s]?kosher|not[-\s]?kosher|לא כשר)/.test(hay)) {
      return { status: 'no', reasons: ['מסומן במאגר כלא כשר'], hechsherFound: null, type: type };
    }

    var hechsherFound = null;
    for (var i = 0; i < HECHSHER_PATTERNS.length; i++) {
      if (HECHSHER_PATTERNS[i][1].test(hay)) { hechsherFound = HECHSHER_PATTERNS[i][0]; break; }
    }
    var genericKosher = /(^|[^a-z])kosher([^a-z]|$)|kashrut|hechsher|badatz|כשר/.test(hay);
    var mehadrin = /(mehadrin|מהדרין)/.test(hay);
    var pesachMarked = /(kosher[-\s]?for[-\s]?passover|passover|כשר לפסח)/.test(hay);
    var chalavMarked = /(chalav[-\s]?yisrael|cholov[-\s]?yisroel|חלב ישראל)/.test(hay);
    var chalavNochri = /(chalav[-\s]?nochri|חלב נכרי|אבקת חלב נכרי)/.test(hay);
    var bishulMarked = /(bishul[-\s]?yisrael|בישול ישראל)/.test(hay);
    var glattMarked = /(^|[^a-z])glatt([^a-z]|$)|גלאט|בשר חלק/.test(hay);
    var chametzMarked = /(^|[^a-z])chametz([^a-z]|$)|חמץ/.test(hay);

    if (!hechsherFound && !genericKosher && !pesachMarked && !chalavMarked) {
      return {
        status: 'unknown', hechsherFound: null, type: type,
        reasons: ['אין מידע כשרות במאגר על המוצר הזה — בדקו את סמל ההכשר על האריזה']
      };
    }
    reasons.push('לפי סימון במאגר Open Food Facts (מקור חיצוני, לא אימות) — בדקו את האריזה');

    if (!hechsherFound) {
      reasons.push(mehadrin
        ? 'מסומן ככשר למהדרין, אבל לא צוין איזה הכשר — אי אפשר לאמת מול הסטנדרטים שלי'
        : 'מסומן ככשר, אבל לא צוין איזה הכשר — אי אפשר לאמת מול הסטנדרטים שלי');
      return { status: 'doubt', reasons: reasons, hechsherFound: null, type: type };
    }
    if (accepted.indexOf(hechsherFound) < 0) {
      reasons.push('ההכשר שזוהה (' + hechsherName(hechsherFound) + ') לא ברשימת ההכשרים שלי');
      return { status: 'no', reasons: reasons, hechsherFound: hechsherFound, type: type };
    }
    reasons.push('ההכשר שזוהה (' + hechsherName(hechsherFound) + ') מקובל עליי');

    /* הקפדות: מסומן במפורש נגד -> 'no'; לא מסומן -> 'doubt' (כמו matchStandards בחותם) */
    var doubt = false;
    if (st.chalavYisrael && (type === 'milchig' || !type)) {
      if (chalavNochri) {
        reasons.push('מסומן כחלב נכרי, ואני מקפיד על חלב ישראל');
        return { status: 'no', reasons: reasons, hechsherFound: hechsherFound, type: type };
      }
      if (!chalavMarked) {
        doubt = true;
        reasons.push(type === 'milchig' ? 'לא מסומן כחלב ישראל' : 'לא צוין סוג (חלבי/בשרי/פרווה) ולא סומן כחלב ישראל');
      }
    }
    if (st.bishulYisrael && type === 'fleishig' && !bishulMarked) {
      doubt = true; reasons.push('לא מסומן כבישול ישראל');
    }
    if (st.glatt && type === 'fleishig' && !glattMarked) {
      doubt = true; reasons.push('לא מסומן כגלאט (חלק)');
    }
    if (pesachStrict) {
      if (chametzMarked && !pesachMarked) {
        reasons.push('מסומן כחמץ, ואני מקפיד על כשר לפסח');
        return { status: 'no', reasons: reasons, hechsherFound: hechsherFound, type: type };
      }
      if (!pesachMarked) { doubt = true; reasons.push('לא מסומן ככשר לפסח'); }
    }
    return { status: doubt ? 'doubt' : 'match', reasons: reasons, hechsherFound: hechsherFound, type: type };
  }

  /* ---------- רעיונות מתכון (כותרות וחיפושים בלבד, לא מתכון מומצא) ---------- */
  var NON_FOOD = /(משחת שיניים|שמפו|סבון|מגבונים|חיתולים|נייר טואלט|אבקת כביסה|מרכך כביסה|נוזל כלים|אקונומיקה|שקיות אשפה|toothpaste|shampoo|soap|detergent)/;
  var RECIPE_RULES = [
    [/עוף|פרגית|הודו|chicken|turkey/, ['עוף בתנור עם תפוחי אדמה', 'מוקפץ עוף וירקות', 'מרק עוף ביתי', 'שניצל עוף פריך']],
    [/בשר טחון|טחון בקר|ground/, ['קציצות בשר ברוטב עגבניות', 'בולונז ביתי', 'ממולאים בבשר ואורז']],
    [/בקר|בשר|אסאדו|אנטריקוט|beef/, ['בשר בבישול ארוך', 'צלי בקר עם ירקות שורש', 'מוקפץ בקר וירקות']],
    [/סלמון|salmon/, ['סלמון בתנור עם לימון ועשבי תיבול', 'סלמון במחבת ברוטב חמאה ושום', 'פסטה סלמון בשמנת']],
    [/טונה|tuna/, ['סלט טונה ביתי', 'פסטה טונה מהירה', 'קציצות טונה אפויות']],
    [/דג|אמנון|לברק|בורי|fish/, ['דג בתנור עם ירקות', 'דג מרוקאי חריף', 'קציצות דגים ברוטב']],
    [/קוטג|cottage/, ['מאפה גבינות וקוטג׳', 'פשטידת קוטג׳ וירקות', 'עוגת גבינה אפויה קלה']],
    [/גבינה|צהובה|מוצרלה|בולגרית|פטה|cheese/, ['טוסט גבינה מושקע', 'פשטידת גבינות', 'סלט יווני עם גבינה', 'מאפה גבינה ובצק עלים']],
    [/יוגורט|לבן|אשל|yogurt/, ['צזיקי ביתי', 'שייק יוגורט ופירות', 'רוטב יוגורט לסלט']],
    [/שמנת|cream/, ['פסטה ברוטב שמנת ופטריות', 'מרק שמנת וירקות', 'עוף בשמנת']],
    [/חלב|milk/, ['פנקייקים אווריריים', 'דייסת שיבולת שועל בחלב', 'פודינג וניל ביתי']],
    [/ביצים|ביצה|eggs/, ['שקשוקה ביתית', 'חביתת ירק', 'פריטטה עם ירקות וגבינה']],
    [/פסטה|ספגטי|פנה|אטריות|pasta|spaghetti/, ['פסטה ברוטב עגבניות ושום', 'פסטה שמנת פטריות', 'סלט פסטה קר']],
    [/אורז|rice/, ['אורז עם ירקות', 'מג׳דרה ביתית', 'אורז מטוגן עם ביצה וירקות']],
    [/קוסקוס|couscous/, ['קוסקוס עם מרק ירקות', 'סלט קוסקוס ועשבי תיבול']],
    [/תפוחי אדמה|תפוא|potato/, ['תפוחי אדמה אפויים בתנור', 'פירה חלבי', 'לביבות תפוחי אדמה']],
    [/עגבניות|רסק|tomato/, ['שקשוקה ברוטב עגבניות', 'מרק עגבניות ואורז', 'רוטב עגבניות לפסטה']],
    [/חומוס|chickpea/, ['חומוס ביתי', 'חומוס עם פטריות חמות', 'סלט חומוס וירקות']],
    [/עדשים|lentil/, ['מרק עדשים', 'מג׳דרה עדשים ואורז', 'סלט עדשים שחורות']],
    [/שעועית|beans/, ['מרק שעועית', 'שעועית ירוקה מוקפצת בשום', 'צ׳ילי שעועית']],
    [/טופו|tofu/, ['מוקפץ טופו וירקות', 'טופו קריספי בתנור', 'קארי טופו']],
    [/טחינה|tahini/, ['טחינה ביתית עם לימון', 'סלט כרוב בטחינה', 'חציל בטחינה']],
    [/קמח|flour/, ['לחם בית', 'פיצה ביתית', 'עוגת שיש ביתית']],
    [/שיבולת שועל|גרנולה|oats|granola/, ['דייסת שיבולת שועל', 'גרנולה ביתית', 'עוגיות שיבולת שועל']],
    [/שוקולד|קקאו|chocolate|cocoa/, ['עוגת שוקולד ביתית', 'בראוניז', 'שוקו חם ביתי']],
    [/לחם|פיתה|חלה|bread|pita/, ['טוסט מושקע', 'קרוטונים לסלט', 'פודינג לחם']],
    [/בצל|onion/, ['מרק בצל', 'בצל מקורמל לתוספת', 'פשטידת בצל']],
    [/פטריות|mushroom/, ['פסטה פטריות בשמנת', 'מרק פטריות', 'פטריות מוקפצות בשום']],
    [/חציל|eggplant/, ['חציל בטחינה', 'מוסקה חצילים', 'סלט חצילים במיונז']],
    [/קישוא|zucchini/, ['לביבות קישואים', 'מרק קישואים', 'קישואים ממולאים']],
    [/גזר|carrot/, ['מרק גזר ועדשים', 'סלט גזר מרוקאי', 'עוגת גזר']],
    [/תפוחים|תפוח עץ|apple/, ['עוגת תפוחים ביתית', 'תפוחים אפויים בקינמון']],
    [/בננה|banana/, ['לחם בננה', 'שייק בננה', 'פנקייק בננה']],
    [/לימון|lemon/, ['עוגת לימון', 'לימונדה ביתית', 'עוף בלימון']],
    [/זיתים|olive/, ['סלט זיתים', 'מאפה זיתים וגבינה', 'פסטה זיתים ועגבניות']],
    [/תירס|corn/, ['מרק תירס', 'לביבות תירס', 'סלט תירס ומלפפון חמוץ']],
    [/אבוקדו|avocado/, ['גואקמולי ביתי', 'טוסט אבוקדו וביצה', 'סלט אבוקדו']],
    [/סלט|ירקות|מלפפון|חסה|salad/, ['סלט ירקות קצוץ', 'סלט כפרי עם גבינה', 'סלט קינואה וירקות']],
    [/עוגיות|עוגה|וופל|חטיף|במבה|ביסלי|cookies|cake|snack/, ['קינוח כוסות עם פירורי עוגיות', 'כדורי שוקולד ביתיים']],
    [/קפה|coffee/, ['קפה קר ביתי', 'עוגת קפה']],
    [/מיץ|משקה|סודה|juice|drink|soda/, ['שייק פירות מרענן', 'משקה לימונענע ביתי']]
  ];
  function coreName(name) {
    var words = String(name || '')
      .replace(/\d+([.,]\d+)?\s*(גרם|גר|מ"ל|מל|ליטר|ק"ג|יח|יחידות|%|g|ml|l|kg)?/gi, ' ')
      .replace(/["'׳״()\-/]/g, ' ').split(/\s+/).filter(Boolean);
    return words.slice(0, 3).join(' ');
  }
  function recipeIdeas(product) {
    var p = product || {};
    var name = String(p.name || '');
    var cats = (p.categories || []).join(' ');
    if (!name && !cats) return [];
    if (NON_FOOD.test(name) || /(cosmetics|cleaning|hygiene|household)/.test(cats)) return [];
    var hay = (name + ' ' + cats).toLowerCase();
    var titles = [];
    for (var i = 0; i < RECIPE_RULES.length && titles.length < 4; i++) {
      if (RECIPE_RULES[i][0].test(hay)) {
        RECIPE_RULES[i][1].forEach(function (t) {
          if (titles.length < 4 && titles.indexOf(t) < 0) titles.push(t);
        });
      }
    }
    if (!titles.length) {
      var core = coreName(name);
      if (!core) return [];
      titles = ['מתכון עם ' + core, core + ' בתנור', core + ' מהיר לארוחת ערב'];
    }
    return titles.map(function (t) { return { title: t, query: t.indexOf('מתכון') === 0 ? t : 'מתכון ' + t }; });
  }

  global.BayitScan = {
    lookupBarcode: lookupBarcode,
    searchByName: searchByName,
    kashrut: kashrut,
    recipeIdeas: recipeIdeas,
    loadIlIndex: loadIlIndex,
    HECHSHERIM: HECHSHERIM,
    DEFAULT_STANDARDS: DEFAULT_STANDARDS
  };
})(typeof window !== 'undefined' ? window : globalThis);
