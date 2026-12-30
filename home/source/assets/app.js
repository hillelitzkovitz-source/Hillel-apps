'use strict';
/* בית — מסך בית משפחתי אחד לכל האפליקציות של הלל.
   מרשם אפליקציות מרוחק: home/apps.json ב־GitHub. אפליקציה חדשה שנוספת
   למרשם מופיעה כאן אוטומטית, בלי עדכון גרסה של הבית. יש גיבוי מוטמע
   ומטמון אופליין. */
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const Bridge=window.AndroidBridge||null;
function nativeVersion(){
  try{if(Bridge&&Bridge.appVersion)return Bridge.appVersion();}catch(e){}
  return APP_VERSION+' (vc'+APP_VERSION_CODE+')';
}
let _homeLastError=null;
try{_homeLastError=JSON.parse(localStorage.getItem('bayit-lasterr')||'null');}catch(e){}
function recordHomeError(where,e){
  _homeLastError={where:where||'',msg:String((e&&e.message)||e||'שגיאה'),at:Date.now()};
  try{localStorage.setItem('bayit-lasterr',JSON.stringify(_homeLastError));}catch(x){}
}
window.addEventListener('error',ev=>recordHomeError('window',ev.message||ev.error));
window.addEventListener('unhandledrejection',ev=>recordHomeError('promise',ev.reason));
const APP_VERSION='2.5.3', APP_VERSION_CODE=22;
const GH='https://raw.githubusercontent.com/hillelitzkovitz-source/';
const VERSION_URL=GH+'Hillel-Apps/main/home/version.json';
const REGISTRY_URL=GH+'Hillel-Apps/main/home/apps.json';

/* ---------- registry (embedded fallback; remote overrides) ---------- */
const EMBEDDED_APPS=[
 {id:'otzrot',name:'הבית היהודי',pkg:'il.otzrot.app',folder:'jewish',repo:'Hillel-Apps',icon:'📖',color:'#0d5c60',moment:'boker',desc:'סידור, תורה וזמנים בבית אחד'},
 {id:'pulse',name:'תזונה חכמה',pkg:'il.nutripulse.app',folder:'nutrition',repo:'Hillel-Apps',icon:'🥗',color:'#2e7d5b',moment:'boker',desc:'תזונה, ברקודים ושעון'},
 {id:'hiyuch',name:'חיוך רחב',pkg:'il.hiyuch.app',folder:'smile',repo:'Hillel-Apps',icon:'🦷',color:'#1f8a94',moment:'boker',desc:'צחצוח נכון, טיימר וסרטונים'},
 {id:'shaveh',name:'קנייה חכמה',pkg:'il.salchacham.app',folder:'prices',repo:'Hillel-Apps',icon:'🏷️',color:'#1e7a52',moment:'super',desc:'מה הכי זול, ליד הבית ובכל הארץ'},
 {id:'hotam',name:'חותם',pkg:'il.kashrutbayit.app',folder:'kashrut',repo:'Hillel-Apps',icon:'✡️',color:'#5b4a8a',moment:'super',desc:'כשרות לפי הסטנדרטים שלך'},
 {id:'chef',name:'שף־בית',pkg:'il.taambait.app',folder:'',repo:'Taam-bait',icon:'👨‍🍳',color:'#c65b2e',moment:'super',desc:'מתכונים מהמוצרים והמכשירים שלך'},
 {id:'mas',name:'מס־חכם',pkg:'il.mashechzer.app',folder:'tax',repo:'Hillel-Apps',icon:'🧾',color:'#33415e',moment:'avoda',desc:'החזרי מס ולקוחות'},
 {id:'lashon',name:'שפה יפה',pkg:'il.lashonbayit.app',folder:'lashon',repo:'Hillel-Apps',icon:'✏️',color:'#b45a7d',moment:'ishto',desc:'טקסטים, מחוונים ותלמידים'},
 {id:'ivchun',name:'אבחון־פרו',pkg:'il.ivchunbayit.app',folder:'ivchun',repo:'Hillel-Apps',icon:'🧩',color:'#6d4a7a',moment:'ishto',desc:'אבחון דידקטי ודוחות'},
 {id:'avira',name:'אווירא צפת',pkg:'il.avira.pizza',folder:'avira',repo:'Hillel-Apps',icon:'🍕',color:'#a03d2c',moment:'erev',desc:'הפיצה בצפת, תפריט והזמנה'},
 {id:'drift',name:'מהירות שיא',pkg:'il.neondrift.app',folder:'racing',repo:'Hillel-Apps',icon:'🏎️',color:'#8a2e6d',moment:'erev',desc:'מרוץ לילה בהטיית הטלפון'},
 {id:'shamayim',name:'רוחות השמיים',pkg:'il.shamayim.app',folder:'weather',repo:'Hillel-Apps',icon:'🌦️',color:'#125ca8',moment:'boker',desc:'תחזית חכמה, השוואת מודלים ומה יקרה שעה־שעה'},
 {id:'teva',name:'קנייה אורגנית',pkg:'il.tevashaveh.app',folder:'teva',repo:'Hillel-Apps',icon:'🌿',color:'#15803d',moment:'super',desc:'אורגני בלי לשלם ביוקר: חנויות טבע ומחירים'},
 {id:'adina',name:'הסטייליסטית',pkg:'il.adina.app',folder:'fashion',repo:'Hillel-Apps',icon:'👗',color:'#b08a4f',moment:'ishto',desc:'מותגים צנועים ליעל ולילדות, סייל וחדש'},
 {id:'kinor',name:'מיתרי חנה',pkg:'il.kinor.app',folder:'violin',repo:'Hillel-Apps',icon:'🎻',color:'#4a2a72',moment:'erev',desc:'ארמון הצלילים של חנה: כל מנגינה, תווים, הופעה וניתוח עדין'},
 {id:'shnayim-mikra',name:'שניים מקרא',pkg:'il.shnayimmikra.app',folder:'shnayim-mikra',repo:'Hillel-Apps',icon:'📜',color:'#a97c2f',moment:'shabbat',desc:'שניים מקרא ואחד תרגום, טעמים ותיקון קוראים'},
 {id:'mevaker',name:'מְבַקֵּר',pkg:'il.tarshomet.app',folder:'tarshomet',repo:'Hillel-Apps',icon:'🎙️',color:'#33415e',moment:'avoda',desc:'תמלול, תרשומת ודוח ביקורת'},
 {id:'boilernode',name:'מקלחת חמה',pkg:'il.boilernode.app',folder:'boilernode',repo:'Hillel-Apps',icon:'🔥',color:'#e85d04',moment:'erev',desc:'דוד חכם בלי אינטרנט ביתי: SMS לנתב, תזמונים וטיימר'},
 {id:'transit',name:'המסלול המהיר',pkg:'il.maslul.app',folder:'transit',repo:'Hillel-Apps',icon:'🚌',color:'#0b5e63',moment:'boker',desc:'תכנון חכם, זמן אמת וניווט הליכה לתחנה'},
 {id:'nigun',name:'שיר חדש',pkg:'il.nigun.app',folder:'nigun',repo:'Hillel-Apps',icon:'🎵',color:'#7a5410',moment:'erev',desc:'מוזיקה חרדית, חדשים כל יום'},
 {id:'sysupdate',name:'עדכון מערכת',pkg:'il.sysupdate.app',folder:'sysupdate',repo:'Hillel-Apps',icon:'⬆️',color:'#33415e',moment:'boker',desc:'בדיקת עדכון מערכת רשמי'},
 {id:'lotto',name:'טור מנצח',pkg:'il.lotto.app',folder:'lotto',repo:'Hillel-Apps',icon:'🎱',color:'#5b3df0',moment:'erev',desc:'מחולל לוטו, סטטיסטיקות ובדיקת טפסים'}
];
const MOMENTS=[
 {id:'boker',title:'בוקר',icon:'🌅',cls:'m-boker',desc:'תפילה, אוכל וצחצוח'},
 {id:'super',title:'סופר ובישול',icon:'🛒',cls:'m-super',desc:'מחיר, כשרות ומתכון'},
 {id:'shabbat',title:'שבת',icon:'🕯️',cls:'m-shabbat',desc:'זמנים, הכנות ושקט',wide:true},
 {id:'avoda',title:'עבודה',icon:'💼',cls:'m-avoda',desc:'לקוחות ודדליינים'},
 {id:'ishto',title:'של אשתך',icon:'🌸',cls:'m-ishto',desc:'לשון ואבחון'},
 {id:'erev',title:'ערב',icon:'🌙',cls:'m-erev',desc:'פיצה ומרוץ'}
];
let APPS=EMBEDDED_APPS.slice();
function versionUrlOf(a){
  if(a.versionUrl)return a.versionUrl;
  const repo=a.repo||'Hillel-Apps';
  return GH+repo+'/main/'+(a.folder?a.folder+'/':'')+'version.json';
}
function mergeRegistry(remote){
  /* Remote registry wins; embedded apps missing from it are kept so an
     old/partial registry can never hide an app. New apps appear as-is. */
  if(!remote||!Array.isArray(remote.apps)||!remote.apps.length)return null;
  const seen=new Set(),out=[];
  for(const a of remote.apps){
    if(!a||!a.pkg||!a.name||seen.has(a.pkg))continue;
    seen.add(a.pkg);
    out.push(Object.assign({icon:'🏠',color:'#c96a1b',moment:'erev',desc:'',repo:'Hillel-Apps',folder:''},a));
  }
  for(const a of EMBEDDED_APPS)if(!seen.has(a.pkg))out.push(a);
  return out.length?out:null;
}
async function loadRegistry(){
  try{
    const cached=JSON.parse(localStorage.getItem('bayit.registry')||'null');
    const merged=mergeRegistry(cached);
    if(merged)APPS=merged;
  }catch(e){}
  try{
    const r=await fetch(REGISTRY_URL+'?t='+Date.now(),{cache:'no-store'});
    if(!r.ok)throw new Error(r.status);
    const data=await r.json();
    const merged=mergeRegistry(data);
    if(merged){
      const before=APPS.map(a=>a.pkg).join(',');
      APPS=merged;
      try{localStorage.setItem('bayit.registry',JSON.stringify(data))}catch(e){}
      if(before!==APPS.map(a=>a.pkg).join(',')&&screen==='home')render();
      if(screen==='updates')render();
    }
  }catch(e){/* offline: embedded/cached registry keeps working */}
}

/* ---------- state ---------- */
const CITIES=[
 {name:'פתח תקווה – גבעת שמואל',lat:32.091,lon:34.863,candle:20},
 {name:'ירושלים',lat:31.778,lon:35.235,candle:40},
 {name:'תל אביב',lat:32.085,lon:34.782,candle:18},
 {name:'חיפה',lat:32.794,lon:34.990,candle:30},
 {name:'באר שבע',lat:31.252,lon:34.791,candle:20},
 {name:'צפת',lat:32.965,lon:35.496,candle:20},
 {name:'בני ברק',lat:32.085,lon:34.834,candle:20},
 {name:'נתניה',lat:32.322,lon:34.853,candle:20},
 {name:'אשדוד',lat:31.804,lon:34.656,candle:20},
 {name:'אילת',lat:29.558,lon:34.948,candle:20}
];
let S={name:'הלל',city:0,candleMin:null,theme:'auto',
  shopping:[],tasks:[],reminders:[],note:'',lastUpdateCheck:0,parshaCache:null,
  scanHistory:[],scanFavs:{},customProducts:{},standards:null,priceLoc:null};
