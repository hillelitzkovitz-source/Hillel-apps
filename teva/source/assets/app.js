'use strict';
/* קנייה אורגנית 1.2.0 — השוואה לחנויות טבע ומוצרים אורגניים, על מנוע שווה.
   מחירים אוטומטיים רק מרשתות שמפרסמות קבצי שקיפות; חנויות טבע בלי קובץ
   ציבורי הן קישור לאתר הרשמי + מחיר ידני, בלי להמציא מחירים. */
const APP_VERSION='1.5.2', APP_VERSION_CODE=11;
/* אבחון גלוי (1.5.2): שגיאה אחרונה, חיפוש אחרון, בדיקת ניצת אחרונה —
   נשמרים במכשיר ומוצגים במסך האבחון, כדי שצילום מסך אחד יספר הכל. */
const DIAG={startedAt:Date.now(),lastError:null,lastSearch:null,nizat:null,scan:null};
try{const _d=JSON.parse(localStorage.getItem('tevashaveh-diag')||'null');
 if(_d){DIAG.lastError=_d.lastError||null;DIAG.nizat=_d.nizat||null;DIAG.scan=_d.scan||null;}}catch(e){}
function saveDiag(){try{localStorage.setItem('tevashaveh-diag',JSON.stringify(
 {lastError:DIAG.lastError,nizat:DIAG.nizat,scan:DIAG.scan}));}catch(e){}}
function recordError(where,err){
 DIAG.lastError={at:Date.now(),where:String(where||''),
  msg:String((err&&err.message)||err||'שגיאה').slice(0,300)};
 saveDiag();
}
window.addEventListener('error',e=>recordError('window',e.message||'שגיאת JS'));
window.addEventListener('unhandledrejection',e=>recordError('promise',e.reason));
const DEFAULT_VERSION_URL='https://raw.githubusercontent.com/hillelitzkovitz-source/Hillel-Apps/main/teva/version.json';
/* הלל 21.12: ״מה הקשר של כל החנויות ששמת בקנייה אורגנית?״ — צודק.
   כאן רק חנויות טבע/אורגני. המקור האוטומטי היחיד הוא שופרסל גרין,
   מחלקת הטבע של שופרסל, דרך קבצי שופרסל — מסומן בבירור בכל מקום.
   אין רמי לוי/ויקטורי/קרפור/חצי חינם/סופר־פארם ושאר סופרים רגילים,
   ואין טיב טעם/עדן טבע/קשת טעמים. */
