#!/usr/bin/env python3
# משלב את מנוע החיפוש החדש ב-index.html. כל החלפה נבדקת (assert) לפני כתיבה.
import os, re, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
path = os.path.join(ROOT, "assets/index.html")
html = open(path, encoding="utf-8").read()
engine = open(os.path.join(ROOT, "tools/engine.js"), encoding="utf-8").read()

def sub(pattern, repl, name, flags=re.S):
    global html
    new, n = re.subn(pattern, lambda m: repl, html, count=1, flags=flags)
    assert n == 1, f"FAILED: {name}"
    html = new
    print("ok:", name)

# 1) מנוע במקום normHe/lev/searchLocal הישנים
sub(r"/\* Hebrew fuzzy search \*/.*?/\* ================= Navigation / sheets ================= \*/",
    engine + "\nfunction lev(a,b){if(Math.abs(a.length-b.length)>2)return 9;const dp=Array.from({length:a.length+1},(_,i)=>[i]);\n"
    " for(let j=1;j<=b.length;j++)dp[0][j]=j;\n"
    " for(let i=1;i<=a.length;i++)for(let j=1;j<=b.length;j++)\n"
    "  dp[i][j]=Math.min(dp[i-1][j]+1,dp[i][j-1]+1,dp[i-1][j-1]+(a[i-1]===b[j-1]?0:1));\n"
    " return dp[a.length][b.length];}\n"
    "/* ================= Navigation / sheets ================= */", "engine")

# 2) findFood: גם תוצאות חיפוש אחרונות + שחזור מאינדקסים לפי id
sub(r'function findFood\(id\)\{return allFoods\(\)\.find\(f=>f\.id===id\)\|\|Object\.values\(S\.cache\)\.find\(f=>f\.id===id\);\}',
    'function findFood(id){return allFoods().find(f=>f.id===id)||S.cache[id]||lastResults[id]||reconstructFood(id);}\n'
    'function reconstructFood(id){try{\n'
    ' if(id.startsWith("tz_")&&TZIDX){const i=+id.slice(3);if(TZIDX[i])return entryToFood({src:"tz",tz:i,name:TZIDX[i][0]});}\n'
    ' const m=id.match(/^(?:ilx|off)_(\\d+)$/);if(m){const hit=ilLookup(m[1]);\n'
    '  if(hit)return entryToFood({src:"il",code:hit.code,name:hit.name,brand:hit.brand,qty:hit.qty,off:offLookup(m[1])});\n'
    '  const o=offLookup(m[1]);if(o)return entryToFood({src:"off",code:m[1],name:o.name,brand:o.brand,off:o});}\n'
    ' }catch(e){}return null;}', "findFood")

# 3) openAdd: בלי כפתור OFF ידני — החיפוש מאוחד וחי
sub(r'<label>חיפוש בעברית</label>\n <input id="q" type="search" placeholder="למשל: חזה עוף, קוטג, פיתה…" oninput="doSearch\(\)">',
    '<label>חיפוש — שם, מותג או ברקוד</label>\n <input id="q" type="search" placeholder="למשל: קוטג תנובה, גרנולה, חטיף חלבון…" oninput="doSearch()">', "openAdd label")
sub(r' <div id="results"></div>\n <button class="btn ghost block" onclick="searchOFF\(\)">🌍 חיפוש מוצרים ארוזים במאגר העולמי \(Open Food Facts\)</button>\n <p class="muted small">נתוני מוצרים ארוזים: Open Food Facts, רישיון פתוח ODbL\. מאכלים כלליים: ערכים סטנדרטיים ל־100 גרם\.</p>`\);',
    ' <div id="results"></div>\n <div id="results-off"></div>`);', "openAdd off button")

# 4) foodCard: פתיחה חכמה + הוספה ליומן בלחיצה
sub(r" const open=f\.ilIndex\?`lookupBarcode\('\$\{esc\(f\.barcode\)\}'\)`:`productSheet\('\$\{f\.id\}'\)`;",
    " const open=(f.ilIndex&&f.kcal==null)?`lookupBarcode('${esc(f.barcode)}')`:`productSheet('${f.id}')`;", "foodCard open")
