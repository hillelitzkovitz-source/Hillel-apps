'use strict';
/* קנייה חכמה 3.0.2 — תיקון נסיגת חיפוש (פסק מכשיר 29.12): מאגר בחלקים, בלי בנייה מחדש, אבחון גלוי */
const APP_VERSION='3.0.2', APP_VERSION_CODE=22;
const DEFAULT_VERSION_URL='https://raw.githubusercontent.com/hillelitzkovitz-source/Hillel-Apps/main/prices/version.json';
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
const $=s=>document.querySelector(s);
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=n=>'₪'+(Math.round(n*100)/100).toLocaleString('he-IL',{minimumFractionDigits:2,maximumFractionDigits:2});
const nowIL=()=>new Date().toLocaleString('he-IL',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});
/* תאריך מחיר: קובץ המחירים נושא תאריך; מחיר מאתמול מקובל אם כתוב מתי */
function fmtPriceDate(d){
 if(!d)return '';
 const str=String(d);
 if(/^\d{8}$/.test(str))return str.slice(6,8)+'.'+str.slice(4,6);
 const m=str.match(/^(\d{4})-(\d{2})-(\d{2})/);if(m)return m[3]+'.'+m[2];
 const t=new Date(d);if(!isNaN(t))return String(t.getDate()).padStart(2,'0')+'.'+String(t.getMonth()+1).padStart(2,'0');
 return '';
}
const priceDateLabel=d=>{const f=fmtPriceDate(d);return f?'מעודכן לתאריך '+f:'';};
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

const todayYmd=()=>{const t=new Date();return ''+t.getFullYear()+String(t.getMonth()+1).padStart(2,'0')+String(t.getDate()).padStart(2,'0');};

/* ---------- state ---------- */
let S={city:'פתח תקווה–גבעת שמואל',theme:'light',stores:[],favs:{},cart:{},targets:{},alerts:[],history:{},lastSync:{},seenPromos:{},notify:true,loc:{lat:32.088,lon:34.852,label:'פתח תקווה–גבעת שמואל',source:'default'},radiusKm:5,scope:'radius',excludedChains:{},chainStatus:{},lastDiscover:0,nationStores:{},nationPaused:false,weeklyBaskets:[],receiptChecks:[],seenPromoEnds:{},promoExpiryAlerts:true,recentSearches:[],travelCostPerKm:0};
try{const raw=localStorage.getItem('salchacham');if(raw)S=Object.assign(S,JSON.parse(raw));}catch(e){}
let _saveTimer=null;
function saveNow(){clearTimeout(_saveTimer);_saveTimer=null;try{localStorage.setItem('salchacham',JSON.stringify(S));}catch(e){}}
function save(){if(_saveTimer)return;_saveTimer=setTimeout(saveNow,800);}
document.addEventListener('visibilitychange',()=>{if(document.hidden)saveNow();});
/* שגיאה אחרונה — נרשמת ונראית באבחון, לא נבלעת בשקט (29.12) */
let _lastError=null;
try{_lastError=JSON.parse(localStorage.getItem('salchacham-lasterr')||'null');}catch(e){}
function recordError(where,e){
 _lastError={where:where||'',msg:String((e&&e.message)||e||'שגיאה'),at:Date.now()};
 try{localStorage.setItem('salchacham-lasterr',JSON.stringify(_lastError));}catch(x){}
}
window.addEventListener('error',ev=>recordError('window',ev.message||ev.error));
window.addEventListener('unhandledrejection',ev=>recordError('promise',ev.reason));
function nativeVersion(){
 try{if(Bridge&&Bridge.appVersion)return Bridge.appVersion();}catch(e){}
 return APP_VERSION+' (vc'+APP_VERSION_CODE+')';
}
/* v2.2: טיב טעם וקשת טעמים הוסרו לגמרי לבקשת הלל — ניקוי נתונים שנשמרו */
const REMOVED_CHAINS=['tivtaam','keshet','cofix','superyuda'];
(function purgeRemoved(){
 S.stores=(S.stores||[]).filter(st=>!REMOVED_CHAINS.includes(st.chainId));
 for(const id of REMOVED_CHAINS){delete S.chainStatus[id];delete S.excludedChains[id];}
 S.alerts=(S.alerts||[]).filter(a=>!REMOVED_CHAINS.includes(a.chainId));
 for(const k of Object.keys(S.seenPromos||{}))if(REMOVED_CHAINS.some(id=>k.startsWith(id+'|')))delete S.seenPromos[k];
 for(const k of Object.keys(S.seenPromos||{})){const parts=k.split('|');
  if(parts.length===6){S.seenPromos[parts[0]+'|'+parts[3]+'|'+parts[4]+'|'+parts[5]]=1;delete S.seenPromos[k];}}
 for(const st of S.stores||[])relabelStore(st);
 /* מיגרציה 2.8.3 (הלל: עדיין ״רמי לוי סניף 1״): מוחקים נתוני סניפים
    ישנים שלא ניתן לתייג מחדש בבטחה — אינדקס כל־הארץ, רשימת סניפי
    הארץ ומצב הרשתות — והם נבנים מחדש בסנכרון הבא עם שמות נקיים.
    מועדפים/סל/הגדרות נשמרים. */
 if((S.dataVersion||0)<3){S.dataVersion=3;S.nationStores={};S.chainStatus={};
  try{localStorage.setItem('salchacham-rebuild-nation','1');}catch(e){}}
 for(const k of Object.keys(S.nationStores||{}))relabelStore(S.nationStores[k]);
 for(const id of Object.keys(S.chainStatus||{})){
  const cs=S.chainStatus[id];
  if(cs&&cs.storeName)cs.storeName=storeLabel({storeName:cs.storeName});}
 for(const a of S.alerts||[])if(a.storeName)
  a.storeName=storeLabel({storeName:a.storeName,city:a.city,address:a.address});
 save();
})();
let catalogs={}; /* storeKey -> {chainId,storeName,city,address,subchain,storeId,syncedAt,items:Map code->item,promosByCode:Map,promos:[]} */
let navStack=['home'], currentScreen='home', modalOpen=false;

