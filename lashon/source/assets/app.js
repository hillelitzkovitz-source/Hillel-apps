/* שפה יפה 1.3.0 — חיבורים וטקסטים לכיתות א׳–ו׳ ממקורות רשמיים */
'use strict';
const APP_VERSION='1.5.0', APP_VERSION_CODE=13;
const DEFAULT_VERSION_URL='https://raw.githubusercontent.com/hillelitzkovitz-source/Hillel-Apps/main/lashon/version.json';
const LS_KEY='lashonbayit_v1';
const LEVELS=['בסיסי','בינוני','מתקדם','חינוך מיוחד מותאם'];
const TYPES=['סיפורי','מידעי','שימושי','טיעוני','מכתב','שיר'];
const SKILLS=['הבנת הנקרא','הבעה בכתב','ידע לשוני','הבנת הנשמע'];
const $=s=>document.querySelector(s);
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8);
let toastTimer=null;
function toast(msg){const t=$('#toast');t.textContent=msg;t.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.classList.remove('show'),2800);if(window.AndroidBridge&&AndroidBridge.vibrate)try{AndroidBridge.vibrate(18)}catch(e){}}
function bridge(){return window.AndroidBridge||null;}
function openExternal(url){const b=bridge();if(b&&b.openUrl)b.openUrl(url);else window.open(url,'_blank');}
function shareText(title,text){const b=bridge();if(b&&b.shareText)b.shareText(title,text);
  else if(navigator.share)navigator.share({title:title,text:text}).catch(()=>{});
  else{navigator.clipboard&&navigator.clipboard.writeText(text);toast('הטקסט הועתק — אפשר להדביק בוואטסאפ');}}