const CHAINS=[
{id:'shufersal',name:'שופרסל גרין (מחלקת טבע בשופרסל)',adapter:'shufersal',username:'',color:'#1e9e6a',note:'מחלקת הטבע והבריאות של שופרסל. המחירים האוטומטיים היחידים באפליקציה, מקבצי שקיפות המחירים של שופרסל.'},
{id:'nizat',name:'ניצת הדובדבן',adapter:'none',username:'',color:'#b03a5b',statusLabel:'● מחירים חיים מהאתר',note:'מחירים חיים מחיפוש האתר הרשמי של ניצת הדובדבן, בתוך האפליקציה.'},
{id:'tevcastel',name:'טבע קסטל',adapter:'none',username:'',color:'#2e7d5b',statusLabel:'⌕ Wolt — בלי מחיר אוטומטי',note:'תנאי Wolt והאתר אוסרים משיכה אוטומטית בלי הסכמה בכתב (נבדק 29.12.2026). חיפוש מוכן ב־Wolt והזנת מחיר מהירה להשוואה.'},
{id:'anise',name:'אניס',adapter:'none',username:'',color:'#7a9e2e',statusLabel:'סניפים בלבד — אין מחירים אונליין',note:'לאניס אין חנות אונליין: 0 מוצרים ומחירים באתר, מבצעים בסניפים בלבד (נבדק 29.12.2026). הזן מחיר שראית בסניף והוא ייכנס להשוואה.'},
{id:'binyamina',name:'טבע מרקט בנימינה',adapter:'none',username:'',color:'#4a7d2e',statusLabel:'⌕ חיפוש ישיר באתר — מחירים שם',note:'חנות טבע אונליין חיה עם מחירים; חיפוש ישיר מוכן, הזנת מחיר מהירה להשוואה.'},
{id:'eranorgani',name:'ערן אורגני',adapter:'none',username:'',color:'#558b2f',statusLabel:'⌕ חיפוש באתר — מחירים שם',note:'חנות אורגנית אונליין עם מחירים; חיפוש מוכן, הזנת מחיר מהירה.'},
{id:'zest',name:'זסט מעדניית טבע',adapter:'none',username:'',color:'#8e6e00',statusLabel:'⌕ חיפוש באתר — מחירים שם',note:'חנות טבע אונליין עם מחירים; חיפוש מוכן, הזנת מחיר מהירה.'},
{id:'vegansupplies',name:'מחסני הטבעונות',adapter:'none',username:'',color:'#00897b',statusLabel:'⌕ חיפוש באתר — מחירים שם',note:'סופר טבעוני אונליין עם מחירים; חיפוש מוכן, הזנת מחיר מהירה.'},
{id:'zinger',name:'משק זינגר',adapter:'none',username:'',color:'#6a994e',statusLabel:'⌕ חיפוש באתר — מחירים שם',note:'מכולת אורגנית אונליין.'},
{id:'michaeli',name:'משק מיכאלי',adapter:'none',username:'',color:'#386641',statusLabel:'⌕ חיפוש באתר — תוצרת אורגנית',note:'ירקות ופירות אורגניים במשלוח.'},
{id:'farmdirect',name:'משק טל דיירקט',adapter:'none',username:'',color:'#588157',statusLabel:'⌕ חיפוש באתר — מחירים שם',note:'אורגני וטבעוני מהמשק.'},
{id:'htiveit',name:'חזרה לטבע',adapter:'none',username:'',color:'#40916c',statusLabel:'⌕ חיפוש באתר — מחירים שם',note:'צמחי מרפא ותבלינים.'},
{id:'megozim',name:'ממלכת האגוזים',adapter:'none',username:'',color:'#bc6c25',statusLabel:'⌕ חיפוש באתר — מחירים שם',note:'אגוזים ויבשים אונליין.'},
{id:'shoval',name:'שובל בשכונה',adapter:'none',username:'',color:'#2d6a4f',statusLabel:'⌕ חיפוש באתר — מחירים שם',note:'חנות טבע אונליין.'}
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
let S={city:'פתח תקווה–גבעת שמואל',theme:'light',stores:[],favs:{},cart:{},targets:{},alerts:[],history:{},lastSync:{},seenPromos:{},notify:true,loc:{lat:32.088,lon:34.852,label:'פתח תקווה–גבעת שמואל',source:'default'},radiusKm:5,scope:'radius',excludedChains:{},chainStatus:{},lastDiscover:0,nationStores:{},nationPaused:false,natureFilters:[],manualPrices:{},manualNames:{}};
try{const raw=localStorage.getItem('tevashaveh');if(raw)S=Object.assign(S,JSON.parse(raw));}catch(e){}
let _saveTimer=null;
function saveNow(){clearTimeout(_saveTimer);_saveTimer=null;try{localStorage.setItem('tevashaveh',JSON.stringify(S));}catch(e){}}
function save(){if(_saveTimer)return;_saveTimer=setTimeout(saveNow,800);}
document.addEventListener('visibilitychange',()=>{if(document.hidden)saveNow();});
/* v2.2: טיב טעם וקשת טעמים הוסרו לגמרי לבקשת הלל — ניקוי נתונים שנשמרו */
const REMOVED_CHAINS=['tivtaam','keshet','cofix','superyuda','edenteva'];
const ALLOWED_CHAINS=new Set(CHAINS.map(c=>c.id));
(function purgeRemoved(){
 /* 1.2.0: רק חנויות טבע + שופרסל גרין. כל סופר רגיל שנשמר מגרסאות
    קודמות נמחק מהמכשיר, כולל מצב, התראות ואינדקס כל־הארץ. */
 S.stores=(S.stores||[]).filter(st=>ALLOWED_CHAINS.has(st.chainId));
 for(const st of S.stores)relabelStore(st);
 for(const id of Object.keys(S.chainStatus||{}))
  if(!ALLOWED_CHAINS.has(id))delete S.chainStatus[id];
 for(const id of Object.keys(S.excludedChains||{}))
  if(!ALLOWED_CHAINS.has(id))delete S.excludedChains[id];
 S.alerts=(S.alerts||[]).filter(a=>ALLOWED_CHAINS.has(a.chainId));
 for(const a of S.alerts)if(a.storeName)
  a.storeName=storeLabel({storeName:a.storeName,city:a.city,address:a.address});
 for(const k of Object.keys(S.seenPromos||{}))
  if(!ALLOWED_CHAINS.has(k.split('|')[0]))delete S.seenPromos[k];
 if((S.dataVersion||0)<3){S.dataVersion=3;S.nationStores={};S.chainStatus={};
  try{localStorage.setItem('tevashaveh-rebuild-nation','1');}catch(e){}}
 for(const k of Object.keys(S.nationStores||{})){
  if(!ALLOWED_CHAINS.has(S.nationStores[k].chainId))delete S.nationStores[k];
  else relabelStore(S.nationStores[k]);}
 save();
})();
let catalogs={}; /* storeKey -> {chainId,storeName,city,address,subchain,storeId,syncedAt,items:Map code->item,promosByCode:Map,promos:[]} */
let navStack=['home'], currentScreen='home', modalOpen=false;

/* IndexedDB for catalogs */
const idb={db:null,
 open(){return new Promise((res,rej)=>{if(this.db)return res(this.db);const r=indexedDB.open('tevashaveh',1);
  r.onupgradeneeded=()=>r.result.createObjectStore('catalogs');
  r.onsuccess=()=>{this.db=r.result;res(this.db)};r.onerror=()=>rej(r.error);});},
 async put(k,v){const db=await this.open();return new Promise((res,rej)=>{const tx=db.transaction('catalogs','readwrite');tx.objectStore('catalogs').put(v,k);tx.oncomplete=res;tx.onerror=()=>rej(tx.error);});},
 async get(k){const db=await this.open();return new Promise((res,rej)=>{const rq=db.transaction('catalogs').objectStore('catalogs').get(k);rq.onsuccess=()=>res(rq.result);rq.onerror=()=>rej(rq.error);});},
 async del(k){const db=await this.open();return new Promise(res=>{const tx=db.transaction('catalogs','readwrite');tx.objectStore('catalogs').delete(k);tx.oncomplete=res;tx.onerror=res;});}
};
let nationIndex=new Map(); /* code -> cheapest nationwide offer (all branches, minimal index) */
async function loadNationIndex(){
 try{
  if(localStorage.getItem('tevashaveh-rebuild-nation')){
   localStorage.removeItem('tevashaveh-rebuild-nation');
   nationIndex.clear();await idb.del('__nationIndex');return;}
  const raw=await idb.get('__nationIndex');
  /* 1.5.2: אינדקס ארצי ישן הכיל את כל מוצרי שופרסל (עשרות אלפים) —
     משאירים רק טבע/קטלוג/במעקב, אחרת החיפוש והזיכרון נחנקים. */
  let dropped=0;
  if(Array.isArray(raw))for(const a of raw){
   const name=a[12]||'';
   if(!catalogMap().has(a[0])&&!watchedCodes().includes(a[0])&&!isNatureQuick(name,'')){dropped++;continue;}
   nationIndex.set(a[0],
    {code:a[0],price:a[1],regular:a[2],chainId:a[3],storeName:a[4],city:a[5],distKm:a[6],
     date:a[7],promoDesc:a[8],count:a[9],maxPrice:a[10],storeKey:a[11],name});
  }
  for(const e of nationIndex.values())relabelStore(e);
  if(dropped)saveNationIndex(2000);
 }catch(e){recordError('loadNationIndex',e);}
}
let nationSaveTimer=null;
function saveNationIndex(delayMs){
 clearTimeout(nationSaveTimer);
 nationSaveTimer=setTimeout(()=>{try{idb.put('__nationIndex',
  Array.from(nationIndex.values()).map(e=>[e.code,e.price,e.regular,e.chainId,e.storeName,
   e.city,e.distKm,e.date,e.promoDesc,e.count,e.maxPrice,e.storeKey,e.name]));}catch(e){}},delayMs||60000);
}
/* סיווג טבע עם מטמון לפי ברקוד: אותו מוצר ב־6 סניפים מסווג פעם אחת.
   מסנן מהיר קודם — רוב מוצרי הסופר אינם טבע ולא מגיעים לסיווג המלא. */
const _classCache=new Map();
function classifyCached(code,name,manuf){
 if(_classCache.has(code))return _classCache.get(code);
 const cat=isNatureQuick(name,manuf)?classifyNature(name,manuf):null;
 _classCache.set(code,cat);
 return cat;
}
function keptItem(code,name,manuf,watched){
 return catalogMap().has(code)||watched.has(code)||
  classifyCached(code,name,manuf)!==null;
}
async function loadCatalogs(){
 /* קרובים קודם ובמקביל: החיפוש עובד עליהם מיד. אינדקס כל הארץ
    נטען אחר כך ברקע ולא חוסם פתיחה. */
 await Promise.all((S.stores||[]).map(async st=>{
  try{const raw=await idb.get(st.key);if(raw)catalogs[st.key]=await hydrate(st,raw);}
  catch(e){recordError('loadCatalogs',e);}
 }));
 invalidateIndex();
 setTimeout(()=>{loadNationIndex().then(()=>{invalidateIndex();try{buildSearchIndex();}catch(e){recordError('nation.index',e);}refreshSyncUi();
  if(searchQ.trim())renderSearchResults();});},2500);
}
/* בזיכרון רק מוצרי טבע/קטלוג/במעקב (1.5.2). קובץ PriceFull מלא של
   סניף גדול הוא עשרות אלפי מוצרים; שישה כאלה בזיכרון חנקו את
   ה־WebView והחיפוש נראה מת. הקובץ המלא נשאר ב־IndexedDB, וברקוד
   לא־טבע שנסרק נמצא שם לפי דרישה (findStoredItem). */
async function hydrate(st,raw){
 const watched=new Set(watchedCodes());
 const items=new Map(),promosByCode=new Map();
 const all=raw.items||[];
 for(let i=0;i<all.length;i++){
  if(i&&i%4000===0)await new Promise(r=>setTimeout(r,0)); /* לא לחסום ממשק */
  const a=all[i];
  if(!keptItem(a[0],a[1],a[2],watched))continue;
  items.set(a[0],{code:a[0],name:a[1],manuf:a[2],qty:a[3],unit:a[4],price:a[5],unitPrice:a[6],weighted:a[7]});
 }
 const promos=[];
 for(const p of raw.promos||[]){
  const kept=(p.items||[]).filter(pi=>items.has(pi[0]));
  if(!kept.length)continue;
  const pp=Object.assign({},p,{items:kept});promos.push(pp);
  for(const pi of kept){if(!promosByCode.has(pi[0]))promosByCode.set(pi[0],[]);promosByCode.get(pi[0]).push(pp);}
 }
 const c=Object.assign({},st,{syncedAt:raw.syncedAt,priceDate:raw.priceDate||'',
  items,promos,promosByCode,distKm:st.distKm,totalItems:all.length});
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
/* ברקוד שנסרק יכול להגיע כ־UPC-A (12 ספרות) כשהקטלוג מחזיק EAN-13
   עם אפס מוביל, ולהפך. מנסים את כל הווריאציות לפני ״לא נמצא״. */
function barcodeVariants(code){
 const c=String(code||'').trim().replace(/[\s-]/g,'');
 const out=[c];
 if(/^\d+$/.test(c)){
  if(c.length<13)out.push(c.padStart(13,'0'));
  const stripped=c.replace(/^0+(?=\d)/,'');
  if(stripped!==c)out.push(stripped);
  if(c.length===13&&c[0]==='0')out.push(c.slice(1));
 }
 return [...new Set(out.filter(Boolean))];
}
function resolveBarcode(code){
 for(const v of barcodeVariants(code)){
  if(catalogMap().has(v)||(S.manualNames||{})[v]||nationIndex.has(v))return v;
  for(const c of Object.values(catalogs))if(c.items.has(v))return v;
 }
 return String(code||'').trim();
}
window.__onBarcode=function(code){
 if(!code)return;
 const resolved=resolveBarcode(code);
 DIAG.scan={at:Date.now(),code:String(code),resolved,
  found:resolved!==String(code).trim()||catalogMap().has(resolved)};
 saveDiag();
 openProduct(resolved);
};
window.__onBarcodeError=function(kind){
 DIAG.scan={at:Date.now(),error:String(kind||'unknown')};saveDiag();
 if(kind==='cancelled')return;
 toast(kind==='permanent'||kind==='denied'
  ?'הרשאת המצלמה חסומה — אפשר להקליד ברקוד בחיפוש'
  :'הסריקה לא הצליחה — נסה שוב או הקלד ברקוד בחיפוש');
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
function invalidateIndex(){_indexCache={};_offersMemo={};_dealsCache=null;_coverageCache=null;_searchIndex=null;_lastInvalidate=Date.now();}
function rebuildIndex(){invalidateIndex();try{buildSearchIndex();}catch(e){recordError('rebuildIndex',e);}}
/* סנכרון ארצי: לא מבטלים אינדקס בכל סניף (בנייה מחדש על מאות אלפי
   מוצרים בכל סניף הקפיאה את הממשק) — לכל היותר פעם ב־5 שניות */
function invalidateIndexThrottled(){
 /* סנכרון ארצי לא מבטל אינדקס חיפוש/מבצעים של הסביבה — רק מטמון
    הצעות, כדי שהחיפוש לא ייבנה מחדש כל כמה שניות ויתקע */
 _offersMemo={};_coverageCache=null;_lastInvalidate=Date.now();
}
function productOffers(code,scope){
 const memoKey=code+'|'+(scope||S.scope);if(_offersMemo[memoKey])return _offersMemo[memoKey];
 const offers=[];
 for(const key of Object.keys(catalogs)){const c=catalogs[key];if(!storeVisible(c,scope))continue;const item=c.items.get(code);if(!item)continue;
  const promos=c.promosByCode.get(code)||[];
  offers.push({storeKey:key,chainId:c.chainId,storeName:c.storeName,city:c.city||'',distKm:c.distKm,item,promos,best:bestPromoLabel(item,promos),eff1:effectivePrice(item,promos,1),date:c.priceDate||c.syncedAt});
 }
 if((scope||S.scope)==='nation'){
  const e=nationIndex.get(code);
  if(e&&!catalogs[e.storeKey])offers.push({storeKey:e.storeKey,chainId:e.chainId,storeName:e.storeName,
   city:e.city||'',distKm:e.distKm,date:e.date,nationIndex:true,nationCount:e.count,nationMax:e.maxPrice,
   item:{code,name:e.name||code,manuf:'',qty:'',unit:'',price:e.regular},promos:[],
   best:e.promoDesc?{promo:{desc:e.promoDesc},minQty:1}:null,eff1:{unit:e.price,total:e.price}});
 }
 for(const mo of manualOffersFor(code))offers.push(mo);
 offers.sort((a,b)=>a.eff1.unit-b.eff1.unit);_offersMemo[memoKey]=offers;
 return offers;
}
function allProducts(scope){
 scope=scope||S.scope;
 if(_indexCache[scope])return _indexCache[scope];
 const map=new Map();
 for(const key of Object.keys(catalogs)){const c=catalogs[key];if(!storeVisible(c,scope))continue;
  for(const item of c.items.values()){
   if(!map.has(item.code))map.set(item.code,{code:item.code,name:item.name,manuf:item.manuf,qty:item.qty,unit:item.unit,offers:[]});
   const promos=c.promosByCode.get(item.code)||[];
   map.get(item.code).offers.push({storeKey:key,chainId:c.chainId,storeName:c.storeName,city:c.city||'',distKm:c.distKm,item,promos,best:promos.length?bestPromoLabel(item,promos):null,eff1:promos.length?effectivePrice(item,promos,1):{unit:item.price,total:item.price},date:c.priceDate||c.syncedAt});
  }}
 if(scope==='nation')for(const e of nationIndex.values()){
  if(catalogs[e.storeKey])continue;
  if(!map.has(e.code))map.set(e.code,{code:e.code,name:e.name||e.code,manuf:'',qty:'',unit:'',offers:[]});
  map.get(e.code).offers.push({storeKey:e.storeKey,chainId:e.chainId,storeName:e.storeName,city:e.city||'',
   distKm:e.distKm,date:e.date,nationIndex:true,nationCount:e.count,nationMax:e.maxPrice,
   item:{code:e.code,name:e.name||e.code,manuf:'',qty:'',unit:'',price:e.regular},promos:[],
   best:e.promoDesc?{promo:{desc:e.promoDesc},minQty:1}:null,eff1:{unit:e.price,total:e.price}});
 }
 for(const p of map.values()){p.offers.sort((a,b)=>a.eff1.unit-b.eff1.unit);p.hay=normHe(p.name+' '+p.manuf+' '+p.code);}
 _indexCache[scope]=map;
 return map;
}
const normHe=s=>String(s||'').replace(/["'׳״]/g,'').replace(/-/g,' ').replace(/\s+/g,' ').trim().toLowerCase();
let _searchIndex=null,_lastSearchAt=0;
let _catalogMap=null;
function catalogMap(){
 if(_catalogMap)return _catalogMap;
 _catalogMap=new Map();
 for(const r of (window.NATURE_CATALOG||[]))
  _catalogMap.set(r[0],{code:r[0],name:r[1],manuf:r[2],qty:r[3],unit:r[4],cat:r[5],
   generic:String(r[0]).startsWith('gen:')});
 return _catalogMap;
}
function hasLiveOffer(code){
 if(((S.manualPrices||{})[code]||[]).length)return true;
 if(nationIndex.has(code))return true;
 for(const c of Object.values(catalogs))if(c.items.has(code))return true;
 return false;
}
function buildSearchIndex(){
 /* קטלוג הטבע המובנה תמיד בפנים — החיפוש עובד מיד, גם בלי רשת.
    מעליו: מוצרי טבע מסונכרנים, אינדקס ארצי (מסונן לטבע) וידניים.
    1.5.2: בלי סיווג מחדש של עשרות אלפי מוצרים ובלי נרמול בכל
    הקלדה — hay/tokens/tags מחושבים פעם אחת כאן. */
 const map=new Map();
 const add=p=>{if(!map.has(p.code))map.set(p.code,prepareEntry(
  Object.assign({},p,{tags:tagsFor(p.code,p.name,p.manuf)})));};
 for(const p of catalogMap().values())add(p);
 for(const c of Object.values(catalogs)){
  for(const item of c.items.values()){
   if(map.has(item.code))continue;
   add({code:item.code,name:item.name,manuf:item.manuf,qty:item.qty,
    unit:item.unit,cat:classifyCached(item.code,item.name,item.manuf)||'other'});
  }}
 for(const e of nationIndex.values()){
  if(!map.has(e.code)&&e.name)
   add({code:e.code,name:e.name,manuf:'',qty:'',unit:'',cat:'other'});
 }
 for(const code of Object.keys(S.manualNames||{})){
  if(!map.has(code))add({code,name:S.manualNames[code],manuf:'',qty:'',unit:'',
   cat:classifyCached(code,S.manualNames[code],'')||'other'});
 }
 _searchIndex=Array.from(map.values());
 return _searchIndex;
}
let _filterRelaxed=false;
function searchProducts(q,limit){
 _lastSearchAt=Date.now();
 const query=String(q||'').trim();
 if(!query)return[];
 const t0=Date.now();
 try{
  const idx=_searchIndex||buildSearchIndex();
  /* ברקוד מוקלד: התאמה מדויקת כולל וריאציות אפס מוביל */
  if(/^\d{8,}$/.test(query.replace(/[\s-]/g,''))){
   const code=resolveBarcode(query);
   const hit=idx.find(p=>p.code===code);
   if(hit){DIAG.lastSearch={q:query,count:1,ms:Date.now()-t0,at:Date.now(),index:idx.length};
    return [Object.assign({},hit,{offers:productOffers(code,'nation')})];}
  }
  const groups=expandQuery(query),qNorm=normalizeHe(query);
  const run=filters=>{
   const scored=[];
   for(const p of idx){
    const ms=matchScorePrepared(groups,qNorm,p);
    if(ms<0)continue;
    if(!matchesNatureFilters(p.tags,filters))continue;
    let score=ms+natureScore(p.tags,filters);
    if(hasLiveOffer(p.code))score+=18; /* מחיר חי קודם */
    if(p.generic)score-=4;
    scored.push({p,score,full:ms>=60});
   }
   scored.sort((a,b)=>b.score-a.score||a.p.name.length-b.p.name.length);
   return scored;
  };
  let scored=run(S.natureFilters||[]);
  _filterRelaxed=false;
  if(!scored.length&&(S.natureFilters||[]).length){
   scored=run([]);_filterRelaxed=scored.length>0;
  }
  /* תוצאות חלקיות רק כשאין מספיק מלאות — לא להציף.
     הצעות מחיר מחושבות רק לתוצאות שנבחרו, לא לכל התאמה. */
  const full=scored.filter(x=>x.full);
  const chosen=(full.length>=8?full:scored).slice(0,(limit||40)*2);
  const seenName=new Set(),out=[];
  for(const x of chosen){
   if(out.length>=(limit||40))break;
   const offers=productOffers(x.p.code,'nation');
   if(seenName.has(x.p.nameHay)&&!offers.length)continue;
   seenName.add(x.p.nameHay);
   out.push(Object.assign({},x.p,{offers,partial:!x.full}));
  }
  DIAG.lastSearch={q:query,count:out.length,ms:Date.now()-t0,at:Date.now(),index:idx.length};
  return out;
 }catch(e){
  /* חיפוש לא נופל בשקט: נפילה לחיפוש פשוט בקטלוג המובנה */
  recordError('searchProducts',e);
  const needle=normalizeHe(query);
  return Array.from(catalogMap().values())
   .filter(p=>normalizeHe(p.name).includes(needle))
   .slice(0,limit||40)
   .map(p=>Object.assign({},p,{offers:productOffers(p.code,'nation')}));
 }
}
function browseCategory(catId,limit){
 const idx=_searchIndex||buildSearchIndex();
 const rows=idx.filter(p=>p.cat===catId)
  .map(p=>({p,live:hasLiveOffer(p.code)}))
  .sort((a,b)=>(b.live?1:0)-(a.live?1:0)||a.p.name.length-b.p.name.length)
  .slice(0,limit||60);
 return rows.map(x=>Object.assign({},x.p,{offers:productOffers(x.p.code,'nation')}));
}
function substitutesFor(code,limit){
 const idx=_searchIndex||buildSearchIndex();
 const me=idx.find(p=>p.code===code);
 if(!me||!me.cat)return[];
 const myToks=new Set(me.nameToks);
 const scored=[];
 for(const p of idx){
  if(p.code===code||p.cat!==me.cat)continue;
  const overlap=p.nameToks.filter(t=>myToks.has(t)).length;
  const live=hasLiveOffer(p.code);
  if(!live&&overlap<1)continue;
  scored.push({p,score:overlap*10+(live?15:0)-Math.min(8,p.nameToks.length)});
 }
 scored.sort((a,b)=>b.score-a.score);
 return scored.slice(0,limit||6)
  .map(x=>Object.assign({},x.p,{offers:productOffers(x.p.code,'nation')}));
}
function parseQtyGrams(qty,unit,name){
 const txt=String(qty||'')+' '+String(unit||'')+' '+String(name||'');
 let m=txt.match(/(\d+(?:\.\d+)?)\s*(ק"ג|קג|קילו)/);
 if(m)return parseFloat(m[1])*1000;
 m=txt.match(/(\d+(?:\.\d+)?)\s*(גרם|גר|ג\b|מ"ל|מל|ליטר)/);
 if(m){const v=parseFloat(m[1]);return /ליטר/.test(m[2])?v*1000:v;}
 m=String(name||'').match(/(\d{2,4})\s*ג(?:רם|ר)?\b/);
 if(m)return parseFloat(m[1]);
 return null;
}
function unitPriceLabel(p,price){
 const g=parseQtyGrams(p.qty,p.unit,p.name);
 if(!g||g<=0||!price)return'';
 return money(price/g*100)+' ל־100 גרם/מ״ל';
}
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
 for(const code of codes){const offers=productOffers(code);if(!offers.length)continue;
  let best=null;
  for(const o of offers){const eff=effectivePrice(o.item,o.promos,cart[code]);
   if(!best||eff.total<best.eff.total)best={o,eff};}
  splitTotal+=best.eff.total;
  splitLines.push({code,qty:cart[code],storeName:best.o.storeName,chainId:best.o.chainId,total:best.eff.total,promo:best.eff.promo});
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
  const offers=productOffers(code,'radius');if(!offers.length)continue;
  if(!S.history[code])S.history[code]=[];
  const h=S.history[code];const best=offers[0].eff1.unit;
  if(h.length&&h[h.length-1].d===today)h[h.length-1].p=best;else h.push({d:today,p:best});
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
 const storesFile=latestFile(files,'Stores',null,null)||latestFile(files,'StoresFull',null,null);
 if(!storesFile)return []; /* לא חובה: נגזור סניפים מקבצי המחירים עצמם */
 const r=await feedCall('feedStores',[chain.adapter,chain.username||'',storesFile.url],60000);
 if(!r.ok)throw new Error('קובץ סניפים: '+(r.error||'שגיאה לא ידועה'));
 return r.stores||[];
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
 catch(e){recordError('idb.put '+st.key,e);} /* כשל שמירה לא מפיל סנכרון */
 catalogs[st.key]=await hydrate(st,raw);invalidateIndex();
 if(searchQ.trim())renderSearchResults(); /* מחירים חיים נכנסים לחיפוש פתוח */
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
 ({home:renderHome,search:renderSearch,nature:renderNature,favs:renderFavs,cart:renderCart,alerts:renderAlerts,settings:renderSettings}[currentScreen]||renderHome)();
}
function fmtQty(p){
 if(!p.qty)return'';
 const q=String(p.qty).trim(),u=String(p.unit||'').trim();
 if(!q||q==='0')return'';
 if(u&&u!=='יחידה'&&u!=='יחידות')return q+' '+u;
 if(/^\d+(\.\d+)?$/.test(q))return q+' גרם/מ״ל';
 return q;
}
function productRow(p){
 const offers=p.offers&&p.offers.length?p.offers:productOffers(p.code,'nation');
 const fav0=!!S.favs[p.code];
 if(!offers.length){
  const cat=categoryById(p.cat||classifyNature(p.name,p.manuf));
  return '<div class="item" onclick="openProduct(\''+p.code+'\')">'+thumbHtml(p.code,cat.icon)+
   '<div class="grow"><div class="item-name">'+esc(p.name)+natureBadgesHtml(p.code,p.name,p.manuf)+
   (p.generic?'<span class="tag grey">סוג מוצר</span>':'')+'</div>'+
   '<div class="item-sub">'+esc(p.manuf||'')+(fmtQty(p)?' · '+esc(fmtQty(p)):'')+
   '<br>'+cat.icon+' '+esc(cat.label)+' · אין מחיר חי כרגע — חפש בחנויות טבע או הזן מחיר</div></div>'+
   '<div class="price-box"><div class="range">⌕ בחנויות</div>'+
   '<button class="star'+(fav0?' on':'')+'" onclick="event.stopPropagation();toggleFav(\''+p.code+'\')" aria-label="מועדף">★</button></div></div>';
 }
 const o=offers[0];const fav=!!S.favs[p.code];
 const prices=offers.map(x=>x.eff1.unit);
 const mn=Math.min.apply(null,prices),mx=Math.max.apply(null,prices);
 const promo=offers.find(x=>x.best);
 const nat=productOffers(p.code,'nation'), rad=productOffers(p.code,'radius');
 const bothLine=(nat.length&&rad.length&&nat[0].storeKey!==rad[0].storeKey)
  ?'<br>🇮🇱 הכי זול בארץ: <b>'+money(nat[0].eff1.unit)+'</b> '+esc(chainById(nat[0].chainId).name)+' '+esc(nat[0].storeName)+(nat[0].city?' · '+esc(nat[0].city):'')+' · '+priceDateLabel(nat[0].date)+
   '<br>📍 הכי זול לידי: <b>'+money(rad[0].eff1.unit)+'</b> '+esc(chainById(rad[0].chainId).name)+' '+esc(rad[0].storeName)+' · '+priceDateLabel(rad[0].date)
  :(nat.length?'<br>🇮🇱 הכי זול בארץ ולידי: <b>'+money(nat[0].eff1.unit)+'</b> '+esc(chainById(nat[0].chainId).name)+' '+esc(nat[0].storeName)+(nat[0].city?' · '+esc(nat[0].city):'')+' · '+priceDateLabel(nat[0].date):'');
 return '<div class="item" onclick="openProduct(\''+p.code+'\')">'+thumbHtml(p.code)+
  '<div class="grow"><div class="item-name">'+esc(p.name)+natureBadgesHtml(p.code,p.name,p.manuf)+(promo?'<span class="tag">מבצע</span>':'')+(o.manual?'<span class="tag gold">מחיר שהזנת</span>':'')+'</div>'+
  '<div class="item-sub">'+esc(p.manuf||'')+(fmtQty(p)?' · '+esc(fmtQty(p)):'')+bothLine+
  '<br>'+offers.length+' הצעות מחיר · '+esc(unitPriceLabel(p,mn))+
  (promo&&promo.best?'<br>🏷️ '+esc(promo.best.promo.desc)+' ('+esc(chainById(promo.chainId).name)+')':'')+'</div></div>'+
  '<div class="price-box"><div class="price">'+money(mn)+'</div>'+
  (mx>mn?'<div class="range">עד '+money(mx)+'</div>':'')+
  '<button class="star'+(fav?' on':'')+'" onclick="event.stopPropagation();toggleFav(\''+p.code+'\')" aria-label="מועדף">★</button></div></div>';
}
function toggleFav(code){
 if(S.favs[code])delete S.favs[code];
 else{const offers=productOffers(code,'nation');const cp=catalogMap().get(code);S.favs[code]={name:offers.length?offers[0].item.name:(cp?cp.name:code),addedAt:Date.now()};toast('נוסף למועדפים ★ תקבל התראה על מבצע');}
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
     rawStoreName:s2[3]||'',subchainName:s2[1]||'',address:s2[4]||'',city:cleanCityName(s2[5]),lat:s2[6]||0,lon:s2[7]||0,zip:s2[8]||''};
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
 /* שורש התקלה ב־1.3.1: סונכרן סניף אחד — הקרוב ביותר, שהוא לרוב
    בית מרקחת BE עם ~21 מוצרי טבע. עכשיו: עד 6 סניפי מזון גדולים
    בסביבה (דיל/יוניברס/שלי קודם, BE אחרון), מרחק+קנס פורמט. */
 const fmtPenalty=st=>{
  const nm=st.rawStoreName||st.storeName||'';
  if(/^BE/i.test(nm)||String(st.subchain)==='5')return 9;
  if(/אקספרס/.test(nm))return 4;
  return 0;
 };
 cands.sort((a,b)=>((a.distKm==null?25:a.distKm)+fmtPenalty(a))-
                   ((b.distKm==null?25:b.distKm)+fmtPenalty(b)));
 const near=cands.filter(st=>st.distKm==null||st.distKm<=15);
 const pool=(near.length?near:cands).slice(0,14);
 const take=6;
 /* מנסים סניפים מהקרוב לרחוק עד שמצליחים: סניף קרוב בלי קובץ מחירים
    ברשימה לא מפיל את הרשת ולא גורם לבחירת סניף רחוק בלי ניסיון */
 let items=0,lastErr=null,okCount=0,attempts=0;const okStores=[];
 for(const st of pool){
   if(okCount>=take||attempts>=10)break;
   attempts++;
   try{
    const r=await syncStore(st,null,files);
    items+=r.items;okCount++;okStores.push(st);
    const existing=S.stores.findIndex(x=>x.key===st.key);
    if(existing>=0)S.stores[existing]=Object.assign({},S.stores[existing],st);
    else S.stores.push(st);
    save();
   }catch(e){lastErr=e;}
 }
 if(!okCount)throw lastErr||new Error('הסנכרון נכשל');
 const first=okStores[0];
 S.chainStatus[chain.id]={state:'ok',storeName:first.storeName,distKm:first.distKm,items,at:Date.now(),ms:Date.now()-t0,files:files.length};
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
 const watched=new Set(watchedCodes());
 for(const a of items||[]){
  if(++_n%1000===0)await new Promise(r=>setTimeout(r,0)); /* yield: לא חוסמים ממשק */
  const item={code:a[0],name:a[1],price:a[5]};
  if(!(item.price>0))continue;
  /* רק טבע/קטלוג/במעקב נכנס לאינדקס הארצי (1.5.2) */
  if(!catalogMap().has(item.code)&&!watched.has(item.code)&&
     !isNatureQuick(item.name,a[2]||''))continue;
  const pr=promosByCode.get(item.code)||[];
  const eff=pr.length?effectivePrice(item,pr,1):{unit:item.price,total:item.price};
  const best=pr.length?bestPromoLabel(item,pr):null;
  const cur=nationIndex.get(item.code);
  if(!cur){
   nationIndex.set(item.code,{code:item.code,price:eff.unit,regular:item.price,
    chainId:st.chainId,storeName:st.storeName,city:st.city||'',distKm:st.distKm,
    date,promoDesc:best?(best.promo.desc||''):'',count:1,maxPrice:eff.unit,
    storeKey:st.key,name:item.name||''});
  }else{
   if(cur.storeKey!==st.key)cur.count=(cur.count||1)+1;
   if(eff.unit>cur.maxPrice)cur.maxPrice=eff.unit;
   if(eff.unit<cur.price-0.001||cur.storeKey===st.key){
    cur.price=eff.unit;cur.regular=item.price;cur.chainId=st.chainId;
    cur.storeName=st.storeName;cur.city=st.city||'';cur.distKm=st.distKm;
    cur.date=date;cur.promoDesc=best?(best.promo.desc||''):'';
    cur.storeKey=st.key;if(item.name)cur.name=item.name;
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
 S.nationStores[st.key]={chainId:st.chainId,storeName:st.storeName,city:st.city||'',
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
 jobs.sort((a,b)=>((a.st.distKm==null?9999:a.st.distKm)-(b.st.distKm==null?9999:b.st.distKm)));
 return {jobs,total,done};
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
 async function worker(){
  while(queue.length&&!nationStop){
   while(Date.now()-_lastSearchAt<3000&&!nationStop)
    await new Promise(r=>setTimeout(r,500)); /* חיפוש קודם לסנכרון */
   const job=queue.shift();
   nationMsg=job.chain.name+' · '+(job.st.city||job.st.storeName)+
    (job.st.distKm!=null?' · '+fmtDist(job.st.distKm):'');
   refreshSyncUi();
   try{
    await Promise.race([syncNationStore(job),
     new Promise((_,rej)=>setTimeout(()=>rej(new Error('timeout')),100000))]);
   }catch(e){/* סניף שנכשל לא מפיל את השאר; ינוסה שוב בהמשך */}
   nationDone++;
   if(nationDone%100===0)save();
   await new Promise(r=>setTimeout(r,400)); /* לא להציף שרתים */
  }
 }
 await worker(); /* עובד אחד: שניים חנקו את הממשק והרשת */
 nationSyncing=false;nationMsg='';S.lastNation=Date.now();
 if(nationStop){S.nationPaused=true;}
 save();saveNationIndex();refreshDistances();rebuildIndex();pushBgConfig();render();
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
 try{localStorage.setItem('tevashaveh-net',JSON.stringify(lastNetProbe));}catch(e){}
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
try{cerberusBlockedUntil=+localStorage.getItem('tevashaveh-cerberus-blocked')||0;}catch(e){}
function markCerberusBlocked(){
 cerberusBlockedUntil=Date.now()+2*3600*1000;
 try{localStorage.setItem('tevashaveh-cerberus-blocked',String(cerberusBlockedUntil));}catch(e){}
 for(const c of CHAINS)if(c.adapter==='cerberus'&&!(S.chainStatus[c.id]&&S.chainStatus[c.id].state==='ok'))
  S.chainStatus[c.id]={state:'blocked',msg:'שרת הרשתות סוגר חיבורים כרגע — ינוסה שוב מאוחר יותר',at:Date.now()};
 save();
 /* retry once after 30 min if the app stays open */
 setTimeout(()=>{if(!discovering)discoverAndSync(true);},30*60*1000);
}
async function discoverAndSync(force){
 if(discovering)return;
 const stale=!S.lastDiscover||Date.now()-S.lastDiscover>12*3600*1000;
 if(!force&&!stale&&Object.keys(catalogs).length)return;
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
 refreshDistances();rebuildIndex();pushBgConfig();render();
 toast(discoverOk?'סונכרנו '+discoverOk+' סניפים בסביבה ✓':'לא הצלחנו לסנכרן סניפים בסביבה — בדוק חיבור');
 /* 1.5.2: אין סנכרון ארצי אוטומטי. מאות סניפים ברקע חנקו את המכשיר
    והחיפוש נראה מת. כל הארץ מתחיל רק בלחיצה על ״כל הארץ״. */
}
/* Update sync status + live results without rebuilding the screen,
   so typing in the product search is never interrupted by a sync. */
function syncStatusText(){
 const synced=Object.keys(catalogs).length;
 const okChains=CHAINS.filter(c=>S.chainStatus[c.id]&&S.chainStatus[c.id].state==='ok').length;
 const totalItems=Object.values(catalogs).filter(storeVisible).reduce((a,c)=>a+c.items.size,0);
 if(discovering)return 'מסנכרן שופרסל גרין בסביבה ('+discoverDone+'/'+discoverTotal+' רשתות, '+discoverOk+' סניפים נכנסו)… '+discoverMsg+' · כבר במאגר: '+synced+' סניפים מ־'+okChains+' רשתות, '+totalItems.toLocaleString('he-IL')+' מוצרים — אפשר לחפש כבר עכשיו';
 if(nationSyncing)return '🇮🇱 מסנכרן את כל הסניפים בארץ ברקע ('+nationDone+'/'+nationTotal+')… '+nationMsg+' · כרגע: '+coverageText()+' — אפשר לחפש';
 if(synced)return 'קטלוג טבע: '+catalogMap().size.toLocaleString('he-IL')+' מוצרים · '+synced+' סניפי שופרסל גרין מסונכרנים · '+totalItems.toLocaleString('he-IL')+' מחירים חיים בסביבה'+(S.lastDiscover?' · עודכן '+new Date(S.lastDiscover).toLocaleString('he-IL'):'');
 return 'קטלוג טבע: '+catalogMap().size.toLocaleString('he-IL')+' מוצרים — החיפוש עובד מיד. מחירים חיים ייטענו מסניפי שופרסל גרין בסביבה.';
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
 if(chain.adapter==='cerberus'){cerberusBlockedUntil=0;try{localStorage.removeItem('tevashaveh-cerberus-blocked');}catch(e){}}
 toast('מנסה שוב את '+chain.name+'…');
 try{await discoverChain(chain);toast(chain.name+' סונכרן ✓');}
 catch(e){S.chainStatus[id]={state:'error',msg:e.message};save();toast(chain.name+': '+e.message);}
 refreshDistances();invalidateIndex();render();
}

/* ---------- product images: official > OFF user photo > illustration ----------
   Chain + quality gate live in product-images.js. No licensed official
   source is accessible today (see docs/product-images-research.md), so
   OFFICIAL_IMAGES is empty and every real photo is a labelled OFF user
   photo; a missing/bad photo becomes a clean category illustration.
   The old name-search fallback is gone: it showed other products' photos.
   OFF reads are queued under the published 15/min/IP limit. */
let imgCache={};
try{imgCache=JSON.parse(localStorage.getItem('tevashaveh-img2')||'{}');}catch(e){}
try{localStorage.removeItem('tevashaveh-img');}catch(e){} /* old cache held name-search photos */
function saveImgCache(){try{localStorage.setItem('tevashaveh-img2',JSON.stringify(imgCache));}catch(e){}}
function imgEntry(code){
 const official=pickOfficial(code);
 if(official)return official;
 const e=imgCache[code];
 return e&&cacheFresh(e)?e:null;
}
function imgInnerHtml(code,big){
 const e=imgEntry(code);
 const cp=catalogMap().get(code);
 if(e&&(e.s==='official'||e.s==='off')&&e.u){
  const badge=e.s==='official'?'<span class="img-badge official">רשמי</span>'
   :'<span class="img-badge">'+(big?'תמונת משתמשים':'משתמשים')+'</span>';
  return '<img src="'+esc(big?(e.uf||e.u):e.u)+'" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="imgFailed(\''+esc(code)+'\',this)">'+badge;
 }
 return categoryArt(cp?cp.cat:'other');
}
function thumbHtml(code){
 return '<div class="thumb" data-imgwrap="'+esc(code)+'">'+imgInnerHtml(code,false)+'</div>';
}
function prodImgHtml(code){
 return '<div class="prod-img" data-imgwrap="'+esc(code)+'" data-big="1">'+imgInnerHtml(code,true)+'</div>';
}
function imgSourceHtml(code){
 const e=imgEntry(code);
 return '<p class="note img-source" data-imgsrc="'+esc(code)+'">'+esc(e?sourceLabel(e):'טוען תמונה…')+'</p>';
}
function refreshImgWraps(code){
 document.querySelectorAll('[data-imgwrap="'+CSS.escape(code)+'"]').forEach(el=>{
  el.innerHTML=imgInnerHtml(code,el.dataset.big==='1');});
 document.querySelectorAll('[data-imgsrc="'+CSS.escape(code)+'"]').forEach(el=>{
  const e=imgEntry(code);el.textContent=e?sourceLabel(e):'';});
}
function imgFailed(code,el){
 /* broken image URL: fall back to illustration, retry after TTL */
 imgCache[code]={s:'icon',reason:'load-failed',t:Date.now()};saveImgCache();
 refreshImgWraps(code);
}
const imgQueue=[];const imgQueued=new Set();let imgPumping=false;const offReadTimes=[];
function ensureImages(codes,priority){
 for(const code of (codes||[])){
  if(!code||imgQueued.has(code))continue;
  if(pickOfficial(code))continue;
  if(String(code).startsWith('gen:')||String(code).startsWith('manual-')){
   if(!imgCache[code]){imgCache[code]={s:'icon',reason:'no-barcode',t:Date.now()};}
   continue;
  }
  if(imgEntry(code))continue;
  imgQueued.add(code);
  if(priority)imgQueue.unshift(code);else imgQueue.push(code);
 }
 saveImgCache();
 pumpImages();
}
async function pumpImages(){
 if(imgPumping)return;imgPumping=true;
 while(imgQueue.length){
  const wait=offWaitMs(offReadTimes);
  if(wait>0){await new Promise(r=>setTimeout(r,wait));continue;}
  const code=imgQueue.shift();imgQueued.delete(code);
  if(imgEntry(code))continue;
  offReadTimes.push(Date.now());
  try{
   const r=await fetch('https://world.openfoodfacts.org/api/v2/product/'+encodeURIComponent(code)+
    '.json?fields=code,selected_images,images,image_front_url,labels_tags',
    {headers:{'X-User-Agent':'KniyaOrganit - Android - Version '+APP_VERSION}});
   if(r.status===429||r.status===503){imgQueue.unshift(code);imgQueued.add(code);
    await new Promise(res=>setTimeout(res,30000));continue;}
   const j=await r.json().catch(()=>null);
   const prod=j&&j.product;
   if(prod)offCache[code]=prod.labels_tags||[];
   const picked=imageChain(code,prod||null);
   imgCache[code]=Object.assign({},picked,{t:Date.now()});
  }catch(e){
   /* network failure is not a miss: short negative cache only */
   imgCache[code]={s:'icon',reason:'network',t:Date.now()-IMG_TTL_NONE+3600000};
  }
  saveImgCache();saveOffCache();refreshImgWraps(code);
 }
 imgPumping=false;
}
function imgStats(){
 const c={official:0,off:0,icon:0};
 for(const code of Object.keys(imgCache)){const e=imgCache[code];
  if(e&&c[e.s]!==undefined)c[e.s]++;}
 c.official+=Object.keys(OFFICIAL_IMAGES).length;
 return c;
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
    if(eff.saving>0.5&&classifyCached(item.code,item.name,item.manuf))deals.push({code:pi[0],name:item.name,manuf:item.manuf,qty:item.qty,unit:item.unit,chainId:c.chainId,storeName:c.storeName,distKm:c.distKm,desc:p.desc,end:p.end,price:item.price,unitP:eff.unit,saving:eff.saving,minQty});
   }}}
 deals.sort((a,b)=>b.saving-a.saving);
 const seen=new Set(),out=[];
 for(const d of deals){const k=d.code+'|'+d.chainId;if(seen.has(k))continue;seen.add(k);out.push(d);if(out.length>=40)break;}
 _dealsCache=out;return out;
}

function scopeToggle(){
 return '<div class="chips" style="margin:10px 0 0"><span class="note" style="align-self:center">הצג מחירים:</span>'+
  '<button class="chip'+(S.scope==='nation'?' on':'')+'" onclick="setScope(\'nation\')">🇮🇱 כל הארץ</button>'+
  '<button class="chip'+(S.scope==='radius'?' on':'')+'" onclick="setScope(\'radius\')">📍 הרדיוס שלי ('+S.radiusKm+' ק״מ)</button>'+
  (nationSyncing?'<button class="chip" onclick="stopNationwide()">⏸ עצור</button>'
   :'<button class="chip" onclick="startNationwide(true)">'+(S.nationPaused?'▶ המשך סנכרון כל הסניפים' :'⟳ כל הסניפים בארץ')+'</button>')+'</div>'+
  '<p class="note" style="margin:6px 2px 0">כיסוי ארצי: '+coverageText()+
  '<span class="nation-progress">'+(nationSyncing?' · מסנכרן את כל הסניפים ברקע מהקרוב לרחוק: '+nationDone+'/'+nationTotal+' · '+esc(nationMsg)
   :S.nationPaused&&nationTotal?' · הסנכרון הארצי נעצר ב־'+nationDone+'/'+nationTotal+' סניפים':'')+'</span>'+
  (nationSyncing||S.nationPaused?'':' · כל סניפי שופרסל גרין בארץ')+'</p>';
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
 browseCatId='';
 searchQ=el.value;
 document.querySelectorAll('.big-search').forEach(i=>{if(i!==el)i.value=searchQ;});
 clearTimeout(_searchTimer);
 _searchTimer=setTimeout(renderSearchResults,180); /* debounce */
}
function productSearchCard(idSuffix){
 return '<div class="card search-card"><h2>⌕ חיפוש מוצר טבע / אורגני</h2>'+
  '<div class="row"><input type="search" id="q'+idSuffix+'" class="grow big-search" placeholder="למשל: קינואה אורגנית, טופו, ללא גלוטן…" value="'+esc(searchQ)+'" autocomplete="off" enterkeyhint="search" oninput="onSearchInput(this)">'+
  '<button class="btn gold" onclick="scanBarcode()">▦ סריקה</button></div>'+natureFilterChips()+scopeToggle()+
  '<p class="note sync-status" style="margin:8px 2px 0">'+esc(syncStatusText())+'</p>'+
  '<div id="searchResults'+idSuffix+'"></div></div>';
}
function categoryChipsCard(){
 return '<div class="card"><h2>🌿 קטגוריות טבע</h2><div class="chips">'+
  CATEGORIES.map(c=>'<button class="chip" onclick="browseCat(\''+c.id+'\')">'+c.icon+' '+esc(c.label)+'</button>').join('')+
  '</div></div>';
}
let browseCatId='';
function browseCat(id){browseCatId=id;searchQ='';go('search');}
function renderHome(){
 const el=$('#scr-home');
 const deals=dealsFeed();
 const unread=S.alerts.filter(a=>!a.read).length;
 const totalItems=Object.values(catalogs).filter(storeVisible).reduce((a,c)=>a+c.items.size,0);
 el.innerHTML='<div class="card hero"><h1>🌱 קנייה אורגנית</h1>'+
  '<p>חפש מוצר טבע או סרוק ברקוד.</p>'+
  '<div class="kpi" style="margin-top:14px"><div class="box"><b>'+catalogMap().size.toLocaleString('he-IL')+'</b><span>מוצרי טבע בקטלוג</span></div>'+
  '<div class="box"><b>'+Object.keys(catalogs).length+'</b><span>סניפי גרין מסונכרנים</span></div>'+
  '<div class="box"><b>'+unread+'</b><span>התראות מבצעים</span></div></div>'+
  '<div class="row" style="margin-top:10px"><span class="note">גרסה '+esc(nativeVersion())+'</span>'+
  '<button class="chip" onclick="go(\'settings\')">🩺 אבחון</button></div></div>'+
  productSearchCard('Home')+
  categoryChipsCard()+
  naturePreviewCard()+
  locationBar()+
  '<div class="card"><h2>🏷️ מבצעים על מוצרי טבע בסביבה</h2>'+
  (deals.length?deals.slice(0,15).map(d=>productRow({code:d.code,name:d.name,manuf:d.manuf,qty:d.qty,unit:d.unit,
     offers:productOffers(d.code)})).join('')
  :'<p class="note">'+(discovering?'מסנכרן… אפשר לחפש למעלה.':'אין מבצעים עדיין.')+'</p>')+'</div>'+
  '<p class="note">מחיר אוטומטי: שופרסל גרין · שאר החנויות: חיפוש באתר והזנה ידנית.</p>';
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

/* ---------- ניצת הדובדבן: מחירים חיים מהאתר הרשמי ---------- */
const _nizatCache={};let _nizatSeq=0;
function openExternal(url){if(Bridge&&Bridge.openExternal)Bridge.openExternal(url);else window.open(url,'_blank');}
function nizatSectionHtml(q){
 const c=_nizatCache[q];
 if(!c)return '<div id="nizatBox"><p class="note">🍒 בודק מחירים חיים בניצת הדובדבן…</p></div>';
 if(c.error)return '<div id="nizatBox"><p class="note">🍒 ניצת הדובדבן: '+esc(c.error)+'</p></div>';
 if(!c.items.length)return '<div id="nizatBox"><p class="note">🍒 לא נמצא בניצת הדובדבן ל״'+esc(q)+'״.</p></div>';
 return '<div id="nizatBox"><h3>🍒 ניצת הדובדבן — מחיר אונליין חי ('+c.items.length+')</h3>'+
  c.items.slice(0,12).map(it=>'<div class="item" onclick="openExternal(\''+esc(it.url)+'\')">'+
   (it.image?'<img class="thumb" src="'+esc(it.image)+'" alt="" loading="lazy" onerror="this.style.display=\'none\'">':'')+
   '<div class="grow"><div class="item-name">'+esc(it.name)+'</div>'+
   '<div class="item-sub">ניצת הדובדבן · מחיר אונליין · '+esc(c.date)+'</div></div>'+
   '<div class="price">'+money(it.price)+'</div></div>').join('')+'</div>';
}
function loadNizat(q){
 /* ניצת היא תוספת, לא תנאי: כשל שלה (חסימה/רשת/גשר) מציג שורה אחת
    בתיבה שלה ולא נוגע בתוצאות הקטלוג. שגיאה לא נתקעת לנצח —
    ניסיון חוזר אחרי דקה. */
 const cached=_nizatCache[q];
 if(q.trim().length<2)return;
 if(cached&&(!cached.error||Date.now()-(cached.at||0)<60000))return;
 const t0=Date.now();
 const done=r=>{
  const ok=!!(r&&r.ok);
  _nizatCache[q]=ok?{items:r.items||[],date:new Date().toLocaleDateString('he-IL'),at:Date.now()}
   :{error:(r&&r.error)||'לא הצלחנו לטעון',items:[],at:Date.now()};
  DIAG.nizat={at:Date.now(),q,ok,count:ok?(r.items||[]).length:0,
   error:ok?null:_nizatCache[q].error,ms:Date.now()-t0,
   bridge:!!(Bridge&&Bridge.feedNizat)};
  saveDiag();
  const box=$('#nizatBox');
  if(box&&searchQ.trim()===q)box.outerHTML=nizatSectionHtml(q);
 };
 if(Bridge&&Bridge.feedNizat)feedCall('feedNizat',[q],30000).then(done).catch(e=>done({ok:false,error:e.message}));
 else done({ok:false,error:'הגשר לניצת לא זמין בגרסה הזו'});
}
function renderSearchResults(){
 const box=$('#searchResults'+(currentScreen==='search'?'':'Home'))||$('#searchResults')||$('#searchResultsHome');if(!box)return;
 try{
  if(browseCatId&&currentScreen==='search'&&!searchQ.trim()){
   const cat=categoryById(browseCatId);
   const res=browseCategory(browseCatId,60);
   box.innerHTML='<p class="note">'+cat.icon+' '+esc(cat.label)+' · '+res.length+' מוצרים (מחיר חי קודם)</p>'+
    res.map(productRow).join('');
   ensureImages(res.map(p=>p.code));return;
  }
  if(!searchQ.trim()){
   box.innerHTML='<p class="note">רשום שם מוצר — גם חלקי, גם עם שגיאת כתיב. הקטלוג עובד מיד, בלי לחכות לסנכרון.</p>';
   return;
  }
  const res=searchProducts(searchQ,40);
  const storeLinks='<div style="margin-top:12px"><p class="note">⌕ חפש גם בחנויות הטבע עצמן (נפתח מוכן, המחירים שם):</p><div class="chips">'+natureStoreButtons(searchQ)+'</div></div>';
  if(res.length){
   const priced=res.filter(p=>p.offers&&p.offers.length).length;
   box.innerHTML='<p class="note">'+res.length+' תוצאות'+(priced?' · '+priced+' עם מחיר חי':'')+
    (_filterRelaxed?' · הסינון לא מצא כלום, מציג בלי סינון':'')+
    (discovering?' · מחירים חיים עוד נטענים ברקע':'')+'</p>'+
    res.map(productRow).join('')+nizatSectionHtml(searchQ.trim())+storeLinks;
  }else{
   box.innerHTML='<div class="empty">לא נמצא ״'+esc(searchQ)+'״ בקטלוג הטבע.<br>נסה מילה אחת, או חפש בחנויות:</div>'+nizatSectionHtml(searchQ.trim())+storeLinks;
  }
  loadNizat(searchQ.trim());
  ensureImages(res.map(p=>p.code));
 }catch(e){
  recordError('renderSearchResults',e);
  box.innerHTML='<div class="empty">החיפוש נתקל בשגיאה: '+esc(e.message||e)+
   '<br>צלם את מסך האבחון (סביבה ← אבחון) ושלח.</div>';
 }
}
function scanBarcode(){
 if(Bridge&&Bridge.startBarcodeScan)Bridge.startBarcodeScan();
 else toast('הסורק זמין באפליקציה');
}
function substitutesHtml(code){
 const subs=substitutesFor(code,6);
 if(!subs.length)return'';
 return '<h3>🔄 תחליפים באותה קטגוריה</h3>'+subs.map(p=>{
  const o=p.offers&&p.offers[0];
  return '<div class="item" onclick="openProduct(\''+p.code+'\')">'+thumbHtml(p.code)+
   '<div class="grow"><div class="item-name">'+esc(p.name)+'</div>'+
   '<div class="item-sub">'+(o?esc(chainById(o.chainId).name)+' '+esc(o.storeName)+' · '+priceDateLabel(o.date)+' · '+esc(unitPriceLabel(p,o.eff1.unit)):'אין מחיר חי — חפש בחנויות')+'</div></div>'+
   (o?'<div class="price">'+money(o.eff1.unit)+'</div>':'<div class="range">⌕</div>')+'</div>';
 }).join('');
}
function openCatalogProduct(code){
 const cp=catalogMap().get(code);
 const name=cp?cp.name:((S.manualNames||{})[code]||code);
 const cat=categoryById(cp?cp.cat:classifyNature(name,''));
 const fav=!!S.favs[code];
 openModal('<div class="prod-head"><div>'+prodImgHtml(code)+imgSourceHtml(code)+'</div>'+
  '<div class="grow"><h2 style="margin:0">'+esc(name)+'</h2>'+natureBadgesHtml(code,name,cp?cp.manuf:'')+
  '<p class="note">'+cat.icon+' '+esc(cat.label)+(cp&&cp.manuf?' · '+esc(cp.manuf):'')+
  (cp&&fmtQty(cp)?' · '+esc(fmtQty(cp)):'')+
  (cp&&cp.generic?'<br>סוג מוצר — נמכר בחנויות טבע, בלי ברקוד אחד קבוע.':
   '<br>ברקוד <span dir="ltr">'+esc(code)+'</span>')+'</p>'+
  '<div class="range-big">אין מחיר חי כרגע</div>'+
  '<p class="note">המוצר בקטלוג. חפש אותו בחנויות הטבע, או הזן מחיר שראית — וייכנס להשוואה ולסל.</p></div>'+
  '<button class="star'+(fav?' on':'')+'" onclick="toggleFav(\''+code+'\');openProduct(\''+code+'\')">★</button>'+
  '<button class="btn small ghost" onclick="closeModal()">סגור</button></div>'+
  substitutesHtml(code)+
  natureProductSection(code,name)+
  '<div class="row" style="margin-top:16px"><button class="btn gold grow" onclick="addToCart(\''+code+'\',1);toast(\'נוסף לסל 🛒\')">הוסף לסל</button>'+
  '<button class="btn ghost" onclick="toggleFav(\''+code+'\');openProduct(\''+code+'\')">'+(fav?'הסר ממועדפים':'★ מעקב מבצעים')+'</button></div>');
 ensureImages([code],true);
 const subs=substitutesFor(code,6);ensureImages(subs.map(x=>x.code));
}
/* ברקוד שלא בזיכרון (לא טבע/לא בקטלוג): מחפשים בקבצי הסניפים
   המלאים השמורים במכשיר, ומכניסים לזיכרון אם נמצא. */
async function findStoredItem(code){
 const variants=new Set(barcodeVariants(code));
 for(const st of (S.stores||[])){
  try{
   const raw=await idb.get(st.key);
   if(!raw||!raw.items)continue;
   const a=raw.items.find(x=>variants.has(String(x[0])));
   if(a&&catalogs[st.key]){
    catalogs[st.key].items.set(a[0],{code:a[0],name:a[1],manuf:a[2],qty:a[3],
     unit:a[4],price:a[5],unitPrice:a[6],weighted:a[7]});
    invalidateIndex();
    return a[0];
   }
  }catch(e){recordError('findStoredItem',e);}
 }
 return null;
}
function openProduct(code){
 code=resolveBarcode(code);
 const offers=productOffers(code,'nation');
 if(!offers.length){
  if(catalogMap().has(code)||(S.manualNames||{})[code]){openCatalogProduct(code);return;}
  if(!discovering&&!Object.keys(catalogs).length)discoverAndSync(false);
  openUnknownProduct(code);
  findStoredItem(code).then(found=>{
   if(found&&modalOpen)openProduct(found);
  }).catch(e=>recordError('openProduct.stored',e));
  return;
 }
 const it=offers[0].item;const fav=!!S.favs[code];
 const natO=productOffers(code,'nation'),radO=productOffers(code,'radius');
 const bothHtml='<p class="note">'+
  (natO.length?'🇮🇱 הכי זול בארץ: <b>'+money(natO[0].eff1.unit)+'</b> · '+esc(chainById(natO[0].chainId).name)+' '+esc(natO[0].storeName)+(natO[0].city?' · '+esc(natO[0].city):'')+' · '+priceDateLabel(natO[0].date)+'<br>':'')+
  (radO.length?'📍 הכי זול לידי ('+S.radiusKm+' ק״מ): <b>'+money(radO[0].eff1.unit)+'</b> · '+esc(chainById(radO[0].chainId).name)+' '+esc(radO[0].storeName)+(radO[0].distKm!=null?' · '+fmtDist(radO[0].distKm):'')+' · '+priceDateLabel(radO[0].date):'')+'</p>';
 const prices=offers.map(o=>o.eff1.unit);
 const avg=prices.reduce((a,b)=>a+b,0)/prices.length;
 const hist=S.history[code]||[];
 openModal('<div class="prod-head">'+
  '<div>'+prodImgHtml(code)+imgSourceHtml(code)+'</div>'+
  '<div class="grow"><h2 style="margin:0">'+esc(it.name)+'</h2>'+natureBadgesHtml(code,it.name,it.manuf)+
  '<p class="note">'+esc(it.manuf||'')+(it.qty?' · '+esc(it.qty)+' '+esc(it.unit||''):'')+' · ברקוד <span dir="ltr">'+esc(code)+'</span></p>'+
  '<div class="range-big">'+money(Math.min.apply(null,prices))+(Math.max.apply(null,prices)>Math.min.apply(null,prices)?' – '+money(Math.max.apply(null,prices)):'')+
  ' <small>ב־'+offers.length+' סניפים ב'+(S.scope==='nation'?'ארץ':'סביבה')+'</small></div></div>'+bothHtml+
  '<button class="star'+(fav?' on':'')+'" onclick="toggleFav(\''+code+'\');openProduct(\''+code+'\')">★</button>'+
  '<button class="btn small ghost" onclick="closeModal()">סגור</button></div>'+
  '<table class="cmp"><tr><th>חנות</th><th>מחיר</th><th>ליחידה</th><th>מבצע</th></tr>'+
  offers.map((o,i)=>'<tr'+(i===0?' class="best"':'')+'><td><span class="chain-dot" style="background:'+chainById(o.chainId).color+'"></span>'+esc(chainById(o.chainId).name)+
   '<br><span class="note">'+esc(o.storeName)+(o.city?' · '+esc(o.city):'')+(o.distKm!=null?' · '+fmtDist(o.distKm):'')+' · '+priceDateLabel(o.date)+'</span>'+(i===0?'<span class="tag green">הכי זול</span>':'')+(o.manual?'<span class="tag gold">מחיר שהזנת</span>':'')+'</td>'+
   '<td>'+money(o.eff1.unit)+(o.item.price>o.eff1.unit?'<br><span class="old">'+money(o.item.price)+'</span>':'')+'</td>'+
   '<td>'+(o.item.unitPrice?money(o.item.unitPrice):'—')+'</td>'+
   '<td>'+(o.best?esc(o.best.promo.desc)+(o.best.promo.end?'<br><span class="note">עד '+esc(String(o.best.promo.end).slice(0,10))+'</span>':''):'—')+'</td></tr>').join('')+
  '</table>'+
  '<div id="mizolBox"></div>'+
  '<p class="note">ממוצע בסביבה: '+money(avg)+' · חיסכון בהכי זול: '+money(Math.max(0,avg-offers[0].eff1.unit))+'</p>'+
  (hist.length>1?'<h3>היסטוריית מחיר (הכי זול)</h3><canvas class="chart" id="histChart" width="680" height="300"></canvas>':'<p class="note">היסטוריית מחיר תיבנה מסנכרון לסנכרון.</p>')+
  substitutesHtml(code)+
  natureProductSection(code,it.name)+
  '<label class="f">התראה כשמחיר יורד ל־ (₪)</label><div class="row"><input type="number" id="targetPrice" class="grow" inputmode="decimal" placeholder="למשל 9.90" value="'+(S.targets[code]||'')+'">'+
  '<button class="btn small" onclick="setTarget(\''+code+'\')">שמור</button></div>'+
  '<div class="row" style="margin-top:16px"><button class="btn gold grow" onclick="addToCart(\''+code+'\',1);toast(\'נוסף לסל 🛒\')">הוסף לסל</button>'+
  '<button class="btn ghost" onclick="toggleFav(\''+code+'\');openProduct(\''+code+'\')">'+(fav?'הסר ממועדפים':'★ מעקב מבצעים')+'</button></div>');
 ensureImages([code],true);
 if(hist.length>1)drawChart(hist);
}
function setTarget(code){
 const v=parseFloat($('#targetPrice').value);
 if(v>0){S.targets[code]=v;if(!S.favs[code])S.favs[code]={name:productOffers(code)[0].item.name,addedAt:Date.now()};}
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
  (codes.length?codes.map(code=>{const offers=productOffers(code);
    if(!offers.length)return '<div class="item"><div class="grow"><div class="item-name">'+esc(S.favs[code].name)+'</div><div class="item-sub">לא נמצא בסביבה כרגע</div></div><button class="star on" onclick="toggleFav(\''+code+'\')">★</button></div>';
    return productRow({code,name:offers[0].item.name,manuf:offers[0].item.manuf,qty:offers[0].item.qty,unit:offers[0].item.unit,offers});
   }).join('')
  :'<div class="empty"><span class="big">★</span>אין מועדפים עדיין.<br>חפש מוצר ולחץ על הכוכב.</div>')+'</div>';
 ensureImages(codes);
}
function renderCart(){
 const el=$('#scr-cart');const codes=Object.keys(S.cart);
 if(!codes.length){el.innerHTML='<div class="card"><h2>🛒 סל קניות</h2><div class="empty"><span class="big">🛒</span>הסל ריק.<br>הוסף מוצרים מהחיפוש ותראה איפה הסל הכי זול בסביבה, ותקבל התראה על מבצע.</div></div>';return;}
 const bt=basketTotals(S.cart);
 const best=bt.perStore[0];
 el.innerHTML='<div class="card"><h2>🛒 סל קניות ('+codes.length+' מוצרים)</h2>'+
  codes.map(code=>{const offers=productOffers(code);const name=offers.length?offers[0].item.name:((S.manualNames||{})[code]||code);
   return '<div class="item">'+thumbHtml(code)+'<div class="grow" onclick="openProduct(\''+code+'\')"><div class="item-name">'+esc(name)+'</div>'+
   '<div class="item-sub">'+(offers.length?'הכי זול '+money(offers[0].eff1.unit)+' · '+esc(chainById(offers[0].chainId).name):'לא נמצא בסביבה')+'</div></div>'+
   '<div class="qty"><button onclick="addToCart(\''+code+'\',-1);render()">−</button><b>'+S.cart[code]+'</b><button onclick="addToCart(\''+code+'\',1);render()">+</button></div></div>';}).join('')+
  '<div class="row" style="margin-top:12px"><button class="btn ghost" onclick="shareCart()">שתף בוואטסאפ</button>'+
  '<button class="btn ghost" onclick="if(confirm(\'לרוקן את הסל?\')){S.cart={};save();pushBgConfig();render();}">רוקן סל</button></div></div>'+
  '<div class="card"><h2>איפה הסל הכי זול בסביבה?</h2><table class="cmp"><tr><th>חנות</th><th>סה״כ</th><th>חיסכון ממבצעים</th></tr>'+
  bt.perStore.map((r,i)=>'<tr'+(i===0?' class="best"':'')+'><td>'+esc(chainById(r.chainId).name)+' '+esc(r.storeName)+(r.distKm!=null?' <span class="note">'+fmtDist(r.distKm)+'</span>':'')+(i===0?'<span class="tag green">הכי זול</span>':'')+
   (r.missing.length?'<br><span class="note">חסרים '+r.missing.length+' מוצרים</span>':'')+'</td><td>'+money(r.total)+'</td><td>'+money(r.saving)+'</td></tr>').join('')+
  '</table>'+
  '<h3>פיצול חכם בין חנויות: '+money(bt.splitTotal)+
  (best&&bt.splitTotal<best.total-0.01?' · חוסך '+money(best.total-bt.splitTotal)+' מול חנות אחת':'')+'</h3>'+
  (best&&bt.splitTotal<best.total-0.01?'<p class="note">הפיצול דורש '+new Set(bt.splitLines.map(l=>l.storeName)).size+' חנויות. שווה אם החיסכון גדול מהנסיעה הנוספת.</p>':'')+
  (best&&bt.splitTotal<best.total-0.01?'<p class="note">חוסך עוד '+money(best.total-bt.splitTotal)+' אם מפצלים:</p>'+
   bt.splitLines.map(l=>'<div class="item"><div class="grow"><div class="item-name">'+esc((productOffers(l.code)[0]||{item:{name:l.code}}).item.name)+' × '+l.qty+'</div>'+
   '<div class="item-sub">'+esc(chainById(l.chainId).name)+' '+esc(l.storeName)+(l.promo?' · 🏷️ '+esc(l.promo.desc):'')+'</div></div><div class="price">'+money(l.total)+'</div></div>').join('')
  :'<p class="note">הסל כולו הכי זול בחנות אחת — אין צורך לפצל.</p>')+'</div>';
 ensureImages(codes);
}
function shareCart(){
 const lines=['🛒 רשימת קניות — קנייה אורגנית'];
 for(const code of Object.keys(S.cart)){const o=productOffers(code);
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
  '<p class="note">התראות נוצרות בסנכרון ובבדיקת רקע יומית על מוצרי מועדפים וסל, בכל הסופרים בסביבה. ודא שהתראות מופעלות לאפליקציה.</p></div>'+
  (S.alerts.length?S.alerts.map(a=>'<div class="card alert-item'+(a.read?' read':'')+'" onclick="openProduct(\''+a.code+'\')">'+
   '<div class="item-name">'+(a.type==='promo'?'🏷️ מבצע חדש':a.type==='drop'?'⬇️ ירידת מחיר':'🎯 הגיע למחיר יעד')+' — '+esc((S.favs[a.code]&&S.favs[a.code].name)||a.code)+'</div>'+
   '<div class="item-sub">'+esc(chainById(a.chainId).name)+' '+esc(a.storeName)+' · '+new Date(a.at).toLocaleString('he-IL')+'<br>'+
   esc(a.desc||(a.from?money(a.from)+' ← '+money(a.to):money(a.to)))+(a.end?' · עד '+esc(String(a.end).slice(0,10)):'')+'</div></div>').join('')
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
   '<div class="item-sub">'+esc(c.storeName)+(c.city?' · '+esc(c.city):'')+' · '+c.items.size.toLocaleString('he-IL')+' מוצרים · '+priceDateLabel(c.priceDate||c.syncedAt)+'</div></div>'+
   '<b>'+(c.distKm!=null?fmtDist(c.distKm):'קרוב')+'</b></div>').join('')+'</div>';
}
function chainStatusHtml(c){
 const st=S.chainStatus[c.id];
 if(c.adapter==='none')return '<span class="tag '+(c.id==='shufersalgreen'?'green':'grey')+'">'+esc(c.statusLabel||'לא מפרסמת קבצי מחירים')+'</span>';
 if(!st)return '<span class="note">טרם נבדק</span>';
 if(st.state==='ok')return '<span class="tag green">✓ '+esc(st.storeName||'')+(st.distKm!=null?' · '+fmtDist(st.distKm):'')+'</span>';
 if(st.state==='none')return '<span class="tag grey">'+esc(st.msg||'אין סניף ברדיוס')+'</span>';
 if(st.state==='working')return '<span class="note">מסנכרן…</span>';
 if(st.state==='net')return '<span class="tag grey">אין חיבור/DNS — לא שגיאת רשת</span>';
 if(st.state==='blocked')return '<span class="tag grey">⏳ שרת הרשתות סוגר חיבורים כרגע — ינוסה שוב מאוחר יותר</span>';
 return '<span class="tag">שגיאה</span> <span class="note">'+esc(st.msg||'')+'</span>';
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
/* ---------- אבחון גלוי ---------- */
function nativeVersion(){
 try{if(Bridge&&Bridge.appVersion)return Bridge.appVersion();}catch(e){}
 return APP_VERSION+' ('+APP_VERSION_CODE+')';
}
function diagTime(at){return at?new Date(at).toLocaleString('he-IL'):'—';}
function diagRows(){
 const stores=Object.values(catalogs);
 const kept=stores.reduce((a,c)=>a+c.items.size,0);
 const total=stores.reduce((a,c)=>a+(c.totalItems||c.items.size),0);
 const nz=DIAG.nizat,ls=DIAG.lastSearch,le=DIAG.lastError,sc=DIAG.scan;
 const upd=updateDiag();
 return [
  ['גרסה במכשיר',nativeVersion()+(nativeVersion().startsWith(APP_VERSION)?' ✓':' ⚠️ קוד '+APP_VERSION)],
  ['קטלוג טבע מובנה',catalogMap().size.toLocaleString('he-IL')+' מוצרים'+(catalogMap().size?' ✓':' ⚠️ ריק!')],
  ['אינדקס חיפוש',(_searchIndex?_searchIndex.length.toLocaleString('he-IL'):'טרם נבנה')],
  ['סניפי גרין מסונכרנים',stores.length+' · '+kept.toLocaleString('he-IL')+' מוצרי טבע בזיכרון (מתוך '+total.toLocaleString('he-IL')+' בקבצים)'],
  ['אינדקס כל הארץ',nationIndex.size.toLocaleString('he-IL')+' מוצרים'+(nationSyncing?' · מסנכרן '+nationDone+'/'+nationTotal:'')],
  ['גשר נייטיב',Bridge?('✓ ניצת '+(Bridge.feedNizat?'✓':'✗')+' · סורק '+(Bridge.startBarcodeScan?'✓':'✗')):'✗ לא באפליקציה'],
  ['ניצת הדובדבן — בדיקה אחרונה',nz?(nz.ok?'✓ '+nz.count+' תוצאות ל״'+nz.q+'״':'✗ '+nz.error)+' · '+diagTime(nz.at)+' · '+nz.ms+'ms':'טרם נבדקה'],
  ['חיפוש אחרון',ls?'״'+ls.q+'״ ← '+ls.count+' תוצאות · '+ls.ms+'ms · '+diagTime(ls.at):'—'],
  ['סריקה אחרונה',sc?(sc.error?'✗ '+sc.error:sc.code+(sc.resolved!==sc.code?' ← '+sc.resolved:'')+(sc.found?' ✓ נמצא':' — לא בקטלוג'))+' · '+diagTime(sc.at):'—'],
  ['בדיקת עדכון אחרונה',upd?upd.result+(upd.vc?' · vc'+upd.vc:'')+(upd.err?' · '+upd.err:'')+' · '+diagTime(upd.at):'—'],
  ['שגיאה אחרונה',le?'⚠️ '+le.where+': '+le.msg+' · '+diagTime(le.at):'אין ✓'],
 ];
}
function diagCardHtml(){
 return '<div class="card"><h2>🩺 אבחון</h2>'+
  diagRows().map(r=>'<div class="item"><div class="grow"><div class="item-sub">'+esc(r[0])+'</div>'+
   '<div class="item-name" style="font-size:15px">'+esc(r[1])+'</div></div></div>').join('')+
  Object.values(catalogs).map(c=>'<div class="item"><div class="grow"><div class="item-name" style="font-size:14px">'+
   esc(chainById(c.chainId).name)+' · '+esc(c.storeName)+(c.city?' · '+esc(c.city):'')+'</div>'+
   '<div class="item-sub">'+c.items.size.toLocaleString('he-IL')+' מוצרי טבע · '+priceDateLabel(c.priceDate||c.syncedAt)+
   (c.distKm!=null?' · '+fmtDist(c.distKm):'')+'</div></div></div>').join('')+
  '<div class="row" style="margin-top:12px"><button class="btn small" onclick="showDiagnostics()">שלח אבחון למפתח</button>'+
  '<button class="btn small ghost" onclick="render()">⟳ רענן אבחון</button></div>'+
  '<p class="note">אם משהו לא עובד — צלם את המסך הזה ושלח.</p></div>';
}
function renderSettings(){
 const el=$('#scr-settings');
 const ok=CHAINS.filter(c=>{const st=S.chainStatus[c.id];return st&&st.state==='ok';});
 const failed=CHAINS.filter(c=>{const st=S.chainStatus[c.id];return st&&(st.state==='error'||st.state==='net'||st.state==='blocked')&&!S.excludedChains[c.id];});
 const rest=CHAINS.filter(c=>!ok.includes(c)&&!failed.includes(c));
 el.innerHTML=diagCardHtml()+locationBar()+nearbyStoresCard()+
  '<div class="card"><h2>חנויות טבע ('+ok.length+' עם מחירים אוטומטיים)</h2>'+
  '<p class="note">מחיר אוטומטי: שופרסל גרין. שאר החנויות בלשונית 🌿 טבע. אין סופרים רגילים באפליקציה.</p>'+
  (ok.length?ok.map(chainRow).join(''):'<p class="note">עוד לא סונכרן שופרסל גרין בסביבה — לחץ ״סנכרן שופרסל גרין בסביבה״.</p>')+
  '<div class="row" style="margin-top:12px"><button class="btn" onclick="discoverAndSync(true)">⟳ סנכרן שופרסל גרין בסביבה</button></div></div>'+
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
  '<p class="note" id="updateStatus">קנייה אורגנית '+APP_VERSION+'</p></div>'+
  '<div class="card"><h2>תמונות מוצרים</h2>'+
  '<p class="note">אין כיום מאגר תמונות יצרן רשמי שאפשר להשתמש בו בלי רישיון מסחרי — הרשתות אוסרות שימוש בתמונות שלהן בתקנון, ו־GS1/Brandbank הם שירותי רישיון. לכן: תמונה רשמית אם תהיה ברישיון, אחרת תמונת משתמשים מ־Open Food Facts בברקוד מדויק בלבד (מסומנת ״תמונת משתמשים״, CC BY-SA), ואם אין תמונה איכותית — איור קטגוריה נקי במקום תמונה גרועה או של מוצר אחר.</p>'+
  '<p class="note">'+(()=>{const is=imgStats();return 'במכשיר הזה עד כה: רשמי '+is.official+' · משתמשים '+is.off+' · איור '+is.icon;})()+'</p></div>';
}
function diagnosticsText(){
 const lines=['אבחון קנייה אורגנית '+APP_VERSION+' (vc'+APP_VERSION_CODE+') · '+new Date().toLocaleString('he-IL'),
  ...diagRows().map(r=>r[0]+': '+r[1]),
  'סביבה: '+(S.loc.label||S.city)+' · רדיוס '+S.radiusKm+' ק״מ · מצב: '+(S.scope==='nation'?'כל הארץ':'רדיוס')+' · כיסוי ארצי: '+coverageText()+(nationSyncing||nationTotal?' · סנכרון כל הסניפים '+nationDone+'/'+nationTotal+(S.nationPaused?' (נעצר)':''):'')+' · רק חנויות טבע + שופרסל גרין (מחלקת טבע בשופרסל)'];
 const np=lastNetProbe||(()=>{try{return JSON.parse(localStorage.getItem('tevashaveh-net')||'null');}catch(e){return null;}})();
 lines.push(np?('חיבור: '+np.type+' · בדיקת DNS '+(np.ok?'✓':'✗')+' ('+np.detail+') · '+new Date(np.at).toLocaleTimeString('he-IL'))
  :'חיבור: '+connType()+' · בדיקת DNS לא בוצעה עדיין');
 for(const c of CHAINS){
  const st=S.chainStatus[c.id];
  if(c.adapter==='none'){lines.push(c.name+': לא מפרסמת קבצי מחירים');continue;}
  if(!st){lines.push(c.name+': טרם נבדק');continue;}
  if(st.state==='ok')lines.push(c.name+': ✓ '+st.storeName+' · '+st.items+' מוצרים · '+st.files+' קבצים · '+(st.ms?Math.round(st.ms/1000)+' שנ׳':''));
  else if(st.state==='error'||st.state==='net'||st.state==='blocked')lines.push(c.name+': ✗ '+(st.msg||'שגיאה')+(st.at?' · '+new Date(st.at).toLocaleTimeString('he-IL'):''));
  else lines.push(c.name+': '+st.state);
 }
 for(const s of NATURE_STORES)lines.push('חנות טבע '+s.name+': '+s.statusLabel);
 const is=imgStats();
 lines.push('תמונות מוצרים: רשמי '+is.official+' · משתמשים OFF '+is.off+' · איור קטגוריה '+is.icon+' (אין מקור רשמי ברישיון נגיש; OFF בברקוד מדויק בלבד, CC BY-SA)');
 lines.push('מחירים ידניים שהוזנו: '+Object.values(S.manualPrices||{}).reduce((a,x)=>a+x.length,0));
 return lines.join('\n');
}
function showDiagnostics(){
 const text=diagnosticsText();
 openModal('<h2>אבחון סנכרון</h2><p class="note">בלי נתונים אישיים. שלח את הטקסט הזה למפתח כדי לראות בדיוק איזו רשת נכשלה ולמה.</p>'+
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
 const data=JSON.stringify({app:'tevashaveh',version:APP_VERSION,city:S.city,loc:S.loc,radiusKm:S.radiusKm,stores:S.stores,favs:S.favs,cart:S.cart,targets:S.targets,excludedChains:S.excludedChains,manualPrices:S.manualPrices,manualNames:S.manualNames,natureFilters:S.natureFilters},null,1);
 if(Bridge&&Bridge.saveTextFile)toast(Bridge.saveTextFile('tevashaveh-backup.json',data));
 else toast('ייצוא זמין באפליקציה');
}
$('#importInput').addEventListener('change',async e=>{
 const f=e.target.files[0];if(!f)return;
 try{const d=JSON.parse(await f.text());
  if(d.app!=='tevashaveh')throw new Error('קובץ לא מתאים');
  S.city=d.city||S.city;S.loc=d.loc||S.loc;S.radiusKm=d.radiusKm||S.radiusKm;
  S.stores=d.stores||[];S.favs=d.favs||{};S.cart=d.cart||{};S.targets=d.targets||{};
  S.excludedChains=d.excludedChains||{};S.manualPrices=d.manualPrices||{};S.manualNames=d.manualNames||{};S.natureFilters=d.natureFilters||[];S.stores=S.stores.filter(st=>ALLOWED_CHAINS.has(st.chainId));for(const st of S.stores)relabelStore(st);for(const id of Object.keys(S.excludedChains||{}))if(!ALLOWED_CHAINS.has(id))delete S.excludedChains[id];
  save();await loadCatalogs();rebuildIndex();pushBgConfig();render();toast('הגיבוי יובא ✓');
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
 try{localStorage.setItem('tevashaveh-upd',JSON.stringify({at:Date.now(),result,vc:vc||null,err:err||null}));}catch(e){}
}
function updateDiag(){try{return JSON.parse(localStorage.getItem('tevashaveh-upd')||'null');}catch(e){return null;}}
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
   setProg(0,'צריך לאשר פעם אחת התקנה מקנייה אורגנית. נפתח מסך ההגדרות — אשר שם וחזור לכאן.');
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
  const name='kniya-organit-'+(v.versionName||'update')+'.apk';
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

/* ---------- init ---------- */
applyTheme();
/* אינדקס מהקטלוג המובנה מיד — חיפוש ראשון לא מחכה לסנכרון/רשת */
try{buildSearchIndex();}catch(e){recordError('init.buildSearchIndex',e);}
render();
loadCatalogs().then(()=>{refreshDistances();invalidateIndex();try{buildSearchIndex();}catch(e){recordError('init.index2',e);}render();ingestPendingAlerts();pushBgConfig();
 discoverAndSync(false);}).catch(e=>recordError('init.loadCatalogs',e));
setTimeout(autoCheckUpdate,1500);