sub(r'''  <button class="iconbtn" onclick="toggleFav\('\$\{f\.id\}'\)" aria-label="מועדף">\$\{fav\?"⭐":"☆"\}</button></div>`;\n\}''',
    '''  ${f.kcal!=null?`<button class="btn" style="padding:10px 15px" onclick="quickAddFood('${f.id}')" aria-label="הוספה ליומן">+</button>`:""}
  <button class="iconbtn" onclick="toggleFav('${f.id}')" aria-label="מועדף">${fav?"⭐":"☆"}</button></div>`;
}''', "foodCard quickadd")

# 5) doSearch מאוחד + OFF חי מדובב
sub(r"function doSearch\(\)\{.*?\n\}\nfunction toggleFav",
    '''let offSearchTimer=null,offSearchSeq=0;
function doSearch(){
 const q=(document.getElementById("q")||{}).value||"";
 const box=document.getElementById("results");if(!box)return;
 const offBox=document.getElementById("results-off");if(offBox)offBox.innerHTML="";
 if(offSearchTimer){clearTimeout(offSearchTimer);offSearchTimer=null;}
 let list;
 if(addFilter==="fav")list=S.favorites.map(findFood).filter(Boolean);
 else if(addFilter==="recent")list=S.recent.map(findFood).filter(Boolean);
 else if(addFilter==="mine")list=S.customFoods.slice();
 else if(!q.trim())list=allFoods().filter(f=>!S.excluded.includes(f.id)).slice(0,25);
 else if(/^\\d{8,}$/.test(q.trim())){
  box.innerHTML=`<div class="card" style="text-align:center"><p class="muted">ברקוד <span class="num">${esc(q.trim())}</span></p>
   <button class="btn block" onclick="lookupBarcode('${esc(q.trim())}')">חיפוש המוצר</button></div>`;return;}
 else{
  if(!ILIDX){box.innerHTML='<p class="muted" style="text-align:center">טוען מאגרים…</p>';
   loadILIndex().then(()=>{const q2=(document.getElementById("q")||{}).value||"";if(q2===q)doSearch();});
   list=searchLocal(q);}
  else list=searchUnified(q,30);
 }
 if(q.trim()&&addFilter!=="all"){const ids=new Set(searchUnified(q,60).map(f=>f.id));list=list.filter(f=>ids.has(f.id));}
 box.innerHTML=list.length?list.map(foodCard).join(""):
  `<div class="card" style="text-align:center"><div style="font-size:36px">🔍</div>
   <p class="muted">לא נמצא ״${esc(q.trim())}״. הוסיפו פעם אחת עם תמונה וערכים — ובפעם הבאה יימצא מיד.</p>
   <button class="btn" onclick="customFoodSheet('',document.getElementById('q').value)">+ הוספה מהירה</button></div>`;
 /* עוד מהמאגר העולמי — אוטומטי, בלי כפתור, בלי כפילויות */
 if(q.trim().length>=3&&addFilter==="all"&&!/^\\d+$/.test(q.trim())){
  const seq=++offSearchSeq;
  offSearchTimer=setTimeout(()=>searchOFFLive(q,seq),650);
 }
}
async function searchOFFLive(q,seq){
 const offBox=document.getElementById("results-off");if(!offBox)return;
 try{
  const url="https://world.openfoodfacts.org/cgi/search.pl?search_terms="+encodeURIComponent(q)+
   "&search_simple=1&action=process&json=1&page_size=12&fields="+OFF_FIELDS;
  const res=await fetchT(url,10000);if(!res.ok)return;
  const data=await res.json();
  if(seq!==offSearchSeq)return;
  const shown=new Set(Object.keys(lastResults).map(id=>lastResults[id].barcode).filter(Boolean));
  const items=(data.products||[]).map(offToFood).filter(f=>f&&f.name&&!shown.has(f.barcode));
  if(!items.length)return;
  items.forEach(f=>{lastResults[f.id]=f;});
  offBox.innerHTML='<p class="muted small" style="margin:12px 4px 4px">🌍 עוד מהמאגר העולמי</p>'+items.map(foodCard).join("");
 }catch(e){/* שקט: החיפוש המקומי כבר נתן תוצאות */}
}
function toggleFav''', "doSearch")