function waShare(text){openExternal('https://wa.me/?text='+encodeURIComponent(text));}
/* תאריך מקומי (לא UTC) בפורמט YYYY-MM-DD */
function localISO(d){d=d||new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');}
/* ארגומנט מחרוזת בטוח ל-onclick: JSON + בריחת HTML (גרש/מרכאות בשם לא שוברים) */
function jsArg(v){return esc(JSON.stringify(String(v==null?'':v)));}
let dictateTimers=[];
function stopSpeak(){dictateTimers.forEach(clearTimeout);dictateTimers=[];
  const b=bridge();if(b&&b.stopSpeak)try{b.stopSpeak();}catch(e){}
  try{if(window.speechSynthesis)speechSynthesis.cancel();}catch(e){}}
function speak(text){
  const chunks=String(text||'').match(/[^.!?\n]+[.!?]?\s*/g)||[String(text||'')];
  const parts=[];let cur='';
  chunks.forEach(c=>{if((cur+c).length>450&&cur){parts.push(cur);cur=c;}else cur+=c;});
  if(cur.trim())parts.push(cur);
  const b=bridge();
  if(b&&b.speak){parts.forEach((part,i)=>{
    if(i===0)b.speak(part);else if(b.speakQueue)b.speakQueue(part);else b.speak(part);});return;}
  try{parts.forEach(part=>{const u=new SpeechSynthesisUtterance(part);u.lang='he-IL';speechSynthesis.speak(u);});}
  catch(e){toast('הקראה לא זמינה במכשיר');}}
function printNow(job){const b=bridge();if(b&&b.printPage)b.printPage(job||'lashon-bayit');else window.print();}

/* ---------- מחוונים ---------- */
const RUBRICS=[
 {id:'rub-story',title:'מחוון כתיבת סיפור',genre:'סיפור',band:'ג׳–ו׳',criteria:[
  ['תוכן ורעיון','סיפור שלם עם בעיה ופתרון, פרטים מעניינים',30],
  ['מבנה','פתיחה, גוף וסיום ברורים, סדר אירועים הגיוני',20],
  ['שפה ואוצר מילים','מילים מדויקות, תיאורים, דיאלוג',20],
  ['תחביר ופיסוק','משפטים תקינים, סימני פיסוק',15],
  ['כתיב וקריאות','כתיב נכון, כתב יד קריא, חלוקה לפסקאות',15]]},
 {id:'rub-argument',title:'מחוון טקסט טיעוני',genre:'טיעוני',band:'ד׳–ו׳',criteria:[
  ['עמדה ברורה','טענה מנוסחת בפתיחה ונשמרת לאורך הטקסט',25],
  ['נימוקים ודוגמאות','לפחות שני נימוקים מבוססים עם דוגמאות',30],
  ['טענת נגד','התייחסות לדעה אחרת והפרכה',15],
  ['מבנה וקישוריות','פסקאות, מילות קישור מתאימות, סיכום',15],
  ['שפה וכתיב','משלב מתאים, תחביר וכתיב תקינים',15]]},
 {id:'rub-info',title:'מחוון טקסט מידעי',genre:'מידעי',band:'ג׳–ו׳',criteria:[
  ['מידע מדויק ורלוונטי','עובדות נכונות ומקיפות לנושא',35],
  ['ארגון','כותרת, פסקאות לפי תתי־נושאים, סדר הגיוני',25],
  ['שפה מידעית','מונחים מדויקים, משפטים ברורים',20],
  ['סיכום','משפטי סיום מסכמים',10],
  ['כתיב ופיסוק','תקינות לשונית',10]]},
 {id:'rub-letter',title:'מחוון כתיבת מכתב',genre:'מכתב',band:'ג׳–ו׳',criteria:[
  ['מבנה מכתב','תאריך, פנייה, גוף, סיום וחתימה',25],
  ['תוכן','מטרת המכתב ברורה, פרטים מספקים',35],
  ['התאמה לנמען','משלב וטון מתאימים (אישי/רשמי)',20],
  ['שפה וכתיב','תחביר, פיסוק וכתיב תקינים',20]]},
 {id:'rub-reading',title:'מחוון הבנת הנקרא',genre:'הבנת הנקרא',band:'א׳–ו׳',criteria:[
  ['איתור מידע','תשובות מדויקות לשאלות מפורשות',30],
  ['הסקת מסקנות','הבנת רמזים ומשמעויות סמויות',30],
  ['אוצר מילים','הבנת מילים מהקשר',20],
  ['רעיון מרכזי','ניסוח הרעיון המרכזי במילים שלו',20]]},
 {id:'rub-oral',title:'מחוון הבעה בעל־פה',genre:'הבעה בעל־פה',band:'א׳–ו׳',criteria:[
  ['תוכן','דברים ברורים ומסודרים בנושא',35],
  ['שטף והגייה','דיבור שוטף, הגייה ברורה, קצב מתאים',25],
  ['אוצר מילים','שימוש במילים מגוונות ומדויקות',20],
  ['קשר עם קהל','קשר עין, ביטחון, מענה לשאלות',20]]},
 {id:'rub-young',title:'מחוון כתיבה לכיתות א׳–ב׳',genre:'סיפור',band:'א׳–ב׳',criteria:[
  ['רעיון','כתב על הנושא, יש התחלה וסוף',40],
  ['משפטים','משפטים שלמים עם רווחים בין מילים',30],
  ['כתיב','צלילים נכונים, אותיות סופיות',20],
  ['קריאות','כתב יד קריא, שורות מסודרות',10]]}
];
function allRubrics(){return RUBRICS.concat(typeof RUBRICS_EXTRA!=='undefined'?RUBRICS_EXTRA:[],state.customRubrics||[]);}
function rubricById(id){return allRubrics().find(r=>r.id===id)||null;}
function rubricTotal(r,scores){return r.criteria.reduce((s,c,i)=>s+(+scores[i]||0),0);}
function rubricMax(r){return r.criteria.reduce((s,c)=>s+c[2],0);}

/* ---------- מצב ---------- */
function defaultBundle(){return {title:'מקבץ לשיעור',student:'',date:localISO(),items:[]};}
function defaultSettings(){return {theme:'light',fontScale:1,lineSpace:1.55,nikud:false,contrast:false,calm:false,versionUrl:DEFAULT_VERSION_URL,geminiKey:'',geminiModel:'gemini-3.5-flash-lite'};}
function normalizeState(s){
  s.settings=Object.assign(defaultSettings(),s.settings||{});
  ['favs','recent','bundles','mine','students','rubricFills','customRubrics','exams','graded'].forEach(k=>{
    if(!Array.isArray(s[k]))s[k]=[];});
  if(!s.used||typeof s.used!=='object')s.used={};
  if(!s.tahi||typeof s.tahi!=='object')s.tahi={};
  if(!s.bundle||!Array.isArray(s.bundle.items))s.bundle=defaultBundle();
  s.students.forEach(st=>{
    ['lessons','homework','words','errors','fluency'].forEach(k=>{if(!Array.isArray(st[k]))st[k]=[];});
    if(!(st.grade>=1&&st.grade<=6))st.grade=3;
    if(!st.level)st.level='בינוני';});
  return s;
}
let state=load();
function load(){
  try{const raw=localStorage.getItem(LS_KEY);const s=JSON.parse(raw);
    if(s&&typeof s==='object')return normalizeState(s);
    if(raw)localStorage.setItem(LS_KEY+'_corrupt',raw);}catch(e){
    try{const raw=localStorage.getItem(LS_KEY);if(raw)localStorage.setItem(LS_KEY+'_corrupt',raw);}catch(_){}}
  return normalizeState({});
}
let ui={tab:'home',section:'texts',grade:0,level:'',type:'',skill:'',q:'',onlyFav:false,studentId:null,promptGrade:0,bankGrade:3,dictId:'',fluId:'',grammarShow:{}};
let saveTimer=null;
function saveNow(){try{localStorage.setItem(LS_KEY,JSON.stringify(state))}catch(e){toast('האחסון מלא — מחקי קבצים ישנים מהספרייה האישית')}}
function save(){clearTimeout(saveTimer);saveTimer=setTimeout(saveNow,200);}
document.addEventListener('visibilitychange',()=>{if(document.hidden){clearTimeout(saveTimer);saveNow();stopSpeak();}else if(window.__onAppResume)window.__onAppResume();});
window.addEventListener('pagehide',()=>{clearTimeout(saveTimer);saveNow();});
function applySettings(){
  const s=state.settings;
  document.body.classList.toggle('dark',s.theme==='dark');
  document.body.classList.toggle('contrast',!!s.contrast);
  document.documentElement.style.setProperty('--fs',(16*s.fontScale)+'px');
  document.documentElement.style.setProperty('--lh',s.lineSpace);
}
/* ניקוד לכותרות עיקריות */
const NIKUD={'מאגר טקסטים':'מַאֲגַר טְקָסְטִים','מקבץ לשיעור':'מִקְבָּץ לְשִׁעוּר','מחוונים':'מְחַוְּנִים','תלמידים':'תַּלְמִידִים','הספרייה שלי':'הַסִּפְרִיָּה שֶׁלִּי','רעיונות לכתיבה':'רַעְיוֹנוֹת לִכְתִיבָה'};
function H(t){return state.settings.nikud&&NIKUD[t]?NIKUD[t]:t;}

/* ---------- IndexedDB לקבצים אישיים ---------- */
let idb=null;
function openIdb(){return new Promise((res,rej)=>{if(idb)return res(idb);
  const rq=indexedDB.open('lashonbayit_files',1);
  rq.onupgradeneeded=()=>rq.result.createObjectStore('files');
  rq.onsuccess=()=>{idb=rq.result;res(idb);};rq.onerror=()=>rej(rq.error);});}
async function idbPut(k,v){const db=await openIdb();return new Promise((res,rej)=>{const tx=db.transaction('files','readwrite');tx.objectStore('files').put(v,k);tx.oncomplete=res;tx.onerror=()=>rej(tx.error);});}
async function idbGet(k){const db=await openIdb();return new Promise((res,rej)=>{const rq=db.transaction('files').objectStore('files').get(k);rq.onsuccess=()=>res(rq.result);rq.onerror=()=>rej(rq.error);});}
async function idbDel(k){const db=await openIdb();return new Promise(res=>{const tx=db.transaction('files','readwrite');tx.objectStore('files').delete(k);tx.oncomplete=res;tx.onerror=res;});}

/* ---------- ניווט וחזרה ---------- */
function setTab(tab){ui.tab=tab;render();}
document.querySelectorAll('#tabs button').forEach(b=>b.onclick=()=>setTab(b.dataset.tab));
let modalStack=[];
function captureModalFields(entry){if(!entry)return;
  document.querySelectorAll('#modalRoot input,#modalRoot select,#modalRoot textarea').forEach(el=>{
    if(el.id)entry.fields[el.id]=(el.type==='checkbox')?el.checked:el.value;});}
function renderModal(){const root=$('#modalRoot'),top=modalStack[modalStack.length-1];
  document.body.classList.toggle('has-modal',!!top);
  if(!top){root.innerHTML='';return;}
  root.innerHTML='<div class="modal" onclick="modalBackdrop(event)"><div class="sheet">'+top.html+'</div></div>';
  Object.keys(top.fields).forEach(id=>{const el=document.getElementById(id);
    if(el){if(el.type==='checkbox')el.checked=!!top.fields[id];else el.value=top.fields[id];}});}
function showModal(html,opts){
  const kind=(opts&&opts.kind)||'';
  captureModalFields(modalStack[modalStack.length-1]);
  if(kind){ /* רינדור חוזר של אותו מסך מחליף אותו, לא מערים עותקים מיושנים */
    const idx=modalStack.findIndex(m=>m.kind===kind);
    if(idx>=0){modalStack.length=idx+1;
      modalStack[idx]={html:html,fields:modalStack[idx].fields,kind:kind,mandatory:!!(opts&&opts.mandatory)};
      renderModal();return;}}
  modalStack.push({html:html,fields:{},kind:kind,mandatory:!!(opts&&opts.mandatory)});
  renderModal();}
function closeKinds(kinds){modalStack=modalStack.filter(m=>!kinds.includes(m.kind));renderModal();}
function modalGuard(top){
  if(!top)return true;
  if(top.kind==='examEditor')return confirm('לצאת מעריכת המבחן בלי לשמור?');
  if(top.kind==='gradeReview')return confirm('לצאת מהבדיקה בלי לשמור את הציון?');
  if(top.kind==='gradeStart'&&typeof gradeDraft!=='undefined'&&gradeDraft&&gradeDraft.images.length)
    return confirm('לצאת ולמחוק את צילומי המבחן שצולמו?');
  return true;
}
function closeModal(){const top=modalStack[modalStack.length-1];if(!top){$('#modalRoot').innerHTML='';document.body.classList.remove('has-modal');return;}
  if(['reader','studentTools','mine'].includes(top.kind)){stopSpeak();stopFluency();}
  captureModalFields(top);modalStack.pop();renderModal();}
function modalBackdrop(e){if(e.target!==e.currentTarget)return;
  const top=modalStack[modalStack.length-1];if(top&&top.mandatory)return;
  if(!modalGuard(top))return;closeModal();}
function appBack(){
  const top=modalStack[modalStack.length-1];
  if(top){if(top.mandatory)return true;if(!modalGuard(top))return true;closeModal();return true;}
  if(ui.tab!=='home'){setTab('home');return true;}
  return false;
}
window.appBack=appBack;

let lastViewKey=null;
function render(){
  const viewKey=ui.tab;
  const keepScroll=viewKey===lastViewKey;lastViewKey=viewKey;
  const sy=window.scrollY||0;
  const ae=document.activeElement,aeId=ae&&ae.id?ae.id:null;
  const selStart=ae&&typeof ae.selectionStart==='number'?ae.selectionStart:null;
  applySettings();
  document.querySelectorAll('#tabs button').forEach(b=>b.classList.toggle('on',b.dataset.tab===ui.tab));
  const app=$('#app');
  if(ui.tab==='home')app.innerHTML=viewHome();
  else if(ui.tab==='catalog')app.innerHTML=viewCatalog();
  else if(ui.tab==='bundle')app.innerHTML=viewBundle();
  else if(ui.tab==='rubrics')app.innerHTML=viewRubrics();
  else if(ui.tab==='students')app.innerHTML=viewStudents();
  else if(ui.tab==='exams')app.innerHTML=viewExams();
  else app.innerHTML=viewMore();
  window.scrollTo(0,keepScroll?sy:0);
  if(aeId){const el=document.getElementById(aeId);
    if(el&&document.activeElement!==el){el.focus();
      if(selStart!=null&&el.setSelectionRange)try{el.setSelectionRange(selStart,selStart);}catch(e){}}}
}


/* ---------- בית: ספריית הכיתות + לוח העבודה + שולחן השיעור ---------- */
function openGrade(g){ui.grade=g;ui.section='texts';setTab('catalog');}
function continueLast(){const id=state.recent&&state.recent[0];if(!id){setTab('catalog');return;}
  const d=docById(id);if(!d){setTab('catalog');return;}
  if(d.embedded)openText(id);else openDoc(id);}
function viewHome(){
  const now=new Date(),today=now.getDay();
  const todays=state.students.filter(s=>s.lessonDay!==''&&s.lessonDay!=null&&+s.lessonDay===today&&s.lessonTime)
    .sort((a,b)=>String(a.lessonTime).localeCompare(String(b.lessonTime)));
  const nl=(typeof nextLesson==='function')?nextLesson():null;
  const hwOpen=state.students.reduce((n,s)=>n+(s.homework||[]).filter(x=>!x.done).length,0);
  const spine=['#14555a','#c39a4a','#7a2436','#24466e','#4a6b45','#7b5a8e'];
  const last=(state.recent&&state.recent[0])?docById(state.recent[0]):null;
  let h='<div class="card home-hero"><h2>שלום יעל</h2><p class="mut">מה נלמד היום · יום '+DAY_NAMES[today]+' '+now.toLocaleDateString('he-IL')+'</p>'+
   '<div class="home-checks">'+
   '<button onclick="openGrade(0)"><span class="ck">✓</span>טקסטים לפי כיתה <span class="mut small">'+TEXTS.length+' טקסטים</span></button>'+
   '<button onclick="setTab(\'students\')"><span class="ck">✓</span>תלמידים ושיעורים <span class="mut small">'+state.students.length+' תלמידים</span></button>'+
   '<button onclick="setTab(\'exams\')"><span class="ck">✓</span>מבחן חדש ובדיקה <span class="mut small">מוכן</span></button>'+
   '<button onclick="setTab(\'rubrics\')"><span class="ck">✓</span>מחוונים והערכה <span class="mut small">מוכן</span></button>'+
   '</div></div>';
  /* א׳ — ספריית הכיתות */
  h+='<div class="card"><h2 class="sec-title">ספריית הכיתות</h2><p class="mut small">מדפים לפי כיתה ורמה — לחיצה פותחת את הטקסטים של הכיתה</p>'+
   '<div class="spines">'+[1,2,3,4,5,6].map(g=>{
     const n=TEXTS.filter(t=>t.grade===g).length;
     return '<button class="spine" style="background:'+spine[g-1]+'" onclick="openGrade('+g+')"><span class="spine-letter">'+GRADE_NAMES[g]+'</span><span class="spine-sub">טקסטים · '+n+'</span></button>';
   }).join('')+'</div>'+
   '<button class="btn" style="width:100%;margin-top:12px" onclick="continueLast()">'+(last?'המשך מהשיעור האחרון: '+esc(last.title):'פתיחת הספרייה')+'</button></div>';
  /* ב׳ — לוח העבודה */
  h+='<div class="card"><h2 class="sec-title">לוח העבודה</h2><p class="mut small">היום, התלמידים והמשימות</p>'+
   '<div class="today-box"><b>השיעורים היום</b>'+
   (todays.length?todays.map(s=>'<div class="row between"><span>'+esc(s.name)+' · כיתה '+GRADE_NAMES[s.grade]+'</span><b dir="ltr">'+esc(s.lessonTime)+'</b></div>').join('')
     :'<p class="mut small">אין שיעורים קבועים היום'+(nl?' · השיעור הבא: '+esc(nl.student.name)+', יום '+DAY_NAMES[nl.when.getDay()]+' '+nl.when.toLocaleDateString('he-IL')+' בשעה '+esc(nl.student.lessonTime):'')+'</p>')+
   '</div><div class="tiles">'+
   '<button onclick="setTab(\'exams\')"><span class="ck burg">✓</span>בדיקת מבחן</button>'+
   '<button onclick="setTab(\'exams\')"><span class="ck navy">✓</span>מבחן חדש</button>'+
   '<button onclick="setTab(\'students\')"><span class="ck gold">✓</span>דוח להורים</button>'+
   '<button onclick="setTab(\'students\')"><span class="ck teal">✓</span>תלמידים</button>'+
   '</div>'+
   ((hwOpen||state.bundle.items.length)?'<div class="alert"><b>ממתין לטיפול:</b> '+
     [hwOpen?hwOpen+' שיעורי בית פתוחים':'',state.bundle.items.length?state.bundle.items.length+' פריטים במקבץ לשיעור':''].filter(Boolean).join(' · ')+'</div>':'')+
   '<p class="mut small">נתוני התלמידים נשמרים במכשיר בלבד.</p></div>';
  /* ג׳ — שולחן השיעור */
  h+='<div class="card"><h2 class="sec-title">שולחן השיעור</h2><p class="mut small">טקסט וכלים במסך אחד</p>'+
   (last?'<div class="desk-text"><h3>'+esc(last.title)+'</h3><p class="mut small">כיתה '+GRADE_NAMES[last.grade]+' · '+esc(last.type||'')+' · '+esc(last.skill||'')+'</p>'+
     '<div class="chips"><span class="chip">הבנת הנקרא</span><span class="chip">אוצר מילים</span><span class="chip">כתיבה</span></div></div>'
     :'<p class="mut">בחרי טקסט מהספרייה — הוא יופיע כאן עם כלי השיעור.</p>')+
   '<div class="tiles3">'+
   '<button class="burg" onclick="setTab(\'bundle\')">מקבץ והדפסה</button>'+
   '<button class="navy" onclick="setTab(\'exams\')">מבחן</button>'+
   '<button class="teal" onclick="continueLast()">פתיחת הטקסט</button>'+
   '</div>'+
   '<button class="btn gold" style="width:100%;margin-top:10px" onclick="setTab(\'bundle\')">שמירת חבילת שיעור ('+state.bundle.items.length+' פריטים)</button></div>';
  return h;
}

/* ---------- מאגר ---------- */
function docById(id){
  const t=(typeof TEXTS!=='undefined')?TEXTS.find(d=>d.id===id):null;if(t)return t;
  const c=CATALOG.find(d=>d.id===id);if(c)return c;
  const m=(state.mine||[]).find(d=>d.id===id);
  if(m)return Object.assign({official:false,source:'הספרייה שלי'},m);
  return null;
}
function filterCatalog(list){
  const q=(ui.q||'').trim();
  return list.filter(d=>
    (!ui.grade||d.grade===ui.grade)&&
    (!ui.level||d.level===ui.level)&&
    (!ui.type||d.type===ui.type)&&
    (!ui.skill||d.skill===ui.skill)&&
    (!ui.onlyFav||state.favs.includes(d.id))&&
    (!q||(d.title+' '+d.type+' '+d.skill+' '+d.source+' '+(d.topic||'')+' '+
      (d.body?stripNikud(d.body):'')+' '+((d.vocab||[]).map(v=>v[0]).join(' '))).includes(q)));
}
function chipRow(label,options,current,fn){
  return '<div class="small mut" style="margin-top:8px">'+label+'</div><div class="chips">'+
   '<button class="chip'+(!current?' on':'')+'" onclick="'+fn+'(\'\')">הכול</button>'+
   options.map(o=>'<button class="chip'+(current===o?' on':'')+'" onclick="'+fn+'(\''+o+'\')">'+o+'</button>').join('')+'</div>';
}
function viewCatalog(){
  const calm=state.settings.calm;
  const sec=ui.section||'texts';
  let h='<div class="card"><h2>'+H('מאגר טקסטים')+'</h2>'+
   '<div class="chips">'+
   '<button class="chip'+(sec==='texts'?' on':'')+'" onclick="ui.section=\'texts\';render()">📖 טקסטים לקריאה ('+TEXTS.length+')</button>'+
   '<button class="chip'+(sec==='official'?' on':'')+'" onclick="ui.section=\'official\';render()">🏛️ מאגר רשמי ראמ״ה ('+CATALOG.length+')</button></div>'+
   (sec==='texts'
     ?'<p class="mut"><b>'+TEXTS.length+' טקסטים מקוריים</b> לכיתות א׳–ו׳ · לא טקסטי משרד החינוך.</p>'
     :'<p class="mut">קישורים למקורות רשמיים של ראמ״ה. ההורדה מהמקור.</p>')+
   '<input placeholder="🔍 חיפוש כותרת, נושא, סוג או מיומנות" value="'+esc(ui.q)+'" oninput="ui.q=this.value;renderCatalogList()">'+
   '<div class="small mut" style="margin-top:8px">כיתה</div><div class="chips">'+
   '<button class="chip'+(!ui.grade?' on':'')+'" onclick="ui.grade=0;render()">הכול</button>'+
   [1,2,3,4,5,6].map(g=>'<button class="chip'+(ui.grade===g?' on':'')+'" onclick="ui.grade='+g+';render()">'+GRADE_NAMES[g]+'</button>').join('')+'</div>';
  if(!calm){
    h+=chipRow('רמה',LEVELS,ui.level,'setLevel')+
       chipRow('סוג טקסט',TYPES,ui.type,'setType')+
       chipRow('מיומנות',[...new Set(TEXTS.concat(CATALOG).map(d=>d.skill).filter(Boolean))],ui.skill,'setSkill');
  }
  h+='<div class="row"><button class="iconbtn'+(ui.onlyFav?' on':'')+'" onclick="ui.onlyFav=!ui.onlyFav;render()">⭐ מועדפים</button>'+
   (sec==='official'?'<button class="iconbtn" onclick="openExternal(\'https://rama.gov.il/tools\')">🌐 מאגר ראמ״ה המלא</button>':'')+
   '<span class="badge gold">במקבץ: '+state.bundle.items.length+'</span></div></div>';
  h+='<div id="catalogList">'+catalogListHtml()+'</div>';
  if(state.recent.length&&!ui.q&&!ui.grade){
    h+='<div class="card"><h3>נפתחו לאחרונה</h3>'+state.recent.slice(0,5).map(id=>{
      const d=docById(id);return d?'<div class="row between"><span>'+esc(d.title)+' <span class="mut">(כיתה '+GRADE_NAMES[d.grade]+')</span></span>'+
      '<button class="iconbtn" onclick="'+(d.embedded?'openText':'openDoc')+'(\''+id+'\')">פתח</button></div>':'';
    }).join('')+'</div>';
  }
  return h;
}
function setLevel(v){ui.level=v;render();}
function setType(v){ui.type=v;render();}
function setSkill(v){ui.skill=v;render();}
function renderCatalogList(){const el=$('#catalogList');if(el)el.innerHTML=catalogListHtml();}
function catalogListHtml(){
  const base=(ui.section==='official')?CATALOG.concat(state.mine||[]):TEXTS;
  const list=filterCatalog(base);
  if(!list.length)return '<div class="card"><p class="mut">לא נמצאו פריטים בסינון הזה. נסי להרחיב את הסינון.</p></div>';
  return '<p class="mut small">מציג '+list.length+' פריטים</p>'+list.map(docCard).join('');
}
function inBundle(id){return state.bundle.items.some(i=>i.id===id);}
function docCard(d){
  const fav=state.favs.includes(d.id);
  const used=(state.used[d.id]||[]);
  return '<div class="doc"><div class="row between"><h3>'+esc(d.title)+'</h3>'+
   '<button class="iconbtn'+(fav?' on':'')+'" onclick="toggleFav(\''+d.id+'\')" title="מועדף">'+(fav?'⭐':'☆')+'</button></div>'+
   '<div class="row"><span class="badge teal">כיתה '+GRADE_NAMES[d.grade]+'</span>'+
   '<span class="badge terra">'+esc(d.type)+'</span><span class="badge">'+esc(d.skill)+'</span>'+
   '<span class="badge gold">'+esc(d.level)+'</span>'+
   (d.embedded?'<span class="badge ok">'+d.words+' מילים · נקרא באפליקציה</span>':'')+
   (d.topic?'<span class="badge">'+esc(d.topic)+'</span>':'')+'</div>'+
   '<div class="mut small" style="margin-top:6px">'+(d.official?'✔ מקור רשמי: ':'')+esc(d.source)+
   (used.length?' · שומש עם: '+esc(used.join(', ')):'')+'</div>'+
   (d.embedded?'<p class="mut small" style="margin:6px 0 0">'+esc(stripNikud(d.body).slice(0,130))+'…</p>':'')+
   '<div class="acts">'+
   (d.embedded?'<button class="btn small" onclick="openText(\''+d.id+'\')">📖 קראי את הטקסט</button>'
    :d.official?'<button class="btn small" onclick="openDoc(\''+d.id+'\')">🌐 מקור רשמי / הורדה</button>'+
                '<button class="iconbtn" onclick="downloadOfficial(\''+d.id+'\')">⬇️ הורד למכשיר</button>'
              :'<button class="btn small" onclick="openMine(\''+d.id+'\')">📖 פתח</button>')+
   '<button class="iconbtn'+(inBundle(d.id)?' on':'')+'" onclick="toggleBundle(\''+d.id+'\');render()">'+(inBundle(d.id)?'✓ במקבץ':'＋ למקבץ')+'</button>'+
   '<button class="iconbtn" onclick="shareDoc(\''+d.id+'\')">📤 שיתוף</button>'+
   '<button class="iconbtn" onclick="waDoc(\''+d.id+'\')">💬 וואטסאפ</button>'+
   '<button class="iconbtn" onclick="printDocCard(\''+d.id+'\')">🖨️ הדפסה</button>'+
   (d.embedded?'<button class="iconbtn" onclick="examFromText(\''+d.id+'\')">📝 מבחן מהטקסט</button>':'')+
   (d.rubric?'<button class="iconbtn" onclick="openRubric(\''+d.rubric+'\')">📏 מחוון</button>':'')+
   '<button class="iconbtn" onclick="markUsed(\''+d.id+'\')">🧒 סמן שימוש</button>'+
   '</div></div>';
}
function toggleFav(id){
  const i=state.favs.indexOf(id);
  if(i>=0)state.favs.splice(i,1);else state.favs.push(id);
  save();render();
}
function touchRecent(id){
  state.recent=[id].concat(state.recent.filter(x=>x!==id)).slice(0,12);save();
}
function openDoc(id){
  const d=docById(id);if(!d)return;touchRecent(id);
  showModal('<h2 style="margin-top:0">'+esc(d.title)+'</h2>'+
   '<div class="row"><span class="badge teal">כיתה '+GRADE_NAMES[d.grade]+'</span><span class="badge terra">'+esc(d.type)+'</span>'+
   '<span class="badge">'+esc(d.skill)+'</span><span class="badge gold">'+esc(d.level)+'</span></div>'+
   '<p class="mut">מקור רשמי: '+esc(d.source)+'. הקישור מוביל למאגר ראמ״ה לכיתה '+GRADE_NAMES[d.grade]+
   ' — חפשי שם את הכותרת ״'+esc(d.title)+'״ והורידי את הקובץ מהמקור (PDF/דיגיטלי לפי הכלי).</p>'+
   '<div class="row"><button class="btn grow" onclick="openExternal(\''+d.url+'\')">פתח את המאגר הרשמי</button>'+
   '<button class="btn ghost" onclick="copyText(\''+esc(d.title)+'\')">העתק כותרת לחיפוש</button>'+
   '<button class="iconbtn" onclick="downloadOfficial(\''+id+'\')">⬇️ הורד למכשיר</button></div>'+
   '<div class="row" style="margin-top:10px"><button class="iconbtn" onclick="toggleBundle(\''+id+'\');closeModal();render()">'+(inBundle(id)?'הסר מהמקבץ':'הוסף למקבץ')+'</button>'+
   (d.rubric?'<button class="iconbtn" onclick="openRubric(\''+d.rubric+'\')">📏 מחוון מתאים</button>':'')+
   '<button class="iconbtn" onclick="closeModal()">סגור</button></div>');
}
function copyText(t){
  if(navigator.clipboard)navigator.clipboard.writeText(t).then(()=>toast('הכותרת הועתקה ✓'));
  else toast(t);
}
function docShareText(d){
  if(d.embedded)return textPlain(d,false);
  return '📚 '+d.title+'\nכיתה '+GRADE_NAMES[d.grade]+' · '+d.type+' · '+d.skill+' · רמה: '+d.level+
   '\nמקור: '+d.source+(d.url?'\n'+d.url:'')+'\n(במאגר ראמ״ה מחפשים את הכותרת ומורידים מהמקור)';
}
function shareDoc(id){const d=docById(id);if(d){touchRecent(id);shareText(d.title,docShareText(d));}}
function waDoc(id){const d=docById(id);if(d){touchRecent(id);waShare(docShareText(d));}}
function markUsed(id){
  const names=state.students.map(s=>s.name);
  showModal('<h2 style="margin-top:0">סימון שימוש</h2><p class="mut">עם איזה תלמיד/ה השתמשת במסמך?</p>'+
   (names.length?'<div class="chips">'+names.map(n=>'<button class="chip" onclick="doMarkUsed(\''+id+'\','+jsArg(n)+')">'+esc(n)+'</button>').join('')+'</div>':'')+
   '<label class="f">או שם חופשי</label><input id="usedName" placeholder="שם התלמיד/ה">'+
   '<div class="row" style="margin-top:14px"><button class="btn grow" onclick="doMarkUsed(\''+id+'\',document.getElementById(\'usedName\').value)">סמן</button>'+
   '<button class="btn ghost" onclick="closeModal()">ביטול</button></div>',{kind:'markUsed'});
}
function doMarkUsed(id,name){
  name=(name||'').trim();if(!name){toast('הזיני שם');return;}
  if(!state.used[id])state.used[id]=[];
  if(!state.used[id].includes(name))state.used[id].push(name);
  save();closeModal();toast('סומן שימוש עם '+name+' ✓');render();
}
function printDocCard(id){
  const d=docById(id);if(!d)return;
  if(d.embedded){printText(id,false);return;}
  showPrint('<h1>'+esc(d.title)+'</h1><p>כיתה '+GRADE_NAMES[d.grade]+' · '+esc(d.type)+' · '+esc(d.skill)+' · רמה: '+esc(d.level)+'</p>'+
   '<p>מקור רשמי: '+esc(d.source)+'</p><p>קישור למאגר: '+esc(d.url||'')+'</p>'+
   '<p>במאגר ראמ״ה מחפשים את הכותרת ומורידים את הקובץ מהמקור.</p>'+
   (d.rubric&&rubricById(d.rubric)?rubricPrintHtml(rubricById(d.rubric),null):''),d.title);
}
function showPrint(html,job){
  showModal('<div class="no-print row between"><h2 style="margin:0">תצוגת הדפסה</h2>'+
   '<span><button class="btn small" onclick="printNow(\''+esc(job||'lashon')+'\')">🖨️ הדפס / PDF</button> '+
   '<button class="iconbtn" onclick="closeModal()">סגור</button></span></div><hr>'+html,{kind:'print'});
}

/* ---------- מקבץ ---------- */
function toggleBundle(id){
  const b=state.bundle;
  const i=b.items.findIndex(x=>x.id===id);
  if(i>=0){b.items.splice(i,1);toast('הוסר מהמקבץ');}
  else{b.items.push({id:id});toast('נוסף למקבץ ('+b.items.length+') ✓');}
  save();
}
function bundleDocs(){return state.bundle.items.map(i=>docById(i.id)).filter(Boolean);}
function moveBundle(idx,dir){
  const items=state.bundle.items,j=idx+dir;
  if(j<0||j>=items.length)return;
  const t=items[idx];items[idx]=items[j];items[j]=t;save();render();
}
function viewBundle(){
  const b=state.bundle,docs=bundleDocs();
  let h='<div class="card"><h2>'+H('מקבץ לשיעור')+'</h2>'+
   ''+
   '<label class="f">כותרת המקבץ</label><input value="'+esc(b.title)+'" onchange="state.bundle.title=this.value;save()">'+
   '<div class="grid2"><div><label class="f">שם התלמיד/ה</label><input value="'+esc(b.student)+'" onchange="state.bundle.student=this.value;save()" placeholder="למשל: נועה"></div>'+
   '<div><label class="f">תאריך</label><input type="date" value="'+esc(b.date)+'" onchange="state.bundle.date=this.value;save()"></div></div></div>';
  if(!docs.length){
    h+='<div class="card"><p class="mut">המקבץ ריק. בלשונית המאגר לחצי ״＋ למקבץ״ על המסמכים שתרצי.</p>'+
     '<button class="btn" onclick="setTab(\'catalog\')">למאגר</button></div>';
  }else{
    h+='<div class="card"><h3>מסמכים במקבץ ('+docs.length+')</h3>'+docs.map((d,i)=>
     '<div class="row between" style="border-bottom:1px solid var(--line);padding:9px 0">'+
     '<span><b>'+(i+1)+'.</b> '+esc(d.title)+' <span class="mut small">כיתה '+GRADE_NAMES[d.grade]+' · '+esc(d.type)+'</span></span>'+
     '<span><button class="iconbtn" onclick="moveBundle('+i+',-1)">↑</button> '+
     '<button class="iconbtn" onclick="moveBundle('+i+',1)">↓</button> '+
     '<button class="iconbtn" onclick="toggleBundle(\''+d.id+'\');render()">✕</button></span></div>').join('')+
     '<div class="row" style="margin-top:14px">'+
     '<button class="btn grow" onclick="printBundle()">🖨️ הדפסת מקבץ</button>'+
     '<button class="btn terra grow" onclick="waBundle()">💬 שליחה בוואטסאפ</button></div>'+
     '<div class="row" style="margin-top:9px">'+
     '<button class="iconbtn" onclick="downloadBundle()">⬇️ הורדת סיכום מקבץ</button>'+
     '<button class="iconbtn" onclick="shareText(state.bundle.title,bundleText())">📤 שיתוף</button>'+
     '<button class="iconbtn" onclick="saveBundle()">💾 שמור מקבץ</button>'+
     '<button class="iconbtn" onclick="if(confirm(\'לרוקן את המקבץ?\')){state.bundle=defaultBundle();save();render()}">🗑️ רוקן</button></div></div>';
  }
  if(state.bundles.length){
    h+='<div class="card"><h3>מקבצים שמורים</h3>'+state.bundles.map((sb,i)=>
     '<div class="row between" style="border-bottom:1px solid var(--line);padding:9px 0">'+
     '<span><b>'+esc(sb.title)+'</b> <span class="mut small">'+esc(sb.student||'')+' · '+esc(sb.date)+' · '+sb.items.length+' מסמכים</span></span>'+
     '<span><button class="iconbtn" onclick="loadBundle('+i+')">פתח</button> '+
     '<button class="iconbtn" onclick="state.bundles.splice('+i+',1);save();render()">מחק</button></span></div>').join('')+'</div>';
  }
  return h;
}
function bundleText(){
  const b=state.bundle,docs=bundleDocs();
  let t='🗂️ '+b.title+(b.student?' — '+b.student:'')+'\nתאריך: '+b.date+'\n';
  docs.forEach((d,i)=>{t+='\n\n'+(i+1)+'. '+d.title+' (כיתה '+GRADE_NAMES[d.grade]+', '+d.type+', '+d.skill+')'+
    (d.embedded?'\n\n'+textPlain(d,false):'\n   מקור: '+d.source+(d.url?'\n   '+d.url:''));});
  if(docs.some(d=>d.official))t+='\n\nבמאגר ראמ״ה מחפשים כל כותרת רשמית ומורידים מהמקור.';
  return t;
}
function waBundle(){waShare(bundleText());}
function downloadBundle(){
  const text=bundleText();
  const b=bridge();
  if(b&&b.saveTextFile){
    const r=b.saveTextFile('lashon-bundle.txt','text/plain',btoa(unescape(encodeURIComponent(text))));
    toast(r&&r.startsWith('ok')?'הסיכום נשמר בהורדות ✓':'השמירה נכשלה');
  }else{
    const a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob([text],{type:'text/plain;charset=utf-8'}));
    a.download='lashon-bundle.txt';a.click();toast('הסיכום הורד ✓');
  }
}
function saveBundle(){
  if(!state.bundle.items.length){toast('המקבץ ריק');return;}
  state.bundles.unshift(JSON.parse(JSON.stringify(state.bundle)));
  save();toast('המקבץ נשמר ✓');render();
}
function loadBundle(i){
  if(state.bundle.items.length&&!confirm('לטעון את המקבץ השמור? המקבץ הנוכחי יוחלף (אפשר לשמור אותו קודם).'))return;
  state.bundle=JSON.parse(JSON.stringify(state.bundles[i]));save();render();toast('המקבץ נטען');
}
function printBundle(){
  const b=state.bundle,docs=bundleDocs();
  let h='<div style="text-align:center;padding:28px 0"><div style="font-size:44px">📚</div>'+
   '<h1 style="font-size:34px;margin:8px 0">'+esc(b.title)+'</h1>'+
   (b.student?'<p style="font-size:20px">לתלמיד/ה: <b>'+esc(b.student)+'</b></p>':'')+
   '<p>'+esc(b.date)+' · שפה יפה</p></div><hr><h2>תוכן המקבץ</h2><table>'+
   '<tr><th>#</th><th>מסמך</th><th>כיתה</th><th>סוג</th><th>מיומנות</th><th>מקור וקישור</th></tr>'+
   docs.map((d,i)=>'<tr><td>'+(i+1)+'</td><td><b>'+esc(d.title)+'</b></td><td>'+GRADE_NAMES[d.grade]+'</td><td>'+
     esc(d.type)+'</td><td>'+esc(d.skill)+'</td><td>'+esc(d.source)+'<br><span style="font-size:11px;direction:ltr;display:inline-block">'+esc(d.url||'')+'</span></td></tr>').join('')+
   '</table>'+(docs.some(d=>d.official)?'<p>במאגר ראמ״ה מחפשים כל כותרת רשמית ומורידים את הקובץ מהמקור.</p>':'')+
   docs.filter(d=>d.embedded).map(d=>'<hr>'+textPrintHtml(d,false)).join('');
  const rubIds=[...new Set(docs.map(d=>d.rubric).filter(Boolean))];
  rubIds.forEach(id=>{const r=rubricById(id);if(r)h+='<hr>'+rubricPrintHtml(r,null);});
  showPrint(h,b.title);
}