try{Object.assign(S,JSON.parse(localStorage.getItem('bayit.v1')||'{}'))}catch(e){}
const save=()=>{try{localStorage.setItem('bayit.v1',JSON.stringify(S))}catch(e){}};
const city=()=>CITIES[S.city]||CITIES[0];
const candleMin=()=>S.candleMin!=null?S.candleMin:city().candle;
function toast(m){const t=$('#toast');t.textContent=m;t.classList.add('show');
  clearTimeout(t._h);t._h=setTimeout(()=>t.classList.remove('show'),2600)}
function buzz(ms){try{if(Bridge&&Bridge.vibrate)Bridge.vibrate(ms||25)}catch(e){}}

/* ---------- Hebrew date in letters + gematria ---------- */
const gematria=n=>{n=Math.floor(Math.abs(+n)||0);if(!n)return'';
  const ones=['','א','ב','ג','ד','ה','ו','ז','ח','ט'],tens=['','י','כ','ל','מ','נ','ס','ע','פ','צ'],huns=['','ק','ר','ש','ת'];
  let s='';while(n>=400){s+='ת';n-=400}
  s+=huns[Math.floor(n/100)];const rem=n%100;
  if(rem===15)s+='טו';else if(rem===16)s+='טז';
  else s+=tens[Math.floor(rem/10)]+ones[rem%10];
  return s.length>1?s.slice(0,-1)+'״'+s.slice(-1):s+'׳'};
function hebrewDate(date){
  try{
    const parts=new Intl.DateTimeFormat('en-u-ca-hebrew',{day:'numeric',month:'long',year:'numeric'}).formatToParts(date);
    const get=t=>(parts.find(x=>x.type===t)||{}).value||'';
    const monthHe=new Intl.DateTimeFormat('he-u-ca-hebrew',{month:'long'}).format(date);
    const day=parseInt(get('day'),10),year=parseInt(get('year'),10);
    return gematria(day)+' ב'+monthHe+' '+gematria(year%1000);
  }catch(e){return''}
}
const DOW=['יום ראשון','יום שני','יום שלישי','יום רביעי','יום חמישי','יום שישי','שבת'];

/* ---------- zmanim (NOAA approximation, offline) ---------- */
const rad=d=>d*Math.PI/180, deg=r=>r*180/Math.PI;
function tzOffsetMs(date,tz){
  const s=new Date(date.toLocaleString('en-US',{timeZone:tz}));
  return s.getTime()-new Date(date.toLocaleString('en-US',{timeZone:'UTC'})).getTime();
}
function sunTime(date,lat,lon,zenith,isSunrise){
  const tz='Asia/Jerusalem';
  const start=Date.UTC(date.getFullYear(),0,0);
  const doy=Math.floor((Date.UTC(date.getFullYear(),date.getMonth(),date.getDate())-start)/864e5);
  const lngHour=lon/15, t=doy+((isSunrise?6:18)-lngHour)/24;
  const M=(0.9856*t)-3.289;
  let L=M+1.916*Math.sin(rad(M))+0.020*Math.sin(rad(2*M))+282.634; L=((L%360)+360)%360;
  let RA=deg(Math.atan(0.91764*Math.tan(rad(L)))); RA=((RA%360)+360)%360;
  RA+=(Math.floor(L/90)*90-Math.floor(RA/90)*90); RA/=15;
  const sinDec=0.39782*Math.sin(rad(L)), cosDec=Math.cos(Math.asin(sinDec));
  const cosH=(Math.cos(rad(zenith))-(sinDec*Math.sin(rad(lat))))/(cosDec*Math.cos(rad(lat)));
  if(cosH>1||cosH<-1)return null;
  let H=isSunrise?360-deg(Math.acos(cosH)):deg(Math.acos(cosH)); H/=15;
  const T=H+RA-(0.06571*t)-6.622; let UT=T-lngHour;
  const expected=(isSunrise?6:18)-tzOffsetMs(date,tz)/3600e3;
  while(UT<expected-12)UT+=24;
  while(UT>expected+12)UT-=24;
  return new Date(Date.UTC(date.getFullYear(),date.getMonth(),date.getDate())+UT*3600e3);
}
function zmanim(date){
  const c=city();
  const sunrise=sunTime(date,c.lat,c.lon,90.833,true);
  const sunset=sunTime(date,c.lat,c.lon,90.833,false);
  if(!sunrise||!sunset)return null;
  const alot=sunTime(date,c.lat,c.lon,106.1,true);
  const tzeit=sunTime(date,c.lat,c.lon,98.5,false);
  const sha=(sunset-sunrise)/12;
  const at=h=>new Date(sunrise.getTime()+h*sha);
  const rows=[
    {name:'עלות השחר',time:alot},
    {name:'הנץ החמה',time:sunrise},
    {name:'סוף זמן ק״ש',time:at(3)},
    {name:'חצות היום',time:at(6)},
    {name:'מנחה גדולה',time:at(6.5)},
    {name:'פלג המנחה',time:at(10.75)}
  ];
  if(date.getDay()===5)rows.push({name:'הדלקת נרות',time:new Date(sunset.getTime()-candleMin()*60000),hot:true});
  rows.push({name:'שקיעה',time:sunset});
  rows.push({name:date.getDay()===6?'צאת שבת · הבדלה':'צאת הכוכבים',time:tzeit,hot:date.getDay()===6});
  return rows.filter(r=>r.time);
}
const fmtT=d=>d?d.toLocaleTimeString('he-IL',{hour:'2-digit',minute:'2-digit',hour12:false,timeZone:'Asia/Jerusalem'}):'—';
function nextZman(now){
  const today=zmanim(now)||[];
  for(const z of today)if(z.time>now)return z;
  const tom=new Date(now.getTime()+864e5);
  const tz=zmanim(tom)||[];
  return tz.length?Object.assign({},tz[0],{tomorrow:true}):null;
}
function prayerNow(now){
  const z=zmanim(now);if(!z)return'שחרית';
  const get=n=>(z.find(x=>x.name.includes(n))||{}).time;
  const sunrise=get('הנץ'),chatzot=get('חצות'),shkia=get('שקיעה'),tzeit=get('צאת');
  const dow=now.getDay();
  if(dow===6){ /* Shabbat */
    if(tzeit&&now>=tzeit)return'ערבית של מוצאי שבת';
    if(shkia&&now>=new Date(shkia.getTime()-70*60000))return'מנחה של שבת';
    if(chatzot&&now>=chatzot)return'מוסף / מנחה של שבת';
    return'שחרית של שבת';
  }
  if(dow===5&&shkia&&now>=new Date(shkia.getTime()-candleMin()*60000))return'קבלת שבת';
  if(tzeit&&now>=tzeit)return'ערבית';
  if(shkia&&now>=new Date(shkia.getTime()-25*60000))return'מנחה / ערבית';
  if(chatzot&&now>=chatzot)return'מנחה';
  if(sunrise&&now<new Date(sunrise.getTime()-3600e3))return'שחרית (מעלות השחר)';
  return'שחרית';
}
function shabbatCountdown(now){
  /* Next candle-lighting (Friday) or havdalah (Saturday night). */
  const dow=now.getDay();
  if(dow===6){
    const z=zmanim(now)||[];
    const tzeit=(z.find(x=>x.name.includes('צאת'))||{}).time;
    if(tzeit&&now<tzeit)return{label:'הבדלה בעוד',at:tzeit,shabbat:true};
  }
  let add=(5-dow+7)%7;
  let fri=new Date(now.getFullYear(),now.getMonth(),now.getDate()+add);
  let z=zmanim(fri)||[];
  let candle=(z.find(x=>x.name==='הדלקת נרות')||{}).time;
  if(!candle||candle<=now){
    fri=new Date(now.getFullYear(),now.getMonth(),now.getDate()+add+7);
    z=zmanim(fri)||[];
    candle=(z.find(x=>x.name==='הדלקת נרות')||{}).time;
  }
  return candle?{label:'הדלקת נרות בעוד',at:candle,shabbat:false}:null;
}
function humanDelta(ms){
  if(ms<0)ms=0;
  const m=Math.floor(ms/60000),h=Math.floor(m/60),d=Math.floor(h/24);
  if(d>0)return d+' ימים ו־'+(h%24)+' שעות';
  if(h>0)return h+' שעות ו־'+(m%60)+' דקות';
  if(m>0)return m+' דקות';
  return 'עכשיו';
}

/* ---------- parsha (Sefaria + cache; zmanim stay offline) ---------- */
async function loadParsha(){
  const now=new Date();
  const key=now.getFullYear()+'-'+(now.getMonth()+1)+'-'+now.getDate();
  if(S.parshaCache&&S.parshaCache.key===key)return;
  try{
    const r=await fetch('https://www.sefaria.org/api/calendars?year='+now.getFullYear()+
      '&month='+(now.getMonth()+1)+'&day='+now.getDate());
    if(!r.ok)throw new Error(r.status);
    const d=await r.json();
    const items=d.calendar_items||[];
    const par=items.find(x=>x.title&&x.title.en==='Parashat Hashavua');
    const daf=items.find(x=>x.title&&x.title.en==='Daf Yomi');
    S.parshaCache={key,parsha:par&&par.displayValue?par.displayValue.he:'',
      daf:daf&&daf.displayValue?daf.displayValue.he:''};
    save();
    if(screen==='home')render();
  }catch(e){/* keep cached parsha */}
}

