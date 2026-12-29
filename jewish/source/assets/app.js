'use strict';
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const store={get(k,d){try{const v=localStorage.getItem('otzrot.'+k);return v?JSON.parse(v):d}catch(e){return d}},set(k,v){try{localStorage.setItem('otzrot.'+k,JSON.stringify(v));return true}catch(e){return false}}};
let S=Object.assign({theme:'dark',font:21,nikud:true,nusach:'Siddur Edot HaMizrach',city:0,lat:32.091,lon:34.863,tz:'Asia/Jerusalem',candleMin:20,alot:'deg16.1',tzeit:'deg8.5',layout:'daf',dafZoom:1,segula:true,showNotes:true,notesMode:'short',sickNames:'',personalText:'',personalPlace:'refaenu',nameVersesName:'',nameVerses:true,nameVersesSource:'tanakh',nameVersesCustom:''},store.get('settings',{}));
const saveS=()=>store.set('settings',S);
function cacheSet(k,v){if(store.set(k,v))return;
  /* מטמון מלא: מפנים טקסטים ישנים (לא הגדרות/מועדפים) ומנסים שוב */
  Object.keys(localStorage).filter(x=>x.startsWith('otzrot.text:')||x.startsWith('otzrot.index:'))
    .slice(0,40).forEach(x=>localStorage.removeItem(x));
  store.set(k,v)}
if(!S.candlePresetV2){S.candlePresetV2=true;
  if(S.city>=0&&DATA.cities[S.city]&&S.candleMin===20&&DATA.cities[S.city][4]!==20)
    S.candleMin=DATA.cities[S.city][4];saveS()}
document.body.dataset.theme=S.theme;document.documentElement.style.setProperty('--read-size',S.font+'px');
function toast(m){const t=$('#toast');t.textContent=m;t.classList.add('show');clearTimeout(t._h);t._h=setTimeout(()=>t.classList.remove('show'),2600)}
const stripNikud=s=>String(s).replace(/[\u0591-\u05C7]/g,'');
const cleanText=s=>stripNikud(String(s).replace(/<[^>]+>/g,' ')).replace(/\s+/g,' ').trim();
function flatten(x){if(typeof x==='string')return[x.replace(/<[^>]+>/g,'').trim()].filter(Boolean);if(Array.isArray(x))return x.flatMap(flatten);return[]}
async function copyText(t){try{await navigator.clipboard.writeText(t);toast('הטקסט הועתק')}catch(e){const ta=document.createElement('textarea');ta.value=t;document.body.appendChild(ta);ta.select();document.execCommand('copy');ta.remove();toast('הטקסט הועתק')}}
function download(name,text){if(window.AndroidBridge&&AndroidBridge.saveTextFile){AndroidBridge.saveTextFile(name,text);toast('הקובץ נשמר בהורדות');return}
const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type:'text/plain;charset=utf-8'}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),4000)}
async function shareText(title,text){if(window.AndroidBridge&&AndroidBridge.shareText){AndroidBridge.shareText(title,text);return}
if(navigator.share){try{await navigator.share({title,text})}catch(e){}}else copyText(text)}

/* ---------- Sefaria ---------- */
const SEF='https://www.sefaria.org/api';
async function sefariaText(ref){
  const key='text:'+ref;const cached=store.get(key,null);
  const fetchFresh=(async()=>{try{
    let r=null;
    for(let attempt=0;attempt<4;attempt++){
      r=await fetch(SEF+'/v3/texts/'+encodeURIComponent(ref)+'?version=hebrew&return_format=text_only');
      if(r.ok)break;
      /* ספריא מחזירה 429 בעומס: בלי ניסיון חוזר חלקים שלמים (כולל
         קדישים) נעלמו מהתפילה המורכבת. ממתינים ומנסים שוב. */
      if(r.status!==429&&r.status<500)break;
      await new Promise(res=>setTimeout(res,[900,2200,4500][attempt]||4500));
    }
    if(!r||!r.ok)throw new Error(r?r.status:'network');
    const d=await r.json();const v=(d.versions||[])[0];
    if(!v)throw new Error('no version');
    const out={ref:d.ref||ref,heRef:d.heRef||ref,version:v.versionTitle||'',license:v.license||'',segments:flatten(v.text),source:'Sefaria'};
    cacheSet(key,out);return out;
  }catch(e){if(cached)return cached;throw e}})();
  if(cached){fetchFresh.catch(()=>{});return cached} /* מהמטמון מיד, רענון ברקע */
  return fetchFresh;
}
async function sefariaIndex(title){
  const key='index:'+title;const cached=store.get(key,null);
  try{const r=await fetch(SEF+'/v2/index/'+encodeURIComponent(title));if(!r.ok)throw new Error(r.status);
    const d=await r.json();cacheSet(key,d);return d}catch(e){if(cached)return cached;throw e}
}
async function calendars(date){
  const key='cal:'+date.getFullYear()+'-'+(date.getMonth()+1)+'-'+date.getDate();const cached=store.get(key,null);
  try{const r=await fetch(`${SEF}/calendars?year=${date.getFullYear()}&month=${date.getMonth()+1}&day=${date.getDate()}`);
    if(!r.ok)throw new Error(r.status);const d=await r.json();store.set(key,d);return d}
  catch(e){return cached}
}

/* ---------- Solar / Zmanim (NOAA approximation, local & offline) ---------- */
const rad=d=>d*Math.PI/180, deg=r=>r*180/Math.PI;
function sunTime(date,lat,lon,zenith,isSunrise,tz){
  const start=Date.UTC(date.getFullYear(),0,0), doy=Math.floor((Date.UTC(date.getFullYear(),date.getMonth(),date.getDate())-start)/864e5);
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
  /* בלי מודולו עיוור: שקיעה בניו־יורק היא אחרי חצות UTC שלמחרת, ועלות
     במזרח הרחוק לפני חצות UTC שלפניה. מנרמלים סביב השעה הצפויה ב־UTC
     לפי היסט אזור הזמן, כדי לא ליפול ליום שגוי. */
  const expected=(isSunrise?6:18)-tzOffsetMs(date,tz)/3600e3;
  while(UT<expected-12)UT+=24;
  while(UT>expected+12)UT-=24;
  const utcMs=Date.UTC(date.getFullYear(),date.getMonth(),date.getDate())+UT*3600e3;
  return new Date(utcMs);
}
function tzOffsetMs(date,tz){ // offset of tz at date, ms east of UTC
  const s=new Date(date.toLocaleString('en-US',{timeZone:tz}));
  return s.getTime()-new Date(date.toLocaleString('en-US',{timeZone:'UTC'})).getTime();
}
function fmtTime(d,tz){if(!d)return'—';return d.toLocaleTimeString('he-IL',{hour:'2-digit',minute:'2-digit',hour12:false,timeZone:tz||S.tz})}
function computeZmanim(date,lat,lon,tz,opts){
  opts=opts||S;
  const sunrise=sunTime(date,lat,lon,90.833,true,tz), sunset=sunTime(date,lat,lon,90.833,false,tz);
  if(!sunrise||!sunset)return null;
  const alotDeg={'deg16.1':106.1,'deg18':108,'deg19.8':109.8}[opts.alot];
  const alot=alotDeg?sunTime(date,lat,lon,alotDeg,true,tz):new Date(sunrise-(opts.alot==='min72'?72:90)*60000);
  const tzeitDeg={'deg8.5':98.5,'deg7.083':97.083}[opts.tzeit];
  const tzeit=tzeitDeg?sunTime(date,lat,lon,tzeitDeg,false,tz):new Date(sunset.getTime()+(opts.tzeit==='min72'?72:42)*60000);
  const misheyakir=sunTime(date,lat,lon,101.5,true,tz);
  const alotF=alot||new Date(sunrise.getTime()-72*60000);
  const tzeitF=tzeit||new Date(sunset.getTime()+42*60000);
  const shaGRA=(sunset-sunrise)/12, shaMGA=(tzeitF-alotF)/12;
  const at=(base,h,sha)=>new Date(base.getTime()+h*(sha||shaGRA));
  const chatzot=new Date((sunrise.getTime()+sunset.getTime())/2);
  const dow=date.getDay(); /* הדלקת נרות רק בערב שבת, צאת שבת רק בשבת —
     אחרת ״הזמן הבא״ ביום חול מצביע על הדלקת נרות שלא קיימת */
  const rows=[
    ['עלות השחר',alotF],['משיכיר',misheyakir||alotF],['הנץ החמה',sunrise],
    ['סוף זמן ק״ש מג״א',at(alotF,3,shaMGA)],['סוף זמן ק״ש גר״א',at(sunrise,3)],
    ['סוף זמן תפילה גר״א',at(sunrise,4)],['חצות היום',chatzot],
    ['מנחה גדולה',at(sunrise,6.5)],['מנחה קטנה',at(sunrise,9.5)],['פלג המנחה',at(sunrise,10.75)]];
  if(dow===5)rows.push(['הדלקת נרות',new Date(sunset.getTime()-(opts.candleMin||20)*60000)]);
  rows.push(['שקיעה',sunset],['צאת הכוכבים',tzeitF]);
  if(dow===6)rows.push(['צאת שבת / הבדלה',tzeitF]);
  return rows.map(([name,time])=>({name,time}));
}
/* תאריך עברי באותיות: י׳ בטבת תשפ״ז (לא 10 בטבת 5787) */
function hebrewParts(date){
  try{
    const parts=new Intl.DateTimeFormat('en-u-ca-hebrew',{day:'numeric',month:'long',year:'numeric'}).formatToParts(date);
    const get=t=>(parts.find(x=>x.type===t)||{}).value||'';
    const monthHe=new Intl.DateTimeFormat('he-u-ca-hebrew',{month:'long'}).format(date);
    return{day:parseInt(get('day'),10),month:get('month'),monthHe,year:parseInt(get('year'),10)};
  }catch(e){return null}
}
function hebrewYearLetters(y){const r=y%1000;return r?gematria(r):gematria(y)}
function hebrewDate(date,opts){
  const h=hebrewParts(date);if(!h||!h.day)return'';
  return gematria(h.day)+' ב'+h.monthHe+((opts&&opts.noYear)?'':' '+hebrewYearLetters(h.year));
}
function dafYomi(date){
  /* מחזור 2,711 דפים: קנים/תמיד/מידות ממשיכים את מספור מעילה
     (קנים כ״ג–כ״ה, תמיד כ״ו–ל״ג, מידות ל״ד–ל״ז), לא מתחילים מדף ב׳.
     ספירה לפי ״דף אחרון פחות 1״ נתנה 2,728 וסטייה של 17 יום בסוף המחזור. */
  const start=Date.UTC(2020,0,5);const days=Math.floor((Date.UTC(date.getFullYear(),date.getMonth(),date.getDate())-start)/864e5);
  const list=[];
  for(const [he,en,last] of DATA.talmud){
    if(en==='Tamid')continue;
    list.push({he,en,first:2,n:last-1});
    if(en==='Meilah'){
      list.push({he:'קנים',en:'Kinnim',first:23,n:3,refBase:'Mishnah Kinnim '});
      list.push({he:'תמיד',en:'Tamid',first:26,n:8});
      list.push({he:'מידות',en:'Middot',first:34,n:4,refBase:'Mishnah Middot '});
    }
  }
  const total=list.reduce((a,t)=>a+t.n,0);
  let idx=((days%total)+total)%total;
  for(const t of list){if(idx<t.n){const daf=t.first+idx;
    return{he:t.he,en:t.en,daf,ref:t.refBase?t.refBase+(idx+1):t.en+' '+daf+'a'}}idx-=t.n}
  return null;
}
/* מספרים באותיות עבריות: א׳ ב׳ … ט״ו ט״ז (לא יה/יו), כ׳, קכ״ג, תרצ״ז.
   270 נכתב ר״ע (לא ער). */
const gematria=n=>{n=Math.floor(Math.abs(+n)||0);if(!n)return'';
  const ones=['','א','ב','ג','ד','ה','ו','ז','ח','ט'],tens=['','י','כ','ל','מ','נ','ס','ע','פ','צ'],huns=['','ק','ר','ש','ת'];
  let s='';while(n>=400){s+='ת';n-=400}
  s+=huns[Math.floor(n/100)];const rem=n%100;
  if(rem===15)s+='טו';else if(rem===16)s+='טז';
  else if(n===270||rem===70&&s==='ר')s+='ע';
  else s+=tens[Math.floor(rem/10)]+ones[rem%10];
  if(s==='רע')s='רע';
  return s.length>1?s.slice(0,-1)+'״'+s.slice(-1):s+'׳'};
/* קריאת מספר באותיות (או ספרות כגיבוי): קכ״ג / קכג / ט״ו / 123 */
function parseHebrewNum(v){
  if(v==null)return NaN;const t=String(v).trim();if(!t)return NaN;
  if(/^\d+$/.test(t))return parseInt(t,10);
  const vals={'א':1,'ב':2,'ג':3,'ד':4,'ה':5,'ו':6,'ז':7,'ח':8,'ט':9,'י':10,'כ':20,'ך':20,'ל':30,'מ':40,'ם':40,'נ':50,'ן':50,'ס':60,'ע':70,'פ':80,'ף':80,'צ':90,'ץ':90,'ק':100,'ר':200,'ש':300,'ת':400};
  const clean=t.replace(/[׳״'"\s\u0591-\u05C7]/g,'');
  if(!clean||[...clean].some(c=>!(c in vals)))return NaN;
  return [...clean].reduce((a,c)=>a+vals[c],0);
}
/* כותרת מקור באותיות: ממיר ספרות בודדות בכותרת עברית לגימטריה */
function heRefDisplay(t){
  let h=String((t&&t.heRef)||(t&&t.ref)||'');
  h=h.replace(/(\d+)([אב])(?=\s|$)/g,(m,n,a)=>gematria(+n)+' ע״'+a);
  h=h.replace(/\d+/g,m=>gematria(+m));
  return h;
}


/* תפילת הסגולה — נוסח מכרטיס שהלל צילם ושלח (21.12.2026), מילה במילה */
const SEGULA_TITLE='סגולה גדולה עצומה ונפלאה לאומרה בכל יום, המבטיחה לכל הישועות אפילו לשדוד מערכות הטבע';
const SEGULA_PARAS=[
'אני מאמין באמונה שלימה שכלל ישראל עלו במחשבה תחילה, ולכן הקב״ה בחר בנו בזמן יציאת מצרים מכל העמים, וחשק בנו, והעלנו בליל קריעת ים סוף למדריגה של כנסת ישראל להיות לו לבת זוגו, ולא בגלל שאנו נאים מעמים אחרים, ולכן הוא לבדו יתברך משגיח עלינו תמיד עשה עושה ויעשה לכל המעשים ואין עוד מלבדו אפס זולתו.',
'וכמו שאמר התנא האלוקי נחום איש גמזו שכל מה שה׳ עושה, גם זו לטובה, ואני מאמין שהקב״ה הטביע בלוח הבריאה בטבע שלא משתנה, שכל הבריאה היא לטובת ישראל שיהיה להם הכל, גם פרנסה ועשירות מופלגת, זיווגים טובים, וכל מילי דמיטב. גם אני מאמין בלב שלם שכל מה שהוכן עבורינו בבריאת העולם, יבא עד אלינו בלי שום יגיעה, או עמל רב. ומתי שנעשה מעט השתדלות יקוים בי הכתוב וברכתיך בכל אשר תעשה,',
'ועוד אני מאמין באמונה שלימה שכל יהודי באשר הוא, הוא חלק מכנסת ישראל בת זוגו של הבורא יתברך שמו, ויש לנו שטר כתובה ביד, עם שירת הים, עם התחייבות ברורה לדאוג לכל מחסורינו ויותר מזה, כמו״ש רבים מכאובים לרשע והבוטח בה׳ חסד יסובבנו, ועל כן אני בטוח ללא ספק בשטר הכתובה בזכות שקידשנו ולקחנו כדת וכדין בכסף שטר ובביאה להיות לו בת זוג יתברך שמו,',
'ובטוח אני שהבורא החתן העליון ידאג תמיד לקיומה, ולכן ממילא תמיד רק חסדים רבים יסובבונו, ועל כל הנלוים עלינו, ופשוט ששום מקטרג גם לא יוכל לקלקל לנו כלום, כמו שלימדנו רבי אלעזר ב"ר דורדאי שעשה עצמו כעיגול והמשיך את התשובה כטבע בלוח הבריאה לעצמו ולדורות ומשום כך נתקבלה תשובתו.'];
const segulaSegments=()=>['§✦ תפילת הסגולה','לפני התפילה: '+SEGULA_TITLE,...SEGULA_PARAS];
window.openSegula=()=>{beginInPlaceScreen('reader');
  const t={ref:'segula',heRef:'תפילת הסגולה',version:'נוסח מכרטיס שהתקבל מהמשתמש',license:'',segments:segulaSegments(),source:'אוצרות'};
  lastReader={t,opts:{siddur:true}};app.innerHTML=readerHTML(t,{siddur:true});window.scrollTo(0,0)};
const OPENING_WORDS=['ברוך אתה','שמע ישראל','אשרי יושבי','אשרי האיש','אין כאלהינו','עלינו לשבח','יתגדל ויתקדש','מודה אני','אלהי נשמה','והוא רחום','ברכו את','קדוש קדוש','אדון עולם','יגדל אלהים','מה טובו','אשרי כל','לכו נרננה','שיר המעלות','מזמור שיר','הללויה','ברוך שאמר','ישתבח שמך','אמת ויציב','השכיבנו','אדני שפתי','יהיו לרצון','עושה שלום','אבינו מלכנו','עננו','רבונו של עולם','לשם יחוד','הריני מקבל','פתח אליהו','אנא בכח','לדוד מזמור','שיר של יום','במה מדליקין','לכה דודי','מזמור שיר ליום השבת','נשמת כל חי','ישמח משה','אתה אחד','רצה והחליצנו','אלהינו ואלהי אבותינו'];
function boldOpening(seg){
  const plain=stripNikud(seg).trim();
  for(const w of OPENING_WORDS){
    if(plain.startsWith(w)){
      const n=w.split(' ').length;
      const parts=seg.trim().split(/\s+/);
      if(parts.length>n)return '<b class="opening">'+esc(parts.slice(0,n).join(' '))+'</b> '+esc(parts.slice(n).join(' '));
    }
  }
  return esc(seg);
}

/* הוראה/מקור בתוך סוגריים בתוך נוסח תפילה: קטן כתום, לא בגופן התפילה */
function renderPrayerText(seg){
  const parts=String(seg).split(/(\([^)]{2,140}\))/g);
  return parts.map(part=>{
    if(/^\([^)]+\)$/.test(part)){
      const inner=stripNikud(part);
      if(/(אין אומרים|אומרים|יאמר|בשבת|בחול|בראש|בחנוכה|בפורים|שו"ע|סי'|אם |כש|חזן|קהל|ציבור|יחיד|כהנים|טעה|שכח|חוזר|מנהג|נוהגים|צריך|ביו"ט|בעשי"ת|בתענית|ג"פ|פעמים|לבוש|טור|מגן אברהם|בא"ח|כה"ח|דה"ח|מורה באצבע|וגו|או"ח|סי'|שו"ע|תהילים|תהלים|דברים|במדבר|בראשית|שמות|ויקרא|ישעיהו|פב"פ|שפב"פ|אמן|יכוין|פוסעים|לפי נוסח|נ"א|בכ"י|בגי'|עי' מ"ב|קיצשו"ע|א"ר סי')/.test(inner))
        return '<span class="inline-note">'+esc(part)+'</span>';
    }
    return boldOpening(part);
  }).join('');
}
/* ---------- Reader ---------- */
function isRubric(s){const t=stripNikud(String(s)).trim();
  return t.length<140&&/^(יש אומרים|יש נוהגים|נוהגים|מנהג|בשבת|בחול|בראש חודש|בראש חדש|בחול המועד|בחנוכה|בפורים|החזן|הקהל|חזן|קהל|עונים|אומרים|יאמר|בימות|בחורף|בקיץ|אם |כש|לפני |אחרי |לאחר |קודם |בשחרית|במנחה|בערבית|ביחיד|בציבור|הערה|דין |אין אומרים|אין נופלין|צריך |חייב |טוב לומר|מתפללים|מוציאין|מוציאים|ומחזירין|הש"ץ|הש״ץ|והעולה)/.test(t)
    &&!/^יאמר נא ישראל/.test(t)}
let currentText=null,currentDisplaySegs=[];
function bookKindOf(t,opts){
  const ref=String(t.ref||'');
  if(opts.siddur||ref.startsWith('service:')||/^Siddur |^Weekday Siddur/.test(ref)||ref==='segula')
    return{kind:'siddur',label:'סידור'};
  if(/^Psalms\b/.test(ref))return{kind:'tehillim',label:'תהילים',unit:'פסוק'};
  if(/^Mishnah (Berurah|Berura)/.test(ref))return{kind:'halacha',label:'הלכה · משנה ברורה',unit:'סעיף'};
  if(/^(Shulchan Arukh|Kitzur Shulchan Arukh|Arukh HaShulchan|Ben Ish Hai|Chayyei Adam|Chayei Adam|Mishneh Torah|Tur|Sefer HaChinukh|Magen Avraham|Taz on)/.test(ref))
    return{kind:'halacha',label:'הלכה',unit:'סעיף'};
  if(/^(Mesillat Yesharim|Mesilat Yesharim|Duties of the Heart|Chovot HaLevavot|Sha'arei Teshuvah|Orchot Tzadikim|Pele Yoetz|Chafetz Chaim|Shemirat HaLashon|Tomer Devorah|Kav HaYashar|Sefer HaYashar|Derech Hashem|Nefesh HaChaim|Likutei Moharan|Noam Elimelech|Kedushat Levi)/.test(ref))
    return{kind:'mussar',label:'מוסר',unit:'קטע'};
  if(/^Mishnah /.test(ref))return{kind:'mishnah',label:'משניות',unit:'משנה'};
  const tract=ref.replace(/\s+\d+[ab]?$/,'');
  if(DATA.talmud.some(x=>x[1]===tract))return{kind:'talmud',label:'ש״ס',unit:'קטע'};
  if(DATA.tanakh.some(x=>ref===x[1]||ref.startsWith(x[1]+' ')))
    return{kind:'tanakh',label:'תנ״ך',unit:'פסוק'};
  return{kind:'book',label:'ספר',unit:'קטע'};
}
const SIDDUR_ANCHORS=[
  [/^רבותי נברך|^הב לן ונבריך/,'זימון'],
  [/הזן את ?העולם|האל הזן אותנו/,'הזן'],
  [/^נודה לך/,'נודה לך'],
  [/^ו?על הנסים ועל הפרקן/,'על הניסים'],
  [/^רחם (יהוה|ה'|יי)/,'רחם'],
  [/^רצה והחליצנו/,'רצה'],
  [/^אלהינו ואלהי אבותינו,? יעלה ויבא/,'יעלה ויבא'],
  [/האל אבינו,? מלכנו/,'הטוב והמטיב'],
  [/^הרחמן הוא/,'הרחמן'],
  [/^אשרי יושבי/,'אשרי'],
  [/^אדני שפתי תפתח/,'עמידה'],
  [/^שמע ישראל/,'קריאת שמע'],
  [/^יתגדל ויתקדש/,'קדיש'],
  [/^עלינו לשבח/,'עלינו'],
  [/^אבינו מלכנו/,'אבינו מלכנו'],
  [/^ברוך שאמר/,'ברוך שאמר'],
  [/^ישתבח שמך/,'ישתבח'],
  [/^הללויה/,'הללויה'],
  [/^מודה אני/,'מודה אני'],
  [/^אלהי נשמה/,'אלהי נשמה']];
/* הערה כתומה: קצרה מוצגת, ארוכה מקופלת כברירת מחדל (notesMode='short')
   כדי לא לקטוע את התפילה; 'full' מציג הכול, כיבוי בהגדרות מסתיר. */
function rubricHTML(text){
  const long=text.length>240;
  if(long&&S.notesMode!=='full')
    return `<details class="rubric-details"><summary>הערה הלכתית ארוכה — הקש להצגה</summary><p class="rubric long">${esc(text)}</p></details>`;
  return `<p class="rubric${long?' long':''}">${esc(text)}</p>`;
}
function readerHTML(t,opts){
  opts=opts||{};currentText=t;
  const bk=bookKindOf(t,opts);
  const isSiddur=bk.kind==='siddur';
  let rawSegs=t.segments,addBar='';
  if(isSiddur&&!(opts.daily&&!opts.keepAdditions)){
    const ctx=additionsContext(null,opts.serviceKey||inferServiceKey(t.ref));
    ctx.assembled=!!opts.serviceKey;
    const filtered=filterConditionalSegments(rawSegs,ctx);
    rawSegs=filtered.segs;
    addBar=additionsBarHTML(ctx,filtered.found);
  }
  currentDisplaySegs=rawSegs;
  const segs=rawSegs.map(x=>S.nikud?x:stripNikud(x));
  let segN=0,headN=0,anchorN=0;
  const navItems=[];const seenAnchor=new Set();
  const totalContent=segs.filter(x=>!x.startsWith('§')&&!x.startsWith('¶')&&!x.startsWith('¤')).length;
  const body=segs.map(s=>{
    if(s.startsWith('§')){
      const label=s.slice(1).trim();
      navItems.push({id:anchorN,label});
      return `<h3 class="svc-head" data-head="${headN++}" data-anchor="${anchorN++}"><span>${esc(label)}</span></h3>`;
    }
    if(s.startsWith('¶'))return rubricHTML(s.slice(1));
    if(s.startsWith('¤'))return `<p class="inline-head">${esc(s.slice(1))}</p>`;
    segN++;
    let anchorAttr='';
    if(isSiddur){
      const plain=stripNikud(s).trim();
      for(const [rx,label] of SIDDUR_ANCHORS){
        if(rx.test(plain)&&!seenAnchor.has(label)){
          seenAnchor.add(label);
          navItems.push({id:anchorN,label});
          anchorAttr=` data-anchor="${anchorN++}"`;
          break;
        }
      }
    }else{
      const step=totalContent>60?5:1;
      if((segN-1)%step===0){
        navItems.push({id:anchorN,label:(bk.unit||'קטע')+' '+gematria(segN)});
        anchorAttr=` data-anchor="${anchorN++}"`;
      }
    }
    if(isSiddur)return `<p${anchorAttr}>${renderPrayerText(s)}</p>`;
    return `<p class="book-seg"${anchorAttr}><span class="seg-num">${gematria(segN)}</span>${esc(s)}</p>`;
  }).join('');
  currentNavItems=navItems;
  const recent=store.get('recent',[]).filter(r=>r.ref!==t.ref);recent.unshift({ref:t.ref,heRef:t.heRef,at:Date.now()});store.set('recent',recent.slice(0,20));
  const bm=store.get('bookmarks',[]).some(b=>b.ref===t.ref);
  const mishMatch=String(t.ref).match(/^Mishnah\s+(.+?)\s+(\d+)$/);
  if(opts.daf&&mishMatch&&S.layout==='daf'){
    const tract=mishMatch[1],perek=+mishMatch[2];
    const head='משניות '+tract+' · פרק '+gematria(perek);
    currentNavItems=[{id:0,label:'משנה'},{id:1,label:'ברטנורא'},{id:2,label:'רמב״ם'}];
    const side=(id,label)=>`<div class="daf-side" id="${id}" data-anchor="${id==='mishBart'?1:2}" aria-label="${label}"><div class="daf-col-title">${label}</div><p class="muted">טוען מספריא…</p></div>`;
    const main='<div class="daf-main" data-anchor="0" aria-label="משנה">'+segs.map((x,i)=>
      `<p><span class="mish-num">${gematria(i+1)}</span> ${esc(x)}</p>`).join('')+'</div>';
    return `<div class="toolbar">
      <button class="btn small active" onclick="setLayout('daf')">צורת הדף</button>
      <button class="btn small" onclick="setLayout('modern')">מודרני</button>
      <button class="btn small" onclick="dafZoom(-1)" aria-label="הקטנת הדף">−</button>
      <button class="btn small" onclick="dafZoom(1)" aria-label="הגדלת הדף">+</button>
      ${readerTools(t,bm)}</div>
    <div class="daf-wrap"><div class="daf" id="dafPage" dir="rtl" style="--daf-scale:${S.dafZoom||1}">
      <div class="daf-head"><span>${esc(head)}</span><span class="daf-head-mid">צורת דף קלאסית · משנה וביאורים פתוחים</span><span>פרק ${gematria(perek)}</span></div>
      <div class="daf-cols">${side('mishBart','רע״ב · ברטנורא')}${main}${side('mishRambam','רמב״ם')}</div>
      <div class="daf-foot"><span>${esc(t.version||'')}</span><span>מקור: ${esc(t.source||'Sefaria')}${t.license?' · '+esc(t.license):''} · פירוש קהתי מוגן בזכויות ואינו מועתק</span></div>
    </div></div>
    <div class="toolbar daf-nav">${perek>1?`<a class="btn" href="#/reader/${encodeURIComponent('Mishnah '+tract+' '+(perek-1))}?daf=1">הפרק הקודם</a>`:'<span></span>'}
    <a class="btn primary" href="#/reader/${encodeURIComponent('Mishnah '+tract+' '+(perek+1))}?daf=1">הפרק הבא</a></div>
    ${navDrawerHTML()}`;
  }
  const dafMatch=String(t.ref).match(/^(.*?)\s+(\d+)([ab])$/);
  const isTalmudDaf=!!(opts.daf&&dafMatch&&DATA.talmud.some(x=>x[1]===dafMatch[1]));
  if(isTalmudDaf){
    const m=dafMatch;
    const tractEn=m[1],dafNum=+m[2],amud=m[3];
    const tractHe=(DATA.talmud.find(x=>x[1]===tractEn)||[])[0]||t.heRef;
    const head='מסכת '+tractHe+' · דף '+gematria(dafNum)+' עמוד '+(amud==='a'?'א׳':'ב׳');
    const prevRef=amud==='b'?tractEn+' '+dafNum+'a':(dafNum>2?tractEn+' '+(dafNum-1)+'b':null);
    const nextRef=amud==='a'?tractEn+' '+dafNum+'b':tractEn+' '+(dafNum+1)+'a';
    currentNavItems=[{id:0,label:'גמרא'},{id:1,label:'רש״י'},{id:2,label:'תוספות'}];
    const rashiCol='<div class="daf-side daf-rashi" id="dafRashi" data-anchor="1" aria-label="רש״י"><div class="daf-col-title">רש״י</div><p class="muted">טוען פירוש רש״י מספריא…</p></div>';
    const tosCol='<div class="daf-side daf-tosafot" id="dafTosafot" data-anchor="2" aria-label="תוספות"><div class="daf-col-title">תוספות</div><p class="muted">טוען תוספות מספריא…</p></div>';
    const gemSeg=(seg,i)=>{
      let x=esc(seg);
      x=x.replace(/^(מתני׳|גמ׳|תנא|ת״ר|איתמר|בעי|אמר)/,'<b class="daf-marker">$1</b>');
      if(i===0){const w=seg.match(/^(\S+)([\s\S]*)$/);
        if(w)return '<p><span class="daf-opening">'+esc(w[1])+'</span>'+esc(w[2])+'</p>'}
      return '<p>'+x+'</p>'};
    const gemCol='<div class="daf-main" data-anchor="0" aria-label="גמרא">'+segs.map(gemSeg).join('')+'</div>';
    const cols=amud==='a'?rashiCol+gemCol+tosCol:tosCol+gemCol+rashiCol;
    const dy=dafYomi(new Date());
    const nav=`<div class="toolbar daf-nav">
      ${prevRef?`<a class="btn" href="#/reader/${encodeURIComponent(prevRef)}?daf=1">העמוד הקודם</a>`:'<span></span>'}
      <span class="muted small">אפשר לצבוט להגדלה · לרוחב המסך נוח יותר</span>
      <a class="btn primary" href="#/reader/${encodeURIComponent(nextRef)}?daf=1">העמוד הבא</a>
    </div>`;
    return `<div class="toolbar">
      <button class="btn small ${S.layout==='daf'?'active':''}" onclick="setLayout('daf')">צורת הדף</button>
      <button class="btn small ${S.layout==='modern'?'active':''}" onclick="setLayout('modern')">מודרני</button>
      ${dy?`<a class="btn small" href="#/reader/${encodeURIComponent(dy.ref||(dy.en+' '+dy.daf+'a'))}?daf=1">דף יומי: ${esc(dy.he)} ${gematria(dy.daf)}</a>`:''}
      <button class="btn small" onclick="dafZoom(-1)" aria-label="הקטנת הדף">−</button>
      <button class="btn small" onclick="dafZoom(1)" aria-label="הגדלת הדף">+</button>
      ${readerTools(t,bm)}</div>
    ${S.layout==='daf'?`<div class="daf-wrap"><div class="daf amud-${amud}" id="dafPage" dir="rtl" style="--daf-scale:${S.dafZoom||1}">
      <div class="daf-head"><span>${esc(head)}</span><span class="daf-head-mid">צורת הדף · וילנא</span><span>${amud==='a'?'ע״א':'ע״ב'}</span></div>
      <div class="daf-cols">${cols}</div>
      <div class="daf-foot"><span>${esc(t.version||'')}</span><span>מקור: ${esc(t.source||'Sefaria')}${t.license?' · '+esc(t.license):''}</span></div></div></div>
    ${nav}`
    :`<article class="reader siddur-page book-page"><div class="page-head"><span>${esc(head)}</span><span class="page-head-mid">✦</span><span>ש״ס</span></div>
      <div class="page-title"><div class="page-orn">❦</div><h2>${esc(head)}</h2><div class="page-rule"></div></div>
      <div class="src">${esc(t.version||'')} ${t.license?'· '+esc(t.license):''} · מקור: ${esc(t.source||'Sefaria')}</div>
      <div class="text-body" id="readerBody">${body}</div><div class="page-foot">✦</div></article>
    ${nav}`}${navDrawerHTML()}`;
  }
  const mirrorBtn=opts.serviceKey==='shacharit'?`<div class="tefillin-ctas">
    ${opts.tefillinPage?'':`<button class="mirror-cta" onclick="openTefillinSeder()" aria-label="פתיחת סדר עטיפת טלית והנחת תפילין">
    <span class="mirror-cta-tx"><b>סדר הנחת תפילין</b><small>עטיפת טלית והנחת תפילין לפי הנוסח שלך — ברכות, כוונות ופרשיות קדש והיה כי יביאך.</small></span>
    <span class="mirror-cta-go">פתח ›</span></button>`}
    <button class="mirror-cta" onclick="openMirror(true)" aria-label="פתיחת מראה לתפילין עם מצלמה קדמית">
    <span class="mirror-cta-ic" aria-hidden="true"></span>
    <span class="mirror-cta-tx"><b>מראה לתפילין</b><small>המצלמה הקדמית נפתחת מיד במסגרת כסף, והסדר המלא מתחתיה. בלי הקלטה ובלי שמירה.</small></span>
    <span class="mirror-cta-go">פתח ›</span></button></div>`:'';
  const jumps=(opts.jumps||[]).length?`<div class="chips" style="margin:10px 0">${opts.jumps.map(j=>`<button class="chip" onclick="jumpToHead(${j.i})">${esc(j.he)}</button>`).join('')}</div>`:'';
  const banner=opts.banner?`<div class="notice" style="margin:10px 0">${esc(opts.banner)}</div>`:'';
  const extraChips=(opts.chips||[]).length?`<div class="chips" style="margin:10px 0">${opts.chips.map(c=>`<button class="chip" data-ref="${esc(c.ref)}" onclick="openRef(this.dataset.ref)">${esc(c.he)}</button>`).join('')}</div>`:'';
  const nusachHe=(NUSACHIM.find(n=>n[0]===S.nusach)||[])[1]||'';
  const headRight=isSiddur?nusachHe:bk.label;
  return `<div class="toolbar reader-toolbar">${readerTools(t,bm)}</div>
  <article class="reader siddur-page${isSiddur?'':' book-page'}">
  <div class="page-head"><span>${esc(heRefDisplay(t))}</span><span class="page-head-mid">✦</span><span>${esc(headRight)}</span></div>
  <div class="page-title"><div class="page-orn">❦</div><h2>${esc(heRefDisplay(t))}</h2><div class="page-rule"></div></div>
  <div class="src">${esc(t.version||'')} ${t.license?'· רישיון: '+esc(t.license):''} · מקור: ${esc(t.source||'Sefaria')}</div>
  ${mirrorBtn}${addBar}${banner}${jumps}<div class="text-body" id="readerBody">${body||'<p class="muted">אין טקסט זמין.</p>'}</div>${extraChips}
  <div class="page-foot">✦</div></article>${navDrawerHTML()}`;
}
function readerTools(t,bm){
  return `<button class="btn small" onclick="copyCurrent()"><svg><use href="#i-copy"/></svg>העתקה</button>
  <button class="btn small" onclick="downloadCurrent()"><svg><use href="#i-dl"/></svg>הורדה</button>
  <button class="btn small" onclick="shareCurrent()"><svg><use href="#i-share"/></svg>שיתוף</button>
  <button class="btn small" onclick="toggleBookmark()"><svg><use href="#i-star"/></svg>${bm?'במועדפים':'מועדף'}</button>
  <button class="btn small" aria-label="הגדלת אות" onclick="fontStep(1)">א+</button><button class="btn small" aria-label="הקטנת אות" onclick="fontStep(-1)">א−</button>
  <button class="btn small" onclick="toggleNikud()">${S.nikud?'בלי ניקוד':'עם ניקוד'}</button>
  <input class="input" style="width:170px;min-height:38px;padding:7px 11px" placeholder="חיפוש בטקסט" aria-label="חיפוש בטקסט" oninput="findInText(this.value)">`;
}
const plainSegs=()=>(currentDisplaySegs.length?currentDisplaySegs:currentText.segments).map(x=>x.startsWith('§')?'\n'+x.slice(1)+'\n':x.startsWith('¶')||x.startsWith('¤')?x.slice(1):x);
window.copyCurrent=()=>currentText&&copyText(currentText.heRef+'\n\n'+plainSegs().join('\n'));
window.downloadCurrent=()=>currentText&&download(currentText.heRef.replace(/[\\/:*?"<>|]/g,'-')+'.txt',currentText.heRef+'\n\n'+plainSegs().join('\n\n')+'\n\nמקור: '+(currentText.source||'Sefaria')+' · '+(currentText.version||''));
window.shareCurrent=()=>currentText&&shareText(currentText.heRef,plainSegs().join('\n').slice(0,3000));
window.fontStep=d=>{S.font=Math.min(34,Math.max(15,S.font+d*2));saveS();document.documentElement.style.setProperty('--read-size',S.font+'px')};
window.toggleNikud=()=>{S.nikud=!S.nikud;saveS();rerenderCurrent()};
window.setLayout=l=>{S.layout=l;saveS();rerenderCurrent()};
window.dafZoom=d=>{S.dafZoom=Math.min(1.8,Math.max(.6,Math.round(((S.dafZoom||1)+d*.15)*100)/100));saveS();
  const el=$('#dafPage');if(el)el.style.setProperty('--daf-scale',S.dafZoom)};
let pinchDist=0;
document.addEventListener('touchmove',e=>{const el=$('#dafPage');if(!el||e.touches.length!==2)return;
  const d=Math.hypot(e.touches[0].clientX-e.touches[1].clientX,e.touches[0].clientY-e.touches[1].clientY);
  if(pinchDist&&Math.abs(d-pinchDist)>24){dafZoom(d>pinchDist?1:-1);pinchDist=d}
  else if(!pinchDist)pinchDist=d},{passive:true});
document.addEventListener('touchend',()=>{pinchDist=0});
window.toggleBookmark=()=>{if(!currentText)return;let bm=store.get('bookmarks',[]);
  if(bm.some(b=>b.ref===currentText.ref))bm=bm.filter(b=>b.ref!==currentText.ref);
  else bm.unshift({ref:currentText.ref,heRef:currentText.heRef});store.set('bookmarks',bm);toast('המועדפים עודכנו');rerenderCurrent()};
function highlightNikudAware(seg,q){
  const nq=stripNikud(q);if(!nq)return esc(seg);
  let stripped='',map=[]; /* מיפוי אינדקס בלי־ניקוד -> אינדקס מקורי */
  for(let i=0;i<seg.length;i++){if(!/[\u0591-\u05C7]/.test(seg[i])){stripped+=seg[i];map.push(i)}}
  let out='',pos=0,hit;
  while((hit=stripped.indexOf(nq,pos))>=0){
    const a=map[hit],b=map[hit+nq.length-1]+1;
    out+=esc(seg.slice(pos?map[pos]:0,a))+'<mark>'+esc(seg.slice(a,b))+'</mark>';
    pos=hit+nq.length;
  }
  return out+esc(pos<map.length?seg.slice(map[pos]):'');
}
window.findInText=q=>{const el=$('#readerBody')||$('.daf-main');if(!el||!currentText)return;
  const segs=(currentDisplaySegs.length?currentDisplaySegs:currentText.segments).map(s=>S.nikud?s:stripNikud(s));
  let n=0,h=0;
  const inSiddur=!!el.closest('.siddur-page');
  el.innerHTML=segs.map(s=>s.startsWith('§')?`<h3 class="svc-head" data-head="${h++}"><span>${esc(s.slice(1))}</span></h3>`
    :s.startsWith('¶')?rubricHTML(s.slice(1))
    :s.startsWith('¤')?`<p class="inline-head">${esc(s.slice(1))}</p>`
    :inSiddur?`<p>${q&&q.length>1?highlightNikudAware(s,q):renderPrayerText(s)}</p>`
    :`<p><span class="seg-num">${gematria(++n)}</span>${q&&q.length>1?highlightNikudAware(s,q):esc(s)}</p>`).join('')};
window.jumpToHead=i=>{const el=document.querySelector(`[data-head="${i}"]`);
  if(el)el.scrollIntoView({block:'start'})};
async function openRef(ref,opts,viaRoute){
  if(String(ref).startsWith('service:')){const parts=String(ref).split(':');
    if(parts[2]&&parts[2]!==S.nusach){S.nusach=parts.slice(2).join(':');saveS()}
    const go=()=>openService(parts[1],currentPrayerInfo());
    if(!sidLeaves.length){loadSiddurTree().then(go);return}
    go();return}
  if(!viaRoute)beginInPlaceScreen('reader');
  const token=navToken;
  $('#app').innerHTML='<div class="spin"></div><p class="center muted">טוען טקסט…</p>';
  try{const t=await sefariaText(ref);if(token!==navToken)return;lastReader={t,opts:opts||{}};
    $('#app').innerHTML=readerHTML(t,opts||{});window.scrollTo(0,0);if(opts&&opts.daf){loadDafCommentary(ref);loadMishnahCommentary(ref)}}
  catch(e){if(token!==navToken)return;const b=Object.values(DATA.bundled).find(x=>x.ref===ref);
    if(b){const t={ref:b.ref,heRef:b.heRef,version:b.version,license:b.license,segments:b.segments,source:'מצורף · Sefaria'};
      lastReader={t,opts:opts||{}};$('#app').innerHTML=readerHTML(t,opts||{});window.scrollTo(0,0);return}
    $('#app').innerHTML=`<div class="notice"><b>לא הצלחתי לטעון את הטקסט.</b><br>ייתכן שאין חיבור לאינטרנט והטקסט עוד לא נשמר במכשיר. נסה שוב כשיש חיבור — אחרי טעינה ראשונה הוא יישמר לקריאה לא מקוונת.<br><br><a class="btn" target="_blank" rel="noopener" href="https://www.sefaria.org/${encodeURIComponent(ref)}">פתיחה בספריא</a></div>`}
}
window.openRef=openRef;
async function loadDafCommentary(ref){
  const token=navToken;
  for(const [id,prefix,label] of [['dafRashi','Rashi on ','רש״י'],['dafTosafot','Tosafot on ','תוספות']]){
    const el=document.getElementById(id);if(!el)continue;
    try{const t=await sefariaText(prefix+ref);if(token!==navToken)return;
      el.innerHTML='<div class="daf-col-title">'+label+'</div>'+t.segments.map(x=>{
        const seg=S.nikud?x:stripNikud(x);
        const dm=seg.match(/^([^.\-–]{2,60}[.\-–])\s*([\s\S]*)$/);
        return dm?'<p><b class="daf-dibur">'+esc(dm[1])+'</b> '+esc(dm[2])+'</p>':'<p>'+esc(seg)+'</p>'}).join('');
    }catch(e){el.innerHTML='<div class="daf-col-title">'+label+'</div><p class="muted">הפירוש ייטען כשיש חיבור לאינטרנט, ואז יישמר במכשיר.</p>'}
  }
}

async function loadMishnahCommentary(ref){
  const m=String(ref).match(/^Mishnah\s+(.+?)\s+(\d+)$/);if(!m)return;
  const token=navToken;
  for(const [id,prefix,label] of [['mishBart','Bartenura on Mishnah ','רע״ב · ברטנורא'],['mishRambam','Rambam on Mishnah ','רמב״ם']]){
    const el=document.getElementById(id);if(!el)continue;
    try{const t=await sefariaText(prefix+m[1]+' '+m[2]);if(token!==navToken)return;
      el.innerHTML='<div class="daf-col-title">'+label+'</div>'+t.segments.map((x,i)=>{
        const seg=S.nikud?x:stripNikud(x);
        return '<p><b class="daf-dibur">'+gematria(i+1)+'.</b> '+esc(seg)+'</p>'}).join('')+
        '<p class="muted small">'+esc(t.version||'')+(t.license?' · '+esc(t.license):'')+'</p>';
    }catch(e){el.innerHTML='<div class="daf-col-title">'+label+'</div><p class="muted">הפירוש ייטען כשיש חיבור לאינטרנט, ואז יישמר במכשיר.</p>'}
  }
}

/* ---------- Views ---------- */
const app=$('#app');
function card(href,icon,title,desc){return `<a class="card" href="${href}"><div class="ic"><svg><use href="#${icon}"/></svg></div><h3>${title}</h3><p>${desc}</p></a>`}
function dailyCard(onclick,icon,title,desc){return `<button class="card daily-card" onclick="${onclick}"><div class="ic"><svg><use href="#${icon}"/></svg></div><h3>${title}</h3><p>${desc}</p></button>`}
async function viewHome(){
  const now=new Date(), z=computeZmanim(now,S.lat,S.lon,S.tz,S);
  const next=z&&z.find(x=>x.time>now);
  const dy=dafYomi(now);
  const prayerInfo=currentPrayerInfo(now);
  app.innerHTML=`
  <section class="hero"><div class="kicker">התפילה של עכשיו · ${esc(hebrewDate(now))}</div>
    <h1>${esc(prayerInfo.he)}</h1>
    
    <div class="hero-meta" id="heroMeta">
      <span class="pill">פרשה: <b id="parsha">טוען…</b></span>
      <span class="pill">דף יומי: <b>${dy?esc(dy.he)+' '+gematria(dy.daf):'—'}</b></span>
      ${next?`<span class="pill">הזמן הבא: <b>${esc(next.name)} ${fmtTime(next.time)}</b> · <span class="countdown" data-count="${next.time.getTime()}"></span></span>`:''}
    </div>
    <div class="toolbar"><button class="btn primary" onclick="location.hash='#/siddur';setTimeout(openCurrentPrayer,350)">פתח תפילה</button>
    <a class="btn" href="#/reader/${encodeURIComponent(dy?dy.ref:'Berakhot 2a')}?daf=1">לדף היומי</a>
</div>
  </section>
  <h2 class="section-title">היום שלך</h2>
  <div class="grid daily-grid">
    ${dailyCard("openDailyPrayer('שחרית')",'i-book','שחרית','ברכות השחר · פסוקי דזמרה · עמידה')}
    ${dailyCard("openDailyPrayer('מנחה')",'i-book','מנחה','אשרי · עמידה · תחנון')}
    ${dailyCard("openDailyPrayer('ערבית')",'i-book','ערבית','קריאת שמע וברכותיה · עמידה')}
    ${dailyCard("openTefillinSeder()",'i-star','סדר הנחת תפילין','טלית ותפילין לפי הנוסח שלך')}
    ${dailyCard("openMirror(true)",'i-star','מראה לתפילין','עם הסדר המלא מתחתיה')}
    ${dailyCard("openDaily('hashachar')",'i-book','ברכות השחר','מודה אני · אשר יצר · ברכות התורה')}
    ${dailyCard("openDaily('hamazon')",'i-book','ברכת המזון','עם זימון והרחמן')}
    ${dailyCard("openDaily('hanehenin')",'i-book','ברכות הנהנין','לפני האוכל ואחריו')}
    ${dailyCard("openDaily('derech')",'i-pin','תפילת הדרך','לפני יציאה לדרך')}
    ${dailyCard("openDaily('shemaBed')",'i-book','קריאת שמע על המיטה','סדר הלילה המלא')}
    ${card('#/zmanim','i-clock','זמני היום','לפי מיקום')}
    ${card('#/synagogues','i-pin','מניינים קרובים','בתי כנסת עם זמנים')}
  </div>
  <h2 class="section-title">הבית שלך</h2>
  <div class="grid">
    ${card('#/siddur','i-book','סידור','כל הנוסחים')}
    ${card('#/library','i-book','ספרייה','תנ״ך · ש״ס · הלכה')}
    ${card('#/calendar','i-cal','לוח עברי','חגים, מועדים וראשי חודשים')}
    ${card('#/extras','i-star','כלים נוספים','מצפן, תהילים, יארצייט')}
    ${card('#/about','i-dl','אודות ועדכונים','גרסה ועדכון')}
  </div>
  <h2 class="section-title">זמני היום</h2>
  <div class="card">${z?`<table class="zman-table">${z.slice(0,8).map(x=>`<tr class="${next&&x.name===next.name?'next':''}"><td>${esc(x.name)}</td><td class="time">${fmtTime(x.time)}</td></tr>`).join('')}</table>
  <p class="muted small">מיקום: ${esc(DATA.cities[S.city]?DATA.cities[S.city][0]:'מותאם אישית')} · <a href="#/zmanim" style="color:var(--gold2)">כל הזמנים והשיטות</a></p>`:'<p>לא ניתן לחשב זמנים למיקום זה.</p>'}</div>
  <div id="recentBox"></div>
  <p class="footer">מקורות פתוחים, עם ציון מקור ורישיון.</p>`;
  tickCountdown();
  const cal=await calendars(now);
  const par=(cal&&cal.calendar_items||[]).find(i=>(i.title&&i.title.he||'').includes('פרשת'));
  const el=$('#parsha'); if(el)el.textContent=par&&par.displayValue?(par.displayValue.he||'—'):'—';
  const recent=store.get('recent',[]);
  if(recent.length)$('#recentBox').innerHTML=`<h2 class="section-title">המשך קריאה</h2><div class="list">${recent.slice(0,5).map(r=>`<a class="row" href="#/reader/${encodeURIComponent(r.ref)}"><span class="grow"><b>${esc(heRefDisplay(r))}</b></span><span class="chev">‹</span></a>`).join('')}</div>`;
}
function tickCountdown(){const el=document.querySelector('[data-count]');if(!el)return;
  const upd=()=>{const ms=+el.dataset.count-Date.now();
    if(ms<0||!document.contains(el)){el.textContent='';clearInterval(tickCountdown._i);return}
    const h=Math.floor(ms/3600e3),m=Math.floor(ms%3600e3/60e3);el.textContent='בעוד '+(h?h+' שעות ':'')+m+' דק׳'};
  upd();clearInterval(tickCountdown._i);tickCountdown._i=setInterval(upd,30000)}

/* Siddur */
const SID_SECTIONS=[['שחרית','Shacharit'],['מנחה','Mincha'],['ערבית','Maariv'],
 ['סדר הנחת תפילין','Tefillin'],['מראה לתפילין','Tefillin Mirror'],['ברכות השחר','Morning Blessings'],
 ['ברכת המזון','Birkat Hamazon'],['ברכות הנהנין','Blessings on Foods'],['מעין שלוש','Al Hamichya'],
 ['בורא נפשות','Borei Nefashot'],['אשר יצר','Asher Yatzar'],['תפילת הדרך','Traveler'],
 ['קריאת שמע על המיטה','Bedtime Shema'],['קידוש לבנה','Kiddush Levanah'],
 ['שבע ברכות','Sheva Brachot'],['ברית מילה','Brit Milah'],['תיקון חצות','Tikkun Chatzot'],
 ['קבלת שבת','Kabbalat Shabbat'],['מוסף','Musaf']];
/* ---------- התפילה של עכשיו: יום + זמנים + לוח עברי ---------- */
const DOW_HE=['יום ראשון','יום שני','יום שלישי','יום רביעי','יום חמישי','יום שישי','שבת'];
function hebrewDayKind(date){
  const h=hebrewParts(date);if(!h)return{};
  const {day:d,month:m}=h;
  const is=(mm,dd)=>m===mm&&d===dd;
  /* תעניות ציבור (עם דחייה כשחל בשבת) */
  let fast=null;
  if(is('Tevet',10))fast={name:'צום עשרה בטבת',selichot:'עשרה בטבת'};
  else if(is('Tamuz',17)||is('Tammuz',17))fast={name:'צום שבעה עשר בתמוז',selichot:'שבעה עשר בתמוז'};
  else if(is('Tishri',3)&&date.getDay()!==6)fast={name:'צום גדליה',selichot:'גדליה'};
  else if(is('Tishri',4)&&date.getDay()===0)fast={name:'צום גדליה (נדחה)',selichot:'גדליה'};
  else if((is('Adar',13)||is('Adar II',13))&&date.getDay()!==6)fast={name:'תענית אסתר',selichot:'אסתר'};
  else if((is('Adar',11)||is('Adar II',11))&&date.getDay()===4)fast={name:'תענית אסתר (מוקדמת)',selichot:'אסתר'};
  else if(is('Av',9)&&date.getDay()!==6)fast={name:'תשעה באב',selichot:''};
  else if(is('Av',10)&&date.getDay()===0)fast={name:'תשעה באב (נדחה)',selichot:''};
  const yomTov=(m==='Tishri'&&(d===1||d===2))?'ראש השנה':
    is('Tishri',10)?'יום הכיפורים':
    is('Tishri',15)?'סוכות':is('Tishri',22)?'שמיני עצרת ושמחת תורה':
    is('Nisan',15)?'פסח':is('Nisan',21)?'שביעי של פסח':
    is('Sivan',6)?'שבועות':null;
  const cholHaMoed=((m==='Tishri'&&d>=16&&d<=21)||(m==='Nisan'&&d>=16&&d<=20))&&!yomTov;
  const roshChodesh=(d===30)||(d===1&&m!=='Tishri');
  let chanukah=false;
  for(let k=0;k<8;k++){const p=hebrewParts(new Date(date.getTime()-k*864e5));
    if(p&&p.month==='Kislev'&&p.day===25){chanukah=true;break}}
  const purim=((m==='Adar'||m==='Adar II')&&(d===14||d===15));
  const aseret=m==='Tishri'&&d>=1&&d<=10;
  const roshHashana=m==='Tishri'&&(d===1||d===2);
  const yomKippur=is('Tishri',10);
  const sukkot=m==='Tishri'&&d>=15&&d<=21;
  const shemini=is('Tishri',22);
  const pesach=m==='Nisan'&&d>=15&&d<=21;
  const shavuot=is('Sivan',6);
  /* משיב הרוח ממוסף שמיני עצרת עד מוסף פסח; ותן טל ומטר בארץ מז׳ חשון עד פסח */
  const winterMonths=['Heshvan','Kislev','Tevet','Shevat','Adar','Adar I','Adar II'];
  const winter=(m==='Tishri'&&d>=22)||winterMonths.includes(m)||(m==='Nisan'&&d<=14);
  const rain=(m==='Heshvan'&&d>=7)||['Kislev','Tevet','Shevat','Adar','Adar I','Adar II'].includes(m)||(m==='Nisan'&&d<=14);
  const noTachanun=roshChodesh||chanukah||purim||cholHaMoed||!!yomTov||m==='Nisan'||
    is('Iyar',18)||is('Av',15)||is('Shevat',15)||(m==='Sivan'&&d>=1&&d<=12)||
    is('Elul',29)||is('Tishri',9)||is('Tishri',23)||is('Nisan',22)||
    is('Sivan',7)||is('Iyar',14)||is('Av',9)||is('Av',10);
  return{h,fast,yomTov,cholHaMoed,roshChodesh,chanukah,purim,aseret,roshHashana,
    yomKippur,sukkot,shemini,pesach,shavuot,winter,rain,noTachanun};
}

/* ===== תוספות לפי זמן: רצה / יעלה ויבוא / על הניסים / עננו / עונה =====
   הסידור המודפס מכיל את כל התוספות עם הוראה קטנה; כאן מציגים בגוף
   הטקסט רק את מה שרלוונטי היום (לוח עברי + יום + שעה), והשאר נגיש
   במתגים ידניים בראש העמוד — למשל סעודה שהתחילה בשבת ונמשכה למוצאי
   שבת, או שבע ברכות. קטע שלא זוהה בוודאות לא נמחק. */
let addOverrides={},addOverrideDate='';
const ADD_LABELS={shabbat:'שבת · רצה',roshChodesh:'ראש חודש',cholHaMoed:'חול המועד',
  yomTov:'יום טוב',chanukah:'חנוכה · על הניסים',purim:'פורים · על הניסים',
  fast:'צום · עננו',aseret:'עשרת ימי תשובה',sheva:'חתן / שבע ברכות',
  tachanun:'תחנון',winter:'משיב הרוח',rain:'ותן טל ומטר'};
function additionsContext(now,serviceKey){
  now=now||new Date();
  const dateKey=now.getFullYear()+'-'+now.getMonth()+'-'+now.getDate();
  if(addOverrideDate!==dateKey){addOverrides={};addOverrideDate=dateKey}
  let kind=hebrewDayKind(now);const dow=now.getDay();
  const z=computeZmanim(now,S.lat,S.lon,S.tz,S);
  const get=n=>{const x=z&&z.find(v=>v.name.includes(n));return x?x.time:null};
  const sunset=get('שקיעה'),tzeit=get('צאת הכוכבים');
  /* גבול יום עברי בערבית: אחרי שקיעה היום העברי הבא כבר התחיל —
     יעלה ויבוא בליל ראש חודש, לא במוצאיו; על הניסים, עננו, עומר */
  if(/maariv|kabbalat|motzei/.test(serviceKey||'')&&sunset&&now>=sunset)
    kind=hebrewDayKind(new Date(now.getTime()+864e5));
  const h=kind.h||{};
  /* שבת לעניין רצה: מכניסת שבת בערב שבת עד צאת שבת */
  const shabbat=(dow===6&&(!tzeit||now<tzeit))||(dow===5&&sunset&&now>=sunset);
  const motzeiShabbat=dow===6&&tzeit&&now>=tzeit;
  const base={shabbat,roshChodesh:!!kind.roshChodesh,cholHaMoed:!!kind.cholHaMoed,
    yomTov:!!kind.yomTov,chanukah:!!kind.chanukah,purim:!!kind.purim,
    fast:!!kind.fast,aseret:!!kind.aseret,sukkot:!!kind.sukkot,
    roshHashana:!!kind.roshHashana,pesach:!!kind.pesach,shavuot:!!kind.shavuot,
    shemini:!!kind.shemini,yomKippur:!!kind.yomKippur,winter:!!kind.winter,
    rain:!!kind.rain,sheva:false,
    tachanun:!kind.noTachanun&&dow!==6};
  const ctx=Object.assign({},base,addOverrides);
  ctx.yaaleh=ctx.roshChodesh||ctx.cholHaMoed||ctx.yomTov;
  ctx.alHanissim=ctx.chanukah||ctx.purim;
  ctx.summer=!ctx.winter;ctx.dry=!ctx.rain;
  ctx.noTachanun=!ctx.tachanun;
  ctx.tishaBAv=!!(kind.fast&&/תשעה באב/.test(kind.fast.name||''));ctx.motzeiShabbat=motzeiShabbat;ctx.dow=dow;ctx.kind=kind;ctx.h=h;
  ctx.dayName=ctx.roshChodesh?'ראש החדש':ctx.pesach?'חג המצות':ctx.sukkot?'חג הסכות':
    ctx.shemini?'שמיני עצרת':ctx.roshHashana?'הזכרון':ctx.shavuot?'חג השבעות':
    ctx.yomKippur?'הכפורים':'';
  /* הקשר התפילה עצמה: ברכת כהנים רק בשחרית/מוסף/מנחת תענית/נעילה,
     לא במנחה רגילה ולא בערבית. שים שלום באשכנז רק כשיש ברכת כהנים,
     אחרת שלום רב; עדות המזרח/ספרד/חב״ד שים שלום בכל עמידה.
     תחנון רק בשחרית/מנחת חול, לא בערבית/מוסף/שבת/ערב שבת. */
  let svc=serviceKey||'';
  /* פתיחת עמידה/חלק בודד בלי הקשר: לפי התפילה של עכשיו, לא ברירת
     מחדל שמציגה ברכת כהנים ותחנון במנחה של ערב שבת (צילומי 25.12). */
  if(!svc){try{const k=currentPrayerInfo(now).key;
    svc=k==='shema-bed'||k==='tikkun'?'maariv':k==='selichot'?'shacharit':k||'mincha'}catch(e){svc='mincha'}}
  ctx.service=svc||null;ctx.nusach=S.nusach;
  const isShacharit=/shacharit/.test(svc),isMincha=/mincha/.test(svc),
    isMaariv=/maariv|kabbalat|motzei/.test(svc),isMusaf=svc==='musaf',
    isNeilah=svc==='neilah',shabbatSvc=/shabbat|kabbalat/.test(svc);
  ctx.birkatKohanim=isShacharit||isMusaf||isNeilah||(svc==='mincha'&&!!ctx.fast);
  ctx.simShalom=/Ashkenaz/.test(S.nusach)?ctx.birkatKohanim:true;
  /* תחנון רק שחרית/מנחת חול ביום תחנון: לא ערב שבת במנחה, לא שבת,
     לא ערבית/מוסף/נעילה/ראש חודש/יום טוב (noTachanun כבר בבסיס). */
  if(addOverrides.tachanun===undefined){
    const tachSvc=(isShacharit&&dow!==6)||(svc==='mincha'&&dow!==5&&dow!==6);
    if(!tachSvc||isMaariv||isMusaf||isNeilah||shabbatSvc||ctx.shabbat)ctx.tachanun=false;
  }
  ctx.noTachanun=!ctx.tachanun;
  /* שדות יום לביקורת הסידור: שיר של יום, הלל, קריאת התורה, ברכי נפשי,
     לדוד ה׳ אורי (אלול–הושענא רבא), ספירת העומר, שבת מברכין */
  const hm=h.month,hd=h.day;
  ctx.elulSeason=hm==='Elul'||(hm==='Tishri'&&hd<=21);
  ctx.omer=(hm==='Nisan'&&hd>=16)||hm==='Iyar'||(hm==='Sivan'&&hd<=5);
  ctx.monThu=dow===1||dow===4;
  /* תחנון ארוך (והוא רחום / אל מלך / אנשי אמונה) רק שחרית שני וחמישי
     ביום שאומרים בו תחנון. בראשון/שלישי/רביעי/ששי ובמנחה — תחנון קצר
     בלבד. קריאת התורה בשחרית: שני, חמישי, שבת, ראש חודש, חול המועד,
     יום טוב, חנוכה, פורים ותענית ציבור. */
  ctx.longTachanun=!!(ctx.monThu&&ctx.tachanun&&svc==='shacharit'&&!(kind&&kind.noTachanun));
  ctx.torahDay=ctx.monThu||dow===6||ctx.roshChodesh||ctx.cholHaMoed||ctx.yomTov||ctx.fast||ctx.chanukah||ctx.purim;
  ctx.hallelDay=(ctx.roshChodesh||ctx.chanukah||ctx.cholHaMoed||ctx.yomTov)&&!ctx.roshHashana&&!ctx.yomKippur;
  ctx.musafDay=ctx.shabbat||ctx.roshChodesh||ctx.cholHaMoed||ctx.yomTov;
  ctx.mevarchim=false;ctx.fastSoon=false;
  for(let k=1;k<=7;k++){
    const kd=hebrewDayKind(new Date(now.getTime()+k*864e5));
    if(dow===6&&kd.roshChodesh&&!ctx.roshChodesh)ctx.mevarchim=true;
    if(kd.fast)ctx.fastSoon=true;
  }
  return ctx;
}
function condActive(key,ctx){
  if(key==='yaaleh')return ctx.yaaleh;
  if(key==='alHanissim')return ctx.alHanissim;
  if(key==='ytShabbat')return ctx.yomTov&&ctx.shabbat;
  if(key==='rhShabbat')return ctx.roshHashana&&ctx.shabbat;
  if(key==='weekday')return !ctx.shabbat&&!ctx.yomTov;
  if(key==='noTachanun')return ctx.noTachanun;
  if(key==='tishaBAv')return !!ctx.tishaBAv;
  if(key==='notAseret')return !ctx.aseret;
  if(key==='musafDay')return ctx.shabbat||ctx.roshChodesh||ctx.cholHaMoed||ctx.yomTov;
  if(key==='birkatKohanim')return ctx.birkatKohanim!==false;
  if(key==='simShalom')return ctx.simShalom!==false;
  if(key==='shalomRav')return ctx.simShalom===false;
  if(key==='motzei')return !!ctx.motzeiShabbat;
  if(key==='elul')return !!ctx.elulSeason;
  if(key==='omer')return !!ctx.omer;
  if(key==='outsideIsrael')return false; /* האפליקציה מכוונת לארץ; ברוך ה׳ לעולם לא נאמר בארץ */
  if(key==='occasion')return false; /* בית האבל וכדומה: לא ברירת מחדל */
  return !!ctx[key];
}
/* הוראה קטנה שמקדימה תוספת מותנית */
function rubricCondition(t){
  if(t.length>130)return null;
  if(/^ב(ראשון|שני|שלישי|רביעי|חמישי|שישי|ששי) בשבת/.test(t))return null; /* שיר של יום */
  if(/^היום יום (ראשון|שני|שלישי|רביעי|חמישי|ששי|שישי)/.test(t))return null;
  if(/^מזמור ליום (ראשון|שני|שלישי|רביעי|חמישי|ששי|שישי)/.test(t))return null;
  if(/^בחול/.test(t))return'weekday';
  const has=(...ws)=>ws.some(w=>t.includes(w));
  if(/ברכת כהנים/.test(t)&&/שחרית|מוסף|תענית|צום|נעילה/.test(t))return'birkatKohanim';
  if(/אין ברכת כהנים|לאו ברכת כהנים/.test(t))return'birkatKohanim';
  if(/שלום רב/.test(t)&&/מנחה|ערבית/.test(t))return'shalomRav';
  if(/שים שלום/.test(t)&&/שחרית|מוסף/.test(t))return'simShalom';
  if(/יום טוב שחל בשבת|יו"ט שחל בשבת/.test(t))return'ytShabbat';
  if(/ראש השנה שחל בשבת/.test(t))return'rhShabbat';
  if(/שאין בו תחנון|שאין אומרים בו תחנון|אין בו תחנון/.test(t))return'noTachanun';
  if(/שיש בו תחנון|שאומרים בו תחנון/.test(t))return'tachanun';
  if(has('אין אומרים בו תחנון','אין אומרים תחנון'))return'noTachanun';
  if(has('אומרים בו תחנון'))return'tachanun';
  if(has('חנוכה ופורים','חנוכה ובפורים'))return'alHanissim';
  if(has('ראש חודש ובחול המועד','ראש חדש ביום טוב ובחול המועד','ראש חודש ובחול','בראש חדש ובחול'))return'yaaleh';
  if(has('בעשי"ת','בעשרת ימי תשובה'))return'aseret';
  if(has('בימות החמה','בקיץ'))return'summer';
  if(has('בימות הגשמים'))return'rain';
  if(has('בחורף'))return'winter';
  if(/^(במוצאי שבת|למוצאי שבת)/.test(t))return'motzei';
  if(/מחוץ לארץ|בחוץ לארץ|outside of israel/i.test(t))return'outsideIsrael';
  if(/מר"ח אלול|מראש חודש אלול|מראש חדש אלול|באלול/.test(t))return'elul';
  if(/ספירת העומר|לספור העומר/.test(t))return'omer';
  if(/^בבית האבל/.test(t))return'occasion';
  if(has('בחנוכה','לחנוכה'))return'chanukah';
  if(has('בפורים','לפורים'))return'purim';
  if(has('בראש חודש','בראש חדש','בר"ח','בראש החדש','בליל ראש חודש','בליל ראש חדש','ראש חודש אומרים','בראש חודש אומרים'))return'roshChodesh';
  if(has('בחול המועד'))return'cholHaMoed';
  if(has('בראש השנה','ברה"ש','בראש השנה:'))return'roshHashana';
  if(has('בסוכות','בסכות'))return'sukkot';
  if(has('בפסח'))return'pesach';
  if(has('בשבועות'))return'shavuot';
  if(has('בשמיני'))return'shemini';
  if(has('ביו"ט','ביום טוב','במועדים','במועד'))return'yomTov';
  if(has('מנחת תשעה באב','בתשעה באב'))return'tishaBAv';
  if(has('בתענית','בצום'))return'fast';
  if(has('בשבת','לשבת'))return'shabbat';
  if(/^בחול/.test(t))return'weekday';
  return null;
}
/* קטע תוכן שמזהה את עצמו כתוספת מותנית */
function contentCondition(t){
  if(/^רצה והחליצנו/.test(t))return'shabbat';
  if(/^אלהינו ואלהי אבותינו,? יעלה ויבא/.test(t))return'yaaleh';
  if(/^(בראש חודש|בראש חדש|בחול המועד)[^:]*אומרים:? אלהינו ואלהי אבותינו,? יעלה ויבא/.test(t))return'yaaleh';
  if(/^זכרנו יהוה אלהינו בו לטובה/.test(t)||/^לרחם בו עלינו ולהושיענו\.? זכרנו/.test(t))return'yaaleh';
  if(/^(ו?על הנסים|על הנסים) ועל הפרקן/.test(t))return'alHanissim';
  if(/בימי מתתיהו|בימי מתתיה /.test(t))return'chanukah';
  if(/בימי מרדכי ואסתר/.test(t))return'purim';
  if(/^זכרנו לחיים/.test(t)||/^מי כמוך אב הרחמן/.test(t)||
     /^וכתוב לחיים/.test(t)||/^בספר חיים ברכה/.test(t))return'aseret';
  if(/^ברוך אתה יהוה המלך הקדוש/.test(t)||/^ברוך אתה יהוה המלך המשפט/.test(t))return'aseret';
  if(/^ברוך אתה יהוה האל הקדוש/.test(t))return'notAseret';
  if(/^ברוך אתה יהוה מלך אהב צדקה ומשפט/.test(t))return'notAseret';
  if(t==='מוריד הטל:'||t==='מוריד הטל')return'summer';
  if(/^משיב הרוח ומוריד הגשם:?$/ .test(t)||t==='משיב הרוח ומוריד הגשם:')return'winter';
  if(t==='טל ומטר לברכה'||t==='טל ומטר לברכה:')return'rain';
  if(t==='ברכה'||t==='ברכה:')return'dry';
  if(/^נחם יהוה אלהינו את אבילי ציון/.test(t))return'tishaBAv';
  if(/^עננו (יהוה|ה'|יי) עננו/.test(t))return'fast';
  if(/^על ?נהרות בבל/.test(t))return'tachanun';
  if(/^שיר המעלות בשוב/.test(t))return'noTachanun';
  if(/הרחמן הוא ינחילנו (יום|עולם) שכלו שבת/.test(t))return'shabbat';
  if(/הרחמן הוא יחדש עלינו את החדש/.test(t))return'roshChodesh';
  if(/הרחמן הוא ינחילנו יום שכלו טוב/.test(t))return'yomTov';
  if(/הרחמן הוא יחדש עלינו את השנה/.test(t))return'roshHashana';
  if(/הרחמן הוא יקים לנו את ?סכת/.test(t)||/הרחמן הוא יזכנו לישב בסכת/.test(t))return'sukkot';
  if(/הרחמן הוא יגיענו למועדים/.test(t))return'yomTov';
  /* ברכות פיצוי בסוף ברכת המזון */
  if(/אשר נתן שבתות/.test(t)&&/ימים טובים/.test(t)&&/לזכרון/.test(t))return'rhShabbat';
  if(/אשר נתן שבתות/.test(t)&&/ימים טובים/.test(t))return'ytShabbat';
  if(/אשר נתן שבתות/.test(t))return'shabbat';
  if(/אשר נתן ראשי חדשים/.test(t))return'roshChodesh';
  if(/אשר נתן ימים טובים/.test(t)&&/לזכרון/.test(t))return'roshHashana';
  if(/אשר נתן ימים טובים/.test(t))return'yomTov';
  if(/^לשבת שבתות/.test(t))return'shabbat';
  if(/^לראש חודש/.test(t))return'roshChodesh';
  if(/^לראש השנה/.test(t))return'roshHashana';
  if(/^לשלש רגלים/.test(t))return'yomTov';
  if(t.length<90&&/משיב הרוח ומוריד הטל:?$/ .test(t))return'summer';
  if(t.length<90&&/משיב הרוח ומוריד הגשם:?$/ .test(t))return'winter';
  if(/^בעשי"ת:? (זכרנו|וכתוב|בספר)/.test(t))return'aseret';
  if(/^בתשעה באב אומרים:? נחם/.test(t))return'tishaBAv';
  return null;
}
/* שורת שם היום בתוך יעלה ויבא */
function dayNameLineKey(t){
  if(t.length>90)return null;
  if(/^(לר"ח|בראש חדש|בראש חודש)[:\s]/.test(t)&&/ראש (ה)?חדש/.test(t))return'roshChodesh';
  if(/^(לפסח|בפסח)[:\s]/.test(t))return'pesach';
  if(/^(לסכות|בסוכות|בסכות)[:\s]/.test(t))return'sukkot';
  if(/^(לש"ע|בשמיני עצרת)[:\s]/.test(t))return'shemini';
  if(/^(לר"ה|בראש השנה)[:\s]/.test(t))return'roshHashana';
  if(/^בשבועות[:\s]/.test(t))return'shavuot';
  if(/הכפורים/.test(t)&&t.length<40)return'yomKippur';
  return null;
}
function isHalachaNote(t){
  /* הערה הלכתית: הוראה/דין טעויות/ציטוט מקור — לא נוסח תפילה.
     כל הערה כזו מוצגת רק בגופן הקטן הכתום (rubric), לעולם לא בגופן התפילה. */
  if(/^(אין נופלין|אין אומרים|נופלין על פניהם|אין תחנון|אין ברכת כהנים|במנחה אין|הכהנים |נשיאת כפים|אם שכח|שכח לומר|שכח ולא אמר|שכח ואמר|טעה ולא אמר|טעה ואמר|אם לא אמר|אם טעה|דיני שכחה|אם שכח לומר|בחנוכה ופורים אומרים|בעשי"ת אומרים|בעשרת ימי תשובה אומרים|כשיגיע שליח ציבור|כשאומר|כשכורע|כשהוא כורע|כשיגיע|דין |הערה[: ]|יש אומרים ש|אין מחזירין|ואין מחזירין|אינו חוזר|חוזר ואומר|אם נזכר|ואם נזכר|אם סיים|ואם סיים|ביחיד אינו|בציבור אומר|החזן אומר|הקהל עונים)/.test(t))return true;
  if(/\((שו"ע|שולחן ערוך|דה"ח|חיי אדם|אבודרהם|סי'|סימן|משנה ברורה|בא"ח|בן איש חי|כה"ח|רמ"א|ט"ז|מג"א|ערוך השולחן|קיצור)/.test(t))return true;
  if(/(אינו חוזר|מחזירין אותו|אין מחזירין|תוך כדי דבור|כדי דיבור|הוי הפסק|אינו הפסק|צריך לחזור|חייב לחזור|לא יחזור|יחזור לראש)/.test(t)&&
     !/^(ברוך אתה|יהי רצון|אלהינו|רבונו)/.test(t))return true;
  if(/^(בכל השנה אם|בשאר ימות השנה אם|בימות החמה|בימות הגשמים)/.test(t)&&/(אמר|שכח|טעה|חוזר)/.test(t))return true;
  return false;
}
/* ---------- תפילה אישית ופסוקי שם ---------- */
const NAME_VERSES={'א':'אשרי תמימי דרך ההלכים בתורת יהוה','ב':'במה יזכה נער את ארחו לשמר כדברך',
'ג':'גמל על עבדך אחיה ואשמרה דברך','ד':'דבקה לעפר נפשי חיני כדברך','ה':'הורני יהוה דרך חקיך ואצרנה עקב',
'ו':'ויבאני חסדך יהוה תשועתך כאמרתך','ז':'זכר דבר לעבדך על אשר יחלתני','ח':'חלקי יהוה אמרתי לשמר דבריך',
'ט':'טוב עשית עם עבדך יהוה כדברך','י':'ידיך עשוני ויכוננוני הבינני ואלמדה מצותיך','כ':'כלתה לתשועתך נפשי לדברך יחלתי',
'ל':'לעולם יהוה דברך נצב בשמים','מ':'מה אהבתי תורתך כל היום היא שיחתי','נ':'נר לרגלי דברך ואור לנתיבתי',
'ס':'סעפים שנאתי ותורתך אהבתי','ע':'עשיתי משפט וצדק בל תניחני לעשקי','פ':'פלאות עדותיך על כן נצרתם נפשי',
'צ':'צדיק אתה יהוה וישר משפטיך','ק':'קראתי בכל לב ענני יהוה חקיך אצרה','ר':'ראה עניי וחלצני כי תורתך לא שכחתי',
'ש':'שרים רדפוני חנם ומדברך פחד לבי','ת':'תבא רנתי לפניך יהוה כדברך הבינני'};
const TANAKH_NAME_VERSES={"אא": ["אָנָּ֣א יְ֭הֹוָה הוֹשִׁ֘יעָ֥ה נָּ֑א אָנָּ֥א יְ֝הֹוָ֗ה הַצְלִ֘יחָ֥ה נָּֽא׃", "תהלים 118:25"], "אב": ["אֹהֵ֣ב יְ֭הֹוָה שַׁעֲרֵ֣י צִיּ֑וֹן מִ֝כֹּ֗ל מִשְׁכְּנ֥וֹת יַעֲקֹֽב׃", "תהלים 87:2"], "אג": ["אִם־שׁ֭וֹט יָמִ֣ית פִּתְאֹ֑ם לְמַסַּ֖ת נְקִיִּ֣ם יִלְעָֽג׃", "איוב 9:23"], "אד": ["אַיֶּ֥לֶת אֲהָבִ֗ים וְֽיַ֫עֲלַת־חֵ֥ן דַּ֭דֶּיהָ יְרַוֻּ֣ךָ בְכׇל־עֵ֑ת בְּ֝אַהֲבָתָ֗הּ תִּשְׁגֶּ֥ה תָמִֽיד׃", "משלי 5:19"], "אה": ["אִם־תַּעֲשֵׂ֨ה עִמָּ֜נוּ רָעָ֗ה כַּאֲשֶׁר֙ לֹ֣א נְגַֽעֲנ֔וּךָ וְכַאֲשֶׁ֨ר עָשִׂ֤ינוּ עִמְּךָ֙ רַק־ט֔וֹב וַנְּשַׁלֵּֽחֲךָ֖ בְּשָׁל֑וֹם אַתָּ֥ה עַתָּ֖ה בְּר֥וּךְ יְהֹוָֽה׃", "בראשית 26:29"], "או": ["אִם־כֹּ֥ה יֹאמַ֛ר ט֖וֹב שָׁל֣וֹם לְעַבְדֶּ֑ךָ וְאִם־חָרֹ֤ה יֶחֱרֶה֙ ל֔וֹ דַּ֕ע כִּֽי־כָלְתָ֥ה הָרָעָ֖ה מֵעִמּֽוֹ׃", "שמואל א 20:7"], "אז": ["אֵ֣לֶּה ׀ בְּנֵ֣י אֲבִיחַ֗יִל בֶּן־חוּרִ֡י בֶּן־יָ֠ר֠וֹחַ בֶּן־גִּלְעָ֧ד בֶּן־מִיכָאֵ֛ל בֶּן־יְשִׁישַׁ֥י בֶּן־יַחְדּ֖וֹ בֶּן־בּֽוּז׃", "דברי הימים א 5:14"], "אח": ["אֵ֤ל ׀ יְהֹוָה֮ וַיָּ֢אֶ֫ר לָ֥נוּ אִסְרוּ־חַ֥ג בַּעֲבֹתִ֑ים עַד־קַ֝רְנ֗וֹת הַמִּזְבֵּֽחַ׃", "תהלים 118:27"], "אט": ["אַךְ־ה֣וּא צ֭וּרִי וִישׁוּעָתִ֑י מִ֝שְׂגַּבִּ֗י לֹ֣א אֶמּֽוֹט׃", "תהלים 62:7"], "אי": ["אַתָּ֤ה יְהֹוָ֗ה לֹֽא־תִכְלָ֣א רַחֲמֶ֣יךָ מִמֶּ֑נִּי חַסְדְּךָ֥ וַ֝אֲמִתְּךָ֗ תָּמִ֥יד יִצְּרֽוּנִי׃", "תהלים 40:12"], "אכ": ["אָמַ֣רְתְּ לַֽ֭יהֹוָה אֲדֹנָ֣י אָ֑תָּה ט֝וֹבָתִ֗י בַּל־עָלֶֽיךָ׃", "תהלים 16:2"], "אל": ["אַל־יֵ֘בֹ֤שׁוּ בִ֨י ׀ קֹוֶיךָ֮ אֲדֹנָ֥י יֱהֹוִ֗ה צְבָ֫א֥וֹת אַל־יִכָּ֣לְמֽוּ בִ֣י מְבַקְשֶׁ֑יךָ אֱ֝לֹהֵ֗י יִשְׂרָאֵֽל׃", "תהלים 69:7"], "אמ": ["אֶ֭תְהַלֵּךְ לִפְנֵ֣י יְהֹוָ֑ה בְּ֝אַרְצ֗וֹת הַחַיִּֽים׃", "תהלים 116:9"], "אנ": ["אַשְׁרֵ֣י הָ֭עָם יֹדְעֵ֣י תְרוּעָ֑ה יְ֝הֹוָ֗ה בְּֽאוֹר־פָּנֶ֥יךָ יְהַלֵּכֽוּן׃", "תהלים 89:16"], "אס": ["אֲשֶׁ֧ר בֵּרְכ֛וֹ יְהֹוָ֥ה צְבָא֖וֹת לֵאמֹ֑ר בָּר֨וּךְ עַמִּ֜י מִצְרַ֗יִם וּמַעֲשֵׂ֤ה יָדַי֙ אַשּׁ֔וּר וְנַחֲלָתִ֖י יִשְׂרָאֵֽל׃ {ס}", "ישעיהו 19:25"], "אע": ["אֶת־יְהֹוָ֧ה אֱלֹהֶ֛יךָ תִּירָ֖א אֹת֣וֹ תַעֲבֹ֑ד וּב֣וֹ תִדְבָּ֔ק וּבִשְׁמ֖וֹ תִּשָּׁבֵֽעַ׃", "דברים 10:20"], "אפ": ["אַ֤ךְ ׀ ט֤וֹב וָחֶ֣סֶד יִ֭רְדְּפוּנִי כׇּל־יְמֵ֣י חַיָּ֑י וְשַׁבְתִּ֥י בְּבֵית־יְ֝הֹוָ֗ה לְאֹ֣רֶךְ יָמִֽים׃ {פ}", "תהלים 23:6"], "אצ": ["אֹ֭הֵב צְדָקָ֣ה וּמִשְׁפָּ֑ט חֶ֥סֶד יְ֝הֹוָ֗ה מָלְאָ֥ה הָאָֽרֶץ׃", "תהלים 33:5"], "אק": ["אַתָּ֣ה יָ֭דַעְתָּ שִׁבְתִּ֣י וְקוּמִ֑י בַּ֥נְתָּה לְ֝רֵעִ֗י מֵרָחֽוֹק׃", "תהלים 139:2"], "אר": ["אֵ֣לֶּה בָ֭רֶכֶב וְאֵ֣לֶּה בַסּוּסִ֑ים וַאֲנַ֓חְנוּ ׀ בְּשֵׁם־יְהֹוָ֖ה אֱלֹהֵ֣ינוּ נַזְכִּֽיר׃", "תהלים 20:8"], "אש": ["אַ֣ף אֹ֧רַח מִשְׁפָּטֶ֛יךָ יְהֹוָ֖ה קִוִּינ֑וּךָ לְשִׁמְךָ֥ וּלְזִכְרְךָ֖ תַּאֲוַת־נָֽפֶשׁ׃", "ישעיהו 26:8"], "את": ["אַל־תִּמְנַע־ט֥וֹב מִבְּעָלָ֑יו בִּֽהְי֨וֹת לְאֵ֖ל (ידיך) [יָדְךָ֣] לַעֲשֽׂוֹת׃", "משלי 3:27"], "בא": ["בְּרִיתִ֣י ׀ הָיְתָ֣ה אִתּ֗וֹ הַֽחַיִּים֙ וְהַשָּׁל֔וֹם וָאֶתְּנֵֽם־ל֥וֹ מוֹרָ֖א וַיִּֽירָאֵ֑נִי וּמִפְּנֵ֥י שְׁמִ֖י נִחַ֥ת הֽוּא׃", "מלאכי 2:5"], "בב": ["בִּנְדָבָ֥ה אֶזְבְּחָה־לָּ֑ךְ א֤וֹדֶה־שִּׁמְךָ֖ יְהֹוָ֣ה כִּי־טֽוֹב׃", "תהלים 54:8"], "בד": ["בְּכׇל־עֵ֭ת אֹהֵ֣ב הָרֵ֑עַ וְאָ֥ח לְ֝צָרָ֗ה יִוָּלֵֽד׃", "משלי 17:17"], "בה": ["בָּר֣וּךְ הַ֭בָּא בְּשֵׁ֣ם יְהֹוָ֑ה בֵּ֝רַ֥כְנוּכֶ֗ם מִבֵּ֥ית יְהֹוָֽה׃", "תהלים 118:26"], "בו": ["בָּר֤וּךְ ׀ יְהֹוָ֣ה אֱ֭לֹהִים אֱלֹהֵ֣י יִשְׂרָאֵ֑ל עֹשֵׂ֖ה נִפְלָא֣וֹת לְבַדּֽוֹ׃", "תהלים 72:18"], "בז": ["בְּצֵ֣את יִ֭שְׂרָאֵל מִמִּצְרָ֑יִם בֵּ֥ית יַ֝עֲקֹ֗ב מֵעַ֥ם לֹעֵֽז׃", "תהלים 114:1"], "בח": ["בַּיּ֣וֹם הַה֗וּא יִֽהְיֶה֙ עַל־מְצִלּ֣וֹת הַסּ֔וּס קֹ֖דֶשׁ לַיהֹוָ֑ה וְהָיָ֤ה הַסִּירוֹת֙ בְּבֵ֣ית יְהֹוָ֔ה כַּמִּזְרָקִ֖ים לִפְנֵ֥י הַמִּזְבֵּֽחַ׃", "זכריה 14:20"], "בט": ["בּוֹטֵ֣חַ בְּ֭לִבּוֹ ה֣וּא כְסִ֑יל וְהוֹלֵ֥ךְ בְּ֝חׇכְמָ֗ה ה֣וּא יִמָּלֵֽט׃", "משלי 28:26"], "בי": ["בָּר֥וּךְ יְהֹוָ֑ה כִּי־שָׁ֝מַ֗ע ק֣וֹל תַּחֲנוּנָֽי׃", "תהלים 28:6"], "בכ": ["בָּר֖וּךְ אַתָּ֥ה יְהֹוָ֗ה לַמְּדֵ֥נִי חֻקֶּֽיךָ׃", "תהלים 119:12"], "בל": ["בַּיָּמִ֣ים הָהֵ֔ם הֵחֵ֣ל יְהֹוָ֔ה לְקַצּ֖וֹת בְּיִשְׂרָאֵ֑ל וַיַּכֵּ֥ם חֲזָאֵ֖ל בְּכׇל־גְּב֥וּל יִשְׂרָאֵֽל׃", "מלכים ב 10:32"], "במ": ["בָּר֥וּךְ יְהֹוָ֑ה שֶׁלֹּ֥א נְתָנָ֥נוּ טֶ֝֗רֶף לְשִׁנֵּיהֶֽם׃", "תהלים 124:6"], "בנ": ["בָּ֘ר֤וּךְ יְהֹוָ֨ה ׀ אֱלֹ֘הֵ֤י יִשְׂרָאֵ֗ל מֵֽ֭הָעוֹלָם וְעַ֥ד הָעוֹלָ֗ם אָ֘מֵ֥ן ׀ וְאָמֵֽן׃", "תהלים 41:14"], "בס": ["בְּשֶׁ֣צֶף קֶ֗צֶף הִסְתַּ֨רְתִּי פָנַ֥י רֶ֙גַע֙ מִמֵּ֔ךְ וּבְחֶ֥סֶד עוֹלָ֖ם רִחַמְתִּ֑יךְ אָמַ֥ר גֹּאֲלֵ֖ךְ יְהֹוָֽה׃ {ס}", "ישעיהו 54:8"], "בע": ["בְּֽבוֹא־אֵ֭לָיו נָתָ֣ן הַנָּבִ֑יא כַּאֲשֶׁר־בָּ֝֗א אֶל־בַּת־שָֽׁבַע׃", "תהלים 51:2"], "בפ": ["בָּ֘ר֤וּךְ יְהֹוָ֨ה ׀ מִצִּיּ֗וֹן שֹׁ֘כֵ֤ן יְֽרוּשָׁלָ֗͏ִם הַֽלְלוּ־יָֽהּ׃ {פ}", "תהלים 135:21"], "בצ": ["בְּרוּכִ֣ים אַ֭תֶּם לַיהֹוָ֑ה עֹ֝שֵׂ֗ה שָׁמַ֥יִם וָאָֽרֶץ׃", "תהלים 115:15"], "בק": ["בְּכֶ֥סֶף וּבְזָהָ֖ב יְיַפֵּ֑הוּ בְּמַסְמְר֧וֹת וּבְמַקָּב֛וֹת יְחַזְּק֖וּם וְל֥וֹא יָפִֽיק׃", "ירמיהו 10:4"], "בר": ["בָּר֥וּךְ יְהֹוָ֑ה כִּ֥י הִפְלִ֘יא־חַסְדּ֥וֹ לִ֝֗י בְּעִ֣יר מָצֽוֹר׃", "תהלים 31:22"], "בש": ["בְּאוֹר־פְּנֵי־מֶ֥לֶךְ חַיִּ֑ים וּ֝רְצוֹנ֗וֹ כְּעָ֣ב מַלְקֽוֹשׁ׃", "משלי 16:15"], "בת": ["בְּיָדְךָ֮ אַפְקִ֢יד ר֫וּחִ֥י פָּדִ֖יתָ אוֹתִ֥י יְהֹוָ֗ה אֵ֣ל אֱמֶֽת׃", "תהלים 31:6"], "גא": ["גַּ֤ם בְּלֹא־דַ֣עַת נֶ֣פֶשׁ לֹא־ט֑וֹב וְאָ֖ץ בְּרַגְלַ֣יִם חוֹטֵֽא׃", "משלי 19:2"], "גב": ["גַּם־אֵ֥לֶּה לַחֲכָמִ֑ים הַֽכֵּר־פָּנִ֖ים בְּמִשְׁפָּ֣ט בַּל־טֽוֹב׃", "משלי 24:23"], "גד": ["גַּם־בְּנֵי־נֹ֖ף (ותחפנס) [וְתַחְפַּנְחֵ֑ס] יִרְע֖וּךְ קׇדְקֹֽד׃", "ירמיהו 2:16"], "גה": ["גַּם־יְ֭הֹוָה יִתֵּ֣ן הַטּ֑וֹב וְ֝אַרְצֵ֗נוּ תִּתֵּ֥ן יְבוּלָֽהּ׃", "תהלים 85:13"], "גו": ["גָּ֘ד֤וֹל יְהֹוָ֣ה וּמְהֻלָּ֣ל מְאֹ֑ד בְּעִ֥יר אֱ֝לֹהֵ֗ינוּ הַר־קׇדְשֽׁוֹ׃", "תהלים 48:2"], "גח": ["גַּם־כֹּ֣חַ יְ֭דֵיהֶם לָ֣מָּה לִּ֑י עָ֝לֵ֗ימוֹ אָ֣בַד כָּֽלַח׃", "איוב 30:2"], "גי": ["גַּם־צִפּ֨וֹר מָ֪צְאָה בַ֡יִת וּדְר֤וֹר ׀ קֵ֥ן לָהּ֮ אֲשֶׁר־שָׁ֢תָה אֶפְרֹ֫חֶ֥יהָ אֶֽת־מִ֭זְבְּחוֹתֶיךָ יְהֹוָ֣ה צְבָא֑וֹת מַ֝לְכִּ֗י וֵאלֹהָֽי׃", "תהלים 84:4"], "גכ": ["גֹּ֣ל אֶל־יְהֹוָ֣ה מַעֲשֶׂ֑יךָ וְ֝יִכֹּ֗נוּ מַחְשְׁבֹתֶֽיךָ׃", "משלי 16:3"], "גל": ["גֹּאֲלֵ֕נוּ יְהֹוָ֥ה צְבָא֖וֹת שְׁמ֑וֹ קְד֖וֹשׁ יִשְׂרָאֵֽל׃", "ישעיהו 47:4"], "גמ": ["גְּ֭דֹלִים מַעֲשֵׂ֣י יְהֹוָ֑ה דְּ֝רוּשִׁ֗ים לְכׇל־חֶפְצֵיהֶֽם׃", "תהלים 111:2"], "גנ": ["גַּ֤ם אֱוִ֣יל מַ֭חֲרִישׁ חָכָ֣ם יֵחָשֵׁ֑ב אֹטֵ֖ם שְׂפָתָ֣יו נָבֽוֹן׃", "משלי 17:28"], "גס": ["גַּם־מִיּוֹם֙ אֲנִ֣י ה֔וּא וְאֵ֥ין מִיָּדִ֖י מַצִּ֑יל אֶפְעַ֖ל וּמִ֥י יְשִׁיבֶֽנָּה׃ {ס}", "ישעיהו 43:13"], "גע": ["גַּם־ה֣וּא הָלַ֔ךְ בְּדַרְכֵ֖י בֵּ֣ית אַחְאָ֑ב כִּ֥י אִמּ֛וֹ הָיְתָ֥ה יוֹעַצְתּ֖וֹ לְהַרְשִֽׁיעַ׃", "דברי הימים ב 22:3"], "גפ": ["גַּם־זֹ֕את מֵעִ֛ם יְהֹוָ֥ה צְבָא֖וֹת יָצָ֑אָה הִפְלִ֣א עֵצָ֔ה הִגְדִּ֖יל תּוּשִׁיָּֽה׃ {פ}", "ישעיהו 28:29"], "גצ": ["גְּֽבוּל־שַׂ֭מְתָּ בַּל־יַעֲבֹר֑וּן בַּל־יְ֝שֻׁב֗וּן לְכַסּ֥וֹת הָאָֽרֶץ׃", "תהלים 104:9"], "גק": ["גַּם־אֹתָ֗ם הִקְדִּ֞ישׁ הַמֶּ֤לֶךְ דָּוִיד֙ לַֽיהֹוָ֔ה עִם־הַכֶּ֙סֶף֙ וְהַזָּהָ֔ב אֲשֶׁ֥ר נָשָׂ֖א מִכׇּל־הַגּוֹיִ֑ם מֵאֱד֤וֹם וּמִמּוֹאָב֙ וּמִבְּנֵ֣י עַמּ֔וֹן וּמִפְּלִשְׁתִּ֖ים וּמֵעֲמָלֵֽק׃", "דברי הימים א 18:11"], "גר": ["גָּ֘ד֤וֹל יְהֹוָ֣ה וּמְהֻלָּ֣ל מְאֹ֑ד וְ֝לִגְדֻלָּת֗וֹ אֵ֣ין חֵֽקֶר׃", "תהלים 145:3"], "גש": ["גַּם־אֹתָ֕ם הִקְדִּ֛ישׁ הַמֶּ֥לֶךְ דָּוִ֖ד לַיהֹוָ֑ה עִם־הַכֶּ֤סֶף וְהַזָּהָב֙ אֲשֶׁ֣ר הִקְדִּ֔ישׁ מִכׇּל־הַגּוֹיִ֖ם אֲשֶׁ֥ר כִּבֵּֽשׁ׃", "שמואל ב 8:11"], "גת": ["גֶּ֤פֶן בּוֹקֵק֙ יִשְׂרָאֵ֔ל פְּרִ֖י יְשַׁוֶּה־לּ֑וֹ כְּרֹ֣ב לְפִרְי֗וֹ הִרְבָּה֙ לַֽמִּזְבְּח֔וֹת כְּט֣וֹב לְאַרְצ֔וֹ הֵיטִ֖יבוּ מַצֵּבֽוֹת׃", "הושע 10:1"], "דא": ["דְּנָ֥ה פִשְׁרָ֖א מַלְכָּ֑א וּגְזֵרַ֤ת (עליא) [עִלָּאָה֙] הִ֔יא דִּ֥י מְטָ֖ת עַל־מָרִ֥אי מַלְכָּֽא׃", "דניאל 4:21"], "דב": ["דִּרְשׁ֥וּ יְהֹוָ֖ה בְּהִמָּֽצְא֑וֹ קְרָאֻ֖הוּ בִּֽהְיוֹת֥וֹ קָרֽוֹב׃", "ישעיהו 55:6"], "דד": ["דִּרְשׁ֣וּ יְהֹוָ֣ה וְעֻזּ֑וֹ בַּקְּשׁ֖וּ פָנָ֣יו תָּמִֽיד׃", "תהלים 105:4"], "דה": ["דָּ֛ן דִּין־עָנִ֥י וְאֶבְי֖וֹן אָ֣ז ט֑וֹב הֲלוֹא־הִ֛יא הַדַּ֥עַת אֹתִ֖י נְאֻם־יְהֹוָֽה׃", "ירמיהו 22:16"], "דו": ["דְּע֗וּ כִּֽי־יְהֹוָה֮ ה֤וּא אֱלֹ֫הִ֥ים הֽוּא־עָ֭שָׂנוּ (ולא) [וְל֣וֹ] אֲנַ֑חְנוּ עַ֝מּ֗וֹ וְצֹ֣אן מַרְעִיתֽוֹ׃", "תהלים 100:3"], "די": ["דַּחֹ֣ה דְחִיתַ֣נִי לִנְפֹּ֑ל וַ֖יהֹוָ֣ה עֲזָרָֽנִי׃", "תהלים 118:13"], "דכ": ["דִּמִּ֣ינוּ אֱלֹהִ֣ים חַסְדֶּ֑ךָ בְּ֝קֶ֗רֶב הֵיכָלֶֽךָ׃", "תהלים 48:10"], "דל": ["דִּרְשׁ֥וּ אֶת־יְהֹוָ֖ה וִֽחְי֑וּ פֶּן־יִצְלַ֤ח כָּאֵשׁ֙ בֵּ֣ית יוֹסֵ֔ף וְאָכְלָ֥ה וְאֵין־מְכַבֶּ֖ה לְבֵֽית־אֵֽל׃", "עמוס 5:6"], "דמ": ["דִּרְשׁוּ־ט֥וֹב וְאַל־רָ֖ע לְמַ֣עַן תִּֽחְי֑וּ וִיהִי־כֵ֞ן יְהֹוָ֧ה אֱלֹהֵֽי־צְבָא֛וֹת אִתְּכֶ֖ם כַּאֲשֶׁ֥ר אֲמַרְתֶּֽם׃", "עמוס 5:14"], "דנ": ["דִּבְרֵ֥י יִרְמְיָ֖הוּ בֶּן־חִלְקִיָּ֑הוּ מִן־הַכֹּֽהֲנִים֙ אֲשֶׁ֣ר בַּעֲנָת֔וֹת בְּאֶ֖רֶץ בִּנְיָמִֽן׃", "ירמיהו 1:1"], "דס": ["דֹּ֣ב אֹרֵ֥ב הוּא֙ לִ֔י (אריה) [אֲרִ֖י] בְּמִסְתָּרִֽים׃ {ס}", "איכה 3:10"], "דפ": ["דֶּֽרֶךְ־מִצְוֺתֶ֥יךָ אָר֑וּץ כִּ֖י תַרְחִ֣יב לִבִּֽי׃ {פ}", "תהלים 119:32"], "דצ": ["דִּ֠בֶּ֠ר הָאִ֨ישׁ אֲדֹנֵ֥י הָאָ֛רֶץ אִתָּ֖נוּ קָשׁ֑וֹת וַיִּתֵּ֣ן אֹתָ֔נוּ כִּֽמְרַגְּלִ֖ים אֶת־הָאָֽרֶץ׃", "בראשית 42:30"], "דר": ["דֶּ֣גֶל מַחֲנֵ֧ה רְאוּבֵ֛ן תֵּימָ֖נָה לְצִבְאֹתָ֑ם וְנָשִׂיא֙ לִבְנֵ֣י רְאוּבֵ֔ן אֱלִיצ֖וּר בֶּן־שְׁדֵיאֽוּר׃", "במדבר 2:10"], "דש": ["דַּבֵּ֛ר אֶל־בְּנֵ֥י יִשְׂרָאֵ֖ל לֵאמֹ֑ר בַּחֹ֨דֶשׁ הַשְּׁבִיעִ֜י בְּאֶחָ֣ד לַחֹ֗דֶשׁ יִהְיֶ֤ה לָכֶם֙ שַׁבָּת֔וֹן זִכְר֥וֹן תְּרוּעָ֖ה מִקְרָא־קֹֽדֶשׁ׃", "ויקרא 23:24"], "דת": ["דּ֤וֹר הֹלֵךְ֙ וְד֣וֹר בָּ֔א וְהָאָ֖רֶץ לְעוֹלָ֥ם עֹמָֽדֶת׃", "קהלת 1:4"], "הא": ["הֵילִ֕ילוּ כִּ֥י קָר֖וֹב י֣וֹם יְהֹוָ֑ה כְּשֹׁ֖ד מִשַּׁדַּ֥י יָבֽוֹא׃", "ישעיהו 13:6"], "הב": ["הֲֽלוֹא־יִ֭תְעוּ חֹ֣רְשֵׁי רָ֑ע וְחֶ֥סֶד וֶ֝אֱמֶ֗ת חֹ֣רְשֵׁי טֽוֹב׃", "משלי 14:22"], "הג": ["הַכְּמַכַּ֥ת מַכֵּ֖הוּ הִכָּ֑הוּ אִם־כְּהֶ֥רֶג הֲרֻגָ֖יו הֹרָֽג׃", "ישעיהו 27:7"], "הד": ["הַכֹּ֥ל סָר֮ יַחְדָּ֢ו נֶ֫אֱלָ֥חוּ אֵ֤ין עֹֽשֵׂה־ט֑וֹב אֵ֝֗ין גַּם־אֶחָֽד׃", "תהלים 14:3"], "הה": ["הִנֵּ֨ה אֵ֧ל יְשׁוּעָתִ֛י אֶבְטַ֖ח וְלֹ֣א אֶפְחָ֑ד כִּֽי־עׇזִּ֤י וְזִמְרָת֙ יָ֣הּ יְהֹוָ֔ה וַֽיְהִי־לִ֖י לִישׁוּעָֽה׃", "ישעיהו 12:2"], "הו": ["הַ֥לְלוּ־יָ֨הּ ׀ הוֹד֣וּ לַיהֹוָ֣ה כִּי־ט֑וֹב כִּ֖י לְעוֹלָ֣ם חַסְדּֽוֹ׃", "תהלים 106:1"], "הז": ["הָב֣וּ לַ֭יהֹוָה מִשְׁפְּח֣וֹת עַמִּ֑ים הָב֥וּ לַ֝יהֹוָ֗ה כָּב֥וֹד וָעֹֽז׃", "תהלים 96:7"], "הח": ["הַ֥מְקָרֶ֥ה בַמַּ֗יִם עֲֽלִיּ֫וֹתָ֥יו הַשָּׂם־עָבִ֥ים רְכוּב֑וֹ הַֽ֝מְהַלֵּ֗ךְ עַל־כַּנְפֵי־רֽוּחַ׃", "תהלים 104:3"], "הט": ["הֲנֹ֣טַֽע אֹ֭זֶן הֲלֹ֣א יִשְׁמָ֑ע אִֽם־יֹ֥צֵֽר עַ֝֗יִן הֲלֹ֣א יַבִּֽיט׃", "תהלים 94:9"], "הי": ["ה֤וֹרֵ֥נִי יְהֹוָ֗ה דַּ֫רְכֶּ֥ךָ וּ֭נְחֵנִי בְּאֹ֣רַח מִישׁ֑וֹר לְ֝מַ֗עַן שֽׁוֹרְרָֽי׃", "תהלים 27:11"], "הכ": ["ה֘וֹרֵ֤נִי יְהֹוָ֨ה ׀ דַּרְכֶּ֗ךָ אֲהַלֵּ֥ךְ בַּאֲמִתֶּ֑ךָ יַחֵ֥ד לְ֝בָבִ֗י לְיִרְאָ֥ה שְׁמֶֽךָ׃", "תהלים 86:11"], "הל": ["הָרִ֥ים נָזְל֖וּ מִפְּנֵ֣י יְהֹוָ֑ה זֶ֣ה סִינַ֔י מִפְּנֵ֕י יְהֹוָ֖ה אֱלֹהֵ֥י יִשְׂרָאֵֽל׃", "שופטים 5:5"], "המ": ["הַֽלְלוּ־יָ֭הּ כִּֽי־ט֣וֹב יְהֹוָ֑ה זַמְּר֥וּ לִ֝שְׁמ֗וֹ כִּ֣י נָעִֽים׃", "תהלים 135:3"], "הנ": ["הִנֵּ֤ה נַחֲלַ֣ת יְהֹוָ֣ה בָּנִ֑ים שָׂ֝כָ֗ר פְּרִ֣י הַבָּֽטֶן׃", "תהלים 127:3"], "הס": ["הֲל֨וֹא כֹ֧ה דְבָרִ֛י כָּאֵ֖שׁ נְאֻם־יְהֹוָ֑ה וּכְפַטִּ֖ישׁ יְפֹ֥צֵֽץ סָֽלַע׃ {ס}", "ירמיהו 23:29"], "הע": ["הֵ֛ן לֹא־קָצְרָ֥ה יַד־יְהֹוָ֖ה מֵהוֹשִׁ֑יעַ וְלֹא־כָבְדָ֥ה אׇזְנ֖וֹ מִשְּׁמֽוֹעַ׃", "ישעיהו 59:1"], "הפ": ["הוֹד֣וּ לַיהֹוָ֣ה כִּי־ט֑וֹב כִּ֖י לְעוֹלָ֣ם חַסְדּֽוֹ׃ {פ}", "תהלים 118:29"], "הצ": ["הָרִ֗ים כַּדּוֹנַ֗ג נָ֭מַסּוּ מִלִּפְנֵ֣י יְהֹוָ֑ה מִ֝לִּפְנֵ֗י אֲד֣וֹן כׇּל־הָאָֽרֶץ׃", "תהלים 97:5"], "הק": ["הַשְׁלֵ֤ךְ עַל־יְהֹוָ֨ה ׀ יְהָבְךָ֮ וְה֢וּא יְכַ֫לְכְּלֶ֥ךָ לֹא־יִתֵּ֖ן לְעוֹלָ֥ם מ֗וֹט לַצַּדִּֽיק׃", "תהלים 55:23"], "הר": ["ה֥וֹי הַמִּתְאַוִּ֖ים אֶת־י֣וֹם יְהֹוָ֑ה לָמָּה־זֶּ֥ה לָכֶ֛ם י֥וֹם יְהֹוָ֖ה הוּא־חֹ֥שֶׁךְ וְלֹא־אֽוֹר׃", "עמוס 5:18"], "הש": ["הָב֣וּ לַ֭יהֹוָה כְּב֣וֹד שְׁמ֑וֹ הִשְׁתַּחֲו֥וּ לַ֝יהֹוָ֗ה בְּהַדְרַת־קֹֽדֶשׁ׃", "תהלים 29:2"], "הת": ["הַנָּבִ֕יא אֲשֶׁ֥ר יִנָּבֵ֖א לְשָׁל֑וֹם בְּבֹא֙ דְּבַ֣ר הַנָּבִ֔יא יִוָּדַע֙ הַנָּבִ֔יא אֲשֶׁר־שְׁלָח֥וֹ יְהֹוָ֖ה בֶּאֱמֶֽת׃", "ירמיהו 28:9"], "וא": ["וַיִּשְׁלַ֤ח וַיְבִיאֵ֙הוּ֙ וְה֣וּא אַדְמוֹנִ֔י עִם־יְפֵ֥ה עֵינַ֖יִם וְט֣וֹב רֹ֑אִי {פ}וַיֹּ֧אמֶר יְהֹוָ֛ה ק֥וּם מְשָׁחֵ֖הוּ כִּי־זֶ֥ה הֽוּא׃", "שמואל א 16:12"], "וב": ["וְלִמְשֹׁל֙ בַּיּ֣וֹם וּבַלַּ֔יְלָה וּֽלְהַבְדִּ֔יל בֵּ֥ין הָא֖וֹר וּבֵ֣ין הַחֹ֑שֶׁךְ וַיַּ֥רְא אֱלֹהִ֖ים כִּי־טֽוֹב׃", "בראשית 1:18"], "וג": ["וַיֹּ֩אמֶר֩ יְהֹוָ֨ה ל֜וֹ ע֗וֹד הָֽבֵא־נָ֤א יָֽדְךָ֙ בְּחֵיקֶ֔ךָ וַיָּבֵ֥א יָד֖וֹ בְּחֵיק֑וֹ וַיּ֣וֹצִאָ֔הּ וְהִנֵּ֥ה יָד֖וֹ מְצֹרַ֥עַת כַּשָּֽׁלֶג׃", "שמות 4:6"], "וד": ["וַיְהִ֣י אַחֲרֵי־כֵ֗ן וּלְאַבְשָׁל֧וֹם בֶּן־דָּוִ֛ד אָח֥וֹת יָפָ֖ה וּשְׁמָ֣הּ תָּמָ֑ר וַיֶּאֱהָבֶ֖הָ אַמְנ֥וֹן בֶּן־דָּוִֽד׃", "שמואל ב 13:1"], "וה": ["וְעַתָּ֕ה יַעַשׂ־יְהֹוָ֥ה עִמָּכֶ֖ם חֶ֣סֶד וֶאֱמֶ֑ת וְגַ֣ם אָנֹכִ֗י אֶעֱשֶׂ֤ה אִתְּכֶם֙ הַטּוֹבָ֣ה הַזֹּ֔את אֲשֶׁ֥ר עֲשִׂיתֶ֖ם הַדָּבָ֥ר הַזֶּֽה׃", "שמואל ב 2:6"], "וו": ["וָאֹמַ֗ר אָֽנָּ֤א יְהֹוָה֙ אֱלֹהֵ֣י הַשָּׁמַ֔יִם הָאֵ֥ל הַגָּד֖וֹל וְהַנּוֹרָ֑א שֹׁמֵ֤ר הַבְּרִית֙ וָחֶ֔סֶד לְאֹהֲבָ֖יו וּלְשֹׁמְרֵ֥י מִצְוֺתָֽיו׃", "נחמיה 1:5"], "וז": ["וּבְעֵת֙ הָצֵ֣ר ל֔וֹ וַיּ֖וֹסֶף לִמְע֣וֹל בַּֽיהֹוָ֑ה ה֖וּא הַמֶּ֥לֶךְ אָחָֽז׃", "דברי הימים ב 28:22"], "וח": ["וַיֹּ֣אמֶר ׀ שָׁל֗וֹם לִזְבֹּ֤חַ לַֽיהֹוָה֙ בָּ֔אתִי הִֽתְקַדְּשׁ֔וּ וּבָאתֶ֥ם אִתִּ֖י בַּזָּ֑בַח וַיְקַדֵּ֤שׁ אֶת־יִשַׁי֙ וְאֶת־בָּנָ֔יו וַיִּקְרָ֥א לָהֶ֖ם לַזָּֽבַח׃", "שמואל א 16:5"], "וט": ["וַתְּהִ֤י הָאֱמֶת֙ נֶעְדֶּ֔רֶת וְסָ֥ר מֵרָ֖ע מִשְׁתּוֹלֵ֑ל וַיַּ֧רְא יְהֹוָ֛ה וַיֵּ֥רַע בְּעֵינָ֖יו כִּי־אֵ֥ין מִשְׁפָּֽט׃", "ישעיהו 59:15"], "וי": ["וְאַתָּ֤ה ׀ יֱ֘הֹוִ֤ה אֲדֹנָ֗י עֲֽשֵׂה־אִ֭תִּי לְמַ֣עַן שְׁמֶ֑ךָ כִּי־ט֥וֹב חַ֝סְדְּךָ֗ הַצִּילֵֽנִי׃", "תהלים 109:21"], "וכ": ["וַאֲנִ֤י תְפִלָּֽתִי־לְךָ֨ ׀ יְהֹוָ֡ה עֵ֤ת רָצ֗וֹן אֱלֹהִ֥ים בְּרׇב־חַסְדֶּ֑ךָ עֲ֝נֵ֗נִי בֶּאֱמֶ֥ת יִשְׁעֶֽךָ׃", "תהלים 69:14"], "ול": ["וְהָיָ֗ה כִּֽי־יַעֲשֶׂ֤ה יְהֹוָה֙ לַֽאדֹנִ֔י כְּכֹ֛ל אֲשֶׁר־דִּבֶּ֥ר אֶת־הַטּוֹבָ֖ה עָלֶ֑יךָ וְצִוְּךָ֥ לְנָגִ֖יד עַל־יִשְׂרָאֵֽל׃", "שמואל א 25:30"], "ומ": ["וְחֶ֤סֶד יְהֹוָ֨ה ׀ מֵעוֹלָ֣ם וְעַד־ע֭וֹלָם עַל־יְרֵאָ֑יו וְ֝צִדְקָת֗וֹ לִבְנֵ֥י בָנִֽים׃", "תהלים 103:17"], "ונ": ["וַיְהִ֕י מִקֵּ֖ץ אַרְבָּעִ֣ים שָׁנָ֑ה וַיֹּ֤אמֶר אַבְשָׁלוֹם֙ אֶל־הַמֶּ֔לֶךְ אֵ֣לְכָה נָּ֗א וַאֲשַׁלֵּ֛ם אֶת־נִדְרִ֛י אֲשֶׁר־נָדַ֥רְתִּי לַיהֹוָ֖ה בְּחֶבְרֽוֹן׃", "שמואל ב 15:7"], "וס": ["וְעֹ֥֤שֶׂה חֶ֖֙סֶד֙ לַֽאֲלָפִ֑֔ים לְאֹהֲבַ֖י וּלְשֹׁמְרֵ֥י (מצותו) [מִצְוֺתָֽי]׃ {ס}", "דברים 5:10"], "וע": ["וַיֹּאמְר֥וּ הָעָ֖ם אֶל־יְהוֹשֻׁ֑עַ אֶת־יְהֹוָ֤ה אֱלֹהֵ֙ינוּ֙ נַעֲבֹ֔ד וּבְקוֹל֖וֹ נִשְׁמָֽע׃", "יהושע 24:24"], "ופ": ["וַיֹּ֤אמֶר חִזְקִיָּ֙הוּ֙ אֶֽל־יְשַׁעְיָ֔הוּ ט֥וֹב דְּבַר־יְהֹוָ֖ה אֲשֶׁ֣ר דִּבַּ֑רְתָּ וַיֹּ֕אמֶר כִּ֥י יִהְיֶ֛ה שָׁל֥וֹם וֶאֱמֶ֖ת בְּיָמָֽי׃ {פ}", "ישעיהו 39:8"], "וצ": ["וַיֹּ֥אמֶר יְהֹוָ֖ה אֵלָ֑י מִצָּפוֹן֙ תִּפָּתַ֣ח הָרָעָ֔ה עַ֥ל כׇּל־יֹשְׁבֵ֖י הָאָֽרֶץ׃", "ירמיהו 1:14"], "וק": ["וַיִּקְרָ֗א אֲדֹנָ֧י יֱהֹוִ֛ה צְבָא֖וֹת בַּיּ֣וֹם הַה֑וּא לִבְכִי֙ וּלְמִסְפֵּ֔ד וּלְקׇרְחָ֖ה וְלַחֲגֹ֥ר שָֽׂק׃", "ישעיהו 22:12"], "ור": ["וְיָ֣דַעְתָּ֔ כִּֽי־יְהֹוָ֥ה אֱלֹהֶ֖יךָ ה֣וּא הָֽאֱלֹהִ֑ים הָאֵל֙ הַֽנֶּאֱמָ֔ן שֹׁמֵ֧ר הַבְּרִ֣ית וְהַחֶ֗סֶד לְאֹהֲבָ֛יו וּלְשֹׁמְרֵ֥י מִצְוֺתָ֖ו לְאֶ֥לֶף דּֽוֹר׃", "דברים 7:9"], "וש": ["וַיֵּ֥לֶךְ נָתָ֖ן אֶל־בֵּית֑וֹ וַיִּגֹּ֣ף יְהֹוָ֗ה אֶת־הַיֶּ֜לֶד אֲשֶׁ֨ר יָלְדָ֧ה אֵשֶׁת־אוּרִיָּ֛ה לְדָוִ֖ד וַיֵּאָנַֽשׁ׃", "שמואל ב 12:15"], "ות": ["וַיֹּ֥אמֶר חוּשַׁ֖י אֶל־אַבְשָׁל֑וֹם לֹֽא־טוֹבָ֧ה הָעֵצָ֛ה אֲשֶׁר־יָעַ֥ץ אֲחִיתֹ֖פֶל בַּפַּ֥עַם הַזֹּֽאת׃", "שמואל ב 17:7"], "זא": ["זֹ֣את עֲבֹדַ֔ת מִשְׁפְּחֹ֖ת הַגֵּרְשֻׁנִּ֑י לַעֲבֹ֖ד וּלְמַשָּֽׂא׃", "במדבר 4:24"], "זב": ["זְ֭כֹר כִּי־ר֣וּחַ חַיָּ֑י לֹא־תָשׁ֥וּב עֵ֝ינִ֗י לִרְא֥וֹת טֽוֹב׃", "איוב 7:7"], "זד": ["זְכַרְיָה֙ בֶּ֣ן מְשֶֽׁלֶמְיָ֔ה שֹׁעֵ֥ר פֶּ֖תַח לְאֹ֥הֶל מוֹעֵֽד׃", "דברי הימים א 9:21"], "זה": ["זְכֹר־רַחֲמֶ֣יךָ יְ֭הֹוָה וַחֲסָדֶ֑יךָ כִּ֖י מֵעוֹלָ֣ם הֵֽמָּה׃", "תהלים 25:6"], "זו": ["זֶ֤ה עָנִ֣י קָ֭רָא וַיהֹוָ֣ה שָׁמֵ֑עַ וּמִכׇּל־צָ֝רוֹתָ֗יו הוֹשִׁיעֽוֹ׃", "תהלים 34:7"], "זז": ["זֶ֣ה הַדָּבָ֗ר אֲשֶׁ֨ר דִּבֶּ֧ר יְהֹוָ֛ה אֶל־מוֹאָ֖ב מֵאָֽז׃", "ישעיהו 16:13"], "זח": ["זָ֘כַ֤רְתִּי יָמִ֨ים ׀ מִקֶּ֗דֶם הָגִ֥יתִי בְכׇל־פׇּעֳלֶ֑ךָ בְּֽמַעֲשֵׂ֖ה יָדֶ֣יךָ אֲשׂוֹחֵֽחַ׃", "תהלים 143:5"], "זט": ["זְב֣וּבֵי מָ֔וֶת יַבְאִ֥ישׁ יַבִּ֖יעַ שֶׁ֣מֶן רוֹקֵ֑חַ יָקָ֛ר מֵחׇכְמָ֥ה מִכָּב֖וֹד סִכְל֥וּת מְעָֽט׃", "קהלת 10:1"], "זי": ["זֹ֤את פְּעֻלַּ֣ת שֹׂ֭טְנַי מֵאֵ֣ת יְהֹוָ֑ה וְהַדֹּבְרִ֥ים רָ֝֗ע עַל־נַפְשִֽׁי׃", "תהלים 109:20"], "זכ": ["זׇכְרֵ֣נִי יְ֭הֹוָה בִּרְצ֣וֹן עַמֶּ֑ךָ פׇּ֝קְדֵ֗נִי בִּישׁוּעָתֶֽךָ׃", "תהלים 106:4"], "זמ": ["זָעַ֥קְתִּי אֵלֶ֗יךָ יְ֫הֹוָ֥ה אָ֭מַרְתִּי אַתָּ֣ה מַחְסִ֑י חֶ֝לְקִ֗י בְּאֶ֣רֶץ הַחַיִּֽים׃", "תהלים 142:6"], "זנ": ["זֹ֤את תִּֽהְיֶה֙ תּוֹרַ֣ת הַמְּצֹרָ֔ע בְּי֖וֹם טׇהֳרָת֑וֹ וְהוּבָ֖א אֶל־הַכֹּהֵֽן׃", "ויקרא 14:2"], "זס": ["זָכ֕וֹר אֵ֧ת אֲשֶׁר־עָשָׂ֛ה יְהֹוָ֥ה אֱלֹהֶ֖יךָ לְמִרְיָ֑ם בַּדֶּ֖רֶךְ בְּצֵאתְכֶ֥ם מִמִּצְרָֽיִם׃ {ס}", "דברים 24:9"], "זפ": ["זׇכְרָה־לִּ֥י אֱלֹהַ֖י לְטוֹבָ֑ה כֹּ֥ל אֲשֶׁר־עָשִׂ֖יתִי עַל־הָעָ֥ם הַזֶּֽה׃ {פ}", "נחמיה 5:19"], "זצ": ["זַמְּר֣וּ יְהֹוָ֔ה כִּ֥י גֵא֖וּת עָשָׂ֑ה (מידעת) [מוּדַ֥עַת] זֹ֖את בְּכׇל־הָאָֽרֶץ׃", "ישעיהו 12:5"], "זק": ["זָ֘רַ֤ח בַּחֹ֣שֶׁךְ א֭וֹר לַיְשָׁרִ֑ים חַנּ֖וּן וְרַח֣וּם וְצַדִּֽיק׃", "תהלים 112:4"], "זר": ["זֶ֣ה גוֹרָלֵ֧ךְ מְנָת־מִדַּ֛יִךְ מֵאִתִּ֖י נְאֻם־יְהֹוָ֑ה אֲשֶׁר֙ שָׁכַ֣חַתְּ אוֹתִ֔י וַֽתִּבְטְחִ֖י בַּשָּֽׁקֶר׃", "ירמיהו 13:25"], "זת": ["זֹ֥את לָהֶ֖ם תַּ֣חַת גְּאוֹנָ֑ם כִּ֤י חֵֽרְפוּ֙ וַיַּגְדִּ֔לוּ עַל־עַ֖ם יְהֹוָ֥ה צְבָאֽוֹת׃", "צפניה 2:10"], "חא": ["חַי־אָ֙נִי֙ נְאֻם־הַמֶּ֔לֶךְ יְהֹוָ֥ה צְבָא֖וֹת שְׁמ֑וֹ כִּ֚י כְּתָב֣וֹר בֶּהָרִ֔ים וּכְכַרְמֶ֖ל בַּיָּ֥ם יָבֽוֹא׃", "ירמיהו 46:18"], "חב": ["חֶמְאָ֥ה וּדְבַ֖שׁ יֹאכֵ֑ל לְדַעְתּ֛וֹ מָא֥וֹס בָּרָ֖ע וּבָח֥וֹר בַּטּֽוֹב׃", "ישעיהו 7:15"], "חד": ["חַנּ֣וּן וְרַח֣וּם יְהֹוָ֑ה אֶ֥רֶךְ אַ֝פַּ֗יִם וּגְדׇל־חָֽסֶד׃", "תהלים 145:8"], "חה": ["חֲזַ֤ק וְנִֽתְחַזְּקָה֙ בְּעַד־עַמֵּ֔נוּ וּבְעַ֖ד עָרֵ֣י אֱלֹהֵ֑ינוּ וַֽיהֹוָ֔ה הַטּ֥וֹב בְּעֵינָ֖יו יַעֲשֶֽׂה׃", "דברי הימים א 19:13"], "חו": ["חֶסֶד־וֶאֱמֶ֥ת נִפְגָּ֑שׁוּ צֶ֖דֶק וְשָׁל֣וֹם נָשָֽׁקוּ׃", "תהלים 85:11"], "חז": ["חׇנֵּ֣נוּ יְהֹוָ֣ה חׇנֵּ֑נוּ כִּי־רַ֝֗ב שָׂבַ֥עְנוּ בֽוּז׃", "תהלים 123:3"], "חח": ["חָכָ֣ם יָ֭רֵא וְסָ֣ר מֵרָ֑ע וּ֝כְסִ֗יל מִתְעַבֵּ֥ר וּבוֹטֵֽחַ׃", "משלי 14:16"], "חט": ["חֲכַם־לֵ֭ב יִקַּ֣ח מִצְוֺ֑ת וֶאֱוִ֥יל שְׂ֝פָתַ֗יִם יִלָּבֵֽט׃", "משלי 10:8"], "חי": ["חַֽסְדֵ֣י יְ֭הֹוָה עוֹלָ֣ם אָשִׁ֑ירָה לְדֹ֥ר וָדֹ֓ר ׀ אוֹדִ֖יעַ אֱמוּנָתְךָ֣ בְּפִֽי׃", "תהלים 89:2"], "חכ": ["חֶלְקִ֖י יְהֹוָ֥ה אָמַ֗רְתִּי לִשְׁמֹ֥ר דְּבָרֶֽיךָ׃", "תהלים 119:57"], "חל": ["חַי־אָ֕נִי נְאֻ֖ם אֲדֹנָ֣י יֱהֹוִ֑ה אִם־יִהְיֶ֨ה לָכֶ֜ם ע֗וֹד מְשֹׁ֛ל הַמָּשָׁ֥ל הַזֶּ֖ה בְּיִשְׂרָאֵֽל׃", "יחזקאל 18:3"], "חמ": ["חַנּ֣וּן יְהֹוָ֣ה וְצַדִּ֑יק וֵ֖אלֹהֵ֣ינוּ מְרַחֵֽם׃", "תהלים 116:5"], "חנ": ["חָזֵ֣ה הֲוֵ֔ית וְקַרְנָ֣א דִכֵּ֔ן עָבְדָ֥ה קְרָ֖ב עִם־קַדִּישִׁ֑ין וְיָכְלָ֖ה לְהֹֽן׃", "דניאל 7:21"], "חס": ["חַֽסְדֵ֤י יְהֹוָה֙ כִּ֣י לֹא־תָ֔מְנוּ כִּ֥י לֹא־כָל֖וּ רַחֲמָֽיו׃ {ס}", "איכה 3:22"], "חפ": ["חַסְדְּךָ֣ יְ֭הֹוָה מָלְאָ֥ה הָאָ֗רֶץ חֻקֶּ֥יךָ לַמְּדֵֽנִי׃ {פ}", "תהלים 119:64"], "חר": ["חוֹשֵׂ֣ךְ שִׁ֭בְטוֹ שׂוֹנֵ֣א בְנ֑וֹ וְ֝אֹהֲב֗וֹ שִׁחֲר֥וֹ מוּסָֽר׃", "משלי 13:24"], "חש": ["חֹפֵ֥ר גּוּמָּ֖ץ בּ֣וֹ יִפּ֑וֹל וּפֹרֵ֥ץ גָּדֵ֖ר יִשְּׁכֶ֥נּוּ נָחָֽשׁ׃", "קהלת 10:8"], "חת": ["חָלְק֤וּ ׀ מַחְמָאֹ֣ת פִּיו֮ וּֽקְרָב־לִ֫בּ֥וֹ רַכּ֖וּ דְבָרָ֥יו מִשֶּׁ֗מֶן וְהֵ֣מָּה פְתִחֽוֹת׃", "תהלים 55:22"], "טא": ["ט֗וֹב יַנְחִ֥יל בְּנֵֽי־בָנִ֑ים וְצָפ֥וּן לַ֝צַּדִּ֗יק חֵ֣יל חוֹטֵֽא׃", "משלי 13:22"], "טב": ["ט֥וֹב כַּ֖עַס מִשְּׂח֑וֹק כִּֽי־בְרֹ֥עַ פָּנִ֖ים יִ֥יטַב לֵֽב׃", "קהלת 7:3"], "טד": ["ט֛וֹב יֶ֥לֶד מִסְכֵּ֖ן וְחָכָ֑ם מִמֶּ֤לֶךְ זָקֵן֙ וּכְסִ֔יל אֲשֶׁ֛ר לֹא־יָדַ֥ע לְהִזָּהֵ֖ר עֽוֹד׃", "קהלת 4:13"], "טה": ["טוֹבָ֥ה חׇכְמָ֖ה מִכְּלֵ֣י קְרָ֑ב וְחוֹטֶ֣א אֶחָ֔ד יְאַבֵּ֖ד טוֹבָ֥ה הַרְבֵּֽה׃", "קהלת 9:18"], "טו": ["טַעֲמ֣וּ וּ֭רְאוּ כִּֽי־ט֣וֹב יְהֹוָ֑ה אַֽשְׁרֵ֥י הַ֝גֶּ֗בֶר יֶחֱסֶה־בּֽוֹ׃", "תהלים 34:9"], "טח": ["ט֕וֹב מְלֹ֥א כַ֖ף נָ֑חַת מִמְּלֹ֥א חׇפְנַ֛יִם עָמָ֖ל וּרְע֥וּת רֽוּחַ׃", "קהלת 4:6"], "טט": ["טֽוֹב־אִ֭ישׁ חוֹנֵ֣ן וּמַלְוֶ֑ה יְכַלְכֵּ֖ל דְּבָרָ֣יו בְּמִשְׁפָּֽט׃", "תהלים 112:5"], "טי": ["ט֤וּב טַ֣עַם וָדַ֣עַת לַמְּדֵ֑נִי כִּ֖י בְמִצְוֺתֶ֣יךָ הֶאֱמָֽנְתִּי׃", "תהלים 119:66"], "טכ": ["ט֭וֹב עָשִׂ֣יתָ עִֽם־עַבְדְּךָ֑ יְ֝הֹוָ֗ה כִּדְבָרֶֽךָ׃", "תהלים 119:65"], "טל": ["טֽוֹב־רָ֭שׁ הוֹלֵ֣ךְ בְּתֻמּ֑וֹ מֵעִקֵּ֥שׁ שְׂ֝פָתָ֗יו וְה֣וּא כְסִֽיל׃", "משלי 19:1"], "טמ": ["ט֗וֹב לַחֲס֥וֹת בַּיהֹוָ֑ה מִ֝בְּטֹ֗חַ בִּנְדִיבִֽים׃", "תהלים 118:9"], "טנ": ["ט֗וֹב לְהֹד֥וֹת לַיהֹוָ֑ה וּלְזַמֵּ֖ר לְשִׁמְךָ֣ עֶלְיֽוֹן׃", "תהלים 92:2"], "טס": ["ט֤וֹב וְיָחִיל֙ וְדוּמָ֔ם לִתְשׁוּעַ֖ת יְהֹוָֽה׃ {ס}", "איכה 3:26"], "טע": ["ט֗וֹב יָפִ֣יק רָ֭צוֹן מֵיְהֹוָ֑ה וְאִ֖ישׁ מְזִמּ֣וֹת יַרְשִֽׁיעַ׃", "משלי 12:2"], "טפ": ["טֽוֹב־לִ֥י תוֹרַת־פִּ֑יךָ מֵ֝אַלְפֵ֗י זָהָ֥ב וָכָֽסֶף׃ {פ}", "תהלים 119:72"], "טר": ["ט֤וֹב אֶ֣רֶךְ אַ֭פַּיִם מִגִּבּ֑וֹר וּמֹשֵׁ֥ל בְּ֝רוּח֗וֹ מִלֹּכֵ֥ד עִֽיר׃", "משלי 16:32"], "טש": ["טוֹבָ֥ה חׇכְמָ֖ה עִֽם־נַחֲלָ֑ה וְיֹתֵ֖ר לְרֹאֵ֥י הַשָּֽׁמֶשׁ׃", "קהלת 7:11"], "טת": ["ט֭וֹבָה תּוֹכַ֣חַת מְגֻלָּ֑ה מֵאַהֲבָ֥ה מְסֻתָּֽרֶת׃", "משלי 27:5"], "יא": ["יִרְאֵ֣י יְ֭הֹוָה בִּטְח֣וּ בַיהֹוָ֑ה עֶזְרָ֖ם וּמָגִנָּ֣ם הֽוּא׃", "תהלים 115:11"], "יב": ["יַֽעַנְךָ֣ יְ֭הֹוָה בְּי֣וֹם צָרָ֑ה יְ֝שַׂגֶּבְךָ֗ שֵׁ֤ם ׀ אֱלֹהֵ֬י יַעֲקֹֽב׃", "תהלים 20:2"], "יג": ["׆ יַעֲל֣וּ שָׁ֭מַיִם יֵרְד֣וּ תְהוֹמ֑וֹת נַ֝פְשָׁ֗ם בְּרָעָ֥ה תִתְמוֹגָֽג׃", "תהלים 107:26"], "יד": ["יֹאכְל֬וּ עֲנָוִ֨ים ׀ וְיִשְׂבָּ֗עוּ יְהַֽלְל֣וּ יְ֭הֹוָה דֹּ֣רְשָׁ֑יו יְחִ֖י לְבַבְכֶ֣ם לָעַֽד׃", "תהלים 22:27"], "יה": ["יְהֹוָ֧ה אֱלֹהַ֛יִךְ בְּקִרְבֵּ֖ךְ גִּבּ֣וֹר יוֹשִׁ֑יעַ יָשִׂ֨ישׂ עָלַ֜יִךְ בְּשִׂמְחָ֗ה יַֽחֲרִישׁ֙ בְּאַ֣הֲבָת֔וֹ יָגִ֥יל עָלַ֖יִךְ בְּרִנָּֽה׃", "צפניה 3:17"], "יו": ["יָרֹ֣נּוּ וְיִשְׂמְחוּ֮ חֲפֵצֵ֢י צִ֫דְקִ֥י וְיֹאמְר֣וּ תָ֭מִיד יִגְדַּ֣ל יְהֹוָ֑ה הֶ֝חָפֵ֗ץ שְׁל֣וֹם עַבְדּֽוֹ׃", "תהלים 35:27"], "יז": ["יְֽהֹוָ֗ה קָ֭נָנִי רֵאשִׁ֣ית דַּרְכּ֑וֹ קֶ֖דֶם מִפְעָלָ֣יו מֵאָֽז׃", "משלי 8:22"], "יח": ["יִֽפְרַח־בְּיָמָ֥יו צַדִּ֑יק וְרֹ֥ב שָׁ֝ל֗וֹם עַד־בְּלִ֥י יָרֵֽחַ׃", "תהלים 72:7"], "יט": ["יְהֹוָ֣ה מָלָךְ֮ גֵּא֢וּת לָ֫בֵ֥שׁ לָבֵ֣שׁ יְ֭הֹוָה עֹ֣ז הִתְאַזָּ֑ר אַף־תִּכּ֥וֹן תֵּ֝בֵ֗ל בַּל־תִּמּֽוֹט׃", "תהלים 93:1"], "יי": ["יוֹמָ֤ם ׀ יְצַוֶּ֬ה יְהֹוָ֨ה ׀ חַסְדּ֗וֹ וּ֭בַלַּיְלָה שִׁירֹ֣ה עִמִּ֑י תְּ֝פִלָּ֗ה לְאֵ֣ל חַיָּֽי׃", "תהלים 42:9"], "יכ": ["יְבָרֶכְךָ֥ יְהֹוָ֗ה מִצִּ֫יּ֥וֹן וּ֭רְאֵה בְּט֣וּב יְרוּשָׁלָ֑͏ִם כֹּ֝֗ל יְמֵ֣י חַיֶּֽיךָ׃", "תהלים 128:5"], "יל": ["יְֽהֹוָ֗ה בִּרְצוֹנְךָ֮ הֶעֱמַ֢דְתָּה לְֽהַרְרִ֫י־עֹ֥ז הִסְתַּ֥רְתָּ פָנֶ֗יךָ הָיִ֥יתִי נִבְהָֽל׃", "תהלים 30:8"], "ימ": ["יְהֹוָ֤ה ׀ פֹּ֘קֵ֤חַ עִוְרִ֗ים יְ֭הֹוָה זֹקֵ֣ף כְּפוּפִ֑ים יְ֝הֹוָ֗ה אֹהֵ֥ב צַדִּיקִֽים׃", "תהלים 146:8"], "ינ": ["יְהֹוָה֮ זְכָרָ֢נוּ יְבָ֫רֵ֥ךְ יְ֭בָרֵךְ אֶת־בֵּ֣ית יִשְׂרָאֵ֑ל יְ֝בָרֵ֗ךְ אֶת־בֵּ֥ית אַהֲרֹֽן׃", "תהלים 115:12"], "יס": ["יִשָּׂ֨א יְהֹוָ֤ה ׀ פָּנָיו֙ אֵלֶ֔יךָ וְיָשֵׂ֥ם לְךָ֖ שָׁלֽוֹם׃ {ס}", "במדבר 6:26"], "יע": ["יִרְאַ֣ת יְהֹוָ֣ה לְחַיִּ֑ים וְשָׂבֵ֥עַ יָ֝לִ֗ין בַּל־יִפָּ֥קֶד רָֽע׃", "משלי 19:23"], "יפ": ["יוֹצֵ֥ר אוֹר֙ וּבוֹרֵ֣א חֹ֔שֶׁךְ עֹשֶׂ֥ה שָׁל֖וֹם וּב֣וֹרֵא רָ֑ע אֲנִ֥י יְהֹוָ֖ה עֹשֶׂ֥ה כׇל־אֵֽלֶּה׃ {פ}", "ישעיהו 45:7"], "יצ": ["יְהֹוָ֣ה מָ֭לָךְ יִרְגְּז֣וּ עַמִּ֑ים יֹשֵׁ֥ב כְּ֝רוּבִ֗ים תָּנ֥וּט הָאָֽרֶץ׃", "תהלים 99:1"], "יק": ["יֱהֹוִ֣ה אֲ֭דֹנָי עֹ֣ז יְשׁוּעָתִ֑י סַכֹּ֥תָה לְ֝רֹאשִׁ֗י בְּי֣וֹם נָֽשֶׁק׃", "תהלים 140:8"], "יר": ["יֹ֭אמְרוּ גְּאוּלֵ֣י יְהֹוָ֑ה אֲשֶׁ֥ר גְּ֝אָלָ֗ם מִיַּד־צָֽר׃", "תהלים 107:2"], "יש": ["יִפֹּ֤ל מִצִּדְּךָ֨ ׀ אֶ֗לֶף וּרְבָבָ֥ה מִימִינֶ֑ךָ אֵ֝לֶ֗יךָ לֹ֣א יִגָּֽשׁ׃", "תהלים 91:7"], "ית": ["יַחֵ֥ל יִשְׂרָאֵ֗ל אֶל־יְ֫הֹוָ֥ה כִּֽי־עִם־יְהֹוָ֥ה הַחֶ֑סֶד וְהַרְבֵּ֖ה עִמּ֣וֹ פְדֽוּת׃", "תהלים 130:7"], "כא": ["כּוֹס־יְשׁוּע֥וֹת אֶשָּׂ֑א וּבְשֵׁ֖ם יְהֹוָ֣ה אֶקְרָֽא׃", "תהלים 116:13"], "כב": ["כְּ֭פִירִים רָשׁ֣וּ וְרָעֵ֑בוּ וְדֹרְשֵׁ֥י יְ֝הֹוָ֗ה לֹא־יַחְסְר֥וּ כׇל־טֽוֹב׃", "תהלים 34:11"], "כד": ["כֻּלּ֥וֹ סָג֮ יַחְדָּ֢ו נֶ֫אֱלָ֥חוּ אֵ֤ין עֹֽשֵׂה־ט֑וֹב אֵ֝֗ין גַּם־אֶחָֽד׃", "תהלים 53:4"], "כה": ["כִּֽי־רוֹצֶ֣ה יְהֹוָ֣ה בְּעַמּ֑וֹ יְפָאֵ֥ר עֲ֝נָוִ֗ים בִּישׁוּעָֽה׃", "תהלים 149:4"], "כו": ["כֹּ֥ה אָמַ֛ר יְהֹוָ֥ה צְבָא֖וֹת לֵאמֹ֑ר מִשְׁפַּ֤ט אֱמֶת֙ שְׁפֹ֔טוּ וְחֶ֣סֶד וְרַֽחֲמִ֔ים עֲשׂ֖וּ אִ֥ישׁ אֶת־אָחִֽיו׃", "זכריה 7:9"], "כז": ["כִּֽי־תְ֭קַדְּמֶנּוּ בִּרְכ֣וֹת ט֑וֹב תָּשִׁ֥ית לְ֝רֹאשׁ֗וֹ עֲטֶ֣רֶת פָּֽז׃", "תהלים 21:4"], "כח": ["כִּ֣י קֶ֤צֶף לַֽיהֹוָה֙ עַל־כׇּל־הַגּוֹיִ֔ם וְחֵמָ֖ה עַל־כׇּל־צְבָאָ֑ם הֶחֱרִימָ֖ם נְתָנָ֥ם לַטָּֽבַח׃", "ישעיהו 34:2"], "כט": ["כִּֽי־הַ֭מֶּלֶךְ בֹּטֵ֣חַ בַּיהֹוָ֑ה וּבְחֶ֥סֶד עֶ֝לְי֗וֹן בַּל־יִמּֽוֹט׃", "תהלים 21:8"], "כי": ["כִּ֤י אֵלֶ֨יךָ ׀ יֱהֹוִ֣ה אֲדֹנָ֣י עֵינָ֑י בְּכָ֥ה חָ֝סִ֗יתִי אַל־תְּעַ֥ר נַפְשִֽׁי׃", "תהלים 141:8"], "ככ": ["כִּי־ט֣וֹב חַ֭סְדְּךָ מֵחַיִּ֗ים שְׂפָתַ֥י יְשַׁבְּחֽוּנְךָ׃", "תהלים 63:4"], "כל": ["כִּ֤י ט֣וֹב קִ֭וִּיתִי וַיָּ֣בֹא רָ֑ע וַאֲיַחֲלָ֥ה לְ֝א֗וֹר וַיָּ֥בֹא אֹֽפֶל׃", "איוב 30:26"], "כמ": ["כִּ֤י שֶׁ֨מֶשׁ ׀ וּמָגֵן֮ יְהֹוָ֢ה אֱלֹ֫הִ֥ים חֵ֣ן וְ֭כָבוֹד יִתֵּ֣ן יְהֹוָ֑ה לֹ֥א יִמְנַע־ט֝֗וֹב לַֽהֹלְכִ֥ים בְּתָמִֽים׃", "תהלים 84:12"], "כנ": ["כִּ֤י הִנֵּ֪ה אֹיְבֶ֡יךָ יְֽהֹוָ֗ה כִּֽי־הִנֵּ֣ה אֹיְבֶ֣יךָ יֹאבֵ֑דוּ יִ֝תְפָּרְד֗וּ כׇּל־פֹּ֥עֲלֵי אָֽוֶן׃", "תהלים 92:10"], "כס": ["כִּ֣י שַׂ֣מְתִּי פָ֠נַ֠י בָּעִ֨יר הַזֹּ֧את לְרָעָ֛ה וְלֹ֥א לְטוֹבָ֖ה נְאֻם־יְהֹוָ֑ה בְּיַד־מֶ֤לֶךְ בָּבֶל֙ תִּנָּתֵ֔ן וּשְׂרָפָ֖הּ בָּאֵֽשׁ׃ {ס}", "ירמיהו 21:10"], "כע": ["כִּי־רָ֣ם יְ֭הֹוָה וְשָׁפָ֣ל יִרְאֶ֑ה וְ֝גָבֹ֗הַּ מִמֶּרְחָ֥ק יְיֵדָֽע׃", "תהלים 138:6"], "כפ": ["כִּי־ט֣וֹב יְ֭הֹוָה לְעוֹלָ֣ם חַסְדּ֑וֹ וְעַד־דֹּ֥ר וָ֝דֹ֗ר אֱמוּנָתֽוֹ׃ {פ}", "תהלים 100:5"], "כצ": ["כִּֽי־יְהֹוָ֣ה עֶלְי֣וֹן נוֹרָ֑א מֶ֥לֶךְ גָּ֝ד֗וֹל עַל־כׇּל־הָאָֽרֶץ׃", "תהלים 47:3"], "כק": ["כֹּ֤ה הִרְאַ֙נִי֙ אֲדֹנָ֣י יֱהֹוִ֔ה וְהִנֵּ֥ה קֹרֵ֛א לָרִ֥ב בָּאֵ֖שׁ אֲדֹנָ֣י יֱהֹוִ֑ה וַתֹּ֙אכַל֙ אֶת־תְּה֣וֹם רַבָּ֔ה וְאָכְלָ֖ה אֶת־הַחֵֽלֶק׃", "עמוס 7:4"], "כר": ["כִּֽי־עִ֭מְּךָ מְק֣וֹר חַיִּ֑ים בְּ֝אוֹרְךָ֗ נִרְאֶה־אֽוֹר׃", "תהלים 36:10"], "כש": ["כִּֽי־הִנֵּ֤ה יְהֹוָה֙ בָּאֵ֣שׁ יָב֔וֹא וְכַסּוּפָ֖ה מַרְכְּבֹתָ֑יו לְהָשִׁ֤יב בְּחֵמָה֙ אַפּ֔וֹ וְגַעֲרָת֖וֹ בְּלַהֲבֵי־אֵֽשׁ׃", "ישעיהו 66:15"], "כת": ["כִּי־מִי֙ אֲשֶׁ֣ר (יבחר) [יְחֻבַּ֔ר] אֶ֥ל כׇּל־הַחַיִּ֖ים יֵ֣שׁ בִּטָּח֑וֹן כִּֽי־לְכֶ֤לֶב חַי֙ ה֣וּא ט֔וֹב מִן־הָאַרְיֵ֖ה הַמֵּֽת׃", "קהלת 9:4"], "לא": ["לְֽךָ־אֶ֭זְבַּח זֶ֣בַח תּוֹדָ֑ה וּבְשֵׁ֖ם יְהֹוָ֣ה אֶקְרָֽא׃", "תהלים 116:17"], "לב": ["לָכֵ֣ן אׇהֳלִיבָ֗ה כֹּה־אָמַר֮ אֲדֹנָ֣י יֱהֹוִה֒ הִנְנִ֨י מֵעִ֤יר אֶת־מְאַהֲבַ֙יִךְ֙ עָלַ֔יִךְ אֵ֛ת אֲשֶׁר־נָקְעָ֥ה נַפְשֵׁ֖ךְ מֵהֶ֑ם וַהֲבֵאתִ֥ים עָלַ֖יִךְ מִסָּבִֽיב׃", "יחזקאל 23:22"], "לד": ["לְדָוִ֨ד ׀ יְהֹוָ֤ה ׀ אוֹרִ֣י וְ֭יִשְׁעִי מִמִּ֣י אִירָ֑א יְהֹוָ֥ה מָעוֹז־חַ֝יַּ֗י מִמִּ֥י אֶפְחָֽד׃", "תהלים 27:1"], "לה": ["לְדָוִ֗ד מִ֫זְמ֥וֹר חֶֽסֶד־וּמִשְׁפָּ֥ט אָשִׁ֑ירָה לְךָ֖ יְהֹוָ֣ה אֲזַמֵּֽרָה׃", "תהלים 101:1"], "לו": ["לְ֭עֹשֵׂה אוֹרִ֣ים גְּדֹלִ֑ים כִּ֖י לְעוֹלָ֣ם חַסְדּֽוֹ׃", "תהלים 136:7"], "לז": ["לְֽפִי־שִׂ֭כְלוֹ יְהֻלַּל־אִ֑ישׁ וְנַעֲוֵה־לֵ֝֗ב יִהְיֶ֥ה לָבֽוּז׃", "משלי 12:8"], "לח": ["לָ֤מָּה ׀ תְּֽרַצְּדוּן֮ הָרִ֢ים גַּבְנֻ֫נִּ֥ים הָהָ֗ר חָמַ֣ד אֱלֹהִ֣ים לְשִׁבְתּ֑וֹ אַף־יְ֝הֹוָ֗ה יִשְׁכֹּ֥ן לָנֶֽצַח׃", "תהלים 68:17"], "לט": ["לֹא־רַבִּ֥ים יֶחְכָּ֑מוּ וּ֝זְקֵנִ֗ים יָבִ֥ינוּ מִשְׁפָּֽט׃", "איוב 32:9"], "לי": ["לוּלֵ֣י יְ֭הֹוָה עֶזְרָ֣תָה לִּ֑י כִּמְעַ֓ט ׀ שָׁכְנָ֖ה דוּמָ֣ה נַפְשִֽׁי׃", "תהלים 94:17"], "לכ": ["לֹ֤א לָ֥נוּ יְהֹוָ֗ה לֹ֫א־לָ֥נוּ כִּֽי־לְ֭שִׁמְךָ תֵּ֣ן כָּב֑וֹד עַל־חַ֝סְדְּךָ֗ עַל־אֲמִתֶּֽךָ׃", "תהלים 115:1"], "לל": ["לָכֵ֤ן ׀ שָׁמַ֥ע יְהֹוָ֗ה וַֽיִּתְעַ֫בָּ֥ר וְ֭אֵשׁ נִשְּׂקָ֣ה בְיַעֲקֹ֑ב וְגַם־אַ֝֗ף עָלָ֥ה בְיִשְׂרָאֵֽל׃", "תהלים 78:21"], "למ": ["לׅׄוּׅׄלֵׅ֗ׄאׅׄ הֶ֭אֱמַנְתִּי לִרְא֥וֹת בְּֽטוּב־יְהֹוָ֗ה בְּאֶ֣רֶץ חַיִּֽים׃", "תהלים 27:13"], "לנ": ["לֹֽא־יִ֠הְיֶ֠ה לַכֹּהֲנִ֨ים הַלְוִיִּ֜ם כׇּל־שֵׁ֧בֶט לֵוִ֛י חֵ֥לֶק וְנַחֲלָ֖ה עִם־יִשְׂרָאֵ֑ל אִשֵּׁ֧י יְהֹוָ֛ה וְנַחֲלָת֖וֹ יֹאכֵלֽוּן׃", "דברים 18:1"], "לס": ["לֹ֖א תִּֽירָא֑וּם כִּ֚י יְהֹוָ֣ה אֱלֹֽהֵיכֶ֔ם ה֖וּא הַנִּלְחָ֥ם לָכֶֽם׃ {ס}", "דברים 3:22"], "לע": ["לַ֭מְנַצֵּחַ לְדָוִ֣ד מִזְמ֑וֹר יְהֹוָ֥ה חֲ֝קַרְתַּ֗נִי וַתֵּדָֽע׃", "תהלים 139:1"], "לפ": ["לְ֭מַעַן בֵּית־יְהֹוָ֣ה אֱלֹהֵ֑ינוּ אֲבַקְשָׁ֖ה ט֣וֹב לָֽךְ׃ {פ}", "תהלים 122:9"], "לצ": ["לָבוֹא֙ בְּנִקְר֣וֹת הַצֻּרִ֔ים וּבִסְעִפֵ֖י הַסְּלָעִ֑ים מִפְּנֵ֞י פַּ֤חַד יְהֹוָה֙ וּמֵהֲדַ֣ר גְּאוֹנ֔וֹ בְּקוּמ֖וֹ לַעֲרֹ֥ץ הָאָֽרֶץ׃", "ישעיהו 2:21"], "לק": ["לָ֭מָּה רָגְשׁ֣וּ גוֹיִ֑ם וּ֝לְאֻמִּ֗ים יֶהְגּוּ־רִֽיק׃", "תהלים 2:1"], "לר": ["לִ֣ינִי ׀ הַלַּ֗יְלָה וְהָיָ֤ה בַבֹּ֙קֶר֙ אִם־יִגְאָלֵ֥ךְ טוֹב֙ יִגְאָ֔ל וְאִם־לֹ֨א יַחְפֹּ֧ץ לְגׇאֳלֵ֛ךְ וּגְאַלְתִּ֥יךְ אָנֹ֖כִי חַי־יְהֹוָ֑ה שִׁכְבִ֖י עַד־הַבֹּֽקֶר׃", "רות 3:13"], "לש": ["לָ֤מָּה יִתֵּ֣ן לְעָמֵ֣ל א֑וֹר וְ֝חַיִּ֗ים לְמָ֣רֵי נָֽפֶשׁ׃", "איוב 3:20"], "לת": ["לְהַגִּ֣יד בַּבֹּ֣קֶר חַסְדֶּ֑ךָ וֶ֝אֱמ֥וּנָתְךָ֗ בַּלֵּילֽוֹת׃", "תהלים 92:3"], "מא": ["מִֽי־פָעַ֣ל וְעָשָׂ֔ה קֹרֵ֥א הַדֹּר֖וֹת מֵרֹ֑אשׁ אֲנִ֤י יְהֹוָה֙ רִאשׁ֔וֹן וְאֶת־אַחֲרֹנִ֖ים אֲנִי־הֽוּא׃", "ישעיהו 41:4"], "מב": ["מִֽי־הָ֭אִישׁ הֶחָפֵ֣ץ חַיִּ֑ים אֹהֵ֥ב יָ֝מִ֗ים לִרְא֥וֹת טֽוֹב׃", "תהלים 34:13"], "מד": ["מֵרָח֕וֹק יְהֹוָ֖ה נִרְאָ֣ה לִ֑י וְאַהֲבַ֤ת עוֹלָם֙ אֲהַבְתִּ֔יךְ עַל־כֵּ֖ן מְשַׁכְתִּ֥יךְ חָֽסֶד׃", "ירמיהו 31:3"], "מה": ["מָצָ֣א אִ֭שָּׁה מָ֣צָא ט֑וֹב וַיָּ֥פֶק רָ֝צ֗וֹן מֵיְהֹוָֽה׃", "משלי 18:22"], "מו": ["מַשְׂכִּ֣יל עַל־דָּ֭בָר יִמְצָא־ט֑וֹב וּבוֹטֵ֖חַ בַּיהֹוָ֣ה אַשְׁרָֽיו׃", "משלי 16:20"], "מז": ["מִזְמ֗וֹר לְדָ֫וִ֥ד הָב֣וּ לַ֭יהֹוָה בְּנֵ֣י אֵלִ֑ים הָב֥וּ לַ֝יהֹוָ֗ה כָּב֥וֹד וָעֹֽז׃", "תהלים 29:1"], "מח": ["מַרְפֵּ֣א לָ֭שׁוֹן עֵ֣ץ חַיִּ֑ים וְסֶ֥לֶף בָּ֝֗הּ שֶׁ֣בֶר בְּרֽוּחַ׃", "משלי 15:4"], "מט": ["מִזְמ֗וֹר לְאָ֫סָ֥ף אֱֽלֹהִ֗ים נִצָּ֥ב בַּעֲדַת־אֵ֑ל בְּקֶ֖רֶב אֱלֹהִ֣ים יִשְׁפֹּֽט׃", "תהלים 82:1"], "מי": ["מָה־אָהַ֥בְתִּי תוֹרָתֶ֑ךָ כׇּל־הַ֝יּ֗וֹם הִ֣יא שִׂיחָתִֽי׃", "תהלים 119:97"], "מכ": ["מַה־נָּאו֨וּ עַל־הֶהָרִ֜ים רַגְלֵ֣י מְבַשֵּׂ֗ר מַשְׁמִ֧יעַ שָׁל֛וֹם מְבַשֵּׂ֥ר ט֖וֹב מַשְׁמִ֣יעַ יְשׁוּעָ֑ה אֹמֵ֥ר לְצִיּ֖וֹן מָלַ֥ךְ אֱלֹהָֽיִךְ׃", "ישעיהו 52:7"], "מל": ["מַלְכֵ֣י צְ֭בָאוֹת יִדֹּד֣וּן יִדֹּד֑וּן וּנְוַת־בַּ֝֗יִת תְּחַלֵּ֥ק שָׁלָֽל׃", "תהלים 68:13"], "ממ": ["מִ֥מְתִֽים־יָדְךָ֨ ׀ יְהֹוָ֡ה מִֽמְתִ֬ים מֵחֶ֗לֶד חֶלְקָ֥ם בַּֽחַיִּים֮ (וצפינך) [וּֽצְפוּנְךָ֮] תְּמַלֵּ֢א בִ֫טְנָ֥ם יִשְׂבְּע֥וּ בָנִ֑ים וְהִנִּ֥יחוּ יִ֝תְרָ֗ם לְעוֹלְלֵיהֶֽם׃", "תהלים 17:14"], "מנ": ["מָע֣וֹז לַ֭תֹּם דֶּ֣רֶךְ יְהֹוָ֑ה וּ֝מְחִתָּ֗ה לְפֹ֣עֲלֵי אָֽוֶן׃", "משלי 10:29"], "מס": ["מִמֵּ֣ךְ יָצָ֔א חֹשֵׁ֥ב עַל־יְהֹוָ֖ה רָעָ֑ה יֹעֵ֖ץ בְּלִיָּֽעַל׃ {ס}", "נחום 1:11"], "מע": ["מְ֭הֻלָּל אֶקְרָ֣א יְהֹוָ֑ה וּמִן־אֹ֝יְבַ֗י אִוָּשֵֽׁעַ׃", "תהלים 18:4"], "מפ": ["מִי־חָכָ֥ם וְיִשְׁמׇר־אֵ֑לֶּה וְ֝יִתְבּוֹנְנ֗וּ חַֽסְדֵ֥י יְהֹוָֽה׃ {פ}", "תהלים 107:43"], "מצ": ["מִזְמ֥וֹר לְתוֹדָ֑ה הָרִ֥יעוּ לַ֝יהֹוָ֗ה כׇּל־הָאָֽרֶץ׃", "תהלים 100:1"], "מק": ["מַ֣יִם קָ֭רִים עַל־נֶ֣פֶשׁ עֲיֵפָ֑ה וּשְׁמוּעָ֥ה ט֝וֹבָ֗ה מֵאֶ֥רֶץ מֶרְחָֽק׃", "משלי 25:25"], "מר": ["מִי־זֶ֣ה הָ֭אִישׁ יְרֵ֣א יְהֹוָ֑ה י֝וֹרֶ֗נּוּ בְּדֶ֣רֶךְ יִבְחָֽר׃", "תהלים 25:12"], "מש": ["מִנֹּ֗גַהּ נֶ֫גְדּ֥וֹ עָבָ֥יו עָבְר֑וּ בָּ֝רָ֗ד וְגַֽחֲלֵי־אֵֽשׁ׃", "תהלים 18:13"], "מת": ["מִ֭י כַּיהֹוָ֣ה אֱלֹהֵ֑ינוּ הַֽמַּגְבִּיהִ֥י לָשָֽׁבֶת׃", "תהלים 113:5"], "נא": ["נִ֥דְר֣וּ וְשַׁלְּמוּ֮ לַיהֹוָ֢ה אֱֽלֹהֵ֫יכֶ֥ם כׇּל־סְבִיבָ֑יו יֹבִ֥ילוּ שַׁ֝֗י לַמּוֹרָֽא׃", "תהלים 76:12"], "נב": ["נִבְחָ֣ר שֵׁ֭ם מֵעֹ֣שֶׁר רָ֑ב מִכֶּ֥סֶף וּ֝מִזָּהָ֗ב חֵ֣ן טֽוֹב׃", "משלי 22:1"], "נד": ["נִ֭שְׁכַּחְתִּי כְּמֵ֣ת מִלֵּ֑ב הָ֝יִ֗יתִי כִּכְלִ֥י אֹבֵֽד׃", "תהלים 31:13"], "נה": ["נִשְׂגָּ֣ב יְהֹוָ֔ה כִּ֥י שֹׁכֵ֖ן מָר֑וֹם מִלֵּ֣א צִיּ֔וֹן מִשְׁפָּ֖ט וּצְדָקָֽה׃", "ישעיהו 33:5"], "נו": ["נֹתֵ֣ן לֶ֭חֶם לְכׇל־בָּשָׂ֑ר כִּ֖י לְעוֹלָ֣ם חַסְדּֽוֹ׃", "תהלים 136:25"], "נז": ["נַ֤חַל קִישׁוֹן֙ גְּרָפָ֔ם נַ֥חַל קְדוּמִ֖ים נַ֣חַל קִישׁ֑וֹן תִּדְרְכִ֥י נַפְשִׁ֖י עֹֽז׃", "שופטים 5:21"], "נח": ["נָ֣סוּ וְאֵין־רֹדֵ֣ף רָשָׁ֑ע וְ֝צַדִּיקִ֗ים כִּכְפִ֥יר יִבְטָֽח׃", "משלי 28:1"], "ני": ["נִכְסְפָ֬ה וְגַם־כָּלְתָ֨ה ׀ נַפְשִׁי֮ לְחַצְר֢וֹת יְ֫הֹוָ֥ה לִבִּ֥י וּבְשָׂרִ֑י יְ֝רַנְּנ֗וּ אֶ֣ל אֵֽל־חָֽי׃", "תהלים 84:3"], "נכ": ["נְרַנְּנָ֤ה ׀ בִּ֘ישׁ֤וּעָתֶ֗ךָ וּבְשֵֽׁם־אֱלֹהֵ֥ינוּ נִדְגֹּ֑ל יְמַלֵּ֥א יְ֝הֹוָ֗ה כׇּל־מִשְׁאֲלוֹתֶֽיךָ׃", "תהלים 20:6"], "נל": ["נֶ֭חְשַׁבְתִּי עִם־י֣וֹרְדֵי ב֑וֹר הָ֝יִ֗יתִי כְּגֶ֣בֶר אֵֽין־אֱיָֽל׃", "תהלים 88:5"], "נמ": ["נָשְׂא֤וּ נְהָר֨וֹת ׀ יְֽהֹוָ֗ה נָשְׂא֣וּ נְהָר֣וֹת קוֹלָ֑ם יִשְׂא֖וּ נְהָר֣וֹת דׇּכְיָֽם׃", "תהלים 93:3"], "ננ": ["נַ֣חְנוּ נַעֲבֹ֧ר חֲלוּצִ֛ים לִפְנֵ֥י יְהֹוָ֖ה אֶ֣רֶץ כְּנָ֑עַן וְאִתָּ֙נוּ֙ אֲחֻזַּ֣ת נַחֲלָתֵ֔נוּ מֵעֵ֖בֶר לַיַּרְדֵּֽן׃", "במדבר 32:32"], "נס": ["נַחְפְּשָׂ֤ה דְרָכֵ֙ינוּ֙ וְֽנַחְקֹ֔רָה וְנָשׁ֖וּבָה עַד־יְהֹוָֽה׃ {ס}", "איכה 3:40"], "נפ": ["נָ֭אוֹר אַתָּ֥ה אַדִּ֗יר מֵֽהַרְרֵי־טָֽרֶף׃", "תהלים 76:5"], "נצ": ["נַ֭פְשׁוֹ בְּט֣וֹב תָּלִ֑ין וְ֝זַרְע֗וֹ יִ֣ירַשׁ אָֽרֶץ׃", "תהלים 25:13"], "נק": ["נִשְׁבַּ֤ע יְהֹוָ֨ה ׀ וְלֹ֥א יִנָּחֵ֗ם אַתָּֽה־כֹהֵ֥ן לְעוֹלָ֑ם עַל־דִּ֝בְרָתִ֗י מַלְכִּי־צֶֽדֶק׃", "תהלים 110:4"], "נר": ["נִבְזֶ֤ה ׀ בְּֽעֵ֘ינָ֤יו נִמְאָ֗ס וְאֶת־יִרְאֵ֣י יְהֹוָ֣ה יְכַבֵּ֑ד נִשְׁבַּ֥ע לְ֝הָרַ֗ע וְלֹ֣א יָמִֽר׃", "תהלים 15:4"], "נש": ["נָשַׁ֣מּוּ מְסִלּ֔וֹת שָׁבַ֖ת עֹבֵ֣ר אֹ֑רַח הֵפֵ֤ר בְּרִית֙ מָאַ֣ס עָרִ֔ים לֹ֥א חָשַׁ֖ב אֱנֽוֹשׁ׃", "ישעיהו 33:8"], "נת": ["נֶ֭אֱלַמְתִּי לֹ֣א אֶפְתַּח־פִּ֑י כִּ֖י אַתָּ֣ה עָשִֽׂיתָ׃", "תהלים 39:10"], "סד": ["סַבּ֣וּנִי כַ֭מַּיִם כׇּל־הַיּ֑וֹם הִקִּ֖יפוּ עָלַ֣י יָֽחַד׃", "תהלים 88:18"], "סה": ["סָבִ֕יב שְׁמֹנָ֥ה עָשָׂ֖ר אָ֑לֶף וְשֵׁם־הָעִ֥יר מִיּ֖וֹם יְהֹוָ֥ה ׀ שָֽׁמָּה׃", "יחזקאל 48:35"], "סו": ["ס֣וּר מֵ֭רָע וַעֲשֵׂה־ט֑וֹב בַּקֵּ֖שׁ שָׁל֣וֹם וְרׇדְפֵֽהוּ׃", "תהלים 34:15"], "סי": ["ס֣וּרוּ מִ֭מֶּנִּי כׇּל־פֹּ֣עֲלֵי אָ֑וֶן כִּֽי־שָׁמַ֥ע יְ֝הֹוָ֗ה ק֣וֹל בִּכְיִֽי׃", "תהלים 6:9"], "סכ": ["סִגִ֗ים הִשְׁבַּ֥תָּ כׇל־רִשְׁעֵי־אָ֑רֶץ לָ֝כֵ֗ן אָהַ֥בְתִּי עֵדֹתֶֽיךָ׃", "תהלים 119:119"], "סמ": ["סַבּ֤וּנִי כִדְבוֹרִ֗ים דֹּ֭עֲכוּ כְּאֵ֣שׁ קוֹצִ֑ים בְּשֵׁ֥ם יְ֝הֹוָ֗ה כִּ֣י אֲמִילַֽם׃", "תהלים 118:12"], "סנ": ["סְבָבֻ֤נִֽי בְכַ֙חַשׁ֙ אֶפְרַ֔יִם וּבְמִרְמָ֖ה בֵּ֣ית יִשְׂרָאֵ֑ל וִיהוּדָ֗ה עֹ֥ד רָד֙ עִם־אֵ֔ל וְעִם־קְדוֹשִׁ֖ים נֶאֱמָֽן׃", "הושע 12:1"], "סס": ["ס֚וּרוּ מִנֵּי־דֶ֔רֶךְ הַטּ֖וּ מִנֵּי־אֹ֑רַח הַשְׁבִּ֥יתוּ מִפָּנֵ֖ינוּ אֶת־קְד֥וֹשׁ יִשְׂרָאֵֽל׃ {ס}", "ישעיהו 30:11"], "ספ": ["סָמַ֣ר מִפַּחְדְּךָ֣ בְשָׂרִ֑י וּֽמִמִּשְׁפָּטֶ֥יךָ יָרֵֽאתִי׃ {פ}", "תהלים 119:120"], "סר": ["סְמוּכִ֣ים לָעַ֣ד לְעוֹלָ֑ם עֲ֝שׂוּיִ֗ם בֶּאֱמֶ֥ת וְיָשָֽׁר׃", "תהלים 111:8"], "סת": ["סַבּ֨וֹתִֽי אֲנִ֤י וְלִבִּי֙ לָדַ֣עַת וְלָת֔וּר וּבַקֵּ֥שׁ חׇכְמָ֖ה וְחֶשְׁבּ֑וֹן וְלָדַ֙עַת֙ רֶ֣שַׁע כֶּ֔סֶל וְהַסִּכְל֖וּת הוֹלֵלֽוֹת׃", "קהלת 7:25"], "עא": ["עַתָּ֥ה אָק֖וּם יֹאמַ֣ר יְהֹוָ֑ה עַתָּה֙ אֵֽרוֹמָ֔ם עַתָּ֖ה אֶנָּשֵֽׂא׃", "ישעיהו 33:10"], "עב": ["עַד־אֶמְצָ֣א מָ֭קוֹם לַיהֹוָ֑ה מִ֝שְׁכָּנ֗וֹת לַאֲבִ֥יר יַעֲקֹֽב׃", "תהלים 132:5"], "עד": ["עֵינֵ֣י יְ֭הֹוָה נָ֣צְרוּ דָ֑עַת וַ֝יְסַלֵּ֗ף דִּבְרֵ֥י בֹגֵֽד׃", "משלי 22:12"], "עה": ["עַל־כֵּ֤ן ׀ אוֹדְךָ֖ בַגּוֹיִ֥ם ׀ יְהֹוָ֑ה וּלְשִׁמְךָ֥ אֲזַמֵּֽרָה׃", "תהלים 18:50"], "עו": ["עֲצַת־עָנִ֥י תָבִ֑ישׁוּ כִּ֖י יְהֹוָ֣ה מַחְסֵֽהוּ׃", "תהלים 14:6"], "עז": ["עַל־כֵּ֭ן אָהַ֣בְתִּי מִצְוֺתֶ֑יךָ מִזָּהָ֥ב וּמִפָּֽז׃", "תהלים 119:127"], "עח": ["עֲ֭שֹׂה צְדָקָ֣ה וּמִשְׁפָּ֑ט נִבְחָ֖ר לַיהֹוָ֣ה מִזָּֽבַח׃", "משלי 21:3"], "עט": ["עֹשֶׂ֣ה מַלְאָכָ֣יו רוּח֑וֹת מְ֝שָׁרְתָ֗יו אֵ֣שׁ לֹהֵֽט׃", "תהלים 104:4"], "עי": ["עֲנֵ֣נִי יְ֭הֹוָה כִּי־ט֣וֹב חַסְדֶּ֑ךָ כְּרֹ֥ב רַ֝חֲמֶ֗יךָ פְּנֵ֣ה אֵלָֽי׃", "תהלים 69:17"], "עכ": ["עׇ֭זְרֵנִי יְהֹוָ֣ה אֱלֹהָ֑י ה֖וֹשִׁיעֵ֣נִי כְחַסְדֶּֽךָ׃", "תהלים 109:26"], "על": ["עַל־כֵּ֣ן הָיְתָֽה־חֶ֠בְר֠וֹן לְכָלֵ֨ב בֶּן־יְפֻנֶּ֤ה הַקְּנִזִּי֙ לְֽנַחֲלָ֔ה עַ֖ד הַיּ֣וֹם הַזֶּ֑ה יַ֚עַן אֲשֶׁ֣ר מִלֵּ֔א אַחֲרֵ֕י יְהֹוָ֖ה אֱלֹהֵ֥י יִשְׂרָאֵֽל׃", "יהושע 14:14"], "עמ": ["עֵ֣קֶב עֲ֭נָוָה יִרְאַ֣ת יְהֹוָ֑ה עֹ֖שֶׁר וְכָב֣וֹד וְחַיִּֽים׃", "משלי 22:4"], "ענ": ["עִ֭טַּרְתָּ שְׁנַ֣ת טוֹבָתֶ֑ךָ וּ֝מַעְגָּלֶ֗יךָ יִרְעֲפ֥וּן דָּֽשֶׁן׃", "תהלים 65:12"], "עס": ["עַל־כֵּ֥ן בָּאֻרִ֖ים כַּבְּד֣וּ יְהֹוָ֑ה בְּאִיֵּ֣י הַיָּ֔ם שֵׁ֥ם יְהֹוָ֖ה אֱלֹהֵ֥י יִשְׂרָאֵֽל׃ {ס}", "ישעיהו 24:15"], "עע": ["עַד־אָ֧נָה יְהֹוָ֛ה שִׁוַּ֖עְתִּי וְלֹ֣א תִשְׁמָ֑ע אֶזְעַ֥ק אֵלֶ֛יךָ חָמָ֖ס וְלֹ֥א תוֹשִֽׁיעַ׃", "חבקוק 1:2"], "עפ": ["עֻ֭זִּי אֵלֶ֣יךָ אֲזַמֵּ֑רָה כִּֽי־אֱלֹהִ֥ים מִ֝שְׂגַּבִּ֗י אֱלֹהֵ֥י חַסְדִּֽי׃ {פ}", "תהלים 59:18"], "עצ": ["עֶ֭זְרִי מֵעִ֣ם יְהֹוָ֑ה עֹ֝שֵׂ֗ה שָׁמַ֥יִם וָאָֽרֶץ׃", "תהלים 121:2"], "עק": ["עֵ֚ת לְהַשְׁלִ֣יךְ אֲבָנִ֔ים וְעֵ֖ת כְּנ֣וֹס אֲבָנִ֑ים עֵ֣ת לַחֲב֔וֹק וְעֵ֖ת לִרְחֹ֥ק מֵחַבֵּֽק׃", "קהלת 3:5"], "ער": ["עֲצַ֣ת יְ֭הֹוָה לְעוֹלָ֣ם תַּעֲמֹ֑ד מַחְשְׁב֥וֹת לִ֝בּ֗וֹ לְדֹ֣ר וָדֹֽר׃", "תהלים 33:11"], "עש": ["עַל־כֵּן֙ מֵעַ֣י לְמוֹאָ֔ב כַּכִּנּ֖וֹר יֶהֱמ֑וּ וְקִרְבִּ֖י לְקִ֥יר חָֽרֶשׂ׃", "ישעיהו 16:11"], "עת": ["עֲנֵ֤נִי יְהֹוָה֙ עֲנֵ֔נִי וְיֵֽדְעוּ֙ הָעָ֣ם הַזֶּ֔ה כִּֽי־אַתָּ֥ה יְהֹוָ֖ה הָאֱלֹהִ֑ים וְאַתָּ֛ה הֲסִבֹּ֥תָ אֶת־לִבָּ֖ם אֲחֹרַנִּֽית׃", "מלכים א 18:37"], "פא": ["פִּתְאֹ֛ם נָפְלָ֥ה בָבֶ֖ל וַתִּשָּׁבֵ֑ר הֵילִ֣ילוּ עָלֶ֗יהָ קְח֤וּ צֳרִי֙ לְמַכְאוֹבָ֔הּ אוּלַ֖י תֵּרָפֵֽא׃", "ירמיהו 51:8"], "פב": ["פֶּֽן־יְחַסֶּדְךָ֥ שֹׁמֵ֑עַ וְ֝דִבָּתְךָ֗ לֹ֣א תָשֽׁוּב׃", "משלי 25:10"], "פג": ["פָּצ֣וּ עָלַ֣י פִּיהֶ֑ם אַ֝רְיֵ֗ה טֹרֵ֥ף וְשֹׁאֵֽג׃", "תהלים 22:14"], "פד": ["פִּזַּ֤ר ׀ נָ֘תַ֤ן לָאֶבְיוֹנִ֗ים צִ֭דְקָתוֹ עֹמֶ֣דֶת לָעַ֑ד קַ֝רְנ֗וֹ תָּר֥וּם בְּכָבֽוֹד׃", "תהלים 112:9"], "פה": ["פָּדָ֣ה (נפשי) [נַ֭פְשׁוֹ] מֵעֲבֹ֣ר בַּשָּׁ֑חַת (וחיתי) [וְ֝חַיָּת֗וֹ] בָּא֥וֹר תִּרְאֶֽה׃", "איוב 33:28"], "פו": ["פַּלְגֵי־מַ֣יִם לֶב־מֶ֭לֶךְ בְּיַד־יְהֹוָ֑ה עַֽל־כׇּל־אֲשֶׁ֖ר יַחְפֹּ֣ץ יַטֶּֽנּוּ׃", "משלי 21:1"], "פט": ["פֶּן־יֹאמַ֣ר אֹיְבִ֣י יְכׇלְתִּ֑יו צָרַ֥י יָ֝גִ֗ילוּ כִּ֣י אֶמּֽוֹט׃", "תהלים 13:5"], "פי": ["פָּ֘דָ֤ה בְשָׁל֣וֹם נַ֭פְשִׁי מִקְּרׇב־לִ֑י כִּֽי־בְ֝רַבִּ֗ים הָי֥וּ עִמָּדִֽי׃", "תהלים 55:19"], "פכ": ["פְּנֵה־אֵלַ֥י וְחׇנֵּ֑נִי כְּ֝מִשְׁפָּ֗ט לְאֹהֲבֵ֥י שְׁמֶֽךָ׃", "תהלים 119:132"], "פל": ["פֶּן־יִטְרֹ֣ף כְּאַרְיֵ֣ה נַפְשִׁ֑י פֹּ֝רֵ֗ק וְאֵ֣ין מַצִּֽיל׃", "תהלים 7:3"], "פמ": ["פִּקּ֘וּדֵ֤י יְהֹוָ֣ה יְ֭שָׁרִים מְשַׂמְּחֵי־לֵ֑ב מִצְוַ֥ת יְהֹוָ֥ה בָּ֝רָ֗ה מְאִירַ֥ת עֵינָֽיִם׃", "תהלים 19:9"], "פנ": ["פּוֹתֵ֥חַ אֶת־יָדֶ֑ךָ וּמַשְׂבִּ֖יעַ לְכׇל־חַ֣י רָצֽוֹן׃", "תהלים 145:16"], "פס": ["פֶּ֤לֶס ׀ וּמֹאזְנֵ֣י מִ֭שְׁפָּט לַיהֹוָ֑ה מַ֝עֲשֵׂ֗הוּ כׇּל־אַבְנֵי־כִֽיס׃", "משלי 16:11"], "פע": ["פָּרַ֛ס כּ֥וּשׁ וּפ֖וּט אִתָּ֑ם כֻּלָּ֖ם מָגֵ֥ן וְכוֹבָֽע׃", "יחזקאל 38:5"], "פפ": ["פֶּ֥ן־אֶשְׂבַּ֨ע ׀ וְכִחַשְׁתִּי֮ וְאָמַ֗רְתִּי מִ֥י־יְ֫הֹוָ֥ה וּפֶֽן־אִוָּרֵ֥שׁ וְגָנַ֑בְתִּי וְ֝תָפַ֗שְׂתִּי שֵׁ֣ם אֱלֹהָֽי׃ {פ}", "משלי 30:9"], "פצ": ["פִּנִּ֥יתָ לְפָנֶ֑יהָ וַתַּשְׁרֵ֥שׁ שׇׁ֝רָשֶׁ֗יהָ וַתְּמַלֵּא־אָֽרֶץ׃", "תהלים 80:10"], "פר": ["פֶּן־יַסִּ֨ית אֶתְכֶ֤ם חִזְקִיָּ֙הוּ֙ לֵאמֹ֔ר יְהֹוָ֖ה יַצִּילֵ֑נוּ הַהִצִּ֜ילוּ אֱלֹהֵ֤י הַגּוֹיִם֙ אִ֣ישׁ אֶת־אַרְצ֔וֹ מִיַּ֖ד מֶ֥לֶךְ אַשּֽׁוּר׃", "ישעיהו 36:18"], "פש": ["פָּנִ֣ים ׀ בְּפָנִ֗ים דִּבֶּ֨ר יְהֹוָ֧ה עִמָּכֶ֛ם בָּהָ֖ר מִתּ֥וֹךְ הָאֵֽשׁ׃", "דברים 5:4"], "פת": ["פִּ֤י ׀ יְסַפֵּ֬ר צִדְקָתֶ֗ךָ כׇּל־הַיּ֥וֹם תְּשׁוּעָתֶ֑ךָ כִּ֤י לֹ֖א יָדַ֣עְתִּי סְפֹרֽוֹת׃", "תהלים 71:15"], "צא": ["צָרַ֨עַת נוֹשֶׁ֤נֶת הִוא֙ בְּע֣וֹר בְּשָׂר֔וֹ וְטִמְּא֖וֹ הַכֹּהֵ֑ן לֹ֣א יַסְגִּרֶ֔נּוּ כִּ֥י טָמֵ֖א הֽוּא׃", "ויקרא 13:11"], "צב": ["צִדְקָתְךָ֬ לֹֽא־כִסִּ֨יתִי ׀ בְּת֬וֹךְ לִבִּ֗י אֱמוּנָתְךָ֣ וּתְשׁוּעָתְךָ֣ אָמָ֑רְתִּי לֹא־כִחַ֥דְתִּי חַסְדְּךָ֥ וַ֝אֲמִתְּךָ֗ לְקָהָ֥ל רָֽב׃", "תהלים 40:11"], "צד": ["צַ֞ו אֶת־בְּנֵ֣י יִשְׂרָאֵ֗ל וְיִקְח֨וּ אֵלֶ֜יךָ שֶׁ֣מֶן זַ֥יִת זָ֛ךְ כָּתִ֖ית לַמָּא֑וֹר לְהַעֲלֹ֥ת נֵ֖ר תָּמִֽיד׃", "ויקרא 24:2"], "צה": ["צְרוּפָ֖ה אִמְרָתְךָ֥ מְאֹ֗ד וְֽעַבְדְּךָ֥ אֲהֵבָֽהּ׃", "תהלים 119:140"], "צו": ["צַדִּ֣יק יְ֭הֹוָה בְּכׇל־דְּרָכָ֑יו וְ֝חָסִ֗יד בְּכׇל־מַעֲשָֽׂיו׃", "תהלים 145:17"], "צח": ["צִיּ֣וֹן יִשְׁאָ֔לוּ דֶּ֖רֶךְ הֵ֣נָּה פְנֵיהֶ֑ם בֹּ֚אוּ וְנִלְו֣וּ אֶל־יְהֹוָ֔ה בְּרִ֥ית עוֹלָ֖ם לֹ֥א תִשָּׁכֵֽחַ׃", "ירמיהו 50:5"], "צי": ["צָעִ֣יר אָנֹכִ֣י וְנִבְזֶ֑ה פִּ֝קֻּדֶ֗יךָ לֹ֣א שָׁכָֽחְתִּי׃", "תהלים 119:141"], "צכ": ["צֶ֣דֶק וּ֭מִשְׁפָּט מְכ֣וֹן כִּסְאֶ֑ךָ חֶ֥סֶד וֶ֝אֱמֶ֗ת יְֽקַדְּמ֥וּ פָנֶֽיךָ׃", "תהלים 89:15"], "צל": ["צ֭וֹפִיָּה (הילכות) [הֲלִיכ֣וֹת] בֵּיתָ֑הּ וְלֶ֥חֶם עַ֝צְל֗וּת לֹ֣א תֹאכֵֽל׃", "משלי 31:27"], "צמ": ["צָ֭עֲקוּ וַיהֹוָ֣ה שָׁמֵ֑עַ וּמִכׇּל־צָ֝רוֹתָ֗ם הִצִּילָֽם׃", "תהלים 34:18"], "צנ": ["צְר֨וֹר הַמֹּ֤ר ׀ דּוֹדִי֙ לִ֔י בֵּ֥ין שָׁדַ֖י יָלִֽין׃", "שיר השירים 1:13"], "צס": ["צֶ֥דֶק צֶ֖דֶק תִּרְדֹּ֑ף לְמַ֤עַן תִּֽחְיֶה֙ וְיָרַשְׁתָּ֣ אֶת־הָאָ֔רֶץ אֲשֶׁר־יְהֹוָ֥ה אֱלֹהֶ֖יךָ נֹתֵ֥ן לָֽךְ׃ {ס}", "דברים 16:20"], "צע": ["צִדְקַ֣ת תָּ֭מִים תְּיַשֵּׁ֣ר דַּרְכּ֑וֹ וּ֝בְרִשְׁעָת֗וֹ יִפֹּ֥ל רָשָֽׁע׃", "משלי 11:5"], "צפ": ["צֶ֭דֶק לְפָנָ֣יו יְהַלֵּ֑ךְ וְיָשֵׂ֖ם לְדֶ֣רֶךְ פְּעָמָֽיו׃ {פ}", "תהלים 85:14"], "צצ": ["צְוָחָ֥ה עַל־הַיַּ֖יִן בַּחוּצ֑וֹת עָֽרְבָה֙ כׇּל־שִׂמְחָ֔ה גָּלָ֖ה מְשׂ֥וֹשׂ הָאָֽרֶץ׃", "ישעיהו 24:11"], "צק": ["צַוָּארֵ֖ךְ כְּמִגְדַּ֣ל הַשֵּׁ֑ן עֵינַ֜יִךְ בְּרֵכ֣וֹת בְּחֶשְׁבּ֗וֹן עַל־שַׁ֙עַר֙ בַּת־רַבִּ֔ים אַפֵּךְ֙ כְּמִגְדַּ֣ל הַלְּבָנ֔וֹן צוֹפֶ֖ה פְּנֵ֥י דַמָּֽשֶׂק׃", "שיר השירים 7:5"], "צר": ["צִידֹנִ֛ים יִקְרְא֥וּ לְחֶרְמ֖וֹן שִׂרְיֹ֑ן וְהָ֣אֱמֹרִ֔י יִקְרְאוּ־ל֖וֹ שְׂנִֽיר׃", "דברים 3:9"], "צש": ["צַ֚ו אֶת־בְּנֵ֣י יִשְׂרָאֵ֔ל וִֽישַׁלְּחוּ֙ מִן־הַֽמַּחֲנֶ֔ה כׇּל־צָר֖וּעַ וְכׇל־זָ֑ב וְכֹ֖ל טָמֵ֥א לָנָֽפֶשׁ׃", "במדבר 5:2"], "צת": ["צִדְקָתְךָ֣ צֶ֣דֶק לְעוֹלָ֑ם וְֽתוֹרָתְךָ֥ אֱמֶֽת׃", "תהלים 119:142"], "קא": ["קַדֶּשׁ־לִ֨י כׇל־בְּכ֜וֹר פֶּ֤טֶר כׇּל־רֶ֙חֶם֙ בִּבְנֵ֣י יִשְׂרָאֵ֔ל בָּאָדָ֖ם וּבַבְּהֵמָ֑ה לִ֖י הֽוּא׃", "שמות 13:2"], "קב": ["קֹֽנֶה־לֵּ֭ב אֹהֵ֣ב נַפְשׁ֑וֹ שֹׁמֵ֥ר תְּ֝בוּנָ֗ה לִמְצֹא־טֽוֹב׃", "משלי 19:8"], "קד": ["ק֤וֹל יְהֹוָ֨ה ׀ יְחוֹלֵ֣ל אַיָּלוֹת֮ וַֽיֶּחֱשֹׂ֢ף יְעָ֫ר֥וֹת וּבְהֵיכָל֑וֹ כֻּ֝לּ֗וֹ אֹמֵ֥ר כָּבֽוֹד׃", "תהלים 29:9"], "קה": ["קַוֵּ֥ה לְשָׁל֖וֹם וְאֵ֣ין ט֑וֹב לְעֵ֥ת מַרְפֵּ֖ה וְהִנֵּ֥ה בְעָתָֽה׃", "ירמיהו 8:15"], "קו": ["ק֤וֹל שָׁאוֹן֙ מֵעִ֔יר ק֖וֹל מֵהֵיכָ֑ל ק֣וֹל יְהֹוָ֔ה מְשַׁלֵּ֥ם גְּמ֖וּל לְאֹיְבָֽיו׃", "ישעיהו 66:6"], "קח": ["ק֥וּמִי א֖וֹרִי כִּ֣י בָ֣א אוֹרֵ֑ךְ וּכְב֥וֹד יְהֹוָ֖ה עָלַ֥יִךְ זָרָֽח׃", "ישעיהו 60:1"], "קט": ["קְח֤וּ לָכֶם֙ מִן־הָעָ֔ם שְׁנֵ֥ים עָשָׂ֖ר אֲנָשִׁ֑ים אִישׁ־אֶחָ֥ד אִישׁ־אֶחָ֖ד מִשָּֽׁבֶט׃", "יהושע 4:2"], "קי": ["ק֭וֹלִי שִׁמְעָ֣ה כְחַסְדֶּ֑ךָ יְ֝הֹוָ֗ה כְּֽמִשְׁפָּטֶ֥ךָ חַיֵּֽנִי׃", "תהלים 119:149"], "קכ": ["קוּמָ֣ה יְ֭הֹוָה אַל־יָעֹ֣ז אֱנ֑וֹשׁ יִשָּׁפְט֥וּ ג֝וֹיִ֗ם עַל־פָּנֶֽיךָ׃", "תהלים 9:20"], "קל": ["ק֤וֹל ׀ רִנָּ֬ה וִישׁוּעָ֗ה בְּאׇהֳלֵ֥י צַדִּיקִ֑ים יְמִ֥ין יְ֝הֹוָ֗ה עֹ֣שָׂה חָֽיִל׃", "תהלים 118:15"], "קמ": ["קוּמָ֤ה יְהֹוָ֗ה אֵ֭ל נְשָׂ֣א יָדֶ֑ךָ אַל־תִּשְׁכַּ֥ח (עניים) [עֲנָוִֽים]׃", "תהלים 10:12"], "קנ": ["ק֣וֹל יְ֭הֹוָה שֹׁבֵ֣ר אֲרָזִ֑ים וַיְשַׁבֵּ֥ר יְ֝הֹוָ֗ה אֶת־אַרְזֵ֥י הַלְּבָנֽוֹן׃", "תהלים 29:5"], "קס": ["קָרָ֤אתִי שִׁמְךָ֙ יְהֹוָ֔ה מִבּ֖וֹר תַּחְתִּיּֽוֹת׃ {ס}", "איכה 3:55"], "קע": ["קָר֣וֹב יְ֭הֹוָה לְנִשְׁבְּרֵי־לֵ֑ב וְֽאֶת־דַּכְּאֵי־ר֥וּחַ יוֹשִֽׁיעַ׃", "תהלים 34:19"], "קפ": ["קַוֵּ֗ה אֶל־יְ֫הֹוָ֥ה חֲ֭זַק וְיַאֲמֵ֣ץ לִבֶּ֑ךָ וְ֝קַוֵּ֗ה אֶל־יְהֹוָֽה׃ {פ}", "תהלים 27:14"], "קצ": ["ק֤וֹל רַעַמְךָ֨ ׀ בַּגַּלְגַּ֗ל הֵאִ֣ירוּ בְרָקִ֣ים תֵּבֵ֑ל רָגְזָ֖ה וַתִּרְעַ֣שׁ הָאָֽרֶץ׃", "תהלים 77:19"], "קר": ["קוֹל־יְהֹוָ֥ה בַּכֹּ֑חַ ק֥וֹל יְ֝הֹוָ֗ה בֶּהָדָֽר׃", "תהלים 29:4"], "קש": ["ק֣וֹל יְ֭הֹוָה יָחִ֣יל מִדְבָּ֑ר יָחִ֥יל יְ֝הֹוָ֗ה מִדְבַּ֥ר קָדֵֽשׁ׃", "תהלים 29:8"], "קת": ["קָר֣וֹב יְ֭הֹוָה לְכׇל־קֹרְאָ֑יו לְכֹ֤ל אֲשֶׁ֖ר יִקְרָאֻ֣הוּ בֶאֱמֶֽת׃", "תהלים 145:18"], "רא": ["רְבָ֥ה אִֽילָנָ֖א וּתְקִ֑ף וְרוּמֵהּ֙ יִמְטֵ֣א לִשְׁמַיָּ֔א וַחֲזוֹתֵ֖הּ לְס֥וֹף כׇּל־אַרְעָֽא׃", "דניאל 4:8"], "רב": ["רָצִ֣יתָ יְהֹוָ֣ה אַרְצֶ֑ךָ שַׁ֝֗בְתָּ (שבות) [שְׁבִ֣ית] יַעֲקֹֽב׃", "תהלים 85:2"], "רד": ["רַח֣וּם וְחַנּ֣וּן יְהֹוָ֑ה אֶ֖רֶךְ אַפַּ֣יִם וְרַב־חָֽסֶד׃", "תהלים 103:8"], "רה": ["רַבִּ֥ים אֹמְרִים֮ מִֽי־יַרְאֵ֢נ֫וּ ט֥וֹב נְֽסָה־עָ֭לֵינוּ א֨וֹר פָּנֶ֬יךָ יְהֹוָֽה׃", "תהלים 4:7"], "רו": ["רוֹצֶ֣ה יְ֭הֹוָה אֶת־יְרֵאָ֑יו אֶת־הַֽמְיַחֲלִ֥ים לְחַסְדּֽוֹ׃", "תהלים 147:11"], "רז": ["רְאוּבֵן֙ בְּכֹ֣רִי אַ֔תָּה כֹּחִ֖י וְרֵאשִׁ֣ית אוֹנִ֑י יֶ֥תֶר שְׂאֵ֖ת וְיֶ֥תֶר עָֽז׃", "בראשית 49:3"], "רח": ["רָאִ֙יתִי֙ אֶת־כׇּל־הַֽמַּעֲשִׂ֔ים שֶֽׁנַּעֲשׂ֖וּ תַּ֣חַת הַשָּׁ֑מֶשׁ וְהִנֵּ֥ה הַכֹּ֛ל הֶ֖בֶל וּרְע֥וּת רֽוּחַ׃", "קהלת 1:14"], "רט": ["רׇב־אֹ֭כֶל נִ֣יר רָאשִׁ֑ים וְיֵ֥שׁ נִ֝סְפֶּ֗ה בְּלֹ֣א מִשְׁפָּֽט׃", "משלי 13:23"], "רי": ["רְ֭אֵה כִּי־פִקּוּדֶ֣יךָ אָהָ֑בְתִּי יְ֝הֹוָ֗ה כְּֽחַסְדְּךָ֥ חַיֵּֽנִי׃", "תהלים 119:159"], "רכ": ["ר֣וּמָה עַל־שָׁמַ֣יִם אֱלֹהִ֑ים וְעַ֖ל כׇּל־הָאָ֣רֶץ כְּבוֹדֶֽךָ׃", "תהלים 108:6"], "רל": ["רַ֣ע רַ֭ע יֹאמַ֣ר הַקּוֹנֶ֑ה וְאֹזֵ֥ל ל֝֗וֹ אָ֣ז יִתְהַלָּֽל׃", "משלי 20:14"], "רמ": ["רַ֭בַּת שָֽׁכְנָה־לָּ֣הּ נַפְשִׁ֑י עִ֝֗ם שׂוֹנֵ֥א שָׁלֽוֹם׃", "תהלים 120:6"], "רנ": ["רְחַב־נֶ֭פֶשׁ יְגָרֶ֣ה מָד֑וֹן וּבֹטֵ֖חַ עַל־יְהֹוָ֣ה יְדֻשָּֽׁן׃", "משלי 28:25"], "רס": ["רָאִ֤יתָה יְהֹוָה֙ עַוָּ֣תָתִ֔י שׇׁפְטָ֖ה מִשְׁפָּטִֽי׃ {ס}", "איכה 3:59"], "רע": ["רַ֣ק הַבְּהֵמָ֗ה וּשְׁלַל֙ הָעִ֣יר הַהִ֔יא בָּזְז֥וּ לָהֶ֖ם יִשְׂרָאֵ֑ל כִּדְבַ֣ר יְהֹוָ֔ה אֲשֶׁ֥ר צִוָּ֖ה אֶת־יְהוֹשֻֽׁעַ׃", "יהושע 8:27"], "רפ": ["רֵ֘אשִׁ֤ית חׇכְמָ֨ה ׀ יִרְאַ֬ת יְהֹוָ֗ה שֵׂ֣כֶל ט֭וֹב לְכׇל־עֹֽשֵׂיהֶ֑ם תְּ֝הִלָּת֗וֹ עֹמֶ֥דֶת לָעַֽד׃ {פ}", "תהלים 111:10"], "רצ": ["רֹ֥עָה הִֽתְרֹעֲעָ֖ה הָאָ֑רֶץ פּ֤וֹר הִֽתְפּוֹרְרָה֙ אֶ֔רֶץ מ֥וֹט הִֽתְמוֹטְטָ֖ה אָֽרֶץ׃", "ישעיהו 24:19"], "רק": ["רֵ֥עֲךָ֨ (ורעה) [וְרֵ֪עַ] אָבִ֡יךָ אַֽל־תַּעֲזֹ֗ב וּבֵ֥ית אָחִ֗יךָ אַל־תָּ֭בוֹא בְּי֣וֹם אֵידֶ֑ךָ ט֥וֹב שָׁכֵ֥ן קָ֝ר֗וֹב מֵאָ֥ח רָחֽוֹק׃", "משלי 27:10"], "רר": ["רָ֘חַ֤שׁ לִבִּ֨י ׀ דָּ֘בָ֤ר ט֗וֹב אֹמֵ֣ר אָ֭נִי מַעֲשַׂ֣י לְמֶ֑לֶךְ לְ֝שׁוֹנִ֗י עֵ֤ט ׀ סוֹפֵ֬ר מָהִֽיר׃", "תהלים 45:2"], "רש": ["רַ֭בִּים מְבַקְשִׁ֣ים פְּנֵֽי־מוֹשֵׁ֑ל וּ֝מֵיְהֹוָ֗ה מִשְׁפַּט־אִֽישׁ׃", "משלי 29:26"], "רת": ["רְ֠אֵ֠ה נָתַ֨ן יְהֹוָ֧ה אֱלֹהֶ֛יךָ לְפָנֶ֖יךָ אֶת־הָאָ֑רֶץ עֲלֵ֣ה רֵ֗שׁ כַּאֲשֶׁר֩ דִּבֶּ֨ר יְהֹוָ֜ה אֱלֹהֵ֤י אֲבֹתֶ֙יךָ֙ לָ֔ךְ אַל־תִּירָ֖א וְאַל־תֵּחָֽת׃", "דברים 1:21"], "שא": ["שַׂ֭מֵּחַ נֶ֣פֶשׁ עַבְדֶּ֑ךָ כִּ֥י אֵלֶ֥יךָ אֲ֝דֹנָ֗י נַפְשִׁ֥י אֶשָּֽׂא׃", "תהלים 86:4"], "שב": ["שִׁ֗יר הַֽמַּ֫עֲל֥וֹת הַבֹּטְחִ֥ים בַּיהֹוָ֑ה כְּֽהַר־צִיּ֥וֹן לֹא־יִ֝מּ֗וֹט לְעוֹלָ֥ם יֵשֵֽׁב׃", "תהלים 125:1"], "שג": ["שָׁקַ֥דְתִּי וָאֶהְיֶ֑ה כְּ֝צִפּ֗וֹר בּוֹדֵ֥ד עַל־גָּֽג׃", "תהלים 102:8"], "שד": ["שִׁ֥יר הַֽמַּעֲל֗וֹת לְדָ֫וִ֥ד הִנֵּ֣ה מַה־טּ֭וֹב וּמַה־נָּעִ֑ים שֶׁ֖בֶת אַחִ֣ים גַּם־יָֽחַד׃", "תהלים 133:1"], "שה": ["שֶׁשָּׁ֨ם עָל֪וּ שְׁבָטִ֡ים שִׁבְטֵי־יָ֭הּ עֵד֣וּת לְיִשְׂרָאֵ֑ל לְ֝הֹד֗וֹת לְשֵׁ֣ם יְהֹוָֽה׃", "תהלים 122:4"], "שו": ["שִׁ֗יר הַֽמַּ֫עֲל֥וֹת אַ֭שְׁרֵי כׇּל־יְרֵ֣א יְהֹוָ֑ה הַ֝הֹלֵ֗ךְ בִּדְרָכָֽיו׃", "תהלים 128:1"], "שח": ["שָׁמַ֣ע יְ֭הֹוָה תְּחִנָּתִ֑י יְ֝הֹוָ֗ה תְּֽפִלָּתִ֥י יִקָּֽח׃", "תהלים 6:10"], "שט": ["שִׁוִּ֬יתִי יְהֹוָ֣ה לְנֶגְדִּ֣י תָמִ֑יד כִּ֥י מִֽ֝ימִינִ֗י בַּל־אֶמּֽוֹט׃", "תהלים 16:8"], "שי": ["שִׁיתָ֣ה יְ֭הֹוָה שׇׁמְרָ֣ה לְפִ֑י נִ֝צְּרָ֗ה עַל־דַּ֥ל שְׂפָתָֽי׃", "תהלים 141:3"], "שכ": ["שׁוּבָ֣ה יְ֭הֹוָה חַלְּצָ֣ה נַפְשִׁ֑י ה֝וֹשִׁיעֵ֗נִי לְמַ֣עַן חַסְדֶּֽךָ׃", "תהלים 6:5"], "של": ["שָׁל֣וֹם רָ֭ב לְאֹהֲבֵ֣י תוֹרָתֶ֑ךָ וְאֵֽין־לָ֥מוֹ מִכְשֽׁוֹל׃", "תהלים 119:165"], "שמ": ["שִׁ֗יר הַֽמַּ֫עֲל֥וֹת בְּשׁ֣וּב יְ֭הֹוָה אֶת־שִׁיבַ֣ת צִיּ֑וֹן הָ֝יִ֗ינוּ כְּחֹלְמִֽים׃", "תהלים 126:1"], "שנ": ["שַׁבְּחִ֣י יְ֭רוּשָׁלַ͏ִם אֶת־יְהֹוָ֑ה הַֽלְלִ֖י אֱלֹהַ֣יִךְ צִיּֽוֹן׃", "תהלים 147:12"], "שס": ["שִׁבְתְּךָ֖ בְּת֣וֹךְ מִרְמָ֑ה בְּמִרְמָ֛ה מֵאֲנ֥וּ דַעַת־אוֹתִ֖י נְאֻם־יְהֹוָֽה׃ {ס}", "ירמיהו 9:5"], "שע": ["שֹׁמֵ֣ר פְּתָאיִ֣ם יְהֹוָ֑ה דַּ֝לֹּתִ֗י וְלִ֣י יְהוֹשִֽׁיעַ׃", "תהלים 116:6"], "שפ": ["שִׂמְח֣וּ צַ֭דִּיקִים בַּיהֹוָ֑ה וְ֝הוֹד֗וּ לְזֵ֣כֶר קׇדְשֽׁוֹ׃ {פ}", "תהלים 97:12"], "שצ": ["שִׁמְע֥וּ דְבַר־יְהֹוָ֖ה בְּנֵ֣י יִשְׂרָאֵ֑ל כִּ֣י רִ֤יב לַֽיהֹוָה֙ עִם־יוֹשְׁבֵ֣י הָאָ֔רֶץ כִּ֠י אֵין־אֱמֶ֧ת וְֽאֵין־חֶ֛סֶד וְאֵֽין־דַּ֥עַת אֱלֹהִ֖ים בָּאָֽרֶץ׃", "הושע 4:1"], "שק": ["שֹׁפְטִ֣ים וְשֹֽׁטְרִ֗ים תִּֽתֶּן־לְךָ֙ בְּכׇל־שְׁעָרֶ֔יךָ אֲשֶׁ֨ר יְהֹוָ֧ה אֱלֹהֶ֛יךָ נֹתֵ֥ן לְךָ֖ לִשְׁבָטֶ֑יךָ וְשָׁפְט֥וּ אֶת־הָעָ֖ם מִשְׁפַּט־צֶֽדֶק׃", "דברים 16:18"], "שר": ["שִׁמְע֥וּ וְהַאֲזִ֖ינוּ אַל־תִּגְבָּ֑הוּ כִּ֥י יְהֹוָ֖ה דִּבֵּֽר׃", "ירמיהו 13:15"], "שש": ["שַׂר־חֲמִשִּׁ֖ים וּנְשׂ֣וּא פָנִ֑ים וְיוֹעֵ֛ץ וַחֲכַ֥ם חֲרָשִׁ֖ים וּנְב֥וֹן לָֽחַשׁ׃", "ישעיהו 3:3"], "שת": ["שִׁ֗יר הַֽמַּ֫עֲל֥וֹת הִנֵּ֤ה ׀ בָּרְכ֣וּ אֶת־יְ֭הֹוָה כׇּל־עַבְדֵ֣י יְהֹוָ֑ה הָעֹמְדִ֥ים בְּבֵית־יְ֝הֹוָ֗ה בַּלֵּילֽוֹת׃", "תהלים 134:1"], "תא": ["תּוֹעֲבַ֣ת מְ֭לָכִים עֲשׂ֣וֹת רֶ֑שַׁע כִּ֥י בִ֝צְדָקָ֗ה יִכּ֥וֹן כִּסֵּֽא׃", "משלי 16:12"], "תב": ["תּוֹעֲבַ֣ת יְ֭הֹוָה אֶ֣בֶן וָאָ֑בֶן וּמֹאזְנֵ֖י מִרְמָ֣ה לֹא־טֽוֹב׃", "משלי 20:23"], "תד": ["תְּהִלָּ֗ה לְדָ֫וִ֥ד אֲרוֹמִמְךָ֣ אֱלוֹהַ֣י הַמֶּ֑לֶךְ וַאֲבָרְכָ֥ה שִׁ֝מְךָ֗ לְעוֹלָ֥ם וָעֶֽד׃", "תהלים 145:1"], "תה": ["תְּאַבֵּד֮ דֹּבְרֵ֢י כָ֫זָ֥ב אִישׁ־דָּמִ֥ים וּמִרְמָ֗ה יְתָ֘עֵ֥ב ׀ יְהֹוָֽה׃", "תהלים 5:7"], "תו": ["תְּ֭פִלָּה לְעָנִ֣י כִֽי־יַעֲטֹ֑ף וְלִפְנֵ֥י יְ֝הֹוָ֗ה יִשְׁפֹּ֥ךְ שִׂיחֽוֹ׃", "תהלים 102:1"], "תז": ["תֵּ֥אָלַ֗מְנָה שִׂפְתֵ֫י־שָׁ֥קֶר הַדֹּבְר֖וֹת עַל־צַדִּ֥יק עָתָ֗ק בְּגַאֲוָ֥ה וָבֽוּז׃", "תהלים 31:19"], "תח": ["תָּכִ֣ין לְךָ֮ הַדֶּ֒רֶךְ֒ וְשִׁלַּשְׁתָּ֙ אֶת־גְּב֣וּל אַרְצְךָ֔ אֲשֶׁ֥ר יַנְחִֽילְךָ֖ יְהֹוָ֣ה אֱלֹהֶ֑יךָ וְהָיָ֕ה לָנ֥וּס שָׁ֖מָּה כׇּל־רֹצֵֽחַ׃", "דברים 19:3"], "תט": ["תַּ֭חְתָּיו חַדּ֣וּדֵי חָ֑רֶשׂ יִרְפַּ֖ד חָר֣וּץ עֲלֵי־טִֽיט׃", "איוב 41:22"], "תי": ["תְּפִלָּ֗ה לְדָ֫וִ֥ד הַטֵּֽה־יְהֹוָ֣ה אׇזְנְךָ֣ עֲנֵ֑נִי כִּֽי־עָנִ֖י וְאֶבְי֣וֹן אָֽנִי׃", "תהלים 86:1"], "תכ": ["תַּאֲוַ֬ת עֲנָוִ֣ים שָׁמַ֣עְתָּ יְהֹוָ֑ה תָּכִ֥ין לִ֝בָּ֗ם תַּקְשִׁ֥יב אׇזְנֶֽךָ׃", "תהלים 10:17"], "תל": ["תַּ֗חַת אֲשֶׁ֤ר לֹא־עָבַ֙דְתָּ֙ אֶת־יְהֹוָ֣ה אֱלֹהֶ֔יךָ בְּשִׂמְחָ֖ה וּבְט֣וּב לֵבָ֑ב מֵרֹ֖ב כֹּֽל׃", "דברים 28:47"], "תמ": ["תֵּן־לָהֶ֥ם יְהֹוָ֖ה מַה־תִּתֵּ֑ן תֵּן־לָהֶם֙ רֶ֣חֶם מַשְׁכִּ֔יל וְשָׁדַ֖יִם צֹמְקִֽים׃", "הושע 9:14"], "תנ": ["תַּ֭סְתִּירֵנִי מִסּ֣וֹד מְרֵעִ֑ים מֵ֝רִגְשַׁ֗ת פֹּ֣עֲלֵי אָֽוֶן׃", "תהלים 64:3"], "תס": ["תָּשִׁ֨יב לָהֶ֥ם גְּמ֛וּל יְהֹוָ֖ה כְּמַעֲשֵׂ֥ה יְדֵיהֶֽם׃ {ס}", "איכה 3:64"], "תע": ["תַּאֲוָ֣ה נִ֭הְיָה תֶּעֱרַ֣ב לְנָ֑פֶשׁ וְתוֹעֲבַ֥ת כְּ֝סִילִ֗ים ס֣וּר מֵרָֽע׃", "משלי 13:19"], "תפ": ["תְּהִלַּ֥ת יְהֹוָ֗ה יְֽדַבֶּ֫ר־פִּ֥י וִיבָרֵ֣ךְ כׇּל־בָּ֭שָׂר שֵׁ֥ם קׇדְשׁ֗וֹ לְעוֹלָ֥ם וָעֶֽד׃ {פ}", "תהלים 145:21"], "תצ": ["תַּֽחַת־כׇּל־הַשָּׁמַ֥יִם יִשְׁרֵ֑הוּ וְ֝אוֹר֗וֹ עַל־כַּנְפ֥וֹת הָאָֽרֶץ׃", "איוב 37:3"], "תק": ["תַּ֣עַן לְ֭שׁוֹנִי אִמְרָתֶ֑ךָ כִּ֖י כׇל־מִצְוֺתֶ֣יךָ צֶּֽדֶק׃", "תהלים 119:172"], "תר": ["תָּ֭בוֹא עַד־דּ֣וֹר אֲבוֹתָ֑יו עַד־נֵ֝֗צַח לֹ֣א יִרְאוּ־אֽוֹר׃", "תהלים 49:20"], "תש": ["תְּשִׁיתֵ֤מוֹ ׀ כְּתַנּ֥וּר אֵשׁ֮ לְעֵ֢ת פָּ֫נֶ֥יךָ יְ֭הֹוָה בְּאַפּ֣וֹ יְבַלְּעֵ֑ם וְֽתֹאכְלֵ֥ם אֵֽשׁ׃", "תהלים 21:10"], "תת": ["תִּפֹּ֨ל עֲלֵיהֶ֤ם אֵימָ֙תָה֙ וָפַ֔חַד בִּגְדֹ֥ל זְרוֹעֲךָ֖ יִדְּמ֣וּ כָּאָ֑בֶן עַד־יַעֲבֹ֤ר עַמְּךָ֙ יְהֹוָ֔ה עַֽד־יַעֲבֹ֖ר עַם־ז֥וּ קָנִֽיתָ׃", "שמות 15:16"]};
const FINAL_LETTER={'ך':'כ','ם':'מ','ן':'נ','ף':'פ','ץ':'צ'};
function nameVersesSegments(){
  if(!S.nameVerses)return[];
  const src=S.nameVersesSource||'tanakh';
  if(src==='custom'){
    const custom=String(S.nameVersesCustom||'').trim();
    return custom?['¶פסוקים אישיים'].concat(custom.split(/\n+/).map(x=>x.trim()).filter(Boolean)):[];
  }
  const name=String(S.nameVersesName||'').trim();
  if(!name)return[];
  const letters=[...stripNikud(name)].filter(c=>NAME_VERSES[c]||FINAL_LETTER[c]);
  if(!letters.length)return[];
  if(src==='tanakh'){
    const key=letters[0]+(FINAL_LETTER[letters[letters.length-1]]||letters[letters.length-1]);
    const hit=TANAKH_NAME_VERSES[key];
    if(hit)return['¶פסוק השם '+name,hit[0],'('+hit[1]+')'];
    /* אין בתנ״ך פסוק שמתחיל ומסתיים בצירוף הזה — נופלים לקי״ט */
  }
  return['¶פסוקים לפי אותיות השם '+name+' (תהלים קי״ט)']
    .concat(letters.map(c=>NAME_VERSES[FINAL_LETTER[c]||c]+'.'));
}
function personalPrayerSegments(){
  const sick=String(S.sickNames||'').split(/\n|;/).map(x=>x.trim()).filter(Boolean);
  const personal=String(S.personalText||'').trim();
  if(!sick.length&&!personal)return[];
  const out=['¶תפילה אישית'];
  if(sick.length)out.push('יהי רצון מלפניך יהוה אלהינו ואלהי אבותינו, שתשלח רפואה שלמה מן השמים, רפואת הנפש ורפואת הגוף, ל'+sick.join(', ל')+', בתוך שאר חולי ישראל.');
  if(personal)out.push(personal);
  return out;
}
/* חלופות בתוך סוגריים לפי זמן — מודע־ניקוד: ההוראה לא מנוקדת,
   הנוסח מנוקד, לכן הדפוס מתעלם מסימני ניקוד בין האותיות. */
const FLEX=s=>String(s).split('').map(c=>/[א-ת]/.test(c)?c+'[\\u0591-\\u05C7]*':
  c===' '?'\\s+':c.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('');
const flexRx=(s,flags)=>new RegExp(FLEX(s),flags||'g');
function transformInline(seg,ctx){
  let s=seg;
  const musafDay=condActive('musafDay',ctx)||ctx.motzeiShabbat;
  /* מגדיל/מגדול בברכת המזון */
  s=s.replace(new RegExp(FLEX('מגדיל')+'\\s*\\([^)]*?('+FLEX('מגדול')+')[^)]*\\)','g'),
    (m,g)=>musafDay||ctx.shabbat||ctx.yomTov?g:m.split('(')[0].trim());
  s=s.replace(new RegExp(FLEX('מגדל')+'\\s*\\([^)]*?('+FLEX('מגדול')+')[^)]*\\)','g'),
    (m,g)=>musafDay?g:m.split('(')[0].trim());
  s=s.replace(new RegExp('('+FLEX('מגדיל ישועות מלכו')+')\\s*\\([^)]*?('+FLEX('מגדול ישועות מלכו')+')[^)]*\\)','g'),
    (m,a,b)=>(ctx.shabbat||ctx.yomTov)?b:a);
  s=s.replace(new RegExp(FLEX('מגדיל')+'\\s*\\[('+FLEX('מגדול')+')\\]','g'),
    (m,g)=>musafDay||ctx.shabbat||ctx.yomTov?g:m.split('[')[0].trim());
  /* עשי״ת בתוך נוסח */
  s=s.replace(/\(\s*בעשי"ת\s+([^)]+)\)/g,(m,inner)=>ctx.aseret?inner:'');
  s=s.replace(new RegExp('\\(\\s*'+FLEX('בעשרת ימי תשובה:')+'\\s*([^)]+)\\)','g'),
    (m,inner)=>ctx.aseret?inner:'שלום');
  s=s.replace(new RegExp(FLEX('האל הקדוש')+'\\s*\\(('+FLEX('המלך הקדוש')+')\\)','g'),
    (m,g)=>ctx.aseret?g:m.split('(')[0].trim());
  s=s.replace(new RegExp(FLEX('האל')+'\\s*\\(\\s*בשבת שובה:\\s*('+FLEX('המלך')+')\\)\\s*('+FLEX('הקדוש')+')','g'),
    (m,a,b)=>ctx.aseret?a+' '+b:'האל '+b);
  s=s.replace(new RegExp('\\(\\s*בעשי[״"]ת\\s+('+FLEX('המלך המשפט')+'):?\\)','g'),
    (m,g)=>ctx.aseret?g:'');
  s=s.replace(new RegExp(FLEX('האל')+'\\s+בעש[י״"]ת:?\\s+('+FLEX('המלך הקדוש')+')','g'),
    (m,g)=>ctx.aseret?g:'האל הקדוש');
  /* קדיש: ולעלא מכל בעשי״ת */
  s=s.replace(new RegExp(FLEX('לעלא')+'\\s*\\(\\s*בעשי"ת\\s+('+FLEX('ולעלא מכל')+')\\)','g'),
    (m,g)=>ctx.aseret?g:'לעלא');
  s=s.replace(/בעשי"ת\s+(?=[\u0591-\u05C7]*ו)/g,ctx.aseret?'':'');
  if(!ctx.aseret)s=s.replace(new RegExp(FLEX('ולעלא מכל')+'\\s+(?='+FLEX('ברכתא')+')','g'),'');
  /* עושה שלום: ברחמיו בעדות המזרח */
  s=s.replace(/\(\s*לפי נוסח עדות המזרח מוסיפים:\s*([^)]+)\)/g,
    (m,inner)=>/Edot HaMizrach/.test(ctx.nusach||S.nusach)?inner:'');
  /* שבת/יו״ט בתוך עמידת מועדים ומי שברך */
  s=s.replace(/\(\s*בשבת וברשות שבת מלכתא\.?\)/g,ctx.shabbat?'וברשות שבת מלכתא':'');
  s=s.replace(/\(\s*ביו"ט וברשות יומא טבא אושפיזא קדישא\.?\)/g,ctx.yomTov?'וברשות יומא טבא אושפיזא קדישא':'');
  s=s.replace(/\(\s*בסוכה וברשות שבעה אושפיזין[^)]*\)/g,ctx.sukkot?'וברשות שבעה אושפיזין עלאין קדישין':'');
  s=s.replace(/\(\s*בשבת:\s*([^)]+)\)/g,(m,inner)=>ctx.shabbat?inner:'');
  s=s.replace(/\(\s*לשבת\s+([^)]+)\)/g,(m,inner)=>ctx.shabbat?inner:'');
  s=s.replace(/\(\s*בשבת\s+([^)]+)\)/g,(m,inner)=>ctx.shabbat?inner:'');
  s=s.replace(/\(\s*ביו"ט\s+([^)]+)\)/g,(m,inner)=>ctx.yomTov?inner:'');
  s=s.replace(/\(\s*ליו"ט\s+([^)]+)\)/g,(m,inner)=>ctx.yomTov?inner:'');
  s=s.replace(/\(\s*לר"ה ויו"כ\s+([^)]+)\)/g,(m,inner)=>(ctx.roshHashana||ctx.yomKippur)?inner:'');
  s=s.replace(/\(\s*ביו"כ\s+([^)]+)\)/g,(m,inner)=>ctx.yomKippur?inner:'');
  s=s.replace(/\(\s*במוצ"ש אומרים:\s*([^)]+)\)/g,(m,inner)=>ctx.motzeiShabbat?inner:'');
  /* ברכת השנים וגבורות לפי עונה, בתוך קטע ארוך */
  s=s.replace(new RegExp(FLEX('ותן בקיץ ברכה')+'\\s*\\(\\s*בחורף\\s+('+FLEX('טל ומטר לברכה')+')\\)','g'),
    (m,g)=>ctx.rain?'ותן '+g:'ותן ברכה');
  if(!ctx.rain)s=s.replace(flexRx('ותן טל ומטר לברכה'),'ותן ברכה');
  if(!ctx.winter)s=s.replace(new RegExp('('+FLEX('משיב הרוח ומוריד')+')\\s+'+FLEX('הגשם'),'g'),'$1 הַטָּל');
  /* רבונו של עולם: בראש השנה אין אומרים ותמחל */
  s=s.replace(/\(\s*בר"ה אין אומרים זה\s+([^)]+)\)/g,(m,inner)=>ctx.roshHashana?'':inner);
  /* אבינו מלכנו בתענית ציבור בסוגריים מרובעים */
  s=s.replace(/\[\s*בתענית ציבור\s+([^\]]+)\]/g,(m,inner)=>ctx.fast?inner:'');
  /* סוגריי קיצור לא קשורים: (את צמח וגו') וכדומה אינם נוסח */
  s=s.replace(/\([^)]*(וגו|וכו)['׳]?[^)]*\)/g,'');
  s=s.replace(/\[\s*[^\]]*(וגו|וכו)['׳]?[^\]]*\]/g,'');
  /* תוספת יום בסוגריים: רק ביום השייך */
  const dayParen=[[/\(\s*בשבת\s+([^)]+)\)/g,ctx.shabbat],[/\(\s*בחול\s+([^)]+)\)/g,!ctx.shabbat&&!ctx.yomTov],
    [/\(\s*בראש חודש\s+([^)]+)\)/g,ctx.roshChodesh],[/\(\s*בראש חדש\s+([^)]+)\)/g,ctx.roshChodesh],
    [/\(\s*בחנוכה\s+([^)]+)\)/g,ctx.chanukah],[/\(\s*בפורים\s+([^)]+)\)/g,ctx.purim],
    [/\(\s*בתענית\s+([^)]+)\)/g,ctx.fast],[/\(\s*בצום\s+([^)]+)\)/g,ctx.fast]];
  for(const [rx,on] of dayParen)s=s.replace(rx,(m,inner)=>on?inner:'');
  return s.replace(/\s{2,}/g,' ').replace(/ ([,.])/g,'$1').trim();
}
/* כותרות ברכה קצרות בתוך העמידה (בנין ירושלים, מלכות בית דוד, שלום…)
   אינן נוסח תפילה: מוצגות ככותרת קטנה מובחנת, לא בגופן התפילה. */
const INLINE_HEADS=new Set(['אבות','גבורות','קדושת השם','קדושה','דעת','תשובה','סליחה',
 'גאולה','רפואה','ברכת השנים','קיבוץ גלויות','ברכת המשפט','ברכת המינים','על הצדיקים',
 'בנין ירושלים','מלכות בית דוד','שומע תפילה','שומע תפלה','עבודה','הודאה','שלום','תחנון',
 'ברכת כהנים','קדיש','עלינו','אשרי','עמידה','מודים','רצה','יעלה ויבא','על הניסים','עננו',
 'דין','בינה','צדיקים','קוה','הודו','וידוי','חנוכה','פורים','אבלות','משניות','יוצרות','קדיש שלם','חצי קדיש','קריאת שמע על המיטה','סדר הבדלה','תיקון רחל','תיקון לאה','תפילת חנה','פרקי אבות','אשת חיל','ידיד נפש','מעוז צור','ספירת העומר','ברכת הלבנה','קידוש לבנה']);
INLINE_HEADS.add('בניין ירושלים');INLINE_HEADS.add('ברכת הדין');INLINE_HEADS.add('ברכת המינים');
INLINE_HEADS.add('קדושת היום');INLINE_HEADS.add('ברכת כהנים');INLINE_HEADS.add('תחנון');
const normHead=t=>cleanText(t).replace(/[\u05BE\-–—]/g,' ').replace(/[:.׃]+$/,'').replace(/\s+/g,' ').trim();
const isInlineHead=t=>INLINE_HEADS.has(normHead(t));
function inferServiceKey(ref){
  const r=String(ref||'').toLowerCase();
  if(/neilah|ne'ila/.test(r))return'neilah';
  if(/kabbalat/.test(r))return'kabbalat';
  if(/shabbat.*mincha|mincha.*shabbat/.test(r))return'shabbat-mincha';
  if(/shabbat.*(maariv|arvit)/.test(r))return'shabbat-maariv';
  if(/shabbat.*shacharit/.test(r))return'shabbat-shacharit';
  if(/musaf|mussaf/.test(r))return'musaf';
  if(/mincha|minchah/.test(r))return'mincha';
  if(/maariv|arvit/.test(r))return'maariv';
  if(/shacharit/.test(r))return'shacharit';
  return null;
}
/* ===== סיווג רוחבי של כל קטע בסידור (ביקורת 21.12.2026) =====
   נסרקו כל 846 חלקי הסידור בארבעת הנוסחים (14,735 קטעים מספריא).
   הדפוס בסידור המודפס: נוסח תפילה מנוקד, הוראות/הערות הלכה/כותרות
   אינן מנוקדות. לכן הסיווג משלב דפוסי לשון עם יחס ניקוד, וקטע מעורב
   (הוראה לא מנוקדת בתוך תפילה מנוקדת, או להפך) מפוצל לחלקיו:
   תפילה בגדול מנוקד, כותרת קטנה מובחנת, הערה תמיד קטנה כתומה. */
const nikudRatio=raw=>{const letters=(String(raw).match(/[א-ת]/g)||[]).length;
  const nik=(String(raw).match(/[\u0591-\u05C7]/g)||[]).length;
  return{letters,nik,ratio:letters?nik/letters:0}};
const PRAYER_START=/^(ברוך אתה|יהי רצון|אלהינו|רבונו|רבון העולמים|שמע ישראל|אשרי|מזמור|הללויה|יתגדל|עלינו לשבח|מודה אני|אדני שפתי|יהיו לרצון|עושה שלום|אבינו מלכנו|לשם יחוד|הריני|פתח אליהו|אנא בכח|אדון עולם|יגדל אלהים|מה טובו|לכו נרננה|ברוך שאמר|ישתבח|אמת ויציב|השכיבנו|והוא רחום|אלהי נשמה|נשמת כל חי|ישמח משה|אתה אחד|לכה דודי|קדוש קדוש|ברכו את)/;
const SPEAKER_LABEL=/^(חזן|החזן|קהל|הקהל|שליח ציבור|הש"ץ|הש״ץ|יחיד|היחיד|ציבור|הציבור|כהנים|הכהנים|העולה|המפטיר|המזמן|האב|האיש|האשה|לבן|לבת|לזכר|לנקבה|בלחש|בקול|ועונים|עונים|ואומר|אומר|וממשיך|ממשיכים|ג"פ|ג׳פ|פעם אחת|ז' פעמים|ג' פעמים|למנחה|לשחרית|לערבית|לחוה"מ|לשבועות|ומנחתם|על הפת|על היין|ברה"ש|ביו"ט|בר"ח|חו"ק|במתי|אבותי|ליו"ט|לר"ה|בשבת|בחול|בקיץ|בחורף)[:\s\-–]*$/;
function isInstructionNote(t,raw){
  if(!t)return false;
  const nr0=nikudRatio(raw);
  /* נוסח מנוקד ארוך אינו הערה, גם אם מתחיל ב״ביום״/״מי ש״/״כתוב״
     (קריאת הנשיא, משניות שבת, מי שברך, פיוטים) */
  if(nr0.letters>40&&nr0.ratio>0.3&&
     !/^(יאמר|אומרים|ואומרים|נוהגים|מנהג|אין אומרים|אין נופלין|אין תחנון|אם שכח|אם טעה|טעה|שכח|כשיגיע|כשאומר|דיני|הערה|החזן אומר|הקהל עונים|שליח ציבור)/.test(t))
    return false;
  if(isHalachaNote(t))return true;
  const nr=nikudRatio(raw);
  /* הוראה/הערה ארוכה לא מנוקדת בתוך סידור מנוקד */
  if(nr.letters>=28&&nr.ratio<0.08&&!PRAYER_START.test(t)&&
     !/^(שים שלום|שלום רב|אדיר במרום|רחום וחנון|יתגדל|כי אשמרה שבת|למען אמתך|פרק [א-ת]+ |משנה |אמר רבי|רבי .* אומר)/.test(t))return true;
  if(/^(יאמר|אומרים|ואומרים|מוסיפין|מדלגין|כופלין|חוזרין|מברכין|עונים|נוהגים|ונהגו|נהגו|מנהג|יש נוהגים|יש מי ש|קודם|אחרי|לאחר|לפני|בסוף|בתחילת|ביום|בימים|בט' אב|בט״ו|הש"ץ|הש״ץ|והעולה|ומחזירין|מחזירין|מחזירים|מוציאין|מוציאים|נוטלין|נוטל|יעמוד ויאמר|ישב ויאמר|ישב וישתה|חייב אדם|טוב לומר|מתפללים|עיקר|ארבעה צריכים|הרוצה|טועם|יכוין|יכון|ויכוין|צריך|אין ל|לא יאמר|לא יברך|הרואה|היוצא|מי שאינו|מי ש|כל אדם יאמר|כתוב ב|כתב הרב|סגולה לומר|תפילה זו יאמר|תפלה זו יאמר|זה הזמר|זה הפיוט|פיוט|סליחה|פזמון|מחבר|שם המחבר|מיוסד|חיבר|חיברה|סדר ברכת|סדר הפרשת|שעור|שיעור|פרות משנים|בכל לילות|בכל שבתות|יחיד המתפלל|מעין ז|אין להפסיק|אין לענות|בליל ראש חודש יש|בתעניות ציבור אומרים|נהגו להזכיר|ככה יעשה|אחד עשר פסוקים|שבעה פסוקים|עשרה פסוקים|סליחות לימי|בערב שבת אומרים|במוצאי|בשני וחמישי|בימים שני|מר"ח אלול|מראש חדש אלול|מראש חודש אלול|בשבת שלפני|בחג השבועות לפני|בליל ראשון|בשמחת תורה בשחרית|מוזגים כוס|ישתה החתן|אוחז את הטלית|יניח התפילין|ואחר הנחת|ואחר כך לוקחת|נוטל מן|לוקח מן|יבדוק החמץ|היוצא בימי|על ריח טוב|הרואה חבירו|הרואה קשת|ברכת הקשת:|סדר ברכת האילנות|לחש לעין הרע|תפילה מהגה|פיוט להרב|אשר חיבר|כל אדם|יזהר כל אדם|קבעו פסוקים|המתפלל צריך|איתא בזהר|במה דברים אמורים|מודעת זאת|מה שתקנו|משה רבינו ונביאים|מי שאינו מדקדק|הטעם שנהגו|תקנו לומר|כשיגיע הלילה|אומר השכיבנו וחותם|הטעם שתקנו|אע"פ שאמרו|יקיף את השולחן|זהו סדר|ערבית אחר התפלה מתחילין|בערבית שחרית ומנחה אומר|אחר שיניח|כיון שהתחיל|כשיאמר|ואומר שמע ישראל\. ונהגו|בברכה זו נכללים|צריך לברך בפני|כשיגיע שליח צבור|אחר שהניח|יעשה צרכיו|קודם שיקרא|בויברך דויד יעמוד|שמוציאים ספר תורה אומרים|מודים דרבנן בחזרת|מודים דרבנןבחזרת|בחזרת הש"ץ אומרים|אם יש יותר מכהן|וכשעומדים הכהנים|וכשמתחיל שליח ציבור|הרוצה להתענות|יאמר הקריאת שמע באימה|נוסח עננו|בתענית אומר היחיד|ביום שאין אומרים תחנון אין אומרים זה|בימים שאין|בימים שא"א|מנהג טוב לומר|מנהג ישראל|מנהג החסידים|מנהג ספרד|נוהגים לומר|נוהגים שהכהן|יש נוהגים לומר|אומרים פרשת התמיד|מזמור לתודה יש|בתענית ציבור ובעשי"ת אומרים כאן|יעמוד ויאמר וידוי|חייב אדם לקרוא את המגלה|לפני קריאת המגילה מברך|ביום אומרים אחר קריאת המגלה|עיקר קידוש הלבנה|נוהגים להוציא|נוהגים להרבות|בחנוכה אומרים מזמור|מתפללים כמו|מתפללים כשאר|בתענית ציבור מוציאין|בראש חודש וביום טוב ובחול המועד אומר החזן|יש נוהגים שקודם הבדיקה|ליום [א-ת]'|מלים:|לשיטת|ואח"כ יאמר|וממשיך יהי רצון|אם הפירות|כשפותחין|ואמר הש"ץ|וכשנותן האב|ובימים שאין|סגולה נפלאה|והמתירים משיבים|אם המסובים|ושותה המברך|ואחר שיהדק|כשמכניסים|יש שנוהגים|אם עלו כהנים|בעבור אב ואם)/.test(t)
     &&!/^יאמר נא ישראל/.test(t))return true;
  if(/(אין אומרים|אין מברכין|אין נופלין|אין תחנון|אין ברכת כהנים|אין להפסיק|אין לענות)/.test(t)&&!PRAYER_START.test(t))return true;
  if(/\((שו"ע|שולחן ערוך|משנה ברורה|רמ"א|מג"א|ט"ז|בא"ח|כה"ח|דה"ח|חיי אדם|אבודרהם|ערוך השולחן|קיצור|קיצשו"ע|מורה באצבע|לבוש|טור|מגן אברהם|כף החיים|סי'|סימן|א"ר סי'|עי' מ"ב|ראה ויק"ר)/.test(t)&&!PRAYER_START.test(t))return true;
  if(/^(החזן|הקהל|הציבור|שליח ציבור|הכהנים|המתפלל|הקורא|הש"ץ|הש״ץ|העולה|המפטיר) (אומר|עונים|עונה|פותח|כורע|קם|עומד|מברך|חוזר|קורא|יברך)/.test(t))return true;
  if(/^(בכל השנה|בשאר ימות השנה|בימות החמה|בימות הגשמים|אם אמר|ואם אמר|כשאומר|כשכורע|כשהוא כורע|לאחר ברכת כהנים יאמרו|יאמרו הציבור|אומר הציבור|עונים הציבור|אין נופלין על פניהם)/.test(t))return true;
  if(t.length<=70&&/[:׃]$/.test(t)&&/(יאמרו|אומרים|אומר|עונים|הציבור|החזן|הקהל|כהנים)/.test(t)&&!PRAYER_START.test(t))return true;
  const nr1=nikudRatio(raw);
  if(nr1.letters<=36&&nr1.ratio<0.12&&/(אומרים|יאמר|אומר|מברך|עונה|סימן:|מברכין|קוראים|פותחים|מוליכים|עומדים|שותה|יטול|ויאמר|ואומר|יברך|קורין|נוהגין|נותן עיניו|תפילה נאה לומר)/.test(t))return true;
  if(/^(בשבת|בחול|בראש חודש|בראש חדש|בחנוכה|בפורים|ביו"ט|ביום טוב|בחול המועד|בעשי"ת|בתענית|בצום|במוסף|בשחרית|במנחה|בערבית|בימות|בקיץ|בחורף|ביחיד|בציבור|בשבת תשובה|בעשרת ימי תשובה)[^א-ת]{0,4}(אומרים|אומר|יאמר|אין|יש|מוסיפין|מוסיף|מדלגין|כופלין|חוזרין|מברכין|מתפללים|קורין|מוציאים|מוציאין)/.test(t))return true;
  return false;
}
function isHeadingSeg(t,raw){
  if(PRAYER_START.test(t)||/^(שים שלום|שלום רב|אדיר במרום|רחום וחנון|יתגדל|אלהינו ואלהי אבותינו ברכנו)/.test(t))return false;
  const nr=nikudRatio(raw);
  if(nr.letters>34||nr.ratio>=0.12)return false;
  if(SPEAKER_LABEL.test(t))return false;
  if(/^(יאמר|אומרים|נוהגים|מנהג|קודם|אחרי|לפני|אין|יש|צריך|חייב|טוב לומר)/.test(t))return false;
  if(/(אומרים|יאמר|אומר|מברך|משיבים|מלים:|סימן:|לשיטת|סגולה)/.test(t))return false;
  if(/^(אם |כש|ואחר|ואח"כ|ליום|בעבור|ושותה|רבי .* הוסיף)/.test(t))return false;
  return true;
}
/* האם ההערה שייכת ליום/לתפילה הנוכחיים */
function noteGate(t,ctx){
  if(/בימים שאין אומרים בהם תחנון|בימים שאין אומרים תחנון|בימים שא"א בו תחנון|בימים שאין גומרים את ההלל/.test(t))
    return ctx.noTachanun||ctx.roshChodesh||ctx.cholHaMoed;
  if(/בימים שני וחמישי|בשני וחמישי כשאומרים תחנון/.test(t))return ctx.dow===1||ctx.dow===4;
  if(/בט' אב ויוה"כ אין אומרים/.test(t))return ctx.tishaBAv||ctx.yomKippur;
  if(/חנוכה|פורים|על הנסים/.test(t)&&/אין אומרים|אומרים על|אומרים כאן|אומרים בהודאה|גומרים ההלל|מתפללים כמו/.test(t)&&!/מנהג|נוהגים לומר מזמור/.test(t))
    return ctx.alHanissim;
  if(/בעשי"ת|עשרת ימי תשובה|שבת תשובה|המלך הקדוש|המלך המשפט|בספר חיים/.test(t)&&!/בכל השנה|בשאר ימות|בימות השנה/.test(t))
    return ctx.aseret;
  if(/תשעה באב/.test(t)&&/אומרים|נחם/.test(t))return ctx.tishaBAv;
  if(/ראש חודש|יעלה ויבא/.test(t)&&/שכח|טעה|אין אומרים למנצח|אומר החזן קדיש/.test(t))return ctx.yaaleh;
  if(/נופלין|תחנון/.test(t)&&/אין|לא/.test(t)&&!/בימים שאין/.test(t))return ctx.tachanun;
  if(/מר"ח אלול|מראש חדש אלול|מראש חודש אלול/.test(t)){
    const m=ctx.h&&ctx.h.month;return m==='Elul'||m==='Tishri'}
  return true;
}
/* פיצול קטע מעורב לרצפי ניקוד: רצף לא־מנוקד ארוך = הוראה/הערה,
   רצף מנוקד = תפילה. רצפים קצרים נשארים בתוך התפילה. */
function splitByNikudRuns(raw){
  const words=String(raw).split(/\s+/).filter(Boolean);
  const voc=w=>/[\u0591-\u05C7]/.test(w)&&/[א-ת]/.test(w);
  const runs=[];
  for(const w of words){const v=voc(w);
    if(runs.length&&runs[runs.length-1].v===v)runs[runs.length-1].words.push(w);
    else runs.push({v,words:[w]})}
  const isNoteRun=r=>!r.v&&((r.words.length>=3&&
    (r.words.join(' ').match(/[א-ת]/g)||[]).length>=10)||
    (r.words.length<=2&&/^(בקיץ:?|בחורף:?|בעשי"ת:?|בעשי״ת:?|בעש"ת|בשבת:|בר"ח:|בר"ה:|מסיים:|בעשי"ת מסיים:|בעשי״ת מסיים:)$/.test(r.words.join(' '))));
  if(!runs.some(r=>r.v&&r.words.length>=3)||!runs.some(isNoteRun))return null;
  const parts=[];
  for(const r of runs){
    const text=r.words.join(' ');
    if(isNoteRun(r))parts.push({type:'rubric',text});
    else if(parts.length&&parts[parts.length-1].type==='prayer')
      parts[parts.length-1].text+=' '+text;
    else parts.push({type:'prayer',text});
  }
  return parts.length>1?parts:null;
}
/* הוראה לא־מנוקדת + תפילה לא־מנוקדת באותו קטע (למשל מזמור בלי ניקוד) */
function splitPlainPrefix(raw){
  const t=stripNikud(raw).trim();
  const m=t.match(/^(חזן:|חזן -|חזן (?!(אומר|עונה|מברך|קורא))|קהל:|קהל -|קהל (?!(עונים|אומר))|קהל וחזן:|הקהל -|הקהל:|יחיד אומר:|יחיד:|ציבור:|לאחר הקריאה מברך:|לפני הקריאה מברך:|העולה מברך:|המפטיר מברך:|יש אומרים|וחוזר ואומר|והעולה חוזר ואומר:?|הש"ץ חוזר ואומר:?|הש״ץ חוזר ואומר:?|יש נוהגים לומר|נוהגים לומר|נוהגים שהכהן יברך הילד וידבר(?: \([^)]*\))?|אחרי קריאת ההפטרה אומר המפטיר ברכות אלו:|קודם קריאת ההפטרה יברך המפטיר(?: ברכה זו)?:|לפני קריאת המגילה מברך החזן בעמידה[^:]*:|הרוצה להתענות[^]*?בנוסח זה|יאמר הקריאת שמע באימה[^]*?והכוונה כך:)\s+/);
  if(m&&t.length-m[0].length>=(/ואומר|חזן:|קהל:|הקהל:/.test(m[1])?12:30)){
    /* ממפים את אורך הקידומת הלא־מנוקדת חזרה לטקסט המקורי */
    let plainLen=0,idx=0;const target=m[0].trim().length;
    while(idx<raw.length&&plainLen<target){
      if(!/[\u0591-\u05C7]/.test(raw[idx]))plainLen++;idx++}
    return[{type:'rubric',text:raw.slice(0,idx).trim()},
           {type:'prayer',text:raw.slice(idx).trim()}];
  }
  return null;
}
/* סיווג קטע אחד לחלקים מסומנים: ¶ הערה כתומה, ¤ כותרת, אחרת תפילה.
   מחזיר מערך (ריק אם הקטע לא שייך ליום/לתפילה). */
function classifySegment(raw,ctx){
  const t0=cleanText(raw);
  if(isInlineHead(t0)){
    const h=normHead(t0);
    if(h==='תחנון'&&!ctx.tachanun)return[];
    if(h==='ברכת כהנים'&&ctx.birkatKohanim===false)return[];
    return['¤'+h];
  }
  /* כותרת ברכה בתחילת קטע + נוסח אחריה */
  const headPrefix=t0.match(/^([^:׃]{2,28})[:׃]\s+(\S[\s\S]{20,})$/);
  if(headPrefix&&isInlineHead(headPrefix[1])){
    const h=normHead(headPrefix[1]);
    if(h==='תחנון'&&!ctx.tachanun)return[];
    if(h==='ברכת כהנים'&&ctx.birkatKohanim===false)return[];
    return['¤'+h,...classifySegment(headPrefix[2],ctx)];
  }
  /* קידומת מותנית קצרה + נוסח: בחנוכה אומרים: בימי מתתיה… */
  const condPrefix=t0.match(/^(בחנוכה אומרים:?|בפורים אומרים:?|בתשעה באב אומרים:?|בראש חדש ובחול המועד אומרים זה:?|בראש חודש ובחול המועד אומרים זה:?|בעשי"ת:|בעשי״ת|בעשי"ת מסיים:|אם אין כהנים אומר החזן:?|אם אין עולים כהנים אומר החזן:?|החזן בלחש:|החזן:|קהל:|הקהל:)\s+/);
  if(condPrefix&&t0.length-condPrefix[0].length>=20){
    const gate=/חנוכה/.test(condPrefix[1])?ctx.chanukah:
      /פורים/.test(condPrefix[1])?ctx.purim:
      /תשעה באב/.test(condPrefix[1])?ctx.tishaBAv:
      /ראש ח|ראש חדש/.test(condPrefix[1])?ctx.yaaleh:
      /בעשי/.test(condPrefix[1])?ctx.aseret:
      /כהנים|החזן בלחש/.test(condPrefix[1])?ctx.birkatKohanim!==false:true;
    if(!gate)return[];
    let plainLen=0,idx=0;const target=condPrefix[0].trim().length;
    while(idx<raw.length&&plainLen<target){
      if(!/[\u0591-\u05C7]/.test(raw[idx]))plainLen++;idx++}
    const rest=raw.slice(idx).trim();
    const out=[];
    if(S.showNotes!==false)out.push('¶'+raw.slice(0,idx).trim());
    out.push(...classifySegment(rest,ctx));
    return out;
  }
  const transformed=transformInline(raw,ctx);
  const parts=splitByNikudRuns(transformed)||splitPlainPrefix(transformed);
  if(parts){
    const out=[];
    for(let i=0;i<parts.length;i++){
      const p=parts[i],pt=stripNikud(p.text).trim();
      if(p.type==='rubric'){
        /* הוראת עשי״ת באמצע עמידה: התוספת שאחריה מותנית */
        if(/^(בעשרת ימי תשובה|בשבת תשובה) אומרים:?$/.test(pt)||/^בעשי"ת מסיים:?$/.test(pt)||/^בעשי״ת מסיים:?$/.test(pt)){
          const next=parts[i+1];
          if(next&&next.type==='prayer'){
            if(ctx.aseret){out.push(transformInline(next.text,ctx))}
            else{
              /* מדלגים על משפט התוספת, שומרים את המשך הברכה */
              const nt=stripNikud(next.text).trim();
              if(/^המלך (הקדוש|המשפט):?$/.test(nt)){/* רק סיום חלופי */}
              else if(/^השלום /.test(nt))out.push(next.text.replace(/^\S+\s+/,'שלום '));
              else if(/^המלך הקדוש שאין כמוהו/.test(nt))
                out.push(next.text.replace(/^\S+\s+/,''));
              else{
                const dot=next.text.indexOf('.');
                const rest=dot>=0?next.text.slice(dot+1).trim():'';
                if(rest)out.push(transformInline(rest,ctx));
              }
            }
            i++;continue;
          }
          continue;
        }
        /* תווית יום לפני נוסח במעין שלש / ברכת השנים */
        const dayLabel=pt.match(/^(בשבת|בר"ח|בר"ה|ביום טוב ובחוה"מ|בחוה"מ|בקיץ|בחורף):?$/);
        if(dayLabel){
          const gate=dayLabel[1]==='בשבת'?ctx.shabbat:
            dayLabel[1]==='בר"ח'?ctx.roshChodesh:
            dayLabel[1]==='בר"ה'?ctx.roshHashana:
            dayLabel[1]==='בקיץ'?!ctx.rain:
            dayLabel[1]==='בחורף'?ctx.rain:
            ctx.yomTov||ctx.cholHaMoed;
          const next=parts[i+1];
          if(next&&next.type==='prayer'){
            if(gate)out.push(transformInline(next.text,ctx));
            i++;continue;
          }
          continue;
        }
        /* הוראה שמגדירה את הנוסח שאחריה */
        const next=parts[i+1];
        let gateNext=null;
        if(/בתענית אומר היחיד עננו/.test(pt))gateNext=!!ctx.fast;
        else if(/ביום שאין אומרים תחנון אין אומרים זה/.test(pt))gateNext=!!ctx.tachanun;
        else if(/בשבת ויום טוב אין אומרים פסוק זה/.test(pt))gateNext=!ctx.shabbat&&!ctx.yomTov;
        else if(/^(בחנוכה|בפורים) אומרים:?$/.test(pt))gateNext=pt.startsWith('בחנוכה')?!!ctx.chanukah:!!ctx.purim;
        if(gateNext!==null&&next&&next.type==='prayer'){
          if(gateNext)out.push(transformInline(next.text,ctx));
          i++;continue;
        }
        if(noteGate(pt,ctx)&&S.showNotes!==false)out.push('¶'+p.text);
      }else{
        const cc=contentCondition(pt);
        if(cc&&!condActive(cc,ctx))continue;
        const sub=splitPlainPrefix(p.text);
        if(sub){for(const sp of sub){
          if(sp.type==='rubric'){if(S.showNotes!==false)out.push('¶'+sp.text)}
          else out.push(transformInline(sp.text,ctx))}}
        else out.push(transformInline(p.text,ctx));
      }
    }
    return out.filter(Boolean);
  }
  const t=stripNikud(transformed).trim();
  if(SPEAKER_LABEL.test(t))return S.showNotes!==false?['¶'+transformed]:[];
  if(isInstructionNote(t,transformed))
    return noteGate(t,ctx)&&S.showNotes!==false?['¶'+transformed]:[];
  if(isHeadingSeg(t,transformed))return['¤'+transformed];
  return[transformed];
}

/* ===== שיר של יום: רק המזמור של היום =====
   בכל הנוסחים העלה מכיל את כל ששת הימים (ובעדות המזרח גם מזמורי
   מועדים/צומות, ובספרד/חב״ד הושיענו וקדיש יתום אחרי כל יום — מכאן
   החזרה חמש פעמים). מציגים רק את היום הנוכחי + תוספת ששייכת להיום,
   וסיום הושיענו/קדיש פעם אחת. */
function filterShirShelYom(segments,ctx){
  const DAYS={'ראשון':0,'שני':1,'שלישי':2,'רביעי':3,'חמישי':4,'ששי':5,'שישי':5};
  const dayStart=t=>{
    let m=t.match(/^מזמור ליום (ראשון|שני|שלישי|רביעי|חמישי|ששי|שישי)/);
    if(m)return DAYS[m[1]];
    m=t.match(/^ב(ראשון|שני|שלישי|רביעי|חמישי|שישי|ששי) בשבת/);
    if(m)return DAYS[m[1]];
    return -1;
  };
  const fastName=(ctx.kind&&ctx.kind.fast&&ctx.kind.fast.name)||'';
  const specialGate=t=>{
    if(/^בצום גדליה|^בעשרה בטבת|^בצום עשרה בטבת/.test(t))
      return /גדליה|עשרה בטבת/.test(fastName);
    if(/^למחרת יום הכיפורים/.test(t))
      return !!(ctx.h&&ctx.h.month==='Tishri'&&ctx.h.day===11);
    if(/^בחנוכה/.test(t))return !!ctx.chanukah;
    if(/^בתענית אסתר ובפורים|^בפורים/.test(t))return !!ctx.purim||/אסתר/.test(fastName);
    if(/^בשבעה עשר בתמוז/.test(t))return /שבעה עשר בתמוז/.test(fastName);
    if(/^בבית האבל/.test(t))return false; /* לא ברירת מחדל */
    if(/^בראש חדש אחר שיר|^בראש חודש אחר שיר/.test(t))return !!ctx.roshChodesh;
    if(/^מר"ח אלול|^מראש חדש אלול|^מראש חודש אלול/.test(t))return !!ctx.elulSeason;
    if(/^ויש שמוסיפים/.test(t))return true;
    if(/^ואומרים קדיש/.test(t))return true;
    return null;
  };
  const out=[];let inShir=false,keep=true,seenHoshienu=false,shabbatNote=false;
  for(const raw of segments){
    const t=stripNikud(raw).trim();
    if(raw.startsWith('§')){
      inShir=/שיר של יום/.test(raw);keep=true;seenHoshienu=false;
      out.push(raw);continue;
    }
    if(!inShir&&t==='שיר של יום'){inShir=true;keep=true;seenHoshienu=false;out.push(raw);continue}
    if(!inShir){out.push(raw);continue}
    const d=dayStart(t);
    if(d>=0){
      keep=(d===ctx.dow);
      if(ctx.dow===6&&!shabbatNote){shabbatNote=true;
        out.push('¶בשבת אומרים מזמור שיר ליום השבת במוסף, לא את שיר של יום של חול.')}
      if(keep)out.push(raw);
      continue;
    }
    const sg=specialGate(t);
    if(sg!==null){keep=sg;if(keep)out.push(raw);continue}
    if(/^הושיענו/.test(t)){
      if(seenHoshienu){keep=false;continue}
      seenHoshienu=true;out.push(raw);continue;
    }
    if(/^\(?הושיענו וכו/.test(t)){ /* סיום ספרד: פעם אחת בלבד */
      if(seenHoshienu){keep=false;continue}
      seenHoshienu=true;out.push('¶הושיענו וגו׳, וקדיש יתום.');continue;
    }
    if(/^קדיש יתום/.test(t)){out.push(raw);continue}
    /* סיום התפילה אחרי שיר של יום באותו עלה אינו חלק מהמזמור:
       אין כאלוהינו, קדיש דרבנן, ברכו, עלינו וקדיש יתום תמיד נשארים */
    if(seenHoshienu&&/^(אין כאלוהינו|אין כאלהינו|יתגדל|ברכו את|עלינו לשבח|קדיש|פטום הקטורת|אמר רבי אלעזר)/.test(t))
      keep=true;
    if(keep)out.push(raw);
  }
  return out;
}
/* חלק שלם ששייך רק ליום/אירוע מסוים — בתפילה מורכבת בלבד, לא כשפותחים
   את החלק עצמו מתוכן העניינים. */
function sectionSkip(head,ctx){
  if(!ctx.assembled)return false;
  const h=cleanText(head);
  if(/ברכי נפשי/.test(h))return !ctx.roshChodesh;
  if(/^לדוד/.test(h))return !ctx.elulSeason;
  if(/קריאת התורה|קריאה לתורה|הוצאת ספר תורה|החזרת ספר תורה|הכנסת ספר תורה/.test(h)||h==='ספר תורה'){
    /* שחרית: רק ביום קריאה. מנחת חול: רק תענית ציבור. מנחת שבת: כן.
       ערב שבת/ערבית/מוסף: לא. פתיחה ישירה מהתוכן אינה מסוננת. */
    if(ctx.service==='shacharit'||ctx.service==='shabbat-shacharit')return !ctx.torahDay;
    if(ctx.service==='mincha')return !ctx.fast;
    if(ctx.service==='shabbat-mincha')return false;
    if(ctx.service)return true;
    return false;
  }
  if(/ערבית למוצאי שבת|תוספות למוצאי שבת|^ויהי נעם|^ויתן לך/.test(h))return !ctx.motzeiShabbat;
  if(/ברוך ה׳ לעולם|ברוך יהוה לעולם|ברוך ה' לעולם/.test(h))return true;
  if(/ברכת הלבנה|קידוש לבנה/.test(h)&&/maariv/.test(ctx.service||''))return true;
  if(/קריאת שמע על המיטה/.test(h)&&/maariv/.test(ctx.service||''))return true;
  if(/ספירת העומר/.test(h))return !ctx.omer;
  if(/מי שברך (לחולים|ליולדת|לנער|לבת|לעולה)|^לחולים|^יולדת|בר מצוה|בת מצוה|זבד הבת|לשבת חתן|ברכת הגומל/.test(h))return true;
  if(/הכרזת ראש חדש|הכרזת ראש חודש|ברכת החודש/.test(h))return !ctx.mevarchim;
  if(/הכרזת תענית/.test(h))return !ctx.fastSoon;
  if(/^אב הרחמים/.test(h))return !(ctx.service==='shabbat-shacharit'&&
    !ctx.mevarchim&&!ctx.roshChodesh&&!ctx.yomTov&&!ctx.cholHaMoed);
  /* אשכנז: גוש קריאת התורה מפוצל לכותרות־משנה בלי כותרת קריאת התורה */
  if(ctx.service==='shacharit'&&!ctx.torahDay&&
     /^(אל ארך אפים|ויהי בנסוע|בריך שמה|לך השם|לך ה׳|ותגלה ותראה|ברכת התורה|הגבהה|יהי רצון|יהללו|ובנוחה יאמר)/.test(h))
    return true;
  if(h==='לשבת ראש חודש'||h==='לשבת ראש חדש')return !ctx.roshChodesh;
  if(h==='לשבת'&&(ctx.service==='musaf'||ctx.service==='shabbat-shacharit'))return !!ctx.roshChodesh;
  return false;
}
function filterConditionalSegments(segments,ctx){
  segments=filterShirShelYom(segments,ctx);
  const out=[],found=new Set();
  let skipSection=false,seenAvinu=false,personalDone=false,versesDone=false,skipKohanim=false,skipTachanun=false;
  /* תחנון ארוך שני/חמישי: גוש שלם שמדלגים עליו בשאר הימים ובמנחה.
     skipLong=בתוך גוש ארוך, longThroughKaddish=עדות המזרח (הגוש כולל
     את הקדיש שבסופו), skipNextKaddish=הקדיש שלפני אל מלך בעדות
     המזרח, שלא אומרים אותו בשני וחמישי. */
  let skipLong=false,longThroughKaddish=false,skipNextKaddish=false,skipReturn=false,prevHead='';
  const tachSvc=ctx.service==='shacharit'||ctx.service==='mincha';
  const longHead=h=>/והוא רחום|לשני וחמישי|שני וחמישי/.test(h)||
    (/אלהי ישראל|אל׳ ישראל|אל' ישראל/.test(h)&&!/שומר/.test(h));
  const dailyResume=t=>/^(רחום וחנון חטאתי|לדוד אליך|שומר ישראל|ואנחנו לא נדע|אשרי יושבי|אל ארך אפים|ויהי בנסע|עלינו לשבח)/.test(t);
  const plainAll=segments.map(x=>stripNikud(x).trim());
  const hasSim=plainAll.some(x=>/^שים שלום/.test(x));
  const hasRav=plainAll.some(x=>/^שלום רב/.test(x));
  const personalSegs=personalPrayerSegments(),verseSegs=nameVersesSegments();
  const hasAmidah=segments.some(x=>/אדני שפתי תפתח|רפאנו/.test(stripNikud(x)));
  const pushPersonal=()=>{if(!personalDone&&personalSegs.length){out.push(...personalSegs);personalDone=true}};
  const pushVerses=()=>{if(!versesDone&&verseSegs.length){out.push(...verseSegs);versesDone=true}};
  for(let i=0;i<segments.length;i++){
    const raw=segments[i],t=stripNikud(raw).trim();
    if(raw.startsWith('§')){
      const head=raw.slice(1).trim();
      skipSection=false;skipLong=false;longThroughKaddish=false;skipNextKaddish=false;skipReturn=false;skipKohanim=false;
      if(skipTachanun){
        if(/קדיש|עלינו/.test(cleanText(head)))skipTachanun=false;
        else{skipSection=true;continue}
      }
      if(ctx.assembled&&longHead(cleanText(head))){found.add('tachanun');
        if(!ctx.longTachanun){skipSection=true;continue}}
      if(ctx.assembled&&/^(שומר ישראל|ואנחנו לא נדע|נפילת אפיים)/.test(cleanText(head))){
        found.add('tachanun');if(!ctx.tachanun){skipSection=true;continue}}
      if(ctx.service==='shacharit'&&!ctx.torahDay&&/^חצי קדיש/.test(cleanText(head))&&
         /ברכת התורה|ברכת הגומל|הגבהה|יהללו/.test(prevHead)){skipSection=true;prevHead=head;continue}
      prevHead=head;
      if(sectionSkip(head,ctx)){skipSection=true;continue}
      if(/^(תחנון|וידוי)/.test(head)){found.add('tachanun');
        if(!ctx.tachanun&&!ctx.yomKippur&&ctx.assembled){
          /* מדלגים על גוף התחנון בלבד, לא על כל העלה: הקדיש שבסופו
             (תתקבל/שלם/יהא שלמא) ועלינו נשארים בכל יום. */
          skipTachanun=true;continue}}
      /* חלקי תענית שלמים בסידור (קריאה לתענית ציבור, אבינו מלכנו, סליחות)
         מוצגים רק ביום צום בפועל — י״א בטבת אינו צום, רק י׳ בטבת.
         אבינו מלכנו גם בעשרת ימי תשובה, ופעם אחת בלבד (היה כפול). */
      if(/קריאה לתענית|תענית ציבור/.test(head)){found.add('fast');
        if(!ctx.fast||(ctx.service&&!['shacharit','mincha'].includes(ctx.service))){skipSection=true;continue}}
      if(/^אבינו מלכנו/.test(head)){found.add('fast');
        if(seenAvinu||!(ctx.fast||ctx.aseret)||
           (ctx.service&&!['shacharit','mincha','neilah'].includes(ctx.service))){skipSection=true;continue}
        seenAvinu=true}
      if(/^סליחות/.test(head)&&/תענית|צום|טבת|תמוז|גדליה|אסתר/.test(head)){found.add('fast');
        if(!ctx.fast){skipSection=true;continue}}
      if(/ברכת כהנים/.test(head)&&ctx.birkatKohanim===false){skipSection=true;continue}
      if(/^מוסף/.test(head)&&ctx.service&&ctx.service!=='musaf'&&
         !(ctx.shabbat||ctx.roshChodesh||ctx.cholHaMoed||ctx.yomTov)){skipSection=true;continue}
      if(/^(סדר )?הלל/.test(head)){found.add('roshChodesh');
        if(!(ctx.roshChodesh||ctx.chanukah||ctx.cholHaMoed||ctx.yomTov)){skipSection=true;continue}
        if(ctx.service&&!/shacharit/.test(ctx.service)){skipSection=true;continue}}
      out.push(raw);continue;
    }
    if(skipSection)continue;
    if(tachSvc&&!ctx.longTachanun){
      if(skipLong){
        if(dailyResume(t)||(!longThroughKaddish&&/^יתגדל/.test(t))){
          skipLong=false;longThroughKaddish=false;
        }else continue;
      }
      if(!skipLong){
        if(/בימי שני וחמישי מוסיפים|בימים שני וחמישי מוסיפים|בשני וחמישי מוסיפים/.test(t)){
          skipLong=true;longThroughKaddish=true;found.add('tachanun');continue}
        if(/^והוא רחום יכפר עון/.test(t)||/^אל מלך יושב על כסא רחמים/.test(t)||
           /^אנשי אמונה אבדו/.test(t)||/^תמהנו מרעות/.test(t)||
           /^אלהינו ואלהי אבותינו[,.]? אל תעש עמנו כלה/.test(t)){
          skipLong=true;longThroughKaddish=false;found.add('tachanun');continue}
      }
    }
    if(tachSvc&&ctx.longTachanun&&
       /בימים שני וחמישי אין אומרים את הקדיש הזה|בימי שני וחמישי אין אומרים את הקדיש/.test(t)){
      skipNextKaddish=true;continue}
    if(skipNextKaddish){
      if(/^אל מלך/.test(t))skipNextKaddish=false;
      else if(/^(יתגדל|יהא שמה|יתברך|תתקבל|יהא שלמא|עושה שלום|חצי קדיש|קדיש)/.test(t))continue;
      else skipNextKaddish=false;
    }
    /* יהי רצון לכונן את בית חיינו: רק שני וחמישי שאומרים תחנון */
    if((tachSvc||ctx.assembled)&&!ctx.longTachanun&&/^יהי רצון מלפני אבינו שבשמים לכונן/.test(t))continue;
    if(ctx.assembled&&/^shabbat/.test(ctx.service||'')&&
       /^אל ארך אפים (ומלא רחמים|ורב חסד)/.test(t))continue;
    /* אל ארך אפים לפני הוצאת ספר תורה: בעדות המזרח/ספרד/חב״ד רק ביום
       שיש בו תחנון (שני/חמישי/תענית); באשכנז בכל יום קריאת תורה. */
    if(ctx.service==='shacharit'&&!ctx.tachanun&&!/Ashkenaz/.test(ctx.nusach||S.nusach)&&
       /^אל ארך אפים (ומלא רחמים|ורב חסד)/.test(t))continue;
    /* יהי ה׳ אלהינו עמנו (עדות המזרח): רק ביום שאין בו תחנון */
    if(ctx.service==='shacharit'&&ctx.tachanun&&/Edot HaMizrach/.test(ctx.nusach||S.nusach)&&
       /^יהי (יהוה|ה׳|ה') אלהינו עמנו/.test(t))continue;
    /* למנצח יענך באשרי: רק ביום שאומרים בו תחנון */
    if(ctx.service==='shacharit'&&!ctx.tachanun&&
       (/^למנצח מזמור לדוד יענך/.test(t)||/^יענך יהוה ביום צרה/.test(t)))continue;
    if(!t||/^\([^)]*(וגו|וכו)['׳][^)]*\)\.?$/.test(t)||/^(וגו|וכו)['׳]\.?$/.test(t))continue;
    /* תחנון שלא אומרים היום: מדלגים על ההערה ועל גוף התחנון עד קדיש/עלינו */
    if(skipTachanun){
      if(/^(יתגדל|קדיש|עלינו לשבח|אבינו מלכנו)/.test(t)||
         (t.length<70&&/קדיש (תתקבל|שלם|יהא שלמא|יתום)/.test(t)))skipTachanun=false;
      else continue;
    }
    /* החזרת ספר תורה בתוך עלה אשרי/ובא לציון: רק ביום קריאה.
       ביום ראשון רגיל אין יהללו/לדוד/ובנחה — מדלגים עד סוף העלה. */
    if(skipReturn)continue;
    if(ctx.assembled&&/ומחזירין את ספר התורה|מחזירין את ספר התורה|כשמחזירים הס|שמוציאין ספר תורה אומרים יהללו|בשעת הכנסת ס/.test(t)){
      const returnOk=(ctx.service==='shacharit'||ctx.service==='shabbat-shacharit')?ctx.torahDay:
        ctx.service==='mincha'?!!ctx.fast:ctx.service==='shabbat-mincha';
      if(!returnOk){skipReturn=true;continue}
    }
    if(ctx.assembled&&ctx.service==='shacharit'&&!ctx.torahDay&&
       /^יהללו את ?שם/.test(t)){skipReturn=true;continue}
    if(!ctx.tachanun&&(/^(אין נופלין על פניהם|נופלין על פניהם)/.test(t)||normHead(t)==='תחנון')){
      skipTachanun=true;continue;
    }
    /* ברכת כהנים: אלהינו… ברכנו, הפסוקים, לאחר ברכת כהנים ואדיר במרום
       שייכים רק כשיש נשיאת כפים. במנחה רגילה ובערבית מדלגים על כל הגוש. */
    const kohanimStart=/^(בתענית ציבור אומר השליח ציבור:?\s*)?(אם אין (עולים )?כהנים אומר החזן:?\s*)?(החזן בלחש:?\s*)?אלהינו ואלהי אבותינו[,.]? ברכנו בברכה/.test(t)||/^ברכנו בברכה המשלשת/.test(t);
    const kohanimVerse=/^(יברכך|יאר|ישא) יהוה/.test(t);
    const kohanimAfter=/^לאחר ברכת כהנים/.test(t)||/^אדיר במרום שוכן בגבורה/.test(t);
    if(kohanimStart){
      skipKohanim=ctx.birkatKohanim===false;
      if(skipKohanim)continue;
      out.push(...classifySegment(raw,ctx));continue;
    }
    if(skipKohanim){
      if(/^(שים שלום|שלום רב|יהיו לרצון)/.test(t))skipKohanim=false;
      else{
        const m=t.match(/(שים שלום|שלום רב)[\s\S]*$/);
        if(m&&kohanimAfter){skipKohanim=false;out.push(m[0]);continue}
        continue;
      }
    }
    if(ctx.birkatKohanim===false&&kohanimVerse)continue;
    if(ctx.birkatKohanim===false&&kohanimAfter)continue;
    /* שים שלום מול שלום רב כששניהם מודפסים באותה עמידה */
    if(hasSim&&hasRav){
      if(/^שים שלום/.test(t)&&ctx.simShalom===false)continue;
      if(/^שלום רב/.test(t)&&ctx.simShalom!==false)continue;
    }
    if(isInlineHead(t)){
      const nxt=plainAll[i+1]||'';
      if(normHead(t)==='שלום'&&hasSim&&hasRav&&
         ((/^שים שלום/.test(nxt)&&ctx.simShalom===false)||
          (/^שלום רב/.test(nxt)&&ctx.simShalom!==false)))continue;
      if(normHead(t)==='תחנון'&&!ctx.tachanun){skipTachanun=true;continue}
      out.push('¤'+normHead(t));continue;
    }
    /* זימון שהשמחה במעונו (חתן/שבע ברכות): לא להציג כברירת מחדל */
    if(t==='רבותי נברך:'&&segments.slice(i,i+7).some(x=>stripNikud(x).includes('שהשמחה במעונו'))&&i>0){
      found.add('sheva');
      let j=i;while(j<segments.length&&!stripNikud(segments[j]).includes('שהשמחה במעונו'))j++;
      while(j<segments.length&&stripNikud(segments[j]).includes('שהשמחה במעונו'))j++;
      if(ctx.sheva)for(let k=i;k<j;k++)out.push(...classifySegment(segments[k],ctx));
      i=j-1;continue;
    }
    if(t.includes('שהשמחה במעונו')||/^דוי הסר/.test(t)){
      found.add('sheva');if(ctx.sheva)out.push(...classifySegment(raw,ctx));continue;
    }
    const dn=dayNameLineKey(t);
    if(dn){found.add(dn==='roshChodesh'?'roshChodesh':'yomTov');
      if(ctx[dn])out.push(transformInline(raw,ctx));continue}
    const rc=((splitByNikudRuns(raw)||splitPlainPrefix(raw))||PRAYER_START.test(t))?null:rubricCondition(t);
    if(rc&&t.length<90){
      const key=rc==='yaaleh'?'roshChodesh':rc==='alHanissim'?'chanukah':
        rc==='summer'?'winter':rc==='dry'?'rain':rc;
      if(ADD_LABELS[key])found.add(key);
      if(rc==='alHanissim'){found.add('chanukah');found.add('purim')}
      const next=segments[i+1];
      const nextPlain=next?stripNikud(next).trim():'';
      const nextIsContent=next&&!next.startsWith('§')&&!rubricCondition(nextPlain)&&
        !/^(יתגדל|ברכו את|אשרי יושבי|עלינו לשבח|אדני שפתי|שמע ישראל|אין כאלוהינו|אין כאלהינו)/.test(nextPlain);
      if(condActive(rc,ctx)){
        out.push('¶'+raw);
        if(nextIsContent){out.push(...classifySegment(next,ctx));i++}
      }else if(nextIsContent)i++; /* מדלגים על ההוראה ועל התוספת */
      continue;
    }
    if(rc&&t.length>=90){ /* הוראה ארוכה: התוכן יסונן לפי עצמו */
      if(condActive(rc,ctx)&&S.showNotes!==false)out.push('¶'+raw);
      continue;
    }
    const cc=contentCondition(t);
    if(cc){
      const key=cc==='yaaleh'?'roshChodesh':cc==='alHanissim'?'chanukah':
        cc==='summer'||cc==='notAseret'?'winter':cc==='dry'?'rain':cc;
      if(cc==='notAseret')found.add('aseret');
      else if(ADD_LABELS[key])found.add(key);
      if(cc==='alHanissim'){found.add('chanukah');found.add('purim')}
      const active=cc==='notAseret'?!ctx.aseret:condActive(cc,ctx);
      if(active)out.push(...classifySegment(raw,ctx));
      continue;
    }
    if(hasAmidah&&/^יהיו לרצון אמרי פי/.test(t)){
      if(S.personalPlace==='end')pushPersonal();
      pushVerses();
    }
    out.push(...classifySegment(raw,ctx));
    if(hasAmidah&&S.personalPlace==='refaenu'&&/רפאנו/.test(t)&&/ונרפא|רופא חולי/.test(t))pushPersonal();
    if(hasAmidah&&S.personalPlace==='shomea'&&/שומע תפלה|שומע תפילה/.test(t))pushPersonal();
  }
  if(hasAmidah){pushPersonal();pushVerses()}
  /* בלי כפילויות: אותה הערה כתומה פעם אחת בלבד, קטע זהה ברצף פעם אחת,
     והושיענו/קדיש־יתום של שיר של יום פעם אחת. תוויות קצרות (חזן:/קהל:)
     חוזרות כדין ואינן מסוננות. */
  const seenNotes=new Set();let seenHoshienu=false;const deduped=[];
  for(const seg of out){
    const plain=stripNikud(seg).trim();
    if(seg.startsWith('¶')&&seg.length>16){
      if(seenNotes.has(plain))continue;
      seenNotes.add(plain);
    }
    if(/^הושיענו/.test(plain)){
      if(seenHoshienu)continue;
      seenHoshienu=true;
    }
    if(deduped.length&&deduped[deduped.length-1]===seg&&!seg.startsWith('§'))continue;
    deduped.push(seg);
  }
  return{segs:deduped,found};
}
function additionsBarHTML(ctx,found){
  found=found||new Set();
  const now=new Date();
  const active=[];
  if(ctx.shabbat)active.push('רצה');
  if(ctx.yaaleh)active.push('יעלה ויבוא'+(ctx.dayName?' · '+ctx.dayName:''));
  if(ctx.chanukah)active.push('על הניסים לחנוכה');
  if(ctx.purim)active.push('על הניסים לפורים');
  if(ctx.fast)active.push('עננו');
  if(ctx.aseret)active.push('זכרנו לחיים · המלך הקדוש');
  if(found.has('winter'))active.push(ctx.winter?'משיב הרוח ומוריד הגשם':'מוריד הטל');
  if(found.has('rain'))active.push(ctx.rain?'ותן טל ומטר לברכה':'ברכה');
  if(ctx.sheva)active.push('שהשמחה במעונו');
  if(ctx.longTachanun)active.push('תחנון ארוך (שני וחמישי) וקריאת התורה');
  else if(ctx.tachanun&&(ctx.service==='shacharit'||ctx.service==='mincha'))active.push('תחנון');
  if(ctx.service==='shacharit'&&ctx.torahDay&&!ctx.longTachanun)active.push('קריאת התורה');
  const toggles=[...found].filter(k=>ADD_LABELS[k]);
  return `<div class="additions-bar">
    <div class="additions-head"><b>תוספות להיום</b><span>${esc(DOW_HE[ctx.dow])} · ${esc(hebrewDate(now))}</span></div>
    <div class="additions-active">${active.length?esc(active.join(' · ')):'נוסח חול רגיל, בלי תוספות מיוחדות'}</div>
    ${ctx.motzeiShabbat?'<div class="additions-note">מוצאי שבת — אם הסעודה התחילה בשבת, הפעל ״שבת״ למטה כדי לומר רצה.</div>':''}
    <div class="additions-toggles">${toggles.map(k=>
      `<button class="add-toggle ${ctx[k]?'on':''}" onclick="toggleAddition('${k}')" aria-pressed="${!!ctx[k]}">${ctx[k]?'✓ ':''}${esc(ADD_LABELS[k])}</button>`).join('')}</div>
    <div class="additions-toggles"><button class="add-toggle ${S.showNotes!==false?'on':''}" onclick="toggleNotes()" aria-pressed="${S.showNotes!==false}">${S.showNotes!==false?'✓ ':''}הערות הלכתיות (כתום קטן)</button></div>
    <div class="additions-note">המתגים לשינוי ידני בלבד; ברירת המחדל לפי היום והשעה. ההערות ההלכתיות תמיד בגופן קטן כתום, מובחן מהתפילה.</div>
  </div>`;
}
window.toggleNotes=()=>{S.showNotes=S.showNotes===false?true:false;if(S.showNotes&&S.notesMode==='hidden')S.notesMode='short';saveS();rerenderCurrent()};
window.toggleAddition=k=>{
  const ctx=additionsContext();
  addOverrides[k]=!ctx[k];
  rerenderCurrent();
};


/* ===== לוח ניווט בתוך תפילה / ספר ===== */
let currentNavItems=[],navDrawerOpen=false,navScrollHandler=null;
const NAV_PRAYERS=[['שחרית','שחרית'],['מנחה','מנחה'],['ערבית','ערבית'],
  ['ברכת המזון','ברכת המזון'],['מעין שלוש','מעין שלוש'],['אשר יצר','אשר יצר'],
  ['קריאת שמע על המיטה','קריאת שמע על המיטה'],['קבלת שבת','קבלת שבת'],['מוסף','מוסף']];
function navDrawerHTML(){
  return `<button class="nav-fab" id="navFab" onclick="openNavDrawer()" aria-label="פתיחת לוח ניווט">
    <span class="nav-fab-ic">☰</span> ניווט</button>
  <div class="nav-overlay" id="navOverlay" onclick="closeNavDrawer()"></div>
  <aside class="nav-drawer" id="navDrawer" aria-label="לוח ניווט">
    <div class="nav-drawer-head"><span class="nav-orn">❦</span><b>לוח ניווט</b>
      <button class="nav-close" onclick="closeNavDrawer()" aria-label="סגירת לוח ניווט">✕</button></div>
    <input class="nav-search" id="navSearch" placeholder="חיפוש חלק, למשל: עמידה, הרחמן, פרק…" oninput="filterNavDrawer(this.value)">
    <div class="nav-list" id="navList"></div>
    <div class="nav-prayers"><div class="nav-prayers-title">קפיצה לתפילה או ברכה אחרת</div>
      <div class="nav-prayer-chips">
        ${NAV_PRAYERS.map(([he])=>`<button class="nav-prayer-chip" onclick="navGoPrayer('${he}')">${he}</button>`).join('')}
        <button class="nav-prayer-chip" onclick="closeNavDrawer();openSegula()">✦ תפילת הסגולה</button>
      </div></div>
  </aside>`;
}
function renderNavList(filter){
  const el=$('#navList');if(!el)return;
  const q=stripNikud(filter||'').trim();
  const items=currentNavItems.filter(it=>!q||stripNikud(it.label).includes(q));
  el.innerHTML=items.length?items.map(it=>
    `<button class="nav-item" data-nav="${it.id}" onclick="navJump(${it.id})">
       <span class="nav-item-label">${esc(it.label)}</span><span class="nav-item-chev">‹</span></button>`).join('')
    :'<p class="nav-empty">לא נמצא חלק בשם הזה.</p>';
  markCurrentNavItem();
}
function markCurrentNavItem(){
  if(!navDrawerOpen)return;
  let current=null;
  for(const it of currentNavItems){
    const el=document.querySelector(`[data-anchor="${it.id}"]`);
    if(el&&el.getBoundingClientRect().top<window.innerHeight*0.45)current=it.id;
  }
  $$('#navList .nav-item').forEach(b=>b.classList.toggle('current',+b.dataset.nav===current));
}
window.openNavDrawer=()=>{
  navDrawerOpen=true;
  document.body.classList.add('nav-open');
  renderNavList('');
  const s=$('#navSearch');if(s)s.value='';
};
window.closeNavDrawer=()=>{
  navDrawerOpen=false;
  document.body.classList.remove('nav-open');
};
window.filterNavDrawer=q=>renderNavList(q);
window.navJump=id=>{
  closeNavDrawer();
  const el=document.querySelector(`[data-anchor="${id}"]`);
  if(el)setTimeout(()=>el.scrollIntoView({behavior:'smooth',block:'start'}),60);
};
window.navGoPrayer=he=>{
  closeNavDrawer();
  if(!sidLeaves.length){loadSiddurTree().then(()=>openSiddurSection(he));return}
  openSiddurSection(he);
};
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&navDrawerOpen)closeNavDrawer();
});

function currentPrayerInfo(now){
  now=now||new Date();
  const z=computeZmanim(now,S.lat,S.lon,S.tz,S);
  const get=n=>{const x=z&&z.find(v=>v.name.includes(n));return x?x.time:null};
  const alot=get('עלות'),sunrise=get('הנץ'),chatzot=get('חצות'),
        sunset=get('שקיעה'),tzeit=get('צאת הכוכבים'),candle=get('הדלקת נרות');
  const dow=now.getDay(),kind=hebrewDayKind(now);
  const notes=[];
  if(kind.fast)notes.push(kind.fast.name);
  if(kind.yomTov)notes.push(kind.yomTov);
  if(kind.cholHaMoed)notes.push('חול המועד');
  if(kind.roshChodesh)notes.push('ראש חודש');
  if(kind.chanukah)notes.push('חנוכה');
  let key,he;
  const lateNight=now.getHours()>=23||(alot&&now<alot);
  if(dow===6){ /* שבת */
    if(alot&&now<alot){key='shema-bed';he='קריאת שמע על המיטה'}
    else if(chatzot&&now<new Date(chatzot.getTime()-90*60000)){key='shabbat-shacharit';he='שחרית של שבת'}
    else if(chatzot&&now<chatzot){key='musaf';he='מוסף של שבת'}
    else if(sunset&&now<sunset){key='shabbat-mincha';he='מנחה של שבת'}
    else if(tzeit&&now<tzeit){key='shabbat-mincha';he='מנחה של שבת';notes.push('בין השמשות')}
    else if(now.getHours()>=23){key='shema-bed';he='קריאת שמע על המיטה';notes.push('מוצאי שבת')}
    else{key='motzei';he='ערבית למוצאי שבת'}
  }else if(dow===5){ /* ערב שבת — מנחה לערב שבת רק היום */
    if(alot&&now<alot){key=now.getHours()>=1?'tikkun':'shema-bed';he=key==='tikkun'?'תיקון חצות':'קריאת שמע על המיטה'}
    else if(chatzot&&now<chatzot){key='shacharit';he='שחרית'}
    else if(sunset&&now<sunset){key='erev-shabbat-mincha';he='מנחה לערב שבת'}
    else if(tzeit&&now<tzeit){key='kabbalat';he='קבלת שבת וערבית של שבת'}
    else if(now.getHours()>=23){key='shema-bed';he='קריאת שמע על המיטה';notes.push('ליל שבת')}
    else{key='shabbat-maariv';he='ערבית של שבת'}
  }else{ /* יום חול */
    if(alot&&now<alot){
      if(now.getHours()>=23){key='shema-bed';he='קריאת שמע על המיטה'}
      else{key='tikkun';he='תיקון חצות'}
    }
    else if(chatzot&&now<chatzot){
      if(kind.fast&&sunrise&&now<sunrise){key='selichot';he='סליחות ל'+(kind.fast.name||'תענית')}
      else if((kind.roshChodesh||kind.cholHaMoed||kind.yomTov)&&now>new Date(chatzot.getTime()-90*60000)){
        key='musaf';he='מוסף'+(kind.yomTov?' של '+kind.yomTov:kind.roshChodesh?' של ראש חודש':' של חול המועד')}
      else{key='shacharit';he='שחרית'+(kind.yomTov?' של '+kind.yomTov:'')}
    }
    else if(sunset&&now<sunset){
      if(kind.yomKippur&&now>new Date(sunset.getTime()-2*3600e3)){key='neilah';he='נעילה'}
      else{key='mincha';he='מנחה'+(kind.fast?' של תענית':kind.yomTov?' של '+kind.yomTov:'');}
      if(kind.fast)notes.push('עננו במנחה');
    }
    else if(now.getHours()>=23){key='shema-bed';he='קריאת שמע על המיטה'}
    else{key='maariv';he='ערבית'+(kind.yomTov?' של '+kind.yomTov:'');
      if(kind.chanukah)notes.push('הדלקת נרות חנוכה')}
  }
  /* ראש השנה ויום כיפור: התפילה של עכשיו היא מהמחזור, לא מהסידור */
  let machzor=null;
  const tomorrowKind=hebrewDayKind(new Date(now.getTime()+864e5));
  const evening=sunset&&now>=new Date(sunset.getTime()-3600e3); /* כל נדרי/ערבית חג לפני שקיעה */
  const rhNow=kind.roshHashana||(evening&&tomorrowKind.roshHashana);
  const ykNow=kind.yomKippur||(evening&&tomorrowKind.yomKippur);
  if(rhNow||ykNow){
    const mk=ykNow?'yk':'rh';
    let part=null;
    if(evening&&((tomorrowKind.roshHashana&&!kind.roshHashana)||(tomorrowKind.yomKippur&&!kind.yomKippur)))part='maariv';
    else if(alot&&now<alot)part=null;
    else if(chatzot&&now<new Date(chatzot.getTime()-90*60000))part='shacharit';
    else if(chatzot&&now<chatzot)part='musaf';
    else if(sunset&&now<sunset)part=(mk==='yk'&&now>new Date(sunset.getTime()-2*3600e3))?'neilah':'mincha';
    else if(mk==='yk')part='motzei';
    else part='maariv';
    if(part){machzor={kind:mk,part};
      const partHe={maariv:mk==='yk'?'כל נדרי וערבית':'ערבית של ראש השנה',shacharit:'שחרית של '+(mk==='yk'?'יום כיפור':'ראש השנה'),
        musaf:'מוסף של '+(mk==='yk'?'יום כיפור':'ראש השנה'),mincha:'מנחה של '+(mk==='yk'?'יום כיפור':'ראש השנה'),
        neilah:'נעילה',motzei:'מוצאי יום כיפור'}[part];
      he=partHe;key='machzor';}
  }
  if(kind.chanukah&&(key==='shacharit'))notes.push('הלל ועל הניסים');
  if(kind.roshChodesh&&key==='shacharit')notes.push('יעלה ויבוא, הלל ומוסף');
  const label=DOW_HE[dow]+' · '+hebrewDate(now)+(notes.length?' · '+notes.join(' · '):'')+' · '+he;
  return{key,he,label,notes,kind,dow,machzor};
}
/* בחירת חלק בסידור לפי הקשר: מנחה של חול לעולם לא תיפול על מנחה לערב שבת */
function pickSiddurLeaf(key,info){
  if(!sidLeaves.length)return null;
  const ctx=info||currentPrayerInfo();
  const shabbatCtx=['shabbat-shacharit','shabbat-mincha','shabbat-maariv','kabbalat','erev-shabbat-mincha','motzei'].includes(key)||
    (key==='musaf'&&ctx.dow===6);
  let best=null,bestScore=-1e9;
  sidLeaves.forEach((l,i)=>{
    const he=cleanText(l.he),path=l.path.join(' ').toLowerCase(),all=he+' '+path;
    let sc=-i/1000; /* בתיקו: תחילת התפילה */
    const has=(...ws)=>ws.some(w=>all.includes(w));
    if(!shabbatCtx&&has('שבת','shabbat','motzaei','מוצאי'))sc-=200;
    if(key==='mincha'){
      if(path.includes('weekday mincha')||path.includes('weekday > minchah'))sc+=100;
      else if(path==='mincha'||path.startsWith('mincha >'))sc+=90;
      if(he==='מנחה')sc+=40;
      if(has('קריאה לתענית','torah reading','קריאת התורה'))sc-=200; /* לא פותחים תפילה בהוראות קריאה */
      if(has('ערב שבת','eve'))sc-=200;
    }else if(key==='shacharit'){
      if(path.includes('weekday shacharit')||path.includes('weekday > shacharit'))sc+=100;
      else if(path.startsWith('shacharit'))sc+=90;
      if(has('חנוכה','hanukkah','chanukah')&&!ctx.kind.chanukah)sc-=60;
    }else if(key==='maariv'){
      if(path.includes('weekday maariv')||path.includes('weekday arvit')||path.includes('weekday > maariv'))sc+=100;
      else if(path==='maariv'||path.startsWith('maariv >'))sc+=90;
      if(he==='ערבית')sc+=40;
    }else if(key==='motzei'){
      if(has('מוצאי שבת','motzaei'))sc+=100;
      if(he.includes('ערבית'))sc+=30;
      if(has('הבדלה','havdalah'))sc+=10;
    }else if(key==='erev-shabbat-mincha'){
      if(he==='מנחה לערב שבת')sc+=120;
      else if(path.includes('shabbat eve mincha'))sc+=100;
      else if(path.includes('weekday mincha'))sc+=50; /* גיבוי */
    }else if(key==='kabbalat'){
      if(he==='קבלת שבת')sc+=120;
    }else if(key==='shabbat-maariv'){
      if(path.includes('shabbat arvit')||path.includes('shabbat eve maariv'))sc+=100;
      if(he.includes('ערבית של שבת'))sc+=40;
    }else if(key==='shabbat-shacharit'){
      if(path.includes('shabbat shacharit')||path.includes('shabbat morning')||path.includes('shabbat > shacharit'))sc+=100;
    }else if(key==='shabbat-mincha'){
      if(path.includes('shabbat mincha')||path.includes('shabbat > minchah'))sc+=100;
    }else if(key==='musaf'){
      if(he.includes('מוסף'))sc+=60;
      if(ctx.dow===6&&has('שבת','shabbat'))sc+=60;
      if(ctx.kind.roshChodesh&&has('ראש חודש','rosh'))sc+=60;
      if((ctx.kind.yomTov||ctx.kind.cholHaMoed)&&has('רגלים','festival','holiday','יום טוב'))sc+=60;
      if(ctx.dow!==6&&has('שבת','shabbat')&&!ctx.kind.roshChodesh)sc-=80;
    }else if(key==='neilah'){
      if(has('נעילה','neilah'))sc+=120;
    }else if(key==='selichot'){
      if(he.includes('סליחות'))sc+=80;
      if(ctx.kind.fast&&ctx.kind.fast.selichot&&he.includes(ctx.kind.fast.selichot))sc+=60;
    }else if(key==='shema-bed'){
      if(he.includes('על המיטה'))sc+=120;
    }else if(key==='tikkun'){
      if(he.includes('תיקון חצות')||he.includes('תיקון רחל')||he.includes('תיקון לאה')||path.includes('midnight'))sc+=100;
    }
    if(['mincha','shacharit','maariv','shabbat-shacharit','shabbat-mincha','musaf'].includes(key)&&
       has('torah reading','קריאת התורה','קריאה לתענית'))sc-=150;
    if(sc>bestScore){bestScore=sc;best=l}
  });
  return bestScore>0?best:null;
}

/* ===== תפילה שלמה מורכבת לפי סדר הסידור =====
   ספריא מפצלת כל תפילה לחלקים (קרבנות, אשרי, עמידה, תחנון…).
   פתיחת חלק בודד גרמה ל״אין תפילה״ (למשל קריאה לתענית ציבור במנחת
   צום). לכן מרכיבים את כל חלקי התפילה לפי הסדר, עם כותרות, ופותחים
   בתחילת התפילה עצמה (במנחה: אשרי וחצי קדיש). */
const SVC_PATTERNS={
  'shacharit':[/weekday shacharit/,/^weekday > shacharit/,/^shacharit >/],
  'mincha':[/weekday mincha/,/^weekday > minchah/,/^mincha >/],
  'maariv':[/weekday (maariv|arvit)/,/^weekday > maariv/,/^maariv >/,/^maariv$/],
  'erev-shabbat-mincha':[/shabbat eve mincha/],
  'kabbalat':[/kabbalat shabbat/],
  'shabbat-maariv':[/shabbat (eve maariv|arvit)/,/^shabbat > maariv/],
  'shabbat-shacharit':[/shabbat (shacharit|morning services)/,/^shabbat > shacharit/],
  'shabbat-mincha':[/shabbat mincha/,/^shabbat > minchah/],
  'tikkun':[/midnight rite/],
  'neilah':[/neilah|ne'ila/]
};
function leavesUnder(patterns){
  return sidLeaves.filter(l=>{
    const path=l.path.join(' > ').toLowerCase();
    if(path.startsWith('torah readings'))return false; /* קריאות נפרדות, לא חלק מהתפילה */
    return patterns.some(rx=>rx.test(path))});
}
function musafLeaves(ctx){
  const pats=[];
  if(ctx.kind.roshChodesh)pats.push(/rosh (chodesh|hodesh) > mus+af/,/^rosh chodesh$/, /musaf.*rosh/);
  if(ctx.kind.yomTov||ctx.kind.cholHaMoed)
    pats.push(/(three festivals|holidays|shalosh regalim) > [^>]*mus+af/,/musaf for festivals/,/yom tov musaf/);
  pats.push(/shabbat mussaf/,/musaf leshabbat/,/^musaf$/);
  for(const rx of pats){const ls=leavesUnder([rx]);if(ls.length)return ls}
  return [];
}
function serviceLeaves(key,info){
  const ctx=info||currentPrayerInfo();
  let leaves=[],chips=[],anchor=null,banner='';
  const split=(ls,chipRx)=>{const main=[];
    ls.forEach(l=>{const path=l.path.join(' > ').toLowerCase();
      if(chipRx&&chipRx.test(path))chips.push(l);else main.push(l)});
    return main};
  if(key==='kabbalat'){ /* קבלת שבת וערבית של שבת ברצף אחד */
    leaves=[...leavesUnder(SVC_PATTERNS.kabbalat),...leavesUnder(SVC_PATTERNS['shabbat-maariv'])];
  }else if(key==='musaf'){
    leaves=musafLeaves(ctx);
  }else if(key==='motzei'){
    /* ויהי נעם ויתן לך בתוך התפילה במוצאי שבת, לא ככפתור */
    leaves=split(leavesUnder(SVC_PATTERNS.maariv),/sefirat|omer/);
    chips.push(...leavesUnder([/havdala/]).slice(0,2));
    banner='ערבית למוצאי שבת: ויהי נעם ויתן לך בהמשך התפילה, והבדלה בכפתור למטה.';
  }else if(SVC_PATTERNS[key]){
    leaves=leavesUnder(SVC_PATTERNS[key]);
    if(key==='mincha'||key==='shabbat-mincha')anchor='אשרי יושבי';
    if(key==='maariv')leaves=split(leaves,/sefirat|omer/); /* מוצאי שבת/ספירה מסוננים לפי יום ב־sectionSkip */
    if(key==='erev-shabbat-mincha'){leaves=split(leaves,/song of songs/);anchor='אשרי יושבי';
      if(!leaves.length)return serviceLeaves('mincha',ctx)}
    if(key==='shabbat-mincha'){leaves=split(leaves,/pirkei avot/);
      /* עדות המזרח וספרד: עלה קריאת התורה חסר בתוך מנחת שבת בספריא —
         מוסיפים את סדר הקריאה (הוצאה, ברכות, הגבהה, החזרה) לפני העמידה,
         מספריא עצמה, כדי שלא תהיה מנחת שבת בלי קריאה. */
      if(!leaves.some(l=>/torah reading|קריאת התורה/.test(l.path.join(' ').toLowerCase()))){
        const torahLeaf={path:['Torah Readings','Torah Reading for Shabbat Mincha & Monday, Thursday'],
          hePath:['סדר הקריאות','קריאת התורה'],he:'קריאת התורה',
          ref:'Siddur Sefard, Torah Readings, Torah Reading for Shabbat Mincha & Monday, Thursday'};
        let at=leaves.findIndex(l=>/amida|עמידה/.test((l.path.join(' ')+' '+l.he).toLowerCase()));
        if(at<0)at=leaves.length;
        leaves.splice(at,0,torahLeaf);
      }}
    if(key==='shacharit'||key==='shabbat-shacharit'){
      /* הלל ביום ששייך לו, לפני קריאת התורה */
      if(ctx.kind.roshChodesh||ctx.kind.chanukah||ctx.kind.cholHaMoed||ctx.kind.yomTov){
        const hallel=leavesUnder([/rosh (chodesh|hodesh) > hallel/,/chanukah > hallel/,/(festivals|holidays) > [^>]*hallel/,/^hallel$/]);
        if(hallel.length&&!leaves.some(l=>/hallel/i.test(l.path.join(' > ')))){
          let at=leaves.findIndex(l=>/קריאת התורה|ספר תורה|אל ארך אפים/.test(cleanText(l.he)));
          if(at<0)at=leaves.length;
          leaves.splice(at,0,...hallel);
        }
      }
      /* מוסף ביום ששייך לו, לפני חלקי הסיום (שיר של יום/אין כאלוהינו/קוה) */
      if(ctx.dow===6||ctx.kind.roshChodesh||ctx.kind.cholHaMoed||ctx.kind.yomTov){
        const musaf=musafLeaves(ctx).filter(l=>!leaves.includes(l));
        if(musaf.length){
          let at=leaves.findIndex(l=>/שיר של יום|אין כאלוהינו|^קוה|^עלינו$/.test(cleanText(l.he)));
          if(at<0)at=leaves.length;
          leaves.splice(at,0,...musaf);
        }
      }
    }
    if(key==='shacharit'){
      /* שש/עשר זכירות וי״ג עיקרים בתוך זרם השחרית, אחרי עלינו —
         לא ככפתורים בתחתית ולא חסרים. שאר תוספות אחרי התפילה ככפתורים. */
      const extra=leavesUnder([/post service/,/additions for shacharit/,/additional prayers/]);
      const inFlow=extra.filter(l=>/זכירות|עיקר/.test(cleanText(l.he)))
        .sort((a,b)=>(/זכירות/.test(cleanText(a.he))?0:1)-(/זכירות/.test(cleanText(b.he))?0:1));
      extra.filter(l=>!inFlow.includes(l)).forEach(l=>chips.push(l));
      leaves=leaves.filter(l=>!extra.includes(l));
      inFlow.forEach(l=>leaves.push(l));
      if(!leaves.some(l=>/עיקר/.test(cleanText(l.he)))){
        /* חב״ד: אין עלה עיקרים בסידור החול של ספריא — מביאים את נוסח אני מאמין */
        leaves.push({path:['Additional Prayers','Thirteen Principles'],
          hePath:['תוספות אחרי שחרית','שלשה עשר עיקרים'],he:'שלשה עשר עיקרים',
          ref:'Siddur Sefard, Additional Prayers , Thirteen Principles'});
      }
    }
  }
  if(!leaves.length)return null;
  if(key==='mincha'&&ctx.kind.fast)
    banner='מנחה של תענית: אשרי וחצי קדיש, קריאת התורה לתענית ציבור, עמידה עם עננו, תחנון ואבינו מלכנו, קדיש שלם ועלינו — הכול לפי הסדר בהמשך.';
  else if(key==='mincha'){
    const actx=additionsContext(null,'mincha');
    banner='מנחה לפי הסדר: אשרי וחצי קדיש, עמידה'+(actx.tachanun?', תחנון':'')+', קדיש שלם ועלינו. קרבנות לפני אשרי למי שנוהג.';}
  const nusachHe=(NUSACHIM.find(n=>n[0]===S.nusach)||[])[1]||'';
  const title='סידור '+nusachHe+', '+(ctx.he||key);
  const jumpWords=['ברכות השחר','פסוקי דזמרה','אשרי','קריאה לתענית','ק"ש','קריאת שמע','עמידה','תחנון','אבינו מלכנו','עלינו','הלל','מוסף','שיר של יום','זכירות','עיקרים','אין כאלוהינו'];
  const jumps=[];const seen=new Set();
  const actx=additionsContext(null,key);
  leaves.forEach((l,i)=>{const he=cleanText(l.he);
    if(!ctx.kind.fast&&/קריאה לתענית|אבינו מלכנו/.test(he))return;
    if(key==='shacharit'&&!actx.torahDay&&/קריאת התורה|קריאה לתורה|הוצאת ספר תורה/.test(he))return;
    if((key==='shacharit'||key==='mincha')&&!actx.tachanun&&/^תחנון|^וידוי|והוא רחום|לשני וחמישי/.test(he))return;
    if(!actx.longTachanun&&/והוא רחום|לשני וחמישי|שני וחמישי/.test(he))return;
    if(jumpWords.some(w=>he.includes(w))&&!seen.has(he)){seen.add(he);jumps.push({i:i+(S.segula!==false?1:0),he:l.he})}});
  if(S.segula!==false)jumps.unshift({i:0,he:'תפילת הסגולה'});
  return{leaves,chips:chips.map(l=>({ref:l.ref,he:l.he})),anchor,banner,title,jumps};
}
async function openService(key,info){
  const svc=serviceLeaves(key,info);
  if(!svc)return false;
  beginInPlaceScreen('reader');
  const token=navToken;
  $('#app').innerHTML='<div class="spin"></div><p class="center muted">טוען את התפילה…</p>';
  const texts=new Array(svc.leaves.length).fill(null);
  let idx=0;
  async function worker(){
    while(idx<svc.leaves.length){const i=idx++;
      try{texts[i]=await sefariaText(svc.leaves[i].ref)}catch(e){texts[i]=null}}
  }
  await Promise.all(Array.from({length:4},worker));
  if(token!==navToken)return true;
  if(texts.every(t=>!t)){
    $('#app').innerHTML='<div class="notice"><b>לא הצלחתי לטעון את התפילה.</b><br>ייתכן שאין חיבור לאינטרנט והטקסט עוד לא נשמר במכשיר. נסה שוב כשיש חיבור — אחרי טעינה ראשונה התפילה תישמר לקריאה לא מקוונת.</div>';
    return true;
  }
  const segments=(S.segula!==false)?segulaSegments():[];let version='',license='';
  svc.leaves.forEach((l,i)=>{
    segments.push('§'+l.he);
    if(texts[i]){version=version||texts[i].version;license=license||texts[i].license;
      segments.push(...texts[i].segments)}
    else segments.push('החלק הזה ייטען כשיש חיבור לאינטרנט, ואז יישמר במכשיר.');
  });
  const t={ref:'service:'+key+':'+S.nusach,heRef:svc.title,version,license,segments,source:'Sefaria'};
  const opts={banner:svc.banner,jumps:svc.jumps,chips:svc.chips,siddur:true,serviceKey:key};
  lastReader={t,opts};
  $('#app').innerHTML=readerHTML(t,opts);
  /* פתיחה בתחילת התפילה עצמה: במנחה גוללים לאשרי, לא להוראות קריאה */
  let scrolled=false;
  if(svc.anchor&&S.segula===false){
    const anchor=stripNikud(svc.anchor);
    const el=[...document.querySelectorAll('#readerBody p')]
      .find(x=>stripNikud(x.textContent).includes(anchor));
    if(el){el.scrollIntoView({block:'start'});scrolled=true}
  }
  if(!scrolled)window.scrollTo(0,0);
  return true;
}
window.openService=openService;
const SERVICE_KEYS=['shacharit','mincha','maariv','erev-shabbat-mincha','kabbalat',
  'shabbat-maariv','shabbat-shacharit','shabbat-mincha','musaf','motzei','tikkun','neilah'];

const SECTION_KEY={'שחרית':'shacharit','מנחה':'mincha','ערבית':'maariv','מוסף':'musaf',
 'קריאת שמע על המיטה':'shema-bed','תיקון חצות':'tikkun','קבלת שבת':'kabbalat'};
const YOMTOV_SECTIONS={
 'עמידת יום טוב':{rx:/(three festivals|shalosh regalim|holidays) > [^>]*(amida|amidah)/,svc:'shacharit',
   miss:'עמידת יום טוב לא נמצאה בנוסח זה בספריא.'},
 'מוסף יום טוב':{rx:/(three festivals|shalosh regalim|holidays) > [^>]*mus+af|musaf for festivals/,svc:'musaf',
   miss:'מוסף יום טוב לא נמצא בנוסח זה בספריא.'},
 'הושענות':{rx:/hosha|hoshanot/,svc:'shacharit',
   miss:'הושענות לא נמצאו בנוסח זה בספריא.'},
 'הגדה של פסח':{rx:/pesach haggadah/,svc:'maariv',
   miss:'הגדה של פסח יש בספריא בנוסח ספרד בלבד — בחר ספרד למעלה.'}
};
window.openYomTovSection=async he=>{
  const def=YOMTOV_SECTIONS[he];if(!def)return;
  if(!sidLeaves.length){toast('טוען את חלקי הסידור…');await loadSiddurTree()}
  const leaves=leavesUnder([def.rx]);
  if(!leaves.length){toast(def.miss);return}
  beginInPlaceScreen('reader');
  const token=++navToken;
  app.innerHTML='<div class="spin"></div><p class="center muted">טוען…</p>';
  const texts=new Array(leaves.length).fill(null);let idx=0;
  async function worker(){while(idx<leaves.length){const i=idx++;
    try{texts[i]=await sefariaText(leaves[i].ref)}catch(e){texts[i]=null}}}
  await Promise.all(Array.from({length:4},worker));
  if(token!==navToken)return;
  const segments=(S.segula!==false)?segulaSegments():[];let version='',license='';
  const jumps=[];if(S.segula!==false)jumps.push({i:0,he:'תפילת הסגולה'});
  leaves.forEach((l,i)=>{const segIdx=segments.length;segments.push('§'+l.he);
    if(texts[i]){version=version||texts[i].version;license=license||texts[i].license;segments.push(...texts[i].segments)}
    else segments.push('החלק הזה ייטען כשיש חיבור לאינטרנט, ואז יישמר במכשיר.');
    jumps.push({i:segIdx,he:l.he})});
  const nusachHe=(NUSACHIM.find(n=>n[0]===S.nusach)||[])[1]||'';
  const t={ref:'yomtov:'+he+':'+S.nusach,heRef:he+' · '+nusachHe,version,license,segments,source:'Sefaria'};
  const opts={siddur:true,serviceKey:def.svc,jumps};
  lastReader={t,opts};app.innerHTML=readerHTML(t,opts);window.scrollTo(0,0);
};
window.openSiddurSection=he=>{
  if(he==='מראה לתפילין'){openMirror(true);return}
  if(he==='סדר הנחת תפילין'){openTefillinSeder();return}
  if(he==='ברכות השחר'){openDaily('hashachar');return}
  if(he==='ברכת המזון'){openDaily('hamazon');return}
  if(he==='ברכות הנהנין'){openDaily('hanehenin');return}
  if(he==='תפילת הדרך'){openDaily('derech');return}
  if(he==='קריאת שמע על המיטה'){openDaily('shemaBed');return}
  if(YOMTOV_SECTIONS[he]){openYomTovSection(he);return}
  const key=SECTION_KEY[he];
  if(key&&sidLeaves.length){
    if(SERVICE_KEYS.includes(key)){
      const info=Object.assign({},currentPrayerInfo(),{he});
      openService(key,info).then(ok=>{
        if(!ok){const leaf=pickSiddurLeaf(key);if(leaf)openRef(leaf.ref)}});
      return;
    }
    const leaf=pickSiddurLeaf(key);
    if(leaf){openRef(leaf.ref);return}
  }
  const kw=(SID_SECTIONS.find(s=>s[0]===he)||[])[1]||he;
  const leaf=sidLeaves.find(l=>cleanText(l.he)===cleanText(he))||
    sidLeaves.find(l=>cleanText(l.he).includes(cleanText(he))&&!/שבת/.test(l.he))||
    sidLeaves.find(l=>l.path.join(' ').toLowerCase().includes(kw.toLowerCase()));
  if(leaf){openRef(leaf.ref);return}
  const f=$('#sidFilter');if(f){f.value=he;renderSiddur(he);
    toast('החלק יופיע ברשימה המסוננת — אם אין חיבור, נסה שוב כשיש אינטרנט')}
};
window.openCurrentPrayer=()=>{
  const info=currentPrayerInfo();
  const go=async()=>{
    if(info.machzor){toast(info.label);openMachzor(info.machzor.kind,info.machzor.part);return}
    if(SERVICE_KEYS.includes(info.key)&&await openService(info.key,info)){
      toast(info.label);return}
    const leaf=pickSiddurLeaf(info.key,info);
    if(leaf){toast(info.label);openRef(leaf.ref);return}
    /* גיבוי לפי שם התפילה הבסיסי, בלי חלקי שבת ביום חול */
    const base={'mincha':'מנחה','shacharit':'שחרית','maariv':'ערבית','musaf':'מוסף'}[info.key];
    if(base){openSiddurSection(base);return}
    toast(info.label+' — החלק לא נמצא בנוסח זה, נסה בסינון');
    const f=$('#sidFilter');if(f){f.value=info.he;renderSiddur(info.he)}
  };
  if(!sidLeaves.length){toast('טוען את חלקי הסידור…');loadSiddurTree().then(go);return}
  go();
};

/* ===== מחזור ראש השנה ויום כיפור — שירותים מלאים מספריא =====
   נבדק חי 29.12.2026: בספריא יש מחזור מלא לשלושת הנוסחים
   (אשכנז 98/81 עלים, ספרד 76/67, עדות המזרח 53/56).
   לחב״ד אין מחזור בספריא — נאמר במפורש, לא מומצא. */
const MACHZOR_TITLES={
  'Siddur Edot HaMizrach':{rh:'Machzor Rosh Hashanah Edot HaMizrach',yk:'Machzor Yom Kippur Edot HaMizrach'},
  'Siddur Ashkenaz':{rh:'Machzor Rosh Hashanah Ashkenaz',yk:'Machzor Yom Kippur Ashkenaz'},
  'Siddur Sefard':{rh:'Machzor Rosh Hashanah Sefard',yk:'Machzor Rosh Hashanah Sefard'.replace('Rosh Hashanah','Yom Kippur')}
};
const MACHZOR_PARTS={
  rh:[['maariv','ערבית',/^(maariv|arvit|kiddush|nighttime kiddush|seder rosh|seder rosh hashana)$/i,'maariv'],
      ['shacharit','שחרית וקריאת התורה',/morning|^shacharit$|reading of the torah|opening of the ark|blessing on the torah|maftir|haftarah|sounding of the shofar/i,'shacharit'],
      ['musaf','מוסף',/^musaf$|^mussaf$|unetanneh/i,'musaf'],
      ['mincha','מנחה',/^mincha$/i,'mincha'],
      ['tashlich','תשליך',/^tashlich$/i,'mincha'],
      ['erev','הכנות וערב החג',null,'maariv']],
  yk:[['maariv','כל נדרי וערבית',/kol nidrei|before kol nidrei|maariv service for yom kippur eve|^arvit$/i,'maariv'],
      ['shacharit','שחרית וקריאת התורה',/morning|^shacharit$|reading of the torah|memorial/i,'shacharit'],
      ['musaf','מוסף',/musaf|mussaf/i,'musaf'],
      ['mincha','מנחה',/^mincha( service)?$/i,'mincha'],
      ['neilah','נעילה',/neilah/i,'neilah'],
      ['motzei','מוצאי יום כיפור',/motzei|havdalah|kiddush levanah/i,'maariv'],
      ['erev','הכנות וערב החג',null,'maariv']]
};
async function machzorLeaves(kind){
  const t=(MACHZOR_TITLES[S.nusach]||{})[kind];
  if(!t)return null;
  const idx=await sefariaIndex(t);const out=[];
  (function walk(node,path,hePath){const title=node.title||'';
    const p=title&&title!==t?[...path,title]:path;
    const hp=title&&title!==t?[...hePath,node.heTitle||title]:hePath;
    if(node.nodes&&node.nodes.length)node.nodes.forEach(n=>walk(n,p,hp));
    else if(p.length)out.push({path:p,hePath:hp,he:node.heTitle||title,ref:t+', '+p.join(', ')});
  })(idx.schema||{},[],[]);
  return out;
}
function machzorPartLeaves(kind,partKey,leaves){
  const defs=MACHZOR_PARTS[kind];
  const def=defs.find(x=>x[0]===partKey);
  if(!def)return[];
  if(def[2])return leaves.filter(l=>def[2].test(l.path[0]||''));
  /* הכנות: כל מה שלא נכנס לתפילות — כפרות, הדלקת נרות, הלכות ערב החג */
  return leaves.filter(l=>!defs.some(d=>d[2]&&d[2].test(l.path[0]||'')));
}
window.viewMachzor=async kind=>{
  const heKind=kind==='rh'?'ראש השנה':'יום כיפור';
  const nusachHe=(NUSACHIM.find(n=>n[0]===S.nusach)||[])[1]||'';
  beginInPlaceScreen('siddur');
  if(!MACHZOR_TITLES[S.nusach]){
    app.innerHTML=`<h1 class="section-title">מחזור ${heKind}</h1>
    <div class="notice">בספריא אין מחזור ${heKind} בנוסח חב״ד — הסידור שם הוא לימי חול בלבד.
    בחר נוסח אחר למעלה כדי לפתוח מחזור מלא, או הישאר בחב״ד לתפילות החול.</div>
    <div class="chips">${NUSACHIM.map(([t,he])=>`<button class="chip ${S.nusach===t?'active':''}" onclick="setNusachMachzor('${t}','${kind}')">${he}</button>`).join('')}</div>`;
    return;
  }
  app.innerHTML=`<h1 class="section-title">מחזור ${heKind} · ${esc(nusachHe)}</h1><div class="spin"></div>`;
  try{
    const leaves=await machzorLeaves(kind);
    const parts=MACHZOR_PARTS[kind].map(([key,he])=>{
      return{key,he,count:machzorPartLeaves(kind,key,leaves).length};
    }).filter(x=>x.count);
    app.innerHTML=`<h1 class="section-title">מחזור ${heKind} · ${esc(nusachHe)}</h1>
    <p class="muted">תפילות מלאות לפי סדר המחזור, מספריא. נשמר במכשיר אחרי טעינה ראשונה.</p>
    <div class="list">${parts.map(x=>`<button class="row" onclick="openMachzor('${kind}','${x.key}')">
      <span class="grow"><b>${x.he}</b><small>${x.count} חלקים</small></span><span class="chev">‹</span></button>`).join('')}</div>`;
  }catch(e){
    app.innerHTML=`<h1 class="section-title">מחזור ${heKind}</h1>
    <div class="notice">לא ניתן לטעון את המחזור כרגע (אין חיבור?). אחרי טעינה ראשונה הוא יישמר במכשיר.</div>`;
  }
};
window.setNusachMachzor=(t,kind)=>{S.nusach=t;saveS();viewMachzor(kind)};
window.openMachzor=async(kind,partKey)=>{
  const part=MACHZOR_PARTS[kind].find(x=>x[0]===partKey);
  if(!part)return;
  beginInPlaceScreen('reader');
  const token=++navToken;
  app.innerHTML='<div class="spin"></div><p class="center muted">טוען את התפילה…</p>';
  let leaves=[];
  try{leaves=machzorPartLeaves(kind,partKey,await machzorLeaves(kind)||[])}catch(e){}
  if(token!==navToken)return;
  if(!leaves.length){app.innerHTML='<div class="notice">החלק לא נמצא במחזור זה, או שאין חיבור לטעינה ראשונה.</div>';return}
  const texts=new Array(leaves.length).fill(null);let idx=0;
  async function worker(){while(idx<leaves.length){const i=idx++;
    try{texts[i]=await sefariaText(leaves[i].ref)}catch(e){texts[i]=null}}}
  await Promise.all(Array.from({length:4},worker));
  if(token!==navToken)return;
  if(texts.every(t=>!t)){app.innerHTML='<div class="notice"><b>לא הצלחתי לטעון.</b><br>ייתכן שאין חיבור והטקסט עוד לא נשמר במכשיר.</div>';return}
  const segments=(S.segula!==false)?segulaSegments():[];let version='',license='';
  const jumps=[];const seen=new Set();
  if(S.segula!==false)jumps.push({i:0,he:'תפילת הסגולה'});
  leaves.forEach((l,i)=>{
    const segIdx=segments.length;
    segments.push('§'+l.he);
    if(texts[i]){version=version||texts[i].version;license=license||texts[i].license;
      segments.push(...texts[i].segments)}
    else segments.push('החלק הזה ייטען כשיש חיבור לאינטרנט, ואז יישמר במכשיר.');
    const top=l.hePath[0]||l.he;
    if(!seen.has(top)){seen.add(top);jumps.push({i:segIdx,he:top})}
  });
  const heKind=kind==='rh'?'ראש השנה':'יום כיפור';
  const nusachHe=(NUSACHIM.find(n=>n[0]===S.nusach)||[])[1]||'';
  const t={ref:'machzor:'+kind+':'+partKey+':'+S.nusach,
    heRef:'מחזור '+heKind+' '+nusachHe+', '+part[1],version,license,segments,source:'Sefaria'};
  const opts={siddur:true,serviceKey:part[3],jumps,
    banner:'מחזור '+heKind+' · '+nusachHe+' · '+part[1]+' — לפי סדר המחזור.'};
  lastReader={t,opts};app.innerHTML=readerHTML(t,opts);window.scrollTo(0,0);
};

const NUSACHIM=[['Siddur Edot HaMizrach','עדות המזרח'],['Siddur Ashkenaz','אשכנז'],['Siddur Sefard','ספרד'],['Weekday Siddur Chabad','חב״ד / האר״י (חול)']];


/* ===== יומיום: סדר טלית ותפילין וברכות היום, לפי נוסח המשתמש =====
   הלל, 29.12.2026: ״מה יעזור מראת תפילין ללא סדר הנחת תפילין?
   תתמקד במה שחשוב!״ — הסדר המלא מספריא, לפי הנוסח הנבחר,
   ליד המראה ובתחילת שחרית. המחזורים נשארים, לא בחזית. */
const TEFILLIN_REFS={
 'Siddur Ashkenaz':[['עטיפת טלית','Siddur Ashkenaz, Weekday, Shacharit, Preparatory Prayers, Tallit'],
   ['הנחת תפילין','Siddur Ashkenaz, Weekday, Shacharit, Preparatory Prayers, Tefillin']],
 'Siddur Sefard':[['עטיפת טלית','Siddur Sefard, Upon Arising, Tallit'],
   ['הנחת תפילין','Siddur Sefard, Upon Arising, Tefilin']],
 'Siddur Edot HaMizrach':[['סדר עטיפת ציצית','Siddur Edot HaMizrach, Weekday Shacharit, Order of Talit'],
   ['סדר הנחת תפילין','Siddur Edot HaMizrach, Weekday Shacharit, Order of Tefillin']],
 'Weekday Siddur Chabad':[['ציצית וטלית גדול','Weekday Siddur Chabad, Shacharit, Tzitzit and Tallit'],
   ['תפילין','Weekday Siddur Chabad, Shacharit, Tefillin']]};
const DAILY_REFS={
 hashachar:{title:'ברכות השחר',refs:{
  'Siddur Ashkenaz':[['מודה אני','Siddur Ashkenaz, Weekday, Shacharit, Preparatory Prayers, Modeh Ani'],
    ['אשר יצר','Siddur Ashkenaz, Weekday, Shacharit, Preparatory Prayers, Asher Yatzar'],
    ['ברכות השחר','Siddur Ashkenaz, Weekday, Shacharit, Preparatory Prayers, Morning Blessings'],
    ['ברכות התורה','Siddur Ashkenaz, Weekday, Shacharit, Preparatory Prayers, Torah Blessings']],
  'Siddur Sefard':[['מודה אני','Siddur Sefard, Upon Arising, Modeh Ani'],
    ['ברכות השחר','Siddur Sefard, Weekday Shacharit, Morning Blessings'],
    ['ברכות התורה','Siddur Sefard, Weekday Shacharit, Blessings on Torah']],
  'Siddur Edot HaMizrach':[['מודה אני','Siddur Edot HaMizrach, Preparatory Prayers, Modeh Ani'],
    ['ברכות השחר','Siddur Edot HaMizrach, Preparatory Prayers, Morning Blessings'],
    ['ברכות התורה','Siddur Edot HaMizrach, Preparatory Prayers, Torah Blessings']],
  'Weekday Siddur Chabad':[['ברכות השחר','Weekday Siddur Chabad, Shacharit, Morning Blessings']]}},
 hamazon:{title:'ברכת המזון',refs:{
  'Siddur Ashkenaz':[['ברכת המזון','Siddur Ashkenaz, Berachot, Birkat HaMazon']],
  'Siddur Sefard':[['סדר סעודה וברכותיה','Siddur Sefard, Mealtime Blessings'],
    ['ברכת המזון','Siddur Sefard, Birchat HaMazon, Birchat HaMazon']],
  'Siddur Edot HaMizrach':[['ברכת המזון','Siddur Edot HaMizrach, Post Meal Blessing']],
  'Weekday Siddur Chabad':[['סדר ברכת המזון','Weekday Siddur Chabad, Blessings, Birkat HaMazon']]}},
 hanehenin:{title:'ברכות הנהנין',refs:{
  'Siddur Ashkenaz':[['ברכות ראשונות','Siddur Ashkenaz, Berachot, Birkat Hanehenin, Eating, Barachot Rishonot'],
    ['על המחיה','Siddur Ashkenaz, Berachot, Birkat Hanehenin, Eating, Brachot Achronot, Al Hamichyah'],
    ['בורא נפשות','Siddur Ashkenaz, Berachot, Birkat Hanehenin, Eating, Brachot Achronot, Borei Nefashot'],
    ['ברכות הראייה, השמיעה והריח','Siddur Ashkenaz, Berachot, Birkat Hanehenin, Blessings on Sights Sounds and Smells']],
  'Siddur Sefard':[['ברכות הנהנין','Siddur Sefard, Birchat HaMazon, Blessing on Foods'],
    ['בורא פרי העץ','Siddur Sefard, Blessings, Ha\'etz'],
    ['בורא פרי האדמה','Siddur Sefard, Blessings, Ha\'adamah'],
    ['ברכת שהכל','Siddur Sefard, Blessings, Shehakol'],
    ['ברכה אחרונה מעין שלוש','Siddur Sefard, Blessings, Me\'ein Shalosh'],
    ['בורא נפשות','Siddur Sefard, Blessings, Borei Nefashot']],
  'Siddur Edot HaMizrach':[['ברכות הנהנין','Siddur Edot HaMizrach, Blessings on Enjoyments'],
    ['ברכת מעין שלוש','Siddur Edot HaMizrach, Al Hamihya']],
  'Weekday Siddur Chabad':[['סדר ברכות','Weekday Siddur Chabad, Blessings, Various Blessings'],
    ['ברכה אחרונה','Weekday Siddur Chabad, Blessings, Berakha Acharona']]}},
 derech:{title:'תפילת הדרך',refs:{
  'Siddur Ashkenaz':[['תפילת הדרך','Siddur Ashkenaz, Berachot, Tefillat HaDerech']],
  'Siddur Sefard':[['תפלת הדרך','Siddur Sefard, Blessings, Traveler\'s Prayer'],
    ['תפילת הדרך לטסים באוירון','Siddur Sefard, Blessings, Air Traveler\'s Prayer']],
  'Siddur Edot HaMizrach':[['תפלת הדרך','Siddur Edot HaMizrach, Assorted Blessings and Prayers, Traveler\'s Prayer']],
  'Weekday Siddur Chabad':[['תפלת הדרך','Weekday Siddur Chabad, Blessings, The Travelers\' Prayer']]}},
 shemaBed:{title:'קריאת שמע על המיטה',refs:{
  'Siddur Ashkenaz':[['קריאת שמע על המיטה','Siddur Ashkenaz, Weekday, Maariv, Keri\'at Shema al Hamita']],
  'Siddur Sefard':[['קריאת שמע שעל המיטה','Siddur Sefard, Bedtime Shema']],
  'Siddur Edot HaMizrach':[['קריאת שמע שעל המיטה','Siddur Edot HaMizrach, Bedtime Shema']],
  'Weekday Siddur Chabad':[['סדר קריאת שמע על המיטה','Weekday Siddur Chabad, Bedtime Shema']]}}};
async function fetchDailyParts(parts){
  const texts=new Array(parts.length).fill(null);let idx=0;
  async function worker(){while(idx<parts.length){const i=idx++;
    try{texts[i]=await sefariaText(parts[i][1])}catch(e){texts[i]=null}}}
  await Promise.all(Array.from({length:Math.min(4,parts.length)},worker));
  return texts;
}
async function openDailyText(title,parts,opts){
  opts=opts||{};
  beginInPlaceScreen('reader');
  const token=navToken;
  app.innerHTML='<div class="spin"></div><p class="center muted">טוען…</p>';
  const texts=await fetchDailyParts(parts);
  if(token!==navToken)return;
  if(texts.every(t=>!t)){
    app.innerHTML='<div class="notice"><b>לא הצלחתי לטעון.</b><br>ייתכן שאין חיבור והטקסט עוד לא נשמר במכשיר. נסה שוב כשיש חיבור — אחרי טעינה ראשונה זה יישמר לקריאה לא מקוונת.</div>';
    return;
  }
  const segments=[],jumps=[];let version='',license='';
  parts.forEach((part,i)=>{
    jumps.push({i:segments.length,he:part[0]});
    segments.push('§'+part[0]);
    if(texts[i]){version=version||texts[i].version;license=license||texts[i].license;
      segments.push(...texts[i].segments)}
    else segments.push('החלק הזה ייטען כשיש חיבור לאינטרנט, ואז יישמר במכשיר.');
  });
  const nusachHe=(NUSACHIM.find(n=>n[0]===S.nusach)||[])[1]||'';
  const t={ref:'daily:'+title+':'+S.nusach,heRef:title+' · '+nusachHe,version,license,segments,source:'Sefaria'};
  const o=Object.assign({siddur:true,jumps},opts);
  lastReader={t,opts:o};app.innerHTML=readerHTML(t,o);window.scrollTo(0,0);
}
window.openDaily=key=>{
  const def=DAILY_REFS[key];if(!def)return;
  const parts=def.refs[S.nusach]||def.refs['Siddur Ashkenaz'];
  openDailyText(def.title,parts,{daily:true,keepAdditions:key==='hamazon'});
};
window.openTefillinSeder=()=>{
  const parts=TEFILLIN_REFS[S.nusach]||TEFILLIN_REFS['Siddur Ashkenaz'];
  openDailyText('סדר עטיפת טלית והנחת תפילין',parts,{serviceKey:'shacharit',daily:true,tefillinPage:true,
    banner:'לפי הנוסח שלך. קודם טלית, אחר כך תפילין של יד, שבע כריכות, תפילין של ראש, וכריכות האצבע — לפי הסדר בהמשך. המראה לכיוון של ראש למעלה.'});
};
window.openDailyPrayer=async he=>{
  if(!sidLeaves.length){toast('טוען את חלקי הסידור…');await loadSiddurTree()}
  openSiddurSection(he);
};

/* ===== מראה לתפילין =====
   מצלמה קדמית בתוך האפליקציה, כמו מראה אמיתית: רקע אפור־כסף, מסגרת
   מעוצבת, תמונה הפוכה כמו במראה. בלי הקלטה ובלי שמירה — אין כפתור
   צילום, והמצלמה נכבית ביציאה מהמסך. הרשאה מתבקשת רק בלחיצה. */
let mirrorStream=null,mirrorGen=0;
function stopMirrorCamera(){
  mirrorGen++;
  if(mirrorStream){mirrorStream.getTracks().forEach(t=>t.stop());mirrorStream=null}
  const v=$('#mirrorVideo');if(v)v.srcObject=null;
  const ph=$('#mirrorPlaceholder'),btn=$('#mirrorToggle');
  if(ph)ph.style.display='';if(btn){btn.disabled=false;btn.textContent='פתח מצלמה'}
}
window.stopMirrorCamera=stopMirrorCamera;
window.openMirror=autoStart=>{
  beginInPlaceScreen('reader');
  app.innerHTML=`<h1 class="section-title" style="margin-top:4px">מראה לתפילין</h1>
  <div class="mirror-wrap">
    <div class="mirror-frame" id="mirrorFrame">
      <div class="mirror-corner tl"></div><div class="mirror-corner tr"></div>
      <div class="mirror-corner bl"></div><div class="mirror-corner br"></div>
      <video id="mirrorVideo" autoplay playsinline muted></video>
      <div class="mirror-guide" id="mirrorGuide">
        <div class="mirror-guide-v"></div><div class="mirror-guide-h"></div>
        <div class="mirror-guide-box"></div>
      </div>
      <div class="mirror-placeholder" id="mirrorPlaceholder">
        <div class="mirror-placeholder-orn">✦</div>
        <p>המראה כבויה.<br>לחץ ״פתח מצלמה״ כדי לראות את עצמך ולכוון את התפילין של ראש למרכז.</p>
        <p class="mirror-privacy">בלי הקלטה ובלי שמירה — התמונה מוצגת רק על המסך ונעלמת בסגירה.</p>
      </div>
    </div>
  </div>
  <div class="toolbar" style="justify-content:center;margin-top:14px">
    <button class="btn primary" id="mirrorToggle" onclick="toggleMirrorCamera()">פתח מצלמה</button>
    <button class="btn" onclick="toggleMirrorGuide()">קווי הכוונה</button>
  </div>
  <p class="muted center small">הקו האנכי הוא מרכז המצח, והמסגרת המקווקוות מסמנת את מקום הבית של ראש. אפשר לכבות את הקווים בכל רגע.</p>
  <h2 class="section-title">סדר עטיפת טלית והנחת תפילין</h2>
  <div id="mirrorSeder"><div class="spin"></div><p class="center muted">טוען את הסדר לפי הנוסח שלך…</p></div>`;
  window.scrollTo(0,0);
  /* פתיחה מיידית: אותה לחיצה שפתחה את המראה גם מבקשת הרשאת מצלמה
     ומפעילה את המצלמה הקדמית — בלי לחיצה שנייה. */
  if(autoStart)toggleMirrorCamera();
  loadMirrorSeder();
};
async function loadMirrorSeder(){
  const box=$('#mirrorSeder');if(!box)return;
  const parts=TEFILLIN_REFS[S.nusach]||TEFILLIN_REFS['Siddur Ashkenaz'];
  const texts=await fetchDailyParts(parts);
  const el=$('#mirrorSeder');if(!el)return;
  if(texts.every(t=>!t)){
    el.innerHTML='<div class="notice">הסדר ייטען כשיש חיבור, ואז יישמר במכשיר.</div>';return;
  }
  const nusachHe=(NUSACHIM.find(n=>n[0]===S.nusach)||[])[1]||'';
  el.innerHTML='<p class="muted small">נוסח '+esc(nusachHe)+' · מקור: Sefaria</p>'+parts.map((part,i)=>
    '<h3 class="seder-head">'+esc(part[0])+'</h3>'+
    (texts[i]?texts[i].segments.map(seg=>'<p class="seder-p">'+esc(seg)+'</p>').join('')
      :'<p class="muted">החלק הזה ייטען כשיש חיבור.</p>')).join('')+
    '<div class="toolbar" style="justify-content:center;margin-top:14px"><button class="btn" onclick="openTefillinSeder()">פתח כסידור מלא</button></div>';
}
window.toggleMirrorGuide=()=>{
  const g=$('#mirrorGuide');if(g)g.style.display=g.style.display==='none'?'':'none';
};
window.toggleMirrorCamera=async()=>{
  const btn=$('#mirrorToggle'),ph=$('#mirrorPlaceholder'),v=$('#mirrorVideo');
  if(mirrorStream){stopMirrorCamera();
    if(ph)ph.style.display='';if(btn)btn.textContent='פתח מצלמה';return}
  if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia){
    toast('המצלמה לא זמינה במכשיר זה');return}
  if(btn){btn.disabled=true;btn.textContent='פותח מצלמה…'}
  const gen=++mirrorGen;
  try{
    let stream;
    try{stream=await navigator.mediaDevices.getUserMedia(
      {video:{facingMode:{exact:'user'}},audio:false})}
    catch(e1){stream=await navigator.mediaDevices.getUserMedia(
      {video:{facingMode:'user'},audio:false})}
    if(gen!==mirrorGen||!document.contains(v)){
      stream.getTracks().forEach(t=>t.stop());return}
    mirrorStream=stream;
    if(v){v.srcObject=mirrorStream;await v.play().catch(()=>{})}
    if(ph)ph.style.display='none';
    if(btn){btn.disabled=false;btn.textContent='סגור מצלמה'}
  }catch(e){
    mirrorStream=null;
    if(btn){btn.disabled=false;btn.textContent='פתח מצלמה'}
    toast('לא ניתנה הרשאת מצלמה — אפשר לאשר בהגדרות האפליקציה');
  }
};
document.addEventListener('visibilitychange',()=>{
  if(document.visibilityState==='hidden')stopMirrorCamera()});
function viewSiddur(){
  app.innerHTML=`<h1 class="section-title" style="margin-top:4px">סידור</h1>
  <div class="chips">${NUSACHIM.map(([t,he])=>`<button class="chip ${S.nusach===t?'active':''}" onclick="setNusach('${t}')">${he}</button>`).join('')}</div>
  <p class="muted">בחר נוסח, ואז חלק בתפילה. הטקסט נטען מספריא ונשמר במכשיר לקריאה לא מקוונת. בכל מסך אפשר להעתיק, להוריד, לשתף ולסמן מועדף.</p>
  <div class="toolbar"><button class="btn primary" onclick="openCurrentPrayer()">לתפילה של עכשיו</button>
  <span class="pill">${esc(currentPrayerInfo().label)}</span></div>
  <h2 class="section-title">קפיצה מהירה</h2>
  <div class="chips">${SID_SECTIONS.map(s=>`<button class="chip" onclick="openSiddurSection('${s[0]}')">${s[0]}</button>`).join('')}</div>
  <h2 class="section-title">ברכות היום</h2>
  <div class="list">
    <button class="row" onclick="openTefillinSeder()"><span class="grow"><b>סדר עטיפת טלית והנחת תפילין</b><small>ברכות וכוונות לפי הנוסח שלך</small></span><span class="chev">‹</span></button>
    <button class="row" onclick="openDaily('hashachar')"><span class="grow"><b>ברכות השחר</b><small>מודה אני · אשר יצר · ברכות התורה</small></span><span class="chev">‹</span></button>
    <button class="row" onclick="openDaily('hamazon')"><span class="grow"><b>ברכת המזון</b><small>זימון · ארבע ברכות · הרחמן</small></span><span class="chev">‹</span></button>
    <button class="row" onclick="openDaily('hanehenin')"><span class="grow"><b>ברכות הנהנין</b><small>לפני האוכל ואחריו · מעין שלוש · בורא נפשות</small></span><span class="chev">‹</span></button>
    <button class="row" onclick="openDaily('derech')"><span class="grow"><b>תפילת הדרך</b><small>לפני יציאה לדרך</small></span><span class="chev">‹</span></button>
    <button class="row" onclick="openDaily('shemaBed')"><span class="grow"><b>קריאת שמע על המיטה</b><small>סדר הלילה המלא</small></span><span class="chev">‹</span></button>
  </div>
  <h2 class="section-title">זמין מיד, גם לא מקוון</h2>
  <div class="list">
    <button class="row" onclick="openSegula()"><span class="grow"><b>✦ תפילת הסגולה</b><small>לפני כל תפילה · אפשר לכבות בהגדרות</small></span><span class="chev">‹</span></button>
    ${[['modeh','מודה אני'],['asher','אשר יצר'],['elokai','אלהי נשמה'],['shema','קריאת שמע']].map(([k,t])=>`<button class="row" onclick="openBundled('${k}')"><span class="grow"><b>${t}</b><small>טקסט מצורף לאפליקציה</small></span><span class="chev">‹</span></button>`).join('')}
  </div>
  <h2 class="section-title">חלקי הסידור — ${esc((NUSACHIM.find(n=>n[0]===S.nusach)||[])[1]||'')}</h2>
  <input class="input" id="sidFilter" placeholder="סינון חלקים, למשל: מנחה, ברכת המזון, שבת…" oninput="filterSiddur(this.value)">
  <div id="sidList" style="margin-top:12px"><div class="spin"></div></div>
  <h2 class="section-title">מחזור וחגים</h2>
  <div class="list">
    <button class="row" onclick="viewMachzor('rh')"><span class="grow"><b>מחזור ראש השנה</b><small>ערבית · שחרית · תקיעת שופר · מוסף · מנחה · תשליך</small></span><span class="chev">‹</span></button>
    <button class="row" onclick="viewMachzor('yk')"><span class="grow"><b>מחזור יום כיפור</b><small>כל נדרי · שחרית · מוסף · מנחה · נעילה</small></span><span class="chev">‹</span></button>
    <button class="row" onclick="openSiddurSection('עמידת יום טוב')"><span class="grow"><b>עמידת יום טוב</b><small>ערבית · שחרית · מנחה של רגלים</small></span><span class="chev">‹</span></button>
    <button class="row" onclick="openSiddurSection('מוסף יום טוב')"><span class="grow"><b>מוסף יום טוב</b><small>מוסף של רגלים</small></span><span class="chev">‹</span></button>
    <button class="row" onclick="openSiddurSection('הושענות')"><span class="grow"><b>הושענות</b><small>סוכות · הושענא רבה</small></span><span class="chev">‹</span></button>
    <button class="row" onclick="openSiddurSection('הגדה של פסח')"><span class="grow"><b>הגדה של פסח</b><small>לפי סדר ההגדה</small></span><span class="chev">‹</span></button>
  </div>`;
  loadSiddurTree();
}
window.setNusach=t=>{S.nusach=t;saveS();viewSiddur()};
window.openBundled=k=>{const b=DATA.bundled[k];if(!b)return;beginInPlaceScreen('reader');
  const t={ref:b.ref,heRef:b.heRef,version:b.version,license:b.license,segments:b.segments,source:'מצורף · Sefaria'};
  lastReader={t,opts:{siddur:true}};app.innerHTML=readerHTML(t,{siddur:true});window.scrollTo(0,0)};
let sidLeaves=[];
async function loadSiddurTree(){
  try{const idx=await sefariaIndex(S.nusach);sidLeaves=[];
    (function walk(node,path,hePath){const title=node.title||'';
      const p=title&&title!==S.nusach?[...path,title]:path;
      const hp=title&&title!==S.nusach?[...hePath,node.heTitle||title]:hePath;
      if(node.nodes&&node.nodes.length)node.nodes.forEach(n=>walk(n,p,hp));
      else if(p.length)sidLeaves.push({path:p,hePath:hp,he:node.heTitle||title,ref:S.nusach+', '+p.join(', ')});
    })(idx.schema||{},[],[]);
    renderSiddur('');
  }catch(e){const el=$('#sidList');if(el)el.innerHTML='<div class="notice">לא ניתן לטעון את תוכן העניינים של הסידור כרגע (אין חיבור?). הטקסטים המצורפים למעלה זמינים לא מקוון, ולאחר חיבור ראשון התוכן יישמר במכשיר.</div>'}
}
function renderSiddur(q){
  const el=$('#sidList');if(!el)return;
  const items=sidLeaves.filter(l=>!q||cleanText(l.he+' '+l.path.join(' ')).includes(cleanText(q))).slice(0,120);
  el.innerHTML=items.length?`<div class="list">${items.map(l=>`<button class="row" data-ref="${esc(l.ref)}" onclick="openRef(this.dataset.ref)"><span class="grow"><b>${esc(heRefDisplay({heRef:l.he}))}</b><small>${esc(heRefDisplay({heRef:l.path.slice(0,-1).join(' · ')}))}</small></span><span class="chev">‹</span></button>`).join('')}</div>
  <p class="muted small">מוצגים עד 120 חלקים. השתמש בסינון כדי להגיע מהר לחלק המבוקש.</p>`
  :'<div class="notice">לא נמצאו חלקים מתאימים.</div>';
}
window.filterSiddur=q=>renderSiddur(q);

/* Library */
function viewLibrary(){
  app.innerHTML=`<h1 class="section-title" style="margin-top:4px">ספרייה</h1>
  <div class="grid">
    ${card('#/library/tanakh','i-book','תנ״ך','תורה, נביאים וכתובים')}
    ${card('#/library/gemara','i-book','ש״ס','גמרא בצורת הדף או מודרני')}
    ${card('#/library/mishnah','i-book','משניות','שישה סדרים')}
    ${card('#/library/halacha','i-book','הלכה','משנה ברורה, שו״ע, בן איש חי, קיצור ועוד')}
    ${card('#/library/mussar','i-book','מוסר','מסילת ישרים, חובות הלבבות ועוד')}
    ${card('#/search','i-search','חיפוש בספרייה','חיפוש טקסט מלא בספריא')}
    ${card('#/bookmarks','i-star','מועדפים','סימניות וקריאה אחרונה')}
  </div>
  <h2 class="section-title">פורטלים ומקורות פתוחים</h2>
  <div class="list">
   <a class="row" target="_blank" rel="noopener" href="https://www.sefaria.org/texts"><span class="grow"><b>Sefaria · ספריא</b><small>ספרייה פתוחה עם רישיון לכל טקסט — מקור הטקסטים כאן</small></span><span class="chev">↗</span></a>
   <a class="row" target="_blank" rel="noopener" href="https://he.wikisource.org/"><span class="grow"><b>ויקיטקסט</b><small>טקסטים חופשיים בעברית, כולל ספרי קודש בנחלת הכלל</small></span><span class="chev">↗</span></a>
   <a class="row" target="_blank" rel="noopener" href="https://www.hebrewbooks.org/"><span class="grow"><b>HebrewBooks</b><small>סריקות ספרים עתיקים · לבדוק זכויות לכל ספר</small></span><span class="chev">↗</span></a>
   <a class="row" target="_blank" rel="noopener" href="https://www.otzar.org/"><span class="grow"><b>אוצר החכמה</b><small>מאגר בתשלום/מנוי ספרייה · מתיבתא ועוז והדר שם</small></span><span class="chev">↗</span></a>
   <a class="row" target="_blank" rel="noopener" href="https://alhatorah.org/"><span class="grow"><b>AlHaTorah</b><small>תנ״ך ומפרשים ממקורות פתוחים</small></span><span class="chev">↗</span></a>
  </div>
  <div class="notice"><b>מהדורות מוגנות בזכויות:</b> שוטנשטיין, פירוש קהתי, ספרי הרב עובדיה יוסף ועוד אינם מועתקים לאפליקציה. בקטלוג ההלכה והמשניות תמצא אותם עם קישורים למקורות לגיטימיים, ואפשר לייבא טקסטים שברשותך כקובץ אישי.</div>`;
}
function viewTanakh(){
  app.innerHTML=`<h1 class="section-title" style="margin-top:4px">תנ״ך</h1>
  <div class="card"><b>חיפוש פרק ופסוק באותיות</b>
   <div class="form-grid" style="margin-top:10px">
    <div class="field"><label>ספר</label><select class="input" id="tanBook">${DATA.tanakh.map(([he,en,ch])=>`<option value="${en}" data-ch="${ch}">${he}</option>`).join('')}</select></div>
    <div class="field"><label>פרק (באותיות)</label><input class="input" id="tanPerek" placeholder="למשל: כ״ג" autocomplete="off"></div>
    <div class="field"><label>פסוק (רשות, באותיות)</label><input class="input" id="tanPasuk" placeholder="למשל: א׳" autocomplete="off"></div>
   </div><button class="btn primary" onclick="openTanakhLetters()">פתח</button></div>
  <div class="toolbar"><button class="btn" onclick="openBundled('genesis1')">בראשית א׳ (לא מקוון)</button>
  <button class="btn" onclick="openBundled('psalm23')">תהלים כ״ג</button><button class="btn" onclick="openBundled('psalm121')">תהלים קכ״א</button></div>
  <div class="list">${DATA.tanakh.map(([he,en,ch])=>`<div class="row" style="cursor:default"><span class="grow"><b>${he}</b><small>${gematria(ch)} פרקים</small></span>
    <select class="input" style="width:110px;min-height:42px" aria-label="פרק ${he} באותיות" onchange="if(this.value)location.hash='#/reader/'+encodeURIComponent('${en} '+this.value)">
    <option value="">פרק…</option>${Array.from({length:ch},(_,i)=>`<option value="${i+1}">${gematria(i+1)}</option>`).join('')}</select></div>`).join('')}</div>`;
}
window.openTanakhLetters=()=>{
  const sel=$('#tanBook'),en=sel.value,ch=+sel.selectedOptions[0].dataset.ch;
  const perek=parseHebrewNum($('#tanPerek').value);
  const pasukRaw=$('#tanPasuk').value.trim(),pasuk=pasukRaw?parseHebrewNum(pasukRaw):null;
  if(!perek||perek<1||perek>ch){toast('כתוב פרק באותיות, מא׳ עד '+gematria(ch));return}
  if(pasukRaw&&(!pasuk||pasuk<1)){toast('פסוק באותיות, למשל א׳');return}
  location.hash='#/reader/'+encodeURIComponent(en+' '+perek+(pasuk?':'+pasuk:''))};
function viewGemara(){
  const dy=dafYomi(new Date());
  app.innerHTML=`<h1 class="section-title" style="margin-top:4px">ש״ס — גמרא</h1>
  <div class="toolbar"><span class="muted">תצוגה:</span>
    <button class="btn small ${S.layout==='daf'?'active':''}" onclick="setLayout('daf')">צורת הדף</button>
    <button class="btn small ${S.layout==='modern'?'active':''}" onclick="setLayout('modern')">מודרני</button>
    ${dy?`<a class="btn primary" href="#/reader/${encodeURIComponent(dy.ref||(dy.en+' '+dy.daf+'a'))}?daf=1">דף יומי: ${esc(dy.he)} ${gematria(dy.daf)}</a>`:''}
    <button class="btn" onclick="openBundledDaf()">ברכות ב׳ (לא מקוון)</button></div>
  <p class="muted small">טקסט הגמרא נטען מספריא ונשמר לקריאה לא מקוונת, בצורת הדף: גמרא במרכז, רש״י בצד הפנימי ותוספות בחיצוני. שוטנשטיין, מתיבתא ועוז והדר מוגנים בזכויות ואינם מועתקים; מקורות רשמיים בקטלוג ההלכה.</p>
  <div class="list">${DATA.talmud.map(([he,en,last])=>`<div class="row" style="cursor:default"><span class="grow"><b>מסכת ${he}</b><small>עד דף ${gematria(last)}</small></span>
    <input class="input" style="width:96px;min-height:42px" placeholder="דף: כ״א" aria-label="דף ${he} באותיות" autocomplete="off" id="daf-${en.replace(/\s/g,'')}" onkeydown="if(event.key==='Enter')openDaf('${en}')">
    <button class="btn small" onclick="openDaf('${en}')">עמוד א׳</button>
    <button class="btn small" onclick="openDaf('${en}','b')">עמוד ב׳</button></div>`).join('')}</div>`;
}
window.openDaf=(en,amud)=>{const v=document.getElementById('daf-'+en.replace(/\s/g,''));
  const tract=DATA.talmud.find(x=>x[1]===en),last=tract?tract[2]:200,min=en==='Tamid'?26:2;
  const raw=v?v.value.trim():'';
  const d=raw?parseHebrewNum(raw):min;
  if(!d||d<min||d>last){toast('כתוב דף באותיות, מ'+gematria(min)+' עד '+gematria(last));return}
  location.hash='#/reader/'+encodeURIComponent(en+' '+d+(amud||'a'))+'?daf=1'};
window.openBundledDaf=()=>{const b=DATA.bundled.berakhot2a;beginInPlaceScreen('reader');
  const t={ref:b.ref,heRef:'ברכות ב׳ ע״א',version:b.version,license:b.license,segments:b.segments,source:'מצורף · Sefaria'};
  lastReader={t,opts:{daf:true,amud:'א'}};app.innerHTML=readerHTML(t,lastReader.opts);window.scrollTo(0,0)};
/* Mishnayot daily learning (משניום-style): progress, mark learned, TTS */
const MISH_TOTAL=4192;
function mishLearned(){return store.get('mishLearned',{})}
function mishProgress(){const n=Object.keys(mishLearned()).length;
  return{learned:n,total:MISH_TOTAL,pct:Math.round(n/MISH_TOTAL*1000)/10}}
function mishChapters(){const out=[];
  Object.entries(DATA.mishnah).forEach(([seder,items])=>items.forEach(([he,en,ch])=>{
    for(let c=1;c<=ch;c++)out.push({seder,he,en,ch:c,ref:'Mishnah '+en+' '+c})}));
  return out}
window.viewMishnahDaily=async()=>{
  const prog=mishProgress(),learned=mishLearned();
  const chapters=mishChapters();
  const next=chapters.find(c=>!Object.keys(learned).some(k=>k.startsWith(c.ref+'#')))||chapters[0];
  app.innerHTML=`<h1 class="section-title" style="margin-top:4px">משניות יומיות</h1>
  <div class="card"><b>ההתקדמות שלי: ${prog.learned.toLocaleString('he-IL')} / ${prog.total.toLocaleString('he-IL')} משניות (${prog.pct}%)</b>
   <div class="progressbar"><div style="width:${Math.min(100,prog.pct)}%"></div></div>
   <p class="muted" style="margin:0">המנה היומית: שתי משניות ביום מסיימות את כל הש״ס בכשש שנים. סמן כל משנה שנלמדה, וההתקדמות נשמרת במכשיר.</p>
   <div class="toolbar"><label class="muted small">מהירות הקראה
    <select class="input" id="ttsRate" style="min-height:40px">
     ${[0.7,0.85,1,1.15,1.3].map(r=>`<option value="${r}" ${r===1?'selected':''}>${r}×</option>`).join('')}</select></label>
   <button class="btn" onclick="stopTts()">עצור הקראה</button></div></div>
  <h2 class="section-title">הפרק הבא ללימוד — מסכת ${esc(next.he)} פרק ${gematria(next.ch)}</h2>
  <div id="mishDailyOut"><div class="spin"></div></div>`;
  try{const t=await sefariaText(next.ref);
    const el=$('#mishDailyOut');if(!el)return;
    el.innerHTML='<div class="list">'+t.segments.map((s,i)=>{
      const key=next.ref+'#'+i,done=!!learned[key];
      return `<div class="card mish-row"><input type="checkbox" ${done?'checked':''}
        onchange="toggleMishLearned('${next.ref}',${i},this.checked)" aria-label="סמן כנלמד">
       <div style="flex:1"><b>משנה ${gematria(i+1)}</b>
       <p style="font-family:var(--font-text);font-size:var(--read-size);line-height:1.85;margin:4px 0">${esc(S.nikud?s:stripNikud(s))}</p>
       <button class="btn small" onclick="speakMish(${i})">▶ הקראה</button></div></div>`}).join('')+'</div>'+
     '<p class="muted small">מקור: Sefaria · ' + esc(t.version||'') + (t.license?' · '+esc(t.license):'') + '</p>';
    window._mishSegs=t.segments;
  }catch(e){const el=$('#mishDailyOut');
    if(el)el.innerHTML='<div class="notice">לא ניתן לטעון את הפרק כרגע (אין חיבור?). פרקים שנפתחו בעבר נשמרים במכשיר.</div>'}
};
window.toggleMishLearned=(ref,i,on)=>{
  const learned=mishLearned(),key=ref+'#'+i;
  if(on)learned[key]=Date.now();else delete learned[key];
  store.set('mishLearned',learned);
  const prog=mishProgress();toast('נלמדו '+prog.learned+' מתוך '+prog.total+' משניות');
};
window.speakMish=i=>{
  const s=(window._mishSegs||[])[i];if(!s)return;
  if(!window.speechSynthesis){toast('הקראה אינה נתמכת במכשיר זה');return}
  speechSynthesis.cancel();
  const u=new SpeechSynthesisUtterance(stripNikud(s));
  u.lang='he-IL';u.rate=parseFloat(($('#ttsRate')||{}).value||1);
  const voice=speechSynthesis.getVoices().find(v=>v.lang&&v.lang.startsWith('he'));
  if(voice)u.voice=voice;
  speechSynthesis.speak(u);
};
window.stopTts=()=>{if(window.speechSynthesis)speechSynthesis.cancel()};
function viewMishnah(){
  app.innerHTML=`<h1 class="section-title" style="margin-top:4px">משניות</h1>
  <div class="toolbar"><a class="btn primary" href="#/library/mishnah-daily">משניות יומיות · התקדמות והקראה</a>
   <span class="muted">תצוגה:</span>
   <button class="btn small ${S.layout==='daf'?'active':''}" onclick="setLayout('daf')">קלאסית</button>
   <button class="btn small ${S.layout==='modern'?'active':''}" onclick="setLayout('modern')">מודרנית</button></div>
  ${Object.entries(DATA.mishnah).map(([seder,items])=>`<h2 class="section-title">סדר ${seder}</h2><div class="list">
   ${items.map(([he,en,ch])=>`<div class="row" style="cursor:default"><span class="grow"><b>מסכת ${he}</b><small>${gematria(ch)} פרקים</small></span>
   <select class="input" style="width:110px;min-height:42px" aria-label="פרק ${he} באותיות" onchange="if(this.value)location.hash='#/reader/'+encodeURIComponent('Mishnah ${en} '+this.value)+(S.layout==='daf'?'?daf=1':'')">
   <option value="">פרק…</option>${Array.from({length:ch},(_,i)=>`<option value="${i+1}">${gematria(i+1)}</option>`).join('')}</select></div>`).join('')}</div>`).join('')}
  <div class="notice" style="margin-top:16px"><b>פירוש קהתי</b> הוא מהדורה מוגנת בזכויות ואינו מועתק כאן. <a target="_blank" rel="noopener" href="https://www.sefaria.org/search?q=${encodeURIComponent('משנה קהתי')}" style="color:var(--gold2)">חיפוש מהדורת קהתי בספריא</a> · אפשר לייבא טקסט שברשותך ממסך ההגדרות.</div>`;
}
const OFFICIAL_CARDS=[
 ['שוטנשטיין — גמרא מבוארת (ArtScroll)','מהדורה מוגנת · חנות רשמית ודיגיטל בתשלום, דוגמאות באתר המוציא','https://appstore.artscroll.com/Items.aspx?hierId=BKS&rewrite=165&facet=%7cBINDING%3aApp%20Digital%20Library%7cCATEGORY%3aBava%20Basra%7cCATEGORY%3aBible%20Torah%20(Chumash)%20Study%20Versions%7cCATEGORY%3aClassic%20Chumash%20Commentary%20Sets%7cCATEGORY%3aDigital%20Avner%20Gold%20-%20The%20Strasbourg%20Saga%7cCATEGORY%3aDigital%20Library%20Sets%7cCATEGORY%3aDigital%20Mishnah%20Only%20Volumes%7cCATEGORY%3aDigital%20Standing%20Order%20-%20Book%20Club%20Orders%7cCATEGORY%3aEdmond%20J.%20Safra%20Digital%20Chumashim%7cCATEGORY%3aInterlinear%20Ganz%20Digital%20Editions%7cCATEGORY%3aLax%20Family%20Digital%20Shaar%20HaBitachon%7cCATEGORY%3aMegillah%7cCATEGORY%3aMishnah%20Yomi%20Standing%20Orders%7cCATEGORY%3aRosh%20Hashanah%7cCATEGORY%3aRyzman%20Digital%20Mishnah%20Hebrew%20-%20Tractates%7cCATEGORY%3aSchottenstein%20Digital%20Talmud%20English%20-%20Sets%7cCATEGORY%3aSchottenstein%20Digital%20Talmud%20Yerushalmi%20English%7cCATEGORY%3aSchottenstein%20Ed.%20Talmud%7cCATEGORY%3aSchottenstein%20Talmud%20Hebrew%20Yesh%20Digital%20Volumes%7cCATEGORY%3aSotah%7cCATEGORY%3aStanding%20Order%20-%20Book%20Club%20Orders%7cCATEGORY%3aSuccah%202%7cCATEGORY%3aTaanis%7cMAJOR_CATEGORY%3aTalmud%20English'],
 ['מתיבתא ועוז והדר','מהדורה מוגנת · באוצר החכמה בתשלום/מנוי ספרייה, ורכישה בחנויות','https://he.wikipedia.org/wiki/%D7%9E%D7%AA%D7%99%D7%91%D7%AA%D7%90_(%D7%A4%D7%99%D7%A8%D7%95%D7%A9)'],
 ['משניות קהתי','פירוש מוגן · אפליקציית קהתי ברשות המשפחה ורכישה','https://mishnasdura.org.il/rabbi-pinchas-kehati/'],
 ['משנה ברורה — דרשו','מהדורת דרשו מוגנת · שיעורי הדף היומי בהלכה באתר דרשו','https://www.dirshu.co.il/tag/%d7%9e%d7%a9%d7%a0%d7%94-%d7%91%d7%a8%d7%95%d7%a8%d7%94/'],
 ['משנה ברורה — עוז והדר','מהדורה מוגנת · רכישה בחנויות ספרי קודש','https://www.zolsefer.co.il/Catalog.asp?T1=1&T2=49'],
 ['פניני הלכה — הרב אליעזר מלמד','קריאה חופשית חינם באתר המחבר','https://yhb.org.il/peniney-halacha/'],
 ['הרב עובדיה יוסף / ילקוט יוסף','ספרים מוגנים בזכויות · קישור לגיטימי בלבד','https://www.sefaria.org/search?q='+encodeURIComponent('ילקוט יוסף')]];
function officialCardsHTML(){
  return `<h2 class="section-title">מהדורות מוגנות — מקורות רשמיים</h2>
  <div class="notice">שוטנשטיין, מתיבתא, עוז והדר, קהתי ודרשו מוגנים בזכויות ולא נמצאה מהדורה פתוחה רשמית שלהם להטמעה. לכן הם לא מועתקים כאן. הדרך החוקית: רכישה/מנוי אצל המוציא, אוצר החכמה, או ייבוא אישי של קובץ שברשותך בהגדרות — נשמר רק במכשיר שלך.</div>
  <div class="list">${OFFICIAL_CARDS.map(([t,d,u])=>`<a class="row" target="_blank" rel="noopener" href="${u}"><span class="grow"><b>${t}</b><small>${d}</small></span><span class="chev">↗</span></a>`).join('')}</div>`;
}
const MUSSAR_BOOKS=[
 ['מסילת ישרים','Mesillat Yesharim','רמח״ל · CC0 בספריא'],
 ['חובות הלבבות','Duties of the Heart','רבנו בחיי · CC0 בספריא'],
 ['שערי תשובה','Sha\'arei Teshuvah','רבנו יונה · CC0 בספריא'],
 ['אורחות צדיקים','Orchot Tzadikim','CC-BY-SA בספריא'],
 ['פלא יועץ','Pele Yoetz','רבי אליעזר פאפו · CC-BY-NC'],
 ['חפץ חיים','Chafetz Chaim','הלכות לשון הרע · CC-BY-SA'],
 ['שמירת הלשון','Shemirat HaLashon','החפץ חיים'],
 ['תומר דבורה','Tomer Devorah','רמ״ק · CC-BY-NC'],
 ['קב הישר','Kav HaYashar','רבי צבי הירש קוידנובר · ספריא'],
 ['ספר הישר','Sefer HaYashar','מוסר · ספריא'],
 ['דרך ה׳','Derech Hashem','רמח״ל · ספריא'],
 ['נפש החיים','Nefesh HaChaim','רבי חיים מוולוז׳ין · ספריא'],
 ['ליקוטי מוהר״ן','Likutei Moharan','רבי נחמן מברסלב · ספריא'],
 ['נועם אלימלך','Noam Elimelech','חסידות · ספריא'],
 ['קדושת לוי','Kedushat Levi','רבי לוי יצחק מברדיטשוב · ספריא']];
function viewMussar(){
  app.innerHTML=`<h1 class="section-title" style="margin-top:4px">מוסר</h1>
  <p class="muted small">טקסטים ממקורות פתוחים/נחלת הכלל דרך ספריא, עם ציון מקור ורישיון בכל ספר. אחרי פתיחה ראשונה נשמר במכשיר לקריאה לא מקוונת.</p>
  <div class="list">${MUSSAR_BOOKS.map(([he,en,d])=>`<button class="row" data-title="${esc(en)}" data-he="${esc(he)}" onclick="openBookToc(this.dataset.title,this.dataset.he)"><span class="grow"><b>${he}</b><small>${d} · תוכן עניינים ופרקים</small></span><span class="chev">‹</span></button>`).join('')}
  <div class="row" style="cursor:default"><span class="grow"><b>ראשית חכמה</b><small>לא נמצא בספריא כטקסט פתוח · חיפוש לגיטימי</small></span><a class="btn small" target="_blank" rel="noopener" href="https://www.sefaria.org/search?q=${encodeURIComponent('ראשית חכמה')}">חיפוש ↗</a></div></div>
  ${officialCardsHTML()}`;
}
window.openBookToc=async(title,heTitle)=>{
  beginInPlaceScreen('reader');const token=navToken;
  app.innerHTML='<div class="spin"></div><p class="center muted">טוען תוכן עניינים…</p>';
  try{
    const idx=await sefariaIndex(title);if(token!==navToken)return;
    const leaves=[];
    (function walk(node,path,hePath){
      const t=node.title||node.sharedTitle||'';
      const heT=((node.titles||[]).find(x=>x.lang==='he'&&x.primary)||(node.titles||[]).find(x=>x.lang==='he')||{}).text||t;
      if(node.nodes&&node.nodes.length)node.nodes.forEach(n=>walk(n,t?[...path,t]:path,t?[...hePath,heT]:hePath));
      else leaves.push({path:t?[...path,t]:path,hePath:t?[...hePath,heT]:hePath,depth:node.depth||1,unit:(node.sectionNames||[])[0]||'Chapter'});
    })(idx.schema||{},[],[]);
    const unitHe=u=>({Chapter:'פרק',Gate:'שער',Klal:'כלל',Seif:'סעיף',Paragraph:'קטע'}[u]||'פרק');
    app.innerHTML=`<h1 class="section-title" style="margin-top:4px">${esc(idx.heTitle||heTitle||title)}</h1>
    <p class="muted small">בחר חלק ופרק באותיות. הטקסט מספריא עם מקור ורישיון במסך הקריאה.</p>
    <div class="list">${leaves.map((l,i)=>{
      const ref=l.path.join(', ');
      const label=l.hePath.slice(1).join(' · ')||idx.heTitle||heTitle;
      return `<div class="row" style="cursor:default;flex-wrap:wrap"><span class="grow" style="flex:1 1 160px"><b>${esc(label)}</b><small>${l.depth>=2?unitHe(l.unit)+' באותיות':'חלק שלם'}</small></span>
      ${l.depth>=2?`<input class="input" style="width:84px;min-height:42px" id="toc-${i}" placeholder="${unitHe(l.unit)}: א׳" aria-label="${unitHe(l.unit)} באותיות" autocomplete="off">`:''}
      <button class="btn small primary" data-ref="${esc(ref)}" data-depth="${l.depth}" data-i="${i}" onclick="openTocLeaf(this)">פתח</button></div>`}).join('')}</div>`;
  }catch(e){if(token!==navToken)return;
    app.innerHTML='<div class="notice">לא ניתן לטעון תוכן עניינים כרגע (אין חיבור?). אחרי חיבור ראשון הוא יישמר במכשיר.</div>'}
};
window.openTocLeaf=btn=>{
  let ref=btn.dataset.ref;
  if(+btn.dataset.depth>=2){
    const raw=(document.getElementById('toc-'+btn.dataset.i)||{}).value||'';
    const n=raw.trim()?parseHebrewNum(raw):1;
    if(!n||n<1){toast('כתוב פרק באותיות, למשל א׳');return}
    ref=ref+' '+n;
  }
  location.hash='#/reader/'+encodeURIComponent(ref);
};
function viewHalacha(){
  const num=(id,label,min,max,fn)=>`<div class="row" style="cursor:default;flex-wrap:wrap"><span class="grow" style="flex:1 1 150px"><b>${label}</b><small>סימן באותיות, מא׳ עד ${gematria(max)}</small></span>
    <input class="input" style="width:96px;min-height:42px" id="${id}" placeholder="סימן: קכ״ג" aria-label="סימן באותיות" autocomplete="off" onkeydown="if(event.key==='Enter')${fn}()">
    <input class="input" style="width:76px;min-height:42px" id="${id}-seif" placeholder="סעיף" aria-label="סעיף באותיות" autocomplete="off" onkeydown="if(event.key==='Enter')${fn}()">
    <button class="btn small primary" onclick="${fn}()">פתח</button></div>`;
  app.innerHTML=`<h1 class="section-title" style="margin-top:4px">הלכה</h1>
  <p class="muted small">טקסט מקורי מנחלת הכלל/מקורות פתוחים בעיצוב ספר מודפס. מהדורות עוז והדר ודרשו מוגנות — קישורים רשמיים למטה.</p>
  <div class="list">
   ${num('mb','משנה ברורה — סימן',1,697,"openNum('Mishnah Berurah ','mb',697)")}
   ${num('sa','שולחן ערוך אורח חיים — סימן',1,697,"openNum('Shulchan Arukh, Orach Chayim ','sa',697)")}
   ${num('ks','קיצור שולחן ערוך — סימן',1,221,"openNum('Kitzur Shulchan Arukh ','ks',221)")}
   ${num('ah','ערוך השולחן אורח חיים — סימן',1,697,"openNum('Arukh HaShulchan, Orach Chaim ','ah',697)")}
  </div>
  <h2 class="section-title">עוד ספרי הלכה</h2>
  <div class="list">
   <button class="row" onclick="openBookToc('Chayyei Adam','חיי אדם')"><span class="grow"><b>חיי אדם</b><small>נחלת הכלל · תוכן עניינים וכללים</small></span><span class="chev">‹</span></button>
   <button class="row" onclick="openBookToc('Mishneh Torah','משנה תורה לרמב״ם')"><span class="grow"><b>משנה תורה לרמב״ם</b><small>נחלת הכלל · כל ההלכות</small></span><span class="chev">‹</span></button>
   <button class="row" onclick="openBookToc('Tur','טור')"><span class="grow"><b>טור</b><small>ארבעה טורים · נחלת הכלל</small></span><span class="chev">‹</span></button>
   <button class="row" onclick="openBookToc('Sefer HaChinukh','ספר החינוך')"><span class="grow"><b>ספר החינוך</b><small>תרי״ג מצוות · נחלת הכלל</small></span><span class="chev">‹</span></button>
   <button class="row" onclick="openBookToc('Magen Avraham','מגן אברהם')"><span class="grow"><b>מגן אברהם</b><small>על שו״ע אורח חיים</small></span><span class="chev">‹</span></button>
   <button class="row" onclick="openBookToc('Taz on Shulchan Arukh, Orach Chayim','טורי זהב')"><span class="grow"><b>טורי זהב (ט״ז)</b><small>על שו״ע אורח חיים</small></span><span class="chev">‹</span></button>
  </div>
  <h2 class="section-title">בן איש חי</h2>
  <div class="card"><div class="form-grid">
    <div class="field"><label>שנה</label><select class="input" id="bicYear"><option value="1st">שנה ראשונה</option><option value="2nd">שנה שנייה</option></select></div>
    <div class="field"><label>פרשה</label><select class="input" id="bicParsha">${DATA.parshiot.map(p=>`<option>${p}</option>`).join('')}</select></div>
  </div><button class="btn primary" onclick="openBenIshChai()">פתח בן איש חי</button>
  <p class="muted small">הטקסט נטען מספריא (נחלת הכלל) ונשמר במכשיר.</p></div>
  ${officialCardsHTML()}
  <div class="notice">יש לך טקסט כחוק כקובץ? אפשר לייבא אותו במסך ההגדרות, והוא יישמר רק במכשיר שלך.</div>`;
}
window.openNum=(prefix,id,max)=>{const raw=document.getElementById(id).value.trim();
  const v=raw?parseHebrewNum(raw):1;
  const seifRaw=(document.getElementById(id+'-seif')||{}).value||'';
  const seif=seifRaw.trim()?parseHebrewNum(seifRaw):null;
  if(!v||v<1||(max&&v>max)){toast('כתוב סימן באותיות, מא׳ עד '+gematria(max||697));return}
  if(seifRaw.trim()&&(!seif||seif<1)){toast('סעיף באותיות, למשל ב׳');return}
  location.hash='#/reader/'+encodeURIComponent(prefix+v+(seif?':'+seif:''))};
window.openBenIshChai=async()=>{const y=$('#bicYear').value,p=$('#bicParsha').value;
  const en={'בראשית':'Bereshit','נח':'Noach','לך לך':'Lech Lecha','וירא':'Vayera','חיי שרה':'Chayei Sara','תולדות':'Toldot','ויצא':'Vayetzei','וישלח':'Vayishlach','וישב':'Vayeshev','מקץ':'Miketz','ויגש':'Vayigash','ויחי':'Vayechi','שמות':'Shemot','וארא':'Vaera','בא':'Bo','בשלח':'Beshalach','יתרו':'Yitro','משפטים':'Mishpatim','תרומה':'Terumah','תצוה':'Tetzaveh','כי תשא':'Ki Tisa','ויקהל':'Vayakhel','פקודי':'Pekudei','ויקרא':'Vayikra','צו':'Tzav','שמיני':'Shmini','תזריע':'Tazria','מצורע':'Metzora','אחרי מות':'Achrei Mot','קדושים':'Kedoshim','אמור':'Emor','בהר':'Behar','בחוקותי':'Bechukotai','במדבר':'Bamidbar','נשא':'Nasso','בהעלותך':'Behaalotcha','שלח':'Shlach','קרח':'Korach','חקת':'Chukat','בלק':'Balak','פינחס':'Pinchas','מטות':'Matot','מסעי':'Masei','דברים':'Devarim','ואתחנן':'Vaetchanan','עקב':'Eikev','ראה':'Reeh','שופטים':'Shoftim','כי תצא':'Ki Teitzei','כי תבוא':'Ki Tavo','נצבים':'Nitzavim','וילך':'Vayelech','האזינו':'Haazinu','וזאת הברכה':'Vezot Haberakhah'}[p]||p;
  openRef(`Ben Ish Hai, Halachot ${y} Year, ${en}`)};

/* Zmanim */
function viewZmanim(){
  const _n=new Date(),today=_n.getFullYear()+'-'+String(_n.getMonth()+1).padStart(2,'0')+'-'+String(_n.getDate()).padStart(2,'0');
  app.innerHTML=`<h1 class="section-title" style="margin-top:4px">זמני היום</h1>
  <div class="card"><div class="form-grid">
    <div class="field"><label>תאריך</label><input class="input" type="date" id="zDate" value="${today}"></div>
    <div class="field"><label>עיר</label><select class="input" id="zCity" onchange="zmanimCityChanged()">${DATA.cities.map((c,i)=>`<option value="${i}" ${S.city===i?'selected':''}>${c[0]}</option>`).join('')}<option value="-1" ${S.city===-1?'selected':''}>מותאם אישית / GPS</option></select></div>
    <div class="field"><label>קו רוחב</label><input class="input" id="zLat" type="number" step="0.0001" value="${S.lat}"></div>
    <div class="field"><label>קו אורך</label><input class="input" id="zLon" type="number" step="0.0001" value="${S.lon}"></div>
    <div class="field"><label>עלות השחר — אופק/שיטה</label><select class="input" id="zAlot">
      ${[['deg16.1','16.1° מתחת לאופק'],['deg18','18°'],['deg19.8','19.8° (מג״א מחמיר)'],['min72','72 דקות לפני הנץ'],['min90','90 דקות לפני הנץ']].map(([v,t])=>`<option value="${v}" ${S.alot===v?'selected':''}>${t}</option>`).join('')}</select></div>
    <div class="field"><label>צאת הכוכבים — אופק/שיטה</label><select class="input" id="zTzeit">
      ${[['deg8.5','8.5° (צאת שבת)'],['deg7.083','7.083°'],['min42','42 דקות אחרי שקיעה'],['min72','72 דקות (רבנו תם)']].map(([v,t])=>`<option value="${v}" ${S.tzeit===v?'selected':''}>${t}</option>`).join('')}</select></div>
    <div class="field"><label>הדלקת נרות — דקות לפני שקיעה</label><select class="input" id="zCandle">
      ${[18,20,30,40].map(m=>`<option ${S.candleMin===m?'selected':''}>${m}</option>`).join('')}</select></div>
  </div>
  <div class="toolbar"><button class="btn primary" onclick="applyZmanim()">חשב זמנים</button>
  <button class="btn" onclick="gpsLocation(true)">מיקום GPS</button>
  <button class="btn" onclick="copyZmanim()"><svg><use href="#i-copy"/></svg>העתקת זמנים</button>
  <button class="btn" onclick="shareZmanim()"><svg><use href="#i-share"/></svg>שיתוף</button></div></div>
  <div id="zOut" style="margin-top:14px"></div>
  <p class="muted small">החישוב מקומי לפי מיקום השמש ועובד לא מקוון. זמנים הלכתיים יכולים להשתנות לפי מנהג ולוח מקומי — לזמן מחייב יש לבדוק בלוח הקהילה.</p>`;
  renderZmanim(new Date());
}
let lastZmanim=null;
function renderZmanim(date){
  const z=computeZmanim(date,S.lat,S.lon,S.tz,S);lastZmanim=z;
  const now=new Date(),next=z&&z.find(x=>x.time>now);
  $('#zOut').innerHTML=z?`<div class="card"><p style="margin-top:0"><b>${esc(hebrewDate(date))}</b> · ${date.toLocaleDateString('he-IL')}
   ${next?` · <span class="countdown">הזמן הבא: ${esc(next.name)} ${fmtTime(next.time)} · <span data-count="${next.time.getTime()}"></span></span>`:''}</p>
   <table class="zman-table">${z.map(x=>`<tr class="${next&&x.name===next.name?'next':''}"><td>${esc(x.name)}</td><td class="time">${fmtTime(x.time)}</td></tr>`).join('')}</table></div>`
   :'<div class="notice">לא ניתן לחשב זמנים לתאריך/מיקום זה.</div>';
  tickCountdown();
}
window.zmanimCityChanged=()=>{const ci=+$('#zCity').value;
  if(ci>=0&&DATA.cities[ci]){$('#zLat').value=DATA.cities[ci][1];$('#zLon').value=DATA.cities[ci][2]}};
window.applyZmanim=()=>{const ci=+$('#zCity').value;
  const inLat=parseFloat($('#zLat').value),inLon=parseFloat($('#zLon').value);
  const manual=isFinite(inLat)&&isFinite(inLon)&&
    (ci<0||Math.abs(inLat-DATA.cities[ci][1])>0.0001||Math.abs(inLon-DATA.cities[ci][2])>0.0001);
  if(manual){
    if(Math.abs(inLat)>90||Math.abs(inLon)>180){toast('קואורדינטות לא תקינות');return}
    S.city=-1;S.lat=inLat;S.lon=inLon;$('#zCity').value='-1';
  }else if(ci>=0){S.city=ci;S.lat=DATA.cities[ci][1];S.lon=DATA.cities[ci][2];S.tz=DATA.cities[ci][3];
    if(DATA.cities[ci][4]){$('#zCandle').value=String(DATA.cities[ci][4])}
    $('#zLat').value=S.lat;$('#zLon').value=S.lon}
  S.alot=$('#zAlot').value;S.tzeit=$('#zTzeit').value;S.candleMin=+$('#zCandle').value;saveS();
  renderZmanim(new Date($('#zDate').value+'T12:00:00'));toast('הזמנים עודכנו')};
window.gpsLocation=(rerender)=>{if(!navigator.geolocation){toast('המכשיר לא תומך במיקום');return}
  toast('מאתר מיקום…');
  navigator.geolocation.getCurrentPosition(p=>{S.lat=+p.coords.latitude.toFixed(5);S.lon=+p.coords.longitude.toFixed(5);S.city=-1;try{S.tz=Intl.DateTimeFormat().resolvedOptions().timeZone||S.tz}catch(e){}saveS();
    toast('המיקום עודכן');if(rerender)route()},
    ()=>toast('לא אושר מיקום — אפשר לבחור עיר ידנית'),{timeout:10000})};
const zmanimText=()=>lastZmanim?('זמני היום\n'+lastZmanim.map(x=>x.name+': '+fmtTime(x.time)).join('\n')):'';
window.copyZmanim=()=>copyText(zmanimText());
window.shareZmanim=()=>shareText('זמני היום',zmanimText());

/* Synagogues — bundled nationwide database (OpenStreetMap ODbL + Tel Aviv
   municipal GIS + curated kipa seed), works offline anywhere in Israel. */
const distKm=(a,b,c,d)=>{const R=6371,x=rad(c-a),y=rad(d-b);
  const h=Math.sin(x/2)**2+Math.cos(rad(a))*Math.cos(rad(c))*Math.sin(y/2)**2;return 2*R*Math.asin(Math.sqrt(h))};
function synParse(row){return{id:row[0],name:row[1]||'בית כנסת',lat:row[2],lon:row[3],addr:row[4]||'',city:row[5]||'',
  denom:row[6]||'',phone:row[7]||'',web:row[8]||'',oh:row[9]||'',times:row[10]||null,src:row[11]||''}}
const SYN_DB=(window.SYNAGOGUES||[]).map(synParse);
/* Nationwide preset places — selecting any of them triggers a live
   prayer-times fetch for its coordinates, anywhere in Israel. */
const SYN_PLACES=[["פתח תקווה", 32.0878, 34.886], ["גבעת שמואל", 32.0769, 34.8525], ["ירושלים", 31.7788, 35.2258], ["תל אביב-יפו", 32.0853, 34.7818], ["בני ברק", 32.0874, 34.8324], ["חיפה", 32.8191, 34.9984], ["באר שבע", 31.2457, 34.7925], ["צפת", 32.9646, 35.5025], ["אילת", 29.5569, 34.9498], ["טבריה", 32.7939, 35.5329], ["עכו", 32.9282, 35.0756], ["נהריה", 33.0066, 35.0984], ["עפולה", 32.6076, 35.2891], ["חדרה", 32.4407, 34.9401], ["נתניה", 32.3286, 34.8566], ["הרצליה", 32.1656, 34.8469], ["רעננה", 32.186, 34.8678], ["כפר סבא", 32.1773, 34.9075], ["ראשון לציון", 31.9636, 34.8101], ["רחובות", 31.8953, 34.8106], ["אשדוד", 31.7977, 34.653], ["אשקלון", 31.6653, 34.565], ["שדרות", 31.5265, 34.597], ["דימונה", 31.0687, 35.0366], ["ערד", 31.26, 35.1951], ["קריית גת", 31.6031, 34.7779], ["בית שמש", 31.7462, 34.9887], ["מודיעין-מכבים-רעות", 31.9086, 35.0069], ["אריאל", 32.105, 35.185], ["מעלה אדומים", 31.8029, 35.2526], ["ביתר עילית", 31.7163, 35.1201], ["אלעד", 32.0501, 34.9522], ["ראש העין", 32.0953, 34.9533], ["לוד", 31.9489, 34.8885], ["רמלה", 31.928, 34.8623], ["יבנה", 31.8769, 34.7383], ["גדרה", 31.8118, 34.7804], ["קריית שמונה", 33.2075, 35.5708], ["כרמיאל", 32.9159, 35.2934], ["מעלות-תרשיחא", 33.0157, 35.276], ["יקנעם עילית", 32.6481, 35.0944], ["זכרון יעקב", 32.5712, 34.953], ["פרדס חנה-כרכור", 32.475, 34.9751], ["אור עקיבא", 32.509, 34.9196], ["קיסריה", 32.5131, 34.9058], ["טירת כרמל", 32.7614, 34.9716], ["נשר", 32.7709, 35.0381], ["קריית אתא", 32.8073, 35.1171], ["קריית ביאליק", 32.8367, 35.0893], ["קריית מוצקין", 32.8391, 35.0804], ["קריית ים", 32.8467, 35.0702], ["מגדל העמק", 32.6766, 35.2413], ["נוף הגליל", 32.7023, 35.3183], ["בית שאן", 32.4968, 35.4973], ["קצרין", 32.992, 35.6877], ["מטולה", 33.28, 35.5779], ["רמת גן", 32.0687, 34.8247], ["גבעתיים", 32.0701, 34.8099], ["חולון", 32.0193, 34.7804], ["בת ים", 32.0155, 34.7505], ["גבעת זאב", 31.826, 35.2606], ["מבשרת ציון", 31.8057, 35.1527], ["נס ציונה", 31.9296, 34.7991], ["יהוד-מונוסון", 32.0332, 34.8908], ["אור יהודה", 32.027, 34.863], ["קריית אונו", 32.0592, 34.8594], ["רמת השרון", 32.1431, 34.8381], ["הוד השרון", 32.1562, 34.893], ["כפר יונה", 32.3145, 34.9321], ["טירה", 32.2347, 34.9545], ["קלנסווה", 32.2849, 34.9802], ["באקה אל-גרבייה", 32.4197, 35.0428], ["אום אל-פחם", 32.5158, 35.1525], ["נצרת", 32.7066, 35.3048], ["שפרעם", 32.8046, 35.1724], ["טמרה", 32.8535, 35.1979], ["סח'נין", 32.8638, 35.3023], ["עראבה", 32.8486, 35.3358], ["רהט", 31.3934, 34.7547], ["נתיבות", 31.4214, 34.5884], ["אופקים", 31.3126, 34.6209], ["ירוחם", 30.9888, 34.9251], ["מצפה רמון", 30.612, 34.8012], ["קריית מלאכי", 31.7469, 34.8225], ["גן יבנה", 31.7871, 34.7097], ["מזכרת בתיה", 31.8422, 34.856], ["בנימינה-גבעת עדה", 32.5203, 34.9436], ["עתלית", 32.6907, 34.9423], ["שלומי", 33.0667, 35.1452], ["חצור הגלילית", 32.9792, 35.5433], ["ראש פינה", 32.9682, 35.5438], ["מג'דל שמס", 33.2684, 35.7694], ["בוקעתא", 33.2008, 35.778], ["עין קנייא", 33.236, 35.7311], ["מסעדה", 33.2312, 35.7575], ["כפר ורדים", 32.9973, 35.2725], ["עומר", 31.2659, 34.8476], ["להבים", 31.3703, 34.8137], ["מיתר", 31.3271, 34.9384], ["כוכב יאיר", 32.2202, 34.994], ["צור יצחק", 32.2412, 34.9984], ["קדומים", 32.21, 35.155], ["עמנואל", 32.16, 35.09], ["בית אל", 31.945, 35.222], ["עפרה", 31.96, 35.26], ["שילה", 32.055, 35.29], ["אפרת", 31.655, 35.15], ["גוש עציון (אלון שבות)", 31.66, 35.117], ["קרית ארבע", 31.53, 35.115], ["חברון", 31.53, 35.095], ["אלפי מנשה", 32.17, 34.966], ["קרני שומרון", 32.176, 35.097]];
const NUSACH_HE={'orthodox':'אורתודוקסי','sephardi':'ספרדי','sephardic':'ספרדי','ashkenazi':'אשכנזי','ashkenazi_orthodox':'אשכנזי',
 'chabad':'חב״ד','hasidic':'חסידי','conservative':'קונסרבטיבי','reform':'רפורמי','moroccan':'מרוקאי','jewish':'','jewish_orthodox':'אורתודוקסי'};
function synUserData(){return store.get('synUser',{})}
function synMerged(s){const u=synUserData()[s.id]||{};
  return Object.assign({},s,{denom:u.nusach||s.denom,times:Object.assign({},s.times||{},u.times||{}),
    userTimes:u.times||{},note:u.note||'',src:u.times&&Object.keys(u.times).length?'זמנים שהזנת במכשיר':s.src})}
function synSearch(lat,lon,radiusKm,opts){
  opts=opts||{};
  let items=SYN_DB.map(s=>Object.assign(synMerged(s),{dist:distKm(lat,lon,s.lat,s.lon)}))
    .filter(s=>s.dist<=radiusKm);
  if(opts.q){const q=cleanText(opts.q);
    items=items.filter(s=>cleanText(s.name+' '+s.addr+' '+s.city).includes(q))}
  if(opts.nusach)items=items.filter(s=>cleanText(s.denom).includes(cleanText(opts.nusach))||
    (NUSACH_HE[s.denom]||'').includes(opts.nusach));
  items.forEach(s=>{s.next=nextMinyan(s.times,new Date())});
  if(opts.prayer)items=items.filter(s=>s.next&&s.next.prayer===opts.prayer);
  if(opts.onlyTimes)items=items.filter(s=>s.times&&(s.times.shacharit||s.times.mincha||s.times.maariv||s.times.shabbatShacharit||s.times.raw));
  if(opts.sort==='minyan')items.sort((a,b)=>{
    const ta=a.next?a.next.at:Infinity,tb=b.next?b.next.at:Infinity;
    return ta-tb||a.dist-b.dist});
  else items.sort((a,b)=>a.dist-b.dist);
  return items;
}
function nextMinyan(times,now){
  if(!times)return null;
  const dow=now.getDay(),isShabbat=dow===6;
  const cand=[];
  const add=(prayer,hhmm,dayOffset)=>{if(!hhmm)return;
    const m=String(hhmm).match(/(\d{1,2}):(\d{2})/);if(!m)return;
    const d=new Date(now);d.setDate(d.getDate()+(dayOffset||0));
    d.setHours(+m[1],+m[2],0,0);cand.push({prayer,time:hhmm,at:d.getTime()})};
  if(isShabbat){add('שחרית',times.shabbatShacharit);add('מנחה',times.shabbatMincha)}
  else{add('שחרית',times.shacharit);add('מנחה',times.mincha);add('ערבית',times.maariv);
    add('שחרית',times.shacharit,1)}
  const future=cand.filter(c=>c.at>now.getTime()).sort((a,b)=>a.at-b.at);
  return future[0]||null;
}
function walkMin(km){return Math.max(1,Math.round(km*12.5))}
function synEstimate(){
  const z=computeZmanim(new Date(),S.lat,S.lon,S.tz,S);if(!z)return'';
  const get=n=>{const x=z.find(y=>y.name.includes(n));return x?fmtTime(x.time):'—'};
  return 'הערכת כיוון לפי זמני היום באזור (לא זמני בית הכנסת): מנחה גדולה '+get('מנחה גדולה')+
    ' · מנחה קטנה '+get('מנחה קטנה')+' · שקיעה '+get('שקיעה')+' · צאת הכוכבים '+get('צאת הכוכבים')+
    '. ברוב בתי הכנסת מנחה וערבית סמוך לשקיעה.';
}

/* ===== Live prayer times: kipa near-me directory + amud.cloud public API.
   Fetched only on user search, cached per area (12h), shown inside cards
   with attribution + source link. No bulk harvesting. ===== */
const __fetchWaiters={};
window.__nativeFetchResult=(id,text,err)=>{const w=__fetchWaiters[id];if(!w)return;delete __fetchWaiters[id];
  err?w.rej(new Error(err)):w.res(text)};
function liveFetchText(url){
  if(window.AndroidBridge&&AndroidBridge.fetchUrl){
    return new Promise((res,rej)=>{const id='f'+Math.random().toString(36).slice(2);
      __fetchWaiters[id]={res,rej};
      setTimeout(()=>{if(__fetchWaiters[id]){delete __fetchWaiters[id];rej(new Error('timeout'))}},30000);
      AndroidBridge.fetchUrl(url,id)});
  }
  return fetch(url).then(r=>{if(!r.ok)throw new Error(r.status);return r.text()});
}
const KIPA_NEAR=(lat,lon)=>'https://www.kipa.co.il/'+encodeURIComponent('בתי-כנסת')+'/'+
  encodeURIComponent('בתי-כנסת-בסביבה')+'/?near='+lat+','+lon;
const htmlText=x=>String(x||'').replace(/<[^>]+>/g,' ')
  .replace(/&quot;/g,'"').replace(/&#0?39;|&apos;/g,"'").replace(/&amp;/g,'&')
  .replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/\s+/g,' ').trim();
function parseKipaNear(html){
  const out=[];
  /* מבנה 2027: li.syn-result עם data-times בדקות מחצות, שם/כתובת/נוסח.
     אין קואורדינטות ברשימה — הן מגיעות מעמוד הפרטים (JSON-LD). */
  const blocks=String(html).split(/<li class="syn-result"/).slice(1);
  for(const b of blocks){
    const href=(b.match(/<a class="syn-result__link" href="([^"]+)"/)||[])[1];
    const name=htmlText((b.match(/<h2 class="syn-result__name">([\s\S]*?)<\/h2>/)||[])[1]);
    if(!href||!name)continue;
    const meta=b.match(/<span class="syn-result__meta">\s*<span>([\s\S]*?)<\/span>/);
    const denom=htmlText((b.match(/<span class="ktag">([\s\S]*?)<\/span>/)||[])[1]);
    let liveTimes=[];
    const dt=b.match(/data-times="([^"]*)"/);
    if(dt){try{
      const arr=JSON.parse(dt[1].replace(/&quot;/g,'"'));
      const dayTag=new Date().getDay()===6?' בשבת':' בחול';
      liveTimes=arr.filter(x=>Array.isArray(x)&&isFinite(x[0])).map(x=>({
        label:String(x[1]||x[2]||'תפילה')+dayTag,
        time:String(Math.floor(x[0]/60)).padStart(2,'0')+':'+String(x[0]%60).padStart(2,'0'),
        note:''}));
    }catch(e){}}
    out.push({url:href.startsWith('http')?href:'https://www.kipa.co.il'+href,
      name,lat:null,lon:null,denom,addr:meta?htmlText(meta[1]):'',liveTimes});
  }
  if(out.length)return out;
  /* גיבוי למבנה הישן, אם כיפה תחזיר אותו */
  const re=/\['<a href="([^"]+)">([^<]+)<\/a>',([\d.]+),([\d.]+)\]/g;let m;
  while((m=re.exec(html)))out.push({url:m[1].replace(/&amp;/g,'&'),
    name:m[2].replace(/\\"/g,'"').trim(),lat:+m[3],lon:+m[4],denom:'',addr:'',liveTimes:[]});
  return out;
}
function parseKipaDetail(html){
  const times=[];
  /* מבנה 2027: section.syn-times, כותרת בימי חול/בשבת, dt + syn-time__t */
  const sec=String(html).split(/<div class="syn-tt">/).slice(1);
  for(const b of sec){
    const title=htmlText((b.match(/<h3 class="syn-tt__title">([\s\S]*?)<\/h3>/)||[])[1]);
    const suffix=/שבת/.test(title)?' בשבת':' בחול';
    const rows=b.split(/<div class="syn-tt__row">/).slice(1);
    for(const r of rows){
      const label=htmlText((r.match(/<dt>([\s\S]*?)<\/dt>/)||[])[1]);
      if(!label)continue;
      const spans=r.split(/<span class="syn-time[ "]/).slice(1);
      for(const sp0 of spans){const sp=sp0.split('</dd>')[0];
        const time=(sp.match(/<span class="syn-time__t">\s*(\d{1,2}:\d{2})/)||[])[1];
        if(!time)continue;
        const notes=[...sp.matchAll(/<small[^>]*>([\s\S]*?)<\/small>/g)]
          .map(x=>htmlText(x[1])).filter(x=>x&&x!=='שעה קבועה');
        times.push({label:label+suffix,time,note:notes.join(' · ')});
      }
    }
  }
  if(!times.length){ /* גיבוי למבנה הישן */
    const i=html.indexOf('זמני תפילה');
    const seg=i>=0?html.slice(i,i+4000):html;
    const re=/<tr><td>([^<]+)<\/td><td>([^<]*)<\/td><td>([^<]*)<\/td><\/tr>/g;let m;
    while((m=re.exec(seg))){
      const label=m[1].trim(),val=m[2].trim(),note=m[3].trim();
      if(/שחרית|מנחה|ערבית|קבלת שבת|מוסף/.test(label)&&/\d{1,2}:\d{2}/.test(val))
        times.push({label,time:val.match(/\d{1,2}:\d{2}/)[0],note});
    }
  }
  const upd=html.match(/data-js-updated="([^"]+)"/)||html.match(/המידע עודכן לאחרונה\s*([^<]+)</);
  const geo=html.match(/"geo":\{"@type":"GeoCoordinates","latitude":([\d.]+),"longitude":([\d.]+)\}/);
  return {times,updated:upd?upd[1].trim():'',
    lat:geo?+geo[1]:null,lon:geo?+geo[2]:null};
}
function nextFromLiveList(list,now){
  if(!list||!list.length)return null;
  const dow=now.getDay();const cand=[];
  list.forEach(t=>{
    const isShabbatLabel=/בשבת|שבת/.test(t.label)&&!/ערב שבת|מוצאי/.test(t.label);
    const monThu=/שני וחמישי/.test(t.label);
    const weekday=/בחול/.test(t.label);
    const fri=/יום שישי|ערב שבת/.test(t.label);
    const appliesToday = dow===6?isShabbatLabel :
      dow===5?(fri||weekday) :
      monThu?(dow===1||dow===4):weekday||(!isShabbatLabel&&!fri);
    const prayer=/שחרית/.test(t.label)?'שחרית':/מנחה/.test(t.label)?'מנחה':/ערבית/.test(t.label)?'ערבית':t.label;
    [0,1].forEach(off=>{
      if(off===0&&!appliesToday)return;
      if(off===1&&!(weekday||monThu))return;
      const d=new Date(now);d.setDate(d.getDate()+off);
      const mm=t.time.match(/(\d{1,2}):(\d{2})/);if(!mm)return;
      d.setHours(+mm[1],+mm[2],0,0);
      cand.push({prayer,time:t.time,at:d.getTime()});
    });
  });
  const f=cand.filter(c=>c.at>now.getTime()).sort((a,b)=>a.at-b.at);
  return f[0]||null;
}
async function fetchLiveTimes(lat,lon){
  const key='liveSyn2:'+lat.toFixed(3)+','+lon.toFixed(3);
  const cached=store.get(key,null);
  if(cached&&Date.now()-cached.at<12*3600*1000)return cached;
  const result={at:Date.now(),kipa:[],amud:[]};
  // kipa near-me: 20 nearest, detail times for top 12 (on-demand, cached)
  try{
    const html=await liveFetchText(KIPA_NEAR(lat,lon));
    const near=parseKipaNear(html).slice(0,20);
    const top=near.slice(0,12);
    for(let i=0;i<top.length;i+=4){
      await Promise.all(top.slice(i,i+4).map(async o=>{
        try{const d=parseKipaDetail(await liveFetchText(o.url));
          if(d.times.length)o.liveTimes=d.times;
          o.updated=d.updated;if(d.lat!=null){o.lat=d.lat;o.lon=d.lon}}catch(e){}
      }));
    }
    result.kipa=near;if(!near.length)result.kipaError='kipa-parse-empty';
  }catch(e){result.kipaError=String(e&&e.message||e)}
  // amud.cloud public directory API (gabbaim-published times)
  try{
    const txt=await liveFetchText('https://amud.cloud/api/public/prayer-times?lat='+lat+'&lng='+lon);
    const d=JSON.parse(txt);
    const bySyn={};
    (d.results||[]).forEach(r=>{const syn=r.synagogue||{};
      const k=(syn.name||'')+'|'+(syn.city||'');
      if(!bySyn[k])bySyn[k]={name:syn.name||'בית כנסת',city:syn.city||'',addr:syn.address||'',
        denom:syn.nusach||'',distKm:r.distanceKm,liveTimes:[],url:'https://amud.cloud/zmanei-tefila'};
      const label={shacharit:'שחרית בחול',mincha:'מנחה בחול',maariv:'ערבית בחול'}[r.prayer]||r.prayer;
      if(r.localTime)bySyn[k].liveTimes.push({label,time:r.localTime,note:r.note||''});
    });
    result.amud=Object.values(bySyn).filter(x=>x.liveTimes.length&&x.distKm!=null&&x.distKm<=15);
  }catch(e){result.amudError=String(e&&e.message||e)}
  const anyLive=result.kipa.some(o=>o.liveTimes&&o.liveTimes.length)||result.amud.length;
  if(anyLive)store.set(key,result);
  else store.set(key,Object.assign({},result,{at:Date.now()-12*3600*1000+15*60*1000}));
  return result;
}
function mergeLiveTimes(items,live,lat,lon){
  if(!live)return items;
  const norm=s=>cleanText(String(s||'').replace(/["״׳']/g,''));
  const addOrMerge=(o,srcLabel)=>{
    if(!o.liveTimes||!o.liveTimes.length)return;
    let best=null,bestD=1e9;
    items.forEach(s=>{if(o.lat==null)return;
      const d=distKm(o.lat,o.lon,s.lat,s.lon);
      if(d<bestD){bestD=d;best=s}});
    const nameMatch=items.find(s=>norm(s.name)===norm(o.name)&&norm(s.name).length>2);
    const target=(best&&bestD<0.15)?best:nameMatch;
    if(target){
      target.liveTimes=o.liveTimes;target.liveSrc=srcLabel;target.liveUrl=o.url;
      target.liveUpdated=o.updated||'';
      if(!target.denom&&o.denom)target.denom=o.denom;
      if(!target.addr&&o.addr)target.addr=o.addr;
    }else if(o.lat!=null||(o.distKm!=null&&o.distKm<=15)){
      /* עמוד ענן לא מחזיר קואורדינטות — בלי זה בית כנסת עם זמנים חיים
         נזרק בשקט אם השם לא תאם את המאגר המקומי. שומרים עם המרחק
         שהמקור עצמו נתן, בלי להמציא מיקום. */
      items.push({id:'live-'+Math.abs([...(o.url+o.name)].reduce((a,c)=>a*31+c.charCodeAt(0)|0,7)),
        name:o.name,lat:o.lat,lon:o.lon,addr:o.addr||'',city:o.city||'',denom:o.denom||'',
        phone:'',times:null,src:'',liveTimes:o.liveTimes,liveSrc:srcLabel,liveUrl:o.url,
        liveUpdated:o.updated||'',dist:o.lat!=null?distKm(lat,lon,o.lat,o.lon):o.distKm,userTimes:{}});
    }
  };
  (live.kipa||[]).forEach(o=>addOrMerge(o,'כיפה'));
  (live.amud||[]).forEach(o=>addOrMerge(Object.assign({},o,{lat:null,lon:null}),'עמוד ענן'));
  items.forEach(s=>{const n=nextFromLiveList(s.liveTimes,new Date());
    if(n&&(!s.next||n.at<s.next.at))s.next=n});
  return items;
}
window.fetchKipaFor=async id=>{
  const s=synState.items.find(x=>x.id===id);if(!s)return;
  toast('מחפש זמנים חיים בכיפה…');
  try{
    const html=await liveFetchText(KIPA_NEAR(s.lat,s.lon));
    const near=parseKipaNear(html);
    const norm=x=>cleanText(String(x||'').replace(/["״׳']/g,''));
    let match=near.find(o=>norm(o.name)===norm(s.name));
    if(!match){ /* בלי התאמת שם בודקים פרטים של הקרובים ומחייבים קרבה ממש */
      for(const o of near.slice(0,6)){
        try{const d=parseKipaDetail(await liveFetchText(o.url));
          if(d.lat!=null&&distKm(d.lat,d.lon,s.lat,s.lon)<0.15){
            o.lat=d.lat;o.lon=d.lon;o._detail=d;match=o;break}}catch(e){}
      }
    }
    if(!match)throw new Error('not found');
    const d=match._detail||parseKipaDetail(await liveFetchText(match.url));
    const times=d.times.length?d.times:(match.liveTimes||[]);
    if(!times.length){toast('לא נמצאו זמנים בכיפה לבית הכנסת הזה');return}
    s.liveTimes=times;s.liveSrc='כיפה';s.liveUrl=match.url;s.liveUpdated=d.updated;
    s.next=nextFromLiveList(d.times,new Date())||s.next;
    const el=document.getElementById('syn-'+id);
    if(el)el.outerHTML=synCard(s);
    toast('נמצאו זמנים חיים ✓');
  }catch(e){toast('החיפוש החי נכשל — בדוק חיבור לאינטרנט')}
};

let synState={lat:null,lon:null,label:'',items:[],radius:3,opts:{}};
function viewSynagogues(){
  const now=new Date(),z=computeZmanim(now,S.lat,S.lon,S.tz,S);
  const get=n=>z&&z.find(x=>x.name.includes(n));
  const shkia=get('שקיעה'),sunrise=get('הנץ');
  const nextPrayer=!sunrise||!shkia?'שחרית':now<sunrise.time?'שחרית':now<shkia.time?'מנחה':'ערבית';
  const nearestPlace=SYN_PLACES.reduce((bi,c,i)=>distKm(S.lat,S.lon,c[1],c[2])<distKm(S.lat,S.lon,SYN_PLACES[bi][1],SYN_PLACES[bi][2])?i:bi,0);
  app.innerHTML=`<h1 class="section-title" style="margin-top:4px">בתי כנסת ומניינים — בכל הארץ</h1>
  <div class="card"><p style="margin-top:0">מאגר ארצי במכשיר: <b>${SYN_DB.length.toLocaleString('he-IL')} בתי כנסת</b> בכל ישראל, מתוכם <b>${SYN_DB.filter(x=>x.times).length.toLocaleString('he-IL')} עם זמני תפילה בתוך האפליקציה</b>. בכל חיפוש — GPS, עיר, כתובת או נקודה על המפה, בכל מקום בארץ — נטענים גם זמנים חיים מכיפה ומעמוד ענן לתוך הכרטיסים. המאגר עובד גם בלי אינטרנט.
   התפילה הקרובה היום: <b>${nextPrayer}</b>${shkia?` · שקיעה ${fmtTime(shkia.time)}`:''}</p>
   <div class="field"><label>חיפוש מקום בכל הארץ</label>
    <div style="display:flex;gap:8px"><input class="input" id="synPlaceQ" style="flex:1" placeholder="חפש עיר או כתובת בכל הארץ" onkeydown="if(event.key==='Enter')searchSynPlace()">
    <button class="btn primary" onclick="searchSynPlace()">חפש מקום</button></div>
    <div id="synPlaceResults"></div></div>
   <div class="form-grid">
    <div class="field"><label>או בחר עיר / יישוב</label><select class="input" id="synCity">${SYN_PLACES.map((c,i)=>`<option value="${i}" ${i===nearestPlace?'selected':''}>${c[0]}</option>`).join('')}</select></div>
    <div class="field"><label>רדיוס</label><select class="input" id="synRadius">
      ${[1,3,5,10].map(r=>`<option value="${r}" ${r===3?'selected':''}>${r} ק״מ</option>`).join('')}</select></div>
    <div class="field"><label>מיון</label><select class="input" id="synSort">
      <option value="dist">הקרוב ביותר</option><option value="minyan">המניין הבא</option></select></div>
    <div class="field"><label>נוסח</label><select class="input" id="synNusach">
      <option value="">כל הנוסחים</option>${['אשכנז','ספרד','עדות המזרח','תימני','חב״ד','מרוקאי'].map(n=>`<option>${n}</option>`).join('')}</select></div>
    <div class="field"><label>חיפוש שם / רחוב</label><input class="input" id="synQ" placeholder="למשל: היכל, חב״ד…"></div>
    <div class="field"><label>זמני תפילה</label><select class="input" id="synOnlyTimes">
      <option value="">כל בתי הכנסת</option><option value="1">רק עם זמנים באפליקציה</option></select></div>
   </div>
   <div class="toolbar"><button class="btn primary" onclick="findSynagogues(true)">מצא לפי GPS — בכל מקום בארץ</button>
   <button class="btn" onclick="findSynagogues(false)">מצא לפי העיר הנבחרת</button>
   <button class="btn" onclick="exportSynTimes()">ייצוא זמנים שלי</button>
   <label class="btn">ייבוא זמנים<input type="file" accept=".json,application/json" hidden onchange="importSynTimes(this)"></label></div>
   <p class="muted small">מקורות: OpenStreetMap (ODbL), מאגר GIS פתוח של עיריית תל אביב־יפו, וזמנים מדפים ציבוריים (כיפה, אתרי בתי כנסת וקהילות) עם ציון מקור ותאריך בכל כרטיס. חלק מהזמנים עונתיים או יחסיים לשקיעה — ההערה בכרטיס היא חלק מהזמן.
   זמנים שאינם במאגר אפשר להזין בכל כרטיס ולשתף כקובץ — כך הקהילה בונה מאגר זמנים. לזמנים קהילתיים נוספים:
   <a target="_blank" rel="noopener" style="color:var(--gold2)" href="https://www.google.com/search?q=${encodeURIComponent('יש מניין בתי כנסת זמני תפילה')}">יש מניין</a> ·
   <a target="_blank" rel="noopener" style="color:var(--gold2)" href="https://www.google.com/search?q=${encodeURIComponent('TfilaFinder synagogue times')}">TfilaFinder</a> ·
   <a target="_blank" rel="noopener" style="color:var(--gold2)" href="https://www.google.com/search?q=${encodeURIComponent('כיפה בתי כנסת זמני תפילה')}">כיפה</a></p></div>
  <div id="synOut" style="margin-top:14px"></div>`;
  findSynagogues(false,true);
}
/* Free-text place search anywhere in Israel (Nominatim / OpenStreetMap,
   Hebrew, Israel only), cached on device. Selecting a result triggers
   the live prayer-times fetch for its coordinates. */
window.__geoResults=[];
window.searchSynPlace=async()=>{
  const inp=$('#synPlaceQ'),box=$('#synPlaceResults');if(!inp||!box)return;
  const q=inp.value.trim();if(!q){toast('כתוב עיר או כתובת');return}
  const preset=SYN_PLACES.find(c=>cleanText(c[0])===cleanText(q));
  if(preset){box.innerHTML='';findSynagoguesAt(preset[1],preset[2],preset[0]);return}
  box.innerHTML='<p class="muted small">מחפש מקום…</p>';
  try{
    const cache=store.get('geoCache',{});
    let results=cache[cleanText(q)];
    if(!results){
      const url='https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&countrycodes=il&accept-language=he&addressdetails=1&q='+encodeURIComponent(q);
      results=JSON.parse(await liveFetchText(url));
      cache[cleanText(q)]=results;store.set('geoCache',cache);
    }
    if(!results.length){box.innerHTML='<p class="muted small">לא נמצא מקום כזה בארץ — נסה שם עיר או כתובת אחרת.</p>';return}
    window.__geoResults=results;
    if(results.length===1){box.innerHTML='';pickSynPlace(0);return}
    box.innerHTML='<div class="list" style="margin-top:8px">'+results.map((r,i)=>
      `<button class="btn" style="text-align:right" onclick="pickSynPlace(${i})">📍 ${esc(r.display_name.split(',').slice(0,3).join(','))}</button>`).join('')+'</div>';
  }catch(e){box.innerHTML='<p class="muted small">חיפוש המקום נכשל — בדוק חיבור לאינטרנט, או בחר עיר מהרשימה.</p>'}
};
window.pickSynPlace=i=>{
  const r=window.__geoResults[i];if(!r)return;
  const label=r.display_name.split(',').slice(0,2).join(',').trim();
  const box=$('#synPlaceResults');if(box)box.innerHTML='';
  findSynagoguesAt(+r.lat,+r.lon,label);
};
/* Tappable map: tap anywhere to search synagogues + live times around
   that point. OSM tiles, Web-Mercator math done locally. */
function synMapHTML(lat,lon){
  const z=13,n=Math.pow(2,z);
  const fx=(lon+180)/360*n;
  const fy=(1-Math.log(Math.tan(rad(lat))+1/Math.cos(rad(lat)))/Math.PI)/2*n;
  let tiles='';
  for(let dx=-2;dx<=2;dx++)for(let dy=-1;dy<=1;dy++){
    const tx=Math.floor(fx)+dx,ty=Math.floor(fy)+dy;
    if(ty<0||ty>=n)continue;
    const left='calc(50% + '+Math.round((tx-fx)*256)+'px)';
    const top='calc(50% + '+Math.round((ty-fy)*256)+'px)';
    tiles+='<img alt="" draggable="false" src="https://tile.openstreetmap.org/'+z+'/'+((tx%n)+n)%n+'/'+ty+'.png" style="position:absolute;left:'+left+';top:'+top+';width:256px;height:256px">';
  }
  synState.map={lat,lon,z,fx,fy};
  return '<div class="syn-map-wrap" onclick="synMapTap(event)" title="לחץ על המפה לחיפוש סביב נקודה">'+tiles+
    '<div class="syn-map-pin">📍</div>'+
    '<div class="syn-map-hint">לחץ על המפה לחיפוש מניין סביב נקודה · © OpenStreetMap</div></div>';
}
window.synMapTap=e=>{
  const m=synState.map;if(!m)return;
  const rect=e.currentTarget.getBoundingClientRect();
  const n=Math.pow(2,m.z);
  const wx=m.fx+(e.clientX-rect.left-rect.width/2)/256;
  const wy=m.fy+(e.clientY-rect.top-rect.height/2)/256;
  const lon=wx/n*360-180;
  const lat=Math.atan(Math.sinh(Math.PI*(1-2*wy/n)))*180/Math.PI;
  findSynagoguesAt(+lat.toFixed(5),+lon.toFixed(5),'נקודה על המפה');
};
window.findSynagogues=async(useGps,quiet)=>{
  const out=$('#synOut');if(!out)return;
  if(useGps){
    out.innerHTML='<div class="spin"></div><p class="center muted">מאתר מיקום GPS…</p>';
    try{const p=await new Promise((res,rej)=>{
        if(!navigator.geolocation)rej(new Error('no gps'));
        else navigator.geolocation.getCurrentPosition(res,rej,{timeout:12000,enableHighAccuracy:true})});
      const lat=p.coords.latitude,lon=p.coords.longitude;
      S.lat=+lat.toFixed(5);S.lon=+lon.toFixed(5);S.city=-1;saveS();
      return findSynagoguesAt(lat,lon,'המיקום שלי (GPS)');
    }catch(e){
      toast('לא אושר מיקום GPS — מחפש לפי העיר הנבחרת. לאישור: הגדרות ← אפליקציות ← הבית היהודי ← הרשאות ← מיקום');
    }
  }
  if(quiet)return findSynagoguesAt(S.lat,S.lon,(DATA.cities[S.city]||[])[0]||'המיקום שלי');
  const sel=$('#synCity');const c=SYN_PLACES[sel?+sel.value:0]||SYN_PLACES[0];
  return findSynagoguesAt(c[1],c[2],c[0]);
};
/* Core search around any point in Israel: bundled DB + live times. */
window.findSynagoguesAt=async(lat,lon,label)=>{
  const out=$('#synOut');if(!out)return;
  let radius=+($('#synRadius')||{}).value||3;
  const opts={q:($('#synQ')||{}).value||'',nusach:($('#synNusach')||{}).value||'',
    sort:($('#synSort')||{}).value||'dist',onlyTimes:!!($('#synOnlyTimes')||{}).value};
  let items=synSearch(lat,lon,radius,opts);
  const tried=[radius];
  while(!items.length&&radius<10){radius=radius<3?3:radius<5?5:10;tried.push(radius);
    items=synSearch(lat,lon,radius,opts)}
  synState={lat,lon,label,items,radius,opts,map:synState.map};
  renderSynResults(items,lat,lon,label,radius,tried);
  const status=document.getElementById('synLiveStatus');
  if(status)status.textContent='📍 '+label+' · טוען זמני תפילה חיים מכיפה ומעמוד ענן…';
  try{
    const live=await fetchLiveTimes(lat,lon);
    let merged=mergeLiveTimes(items.slice(),live,lat,lon);
    if(opts.onlyTimes)merged=merged.filter(s=>(s.times&&(s.times.shacharit||s.times.mincha||s.times.maariv||s.times.shabbatShacharit||s.times.raw))||(s.liveTimes&&s.liveTimes.length));
    if(opts.sort==='minyan')merged.sort((a,b)=>((a.next?a.next.at:Infinity)-(b.next?b.next.at:Infinity))||a.dist-b.dist);
    else merged.sort((a,b)=>a.dist-b.dist);
    synState.items=merged;
    renderSynResults(merged,lat,lon,label,radius,tried);
    const st=document.getElementById('synLiveStatus');
    const withLive=merged.filter(s=>s.liveTimes&&s.liveTimes.length).length;
    if(st)st.textContent=withLive?('📍 '+label+' · ✓ נטענו זמנים חיים ל־'+withLive+' בתי כנסת (כיפה / עמוד ענן, נשמר במכשיר ל־12 שעות)')
      :'📍 '+label+' · לא נמצאו זמנים חיים כאן כרגע'+((live.kipaError||live.amudError)?' (מקור הזמנים לא ענה או שינה מבנה — ננסה שוב בעוד כרבע שעה)':'')+' — מוצגים זמני המאגר וההזנה הידנית.';
  }catch(e){
    const st=document.getElementById('synLiveStatus');
    if(st)st.textContent='📍 '+label+' · טעינת זמנים חיים נכשלה (אין חיבור?) — מוצג המאגר שבמכשיר.';
  }
};
function renderSynResults(items,lat,lon,label,radius,tried){
  const out=$('#synOut');if(!out)return;
  const map=synMapHTML(lat,lon);
  if(!items.length){
    out.innerHTML=map+'<div class="notice"><b>לא נמצאו בתי כנסת במאגר ברדיוס עד '+radius+' ק״מ מ'+esc(label)+'.</b><br>'+
      'נסה חיפוש שם אחר, או פתח חיפוש במפות: <a target="_blank" rel="noopener" style="color:var(--gold2)" href="https://www.google.com/maps/search/'+
      encodeURIComponent('בית כנסת')+'/@'+lat+','+lon+',15z">בתי כנסת באזור ב־Google Maps</a></div>';
    return;
  }
  out.innerHTML='<p class="muted" id="synLiveStatus"></p><p class="muted">נמצאו '+items.length+' בתי כנסת עד '+radius+' ק״מ מ'+esc(label)+
    (tried.length>1?' (הרדיוס הורחב אוטומטית)':'')+' · מוצגים הקרובים ביותר</p>'+map+
   '<div class="list">'+items.slice(0,40).map(synCard).join('')+'</div>'+
   '<p class="muted small" style="margin-top:12px">'+esc(synEstimate())+'</p>';
}
function synCard(s){
  const denom=NUSACH_HE[s.denom]!==undefined?NUSACH_HE[s.denom]:s.denom;
  const next=s.next;
  const t=s.times||{};
  const timeChips=[['שחרית בחול',t.shacharit],['מנחה בחול',t.mincha],['ערבית בחול',t.maariv],
    ['שחרית בשבת',t.shabbatShacharit],['מנחה בשבת',t.shabbatMincha]]
    .filter(x=>x[1]).map(x=>`<span class="syn-time"><small>${x[0]}</small><b>${esc(x[1])}</b></span>`).join('');
  const liveChips=(s.liveTimes||[]).map(x=>`<span class="syn-time"><small>${esc(x.label)}${x.note?' · '+esc(x.note):''}</small><b>${esc(x.time)}</b></span>`).join('');
  const liveLine=liveChips?`<div class="syn-times">${liveChips}</div>
     <p class="muted small" style="margin:4px 0 0">זמנים חיים: ${esc(s.liveSrc||'')}${s.liveUpdated?' · עודכן '+esc(s.liveUpdated):''} · <a target="_blank" rel="noopener" style="color:var(--gold2)" href="${esc(s.liveUrl||'#')}">מקור</a> · כדאי לוודא מול בית הכנסת</p>`:'';
  const timesLine=timeChips?`<div class="syn-times">${timeChips}</div>`+(t.raw?`<p class="muted small" style="margin:6px 0 0">${esc(t.raw)}</p>`:'')
    :(t.raw?`<p style="margin:8px 0 0">${esc(t.raw)}</p>`:'');
  return `<div class="card" id="syn-${esc(s.id)}">
   <div style="display:flex;justify-content:space-between;gap:10px;align-items:baseline">
    <h3 style="margin:0">${esc(s.name)}</h3>
    <span class="syn-dist">${s.dist<1?Math.round(s.dist*1000)+' מ׳':s.dist.toFixed(1)+' ק״מ'} · ~${walkMin(s.dist)} דק׳ הליכה</span></div>
   <p class="muted" style="margin:4px 0 0">${[s.addr,s.city,denom?'נוסח '+denom:''].filter(Boolean).map(esc).join(' · ')||'כתובת לא מופיעה במאגר'}</p>
   ${next?`<div class="syn-next">🕐 המניין הבא: <b>${esc(next.prayer)} ${esc(next.time)}</b> · בעוד ${Math.max(0,Math.round((next.at-Date.now())/60000))} דק׳</div>`:''}
   ${liveLine}
   ${timesLine?`${timesLine}
     <p class="muted small" style="margin:4px 0 0">מקור הזמנים: ${esc(s.src||'מאגר פתוח')} · כדאי לוודא מול בית הכנסת</p>`
     :(liveLine?'':'<p class="muted small" style="margin:8px 0 0">זמני מניינים אינם במאגר — לחץ ״חפש זמנים״ לטעינה חיה מכיפה, או הזן ידנית.</p>')}
   ${s.note?`<p class="small" style="margin:6px 0 0">${esc(s.note)}</p>`:''}
   <div class="toolbar">
    <a class="btn small primary" target="_blank" rel="noopener" href="https://waze.com/ul?ll=${s.lat},${s.lon}&navigate=yes">Waze</a>
    <a class="btn small" href="moovit://directions?dest_lat=${s.lat}&dest_lon=${s.lon}&dest_name=${encodeURIComponent(s.name)}">Moovit</a>
    <a class="btn small" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=${s.lat},${s.lon}">מפות</a>
    ${s.phone?`<a class="btn small" href="tel:${esc(s.phone)}">חיוג</a>`:''}
    <button class="btn small" onclick="fetchKipaFor('${esc(s.id)}')">חפש זמנים</button>
    <button class="btn small" onclick="toggleSynEdit('${esc(s.id)}')">הזן זמנים</button>
    <button class="btn small" onclick="shareSyn('${esc(s.id)}')">שיתוף</button>
   </div>
   <div id="synedit-${esc(s.id)}"></div></div>`;
}
window.toggleSynEdit=id=>{
  const el=document.getElementById('synedit-'+id);if(!el)return;
  if(el.innerHTML){el.innerHTML='';return}
  const s=synMerged(SYN_DB.find(x=>x.id===id)||{id,times:{}});
  const t=s.userTimes||{};
  const field=(k,label)=>`<div class="field"><label>${label}</label>
    <input class="input" type="time" id="synt-${id}-${k}" value="${esc(t[k]||'')}"></div>`;
  el.innerHTML=`<div class="syn-edit"><b>זמני מניינים — נשמרים במכשיר</b>
   <div class="form-grid">
    ${field('shacharit','שחרית בחול')}${field('mincha','מנחה בחול')}${field('maariv','ערבית בחול')}
    ${field('shabbatShacharit','שחרית בשבת')}${field('shabbatMincha','מנחה בשבת')}
    <div class="field"><label>נוסח</label><input class="input" id="synt-${id}-nusach" value="${esc(s.denom||'')}" placeholder="אשכנז / ספרד / עדות המזרח…"></div>
   </div>
   <div class="field"><label>הערה</label><input class="input" id="synt-${id}-note" value="${esc(s.note||'')}" placeholder="למשל: מנחה גדולה ב־13:30"></div>
   <div class="toolbar"><button class="btn primary" onclick="saveSynEdit('${id}')">שמור זמנים</button>
   <button class="btn" onclick="toggleSynEdit('${id}')">ביטול</button></div></div>`;
};
window.saveSynEdit=id=>{
  const get=k=>{const e=document.getElementById('synt-'+id+'-'+k);return e?e.value.trim():''};
  const times={};['shacharit','mincha','maariv','shabbatShacharit','shabbatMincha']
    .forEach(k=>{if(get(k))times[k]=get(k)});
  const all=synUserData();
  all[id]={times,nusach:get('nusach'),note:get('note'),updatedAt:new Date().toISOString()};
  store.set('synUser',all);toast('הזמנים נשמרו במכשיר');
  if(synState.lat!=null)findSynagoguesAt(synState.lat,synState.lon,synState.label);
};
window.shareSyn=id=>{
  const s=synState.items.find(x=>x.id===id)||synMerged(SYN_DB.find(x=>x.id===id)||{});
  const lines=[s.name,[s.addr,s.city].filter(Boolean).join(', '),
    s.next?'המניין הבא: '+s.next.prayer+' '+s.next.time:'',
    s.times&&s.times.raw?s.times.raw:'',
    'ניווט: https://www.google.com/maps/dir/?api=1&destination='+s.lat+','+s.lon].filter(Boolean);
  shareText(s.name,lines.join('\n'));
};
window.exportSynTimes=()=>{
  const data={app:'otzrot-syn-times',version:1,exportedAt:new Date().toISOString(),times:synUserData()};
  download('otzrot-minyan-times.json',JSON.stringify(data,null,2));
  toast('קובץ הזמנים הורד — אפשר לשתף עם הקהילה');
};
window.importSynTimes=input=>{
  const f=input.files[0];if(!f)return;
  f.text().then(t=>{try{const d=JSON.parse(t);
    if(d.app!=='otzrot-syn-times')throw new Error('bad file');
    const all=Object.assign({},synUserData(),d.times||{});
    store.set('synUser',all);toast('הזמנים יובאו');if(synState.lat!=null)findSynagoguesAt(synState.lat,synState.lon,synState.label);
  }catch(e){toast('קובץ זמנים לא תקין')}});
};

/* Calendar */
async function viewCalendar(){
  const now=new Date();let y=now.getFullYear(),m=now.getMonth();
  const q=new URLSearchParams(location.hash.split('?')[1]||'');if(q.get('y')){y=+q.get('y');m=+q.get('m')}
  const first=new Date(y,m,1),days=new Date(y,m+1,0).getDate(),startDow=first.getDay();
  app.innerHTML=`<h1 class="section-title" style="margin-top:4px">לוח עברי</h1>
  <div class="toolbar"><a class="btn small" href="#/calendar?y=${m?y:y-1}&m=${m?m-1:11}">חודש קודם</a>
   <b>${first.toLocaleDateString('he-IL',{month:'long',year:'numeric'})}</b>
   <a class="btn small" href="#/calendar?y=${m===11?y+1:y}&m=${m===11?0:m+1}">חודש הבא</a></div>
  <div class="cal-grid">${['א','ב','ג','ד','ה','ו','ש'].map(d=>`<div class="center muted"><b>${d}</b></div>`).join('')}
   ${'<div></div>'.repeat(startDow)}
   ${Array.from({length:days},(_,i)=>{const d=new Date(y,m,i+1);
     return `<div class="cal-cell ${d.toDateString()===now.toDateString()?'today':''}" id="cal-${i+1}">
     <span class="gd">${i+1}</span><br><span class="hd">${esc(hebrewDate(d,{noYear:true}))}</span></div>`}).join('')}
  </div><p class="muted small">חגים ומועדים נטענים מ־Hebcal ונשמרים במכשיר.</p>`;
  try{const key=`hebcal:${y}-${m+1}`;let d=store.get(key,null);
    if(!d){const r=await fetch(`https://www.hebcal.com/hebcal?v=1&cfg=json&maj=on&min=on&mod=on&nx=on&year=${y}&month=${m+1}&ss=on&mf=on&i=on&lg=he`);
      if(r.ok){d=await r.json();cacheSet(key,d)}}
    (d&&d.items||[]).forEach(it=>{const day=+String(it.date).slice(8,10);const cell=document.getElementById('cal-'+day);
      if(cell&&it.title)cell.innerHTML+=`<span class="ev">${esc(it.title)}</span>`});
  }catch(e){}
}

/* Search / bookmarks */
function viewSearch(){
  app.innerHTML=`<h1 class="section-title" style="margin-top:4px">חיפוש בספרייה</h1>
  <div class="toolbar"><input class="input" id="q" style="flex:1" placeholder="למשל: שמע ישראל, חסד, שבת…" onkeydown="if(event.key==='Enter')doSearch()">
  <button class="btn primary" onclick="doSearch()">חפש</button></div><div id="searchOut"></div>`;
  setTimeout(()=>{const q=$('#q');q&&q.focus()},50);
}
window.doSearch=async()=>{const q=$('#q').value.trim();if(!q)return;
  const out=$('#searchOut');out.innerHTML='<div class="spin"></div>';
  // local first
  const local=Object.values(DATA.bundled).filter(b=>cleanText(b.segments.join(' ')).includes(cleanText(q)));
  let html=local.length?`<h2 class="section-title">במכשיר</h2><div class="list">${local.map(b=>`<button class="row" data-ref="${esc(b.ref)}" onclick="openRef(this.dataset.ref)"><span class="grow"><b>${esc(heRefDisplay(b))}</b></span><span class="chev">‹</span></button>`).join('')}</div>`:'';
  try{const r=await fetch(SEF+'/search-wrapper',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({query:q,type:'text',field:'naive_lemmatizer',source_proj:true,size:20})});
    const d=await r.json();const hits=(d.hits&&d.hits.hits)||[];
    html+=`<h2 class="section-title">תוצאות מספריא</h2>`+(hits.length?`<div class="list">${hits.map(h=>{const s=h._source||{};
      return `<button class="row" data-ref="${esc(s.ref||'')}" onclick="openRef(this.dataset.ref)"><span class="grow"><b>${esc(heRefDisplay(s))}</b><small>${esc((s.categories||[]).join(' · '))}</small></span><span class="chev">‹</span></button>`}).join('')}</div>`
      :'<div class="notice">לא נמצאו תוצאות.</div>');
  }catch(e){html+='<div class="notice">חיפוש מקוון לא זמין כרגע. תוצאות מהמכשיר מוצגות למעלה אם נמצאו.</div>'}
  out.innerHTML=html};
function viewBookmarks(){
  const bm=store.get('bookmarks',[]),recent=store.get('recent',[]);
  app.innerHTML=`<h1 class="section-title" style="margin-top:4px">מועדפים</h1>
  ${bm.length?`<div class="list">${bm.map(b=>`<a class="row" href="#/reader/${encodeURIComponent(b.ref)}"><span class="grow"><b>${esc(heRefDisplay(b))}</b></span><span class="chev">‹</span></a>`).join('')}</div>`:'<div class="notice">אין מועדפים עדיין. בכל מסך קריאה אפשר לסמן מועדף בכוכב.</div>'}
  <h2 class="section-title">קריאה אחרונה</h2>
  ${recent.length?`<div class="list">${recent.map(r=>`<a class="row" href="#/reader/${encodeURIComponent(r.ref)}"><span class="grow"><b>${esc(heRefDisplay(r))}</b></span><span class="chev">‹</span></a>`).join('')}</div>`:'<p class="muted">אין קריאה אחרונה.</p>'}`;
}

/* Extras */
function bearingToJerusalem(lat,lon){const la1=rad(lat),la2=rad(31.7767),dl=rad(35.2345-lon);
  const y=Math.sin(dl)*Math.cos(la2),x=Math.cos(la1)*Math.sin(la2)-Math.sin(la1)*Math.cos(la2)*Math.cos(dl);
  return (deg(Math.atan2(y,x))+360)%360}
function viewExtras(){
  const now=new Date(),dy=dafYomi(now);
  const hDay=parseInt(new Intl.DateTimeFormat('en-u-ca-hebrew',{day:'numeric'}).format(now))||1;
  const psalmDay=Math.min(150,hDay*5);
  const streak=store.get('learnStreak',{last:'',count:0});
  app.innerHTML=`<h1 class="section-title" style="margin-top:4px">כלים נוספים</h1>
  <div class="grid">
   <div class="card"><h3>מצפן כיוון ירושלים</h3><p id="compassTxt">מהמיקום הנוכחי (${S.lat}, ${S.lon}) הכיוון לירושלים: <b>${Math.round(bearingToJerusalem(S.lat,S.lon))}°</b> מצפון.</p>
    <div class="center" style="font-size:64px;line-height:1.2"><span id="needle" style="display:inline-block;transform:rotate(${bearingToJerusalem(S.lat,S.lon)}deg);color:var(--gold)">➤</span></div>
    <div class="toolbar"><button class="btn small" onclick="gpsLocation(true)">עדכן מיקום GPS</button>
    <button class="btn small" onclick="liveCompass()">מצפן חי</button></div></div>
   <div class="card"><h3>תהילים לפי יום בחודש</h3><p>היום ${gematria(hDay)} בחודש העברי — פרקי היום עד תהלים ${gematria(psalmDay)}.</p>
    <div class="toolbar"><a class="btn small primary" href="#/reader/${encodeURIComponent('Psalms '+psalmDay)}">פתח תהלים ${gematria(psalmDay)}</a>
    <button class="btn small" onclick="openBundled('psalm23')">תהלים כ״ג</button></div></div>
   <div class="card"><h3>לימוד יומי ורצף</h3><p>דף יומי: <b>${dy?esc(dy.he)+' '+gematria(dy.daf):'—'}</b><br>רצף לימוד: <b>${streak.count||0} ימים</b></p>
    <div class="toolbar"><a class="btn small primary" href="#/reader/${encodeURIComponent(dy?dy.ref:'Berakhot 2a')}?daf=1">לדף היומי</a>
    <button class="btn small" onclick="markLearned()">סיימתי היום</button></div></div>
   <div class="card"><h3>תזכורת הדלקת נרות</h3><p>תזכורת מקומית בדפדפן/אפליקציה ביום שישי לפני הדלקת נרות, לפי המיקום והמנהג שנבחרו.</p>
    <div class="toolbar"><button class="btn small" onclick="candleReminder()">הפעל תזכורת</button></div>
    <p class="muted small" id="candleTxt"></p></div>
  </div>
  <h2 class="section-title">מחשבון תאריך עברי ויארצייט</h2>
  <div class="card"><div class="form-grid">
    <div class="field"><label>תאריך לועזי</label><input class="input" type="date" id="convDate" value="${now.toISOString().slice(0,10)}"></div>
  </div><div class="toolbar"><button class="btn primary" onclick="convertDate()">המר לתאריך עברי</button></div>
  <p id="convOut" style="font-size:18px"></p>
  <p class="muted small">ליארצייט: המר את תאריך הפטירה הלועזי לתאריך עברי, והיארצייט חל באותו תאריך עברי בכל שנה. במקרים של אדר/חודש חסר יש לבדוק לפי המנהג.</p></div>`;
}
let compassHandler=null;
window.liveCompass=()=>{if(compassHandler){removeEventListener('deviceorientation',compassHandler);
    removeEventListener('deviceorientationabsolute',compassHandler)}
  const handler=e=>{compassHandler=handler;const heading=e.webkitCompassHeading??(e.alpha!=null?360-e.alpha:null);
    if(heading==null)return;const rel=bearingToJerusalem(S.lat,S.lon)-heading;
    const n=$('#needle');if(n)n.style.transform=`rotate(${rel}deg)`;
    const t=$('#compassTxt');if(t)t.innerHTML='סובב את הטלפון עד שהחץ מצביע ישר למעלה — זה כיוון ירושלים.'};
  if(window.DeviceOrientationEvent&&typeof DeviceOrientationEvent.requestPermission==='function')
    DeviceOrientationEvent.requestPermission().then(r=>{if(r==='granted')addEventListener('deviceorientation',handler);else toast('לא אושר מצפן')});
  else if(window.DeviceOrientationEvent){addEventListener('deviceorientationabsolute',handler);addEventListener('deviceorientation',handler);toast('מצפן חי הופעל')}
  else toast('המכשיר לא תומך במצפן')};
window.markLearned=()=>{const today=new Date().toDateString();let st=store.get('learnStreak',{last:'',count:0});
  if(st.last===today){toast('כבר סומן היום');return}
  const y=new Date(Date.now()-864e5).toDateString();
  st={last:today,count:st.last===y?(st.count||0)+1:1};store.set('learnStreak',st);toast('כל הכבוד! רצף של '+st.count+' ימים');route()};
window.candleReminder=async()=>{if(!('Notification' in window)){toast('הדפדפן לא תומך בהתראות');return}
  const perm=await Notification.requestPermission();
  if(perm!=='granted'){toast('לא אושרו התראות');return}
  const now=new Date();let fri=new Date(now);fri.setDate(now.getDate()+((5-now.getDay()+7)%7));
  let z=computeZmanim(fri,S.lat,S.lon,S.tz,S);let candle=z.find(x=>x.name==='הדלקת נרות');
  if(candle.time.getTime()-30*60000<=now.getTime()){fri.setDate(fri.getDate()+7);
    z=computeZmanim(fri,S.lat,S.lon,S.tz,S);candle=z.find(x=>x.name==='הדלקת נרות')}
  const at=new Date(candle.time.getTime()-30*60000);
  const txt='הדלקת נרות ביום שישי '+fmtTime(candle.time)+' · תזכורת תישלח כחצי שעה לפני, כל עוד האפליקציה פתוחה/ברקע.';
  const el=$('#candleTxt');if(el)el.textContent=txt;
  if(at>now)setTimeout(()=>new Notification('הדלקת נרות',{body:'בעוד כחצי שעה הדלקת נרות '+fmtTime(candle.time)}),Math.min(at-now,2147483647));
  toast('התזכורת הופעלה')};
window.convertDate=()=>{const v=$('#convDate').value;if(!v)return;const d=new Date(v+'T12:00:00');
  $('#convOut').innerHTML='<b>'+esc(hebrewDate(d))+'</b> · '+d.toLocaleDateString('he-IL',{weekday:'long'})};

/* Settings / import-export */
function viewSettings(){
  app.innerHTML=`<h1 class="section-title" style="margin-top:4px">הגדרות</h1>
  <div class="card"><div class="form-grid">
   <div class="field"><label>ערכת נושא</label><select class="input" onchange="setTheme(this.value)">
     ${[['dark','כהה'],['light','בהיר'],['sepia','קלף']].map(([v,t])=>`<option value="${v}" ${S.theme===v?'selected':''}>${t}</option>`).join('')}</select></div>
   <div class="field"><label>גודל אות קריאה</label><select class="input" onchange="S.font=+this.value;saveS();document.documentElement.style.setProperty('--read-size',S.font+'px')">
     ${[17,19,21,24,28].map(n=>`<option ${S.font===n?'selected':''}>${n}</option>`).join('')}</select></div>
   <div class="field"><label>נוסח סידור</label><select class="input" onchange="S.nusach=this.value;saveS()">
     ${NUSACHIM.map(([t,he])=>`<option value="${t}" ${S.nusach===t?'selected':''}>${he}</option>`).join('')}</select></div>
   <div class="field"><label>תפילת הסגולה לפני כל תפילה</label><select class="input" onchange="S.segula=this.value==='1';saveS();toast(S.segula?'תפילת הסגולה תופיע לפני כל תפילה':'תפילת הסגולה כובתה')">
     <option value="1" ${S.segula!==false?'selected':''}>מופעלת</option><option value="0" ${S.segula===false?'selected':''}>כבויה</option></select></div>
   <div class="field"><label>עיר לזמנים</label><select class="input" onchange="setCity(+this.value)">
     ${DATA.cities.map((c,i)=>`<option value="${i}" ${S.city===i?'selected':''}>${c[0]}</option>`).join('')}</select></div>
  </div></div>
  <h2 class="section-title">תפילה אישית ופסוקי שם</h2>
  <div class="card">
   <p class="muted" style="margin-top:0">נשמר רק במכשיר שלך. אינו פסק הלכה — למקום הבקשה בתפילה שאל את רבך; כאן אפשר לבחור מיקום.</p>
   <div class="field"><label>שמות חולים לרפואה (שם בכל שורה, למשל: פלוני בן פלונית)</label>
    <textarea class="input" rows="3" placeholder="שם החולה בן/בת שם האם" onchange="S.sickNames=this.value;saveS();toast('שמות החולים נשמרו')">${esc(S.sickNames||'')}</textarea></div>
   <div class="field"><label>תפילה אישית</label>
    <textarea class="input" rows="3" placeholder="בקשה אישית בניסוח שלך" onchange="S.personalText=this.value;saveS();toast('התפילה האישית נשמרה')">${esc(S.personalText||'')}</textarea></div>
   <div class="form-grid">
    <div class="field"><label>מיקום בתפילה</label><select class="input" onchange="S.personalPlace=this.value;saveS()">
      ${[['refaenu','ברכת רפאנו'],['shomea','ברכת שומע תפילה'],['end','סוף שמונה עשרה (אלוקי נצור)']].map(([v,t])=>`<option value="${v}" ${S.personalPlace===v?'selected':''}>${t}</option>`).join('')}</select></div>
    <div class="field"><label>שם לפסוקים בסוף שמונה עשרה</label>
     <input class="input" value="${esc(S.nameVersesName||'')}" placeholder="למשל: חיים הלל" onchange="S.nameVersesName=this.value;saveS();toast('השם לפסוקים נשמר')"></div>
    <div class="field"><label>פסוקי שם בסוף שמונה עשרה</label><select class="input" onchange="S.nameVerses=this.value==='1';saveS()">
      <option value="1" ${S.nameVerses!==false?'selected':''}>מופעלים</option><option value="0" ${S.nameVerses===false?'selected':''}>כבויים</option></select></div>
    <div class="field"><label>מקור פסוקי השם</label><select class="input" onchange="S.nameVersesSource=this.value;saveS();toast('מקור פסוקי השם נשמר')">
      ${[['tanakh','פסוק תנ״ך שמתחיל ומסתיים באותיות השם'],['119','תהלים קי״ט לפי אותיות השם'],['custom','פסוקים אישיים שאני מזין']].map(([v,t])=>`<option value="${v}" ${(S.nameVersesSource||'tanakh')===v?'selected':''}>${t}</option>`).join('')}</select></div>
   </div>
   <p class="muted">המנהג: לפני יהיו לרצון אומרים פסוק שמתחיל באות הראשונה של השם ומסתיים באות האחרונה, או פסוקי תהלים קי״ט לפי אותיות השם. אם אין בתנ״ך פסוק לצירוף האותיות, יוצגו פסוקי קי״ט.</p>
   <div class="field"><label>פסוקים אישיים (פסוק בכל שורה, כשנבחר מקור אישי)</label>
    <textarea class="input" rows="3" placeholder="הדבק כאן את הפסוקים שלך" onchange="S.nameVersesCustom=this.value;saveS();toast('הפסוקים האישיים נשמרו')">${esc(S.nameVersesCustom||'')}</textarea></div>
   <div class="form-grid">
    <div class="field"><label>הערות הלכתיות בסידור</label><select class="input" onchange="S.notesMode=this.value;S.showNotes=this.value!=='hidden';saveS()">
      <option value="short" ${(S.notesMode||'short')==='short'&&S.showNotes!==false?'selected':''}>כתום קטן ומיושר, ארוכות מקופלות</option>
      <option value="full" ${S.notesMode==='full'&&S.showNotes!==false?'selected':''}>מוצגות במלואן בכתום קטן</option>
      <option value="hidden" ${S.showNotes===false?'selected':''}>מוסתרות</option></select></div>
   </div>
  </div>
  <h2 class="section-title">גיבוי וייבוא</h2>
  <div class="card"><p class="muted" style="margin-top:0">לפני עדכון גרסה מומלץ לייצא גיבוי. הגיבוי כולל הגדרות, סימניות, קריאה אחרונה, רצף לימוד וטקסטים שנשמרו במכשיר.</p>
   <div class="toolbar"><button class="btn primary" onclick="exportData()">ייצוא גיבוי JSON</button>
   <label class="btn">ייבוא גיבוי<input type="file" accept=".json,application/json" hidden onchange="importData(this)"></label>
   <label class="btn">ייבוא טקסט אישי (.txt)<input type="file" accept=".txt,text/plain" hidden onchange="importText(this)"></label></div>
   <div id="myTexts"></div></div>
  <h2 class="section-title">מקורות ורישיונות</h2>
  <div class="notice">טקסטים נטענים מ־<a target="_blank" rel="noopener" href="https://www.sefaria.org" style="color:var(--gold2)">Sefaria</a> עם ציון מהדורה ורישיון בכל מסך, ונשמרים במכשיר לקריאה לא מקוונת. זמנים מחושבים מקומית. בתי כנסת: OpenStreetMap (© OpenStreetMap contributors, ODbL), מאגר GIS פתוח של עיריית תל אביב־יפו, וזמני תפילה מדפים ציבוריים של כיפה, אתרי בתי כנסת וקהילות, עם מקור ותאריך בכל כרטיס. חגים מ־Hebcal.
  מהדורות מוגנות בזכויות אינן מועתקות לאפליקציה.</div>
  <div class="toolbar"><a class="btn" href="#/about">אודות ועדכונים</a>
  <button class="btn" onclick="clearCache()">ניקוי מטמון טקסטים</button></div>`;
  renderMyTexts();
}
window.setTheme=t=>{S.theme=t;saveS();document.body.dataset.theme=t};
window.setCity=i=>{S.city=i;S.lat=DATA.cities[i][1];S.lon=DATA.cities[i][2];S.tz=DATA.cities[i][3];if(DATA.cities[i][4])S.candleMin=DATA.cities[i][4];saveS();toast('העיר עודכנה')};
function renderMyTexts(){const el=$('#myTexts');if(!el)return;const mine=store.get('myTexts',[]);
  el.innerHTML=mine.length?`<div class="list">${mine.map((t,i)=>`<button class="row" onclick="openMyText(${i})"><span class="grow"><b>${esc(t.title)}</b><small>טקסט אישי במכשיר</small></span><span class="chev">‹</span></button>`).join('')}</div>`:''}
window.openMyText=i=>{const t=store.get('myTexts',[])[i];if(!t)return;beginInPlaceScreen('reader');
  const rt={ref:'my:'+i,heRef:t.title,version:'טקסט אישי',license:'',segments:t.text.split(/\n{2,}/),source:'המכשיר שלי'};
  lastReader={t:rt,opts:{}};app.innerHTML=readerHTML(rt);window.scrollTo(0,0)};
window.importText=input=>{const f=input.files[0];if(!f)return;
  if(f.size>2*1024*1024){toast('הקובץ גדול מדי (עד 2MB)');return}
  f.text().then(text=>{
  const mine=store.get('myTexts',[]);mine.unshift({title:f.name.replace(/\.txt$/i,''),text});
  if(!store.set('myTexts',mine)){toast('אין מקום במכשיר — נקה מטמון טקסטים ונסה שוב');return}
  toast('הטקסט יובא');renderMyTexts()})};
window.exportData=()=>{const data={app:'otzrot-hakodesh',version:APP_VERSION,exportedAt:new Date().toISOString(),data:{}};
  for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);
    if(k&&k.startsWith('otzrot.')){try{data.data[k]=JSON.parse(localStorage.getItem(k))}catch(e){data.data[k]=localStorage.getItem(k)}}}
  download('otzrot-backup.json',JSON.stringify(data,null,2));toast('הגיבוי הורד')};
window.importData=input=>{const f=input.files[0];if(!f)return;f.text().then(t=>{try{const d=JSON.parse(t);
  if(d.app!=='otzrot-hakodesh')throw new Error('not otzrot backup');
  Object.entries(d.data||{}).filter(([k])=>k.startsWith('otzrot.'))
    .forEach(([k,v])=>localStorage.setItem(k,JSON.stringify(v)));
  toast('הגיבוי יובא — מרענן');setTimeout(()=>location.reload(),700)}catch(e){toast('קובץ גיבוי לא תקין')}})};
window.clearCache=async()=>{if(window.caches){await caches.delete('otzrot-texts-v1')}
  Object.keys(localStorage).filter(k=>k.startsWith('otzrot.text:')||k.startsWith('otzrot.index:')).forEach(k=>localStorage.removeItem(k));
  toast('מטמון הטקסטים נוקה')};

/* About / update / share */
const APP_VERSION={name:'1.14.0',code:32};
const DEFAULT_VERSION_URL='https://raw.githubusercontent.com/hillelitzkovitz-source/Hillel-Apps/main/jewish/version.json';
let pendingUpdate=null;
/* אבחון בדיקת עדכון: נשמר במכשיר ומוצג במסך האודות. */
const UPDATE_RECHECK_MS=60*60*1000; /* בדיקה חוזרת בחזרה לאפליקציה אחרי שעה */
let updateCheckInFlight=false,updateRetryTimer=null,updateRetryPending=false;
const appLaunchAt=Date.now();
function readUpdateDiag(){return store.get('updateDiag',null)}
function recordUpdateDiag(result,remoteVersionCode,error){
  const diag={at:Date.now(),result:result,
    remoteVersionCode:(remoteVersionCode==null||isNaN(remoteVersionCode)?null:Number(remoteVersionCode)),
    error:error||''};
  store.set('updateDiag',diag);refreshUpdateDiagLine();return diag}
function updateDiagText(){const d=readUpdateDiag();
  if(!d||!d.at)return 'בדיקת עדכון אחרונה: טרם בוצעה';
  const when=new Date(d.at).toLocaleString('he-IL',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});
  const res=d.result==='newer'?('יש גרסה חדשה'+(d.remoteVersionCode!=null?' (קוד '+d.remoteVersionCode+')':''))
    :d.result==='error'?('שגיאה'+(d.error?': '+d.error:''))
    :d.result==='auto-off'?'הבדיקה האוטומטית כבויה':'הגרסה עדכנית';
  return 'בדיקת עדכון אחרונה: '+when+' · '+res}
function refreshUpdateDiagLine(){const el=$('#updateDiag');if(el)el.textContent=updateDiagText()}
function shouldRecheckUpdate(now){const d=readUpdateDiag();
  if(!d||!d.at||d.result==='auto-off')return true;
  return ((now||Date.now())-d.at>UPDATE_RECHECK_MS)}
function clearUpdateRetry(){updateRetryPending=false;
  if(updateRetryTimer){clearTimeout(updateRetryTimer);updateRetryTimer=null}}
function scheduleUpdateRetry(){clearUpdateRetry();updateRetryPending=true;
  updateRetryTimer=setTimeout(()=>{updateRetryTimer=null;
    if(updateRetryPending){updateRetryPending=false;
      const upd=store.get('update',{url:'',auto:true});
      if(upd.auto!==false)checkUpdate(false,{isRetry:true})}},18000)}
async function fetchVersionJson(){
  const sep=DEFAULT_VERSION_URL.includes('?')?'&':'?';
  const c=new AbortController();const t=setTimeout(()=>c.abort(),10000);
  try{
    const r=await fetch(DEFAULT_VERSION_URL+sep+'t='+Date.now(),{cache:'no-store',signal:c.signal});
    if(!r.ok)throw new Error('HTTP '+r.status);
    return await r.json();
  }finally{clearTimeout(t)}}
function viewAbout(){
  const upd=store.get('update',{url:'',auto:true});
  const url=upd.url||DEFAULT_VERSION_URL;
  app.innerHTML=`<h1 class="section-title" style="margin-top:4px">אודות ועדכונים</h1>
  <div class="hero"><div class="kicker">הבית היהודי</div><h1 style="font-size:32px">גרסה ${APP_VERSION.name}</h1>
   <p>קוד גרסה ${APP_VERSION.code}</p>
   <div class="toolbar"><button class="btn primary" onclick="shareApp()">שתף את האפליקציה</button>
   <button class="btn" onclick="exportData()">גיבוי לפני עדכון</button></div></div>
  <h2 class="section-title">עדכונים</h2>
  <div class="card">
   
   <div class="toolbar"><button class="btn primary" onclick="checkUpdate(true)">בדוק עדכון</button>
   <button class="btn" onclick="exportData()">גיבוי לפני עדכון</button></div>
   <div id="updOut"></div>
   <p class="muted small" id="updateDiag">${esc(updateDiagText())}</p>
   <label style="display:flex;gap:9px;align-items:center;margin:10px 0"><input type="checkbox" id="updAuto" ${upd.auto!==false?'checked':''} onchange="saveUpdateSettings()"> בדוק עדכון אוטומטית בהפעלה והצג חלון עדכון</label>
  </div>
  `;
}
window.saveUpdateSettings=()=>{store.set('update',{url:DEFAULT_VERSION_URL,auto:$('#updAuto').checked});toast('הגדרת העדכון נשמרה')};
window.resetUpdateUrl=()=>{store.set('update',{url:DEFAULT_VERSION_URL,auto:true});viewAbout()};
function isNewerVersion(v){
  if(v&&typeof v.versionCode==='number')return v.versionCode>APP_VERSION.code;
  return !!(v&&v.versionName&&v.versionName!==APP_VERSION.name);
}
/* Pure decision for the launch popup: 'popup' | 'popup-mandatory' | 'none'.
   Nothing is shown when up to date, when auto-check is off, or twice a launch. */
function updatePopupDecision(v,opts){
  opts=opts||{};
  if(opts.alreadyChecked)return 'none';
  if(opts.autoEnabled===false)return 'none';
  if(!isNewerVersion(v))return 'none';
  return v.mandatory?'popup-mandatory':'popup';
}
let updateDownloading=false;
function showUpdatePopup(v){
  pendingUpdate=v;
  dismissUpdatePopup(true);
  const overlay=document.createElement('div');
  overlay.id='updateModal';
  overlay.className='update-modal-overlay';
  overlay.dataset.mandatory=v.mandatory?'1':'0';
  overlay.setAttribute('role','dialog');
  overlay.setAttribute('aria-modal','true');
  overlay.setAttribute('aria-label','יש עדכון זמין');
  overlay.innerHTML=`<div class="update-modal-card">
    <div class="kicker" style="color:var(--gold2);font-weight:700;font-size:13px">הבית היהודי</div>
    <h2 style="font-family:var(--font-text);margin:6px 0 4px;font-size:26px">יש עדכון זמין</h2>
    <p style="margin:4px 0"><b>גרסה ${esc(v.versionName||'')}</b>${v.versionCode?' (קוד '+esc(v.versionCode)+')':''}${v.mandatory?' · <b>עדכון חובה</b>':''}</p>
    ${v.changelog?`<p class="muted" style="line-height:1.65">${esc(v.changelog)}</p>`:''}
    <p class="muted small">העדכון יורד, מאומת בחתימת SHA-256 ומותקן מעל הקיים — הנתונים נשמרים. אנדרואיד יבקש את אישורך להתקנה.</p>
    <div class="update-progress"></div>
    <div class="toolbar" style="margin-bottom:0">
      <button class="btn primary dl-update-btn" onclick="downloadUpdate()">עדכן עכשיו</button>
      ${v.mandatory?'':'<button class="btn dismiss-update-btn" onclick="dismissUpdatePopup()">אחר כך</button>'}
    </div></div>`;
  document.body.appendChild(overlay);
  const btn=overlay.querySelector('.dl-update-btn');if(btn&&btn.focus)btn.focus();
}
/* Returns true when the popup was closed. A mandatory update (or a download
   already running) cannot be dismissed. */
function dismissUpdatePopup(force){
  const modal=$('#updateModal');if(!modal)return false;
  if(!force&&(modal.dataset.mandatory==='1'||updateDownloading))return false;
  modal.remove();return true;
}
window.dismissUpdatePopup=dismissUpdatePopup;
window.checkUpdate=async(manual,opts)=>{
  opts=opts||{};
  const upd=store.get('update',{url:'',auto:true});
  const out=manual?$('#updOut'):null;
  if(!manual&&(updateCheckInFlight||updateDownloading))return;
  if(!manual)updateCheckInFlight=true;
  if(out)out.innerHTML='<div class="spin"></div><p class="muted">בודק גרסה חדשה…</p>';
  try{
    const v=await fetchVersionJson(); /* תמיד רק קובץ הגרסה של האפליקציה עצמה */
    clearUpdateRetry();
    recordUpdateDiag(isNewerVersion(v)?'newer':'up-to-date',v?v.versionCode:null,'');
    if(isNewerVersion(v)){
      pendingUpdate=v;
      if(out)out.innerHTML=`<div class="notice"><b>יש גרסה חדשה: ${esc(v.versionName||'')}</b> (קוד ${esc(v.versionCode)})${v.mandatory?' · עדכון חובה':''}
       <br>${esc(v.changelog||'')}
       <div class="toolbar"><button class="btn primary dl-update-btn" id="dlUpdateBtn" onclick="downloadUpdate()">הורד והתקן</button>
       <button class="btn" onclick="exportData()">גיבוי לפני עדכון</button></div>
       <div class="update-progress" id="updateProgress"></div>
       <span class="muted small">ההורדה תאומת בחתימת SHA-256, ואנדרואיד יבקש את אישורך להתקנה מעל הקיים. אל תמחק את האפליקציה קודם.</span></div>`;
      if(opts.forcePopup)showUpdatePopup(v);
      else if(!out&&updatePopupDecision(v,{autoEnabled:manual?true:upd.auto!==false})!=='none')showUpdatePopup(v);
    }else{
      pendingUpdate=null;
      if(out)out.innerHTML='<div class="notice">הגרסה שלך מעודכנת ('+APP_VERSION.name+') ✓</div>';
      if(manual)toast('הגרסה מעודכנת ✓');
    }
  }catch(e){
    recordUpdateDiag('error',null,e&&e.message?e.message:String(e));
    if(out)out.innerHTML='<div class="notice">בדיקת העדכון נכשלה ('+esc(e.message)+'). בדוק חיבור לאינטרנט ונסה שוב.</div>';
    if(manual)toast('בדיקת עדכון נכשלה');
    else if(!opts.isRetry)scheduleUpdateRetry(); /* ניסיון חוזר אחד אחרי ~18 שניות */
  }finally{if(!manual)updateCheckInFlight=false}
};
async function sha256Hex(bytes){
  const digest=await crypto.subtle.digest('SHA-256',bytes);
  return [...new Uint8Array(digest)].map(b=>b.toString(16).padStart(2,'0')).join('');
}
function b64ToBytes(b64){
  const clean=String(b64).replace(/\s+/g,'');
  const bin=atob(clean);const out=new Uint8Array(bin.length);
  for(let i=0;i<bin.length;i++)out[i]=bin.charCodeAt(i);
  return out;
}
function bytesToB64(bytes){
  let bin='';const CH=0x8000;
  for(let i=0;i<bytes.length;i+=CH)bin+=String.fromCharCode.apply(null,bytes.subarray(i,i+CH));
  return btoa(bin);
}
window.downloadUpdate=async()=>{
  if(updateDownloading)return;
  updateDownloading=true;
  $$('.dl-update-btn').forEach(b=>b.disabled=true);
  const dismissBtn=$('#updateModal .dismiss-update-btn');if(dismissBtn)dismissBtn.disabled=true;
  try{await downloadUpdateInner()}
  finally{updateDownloading=false;
    $$('.dl-update-btn').forEach(b=>b.disabled=false);
    const d=$('#updateModal .dismiss-update-btn');if(d)d.disabled=false;}
};
window.closeUpdateError=()=>{dismissUpdatePopup(true);
  const p=$('#updateProgress');if(p)p.innerHTML=''};
/* Normalize every manifest shape version.json has ever used. Root cause
   of the 27.12 bug: the manifest field was apkBase64 (and apkUrl pointed
   at the .b64 file) while the code only read apkBase64Url, fell through
   to window.open(apkUrl) and showed base64 text in the browser. Now:
   apkBase64Parts / apkBase64Url / apkBase64 / apkUrl(.b64 or .apk) /
   downloadUrl are all downloaded natively and installed; a payload URL
   is NEVER opened in a browser. */
const UPDATE_PREFIX='https://raw.githubusercontent.com/hillelitzkovitz-source/Hillel-Apps/main/jewish/';
function normalizeUpdate(v){
  v=v||{};
  let urls=[],base64=false;
  if(Array.isArray(v.apkBase64Parts)&&v.apkBase64Parts.length){urls=v.apkBase64Parts.slice();base64=true}
  else if(v.apkBase64Url){urls=[v.apkBase64Url];base64=true}
  else if(v.apkBase64){urls=[v.apkBase64];base64=true}
  else if(v.apkUrl||v.downloadUrl){const u=v.apkUrl||v.downloadUrl;urls=[u];
    base64=/\.b64(\?|$)/i.test(u)}
  urls=urls.filter(u=>typeof u==='string'&&u);
  if(urls.some(u=>!u.startsWith(UPDATE_PREFIX)))
    throw new Error('קישור העדכון אינו מהמקור הרשמי של האפליקציה');
  return{urls,base64};
}
async function downloadUpdateInner(){
  const v=pendingUpdate;
  if(!v){toast('קודם לחץ ״בדוק עדכון״');return}
  const prog=$('#updateModal .update-progress')||$('#updateProgress');
  const setProg=(pct,msg)=>{if(prog)prog.innerHTML='<p class="muted">'+esc(msg)+'</p><div style="height:8px;border-radius:99px;background:rgba(212,175,55,.18);overflow:hidden"><div style="height:100%;width:'+pct+'%;background:linear-gradient(90deg,#d4af37,#f0d98c);transition:width .2s"></div></div>'};
  try{
    if(window.AndroidBridge&&AndroidBridge.canInstallApks&&!AndroidBridge.canInstallApks()){
      setProg(0,'צריך לאשר פעם אחת התקנה מהבית היהודי. נפתח מסך ההגדרות — אשר שם וחזור לכאן ולחץ שוב ״הורד והתקן״.');
      AndroidBridge.openInstallSettings();
      return;
    }
    const norm=normalizeUpdate(v);
    if(!norm.urls.length)throw new Error('אין קישור הורדה בקובץ הגרסה');
    /* Streaming JS download for every payload shape: real byte progress,
       60s no-progress timeout per part + one retry, yields between
       chunks. A payload URL is never opened in a browser. */
    let clean=null,bytes=null;
    if(norm.base64){
      setProg(0,'מוריד עדכון… 0%');
      clean=await updDownloadB64(norm.urls,(pct,retry)=>
        setProg(pct,'מוריד עדכון… '+pct+'%'+(retry?' (מנסה שוב)':'')));
      setProg(0,'מאמת עדכון… 0%');
      await updVerifyB64(clean,v.sha256,pct=>setProg(pct,'מאמת עדכון… '+pct+'%'));
    }else{
      setProg(0,'מוריד עדכון… 0%');
      const chunks=[];let totalGot=0;
      for(let i=0;i<norm.urls.length;i++){
        const buf=await updFetchPartBytes(norm.urls[i],(got,total,retry)=>{
          const pct=total?Math.round((i+Math.min(1,got/total))/norm.urls.length*100)
                         :Math.round(i/norm.urls.length*100);
          setProg(pct,'מוריד עדכון… '+pct+'%'+(retry?' (מנסה שוב)':''))});
        chunks.push(buf);totalGot+=buf.length;
      }
      bytes=new Uint8Array(totalGot);let off=0;
      for(const c of chunks){bytes.set(c,off);off+=c.length}
      setProg(50,'מאמת עדכון… 50%');
      if(v.sha256){
        const hex=await sha256Hex(bytes);
        if(hex.toLowerCase()!==String(v.sha256).toLowerCase())
          throw new Error('אימות העדכון נכשל — הקובץ פגום');
      }
      setProg(100,'מאמת עדכון… 100%');
    }
    if(!window.AndroidBridge||!AndroidBridge.beginApk){
      if(!bytes){const bin=atob(clean);bytes=new Uint8Array(bin.length);
        for(let i=0;i<bin.length;i++)bytes[i]=bin.charCodeAt(i)}
      const a=document.createElement('a');
      a.href=URL.createObjectURL(new Blob([bytes],{type:'application/vnd.android.package-archive'}));
      a.download='otzrot-'+(v.versionName||'update')+'.apk';a.click();
      setTimeout(()=>URL.revokeObjectURL(a.href),4000);
      setProg(100,'קובץ ההתקנה הורד — פתח אותו כדי להתקין מעל הקיים.');
      return;
    }
    const name='otzrot-'+(v.versionName||'update')+'.apk';
    setProg(0,'מכין התקנה… 0%');
    if(clean){
      await updWriteApk(AndroidBridge,name,clean,pct=>setProg(pct,'מכין התקנה… '+pct+'%'));
    }else{
      if(AndroidBridge.beginApk(name)!=='ok')throw new Error('שמירת העדכון נכשלה');
      const CH=149997; /* -> 199996 base64 chars, aligned */
      for(let i=0;i<bytes.length;i+=CH){
        if(AndroidBridge.appendApkChunk(name,bytesToB64(bytes.subarray(i,i+CH)))!=='ok')
          throw new Error('שמירת העדכון נכשלה');
        setProg(Math.min(100,Math.round((i+CH)/bytes.length*100)),
          'מכין התקנה… '+Math.min(100,Math.round((i+CH)/bytes.length*100))+'%');
        await updYield();
      }
    }
    setProg(100,'פותח את ההתקנה — אשר כדי לעדכן מעל הקיים. הנתונים נשמרים.');
    if(AndroidBridge.installSavedApk(name)!=='ok')throw new Error('לא ניתן לפתוח את ההתקנה');
  }catch(e){
    if(prog)prog.innerHTML='<p class="muted">העדכון נכשל: '+esc(e&&e.message?e.message:String(e))+'</p>'+
      '<div class="toolbar" style="margin-bottom:0">'+
      '<button class="btn primary" onclick="downloadUpdate()">נסה שוב</button>'+
      '<button class="btn" onclick="closeUpdateError()">סגור</button></div>';
    toast('העדכון נכשל');
  }
}
async function updFetchPartBytes(url,onProg){
  let lastErr=null;
  for(let attempt=0;attempt<2;attempt++){
    const ctrl=new AbortController();let timer=null;
    const arm=()=>{clearTimeout(timer);timer=setTimeout(()=>ctrl.abort(),60000)};
    try{
      arm();
      const r=await fetch(url+(url.includes('?')?'&':'?')+'t='+Date.now(),{cache:'no-store',signal:ctrl.signal});
      if(!r.ok)throw new Error('הורדה נכשלה (HTTP '+r.status+')');
      const total=Number(r.headers.get('content-length'))||0;
      if(!r.body||!r.body.getReader){const b=new Uint8Array(await r.arrayBuffer());
        clearTimeout(timer);onProg(b.length,total||b.length,false);return b}
      const reader=r.body.getReader();const parts=[];let got=0;
      for(;;){const res=await reader.read();if(res.done)break;arm();
        got+=res.value.byteLength;parts.push(res.value);onProg(got,total,false);await updYield()}
      clearTimeout(timer);
      const out=new Uint8Array(got);let off=0;
      for(const c of parts){out.set(c,off);off+=c.length}
      onProg(got,total||got,false);return out;
    }catch(e){clearTimeout(timer);
      lastErr=(e&&e.name==='AbortError')?new Error('ההורדה נתקעה — אין התקדמות כבר דקה'):e;
      if(attempt===0){onProg(0,0,true);await updYield()}}
  }
  throw lastErr||new Error('הורדת העדכון נכשלה');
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

window.shareApp=async()=>{
  if(window.AndroidBridge&&AndroidBridge.shareApk){AndroidBridge.shareApk();return}
  const text='הבית היהודי\n'+DEFAULT_VERSION_URL;
  if(window.AndroidBridge&&AndroidBridge.shareText){AndroidBridge.shareText('אוצרות',text);return}
  if(navigator.share){try{await navigator.share({title:'אוצרות',text});return}catch(e){}}
  copyText(text);
};

/* ---------- Navigation stack / Back ----------
   Screens are hash routes plus in-place reader screens (bundled texts,
   siddur parts, search results, imported texts) that never change the hash.
   Before every transition we snapshot the current screen, so Back returns
   to exactly where the user was. Tab roots go Back to home, and only the
   home root returns false, which lets Android exit the app. */
let navStack=[],currentScreen={kind:'route',hash:''},lastReader=null,navToken=0,suppressHash=null;
const TAB_ROOTS=['#/siddur','#/library','#/zmanim','#/synagogues'];
const currentHash=()=>location.hash||'#/home';
function updateTabsFor(hash){
  const parts=hash.replace(/^#\/?/,'').split('?')[0].split('/');
  const tab=parts[0]==='siddur'?'siddur':parts[0]==='library'||parts[0]==='reader'?'library':parts[0];
  $$('.tabbar a').forEach(a=>a.classList.toggle('active',a.dataset.tab===tab));
}
function collectFormState(){
  return $$('#app input,#app select,#app textarea')
    .filter(el=>el.type!=='file')
    .map(el=>({id:el.id||'',value:el.value,checked:!!el.checked}));
}
function restoreFormState(form){
  const els=$$('#app input,#app select,#app textarea').filter(el=>el.type!=='file');
  (form||[]).forEach((f,i)=>{const el=(f.id&&document.getElementById(f.id))||els[i];if(!el)return;
    try{el.value=f.value;if(el.type==='checkbox'||el.type==='radio')el.checked=!!f.checked}catch(e){}});
}
function pushSnapshot(){
  if(!app.innerHTML)return;
  navStack.push({hash:currentScreen.hash||currentHash(),kind:currentScreen.kind,
    html:app.innerHTML,scrollY:window.scrollY||0,text:currentText,reader:lastReader,
    form:collectFormState()});
  if(navStack.length>50)navStack.shift();
}
function beginInPlaceScreen(kind){
  pushSnapshot();navToken++;
  currentScreen={kind,hash:currentHash()};
}
function restoreScreen(entry){
  navToken++;
  currentScreen={kind:entry.kind,hash:entry.hash};
  currentText=entry.text||null;lastReader=entry.reader||null;
  if(currentHash()!==entry.hash){suppressHash=entry.hash;location.hash=entry.hash}
  app.innerHTML=entry.html;
  restoreFormState(entry.form);
  updateTabsFor(entry.hash);
  /* A snapshot taken while its screen was still loading would stay stuck on
     the spinner, so re-render that route fresh instead. */
  if(entry.kind==='route'&&(entry.html.includes('class="spin"')||
      (entry.hash==='#/home'&&entry.html.includes('id="parsha">טוען')))){route();return}
  if(entry.kind==='reader'&&entry.reader&&entry.html.includes('class="spin"')){
    app.innerHTML=readerHTML(entry.reader.t,entry.reader.opts);
    if(entry.reader.opts&&entry.reader.opts.daf)loadDafCommentary(entry.reader.t.ref);
  }
  window.scrollTo(0,entry.scrollY||0);
  if(document.querySelector('[data-count]'))tickCountdown();
}
function goHomeClearStack(){
  navStack=[];navToken++;lastReader=null;currentText=null;
  currentScreen={kind:'route',hash:'#/home'};
  if(currentHash()!=='#/home'){suppressHash='#/home';location.hash='#/home'}
  updateTabsFor('#/home');viewHome();window.scrollTo(0,0);
}
/* Re-render the current screen in place (nikud / layout / bookmark toggles)
   without pushing a new entry onto the back stack. */
function rerenderCurrent(){
  const y=window.scrollY||0;
  if(currentScreen.kind==='reader'&&lastReader){
    app.innerHTML=readerHTML(lastReader.t,lastReader.opts);
    window.scrollTo(0,y);
    if(lastReader.opts&&lastReader.opts.daf)loadDafCommentary(lastReader.t.ref);
  }else route();
}
/* Called from Android onBackPressed. True = handled here, false = exit app. */
window.appBack=function(){
  stopMirrorCamera();
  if(navDrawerOpen){closeNavDrawer();return true}
  const modal=$('#updateModal');
  if(modal){dismissUpdatePopup();return true}
  if(currentScreen.kind!=='route'){ /* in-place text/book screen */
    if(navStack.length){restoreScreen(navStack.pop());return true}
    goHomeClearStack();return true;
  }
  const hash=currentScreen.hash||currentHash();
  if(hash==='#/home'||hash==='#/'||hash==='#')return false;
  if(TAB_ROOTS.includes(hash)){goHomeClearStack();return true}
  if(navStack.length){restoreScreen(navStack.pop());return true}
  /* Cold start straight into a deep screen: go to its parent, don't exit. */
  if(hash.startsWith('#/library/')||hash.startsWith('#/reader/'))location.hash='#/library';
  else goHomeClearStack();
  return true;
};

/* Router */
function route(fromHashChange){
  stopMirrorCamera();
  if(compassHandler){removeEventListener('deviceorientation',compassHandler);
    removeEventListener('deviceorientationabsolute',compassHandler);compassHandler=null}
  const fullHash=currentHash();
  if(fromHashChange&&suppressHash){const s=suppressHash;suppressHash=null;if(s===fullHash)return}
  const hash=fullHash.replace(/^#\/?/,'')||'home';
  const [path,qs]=hash.split('?');const parts=path.split('/');
  const isRerender=currentScreen.kind==='route'&&currentScreen.hash===fullHash&&!!app.innerHTML;
  if(!isRerender)pushSnapshot();
  navToken++;
  currentScreen={kind:parts[0]==='reader'?'reader':'route',hash:fullHash};
  if(parts[0]!=='reader')lastReader=null;
  updateTabsFor(fullHash);
  window.scrollTo(0,0);
  if(parts[0]==='home'||parts[0]==='')return viewHome();
  if(parts[0]==='siddur')return viewSiddur();
  if(parts[0]==='library'&&!parts[1])return viewLibrary();
  if(parts[0]==='library'&&parts[1]==='tanakh')return viewTanakh();
  if(parts[0]==='library'&&parts[1]==='gemara')return viewGemara();
  if(parts[0]==='library'&&parts[1]==='mishnah-daily')return viewMishnahDaily();
  if(parts[0]==='library'&&parts[1]==='mishnah')return viewMishnah();
  if(parts[0]==='library'&&parts[1]==='halacha')return viewHalacha();
  if(parts[0]==='library'&&parts[1]==='mussar')return viewMussar();
  if(parts[0]==='reader'){const ref=decodeURIComponent(parts.slice(1).join('/'));
    const q=new URLSearchParams(qs||'');return openRef(ref,{daf:q.get('daf')==='1'},true)}
  if(parts[0]==='zmanim')return viewZmanim();
  if(parts[0]==='synagogues')return viewSynagogues();
  if(parts[0]==='calendar')return viewCalendar();
  if(parts[0]==='search')return viewSearch();
  if(parts[0]==='bookmarks')return viewBookmarks();
  if(parts[0]==='extras')return viewExtras();
  if(parts[0]==='settings')return viewSettings();
  if(parts[0]==='about')return viewAbout();
  return viewHome();
}
addEventListener('hashchange',()=>route(true));
/* בדיקה שקטה בכל הפעלה קרה, ושוב בחזרה לאפליקציה אם הבדיקה האחרונה
   הייתה לפני יותר משעה. סגירת החלונית מסתירה אותה רק למפגש הנוכחי. */
function autoCheckUpdateOnLaunch(){
  const upd=store.get('update',{url:'',auto:true});
  if(upd.auto===false){ /* user turned auto-check off; manual still works */
    recordUpdateDiag('auto-off',null,'');return}
  checkUpdate(false); /* silent: popup only when a newer version exists */
}
function onAppResumeUpdateCheck(){
  if(Date.now()-appLaunchAt<4000)return; /* onResume מיד אחרי הפעלה קרה */
  if(shouldRecheckUpdate())autoCheckUpdateOnLaunch();
}
window.__onAppResume=onAppResumeUpdateCheck;
window.__openUpdate=()=>{checkUpdate(true,{forcePopup:true})}; /* התראת רקע / קישור חסום: פופאפ עדכון בתוך האפליקציה */
document.addEventListener('visibilitychange',()=>{
  if(document.visibilityState==='visible')onAppResumeUpdateCheck()});
addEventListener('online',()=>{
  if(updateRetryPending){clearUpdateRetry();
    const upd=store.get('update',{url:'',auto:true});
    if(upd.auto!==false)checkUpdate(false,{isRetry:true})}});
document.addEventListener('DOMContentLoaded',()=>{
  route();
  setTimeout(autoCheckUpdateOnLaunch,1800);
});
if('serviceWorker' in navigator&&location.protocol.startsWith('http')){
  addEventListener('load',()=>navigator.serviceWorker.register('sw.js').catch(()=>{}));
}