/* ---------- מחוונים ---------- */
function viewRubrics(){
  let h='<div class="card"><h2>'+H('מחוונים')+'</h2>'+
   ''+
   '<button class="btn small" onclick="editRubric(null)">＋ מחוון חדש משלי</button></div>';
  h+=allRubrics().map(r=>'<div class="doc"><div class="row between"><h3>'+esc(r.title)+'</h3>'+
   '<span class="badge gold">'+esc(r.band)+'</span></div>'+
   '<div class="mut small">'+esc(r.genre)+' · '+r.criteria.length+' קריטריונים · סך הכול '+rubricMax(r)+' נקודות</div>'+
   '<div class="acts"><button class="btn small" onclick="openRubric(\''+r.id+'\')">📏 מלאי מחוון</button>'+
   '<button class="iconbtn" onclick="printRubric(\''+r.id+'\')">🖨️ הדפסה</button>'+
   '<button class="iconbtn" onclick="editRubric(\''+r.id+'\')">✏️ עריכה</button></div></div>').join('');
  if(state.rubricFills.length){
    h+='<div class="card"><h3>מחוונים שמולאו</h3>'+state.rubricFills.slice(0,10).map((f,i)=>{
      const r=rubricById(f.rubricId);
      return '<div class="row between" style="border-bottom:1px solid var(--line);padding:8px 0"><span>'+
       esc(f.student||'ללא שם')+' · '+esc(r?r.title:'מחוון')+' · '+esc(f.date)+'</span><b>'+f.total+'/'+f.max+'</b></div>';
    }).join('')+'</div>';
  }
  return h;
}
function rubricPrintHtml(r,fill){
  const scores=fill?fill.scores:[];
  return '<h2>'+esc(r.title)+' <span class="mut small">('+esc(r.band)+')</span></h2>'+
   (fill?'<p>תלמיד/ה: <b>'+esc(fill.student||'')+'</b> · '+esc(fill.date)+'</p>':'')+
   '<table><tr><th>קריטריון</th><th>מה בודקים</th><th>נקודות</th><th>ציון</th></tr>'+
   r.criteria.map((c,i)=>'<tr><td><b>'+esc(c[0])+'</b></td><td>'+esc(c[1])+'</td><td>'+c[2]+'</td><td>'+(scores[i]!=null?scores[i]:'')+'</td></tr>').join('')+
   '<tr><td colspan="2"><b>סך הכול</b></td><td><b>'+rubricMax(r)+'</b></td><td><b>'+(fill?fill.total:'')+'</b></td></tr></table>'+
   (fill&&fill.feedback?'<p><b>משוב:</b> '+esc(fill.feedback)+'</p>':'');
}
function printRubric(id){const r=rubricById(id);if(r)showPrint(rubricPrintHtml(r,null),r.title);}
function openRubric(id){
  const r=rubricById(id);if(!r)return;
  showModal('<h2 style="margin-top:0">'+esc(r.title)+'</h2>'+
   '<div class="grid2"><div><label class="f">שם התלמיד/ה</label><input id="rf_student" list="studentNames" placeholder="שם">'+
   '<datalist id="studentNames">'+state.students.map(s=>'<option value="'+esc(s.name)+'">').join('')+'</datalist></div>'+
   '<div><label class="f">תאריך</label><input id="rf_date" type="date" value="'+localISO()+'"></div></div>'+
   r.criteria.map((c,i)=>'<label class="f">'+esc(c[0])+' <span class="mut small">('+esc(c[1])+')</span></label>'+
    '<div class="row"><input type="range" min="0" max="'+c[2]+'" value="0" style="flex:1" id="rf_r'+i+'" oninput="document.getElementById(\'rf_n'+i+'\').value=this.value;rubricLiveTotal(\''+id+'\')">'+
    '<input type="number" min="0" max="'+c[2]+'" value="0" style="width:84px" id="rf_n'+i+'" oninput="document.getElementById(\'rf_r'+i+'\').value=this.value;rubricLiveTotal(\''+id+'\')">'+
    '<span class="mut">/ '+c[2]+'</span></div>').join('')+
   '<div class="kpi"><div class="box"><div class="v" id="rf_total">0</div><div class="k">מתוך '+rubricMax(r)+'</div></div></div>'+
   '<label class="f">משוב מילולי</label><textarea id="rf_feedback" rows="3" placeholder="נקודות חוזק ומטרה להמשך"></textarea>'+
   '<div class="row" style="margin-top:14px"><button class="btn grow" onclick="saveRubricFill(\''+id+'\')">שמור</button>'+
   '<button class="btn terra" onclick="shareRubricFill(\''+id+'\')">💬 וואטסאפ</button>'+
   '<button class="btn ghost" onclick="closeModal()">סגור</button></div>',{kind:'rubricFill'});
}
function rubricScoresFromForm(r){return r.criteria.map((c,i)=>Math.max(0,Math.min(c[2],+($('#rf_n'+i)||{}).value||0)));}
function rubricLiveTotal(id){const r=rubricById(id);const el=$('#rf_total');
  if(r&&el)el.textContent=rubricTotal(r,rubricScoresFromForm(r));}