/* ---------- launching apps ---------- */
function appById(id){return APPS.find(a=>a.id===id)}
function installedVc(a){
  try{if(Bridge&&Bridge.installedVersionCode)return Number(Bridge.installedVersionCode(a.pkg))}catch(e){}
  return -2; /* unknown (browser preview) */
}
function openApp(id){
  const a=appById(id);if(!a)return;
  buzz();
  let ok=false;
  try{if(Bridge&&Bridge.launchApp)ok=Bridge.launchApp(a.pkg)}catch(e){}
  if(ok)return;
  openModal('<div style="text-align:center"><div style="font-size:52px">'+esc(a.icon)+'</div>'+
    '<h2>'+esc(a.name)+' לא מותקנת כאן</h2>'+
    '<p>אפשר להתקין אותה עכשיו מהבית, בלי קישורים. ההתקנה תיפתח כרגיל.</p>'+
    '<p class="note" id="updStatus"></p>'+'<div id="updProgWrap" style="display:none;height:8px;border-radius:99px;background:rgba(120,120,120,.25);overflow:hidden;margin:10px 0"><div id="updProgBar" style="height:100%;width:0%;background:#0b8a7a;transition:width .2s"></div></div>'+
    '<div class="row"><button class="btn" id="updDoBtn" onclick="installApp(\''+a.id+'\')">התקן את '+esc(a.name)+'</button>'+
    '<button class="btn ghost" id="updLaterBtn" onclick="closeModal()">אחר כך</button></div></div>');
}
let updBusy=false;
function updSay(msg,pct){
  const st=$('#updStatus');if(st)st.textContent=msg;
  const wrap=$('#updProgWrap'),bar=$('#updProgBar');
  if(wrap&&bar){if(pct==null){wrap.style.display='none'}else{wrap.style.display='block';bar.style.width=pct+'%'}}
}
function updSetButtons(disabled){
  const d=$('#updDoBtn'),l=$('#updLaterBtn');
  if(d)d.disabled=disabled;if(l)l.disabled=disabled;
}
function updErrorUi(msg,retryFn){
  updSay('העדכון נכשל: '+msg,null);updSetButtons(false);
  const d=$('#updDoBtn'),l=$('#updLaterBtn');
  if(d){d.textContent='נסה שוב';d.onclick=retryFn}
  if(l){l.textContent='סגור';l.onclick=closeModal}
}
function updEnsureModal(title){
  if($('#updStatus'))return;
  openModal('<div style="text-align:center"><h2>'+esc(title)+'</h2>'+
    '<p class="note" id="updStatus"></p>'+'<div id="updProgWrap" style="display:none;height:8px;border-radius:99px;background:rgba(120,120,120,.25);overflow:hidden;margin:10px 0"><div id="updProgBar" style="height:100%;width:0%;background:#0b8a7a;transition:width .2s"></div></div>'+
    '<div class="row"><button class="btn" id="updDoBtn" disabled>עדכן עכשיו</button>'+
    '<button class="btn ghost" id="updLaterBtn" onclick="closeModal()">סגור</button></div></div>');
}
async function installApp(id){
  const a=appById(id);if(!a||updBusy)return;
  updEnsureModal(a.name);
  try{
    updSay('בודק גרסה…',null);
    const r=await fetch(versionUrlOf(a)+'?t='+Date.now(),{cache:'no-store'});
    if(!r.ok)throw new Error('HTTP '+r.status);
    const v=await r.json();
    await downloadAndInstall(a,v);
  }catch(e){updErrorUi(e&&e.message?e.message:String(e),()=>installApp(id))}
}
async function downloadAndInstall(a,v){
  if(updBusy)return;updBusy=true;updSetButtons(true);
  try{
    if(Bridge&&Bridge.canInstallApks&&!Bridge.canInstallApks()){
      updSay('צריך לאשר התקנה מהבית בהגדרות, ואז לנסות שוב.',null);
      if(Bridge.openInstallSettings)Bridge.openInstallSettings();
      updSetButtons(false);return;
    }
    const parts=v.apkBase64Parts||(v.apkBase64Url?[v.apkBase64Url]:[]);
    if(!parts.length)throw new Error('אין קובץ התקנה');
    updSay('מוריד עדכון… 0%',0);
    const b64=await updDownloadB64(parts,(pct,retry)=>
      updSay('מוריד עדכון… '+pct+'%'+(retry?' (מנסה שוב)':''),pct));
    if(v.sha256){
      updSay('מאמת עדכון… 0%',0);
      await updVerifyB64(b64,v.sha256,pct=>updSay('מאמת עדכון… '+pct+'%',pct));
    }
    if(!Bridge||!Bridge.beginApk)throw new Error('התקנה זמינה רק באפליקציה');
    const name=(a.id||'app')+'-install.apk';
    updSay('מכין התקנה… 0%',0);
    await updWriteApk(Bridge,name,b64,pct=>updSay('מכין התקנה… '+pct+'%',pct));
    updSay('פותח התקנה…',100);
    const res=Bridge.installSavedApk(name);
    if(res!=='ok')throw new Error(String(res));
    closeModal();
  }finally{updBusy=false;updSetButtons(false)}
}

/* ---- update download: real byte progress, 60s no-progress timeout per
   part + one retry, yields so the UI never freezes ---- */
const updYield=()=>new Promise(r=>setTimeout(r,0));
async function updFetchPart(url,onProg){
  let lastErr=null;
  for(let attempt=0;attempt<2;attempt++){
    const ctrl=new AbortController();let timer=null;
    const arm=()=>{clearTimeout(timer);timer=setTimeout(()=>ctrl.abort(),60000)};
    try{
      arm();
      const r=await fetch(url+(url.includes('?')?'&':'?')+'t='+Date.now(),{cache:'no-store',signal:ctrl.signal});
      if(!r.ok)throw new Error('הורדה נכשלה (HTTP '+r.status+')');
      const total=Number(r.headers.get('content-length'))||0;
      if(!r.body||!r.body.getReader){const t=await r.text();clearTimeout(timer);onProg(t.length,total||t.length,false);return t}
      const reader=r.body.getReader(),dec=new TextDecoder();let got=0,out='';
      for(;;){const res=await reader.read();if(res.done)break;arm();got+=res.value.byteLength;
        out+=dec.decode(res.value,{stream:true});onProg(got,total,false);await updYield()}
      out+=dec.decode();clearTimeout(timer);onProg(got,total||got,false);return out;
    }catch(e){clearTimeout(timer);
      lastErr=(e&&e.name==='AbortError')?new Error('ההורדה נתקעה — אין התקדמות כבר דקה'):e;
      if(attempt===0){onProg(0,0,true);await updYield()}}
  }
  throw lastErr||new Error('הורדת העדכון נכשלה');
}
async function updDownloadB64(urls,onPct){
  let sizes=null;
  try{const hs=await Promise.all(urls.map(async u=>{const c=new AbortController();
      const t=setTimeout(()=>c.abort(),15000);
      try{const r=await fetch(u,{method:'HEAD',cache:'no-store',signal:c.signal});
        return Number(r.headers.get('content-length'))||0}finally{clearTimeout(t)}}));
    if(hs.every(s=>s>0))sizes=hs}catch(e){}
  const grand=sizes?sizes.reduce((a,b)=>a+b,0):0;
  let doneBytes=0,txt='';
  for(let i=0;i<urls.length;i++){
    const part=await updFetchPart(urls[i],(got,total,retry)=>{
      let pct;
      if(grand)pct=Math.min(100,Math.round((doneBytes+got)/grand*100));
      else if(total)pct=Math.round((i+Math.min(1,got/total))/urls.length*100);
      else pct=Math.round(i/urls.length*100);
      onPct(pct,retry);
    });
    txt+=part;doneBytes+=sizes?sizes[i]:part.length;
    onPct(grand?Math.min(100,Math.round(doneBytes/grand*100)):Math.round((i+1)/urls.length*100),false);
    await updYield();
  }
  return txt.replace(/\s/g,'');
}
async function updVerifyB64(clean,expectedSha,onPct){
  const pad=clean.endsWith('==')?2:clean.endsWith('=')?1:0;
  const bytes=new Uint8Array(Math.max(0,Math.floor(clean.length*3/4)-pad));let off=0;
  for(let i=0;i<clean.length;i+=199996){
    const bin=atob(clean.slice(i,i+199996));
    for(let j=0;j<bin.length;j++)bytes[off++]=bin.charCodeAt(j);
    onPct(Math.round(Math.min(1,(i+199996)/clean.length)*90));await updYield();
  }
  onPct(95);
  const h=await crypto.subtle.digest('SHA-256',bytes.buffer);
  const hex=[...new Uint8Array(h)].map(x=>x.toString(16).padStart(2,'0')).join('');
  onPct(100);
  if(expectedSha&&hex.toLowerCase()!==String(expectedSha).toLowerCase())
    throw new Error('אימות העדכון נכשל — הקובץ פגום');
  return hex;
}
async function updWriteApk(bridge,name,clean,onPct){
  if(bridge.beginApk(name)!=='ok')throw new Error('שמירת העדכון נכשלה');
  for(let i=0;i<clean.length;i+=199996){
    if(bridge.appendApkChunk(name,clean.slice(i,i+199996))!=='ok')throw new Error('שמירת העדכון נכשלה');
    onPct(Math.min(100,Math.round((i+199996)/clean.length*100)));await updYield();
  }
}


/* ---------- modal / navigation ---------- */
let screen='home', modalOpen=false;
function openModal(html){$('#modalCard').innerHTML=html;$('#modal').classList.remove('hidden');modalOpen=true}
function closeModal(){$('#modal').classList.add('hidden');modalOpen=false}
$('#modal').addEventListener('click',e=>{if(e.target.id==='modal')closeModal()});
window.appBack=function(){
  if(modalOpen){closeModal();return true}
  if(screen!=='home'){go('home');return true}
  return false;
};
function go(s){screen=s;buzz(15);render();window.scrollTo(0,0)}
const TABS=[
 {id:'home',icon:'🏠',label:'בית'},
 {id:'scan',icon:'📷',label:'סריקה'},
 {id:'shopping',icon:'🛒',label:'קניות'},
 {id:'tasks',icon:'✅',label:'משימות'},
 {id:'updates',icon:'⬆️',label:'עדכונים'},
 {id:'settings',icon:'⚙️',label:'הגדרות'}
];
function renderTabs(){
  $('#tabbar').innerHTML=TABS.map(t=>
    '<button class="'+(screen===t.id?'on':'')+'" onclick="go(\''+t.id+'\')">'+
    '<span class="ic">'+t.icon+'</span>'+t.label+'</button>').join('');
}

