'use strict';
/* קנייה אורגנית — pure nature logic (also unit-tested in Node).
   Tags come from the product name/manufacturer and, when available,
   Open Food Facts labels. A tag means "the name/label says so" —
   never a claim of organic certification we did not verify. */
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
 if(has(/ללא גלוטן|נטול גלוטן|בלי גלוטן|gluten[\s-]?free/,['gluten-free','no-gluten']))tags.push('glutenFree');
 if(has(/ללא סוכר|ללא תוספת סוכר|בלי סוכר|נטול סוכר|sugar[\s-]?free|no added sugar/,['no-added-sugar','sugar-free','no-sugar']))tags.push('sugarFree');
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
/* Nature stores: honest status per store.
   connected = prices really enter the comparison automatically.
   link = official site verified live 2026-12-21, but no public price
          file/API, so prices do NOT enter automatically; the user can
          search there and type in a price they saw.
   excluded = deliberately not included at הלל's request. */
const NATURE_STORES=[
 {id:'shufersalgreen',name:'שופרסל גרין',status:'connected',
  statusLabel:'✓ מחוברת מחירים — בתוך קבצי שופרסל',
  home:'https://www.shufersal.co.il/online/he/',searchTemplate:null,
  note:'מותג הבריאות ומתחמי גרין של שופרסל. מוצרי גרין נמצאים בקבצי שקיפות המחירים של שופרסל, ולכן המחירים שלהם נכנסים להשוואה אוטומטית כמו כל מוצר שופרסל.'},
 {id:'nizat',name:'ניצת הדובדבן',status:'link',
  statusLabel:'⌕ חיפוש באתר הרשמי — מחירים שם, לא נכנסים אוטומטית',
  home:'https://www.nizat.com',
  searchTemplate:'https://www.google.com/search?q=site%3Anizat.com+{q}',
  note:'חנות אונליין עם מחירים ציבוריים באתר הרשמי (אומת חי 21.12.26: עמודי מוצר עם מחיר). אין קובץ שקיפות/API ציבורי, ולכן לא מושכים מחיר אוטומטית בלי לגירוד את האתר. הכפתור פותח חיפוש מוכן בעמודי המוצרים של ניצת; ראית מחיר — הזן אותו מהר והוא ייכנס להשוואה.'},
 {id:'tevcastel',name:'טבע קסטל',status:'link',
  statusLabel:'⌕ חיפוש בחנות טבע קסטל ב־Wolt — מחירים שם',
  home:'https://wolt.com/he/isr/tel-aviv/venue/teva-castel',searchTemplate:null,
  note:'באתר הרשמי אין חנות מחירים, אבל טבע קסטל מוכרת ב־Wolt עם מחירים ציבוריים (אומת חי 21.12.26). הכפתור פותח את חנות טבע קסטל ב־Wolt ושם המוצר מועתק להדבקה בחיפוש שם. המחיר לא נכנס אוטומטית — הזן אותו מהר והוא ייכנס להשוואה.'},
 {id:'anise',name:'אניס',status:'link',
  statusLabel:'⌕ חיפוש באתר הרשמי — מבצעים וסניפים',
  home:'https://www.anise-teva.co.il',
  searchTemplate:'https://anise-teva.co.il/?s={q}',
  note:'האתר הרשמי חי עם סניפים ומבצעי חודש עם מחירים (אומת חי 21.12.26), אבל אין חנות מוצרים עם מחיר לכל מוצר ואין קובץ שקיפות. הכפתור פותח חיפוש מוכן באתר אניס; מחיר שראית במבצע או בסניף הזן מהר והוא ייכנס להשוואה.'},
 {id:'binyamina',name:'טבע מרקט בנימינה',status:'link',
  statusLabel:'⌕ חיפוש ישיר באתר — מחירים שם, לא נכנסים אוטומטית',
  home:'https://www.binyaminamarket.co.il/',
  searchTemplate:'https://www.binyaminamarket.co.il/?s={q}&post_type=product',
  note:'חנות אונליין חיה עם מחירים באתר (אומת חי). החיפוש פותח ישירות את חיפוש המוצרים באתר הרשמי עם השאילתה מוכנה. אין קובץ שקיפות/API ציבורי, לכן המחיר לא נכנס אוטומטית — הזן אותו מהר והוא ייכנס להשוואה.'},
 {id:'eranorgani',name:'ערן אורגני',status:'link',
  statusLabel:'⌕ חיפוש באתר — מחירים שם, לא נכנסים אוטומטית',
  home:'https://www.eranorgani.co.il',
  searchTemplate:'https://www.google.com/search?q=site%3Aeranorgani.co.il+{q}',
  note:'חנות אורגנית אונליין עם מחירים ציבוריים באתר (אומת חי 21.12.26). הכפתור פותח חיפוש מוכן בעמודי ערן אורגני; מחיר שראית הזן מהר והוא ייכנס להשוואה.'},
 {id:'zest',name:'זסט מעדניית טבע',status:'link',
  statusLabel:'⌕ חיפוש באתר — מחירים שם, לא נכנסים אוטומטית',
  home:'https://www.zest.co.il',
  searchTemplate:'https://www.google.com/search?q=site%3Azest.co.il+{q}',
  note:'חנות טבע אונליין עם מחירים באתר. הכפתור פותח חיפוש מוכן בעמודי זסט; מחיר שראית הזן מהר והוא ייכנס להשוואה.'},
 {id:'vegansupplies',name:'מחסני הטבעונות',status:'link',
  statusLabel:'⌕ חיפוש באתר — מחירים שם, לא נכנסים אוטומטית',
  home:'https://www.vegansupplies.co.il',
  searchTemplate:'https://www.google.com/search?q=site%3Avegansupplies.co.il+{q}',
  note:'סופר טבעוני אונליין עם מחירים באתר. הכפתור פותח חיפוש מוכן בעמודי מחסני הטבעונות; מחיר שראית הזן מהר והוא ייכנס להשוואה.'},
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
 NATURE_STORES,natureStoreById,storeSearchUrl,validManualPrice};
root.NatureLogic=api;
for(const k of Object.keys(api))root[k]=api[k];
if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