function rubricFillFromForm(id){
  const r=rubricById(id),scores=rubricScoresFromForm(r);
  const name=(($('#rf_student')||{}).value||'').trim();
  const st=state.students.find(x=>x.name===name);
  return {rubricId:id,student:name,studentId:st?st.id:'',date:($('#rf_date')||{}).value||'',
    scores:scores,total:rubricTotal(r,scores),max:rubricMax(r),feedback:($('#rf_feedback')||{}).value||''};
}
function fillsForStudent(s){return state.rubricFills.filter(f=>f.studentId?s.id===f.studentId:f.student===s.name);}
function saveRubricFill(id){
  const f=rubricFillFromForm(id);
  state.rubricFills.unshift(f);save();closeModal();toast('המחוון נשמר: '+f.total+'/'+f.max+' ✓');
  if(ui.tab==='rubrics')render();
}
function shareRubricFill(id){
  const r=rubricById(id),f=rubricFillFromForm(id);
  let t='📏 '+r.title+(f.student?' — '+f.student:'')+'\nציון: '+f.total+'/'+f.max+'\n';
  r.criteria.forEach((c,i)=>{t+='• '+c[0]+': '+f.scores[i]+'/'+c[2]+'\n';});
  if(f.feedback)t+='משוב: '+f.feedback;
  waShare(t);
}
function editRubric(id){
  const r=id?rubricById(id):{id:uid(),title:'',genre:'סיפור',band:'ג׳–ו׳',criteria:[['תוכן','',40],['מבנה','',30],['שפה וכתיב','',30]]};
  const isCustom=state.customRubrics.some(x=>x.id===r.id);
  showModal('<h2 style="margin-top:0">'+(id?'עריכת מחוון':'מחוון חדש')+'</h2>'+
   (id&&!isCustom?'<p class="mut">עריכת מחוון מובנה תיצור עותק אישי שלך.</p>':'')+
   '<label class="f">כותרת</label><input id="er_title" value="'+esc(r.title)+'">'+
   '<div class="grid2"><div><label class="f">סוגה</label><input id="er_genre" value="'+esc(r.genre)+'"></div>'+
   '<div><label class="f">כיתות</label><input id="er_band" value="'+esc(r.band)+'"></div></div>'+
   '<label class="f">קריטריונים (שורה לכל קריטריון: שם | מה בודקים | נקודות)</label>'+
   '<textarea id="er_criteria" rows="7">'+esc(r.criteria.map(c=>c.join(' | ')).join('\n'))+'</textarea>'+
   '<div class="row" style="margin-top:14px"><button class="btn grow" onclick="saveRubricEdit(\''+r.id+'\','+(isCustom?'true':'false')+')">שמור מחוון</button>'+
   (isCustom?'<button class="btn danger" onclick="state.customRubrics=state.customRubrics.filter(x=>x.id!==\''+r.id+'\');save();closeModal();render()">מחק</button>':'')+
   '<button class="btn ghost" onclick="closeModal()">ביטול</button></div>');
}
function saveRubricEdit(id,isCustom){
  const criteria=$('#er_criteria').value.split('\n').map(l=>l.trim()).filter(Boolean).map(l=>{
    const p=l.split('|').map(x=>x.trim());
    return [p[0]||'קריטריון',p[1]||'',Math.max(0,+p[2]||0)];});
  if(!criteria.length){toast('צריך לפחות קריטריון אחד');return;}
  const r={id:isCustom?id:uid(),title:$('#er_title').value.trim()||'מחוון שלי',
    genre:$('#er_genre').value.trim(),band:$('#er_band').value.trim(),criteria:criteria};
  if(isCustom){const i=state.customRubrics.findIndex(x=>x.id===id);state.customRubrics[i]=r;}
  else state.customRubrics.unshift(r);
  save();closeModal();toast('המחוון נשמר ✓');render();
}

/* ---------- תלמידים ---------- */
const DAY_NAMES=['ראשון','שני','שלישי','רביעי','חמישי','שישי','שבת'];
const ERROR_TYPES=['כתיב','השמטת אותיות','אותיות סופיות','פיסוק','תחביר','אוצר מילים','הבנת הנקרא','קריאה איטית','בלבול אותיות דומות'];
function waNum(phone){let p=String(phone||'').replace(/\D/g,'');
  if(p.startsWith('00'))p=p.slice(2);
  if(p.startsWith('0'))p='972'+p.slice(1);
  return p;}
function waTo(phone,text){const p=waNum(phone);
  if(p.length<9||p.length>15){toast('מספר הטלפון לא תקין');return;}
  openExternal('https://wa.me/'+p+'?text='+encodeURIComponent(text));}
function nextLesson(){
  const now=new Date();let best=null;
  state.students.forEach(s=>{
    if(s.lessonDay==null||s.lessonDay===''||!s.lessonTime)return;
    const d=new Date(now);d.setHours(0,0,0,0);
    let add=(+s.lessonDay-d.getDay()+7)%7;
    const parts=String(s.lessonTime).split(':');
    d.setDate(d.getDate()+add);d.setHours(+parts[0]||16,+parts[1]||0,0,0);
    if(d<now)d.setDate(d.getDate()+7);
    if(!best||d<best.when)best={student:s,when:d};
  });
  return best;
}
function lessonPrice(s,l){return l.price!=null&&l.price!==''?+l.price||0:+s.price||0;}
function monthPayments(){
  const ym=localISO().slice(0,7);let paid=0,unpaid=0;
  state.students.forEach(s=>(s.lessons||[]).forEach(l=>{
    if(String(l.date).startsWith(ym)&&l.status!=='cancelled'){if(l.paid)paid+=lessonPrice(s,l);else unpaid+=lessonPrice(s,l);}}));
  return {paid:paid,unpaid:unpaid};
}
function viewStudents(){
  const nl=nextLesson(),mp=monthPayments();
  let h='<div class="card"><div class="row between"><h2 style="margin:0">'+H('תלמידים')+'</h2>'+
   '<button class="btn small" onclick="editStudent(null)">＋ תלמיד/ה</button></div>'+
   '<p class="mut small">הנתונים במכשיר בלבד.</p>'+
   '<div class="kpi"><div class="box"><div class="v">'+state.students.length+'</div><div class="k">תלמידים</div></div>'+
   '<div class="box"><div class="v">₪'+mp.paid+'</div><div class="k">שולם החודש</div></div>'+
   '<div class="box"><div class="v">₪'+mp.unpaid+'</div><div class="k">טרם שולם החודש</div></div></div>'+
   (nl?'<div class="alert">⏰ <b>השיעור הבא:</b> '+esc(nl.student.name)+' · יום '+DAY_NAMES[nl.when.getDay()]+' '+
     nl.when.toLocaleDateString('he-IL')+' בשעה '+esc(nl.student.lessonTime)+'</div>':'')+
   '<h3>לו״ז שבועי</h3>'+DAY_NAMES.map((dn,di)=>{
     const day=state.students.filter(s=>s.lessonDay!==''&&s.lessonDay!=null&&+s.lessonDay===di&&s.lessonTime)
       .sort((a,b)=>String(a.lessonTime).localeCompare(String(b.lessonTime)));
     return day.length?'<p style="margin:6px 0"><b>'+dn+':</b> '+day.map(s=>esc(s.lessonTime)+' '+esc(s.name)).join(' · ')+'</p>':'';
   }).join('')+'</div>';
  if(!state.students.length)h+='<div class="card"><p class="mut">עדיין אין תלמידים. הוסיפי את הראשון/ה.</p></div>';
  h+=state.students.map(s=>{
    const fills=fillsForStudent(s);
    const hwOpen=(s.homework||[]).filter(x=>!x.done).length;
    const unpaid=(s.lessons||[]).filter(l=>!l.paid).length;
    return '<div class="doc"><div class="row between"><h3>'+esc(s.name)+'</h3>'+
     '<span class="badge teal">כיתה '+GRADE_NAMES[s.grade]+'</span></div>'+
     '<div class="row"><span class="badge gold">'+esc(s.level)+'</span>'+
     (s.school?'<span class="badge">'+esc(s.school)+'</span>':'')+
     (s.lessonTime&&s.lessonDay!==''&&s.lessonDay!=null?'<span class="badge terra">יום '+DAY_NAMES[+s.lessonDay]+' '+esc(s.lessonTime)+'</span>':'')+
     '<span class="mut small">'+(s.lessons?s.lessons.length:0)+' שיעורים · '+fills.length+' מחוונים'+
     (hwOpen?' · '+hwOpen+' שיעורי בית פתוחים':'')+(unpaid?' · '+unpaid+' לא שולמו':'')+'</span></div>'+
     (s.parentName?'<p class="mut small">הורה: '+esc(s.parentName)+(s.parentPhone?' · <span dir="ltr">'+esc(s.parentPhone)+'</span>':'')+'</p>':'')+
     (s.goals?'<p class="mut">🎯 '+esc(s.goals)+'</p>':'')+
     (s.difficulties?'<p class="mut small">קשיים: '+esc(s.difficulties)+'</p>':'')+
     '<div class="acts">'+
     '<button class="iconbtn" onclick="sendToStudent(\''+s.id+'\',\'student\')">💬 וואטסאפ לתלמיד</button>'+
     '<button class="iconbtn" onclick="sendToStudent(\''+s.id+'\',\'parent\')">💬 וואטסאפ להורה</button>'+
     (s.parentPhone?'<button class="iconbtn" onclick="openExternal(\'tel:'+esc(s.parentPhone)+'\')">📞 חיוג</button>':'')+
     '<button class="iconbtn" onclick="homeworkModal(\''+s.id+'\')">📚 שיעורי בית</button>'+
     '<button class="iconbtn" onclick="addLesson(\''+s.id+'\')">📝 רשום שיעור</button>'+
     '<button class="iconbtn" onclick="studentTools(\''+s.id+'\')">🧰 כלים</button>'+
     '<button class="iconbtn" onclick="parentUpdate(\''+s.id+'\')">✉️ עדכון להורה</button>'+
     '<button class="iconbtn" onclick="printStudentReport(\''+s.id+'\')">🖨️ דוח</button>'+
     '<button class="iconbtn" onclick="bundleForStudent('+jsArg(s.name)+')">🗂️ מקבץ</button>'+
     '<button class="iconbtn" onclick="studentHistory(\''+s.id+'\')">🕘 היסטוריה ותשלומים</button>'+
     '<button class="iconbtn" onclick="studentExams(\''+s.id+'\')">📝 מבחנים וציונים</button>'+
     '<button class="iconbtn" onclick="tahiModal(\''+s.id+'\')">🎯 תח״י</button>'+
     '<button class="iconbtn" onclick="personalPlan(\''+s.id+'\')">🎯 תוכנית אישית</button>'+
     '<button class="iconbtn" onclick="monthStatement(\''+s.id+'\')">🧾 דוח חודשי</button>'+
     '<button class="iconbtn" onclick="editStudent(\''+s.id+'\')">✏️ עריכה</button></div></div>';
  }).join('');
  return h;
}
function editStudent(id){
  const s=id?state.students.find(x=>x.id===id):
    {id:uid(),name:'',grade:3,level:'בינוני',goals:'',notes:'',lessons:[],parentName:'',parentPhone:'',
     waPhone:'',school:'',difficulties:'',lessonDay:1,lessonTime:'16:00',price:''};
  showModal('<h2 style="margin-top:0">'+(id?'עריכת תלמיד/ה':'תלמיד/ה חדש/ה')+'</h2>'+
   '<label class="f">שם התלמיד/ה</label><input id="st_name" value="'+esc(s.name)+'">'+
   '<div class="grid2"><div><label class="f">כיתה</label><select id="st_grade">'+
   [1,2,3,4,5,6].map(g=>'<option value="'+g+'"'+(s.grade===g?' selected':'')+'>'+GRADE_NAMES[g]+'</option>').join('')+'</select></div>'+
   '<div><label class="f">רמה</label><select id="st_level">'+
   LEVELS.map(l=>'<option'+(s.level===l?' selected':'')+'>'+l+'</option>').join('')+'</select></div></div>'+
   '<div class="grid2"><div><label class="f">שם ההורה</label><input id="st_parent" value="'+esc(s.parentName||'')+'"></div>'+
   '<div><label class="f">טלפון הורה (וואטסאפ)</label><input id="st_pphone" inputmode="tel" value="'+esc(s.parentPhone||'')+'" placeholder="050-0000000"></div></div>'+
   '<div class="grid2"><div><label class="f">וואטסאפ של התלמיד/ה</label><input id="st_waphone" inputmode="tel" value="'+esc(s.waPhone||'')+'" placeholder="אם יש"></div>'+
   '<div><label class="f">בית ספר</label><input id="st_school" value="'+esc(s.school||'')+'"></div></div>'+
   '<div class="grid2"><div><label class="f">יום שיעור</label><select id="st_day">'+
   DAY_NAMES.map((dn,i)=>'<option value="'+i+'"'+(+s.lessonDay===i?' selected':'')+'>'+dn+'</option>').join('')+'</select></div>'+
   '<div><label class="f">שעה</label><input id="st_time" type="time" value="'+esc(s.lessonTime||'16:00')+'"></div></div>'+
   '<label class="f">מחיר לשיעור (₪)</label><input id="st_price" inputmode="numeric" value="'+esc(s.price||'')+'">'+
   '<label class="f">מטרות</label><textarea id="st_goals" rows="2">'+esc(s.goals)+'</textarea>'+
   '<label class="f">קשיים / מוקדי עבודה</label><textarea id="st_diff" rows="2">'+esc(s.difficulties||'')+'</textarea>'+
   '<label class="f">הערות</label><textarea id="st_notes" rows="2">'+esc(s.notes)+'</textarea>'+
   '<div class="row" style="margin-top:14px"><button class="btn grow" onclick="saveStudent(\''+s.id+'\','+(id?'true':'false')+')">שמור</button>'+
   (id?'<button class="btn danger" onclick="deleteStudent(\''+s.id+'\')">מחק</button>':'')+
   '<button class="btn ghost" onclick="closeModal()">ביטול</button></div>',{kind:'editStudent'});
}
function deleteStudent(id){
  const s=state.students.find(x=>x.id===id);if(!s)return;
  if(!confirm('למחוק את '+s.name+' וכל נתוניו/ה (שיעורים, מחוונים, מבחנים, תח״י)? לא ניתן לשחזר.'))return;
  state.students=state.students.filter(x=>x.id!==id);
  state.rubricFills=state.rubricFills.filter(f=>f.studentId?f.studentId!==id:f.student!==s.name);
  state.graded=state.graded.filter(g=>g.studentId?g.studentId!==id:g.studentName!==s.name);
  if(state.tahi)delete state.tahi[id];
  Object.keys(state.used).forEach(k=>{state.used[k]=state.used[k].filter(n=>n!==s.name);});
  save();closeModal();render();toast('התלמיד/ה ונתוניו/ה נמחקו');
}
function saveStudent(id,exists){
  const name=$('#st_name').value.trim();if(!name){toast('הזיני שם');return;}
  const data={id:id,name:name,grade:+$('#st_grade').value,level:$('#st_level').value,
    goals:$('#st_goals').value,notes:$('#st_notes').value,
    parentName:$('#st_parent').value.trim(),parentPhone:$('#st_pphone').value.trim(),
    waPhone:$('#st_waphone').value.trim(),school:$('#st_school').value.trim(),
    difficulties:$('#st_diff').value,lessonDay:+$('#st_day').value,
    lessonTime:$('#st_time').value,price:+$('#st_price').value||''};
  if(exists){const s=state.students.find(x=>x.id===id);Object.assign(s,data);}
  else{data.lessons=[];data.homework=[];data.words=[];data.errors=[];state.students.unshift(data);}
  save();closeModal();toast('נשמר ✓');render();
}
function sendToStudent(id,who){
  const s=state.students.find(x=>x.id===id);if(!s)return;
  const phone=who==='parent'?s.parentPhone:(s.waPhone||s.parentPhone);
  const docs=bundleDocs();
  showModal('<h2 style="margin-top:0">שליחה בוואטסאפ — '+esc(s.name)+'</h2>'+
   '<p class="mut">אל: '+(who==='parent'?'הורה ('+esc(s.parentName||'')+')':'תלמיד/ה')+' · '+esc(phone||'אין מספר')+'</p>'+
   '<label class="f">הודעה</label><textarea id="wa_msg" rows="6">שלום'+(who==='parent'&&s.parentName?' '+esc(s.parentName):' '+esc(s.name))+' 🌸\n</textarea>'+
   (docs.length?'<label class="row"><input type="checkbox" id="wa_bundle" checked style="width:auto"> צרף את המקבץ הנוכחי ('+docs.length+' מסמכים עם קישורים)</label>':'')+
   '<div class="row" style="margin-top:14px"><button class="btn terra grow" onclick="doSendWa(\''+id+'\',\''+who+'\')">💬 שלח בוואטסאפ</button>'+
   '<button class="btn ghost" onclick="closeModal()">ביטול</button></div>');
}
function doSendWa(id,who){
  const s=state.students.find(x=>x.id===id);if(!s)return;
  let msg=$('#wa_msg').value;
  const cb=$('#wa_bundle');
  if(cb&&cb.checked)msg+='\n\n'+bundleText();
  waTo(who==='parent'?s.parentPhone:(s.waPhone||s.parentPhone),msg);
  closeModal();
}
function homeworkModal(id){
  const s=state.students.find(x=>x.id===id);if(!s)return;
  if(!s.homework)s.homework=[];
  showModal('<h2 style="margin-top:0">שיעורי בית — '+esc(s.name)+'</h2>'+
   (s.homework.length?s.homework.map((hw,i)=>
     '<div class="row between" style="border-bottom:1px solid var(--line);padding:8px 0">'+
     '<span>'+(hw.done?'✅':'⏳')+' '+esc(hw.text)+' <span class="mut small">עד '+esc(hw.due)+'</span>'+
     (!hw.done&&hw.due&&hw.due<localISO()?' <span class="badge terra">באיחור</span>':'')+'</span>'+
     '<span><button class="iconbtn" onclick="toggleHomework(\''+id+'\','+i+')">'+(hw.done?'בטל סיום':'סמן בוצע')+'</button> '+
     '<button class="iconbtn" onclick="remindHomework(\''+id+'\','+i+')">💬 תזכורת</button></span></div>').join('')
    :'<p class="mut">אין שיעורי בית.</p>')+
   '<label class="f">מטלה חדשה</label><input id="hw_text" placeholder="למשל: לקרוא את הטקסט ולענות על שאלות 1–4">'+
   '<label class="f">תאריך יעד</label><input id="hw_due" type="date" value="'+localISO(new Date(Date.now()+7*864e5))+'">'+
   '<div class="row" style="margin-top:14px"><button class="btn grow" onclick="addHomework(\''+id+'\')">הוסף</button>'+
   '<button class="btn ghost" onclick="closeModal();render()">סגור</button></div>',{kind:'homework'});
}
function addHomework(id){
  const s=state.students.find(x=>x.id===id);const text=$('#hw_text').value.trim();
  if(!text){toast('הזיני מטלה');return;}
  s.homework.unshift({id:uid(),text:text,due:$('#hw_due').value,done:false});
  save();homeworkModal(id);
}
function toggleHomework(id,i){
  const s=state.students.find(x=>x.id===id);s.homework[i].done=!s.homework[i].done;
  save();homeworkModal(id);
}
function remindHomework(id,i){
  const s=state.students.find(x=>x.id===id),hw=s.homework[i];
  waTo(s.waPhone||s.parentPhone,'שלום '+s.name+' 🌸 תזכורת לשיעורי הבית בלשון: '+hw.text+' (עד '+hw.due+'). בהצלחה!');
}
const NOTE_TEMPLATES=['עבדנו על הבנת הנקרא: קריאה, איתור מידע והסקת מסקנות. התקדמות יפה ב…',
 'כתבנו חיבור לפי מתכנן: פתיחה, גוף וסיום. להתמקד בשיעור הבא ב…',
 'תרגלנו ידע לשוני: … הייתה שליטה טובה ב…',
 'קריאה בקול ושטף: … מילים לדקה. להמשיך לתרגל בבית 10 דקות ביום.',
 'הכתבה וכתיב: עבדנו על מילים קשות. לחזור על בנק המילים.'];