/* ---------- home ---------- */
function greeting(now){
  const h=now.getHours(),dow=now.getDay();
  if(dow===6)return'שבת שלום';
  if(dow===5&&h>=12)return'ערב שבת שלום';
  if(h<5)return'לילה טוב';
  if(h<12)return'בוקר טוב';
  if(h<17)return'צהריים טובים';
  if(h<21)return'ערב טוב';
  return'לילה טוב';
}
function houseSVG(){
  return '<svg class="house" viewBox="0 0 200 170" aria-hidden="true">'+
  '<polygon points="100,12 188,84 168,84 100,30 32,84 12,84" fill="#7a342c"/>'+
  '<rect x="38" y="82" width="124" height="88" rx="8" fill="#fff4de"/>'+
  '<rect x="56" y="100" width="30" height="38" rx="5" fill="#ffcd60"/>'+
  '<rect x="114" y="100" width="30" height="38" rx="5" fill="#ffcd60"/>'+
  '<path d="M71 100v38M56 119h30M129 100v38M114 119h30" stroke="#a85a28" stroke-width="4"/>'+
  '<rect x="88" y="122" width="24" height="48" rx="10" fill="#7a3e26"/>'+
  '<circle cx="100" cy="136" r="6" fill="#ffcd60"/></svg>';
}
function starsHTML(){
  let s='';
  const pts=[[8,14],[22,8],[38,18],[55,10],[70,20],[86,12],[15,30],[45,32],[78,34],[92,26],[30,44],[64,42]];
  for(const p of pts)s+='<span style="position:absolute;right:'+p[0]+'%;top:'+p[1]+'%;width:3px;height:3px;border-radius:50%;background:#ffe9c9;opacity:.8"></span>';
  return '<div class="stars">'+s+'</div>';
}
function momentApps(id){return APPS.filter(a=>a.moment===id)}
function viewHome(){
  const now=new Date();
  const z=zmanim(now)||[];
  const nz=nextZman(now);
  const sc=shabbatCountdown(now);
  const par=S.parshaCache||{};
  const openTasks=S.tasks.filter(t=>!t.done).length;
  const openShop=S.shopping.filter(t=>!t.done).length;
  const todayStr=now.toDateString();
  const todayRem=S.reminders.filter(r=>!r.done&&new Date(r.at).toDateString()===todayStr).length;
  let h='<div class="brandRow"><span class="brandMark"><svg viewBox="0 0 512 512" aria-hidden="true"><path d="M96 238 256 112 416 238" fill="none" stroke="#fff6e6" stroke-width="38" stroke-linecap="round" stroke-linejoin="round"/><path d="M169 408V308a87 87 0 0 1 174 0v100" fill="none" stroke="#fff6e6" stroke-width="30"/><path d="M211 408V307a45 45 0 0 1 90 0v101Z" fill="#f2b544"/><path d="M128 424h256" stroke="#fff6e6" stroke-width="28" stroke-linecap="round"/></svg></span><span class="brandTx"><b>בית</b><small>כל הבית במקום אחד</small></span></div>'+
    '<section class="hero">'+
    '<div class="greet">'+greeting(now)+', '+esc(S.name)+'</div>'+
    '<div class="sub"><b>'+DOW[now.getDay()]+' · '+esc(hebrewDate(now))+'</b><br>'+
    now.toLocaleDateString('he-IL',{day:'numeric',month:'long',year:'numeric'})+
    ' · '+esc(city().name)+'</div>'+
    '<div class="chips">'+
    (par.parsha?'<span class="chip">פרשת <b>'+esc(par.parsha)+'</b></span>':'')+
    (par.daf?'<span class="chip">דף יומי <b>'+esc(par.daf)+'</b></span>':'')+
    '<span class="chip">עכשיו: <b>'+esc(prayerNow(now))+'</b></span>'+
    (sc?'<span class="chip">🕯️ '+esc(sc.label)+' <b>'+esc(humanDelta(sc.at-now))+'</b> ('+fmtT(sc.at)+')</span>':'')+
    '</div>'+
    (nz?'<div class="nextz"><div class="t">'+fmtT(nz.time)+'</div><div class="l">'+
      (nz.tomorrow?'מחר · ':'')+'הזמן הבא: <b>'+esc(nz.name)+'</b><br>בעוד '+esc(humanDelta(nz.time-now))+'</div></div>':'')+
    '</section>';

  h+='<button class="scanHero" onclick="go(\'scan\')"><span class="scanHeroIc">📷</span>'+
    '<span class="grow"><span class="scanHeroT">סריקת מוצר</span>'+
    '<span class="scanHeroD">כשרות · מחיר · תזונה — בסריקה אחת</span></span>'+
    '<span class="chev" style="color:#fff">‹</span></button>';
  h+='<div class="secTitle"><h2>רגעי היום</h2><span>הכול קרוב</span></div><div class="moments">';
  for(const m of MOMENTS){
    const apps=momentApps(m.id);
    const names=m.id==='shabbat'?'זמנים · קניות · הכנות':apps.map(a=>a.name).join(' · ');
    h+='<button class="moment '+m.cls+(m.wide?' wide':'')+'" onclick="openMoment(\''+m.id+'\')">'+
      '<span class="ic">'+m.icon+'</span><span><span class="tt">'+m.title+'</span>'+
      '<span class="ds" style="display:block">'+esc(m.desc)+'</span>'+
      '</span></button>';
  }
  h+='</div>';

  h+='<div class="secTitle"><h2>זמני היום</h2><span>'+esc(city().name)+'</span></div><div class="card"><div class="zgrid">';
  for(const r of z){
    const cls=r.time<=now?'past':(nz&&r.name===nz.name&&!nz.tomorrow?'now':'');
    h+='<div class="zcell '+cls+'"><div class="zn">'+esc(r.name)+'</div><div class="zt">'+fmtT(r.time)+'</div></div>';
  }
  h+='</div><p class="note" style="margin:12px 2px 0">הדלקת נרות '+candleMin()+' דק׳ לפני שקיעה.</p></div>';

  h+='<div class="secTitle"><h2>בבית היום</h2></div><div class="card">'+
    '<button class="appRow" onclick="go(\'tasks\')"><span class="badge" style="background:#4d7c4f">✅</span>'+
    '<span class="grow"><span class="an">משימות</span><span class="ad" style="display:block">'+
    (openTasks?openTasks+' פתוחות':'אין משימות פתוחות, כל הכבוד')+'</span></span><span class="chev">‹</span></button>'+
    '<button class="appRow" onclick="go(\'shopping\')"><span class="badge" style="background:#256b4c">🛒</span>'+
    '<span class="grow"><span class="an">רשימת קניות</span><span class="ad" style="display:block">'+
    (openShop?openShop+' פריטים לקנות':'הרשימה ריקה')+'</span></span><span class="chev">‹</span></button>'+
    '<button class="appRow" onclick="go(\'tasks\')"><span class="badge" style="background:#c96a1b">⏰</span>'+
    '<span class="grow"><span class="an">תזכורות</span><span class="ad" style="display:block">'+
    (todayRem?todayRem+' להיום':'אין תזכורות להיום')+'</span></span><span class="chev">‹</span></button>'+
    '<button class="appRow" onclick="go(\'note\')"><span class="badge" style="background:#b45a7d">📌</span>'+
    '<span class="grow"><span class="an">פתק משפחתי</span><span class="ad" style="display:block">'+
    esc(S.note?S.note.slice(0,60)+(S.note.length>60?'…':''):'פתק על המקרר, בגרסה דיגיטלית')+'</span></span><span class="chev">‹</span></button>'+
    '</div>';
  return h;
}
function openMoment(id){
  buzz();
  if(id==='shabbat'){go('shabbat');return}
  const m=MOMENTS.find(x=>x.id===id);
  const apps=momentApps(id);
  let h='<h2>'+m.icon+' '+m.title+'</h2><p class="note">'+esc(m.desc)+'</p><div style="margin-top:8px">';
  for(const a of apps)h+=appRowHTML(a);
  if(id==='super')h+='<button class="appRow" onclick="closeModal();go(\'shopping\')"><span class="badge" style="background:#256b4c">🛒</span><span class="grow"><span class="an">רשימת הקניות של הבית</span><span class="ad" style="display:block">מה שצריך לקנות, כאן בבית</span></span><span class="chev">‹</span></button>';
  if(id==='avoda')h+='<button class="appRow" onclick="closeModal();go(\'tasks\')"><span class="badge" style="background:#33415e">✅</span><span class="grow"><span class="an">משימות ותזכורות</span><span class="ad" style="display:block">היום שלך, מסודר</span></span><span class="chev">‹</span></button>';
  h+='</div><div class="row"><button class="btn ghost" onclick="closeModal()">סגור</button></div>';
  openModal(h);
}
function appRowHTML(a,statusHTML){
  const vc=installedVc(a);
  const st=statusHTML!=null?statusHTML:
    (vc===-2?'':vc<0?'<span class="pill miss">לא מותקנת</span>':'<span class="pill ok">מותקנת</span>');
  return '<button class="appRow" onclick="openApp(\''+a.id+'\')">'+
    '<span class="badge" style="background:'+esc(a.color||'#c96a1b')+'">'+esc(a.icon||'🏠')+'</span>'+
    '<span class="grow"><span class="an">'+esc(a.name)+'</span>'+
    '<span class="ad" style="display:block">'+esc(a.desc||'')+'</span></span>'+st+
    '<span class="chev">‹</span></button>';
}

/* ---------- shabbat ---------- */
function viewShabbat(){
  const now=new Date();
  const sc=shabbatCountdown(now);
  const dow=now.getDay();
  const fri=new Date(now.getFullYear(),now.getMonth(),now.getDate()+((5-dow+7)%7));
  const sat=new Date(fri.getTime()+864e5);
  const zf=zmanim(fri)||[], zs=zmanim(sat)||[];
  const candle=(zf.find(x=>x.name==='הדלקת נרות')||{}).time;
  const hav=(zs.find(x=>x.name.includes('צאת'))||{}).time;
  const par=S.parshaCache||{};
  let h='<div class="shabbatWrap"><div class="candles">🕯️🕯️</div>'+
    '<h1>'+(dow===6?'שבת שלום':'לקראת שבת')+'</h1>'+
    '<div class="sd">'+esc(hebrewDate(now))+(par.parsha?' · פרשת '+esc(par.parsha):'')+'<br>'+esc(city().name)+'</div>';
  if(sc)h+='<div class="bigTime">'+fmtT(sc.at)+'</div><div class="count">'+esc(sc.label)+' '+esc(humanDelta(sc.at-now))+'</div>';
  h+='</div><div class="card"><div class="zgrid" style="grid-template-columns:1fr 1fr">'+
    '<div class="zcell"><div class="zn">הדלקת נרות · יום שישי</div><div class="zt">'+fmtT(candle)+'</div></div>'+
    '<div class="zcell"><div class="zn">צאת שבת · הבדלה</div><div class="zt">'+fmtT(hav)+'</div></div>'+
    '</div><p class="note" style="margin:12px 2px 0">הדלקת נרות '+candleMin()+' דקות לפני שקיעה ב'+esc(city().name)+'.</p></div>';
  h+='<div class="secTitle"><h2>הכנות לשבת</h2></div><div class="card">'+
    appRowHTML(appById('otzrot')||APPS[0])+
    '<button class="appRow" onclick="go(\'shopping\')"><span class="badge" style="background:#256b4c">🛒</span><span class="grow"><span class="an">קניות לשבת</span><span class="ad" style="display:block">הרשימה של הבית</span></span><span class="chev">‹</span></button>'+
    (appById('chef')?appRowHTML(appById('chef')):'')+
    (appById('shaveh')?appRowHTML(appById('shaveh')):'')+
    '</div>';
  h+='<div class="card" style="text-align:center"><p style="margin:0 0 6px"><b>מצב שבת שקט</b></p>'+
    '<p class="note" style="margin:0 0 14px">מסך אחד שקט עם הזמנים בלבד. בלי כרטיסים, בלי רעש.</p>'+
    '<button class="btn" onclick="go(\'quiet\')">הפעל מסך שקט</button></div>';
  return h;
}
function viewQuiet(){
  const now=new Date();
  const sc=shabbatCountdown(now);
  const par=S.parshaCache||{};
  return '<div class="shabbatWrap" style="padding-top:70px"><div class="candles">🕯️</div>'+
    '<h1>שבת שלום</h1><div class="sd">'+esc(hebrewDate(now))+
    (par.parsha?'<br>פרשת '+esc(par.parsha):'')+'</div>'+
    (sc?'<div class="bigTime">'+fmtT(sc.at)+'</div><div class="count">'+
      (sc.shabbat?'צאת שבת · הבדלה':'הדלקת נרות')+'</div>':'')+
    '<p class="note" style="margin-top:44px">לחיצה על חזרה מחזירה לבית.</p></div>';
}

/* ---------- shopping / tasks / reminders / note ---------- */
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
function viewShopping(){
  const open=S.shopping.filter(x=>!x.done),done=S.shopping.filter(x=>x.done);
  let h='<div class="secTitle" style="margin-top:4px"><h2>🛒 רשימת קניות משפחתית</h2><span>'+open.length+' לקנות</span></div>'+
    '<div class="addRow"><input type="text" id="shopIn" placeholder="מה חסר בבית? למשל חלב" '+
    'onkeydown="if(event.key===\'Enter\')addShop()"><button class="btn" onclick="addShop()">הוסף</button></div><div class="card">';
  if(!S.shopping.length)h+='<div class="empty"><span class="big">🧺</span>הרשימה ריקה.<br>כתוב מה חסר, וזה יחכה כאן.</div>';
  for(const it of [...open,...done]){
    h+='<div class="item'+(it.done?' done':'')+'"><button class="box" onclick="toggleShop(\''+it.id+'\')">'+(it.done?'✓':'')+'</button>'+
      '<span class="tx">'+esc(it.text)+'</span>'+
      '<span class="qty"><button onclick="qtyShop(\''+it.id+'\',-1)">−</button><b>'+(it.qty||1)+'</b>'+
      '<button onclick="qtyShop(\''+it.id+'\',1)">+</button></span>'+
      '<button class="del" onclick="delShop(\''+it.id+'\')" aria-label="מחק">✕</button></div>';
  }
  h+='</div>';
  if(done.length)h+='<div class="row"><button class="btn ghost" onclick="clearDoneShop()">נקה שנקנו ('+done.length+')</button>'+
    '<button class="btn ghost" onclick="shareShop()">שתף בוואטסאפ</button></div>';
  else if(open.length)h+='<div class="row"><button class="btn ghost" onclick="shareShop()">שתף בוואטסאפ</button></div>';
  if(appById('shaveh'))h+='<div class="secTitle"><h2>לפני שיוצאים</h2></div><div class="card">'+appRowHTML(appById('shaveh'))+
    (appById('hotam')?appRowHTML(appById('hotam')):'')+'</div>';
  return h;
}
function addShop(){const i=$('#shopIn');const t=i.value.trim();if(!t)return;
  S.shopping.unshift({id:uid(),text:t,qty:1,done:false});save();render();
  const n=$('#shopIn');if(n)n.focus();}
