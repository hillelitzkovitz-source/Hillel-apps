'use strict';
/* Build built-in nature catalog (assets/catalog.js).
   Sources (legal, no invented prices — catalog carries NO prices):
   1. Live Shufersal price-transparency PriceFull files from 27 stores
      across Israel (fetched 2026-12-29, /tmp/shuf_union.json).
   2. Israeli barcode index from תזונה חכמה (37,752 products, built
      2026-12-20 from official price-transparency files).
   Filtered by the nature lexicon in assets/nature.js.
   Generic entries (gen:*) are product types sold in nature stores
   with no single barcode — labeled generic in-app, never priced. */
const fs=require('fs');
const N=require('../assets/nature.js');
const union=JSON.parse(fs.readFileSync('/tmp/shuf_union.json','utf8'));
const ilSrc=fs.readFileSync(process.env.HOME+'/workspace/nutrition-app-apk/assets/il-index.js','utf8');
const il=JSON.parse(ilSrc.slice(ilSrc.indexOf('{'),ilSrc.lastIndexOf('}')+1));
const byCode=new Map();
function add(code,name,manuf,qty,unit){
 code=String(code||'').trim();name=String(name||'').trim();
 if(!code||!name||name.length<3)return;
 const cat=N.classifyNature(name,manuf||'');
 if(!cat)return;
 const prev=byCode.get(code);
 const row=[code,name,manuf||'',qty||'',unit||'',cat];
 if(!prev||(row[2]&&!prev[2])||name.length>prev[1].length)byCode.set(code,row);
}
for(const code of Object.keys(union)){
 const i=union[code];
 add(code,i.ItemName,i.ManufacturerName||i.ManufacturerItemDescription||'',
     i.Quantity||'',i.UnitOfMeasure||'');
}
let ilAdded=0;
for(const code of Object.keys(il)){
 const before=byCode.has(code);
 add(code,il[code][0],'',il[code][1]||'','');
 if(!before&&byCode.has(code))ilAdded++;
}
/* generic product types + fresh organic produce (no barcode claimed) */
const GENERIC=[
 ['טמפה','plant'],['מיסו','plant'],['יוגורט סויה','plant'],['יוגורט קוקוס','plant'],
 ['גבינה טבעונית','plant'],['מאצ׳ה','tea'],['כלורלה','supp'],['ספירולינה','supp'],
 ['חלבון אפונה','supp'],['פרוביוטיקה','supp'],['שמרי תזונה','plant'],
 ['חלב שקדים','drinks'],['חלב שיבולת שועל','drinks'],['חלב קוקוס','drinks'],
 ['חמאת שקדים','spreads'],['חמאת אגוזי לוז','spreads'],['שמן אבוקדו','spreads'],
 ['קמח טף','baking'],['קמח שקדים','baking'],['זרעי המפ','nuts'],['אגוזי ברזיל','nuts'],
 ['תה צמחים','tea'],['קפה אורגני','tea'],['חטיפי אנרגיה','snacks'],
 ['ירקות אורגניים','fresh'],['פירות אורגניים','fresh'],['ביצים אורגניות','fresh'],
 ['עגבניות אורגניות','fresh'],['מלפפונים אורגניים','fresh'],['חסה אורגנית','fresh'],
 ['גזר אורגני','fresh'],['בצל אורגני','fresh'],['תפוחי אדמה אורגניים','fresh'],
 ['פלפלים אורגניים','fresh'],['קישואים אורגניים','fresh'],['חצילים אורגניים','fresh'],
 ['בטטה אורגנית','fresh'],['ברוקולי אורגני','fresh'],['כרובית אורגנית','fresh'],
 ['תפוחים אורגניים','fresh'],['בננות אורגניות','fresh'],['לימונים אורגניים','fresh'],
 ['אבוקדו אורגני','fresh'],['נבטים','fresh'],['עלי בייבי אורגניים','fresh'],
 ['פטריות אורגניות','fresh'],['שום אורגני','fresh'],['סלק אורגני','fresh']
];
for(const [name,cat] of GENERIC){
 const code='gen:'+N.normalizeHe(name).replace(/ /g,'-');
 if(!byCode.has(code))byCode.set(code,[code,name,'','','',cat]);
}
const rows=Array.from(byCode.values()).sort((a,b)=>a[5].localeCompare(b[5])||a[1].localeCompare(b[1],'he'));
const byCat={};for(const r of rows)byCat[r[5]]=(byCat[r[5]]||0)+1;
console.log('catalog',rows.length,'il-index added',ilAdded,byCat);
const out='/* Built-in nature catalog: [code,name,manuf,qty,unit,cat]. '+
 'No prices here — prices are live (Shufersal Green transparency files) '+
 'or manual. Built 2026-12-29 from live Shufersal PriceFull (27 stores) '+
 '+ Israeli barcode index, filtered by nature lexicon. gen:* = generic '+
 'product type, no barcode. */\nwindow.NATURE_CATALOG='+
 JSON.stringify(rows)+';\n';
fs.writeFileSync(__dirname+'/../assets/catalog.js',out);
console.log('bytes',out.length);