function addLesson(id){
  const s=state.students.find(x=>x.id===id);if(!s)return;
  showModal('<h2 style="margin-top:0">שיעור עם '+esc(s.name)+'</h2>'+
   '<label class="f">תאריך</label><input id="ls_date" type="date" value="'+localISO()+'">'+
   '<label class="f">תבנית מהירה</label><div class="chips">'+
   NOTE_TEMPLATES.map((t,i)=>'<button class="chip" onclick="document.getElementById(\'ls_note\').value=NOTE_TEMPLATES['+i+']">תבנית '+(i+1)+'</button>').join('')+'</div>'+
   '<label class="f">מה עשינו / התקדמות</label><textarea id="ls_note" rows="4"></textarea>'+
   '<label class="row"><input type="checkbox" id="ls_paid" style="width:auto"> שולם'+(s.price?' (₪'+s.price+')':'')+'</label>'+
   '<div class="row" style="margin-top:14px"><button class="btn grow" onclick="saveLesson(\''+id+'\')">שמור שיעור</button>'+
   '<button class="btn ghost" onclick="closeModal()">ביטול</button></div>');
}
function saveLesson(id){
  const s=state.students.find(x=>x.id===id);if(!s)return;
  if(!s.lessons)s.lessons=[];
  s.lessons.unshift({date:$('#ls_date').value,note:$('#ls_note').value,paid:$('#ls_paid').checked,price:s.price||''});
  save();closeModal();toast('השיעור נרשם ✓');render();
}
function studentHistory(id){
  const s=state.students.find(x=>x.id===id);if(!s)return;
  const fills=fillsForStudent(s);
  const unpaidSum=(s.lessons||[]).filter(l=>!l.paid).reduce((a,l)=>a+lessonPrice(s,l),0);
  showModal('<h2 style="margin-top:0">'+esc(s.name)+' — היסטוריה ותשלומים</h2>'+
   (unpaidSum?'<div class="alert">סך הכול טרם שולם: <b>₪'+unpaidSum+'</b></div>':'')+
   '<h3>שיעורים</h3>'+((s.lessons&&s.lessons.length)?s.lessons.map((l,i)=>
     '<div class="row between" style="border-bottom:1px solid var(--line);padding:8px 0"><span><b>'+esc(l.date)+'</b> — '+esc(l.note)+'</span>'+
     '<span><button class="iconbtn'+(l.paid?' on':'')+'" onclick="togglePaid(\''+id+'\','+i+')">'+(l.paid?'✓ שולם':'סמן שולם')+'</button> '+
     '<button class="iconbtn" onclick="toggleLessonCancelled(\''+id+'\','+i+')">'+(l.status==='cancelled'?'↩ התקיים':'בוטל/נדחה')+'</button></span></div>').join('')
    :'<p class="mut">אין שיעורים רשומים.</p>')+
   '<h3>מחוונים</h3>'+(fills.length?fills.map(f=>{const r=rubricById(f.rubricId);
     return '<p><b>'+esc(f.date)+'</b> · '+esc(r?r.title:'מחוון')+' · '+f.total+'/'+f.max+(f.feedback?' · '+esc(f.feedback):'')+'</p>';}).join(''):'<p class="mut">אין מחוונים.</p>')+
   '<button class="btn ghost" onclick="closeModal();render()">סגור</button>',{kind:'history'});
}
function togglePaid(id,i){
  const s=state.students.find(x=>x.id===id);s.lessons[i].paid=!s.lessons[i].paid;
  save();studentHistory(id);
}
function parentUpdate(id){
  const s=state.students.find(x=>x.id===id);if(!s)return;
  const last=(s.lessons||[])[0];
  const fills=fillsForStudent(s);
  const hwOpen=(s.homework||[]).filter(x=>!x.done);
  let t='שלום'+(s.parentName?' '+s.parentName:'')+' 🌸\nעדכון התקדמות בלשון של '+s.name+':\n';
  if(s.goals)t+='🎯 מטרות: '+s.goals+'\n';
  if(last)t+='📝 בשיעור האחרון ('+last.date+'): '+last.note+'\n';
  if(fills.length)t+='📏 הערכה אחרונה: '+fills[0].total+'/'+fills[0].max+(fills[0].feedback?' — '+fills[0].feedback:'')+'\n';
  if(hwOpen.length)t+='📚 שיעורי בית פתוחים: '+hwOpen.map(x=>x.text+' (עד '+x.due+')').join('; ')+'\n';
  t+='תודה ושבת שלום 🌷';
  showModal('<h2 style="margin-top:0">עדכון להורה — '+esc(s.name)+'</h2>'+
   '<textarea id="pu_text" rows="9">'+esc(t)+'</textarea>'+
   '<div class="row" style="margin-top:14px"><button class="btn terra grow" onclick="waTo('+jsArg(s.parentPhone||'')+',document.getElementById(\'pu_text\').value);closeModal()">💬 שלח בוואטסאפ</button>'+
   '<button class="btn ghost" onclick="closeModal()">סגור</button></div>');
}
function printStudentReport(id){
  const s=state.students.find(x=>x.id===id);if(!s)return;
  const fills=fillsForStudent(s);
  showPrint('<h1>דוח התקדמות בלשון — '+esc(s.name)+'</h1>'+
   '<p>כיתה '+GRADE_NAMES[s.grade]+' · רמה: '+esc(s.level)+(s.school?' · '+esc(s.school):'')+' · '+new Date().toLocaleDateString('he-IL')+'</p>'+
   (s.goals?'<h3>מטרות</h3><p>'+esc(s.goals)+'</p>':'')+
   (s.difficulties?'<h3>מוקדי עבודה</h3><p>'+esc(s.difficulties)+'</p>':'')+
   '<h3>שיעורים אחרונים</h3>'+((s.lessons||[]).slice(0,8).map(l=>'<p><b>'+esc(l.date)+'</b> — '+esc(l.note)+'</p>').join('')||'<p>אין</p>')+
   '<h3>הערכות</h3>'+(fills.map(f=>{const r=rubricById(f.rubricId);
     return '<p><b>'+esc(f.date)+'</b> · '+esc(r?r.title:'')+' · '+f.total+'/'+f.max+(f.feedback?' · '+esc(f.feedback):'')+'</p>';}).join('')||'<p>אין</p>')+
   ((s.words&&s.words.length)?'<h3>בנק מילים קשות</h3><p>'+s.words.map(w=>esc(w.word)).join(' · ')+'</p>':'')+'<p class="mut small">הופק בשפה יפה</p>',
   'דוח '+s.name);
}
function bundleForStudent(name){
  state.bundle.student=name;save();setTab('bundle');toast('המקבץ מיועד ל'+name);
}

/* ---------- כלי הוראה לתלמיד ---------- */
const DICTATION={
 'בסיסי':['בית','ספר','ילד','מים','שמש','אמא','אבא','כלב','פרח','עץ'],
 'בינוני':['מחברת','חלון','סיפור','חברות','גינה','מטבח','שעון','דרך','אורח','משפחה'],
 'מתקדם':['אחריות','סבלנות','התרגשות','החלטה','סביבה','תרבות','הצלחה','זיכרון','עתיד','חופש'],
 'חינוך מיוחד מותאם':['אני','אתה','הוא','היא','בית','מים','לחם','ספר','יום','לילה']};