function toggleShop(id){const it=S.shopping.find(x=>x.id===id);if(it){it.done=!it.done;save();buzz();render()}}
function qtyShop(id,d){const it=S.shopping.find(x=>x.id===id);if(it){it.qty=Math.max(1,(it.qty||1)+d);save();render()}}
function delShop(id){S.shopping=S.shopping.filter(x=>x.id!==id);save();render()}
function clearDoneShop(){S.shopping=S.shopping.filter(x=>!x.done);save();render();toast('נוקה ✓')}
function shareShop(){
  const lines=S.shopping.filter(x=>!x.done).map(x=>'• '+x.text+((x.qty||1)>1?' ×'+x.qty:''));
  const text='🛒 רשימת קניות מהבית:\n'+(lines.join('\n')||'הרשימה ריקה');
  if(Bridge&&Bridge.shareText)Bridge.shareText('רשימת קניות',text);
  else if(navigator.share)navigator.share({title:'רשימת קניות',text});
  else toast(text);
}
function viewTasks(){
  const now=new Date();
  const open=S.tasks.filter(x=>!x.done),done=S.tasks.filter(x=>x.done);
  let h='<div class="secTitle" style="margin-top:4px"><h2>✅ משימות היום</h2><span>'+open.length+' פתוחות</span></div>'+
    '<div class="addRow"><input type="text" id="taskIn" placeholder="מה צריך לעשות היום?" '+
    'onkeydown="if(event.key===\'Enter\')addTask()"><button class="btn" onclick="addTask()">הוסף</button></div><div class="card">';
  if(!S.tasks.length)h+='<div class="empty"><span class="big">🌤️</span>אין משימות. יום נקי.</div>';
  for(const it of [...open,...done]){
    h+='<div class="item'+(it.done?' done':'')+'"><button class="box" onclick="toggleTask(\''+it.id+'\')">'+(it.done?'✓':'')+'</button>'+
      '<span class="tx">'+esc(it.text)+'</span>'+
      '<button class="del" onclick="delTask(\''+it.id+'\')" aria-label="מחק">✕</button></div>';
  }
  h+='</div>';
  if(done.length)h+='<div class="row"><button class="btn ghost" onclick="clearDoneTasks()">נקה שהושלמו ('+done.length+')</button></div>';

  const upcoming=S.reminders.filter(r=>!r.done).sort((a,b)=>a.at-b.at);
  h+='<div class="secTitle"><h2>⏰ תזכורות אישיות</h2><span>מצלצלות במכשיר</span></div>'+
    '<div class="card"><div class="addRow" style="margin-bottom:9px"><input type="text" id="remIn" placeholder="על מה להזכיר?"></div>'+
    '<div class="addRow" style="margin-bottom:0"><input type="datetime-local" id="remAt" style="flex:1;border:1.5px solid var(--line);background:var(--card);border-radius:15px;padding:12px;min-width:0;direction:ltr;text-align:left">'+
    '<button class="btn" onclick="addReminder()">קבע</button></div>';
  if(!upcoming.length)h+='<div class="empty" style="padding:18px"><span class="big">🔔</span>אין תזכורות קרובות.</div>';
  for(const r of upcoming){
    const d=new Date(r.at),past=d<now;
    h+='<div class="item"><span style="font-size:20px">'+(past?'⌛':'⏰')+'</span>'+
      '<span class="tx">'+esc(r.text)+'<span class="note" style="display:block">'+
      d.toLocaleDateString('he-IL',{weekday:'short',day:'numeric',month:'numeric'})+' · '+fmtT(d)+
      (past?' · עברה':' · בעוד '+esc(humanDelta(d-now)))+'</span></span>'+
      '<button class="del" onclick="delReminder(\''+r.id+'\')" aria-label="מחק">✕</button></div>';
  }
  h+='</div><p class="note">התזכורות נשמרות על המכשיר בלבד ומתחדשות גם אחרי אתחול.</p>';
  return h;
}
function addTask(){const i=$('#taskIn');const t=i.value.trim();if(!t)return;
  S.tasks.unshift({id:uid(),text:t,done:false});save();render();
  const n=$('#taskIn');if(n)n.focus();}
function toggleTask(id){const it=S.tasks.find(x=>x.id===id);if(it){it.done=!it.done;save();buzz();render()}}
function delTask(id){S.tasks=S.tasks.filter(x=>x.id!==id);save();render()}
function clearDoneTasks(){S.tasks=S.tasks.filter(x=>!x.done);save();render();toast('נוקה ✓')}
function addReminder(){
  const t=$('#remIn').value.trim(),at=$('#remAt').value;
  if(!t||!at){toast('כתוב מה ומתי');return}
  const when=new Date(at).getTime();
  if(!(when>Date.now())){toast('הזמן כבר עבר, בחר זמן עתידי');return}
  const r={id:uid(),text:t,at:when,done:false};
  S.reminders.push(r);save();
  try{
    if(Bridge&&Bridge.requestNotifyPermission)Bridge.requestNotifyPermission();
    if(Bridge&&Bridge.scheduleReminder)Bridge.scheduleReminder('bayit-'+r.id,'בית 🏠',t,when);
  }catch(e){}
  buzz();render();toast('התזכורת נקבעה ⏰');
}
function delReminder(id){
  S.reminders=S.reminders.filter(x=>x.id!==id);save();
  try{if(Bridge&&Bridge.cancelReminder)Bridge.cancelReminder('bayit-'+id)}catch(e){}
  render();
}
function viewNote(){
  return '<div class="secTitle" style="margin-top:4px"><h2>📌 פתק משפחתי</h2><span>נשמר אוטומטית</span></div>'+
    '<div class="card"><textarea class="noteArea" id="noteArea" placeholder="הפתק על המקרר: מה חשוב לזכור בבית?" '+
    'oninput="S.note=this.value;save()">'+esc(S.note)+'</textarea>'+
    '<div class="row"><button class="btn ghost" onclick="shareNote()">שתף את הפתק</button></div>'+
    '<p class="note" style="margin-top:12px">הפתק נשמר על המכשיר הזה בלבד.</p></div>';
}
function shareNote(){
  if(!S.note.trim()){toast('הפתק ריק');return}
  if(Bridge&&Bridge.shareText)Bridge.shareText('פתק מהבית',S.note);
  else if(navigator.share)navigator.share({title:'פתק מהבית',text:S.note});
}

/* ---------- updates center ---------- */
let updateResults=null, updateBusy=false;
function viewUpdates(){
  let h='<div class="secTitle" style="margin-top:4px"><h2>⬆️ כל האפליקציות</h2><span>'+
    APPS.length+' אפליקציות בבית</span></div>'+
    '<div class="card"><p style="margin:0 0 6px"><b>בדיקת עדכונים מרוכזת</b></p>'+
    '<p class="note" style="margin:0 0 14px">'+
    (S.lastUpdateCheck?'בדיקה אחרונה: '+new Date(S.lastUpdateCheck).toLocaleString('he-IL',{day:'numeric',month:'numeric',hour:'2-digit',minute:'2-digit'})+'.':'')+'</p>'+
    '<button class="btn" style="width:100%" onclick="checkAllUpdates()" '+(updateBusy?'disabled':'')+'>'+
    (updateBusy?'בודק…':'בדוק את כל האפליקציות')+'</button>'+
    '<p class="note" id="updAllStatus" style="margin:10px 2px 0"></p></div><div class="card">';
  for(const a of APPS){
    const r=updateResults&&updateResults[a.id];
    let st='';
    if(r){
      if(r.state==='ok')st='<span class="pill ok">מעודכנת · '+esc(r.latestName||'')+'</span>';
      else if(r.state==='upd')st='<span class="pill upd">יש עדכון · '+esc(r.latestName||'')+'</span>';
      else if(r.state==='miss')st='<span class="pill miss">לא מותקנת</span>';
      else if(r.state==='err')st='<span class="pill miss">לא נבדקה</span>';
    }
    h+=appRowHTML(a,st||undefined);
    if(r&&(r.state==='upd'||r.state==='miss'))
      h+='<div class="row" style="margin:2px 0 12px"><button class="btn small" onclick="installApp(\''+a.id+'\')">'+
        (r.state==='upd'?'עדכן את '+esc(a.name):'התקן את '+esc(a.name))+'</button></div>';
  }
  h+='</div>';
  return h;
}
async function checkAllUpdates(){
  if(updateBusy)return;updateBusy=true;render();
  updateResults={};
  let upd=0,miss=0,ok=0,err=0;
  for(const a of APPS){
    const vc=installedVc(a);
    try{
      const r=await fetch(versionUrlOf(a)+'?t='+Date.now(),{cache:'no-store'});
      if(!r.ok)throw new Error(r.status);
      const v=await r.json();
      if(vc===-1){updateResults[a.id]={state:'miss',latestName:v.versionName};miss++}
      else if(vc>=0&&v.versionCode>vc){updateResults[a.id]={state:'upd',latestName:v.versionName};upd++}
      else{updateResults[a.id]={state:'ok',latestName:v.versionName};ok++}
    }catch(e){updateResults[a.id]={state:'err'};err++}
    if(screen==='updates')render();
  }
  S.lastUpdateCheck=Date.now();save();
  updateBusy=false;
  if(screen==='updates')render();
  toast(upd?('יש '+upd+' עדכונים ממתינים ⬆️'):miss?('הכל מעודכן, '+miss+' לא מותקנות'):'כל האפליקציות מעודכנות ✓');
}

