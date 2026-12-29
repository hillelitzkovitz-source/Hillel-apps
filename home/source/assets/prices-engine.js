/* ============================================================
   בית — מנוע מחירים מוטמע (prices-engine.js)
   חולץ והותאם מ״שווה״ (~/workspace/prices-app-apk/assets/app.js v2.4.0):
   רק הליבה — רשתות, קבצי שקיפות מחירים, מבצעים, גילוי סניפים קרובים.
   בלי UI, בלי כיסוי ארצי, בלי התראות רקע.

   שימוש:
     BayitPrices.init({onStatus:function(st){ ... }});
     BayitPrices.ensureSynced();            // לא חוסם את ה־UI
     var offers = BayitPrices.offers('7290000000000'); // ממוין מהזול
     var best   = BayitPrices.cheapest(code);          // או null
     var hits   = BayitPrices.search('חלב תנובה', 30);
     BayitPrices.setLocation(lat, lon, 'המיקום שלי');
     BayitPrices.refresh();                 // סנכרון כפוי
     var st = BayitPrices.status();

   דרישות גשר נייטיב (MainActivity): window.AndroidBridge עם
   feedList(adapter, username, storeId, cbId),
   feedStores(adapter, username, url, cbId),
   feedSyncStore(adapter, username, priceUrl, promoUrl, cbId) —
   כל אחד מחזיר תוצאה דרך window.__feedChunk(cbId, base64, isLast),
   בדיוק כמו ב״שווה״ (FeedClient.java).

   הערות:
   - טיב טעם וקשת טעמים אינן כאן ולעולם לא ייכנסו (בקשת הלל).
   - סופר טל ושירה מרקט: adapter 'none' — לא מפרסמות קבצי מחירים
     לפי חוק, ולכן אין להן מחירים; מופיעות בסטטוס עם הסבר.
   - ברירת מחדל: פתח תקווה–גבעת שמואל (32.088, 34.852), רדיוס 5 ק״מ.
   - מטמון: IndexedDB בשם 'bayit-prices' + מטא־דאטה ב־localStorage.
   - offers(): price = מחיר רגיל; effPrice = מחיר אפקטיבי ליחידה אחת
     (המיון לפיו); promoPrice = מחיר ליחידה כשקונים promoMinQty יחידות
     במבצע הטוב ביותר (למשל 2 ב־₪20 => promoPrice 10, promoMinQty 2),
     או null אם אין מבצע; promoLabel = תיאור המבצע.
   - distKm עלול להיות null (סניף שנגזר משם קובץ בלי נתוני מיקום) —
     סניף כזה נכלל בתוצאות כמו ב״שווה״; ה־UI צריך להציג ״מרחק לא ידוע״.
   ============================================================ */