let fluency={start:0,timer:null,words:120};
function studentTools(id){
  const s=state.students.find(x=>x.id===id);if(!s)return;
  if(!s.words)s.words=[];if(!s.errors)s.errors=[];
  const errCounts={};s.errors.forEach(e=>{errCounts[e.type]=(errCounts[e.type]||0)+(+e.count||1);});
  const errMax=Math.max(1,...Object.values(errCounts));
  showModal('<h2 style="margin-top:0">🧰 כלים — '+esc(s.name)+'</h2>'+
   '<h3>⏱️ שטף קריאה</h3>'+fluencyPicker(s)+'<div class="row"><label>מילים בטקסט <input id="fl_words" type="number" value="120" style="width:90px"></label>'+
   '<label>טעויות <input id="fl_err" type="number" value="0" style="width:80px"></label>'+
   '<button class="btn small" id="fl_btn" onclick="fluencyToggle(\''+id+'\')">התחל</button>'+
   '<b id="fl_out"></b></div>'+
   '<h3>✍️ הכתבה ('+esc(s.level)+')</h3><div class="row">'+
   (DICTATION[s.level]||DICTATION['בינוני']).map(w=>'<button class="chip" onclick="speak(\''+w+'\')">🔊 '+w+'</button>').join('')+
   '<button class="iconbtn" onclick="dictateAll(\''+esc(s.level)+'\')">🔊 הקרא הכול לאט</button></div>'+dictationPicker(s)+
   '<h3>🔤 בנק מילים קשות</h3><div class="row">'+
   (s.words.length?s.words.map((w,i)=>'<span class="chip">'+esc(w.word)+' <a href="#" onclick="removeWord(\''+id+'\','+i+');return false">✕</a></span>').join(''):'<span class="mut">אין מילים עדיין</span>')+'</div>'+
   '<div class="row" style="margin-top:8px"><input id="wb_word" placeholder="מילה קשה חדשה" style="flex:1">'+
   '<button class="btn small" onclick="addWord(\''+id+'\')">הוסף</button>'+
   '<button class="iconbtn" onclick="waTo('+jsArg(s.waPhone||s.parentPhone||'')+','+
   jsArg('🔤 מילים לתרגול בבית: '+s.words.map(w=>w.word).join(', '))+')">💬 שלח לתרגול</button></div>'+
   '<h3>📊 סוגי טעויות</h3>'+
   (Object.keys(errCounts).length?Object.entries(errCounts).sort((a,b)=>b[1]-a[1]).map(([t,c])=>
     '<div class="row"><span style="width:150px">'+esc(t)+'</span><div class="progress" style="flex:1"><div style="width:'+Math.round(100*c/errMax)+'%"></div></div><b>'+c+'</b></div>').join('')
    :'<p class="mut">אין רישומי טעויות.</p>')+
   '<div class="row" style="margin-top:8px"><select id="er_type" style="flex:1">'+
   ERROR_TYPES.map(t=>'<option>'+t+'</option>').join('')+'</select>'+
   '<button class="btn small" onclick="addError(\''+id+'\')">＋ רשום טעות</button></div>'+
   '<div class="row" style="margin-top:16px"><button class="btn ghost" onclick="closeModal();render()">סגור</button></div>',{kind:'studentTools'});
}
function stopFluency(){if(fluency.timer)clearInterval(fluency.timer);fluency.timer=null;fluency.start=0;}
function fluencyToggle(id){
  const btn=$('#fl_btn'),out=$('#fl_out');
  if(!fluency.start){
    fluency.start=Date.now();btn.textContent='סיים';
    fluency.timer=setInterval(()=>{if(out)out.textContent=((Date.now()-fluency.start)/1000).toFixed(0)+' שניות';},500);
  }else{
    clearInterval(fluency.timer);
    const secs=(Date.now()-fluency.start)/1000;fluency.start=0;btn.textContent='התחל';
    if(secs<5){out.textContent='';toast('המדידה קצרה מדי — נסי שוב');return;}
    const words=Math.max(0,+$('#fl_words').value||0),err=Math.max(0,Math.min(words,+$('#fl_err').value||0));
    const wpm=Math.round(words/(secs/60)),acc=words?Math.max(0,Math.min(100,Math.round(100*(words-err)/words))):0;
    out.textContent=wpm+' מילים לדקה · דיוק '+acc+'%';
    const s=state.students.find(x=>x.id===id);
    if(s){if(!s.fluency)s.fluency=[];s.fluency.unshift({date:localISO(),wpm:wpm,acc:acc});save();}
    toast('שטף נשמר: '+wpm+' מל״ד, דיוק '+acc+'%');
  }
}
function dictateAll(level){
  const words=DICTATION[level]||DICTATION['בינוני'];
  stopSpeak();
  words.forEach((w,i)=>dictateTimers.push(setTimeout(()=>speak(w),i*2600)));
  toast('מקריאה '+words.length+' מילים לאט…');
}
function addWord(id){
  const s=state.students.find(x=>x.id===id);const w=$('#wb_word').value.trim();
  if(!w)return;s.words.push({word:w});save();studentTools(id);
}
function removeWord(id,i){
  const s=state.students.find(x=>x.id===id);s.words.splice(i,1);save();studentTools(id);
}
function addError(id){
  const s=state.students.find(x=>x.id===id);
  s.errors.push({date:localISO(),type:$('#er_type').value,count:1});
  save();studentTools(id);
}


/* ---------- מאגרים מורחבים 1.3 ---------- */
function fluencyPicker(s){
  const list=(typeof FLUENCY_EXTRA!=='undefined'?FLUENCY_EXTRA:[]).filter(f=>f.grade===s.grade);
  if(!list.length)return '';
  const cur=list.find(f=>f.id===ui.fluId);
  return '<div class="row"><select onchange="ui.fluId=this.value;studentTools(\''+s.id+'\')">'+
   '<option value="">בחרי קטע שטף לכיתה '+GRADE_NAMES[s.grade]+' ('+list.length+')</option>'+
   list.map(f=>'<option value="'+f.id+'"'+(ui.fluId===f.id?' selected':'')+'>'+esc(f.title)+' · '+f.words+' מילים</option>').join('')+'</select></div>'+
   (cur?'<p style="line-height:2;background:var(--card2,#f6f1e7);padding:10px;border-radius:10px">'+esc(cur.text)+'</p>'+
   '<button class="iconbtn" onclick="document.getElementById(\'fl_words\').value='+cur.words+';toast(\'מספר המילים עודכן: '+cur.words+'\')">השתמשי בקטע למדידה</button>':'');
}
function dictationPicker(s){
  const list=(typeof DICTATION_EXTRA!=='undefined'?DICTATION_EXTRA:[]).filter(d=>d.grade===s.grade);
  if(!list.length)return '';
  const cur=list.find(d=>d.id===ui.dictId);
  return '<div class="row" style="margin-top:8px"><select onchange="ui.dictId=this.value;studentTools(\''+s.id+'\')">'+
   '<option value="">רשימות הכתבה לכיתה '+GRADE_NAMES[s.grade]+' ('+list.length+')</option>'+
   list.map(d=>'<option value="'+d.id+'"'+(ui.dictId===d.id?' selected':'')+'>'+esc(d.title)+' · '+esc(d.focus||'')+'</option>').join('')+'</select></div>'+
   (cur?'<div class="row" style="margin-top:6px">'+cur.words.map(w=>'<button class="chip" onclick="speak('+jsArg(w)+')">🔊 '+esc(typeof stripNikud==='function'?stripNikud(w):w)+'</button>').join('')+
   '<button class="iconbtn" onclick="dictateWords('+jsArg(cur.words.join('|'))+')">🔊 הקרא הכול לאט</button></div>':'');
}
function dictateWords(joined){
  stopSpeak();
  joined.split('|').forEach((w,i)=>dictateTimers.push(setTimeout(()=>speak(w),i*2600)));
  toast('מקריאה לאט…');
}
function banksCard(){
  const g=ui.bankGrade||3;
  const vocab=(typeof VOCAB_EXTRA!=='undefined'?VOCAB_EXTRA:[]).filter(v=>v.grade===g);
  const gram=(typeof GRAMMAR_EXTRA!=='undefined'?GRAMMAR_EXTRA:[]).filter(x=>x.grade===g);
  let h='<div class="card"><h2>'+H('מאגרים מורחבים')+'</h2>'+
   '<p class="mut">אוצר מילים וידע לשוני לפי כיתה, עם תשובות והסברים. עוד במאגר: '+
   ((typeof PROMPTS_EXTRA!=='undefined'?PROMPTS_EXTRA.length:0))+' רעיונות כתיבה, '+
   ((typeof DICTATION_EXTRA!=='undefined'?DICTATION_EXTRA.length:0))+' רשימות הכתבה, '+
   ((typeof FLUENCY_EXTRA!=='undefined'?FLUENCY_EXTRA.length:0))+' קטעי שטף ו־'+
   ((typeof RUBRICS_EXTRA!=='undefined'?RUBRICS_EXTRA.length:0))+' מחוונים נוספים.</p>'+
   '<div class="chips">'+[1,2,3,4,5,6].map(x=>'<button class="chip'+(g===x?' on':'')+'" onclick="ui.bankGrade='+x+';render()">'+GRADE_NAMES[x]+'</button>').join('')+'</div>';
  h+='<h3>🔤 אוצר מילים — כיתה '+GRADE_NAMES[g]+'</h3>'+vocab.map(v=>
    '<p><b>'+esc(v.topic)+':</b> '+v.words.map(w=>'<span class="chip" title="'+esc(w[1])+'" onclick="toast('+jsArg(w[0]+' — '+w[1])+')">'+esc(w[0])+'</span>').join(' ')+'</p>').join('');
  h+='<h3>✏️ ידע לשוני — כיתה '+GRADE_NAMES[g]+' ('+gram.length+' תרגילים)</h3>'+gram.map(x=>
    '<div class="doc"><span class="badge teal">'+esc(x.topic)+'</span><p style="margin:8px 0">'+esc(x.text)+'</p>'+
    (x.options?'<div class="chips">'+x.options.map(o=>'<button class="chip" onclick="toast('+jsArg(o===x.answer?'נכון! ✓ '+x.explain:'לא בדיוק — נסי שוב')+')">'+esc(o)+'</button>').join('')+'</div>':'')+
    '<div class="acts"><button class="iconbtn" onclick="ui.grammarShow[\''+x.id+'\']=!ui.grammarShow[\''+x.id+'\'];render()">'+(ui.grammarShow[x.id]?'הסתר תשובה':'הצג תשובה')+'</button></div>'+
    (ui.grammarShow[x.id]?'<p class="mut">תשובה: <b>'+esc(x.answer)+'</b>'+(x.explain?' · '+esc(x.explain):'')+'</p>':'')+'</div>').join('');
  return h+'</div>';
}