/* ---------- settings ---------- */
function viewSettings(){
  const themeBtn=(id,label)=>'<button class="'+(S.theme===id?'on':'')+'" onclick="setTheme(\''+id+'\')">'+label+'</button>';
  return '<div class="secTitle" style="margin-top:4px"><h2>⚙️ הגדרות הבית</h2></div><div class="card">'+
    '<div class="setRow"><label>שם</label>'+
    '<input type="text" value="'+esc(S.name)+'" onchange="S.name=this.value.trim()||\'הלל\';save();toast(\'נשמר ✓\')"></div>'+
    '<div class="setRow"><label>עיר לזמנים</label>'+
    '<select onchange="S.city=+this.value;S.candleMin=null;save();render()">'+
    CITIES.map((c,i)=>'<option value="'+i+'"'+(S.city===i?' selected':'')+'>'+esc(c.name)+'</option>').join('')+
    '</select></div>'+
    '<div class="setRow"><label>הדלקת נרות<span class="hint">דקות לפני שקיעה</span></label>'+
    '<select onchange="S.candleMin=+this.value;save();render()">'+
    [18,20,30,40].map(m=>'<option value="'+m+'"'+(candleMin()===m?' selected':'')+'>'+m+' דקות</option>').join('')+
    '</select></div>'+
    '<div class="setRow"><label>מראה</label><div class="seg">'+
    themeBtn('auto','אוטומטי')+themeBtn('light','בהיר')+themeBtn('dark','כהה')+'</div></div>'+
    '</div>'+
    '<div class="secTitle"><h2>גיבוי</h2></div><div class="card">'+
    '<p class="note" style="margin-top:0">נשמר על המכשיר בלבד.</p>'+
    '<div class="row"><button class="btn ghost" onclick="exportBackup()">ייצא גיבוי</button>'+
    '<button class="btn ghost" onclick="document.getElementById(\'impFile\').click()">שחזר מגיבוי</button></div>'+
    '<input type="file" id="impFile" accept=".json,application/json" class="hidden" onchange="importBackup(this)"></div>'+
    '<div class="secTitle"><h2>על הבית</h2></div><div class="card">'+
    '<p class="note" style="margin-top:0">בית · כל הבית במקום אחד · גרסה '+APP_VERSION+'<br>'+
    '</p>'+
    '<div class="row"><button class="btn" onclick="shareApp()">שתף את האפליקציה</button>'+'<button class="btn ghost" onclick="checkUpdate(true)">בדוק עדכון לבית</button></div>'+
    '<p class="note" id="updateStatus" style="margin:10px 2px 0"></p></div>';
}
function shareApp(){if(Bridge&&Bridge.shareApk){Bridge.shareApk();return}if(Bridge&&Bridge.shareText)Bridge.shareText('בית','בית\n'+VERSION_URL);else if(navigator.share)navigator.share({title:'בית',text:'בית\n'+VERSION_URL})}
function setTheme(t){S.theme=t;save();applyTheme();render()}
function applyTheme(){
  let dark=S.theme==='dark';
  if(S.theme==='auto'){const h=new Date().getHours();dark=h>=19||h<6}
  document.body.dataset.theme=dark?'dark':'light';
}
function exportBackup(){
  const data=JSON.stringify({app:'bayit',version:1,exported:new Date().toISOString(),state:S},null,1);
  if(Bridge&&Bridge.saveTextFile){
    const r=Bridge.saveTextFile('bayit-backup.json',data);
    toast(r==='ok'?'הגיבוי נשמר בהורדות ✓':'הייצוא נכשל');
  }else{
    const a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob([data],{type:'application/json'}));
    a.download='bayit-backup.json';a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),4000);
  }
}
function importBackup(input){
  const f=input.files&&input.files[0];if(!f)return;
  const rd=new FileReader();
  rd.onload=()=>{
    try{
      const d=JSON.parse(rd.result);
      const st=d.state||d;
      if(!st||typeof st!=='object')throw new Error('bad');
      for(const k of ['name','city','candleMin','theme','shopping','tasks','reminders','note','scanHistory','scanFavs','customProducts','standards','priceLoc'])
        if(k in st)S[k]=st[k];
      save();applyTheme();rescheduleReminders();render();toast('הגיבוי שוחזר ✓');
    }catch(e){toast('הקובץ לא תקין')}
  };
  rd.readAsText(f);
}
function rescheduleReminders(){
  try{
    if(!Bridge||!Bridge.scheduleReminder)return;
    for(const r of S.reminders)if(!r.done&&r.at>Date.now())
      Bridge.scheduleReminder('bayit-'+r.id,'בית 🏠',r.text,r.at);
  }catch(e){}
}

/* ---------- self auto-update ---------- */
let pendingUpdate=null,lastCheck=0;
async function checkUpdate(manual){
  const now=Date.now();
  if(!manual&&now-lastCheck<3600e3)return;
  lastCheck=now;
  const st=$('#updateStatus');
  try{
    const r=await fetch(VERSION_URL+'?t='+now,{cache:'no-store'});
    if(!r.ok)throw new Error('HTTP '+r.status);
    const v=await r.json();
    if(v.versionCode>APP_VERSION_CODE){
      pendingUpdate=v;
      openModal('<div style="text-align:center"><div style="font-size:52px">🏠✨</div>'+
        '<h2>יש עדכון זמין</h2><p>בית '+esc(v.versionName||'')+' מוכן להתקנה.</p>'+
        (v.changelog?'<p class="note">'+esc(v.changelog)+'</p>':'')+
        '<p class="note" id="updStatus"></p>'+'<div id="updProgWrap" style="display:none;height:8px;border-radius:99px;background:rgba(120,120,120,.25);overflow:hidden;margin:10px 0"><div id="updProgBar" style="height:100%;width:0%;background:#0b8a7a;transition:width .2s"></div></div>'+
        '<div class="row"><button class="btn" id="updDoBtn" onclick="doSelfUpdate()">עדכן עכשיו</button>'+
        '<button class="btn ghost" id="updLaterBtn" onclick="closeModal()">אחר כך</button></div></div>');
    }else if(manual){if(st)st.textContent='הגרסה עדכנית ✓ ('+APP_VERSION+')';toast('הבית מעודכן ✓')}
  }catch(e){if(manual&&st)st.textContent='בדיקת העדכון נכשלה, בדוק חיבור.'}
}
async function doSelfUpdate(){
  const v=pendingUpdate;if(!v||updBusy)return;
  try{
    await downloadAndInstall({id:'bayit',name:'בית'},v);
  }catch(e){updErrorUi(e&&e.message?e.message:String(e),doSelfUpdate)}
}
window.__onAppResume=function(){applyTheme();checkUpdate(false);loadRegistry();loadParsha();
  if(screen==='home'||screen==='shabbat'||screen==='quiet')render()};


