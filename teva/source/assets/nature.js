'use strict';
/* קנייה אורגנית — pure nature logic (also unit-tested in Node).
   Tags come from the product name/manufacturer and, when available,
   Open Food Facts labels. A tag means "the name/label says so" —
   never a claim of organic certification we did not verify.
   v1.4: full Hebrew search engine (normalization, synonyms, typo
   tolerance), nature category lexicon, expanded store list. */
(function(root){
const NATURE_FILTERS=[
 {id:'organic',label:'🌿 אורגני'},
 {id:'vegan',label:'טבעוני'},
 {id:'glutenFree',label:'ללא גלוטן'},
 {id:'sugarFree',label:'ללא סוכר'},
 {id:'natural',label:'טבעי'}
];
const TAG_LABEL={organic:'🌿 אורגני',vegan:'טבעוני',glutenFree:'ללא גלוטן',sugarFree:'ללא סוכר',natural:'טבעי'};
function natureTags(name,manuf,labels){
 const text=(' '+(name||'')+' '+(manuf||'')+' ').toLowerCase();
 const lab=(labels||[]).map(x=>String(x).toLowerCase());
 const tags=[];
 const has=(re,labKeys)=>re.test(text)||labKeys.some(k=>lab.some(l=>l===k||l.endsWith(':'+k)));
 if(has(/אורגני|אורגנית|אורגניים|אורגניות|\borganic\b/,['organic','eu-organic','usda-organic']))tags.push('organic');
 if(has(/טבעוני|טבעונית|טבעוניים|\bvegan\b/,['vegan']))tags.push('vegan');
 if(has(/ללא גלוטן|נטול גלוטן|בלי גלוטן|לל["״׳']?ג\b|gluten[\s-]?free/,['gluten-free','no-gluten']))tags.push('glutenFree');
 if(has(/ללא סוכר|ללא תוספת סוכר|בלי סוכר|נטול סוכר|לל["״׳']?ס\b|sugar[\s-]?free|no added sugar/,['no-added-sugar','sugar-free','no-sugar']))tags.push('sugarFree');
 if(has(/טבעי|טבעית|טבעיים|\bnatural\b/,['natural']))tags.push('natural');
 return tags;
}
function matchesNatureFilters(tags,filters){
 if(!filters||!filters.length)return true;
 return filters.every(f=>(tags||[]).includes(f));
}
function natureScore(tags,filters){
 let s=0;
 for(const t of tags||[]){
  s+= (filters&&filters.includes(t))?8:2;
  if(t==='organic')s+=3;
 }
 return s;
}

/* ---------- Hebrew normalization & search ---------- */
const FINAL={'ך':'כ','ם':'מ','ן':'נ','ף':'פ','ץ':'צ'};
function normalizeHe(s){
 let t=String(s==null?'':s).toLowerCase();
 t=t.replace(/[\u0591-\u05C7]/g,''); /* nikud */
 t=t.replace(/לל["״׳']ג/g,'ללא גלוטן').replace(/לל["״׳']ס/g,'ללא סוכר')
    .replace(/ללת["״׳']ס/g,'ללא תוספת סוכר');
 t=t.replace(/[ךםןףץ]/g,c=>FINAL[c]);
 t=t.replace(/["״׳'`]/g,'').replace(/[-–—_/\\.,:;()[\]{}+*=<>|]/g,' ');
 t=t.replace(/\bגר\b/g,'גרם').replace(/\bקג\b/g,'קילו').replace(/\bמל\b/g,'מיליליטר')
    .replace(/\bליטר\b/g,'ליטר').replace(/\bיח\b/g,'יחידות');
 t=t.replace(/\s+/g,' ').trim();
 return t;
}
function tokenizeHe(s){return normalizeHe(s).split(' ').filter(Boolean);}
/* light stem: plural / construct / definite article variants */
function stemHe(w){
 let t=w;
 if(t.length>4&&t.startsWith('ה'))t=t.slice(1);
 if(t.length>4&&(t.endsWith('ימ')||t.endsWith('ות')))t=t.slice(0,-2);
 else if(t.length>3&&t.endsWith('י'))t=t.slice(0,-1);
 if(t.length>3&&t.endsWith('ה'))t=t.slice(0,-1);
 return t;
}
const SYNONYMS={
 'חלב':['משקה'],'משקה':['חלב'],
 'קוואקר':['שיבולת','שועל'],'שיבולת':['קוואקר'],
 'ציה':['צ׳יה'],'מאצה':['מאצ׳ה','מטצ׳ה'],'מאצ׳ה':['מאצה'],
 'סילאן':[],'מייפל':[],'אגבה':[],
 'קקאו':[],'חלבון':[],'פרוביוטיקה':['פרוביוטי'],'פרוביוטי':['פרוביוטיקה'],
 'ויטמינ':['ויטמין'],'ביצי':['ביצים'],'ביצימ':['ביצים'],'ירק':['ירקות'],'פרי':['פירות'],
 'אורגני':['אורגנית','אורגניים'],'אורגנית':['אורגני'],'טבעוני':['טבעונית'],'טבעונית':['טבעוני'],
 'ממרח':['חמאת'],'חמאת':['ממרח'],'גולמית':['גולמי'],'מלאה':['מלא'],'מלא':['מלאה'],
 'quinoa':['קינואה'],'tofu':['טופו'],'tahini':['טחינה'],'almond':['שקדים'],'oat':['שיבולת'],
 'soy':['סויה'],'coconut':['קוקוס'],'chia':['ציה'],'matcha':['מאצה'],'spirulina':['ספירולינה'],
 'tempeh':['טמפה'],'seitan':['סייטן'],'miso':['מיסו'],'maple':['מייפל'],'agave':['אגבה'],
 'cacao':['קקאו'],'granola':['גרנולה'],'lentil':['עדשים'],'lentils':['עדשים'],'beans':['שעועית'],
 'chickpeas':['חומוס'],'spelt':['כוסמין'],'buckwheat':['כוסמת'],'millet':['דוחן'],'flax':['פשתן'],
 'hemp':['המפ'],'organic':['אורגני'],'vegan':['טבעוני'],'gluten':['גלוטן'],'protein':['חלבון'],
 'honey':['דבש'],'dates':['תמרים'],'nuts':['אגוזים'],'seeds':['זרעים'],'flour':['קמח'],
 'rice':['אורז'],'pasta':['פסטה'],'chocolate':['שוקולד'],'yogurt':['יוגורט'],'cheese':['גבינה'],
 'eggs':['ביצים'],'tea':['תה'],'coffee':['קפה'],'vitamin':['ויטמין'],'probiotic':['פרוביוטיקה']
};
function expandQuery(q){
 const toks=tokenizeHe(q);
 const groups=toks.map(t=>{
  const set=new Set([t,stemHe(t)]);
  for(const s of (SYNONYMS[t]||[]))set.add(normalizeHe(s));
  for(const s of (SYNONYMS[stemHe(t)]||[]))set.add(normalizeHe(s));
  return Array.from(set).filter(Boolean);
 });
 return groups;
}
function editDist1(a,b){
 if(a===b)return 0;
 const la=a.length,lb=b.length;
 if(Math.abs(la-lb)>1)return 2;
 let i=0,j=0,d=0;
 while(i<la&&j<lb){
  if(a[i]===b[j]){i++;j++;continue;}
  d++;if(d>1)return 2;
  if(la>lb)i++;else if(lb>la)j++;
  else{ /* substitution or transposition */
   if(a[i+1]===b[j]&&a[i]===b[j+1]){i+=2;j+=2;}else{i++;j++;}
  }
 }
 if(i<la||j<lb)d++;
 return d;
}
/* score one query-token group against product tokens; 0 = no match */
function tokenScore(group,prodToks,prodHay){
 let best=0;
 for(const g of group){
  if(!g)continue;
  if(prodHay===g)return 30;
  for(const p of prodToks){
   if(p===g)best=Math.max(best,20);
   else if(g.length>=3&&p.startsWith(g))best=Math.max(best,14);
   else if(p.length>=3&&g.startsWith(p))best=Math.max(best,10);
   else if(g.length>=4&&p.length>=4&&stemHe(p)===stemHe(g))best=Math.max(best,12);
   else if(g.length>=4&&p.length>=4&&(g[0]===p[0]||g[1]===p[1])&&editDist1(g,p)<=1)best=Math.max(best,8);
  }
  if(best===0&&g.length>=5&&prodHay.includes(' '+g))best=6;
 }
 return best;
}
/* Full query score. Returns -1 when nothing matches.
   All-token match scores far above partial, so exact results lead
   and partial/typo results still appear instead of an empty screen.
   Prepared form (1.5.2): query groups expanded ONCE and product
   hay/tokens precomputed in the index. The old per-product form
   re-expanded the query and re-normalized every name on every
   keystroke — on a phone that froze search completely. */
function matchScorePrepared(groups,qNorm,entry){
 if(!groups.length)return -1;
 if(entry.code&&qNorm===String(entry.code))return 1000;
 let total=0,matched=0;
 for(const g of groups){
  const s=tokenScore(g,entry.toks,entry.hay);
  if(s>0){matched++;total+=s;}
 }
 if(!matched)return -1;
 if(matched===groups.length)total+=60;
 else total+=matched*4-groups.length*2;
 if(entry.nameHay===qNorm)total+=40;
 if(groups.length&&entry.nameToks.length){
  if(groups[0].includes(entry.nameToks[0]))total+=15;
  else if(entry.nameToks[1]&&groups[0].includes(entry.nameToks[1]))total+=8;
 }
 total-=Math.min(10,entry.nameToks.length);
 return total;
}
function prepareEntry(p){
 const hay=normalizeHe((p.name||'')+' '+(p.manuf||'')+' '+(p.code||''));
 const nameHay=normalizeHe(p.name||'');
 return Object.assign({},p,{hay,toks:hay.split(' ').filter(Boolean),
  nameHay,nameToks:nameHay.split(' ').filter(Boolean)});
}
function matchScore(q,name,manuf,code){
 return matchScorePrepared(expandQuery(q),normalizeHe(q),
  prepareEntry({name,manuf,code}));
}

/* ---------- nature categories (lexicon) ---------- */
const CATEGORIES=[
 {id:'grains',label:'דגנים וקינואה',icon:'🌾',kw:['קינואה','כוסמין','שיבולת שועל','קוואקר','אורז מלא','אורז אדום','אורז בסמטי','אורז בר','בורגול','גריס','דוחן','כוסמת','פסטה מלאה','פסטת כוסמין','קוסקוס מלא','לחם מלא','לחם כוסמין','לחם שיפון','פריכיות','קרקר','טורטיה','דגנים מלאים','חיטה מלאה','שעורה','אמרנט','פריקי']},
 {id:'legumes',label:'קטניות',icon:'🫘',kw:['עדשים','שעועית','גרגירי חומוס','חומוס יבש','מאש','אזוקי','אדממה','פול יבש','אפונה יבשה','קטניות','לוביה','תורמוס']},
 {id:'nuts',label:'אגוזים, זרעים ויבשים',icon:'🥜',kw:['אגוז','שקדים','קשיו','פקאן','בוטנים','גרעיני','זרעי','ציה','פשתן','שומשום','חמניה','תמר','צימוק','משמש מיובש','חמוציות','פירות יבשים','ערמונים','צנובר','מקדמיה','ברזיל','המפ','פרג','קימל','קצח']},
 {id:'plant',label:'טופו ותחליפים',icon:'🌱',kw:['טופו','טמפה','סייטן','תחליף בשר','המבורגר טבעוני','שניצל טבעוני','נקניקיות טבעוניות','קבב טבעוני','שווארמה טבעונית','בשר טחון טבעוני','גבינה טבעונית','יוגורט סויה','יוגורט קוקוס','מעדן סויה','מיסו','שמרי בירה','שמרי תזונה','נטורפוד','טבעול']},
 {id:'drinks',label:'משקאות צמחיים',icon:'🥛',kw:['מש סויה','מש שקדים','מש שיבולת','משקה שקדים','משקה סויה','משקה שיבולת','משקה אורז','משקה קוקוס','משקה אגוז','חלב שקדים','חלב סויה','חלב שיבולת','קרם קוקוס','מי קוקוס','אלפרו','דה ברידג']},
 {id:'spreads',label:'ממרחים ושמנים',icon:'🫒',kw:['טחינה','חמאת בוטנים','חמאת שקדים','חמאת אגוז','ממרח','שמן קוקוס','שמן זית','שמן אבוקדו','שמן פשתן','שמן קצח','חומץ תפוחים','חומץ בלסמי','רוטב סויה','טמרי']},
 {id:'sweet',label:'מתוקים טבעיים',icon:'🍯',kw:['דבש','סילאן','מייפל','אגבה','סטיביה','סוכר קוקוס','חרובים','ריבת','ללא תוספת סוכר']},
 {id:'snacks',label:'גרנולה וחטיפים',icon:'🍫',kw:['גרנולה','חטיף אנרגיה','חטיף חלבון','חטיף תמרים','שוקולד מריר','מוזלי','פופקורן','חלבה','עוגיות ללא','וופל ללא','קרקרים']},
 {id:'tea',label:'תה, קפה וקקאו',icon:'🍵',kw:['תה צמחים','תה ירוק','חליטה','חליטת','קפה אורגני','מאצה','קקאו','אבקת חרובים','צאי','רוייבוס','קמומיל','מליסה','היביסקוס']},
 {id:'supp',label:'ויטמינים ותוספים',icon:'💊',kw:['ויטמין','פרוביוטי','ספירולינה','כלורלה','חלבון אפונה','אבקת חלבון','אומגה','מגנזיום','כורכומין','אשווגנדה','מורינגה','קולגן','ברזל','סידן','אבץ','בי 12','b12','תוסף תזונה','אנזימי עיכול']},
 {id:'fresh',label:'טרי אורגני',icon:'🥦',kw:['ביצים אורגניות','ביצי חופש','ירקות אורגניים','פירות אורגניים','נבטים','מיץ סחוט','מיץ טבעי','שייק פירות','שייק טבעי']},
 {id:'baking',label:'קמחים ואפייה',icon:'🍞',kw:['קמח כוסמין','קמח שקדים','קמח קוקוס','קמח טף','קמח אורז','קמח חומוס','קמח עדשים','קמח מלא','קמח שיפון','אבקת אפייה','שמרים יבשים']}
];
const EXCLUDE_RE=/מצופים שוקולד|מצופה שוקולד|בונבוניירה|נקטר|זרעי שקית|ממרח טונה|ממרח סלמון|ריבת חלב|ויטמינציק|קרם עיניים|קצף ניקוי|ניקוי לפנים|תמרוק|פרגית|שייקר|שמפו|מרכך שיער|סבון|קרם גוף|קרם פנים|שפתון|מגבונ|חיתול|מזון כלבים|מזון חתולים|אוכל לכלב|אוכל לחתול|בירה|וודקה|וויסקי|סיגרי|טבק|אבקת כביסה|נוזל כביסה|מרכך כביסה|נוזל כלים|אקונומיקה|מטהר אוויר|דאודורנט|משחת שיניים|מברשת שיניים|תחבושת|טמפון|קונדום|שעווה|צבע שיער|לק לציפורניים/;
const JUNK_RE=/תפוציפס|במבה|ביסלי|דוריטוס|ציטוס|מסטיק|סוכריות גומי|מרשמלו|קולה|ספרייט|פאנטה|משקה אנרגיה|רד בול/;
const _catKw=CATEGORIES.map(c=>({id:c.id,kw:c.kw.map(k=>normalizeHe(k))}));
function classifyNature(name,manuf){
 const hay=' '+normalizeHe((name||'')+' '+(manuf||''))+' ';
 const toks=hay.trim().split(' ');
 if(EXCLUDE_RE.test(name||''))return null;
 const tags=natureTags(name,manuf);
 const explicit=tags.includes('organic')||tags.includes('vegan')||tags.includes('glutenFree')||tags.includes('sugarFree');
 if(JUNK_RE.test(name||'')&&!explicit)return null;
 for(const c of _catKw){
  for(const k of c.kw){
   if(k.includes(' ')){if(hay.includes(k))return c.id;}
   else if(k.length<=4){if(toks.some(t=>t.startsWith(k)))return c.id;}
   else if(hay.includes(k))return c.id;
  }
 }
 if(tags.includes('organic')&&/עגבני|מלפפון|גזר|בצל|חסה|פלפל|קישוא|חציל|בטטה|ברוקולי|כרוב|תפוח|בננה|לימון|אבוקדו|פטריות|שום|סלק|דלעת|ענבים|קיווי|תפוז|אגס|מנגו|אננס|רימון|תות|אוכמניות|דובדבן|משמש|פומלה|אשכולית|קלמנטינה|נבטים|פטרוזיליה|כוסברה|סלרי|כרישה|שומר|ארטישוק|תירס|גמבה|צנון|קולורבי|זנגביל/.test(name||''))return 'fresh';
 if(explicit)return 'other';
 /* natural-tag alone (e.g. "בטעם טבעי") is not enough */
 return null;
}
function isNatureRelevant(name,manuf){return classifyNature(name,manuf)!==null;}
/* Fast prefilter (1.5.2): one regex over the raw name instead of
   classifyNature's ~150 keyword scans. Used before classifying the
   tens of thousands of items in synced PriceFull files — classifying
   all of them on the phone froze the app. A name with none of these
   words cannot classify as nature anyway (explicit tag or category
   keyword is required), so this only skips sure negatives. */
const _escRe=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const QUICK_NATURE_RE=new RegExp(
 'אורגנ|טבעונ|ללא גלוטן|נטול גלוטן|בלי גלוטן|לל["״׳\']?ג|ללא סוכר|ללא תוספת סוכר|בלי סוכר|נטול סוכר|לל["״׳\']?ס|organic|vegan|gluten|sugar[\\s-]?free|'+
 CATEGORIES.flatMap(c=>c.kw).map(_escRe).join('|'),'i');
function isNatureQuick(name,manuf){
 return QUICK_NATURE_RE.test((name||'')+' '+(manuf||''));
}
function categoryById(id){return CATEGORIES.find(c=>c.id===id)||{id:'other',label:'טבע ואורגני',icon:'🌿'};}

/* Nature stores: honest status per store.
   connected = prices really enter the comparison automatically.
   link = official site verified live, but no public price file/API,
          so prices do NOT enter automatically; search there and
          type in a price you saw.
   excluded = deliberately not included at הלל's request. */
const NATURE_STORES=[
 {id:'shufersalgreen',name:'שופרסל גרין',status:'connected',
  statusLabel:'✓ מחוברת מחירים — מחלקת טבע בשופרסל',
  home:'https://www.shufersal.co.il/online/he/',searchTemplate:null,
  note:'מחלקת הטבע והבריאות בתוך סניפי שופרסל. המחירים מקבצי שקיפות המחירים הרשמיים של שופרסל, מסומנים בתאריך.'},
 {id:'nizat',name:'ניצת הדובדבן',status:'connected',
  statusLabel:'● מחירים חיים מהאתר הרשמי',
  home:'https://www.nizat.com',
  searchTemplate:'https://www.nizat.com/productslist.aspx?wsearch={q}&prodfilters=',
  note:'מחירים חיים בתוך האפליקציה מחיפוש האתר הרשמי (מחיר אונליין, מסומן בתאריך).'},
 {id:'tevcastel',name:'טבע קסטל',status:'link',
  statusLabel:'⌕ Wolt — בלי מחיר אוטומטי (תנאי שימוש)',
  home:'https://wolt.com/he/isr/tel-aviv/venue/teva-castel',searchTemplate:null,
  note:'תנאי Wolt והאתר אוסרים משיכה אוטומטית בלי הסכמה בכתב (נבדק 29.12.2026). שם המוצר מועתק לחיפוש ב־Wolt, ומחיר שראית נכנס להשוואה בהזנה מהירה.'},
 {id:'anise',name:'אניס',status:'link',
  statusLabel:'סניפים בלבד — אין מחירים אונליין',
  home:'https://www.anise-teva.co.il',
  searchTemplate:null,
  note:'אין חנות אונליין: 0 מוצרים ומחירים באתר, מבצעים בסניפים בלבד (נבדק 29.12.2026). סניף פתח תקווה בקניון גנים. מחיר שראית בסניף נכנס להשוואה בהזנה מהירה.'},
 {id:'binyamina',name:'טבע מרקט בנימינה',status:'link',
  statusLabel:'⌕ חיפוש ישיר באתר — מחירים שם',
  home:'https://www.binyaminamarket.co.il/',
  searchTemplate:'https://www.binyaminamarket.co.il/?s={q}&post_type=product',
  note:'חנות טבע אונליין עם מחירים וחיפוש מוצרים ישיר.'},
 {id:'eranorgani',name:'ערן אורגני',status:'link',
  statusLabel:'⌕ חיפוש באתר — מחירים שם',
  home:'https://www.eranorgani.co.il',
  searchTemplate:'https://www.google.com/search?q=site%3Aeranorgani.co.il+{q}',
  note:'חנות אורגנית אונליין עם מחירים ציבוריים.'},
 {id:'zest',name:'זסט מעדניית טבע',status:'link',
  statusLabel:'⌕ חיפוש באתר — מחירים שם',
  home:'https://www.zest.co.il',
  searchTemplate:'https://www.google.com/search?q=site%3Azest.co.il+{q}',
  note:'חנות טבע אונליין עם מחירים.'},
 {id:'vegansupplies',name:'מחסני הטבעונות',status:'link',
  statusLabel:'⌕ חיפוש באתר — מחירים שם',
  home:'https://www.vegansupplies.co.il',
  searchTemplate:'https://www.google.com/search?q=site%3Avegansupplies.co.il+{q}',
  note:'סופר טבעוני אונליין עם מחירים.'},
 {id:'zinger',name:'משק זינגר',status:'link',
  statusLabel:'⌕ חיפוש באתר — מכולת אורגנית, מחירים שם',
  home:'https://www.zinger-organic.com',
  searchTemplate:'https://www.google.com/search?q=site%3Azinger-organic.com+{q}',
  note:'מכולת אורגנית אונליין עם מחירים (אומת חי 29.12.26).'},
 {id:'michaeli',name:'משק מיכאלי',status:'link',
  statusLabel:'⌕ חיפוש באתר — ירקות ופירות אורגניים',
  home:'https://michaelio.co.il',
  searchTemplate:'https://www.google.com/search?q=site%3Amichaelio.co.il+{q}',
  note:'משק אורגני, תוצרת טרייה במשלוח עד הבית (אומת חי 29.12.26).'},
 {id:'farmdirect',name:'משק טל דיירקט',status:'link',
  statusLabel:'⌕ חיפוש באתר — אורגני וטבעוני, מחירים שם',
  home:'https://farmdirect.co.il',
  searchTemplate:'https://www.google.com/search?q=site%3Afarmdirect.co.il+{q}',
  note:'חנות משק עם קטגוריית אורגני וטבעוני ומחירים (אומת חי 29.12.26).'},
 {id:'htiveit',name:'חזרה לטבע',status:'link',
  statusLabel:'⌕ חיפוש באתר — צמחי מרפא ותבלינים',
  home:'https://www.htiveit.co.il',
  searchTemplate:'https://www.google.com/search?q=site%3Ahtiveit.co.il+{q}',
  note:'חנות טבע אונליין, צמחי מרפא ותבלינים עם מחירים (אומת חי 29.12.26).'},
 {id:'megozim',name:'ממלכת האגוזים',status:'link',
  statusLabel:'⌕ חיפוש באתר — אגוזים ויבשים, מחירים שם',
  home:'https://m-egozim.co.il',
  searchTemplate:'https://www.google.com/search?q=site%3Am-egozim.co.il+{q}',
  note:'אגוזים, פירות יבשים, קטניות וקמחים אונליין (אומת חי 29.12.26).'},
 {id:'shoval',name:'שובל בשכונה',status:'link',
  statusLabel:'⌕ חיפוש באתר — חנות טבע, מחירים שם',
  home:'https://shovalbashhuna.co.il',
  searchTemplate:'https://www.google.com/search?q=site%3Ashovalbashhuna.co.il+{q}',
  note:'חנות טבע אונליין עם מחירים (אומת חי 29.12.26).'},
 {id:'edenteva',name:'עדן טבע מרקט',status:'excluded',
  statusLabel:'לא נכללת — בבעלות טיב טעם, לפי בקשתך',
  home:null,searchTemplate:null,
  note:'עדן טבע מרקט בבעלות טיב טעם. ביקשת לא לכלול את טיב טעם וקשת טעמים, ולכן גם עדן טבע לא נכללת — לא במחירים ולא בקישורים.'}
];
function natureStoreById(id){return NATURE_STORES.find(s=>s.id===id)||null;}
function storeSearchUrl(store,q){
 if(!store||store.status==='excluded')return null;
 const query=String(q||'').trim();
 if(query&&store.searchTemplate)return store.searchTemplate.replace('{q}',encodeURIComponent(query));
 return store.home;
}
function validManualPrice(price,dateStr){
 const p=Number(price);
 if(!isFinite(p)||p<=0||p>100000)return false;
 if(!/^\d{4}-\d{2}-\d{2}$/.test(String(dateStr||'')))return false;
 const d=new Date(dateStr+'T12:00:00');
 return !isNaN(d)&&d.getTime()<=Date.now()+86400000;
}
const api={NATURE_FILTERS,TAG_LABEL,natureTags,matchesNatureFilters,natureScore,
 NATURE_STORES,natureStoreById,storeSearchUrl,validManualPrice,
 normalizeHe,tokenizeHe,stemHe,expandQuery,matchScore,matchScorePrepared,
 prepareEntry,editDist1,
 CATEGORIES,classifyNature,isNatureRelevant,isNatureQuick,categoryById};
root.NatureLogic=api;
for(const k of Object.keys(api))root[k]=api[k];
if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