/* ---------- עוד: ספרייה אישית, רעיונות, התאמות, הגדרות ---------- */
function viewMore(){
  const s=state.settings;
  let h='<div class="card"><h2>'+H('הספרייה שלי')+'</h2>'+
   '<p class="mut">מסמכים משלך: צילום, קובץ PDF או טקסט. נשמרים במכשיר, עם תגיות כיתה/רמה/סוג, ואפשר להוסיף למקבץ, להדפיס ולשתף.</p>'+
   '<div class="row"><label class="btn small" style="cursor:pointer">📎 העלאת קובץ / תמונה<input type="file" accept="application/pdf,image/*,.txt" hidden onchange="uploadMine(this)"></label>'+
   '<button class="btn small terra" onclick="addMineText()">✍️ טקסט חדש</button></div>'+
   ((state.mine||[]).length?state.mine.map(d=>'<div class="row between" style="border-bottom:1px solid var(--line);padding:9px 0">'+
     '<span><b>'+esc(d.title)+'</b> <span class="mut small">כיתה '+GRADE_NAMES[d.grade]+' · '+esc(d.level)+'</span></span>'+
     '<span><button class="iconbtn" onclick="openMine(\''+d.id+'\')">פתח</button> '+
     '<button class="iconbtn" onclick="toggleBundle(\''+d.id+'\');render()">'+(inBundle(d.id)?'✓ במקבץ':'＋ מקבץ')+'</button> '+
     '<button class="iconbtn" onclick="deleteMine(\''+d.id+'\')">מחק</button></span></div>').join('')
    :'<p class="mut">עדיין אין מסמכים אישיים.</p>')+'</div>';

  h+='<div class="card"><h2>'+H('רעיונות לכתיבה')+'</h2>'+
   '<div class="chips"><button class="chip'+(!ui.promptGrade?' on':'')+'" onclick="ui.promptGrade=0;render()">הכול</button>'+
   [1,2,3,4,5,6].map(g=>'<button class="chip'+(ui.promptGrade===g?' on':'')+'" onclick="ui.promptGrade='+g+';render()">'+GRADE_NAMES[g]+'</button>').join('')+'</div>'+
   PROMPTS.concat(typeof PROMPTS_EXTRA!=='undefined'?PROMPTS_EXTRA:[]).filter(p=>!ui.promptGrade||p.g.includes(ui.promptGrade)).map((p,i)=>
    '<div class="doc"><div class="row"><span class="badge terra">'+esc(p.genre)+'</span>'+
    '<span class="badge teal">כיתות '+p.g.map(g=>GRADE_NAMES[g]).join(', ')+'</span></div>'+
    '<p style="margin:8px 0">'+esc(p.text)+'</p>'+
    '<div class="acts"><button class="iconbtn" onclick="speak('+jsArg(p.text)+')">🔊 הקראה</button>'+
    '<button class="iconbtn" onclick="planner('+jsArg(p.genre)+')">🧭 מתכנן חיבור</button>'+
    '<button class="iconbtn" onclick="waShare('+jsArg('✍️ מטלת כתיבה: '+p.text)+')">💬 וואטסאפ</button></div></div>').join('')+'</div>';

  h+=banksCard();
  h+='<div class="card"><h2>התאמות חינוך מיוחד ונגישות</h2>'+
   '<label class="f">גודל גופן</label><input type="range" min="0.9" max="1.5" step="0.05" value="'+s.fontScale+'" oninput="state.settings.fontScale=+this.value;save();applySettings()">'+
   '<label class="f">מרווח שורות</label><input type="range" min="1.3" max="2.1" step="0.05" value="'+s.lineSpace+'" oninput="state.settings.lineSpace=+this.value;save();applySettings()">'+
   '<div class="chips">'+
   '<button class="chip'+(s.nikud?' on':'')+'" onclick="state.settings.nikud=!state.settings.nikud;save();render()">ניקוד לכותרות</button>'+
   '<button class="chip'+(s.contrast?' on':'')+'" onclick="state.settings.contrast=!state.settings.contrast;save();render()">ניגודיות גבוהה</button>'+
   '<button class="chip'+(s.calm?' on':'')+'" onclick="state.settings.calm=!state.settings.calm;save();render()">מצב רגוע (פחות סינונים)</button>'+
   '<button class="chip'+(s.theme==='dark'?' on':'')+'" onclick="state.settings.theme=state.settings.theme===\'dark\'?\'light\':\'dark\';save();render()">מצב כהה</button></div>'+
   '<p class="mut small">בקריאת טקסט אישי יש סרגל קריאה שמדגיש שורה אחר שורה והקראה בעברית.</p></div>';

  h+=(typeof coverageCard==='function'?coverageCard():'');
  h+=(typeof pinCard==='function'?pinCard():'');
  h+='<div class="card"><h2>גיבוי ופרטיות</h2>'+
   '<p class="mut">כל הנתונים במכשיר בלבד. גיבוי JSON כולל תלמידים, מקבצים, מחוונים ומטא־דאטה של מסמכים אישיים — לא את הקבצים עצמם ולא את מפתח Gemini. <b>הקובץ מכיל נתוני קטינים — שמרי אותו במקום בטוח.</b></p>'+
   '<div class="row"><button class="btn small" onclick="exportBackup()">ייצוא גיבוי</button>'+
   '<label class="btn small ghost" style="cursor:pointer">ייבוא גיבוי<input type="file" accept="application/json" hidden onchange="importBackup(this)"></label></div></div>';

  h+='<div class="card"><h2>אודות ועדכונים</h2>'+
   '<p class="mut">שפה יפה · גרסה '+APP_VERSION+'<br>'+
   'מקורות: <a href="#" onclick="openExternal(\'https://rama.gov.il/tools\');return false">מאגר כלי הערכה פנימיים של ראמ״ה</a> · '+
   '<a href="#" onclick="openExternal(\'https://rama.gov.il/field/language\');return false">כלי שפת־אם בראמ״ה</a>.<br>'+
   'במאגר שתי לשוניות: טקסטים מקוריים של האפליקציה לקריאה בתוכה (מותאמים לתוכנית הלימודים, לא של משרד החינוך), וקטלוג קישורים למקורות הרשמיים של ראמ״ה.</p>'+
   '<label class="f">כתובת version.json</label><input dir="ltr" style="text-align:left" value="'+esc(s.versionUrl||DEFAULT_VERSION_URL)+'" onchange="if(validUpdateUrl(this.value.trim())){state.settings.versionUrl=this.value.trim();save();}else{toast(\'מטעמי אבטחה מותרת רק כתובת העדכונים הרשמית\');render();}">'+
   '<div class="row" style="margin-top:10px"><button class="btn small" onclick="checkUpdate()">בדוק עדכון</button><button class="btn small" onclick="shareApk()">שתף את האפליקציה</button></div>'+
   '<div id="updateStatus" style="margin-top:8px"></div>'+
   '<p class="mut" id="updateDiag" style="margin-top:8px;font-size:12.5px">'+esc(updateDiagText())+'</p></div>';
  return h;
}
function planner(genre){
  showModal('<h2 style="margin-top:0">מתכנן חיבור — '+esc(genre)+'</h2>'+
   LEVELS.map(l=>'<h3>'+l+'</h3><ol>'+SCAFFOLDS[l].map(x=>'<li>'+esc(x)+'</li>').join('')+'</ol>').join('')+
   '<div class="row"><button class="btn terra" onclick="waShare('+
   jsArg('🧭 מתכנן חיבור ('+genre+'):\n'+SCAFFOLDS['בינוני'].join('\n'))+')">💬 שלח לתלמיד</button>'+
   '<button class="btn ghost" onclick="closeModal()">סגור</button></div>');
}
async function uploadMine(input){
  const f=input.files&&input.files[0];if(!f)return;
  const id=uid();
  try{
    await idbPut(id,f);
    state.mine.unshift({id:id,title:f.name.replace(/\.[^.]+$/,''),grade:3,level:'בינוני',type:'סיפורי',
      skill:'הבעה בכתב',fileName:f.name,mime:f.type,text:'',rubric:'rub-story'});
    save();toast('המסמך נוסף לספרייה ✓');render();editMine(id);
  }catch(e){toast('ההעלאה נכשלה: '+e.message);}
  input.value='';
}
function addMineText(){
  const id=uid();
  state.mine.unshift({id:id,title:'טקסט חדש',grade:3,level:'בינוני',type:'סיפורי',skill:'הבנת הנקרא',text:'',rubric:'rub-reading'});
  save();editMine(id);
}
function editMine(id){
  const d=state.mine.find(x=>x.id===id);if(!d)return;
  showModal('<h2 style="margin-top:0">עריכת מסמך אישי</h2>'+
   '<label class="f">כותרת</label><input id="mn_title" value="'+esc(d.title)+'">'+
   '<div class="grid2"><div><label class="f">כיתה</label><select id="mn_grade">'+
   [1,2,3,4,5,6].map(g=>'<option value="'+g+'"'+(d.grade===g?' selected':'')+'>'+GRADE_NAMES[g]+'</option>').join('')+'</select></div>'+
   '<div><label class="f">רמה</label><select id="mn_level">'+LEVELS.map(l=>'<option'+(d.level===l?' selected':'')+'>'+l+'</option>').join('')+'</select></div></div>'+
   '<div class="grid2"><div><label class="f">סוג</label><select id="mn_type">'+TYPES.map(t=>'<option'+(d.type===t?' selected':'')+'>'+t+'</option>').join('')+'</select></div>'+
   '<div><label class="f">מיומנות</label><select id="mn_skill">'+SKILLS.map(t=>'<option'+(d.skill===t?' selected':'')+'>'+t+'</option>').join('')+'</select></div></div>'+
   '<label class="f">טקסט (אם זה מסמך טקסט)</label><textarea id="mn_text" rows="7" placeholder="הדביקי או כתבי את הטקסט כאן">'+esc(d.text||'')+'</textarea>'+
   '<div class="row" style="margin-top:14px"><button class="btn grow" onclick="saveMine(\''+id+'\')">שמור</button>'+
   '<button class="btn ghost" onclick="closeModal();render()">ביטול</button></div>');
}
function saveMine(id){
  const d=state.mine.find(x=>x.id===id);if(!d)return;
  d.title=$('#mn_title').value.trim()||'ללא כותרת';d.grade=+$('#mn_grade').value;
  d.level=$('#mn_level').value;d.type=$('#mn_type').value;d.skill=$('#mn_skill').value;
  d.text=$('#mn_text').value;
  d.rubric=d.skill==='הבעה בכתב'?(d.type==='טיעוני'?'rub-argument':d.type==='מידעי'?'rub-info':'rub-story'):'rub-reading';
  save();closeModal();toast('נשמר ✓');render();
}
async function deleteMine(id){
  if(!confirm('למחוק את המסמך מהספרייה האישית?'))return;
  state.mine=state.mine.filter(x=>x.id!==id);
  state.bundle.items=state.bundle.items.filter(i=>i.id!==id);
  await idbDel(id);save();render();toast('נמחק');
}
let readerLines=[],readerIdx=0;
async function openMine(id){
  const d=docById(id);if(!d)return;touchRecent(id);
  let body='';
  if(d.text){
    readerLines=d.text.split(/\n+/).filter(x=>x.trim());readerIdx=0;
    body='<div class="reader" id="readerBox">'+readerHtml()+'</div>'+
     '<div class="row" style="margin-top:10px"><button class="iconbtn" onclick="readerMove(-1)">⬆ שורה קודמת</button>'+
     '<button class="iconbtn" onclick="readerMove(1)">⬇ שורה הבאה</button>'+
     '<button class="iconbtn" onclick="speak(readerLines[readerIdx]||\'\')">🔊 הקרא שורה</button>'+
     '<button class="iconbtn" onclick="speak('+jsArg(d.text)+')">🔊 הקרא הכול</button>'+
     '<button class="iconbtn" onclick="stopSpeak()">⏹ עצור הקראה</button></div>';
  }else if(d.fileName){
    body='<p class="mut">קובץ: '+esc(d.fileName)+'</p><div id="mineFileBox"><p class="mut">טוען…</p></div>';
  }else body='<p class="mut">אין תוכן במסמך. ערכי אותו והוסיפי טקסט או קובץ.</p>';
  showModal('<h2 style="margin-top:0">'+esc(d.title)+'</h2>'+
   '<div class="row"><span class="badge teal">כיתה '+GRADE_NAMES[d.grade]+'</span><span class="badge terra">'+esc(d.type)+'</span>'+
   '<span class="badge gold">'+esc(d.level)+'</span></div><div style="margin-top:12px">'+body+'</div>'+
   '<div class="row" style="margin-top:14px"><button class="iconbtn" onclick="toggleBundle(\''+id+'\');closeModal();render()">'+(inBundle(id)?'הסר מהמקבץ':'＋ למקבץ')+'</button>'+
   '<button class="iconbtn" onclick="editMine(\''+id+'\')">✏️ עריכה</button>'+
   '<button class="iconbtn" onclick="printMine(\''+id+'\')">🖨️ הדפסה</button>'+
   '<button class="iconbtn" onclick="waShare('+jsArg('📚 '+d.title+'\n'+(d.text||d.fileName||''))+')">💬 וואטסאפ</button>'+
   (d.fileName?'<button class="iconbtn" onclick="downloadMineFile(\''+id+'\')">⬇️ הורד קובץ</button>':'')+
   '<button class="btn ghost" onclick="closeModal()">סגור</button></div>',{kind:'mine'});
  if(d.fileName&&!d.text){
    try{
      const f=await idbGet(id);
      const box=$('#mineFileBox');
      if(f&&box){
        const url=URL.createObjectURL(f);
        box.innerHTML=(f.type&&f.type.startsWith('image/'))
          ?'<img src="'+url+'" style="width:100%;border-radius:14px">'
          :'<p><a href="'+url+'" download="'+esc(d.fileName)+'">⬇️ הורדת הקובץ</a></p>'+
           (f.type==='application/pdf'?'<iframe src="'+url+'" style="width:100%;height:55vh;border:1px solid var(--line);border-radius:14px"></iframe>':'');
      }else if(box)box.innerHTML='<p class="mut">הקובץ לא נמצא במכשיר.</p>';
    }catch(e){}
  }
}
async function downloadMineFile(id){
  const d=docById(id);if(!d)return;
  try{const f=await idbGet(id);
    if(!f){toast('הקובץ לא נמצא במכשיר');return;}
    const buf=new Uint8Array(await f.arrayBuffer());
    const b=bridge();
    if(b&&b.saveTextFile){
      const r=b.saveTextFile(d.fileName||'file',f.type||'application/octet-stream',bytesToB64(buf));
      toast(r&&String(r).startsWith('ok')?'הקובץ נשמר בהורדות ✓':'השמירה נכשלה');
    }else toast('הורדה זמינה באפליקציית האנדרואיד');
  }catch(e){toast('ההורדה נכשלה');}
}
function readerHtml(){
  return readerLines.map((l,i)=>i===readerIdx?'<span class="hl">'+esc(l)+'</span>':esc(l)).join('\n');
}
function readerMove(dir){
  readerIdx=Math.max(0,Math.min(readerLines.length-1,readerIdx+dir));
  const box=$('#readerBox');if(box)box.innerHTML=readerHtml();
}
function printMine(id){
  const d=docById(id);if(!d)return;
  showPrint('<h1>'+esc(d.title)+'</h1><p>כיתה '+GRADE_NAMES[d.grade]+' · '+esc(d.type)+' · '+esc(d.level)+'</p>'+
   (d.text?'<div style="font-size:19px;line-height:1.9;white-space:pre-wrap">'+esc(d.text)+'</div>'
          :'<p>קובץ מצורף: '+esc(d.fileName||'')+' (להדפסת הקובץ עצמו פתחי אותו מהספרייה)</p>')+
   (d.rubric&&rubricById(d.rubric)?'<hr>'+rubricPrintHtml(rubricById(d.rubric),null):''),d.title);
}
function exportBackup(){
  const data={app:'lashonbayit',version:APP_VERSION,exportedAt:new Date().toISOString(),
    favs:state.favs,used:state.used,bundles:state.bundles,mine:state.mine,students:state.students,
    rubricFills:state.rubricFills,customRubrics:state.customRubrics,exams:state.exams,graded:state.graded,tahi:state.tahi,
    settings:Object.assign({},state.settings,{geminiKey:''})};
  const name='lashonbayit-backup-'+localISO()+'.json';
  const text=JSON.stringify(data,null,1);
  const b=bridge();
  if(b&&b.saveTextFile){
    const r=b.saveTextFile(name,'application/json',btoa(unescape(encodeURIComponent(text))));
    toast(r&&String(r).startsWith('ok')?'הגיבוי נשמר בהורדות ✓':'השמירה נכשלה');
  }else{
    const a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob([text],{type:'application/json'}));
    a.download=name;a.click();toast('הגיבוי יוצא ✓');
  }
}
async function importBackup(input){
  const f=input.files&&input.files[0];if(!f)return;
  try{
    const data=JSON.parse(await f.text());
    if(data.app!=='lashonbayit')throw new Error('קובץ לא מתאים');
    if(!confirm('לייבא גיבוי? הנתונים הנוכחיים יוחלפו.'))return;
    const keepKey=state.settings.geminiKey;
    ['favs','used','bundles','mine','students','rubricFills','customRubrics','exams','graded','tahi','settings'].forEach(k=>{
      if(data[k]!=null)state[k]=data[k];});
    state=normalizeState(state);
    if(keepKey)state.settings.geminiKey=keepKey; /* הגיבוי לא מכיל מפתח — לא מוחקים את הקיים */
    save();toast('הגיבוי יובא ✓');render();
  }catch(e){toast('ייבוא נכשל: '+e.message);}
  input.value='';
}

/* ---------- עדכונים מ־GitHub ---------- */
async function sha256Hex(bytes){
  const d=await crypto.subtle.digest('SHA-256',bytes);
  return [...new Uint8Array(d)].map(b=>b.toString(16).padStart(2,'0')).join('');
}
let pendingUpdate=null;
const UPDATE_PREFIX='https://raw.githubusercontent.com/hillelitzkovitz-source/Hillel-Apps/main/lashon/';
function validUpdateUrl(u){return typeof u==='string'&&u.trim().startsWith(UPDATE_PREFIX);}
function updateUrl(){const u=state.settings&&state.settings.versionUrl;return validUpdateUrl(u)?u.trim():DEFAULT_VERSION_URL;}
/* כתובת שמורה ריקה/ישנה/לא רשמית לא תשבור את הבדיקה בשקט — חוזרים לברירת המחדל הרשמית */
try{if(state.settings&&state.settings.versionUrl&&!validUpdateUrl(state.settings.versionUrl))state.settings.versionUrl=DEFAULT_VERSION_URL;}catch(e){}
const UPDATE_DIAG_KEY='lashonbayit_update_diag_v1';
const UPDATE_RESUME_MS=60*60*1000; /* בדיקה חוזרת בחזרה לאפליקציה אם עברה שעה */
let updateColdDone=false,updatePending=false,updateInFlight=false,updateRetryTimer=null;
function updateLocked(){return !!window.__pinLocked;}
function readUpdateDiag(){try{const d=JSON.parse(localStorage.getItem(UPDATE_DIAG_KEY)||'null');return d&&typeof d==='object'?d:null;}catch(e){return null;}}
function writeUpdateDiag(patch){try{const d=Object.assign({},readUpdateDiag()||{},patch);localStorage.setItem(UPDATE_DIAG_KEY,JSON.stringify(d));refreshUpdateDiagLine();return d;}catch(e){return null;}}
function updateDiagText(){const d=readUpdateDiag();if(!d||!d.t)return 'בדיקת עדכון אחרונה: טרם בוצעה';
  const when=new Date(d.t).toLocaleString('he-IL',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});
  const res=d.result==='update'?'נמצא עדכון'+(d.remoteName?' '+d.remoteName:'')+(d.remoteCode?' (קוד '+d.remoteCode+')':'')
    :d.result==='current'?'הגרסה עדכנית'+(d.remoteCode?' (קוד מרוחק '+d.remoteCode+')':'')
    :d.result==='error'?'הבדיקה נכשלה'+(d.error?' ('+d.error+')':''):'הבדיקה בוצעה';
  return 'בדיקת עדכון אחרונה: '+when+' · '+res;}