(function(){
'use strict';
var root=(typeof window!=='undefined')?window:globalThis;

/* ---------- chains (מ״שווה״; בלי טיב טעם/קשת טעמים — לעולם) ---------- */
const CHAINS=[
 {id:'shufersal',name:'שופרסל (כולל יש/דיל/BE)',adapter:'shufersal',username:'',color:'#e31837'},
 {id:'rami',name:'רמי לוי',adapter:'cerberus',username:'RamiLevi',color:'#0057a8'},
 {id:'yochananof',name:'יוחננוף',adapter:'cerberus',username:'yohananof',color:'#f26522'},
 {id:'osherad',name:'אושר עד',adapter:'cerberus',username:'osherad',color:'#7a1f2b'},
 {id:'victory',name:'ויקטורי',adapter:'laib',username:'7290696200003|victory',color:'#d22630'},
 {id:'carrefour',name:'קרפור / מגה',adapter:'carrefour',username:'',color:'#004b93'},
 {id:'hazihinam',name:'חצי חינם',adapter:'hazihinam',username:'',color:'#e87722'},
 {id:'mahsanei',name:'מחסני השוק',adapter:'laib',username:'7290661400001|mshuk',color:'#f5a800'},
 {id:'shefa',name:'שפע ברכת השם',adapter:'bina',username:'shefabirkathashem',color:'#1e8449'},
 {id:'meshnat',name:'משנת יוסף',adapter:'bina',username:'ktshivuk',color:'#6e5100'},
 {id:'superbareket',name:'סופר ברקת',adapter:'bina',username:'superbareket',color:'#117a65'},
 {id:'hetcohen',name:'ח. כהן',adapter:'laib',username:'7290455000004|hcohen',color:'#00594f'},
 {id:'freshmarket',name:'פרש מרקט',adapter:'cerberus',username:'freshmarket',color:'#00a651'},
 {id:'stopmarket',name:'סטופ מרקט',adapter:'cerberus',username:'Stop_Market',color:'#ed1c24'},
 {id:'doralon',name:'דור אלון',adapter:'cerberus',username:'doralon',color:'#009444'},
 {id:'politzer',name:'פוליצר',adapter:'cerberus',username:'politzer',color:'#1b4f72'},
 {id:'salach',name:'סאלח דבאח',adapter:'cerberus',username:'SalachD|12345',color:'#922b21'},
 {id:'yellow',name:'ילו',adapter:'cerberus',username:'Paz_bo|paz468',color:'#f1c40f'},
 {id:'kingstore',name:'קינג סטור',adapter:'bina',username:'kingstore',color:'#7d6608'},
 {id:'maayan2000',name:'מעיין 2000',adapter:'bina',username:'maayan2000',color:'#2e86c1'},
 {id:'shukhayir',name:'שוק העיר',adapter:'bina',username:'shuk-hayir',color:'#ca6f1e'},
 {id:'supersapir',name:'סופר ספיר',adapter:'bina',username:'supersapir',color:'#2471a3'},
 {id:'zol',name:'זול ובגדול',adapter:'bina',username:'zolvebegadol',color:'#c0392b'},
 {id:'citymarket',name:'סיטי מרקט',adapter:'bina',username:'citymarketkiryatgat',color:'#16a085'},
 {id:'superpharm',name:'סופר פארם',adapter:'superpharm',username:'',color:'#e6007e'},
 {id:'goodpharm',name:'גוד פארם',adapter:'bina',username:'goodpharm',color:'#00a19a'},
 {id:'wolt',name:'וולט מרקט',adapter:'wolt',username:'',color:'#009de0'},
 {id:'supertal',name:'סופר טל',adapter:'none',username:'',color:'#f39c12',note:'רשת שכונתית קטנה — לא נמצאה ברשימת הרשתות שמפרסמות קבצי מחירים לפי חוק, ולכן אין לה מחירים באפליקציה.'},
 {id:'shira',name:'שירה מרקט',adapter:'none',username:'',color:'#8e44ad',note:'לא נמצאה ברשימת הרשתות שמפרסמות קבצי מחירים לפי חוק (כ־9 סניפים), ולכן אין לה מחירים באפליקציה.'},
 {id:'nativ',name:'נתיב החסד',adapter:'nativ',username:'',color:'#5d6d7e',note:'מפרסמת קבצי מחירים ב־app.netiv-hesed.com.'}
];
const chainById=id=>CHAINS.find(c=>c.id===id)||{id:id||'',name:'רשת',adapter:'none',username:'',color:'#888'};
/* סדר סנכרון: קודם רשתות שעבדו בוודאות על המכשיר של הלל (אבחון 21.12,
   17 רשתות ✓ כולל שופרסל/ויקטורי/קרפור/חצי חינם/מחסני השוק/סופר פארם),
   אחר כך רשתות bina, אחר כך השאר, ו־Cerberus (רמי לוי/יוחננוף/אושר עד
   וחברותיהן) אחרונות — כשל שלהן לא חוסם אף אחת אחרת. */
const PRIORITY=['shufersal','victory','carrefour','hazihinam','mahsanei','superpharm',
 'shefa','meshnat','superbareket','kingstore','maayan2000','shukhayir','supersapir','zol','citymarket','goodpharm',
 'hetcohen','nativ','wolt',
 'rami','yochananof','osherad','freshmarket','stopmarket','doralon','politzer','salach','yellow'];
function syncOrder(){
 const out=PRIORITY.map(chainById).filter(c=>c.adapter!=='none');
 for(const c of CHAINS)if(c.adapter!=='none'&&!out.includes(c))out.push(c);
 return out;
}
const REMOVED_CHAINS=['tivtaam','keshet','cofix','superyuda'];

/* ---------- state (מטא־דאטה בלבד; קטלוגים ב־IndexedDB) ---------- */
const LS_KEY='bayit-prices-v1';
const FRESH_MS=12*3600*1000;      /* מטמון טרי: עד 12 שעות */
const REVALIDATE_MS=3600*1000;    /* מעל שעה: רענון ברקע בלי לחסום */
let M={loc:{lat:32.088,lon:34.852,label:'פתח תקווה–גבעת שמואל'},
 radiusKm:5,stores:[],chainStatus:{},lastDiscover:0,nationStores:{},nationPaused:false};
let catalogs={}; /* storeKey -> {chainId,storeName,city,address,subchain,storeId,distKm,syncedAt,items:Map,promos,promosByCode:Map} */
let onStatusCb=null, syncing=false, syncPromise=null, loadPromise=null, lastAttemptAt=0;
let chainPool={}, nationIndex=new Map(), nationSyncing=false, nationDone=0, nationTotal=0, nationMsg='', nationStop=false;
let _indexCache=null,_lastInvalidate=0,_invalidateTimer=null,_statusCache=null,_statusAt=0;
let _universe=null,_lastUniverseRefresh=0,_missingStores=[],_lastError=null;
try{_lastError=JSON.parse(localStorage.getItem('bayit-prices-lasterr')||'null');}catch(e){}
function recordError(where,e){
 _lastError={where:where||'',msg:String((e&&e.message)||e||'שגיאה'),at:Date.now()};
 try{localStorage.setItem('bayit-prices-lasterr',JSON.stringify(_lastError));}catch(x){}
 _statusCache=null;
}
/* המאגר לא נמחק בכל סנכרון — נבנה פעם אחת ומתווסף בהדרגה (29.12) */
function invalidateIndex(){_indexCache=null;_statusCache=null;_lastInvalidate=Date.now();}
function invalidateIndexThrottled(){_statusCache=null;_lastInvalidate=Date.now();
 if(Date.now()-_lastUniverseRefresh>15000){_lastUniverseRefresh=Date.now();
  mergeNationIntoUniverse();notify();}}
function loadMeta(){
 try{
  const raw=(typeof localStorage!=='undefined')&&localStorage.getItem(LS_KEY);
  if(raw)M=Object.assign(M,JSON.parse(raw));
 }catch(e){}
 /* ניקוי הגנתי: רשתות שהוסרו לא יחזרו מהמטמון */
 M.stores=(M.stores||[]).filter(st=>!REMOVED_CHAINS.includes(st.chainId));
 for(const st of M.stores)relabelStore(st);
 /* מיגרציה 2.3.3: כמו שווה — מוחקים אינדקס/רשימת סניפים/מצב ישנים
    עם ״סניף <מספר>״, נבנים מחדש בסנכרון הבא. */
 if((M.dataVersion||0)<3){M.dataVersion=3;M.nationStores={};M.chainStatus={};
  try{localStorage.setItem('bayit-rebuild-nation','1');}catch(e){}}
 for(const k of Object.keys(M.nationStores||{}))relabelStore(M.nationStores[k]);
 for(const id of Object.keys(M.chainStatus||{})){
  const cs=M.chainStatus[id];
  if(cs&&cs.storeName)cs.storeName=storeLabel({storeName:cs.storeName});}
 for(const id of REMOVED_CHAINS)delete M.chainStatus[id];
 for(const id of Object.keys(M.chainStatus||{}))
  if(M.chainStatus[id]&&M.chainStatus[id].state==='working')
   M.chainStatus[id]={state:'idle',msg:'',at:M.chainStatus[id].at||0};
}
let _saveTimer=null;
function saveMetaNow(){clearTimeout(_saveTimer);_saveTimer=null;
 try{if(typeof localStorage!=='undefined')localStorage.setItem(LS_KEY,JSON.stringify(M));}catch(e){}}
function saveMeta(){if(_saveTimer)return;_saveTimer=setTimeout(saveMetaNow,800);}

/* ---------- IndexedDB משלנו: bayit-prices ---------- */
const idb={db:null,
 open(){return new Promise((res,rej)=>{
  if(this.db)return res(this.db);
  if(typeof indexedDB==='undefined')return rej(new Error('IndexedDB לא זמין'));
  const r=indexedDB.open('bayit-prices',1);
  r.onupgradeneeded=()=>r.result.createObjectStore('catalogs');
  r.onsuccess=()=>{this.db=r.result;res(this.db);};
  r.onerror=()=>rej(r.error);});},
 async put(k,v){const db=await this.open();return new Promise((res,rej)=>{
  const tx=db.transaction('catalogs','readwrite');tx.objectStore('catalogs').put(v,k);
  tx.oncomplete=res;tx.onerror=()=>rej(tx.error);});},
 async get(k){const db=await this.open();return new Promise((res,rej)=>{
  const rq=db.transaction('catalogs').objectStore('catalogs').get(k);
  rq.onsuccess=()=>res(rq.result);rq.onerror=()=>rej(rq.error);});},
 async del(k){try{const db=await this.open();return new Promise(res=>{
  const tx=db.transaction('catalogs','readwrite');tx.objectStore('catalogs').delete(k);
  tx.oncomplete=res;tx.onerror=res;});}catch(e){}}
};
function hydrate(st,raw){
 const items=new Map(),promosByCode=new Map();
 for(const a of raw.items||[])items.set(a[0],{code:a[0],name:a[1],manuf:a[2],qty:a[3],unit:a[4],price:a[5],unitPrice:a[6],weighted:a[7]});
 for(const p of raw.promos||[])for(const pi of p.items||[]){
  if(!promosByCode.has(pi[0]))promosByCode.set(pi[0],[]);
  promosByCode.get(pi[0]).push(p);}
 const c=Object.assign({},st,{syncedAt:raw.syncedAt,priceDate:raw.priceDate||'',items,promos:raw.promos||[],promosByCode,distKm:st.distKm});
 return relabelStore(c);
}
async function loadNationIndex(){
 try{
  if(typeof localStorage!=='undefined'&&localStorage.getItem('bayit-rebuild-nation')){
   localStorage.removeItem('bayit-rebuild-nation');
   nationIndex.clear();await idb.del('__nationIndex');return;}
  const raw=await idb.get('__nationIndex');
  if(Array.isArray(raw))for(const a of raw)nationIndex.set(a[0],
   {code:a[0],price:a[1],regular:a[2],chainId:a[3],storeName:a[4],city:a[5],distKm:a[6],
    date:a[7],promoDesc:a[8],count:a[9],maxPrice:a[10],storeKey:a[11],name:a[12]||'',
    address:a[13]||'',manuf:a[14]||'',qty:a[15]||'',unit:a[16]||''});
  for(const e of nationIndex.values())relabelStore(e);
 }catch(e){}
}
let nationSaveTimer=null;
function saveNationIndex(){
 clearTimeout(nationSaveTimer);
 nationSaveTimer=setTimeout(()=>{try{idb.put('__nationIndex',
  Array.from(nationIndex.values()).map(e=>[e.code,e.price,e.regular,e.chainId,e.storeName,
   e.city,e.distKm,e.date,e.promoDesc,e.count,e.maxPrice,e.storeKey,e.name,e.address||'',e.manuf||'',e.qty||'',e.unit||'']));}catch(e){}},15000);
}
async function loadCatalogs(){
 _missingStores=[];
 await Promise.all((M.stores||[]).map(async st=>{
  try{const raw=await idb.get(st.key);
   if(raw)catalogs[st.key]=hydrate(st,raw);else _missingStores.push(st.key);
  }catch(e){_missingStores.push(st.key);recordError('loadCatalogs',e);}
 }));
 refreshDistances();invalidateIndex();
 for(const key of Object.keys(catalogs))mergeCatalogIntoUniverse(catalogs[key]);
 setTimeout(()=>{loadProductIndex();},300);
 setTimeout(()=>{loadNationIndex().then(()=>{mergeNationIntoUniverse();invalidateIndex();notify();});},1200);
}

/* ---------- native bridge: AndroidBridge + __feedChunk ---------- */
let feedCbSeq=0;const feedWaiters={};
root.__feedChunk=function(cbId,b64,isLast){
 const w=feedWaiters[cbId];if(!w)return;w.parts.push(b64);
 if(isLast===true||isLast==='true'||isLast===1){
  delete feedWaiters[cbId];clearTimeout(w.timer);
  try{
   const bin=atob(w.parts.join(''));const bytes=new Uint8Array(bin.length);
   for(let i=0;i<bin.length;i++)bytes[i]=bin.charCodeAt(i);
   w.resolve(JSON.parse(new TextDecoder('utf-8').decode(bytes)));
  }catch(e){w.reject(e);}
 }
};
function feedCall(method,args,timeoutMs){
 return new Promise((resolve,reject)=>{
  const bridge=root.AndroidBridge||null;
  if(!bridge||!bridge[method])return reject(new Error('הגשר הנייטיב לא זמין ('+method+')'));
  const cbId='cb'+(++feedCbSeq);
  const timer=setTimeout(()=>{
   if(feedWaiters[cbId]){delete feedWaiters[cbId];
    reject(new Error('הבקשה לשרת הרשת התעכבה מעל '+Math.round((timeoutMs||95000)/1000)+' שניות ('+method+')'));}
  },timeoutMs||95000);
  feedWaiters[cbId]={parts:[],resolve,reject,timer};
  try{bridge[method].apply(bridge,args.concat([cbId]));}
  catch(e){delete feedWaiters[cbId];clearTimeout(timer);reject(e);}
 });
}

/* ---------- filename parsing (מ״שווה״ כמות שהוא) ---------- */
function parseFileName(name){
 const base=String(name).split('/').pop();
 const m=base.match(/^(pricefull|promofull|storesfull|stores|price|promo)/i);
 if(!m)return null;
 const kindMap={pricefull:'PriceFull',promofull:'PromoFull',storesfull:'StoresFull',stores:'Stores',price:'Price',promo:'Promo'};
 const kind=kindMap[m[1].toLowerCase()];
 const rest=base.slice(m[1].length).replace(/\.xml\.gz$/i,'').replace(/\.gz$/i,'').replace(/\.xml$/i,'');
 const seg=rest.split('-').filter(Boolean); /* [chainId, (subchain), store, date/time...] */
 let date='',before=seg.slice(1);
 const last=before[before.length-1]||'',prev=before[before.length-2]||'';
 if(/^\d{12}$/.test(last)){date=last.slice(0,8);before=before.slice(0,-1);}
 else if(/^\d{6}$/.test(last)&&/^\d{8}$/.test(prev)){date=prev;before=before.slice(0,-2);}
 else if(/^\d{8}$/.test(last)){date=last;before=before.slice(0,-1);}
 const norm=v=>String(v||'').replace(/^0+(?=\d)/,'');
 let subchain='',store='';
 if(before.length>=2){subchain=norm(before[before.length-2]);store=norm(before[before.length-1]);}
 else if(before.length===1){store=norm(before[0]);}
 return {name:base,kind,chainId:seg[0]||'',subchain,store,date};
}
function latestFile(files,kind,subchain,store){
 const norm=v=>String(v==null?'':v).replace(/^0+(?=\d)/,'');
 let best=null;
 for(const f of files){const p=parseFileName(f.name);if(!p)continue;
  const fk=f.kind||p.kind;if(fk!==kind)continue;
  const fstore=norm(f.store!=null&&f.store!==''?f.store:p.store);
  const fsub=norm(f.subchain!=null&&f.subchain!==''?f.subchain:p.subchain);
  if(store!=null&&fstore!==norm(store))continue;
  if(subchain!=null&&norm(subchain)!==''&&norm(subchain)!=='0'&&fsub!==''&&fsub!=='0'&&fsub!==norm(subchain))continue;
  const date=f.date||p.date;
  if(!best||date>best.date)best={f,date};}
 return best?best.f:null;
}

/* ---------- promo / price logic (pure, מ״שווה״) ---------- */
function promoActive(p,at){
 const t=at||Date.now();
 const s=p.start?Date.parse(p.start):NaN, e=p.end?Date.parse(p.end):NaN;
 if(!isNaN(s)&&t<s)return false; if(!isNaN(e)&&t>e)return false; return true;
}
function promoForItem(p,code){return (p.items||[]).find(pi=>pi[0]===code)||null;}
/* effective unit price for qty units given promos of this product in one store.
   pi = [code,minQty,discountRate,discountedPrice,maxQty]
   discountedPrice = total price for minQty units (common: 2 ב-₪20). discountRate = % off. */
function effectivePrice(item,promos,qty){
 qty=qty||1;let best={unit:item.price,total:item.price*qty,promo:null,saving:0};
 for(const p of promos||[]){
  if(!promoActive(p))continue;
  const pi=promoForItem(p,item.code);if(!pi)continue;
  const minQty=Math.max(1,pi[1]||1),rate=pi[2]||0,disc=pi[3]||0;
  if(qty<minQty)continue;
  let total=null;
  if(disc>0){const groups=Math.floor(qty/minQty),rest=qty-groups*minQty;total=groups*disc+rest*item.price;}
  else if(rate>0&&rate<=100){total=item.price*qty*(1-rate/100);}
  if(total!=null&&total<best.total-0.001)best={unit:total/qty,total,promo:p,saving:item.price*qty-total};
 }
 return best;
}
function bestPromoLabel(item,promos){
 let best=null;
 for(const p of promos||[]){if(!promoActive(p))continue;const pi=promoForItem(p,item.code);if(!pi)continue;
  const minQty=Math.max(1,pi[1]||1);
  const eff=effectivePrice(item,[p],minQty);
  if(eff.saving>0&&(!best||eff.saving>best.saving))best={promo:p,pi,minQty,saving:eff.saving,unit:eff.unit};}
 return best;
}

/* ---------- location / distance ---------- */
const normHe=s=>root.SearchCore?root.SearchCore.normHe(s):String(s||'').replace(/["'׳״]/g,'').replace(/-/g,' ').replace(/\s+/g,' ').trim().toLowerCase();
/* שם סניף קריא לאדם (הלל 21.12: ״מה זה סניף 2, סניף 6? מאיפה אדע?״):
   לעולם לא מציגים מספר סניף פנימי. שם אמיתי מקובץ הסניפים, ואם הרשת
   לא פרסמה שם — תת־רשת/עיר/כתובת, ואם גם זה אין — אומרים זאת בכנות. */
function cleanCityName(c){let s=String(c||'').trim();
 if(!s||/^[\d\s\-–—]+$/.test(s))return '';
 s=s.replace(/פ["״']ת/g,'פתח תקווה').replace(/ר["״']ג/g,'רמת גן')
    .replace(/קרית/g,'קריית').replace(/תקוה/g,'תקווה').replace(/-/g,' ');
 return s.replace(/\s+/g,' ').trim();}
function cleanStoreNameText(n){let s=String(n||'').trim();
 /* הלל 21.12: עדיין ראה ״רמי לוי סניף 1״. הסיבה: הבדיקה הקודמת פסלה רק
    ״סניף 1״ לבדו, ושם כמו ״סניף 1 · עיר״ או ״רמי לוי סניף 1״ עבר כמשמעותי.
    עכשיו מסירים כל אזכור ״סניף <מספר>״ בכל מקום בשם, ומספר סניף בסוף שם. */
 s=s.replace(/סניף\s*(?:מס['׳]?\s*)?\d+/g,' ')
    .replace(/\bbranch\s*(?:no\.?\s*)?\d+/gi,' ');
 const parts=s.split(/[·|]/).map(x=>x.trim()
   .replace(/[\s\-–—,]+$/,'').replace(/^[\s\-–—,]+/,'')
   .replace(/\s+\d{1,3}$/,'').trim())
  .filter(x=>x&&x!=='סניף'&&!/^[\d\s\-–—.,/]+$/.test(x));
 return [...new Set(parts)].join(' · ');}
function meaningfulStoreName(n){return !!cleanStoreNameText(n);}
function storeLabel(o){
 o=o||{};
 const name=cleanStoreNameText(o.rawStoreName||o.storeName||'');
 const sub=cleanStoreNameText(o.subchainName||'');
 const city=cleanCityName(o.city);
 let addr=String(o.address||'').trim();
 if(/^סניף\s*(?:מס['׳]?\s*)?\d+$/.test(addr))addr='';
 const parts=[];
 const push=v=>{v=String(v||'').trim();
  if(v&&!parts.some(x=>x===v||x.includes(v)))parts.push(v);};
 if(name){push(name);push(city);push(addr);}
 else if(sub){push(sub);push(city);push(addr);}
 else if(city){push('סניף '+city);push(addr);}
 else if(addr){push(addr);}
 else push('סניף (הרשת לא פרסמה שם או כתובת)');
 return parts.join(' · ');
}
/* תיוג מחדש של נתונים שנשמרו בגרסאות קודמות (״סניף 2״ וכד׳) */
function relabelStore(o){
 if(!o)return o;
 if(o.city)o.city=cleanCityName(o.city);
 if(o.rawStoreName)o.rawStoreName=cleanStoreNameText(o.rawStoreName);
 o.storeName=storeLabel(o);
 return o;
}
function fmtPriceDate(d){
 if(!d)return '';
 const str=String(d);
 if(/^\d{8}$/.test(str))return str.slice(6,8)+'.'+str.slice(4,6);
 const m=str.match(/^(\d{4})-(\d{2})-(\d{2})/);if(m)return m[3]+'.'+m[2];
 const t=new Date(d);if(!isNaN(t))return String(t.getDate()).padStart(2,'0')+'.'+String(t.getMonth()+1).padStart(2,'0');
 return '';
}
const todayYmd=()=>{const t=new Date();return ''+t.getFullYear()+String(t.getMonth()+1).padStart(2,'0')+String(t.getDate()).padStart(2,'0');};
const CITY_COORDS={'פתח תקווה':[32.087,34.887],'גבעת שמואל':[32.078,34.847],'תל אביב':[32.085,34.782],'תל אביב יפו':[32.085,34.782],
'ירושלים':[31.776,35.234],'חיפה':[32.794,34.990],'באר שבע':[31.253,34.791],'אשדוד':[31.804,34.655],'נתניה':[32.322,34.854],
'ראשון לציון':[31.973,34.792],'חולון':[32.011,34.774],'בת ים':[32.017,34.745],'רמת גן':[32.068,34.824],'גבעתיים':[32.072,34.812],
'בני ברק':[32.083,34.833],'הרצליה':[32.162,34.844],'כפר סבא':[32.175,34.907],'רעננה':[32.184,34.871],'הוד השרון':[32.150,34.888],
'ראש העין':[32.096,34.957],'אלעד':[32.052,34.951],'קרית אונו':[32.063,34.856],'קריית אונו':[32.063,34.856],'גני תקווה':[32.062,34.873],
'אור יהודה':[32.028,34.857],'יהוד':[32.033,34.889],'לוד':[31.951,34.895],'רמלה':[31.929,34.866],'רחובות':[31.892,34.811],
'נס ציונה':[31.930,34.799],'יבנה':[31.878,34.739],'אשקלון':[31.668,34.574],'מודיעין':[31.900,35.010],'בית שמש':[31.747,34.988],
'אילת':[29.557,34.952],'טבריה':[32.795,35.531],'צפת':[32.965,35.496],'עפולה':[32.609,35.289],'חדרה':[32.434,34.919],
'קרית גת':[31.610,34.764],'קריית גת':[31.610,34.764],'דימונה':[31.069,35.033],'ערד':[31.258,35.213],'נהריה':[33.005,35.098],
'עכו':[32.927,35.082],'כרמיאל':[32.914,35.296],'שדרות':[31.525,34.596],'אופקים':[31.315,34.620],'נתיבות':[31.423,34.588],
'קרית שמונה':[33.207,35.570],'קריית שמונה':[33.207,35.570],'ביתר עילית':[31.697,35.117],'מעלה אדומים':[31.777,35.298],
'אריאל':[32.105,35.168],'יבנאל':[32.720,35.500],'זכרון יעקב':[32.573,34.953],'פרדס חנה':[32.473,34.978],'יקנעם':[32.659,35.110]};
function cityCoords(name){
 const n=normHe(name).replace(/-/g,' ');
 for(const k of Object.keys(CITY_COORDS))if(normHe(k)===n)return CITY_COORDS[k];
 for(const k of Object.keys(CITY_COORDS))if(n&&n.includes(normHe(k)))return CITY_COORDS[k];
 return null;
}
function haversineKm(lat1,lon1,lat2,lon2){
 const R=6371,dLa=(lat2-lat1)*Math.PI/180,dLo=(lon2-lon1)*Math.PI/180;
 const a=Math.sin(dLa/2)**2+Math.cos(lat1*Math.PI/180)*Math.cos(lat2*Math.PI/180)*Math.sin(dLo/2)**2;
 return 2*R*Math.asin(Math.sqrt(a));
}
function storeDistance(st){
 if(st.lat&&st.lon)return haversineKm(M.loc.lat,M.loc.lon,st.lat,st.lon);
 const c=cityCoords(st.city||'');
 if(c)return haversineKm(M.loc.lat,M.loc.lon,c[0],c[1]);
 return null;
}

/* קובץ הסניפים לא תמיד נושא עיר בשם/קואורדינטות; מיקוד נותן אזור
   בקירוב מספיק לדירוג קרוב/רחוק (סופר פארם מרום נווה נבחר כי רק
   בכתובת שלו הופיעה עיר במפורש, והקרובים קיבלו מרחק null) */
const ZIP_AREA={'40':[32.05,34.95],'41':[32.16,34.85],'42':[32.32,34.86],'43':[32.18,34.88],
'44':[32.18,34.91],'45':[32.15,34.89],'46':[32.16,34.84],'47':[32.15,34.84],'48':[32.10,34.96],
'49':[32.09,34.89],'50':[32.02,34.77],'51':[32.08,34.83],'52':[32.07,34.82],'53':[32.07,34.81],
'54':[32.08,34.85],'55':[32.06,34.86],'56':[32.03,34.89],'58':[32.01,34.77],'59':[32.02,34.75],
'60':[31.95,34.90],'61':[32.09,34.78],'62':[32.08,34.78],'63':[32.07,34.78],'67':[31.67,34.57],
'70':[31.80,34.66],'75':[31.97,34.79],'76':[31.89,34.81],'77':[31.80,34.66],'80':[31.25,34.79],
'83':[31.61,34.76],'84':[31.42,34.59],'88':[29.56,34.95],'91':[31.78,35.22],'92':[31.78,35.22],
'93':[31.75,34.99],'95':[31.70,35.12],'97':[31.90,35.01],'98':[31.90,35.30],
'30':[32.79,34.99],'31':[32.84,35.07],'32':[32.93,35.08],'33':[33.01,35.10],'34':[32.91,35.30],
'35':[32.79,35.53],'36':[32.96,35.50],'37':[32.61,35.29],'38':[32.43,34.92],'39':[32.57,34.95]};
function zipCoords(zip){
 const z=String(zip||'').replace(/\D/g,'');
 if(z.length<5)return null;
 return ZIP_AREA[z.slice(0,2)]||null;
}
function candidateDistance(st){
 let d=storeDistance(st);if(d!=null)return d;
 let hay=normHe((st.storeName||'')+' '+(st.address||'')+' '+(st.city||''));
 hay=hay.replace(/פתח תקוה/g,'פתח תקווה').replace(/(^| )פת( |$)/g,'$1פתח תקווה$2')
  .replace(/(^| )רג( |$)/g,'$1רמת גן$2').replace(/קרית/g,'קריית');
 for(const k of Object.keys(CITY_COORDS)){
  if(hay.includes(normHe(k))){const c=CITY_COORDS[k];return haversineKm(M.loc.lat,M.loc.lon,c[0],c[1]);}
 }
 const zc=zipCoords(st.zip);
 if(zc)return haversineKm(M.loc.lat,M.loc.lon,zc[0],zc[1]);
 return null;
}
function refreshDistances(){
 for(const st of M.stores){st.distKm=candidateDistance(st);
  if(catalogs[st.key])catalogs[st.key].distKm=st.distKm;}
 for(const key of Object.keys(catalogs))
  if(!M.stores.some(st=>st.key===key))catalogs[key].distKm=candidateDistance(catalogs[key]);
}
function effectiveRadiusKm(){
 let any=false,min=Infinity;
 for(const c of Object.values(catalogs)){
  if(c.distKm==null)return M.radiusKm;
  if(c.distKm<=M.radiusKm)any=true;
  if(c.distKm<min)min=c.distKm;
 }
 return any?M.radiusKm:(isFinite(min)?min:M.radiusKm);
}
function storeVisible(c){return !c||c.distKm==null||c.distKm<=effectiveRadiusKm();}

/* ---------- offers / search (פנימי, כמו ב״שווה״ בלי scope ארצי) ---------- */
function productOffers(code){
 const offers=[];
 for(const key of Object.keys(catalogs)){
  const c=catalogs[key];if(!storeVisible(c))continue;
  const item=c.items.get(code);if(!item)continue;
  const promos=c.promosByCode.get(code)||[];
  offers.push({storeKey:key,chainId:c.chainId,storeName:c.storeName,city:c.city||'',address:c.address||'',
   distKm:(c.distKm==null?null:c.distKm),item,promos,date:c.priceDate||c.syncedAt,
   best:bestPromoLabel(item,promos),eff1:effectivePrice(item,promos,1)});
 }
 const ne=nationIndex.get(code);
 if(ne&&!catalogs[ne.storeKey])offers.push({storeKey:ne.storeKey,chainId:ne.chainId,
  storeName:ne.storeName,city:ne.city||'',distKm:ne.distKm,date:ne.date,nationIndex:true,
  nationCount:ne.count,nationMax:ne.maxPrice,
  item:{code,name:ne.name||code,manuf:ne.manuf||'',qty:ne.qty||'',unit:ne.unit||'',price:ne.regular},promos:[],
  best:ne.promoDesc?{promo:{desc:ne.promoDesc},minQty:1}:null,eff1:{unit:ne.price,total:ne.price}});
 const ix=productIndexEntry(code);
 if(ix&&ix.price>0&&!offers.some(o=>o.chainId===ix.chainId&&Math.abs(o.eff1.unit-ix.price)<0.005))
  offers.push({storeKey:'__index__',chainId:ix.chainId,indexOnly:true,
   storeName:'נצפה ב'+chainById(ix.chainId).name+(ix.city&&!/^\d+$/.test(String(ix.city))?' · '+ix.city:''),
   city:/^\d+$/.test(String(ix.city||''))?'':(ix.city||''),distKm:null,date:ix.date,
   item:{code,name:ix.name,manuf:/^(---|לא ידוע|כללי)$/.test(String(ix.manuf||'').trim())?'':(ix.manuf||''),qty:ix.qty||'',unit:ix.unit||'',price:ix.price},promos:[],
   best:null,eff1:{unit:ix.price,total:ix.price}});
 offers.sort((a,b)=>(a.eff1.unit-b.eff1.unit)||
  ((a.distKm==null?999:a.distKm)-(b.distKm==null?999:b.distKm)));
 return offers;
}
function allProducts(){
 if(_indexCache)return _indexCache;
 const map=new Map();
 for(const key of Object.keys(catalogs)){
  const c=catalogs[key];if(!storeVisible(c))continue;
  for(const item of c.items.values()){
   if(!map.has(item.code))map.set(item.code,{code:item.code,name:item.name,manuf:item.manuf,qty:item.qty,unit:item.unit,offers:[]});
   const promos=c.promosByCode.get(item.code)||[];
   map.get(item.code).offers.push({storeKey:key,chainId:c.chainId,storeName:c.storeName,city:c.city||'',address:c.address||'',address:c.address||'',
    distKm:(c.distKm==null?null:c.distKm),item,promos,
    best:bestPromoLabel(item,promos),eff1:effectivePrice(item,promos,1)});
  }}
 for(const p of map.values())p.offers.sort((a,b)=>a.eff1.unit-b.eff1.unit);
 _indexCache=map;
 return map;
}
/* מאגר חיפוש ארצי: אינדקס מובנה + סנכרון ארצי + קטלוגים קרובים.
   החיפוש לא מסתיר מוצר בגלל רדיוס — מחיר קרוב רק מדרג גבוה יותר.
   29.12: האינדקס ב־8 חלקים שנטענים אחד־אחד (לא קובץ 8.6MB אחד),
   מוצרים נכנסים לחיפוש בהדרגה, המאגר לא נבנה מחדש בכל סנכרון,
   וכשל טעינה נראה באבחון במקום מאגר ריק שקט. */
const PI_CHUNKS=8;
let _productIndex=null,_productIndexMeta=null,_productIndexPromise=null;
let _indexState={state:'idle',chunksLoaded:0,chunksTotal:PI_CHUNKS,failed:[],ms:0,count:0,error:''};
let _universeQueue=[],_universeQueueBusy=false;
root.__PI_CHUNK=function(n,obj){
 if(!_productIndex)_productIndex={};
 const codes=Object.keys(obj||{});
 for(const code of codes)_productIndex[code]=obj[code];
 _indexState.count=Object.keys(_productIndex).length;
 _productIndexMeta=root.PRODUCT_INDEX_META||_productIndexMeta;
 for(const code of codes)_universeQueue.push(code);
 processUniverseQueue();
};
function processUniverseQueue(){
 if(_universeQueueBusy)return;_universeQueueBusy=true;
 const step=()=>{
  try{
   const U=getUniverse();
   const slice=_universeQueue.splice(0,1200);
   if(slice.length&&root.SearchCore)
    root.SearchCore.addEntries(U,slice.map(indexEntryForUniverse).filter(Boolean));
   if(_universeQueue.length){setTimeout(step,0);return;}
  }catch(e){recordError('universeQueue',e);}
  _universeQueueBusy=false;notify();
 };
 setTimeout(step,0);
}
function loadChunk(n,tries){
 return new Promise(res=>{
  const sc=document.createElement('script');
  sc.src='product-index-'+n+'.js';
  sc.onload=()=>res(true);
  sc.onerror=()=>{
   if(tries<3)setTimeout(()=>res(loadChunk(n,tries+1)),500*tries);
   else{_indexState.failed.push(n);recordError('indexChunk'+n,new Error('חלק '+n+' של המאגר לא נטען'));res(false);}
  };
  document.head.appendChild(sc);
 });
}
function loadProductIndex(force){
 if(_indexState.state==='ready'&&!force)return Promise.resolve(true);
 if(_productIndexPromise)return _productIndexPromise;
 if(typeof document==='undefined')return Promise.resolve(false);
 _indexState={state:'loading',chunksLoaded:0,chunksTotal:PI_CHUNKS,failed:[],ms:0,
  count:_productIndex?Object.keys(_productIndex).length:0,error:''};
 const t0=Date.now();
 _productIndexPromise=(async()=>{
  for(let n=1;n<=PI_CHUNKS;n++){
   const ok=await loadChunk(n,1);
   if(ok)_indexState.chunksLoaded++;
   _indexState.ms=Date.now()-t0;notify();
   await new Promise(r=>setTimeout(r,0));
  }
  _indexState.ms=Date.now()-t0;
  _indexState.state=_indexState.failed.length
   ?(_indexState.chunksLoaded?'partial':'failed'):'ready';
  if(_indexState.state!=='ready')
   _indexState.error='חלקים שלא נטענו: '+_indexState.failed.join(', ');
  _productIndexPromise=null;
  invalidateIndex();notify();
  return _indexState.state!=='failed';
 })();
 return _productIndexPromise;
}
function productIndexEntry(code){
 const a=_productIndex&&_productIndex[code];if(!a)return null;
 return {code,name:a[0],manuf:/^(---|לא ידוע|כללי)$/.test(String(a[1]||'').trim())?'':(a[1]||''),qty:a[2]||'',unit:a[3]||'',price:a[4]||0,
  chainId:a[5]||'',city:a[6]||'',date:a[7]||'',chainsSeen:a[8]||0};
}
function indexEntryForUniverse(code){
 const ix=productIndexEntry(code);if(!ix||!ix.name)return null;
 return {code,name:ix.name,manuf:ix.manuf,qty:ix.qty,unit:ix.unit,
  boost:ix.price>0?0:-6,pop:ix.chainsSeen,chainsSeen:ix.chainsSeen,
  indexPrice:ix.price,indexChain:ix.chainId,
  indexCity:/^\d+$/.test(String(ix.city||''))?'':(ix.city||''),indexDate:ix.date};
}
function universeCount(){
 return _universe?_universe.list.length:(_productIndex?Object.keys(_productIndex).length:0);
}
function getUniverse(){
 if(_universe)return _universe;
 const entries=[];
 if(_productIndex)for(const code of Object.keys(_productIndex)){
  const e=indexEntryForUniverse(code);if(e)entries.push(e);
 }
 _universe=root.SearchCore?root.SearchCore.buildUniverse(entries)
  :{list:entries,byCode:new Map(entries.map(e=>[e.code,e]))};
 mergeNationIntoUniverse();
 for(const key of Object.keys(catalogs))mergeCatalogIntoUniverse(catalogs[key]);
 return _universe;
}
function mergeNationIntoUniverse(){
 if(!_universe||!root.SearchCore||!nationIndex.size)return;
 const entries=[];
 for(const e of nationIndex.values())if(e.name)
  entries.push({code:e.code,name:e.name,manuf:e.manuf||'',qty:e.qty||'',unit:e.unit||'',boost:20});
 try{root.SearchCore.addEntries(_universe,entries);}catch(err){recordError('mergeNation',err);}
}
function mergeCatalogIntoUniverse(c){
 if(!_universe||!root.SearchCore||!c)return;
 const boost=storeVisible(c)?45:28;
 const entries=[];
 for(const item of c.items.values())
  entries.push({code:item.code,name:item.name,manuf:item.manuf,qty:item.qty,unit:item.unit,boost});
 try{root.SearchCore.addEntries(_universe,entries);}catch(err){recordError('mergeCatalog',err);}
}
function searchByName(q,limit){
 const U=getUniverse();
 if(!root.SearchCore){const e=[];e.total=0;return e;}
 const hits=root.SearchCore.search(U,q,Math.max((limit||40)*2,limit||40));
 const out=hits.map(h=>{
  const e=h.entry;const offers=productOffers(e.code);
  return {code:e.code,name:e.name,manuf:e.manuf||'',qty:e.qty||'',unit:e.unit||'',
   score:h.score,relaxed:h.relaxed,offers,
   indexPrice:e.indexPrice||0,indexChain:e.indexChain||'',indexCity:e.indexCity||'',indexDate:e.indexDate||''};
 }).sort((a,b)=>((b.offers.some(o=>!o.nationIndex&&!o.indexOnly)?1:0)-
   (a.offers.some(o=>!o.nationIndex&&!o.indexOnly)?1:0))||(b.score-a.score))
  .slice(0,limit||40);
 out.total=hits.total!=null?hits.total:out.length;
 return out;
}
function lookupProduct(code){
 code=String(code==null?'':code).trim();if(!code)return null;
 const U=getUniverse();
 const e=U.byCode?U.byCode.get(code):null;
 if(e)return {code:e.code,name:e.name,manuf:e.manuf||'',qty:e.qty||'',unit:e.unit||'',
  indexPrice:e.indexPrice||0,indexChain:e.indexChain||'',indexDate:e.indexDate||''};
 const ix=productIndexEntry(code);
 if(ix)return {code,name:ix.name,manuf:ix.manuf,qty:ix.qty,unit:ix.unit,
  indexPrice:ix.price,indexChain:ix.chainId,indexDate:ix.date};
 const ne=nationIndex.get(code);
 if(ne&&ne.name)return {code,name:ne.name,manuf:ne.manuf||'',qty:ne.qty||'',unit:ne.unit||''};
 for(const key of Object.keys(catalogs)){
  const it=catalogs[key].items.get(code);
  if(it)return {code,name:it.name,manuf:it.manuf||'',qty:it.qty||'',unit:it.unit||''};
 }
 return null;
}
function diagnostics(){
 const cats=Object.values(catalogs);
 return {
  indexCount:_productIndex?Object.keys(_productIndex).length:0,
  indexBuilt:_productIndexMeta?_productIndexMeta.built:'',
  indexState:_indexState.state,chunksLoaded:_indexState.chunksLoaded,
  chunksTotal:_indexState.chunksTotal,indexMs:_indexState.ms,indexError:_indexState.error,
  universe:universeCount(),
  stores:cats.length,chains:new Set(cats.map(c=>c.chainId)).size,
  syncedItems:cats.reduce((a,c)=>a+c.items.size,0),
  nationProducts:nationIndex.size,nationStores:Object.keys(M.nationStores||{}).length,
  missing:_missingStores.length,lastSync:syncedAtMs(),lastError:_lastError,
 };
}
/* ---------- sync: רשימת קבצים / סניפים / סניף ---------- */
async function listChainFiles(chain,storeId){
 const r=await feedCall('feedList',[chain.adapter,chain.username||'',String(storeId||'')],90000);
 if(!r.ok)throw new Error('רשימת קבצים: '+(r.error||'שגיאה לא ידועה'));
 return r.files||[];
}
async function fetchStoreList(chain,files){
 let best=[],lastErr=null;
 for(const kind of ['Stores','StoresFull']){
  const f=latestFile(files,kind,null,null);if(!f)continue;
  try{
   const r=await feedCall('feedStores',[chain.adapter,chain.username||'',f.url],60000);
   if(!r.ok)throw new Error('קובץ סניפים: '+(r.error||'שגיאה לא ידועה'));
   const rows=r.stores||[];
   const named=rows.filter(s2=>meaningfulStoreName(s2[3])||cleanCityName(s2[5])||String(s2[4]||'').trim()).length;
   if(named>0)return rows;
   if(rows.length>best.length)best=rows;
  }catch(e){lastErr=e;}
 }
 if(best.length)return best;
 if(lastErr)throw lastErr;
 return [];
}
async function syncStore(st,prefetchedFiles){
 const chain=chainById(st.chainId);
 let files=prefetchedFiles||await listChainFiles(chain,st.storeId);
 let priceFile=latestFile(files,'PriceFull',st.subchain,st.storeId);
 let promoFile=latestFile(files,'PromoFull',st.subchain,st.storeId);
 if(!priceFile&&chain.adapter==='shufersal'){
  /* הרשימה הכללית חתוכה בעמודים והסניף הנבחר עלול לא להיות בה;
     שופרסל תומכת בסינון לפי סניף — מבקשים רשימה מסוננת לסניף עצמו */
  files=await listChainFiles(chain,st.storeId);
  priceFile=latestFile(files,'PriceFull',st.subchain,st.storeId)||latestFile(files,'PriceFull',null,st.storeId);
  promoFile=latestFile(files,'PromoFull',st.subchain,st.storeId)||latestFile(files,'PromoFull',null,st.storeId);
 }
 if(!priceFile){
  const kinds={};for(const f of files){const k=f.kind||(parseFileName(f.name)||{}).kind||'?';kinds[k]=(kinds[k]||0)+1;}
  throw new Error('לא נמצא קובץ PriceFull לסניף '+st.storeId+' ברשימת '+files.length+' קבצים ('+Object.keys(kinds).map(k=>k+'×'+kinds[k]).join(', ')+')');
 }
 const r=await feedCall('feedSyncStore',[chain.adapter,chain.username||'',priceFile.url,promoFile?promoFile.url:''],90000);
 if(!r.ok||!(r.items&&r.items.length))throw new Error('הורדת מחירים: '+(r.error||'הקובץ חזר ריק'));
 const raw={items:r.items||[],promos:r.promos||[],syncedAt:Date.now(),priceDate:(parseFileName(priceFile.name)||{}).date||todayYmd()};
 try{await idb.put(st.key,raw);}catch(e){recordError('idbPut '+st.key,e);}
 catalogs[st.key]=hydrate(st,raw);invalidateIndex();mergeCatalogIntoUniverse(catalogs[st.key]);
 _missingStores=_missingStores.filter(k=>k!==st.key);
 notify(); /* תוצאות חלקיות זמינות מיד, בלי לחכות לשאר הרשתות */
 return {items:raw.items.length,promos:raw.promos.length,diag:r.diag||''};
}
async function discoverChain(chain){
 const t0=Date.now();
 M.chainStatus[chain.id]={state:'working',msg:'',at:t0};saveMeta();notify();
 const files=await listChainFiles(chain,'');
 let list=[];
 try{list=await fetchStoreList(chain,files);}catch(e){list=[];}
 let cands=list.map(s2=>{
   const st={key:chain.id+'|'+s2[0]+'|'+s2[2],chainId:chain.id,subchain:String(s2[0]),storeId:String(s2[2]),
     rawStoreName:s2[3]||'',subchainName:s2[1]||'',address:s2[4]||'',city:cleanCityName(s2[5]),
     lat:s2[6]||0,lon:s2[7]||0,zip:s2[8]||''};
   st.storeName=storeLabel(st);
   st.distKm=candidateDistance(st);return st;
 });
 if(!cands.length){
  /* אין קובץ סניפים/מטא־דאטה: גוזרים סניפים משמות קבצי PriceFull */
  const seen=new Map();
  for(const f of files){const pf=parseFileName(f.name);if(!pf||pf.kind!=='PriceFull'||!pf.store)continue;
   const key=chain.id+'|'+pf.subchain+'|'+pf.store;
   if(!seen.has(key)){const st={key,chainId:chain.id,subchain:pf.subchain,storeId:pf.store,
    rawStoreName:'',subchainName:'',address:'',city:'',lat:0,lon:0,distKm:null};
    st.storeName=storeLabel(st);seen.set(key,st);}}
  cands=Array.from(seen.values());
 }
 if(!cands.length)throw new Error('ברשימת '+files.length+' הקבצים אין PriceFull ואין סניפים');
 chainPool[chain.id]={cands,files};
 cands.sort((a,b)=>{
  if(a.distKm!=null&&b.distKm!=null)return a.distKm-b.distKm;
  if(a.distKm!=null)return -1;if(b.distKm!=null)return 1;return 0;});
 const limit=Math.max(M.radiusKm,10);
 const near=cands.filter(st=>st.distKm==null||st.distKm<=limit);
 const poolAll=near.length?near:cands;
 /* הקרוב ביותר מכל תת־רשת (שלי/דיל/יש/BE), עד 3 — לא סניף אחד לרשת */
 const take=M.radiusKm>=10?4:3;
 const seenSub=new Set(),pool=[];
 for(const st of poolAll){const sub=String(st.subchain||'');
  if(!seenSub.has(sub)){seenSub.add(sub);pool.push(st);}}
 for(const st of poolAll)if(!pool.includes(st))pool.push(st);
 let items=0,lastErr=null,attempts=0;const okStores=[];
 for(const st of pool){
   if(okStores.length>=take||attempts>=10)break;
   attempts++;
   try{
    const r=await syncStore(st,files);
    items+=r.items;okStores.push(st);
   }catch(e){lastErr=e;}
 }
 if(!okStores.length)throw lastErr||new Error('הסנכרון נכשל');
 /* מחליפים את סניפי הרשת הישנים (למשל אחרי שינוי מיקום) בחדשים */
 const keep=new Set(okStores.map(st=>st.key));
 M.stores=M.stores.filter(st=>st.chainId!==chain.id||keep.has(st.key));
 for(const st of okStores){
  const i=M.stores.findIndex(x=>x.key===st.key);
  if(i>=0)M.stores[i]=Object.assign({},M.stores[i],st);else M.stores.push(st);
 }
 saveMetaNow(); /* קודם רשימה חדשה לדיסק, רק אז מחיקת קטלוגים ישנים */
 for(const key of Object.keys(catalogs))
  if(catalogs[key].chainId===chain.id&&!keep.has(key)){delete catalogs[key];idb.del(key);}
 invalidateIndex();
 const first=okStores[0];
 M.chainStatus[chain.id]={state:'ok',msg:'',storeName:first.storeName,
  distKm:(first.distKm==null?null:first.distKm),items,at:Date.now(),ms:Date.now()-t0,files:files.length};
 saveMeta();notify();
 return okStores.length;
}

/* ---------- connectivity / DNS (מ״שווה״: גל UnknownHost = כשל מכשיר) ---------- */
function isDnsError(msg){
 return /UnknownHost|Unable to resolve|No address associated|אין חיבור לשרת הרשת/.test(String(msg||''));
}
async function probeOnce(url){
 try{
  const ctl=new AbortController();const t=setTimeout(()=>ctl.abort(),3000);
  await fetch(url,{mode:'no-cors',cache:'no-store',signal:ctl.signal});
  clearTimeout(t);return true;
 }catch(e){return false;}
}
async function probeConnectivity(){
 if(typeof fetch==='undefined'||typeof AbortController==='undefined')return {ok:true};
 const hosts=['https://prices.shufersal.co.il/','https://raw.githubusercontent.com/'];
 const results=await Promise.all(hosts.map(probeOnce));
 return {ok:results.some(Boolean)};
}
async function waitForNetwork(){
 const delays=[0,4000,10000];
 for(let i=0;i<delays.length;i++){
  if(delays[i])await new Promise(r=>setTimeout(r,delays[i]));
  if((await probeConnectivity()).ok)return true;
 }
 return false;
}

/* Cerberus circuit breaker (21.12): server closed at greet for all
   chains. One closed door = family waits 2h, no hammering. */
function isCerberusClosed(msg){return /CERBERUS_CLOSED/.test(String(msg||''));}
let cerberusBlockedUntil=0;
try{cerberusBlockedUntil=+localStorage.getItem('bayit-cerberus-blocked')||0;}catch(e){}
function markCerberusBlocked(){
 cerberusBlockedUntil=Date.now()+2*3600*1000;
 try{localStorage.setItem('bayit-cerberus-blocked',String(cerberusBlockedUntil));}catch(e){}
 for(const c of CHAINS)if(c.adapter==='cerberus'&&!(M.chainStatus[c.id]&&M.chainStatus[c.id].state==='ok'))
  M.chainStatus[c.id]={state:'blocked',msg:'שרת הרשתות סוגר חיבורים כרגע — ינוסה שוב מאוחר יותר',at:Date.now()};
 saveMeta();notify();
 setTimeout(()=>{if(!syncing)startSync();},30*60*1000);
}
/* ---------- discoverAndSync: כל הרשתות, עדיפות, כשל לא חוסם ---------- */
async function discoverAndSync(){
 if(syncing)return;
 syncing=true;lastAttemptAt=Date.now();notify();
 const chains=syncOrder();
 probeConnectivity(); /* לא חוסם: הרשתות עצמן יגלו DNS */
 let dnsStreak=0,netAborted=false,okCount=0;
 const dnsRetry=[];
 const queue=chains.slice();
 async function runChain(chain){
  let raceTimer=null;
  try{
   const n=await Promise.race([discoverChain(chain),
    new Promise((_,rej)=>{raceTimer=setTimeout(()=>rej(new Error('הרשת לא הגיבה תוך 100 שניות — ממשיך לשאר הרשתות')),100000);})]);
   okCount+=n;dnsStreak=0;
  }catch(e){
   if(chain.adapter==='cerberus'&&isCerberusClosed(e.message)){
    dnsStreak=0;markCerberusBlocked();
    M.chainStatus[chain.id]={state:'blocked',msg:e.message.replace('CERBERUS_CLOSED: ',''),at:Date.now()};
   }else if(isDnsError(e.message)){
    dnsStreak++;dnsRetry.push(chain);
    M.chainStatus[chain.id]={state:'net',msg:'כשל DNS/חיבור — ינוסה שוב',at:Date.now()};
    if(dnsStreak>=3&&okCount===0)netAborted=true;
   }else if(chain.id==='wolt'){
    dnsStreak=0;
    M.chainStatus[chain.id]={state:'none',msg:'וולט לא זמינה כרגע',at:Date.now()};
   }else{
    dnsStreak=0;
    M.chainStatus[chain.id]={state:'error',msg:e.message,at:Date.now()};
   }
   saveMeta();notify();
  }finally{clearTimeout(raceTimer);}
 }
 /* Cerberus אחת־אחת עם נשימה בין רשתות; שאר הרשתות 2 במקביל */
 const cerberusQueue=queue.filter(c=>c.adapter==='cerberus');
 const otherQueue=queue.filter(c=>c.adapter!=='cerberus');
 if(cerberusBlockedUntil>Date.now()){
  for(const c of cerberusQueue)if(!(M.chainStatus[c.id]&&M.chainStatus[c.id].state==='ok'))
   M.chainStatus[c.id]={state:'blocked',msg:'שרת הרשתות סוגר חיבורים כרגע — ינוסה שוב מאוחר יותר',at:Date.now()};
  cerberusQueue.length=0;saveMeta();notify();
 }
 async function worker(){
  while(otherQueue.length&&!netAborted)await runChain(otherQueue.shift());
 }
 async function cerberusWorker(){
  let first=true;
  while(cerberusQueue.length&&!netAborted){
   if(cerberusBlockedUntil>Date.now()&&!first)break;
   if(!first)await new Promise(r=>setTimeout(r,4000));
   first=false;
   await runChain(cerberusQueue.shift());
  }
 }
 await Promise.all([worker(),worker(),cerberusWorker()]);
 if(!netAborted&&dnsRetry.length){
  await new Promise(r=>setTimeout(r,3000));
  if(true){
   for(const chain of dnsRetry.slice()){
    await runChain(chain);
    if(M.chainStatus[chain.id]&&M.chainStatus[chain.id].state==='net')
     M.chainStatus[chain.id]={state:'error',msg:'כשל DNS/חיבור גם בניסיון חוזר',at:Date.now()};
    saveMeta();notify();
   }
  }
 }
 syncing=false;
 if(okCount>0)M.lastDiscover=Date.now();
 saveMeta();refreshDistances();invalidateIndex();notify();
 if(okCount>0&&!M.nationPaused)setTimeout(()=>{if(!syncing)startNationwide();},15000);
}
/* ---------- כל הסניפים בארץ: אינדקס מינימלי, הדרגתי, ניתן לעצירה ---------- */
async function mergeNationStore(st,items,promos,date){
 const promosByCode=new Map();
 for(const p of promos||[])for(const pi of p.items||[]){
  if(!promosByCode.has(pi[0]))promosByCode.set(pi[0],[]);
  promosByCode.get(pi[0]).push(p);}
 let _n=0;
 for(const a of items||[]){
  if(++_n%1000===0)await new Promise(r=>setTimeout(r,0));
  const item={code:a[0],name:a[1],manuf:a[2]||'',qty:a[3]||'',unit:a[4]||'',price:a[5]};
  if(!(item.price>0))continue;
  const pr=promosByCode.get(item.code)||[];
  const eff=pr.length?effectivePrice(item,pr,1):{unit:item.price,total:item.price};
  const best=pr.length?bestPromoLabel(item,pr):null;
  const cur=nationIndex.get(item.code);
  if(!cur){
   nationIndex.set(item.code,{code:item.code,price:eff.unit,regular:item.price,
    chainId:st.chainId,storeName:st.storeName,city:st.city||'',address:st.address||'',distKm:st.distKm,
    date,promoDesc:best?(best.promo.desc||''):'',count:1,maxPrice:eff.unit,
    storeKey:st.key,name:item.name||'',manuf:item.manuf,qty:item.qty,unit:item.unit});
  }else{
   if(cur.storeKey!==st.key)cur.count=(cur.count||1)+1;
   if(eff.unit>cur.maxPrice)cur.maxPrice=eff.unit;
   if(eff.unit<cur.price-0.001||cur.storeKey===st.key){
    cur.price=eff.unit;cur.regular=item.price;cur.chainId=st.chainId;
    cur.storeName=st.storeName;cur.city=st.city||'';cur.address=st.address||'';cur.distKm=st.distKm;
    cur.date=date;cur.promoDesc=best?(best.promo.desc||''):'';
    cur.storeKey=st.key;if(item.name)cur.name=item.name;
    if(item.manuf)cur.manuf=item.manuf;if(item.qty)cur.qty=item.qty;if(item.unit)cur.unit=item.unit;
   }
  }
 }
}
async function syncNationStore(job){
 const chain=job.chain,st=job.st;
 const priceFile=latestFile(job.files,'PriceFull',st.subchain,st.storeId);
 if(!priceFile)throw new Error('אין קובץ מחירים לסניף');
 const promoFile=latestFile(job.files,'PromoFull',st.subchain,st.storeId);
 const r=await feedCall('feedSyncStore',[chain.adapter,chain.username||'',
  priceFile.url,promoFile?promoFile.url:''],90000);
 if(!r.ok||!(r.items&&r.items.length))throw new Error(r.error||'הקובץ חזר ריק');
 const date=(parseFileName(priceFile.name)||{}).date||todayYmd();
 await mergeNationStore(st,r.items,r.promos||[],date);
 M.nationStores[st.key]={chainId:st.chainId,storeName:st.storeName,city:st.city||'',address:st.address||'',
  distKm:st.distKm,date,items:r.items.length};
 _statusCache=null;saveNationIndex();invalidateIndexThrottled();
}
function nationJobs(){
 const jobs=[];let total=0,done=0;
 for(const chain of CHAINS){
  if(chain.adapter==='none')continue;
  const pool=chainPool[chain.id];if(!pool)continue;
  for(const c of pool.cands){
   if(!latestFile(pool.files,'PriceFull',c.subchain,c.storeId))continue;
   total++;
   const nat=(M.nationStores||{})[c.key];
   const natFresh=nat&&nat.date&&(Date.now()-
     new Date(nat.date.slice(0,4)+'-'+nat.date.slice(4,6)+'-'+nat.date.slice(6,8)).getTime()<36*3600*1000);
   if(catalogs[c.key]||natFresh){done++;continue;}
   jobs.push({chain,st:c,files:pool.files});
  }
 }
 const dist=j=>(j.st.distKm==null?9999:j.st.distKm);
 jobs.sort((a,b)=>dist(a)-dist(b));
 const seenCombo=new Set(),first=[],rest=[];
 for(const j of jobs){const combo=j.chain.id+'|'+String(j.st.subchain||'');
  if(!seenCombo.has(combo)){seenCombo.add(combo);first.push(j);}else rest.push(j);}
 return {jobs:first.concat(rest),total,done};
}
async function startNationwide(){
 if(nationSyncing||syncing)return;
 if(!Object.keys(chainPool).length){M.nationPaused=false;saveMeta();startSync();return;}
 const plan=nationJobs();
 nationTotal=plan.total;nationDone=plan.done;
 if(!plan.jobs.length){nationMsg='';notify();return;}
 nationSyncing=true;nationStop=false;M.nationPaused=false;saveMeta();notify();
 const queue=plan.jobs.slice();
 let cerberusChain=Promise.resolve(),lastCerberusAt=0;
 function runJob(job){
  const exec=async()=>{
   nationMsg=job.chain.name+' · '+(job.st.city||job.st.storeName);
   notify();
   try{
    await Promise.race([syncNationStore(job),
     new Promise((_,rej)=>setTimeout(()=>rej(new Error('timeout')),100000))]);
   }catch(e){}
   nationDone++;
   if(nationDone%50===0)saveMeta();
  };
  if(job.chain.adapter==='cerberus'){
   cerberusChain=cerberusChain.then(async()=>{
    const wait=4000-(Date.now()-lastCerberusAt);
    if(wait>0&&lastCerberusAt)await new Promise(r=>setTimeout(r,wait));
    lastCerberusAt=Date.now();
    if(!nationStop)await exec();
   });
   return cerberusChain;
  }
  return exec();
 }
 async function worker(){
  while(queue.length&&!nationStop){
   const job=queue.shift();
   await runJob(job);
   await new Promise(r=>setTimeout(r,250));
  }
 }
 await Promise.all([worker(),worker()]);
 nationSyncing=false;nationMsg='';
 if(nationStop)M.nationPaused=true;
 saveMeta();saveNationIndex();invalidateIndex();notify();
}
function stopNationwide(){nationStop=true;M.nationPaused=true;saveMeta();notify();}
function startSync(){
 if(syncPromise)return syncPromise;
 syncPromise=discoverAndSync()
  .catch(function(){/* סטטוס לכל רשת כבר נרשם; לא מפילים את הקורא */})
  .then(function(){syncPromise=null;return status();});
 return syncPromise;
}

/* ---------- status / notify ---------- */
function syncedAtMs(){
 let t=M.lastDiscover||0;
 for(const key of Object.keys(catalogs))t=Math.max(t,catalogs[key].syncedAt||0);
 return t||null;
}
function hasFreshCache(){
 const t=syncedAtMs();
 return !!(t&&Object.keys(catalogs).length&&!_missingStores.length&&Date.now()-t<FRESH_MS);
}
function status(){
 if(_statusCache&&Date.now()-_statusAt<1000)return _statusCache;
 const ordered=syncOrder().concat(CHAINS.filter(c=>c.adapter==='none'));
 let totalProducts=0;
 const chains=ordered.map(chain=>{
  const cs=M.chainStatus[chain.id]||{};
  let products=0,store='',distKm=null;
  for(const key of Object.keys(catalogs)){
   const c=catalogs[key];if(c.chainId!==chain.id)continue;
   products+=c.items.size;
   if(!store){store=c.storeName;distKm=(c.distKm==null?null:c.distKm);}
  }
  totalProducts+=products;
  return {id:chain.id,name:chain.name,
   state:chain.adapter==='none'?'none':(cs.state||'idle'),
   msg:chain.adapter==='none'?(chain.note||''): (cs.msg||''),
   products,store,distKm,at:cs.at||null};
 });
 const nationKeys=new Set(Object.keys(catalogs));
 for(const k of Object.keys(M.nationStores||{}))nationKeys.add(k);
 _statusCache={syncing,chains,stores:Object.keys(catalogs).length,
  nationStores:nationKeys.size,nationSyncing,nationDone,nationTotal,nationMsg,
  nationPaused:!!M.nationPaused,
  products:totalProducts,universeProducts:universeCount(),syncedAt:syncedAtMs(),
  indexState:_indexState.state,chunksLoaded:_indexState.chunksLoaded,
  chunksTotal:_indexState.chunksTotal,missing:_missingStores.length,lastError:_lastError,
  location:{lat:M.loc.lat,lon:M.loc.lon,label:M.loc.label},radiusKm:M.radiusKm};
 _statusAt=Date.now();return _statusCache;
}
let _notifyTimer=null,_notifyLast=0;
function notify(force){
 if(!onStatusCb)return;
 const now=Date.now(),wait=force?0:1000-(now-_notifyLast);
 if(wait>0){if(!_notifyTimer)_notifyTimer=setTimeout(()=>{_notifyTimer=null;notify();},wait);return;}
 _notifyLast=now;_statusCache=null;
 try{onStatusCb(status());}catch(e){}
}

/* ---------- public API ---------- */
function init(opts){
 opts=opts||{};
 if(typeof opts.onStatus==='function')onStatusCb=opts.onStatus;
 if(opts.radiusKm>0)M.radiusKm=opts.radiusKm;
 if(opts.location&&opts.location.lat&&opts.location.lon)
  M.loc={lat:opts.location.lat,lon:opts.location.lon,label:opts.location.label||M.loc.label};
 if(!loadPromise){
  loadMeta();
  if(opts.radiusKm>0)M.radiusKm=opts.radiusKm;
  if(opts.location&&opts.location.lat&&opts.location.lon)
   M.loc={lat:opts.location.lat,lon:opts.location.lon,label:opts.location.label||M.loc.label};
  loadPromise=loadCatalogs().then(function(){notify();return status();});
 }
 return loadPromise;
}
/* לא חוסם: מטמון טרי (<12ש) => חוזר מיד (ורענון ברקע אם המטמון בן
   יותר משעה, לכל היותר ניסיון בשעה). בלי מטמון טרי / force => מתחיל
   סנכרון ברקע ומחזיר Promise שמסתיים בסופו — מי שלא רוצה לחכות
   פשוט לא עושה await ועוקב אחרי onStatus. */
async function ensureSynced(force){
 await init();
 if(syncPromise){
  if(!force&&hasFreshCache())return status();
  return syncPromise;
 }
 if(!force&&hasFreshCache()){
  const age=Date.now()-(syncedAtMs()||0);
  if(age>REVALIDATE_MS&&Date.now()-lastAttemptAt>REVALIDATE_MS)startSync();
  return status();
 }
 return startSync();
}
function publicOffer(o){
 return {chain:chainById(o.chainId).name,chainId:o.chainId,
  store:o.storeName,storeKey:o.storeKey,city:o.city||'',address:o.address||'',
  distKm:(o.distKm==null?null:Math.round(o.distKm*10)/10),
  code:o.item.code,name:o.item.name,
  price:o.item.price,effPrice:Math.round(o.eff1.unit*100)/100,
  promoPrice:o.best?Math.round(o.best.unit*100)/100:null,
  promoMinQty:o.best?o.best.minQty:null,
  promoLabel:o.best?(o.best.promo.desc||''):'',
  promoEnd:o.best?(o.best.promo.end||''):'',
  date:o.date||'',dateLabel:fmtPriceDate(o.date),
  nation:!!o.nationIndex,indexOnly:!!o.indexOnly,nationCount:o.nationCount||null};
}
function offers(code){
 return productOffers(String(code==null?'':code).trim()).map(publicOffer);
}
function cheapest(code){
 const list=offers(code);
 return list.length?list[0]:null;
}
function search(q,limit){
 const hits=searchByName(String(q==null?'':q),limit||40);
 const out=hits.map(p=>{
  const prices=p.offers.map(o=>o.eff1.unit);
  return {code:p.code,name:p.name,manuf:p.manuf||'',qty:p.qty||'',unit:p.unit||'',
   offersCount:p.offers.length,relaxed:!!p.relaxed,
   priceMin:prices.length?Math.round(Math.min.apply(null,prices)*100)/100:null,
   priceMax:prices.length?Math.round(Math.max.apply(null,prices)*100)/100:null,
   cheapest:p.offers.length?publicOffer(p.offers[0]):null};
 });
 out.total=hits.total!=null?hits.total:out.length;
 return out;
}
function setLocation(lat,lon,label){
 lat=Number(lat);lon=Number(lon);
 if(!isFinite(lat)||!isFinite(lon)||!lat||!lon)return status();
 const moved=haversineKm(M.loc.lat,M.loc.lon,lat,lon);
 M.loc={lat,lon,label:label||'המיקום שלי'};
 saveMeta();refreshDistances();invalidateIndex();notify();
 /* מעבר משמעותי => הסניפים הקרובים השתנו; מסנכרנים ברקע, לא חוסמים */
 if(moved>0.5)init().then(function(){startSync();});
 return status();
}
function refresh(){return ensureSynced(true);}

function ready(timeoutMs){
 return Promise.race([loadProductIndex(),
  new Promise(res=>setTimeout(()=>res(_indexState.chunksLoaded>0),timeoutMs||12000))]);
}
root.BayitPrices={
 init,ensureSynced,status,offers,cheapest,search,setLocation,refresh,startNationwide,stopNationwide,fmtPriceDate,ready,
 lookup:lookupProduct,diagnostics,reloadIndex:function(){return loadProductIndex(true);},
 CHAINS,
 _test:{parseFileName,latestFile,effectivePrice,bestPromoLabel,promoActive,
  haversineKm,normHe,CHAINS,PRIORITY,syncOrder,productOffers,searchByName,
  setCatalogs:function(list){
   catalogs={};M.stores=[];
   for(const entry of list||[]){
    const st={key:entry.key||(entry.chainId+'|0|'+(entry.storeId||'1')),
     chainId:entry.chainId,subchain:String(entry.subchain||'0'),
     storeId:String(entry.storeId||'1'),storeName:entry.storeName||'סניף',
     city:entry.city||'',address:entry.address||'',
     lat:entry.lat||0,lon:entry.lon||0,
     distKm:(entry.distKm==null?null:entry.distKm)};
    M.stores.push(st);
    catalogs[st.key]=hydrate(st,{items:entry.items||[],promos:entry.promos||[],
     syncedAt:entry.syncedAt||Date.now()});
   }
   invalidateIndex();return status();
  },
  reset:function(){catalogs={};M.stores=[];M.chainStatus={};M.lastDiscover=0;invalidateIndex();}
 }
};
})();