# 6) quickAddFood: שומר גם במטמון כדי שאחרונים/מועדפים יעבדו
sub(r" S\.recent=\[f\.id\]\.concat\(S\.recent\.filter\(x=>x!==f\.id\)\)\.slice\(0,20\);\n save\(\);closeSheet\(\);render\(\);toast\(\"נוסף ✓ \"",
    " S.recent=[f.id].concat(S.recent.filter(x=>x!==f.id)).slice(0,20);\n S.cache[f.id]=f;\n save();closeSheet();render();toast(\"נוסף ✓ \"", "quickAdd cache")
sub(r" S\.recent=\[f\.id\]\.concat\(S\.recent\.filter\(x=>x!==f\.id\)\)\.slice\(0,20\);\n save\(\);closeSheet\(\);go\(\"diary\"\)",
    " S.recent=[f.id].concat(S.recent.filter(x=>x!==f.id)).slice(0,20);\n S.cache[f.id]=f;\n save();closeSheet();go(\"diary\")", "addToDiary cache")

# 7) טעינת שלושת האינדקסים + בניית מנוע
sub(r"let ILIDX=null,ilIdxPromise=null;\nfunction loadILIndex\(\)\{.*?\n return ilIdxPromise;\n\}",
    '''let ILIDX=null,OFFIDX=null,TZIDX=null,ilIdxPromise=null;
function loadScriptOnce(src){return new Promise(res=>{
 const sc=document.createElement("script");sc.src=src;
 sc.onload=()=>res(true);sc.onerror=()=>res(false);
 document.head.appendChild(sc);});}
function loadILIndex(){
 if(ILIDX)return Promise.resolve(ILIDX);
 if(ilIdxPromise)return ilIdxPromise;
 ilIdxPromise=Promise.all([loadScriptOnce("il-index.js"),loadScriptOnce("off-index.js"),loadScriptOnce("tzameret.js")])
  .then(()=>{ILIDX=window.IL_INDEX_ITEMS||{};OFFIDX=window.OFF_INDEX||{};TZIDX=window.TZAMERET||[];
   try{buildSearchIndex();}catch(e){}
   return ILIDX;});
 return ilIdxPromise;
}
function offLookup(code){
 if(!OFFIDX)return null;
 for(const v of barcodeVariants(code))if(OFFIDX[v])return OFFIDX[v];
 return null;}''', "loadIndexes")

# 8) ilLookup עם יצרן; הסרת ilSearch הישן (המנוע מגדיר חדש)
sub(r"  const hit=ILIDX\[v\];if\(hit\)return\{code:v,name:hit\[0\],qty:hit\[1\]\|\|0\};",
    "  const hit=ILIDX[v];if(hit)return{code:v,name:hit[0],qty:hit[1]||0,brand:hit[2]||\"\"};", "ilLookup brand")
sub(r"function ilSearch\(q,limit\)\{\n if\(!ILIDX\)return\[\];.*?\n\}\nconst OFF_FIELDS", "const OFF_FIELDS", "remove old ilSearch")
sub(r"function ilFood\(hit\)\{\n return\{id:\"ilx_\"\+hit\.code,barcode:hit\.code,name:hit\.name,brand:\"\",",
    'function ilFood(hit){\n return{id:"ilx_"+hit.code,barcode:hit.code,name:hit.name,brand:hit.brand||"",', "ilFood brand")

# 9) ensureImage: קודם OFF אופליין
sub(r" let url=\"\";\n try\{\n  if\(code\)\{",
    ' let url="";\n try{\n  const offLocal=code?offLookup(code):null;\n  if(offLocal&&offLocal.img)url=offLocal.img;\n  if(!url&&code){', "ensureImage offline")

# 10) הערכת צמרת: קודם אופליין
sub(r"async function tzameretEstimate\(name\)\{",
    '''function tzEstimateLocal(name){
 if(!TZIDX||!TZIDX.length)return null;
 const stop=new Set(["גרם","מל","ליטר","קג","יח","יחידות","מארז","בטעם","עם","של","אורגני","טבעי"]);
 const words=queryToks(name).filter(w=>w.length>1&&!/^\\d+$/.test(w)&&!stop.has(w)).slice(0,3);
 if(!words.length)return null;
 const hits=tzSearch(words.join(" "),5);
 return hits.length?hits[0]:null;}
async function tzameretEstimate(name){
 const local=tzEstimateLocal(name);if(local)return local;''', "tz estimate local")