function refreshUpdateDiagLine(){const el=document.getElementById('updateDiag');if(el)el.textContent=updateDiagText();}
async function fetchVersionJson(){
  const url=updateUrl();
  const ctrl=(typeof AbortController!=='undefined')?new AbortController():null;
  const timer=ctrl?setTimeout(()=>{try{ctrl.abort();}catch(e){}},10000):null;
  try{
    const r=await fetch(url+(url.includes('?')?'&':'?')+'t='+Date.now(),{cache:'no-store',signal:ctrl?ctrl.signal:undefined});
    if(!r.ok)throw new Error('HTTP '+r.status);
    return await r.json();
  }finally{if(timer)clearTimeout(timer);}
}
function scheduleUpdateRetry(){
  if(updateRetryTimer)return; /* ניסיון חוזר אחד בלבד לכל רצף בדיקה */
  const run=()=>{if(updateRetryTimer){clearTimeout(updateRetryTimer);updateRetryTimer=null;}
    window.removeEventListener('online',run);
    if(updateLocked()){updatePending=true;return;}
    runAutoUpdateCheck('retry',true);};
  updateRetryTimer=setTimeout(run,18000);
  window.addEventListener('online',run);
}
async function runAutoUpdateCheck(source,isRetry){
  if(updateInFlight)return;
  if(updateLocked()){updatePending=true;return;}
  updateInFlight=true;updatePending=false;
  const started=Date.now();
  try{
    const v=await fetchVersionJson();
    const remoteCode=+v.versionCode||0,has=remoteCode>APP_VERSION_CODE;
    writeUpdateDiag({t:started,result:has?'update':'current',remoteCode:remoteCode,remoteName:v.versionName||'',error:'',source:source||'auto'});
    if(has&&!updateLocked())showUpdatePopup(v);
    else if(has)updatePending=true; /* ננעל במהלך הבדיקה — החלון יוצג אחרי פתיחה, בבדיקה חוזרת */
  }catch(e){
    writeUpdateDiag({t:started,result:'error',error:String((e&&e.message)||e),source:source||'auto'});
    if(!isRetry)scheduleUpdateRetry();
  }finally{updateInFlight=false;}
}
function updateDue(){const d=readUpdateDiag();return !d||!d.t||(Date.now()-d.t>UPDATE_RESUME_MS);}
/* בדיקה בהפעלה (אחרי פתיחת PIN אם יש) ובחזרה לאפליקציה אם עברה שעה מהבדיקה האחרונה.
   אם נעול — לא שורפים את הבדיקה: מסמנים ממתין ובודקים מיד אחרי הפתיחה. */
async function autoCheckUpdate(){
  if(updateLocked()){updatePending=true;return;}
  if(!updateColdDone||updatePending){updateColdDone=true;updatePending=false;await runAutoUpdateCheck('launch');return;}
  if(updateDue())await runAutoUpdateCheck('resume');
}
window.__onAppResume=function(){
  if(updateLocked()){if(!updateColdDone||updateDue())updatePending=true;return;}
  if(!updateColdDone){updateColdDone=true;runAutoUpdateCheck('resume');return;}
  if(updateDue())runAutoUpdateCheck('resume');
};
function showUpdatePopup(v){
  pendingUpdate=v;
  showModal('<h2 style="margin-top:0">יש עדכון זמין</h2>'+
   '<p><b>גרסה '+esc(v.versionName||'')+'</b> (הגרסה שלך: '+APP_VERSION+')</p>'+
   (v.changelog?'<p class="mut">'+esc(v.changelog)+'</p>':'')+
   (v.mandatory?'<div class="alert">זהו עדכון חובה — יש לעדכן כדי להמשיך.</div>':'')+
   '<p class="mut">ההורדה תאומת ב־SHA-256, ואנדרואיד יבקש אישור להתקנה מעל הקיים. הנתונים נשמרים.</p>'+
   '<div class="row" style="margin-top:14px"><button class="btn grow" id="dlUpdateBtn" onclick="downloadUpdate()">עדכן עכשיו</button>'+
   (v.mandatory?'':'<button class="btn ghost" onclick="closeModal()">אחר כך</button>')+'</div>'+
   '<div id="updateProgress" style="margin-top:8px"></div>',
   {kind:'update',mandatory:!!v.mandatory});
}
function updateStatus(html){const el=$('#updateStatus');if(el)el.innerHTML=html;}
async function checkUpdate(){
  updateStatus('<p class="mut">בודק גרסה חדשה…</p>');
  const started=Date.now();
  try{
    const v=await fetchVersionJson();
    writeUpdateDiag({t:started,result:((+v.versionCode||0)>APP_VERSION_CODE)?'update':'current',remoteCode:+v.versionCode||0,remoteName:v.versionName||'',error:'',source:'manual'});
    if(!((v.versionCode||0)>APP_VERSION_CODE)){
      pendingUpdate=null;updateStatus('<p class="mut">הגרסה שלך עדכנית ('+APP_VERSION+') ✓</p>');toast('הגרסה עדכנית ✓');return;}
    pendingUpdate=v;
    updateStatus('<p><b>יש גרסה חדשה: '+esc(v.versionName||'')+'</b>'+(v.mandatory?' (עדכון חובה)':'')+
     (v.changelog?'<br>'+esc(v.changelog):'')+'</p>'+
     '<button class="btn small" id="dlUpdateBtn" onclick="downloadUpdate()">הורד והתקן</button><div id="updateProgress"></div>');
  }catch(e){writeUpdateDiag({t:started,result:'error',error:String((e&&e.message)||e),source:'manual'});updateStatus('<p class="mut">בדיקת העדכון נכשלה ('+esc(e.message)+'). בדקי חיבור ונסי שוב.</p>');}
}
function b64ToBytes(b64){const bin=atob(b64.replace(/\s+/g,''));const out=new Uint8Array(bin.length);
  for(let i=0;i<bin.length;i++)out[i]=bin.charCodeAt(i);return out;}
function bytesToB64(bytes){let bin='';const CH=0x8000;
  for(let i=0;i<bytes.length;i+=CH)bin+=String.fromCharCode.apply(null,bytes.subarray(i,i+CH));return btoa(bin);}
/* ---------- הורדת עדכון: אחוזים אמיתיים לפי bytes, timeout לכל חלק, ניסיון חוזר ---------- */
let updBusy=false;
const updYield=()=>new Promise(r=>setTimeout(r,0));
function updSetBtns(btns,d){btns.forEach(b=>{if(b)b.disabled=d;});}
function updShowError(prog,msg,retryFn){
  if(!prog)return;
  prog.innerHTML='<p style="margin:8px 0;line-height:1.6">העדכון נכשל: '+esc(msg)+'<br>בדוק חיבור לאינטרנט ונסה שוב.</p>'+
   '<div style="display:flex;gap:8px;margin-top:8px"><button class="btn small" onclick="'+retryFn+'()">נסה שוב</button>'+
   '<button class="btn ghost small" onclick="updCloseErr()">סגור</button></div>';
}
async function updFetchPart(url,onBytes){
  /* חלק אחד: streaming reader + content-length. 60 שניות בלי התקדמות = abort, ואז ניסיון חוזר אחד. */
  let lastErr=null;
  for(let attempt=0;attempt<2;attempt++){
    const ctrl=(typeof AbortController!=='undefined')?new AbortController():null;
    let timer=null,received=0;
    const arm=()=>{if(timer)clearTimeout(timer);if(ctrl)timer=setTimeout(()=>{try{ctrl.abort();}catch(e){}},60000);};
    try{
      arm();
      const r=await fetch(url+(url.includes('?')?'&':'?')+'t='+Date.now(),
        {cache:'no-store',signal:ctrl?ctrl.signal:undefined});
      if(!r.ok)throw new Error('הורדה נכשלה (HTTP '+r.status+')');
      const total=parseInt(r.headers.get('content-length')||'',10)||0;
      onBytes(0,total,attempt);
      if(r.body&&r.body.getReader){
        const reader=r.body.getReader(),dec=new TextDecoder(),chunks=[];
        for(;;){
          const res=await reader.read();
          if(res.done)break;
          received+=res.value.length;arm();
          chunks.push(dec.decode(res.value,{stream:true}));
          onBytes(received,total,attempt);
        }
        chunks.push(dec.decode());
        if(timer)clearTimeout(timer);
        return chunks.join('');
      }
      const t=await r.text();
      if(timer)clearTimeout(timer);
      onBytes(t.length,total||t.length,attempt);
      return t;
    }catch(e){
      if(timer)clearTimeout(timer);
      lastErr=(e&&e.name==='AbortError')?new Error('ההורדה נתקעה — לא התקבלו נתונים במשך דקה'):e;
      onBytes(0,0,attempt);
      if(attempt===0)await new Promise(r=>setTimeout(r,800));
    }
  }
  throw lastErr||new Error('ההורדה נכשלה');
}
async function updDownloadParts(urls,setProg){
  /* אחוז אמיתי: bytes שהתקבלו חלקי סך משוער לפי גודל החלקים (content-length של חלק מלא × מספר החלקים,
     מתעדכן ככל שחלקים מסתיימים). לא יורד אחורה, ולא מגיע ל־100 לפני הסוף. */
  const texts=[];let completed=0,knownPart=0,shown=0;
  setProg(0,'מוריד עדכון… 0%');
  for(let i=0;i<urls.length;i++){
    const text=await updFetchPart(urls[i],(received,total,attempt)=>{
      if(total>knownPart)knownPart=total;
      let pct;
      if(knownPart>0){
        const estTotal=completed+Math.max(total,received)+(urls.length-i-1)*knownPart;
        pct=Math.min(99,Math.floor(100*(completed+received)/Math.max(estTotal,1)));
      }else pct=Math.min(99,Math.floor(100*i/urls.length));
      if(pct<shown)pct=shown;shown=pct;
      setProg(pct,'מוריד עדכון… '+pct+'%'+(urls.length>1?' (חלק '+(i+1)+' מתוך '+urls.length+')':'')+(attempt?' — ניסיון חוזר':''));
    });
    texts.push(text);completed+=text.length;
    await updYield();
  }
  setProg(100,'מוריד עדכון… 100%');
  return texts.join('');
}
async function updB64ToBytes(clean,setProg){
  /* פענוח ב־chunks מיושרים ל־4 (199996), עם אחוזים ו־yield כדי לא להקפיא את הממשק */
  const CH=199996;
  const pad=clean.endsWith('==')?2:(clean.endsWith('=')?1:0);
  const out=new Uint8Array(Math.max(0,Math.floor(clean.length/4)*3-pad));
  let off=0;
  for(let i=0;i<clean.length;i+=CH){
    const bin=atob(clean.slice(i,i+CH));
    for(let j=0;j<bin.length;j++)out[off++]=bin.charCodeAt(j);
    const pct=Math.min(100,Math.round(100*Math.min(i+CH,clean.length)/clean.length));
    setProg(pct,'מאמת את הקובץ… '+pct+'%');
    await updYield();
  }
  return out;
}
async function updWriteApk(b,name,clean,setProg){
  /* כתיבה ל־bridge ב־chunks מיושרים ל־4 (199996) מתוך ה־base64 הנקי מרווחים, עם אחוזים ו־yield */
  const CH=199996;
  if(b.beginApk(name)!=='ok')throw new Error('לא ניתן לשמור את הקובץ במכשיר');
  for(let i=0;i<clean.length;i+=CH){
    if(b.appendApkChunk(name,clean.slice(i,i+CH))!=='ok')throw new Error('שמירת הקובץ נכשלה');
    const pct=Math.min(100,Math.round(100*Math.min(i+CH,clean.length)/clean.length));
    setProg(pct,'מכין להתקנה… '+pct+'%');
    await updYield();
  }
}
function updCloseErr(){if(document.querySelector('#modalRoot #updateProgress'))closeModal();else{const p=document.getElementById('updateProgress');if(p)p.innerHTML='';}}

async function downloadUpdate(){
  const v=pendingUpdate;if(!v){return;}
  if(updBusy)return;updBusy=true;
  const prog=$('#modalRoot #updateProgress')||$('#updateProgress');
  const btns=[document.getElementById('dlUpdateBtn')].concat([].slice.call(document.querySelectorAll('#modalRoot button'))).filter(Boolean);
  const setProg=(pct,msg)=>{if(prog)prog.innerHTML='<p class=mut">'+esc(msg)+'</p>'+
    '<div class="progress"><div style="width:'+pct+'%"></div></div>';};
  try{
    updSetBtns(btns,true);
    const b=bridge();
    if(b&&b.canInstallApks&&!b.canInstallApks()){
      setProg(0,'צריך לאשר פעם אחת התקנה מהאפליקציה. נפתח מסך ההגדרות — אשרי וחזרי לכאן.');
      b.openInstallSettings();updSetBtns(btns,false);updBusy=false;return;}
    const urls=v.apkBase64Parts&&v.apkBase64Parts.length?v.apkBase64Parts:(v.apkBase64Url?[v.apkBase64Url]:[]);
    if(urls.length&&!urls.every(validUpdateUrl))throw new Error('כתובת הורדה לא מאושרת — העדכון בוטל');
    if(!urls.length){
      if(v.apkUrl){openExternal(v.apkUrl);setProg(100,'ההורדה נפתחה בדפדפן. פתח את הקובץ שהורד כדי להתקין מעל הקיים.');
        updSetBtns(btns,false);updBusy=false;return;}
      throw new Error('אין קישור הורדה בקובץ הגרסה');}
    if(!v.sha256)throw new Error('חסר SHA-256 בקובץ הגרסה — העדכון בוטל מטעמי אבטחה');
    const text=await updDownloadParts(urls,setProg);
    await updYield();
    const clean=text.replace(/\s+/g,'');
    const bytes=await updB64ToBytes(clean,setProg);
    setProg(100,'מאמת את הקובץ… 100%');
    if(await sha256Hex(bytes)!==String(v.sha256).toLowerCase())
      throw new Error('אימות הקובץ נכשל — ההורדה פגומה. נסה שוב.');
    if(!b||!b.beginApk)throw new Error('התקנה מתוך האפליקציה זמינה רק באפליקציית האנדרואיד');
    const name='lashonbayit-'+(v.versionName||'update')+'.apk';
    await updWriteApk(b,name,clean,setProg);
    setProg(100,'פותח את ההתקנה — אשרי כדי לעדכן מעל הקיים.');
    if(b.installSavedApk(name)!=='ok')throw new Error('לא ניתן לפתוח את ההתקנה');
    updBusy=false;
  }catch(e){
    updBusy=false;updSetBtns(btns,false);
    updShowError(prog,(e&&e.message)||String(e),'downloadUpdate');
    toast('העדכון נכשל');
  }
}

render();
setTimeout(autoCheckUpdate,1200);

function shareApk(){if(window.AndroidBridge&&AndroidBridge.shareApk)AndroidBridge.shareApk();else toast('השיתוף אינו זמין בגרסה זו');}