/* IndexedDB for catalogs */
const idb={db:null,
 open(){return new Promise((res,rej)=>{if(this.db)return res(this.db);const r=indexedDB.open('salchacham',1);
  r.onupgradeneeded=()=>r.result.createObjectStore('catalogs');
  r.onsuccess=()=>{this.db=r.result;res(this.db)};r.onerror=()=>rej(r.error);});},
 async put(k,v){const db=await this.open();return new Promise((res,rej)=>{const tx=db.transaction('catalogs','readwrite');tx.objectStore('catalogs').put(v,k);tx.oncomplete=res;tx.onerror=()=>rej(tx.error);});},
 async get(k){const db=await this.open();return new Promise((res,rej)=>{const rq=db.transaction('catalogs').objectStore('catalogs').get(k);rq.onsuccess=()=>res(rq.result);rq.onerror=()=>rej(rq.error);});},
 async del(k){const db=await this.open();return new Promise(res=>{const tx=db.transaction('catalogs','readwrite');tx.objectStore('catalogs').delete(k);tx.oncomplete=res;tx.onerror=res;});}
};
let nationIndex=new Map(); /* code -> cheapest nationwide offer (all branches, minimal index) */
async function loadNationIndex(){
 try{
  if(localStorage.getItem('salchacham-rebuild-nation')){
   localStorage.removeItem('salchacham-rebuild-nation');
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
let _missingStores=[];
async function loadCatalogs(){
 /* קרובים קודם ובמקביל: החיפוש עובד עליהם מיד. אינדקס כל הארץ
    נטען אחר כך ברקע ולא חוסם פתיחה. סניף ששמור ברשימה אבל הקטלוג
    שלו חסר במטמון (נמחק/נקטע באמצע סנכרון) נספר כחסר ומחייב
    סנכרון מחדש — קודם הוא פשוט נעלם מהחיפוש בשקט. */
 _missingStores=[];
 await Promise.all((S.stores||[]).map(async st=>{
  try{const raw=await idb.get(st.key);
   if(raw)catalogs[st.key]=hydrate(st,raw);else _missingStores.push(st.key);
  }catch(e){_missingStores.push(st.key);recordError('loadCatalogs',e);}
 }));
 invalidateIndex();
 for(const key of Object.keys(catalogs))mergeCatalogIntoUniverse(catalogs[key]);
 setTimeout(()=>{loadNationIndex().then(()=>{mergeNationIntoUniverse();invalidateIndex();refreshSyncUi();
  if(searchQ.trim())renderSearchResults();});},1200);
}
function hydrate(st,raw){
 const items=new Map(),promosByCode=new Map();
 for(const a of raw.items||[])items.set(a[0],{code:a[0],name:a[1],manuf:a[2],qty:a[3],unit:a[4],price:a[5],unitPrice:a[6],weighted:a[7]});
 for(const p of raw.promos||[])for(const pi of p.items){if(!promosByCode.has(pi[0]))promosByCode.set(pi[0],[]);promosByCode.get(pi[0]).push(p);}
 const c=Object.assign({},st,{syncedAt:raw.syncedAt,priceDate:raw.priceDate||'',items,promos:raw.promos||[],promosByCode,distKm:st.distKm});
 return relabelStore(c);
}

/* ---------- native bridge ---------- */
const Bridge=window.Android||window.AndroidBridge||null;
let feedCbSeq=0;const feedWaiters={};
window.__feedChunk=function(cbId,b64,isLast){
 const w=feedWaiters[cbId];if(!w)return;w.parts.push(b64);
 if(isLast){delete feedWaiters[cbId];
  try{const bin=atob(w.parts.join(''));const bytes=new Uint8Array(bin.length);
   for(let i=0;i<bin.length;i++)bytes[i]=bin.charCodeAt(i);
   w.resolve(JSON.parse(new TextDecoder('utf-8').decode(bytes)));
  }catch(e){w.reject(e);}
 }
};
function feedCall(method,args,timeoutMs){
 return new Promise((resolve,reject)=>{
  if(!Bridge||!Bridge[method])return reject(new Error('הגשר הנייטיב לא זמין'));
  const cbId='cb'+(++feedCbSeq);feedWaiters[cbId]={parts:[],resolve,reject};
  try{Bridge[method].apply(Bridge,args.concat([cbId]));}catch(e){delete feedWaiters[cbId];reject(e);}
  setTimeout(()=>{if(feedWaiters[cbId]){delete feedWaiters[cbId];reject(new Error('הבקשה לשרת הרשת התעכבה מעל '+Math.round((timeoutMs||95000)/1000)+' שניות ('+method+')'));}},timeoutMs||95000);
 });
}
window.__onBarcode=function(code){if(!code)return;code=String(code).trim();
 try{
  if(productIndexReady()||(_productIndex&&_productIndex[code])||nationIndex.has(code)||
     Object.values(catalogs).some(c=>c.items.has(code))){openProduct(code);return;}
  toast('טוען מאגר…');
  Promise.race([loadProductIndex(),new Promise(r=>setTimeout(r,15000))])
   .then(()=>openProduct(code));
 }catch(e){recordError('barcode',e);toast('שגיאה בפתיחת המוצר: '+e.message);}
};
function toast(msg){const t=$('#toast');t.textContent=msg;t.classList.remove('hidden');clearTimeout(t._h);t._h=setTimeout(()=>t.classList.add('hidden'),3200);}

/* ---------- filename parsing ---------- */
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

/* ---------- promo / price logic (pure) ---------- */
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
function effectiveRadiusKm(){
 /* אם אין אף סניף בתוך הרדיוס (מיקום שגוי/רדיוס קטן), מרחיבים
    אוטומטית לסניף הקרוב ביותר במקום להציג ריק */
 let any=false,min=Infinity;
 for(const c of Object.values(catalogs)){
  if(c.distKm==null)return S.radiusKm;
  if(c.distKm<=S.radiusKm)any=true;
  if(c.distKm<min)min=c.distKm;
 }
 return any?S.radiusKm:(isFinite(min)?min:S.radiusKm);
}
function storeVisible(c,scope){if(!c)return true;if((scope||S.scope)==='nation')return true;return c.distKm==null||c.distKm<=effectiveRadiusKm();}
let _coverageCache=null;
function coverageText(){
 if(_coverageCache)return _coverageCache;
 const keys=new Set(Object.keys(catalogs));const cities=new Set();const chains=new Set();
 for(const c of Object.values(catalogs)){if(c.city)cities.add(c.city);chains.add(c.chainId);}
 for(const k of Object.keys(S.nationStores||{})){keys.add(k);
  const n=S.nationStores[k];if(n.city)cities.add(n.city);if(n.chainId)chains.add(n.chainId);}
 _coverageCache=keys.size+' סניפים · '+cities.size+' ערים · '+chains.size+' רשתות בארץ';
 return _coverageCache;
}
function setScope(sc){S.scope=sc;save();invalidateIndex();render();
 if(sc==='nation'&&!nationSyncing&&!discovering)startNationwide(false);}
let _indexCache={},_offersMemo={},_lastInvalidate=0,_invalidateTimer=null;
function invalidateIndex(){_indexCache={};_offersMemo={};_dealsCache=null;_coverageCache=null;_lastInvalidate=Date.now();
/* המאגר (_universe) לא נמחק כאן: הוא נבנה פעם אחת ומתווסף בהדרגה.
   מחיקה בכל סנכרון סניף גרמה לבנייה מחדש של עשרות אלפי מוצרים
   שוב ושוב — תקיעות, זיכרון, וחיפוש ריק באמצע (29.12). */}
/* סנכרון ארצי: לא מבטלים אינדקס בכל סניף (בנייה מחדש על מאות אלפי
   מוצרים בכל סניף הקפיאה את הממשק) — לכל היותר פעם ב־5 שניות */
let _lastUniverseRefresh=0;
function invalidateIndexThrottled(){
 /* סנכרון ארצי: מוצרים חדשים מתווספים למאגר בהדרגה (בלי בנייה
    מחדש), לכל היותר פעם ב־15 שניות כדי לא להקפיא הקלדה */
 _offersMemo={};_coverageCache=null;_lastInvalidate=Date.now();
 if(Date.now()-_lastUniverseRefresh>15000){_lastUniverseRefresh=Date.now();
  mergeNationIntoUniverse();
  if(searchQ&&searchQ.trim())renderSearchResults();}
}
function productOffers(code,scope){
 const memoKey=code+'|'+(scope||S.scope);if(_offersMemo[memoKey])return _offersMemo[memoKey];
 const offers=[];
 for(const key of Object.keys(catalogs)){const c=catalogs[key];if(!storeVisible(c,scope))continue;const item=c.items.get(code);if(!item)continue;
  const promos=c.promosByCode.get(code)||[];
  offers.push({storeKey:key,chainId:c.chainId,storeName:c.storeName,city:c.city||'',address:c.address||'',distKm:c.distKm,item,promos,best:bestPromoLabel(item,promos),eff1:effectivePrice(item,promos,1),date:c.priceDate||c.syncedAt});
 }
 if((scope||S.scope)==='nation'){
  const e=nationIndex.get(code);
  if(e&&!catalogs[e.storeKey])offers.push({storeKey:e.storeKey,chainId:e.chainId,storeName:e.storeName,
   city:e.city||'',distKm:e.distKm,date:e.date,nationIndex:true,nationCount:e.count,nationMax:e.maxPrice,
   item:{code,name:e.name||code,manuf:e.manuf||'',qty:e.qty||'',unit:e.unit||'',price:e.regular},promos:[],
   best:e.promoDesc?{promo:{desc:e.promoDesc},minQty:1}:null,eff1:{unit:e.price,total:e.price}});
  const ix=productIndexEntry(code);
  if(ix&&ix.price>0&&!offers.some(o=>o.chainId===ix.chainId&&Math.abs(o.eff1.unit-ix.price)<0.005))
   offers.push({storeKey:'__index__',chainId:ix.chainId,indexOnly:true,
    storeName:'נצפה ב'+chainById(ix.chainId).name+(ix.city&&!/^\d+$/.test(String(ix.city))?' · '+ix.city:''),
    city:/^\d+$/.test(String(ix.city||''))?'':(ix.city||''),distKm:null,date:ix.date,
    item:{code,name:ix.name,manuf:/^(---|לא ידוע|כללי)$/.test(String(ix.manuf||'').trim())?'':(ix.manuf||''),qty:ix.qty||'',unit:ix.unit||'',price:ix.price},promos:[],
    best:null,eff1:{unit:ix.price,total:ix.price}});
 }
 offers.sort((a,b)=>a.eff1.unit-b.eff1.unit);_offersMemo[memoKey]=offers;
 return offers;
}
/* ---------- מאגר חיפוש ארצי ----------
   החיפוש תמיד על כל המאגר: אינדקס ארצי מובנה (שמות+ברקודים+מחיר
   נצפה מתוארך) + סנכרון ארצי מהמכשיר + קטלוגים קרובים. הרדיוס
   מדרג ומציג מחיר — לא מסתיר מוצר.
   29.12 (פסק מכשיר): האינדקס היה קובץ אחד של 8.6MB בשורה אחת,
   והמאגר נבנה מחדש בכל סנכרון. עכשיו: 8 חלקים של ~0.85MB שנטענים
   אחד־אחד עם מצב גלוי, מוצרים נכנסים לחיפוש בהדרגה בפרוסות,
   כשל בחלק אחד לא מפיל את השאר ולא נשמר כמאגר ריק בשקט. */
const PI_CHUNKS=8;
let _productIndex=null,_productIndexMeta=null,_productIndexPromise=null;
let _indexState={state:'idle',chunksLoaded:0,chunksTotal:PI_CHUNKS,failed:[],ms:0,count:0,error:''};
let _universe=null,_lastSearchAt=0,_universeQueue=[],_universeQueueBusy=false;
window.__PI_CHUNK=function(n,obj){
 if(!_productIndex)_productIndex={};
 const codes=Object.keys(obj||{});
 for(const code of codes)_productIndex[code]=obj[code];
 _indexState.count=Object.keys(_productIndex).length;
 _productIndexMeta=window.PRODUCT_INDEX_META||_productIndexMeta;
 queueIndexEntries(codes);
};
function queueIndexEntries(codes){
 for(const code of codes)_universeQueue.push(code);
 processUniverseQueue();
}
function processUniverseQueue(){
 if(_universeQueueBusy)return;_universeQueueBusy=true;
 const step=()=>{
  try{
   const U=getUniverse();
   const slice=_universeQueue.splice(0,1200);
   if(slice.length&&window.SearchCore)
    SearchCore.addEntries(U,slice.map(code=>indexEntryForUniverse(code)).filter(Boolean));
   if(_universeQueue.length){setTimeout(step,0);return;}
  }catch(e){recordError('universeQueue',e);}
  _universeQueueBusy=false;
  refreshSyncUi();
  if(searchQ&&searchQ.trim())renderSearchResults();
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
 _indexState={state:'loading',chunksLoaded:0,chunksTotal:PI_CHUNKS,failed:[],ms:0,
  count:_productIndex?Object.keys(_productIndex).length:0,error:''};
 const t0=Date.now();
 _productIndexPromise=(async()=>{
  for(let n=1;n<=PI_CHUNKS;n++){
   const ok=await loadChunk(n,1);
   if(ok)_indexState.chunksLoaded++;
   _indexState.ms=Date.now()-t0;
   refreshSyncUi();
   await new Promise(r=>setTimeout(r,0)); /* נשימה לממשק בין חלקים */
  }
  _indexState.ms=Date.now()-t0;
  _indexState.state=_indexState.failed.length
   ?(_indexState.chunksLoaded?'partial':'failed'):'ready';
  if(_indexState.state!=='ready')
   _indexState.error='חלקים שלא נטענו: '+_indexState.failed.join(', ');
  _productIndexPromise=null;
  invalidateIndex();refreshSyncUi();render();
  if(searchQ&&searchQ.trim())renderSearchResults();
  return _indexState.state!=='failed';
 })();
 return _productIndexPromise;
}
function productIndexReady(){return _indexState.state==='ready'||_indexState.state==='partial';}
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
 _universe=window.SearchCore?SearchCore.buildUniverse(entries)
  :{list:entries,byCode:new Map(entries.map(e=>[e.code,e]))};
 mergeNationIntoUniverse();
 for(const key of Object.keys(catalogs))mergeCatalogIntoUniverse(catalogs[key]);
 return _universe;
}
function mergeNationIntoUniverse(){
 if(!_universe||!window.SearchCore||!nationIndex.size)return;
 const entries=[];
 for(const e of nationIndex.values())if(e.name)
  entries.push({code:e.code,name:e.name,manuf:e.manuf||'',qty:e.qty||'',unit:e.unit||'',boost:20});
 try{SearchCore.addEntries(_universe,entries);}catch(err){recordError('mergeNation',err);}
}
function mergeCatalogIntoUniverse(c){
 if(!_universe||!window.SearchCore||!c)return;
 const boost=storeVisible(c,'radius')?45:28;
 const entries=[];
 for(const item of c.items.values())
  entries.push({code:item.code,name:item.name,manuf:item.manuf,qty:item.qty,unit:item.unit,boost});
 try{SearchCore.addEntries(_universe,entries);}catch(err){recordError('mergeCatalog',err);}
}
function universeEntry(code){
 const U=getUniverse();
 return U.byCode?U.byCode.get(String(code)):null;
}
function searchProducts(q,limit){
 _lastSearchAt=Date.now();
 const U=getUniverse();
 if(!window.SearchCore){const e=[];e.total=0;return e;}
 const hits=SearchCore.search(U,q,Math.max((limit||30)*2,limit||30));
 const out=hits.map(h=>{
  const e=h.entry;
  const radiusOffers=productOffers(e.code,'radius');
  const nationOffers=productOffers(e.code,'nation');
  return {code:e.code,name:e.name,manuf:e.manuf||'',qty:e.qty||'',unit:e.unit||'',
   score:h.score,relaxed:h.relaxed,radiusOffers,nationOffers,
   offers:S.scope==='nation'?nationOffers:(radiusOffers.length?radiusOffers:nationOffers),
   indexPrice:e.indexPrice||0,indexChain:e.indexChain||'',indexCity:e.indexCity||'',
   indexDate:e.indexDate||'',chainsSeen:e.chainsSeen||0};
 });
 /* רדיוס: מוצרים עם מחיר לידך קודם, אבל שום מוצר לא נעלם.
    כל הארץ: לפי רלוונטיות, הזול בארץ מוצג בכל שורה. */
 if(S.scope==='radius')out.sort((a,b)=>
  ((b.radiusOffers.length?1:0)-(a.radiusOffers.length?1:0))||(b.score-a.score));
 const sliced=out.slice(0,limit||30);
 sliced.total=hits.total!=null?hits.total:out.length;
 return sliced;
}
const normHe=s=>window.SearchCore?SearchCore.normHe(s)
 :String(s||'').replace(/["'׳״]/g,'').replace(/-/g,' ').replace(/\s+/g,' ').trim().toLowerCase();
/* basket: cart {code:qty} -> per-store totals + split optimizer */
function basketTotals(cart){
 const codes=Object.keys(cart);const perStore=[];
 for(const key of Object.keys(catalogs)){const c=catalogs[key];if(!storeVisible(c,'radius'))continue;
  let total=0,regular=0,missing=[];
  for(const code of codes){const item=c.items.get(code);
   if(!item){missing.push(code);continue;}
   const eff=effectivePrice(item,c.promosByCode.get(code)||[],cart[code]);
   total+=eff.total;regular+=item.price*cart[code];}
  perStore.push({storeKey:key,chainId:c.chainId,storeName:c.storeName,distKm:c.distKm,total,regular,missing,saving:regular-total});
 }
 perStore.sort((a,b)=>(a.missing.length-b.missing.length)||(a.total-b.total));
 /* split: cheapest per item across stores */
 let splitTotal=0;const splitLines=[];
 for(const code of codes){const offers=productOffers(code,'radius');if(!offers.length)continue;
  let best=null;
  for(const o of offers){const eff=effectivePrice(o.item,o.promos,cart[code]);
   if(!best||eff.total<best.eff.total)best={o,eff};}
  splitTotal+=best.eff.total;
  splitLines.push({code,qty:cart[code],storeKey:best.o.storeKey,storeName:best.o.storeName,chainId:best.o.chainId,city:best.o.city||'',address:best.o.address||'',distKm:best.o.distKm,lat:(catalogs[best.o.storeKey]||{}).lat||0,lon:(catalogs[best.o.storeKey]||{}).lon||0,total:best.eff.total,promo:best.eff.promo});
 }
 return {perStore,splitTotal,splitLines};
}
/* alerts: compare before/after catalog snapshot for watched codes */
function detectAlerts(prevPrices,newCatalogs,watched,targets,seenPromos){
 const alerts=[];
 for(const code of watched){
  for(const key of Object.keys(newCatalogs)){const c=newCatalogs[key];const item=c.items.get(code);if(!item)continue;
   const promos=(c.promosByCode.get(code)||[]).filter(p=>promoActive(p));
   for(const p of promos){const pk=c.chainId+'|'+(c.storeId||'')+'|'+p.id+'|'+code;
    if(!seenPromos[pk])alerts.push({type:'promo',code,chainId:c.chainId,storeName:c.storeName,desc:p.desc,end:p.end,price:item.price,promoKey:pk,at:Date.now(),read:false});}
   const prev=prevPrices[code+'|'+key];
   if(prev!=null&&item.price<prev-0.001)
    alerts.push({type:'drop',code,chainId:c.chainId,storeName:c.storeName,from:prev,to:item.price,at:Date.now(),read:false});
   const target=targets[code];
   if(target&&item.price<=target)
    alerts.push({type:'target',code,chainId:c.chainId,storeName:c.storeName,to:item.price,target,at:Date.now(),read:false});
  }
 }
 return alerts;
}
function recordHistory(){
 const today=new Date().toISOString().slice(0,10);
 for(const code of Object.keys(S.favs).concat(Object.keys(S.cart))){
  const offers=productOffers(code,'radius');
  const nat=productOffers(code,'nation').filter(o=>!o.indexOnly);
  if(!offers.length&&!nat.length)continue;
  if(!S.history[code])S.history[code]=[];
  const h=S.history[code];
  const best=offers.length?offers[0].eff1.unit:null;
  const bestNat=nat.length?nat[0].eff1.unit:null;
  if(h.length&&h[h.length-1].d===today){if(best!=null)h[h.length-1].p=best;if(bestNat!=null)h[h.length-1].n=bestNat;}
  else h.push({d:today,p:best!=null?best:bestNat,n:bestNat});
  if(h.length>180)h.splice(0,h.length-180);
 }
}
function watchedCodes(){return Array.from(new Set(Object.keys(S.favs).concat(Object.keys(S.cart))));}
function pushBgConfig(){
 if(!Bridge||!Bridge.saveBgConfig)return;
 const cfg={stores:S.stores.filter(st=>!st.nation&&(st.distKm==null||st.distKm<=S.radiusKm))
   .map(st=>({adapter:chainById(st.chainId).adapter,username:chainById(st.chainId).username,subchain:st.subchain,storeId:st.storeId,chainId:st.chainId,chainName:chainById(st.chainId).name,storeName:st.storeName})),
  watched:watchedCodes(),seen:Object.keys(S.seenPromos)};
 try{Bridge.saveBgConfig(JSON.stringify(cfg));}catch(e){}
}
function ingestAlerts(newAlerts){
 if(!newAlerts.length)return;
 for(const a of newAlerts){if(a.promoKey)S.seenPromos[a.promoKey]=1;}
 S.alerts=newAlerts.concat(S.alerts).slice(0,200);save();updateBadge();
 if(S.notify&&Bridge&&Bridge.notify){
  const a=newAlerts[0];const name=(S.favs[a.code]&&S.favs[a.code].name)||a.code;
  Bridge.notify('🏷️ מבצע על מוצר במעקב',name+' — '+(a.desc||('ירד ל-'+money(a.to)))+' · '+chainById(a.chainId).name+' '+a.storeName);
 }
}
function updateBadge(){
 const n=S.alerts.filter(a=>!a.read).length;const b=$('#alertBadge');
 b.textContent=n;b.classList.toggle('hidden',n===0);
}

/* ---------- sync ---------- */
let syncing=false;
async function listChainFiles(chain,storeId){
 const r=await feedCall('feedList',[chain.adapter,chain.username||'',String(storeId||'')],90000);
 if(!r.ok)throw new Error('רשימת קבצים: '+(r.error||'שגיאה לא ידועה'));
 return r.files||[];
}
async function fetchStoreList(chain,files){
 /* מנסים את שני סוגי קבצי הסניפים; מעדיפים רשימה עם שמות/כתובות אמיתיים,
    כדי שלא נגיע לתווית ״סניף N״ כשקובץ אחר כן נושא שמות */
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
 return []; /* לא חובה: נגזור סניפים מקבצי המחירים עצמם */
}
async function syncStore(st,onProgress,prefetchedFiles){
 const chain=chainById(st.chainId);
 const prevPrices={};
 for(const code of watchedCodes())for(const key of Object.keys(catalogs)){
  const it=catalogs[key].items.get(code);if(it)prevPrices[code+'|'+key]=it.price;}
 onProgress&&onProgress('מחפש קבצים עדכניים ב'+chain.name+'…');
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
 onProgress&&onProgress('מוריד מחירים ומבצעים מ'+st.storeName+'…');
 const r=await feedCall('feedSyncStore',[chain.adapter,chain.username||'',priceFile.url,promoFile?promoFile.url:''],90000);
 if(!r.ok||!(r.items&&r.items.length))throw new Error('הורדת מחירים: '+(r.error||'הקובץ חזר ריק'));
 const raw={items:r.items||[],promos:r.promos||[],syncedAt:Date.now(),priceDate:(parseFileName(priceFile.name)||{}).date||todayYmd()};
 try{await idb.put(st.key,raw);}
 catch(e){recordError('idbPut '+st.key,e);/* עובדים מהזיכרון; האבחון יראה את הכשל */}
 catalogs[st.key]=hydrate(st,raw);invalidateIndex();mergeCatalogIntoUniverse(catalogs[st.key]);
 _missingStores=_missingStores.filter(k=>k!==st.key);
 S.lastSync[st.key]=Date.now();save();
 recordHistory();
 const alerts=detectAlerts(prevPrices,catalogs,watchedCodes(),S.targets,S.seenPromos)
  .filter(a=>a.storeName===st.storeName&&a.chainId===st.chainId);
 ingestAlerts(alerts);save();pushBgConfig();
 return {items:raw.items.length,promos:raw.promos.length,alerts:alerts.length,diag:r.diag||''};
}
async function syncAll(onProgress){
 if(syncing)return;syncing=true;
 try{
  for(const st of S.stores){await syncStore(st,onProgress);}
  toast('הסנכרון הושלם ✓');
 }catch(e){toast('שגיאת סנכרון: '+e.message);}
 syncing=false;render();
}

/* ---------- navigation / modal / back ---------- */
function go(scr){
 if(scr!==currentScreen){navStack.push(scr);currentScreen=scr;render();window.scrollTo(0,0);return;}
 render();
}
window.appBack=function(){
 if(modalOpen){closeModal();return true;}
 if(navStack.length>1){navStack.pop();currentScreen=navStack[navStack.length-1];render();return true;}
 return false;
};
function openModal(html){modalOpen=true;const m=$('#modal');$('#modalCard').innerHTML=html;m.classList.remove('hidden');}
function closeModal(){modalOpen=false;$('#modal').classList.add('hidden');}
$('#modal').addEventListener('click',e=>{if(e.target.id==='modal')closeModal();});
function toggleTheme(){S.theme=S.theme==='dark'?'light':'dark';save();applyTheme();}
function applyTheme(){document.body.classList.toggle('dark',S.theme==='dark');}
function render(){
 document.querySelectorAll('.screen').forEach(el=>el.classList.toggle('active',el.id==='scr-'+currentScreen));
 document.querySelectorAll('.tab').forEach(el=>el.classList.toggle('active',el.dataset.scr===currentScreen));
 updateBadge();
 ({home:renderHome,search:renderSearch,favs:renderFavs,cart:renderCart,alerts:renderAlerts,settings:renderSettings}[currentScreen]||renderHome)();
}
function offerLine(icon,label,o){
 if(!o)return '';
 const observed=o.indexOnly?' (מחיר שנצפה, מהאינדקס הארצי)':'';
 return '<br>'+icon+' '+label+': <b>'+money(o.eff1.unit)+'</b> · '+esc(chainById(o.chainId).name)+
  ' · '+esc(o.storeName)+(o.distKm!=null?' · '+fmtDist(o.distKm):'')+
  (o.date?' · '+priceDateLabel(o.date):'')+observed;
}
function productRow(p){
 const rad=p.radiusOffers||productOffers(p.code,'radius');
 const nat=p.nationOffers||productOffers(p.code,'nation');
 const offers=p.offers&&p.offers.length?p.offers:(rad.length?rad:nat);
 const fav=!!S.favs[p.code];
 const promo=rad.find(x=>x.best)||nat.find(x=>x.best);
 const main=(S.scope==='radius'&&rad.length)?rad[0]:(nat[0]||rad[0]||null);
 const bothLine=(rad.length&&nat.length&&rad[0].storeKey!==nat[0].storeKey)
  ?offerLine('🇮🇱','הכי זול בארץ',nat[0])+offerLine('📍','הכי זול לידי',rad[0])
  :(nat.length?offerLine('🇮🇱',rad.length?'הכי זול בארץ ולידי':'הכי זול בארץ',nat[0]):'');
 const noNear=!rad.length;
 return '<div class="item" onclick="openProduct(\''+p.code+'\')">'+thumbHtml(p.code,p.name,p.manuf)+
  '<div class="grow"><div class="item-name">'+esc(p.name)+
  (promo?'<span class="tag">מבצע</span>':'')+
  (p.relaxed?'<span class="tag grey">תוצאה קרובה</span>':'')+
  (noNear?'<span class="tag grey">אין מחיר לידך עדיין</span>':'')+'</div>'+
  '<div class="item-sub">'+esc(p.manuf||'')+(p.qty?' · '+esc(p.qty)+' '+esc(String(p.unit||'').replace(/^100\s*/,'')):'')+bothLine+
  (main&&unitPriceText(main.item,main.eff1.unit)?'<br>⚖️ '+esc(unitPriceText(main.item,main.eff1.unit)):'')+
  (rad.length?'<br>'+rad.length+' חנויות בסביבה':'')+
  (promo&&promo.best?'<br>🏷️ '+esc(promo.best.promo.desc)+' ('+esc(chainById(promo.chainId).name)+')':'')+
  (!main?'<br>נמצא במאגר הארצי — סנכרן את הסביבה/כל הארץ כדי לראות מחיר':'')+
  '</div></div>'+
  '<div class="price-box">'+(main?'<div class="price">'+money(main.eff1.unit)+'</div>':'<div class="price">—</div>')+
  '<button class="star'+(fav?' on':'')+'" onclick="event.stopPropagation();toggleFav(\''+p.code+'\')" aria-label="מועדף">★</button></div></div>';
}
function toggleFav(code){
 if(S.favs[code])delete S.favs[code];
 else{const offers=productOffers(code,'nation');const ue=universeEntry(code);S.favs[code]={name:offers.length?offers[0].item.name:(ue?ue.name:code),addedAt:Date.now()};toast('נוסף למועדפים ★ תקבל התראה על מבצע');}
 save();pushBgConfig();render();
}
function addToCart(code,qty){
 S.cart[code]=Math.max(0,(S.cart[code]||0)+(qty||1));
 if(!S.cart[code])delete S.cart[code];
 save();pushBgConfig();
}


/* ---------- location / discovery: zero store commitment ---------- */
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
const fmtDist=d=>d==null?'':(d<1?Math.round(d*1000)+' מ׳':(Math.round(d*10)/10)+' ק״מ');
function storeDistance(st){
 if(st.lat&&st.lon)return haversineKm(S.loc.lat,S.loc.lon,st.lat,st.lon);
 const c=cityCoords(st.city||'');
 if(c)return haversineKm(S.loc.lat,S.loc.lon,c[0],c[1]);
 return null;
}
function refreshDistances(){
 for(const st of S.stores){st.distKm=candidateDistance(st);
  if(catalogs[st.key])catalogs[st.key].distKm=st.distKm;}
}
function setLocation(lat,lon,label,source){
 S.loc={lat,lon,label:label||'המיקום שלי',source:source||'gps'};
 S.city=label||S.city;save();refreshDistances();invalidateIndex();render();
 discoverAndSync(true);
}
let _locTimer=null;
window.__onLocation=function(lat,lon,err){
 clearTimeout(_locTimer);
 if(err||!lat){toast((err||'לא הצלחנו לאתר מיקום')+' — נשאר בפתח תקווה–גבעת שמואל');
  if(!S.loc||S.loc.source==='default')discoverAndSync(true);return;}
 setLocation(lat,lon,'המיקום שלי','gps');
};
function useMyLocation(){
 toast('מאתר מיקום…');
 clearTimeout(_locTimer);
 _locTimer=setTimeout(()=>window.__onLocation(0,0,'המיקום לא הגיב תוך 8 שניות'),8000);
 if(Bridge&&Bridge.requestLocation){Bridge.requestLocation();return;}
 if(navigator.geolocation){navigator.geolocation.getCurrentPosition(
  p=>window.__onLocation(p.coords.latitude,p.coords.longitude,''),
  ()=>window.__onLocation(0,0,'לא הצלחנו לאתר מיקום'),
  {timeout:7000,maximumAge:600000});return;}
 window.__onLocation(0,0,'מיקום לא זמין במכשיר הזה');
}
let discovering=false,discoverMsg='',discoverPct=0,discoverDone=0,discoverTotal=0,discoverOk=0,discoverStop=false;
let chainPool={}; /* chainId -> {cands,files} מהסנכרון המקומי, לסנכרון ארצי */
let nationSyncing=false,nationDone=0,nationTotal=0,nationMsg='',nationStop=false;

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
  if(hay.includes(normHe(k))){const c=CITY_COORDS[k];return haversineKm(S.loc.lat,S.loc.lon,c[0],c[1]);}
 }
 const zc=zipCoords(st.zip);
 if(zc)return haversineKm(S.loc.lat,S.loc.lon,zc[0],zc[1]);
 return null;
}
async function discoverChain(chain){
 const t0=Date.now();
 S.chainStatus[chain.id]={state:'working',at:t0};save();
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
 const limit=Math.max(S.radiusKm,10);
 const near=cands.filter(st=>st.distKm==null||st.distKm<=limit);
 const poolAll=near.length?near:cands; /* הקרוב ביותר גם אם רחוק מהרדיוס */
 /* שורש התקלה: סניף אחד לרשת = מבחר של פורמט אחד בלבד (שלי מול דיל
    מול יש/BE). עכשיו: הקרוב ביותר מכל תת־רשת, עד 3 (4 ברדיוס 10). */
 const take=S.radiusKm>=10?4:3;
 const seenSub=new Set(),pool=[];
 for(const st of poolAll){
  const sub=String(st.subchain||'');
  if(!seenSub.has(sub)){seenSub.add(sub);pool.push(st);}
 }
 for(const st of poolAll)if(!pool.includes(st))pool.push(st);
 /* מנסים סניפים מהקרוב לרחוק עד שמצליחים: סניף קרוב בלי קובץ מחירים
    ברשימה לא מפיל את הרשת ולא גורם לבחירת סניף רחוק בלי ניסיון */
 let items=0,lastErr=null,okCount=0,attempts=0;const okStores=[];
 for(const st of pool){
   if(okCount>=take||attempts>=10)break;
   attempts++;
   try{
    const r=await syncStore(st,null,files);
    items+=r.items;okCount++;okStores.push(st);
    save();
   }catch(e){lastErr=e;}
 }
 if(!okCount)throw lastErr||new Error('הסנכרון נכשל');
 /* מחליפים את סניפי הרשת הישנים בחדשים — אחרת קטלוגים ישנים/רחוקים
    נשארים במאגר ומבלבלים חיפוש ומחירים */
 const keep=new Set(okStores.map(st=>st.key));
 S.stores=S.stores.filter(st=>st.chainId!==chain.id||keep.has(st.key));
 for(const st of okStores){
  const i=S.stores.findIndex(x=>x.key===st.key);
  if(i>=0)S.stores[i]=Object.assign({},S.stores[i],st);else S.stores.push(st);
 }
 /* קודם שומרים את רשימת הסניפים החדשה לדיסק, ורק אז מוחקים
    קטלוגים ישנים. בסדר ההפוך, קטיעה באמצע (זיכרון/סגירה) השאירה
    רשימה ישנה בלי קטלוגים — מוצרים נעלמו בשקט (29.12). */
 saveNow();
 for(const key of Object.keys(catalogs))
  if(catalogs[key].chainId===chain.id&&!keep.has(key)){delete catalogs[key];idb.del(key);}
 invalidateIndex();save();
 const first=okStores[0];
 S.chainStatus[chain.id]={state:'ok',storeName:first.storeName,distKm:first.distKm,items,stores:okCount,at:Date.now(),ms:Date.now()-t0,files:files.length};
 save();pushBgConfig();
 return okCount;
}


/* ---------- סנכרון ארצי: כל הסניפים ----------
   הלל ביקש 21.12: לסנכרן את כל הסניפים, לא רק מייצגים. זה אלפי
   קבצים, אז: קרובים קודם, אחר כך כל השאר ברקע בהדרגה, 2 במקביל,
   עם התקדמות אמיתית, עצירה/המשך, ומצב שנשמר בין הפעלות. סניפים
   רחוקים לא נשמרים כקטלוג מלא (זה היה גיגה־בייטים) אלא כאינדקס
   מינימלי: לכל מוצר המחיר הזול בארץ, הסניף, התאריך, וטווח. */
async function mergeNationStore(st,items,promos,date){
 const promosByCode=new Map();
 for(const p of promos||[])for(const pi of p.items||[]){
  if(!promosByCode.has(pi[0]))promosByCode.set(pi[0],[]);
  promosByCode.get(pi[0]).push(p);}
 let _n=0;
 for(const a of items||[]){
  if(++_n%1000===0)await new Promise(r=>setTimeout(r,0)); /* yield: לא חוסמים ממשק */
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
 S.nationStores[st.key]={chainId:st.chainId,storeName:st.storeName,city:st.city||'',address:st.address||'',
  distKm:st.distKm,date,items:r.items.length};
 _coverageCache=null;saveNationIndex();invalidateIndexThrottled();
}
function nationJobs(){
 const jobs=[];let total=0,done=0;
 const freshAfter=Date.now()-36*3600*1000;
 for(const chain of CHAINS){
  if(chain.adapter==='none'||S.excludedChains[chain.id])continue;
  const pool=chainPool[chain.id];if(!pool)continue;
  for(const c of pool.cands){
   if(!latestFile(pool.files,'PriceFull',c.subchain,c.storeId))continue;
   total++;
   const cat=catalogs[c.key];
   const nat=(S.nationStores||{})[c.key];
   const natFresh=nat&&nat.date&&nat.date>=todayYmd().slice(0,6)+'01'&&
     (Date.now()-new Date(nat.date.slice(0,4)+'-'+nat.date.slice(4,6)+'-'+nat.date.slice(6,8)).getTime()<freshAfter);
   if(cat||natFresh){done++;continue;}
   jobs.push({chain,st:c,files:pool.files});
  }
 }
 /* סדר חכם: קודם סניף אחד מכל רשת/תת־רשת (מבחר מוצרים מרבי מהר),
    אחר כך כל השאר מהקרוב לרחוק (מחיר זול בארץ מדויק יותר) */
 const dist=j=>(j.st.distKm==null?9999:j.st.distKm);
 jobs.sort((a,b)=>dist(a)-dist(b));
 const seenCombo=new Set(),first=[],rest=[];
 for(const j of jobs){
  const combo=j.chain.id+'|'+String(j.st.subchain||'');
  if(!seenCombo.has(combo)){seenCombo.add(combo);first.push(j);}else rest.push(j);
 }
 return {jobs:first.concat(rest),total,done};
}
async function startNationwide(force){
 if(nationSyncing||discovering)return;
 if(!Object.keys(chainPool).length){
  /* אחרי הפעלה מחדש אין רשימות קבצים בזיכרון: מגלים קודם, והסנכרון
     הארצי יתחיל לבד בסוף הגילוי */
  S.nationPaused=false;save();discoverAndSync(true);return;
 }
 const plan=nationJobs();
 nationTotal=plan.total;nationDone=plan.done;
 if(!plan.jobs.length){nationMsg='';refreshSyncUi();return;}
 nationSyncing=true;nationStop=false;S.nationPaused=false;save();refreshSyncUi();
 const queue=plan.jobs.slice();
 let cerberusChain=Promise.resolve(),lastCerberusAt=0;
 function runJob(job){
  const exec=async()=>{
   nationMsg=job.chain.name+' · '+(job.st.city||job.st.storeName)+
    (job.st.distKm!=null?' · '+fmtDist(job.st.distKm):'');
   refreshSyncUi();
   try{
    await Promise.race([syncNationStore(job),
     new Promise((_,rej)=>setTimeout(()=>rej(new Error('timeout')),100000))]);
   }catch(e){/* סניף שנכשל לא מפיל את השאר; ינוסה שוב בהמשך */}
   nationDone++;
   if(nationDone%50===0)save();
  };
  if(job.chain.adapter==='cerberus'){
   /* Cerberus: אחת־אחת עם מרווח — לא מציפים את השרת */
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
   while(Date.now()-_lastSearchAt<2500&&!nationStop)
    await new Promise(r=>setTimeout(r,400)); /* חיפוש קודם לסנכרון */
   const job=queue.shift();
   await runJob(job);
   await new Promise(r=>setTimeout(r,250)); /* לא להציף שרתים */
  }
 }
 await Promise.all([worker(),worker()]);
 nationSyncing=false;nationMsg='';S.lastNation=Date.now();
 if(nationStop){S.nationPaused=true;}
 save();saveNationIndex();refreshDistances();invalidateIndex();pushBgConfig();render();
 saveNationIndex();toast(nationStop?'הסנכרון הארצי נעצר: '+nationDone+'/'+nationTotal+' סניפים — אפשר להמשיך בכל רגע'
  :'כל הסניפים סונכרנו: '+coverageText()+' ✓');
}
function stopNationwide(){nationStop=true;S.nationPaused=true;save();
 toast('הסנכרון הארצי ייעצר אחרי הסניפים הנוכחיים');}

/* ---------- connectivity / DNS ----------
   אבחון 20.12: כל הדומיינים נכשלו UnknownHost בבת אחת — כשל DNS/רשת
   במכשיר, לא 20 שרתים מתים. בודקים קישוריות לפני סנכרון, עוצרים
   בנימוס עם הודעה ברורה, ומנסים שוב עם backoff במקום לסמן הכל כשגיאה. */
let lastNetProbe=null;
function isDnsError(msg){
 return /UnknownHost|Unable to resolve|No address associated|אין חיבור לשרת הרשת/.test(String(msg||''));
}
function connType(){
 const c=navigator.connection||{};
 if(c.type)return c.type==='wifi'?'Wi-Fi':c.type==='cellular'?'סלולרי':c.type;
 return c.effectiveType?('סלולרי/אחר ('+c.effectiveType+')'):'לא ידוע';
}
async function probeOnce(url){
 try{
  const ctl=new AbortController();const t=setTimeout(()=>ctl.abort(),3000);
  await fetch(url,{mode:'no-cors',cache:'no-store',signal:ctl.signal});
  clearTimeout(t);return true;
 }catch(e){return false;}
}
async function probeConnectivity(){
 const hosts=['https://prices.shufersal.co.il/','https://raw.githubusercontent.com/'];
 const results=await Promise.all(hosts.map(probeOnce));
 const ok=results.some(Boolean);
 lastNetProbe={at:Date.now(),ok,type:connType(),online:navigator.onLine!==false,
  detail:hosts.map((h,i)=>h.replace('https://','').replace('/','')+':'+(results[i]?'✓':'✗')).join(' · ')};
 try{localStorage.setItem('salchacham-net',JSON.stringify(lastNetProbe));}catch(e){}
 return lastNetProbe;
}
async function waitForNetwork(){
 /* 3 ניסיונות עם backoff לפני שמוותרים על הסנכרון */
 const delays=[0,4000,10000];
 for(let i=0;i<delays.length;i++){
  if(delays[i]){discoverMsg='ממתין לחיבור רשת… ניסיון '+(i+1)+'/3';refreshSyncUi();
   await new Promise(r=>setTimeout(r,delays[i]));}
  const probe=await probeConnectivity();
  if(probe.ok)return true;
 }
 return false;
}

/* Cerberus circuit breaker (21.12): server closed connections at greet
   for every chain + independent ECONNREFUSED that morning. One closed
   door = whole family waits, instead of 9 chains hammering it. */
function isCerberusClosed(msg){return /CERBERUS_CLOSED/.test(String(msg||''));}
let cerberusBlockedUntil=0;
try{cerberusBlockedUntil=+localStorage.getItem('salchacham-cerberus-blocked')||0;}catch(e){}
function markCerberusBlocked(){
 cerberusBlockedUntil=Date.now()+2*3600*1000;
 try{localStorage.setItem('salchacham-cerberus-blocked',String(cerberusBlockedUntil));}catch(e){}
 for(const c of CHAINS)if(c.adapter==='cerberus'&&!(S.chainStatus[c.id]&&S.chainStatus[c.id].state==='ok'))
  S.chainStatus[c.id]={state:'blocked',msg:'שרת הרשתות סוגר חיבורים כרגע — ינוסה שוב מאוחר יותר',at:Date.now()};
 save();
 /* retry once after 30 min if the app stays open */
 setTimeout(()=>{if(!discovering)discoverAndSync(true);},30*60*1000);
}
async function discoverAndSync(force){
 if(discovering)return;
 const stale=!S.lastDiscover||Date.now()-S.lastDiscover>12*3600*1000;
 if(!force&&!stale&&Object.keys(catalogs).length&&!_missingStores.length)return;
 discovering=true;discoverStop=false;discoverPct=0;discoverMsg='בודק חיבור רשת…';discoverDone=0;discoverOk=0;
 const chains=CHAINS.filter(c=>c.adapter!=='none'&&!S.excludedChains[c.id]);
 discoverTotal=chains.length;render();
 /* בדיקת רשת במקביל, לא חוסמת: קודם המתנה של עד כ־50 שניות לפני
    שהסנכרון בכלל התחיל נראתה כמו תקיעה. הרשתות עצמן יגלו DNS. */
 probeConnectivity();
 let dnsStreak=0,netAborted=false;
 const dnsRetry=[];
 const queue=chains.slice();
 async function runChain(chain){
  discoverMsg=chain.name;refreshSyncUi();
  try{
   const n=await Promise.race([discoverChain(chain),
    new Promise((_,rej)=>setTimeout(()=>rej(new Error('הרשת לא הגיבה תוך 100 שניות — ממשיך לשאר הרשתות')),100000))]);
   discoverOk+=n;dnsStreak=0;
  }catch(e){
   if(chain.adapter==='cerberus'&&isCerberusClosed(e.message)){
    dnsStreak=0;markCerberusBlocked();
    S.chainStatus[chain.id]={state:'blocked',msg:e.message.replace('CERBERUS_CLOSED: ',''),at:Date.now()};save();
   }else if(isDnsError(e.message)){
    dnsStreak++;dnsRetry.push(chain);
    S.chainStatus[chain.id]={state:'net',msg:'כשל DNS/חיבור — ינוסה שוב',at:Date.now()};save();
    if(dnsStreak>=3&&discoverOk===0)netAborted=true;
   }else if(chain.id==='wolt'){
    dnsStreak=0;
    S.chainStatus[chain.id]={state:'none',msg:'וולט לא זמינה כרגע',at:Date.now()};save();
   }else{
    dnsStreak=0;
    S.chainStatus[chain.id]={state:'error',msg:e.message,at:Date.now()};save();
   }
  }
  discoverDone++;discoverPct=Math.round(discoverDone/chains.length*100);
  refreshSyncUi();
 }
 /* מקביליות מבוקרת: רשתות רגילות 2 במקביל, אבל רשתות Cerberus
    (רמי לוי/יוחננוף/אושר עד…) אחת־אחת בלבד — כניסות FTPS מקבילות
    מאותה כתובת נחסמות/מתעכבות בשרת NCR, וזו סיבה סבירה לכך שכל
    משפחת Cerberus נכשלה יחד. רשת תקועה נחתכת ב־100 שניות. */
 const cerberusQueue=queue.filter(c=>c.adapter==='cerberus');
 if(cerberusBlockedUntil>Date.now()&&!force){
  /* still in cooldown: don't touch the refusing server at all */
  for(const c of cerberusQueue)if(!(S.chainStatus[c.id]&&S.chainStatus[c.id].state==='ok'))
   S.chainStatus[c.id]={state:'blocked',msg:'שרת הרשתות סוגר חיבורים כרגע — ינוסה שוב מאוחר יותר',at:Date.now()};
  cerberusQueue.length=0;save();
 }
 const otherQueue=queue.filter(c=>c.adapter!=='cerberus');
 async function worker(q){
  while(q.length&&!netAborted&&!discoverStop){
   const chain=q.shift();
   await runChain(chain);
  }
 }
 async function cerberusWorker(){
  let first=true;
  while(cerberusQueue.length&&!netAborted&&!discoverStop){
   if(cerberusBlockedUntil>Date.now()&&!first)break; /* breaker tripped */
   if(!first)await new Promise(r=>setTimeout(r,4000)); /* breathe between chains */
   first=false;
   await runChain(cerberusQueue.shift());
  }
 }
 await Promise.all([worker(otherQueue),worker(otherQueue),cerberusWorker()]);
 if(netAborted){
  discovering=false;discoverMsg='';
  toast('החיבור נפל באמצע הסנכרון (DNS). בדוק Wi-Fi/נתונים ונסה שוב — הרשתות לא סומנו כשגיאה קבועה.');
  refreshDistances();invalidateIndex();render();return;
 }
 /* ניסיון חוזר אחד לרשתות שנכשלו DNS, אחרי המתנה קצרה ובדיקת רשת */
 if(dnsRetry.length){
  discoverMsg='מנסה שוב רשתות שנכשלו בגלל חיבור…';refreshSyncUi();
  await new Promise(r=>setTimeout(r,3000));
  if(true){
   for(const chain of dnsRetry){
    discoverDone--; /* runChain יספור מחדש */
    await runChain(chain);
    if(S.chainStatus[chain.id]&&S.chainStatus[chain.id].state==='net')
     S.chainStatus[chain.id]={state:'error',msg:'כשל DNS/חיבור גם בניסיון חוזר',at:Date.now()};
    save();
   }
  }
 }
 discovering=false;discoverMsg='';S.lastDiscover=Date.now();save();
 refreshDistances();invalidateIndex();pushBgConfig();render();
 toast(discoverOk?'סונכרנו '+discoverOk+' סניפים בסביבה ✓':'לא הצלחנו לסנכרן סניפים בסביבה — בדוק חיבור');
 if(discoverOk&&!discoverStop)setTimeout(()=>{if(!discovering)startNationwide(false);},15000); /* ארצי אחרי שהקרוב התייצב */
}
/* Update sync status + live results without rebuilding the screen,
   so typing in the product search is never interrupted by a sync. */
function syncStatusText(){
 const synced=Object.keys(catalogs).length;
 const okChains=CHAINS.filter(c=>S.chainStatus[c.id]&&S.chainStatus[c.id].state==='ok').length;
 const totalItems=Object.values(catalogs).filter(storeVisible).reduce((a,c)=>a+c.items.size,0);
 if(discovering)return 'מסנכרן סופרים בסביבה ('+discoverDone+'/'+discoverTotal+' רשתות, '+discoverOk+' סניפים נכנסו)… '+discoverMsg+' · כבר במאגר: '+synced+' סניפים מ־'+okChains+' רשתות, '+totalItems.toLocaleString('he-IL')+' מוצרים — אפשר לחפש כבר עכשיו';
 if(nationSyncing)return '🇮🇱 מסנכרן את כל הסניפים בארץ ברקע ('+nationDone+'/'+nationTotal+')… '+nationMsg+' · כרגע: '+coverageText()+' — אפשר לחפש';
 const idxTxt=_indexState.state==='loading'
  ?' · טוען מאגר ארצי: חלק '+_indexState.chunksLoaded+'/'+_indexState.chunksTotal
  :_indexState.state==='partial'?' · ⚠️ המאגר הארצי חלקי ('+_indexState.error+')'
  :_indexState.state==='failed'?' · ⚠️ המאגר הארצי לא נטען':'';
 if(synced)return synced+' סניפים מ־'+okChains+' רשתות · כיסוי ארצי: '+coverageText()+' · מאגר חיפוש: '+universeCount().toLocaleString('he-IL')+' מוצרים'+idxTxt+(S.lastDiscover?' · עודכן '+new Date(S.lastDiscover).toLocaleString('he-IL'):'');
 return universeCount()?'החיפוש עובד על המאגר הארצי ('+universeCount().toLocaleString('he-IL')+' מוצרים)'+idxTxt+' — סנכרן סביבה למחירים לידך':'טוען מאגר ארצי…';
}
let _syncUiTimer=null,_syncUiLast=0;
function refreshSyncUi(){
 /* ריסון: מקסימום פעם בשנייה, בלי רינדור מסך שלם ובלי לגעת
    בגלילה/מיקוד — קודם כל סניף רינדר מחדש והמסך קפץ ונתקע */
 const now=Date.now(),wait=1000-(now-_syncUiLast);
 if(wait>0){if(!_syncUiTimer)_syncUiTimer=setTimeout(()=>{_syncUiTimer=null;refreshSyncUi();},wait);return;}
 _syncUiLast=now;
 const txt=syncStatusText();
 document.querySelectorAll('.sync-status').forEach(el=>{if(el.textContent!==txt)el.textContent=txt;});
 document.querySelectorAll('.sync-progress i').forEach(el=>{el.style.width=discoverPct+'%';});
 document.querySelectorAll('.nation-progress').forEach(el=>{
  el.textContent=nationSyncing?' · מסנכרן את כל הסניפים ברקע מהקרוב לרחוק: '+nationDone+'/'+nationTotal+' · '+nationMsg
   :S.nationPaused&&nationTotal?' · הסנכרון הארצי נעצר ב־'+nationDone+'/'+nationTotal+' סניפים':'';});
}
async function retryChain(id){
 const chain=chainById(id);if(!chain||discovering)return;
 if(chain.adapter==='cerberus'){cerberusBlockedUntil=0;try{localStorage.removeItem('salchacham-cerberus-blocked');}catch(e){}}
 toast('מנסה שוב את '+chain.name+'…');
 try{await discoverChain(chain);toast(chain.name+' סונכרן ✓');}
 catch(e){S.chainStatus[id]={state:'error',msg:e.message};save();toast(chain.name+': '+e.message);}
 refreshDistances();invalidateIndex();render();
}

/* ---------- תמונות מוצר ----------
   יצרן רשמי (packshot) אם המקור מסומן producer/GDSN; אחרת איור
   קטגוריה נקי ברשימה, וצילום משתמש מ־Open Food Facts רק בפרטי
   המוצר ומסומן. אין מאגר packshot ישראלי חופשי חוקי (GS1 דורש
   רישיון API, תמונות רשתות שמורות בזכויות) — לא מעתיקים. */
let imgCache={};
try{imgCache=JSON.parse(localStorage.getItem('salchacham-img2')||'{}');}catch(e){}
function saveImgCache(){try{localStorage.setItem('salchacham-img2',JSON.stringify(imgCache));}catch(e){}}
function imgEntry(code){
 const v=imgCache[code];
 if(!v)return null;
 return typeof v==='string'?{url:v,kind:'user'}:v;
}
function thumbHtml(code,name,manuf){
 const img=imgEntry(code);
 const inner=(img&&img.kind==='producer'&&img.url)
  ?'<img src="'+esc(img.url)+'" alt="" loading="lazy">'
  :(window.ProductImages?ProductImages.tileHtml(name||'',manuf||''):'<span>🏷️</span>');
 return '<div class="thumb" data-imgwrap="'+esc(code)+'">'+inner+'</div>';
}
function userPhotoHtml(code){
 const img=imgEntry(code);
 if(!img||img.kind!=='user'||!img.url)return '';
 return '<div class="user-photo"><img src="'+esc(img.url)+'" alt="" loading="lazy">'+
  '<span>צילום משתמש · Open Food Facts (CC BY-SA) — לא תמונת יצרן רשמית</span></div>';
}
let imgFetching=false;
async function ensureImages(codes){
 const missing=[...new Set((codes||[]).filter(c=>c&&imgCache[c]===undefined))].slice(0,24);
 if(!missing.length||imgFetching)return;
 imgFetching=true;
 for(const code of missing){
  try{
   const r=await fetch('https://world.openfoodfacts.org/api/v2/product/'+encodeURIComponent(code)+
    '.json?fields=image_front_url,image_front_small_url,image_url,data_sources,data_sources_tags');
   const j=await r.json();const pr=j&&j.product;
   const kind=window.ProductImages?ProductImages.kindFromOff(pr):null;
   const url=pr&&(kind==='producer'
     ?(pr.image_front_url||pr.image_url||pr.image_front_small_url)
     :(pr.image_front_small_url||pr.image_front_url||pr.image_url));
   imgCache[code]=url?{url,kind:kind||'user'}:'';
  }catch(e){imgCache[code]='';}
  const img=imgEntry(code);
  if(img&&img.kind==='producer'&&img.url){
   document.querySelectorAll('[data-imgwrap="'+code+'"]').forEach(el=>{
     el.innerHTML='<img src="'+esc(img.url)+'" alt="" loading="lazy">';});
  }
 }
 saveImgCache();imgFetching=false;
}

/* ---------- screens ---------- */
let _dealsCache=null;
function dealsFeed(){
 if(_dealsCache)return _dealsCache;
 const deals=[];
 for(const key of Object.keys(catalogs)){const c=catalogs[key];if(!storeVisible(c,'radius'))continue;
  for(const p of c.promos){if(!promoActive(p))continue;
   for(const pi of p.items){const item=c.items.get(pi[0]);if(!item)continue;
    const minQty=Math.max(1,pi[1]||1);
    const eff=effectivePrice(item,[p],minQty);
    if(eff.saving>0.5)deals.push({code:pi[0],name:item.name,manuf:item.manuf,qty:item.qty,unit:item.unit,chainId:c.chainId,storeName:c.storeName,distKm:c.distKm,desc:p.desc,end:p.end,price:item.price,unitP:eff.unit,saving:eff.saving,minQty});
   }}}
 deals.sort((a,b)=>b.saving-a.saving);
 const seen=new Set(),out=[];
 for(const d of deals){const k=d.code+'|'+d.chainId;if(seen.has(k))continue;seen.add(k);out.push(d);if(out.length>=40)break;}
 _dealsCache=out;return out;
}

function scopeToggle(){
 return '<div class="chips" style="margin:10px 0 0"><span class="note" style="align-self:center">מחירים:</span>'+
  '<button class="chip'+(S.scope==='nation'?' on':'')+'" onclick="setScope(\'nation\')">🇮🇱 כל הארץ</button>'+
  '<button class="chip'+(S.scope==='radius'?' on':'')+'" onclick="setScope(\'radius\')">📍 הרדיוס שלי ('+S.radiusKm+' ק״מ)</button>'+
  (nationSyncing?'<button class="chip" onclick="stopNationwide()">⏸ עצור</button>'
   :'<button class="chip" onclick="startNationwide(true)">'+(S.nationPaused?'▶ המשך סנכרון כל הסניפים':'⟳ סנכרן את כל הסניפים בארץ')+'</button>')+'</div>'+
  '<p class="note" style="margin:6px 2px 0">כיסוי ארצי: '+coverageText()+
  '<span class="nation-progress">'+(nationSyncing?' · מסנכרן את כל הסניפים ברקע מהקרוב לרחוק: '+nationDone+'/'+nationTotal+' · '+esc(nationMsg)
   :S.nationPaused&&nationTotal?' · הסנכרון הארצי נעצר ב־'+nationDone+'/'+nationTotal+' סניפים':'')+'</span>'+
  ' · החיפוש תמיד בכל המאגר הארצי'+(universeCount()?' ('+universeCount().toLocaleString('he-IL')+' מוצרים)':'')+'</p>';
}
function locationBar(){
 return '<div class="card locbar"><div class="row"><div class="grow">'+
  '<div class="item-name">📍 הסביבה שלי: '+esc(S.loc.label||S.city)+'</div>'+
  '<div class="item-sub sync-status">'+esc(syncStatusText())+'</div></div>'+
  '<button class="btn small" onclick="useMyLocation()">המיקום שלי</button></div>'+
  '<label class="f" for="citySearch">🏙️ עיר / כתובת (לא חיפוש מוצר)</label>'+
  '<div class="row"><input type="search" id="citySearch" class="grow" placeholder="למשל: גבעת שמואל" value="" onkeydown="if(event.key===\'Enter\')searchCity()">'+
  '<button class="btn small ghost" onclick="searchCity()">עבור לעיר</button></div>'+
  '<div class="chips"><span class="note" style="align-self:center">רדיוס:</span>'+
  [2,5,10].map(r=>'<button class="chip'+(S.radiusKm===r?' on':'')+'" onclick="setRadius('+r+')">'+r+' ק״מ</button>').join('')+
  '<button class="chip" onclick="discoverAndSync(true)">⟳ רענן סביבה</button>'+
  (discovering?'<button class="chip" onclick="stopDiscover()">⏸ עצור סנכרון</button>':'')+'</div>'+scopeToggle()+
  (discovering?'<div class="progress sync-progress"><i style="width:'+discoverPct+'%"></i></div>':'')+
  '</div>';
}
function locationChip(){
 return '<div class="chips" style="margin:12px 0 0"><span class="chip on">📍 '+esc(S.loc.label||S.city)+' · '+S.radiusKm+' ק״מ</span>'+
  '<button class="chip" onclick="go(\'settings\')">שנה עיר / רדיוס</button>'+
  '<button class="chip" onclick="useMyLocation()">המיקום שלי</button></div>'+
  '<p class="note sync-status" style="margin:8px 2px 0">'+esc(syncStatusText())+'</p>';
}
function setRadius(r){S.radiusKm=r;save();invalidateIndex();render();
 if(r>=10)discoverAndSync(false);}
async function searchCity(){
 const q=($('#citySearch')||{}).value||'';if(!q.trim())return;
 const known=cityCoords(q);
 if(known){setLocation(known[0],known[1],q.trim(),'city');return;}
 try{
  const r=await fetch('https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=il&q='+encodeURIComponent(q));
  const j=await r.json();
  if(j&&j[0]){setLocation(parseFloat(j[0].lat),parseFloat(j[0].lon),q.trim(),'city');return;}
  toast('לא נמצא מקום כזה');
 }catch(e){toast('חיפוש המקום נכשל — בדוק חיבור');}
}
let _searchTimer=null;
function onSearchInput(el){
 if(el.value!==searchQ)_searchShown=40;
 searchQ=el.value;
 if(searchQ.trim().length>=3)rememberSearch(searchQ);
 document.querySelectorAll('.big-search').forEach(i=>{if(i!==el)i.value=searchQ;});
 clearTimeout(_searchTimer);
 _searchTimer=setTimeout(renderSearchResults,180); /* debounce */
}
const SEARCH_CATS=['חלב וגבינות','לחם ומאפים','עוף ובשר','ירקות ופירות','חטיפים','קפה ותה','שתייה','קפואים','ניקיון וטיפוח','תינוקות'];
function quickSearch(q){
 searchQ=q;_searchShown=40;rememberSearch(q);
 document.querySelectorAll('.big-search').forEach(i=>{i.value=q;});
 renderSearchResults();
}
function rememberSearch(q){
 q=String(q||'').trim();if(q.length<2)return;
 S.recentSearches=[q].concat((S.recentSearches||[]).filter(x=>x!==q)).slice(0,8);save();
}
function productSearchCard(idSuffix){
 const recent=(S.recentSearches||[]).filter(x=>x!==searchQ).slice(0,5);
 return '<div class="card search-card"><h2>⌕ חיפוש מוצר</h2>'+
  '<div class="row"><input type="search" id="q'+idSuffix+'" class="grow big-search" placeholder="שם מוצר, מותג או ברקוד — גם עם שגיאת כתיב" value="'+esc(searchQ)+'" autocomplete="off" enterkeyhint="search" oninput="onSearchInput(this)">'+
  '<button class="btn gold" onclick="scanBarcode()">▦ סריקה</button></div>'+
  '<div class="chips cat-chips" style="margin:10px 0 0">'+SEARCH_CATS.map(c=>'<button class="chip" onclick="quickSearch(\''+c+'\')">'+c+'</button>').join('')+'</div>'+
  (recent.length?'<div class="chips" style="margin:8px 0 0"><span class="note" style="align-self:center">אחרונים:</span>'+
   recent.map(c=>'<button class="chip" onclick="quickSearch(this.dataset.q)" data-q="'+esc(c)+'">'+esc(c)+'</button>').join('')+'</div>':'')+
  scopeToggle()+
  '<p class="note sync-status" style="margin:8px 2px 0">'+esc(syncStatusText())+'</p>'+
  '<div class="chips" style="margin:6px 0 0"><button class="chip" onclick="showDiagnostics()">🩺 אבחון מאגר</button></div>'+
  '<div id="searchResults'+idSuffix+'"></div></div>';
}
function renderHome(){
 const el=$('#scr-home');
 const deals=dealsFeed();
 const unread=S.alerts.filter(a=>!a.read).length;
 const totalItems=universeCount()||Object.values(catalogs).filter(storeVisible).reduce((a,c)=>a+c.items.size,0);
 checkPromoExpiryAlerts();
 el.innerHTML='<div class="card hero"><h1>מה לקנות, ואיפה הכי משתלם?</h1>'+
  '<p>חפש מוצר או סרוק ברקוד — ונראה את הזול ביותר בסביבה ובארץ.</p>'+
  '<div class="kpi" style="margin-top:14px"><div class="box"><b>'+Object.values(catalogs).filter(storeVisible).length+'</b><span>סניפים בסביבה</span></div>'+
  '<div class="box"><b>'+totalItems.toLocaleString('he-IL')+'</b><span>מוצרים במאגר הארצי</span></div>'+
  '<div class="box"><b>'+unread+'</b><span>התראות מבצעים</span></div></div></div>'+
  productSearchCard('Home')+
  smartHomeCard()+
  locationBar()+
  '<div class="card"><h2>🏷️ מבצעים משתלמים בסביבה</h2>'+
  (deals.length?deals.slice(0,15).map(d=>productRow({code:d.code,name:d.name,manuf:d.manuf,qty:d.qty,unit:d.unit,
     offers:productOffers(d.code,'radius')})).join('')
  :'<p class="note">'+(discovering?'מסנכרן… אפשר לחפש למעלה.':'אין מבצעים עדיין.')+'</p>')+'</div>'+
  '<p class="note">מחירים רשמיים של הרשתות · תמונות: Open Food Facts.</p>';
 renderSearchResults();
 ensureImages(deals.slice(0,15).map(d=>d.code));
}
let searchQ='';
function renderSearch(){
 const el=$('#scr-search');
 el.innerHTML=productSearchCard('')+
  '<div class="card">'+locationChip()+'</div>';
 renderSearchResults();
 const q=$('#q');if(q){q.focus();q.setSelectionRange(q.value.length,q.value.length);}
}
let _searchShown=40;
function showMoreResults(){_searchShown+=60;renderSearchResults();}
function renderSearchResults(){
 const box=$('#searchResults'+(currentScreen==='search'?'':'Home'))||$('#searchResults')||$('#searchResultsHome');if(!box)return;
 const synced=Object.keys(catalogs).length;
 if(!searchQ.trim()){
  box.innerHTML='<p class="note">'+(universeCount()
   ?'מחפש ב־'+universeCount().toLocaleString('he-IL')+' מוצרים מכל הארץ'+(synced?' · '+synced+' סניפים מסונכרנים לידך':'')+'.'
   :'טוען מאגר ארצי…')+'</p>';
  return;
 }
 try{
  const loading=!productIndexReady();
  if(loading)loadProductIndex().then(()=>{if(searchQ.trim())renderSearchResults();});
  const res=searchProducts(searchQ,_searchShown);
  const total=res.total!=null?res.total:res.length;
  const banner=_indexState.state==='failed'
   ?'<p class="note">⚠️ המאגר הארצי לא נטען ('+esc(_indexState.error)+'). החיפוש עובד על הסניפים שסונכרנו. <button class="chip" onclick="loadProductIndex()">נסה שוב</button></p>'
   :_indexState.state==='partial'
   ?'<p class="note">⚠️ המאגר הארצי חלקי ('+esc(_indexState.error)+') — '+universeCount().toLocaleString('he-IL')+' מוצרים זמינים. <button class="chip" onclick="loadProductIndex()">טען שוב</button></p>'
   :loading?'<p class="note">טוען מאגר ארצי: חלק '+_indexState.chunksLoaded+'/'+_indexState.chunksTotal+' · כבר '+universeCount().toLocaleString('he-IL')+' מוצרים בחיפוש, התוצאות מתעדכנות לבד.</p>':'';
  if(res.length){
   const withNear=res.filter(p=>p.radiusOffers.length).length;
   box.innerHTML=banner+'<p class="note">נמצאו '+total.toLocaleString('he-IL')+' תוצאות'+
    (total>res.length?' · מוצגות '+res.length:'')+' · '+withNear+' עם מחיר לידך'+
    (S.scope==='radius'?' · בלי מחיר לידך מוצגים אחרונים, לא מוסתרים':' · הזול בארץ בכל שורה')+
    (discovering?' · עוד רשתות נטענות ברקע':'')+'</p>'+
    res.map(productRow).join('')+
    (total>res.length?'<div class="row" style="margin-top:10px"><button class="btn ghost grow" onclick="showMoreResults()">הצג עוד תוצאות ('+(total-res.length).toLocaleString('he-IL')+' נוספות)</button></div>':'');
  }else{
   box.innerHTML=banner+'<div class="empty">לא נמצא ״'+esc(searchQ)+'״ במאגר'+
    (universeCount()?' ('+universeCount().toLocaleString('he-IL')+' מוצרים)':'')+'.<br>'+
    'נסה מילה אחת מהשם, מותג, או סרוק ברקוד.'+(discovering||loading?' הטעינה/הסנכרון עדיין רצים — תוצאות יתווספו.':'')+'</div>';
  }
  ensureImages(res.map(p=>p.code));
 }catch(e){
  recordError('search',e);
  box.innerHTML='<div class="empty">⚠️ שגיאה בחיפוש: '+esc(e.message)+
   '<br><button class="chip" onclick="renderSearchResults()">נסה שוב</button> '+
   '<button class="chip" onclick="showDiagnostics()">🩺 אבחון</button></div>';
 }
}
function scanBarcode(){
 if(Bridge&&Bridge.startBarcodeScan)Bridge.startBarcodeScan();
 else toast('הסורק זמין באפליקציה');
}
function openProduct(code,sortBy){
 let offers=productOffers(code,'nation').slice();
 if(sortBy==='unit')offers.sort((a,b)=>{const ua=unitPriceInfo(a.item,a.eff1.unit),ub=unitPriceInfo(b.item,b.eff1.unit);return ((ua?ua.per:1e9)-(ub?ub.per:1e9))||(a.eff1.unit-b.eff1.unit);});
 if(!offers.length){
  const ue=universeEntry(code);
  if(ue){openIndexOnlyProduct(code,ue);return;}
  openUnknownBarcode(code);
  return;
 }
 const it=offers[0].item;const fav=!!S.favs[code];
 const natO=productOffers(code,'nation'),radO=productOffers(code,'radius');
 const bothHtml='<p class="note">'+
  (natO.length?'🇮🇱 הכי זול בארץ: <b>'+money(natO[0].eff1.unit)+'</b> · '+esc(chainById(natO[0].chainId).name)+' · '+esc(natO[0].storeName)+(natO[0].distKm!=null?' · '+fmtDist(natO[0].distKm):'')+' · '+priceDateLabel(natO[0].date)+'<br>':'')+
  (radO.length?'📍 הכי זול לידי ('+S.radiusKm+' ק״מ): <b>'+money(radO[0].eff1.unit)+'</b> · '+esc(chainById(radO[0].chainId).name)+' · '+esc(radO[0].storeName)+(radO[0].distKm!=null?' · '+fmtDist(radO[0].distKm):'')+' · '+priceDateLabel(radO[0].date):'')+'</p>';
 const prices=offers.map(o=>o.eff1.unit);
 const avg=prices.reduce((a,b)=>a+b,0)/prices.length;
 const hist=S.history[code]||[];
 const img=imgEntry(code);
 openModal('<div class="prod-head">'+
  '<div class="prod-img" data-imgwrap="'+esc(code)+'">'+
  (img&&img.kind==='producer'?'<img src="'+esc(img.url)+'" alt="">'
   :(window.ProductImages?ProductImages.tileHtml(it.name,it.manuf,'big'):'<span>🏷️</span>'))+'</div>'+
  '<div class="grow"><h2 style="margin:0">'+esc(it.name)+'</h2>'+
  '<p class="note">'+esc(it.manuf||'')+(it.qty?' · '+esc(it.qty)+' '+esc(it.unit||''):'')+' · ברקוד <span dir="ltr">'+esc(code)+'</span></p>'+
  '<div class="range-big">'+money(Math.min.apply(null,prices))+(Math.max.apply(null,prices)>Math.min.apply(null,prices)?' – '+money(Math.max.apply(null,prices)):'')+
  ' <small>ב־'+offers.length+' הצעות בארץ'+(radO.length?' · '+radO.length+' לידך':' · אין מחיר לידך עדיין')+'</small></div></div>'+bothHtml+
  '<button class="star'+(fav?' on':'')+'" onclick="toggleFav(\''+code+'\');openProduct(\''+code+'\')">★</button>'+
  '<button class="btn small ghost" onclick="closeModal()">סגור</button></div>'+
  '<div class="chips"><span class="note" style="align-self:center">מיון:</span>'+'<button class="chip'+(sortBy!=='unit'?' on':'')+'" onclick="openProduct(\''+code+'\')">מחיר</button>'+'<button class="chip'+(sortBy==='unit'?' on':'')+'" onclick="openProduct(\''+code+'\',\'unit\')">מחיר ליחידה</button></div>'+
  '<table class="cmp"><tr><th>חנות</th><th>מחיר</th><th>מחיר ליחידה</th><th>מבצע</th></tr>'+
  offers.map((o,i)=>'<tr'+(i===0?' class="best"':'')+'><td><span class="chain-dot" style="background:'+chainById(o.chainId).color+'"></span>'+esc(chainById(o.chainId).name)+
   '<br><span class="note">'+esc(o.storeName)+(o.distKm!=null?' · '+fmtDist(o.distKm)+' ממך':'')+' · '+priceDateLabel(o.date)+'</span>'+(i===0?'<span class="tag green">הכי זול</span>':'')+'</td>'+
   '<td>'+money(o.eff1.unit)+(o.item.price>o.eff1.unit?'<br><span class="old">'+money(o.item.price)+'</span>':'')+'</td>'+
    '<td>'+(unitPriceText(o.item,o.eff1.unit)?esc(unitPriceText(o.item,o.eff1.unit)):'—')+'</td>'+
   '<td>'+(o.best?esc(o.best.promo.desc)+(o.best.promo.end?'<br><span class="note">עד '+esc(fmtPriceDate(o.best.promo.end))+(promoDaysLeft(o.best.promo.end)!=null&&promoDaysLeft(o.best.promo.end)<=3?' · ⏳ '+(promoDaysLeft(o.best.promo.end)<=0?'מסתיים היום':promoDaysLeft(o.best.promo.end)===1?'מסתיים מחר':'מסתיים בעוד '+promoDaysLeft(o.best.promo.end)+' ימים'):'')+'</span>':''):'—')+'</td></tr>').join('')+
  '</table>'+
  '<div id="mizolBox"></div>'+userPhotoHtml(code)+
  '<p class="note">ממוצע ההצעות: '+money(avg)+' · חיסכון בהכי זול: '+money(Math.max(0,avg-offers[0].eff1.unit))+(offers.some(o=>o.indexOnly)?' · שורה עם ״נצפה״ היא מחיר מהאינדקס הארצי, מתוארך':'')+'</p>'+
  (hist.length>1?'<h3>היסטוריית מחיר (הכי זול)</h3><canvas class="chart" id="histChart" width="680" height="300"></canvas>':'<p class="note">היסטוריית מחיר תיבנה מסנכרון לסנכרון.</p>')+
  '<label class="f">התראה כשמחיר יורד ל־ (₪)</label><div class="row"><input type="number" id="targetPrice" class="grow" inputmode="decimal" placeholder="למשל 9.90" value="'+(S.targets[code]||'')+'">'+
  '<button class="btn small" onclick="setTarget(\''+code+'\')">שמור</button></div>'+
  '<div class="row" style="margin-top:16px"><button class="btn gold grow" onclick="addToCart(\''+code+'\',1);toast(\'נוסף לסל 🛒\')">הוסף לסל</button>'+
  '<button class="btn ghost" onclick="toggleFav(\''+code+'\');openProduct(\''+code+'\')">'+(fav?'הסר ממועדפים':'★ מעקב מבצעים')+'</button>'+'<button class="btn ghost" onclick="openSubstitutes(\''+code+'\')">תחליפים</button></div>');
 ensureImages([code]);
 if(hist.length>1)drawChart(hist);
 mizolRamiPrice(code,offers);
}
function openIndexOnlyProduct(code,ue){
 const fav=!!S.favs[code];const img=imgEntry(code);
 openModal('<div class="prod-head">'+
  '<div class="prod-img" data-imgwrap="'+esc(code)+'">'+
  (img&&img.kind==='producer'?'<img src="'+esc(img.url)+'" alt="">'
   :(window.ProductImages?ProductImages.tileHtml(ue.name,ue.manuf,'big'):'<span>🏷️</span>'))+'</div>'+
  '<div class="grow"><h2 style="margin:0">'+esc(ue.name)+'</h2>'+
  '<p class="note">'+esc(ue.manuf||'')+(ue.qty?' · '+esc(ue.qty)+' '+esc(ue.unit||''):'')+
  ' · ברקוד <span dir="ltr">'+esc(code)+'</span></p>'+
  '<p class="note">המוצר במאגר הארצי, אבל עדיין אין לו מחיר מסונכרן לידך או בארץ.</p></div>'+
  '<button class="btn small ghost" onclick="closeModal()">סגור</button></div>'+
  '<div id="mizolBox"></div>'+userPhotoHtml(code)+
  '<div class="row" style="margin-top:14px"><button class="btn gold grow" onclick="addToCart(\''+code+'\',1);toast(\'נוסף לסל 🛒\')">הוסף לסל</button>'+
  '<button class="btn ghost" onclick="toggleFav(\''+code+'\');openProduct(\''+code+'\')">'+(fav?'הסר ממועדפים':'★ מעקב מבצעים')+'</button>'+
  '<button class="btn ghost" onclick="openSubstitutes(\''+code+'\')">תחליפים</button></div>'+
  '<div class="row" style="margin-top:10px"><button class="btn small" onclick="closeModal();discoverAndSync(true)">⟳ סנכרן סביבה</button>'+
  '<button class="btn small ghost" onclick="closeModal();setScope(\'nation\')">🇮🇱 סנכרן כל הארץ</button></div>');
 ensureImages([code]);
 mizolRamiPrice(code,[]);
}
async function openUnknownBarcode(code){
 openModal('<h2>ברקוד <span dir="ltr">'+esc(code)+'</span></h2>'+
  '<p class="note">לא במאגר הארצי ולא בסניפים שסונכרנו. בודק ב־Open Food Facts…</p>'+
  '<div class="row"><button class="btn ghost" onclick="closeModal()">סגור</button></div>');
 try{
  const r=await fetch('https://world.openfoodfacts.org/api/v2/product/'+encodeURIComponent(code)+
   '.json?fields=product_name,product_name_he,brands,image_front_small_url,quantity');
  const j=await r.json();const pr=j&&j.product;
  const name=pr&&(pr.product_name_he||pr.product_name);
  if(!name)throw new Error('not found');
  if(pr.image_front_small_url){imgCache[code]={url:pr.image_front_small_url,kind:(window.ProductImages&&ProductImages.kindFromOff(pr))||'user'};saveImgCache();}
  openModal('<div class="prod-head"><div class="prod-img">'+
   (pr.image_front_small_url?'<img src="'+esc(pr.image_front_small_url)+'" alt="">':'<span>🏷️</span>')+'</div>'+
   '<div class="grow"><h2 style="margin:0">'+esc(name)+'</h2>'+
   '<p class="note">'+esc(pr.brands||'')+(pr.quantity?' · '+esc(pr.quantity):'')+
   ' · ברקוד <span dir="ltr">'+esc(code)+'</span><br>זוהה מ־Open Food Facts'+(imgEntry(code)&&imgEntry(code).kind==='user'?' · התמונה צילום משתמש, לא תמונת יצרן':'')+'. אין מחיר בקבצי הרשתות שסונכרנו — לא הומצא מחיר.</p></div>'+
   '<button class="btn small ghost" onclick="closeModal()">סגור</button></div>'+
   '<div class="row" style="margin-top:14px"><button class="btn gold grow" onclick="addToCart(\''+code+'\',1);toast(\'נוסף לסל 🛒\')">הוסף לסל</button>'+
   '<button class="btn ghost" onclick="S.favs[\''+code+'\']={name:'+JSON.stringify(name)+',addedAt:Date.now()};save();pushBgConfig();toast(\'במעקב ★\')">★ מעקב</button></div>');
 }catch(e){
  openModal('<h2>ברקוד <span dir="ltr">'+esc(code)+'</span></h2>'+
   '<p class="note">לא נמצא במאגר הארצי, בסניפים שסונכרנו, או ב־Open Food Facts.</p>'+
   '<div class="row"><button class="btn small" onclick="closeModal();discoverAndSync(true)">⟳ סנכרן סביבה</button>'+
   '<button class="btn ghost" onclick="closeModal()">סגור</button></div>');
 }
}
/* Rami Levy fallback while Cerberus is down: public Mizol MCP
   (mizol.co.il), national online price from the same transparency
   files, labeled with source+date. Only when no Rami store synced. */
async function mizolRamiPrice(code,offers){
 const box=document.getElementById('mizolBox');if(!box)return;
 if(offers.some(o=>o.chainId==='rami'))return;
 try{
  const r=await fetch('https://mizol.co.il/agents/mcp',{method:'POST',
   headers:{'Content-Type':'application/json','Accept':'application/json, text/event-stream'},
   body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',
    params:{name:'get_product_prices',arguments:{barcode:String(code)}}})});
  const j=await r.json();
  const txt=j&&j.result&&j.result.content&&j.result.content[0]&&j.result.content[0].text;
  const d=txt?JSON.parse(txt):null;
  const rl=d&&((d.chains&&d.chains['rami-levy'])||d['rami-levy']);
  const price=rl&&(rl.paid_today!=null?rl.paid_today:rl.shelf_price);
  if(price==null)return;
  box.innerHTML='<p class="note">🛒 רמי לוי (מחיר ארצי מקוון, עשוי להשתנות בסניף): <b>'+money(price)+'</b>'+
   (rl.promo&&rl.promo.text?' · 🏷️ '+esc(rl.promo.text):'')+
   ' · מקור: מי זול (mizol.co.il) מקבצי שקיפות המחירים'+(d.date?' · '+priceDateLabel(d.date):'')+'</p>';
 }catch(e){/* fallback is best-effort */}
}
function setTarget(code){
 const v=parseFloat($('#targetPrice').value);
 if(v>0){S.targets[code]=v;if(!S.favs[code]){const o=productOffers(code,'nation');const ue=universeEntry(code);S.favs[code]={name:o.length?o[0].item.name:(ue?ue.name:code),addedAt:Date.now()};}}
 else delete S.targets[code];
 save();pushBgConfig();toast('נשמר ✓');
}
function drawChart(hist){
 const cv=$('#histChart');if(!cv)return;const ctx=cv.getContext('2d');
 const W=cv.width,H=cv.height,pad=36;
 const ps=hist.map(h=>h.p),min=Math.min.apply(null,ps),max=Math.max.apply(null,ps),span=(max-min)||1;
 ctx.strokeStyle='#0b6b4a';ctx.lineWidth=4;ctx.beginPath();
 hist.forEach((h,i)=>{const x=pad+(W-2*pad)*(hist.length===1?0.5:i/(hist.length-1));
  const y=H-pad-((h.p-min)/span)*(H-2*pad);i?ctx.lineTo(x,y):ctx.moveTo(x,y);});
 ctx.stroke();
 ctx.fillStyle='#5b7267';ctx.font='24px sans-serif';
 ctx.fillText(money(max),6,30);ctx.fillText(money(min),6,H-8);
 ctx.fillText(hist[0].d,pad,H-8);ctx.fillText(hist[hist.length-1].d,W-150,H-8);
}
function renderFavs(){
 const el=$('#scr-favs');const codes=Object.keys(S.favs);
 el.innerHTML='<div class="card"><h2>★ מועדפים במעקב מבצעים</h2>'+
  '<p class="note">בכל סנכרון, וגם בבדיקת רקע יומית, תקבל התראה אם מוצר כאן נכנס למבצע או ירד במחיר באחד הסופרים בסביבה.</p>'+
  (codes.length?codes.map(code=>{const offers=productOffers(code,'radius');
    if(!offers.length)return '<div class="item"><div class="grow"><div class="item-name">'+esc(S.favs[code].name)+'</div><div class="item-sub">לא נמצא בסביבה כרגע</div></div><button class="star on" onclick="toggleFav(\''+code+'\')">★</button></div>';
    return productRow({code,name:offers[0].item.name,manuf:offers[0].item.manuf,qty:offers[0].item.qty,unit:offers[0].item.unit,offers});
   }).join('')
  :'<div class="empty"><span class="big">★</span>אין מועדפים עדיין.<br>חפש מוצר ולחץ על הכוכב.</div>')+'</div>';
 ensureImages(codes);
}
function renderCart(){
 const el=$('#scr-cart');const codes=Object.keys(S.cart);
 if(!codes.length){el.innerHTML='<div class="card"><h2>🛒 סל קניות</h2><div class="empty"><span class="big">🛒</span>הסל ריק.<br>הוסף מוצרים מהחיפוש, טען סל שבועי חוזר, או בדוק קבלה מול הזול.</div></div>'+weeklyBasketsCard()+receiptCard();return;}
 const bt=basketTotals(S.cart);
 const best=bt.perStore[0];
 el.innerHTML='<div class="card"><h2>🛒 סל קניות ('+codes.length+' מוצרים)</h2>'+
  codes.map(code=>{const offers=productOffers(code,'radius');const ue=universeEntry(code);const name=offers.length?offers[0].item.name:(ue?ue.name:code);
   return '<div class="item">'+thumbHtml(code,name,'')+'<div class="grow" onclick="openProduct(\''+code+'\')"><div class="item-name">'+esc(name)+'</div>'+
    '<div class="item-sub">'+(offers.length?'הכי זול לידך '+money(offers[0].eff1.unit)+' · '+esc(chainById(offers[0].chainId).name)+(unitPriceText(offers[0].item,offers[0].eff1.unit)?'<br>⚖️ '+esc(unitPriceText(offers[0].item,offers[0].eff1.unit)):''):'אין מחיר לידך עדיין'+(ue&&ue.indexPrice?' · נצפה בארץ '+money(ue.indexPrice)+' ב'+esc(chainById(ue.indexChain).name)+(ue.indexCity?' '+esc(ue.indexCity):'')+' · '+priceDateLabel(ue.indexDate):''))+'<br><button class="chip" style="margin-top:6px" onclick="event.stopPropagation();openSubstitutes(\''+code+'\')">תחליפים חכמים</button></div></div>'+
   '<div class="qty"><button onclick="addToCart(\''+code+'\',-1);render()">−</button><b>'+S.cart[code]+'</b><button onclick="addToCart(\''+code+'\',1);render()">+</button></div></div>';}).join('')+
  '<div class="row" style="margin-top:12px"><button class="btn ghost" onclick="shareCart()">שתף בוואטסאפ</button>'+
  '<button class="btn ghost" onclick="if(confirm(\'לרוקן את הסל?\')){S.cart={};save();pushBgConfig();render();}">רוקן סל</button></div></div>'+
  '<div class="card"><h2>איפה הסל הכי זול בסביבה?</h2><table class="cmp"><tr><th>חנות</th><th>סה״כ</th><th>חיסכון ממבצעים</th></tr>'+
  bt.perStore.map((r,i)=>'<tr'+(i===0?' class="best"':'')+'><td>'+esc(chainById(r.chainId).name)+' '+esc(r.storeName)+(r.distKm!=null?' <span class="note">'+fmtDist(r.distKm)+'</span>':'')+(i===0?'<span class="tag green">הכי זול</span>':'')+
   (r.missing.length?'<br><span class="note">חסרים '+r.missing.length+' מוצרים</span>':'')+'</td><td>'+money(r.total)+'</td><td>'+money(r.saving)+'</td></tr>').join('')+
  '</table>'+
  '<h3>פיצול חכם בין חנויות: '+money(bt.splitTotal)+'</h3>'+
  (best&&bt.splitTotal<best.total-0.01?'<p class="note">חוסך עוד '+money(best.total-bt.splitTotal)+' אם מפצלים:</p>'+
   bt.splitLines.map(l=>'<div class="item"><div class="grow"><div class="item-name">'+esc((productOffers(l.code)[0]||{item:{name:l.code}}).item.name)+' × '+l.qty+'</div>'+
   '<div class="item-sub">'+esc(chainById(l.chainId).name)+' '+esc(l.storeName)+(l.promo?' · 🏷️ '+esc(l.promo.desc):'')+'</div></div><div class="price">'+money(l.total)+'</div></div>').join('')
  :'<p class="note">הסל כולו הכי זול בחנות אחת — אין צורך לפצל.</p>')+'</div>'+routeCard()+weeklyBasketsCard()+receiptCard();
 ensureImages(codes);
}
function shareCart(){
 const lines=['🛒 רשימת קניות — קנייה חכמה'];
 for(const code of Object.keys(S.cart)){const o=productOffers(code,'radius');
  lines.push('• '+(o.length?o[0].item.name:code)+' × '+S.cart[code]+(o.length?' ('+money(o[0].eff1.unit)+' ב'+chainById(o[0].chainId).name+')':''));}
 const bt=basketTotals(S.cart);
 if(bt.perStore.length)lines.push('הסל הכי זול: '+chainById(bt.perStore[0].chainId).name+' '+bt.perStore[0].storeName+' — '+money(bt.perStore[0].total));
 const text=lines.join('\n');
 if(Bridge&&Bridge.shareText)Bridge.shareText(text);
 else if(navigator.share)navigator.share({text});
 else toast(text);
}
function renderAlerts(){
 const el=$('#scr-alerts');
 el.innerHTML='<div class="card"><h2>🔔 התראות מבצעים</h2>'+
  '<div class="row"><button class="btn small" onclick="discoverAndSync(true)">בדוק עכשיו</button>'+
  '<button class="btn small ghost" onclick="S.alerts.forEach(a=>a.read=true);save();render()">סמן הכל כנקרא</button></div>'+
  '<p class="note">התראות נוצרות בסנכרון ובבדיקת רקע יומית על מוצרי מועדפים וסל, בכל הסופרים בסביבה. ודא שהתראות מופעלות לאפליקציה.</p></div>'+promoExpiryCard()+
  (S.alerts.length?S.alerts.map(a=>'<div class="card alert-item'+(a.read?' read':'')+'" onclick="openProduct(\''+a.code+'\')">'+
   '<div class="item-name">'+(a.type==='promo'?'🏷️ מבצע חדש':a.type==='promo-end'?'⏳ מבצע מסתיים בקרוב':a.type==='drop'?'⬇️ ירידת מחיר':'🎯 הגיע למחיר יעד')+' — '+esc((S.favs[a.code]&&S.favs[a.code].name)||a.code)+'</div>'+
   '<div class="item-sub">'+esc(chainById(a.chainId).name)+' '+esc(a.storeName)+' · '+new Date(a.at).toLocaleString('he-IL')+'<br>'+
   esc(a.desc||(a.from?money(a.from)+' ← '+money(a.to):money(a.to)))+(a.end?' · עד '+esc(fmtPriceDate(a.end)):'')+'</div></div>').join('')
  :'<div class="card"><div class="empty"><span class="big">🔔</span>אין התראות עדיין.<br>הוסף מוצרים למועדפים או לסל.</div></div>');
}
function stopDiscover(){discoverStop=true;toast('הסנכרון ייעצר אחרי הרשתות הנוכחיות — מה שסונכרן נשמר');}
function nearbyStoresCard(){
 const list=Object.values(catalogs).slice()
  .sort((a,b)=>((a.distKm==null?999:a.distKm)-(b.distKm==null?999:b.distKm)));
 if(!list.length)return '<div class="card"><h2>🏪 חנויות קרובות</h2><p class="note">עוד לא סונכרנו חנויות. לחץ ״רענן סביבה״ — החיפוש יעבוד מיד כשהרשת הראשונה תיכנס, בלי לחכות לכולן.</p></div>';
 const eff=effectiveRadiusKm();
 return '<div class="card"><h2>🏪 חנויות קרובות ('+list.length+' סונכרנו'+
  (eff>S.radiusKm?' · הורחב אוטומטית ל־'+fmtDist(eff)+' כי אין סניף בתוך '+S.radiusKm+' ק״מ':'')+')</h2>'+
  list.slice(0,20).map(c=>'<div class="item"><span class="chain-dot" style="background:'+chainById(c.chainId).color+'"></span>'+
   '<div class="grow"><div class="item-name">'+esc(chainById(c.chainId).name)+'</div>'+
   '<div class="item-sub">'+esc(c.storeName)+' · '+c.items.size.toLocaleString('he-IL')+' מוצרים · '+priceDateLabel(c.priceDate||c.syncedAt)+'</div></div>'+
   '<b>'+(c.distKm!=null?fmtDist(c.distKm):'מרחק לא ידוע')+'</b></div>').join('')+'</div>';
}
function chainStatusHtml(c){
 const st=S.chainStatus[c.id];
 if(c.adapter==='none')return '<span class="tag grey">לא מפרסמת קבצי מחירים</span>';
 if(!st)return '<span class="note">טרם נבדק</span>';
 if(st.state==='ok')return '<span class="tag green">✓ '+esc(st.storeName||'')+(st.distKm!=null?' · '+fmtDist(st.distKm):'')+'</span>';
 if(st.state==='none')return '<span class="tag grey">'+esc(st.msg||'אין סניף ברדיוס')+'</span>';
 if(st.state==='working')return '<span class="note">מסנכרן…</span>';
 if(st.state==='net')return '<span class="tag grey">אין חיבור/DNS — לא שגיאת רשת</span>';
 if(st.state==='blocked')return '<span class="tag grey">⏳ שרת הרשתות סוגר חיבורים כרגע — ינוסה שוב מאוחר יותר</span>';
 return '<span class="tag">לא סונכרן כרגע</span> <span class="note">ננסה שוב אוטומטית; פרטים טכניים באבחון למטה</span>';
}
function chainRow(c){
 const st=S.chainStatus[c.id];
 const retry=(st&&(st.state==='error'||st.state==='net'||st.state==='blocked'))?'<button class="chip" onclick="retryChain(\''+c.id+'\')">↻ נסה שוב</button>':'';
 return '<div class="item"><span class="chain-dot" style="background:'+c.color+'"></span>'+
  '<div class="grow"><div class="item-name">'+esc(c.name)+'</div><div class="item-sub">'+chainStatusHtml(c)+
  (c.note?'<br>'+esc(c.note):'')+'</div></div>'+retry+
  (c.adapter==='none'?'':'<button class="chip'+(S.excludedChains[c.id]?'':' on')+'" onclick="toggleChain(\''+c.id+'\')">'+(S.excludedChains[c.id]?'כבוי':'פעיל')+'</button>')+
  '</div>';
}
function diagnosticsData(){
 const cats=Object.values(catalogs);
 const syncedItems=cats.reduce((a,c)=>a+c.items.size,0);
 const okChains=new Set(cats.map(c=>c.chainId)).size;
 const upd=(()=>{try{return JSON.parse(localStorage.getItem('salchacham-upd')||'null');}catch(e){return null;}})();
 const idxState={idle:'טרם התחיל',loading:'נטען… חלק '+_indexState.chunksLoaded+'/'+_indexState.chunksTotal,
  ready:'מוכן ✓ ('+_indexState.chunksTotal+'/'+_indexState.chunksTotal+' חלקים, '+
   Math.round(_indexState.ms/100)/10+' שנ׳)',
  partial:'חלקי ⚠️ '+_indexState.error,failed:'נכשל ⚠️ '+_indexState.error}[_indexState.state]||_indexState.state;
 return [
  ['גרסה מותקנת',nativeVersion()],
  ['מאגר ארצי מובנה',(_productIndex?Object.keys(_productIndex).length:0).toLocaleString('he-IL')+' מוצרים'+
   (_productIndexMeta?' · נבנה '+_productIndexMeta.built:'')],
  ['מצב טעינת מאגר',idxState],
  ['מוצרים בחיפוש כרגע',universeCount().toLocaleString('he-IL')],
  ['סניפים מסונכרנים לידך',cats.length+' סניפים · '+okChains+' רשתות · '+
   syncedItems.toLocaleString('he-IL')+' מוצרים בסניפים'],
  ['סנכרון ארצי מהמכשיר',nationIndex.size.toLocaleString('he-IL')+' מוצרים · '+
   Object.keys(S.nationStores||{}).length+' סניפים בארץ'],
  ['קטלוגים חסרים במטמון',_missingStores.length?_missingStores.length+' ⚠️ (יסונכרנו מחדש)':'אין ✓'],
  ['סנכרון אחרון',S.lastDiscover?new Date(S.lastDiscover).toLocaleString('he-IL'):'טרם'],
  ['בדיקת עדכון אחרונה',upd?(new Date(upd.at).toLocaleString('he-IL')+' · '+upd.result+
   (upd.vc?' · גרסה בשרת vc'+upd.vc:'')+(upd.err?' · '+upd.err:'')):'טרם'],
  ['שגיאה אחרונה',_lastError?(new Date(_lastError.at).toLocaleString('he-IL')+' · '+
   _lastError.where+': '+_lastError.msg):'אין ✓'],
 ];
}
function diagnosticsCard(){
 return '<div class="card"><h2>🩺 אבחון מאגר</h2>'+
  diagnosticsData().map(r=>'<div class="item"><div class="grow">'+
   '<div class="item-sub">'+esc(r[0])+'</div>'+
   '<div class="item-name" style="font-size:15px">'+esc(r[1])+'</div></div></div>').join('')+
  '<div class="row" style="margin-top:10px">'+
  '<button class="btn small gold" onclick="shareDiagnostics()">שלח אבחון למפתח</button>'+
  '<button class="btn small ghost" onclick="loadProductIndex(true);toast(\'טוען מאגר מחדש…\')">טען מאגר מחדש</button>'+
  '<button class="btn small ghost" onclick="discoverAndSync(true)">⟳ סנכרן סביבה</button></div></div>';
}
function renderSettings(){
 const el=$('#scr-settings');
 const ok=CHAINS.filter(c=>{const st=S.chainStatus[c.id];return st&&st.state==='ok';});
 const failed=CHAINS.filter(c=>{const st=S.chainStatus[c.id];return st&&(st.state==='error'||st.state==='net'||st.state==='blocked')&&!S.excludedChains[c.id];});
 const rest=CHAINS.filter(c=>!ok.includes(c)&&!failed.includes(c));
 el.innerHTML=diagnosticsCard()+locationBar()+nearbyStoresCard()+
  '<div class="card"><h2>סופרים בסביבה ('+ok.length+' רשתות סונכרנו)</h2>'+
  '<p class="note">אפשר לכבות רשת.</p>'+
  (ok.length?ok.map(chainRow).join(''):'<p class="note">עוד לא סונכרנה אף רשת — לחץ ״סנכרן את כל הסביבה״.</p>')+
  '<div class="row" style="margin-top:12px"><button class="btn" onclick="discoverAndSync(true)">⟳ סנכרן את כל הסביבה</button></div></div>'+
  (failed.length?'<div class="card"><details><summary class="item-name" style="cursor:pointer">⚠️ '+failed.length+' רשתות שלא סונכרנו — לחץ לפירוט וניסיון חוזר</summary>'+
   '<p class="note">אפשר לנסות שוב.</p>'+
   failed.map(chainRow).join('')+'</details></div>':'')+
  (rest.length?'<div class="card"><details><summary class="item-name" style="cursor:pointer">רשתות נוספות ('+rest.length+')</summary>'+
   rest.map(chainRow).join('')+'</details></div>':'')+
  '<div class="card"><h2>התראות וגיבוי</h2>'+
  '<div class="row"><button class="btn small" onclick="requestNotify()">הפעל התראות</button>'+
  '<button class="btn small ghost" onclick="exportBackup()">ייצוא גיבוי</button>'+
  '<button class="btn small ghost" onclick="document.getElementById(\'importInput\').click()">ייבוא גיבוי</button>'+
   '<button class="btn small ghost" onclick="checkUpdate()">בדוק עדכון</button>'+
  '<button class="btn small ghost" onclick="shareApp()">שתף את האפליקציה</button>'+'<button class="btn small" onclick="showDiagnostics()">שלח אבחון למפתח</button></div>'+
  '<p class="note" id="updateStatus">קנייה חכמה '+APP_VERSION+'</p></div>';
}
function diagnosticsText(){
 const lines=['אבחון קנייה חכמה '+nativeVersion()+' · '+new Date().toLocaleString('he-IL')]
  .concat(diagnosticsData().map(r=>r[0]+': '+r[1]));
 lines.push(
  'סביבה: '+(S.loc.label||S.city)+' · רדיוס '+S.radiusKm+' ק״מ · מצב: '+(S.scope==='nation'?'כל הארץ':'רדיוס')+' · כיסוי ארצי: '+coverageText()+' · מאגר חיפוש: '+universeCount()+' מוצרים (אינדקס מובנה: '+(_productIndex?Object.keys(_productIndex).length:0)+', סנכרון ארצי: '+nationIndex.size+')'+(nationSyncing||nationTotal?' · סנכרון כל הסניפים '+nationDone+'/'+nationTotal+(S.nationPaused?' (נעצר)':''):'')+' · שופרסל כולל תתי־רשתות יש/דיל/BE · נתיב החסד מפרסמת ב־app.netiv-hesed.com');
 const np=lastNetProbe||(()=>{try{return JSON.parse(localStorage.getItem('salchacham-net')||'null');}catch(e){return null;}})();
 lines.push(np?('חיבור: '+np.type+' · בדיקת DNS '+(np.ok?'✓':'✗')+' ('+np.detail+') · '+new Date(np.at).toLocaleTimeString('he-IL'))
  :'חיבור: '+connType()+' · בדיקת DNS לא בוצעה עדיין');
 for(const c of CHAINS){
  const st=S.chainStatus[c.id];
  if(c.adapter==='none'){lines.push(c.name+': לא מפרסמת קבצי מחירים');continue;}
  if(!st){lines.push(c.name+': טרם נבדק');continue;}
  if(st.state==='ok')lines.push(c.name+': ✓ '+st.storeName+' · '+(st.stores||1)+' סניפים קרובים · '+st.items+' מוצרים · '+st.files+' קבצים · '+(st.ms?Math.round(st.ms/1000)+' שנ׳':''));
  else if(st.state==='error'||st.state==='net'||st.state==='blocked')lines.push(c.name+': ✗ '+(st.msg||'שגיאה')+(st.at?' · '+new Date(st.at).toLocaleTimeString('he-IL'):''));
  else lines.push(c.name+': '+st.state);
 }
 return lines.join('\n');
}
function showDiagnostics(){
 const text=diagnosticsText();
 openModal('<h2>🩺 אבחון מאגר</h2>'+
  diagnosticsData().map(r=>'<div class="item"><div class="grow">'+
   '<div class="item-sub">'+esc(r[0])+'</div>'+
   '<div class="item-name" style="font-size:15px">'+esc(r[1])+'</div></div></div>').join('')+
  '<p class="note" style="margin-top:10px">בלי נתונים אישיים. צלם את המסך או שלח את הטקסט למפתח.</p>'+
  '<textarea id="diagText" readonly rows="16" style="width:100%;direction:rtl;font-size:13px">'+esc(text)+'</textarea>'+
  '<div class="row" style="margin-top:12px"><button class="btn gold grow" onclick="shareDiagnostics()">שלח אבחון למפתח</button>'+
  '<button class="btn ghost" onclick="copyDiagnostics()">העתק</button>'+
  '<button class="btn ghost" onclick="closeModal()">סגור</button></div>');
}
function shareDiagnostics(){
 const text=diagnosticsText();
 if(Bridge&&Bridge.shareText)Bridge.shareText(text);
 else if(navigator.share)navigator.share({text});
 else copyDiagnostics();
}
function copyDiagnostics(){
 const ta=$('#diagText');
 if(ta){ta.select();try{document.execCommand('copy');toast('האבחון הועתק ✓');return;}catch(e){}}
 if(navigator.clipboard)navigator.clipboard.writeText(diagnosticsText()).then(()=>toast('האבחון הועתק ✓'));
}
function toggleChain(id){
 if(S.excludedChains[id])delete S.excludedChains[id];else S.excludedChains[id]=1;
 save();render();
 if(!S.excludedChains[id])discoverAndSync(false);
}
function requestNotify(){
 if(Bridge&&Bridge.requestNotifyPermission)Bridge.requestNotifyPermission();
 toast('אם הופיעה בקשת הרשאה — אשר אותה כדי לקבל התראות מבצעים');
}
function exportBackup(){
 const data=JSON.stringify({app:'salchacham',version:APP_VERSION,city:S.city,loc:S.loc,radiusKm:S.radiusKm,stores:S.stores,favs:S.favs,cart:S.cart,targets:S.targets,excludedChains:S.excludedChains,weeklyBaskets:S.weeklyBaskets,receiptChecks:S.receiptChecks,promoExpiryAlerts:S.promoExpiryAlerts},null,1);
 if(Bridge&&Bridge.saveTextFile)toast(Bridge.saveTextFile('salchacham-backup.json',data));
 else toast('ייצוא זמין באפליקציה');
}
$('#importInput').addEventListener('change',async e=>{
 const f=e.target.files[0];if(!f)return;
 try{const d=JSON.parse(await f.text());
  if(d.app!=='salchacham')throw new Error('קובץ לא מתאים');
  S.city=d.city||S.city;S.loc=d.loc||S.loc;S.radiusKm=d.radiusKm||S.radiusKm;
  S.stores=d.stores||[];S.favs=d.favs||{};S.cart=d.cart||{};S.targets=d.targets||{};S.weeklyBaskets=d.weeklyBaskets||S.weeklyBaskets||[];S.receiptChecks=d.receiptChecks||S.receiptChecks||[];if(d.promoExpiryAlerts!=null)S.promoExpiryAlerts=d.promoExpiryAlerts;
  S.excludedChains=d.excludedChains||{};S.stores=S.stores.filter(st=>!REMOVED_CHAINS.includes(st.chainId));for(const id of REMOVED_CHAINS)delete S.excludedChains[id];
  save();await loadCatalogs();invalidateIndex();pushBgConfig();render();toast('הגיבוי יובא ✓');
  discoverAndSync(false);
 }catch(err){toast('שגיאת ייבוא: '+err.message);}
 e.target.value='';
});


/* ---------- auto-update (GitHub) ---------- */
let pendingUpdate=null,autoUpdateInFlight=false,autoUpdateRetried=false,autoPopupRetries=0;
function effectiveVersionUrl(){return DEFAULT_VERSION_URL;}
function fetchTimeout(url,opts,ms){
 return Promise.race([fetch(url,opts),new Promise((_,rej)=>setTimeout(()=>rej(new Error('timeout')),ms||10000))]);
}
function recordUpdateCheck(result,vc,err){
 try{localStorage.setItem('salchacham-upd',JSON.stringify({at:Date.now(),result,vc:vc||null,err:err||null}));}catch(e){}
}
function updateDiag(){try{return JSON.parse(localStorage.getItem('salchacham-upd')||'null');}catch(e){return null;}}
function cmpVersionName(a,b){
 const pa=String(a||'0').split('.').map(n=>parseInt(n)||0),pb=String(b||'0').split('.').map(n=>parseInt(n)||0);
 for(let i=0;i<Math.max(pa.length,pb.length);i++){if((pa[i]||0)!==(pb[i]||0))return (pa[i]||0)-(pb[i]||0);}
 return 0;
}
function isNewerVersion(v){
 if(v&&typeof v.versionCode==='number')return v.versionCode>APP_VERSION_CODE;
 return !!(v&&v.versionName&&cmpVersionName(v.versionName,APP_VERSION)>0);
}
async function fetchVersion(){
 const url=effectiveVersionUrl();
 const r=await fetchTimeout(url+(url.includes('?')?'&':'?')+'t='+Date.now(),{cache:'no-store'},10000);
 if(!r.ok)throw new Error('HTTP '+r.status);
 return r.json();
}
function shareApp(){try{if(window.Android&&Android.shareApk){Android.shareApk();return}}catch(e){}toast('השיתוף לא זמין בגרסה זו');}
async function checkUpdate(){
 const st=$('#updateStatus');if(st)st.textContent='בודק גרסה חדשה…';
 try{const v=await fetchVersion();
  recordUpdateCheck(isNewerVersion(v)?'newer':'up-to-date',v.versionCode);
  if(!isNewerVersion(v)){toast('הגרסה עדכנית ✓');if(st)st.textContent='הגרסה שלך עדכנית ('+APP_VERSION+') ✓';return;}
  pendingUpdate=v;showAutoUpdatePopup(v);
 }catch(e){recordUpdateCheck('error',null,e.message);toast('בדיקת העדכון נכשלה: '+e.message);}
}
async function autoCheckUpdate(isRetry){
 if(autoUpdateInFlight)return;if(!isRetry)autoUpdateRetried=false;autoUpdateInFlight=true;
 try{const v=await fetchVersion();const newer=isNewerVersion(v);
  recordUpdateCheck(newer?'newer':'up-to-date',v.versionCode);
  if(newer){pendingUpdate=v;autoPopupRetries=0;showAutoUpdatePopup(v);}
 }catch(e){recordUpdateCheck('error',null,e.message);
  if(!autoUpdateRetried){autoUpdateRetried=true;setTimeout(()=>autoCheckUpdate(true),18000);}
 }finally{autoUpdateInFlight=false;}
}
function maybeAutoCheckOnResume(){
 const d=updateDiag();if(Date.now()-((d&&d.at)||0)>3600000)autoCheckUpdate();
}
window.__onAppResume=function(){maybeAutoCheckOnResume();ingestPendingAlerts();};
document.addEventListener('visibilitychange',()=>{if(!document.hidden)maybeAutoCheckOnResume();});
function showAutoUpdatePopup(v){
 if(modalOpen){if(++autoPopupRetries>30)return;setTimeout(()=>showAutoUpdatePopup(v),2000);return;}
 const mandatory=!!v.mandatory;
 openModal('<h2>יש עדכון זמין</h2><p style="line-height:1.65"><b>גרסה '+esc(v.versionName||'')+'</b> זמינה להורדה.'+
  (v.changelog?'<br>'+esc(v.changelog):'')+'</p>'+
  (mandatory?'<p class="note">זהו עדכון חובה.</p>':'')+
  '<div class="row" style="margin-top:16px"><button class="btn" id="dlUpdateBtn" onclick="downloadUpdate()">עדכן עכשיו</button>'+
  (mandatory?'':'<button class="btn ghost" id="dlLaterBtn" onclick="closeModal()">אחר כך</button>')+'</div><div id="updateProgress"></div>');
 $('#modal').style.zIndex='999';
}
async function sha256Hex(bytes){
 const d=await crypto.subtle.digest('SHA-256',bytes);
 return Array.from(new Uint8Array(d)).map(b=>b.toString(16).padStart(2,'0')).join('');
}
function b64ToBytes(b64){
 const bin=atob(b64.replace(/\s+/g,'')),out=new Uint8Array(bin.length);
 for(let i=0;i<bin.length;i++)out[i]=bin.charCodeAt(i);return out;
}
function bytesToB64(bytes){
 let bin='';const CH=0x8000;
 for(let i=0;i<bytes.length;i+=CH)bin+=String.fromCharCode.apply(null,bytes.subarray(i,i+CH));
 return btoa(bin);
}
/* ===== מעדכן: אחוזים אמיתיים, timeout בלי התקדמות, ניסיון חוזר ===== */
const UPD_STALL_MS=60000; /* אין התקדמות בהורדה במשך דקה -> ניסיון חוזר/שגיאה */
function updTick(){return new Promise(r=>setTimeout(r,0));} /* yield ל־UI בין chunks כבדים */
async function fetchUpdatePart(url,onBytes,onRetry){
 for(let attempt=0;attempt<2;attempt++){
  const ctrl=(typeof AbortController!=='undefined')?new AbortController():null;
  let timer=null,stalled=false;
  const arm=()=>{if(timer)clearTimeout(timer);
   timer=setTimeout(()=>{stalled=true;if(ctrl)ctrl.abort();},UPD_STALL_MS);};
  try{
   arm();
   const r=await fetch(url+(url.includes('?')?'&':'?')+'t='+Date.now(),
    {cache:'no-store',signal:ctrl?ctrl.signal:undefined});
   if(!r.ok)throw new Error('הורדה נכשלה (HTTP '+r.status+')');
   const total=+r.headers.get('content-length')||0;
   if(r.body&&r.body.getReader){
    const reader=r.body.getReader(),chunks=[];let got=0;
    for(;;){const{done,value}=await reader.read();if(done)break;
     arm();chunks.push(value);got+=value.length;onBytes(got,total);}
    if(timer)clearTimeout(timer);
    const all=new Uint8Array(got);let off=0;
    for(const c of chunks){all.set(c,off);off+=c.length;}
    return all;
   }
   const buf=new Uint8Array(await r.arrayBuffer());
   if(timer)clearTimeout(timer);
   onBytes(buf.length,total||buf.length);
   return buf;
  }catch(e){
   if(timer)clearTimeout(timer);
   if(attempt===0){if(onRetry)onRetry();await updTick();continue;}
   throw new Error(stalled
    ?'ההורדה נתקעה — אין התקדמות מהרשת. בדקו חיבור ונסו שוב.'
    :'ההורדה נכשלה: '+(e&&e.message?e.message:String(e)));
  }
 }
}
/* מוריד את כל החלקים ב־streaming; האחוז לפי bytes שהתקבלו מתוך סך
   הגדלים (content-length של כל חלק; חלק שטרם התחיל מוערך לפי ממוצע
   החלקים הידועים, כי החלקים שווים בגודלם חוץ מהאחרון). */
async function downloadUpdateParts(urls,setProg){
 const sizes=new Array(urls.length).fill(0),texts=[];
 let doneBytes=0,lastPct=-1,lastAt=0;
 const show=got=>{
  let known=0,knownN=0;
  for(const s of sizes)if(s>0){known+=s;knownN++;}
  const est=knownN?known+(known/knownN)*(urls.length-knownN):0;
  const received=doneBytes+got,now=Date.now();
  if(est>0){
   const pct=Math.min(99,Math.round(100*received/Math.max(est,received)));
   if(pct!==lastPct||now-lastAt>250){lastPct=pct;lastAt=now;
    setProg(Math.round(70*pct/100),'מוריד עדכון… '+pct+'%');}
  }else if(now-lastAt>250){lastAt=now;
   setProg(5,'מוריד עדכון… '+(received/1048576).toFixed(1)+' MB');}
 };
 setProg(0,'מוריד עדכון… 0%');
 for(let i=0;i<urls.length;i++){
  const part=await fetchUpdatePart(urls[i],
   (got,total)=>{if(total)sizes[i]=total;show(got);},
   ()=>setProg(Math.round(70*i/urls.length),'ההורדה נתקעה — מנסה שוב…'));
  sizes[i]=part.length;doneBytes+=part.length;
  texts.push(new TextDecoder().decode(part));
  await updTick();
 }
 setProg(70,'מוריד עדכון… 100%');
 return texts.join('');
}
/* פענוח base64 בפרוסות מיושרות ל־4, עם אחוזים ו־yield — לא מקפיא UI.
   מסיר כל whitespace לפני החיתוך, כדי שגבולות לא ישברו קבוצות base64. */
async function b64ToBytesProgress(b64,setProg){
 const clean=b64.replace(/\s+/g,'');
 const pad=clean.endsWith('==')?2:clean.endsWith('=')?1:0;
 const out=new Uint8Array(Math.floor(clean.length/4)*3-pad);
 const SLICE=399996; /* כפולה של 4 */
 let off=0;
 for(let i=0;i<clean.length;i+=SLICE){
  const bin=atob(clean.slice(i,i+SLICE));
  for(let j=0;j<bin.length;j++)out[off++]=bin.charCodeAt(j);
  const pct=Math.min(100,Math.round(100*Math.min(clean.length,i+SLICE)/clean.length));
  setProg(70+Math.round(8*pct/100),'מאמת את הקובץ… '+pct+'%');
  await updTick();
 }
 return out.subarray(0,off);
}
let updateDownloading=false;
async function downloadUpdate(){
 const v=pendingUpdate;if(!v){toast('קודם לחץ ״בדוק עדכון״');return;}
 if(updateDownloading)return;
 const prog=$('#updateProgress'),btn=$('#dlUpdateBtn'),later=$('#dlLaterBtn');
 const setProg=(pct,msg)=>{if(prog)prog.innerHTML='<p class="note">'+esc(msg)+'</p><div class="progress"><i style="width:'+pct+'%"></i></div>';};
 const showErr=msg=>{if(prog)prog.innerHTML='<p class="note">העדכון נכשל: '+esc(msg)+'</p><div class="row" style="margin-top:10px"><button class="btn" onclick="downloadUpdate()">נסה שוב</button><button class="btn ghost" onclick="closeModal()">סגור</button></div>';};
 updateDownloading=true;
 try{
  if(btn)btn.disabled=true;if(later)later.disabled=true;
  if(Bridge&&Bridge.canInstallApks&&!Bridge.canInstallApks()){
   setProg(0,'צריך לאשר פעם אחת התקנה מקנייה חכמה. נפתח מסך ההגדרות — אשר שם וחזור לכאן.');
   Bridge.openInstallSettings();return;
  }
  const urls=v.apkBase64Parts||(v.apkBase64Url?[v.apkBase64Url]:[]);
  if(!urls.length)throw new Error('אין קישור הורדה בקובץ הגרסה');
  const b64=await downloadUpdateParts(urls,setProg);
  const bytes=await b64ToBytesProgress(b64,setProg);
  setProg(79,'מאמת את הקובץ… 100%');
  if(!v.sha256)throw new Error('חסר אימות בקובץ הגרסה');
  const hex=await sha256Hex(bytes);
  if(hex.toLowerCase()!==String(v.sha256).toLowerCase())throw new Error('אימות הקובץ נכשל — ההורדה פגומה. נסה שוב.');
  if(!Bridge||!Bridge.beginApk)throw new Error('התקנה מתוך האפליקציה זמינה רק באנדרואיד');
  const name='salchacham-'+(v.versionName||'update')+'.apk';
  let res=Bridge.beginApk(name);if(res!=='ok')throw new Error('לא ניתן לשמור את הקובץ');
  const CHUNK=149997; /* bytes -> base64 באורך 199996, מיושר ל־4 */
  for(let i=0;i<bytes.length;i+=CHUNK){
   res=Bridge.appendApkChunk(name,bytesToB64(bytes.subarray(i,Math.min(bytes.length,i+CHUNK))));
   if(res!=='ok')throw new Error('שמירת הקובץ נכשלה');
   const pct=Math.min(100,Math.round(100*Math.min(bytes.length,i+CHUNK)/bytes.length));
   setProg(80+Math.round(19*pct/100),'מכין התקנה… '+pct+'%');
   await updTick();
  }
  setProg(100,'פותח את ההתקנה — אשר כדי לעדכן מעל הקיים. הנתונים נשמרים.');
  res=Bridge.installSavedApk(name);if(res!=='ok')throw new Error('לא ניתן לפתוח את ההתקנה');
 }catch(e){showErr(e&&e.message?e.message:String(e));}
 finally{updateDownloading=false;if(btn)btn.disabled=false;if(later)later.disabled=false;}
}

function ingestPendingAlerts(){
 if(!Bridge||!Bridge.getPendingAlerts)return;
 try{const arr=JSON.parse(Bridge.getPendingAlerts()||'[]');
  if(arr&&arr.length)ingestAlerts(arr.filter(a=>!a.promoKey||!S.seenPromos[a.promoKey])
   .map(a=>({type:'promo',code:a.code,chainId:a.chainId||'',storeName:a.storeName||'',desc:a.desc||'',end:a.end||'',promoKey:a.promoKey,at:a.at||Date.now(),read:false})));
 }catch(e){}
}

/* ===== קנייה חכמה 2.9: סל שבועי, תחליפים, מחיר ליחידה, מסלול,
   קבלה מול הזול, התראת תפוגת מבצע. כל המחירים מהקטלוגים המסונכרנים
   בלבד — לא ממציאים מחיר, ומה שלא נמצא נאמר במפורש. ===== */
S.weeklyBaskets=Array.isArray(S.weeklyBaskets)?S.weeklyBaskets:[];
S.receiptChecks=Array.isArray(S.receiptChecks)?S.receiptChecks:[];
S.seenPromoEnds=S.seenPromoEnds||{};
if(S.promoExpiryAlerts==null)S.promoExpiryAlerts=true;

/* --- מחיר ליחידה --- */
function unitPriceInfo(item,effUnit){
 const price=(effUnit!=null?effUnit:item.price);
 const qty=parseFloat(String(item.qty||'').replace(',','.'));
 const unit=String(item.unit||'').trim();
 let per=null,label='';
 if(qty>0&&price>0){
  if(/גרם|גר'|g\b/i.test(unit)&&!/ק/.test(unit)){per=price/qty*100;label='ל־100 גרם';}
  else if(/ק"?ג|קילו|kg/i.test(unit)){per=qty>=100?price/qty*100:price/(qty*1000)*100;label='ל־100 גרם';}
  else if(/מ"?ל|ml/i.test(unit)){per=price/qty*100;label='ל־100 מ״ל';}
  else if(/ליטר|liter|\bl\b/i.test(unit)){per=qty>=100?price/qty*1000:price/qty;label='לליטר';}
  else if(/יח/.test(unit)&&qty>1){per=price/qty;label='ליחידה';}
 }
 if(per!=null)return {per,label,text:money(per)+' '+label};
 if(item.unitPrice>0)return {per:item.unitPrice,label:'ליחידת מידה',text:money(item.unitPrice)+' ליחידת מידה (כפי שפורסם)'};
 return null;
}
function unitPriceText(item,effUnit){const u=unitPriceInfo(item,effUnit);return u?u.text:'';}

/* --- סל שבועי חוזר --- */
function saveWeeklyBasket(){
 const codes=Object.keys(S.cart);
 if(!codes.length){toast('הסל ריק — הוסף מוצרים קודם');return;}
 const def='סל שבועי '+(S.weeklyBaskets.length+1);
 const name=(prompt('שם לסל החוזר:',def)||'').trim();if(!name)return;
 S.weeklyBaskets.unshift({id:'wb'+Date.now(),name,items:Object.assign({},S.cart),createdAt:Date.now(),lastUsed:Date.now()});
 S.weeklyBaskets=S.weeklyBaskets.slice(0,20);save();toast('נשמר ״'+name+'״ ✓');render();
}
function loadWeeklyBasket(id,merge){
 const wb=S.weeklyBaskets.find(x=>x.id===id);if(!wb)return;
 if(!merge&&Object.keys(S.cart).length&&!confirm('להחליף את הסל הנוכחי ב״'+wb.name+'״?'))return;
 if(!merge)S.cart={};
 for(const code of Object.keys(wb.items))S.cart[code]=(S.cart[code]||0)+wb.items[code];
 wb.lastUsed=Date.now();save();pushBgConfig();toast('נטען ״'+wb.name+'״ 🛒');go('cart');
}
function deleteWeeklyBasket(id){
 const wb=S.weeklyBaskets.find(x=>x.id===id);
 if(wb&&!confirm('למחוק את ״'+wb.name+'״?'))return;
 S.weeklyBaskets=S.weeklyBaskets.filter(x=>x.id!==id);save();render();
}
function weeklyBasketTotal(wb){
 let total=0,found=0;const codes=Object.keys(wb.items);
 for(const code of codes){const o=productOffers(code,'radius');
  if(o.length){total+=effectivePrice(o[0].item,o[0].promos,wb.items[code]).total;found++;}}
 return {total,found,count:codes.length};
}
function weeklyBasketsCard(){
 const list=S.weeklyBaskets;
 return '<div class="card"><h2>🔁 סל שבועי חוזר</h2>'+
 '<p class="note">שמור את הסל הנוכחי כסל קבוע, וטען אותו בלחיצה בכל שבוע — המחירים מתעדכנים מהסנכרון האחרון.</p>'+
 (Object.keys(S.cart).length?'<button class="btn small gold" onclick="saveWeeklyBasket()">שמור את הסל הנוכחי כסל חוזר</button>':'')+
 (list.length?list.map(wb=>{const t=weeklyBasketTotal(wb);
   return '<div class="item"><div class="grow"><div class="item-name">'+esc(wb.name)+'</div>'+
   '<div class="item-sub">'+t.count+' מוצרים'+(t.found?' · כרגע הכי זול בסביבה: <b>'+money(t.total)+'</b>'+(t.found<t.count?' ('+t.found+' מתוך '+t.count+' נמצאו)':''):' · עוד לא סונכרנו מחירים')+
   '<br>נטען לאחרונה: '+new Date(wb.lastUsed||wb.createdAt).toLocaleDateString('he-IL')+'</div></div>'+
   '<div class="row"><button class="btn small" onclick="loadWeeklyBasket(\''+wb.id+'\',false)">טען</button>'+
   '<button class="btn small ghost" onclick="loadWeeklyBasket(\''+wb.id+'\',true)">הוסף לסל</button>'+
   '<button class="btn small ghost" onclick="deleteWeeklyBasket(\''+wb.id+'\')">מחק</button></div></div>';}).join('')
  :'<p class="note">אין עדיין סל חוזר שמור.</p>')+'</div>';
}

/* --- תחליפים חכמים --- */
const SUB_STOP=new Set(['של','עם','בטעם','טעמ','חדש','מארז','יח','גרמ','מל','ליטר','קג','שומנ']);
function nameTokens(name){return normHe(name).split(' ').filter(w=>w.length>=3&&!SUB_STOP.has(w)&&!/^\d+$/.test(w));}
function findSubstitutes(code,limit){
 const ue=universeEntry(code);
 const curOffers=productOffers(code,'radius');
 const curNation=productOffers(code,'nation');
 const cur=curOffers[0]||curNation[0]||null;
 const curName=cur?cur.item.name:(ue?ue.name:'');
 const curManuf=cur?cur.item.manuf:(ue?ue.manuf:'');
 const curPrice=cur?cur.eff1.unit:(ue&&ue.indexPrice?ue.indexPrice:null);
 const curUnit=cur?unitPriceInfo(cur.item,cur.eff1.unit):null;
 const toks=nameTokens(curName);if(!toks.length)return[];
 const U=getUniverse();const scored=[];
 for(const e of U.list){
  if(e.code===code)continue;
  const pt=e._toks||nameTokens(e.name);let shared=0;
  for(const t of toks)if(pt.includes(t))shared++;
  if(shared<Math.min(2,toks.length))continue;
  let score=shared*10+(e.boost||0)/10;
  if(e.manuf&&curManuf&&normHe(e.manuf)===normHe(curManuf))score+=4;
  scored.push({e,score});
 }
 scored.sort((a,b)=>b.score-a.score);
 const out=[];
 for(const s2 of scored.slice(0,60)){
  const e=s2.e;
  const rad=productOffers(e.code,'radius');
  const nat=rad.length?rad:productOffers(e.code,'nation');
  const o=nat[0]||null;
  const price=o?o.eff1.unit:(e.indexPrice||0);
  if(!price)continue;
  const item=o?o.item:{name:e.name,manuf:e.manuf,qty:e.qty,unit:e.unit,price};
  const u=unitPriceInfo(item,price);
  const cheaperUnit=(u&&curUnit&&u.label===curUnit.label)?u.per<curUnit.per:null;
  out.push({code:e.code,name:item.name,manuf:item.manuf,qty:item.qty,unit:item.unit,
   price,chainId:o?o.chainId:e.indexChain,storeName:o?o.storeName:('נצפה'+(e.indexCity?' · '+e.indexCity:'')),
   date:o?o.date:e.indexDate,indexOnly:!o||!!o.indexOnly,near:rad.length>0,
   unitText:u?u.text:'',saving:curPrice!=null?curPrice-price:0,cheaperUnit});
  if(out.length>=(limit||6))break;
 }
 out.sort((a,b)=>((b.near?1:0)-(a.near?1:0))||((b.cheaperUnit?1:0)-(a.cheaperUnit?1:0))||(b.saving-a.saving));
 return out;
}
function openSubstitutes(code){
 const offers=productOffers(code,'nation');const ue=universeEntry(code);
 const name=offers.length?offers[0].item.name:(ue?ue.name:code);
 const subs=findSubstitutes(code,6);
 openModal('<h2>תחליפים ל־'+esc(name)+'</h2>'+
 '<p class="note">מוצרים דומים מהמאגר הארצי — קודם מה שיש לידך, עם מחיר ליחידה. ״נצפה״ = מחיר מתוארך מהאינדקס. ההחלפה שומרת על הכמות שבסל.</p>'+
 (subs.length?subs.map(x=>'<div class="item">'+thumbHtml(x.code,x.name,x.manuf)+'<div class="grow">'+
   '<div class="item-name">'+esc(x.name)+(x.cheaperUnit?'<span class="tag green">זול יותר ליחידה</span>':'')+'</div>'+
   '<div class="item-sub">'+esc(x.manuf||'')+(x.qty?' · '+esc(x.qty)+' '+esc(x.unit||''):'')+
   '<br>'+(x.near?'הכי זול לידך':'הכי זול בארץ')+': <b>'+money(x.price)+'</b> · '+esc(chainById(x.chainId).name)+' '+esc(x.storeName)+(x.date?' · '+priceDateLabel(x.date):'')+
   (x.unitText?'<br>'+esc(x.unitText):'')+
   (x.saving>0.01?'<br>חוסך '+money(x.saving)+' ליחידה מול הנוכחי':x.saving<-0.01?'<br>יקר ב־'+money(-x.saving)+' מהנוכחי':'')+'</div></div>'+
   '<div class="row"><button class="btn small" onclick="replaceInCart(\''+code+'\',\''+x.code+'\')">החלף</button>'+
   '<button class="btn small ghost" onclick="addToCart(\''+x.code+'\',1);toast(\'נוסף לסל 🛒\')">הוסף</button></div></div>').join('')
  :'<div class="empty">לא נמצאו תחליפים דומים במאגר הארצי.</div>')+
 '<div class="row" style="margin-top:14px"><button class="btn ghost" onclick="closeModal()">סגור</button></div>');
 ensureImages(subs.map(x=>x.code));
}
function replaceInCart(oldCode,newCode){
 const qty=S.cart[oldCode]||1;delete S.cart[oldCode];
 S.cart[newCode]=(S.cart[newCode]||0)+qty;
 save();pushBgConfig();closeModal();toast('הוחלף בסל ✓');render();
}

/* --- מסלול קנייה --- */
function routeStops(){
 const bt=basketTotals(S.cart);
 const byStore={};
 for(const l of bt.splitLines){
  if(!byStore[l.storeKey])byStore[l.storeKey]={storeKey:l.storeKey,chainId:l.chainId,storeName:l.storeName,
   city:l.city||'',address:l.address||'',distKm:l.distKm,lat:l.lat||0,lon:l.lon||0,lines:[],total:0};
  byStore[l.storeKey].lines.push(l);byStore[l.storeKey].total+=l.total;
 }
 const stops=Object.values(byStore);
 /* סדר עצירות: השכן הקרוב ביותר מהמיקום, לפי קואורדינטות אם פורסמו,
    אחרת לפי מרחק מהבית. מרחקים בקו אווירי — הערכה בלבד. */
 const ordered=[];let cur={lat:S.loc.lat,lon:S.loc.lon};
 const pool=stops.slice();
 while(pool.length){
  let bestI=0,bestD=Infinity;
  pool.forEach((st,i)=>{
   const d=(st.lat&&st.lon&&cur.lat)?haversineKm(cur.lat,cur.lon,st.lat,st.lon)
     :(st.distKm!=null?st.distKm:999);
   if(d<bestD){bestD=d;bestI=i;}
  });
  const st=pool.splice(bestI,1)[0];
  st.legKm=(st.lat&&st.lon&&cur.lat)?bestD:null;
  ordered.push(st);
  if(st.lat&&st.lon)cur={lat:st.lat,lon:st.lon};
 }
 return {stops:ordered,splitTotal:bt.splitTotal,perStore:bt.perStore};
}
function routeCard(){
 if(!Object.keys(S.cart).length)return '';
 const r=routeStops();if(!r.stops.length)return '';
 const totalKm=r.stops.reduce((a,s)=>a+(s.legKm||0),0);
 const oneStore=r.perStore.length?r.perStore[0]:null;
 const perKm=parseFloat(S.travelCostPerKm)||0;
 const splitSaving=oneStore?Math.max(0,oneStore.total-r.splitTotal):0;
 const travelCost=perKm>0&&totalKm?perKm*totalKm:0;
 return '<div class="card"><h2>🧭 מסלול קנייה חכם</h2>'+
 '<p class="note">'+(r.stops.length===1
   ?'כל הסל הכי זול בחנות אחת — עצירה אחת וסיימת.'
   :'הסל מפוצל ל־'+r.stops.length+' עצירות לפי המחיר הזול לכל מוצר, מסודרות מהקרובה לרחוקה'+(totalKm?' · כ־'+totalKm.toFixed(1)+' ק״מ בקו אווירי (הערכה)':'')+'.')+
 (oneStore&&r.stops.length>1?' חנות אחת הכי זולה: '+esc(chainById(oneStore.chainId).name)+' '+esc(oneStore.storeName)+' — '+money(oneStore.total)+' (הפיצול חוסך '+money(Math.max(0,oneStore.total-r.splitTotal))+').':'')+'</p>'+
 r.stops.map((st,i)=>'<div class="item"><div class="grow">'+
  '<div class="item-name">'+(i+1)+'. '+esc(chainById(st.chainId).name)+' · '+esc(st.storeName)+'</div>'+
  '<div class="item-sub">'+(st.legKm!=null?'כ־'+st.legKm.toFixed(1)+' ק״מ מהעצירה הקודמת':st.distKm!=null?fmtDist(st.distKm)+' ממך':'מרחק לא ידוע')+
  (st.address?' · '+esc(st.address):'')+(st.city?' · '+esc(st.city):'')+'<br>'+
  st.lines.map(l=>{const o=productOffers(l.code,'radius');
    return '• '+esc(o.length?o[0].item.name:l.code)+' × '+l.qty+' — '+money(l.total);}).join('<br>')+
  '</div></div><div class="price">'+money(st.total)+'</div></div>').join('')+
 (r.stops.length>1?'<label class="f">עלות נסיעה שלך (₪ לק״מ, 0 = בלי חישוב)</label>'+
  '<div class="row"><input type="number" id="travelCost" class="grow" inputmode="decimal" min="0" step="0.1" value="'+(S.travelCostPerKm||0)+'">'+
  '<button class="btn small ghost" onclick="S.travelCostPerKm=parseFloat(document.getElementById(\'travelCost\').value)||0;save();render()">חשב</button></div>'+
  (perKm>0&&totalKm?'<p class="note">נסיעה משוערת במסלול: כ־'+totalKm.toFixed(1)+' ק״מ בקו אווירי ≈ '+money(travelCost)+
   ' · חיסכון מהפיצול: '+money(splitSaving)+' — '+
   (splitSaving>travelCost?'<b>הפיצול משתלם גם אחרי הנסיעה.</b>':'<b>הנסיעה אוכלת את החיסכון — עדיף חנות אחת.</b>')+'</p>':''):'')+
 '<div class="row" style="margin-top:12px"><button class="btn small gold" onclick="openRouteNavigation()">פתח בניווט</button>'+
 '<button class="btn small ghost" onclick="shareRoute()">שתף מסלול</button></div></div>';
}
function routeNavUrl(){
 const r=routeStops();if(!r.stops.length)return '';
 const dest=st=>(st.lat&&st.lon)?(st.lat+','+st.lon)
   :encodeURIComponent(chainById(st.chainId).name+' '+st.storeName+' '+(st.city||''));
 const last=r.stops[r.stops.length-1];
 const way=r.stops.slice(0,-1).map(dest).join('|');
 return 'https://www.google.com/maps/dir/?api=1&origin='+S.loc.lat+','+S.loc.lon+
  '&destination='+dest(last)+(way?'&waypoints='+way:'')+'&travelmode=driving';
}
function openRouteNavigation(){
 const url=routeNavUrl();if(!url){toast('אין מסלול עדיין');return;}
 if(Bridge&&Bridge.openExternal)Bridge.openExternal(url);
 else window.open(url,'_blank');
}
function shareRoute(){
 const r=routeStops();
 const lines=['🧭 מסלול קנייה — קנייה חכמה'];
 r.stops.forEach((st,i)=>{lines.push((i+1)+'. '+chainById(st.chainId).name+' '+st.storeName+' — '+money(st.total));
  st.lines.forEach(l=>{const o=productOffers(l.code,'radius');
   lines.push('   • '+(o.length?o[0].item.name:l.code)+' × '+l.qty);});});
 lines.push('סה״כ: '+money(r.splitTotal));
 const text=lines.join('\n');
 if(Bridge&&Bridge.shareText)Bridge.shareText(text);
 else if(navigator.share)navigator.share({text});else toast(text);
}

/* --- קבלה מול הזול --- */
function parseReceiptText(text){
 const rows=[];
 for(const raw of String(text||'').split(/\n+/)){
  const line=raw.trim();if(line.length<3)continue;
  const priceM=line.match(/(\d+[.,]\d{1,2}|\d+)\s*(?:₪|ש"?ח)?\s*$/);
  if(!priceM)continue;
  const paid=parseFloat(priceM[1].replace(',','.'));
  if(!(paid>0)||paid>100000)continue;
  let name=line.slice(0,priceM.index).replace(/[₪:：\-–—|]+$/,'').trim();
  let qty=1;const qm=name.match(/(?:^|\s)(?:x|×|\*)\s*(\d+)\s*$/i)||name.match(/^(\d+)\s*(?:x|×|\*)\s*/i);
  if(qm){qty=Math.max(1,parseInt(qm[1])||1);name=name.replace(qm[0],' ').trim();}
  const bc=name.match(/\b(\d{8,13})\b/);
  name=name.replace(/\b\d{8,13}\b/g,' ').replace(/\s+/g,' ').trim();
  if(!name&&!bc)continue;
  rows.push({raw:line,name,barcode:bc?bc[1]:'',qty,paid});
 }
 return rows;
}
function matchReceiptRow(row){
 if(row.barcode){
  const o=productOffers(row.barcode,'radius');
  if(o.length)return {code:row.barcode,name:o[0].item.name,offers:o,how:'ברקוד'};
 }
 if(row.name){
  const res=searchProducts(row.name,8);
  for(const p of res){
   if(!p.radiusOffers.length)continue;
   const toks=nameTokens(row.name),pt=nameTokens(p.name);
   const shared=toks.filter(t=>pt.includes(t)).length;
   if(shared>=Math.min(2,toks.length)||p.code===row.name)
    return {code:p.code,name:p.name,offers:p.radiusOffers,how:'שם דומה'};
  }
 }
 return null;
}
let lastReceipt=null;
function checkReceipt(){
 const ta=$('#receiptText');const text=ta?ta.value:'';
 const rows=parseReceiptText(text);
 if(!rows.length){toast('לא זוהו שורות עם מחיר — הדבק שורות כמו: חלב 3% 6.90');return;}
 const out=rows.map(row=>{
  const m=matchReceiptRow(row);
  if(!m||!m.offers.length)return Object.assign({},row,{matched:false});
  const best=m.offers[0];
  const cheapestTotal=effectivePrice(best.item,best.promos,row.qty).total;
  return Object.assign({},row,{matched:true,code:m.code,matchName:m.name,how:m.how,
   cheapestUnit:best.eff1.unit,cheapestTotal,chainId:best.chainId,storeName:best.storeName,
   date:best.date,diff:row.paid-cheapestTotal});
 });
 const matched=out.filter(r=>r.matched);
 const paidTotal=out.reduce((a,r)=>a+r.paid,0);
 const cheapestTotal=matched.reduce((a,r)=>a+r.cheapestTotal,0);
 const paidMatched=matched.reduce((a,r)=>a+r.paid,0);
 lastReceipt={at:Date.now(),rows:out,paidTotal,cheapestTotal,saving:paidMatched-cheapestTotal};
 S.receiptChecks.unshift({at:lastReceipt.at,paidTotal,cheapestTotal,
  saving:lastReceipt.saving,matched:matched.length,count:out.length});
 S.receiptChecks=S.receiptChecks.slice(0,30);save();
 renderReceiptResult();
}
function renderReceiptResult(){
 const box=$('#receiptResult');if(!box||!lastReceipt)return;
 const r=lastReceipt;
 box.innerHTML='<h3>תוצאת הבדיקה</h3>'+
 '<p class="note">שילמת בקבלה: <b>'+money(r.paidTotal)+'</b> · אותם מוצרים שנמצאו ('+
 r.rows.filter(x=>x.matched).length+' מתוך '+r.rows.length+') הכי זול בסביבה כרגע: <b>'+money(r.cheapestTotal)+'</b>'+
 (r.saving>0.01?' · אפשר היה לחסוך <b>'+money(r.saving)+'</b>':r.saving<-0.01?' · שילמת פחות מהזול ביותר בסביבה כרגע — כל הכבוד':' · בדיוק במחיר הזול ביותר')+
 '<br>ההשוואה מול המחירים המסונכרנים האחרונים בסביבה, עם תאריך לכל מחיר. שורות שלא נמצאו לא נכנסו לחישוב.</p>'+
 r.rows.map(x=>x.matched
  ?'<div class="item"><div class="grow"><div class="item-name">'+esc(x.matchName)+' × '+x.qty+'</div>'+
   '<div class="item-sub">שילמת '+money(x.paid)+' · הכי זול '+money(x.cheapestTotal)+' ב'+esc(chainById(x.chainId).name)+' '+esc(x.storeName)+' · '+priceDateLabel(x.date)+' · זוהה לפי '+esc(x.how)+'</div></div>'+
   '<div class="price" style="color:'+(x.diff>0.01?'var(--red)':'var(--brand)')+'">'+(x.diff>0.01?'+'+money(x.diff):x.diff<-0.01?'−'+money(-x.diff):'✓')+'</div></div>'
  :'<div class="item"><div class="grow"><div class="item-name">'+esc(x.name||x.raw)+'</div>'+
   '<div class="item-sub">שילמת '+money(x.paid)+' · לא נמצא בסניפים שסונכרנו בסביבה — לא הומצא מחיר</div></div></div>').join('')+
 (r.rows.some(x=>x.matched)?'<div class="row" style="margin-top:12px"><button class="btn small" onclick="receiptToCart()">הוסף את המוצרים לסל</button></div>':'');
}
function receiptToCart(){
 if(!lastReceipt)return;
 for(const r of lastReceipt.rows)if(r.matched)S.cart[r.code]=(S.cart[r.code]||0)+r.qty;
 save();pushBgConfig();toast('נוסף לסל 🛒');go('cart');
}
function receiptCard(){
 const hist=S.receiptChecks.slice(0,3);
 return '<div class="card"><h2>🧾 קבלה מול הזול</h2>'+
 '<p class="note">הדבק את שורות הקבלה (מהקבלה הדיגיטלית או הקלד: שם מוצר ומחיר בכל שורה), ונשווה כל שורה למחיר הזול ביותר בסביבה. צילום קבלה לא נקרא אוטומטית במכשיר — לכן ההדבקה.</p>'+
 '<textarea id="receiptText" rows="6" style="width:100%;padding:12px;border:1.5px solid var(--line);border-radius:14px;background:var(--card);color:var(--ink);font-size:15px;font-family:inherit" placeholder="חלב 3% 1 ליטר 6.90&#10;לחם אחיד 7.40&#10;7290000000000 12.90"></textarea>'+
 '<div class="row" style="margin-top:10px"><button class="btn small gold" onclick="checkReceipt()">בדוק מול הזול</button></div>'+
 '<div id="receiptResult"></div>'+
 (hist.length?'<p class="note">בדיקות אחרונות: '+hist.map(h=>new Date(h.at).toLocaleDateString('he-IL')+' · שולם '+money(h.paidTotal)+(h.saving>0.01?' · חיסכון אפשרי '+money(h.saving):'')).join(' · ')+'</p>':'')+
 '</div>';
}

/* --- התראת תפוגת מבצע --- */
function promoDaysLeft(end){
 const t=Date.parse(end);if(isNaN(t))return null;
 return Math.ceil((t-Date.now())/86400000);
}
function promoEndingSoon(days){
 const horizon=days||3;const watched=new Set(watchedCodes());
 for(const wb of S.weeklyBaskets)Object.keys(wb.items).forEach(c=>watched.add(c));
 const out=[];const seen=new Set();
 for(const key of Object.keys(catalogs)){const c=catalogs[key];if(!storeVisible(c,'radius'))continue;
  for(const p of c.promos){
   const left=promoDaysLeft(p.end);
   if(left==null||left<0||left>horizon||!promoActive(p))continue;
   for(const pi of p.items){
    if(!watched.has(pi[0]))continue;
    const k=c.chainId+'|'+(c.storeId||'')+'|'+p.id+'|'+pi[0];
    if(seen.has(k))continue;seen.add(k);
    const item=c.items.get(pi[0]);
    out.push({code:pi[0],name:item?item.name:pi[0],chainId:c.chainId,storeName:c.storeName,
     desc:p.desc,end:p.end,daysLeft:left,promoKey:k});
   }
  }
 }
 out.sort((a,b)=>a.daysLeft-b.daysLeft);
 return out;
}
let _promoExpiryChecked=false;
function checkPromoExpiryAlerts(){
 if(!S.promoExpiryAlerts||_promoExpiryChecked)return;
 _promoExpiryChecked=true;
 const soon=promoEndingSoon(3).filter(x=>!S.seenPromoEnds[x.promoKey+'|'+x.end]);
 if(!soon.length)return;
 for(const x of soon)S.seenPromoEnds[x.promoKey+'|'+x.end]=1;
 const alerts=soon.map(x=>({type:'promo-end',code:x.code,chainId:x.chainId,storeName:x.storeName,
  desc:x.desc,end:x.end,daysLeft:x.daysLeft,at:Date.now(),read:false}));
 S.alerts=alerts.concat(S.alerts).slice(0,200);save();updateBadge();
 if(S.notify&&Bridge&&Bridge.notify){
  const a=soon[0];
  Bridge.notify('⏳ מבצע מסתיים בקרוב',a.name+' — '+(a.daysLeft<=0?'מסתיים היום':a.daysLeft===1?'מסתיים מחר':'מסתיים בעוד '+a.daysLeft+' ימים')+' · '+chainById(a.chainId).name+' '+a.storeName);
 }
}
function promoExpiryCard(){
 const soon=promoEndingSoon(3);
 return '<div class="card"><h2>⏳ מבצעים שמסתיימים בקרוב</h2>'+
 '<p class="note">על מוצרי מועדפים, סל וסל שבועי — התראה לפני שהמבצע נגמר (עד 3 ימים לפני), לפי תאריך הסיום שפורסם בקובץ המבצעים.</p>'+
 '<div class="chips"><button class="chip'+(S.promoExpiryAlerts?' on':'')+'" onclick="S.promoExpiryAlerts=!S.promoExpiryAlerts;save();render()">התראת תפוגת מבצע: '+(S.promoExpiryAlerts?'פעילה':'כבויה')+'</button></div>'+
 (soon.length?soon.slice(0,10).map(x=>'<div class="item" onclick="openProduct(\''+x.code+'\')"><div class="grow">'+
   '<div class="item-name">'+esc(x.name)+'<span class="tag">'+(x.daysLeft<=0?'מסתיים היום':x.daysLeft===1?'מסתיים מחר':'עוד '+x.daysLeft+' ימים')+'</span></div>'+
   '<div class="item-sub">🏷️ '+esc(x.desc||'')+' · '+esc(chainById(x.chainId).name)+' '+esc(x.storeName)+' · עד '+esc(fmtPriceDate(x.end))+'</div></div></div>').join('')
  :'<p class="note">אין מבצעים של מוצרים במעקב שמסתיימים ב־3 הימים הקרובים, לפי מה שסונכרן.</p>')+'</div>';
}
function smartHomeCard(){
 const soon=promoEndingSoon(3);
 const wb=S.weeklyBaskets[0];
 return '<div class="card"><h2>🧺 קנייה חכמה</h2><div class="chips">'+
 (wb?'<button class="chip on" onclick="loadWeeklyBasket(\''+wb.id+'\',false)">🔁 טען '+esc(wb.name)+'</button>':'')+
 '<button class="chip" onclick="go(\'cart\')">🧭 מסלול וסל שבועי</button>'+
 '<button class="chip" onclick="go(\'cart\');setTimeout(()=>{const t=document.getElementById(\'receiptText\');if(t){t.scrollIntoView({behavior:\'smooth\'});t.focus();}},150)">🧾 קבלה מול הזול</button>'+
 (soon.length?'<button class="chip" onclick="go(\'alerts\')">⏳ '+soon.length+' מבצעים מסתיימים בקרוב</button>':'')+
 '</div></div>';
}

/* ---------- init ---------- */
applyTheme();
loadProductIndex();
loadCatalogs().then(()=>{refreshDistances();invalidateIndex();render();ingestPendingAlerts();pushBgConfig();
 discoverAndSync(false);});
render();
setTimeout(autoCheckUpdate,1500);