/* ---------- scan center: one scan, every answer ---------- */
let currentProduct=null, scanBusy=false, scanResults=null, pricesInit=false;
function standards(){
  const d=(window.BayitScan&&BayitScan.DEFAULT_STANDARDS)||
    {accepted:['rabanut','rabanut-mehadrin','eda','beit-yosef','ou','ok','star-k'],
     chalavYisrael:false,bishulYisrael:false,glatt:false,pesach:false};
  if(!S.standards)S.standards=JSON.parse(JSON.stringify(d));
  return S.standards;
}
function ensurePrices(){
  if(pricesInit||!window.BayitPrices)return;
  pricesInit=true;
  try{
    BayitPrices.init({onStatus:()=>{
      const el=$('#priceStatus');if(el)el.innerHTML=priceStatusHTML();
      if(currentProduct)fillOffers();
    }});
    if(S.priceLoc)BayitPrices.setLocation(S.priceLoc.lat,S.priceLoc.lon,S.priceLoc.label);
    BayitPrices.ensureSynced(false);
  }catch(e){}
}
function priceStatusHTML(){
  if(!window.BayitPrices)return 'מנוע המחירים לא נטען';
  const st=BayitPrices.status();
  const ok=st.chains.filter(c=>c.state==='ok').length;
  const bad=st.chains.filter(c=>c.state==='error');
  const idxTxt=st.indexState==='loading'
    ?' · טוען מאגר ארצי: חלק '+st.chunksLoaded+'/'+st.chunksTotal
    :st.indexState==='partial'?' · ⚠️ המאגר הארצי חלקי'
    :st.indexState==='failed'?' · ⚠️ המאגר הארצי לא נטען':'';
  let h=(st.syncing?'מסנכרן מחירים ברקע… ':'')+
    ok+' רשתות מסונכרנות · '+st.stores+' סניפים קרובים'+
    (st.universeProducts?' · מאגר ארצי: '+st.universeProducts.toLocaleString('he-IL')+' מוצרים':'')+idxTxt+
    (st.nationStores?' · 🇮🇱 '+st.nationStores+' סניפים בארץ':'')+
    (S.priceLoc?' · 📍 '+esc(S.priceLoc.label):' · פתח תקווה–גבעת שמואל');
  if(st.nationSyncing)h+='<br>מסנכרן את כל הסניפים בארץ ברקע: '+st.nationDone+'/'+st.nationTotal+
    (st.nationMsg?' · '+esc(st.nationMsg):'')+
    ' <button class="btn ghost" onclick="BayitPrices.stopNationwide()">⏸ עצור</button>';
  else if(st.nationPaused&&st.nationTotal)h+='<br>סנכרון כל הסניפים נעצר ב־'+st.nationDone+'/'+st.nationTotal+
    ' <button class="btn ghost" onclick="BayitPrices.startNationwide()">▶ המשך</button>';
  if(bad.length)h+='<br><span class="note">לא הסתנכרנו כרגע: '+
    bad.map(c=>esc(c.name)).join(', ')+' (המחירים מהשאר תקפים)</span>';
  return h;
}
function scanDiagnosticsRows(){
  const d=(window.BayitPrices&&BayitPrices.diagnostics)?BayitPrices.diagnostics():null;
  if(!d)return [['גרסה מותקנת',nativeVersion()],['מנוע מחירים','לא נטען ⚠️']];
  const idxState={idle:'טרם התחיל',
    loading:'נטען… חלק '+d.chunksLoaded+'/'+d.chunksTotal,
    ready:'מוכן ✓ ('+d.chunksTotal+'/'+d.chunksTotal+' חלקים, '+Math.round(d.indexMs/100)/10+' שנ׳)',
    partial:'חלקי ⚠️ '+d.indexError,failed:'נכשל ⚠️ '+d.indexError}[d.indexState]||d.indexState;
  const err=d.lastError||_homeLastError;
  return [
    ['גרסה מותקנת',nativeVersion()],
    ['מאגר ארצי מובנה',d.indexCount.toLocaleString('he-IL')+' מוצרים'+(d.indexBuilt?' · נבנה '+d.indexBuilt:'')],
    ['מצב טעינת מאגר',idxState],
    ['מוצרים בחיפוש כרגע',d.universe.toLocaleString('he-IL')],
    ['סניפים מסונכרנים לידך',d.stores+' סניפים · '+d.chains+' רשתות · '+d.syncedItems.toLocaleString('he-IL')+' מוצרים בסניפים'],
    ['סנכרון ארצי מהמכשיר',d.nationProducts.toLocaleString('he-IL')+' מוצרים · '+d.nationStores+' סניפים בארץ'],
    ['קטלוגים חסרים במטמון',d.missing?d.missing+' ⚠️ (יסונכרנו מחדש)':'אין ✓'],
    ['סנכרון אחרון',d.lastSync?new Date(d.lastSync).toLocaleString('he-IL'):'טרם'],
    ['שגיאה אחרונה',err?(new Date(err.at).toLocaleString('he-IL')+' · '+err.where+': '+err.msg):'אין ✓'],
  ];
}
function scanDiagnosticsHTML(){
  return '<div class="card" id="scanDiag"><div class="secTitle" style="margin:0 0 6px"><h2>🩺 אבחון מאגר</h2></div>'+
    scanDiagnosticsRows().map(r=>'<div class="appRow" style="cursor:default"><span class="grow">'+
      '<span class="ad" style="display:block">'+esc(r[0])+'</span>'+
      '<span class="an" style="font-size:15px">'+esc(r[1])+'</span></span></div>').join('')+
    '<div class="row" style="margin-top:10px">'+
    '<button class="btn" onclick="shareScanDiagnostics()">שלח אבחון למפתח</button>'+
    '<button class="btn ghost" onclick="reloadScanIndex()">טען מאגר מחדש</button>'+
    '<button class="btn ghost" onclick="ensurePrices();BayitPrices.refresh();toast(\'מסנכרן סביבה…\')">⟳ סנכרן סביבה</button></div></div>';
}
function shareScanDiagnostics(){
  const text='אבחון בית '+nativeVersion()+' · '+new Date().toLocaleString('he-IL')+'\n'+
    scanDiagnosticsRows().map(r=>r[0]+': '+r[1]).join('\n');
  try{
    if(Bridge&&Bridge.shareText){Bridge.shareText(text);return;}
    if(navigator.share){navigator.share({text});return;}
  }catch(e){}
  toast(text);
}
function reloadScanIndex(){
  ensurePrices();
  if(window.BayitPrices&&BayitPrices.reloadIndex)BayitPrices.reloadIndex();
  toast('טוען מאגר מחדש…');
  setTimeout(()=>{if(screen==='scan')render();},1500);
}
function viewScan(){
  ensurePrices();
  if(window.BayitScan)BayitScan.loadIlIndex();
  let h='<div class="secTitle" style="margin-top:4px"><h2>📷 מרכז הסריקה</h2></div>';
  h+='<div class="card scanCard">'+
    '<button class="scanBig" onclick="startScan()"><span style="font-size:44px">📷</span>'+
    '<span>סרוק ברקוד</span><small>כשרות · תזונה · מחיר · בישול</small></button>'+
    '<div class="row" style="margin-top:12px"><input id="scanQ" type="text" inputmode="search" '+
    'placeholder="או הקלד שם מוצר / ברקוד…" style="flex:1" '+
    'onkeydown="if(event.key===\'Enter\')searchProduct()">'+
    '<button class="btn" onclick="searchProduct()">חפש</button></div>'+
    '<p class="note" id="priceStatus" style="margin:12px 2px 0">'+priceStatusHTML()+'</p>'+
    '<div class="row" style="margin-top:10px">'+
    '<button class="btn ghost" onclick="useGps()">📍 מחירים לפי המיקום שלי</button>'+
    '<button class="btn ghost" onclick="openStandards()">✡️ הסטנדרטים שלי</button></div></div>';
  h+=scanDiagnosticsHTML();
  h+='<div id="scanOut">'+(scanBusy?'<div class="card" style="text-align:center">מחפש את המוצר…</div>':
    currentProduct?productCardHTML(currentProduct):
    scanResults?scanResultsHTML():'')+'</div>';
  const favs=Object.values(S.scanFavs||{});
  if(favs.length){
    h+='<div class="secTitle"><h2>⭐ מועדפים</h2></div><div class="card">'+
      favs.map(f=>histRowHTML(f)).join('')+'</div>';
  }
  if(S.scanHistory&&S.scanHistory.length){
    h+='<div class="secTitle"><h2>נסרק לאחרונה</h2></div><div class="card">'+
      S.scanHistory.slice(0,12).map(f=>histRowHTML(f)).join('')+'</div>';
  }
  return h;
}
function histRowHTML(f){
  return '<button class="appRow" onclick="lookupCode(\''+esc(f.code)+'\')">'+
    (f.image?'<img class="histImg" src="'+esc(f.image)+'" alt="">':
      '<span class="histTile">'+(window.ProductImages?ProductImages.tileHtml(f.name||'',f.brand||''):'🛒')+'</span>')+
    '<span class="grow"><span class="an">'+esc(f.name||f.code)+'</span>'+
    '<span class="ad" style="display:block">'+(f.source?esc(f.source)+' · ':'')+
    '<span dir="ltr">'+esc(f.code)+'</span></span></span>'+
    '<span class="chev">‹</span></button>';
}
let scanShown=40,scanTotal=0,scanQuery='';
function scanResultsHTML(){
  if(!scanResults.length)return '<div class="card">לא נמצא מוצר בשם הזה. נסה מילה אחת מהשם, או סרוק את הברקוד.</div>';
  const shown=scanResults.slice(0,scanShown);
  return '<div class="secTitle"><h2>תוצאות'+(scanTotal>scanResults.length?' ('+scanTotal.toLocaleString('he-IL')+' במאגר הארצי)':'')+'</h2></div><div class="card">'+
    shown.map(f=>histRowHTML(f)).join('')+
    (scanResults.length>shown.length
      ?'<div class="row" style="margin-top:10px"><button class="btn ghost" style="flex:1" onclick="scanShown+=60;render()">הצג עוד תוצאות ('+(scanResults.length-shown.length)+' נוספות)</button></div>'
      :'')+'</div>';
}
function startScan(){
  buzz();
  if(Bridge&&Bridge.startBarcodeScan){Bridge.startBarcodeScan();return}
  toast('הסורק זמין באפליקציה, אפשר להקליד שם או ברקוד');
}
window.__onBarcode=function(code){buzz(60);lookupCode(String(code||''))};
window.__onBarcodeError=function(kind){
  if(kind==='denied'||kind==='permanent')
    toast('אין הרשאת מצלמה. אפשר לאשר בהגדרות או להקליד ידנית');
  else if(kind!=='cancelled')toast('הסריקה לא הצליחה, נסה שוב או הקלד ידנית');
};
function useGps(){
  if(!Bridge||!Bridge.requestLocation){toast('מיקום זמין באפליקציה');return}
  toast('מאתר מיקום…');Bridge.requestLocation();
}
window.__onLocation=function(lat,lon,err){
  if(err||!lat){toast(err||'לא הצלחנו לאתר מיקום');return}
  S.priceLoc={lat:lat,lon:lon,label:'המיקום שלי'};save();
  ensurePrices();
  if(window.BayitPrices){BayitPrices.setLocation(lat,lon,'המיקום שלי');BayitPrices.refresh()}
  toast('המחירים יתעדכנו לפי המיקום שלך ✓');
  if(screen==='scan')render();
};
async function searchProduct(){
  const q=($('#scanQ')||{}).value||'';
  const t=q.trim();if(!t)return;
  if(/^\d{8,14}$/.test(t.replace(/[\s-]/g,''))){lookupCode(t.replace(/[\s-]/g,''));return}
  scanBusy=true;currentProduct=null;scanResults=null;scanQuery=t;scanShown=40;scanTotal=0;render();
  try{
    await BayitScan.loadIlIndex();
    const fromScan=await BayitScan.searchByName(t);
    /* חיפוש גם במאגר הארצי של מנוע המחירים (כל הרשתות + אינדקס מובנה,
       מבין שגיאות כתיב/רבים) — לא רק באינדקס התזונה */
    let fromPrices=[];
    try{ensurePrices();if(BayitPrices.ready)await BayitPrices.ready(12000);
      const hits=BayitPrices.search(t,160)||[];
      scanTotal=hits.total!=null?hits.total:hits.length;
      fromPrices=hits.map(h=>({
      code:h.code,name:h.name,image:'',
      source:(h.cheapest?('הכי זול: ₪'+h.cheapest.effPrice+' · '+h.cheapest.chain):'במאגר הארצי')}));}
    catch(e){recordHomeError('scanSearch',e);}
    const seen=new Set(),merged=[];
    for(const r of fromPrices.concat(fromScan||[])){
      if(!r||!r.code||seen.has(r.code))continue;seen.add(r.code);merged.push(r);
    }
    scanResults=merged;
  }catch(e){recordHomeError('scanSearch',e);scanResults=[];
    toast('שגיאה בחיפוש: '+e.message);}
  scanBusy=false;if(screen==='scan')render();
}
async function lookupCode(code){
  code=String(code||'').trim();if(!code)return;
  if(screen!=='scan'){screen='scan'}
  scanBusy=true;scanResults=null;render();
  ensurePrices();
  let p=null;
  try{
    await BayitScan.loadIlIndex();
    p=await BayitScan.lookupBarcode(code);
  }catch(e){}
  if(!p||!p.name){
    try{ensurePrices();
      if(BayitPrices.ready)await BayitPrices.ready(12000);
      const lp=BayitPrices.lookup?BayitPrices.lookup(code):null;
      if(lp&&lp.name)p=Object.assign({},p||{code:code},lp,{source:'מאגר ארצי'});
    }catch(e){recordHomeError('lookupPrices',e);}
  }
  const custom=(S.customProducts||{})[code];
  if(custom){
    p=Object.assign({},p||{code:code},custom);
    p.source=(p.source?p.source+' · ':'')+'הוסף על ידך בבית';
  }
  if(!p)p={code:code,name:'',source:''};
  currentProduct=p;scanBusy=false;
  if(p.name){
    S.scanHistory=[{code:code,name:p.name,image:p.image||'',at:Date.now()}]
      .concat((S.scanHistory||[]).filter(x=>x.code!==code)).slice(0,30);
    save();
  }
  render();
  fillOffers();
}
function money(n){return '₪'+(Math.round(n*100)/100).toLocaleString('he-IL',
  {minimumFractionDigits:2,maximumFractionDigits:2})}