# 11) lookupBarcode: OFF אופליין מיידי, מועמדי קידומת, הוספה מהירה
sub(r" await loadILIndex\(\);\n const il=ilLookup\(code\);",
    ''' await loadILIndex();
 const il=ilLookup(code);
 const offLocal=offLookup(code);
 if(offLocal&&offLocal.kcal!=null){
  const f=entryToFood({src:il?"il":"off",code:code,name:il?il.name:offLocal.name,
   brand:(il&&il.brand)||offLocal.brand||"",qty:il?il.qty:0,off:offLocal});
  if(S.imgCache[code])f.image=S.imgCache[code];
  S.cache[f.id]=f;if(f.image)S.imgCache[code]=f.image;save();
  productSheet(f.id);return;
 }''', "lookup offline OFF")
sub(r" if\(il\)\{\n  const f=ilFood\(il\);f\.barcode=code;",
    "  if(il){\n  const f=ilFood(il);f.barcode=code;\n  if(offLocal){f.image=offLocal.img||f.image;if(offLocal.kcal!=null){f.kcal=offLocal.kcal;f.protein=offLocal.p;f.carbs=offLocal.c;f.fat=offLocal.f;f.source=\"Open Food Facts + מאגר ישראלי\";}}", "lookup merge offLocal")
# מועמדי קידומת לפני מסך לא-נמצא
sub(r" sheet\(`<div style=\"text-align:center\"><div style=\"font-size:52px\">📦</div>\n  <h2>המוצר לא נמצא במאגרים</h2>",
    ''' const prefixHits=barcodePrefixCandidates(code);
 if(prefixHits.length){
  sheet(`<div style="text-align:center"><div style="font-size:44px">⚖️</div>
   <h2>מוצר שקיל?</h2>
   <p class="muted">הברקוד <span class="num">${esc(code)}</span> לא נמצא בדיוק, אבל אלה מוצרים דומים מהמאגר:</p></div>
   ${prefixHits.map(foodCard).join("")}
   <button class="btn block" style="margin-top:12px" onclick="customFoodSheet('${esc(code)}')">+ הוספת המוצר עם תמונה</button>
   <button class="btn ghost block" style="margin-top:10px" onclick="closeSheet()">ביטול</button>`);
  return;
 }
 sheet(`<div style="text-align:center"><div style="font-size:52px">📦</div>
  <h2>המוצר לא נמצא במאגרים</h2>''', "prefix candidates")
sub(r"async function notFoundSearch\(\)\{",
    '''function barcodePrefixCandidates(code){
 if(!ILIDX||code.length<10)return[];
 const out=[];
 for(const len of [8,7,9]){
  const pre=code.slice(0,len);
  for(const c in ILIDX)if(c.startsWith(pre)&&c!==code){
   out.push(entryToFood({src:"il",code:c,name:ILIDX[c][0],brand:ILIDX[c][2]||"",qty:ILIDX[c][1]||0,off:offLookup(c)}));
   if(out.length>=6)return out;}
  if(out.length)return out;
 }
 return out;}
async function notFoundSearch(){''', "prefix fn")
# notFoundSearch מאוחד
sub(r" await loadILIndex\(\);\n const il=ilSearch\(q,15\);\n let html=il\.length\?il\.map\(foodCard\)\.join\(\"\"\):\"\";",
    " await loadILIndex();\n const il=searchUnified(q,15);\n let html=il.length?il.map(foodCard).join(\"\"):\"\";", "notFound unified")
sub(r" const est=await tzameretEstimate\(q\);\n if\(est\)\{S\.cache\[est\.id\]=est;save\(\);html\+=foodCard\(est\);\}",
    " /* צמרת כבר בתוך החיפוש המאוחד */", "notFound tz dup")