function fillOffers(){
  const el=$('#offersBox');if(!el||!currentProduct)return;
  if(!window.BayitPrices){el.innerHTML='<p class="note">מנוע המחירים לא נטען.</p>';return}
  const offers=BayitPrices.offers(currentProduct.code)||[];
  const st=BayitPrices.status();
  if(!offers.length){
    el.innerHTML='<p class="note">'+(st.syncing?
      'המחירים עדיין מסתנכרנים ברקע, הכרטיס יתעדכן לבד…':
      'אין מחיר למוצר במאגר הארצי ובסניפים שסונכרנו עדיין.')+'</p>';
    return;
  }
  const near=offers.filter(o=>!o.nation&&!o.indexOnly);
  const nat=offers.filter(o=>o.nation||o.indexOnly);
  const shown=near.length?near:offers;
  const prices=shown.map(o=>o.effPrice!=null?o.effPrice:o.price);
  const lo=Math.min.apply(null,prices),hi=Math.max.apply(null,prices);
  let h='<div class="bestPrice"><div><div class="bpLabel">'+(near.length?'הכי זול קרוב':'הכי זול בארץ (אין מחיר קרוב עדיין)')+'</div>'+
    '<div class="bpStore">'+esc(shown[0].chain)+' · '+esc(shown[0].store||shown[0].city||'')+
    (shown[0].distKm!=null?' · '+(shown[0].distKm<1?Math.round(shown[0].distKm*1000)+' מ׳':
      (Math.round(shown[0].distKm*10)/10)+' ק״מ'):'')+
    (shown[0].dateLabel?' · מעודכן לתאריך '+esc(shown[0].dateLabel):'')+'</div></div>'+
    '<div class="bpVal">'+money(lo)+'</div></div>';
  h+='<p class="note" style="margin:8px 2px">'+(near.length?'טווח בקרבתך: ':'טווח בארץ: ')+money(lo)+'–'+money(hi)+
    ' · '+shown.length+' הצעות'+(shown.some(o=>o.indexOnly)?' · ״נצפה״ = מחיר מתוארך מהאינדקס הארצי':'')+'</p>';
  if(nat.length)h+='<p class="note" style="margin:8px 2px">🇮🇱 הכי זול בארץ: <b>'+
    money(nat[0].effPrice!=null?nat[0].effPrice:nat[0].price)+'</b> · '+esc(nat[0].chain)+' '+
    esc(nat[0].store||nat[0].city||'')+
    (nat[0].dateLabel?' · מעודכן לתאריך '+esc(nat[0].dateLabel):'')+'</p>';
  h+='<div id="mizolBox"></div>';
  h+=shown.slice(0,6).map(o=>{
    const pr=o.effPrice!=null?o.effPrice:o.price;
    return '<div class="offerRow"><span class="grow"><b>'+esc(o.chain)+'</b> · '+
      esc(o.store||o.city||'')+(o.distKm!=null?' · '+(o.distKm<1?Math.round(o.distKm*1000)+' מ׳':(Math.round(o.distKm*10)/10)+' ק״מ'):'')+(o.promoLabel?' <span class="pill ok">'+esc(o.promoLabel)+'</span>':'')+
      (o.dateLabel?' <span class="note">מעודכן לתאריך '+esc(o.dateLabel)+'</span>':'')+
      '</span><b style="direction:ltr">'+money(pr)+'</b></div>';
  }).join('');
  el.innerHTML=h;
  mizolRami(currentProduct.code,offers);
}
async function mizolRami(code,offers){
  const box=$('#mizolBox');if(!box)return;
  if((offers||[]).some(o=>o.chainId==='rami'))return;
  try{
    const r=await fetch('https://mizol.co.il/agents/mcp',{method:'POST',
      headers:{'Content-Type':'application/json','Accept':'application/json, text/event-stream'},
      body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',
        params:{name:'get_product_prices',arguments:{barcode:String(code)}}})});
    const j=await r.json();
    const txt=j&&j.result&&j.result.content&&j.result.content[0]&&j.result.content[0].text;
    const d=txt?JSON.parse(txt):null;
    const rl=d&&d.chains&&d.chains['rami-levy'];
    const price=rl&&(rl.paid_today!=null?rl.paid_today:rl.shelf_price);
    if(price==null)return;
    box.innerHTML='<p class="note" style="margin:8px 2px">🛒 רמי לוי (מחיר ארצי מקוון, עשוי להשתנות בסניף): <b>'+
      money(price)+'</b>'+(rl.promo&&rl.promo.text?' · 🏷️ '+esc(rl.promo.text):'')+
      ' · מקור: מי זול מקבצי שקיפות המחירים'+
      (d.date&&window.BayitPrices?' · מעודכן לתאריך '+esc(BayitPrices.fmtPriceDate(d.date)):'')+'</p>';
  }catch(e){}
}
function productCardHTML(p){
  const n=p.nutrition||{};
  const k=window.BayitScan?BayitScan.kashrut(p,standards()):
    {status:'unknown',reasons:['לא נבדק']};
  const kMap={match:['✅','מתאים לסטנדרטים שלך','#2e7d5b'],
    doubt:['⚠️','יש ספק, כדאי לבדוק','#c9862e'],
    unknown:['❔','אין מידע כשרות במאגר — בדוק את האריזה','#8a6a52'],
    no:['⛔','לא מתאים לסטנדרטים שלך','#b03a2e']};
  const km=kMap[k.status]||kMap.unknown;
  const fav=!!(S.scanFavs||{})[p.code];
  let h='<div class="card prodCard">';
  h+='<div class="prodHead">'+
    (p.image?'<img class="prodImg" src="'+esc(p.image)+'" alt="">':
      '<div class="prodImg prodPlaceholder">'+
      (window.ProductImages?ProductImages.tileHtml(p.name||'',p.brand||'','big')
        :'<span>🛒</span>')+'</div>')+
    '<div class="grow"><div class="prodName">'+esc(p.name||'מוצר לא מזוהה')+'</div>'+
    (p.brand?'<div class="note">'+esc(p.brand)+(p.size?' · '+esc(p.size):'')+'</div>':
      (p.size?'<div class="note">'+esc(p.size)+'</div>':''))+
    '<div class="note" style="direction:ltr;text-align:right">'+esc(p.code)+'</div>'+
    (p.nutriscore?'<span class="pill ns-'+esc(String(p.nutriscore).toLowerCase())+
      '">Nutri-Score '+esc(String(p.nutriscore).toUpperCase())+'</span>':'')+
    '</div><button class="favBtn" onclick="toggleFavProduct()">'+(fav?'⭐':'☆')+'</button></div>';
  if(!p.name){
    h+='<p class="note">הברקוד לא נמצא במאגרים. הוסף אותו פעם אחת עם שם ותמונה, ובסריקה הבאה הבית יזהה אותו מיד.</p>'+
      '<div class="row"><input id="customName" type="text" placeholder="שם המוצר" style="flex:1">'+
      '<button class="btn ghost" onclick="document.getElementById(\'customPhoto\').click()">📷 תמונה</button></div>'+
      '<input type="file" id="customPhoto" accept="image/*" class="hidden" onchange="customPhotoPicked(this)">'+
      '<div class="row" style="margin-top:10px"><button class="btn" onclick="saveCustomProduct()">שמור מוצר</button></div>';
  }
  /* price */
  h+='<div class="prodSec"><h3>🏷️ איפה הכי זול קרוב</h3><div id="offersBox">'+
    '<p class="note">טוען מחירים…</p></div>'+
    '<div class="row" style="margin-top:8px">'+
    '<button class="btn ghost" onclick="openAppBarcode(\'shaveh\')">פתח בקנייה חכמה</button>'+
    '<button class="btn" onclick="addProductToShopping()">➕ לרשימת הקניות</button></div></div>';
  /* kashrut */
  h+='<div class="prodSec"><h3>✡️ כשרות</h3>'+
    '<div class="kashrutBox" style="border-color:'+km[2]+'"><b style="color:'+km[2]+'">'+
    km[0]+' '+km[1]+'</b>'+
    (k.reasons&&k.reasons.length?'<ul>'+k.reasons.map(r=>'<li>'+esc(r)+'</li>').join('')+'</ul>':'')+
    '</div><p class="note">לפי נתוני המוצר והסטנדרטים שהגדרת בבית. זה לא פסק הלכה, ובספק שואלים רב. '+
    'הכשר שלא מופיע בנתונים לא יומצא כאן.</p>'+
    '<div class="row"><button class="btn ghost" onclick="openAppBarcode(\'hotam\')">פתח בחותם</button>'+
    '<button class="btn ghost" onclick="openStandards()">הסטנדרטים שלי</button></div></div>';
  /* nutrition */
  h+='<div class="prodSec"><h3>🥗 ערכים תזונתיים</h3>';
  const rows=[['קלוריות',n.kcal,'קק״ל'],['חלבון',n.protein,'ג׳'],['פחמימות',n.carbs,'ג׳'],
    ['סוכרים',n.sugar,'ג׳'],['שומן',n.fat,'ג׳'],['סיבים',n.fiber,'ג׳'],['נתרן',n.sodium,'מ״ג']];
  const have=rows.filter(r=>r[1]!=null);
  if(have.length){
    h+='<p class="note" style="margin-top:0">ל־100 גרם'+(p.estimated?' · <b>הערכה לפי מוצר דומה בצמרת, לא ערכי תווית</b>':'')+'</p>'+
      '<div class="nutGrid">'+have.map(r=>'<div class="nutCell"><div class="nutVal">'+
        (Math.round(r[1]*10)/10)+'</div><div class="nutLab">'+r[0]+' ('+r[2]+')</div></div>').join('')+'</div>';
  }else h+='<p class="note">אין ערכי תווית במאגרים למוצר הזה.</p>';
  if(p.ingredients)h+='<p class="note"><b>רכיבים:</b> '+esc(Array.isArray(p.ingredients)?p.ingredients.join(', '):p.ingredients)+'</p>';
  if(p.allergens)h+='<p class="note"><b>אלרגנים:</b> '+esc(Array.isArray(p.allergens)?p.allergens.join(', '):p.allergens)+'</p>';
  h+='<div class="row"><button class="btn ghost" onclick="openAppBarcode(\'pulse\')">הוסף ליומן בתזונה חכמה</button></div></div>';
  /* cooking */
  const ideas=window.BayitScan?BayitScan.recipeIdeas(p):[];
  h+='<div class="prodSec"><h3>👨‍🍳 מה מבשלים עם זה</h3>'+
    (ideas.length?ideas.map(i=>'<button class="appRow" onclick="openAppBarcode(\'chef\')">'+
      '<span class="badge" style="background:#c65b2e">🍳</span><span class="grow"><span class="an">'+
      esc(i.title)+'</span><span class="ad" style="display:block">חיפוש בשף־בית: '+esc(i.query)+
      '</span></span><span class="chev">‹</span></button>').join(''):
      '<p class="note">פתח את שף־בית למתכון עם המוצר.</p>')+
    '<div class="row"><button class="btn ghost" onclick="openAppBarcode(\'chef\')">פתח בשף־בית</button></div></div>';
  if(p.userImage)h+='<div class="userPhoto"><img src="'+esc(p.userImage)+'" alt="" loading="lazy">'+
    '<span>צילום משתמש · Open Food Facts (CC BY-SA) — לא תמונת יצרן רשמית</span></div>';
  if(p.source)h+='<p class="note" style="margin-bottom:0">מקור: '+esc(p.source)+
    (p.image?' · תמונת יצרן רשמית':'')+'</p>';
  h+='</div>';
  return h;
}
function toggleFavProduct(){
  if(!currentProduct)return;
  S.scanFavs=S.scanFavs||{};
  if(S.scanFavs[currentProduct.code])delete S.scanFavs[currentProduct.code];
  else S.scanFavs[currentProduct.code]={code:currentProduct.code,
    name:currentProduct.name,image:currentProduct.image||''};
  save();render();fillOffers();
}
function addProductToShopping(){
  if(!currentProduct)return;
  const name=currentProduct.name||('מוצר '+currentProduct.code);
  const ex=S.shopping.find(x=>!x.done&&x.text===name);
  if(ex)ex.qty=(ex.qty||1)+1;
  else S.shopping.push({id:Date.now(),text:name,qty:1,done:false});
  save();toast('נוסף לרשימת הקניות 🛒');
}
function openAppBarcode(id){
  const a=appById(id);
  if(!a){toast('האפליקציה לא במרשם');return}
  const code=currentProduct?currentProduct.code:'';
  try{
    if(Bridge&&Bridge.launchAppWithBarcode&&Bridge.launchAppWithBarcode(a.pkg,code))return;
  }catch(e){}
  openApp(id);
}
let customPhotoData='';
function customPhotoPicked(input){
  const f=input.files&&input.files[0];if(!f)return;
  const rd=new FileReader();
  rd.onload=()=>{customPhotoData=String(rd.result||'');toast('התמונה נבחרה ✓')};
  rd.readAsDataURL(f);
}
function saveCustomProduct(){
  if(!currentProduct)return;
  const name=(($('#customName')||{}).value||'').trim();
  if(!name){toast('כתוב שם מוצר');return}
  S.customProducts=S.customProducts||{};
  S.customProducts[currentProduct.code]={name:name,image:customPhotoData||currentProduct.image||''};
  customPhotoData='';save();toast('המוצר נשמר בבית ✓');
  lookupCode(currentProduct.code);
}
function openStandards(){
  const st=standards();
  const hechs=(window.BayitScan&&BayitScan.HECHSHERIM)||[];
  let h='<h2>✡️ הסטנדרטים שלי</h2><p class="note">לפי אלה הבית בודק כל מוצר שנסרק. '+
    'אלה הסטנדרטים של הבית; בחותם אפשר לנהל רשימה מפורטת יותר.</p>'+
    '<div class="secTitle"><h2 style="font-size:16px">הכשרים מקובלים עלי</h2></div>';
  for(const x of hechs){
    const on=st.accepted.includes(x.id);
    h+='<label class="stdRow"><input type="checkbox" '+(on?'checked':'')+
      ' onchange="toggleHechsher(\''+x.id+'\',this.checked)"><span>'+esc(x.name)+'</span></label>';
  }
  const tog=(key,label)=>'<label class="stdRow"><input type="checkbox" '+(st[key]?'checked':'')+
    ' onchange="standards().'+key+'=this.checked;save()"><span>'+label+'</span></label>';
  h+='<div class="secTitle"><h2 style="font-size:16px">הקפדות</h2></div>'+
    tog('chalavYisrael','חלב ישראל בלבד')+tog('bishulYisrael','בישול ישראל')+
    tog('glatt','גלאט')+tog('pesach','כשר לפסח')+
    '<div class="row" style="margin-top:14px"><button class="btn" onclick="closeModal();if(screen===\'scan\'){render();fillOffers()}">סגור</button></div>';
  openModal(h);
}
function toggleHechsher(id,on){
  const st=standards();
  if(on&&!st.accepted.includes(id))st.accepted.push(id);
  if(!on)st.accepted=st.accepted.filter(x=>x!==id);
  save();
}

/* ---------- render ---------- */
function render(){
  applyTheme();
  const views={home:viewHome,scan:viewScan,shopping:viewShopping,tasks:viewTasks,note:viewNote,
    shabbat:viewShabbat,quiet:viewQuiet,updates:viewUpdates,settings:viewSettings};
  $('#app').innerHTML=(views[screen]||viewHome)();
  renderTabs();
}
render();
loadRegistry();
loadParsha();
rescheduleReminders();
setTimeout(()=>checkUpdate(false),1200);
setInterval(()=>{if(screen==='home'||screen==='shabbat'||screen==='quiet')render()},60000);