# 12) הוספה ידנית: מילוי הערכה מצמרת + שמירה במטמון ברקוד
sub(r' <button class="btn block" style="margin-top:18px" onclick="saveCustomFood\(\)">שמירה במאגר שלי ✓</button>`\);',
    ''' <button class="btn ghost block" style="margin-top:14px" onclick="fillEstimate()">🥗 מילוי ערכים משוערים לפי שם (צמרת)</button>
 <p class="muted small" id="cf-est-note"></p>
 <button class="btn block" style="margin-top:10px" onclick="saveCustomFood()">שמירה במאגר שלי ✓</button>`);
 loadILIndex();''', "custom estimate btn")
sub(r"function cfPhoto\(input\)\{",
    '''async function fillEstimate(){
 const name=document.getElementById("cf-name").value.trim();
 if(!name){toast("כתבו קודם שם מוצר");return;}
 await loadILIndex();
 const est=tzEstimateLocal(name)||await tzameretEstimate(name);
 const note=document.getElementById("cf-est-note");
 if(!est){if(note)note.textContent="לא נמצא מוצר דומה בצמרת — מלאו מהתווית.";return;}
 document.getElementById("cf-kcal").value=Math.round(est.kcal);
 document.getElementById("cf-p").value=est.protein??"";
 document.getElementById("cf-c").value=est.carbs??"";
 document.getElementById("cf-f").value=est.fat??"";
 if(note)note.innerHTML="הערכה לפי ״"+esc(est.name)+"״ (צמרת) — לא מהתווית. תקנו אם צריך.";
}
function cfPhoto(input){''', "fillEstimate")
sub(r" S\.customFoods\.unshift\(f\);if\(f\.barcode&&f\.image\)S\.imgCache\[f\.barcode\]=f\.image;save\(\);",
    " S.customFoods.unshift(f);if(f.barcode&&f.image)S.imgCache[f.barcode]=f.image;S.cache[f.id]=f;save();", "custom cache")

# 13) רכיבי מנה + צמרת ידני: מאוחד/אופליין
sub(r" const list=q\.trim\(\)\?searchLocal\(q\)\.slice\(0,8\):\[\];",
    " const list=q.trim()?(ILIDX?searchUnified(q,24).filter(f=>f.kcal!=null).slice(0,8):searchLocal(q).slice(0,8)):[];\n if(q.trim()&&!ILIDX)loadILIndex().then(()=>compSearch());", "compSearch unified")
sub(r"async function searchNational\(\)\{const q=\(document\.getElementById\(\"q\"\)\|\|\{\}\)\.value\|\|\"\";if\(!q\.trim\(\)\)\{toast\(\"כתבו שם מאכל\"\);return;\}\n const box=document\.getElementById\(\"results\"\);box\.innerHTML='<p class=\"muted\" style=\"text-align:center\">מחפש במאגר צמרת…</p>';",
    '''async function searchNational(){const q=(document.getElementById("q")||{}).value||"";if(!q.trim()){toast("כתבו שם מאכל");return;}
 const box=document.getElementById("results");
 await loadILIndex();
 const local=tzSearch(q,20);
 if(local.length){box.innerHTML=local.map(foodCard).join("");return;}
 box.innerHTML='<p class="muted" style="text-align:center">מחפש במאגר צמרת…</p>';''', "searchNational offline")

# 14) מקורות נתונים + גרסה
sub(r"זיהוי ברקוד: מאגר מוצרים ישראלי מובנה באפליקציה, שנבנה מקבצי שקיפות המחירים הרשמיים של הרשתות \(שם מוצר לפי ברקוד\)\.",
    "זיהוי ברקוד ושם: מאגר מוצרים ישראלי מובנה, מקבצי שקיפות המחירים הרשמיים של הרשתות (שם + יצרן לפי ברקוד), מעודכן 29 בדצמבר 2026. מוצרי Open Food Facts המסומנים ישראל מוטמעים עם ערכים ותמונות.", "about sources")
sub(r'const APP_VERSION="1\.5\.1";', 'const APP_VERSION="1.6.0";', "version name")
sub(r"const APP_VERSION_CODE=15;", "const APP_VERSION_CODE=16;", "version code")

open(path, "w", encoding="utf-8").write(html)
print("WROTE", len(html))
