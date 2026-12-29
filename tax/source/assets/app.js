/* מס־חכם 1.2.0 — בדיקת זכאות להחזר מס ללקוחות (טופס 135) */
'use strict';
const APP_VERSION='1.2.0', APP_VERSION_CODE=13;
const DEFAULT_VERSION_URL='https://raw.githubusercontent.com/hillelitzkovitz-source/Hillel-Apps/main/tax/version.json';
const GOV_SIMULATOR='https://www.gov.il/en/service/simulator-employee';
const GOV_135='https://www.gov.il/he/service/itc135';
const LS_KEY='mashechzer_v1';
const STATUSES=[['new','חדש','b-new'],['docs','איסוף מסמכים','b-docs'],['calc','בחישוב','b-calc'],['ready','מוכן להגשה','b-ready'],['filed','הוגש','b-filed'],['done','התקבל','b-done']];
const $=s=>document.querySelector(s);
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=n=>'₪'+Math.round(+n||0).toLocaleString('he-IL');
const num=v=>{const n=parseFloat(String(v==null?'':v).replace(/,/g,''));return isNaN(n)?0:n};
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8);
let toastTimer=null;
function toast(msg){const t=$('#toast');t.textContent=msg;t.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.classList.remove('show'),2600);if(window.AndroidBridge&&AndroidBridge.vibrate)try{AndroidBridge.vibrate(18)}catch(e){}}

function defaultYear(){return {personal:{sex:'male',marital:'single',children:[],singleParent:false,olehPoints:0,soldierPoints:0,degreePoints:0,extraPoints:0,pointsOverride:''},
 incomes:[{kind:'salary',name:'מעסיק 1',income:'',withheld:'',months:12}],
 spouse:{hasSpouse:false,sex:'female',income:'',withheld:'',deductions:''},
 credits:{donations:'',pensionDeposits:'',pensionCap:34000,lifeDeposits:'',lifeCap:20000,peripheryPct:'',peripheryCap:'',deductions:'',otherCredits:''},
 otherIncome:'',blBenefits:'',capitalGains:'',capitalWithheld:'',rentalIncome:'',rentalTrack:'flat',
 partialYear:false,maternity:false,unpaidLeave:false,reserveDuty:false,jobChange:false,docs:{}};}
function defaultClient(name){return {id:uid(),name:name||'',phone:'',email:'',idNum:'',status:'new',notes:'',createdAt:Date.now(),years:{}};}
function defaultState(){return {clients:[],settings:{theme:'dark',geminiKey:'',geminiModel:'gemini-3.5-flash-lite',versionUrl:DEFAULT_VERSION_URL,
    commissionPct:15,vatPct:18,pinHash:'',tables:null},ui:{tab:'clients',clientId:null,year:TaxCalc.openYears().slice(-1)[0],search:'',statusFilter:'all'}};}
function normalizeTables(t){
  if(!t||typeof t!=='object')return null;const out={};
  Object.keys(t).forEach(y=>{const r=t[y];if(!r||!Array.isArray(r.brackets))return;
    out[y]={creditPoint:Math.max(0,+r.creditPoint||0),
      brackets:r.brackets.filter(b=>Array.isArray(b)).map(b=>[b[0]==null?Infinity:+b[0],Math.min(1,Math.max(0,+b[1]||0))])};});
  return Object.keys(out).length?out:null;
}
function normalizeState(raw,keepSecrets){
  const d=defaultState();if(!raw||typeof raw!=='object')return d;
  const seen=new Set();
  if(Array.isArray(raw.clients))d.clients=raw.clients.filter(c=>c&&typeof c==='object').map(c=>{
    let id=/^[A-Za-z0-9_-]{1,60}$/.test(String(c.id||''))?String(c.id):uid();
    while(seen.has(id))id=uid();seen.add(id);
    const years={};
    if(c.years&&typeof c.years==='object')Object.keys(c.years).forEach(y=>{
      if(/^\d{4}$/.test(y)&&c.years[y]&&typeof c.years[y]==='object')
        years[y]=Object.assign(defaultYear(),c.years[y]);});
    return {id,name:String(c.name||''),phone:String(c.phone||''),email:String(c.email||''),
      idNum:String(c.idNum||''),status:STATUSES.some(x=>x[0]===c.status)?c.status:'new',
      notes:String(c.notes||''),createdAt:+c.createdAt||Date.now(),years};
  });
  if(raw.settings&&typeof raw.settings==='object'){const r=raw.settings;
    d.settings.theme=r.theme==='light'?'light':'dark';
    d.settings.commissionPct=Math.min(100,Math.max(0,+r.commissionPct||0));
    d.settings.vatPct=Math.min(100,Math.max(0,+r.vatPct||0));
    d.settings.tables=normalizeTables(r.tables);
    if(keepSecrets){
      d.settings.geminiKey=String(r.geminiKey||'');
      d.settings.geminiModel=String(r.geminiModel||'gemini-3.5-flash-lite');
      d.settings.versionUrl=String(r.versionUrl||DEFAULT_VERSION_URL);
      d.settings.pinHash=String(r.pinHash||'');
    }}
  if(raw.ui&&typeof raw.ui==='object'){
    if(['clients','calc','docs','report','settings'].includes(raw.ui.tab))d.ui.tab=raw.ui.tab;
    d.ui.clientId=d.clients.some(c=>c.id===raw.ui.clientId)?raw.ui.clientId:null;
    if(/^\d{4}$/.test(String(raw.ui.year)))d.ui.year=+raw.ui.year;
    d.ui.search=String(raw.ui.search||'');d.ui.statusFilter=String(raw.ui.statusFilter||'all');
  }
  return d;
}
let state=load();
function load(){
  try{return normalizeState(JSON.parse(localStorage.getItem(LS_KEY)),true);}catch(e){return defaultState();}
}
let saveTimer=null;
function saveNow(){clearTimeout(saveTimer);try{localStorage.setItem(LS_KEY,JSON.stringify(state))}catch(e){toast('האחסון מלא — ייצא גיבוי ומחק קבצים ישנים')}}
function save(){clearTimeout(saveTimer);saveTimer=setTimeout(saveNow,200);}
document.addEventListener('visibilitychange',()=>{if(document.hidden)saveNow();});
window.addEventListener('pagehide',saveNow);
function tables(){return state.settings.tables||undefined;}
function client(){return state.clients.find(c=>c.id===state.ui.clientId)||null;}
function yearData(c,y){if(!c.years[y])c.years[y]=defaultYear();
  const d=c.years[y],def=defaultYear();
  d.personal=Object.assign(def.personal,d.personal||{});
  d.spouse=Object.assign(def.spouse,d.spouse||{});
  d.credits=Object.assign(def.credits,d.credits||{});
  if(!Array.isArray(d.incomes)||!d.incomes.length)d.incomes=def.incomes;
  if(!d.docs||typeof d.docs!=='object')d.docs={};
  return d;}
function calc(c,y){return TaxCalc.calcYear(yearData(c,y),y,tables());}
function clientTotals(c){
  let refund=0,withInt=0,owed=0;const perYear={};
  const open=TaxCalc.openYears();
  open.concat([new Date().getFullYear()]).forEach(y=>{
    if(!c.years[y])return;const r=calc(c,y);perYear[y]=r;
    if(open.includes(y)){refund+=r.refund;withInt+=r.refundWithInterest;owed+=r.owed;}});
  return {refund,withInt,owed,perYear};
}
function statusBadge(s){const f=STATUSES.find(x=>x[0]===s)||STATUSES[0];return '<span class="badge '+f[2]+'">'+f[1]+'</span>';}
function deadlineAlert(y){
  const dl=TaxCalc.deadlineFor(y),days=Math.ceil((dl-Date.now())/86400000);
  if(days<0)return '<span class="red">המועד האחרון לשנת '+y+' עבר ('+dl.toLocaleDateString('he-IL')+')</span>';
  if(days<=400)return '<span class="gold">⏳ שנת '+y+': נותרו '+days+' ימים להגשה (עד '+dl.toLocaleDateString('he-IL')+')</span>';
  return '<span class="mut">שנת '+y+': הגשה עד '+dl.toLocaleDateString('he-IL')+'</span>';
}

/* ---------- IndexedDB לקבצי מסמכים ---------- */
let idb=null;
function openIdb(){return new Promise((res,rej)=>{
  if(idb)return res(idb);
  const rq=indexedDB.open('mashechzer_files',1);
  rq.onupgradeneeded=()=>{rq.result.createObjectStore('files');};
  rq.onsuccess=()=>{idb=rq.result;res(idb);};
  rq.onerror=()=>rej(rq.error);
});}
async function idbPut(key,val){const db=await openIdb();return new Promise((res,rej)=>{const tx=db.transaction('files','readwrite');tx.objectStore('files').put(val,key);tx.oncomplete=res;tx.onerror=()=>rej(tx.error);});}
async function idbGet(key){const db=await openIdb();return new Promise((res,rej)=>{const rq=db.transaction('files').objectStore('files').get(key);rq.onsuccess=()=>res(rq.result);rq.onerror=()=>rej(rq.error);});}
async function idbDel(key){const db=await openIdb();return new Promise(res=>{const tx=db.transaction('files','readwrite');tx.objectStore('files').delete(key);tx.oncomplete=res;tx.onerror=res;});}

/* ---------- ניווט ---------- */
function setTab(tab){if(document.activeElement&&document.activeElement.blur)document.activeElement.blur();state.ui.tab=tab;save();render();}
document.querySelectorAll('#tabs button').forEach(b=>b.onclick=()=>setTab(b.dataset.tab));
function render(){
  document.body.classList.toggle('light',state.settings.theme==='light');
  document.querySelectorAll('#tabs button').forEach(b=>b.classList.toggle('on',b.dataset.tab===state.ui.tab));
  const app=$('#app');
  if(state.ui.tab==='clients')app.innerHTML=viewClients();
  else if(state.ui.tab==='calc')app.innerHTML=viewCalc();
  else if(state.ui.tab==='docs')app.innerHTML=viewDocs();
  else if(state.ui.tab==='report')app.innerHTML=viewReport();
  else app.innerHTML=viewSettings();
  window.scrollTo(0,0);
}
function needClient(){
  return '<div class="card"><h2>לא נבחר לקוח</h2><p class="mut">בחר לקוח מרשימת הלקוחות, או הוסף לקוח חדש כדי להתחיל בדיקת זכאות.</p>'+
  '<button class="btn" onclick="setTab(\'clients\')">לרשימת הלקוחות</button></div>';
}
function clientHeader(c){
  const t=clientTotals(c);
  return '<div class="card"><div class="row between"><div><h2 style="margin:0">'+esc(c.name||'לקוח ללא שם')+'</h2>'+
  '<div class="mut">'+esc(c.phone||'')+(c.email?' · '+esc(c.email):'')+'</div></div>'+statusBadge(c.status)+'</div>'+
  '<div class="kpi"><div class="box"><div class="v grn">'+fmt(t.refund)+'</div><div class="k">החזר פוטנציאלי (שנים פתוחות)</div></div>'+
  '<div class="box"><div class="v">'+fmt(t.withInt)+'</div><div class="k">כולל ריבית משוערת</div></div>'+
  (t.owed>0?'<div class="box"><div class="v red">'+fmt(t.owed)+'</div><div class="k">חוב מס אפשרי</div></div>':'')+'</div>'+
  '<div class="mut">'+deadlineAlert(TaxCalc.openYears()[0])+'</div></div>';
}
function yearChips(c){
  const cur=new Date().getFullYear();
  const years=TaxCalc.openYears().concat([cur]);
  return '<div class="chips">'+years.map(y=>{
    const has=c.years[y];const r=has?calc(c,y):null;
    const lbl=y+(y===cur?' (נוכחית)':'')+(r&&r.refund>0?' · '+fmt(r.refund):'');
    return '<button class="chip'+(state.ui.year===y?' on':'')+'" onclick="state.ui.year='+y+';save();render()">'+lbl+'</button>';
  }).join('')+'</div><div class="mut">'+deadlineAlert(state.ui.year)+'</div>';
}


/* ---------- רדאר דדליינים / סוף שנה / בריאות גיבוי ---------- */
function lastBackupAt(){try{return +localStorage.getItem('mas_last_backup')||0}catch(e){return 0}}
function backupAgeText(){const at=lastBackupAt();if(!at)return 'טרם יוצא גיבוי מהמכשיר הזה';
  const d=Math.floor((Date.now()-at)/86400000);
  return 'גיבוי אחרון: '+new Date(at).toLocaleDateString('he-IL')+(d===0?' (היום)':d===1?' (אתמול)':' (לפני '+d+' ימים)');}
function deadlineRadarHtml(){
  const now=new Date(), open=TaxCalc.openYears();
  const rows=open.filter(y=>Math.ceil((TaxCalc.deadlineFor(y)-Date.now())/86400000)<=400).map(y=>{const dl=TaxCalc.deadlineFor(y);
    const days=Math.ceil((dl-Date.now())/86400000);
    const clients=state.clients.filter(c=>c.years&&c.years[y]&&c.status!=='done'&&c.status!=='filed').length;
    const cls=days<0?'bad':days<=90?'warn':days<=400?'info':'good';
    const when=days<0?'המועד עבר':days===0?'נסגר היום':'נותרו '+days+' ימים';
    return '<div class="alert '+cls+'" style="margin:0 0 8px"><b>שנת '+y+'</b> · הגשה עד '+dl.toLocaleDateString('he-IL')+' · '+when+
      (clients?' · '+clients+' לקוחות עם נתונים לשנה זו וטרם הוגשו/התקבלו':'')+'</div>';}).join('');
  const yearEnd=new Date(now.getFullYear(),11,31,23,59,59);
  const toYE=Math.ceil((yearEnd-Date.now())/86400000);
  const closing=open[0];
  return '<div class="card radar"><h2>📡 רדאר דדליינים</h2>'+rows+'<p class="mut">שנים פתוחות נוספות: '+open.join('–')+' (טופס 135), כל אחת נסגרת ב־31.12 של השנה השישית אחריה.</p>'+
    '<p class="mut">סוף שנת '+now.getFullYear()+' בעוד '+toYE+' ימים. שנת '+closing+' היא השנה הפתוחה הוותיקה ביותר ונסגרת ב־31.12.'+now.getFullYear()+' — בדוק למי חסרים מסמכים לפני שהיא ננעלת.</p>'+
    closingRemindersHtml(closing)+
    '<div class="row"><button class="btn small" onclick="setTab(\'docs\')">למסמכים החסרים</button>'+
    '<button class="btn small ghost" onclick="yearEndChecklist()">מסך סוף שנה</button></div>'+
    '<p class="mut" style="margin-top:10px">💾 '+backupAgeText()+'</p>'+
    '<div class="row"><button class="btn small" onclick="exportBackup()">ייצא גיבוי עכשיו</button>'+
    '<button class="btn small ghost" onclick="setTab(\'settings\')">גיבוי ושחזור</button></div></div>';
}

function closingRemindersHtml(year){
  const rows=state.clients.filter(c=>c.status!=='done'&&c.status!=='filed')
    .map(c=>{const d=(c.years||{})[year];const prog=d?TaxCalc.docProgress(d.docs):null;
      const r=d?calc(c,year):null;
      return {c,has:!!d,missing:prog?prog.missing:[],refund:r?r.refund:0};})
    .filter(x=>x.has||x.missing.length);
  if(!rows.length)return '';
  return '<h3>לקוחות לטיפול לפני סגירת '+year+'</h3>'+rows.slice(0,12).map(x=>
    '<div class="row between" style="padding:6px 0;border-top:1px solid var(--line,#333)"><div><b>'+esc(x.c.name||'ללא שם')+'</b>'+
    '<div class="mut">'+(x.refund>0?'החזר משוער '+fmt(x.refund)+' · ':'')+
    (x.missing.length?'חסרים: '+x.missing.map(esc).join(', '):'מסמכי חובה מלאים')+'</div></div>'+
    (x.c.phone?'<a class="btn small grn" style="text-decoration:none" target="_blank" href="'+
      waLink(x.c.phone,docRequestText(x.c,year))+'">💬 תזכורת</a>':'<span class="mut">אין טלפון</span>')+'</div>').join('');
}
function yearEndChecklist(){
  const now=new Date(), y=now.getFullYear(), closing=TaxCalc.openYears()[0];
  const needDocs=state.clients.filter(c=>['new','docs'].includes(c.status));
  const ready=state.clients.filter(c=>c.status==='ready');
  const calcSt=state.clients.filter(c=>c.status==='calc');
  const html='<div class="card"><h2>🗓️ מסך סוף שנה '+y+'</h2>'+
   '<div class="kpi"><div class="box"><div class="v">'+needDocs.length+'</div><div class="k">באיסוף מסמכים</div></div>'+
   '<div class="box"><div class="v">'+calcSt.length+'</div><div class="k">בחישוב</div></div>'+
   '<div class="box"><div class="v grn">'+ready.length+'</div><div class="k">מוכנים להגשה</div></div></div>'+
   '<div class="alert warn"><b>שנת '+closing+' נסגרת ב־31.12.'+y+'.</b> לקוחות עם נתונים לשנה זו שטרם הוגשו — לטפל קודם.</div>'+
   '<h3>רשימת בדיקה</h3>'+
   ['לוודא שכל לקוח עם שנת '+closing+' הוגש או סומן כהתקבל','לבקש מסמכים חסרים (טופס 106, אישורי הפקדות, קבלות תרומות)','לבדוק הפקדות עצמאים לפנסיה ולקרן השתלמות לפני 31.12','לוודא שנתוני השנה הנוכחית מעודכנים לקראת פתיחת השנה הבאה','לייצא גיבוי ולשמור במקום מוצפן','לאמת טבלאות מס מול לוח הניכויים הרשמי — האפליקציה לא ממציאה טבלאות'].map(x=>'<label class="switch-row"><span>'+x+'</span><input type="checkbox" class="sw"></label>').join('')+
   '<p class="mut" style="margin-top:10px">💾 '+backupAgeText()+' · הערכה בלבד; הקביעה הסופית בידי רשות המסים.</p>'+
   '<div class="row"><button class="btn small" onclick="exportBackup()">ייצא גיבוי</button>'+
   '<button class="btn small ghost" onclick="setTab(\'clients\')">חזרה ללקוחות</button></div></div>';
  $('#app').innerHTML=html; window.scrollTo(0,0);
}

/* ---------- לקוחות ---------- */
function viewClients(){
  const q=(state.ui.search||'').trim(),sf=state.ui.statusFilter||'all';
  let list=state.clients.filter(c=>(!q||(c.name+' '+c.phone).includes(q))&&(sf==='all'||c.status===sf));
  const totalRefund=state.clients.reduce((s,c)=>s+clientTotals(c).refund,0);
  let h='<div class="card"><div class="row between"><h2 style="margin:0">לקוחות</h2>'+
    '<button class="btn small" onclick="addClient()">＋ לקוח חדש</button></div>'+
    '<div class="kpi"><div class="box"><div class="v">'+state.clients.length+'</div><div class="k">לקוחות</div></div>'+
    '<div class="box"><div class="v grn">'+fmt(totalRefund)+'</div><div class="k">החזר פוטנציאלי</div></div></div>'+
    '<div class="alert warn">⏳ <b>שנת '+TaxCalc.openYears()[0]+' נסגרת ב־31.12.'+new Date().getFullYear()+'.</b> פתוחות: '+TaxCalc.openYears()[0]+'–'+TaxCalc.openYears().slice(-1)[0]+' (טופס 135).</div>'+
    '<input placeholder="🔍 חיפוש" value="'+esc(q)+'" oninput="state.ui.search=this.value;save();renderClientsList()">'+
    '<div class="chips"><button class="chip'+(sf==='all'?' on':'')+'" onclick="state.ui.statusFilter=\'all\';save();render()">הכול</button>'+
    STATUSES.map(s=>'<button class="chip'+(sf===s[0]?' on':'')+'" onclick="state.ui.statusFilter=\''+s[0]+'\';save();render()">'+s[1]+'</button>').join('')+'</div></div>';
  h+='<div id="clientsList">'+clientsListHtml(list)+'</div>';
  return deadlineRadarHtml()+h;
}
function clientsListHtml(list){
  if(!list.length)return '<div class="card"><p class="mut">אין לקוחות. הוסף לקוח.</p></div>';
  return list.map(c=>{
    const t=clientTotals(c);
    const years=Object.keys(c.years).sort();
    return '<div class="card client-item" onclick="openClient(\''+c.id+'\')"><div class="row between">'+
    '<div><b style="font-size:17px">'+esc(c.name||'ללא שם')+'</b><div class="mut">'+esc(c.phone||'אין טלפון')+
    (years.length?' · שנים: '+years.join(', '):' · טרם הוזנו שנים')+'</div></div>'+statusBadge(c.status)+'</div>'+
    '<div class="row between" style="margin-top:8px"><span class="mut">החזר פוטנציאלי</span>'+
    '<b class="'+(t.refund>0?'grn':'')+'" style="font-size:19px">'+fmt(t.refund)+'</b></div></div>';
  }).join('');
}
function renderClientsList(){
  const q=(state.ui.search||'').trim(),sf=state.ui.statusFilter||'all';
  const list=state.clients.filter(c=>(!q||(c.name+' '+c.phone).includes(q))&&(sf==='all'||c.status===sf));
  const el=$('#clientsList');if(el)el.innerHTML=clientsListHtml(list);
}
function addClient(){
  const c=defaultClient('לקוח חדש');state.clients.unshift(c);state.ui.clientId=c.id;save();
  openClientEdit(c.id,true);
}
function openClient(id){state.ui.clientId=id;save();setTab('calc');}
function openClientEdit(id,isNew){
  const c=state.clients.find(x=>x.id===id);if(!c)return;
  const dr=clientDrafts[id]||{};
  const dv=(k,v)=>(dr[k]!=null?dr[k]:v);
  showModal('<h2 style="margin-top:0">'+(isNew?'לקוח חדש':'עריכת לקוח')+'</h2>'+
  '<label class="f">שם מלא</label><input id="ce_name" value="'+esc(dv('ce_name',c.name))+'">'+
  '<div class="grid2"><div><label class="f">טלפון (לוואטסאפ)</label><input id="ce_phone" inputmode="tel" value="'+esc(dv('ce_phone',c.phone))+'" placeholder="050-0000000"></div>'+
  '<div><label class="f">דוא״ל</label><input id="ce_email" inputmode="email" value="'+esc(dv('ce_email',c.email))+'"></div></div>'+
  '<label class="f">תעודת זהות (אופציונלי, נשמר במכשיר בלבד)</label><input id="ce_id" inputmode="numeric" value="'+esc(dv('ce_id',c.idNum))+'">'+
  '<label class="f">סטטוס</label><select id="ce_status">'+STATUSES.map(s=>'<option value="'+s[0]+'"'+(dv('ce_status',c.status)===s[0]?' selected':'')+'>'+s[1]+'</option>').join('')+'</select>'+
  '<label class="f">הערות</label><textarea id="ce_notes" rows="3">'+esc(dv('ce_notes',c.notes))+'</textarea>'+
  '<div class="row" style="margin-top:16px"><button class="btn grow" onclick="saveClientEdit(\''+id+'\')">שמור</button>'+
  '<button class="btn ghost" onclick="closeModal()">ביטול</button></div>'+
  (isNew?'':'<button class="btn danger small" style="margin-top:14px" onclick="deleteClient(\''+id+'\')">מחק לקוח</button>'),
  {kind:'clientEdit',meta:id});
}
function saveClientEdit(id){
  const c=state.clients.find(x=>x.id===id);if(!c)return;
  c.name=$('#ce_name').value.trim()||'ללא שם';c.phone=$('#ce_phone').value.trim();
  c.email=$('#ce_email').value.trim();c.idNum=$('#ce_id').value.trim();
  c.status=$('#ce_status').value;c.notes=$('#ce_notes').value;
  delete clientDrafts[id];save();closeModal(true);toast('הלקוח נשמר ✓');render();
}
async function deleteClient(id){
  if(!confirm('למחוק את הלקוח וכל הנתונים שלו מהמכשיר?'))return;
  const victim=state.clients.find(c=>c.id===id);
  if(victim)for(const y of Object.keys(victim.years||{})){
    const docs=(victim.years[y]||{}).docs||{};
    for(const k of Object.keys(docs))for(const f of (docs[k].files||[]))
      if(f.key)await idbDel(f.key);
  }
  state.clients=state.clients.filter(c=>c.id!==id);
  if(state.ui.clientId===id)state.ui.clientId=null;
  delete clientDrafts[id];save();closeModal(true);toast('הלקוח נמחק');render();
}
/* ---------- מודאלים כמחסנית + כפתור חזרה ---------- */
let modalStack=[];
const clientDrafts={}; /* טיוטות עריכת לקוח שלא נשמרו — נשמרות בחזרה/ביטול */
function captureModalFields(entry){
  if(!entry)return;
  document.querySelectorAll('#modalRoot input,#modalRoot select,#modalRoot textarea').forEach(el=>{
    if(el.id)entry.fields[el.id]=(el.type==='checkbox')?el.checked:el.value;});
}
function renderModal(){
  const root=$('#modalRoot'),top=modalStack[modalStack.length-1];
  if(!top){root.innerHTML='';return;}
  root.innerHTML='<div class="modal" onclick="modalBackdrop(event)"><div class="sheet" role="dialog" aria-modal="true">'+top.html+'</div></div>';
  Object.keys(top.fields).forEach(id=>{const el=document.getElementById(id);
    if(el){if(el.type==='checkbox')el.checked=!!top.fields[id];else el.value=top.fields[id];}});
}
function showModal(html,opts){
  captureModalFields(modalStack[modalStack.length-1]);
  modalStack.push({html:html,fields:{},kind:(opts&&opts.kind)||'',meta:(opts&&opts.meta)||null,
    mandatory:!!(opts&&opts.mandatory)});
  renderModal();
}
function closeModal(discard){
  const top=modalStack[modalStack.length-1];
  if(!top){$('#modalRoot').innerHTML='';return;}
  captureModalFields(top);
  if(!discard&&top.kind==='clientEdit'&&top.meta)clientDrafts[top.meta]=top.fields;
  modalStack.pop();renderModal();
}
function modalBackdrop(e){
  if(e.target!==e.currentTarget)return;
  const top=modalStack[modalStack.length-1];
  if(top&&top.mandatory)return; /* עדכון חובה לא נסגר בלחיצה בחוץ */
  closeModal();
}
/* כפתור חזרה של אנדרואיד: true = טופל כאן, false = לצאת מהאפליקציה */
function appBack(){
  if(document.activeElement&&document.activeElement.blur)document.activeElement.blur();
  if($('#pinLock'))return false; /* מסך נעילה — חזרה יוצאת */
  const top=modalStack[modalStack.length-1];
  if(top){
    if(top.mandatory)return true; /* עדכון חובה — לא ניתן לדחות */
    closeModal();return true; /* שלב אחד אחורה, הנתונים שהוזנו נשמרים כטיוטה */
  }
  if(state.ui.tab!=='clients'){setTab('clients');return true;} /* מסך לקוח/טאב → רשימת לקוחות (בית) */
  return false; /* שורש — יציאה */
}
window.appBack=appBack;
function waLink(phone,text){
  let p=String(phone||'').replace(/\D/g,'');
  if(p.startsWith('0'))p='972'+p.slice(1);
  return 'https://wa.me/'+p+'?text='+encodeURIComponent(text);
}

/* ---------- מחשבון ---------- */
function fld(label,path,val,type,ph){
  return '<div><label class="f">'+label+'</label><input type="'+(type||'number')+'" inputmode="decimal" placeholder="'+(ph||'')+
  '" value="'+esc(val==null?'':val)+'" onchange="setYearField(\''+path+'\',this.value)"></div>';
}
function sw(label,path,val){
  return '<div class="switch-row"><span>'+label+'</span><input type="checkbox" class="sw" '+(val?'checked':'')+
  ' onchange="setYearField(\''+path+'\',this.checked)"></div>';
}
function setYearField(path,val){
  const c=client();if(!c)return;const y=yearData(c,state.ui.year);
  const parts=path.split('.');let o=y;
  for(let i=0;i<parts.length-1;i++)o=o[parts[i]];
  o[parts[parts.length-1]]=val;save();renderCalcResult();
}
function renderCalcResult(){const el=$('#calcResult');const c=client();if(!c)return;
  if(el)el.innerHTML=resultHtml(c,state.ui.year);
  const pb=$('#pointsBox');if(pb)pb.innerHTML=pointsHtml(c,state.ui.year);}
function viewCalc(){
  const c=client();if(!c)return needClient();
  const y=state.ui.year,d=yearData(c,y),p=d.personal,cr=d.credits,sp=d.spouse;
  let h=clientHeader(c);
  h+='<div class="card"><div class="row between"><h2 style="margin:0">מחשבון זכאות</h2>'+
     '<div class="row"><button class="btn small ghost" onclick="openClientEdit(\''+c.id+'\')">✏️ לקוח</button>'+
     (c.phone?'<a class="btn small grn" style="text-decoration:none" target="_blank" href="'+waLink(c.phone,'שלום '+c.name+', כאן ממשרד רואה החשבון לגבי בדיקת החזר המס שלך.')+'">וואטסאפ</a>':'')+'</div></div>'+
     yearChips(c)+
     '<label class="f">סטטוס טיפול</label><select onchange="client().status=this.value;save();render()">'+
     STATUSES.map(s=>'<option value="'+s[0]+'"'+(c.status===s[0]?' selected':'')+'>'+s[1]+'</option>').join('')+'</select></div>';

  h+='<details open><summary>👤 פרטים אישיים ונקודות זיכוי</summary>'+
    '<div class="grid2"><div><label class="f">מין</label><select onchange="setYearField(\'personal.sex\',this.value);render()">'+
    '<option value="male"'+(p.sex==='male'?' selected':'')+'>גבר</option><option value="female"'+(p.sex==='female'?' selected':'')+'>אישה</option></select></div>'+
    '<div><label class="f">מצב משפחתי</label><select onchange="setYearField(\'personal.marital\',this.value)">'+
    ['single:רווק/ה','married:נשוי/אה','divorced:גרוש/ה','widowed:אלמן/ה'].map(o=>{const[a,b]=o.split(':');return '<option value="'+a+'"'+(p.marital===a?' selected':'')+'>'+b+'</option>'}).join('')+'</select></div></div>'+
    '<label class="f">שנות לידה של ילדים (מופרד בפסיק, למשל 2019, 2022)</label>'+
    '<input value="'+esc((p.children||[]).join(', '))+'" placeholder="אין ילדים" onchange="setChildren(this.value)">'+
    sw('הורה יחיד (+1 נקודה)','personal.singleParent',p.singleParent)+
    '<div class="grid3">'+
    fld('נקודות עולה חדש','personal.olehPoints',p.olehPoints)+
    fld('נקודות חייל משוחרר','personal.soldierPoints',p.soldierPoints)+
    fld('נקודות תואר','personal.degreePoints',p.degreePoints)+
    fld('נקודות נוספות','personal.extraPoints',p.extraPoints)+
    fld('דריסת נקודות (ידני)','personal.pointsOverride',p.pointsOverride,'number','ריק = אוטומטי')+
    '</div><div id="pointsBox" class="mut" style="margin-top:8px"></div></details>';

  h+='<details open><summary>💼 הכנסות ומס שנוכה (טופס 106)</summary><div id="incomeRows">'+
    d.incomes.map((r,i)=>incomeRow(r,i)).join('')+'</div>'+
    '<div class="row" style="margin-top:10px"><button class="btn small ghost" onclick="addIncome()">＋ מעסיק / מקור נוסף</button>'+
    '<button class="btn small blue" onclick="document.getElementById(\'ocrFile\').click()">📷 קריאת 106 עם Gemini</button>'+
    '<input type="file" id="ocrFile" accept="image/*,application/pdf" hidden onchange="ocr106(this)"></div>'+
    '<div class="grid2">'+fld('קצבאות ביטוח לאומי חייבות','blBenefits',d.blBenefits)+
    fld('הכנסות אחרות חייבות','otherIncome',d.otherIncome)+
    fld('רווחי הון (867)','capitalGains',d.capitalGains)+
    fld('מס שנוכה על רווחי הון','capitalWithheld',d.capitalWithheld)+
    fld('הכנסה משכר דירה','rentalIncome',d.rentalIncome)+
    '<div><label class="f">מסלול שכירות</label><select onchange="setYearField(\'rentalTrack\',this.value);renderCalcResult()">'+
    '<option value="flat"'+(d.rentalTrack==='flat'?' selected':'')+'>10% סופי</option>'+
    '<option value="marginal"'+(d.rentalTrack==='marginal'?' selected':'')+'>מס שולי</option></select></div></div>'+
    sw('החלפת מקום עבודה בשנה','jobChange',d.jobChange)+
    sw('עבודה חלקית בשנה','partialYear',d.partialYear)+
    sw('חופשת לידה','maternity',d.maternity)+
    sw('חופשה ללא תשלום','unpaidLeave',d.unpaidLeave)+
    sw('שירות מילואים','reserveDuty',d.reserveDuty)+'</details>';

  h+='<details><summary>👫 בן/בת זוג — חישוב משותף מול נפרד</summary>'+
    sw('יש בן/בת זוג עם הכנסה','spouse.hasSpouse',sp.hasSpouse)+
    '<div class="grid2"><div><label class="f">מין בן/בת הזוג</label><select onchange="setYearField(\'spouse.sex\',this.value);renderCalcResult()">'+
    '<option value="female"'+(sp.sex==='female'?' selected':'')+'>אישה</option><option value="male"'+(sp.sex==='male'?' selected':'')+'>גבר</option></select></div>'+
    fld('הכנסה חייבת של בן/בת הזוג','spouse.income',sp.income)+
    fld('מס שנוכה לבן/בת הזוג','spouse.withheld',sp.withheld)+
    fld('ניכויים של בן/בת הזוג','spouse.deductions',sp.deductions)+'</div>'+
    '<p class="mut">חישוב נפרד מול משותף — נבחר הנמוך. כל הורה מקבל נקודות ילדים בעמודה שלו לפי כללי אותה שנה (המקבל קצבה / השני). הערכה בלבד.</p><div id="spousePointsBox" class="mut"></div></details>';

  h+='<details><summary>🎁 זיכויים וניכויים</summary><div class="grid2">'+
    fld('תרומות סעיף 46 (₪)','credits.donations',cr.donations)+
    fld('הפקדות פנסיה/גמל של העובד','credits.pensionDeposits',cr.pensionDeposits)+
    fld('תקרת הפקדה מוכרת (גמל)','credits.pensionCap',cr.pensionCap)+
    fld('הפקדות ביטוח חיים','credits.lifeDeposits',cr.lifeDeposits)+
    fld('תקרת ביטוח חיים מוכרת','credits.lifeCap',cr.lifeCap)+
    fld('זיכוי פריפריה (%)','credits.peripheryPct',cr.peripheryPct)+
    fld('תקרת זיכוי פריפריה (₪)','credits.peripheryCap',cr.peripheryCap,'number','ריק = ללא תקרה')+
    fld('ניכויים מההכנסה','credits.deductions',cr.deductions)+
    fld('זיכויים נוספים (₪)','credits.otherCredits',cr.otherCredits)+
    '</div><p class="mut">תרומות: זיכוי 35% מעל מינימום '+TaxCalc.donationMin(y)+'₪ לשנת '+y+', עד 30% מההכנסה החייבת. פנסיה: 35% מההפקדה המוכרת. ביטוח חיים: 25%.</p></details>';

  h+='<div id="calcResult">'+resultHtml(c,y)+'</div>';
  h+='<div class="card"><h2>חיבור לרשות המסים</h2>'+
    '<p class="mut">לרשות המסים אין API ציבורי לחישוב. האפליקציה מחשבת הערכה מקומית, וההגשה והקביעה הסופית נעשות במערכות הרשמיות:</p>'+
    '<div class="row"><a class="btn blue" style="text-decoration:none" target="_blank" href="'+GOV_SIMULATOR+'">סימולטור רשות המסים</a>'+
    '<a class="btn" style="text-decoration:none" target="_blank" href="'+GOV_135+'">שירות טופס 135</a>'+
    '<button class="btn ghost" onclick="copySummary()">📋 העתק סיכום להדבקה</button></div></div>';
  setTimeout(()=>{const pb=$('#pointsBox');if(pb)pb.innerHTML=pointsHtml(c,y);},0);
  return h;
}
function pointsHtml(c,y){
  const r=calc(c,y);
  return '<b>נקודות זיכוי: '+r.points+'</b> (שווי '+fmt(r.pointsValue)+' בשנה, נקודה = '+r.creditPointValue+'₪/חודש)<br>'+
    r.pointsDetail.map(d=>esc(d[0])+': '+d[1]).join(' · ');
}
function incomeRow(r,i){
  return '<div class="doc-item"><div class="row between"><b>'+esc(r.name||('מקור '+(i+1)))+'</b>'+
  '<button class="btn small danger" onclick="removeIncome('+i+')">מחק</button></div>'+
  '<div class="grid2"><div><label class="f">סוג</label><select onchange="setIncome('+i+',\'kind\',this.value)">'+
  [['salary','משכורת'],['pension','פנסיה'],['other','אחר']].map(o=>'<option value="'+o[0]+'"'+(r.kind===o[0]?' selected':'')+'>'+o[1]+'</option>').join('')+'</select></div>'+
  '<div><label class="f">שם מעסיק/קופה</label><input value="'+esc(r.name||'')+'" onchange="setIncome('+i+',\'name\',this.value)"></div>'+
  '<div><label class="f">הכנסה חייבת שנתית (106)</label><input type="number" inputmode="decimal" value="'+esc(r.income)+'" onchange="setIncome('+i+',\'income\',this.value)"></div>'+
  '<div><label class="f">מס הכנסה שנוכה</label><input type="number" inputmode="decimal" value="'+esc(r.withheld)+'" onchange="setIncome('+i+',\'withheld\',this.value)"></div>'+
  '<div><label class="f">חודשי עבודה</label><input type="number" min="1" max="12" value="'+esc(r.months||12)+'" onchange="setIncome('+i+',\'months\',this.value)"></div>'+
  '</div></div>';
}
function setIncome(i,k,v){const c=client();yearData(c,state.ui.year).incomes[i][k]=v;save();renderCalcResult();}
function addIncome(){const c=client();const d=yearData(c,state.ui.year);
  d.incomes.push({kind:'salary',name:'מעסיק '+(d.incomes.length+1),income:'',withheld:'',months:12});save();render();}
function removeIncome(i){const c=client();yearData(c,state.ui.year).incomes.splice(i,1);save();render();}
function setChildren(v){
  const c=client();const d=yearData(c,state.ui.year);
  d.personal.children=String(v).split(/[,\s]+/).map(x=>parseInt(x,10)).filter(x=>x>1950&&x<=2100);
  save();renderCalcResult();const pb=$('#pointsBox');if(pb)pb.innerHTML=pointsHtml(c,state.ui.year);
}
function resultHtml(c,y){
  const r=calc(c,y);
  const verdict=r.refund>0
    ? '<div class="big grn">'+fmt(r.refund)+'</div><div class="mut">החזר מס משוער לשנת '+y+' · כולל ריבית משוערת: <b>'+fmt(r.refundWithInterest)+'</b></div>'
    : (r.owed>0?'<div class="big red">'+fmt(r.owed)+'</div><div class="mut">חוב מס אפשרי לשנת '+y+' — לשקול לפני הגשה</div>'
              :'<div class="big">₪0</div><div class="mut">אין הפרש משמעותי בשנת '+y+'</div>');
  const maxTax=Math.max(1,...r.bracket.rows.map(x=>x.tax));
  const bars=r.bracket.rows.map(x=>'<div class="bar-row"><span class="lbl">'+Math.round(x.rate*100)+'% · '+fmt(x.amount)+'</span>'+
    '<div class="bar-track"><div class="bar-fill" style="width:'+Math.round(x.tax/maxTax*100)+'%"></div></div><span>'+fmt(x.tax)+'</span></div>').join('');
  const comm=TaxCalc.commission(r.refund,state.settings.commissionPct,state.settings.vatPct);
  return '<div class="card"><h2>תוצאה — שנת '+y+'</h2>'+verdict+
  '<div class="kpi"><div class="box"><div class="v">'+fmt(r.taxable)+'</div><div class="k">הכנסה חייבת</div></div>'+
  '<div class="box"><div class="v">'+fmt(r.totalDue)+'</div><div class="k">מס מחושב</div></div>'+
  '<div class="box"><div class="v">'+fmt(r.totalWithheld)+'</div><div class="k">מס שנוכה במקור</div></div>'+
  '<div class="box"><div class="v">'+r.points+'</div><div class="k">נקודות זיכוי</div></div>'+
  '<div class="box"><div class="v">'+r.effectiveRate.toFixed(1)+'%</div><div class="k">שיעור אפקטיבי</div></div>'+
  '<div class="box"><div class="v">'+r.marginalRate+'%</div><div class="k">מדרגה שולית</div></div></div>'+
  (bars?'<h3>פירוק מדרגות</h3>'+bars:'')+
  '<table><tr><th>רכיב</th><th>סכום</th></tr>'+
  '<tr><td>מס לפי מדרגות</td><td>'+fmt(r.bracket.tax)+'</td></tr>'+
  '<tr><td>שווי נקודות זיכוי</td><td>−'+fmt(r.pointsValue)+'</td></tr>'+
  (r.donCredit?'<tr><td>זיכוי תרומות סעיף 46</td><td>−'+fmt(r.donCredit)+'</td></tr>':'')+
  (r.pensionCredit?'<tr><td>זיכוי פנסיה/גמל</td><td>−'+fmt(r.pensionCredit)+'</td></tr>':'')+
  (r.lifeCredit?'<tr><td>זיכוי ביטוח חיים</td><td>−'+fmt(r.lifeCredit)+'</td></tr>':'')+
  (r.peripheryCredit?'<tr><td>זיכוי פריפריה</td><td>−'+fmt(r.peripheryCredit)+'</td></tr>':'')+
  (r.capGainTax?'<tr><td>מס רווחי הון 25%</td><td>'+fmt(r.capGainTax)+'</td></tr>':'')+
  (r.rentalTax?'<tr><td>מס שכירות 10%</td><td>'+fmt(r.rentalTax)+'</td></tr>':'')+
  (r.spousePoints?'<tr><td>נקודות זיכוי בן/בת זוג</td><td>'+r.spousePoints+'</td></tr>':'')+
  (r.jointDue!=null?'<tr><td>חישוב נפרד / משותף</td><td>'+fmt(r.separateDue)+' / '+fmt(r.jointDue)+' ('+(r.mode==='joint'?'נבחר משותף':'נבחר נפרד')+')</td></tr>':'')+
  '<tr><td><b>מס סופי מחושב</b></td><td><b>'+fmt(r.totalDue)+'</b></td></tr></table>'+
  (r.flags.length?'<h3>סיבות אפשריות להחזר</h3><ul style="margin:4px 0;padding-inline-start:20px;line-height:1.7">'+
    r.flags.map(f=>'<li>'+esc(f)+'</li>').join('')+'</ul>':'')+
  (r.refund>0?'<h3>שכר טרחה משוער</h3><p class="mut">עמלה '+state.settings.commissionPct+'% = '+fmt(comm.base)+
    ' + מע״מ '+state.settings.vatPct+'% ('+fmt(comm.vat)+') = <b>'+fmt(comm.total)+'</b> · נטו ללקוח: <b>'+fmt(comm.netToClient)+'</b></p>':'')+
  (y===new Date().getFullYear()?'<div class="alert warn">שנת '+y+' היא השנה הנוכחית — טרם ניתן להגיש עליה בקשת החזר; החישוב לתכנון בלבד ואינו נכלל בסך ההחזר הפוטנציאלי.</div>':'')+
  '<div class="alert info">הערכה בלבד לפי הנתונים שהוזנו וטבלאות המס באפליקציה. ריבית והצמדה חושבו בקירוב (4% לשנה). הקביעה הסופית — בידי רשות המסים.</div></div>';
}
function summaryText(c){
  const t=clientTotals(c);let s='בדיקת החזר מס — '+c.name+'\n';
  Object.keys(t.perYear).sort().forEach(y=>{const r=t.perYear[y];
    s+='שנת '+y+': הכנסה חייבת '+fmt(r.taxable)+', מס מחושב '+fmt(r.totalDue)+', נוכה '+fmt(r.totalWithheld)+
    ' → '+(r.refund>0?'החזר משוער '+fmt(r.refund):r.owed>0?'חוב אפשרי '+fmt(r.owed):'אין הפרש')+'\n';});
  s+='סך החזר פוטנציאלי: '+fmt(t.refund)+' (כולל ריבית משוערת '+fmt(t.withInt)+')\nהערכה בלבד, הקביעה הסופית בידי רשות המסים.';
  return s;
}
function nativeCopy(s){
  if(window.AndroidBridge&&AndroidBridge.copyText){AndroidBridge.copyText(s);return true;}
  return false;
}
async function copySummary(){
  const c=client();if(!c)return;const s=summaryText(c);
  if(nativeCopy(s)){toast('הסיכום הועתק ✓');return;}
  try{await navigator.clipboard.writeText(s);toast('הסיכום הועתק ✓');}
  catch(e){showModal('<h2>סיכום להעתקה</h2><textarea rows="10">'+esc(s)+'</textarea>');}
}

/* ---------- מסמכים ---------- */
const DOC_CATS=[['must','חובה','b-must'],['need','לפי צורך','b-need'],['optional','רשות','b-opt']];
function viewDocs(){
  const c=client();if(!c)return needClient();
  const y=state.ui.year,d=yearData(c,y),prog=TaxCalc.docProgress(d.docs);
  let h=clientHeader(c)+'<div class="card"><h2>מרכז מסמכים — '+y+'</h2>'+yearChips(c)+
  '<div class="row between"><span class="mut">מסמכי חובה: '+prog.mustDone+'/'+prog.mustTotal+' · סך הכול '+prog.allDone+'/'+prog.total+'</span><b>'+prog.pct+'%</b></div>'+
  '<div class="progress" style="margin:8px 0"><div style="width:'+prog.pct+'%"></div></div>'+
  (prog.missing.length?'<div class="alert warn">חסרים מסמכי חובה: '+prog.missing.map(esc).join(', ')+'</div>'
                      :'<div class="alert good">כל מסמכי החובה התקבלו ✓</div>')+
  '<div class="row"><button class="btn grn" onclick="requestDocs()">💬 שלח בקשת מסמכים בוואטסאפ</button>'+
  '<button class="btn ghost" onclick="copyDocRequest()">📋 העתק רשימה</button></div>'+
  '<p class="mut">הקבצים נשמרים במכשיר בלבד (IndexedDB). גיבוי מלא כולל גם את קבצי המסמכים.</p></div>';
  DOC_CATS.forEach(cat=>{
    h+='<div class="card"><h2><span class="badge '+cat[2]+'">'+cat[1]+'</span></h2>';
    TaxCalc.DOCS.filter(x=>x[2]===cat[0]).forEach(doc=>{
      const st=(d.docs[doc[0]]||{}),files=st.files||[];
      h+='<div class="doc-item"><div class="row between"><div><b>'+esc(doc[1])+'</b><div class="mut">'+esc(doc[3])+'</div></div>'+
      '<select style="width:auto" onchange="setDocStatus(\''+doc[0]+'\',this.value)">'+
      [['missing','חסר'],['received','התקבל'],['checked','נבדק']].map(o=>'<option value="'+o[0]+'"'+((st.status||'missing')===o[0]?' selected':'')+'>'+o[1]+'</option>').join('')+'</select></div>'+
      (files.length?'<div class="row" style="margin-top:8px">'+files.map((f,i)=>
        '<span class="row" style="gap:4px">'+(f.type&&f.type.startsWith('image/')?'<img class="thumb" id="thumb-'+doc[0]+'-'+i+'" alt="">':'📄')+
        '<small>'+esc(f.name)+(f.key?'':' (הקובץ לא במכשיר)')+'</small>'+(f.key?'<button class="btn small ghost" onclick="openDocFile(\''+doc[0]+'\','+i+')">פתח</button>':'')+
        '<button class="btn small danger" onclick="removeDocFile(\''+doc[0]+'\','+i+')">✕</button></span>').join('')+'</div>':'')+
      '<div class="row" style="margin-top:8px"><label class="btn small ghost" style="cursor:pointer">📷 צילום<input type="file" accept="image/*" capture="environment" hidden onchange="uploadDoc(\''+doc[0]+'\',this)"></label>'+
      '<label class="btn small ghost" style="cursor:pointer">🖼️ גלריה / קובץ<input type="file" accept="image/*,application/pdf" hidden onchange="uploadDoc(\''+doc[0]+'\',this)"></label></div></div>';
    });
    h+='</div>';
  });
  setTimeout(loadThumbs,0);
  return h;
}
async function loadThumbs(){
  const c=client();if(!c)return;const d=yearData(c,state.ui.year);
  for(const doc of TaxCalc.DOCS){
    const files=((d.docs[doc[0]]||{}).files)||[];
    for(let i=0;i<files.length;i++){
      const img=document.getElementById('thumb-'+doc[0]+'-'+i);
      if(img&&files[i].key){const blob=await idbGet(files[i].key);if(blob)img.src=URL.createObjectURL(blob);}
    }
  }
}
function setDocStatus(id,v){const c=client();const d=yearData(c,state.ui.year);
  if(!d.docs[id])d.docs[id]={status:v,files:[]};else d.docs[id].status=v;save();render();}
async function uploadDoc(id,input){
  const f=input.files&&input.files[0];if(!f)return;
  if(f.size>15*1024*1024){toast('הקובץ גדול מ־15MB — צלם באיכות נמוכה יותר או דחס');input.value='';return;}
  if(f.type&&!(f.type.startsWith('image/')||f.type==='application/pdf')){toast('אפשר להעלות תמונה או PDF בלבד');input.value='';return;}
  const c=client(),y=state.ui.year,d=yearData(c,y);
  if(!d.docs[id])d.docs[id]={status:'received',files:[]};
  const key=c.id+'_'+y+'_'+id+'_'+uid();
  try{await idbPut(key,f);}catch(e){toast('שמירת הקובץ נכשלה');return;}
  d.docs[id].files.push({name:f.name,type:f.type,size:f.size,key:key,at:Date.now()});
  if(d.docs[id].status==='missing')d.docs[id].status='received';
  save();toast('המסמך נשמר במכשיר ✓');render();
}
async function openDocFile(id,i){
  const c=client(),d=yearData(c,state.ui.year),f=d.docs[id].files[i];
  if(!f.key){toast('הקובץ לא נמצא במכשיר');return;}
  const blob=await idbGet(f.key);if(!blob){toast('הקובץ לא נמצא במכשיר');return;}
  if(window.AndroidBridge&&AndroidBridge.beginFile){
    const ext=(f.name.match(/\.[A-Za-z0-9]+$/)||['.bin'])[0];
    const name='doc-'+Date.now()+ext;
    const bytes=new Uint8Array(await blob.arrayBuffer());
    if(AndroidBridge.beginFile(name)!=='ok'){toast('פתיחת הקובץ נכשלה');return;}
    const CHUNK=49152;
    for(let k=0;k<bytes.length;k+=CHUNK)
      if(AndroidBridge.appendFileChunk(name,bytesToB64(bytes.subarray(k,k+CHUNK)))!=='ok'){toast('פתיחת הקובץ נכשלה');return;}
    AndroidBridge.openSavedFile(name,f.type||'application/octet-stream');
    return;
  }
  window.open(URL.createObjectURL(blob),'_blank');
}
async function removeDocFile(id,i){
  if(!confirm('למחוק את קובץ המסמך מהמכשיר?'))return;
  const c=client(),d=yearData(c,state.ui.year),f=d.docs[id].files[i];
  if(f.key)await idbDel(f.key);
  d.docs[id].files.splice(i,1);save();render();
}
function docRequestText(c,y){
  const d=yearData(c,y);
  const missing=TaxCalc.DOCS.filter(doc=>{const s=(d.docs[doc[0]]||{}).status;return s!=='received'&&s!=='checked';});
  let s='שלום '+c.name+',\nלבדיקת החזר המס לשנת '+y+' אשמח לקבל:\n';
  missing.forEach(doc=>{s+='• '+doc[1]+(doc[2]==='must'?' (חובה)':'')+'\n';});
  s+='\nאפשר לצלם ולשלוח כאן בוואטסאפ. תודה!';
  return s;
}
function requestDocs(){const c=client();if(!c)return;
  if(!c.phone){toast('אין מספר טלפון ללקוח');return;}
  window.open(waLink(c.phone,docRequestText(c,state.ui.year)),'_blank');}
async function copyDocRequest(){const c=client();if(!c)return;const s=docRequestText(c,state.ui.year);
  if(nativeCopy(s)){toast('הרשימה הועתקה ✓');return;}
  try{await navigator.clipboard.writeText(s);toast('הרשימה הועתקה ✓');}
  catch(e){showModal('<h2>רשימת מסמכים להעתקה</h2><textarea rows="10">'+esc(s)+'</textarea>');}}

/* ---------- דוח ---------- */
function viewReport(){
  const c=client();if(!c)return needClient();
  const t=clientTotals(c);
  const comm=TaxCalc.commission(t.refund,state.settings.commissionPct,state.settings.vatPct);
  let h=clientHeader(c)+'<div class="card" id="reportCard"><h2>דוח בדיקת זכאות — '+esc(c.name)+'</h2>'+
  '<p class="mut">הופק ב־'+new Date().toLocaleDateString('he-IL')+' · מס־חכם · הערכה בלבד, הקביעה הסופית בידי רשות המסים</p>'+
  '<table><tr><th>שנה</th><th>הכנסה חייבת</th><th>מס מחושב</th><th>נוכה</th><th>החזר/חוב</th><th>מועד אחרון</th></tr>'+
  TaxCalc.openYears().concat([new Date().getFullYear()]).filter(y=>c.years[y]).map(y=>{const r=t.perYear[y];
    return '<tr><td>'+y+(y===new Date().getFullYear()?' (נוכחית, טרם להגשה)':'')+'</td><td>'+fmt(r.taxable)+'</td><td>'+fmt(r.totalDue)+'</td><td>'+fmt(r.totalWithheld)+'</td>'+
    '<td class="'+(r.refund>0?'grn':r.owed>0?'red':'')+'"><b>'+(r.refund>0?fmt(r.refund):r.owed>0?'−'+fmt(r.owed):'₪0')+'</b></td>'+
    '<td>'+TaxCalc.deadlineFor(y).toLocaleDateString('he-IL')+'</td></tr>';}).join('')+
  '<tr><td colspan="4"><b>סך החזר פוטנציאלי</b></td><td class="grn"><b>'+fmt(t.refund)+'</b></td><td></td></tr>'+
  '<tr><td colspan="4">כולל ריבית משוערת</td><td><b>'+fmt(t.withInt)+'</b></td><td></td></tr></table>'+
  '<h3>שכר טרחה</h3><div class="grid2">'+
  '<div><label class="f">עמלה (% מההחזר)</label><input type="number" value="'+state.settings.commissionPct+'" onchange="state.settings.commissionPct=num(this.value);save();render()"></div>'+
  '<div><label class="f">מע״מ (%)</label><input type="number" value="'+state.settings.vatPct+'" onchange="state.settings.vatPct=num(this.value);save();render()"></div></div>'+
  '<p class="mut">עמלה '+fmt(comm.base)+' + מע״מ '+fmt(comm.vat)+' = <b>'+fmt(comm.total)+'</b> · נטו ללקוח <b>'+fmt(comm.netToClient)+'</b></p>'+
  '<div class="row noprint"><button class="btn" onclick="printReport()">🖨️ הדפסה / PDF</button>'+
  (c.phone?'<a class="btn grn" style="text-decoration:none" target="_blank" href="'+waLink(c.phone,summaryText(c))+'">💬 סיכום ללקוח בוואטסאפ</a>':'')+
  '<button class="btn ghost" onclick="shareReport()">שיתוף</button></div></div>';
  return h;
}
function printReport(){
  if(window.AndroidBridge&&AndroidBridge.printPage)AndroidBridge.printPage('דוח בדיקת זכאות');
  else window.print();
}
async function shareReport(){
  const c=client();if(!c)return;const s=summaryText(c);
  if(window.AndroidBridge&&AndroidBridge.shareText){AndroidBridge.shareText(s);return;}
  if(navigator.share){try{await navigator.share({title:'בדיקת החזר מס — '+c.name,text:s});return;}catch(e){}}
  if(nativeCopy(s)){toast('הסיכום הועתק ✓');return;}
  try{await navigator.clipboard.writeText(s);toast('הסיכום הועתק ✓');}catch(e){toast('השיתוף נכשל');}
}

/* ---------- Gemini OCR לטופס 106 ---------- */
async function ocr106(input){
  const f=input.files&&input.files[0];if(!f)return;
  const key=(state.settings.geminiKey||'').trim();
  if(!key){toast('הכנס מפתח Gemini אישי בהגדרות כדי להשתמש בקריאת 106');setTab('settings');input.value='';return;}
  if(!confirm('התמונה תישלח ל־Google (Gemini) לקריאה במפתח האישי שלך. להמשיך?')){input.value='';return;}
  toast('קורא את טופס ה־106…');
  try{
    const b64=await new Promise((res,rej)=>{const r=new FileReader();
      r.onload=()=>res(String(r.result).split(',')[1]);r.onerror=rej;r.readAsDataURL(f);});
    const model=state.settings.geminiModel||'gemini-3.5-flash-lite';
    const prompt='זהו טופס 106 ישראלי. חלץ JSON בלבד במבנה {"employer":"שם מעסיק","year":שנת המס במספר,"income":הכנסה חייבת שנתית במספר (שדה 158/172),"withheld":מס הכנסה שנוכה במספר (שדה 042),"months":חודשי עבודה}. אם שדה לא ברור שים null. אל תנחש מספרים.';
    const call=async m=>{
      const r=await fetch('https://generativelanguage.googleapis.com/v1beta/models/'+m+':generateContent',{
        method:'POST',headers:{'Content-Type':'application/json','x-goog-api-key':key},
        body:JSON.stringify({contents:[{parts:[{text:prompt},{inlineData:{mimeType:f.type||'image/jpeg',data:b64}}]}],
          generationConfig:{responseMimeType:'application/json'}})});
      if(!r.ok)throw new Error('HTTP '+r.status);
      const j=await r.json();
      return JSON.parse(j.candidates[0].content.parts.map(p=>p.text||'').join(''));
    };
    let out;
    try{out=await call(model);}
    catch(e){ if(String(e.message).includes('404')){state.settings.geminiModel='gemini-3.5-flash-lite';save();out=await call('gemini-3.5-flash-lite');} else throw e; }
    const warn=[];
    if(out.year&&+out.year!==state.ui.year)warn.push('⚠️ הטופס משנת '+out.year+' ואתה מחשב את '+state.ui.year);
    if(+out.income>0&&+out.withheld>+out.income*0.6)warn.push('⚠️ המס שנוכה גבוה במיוחד ביחס להכנסה — בדוק קריאה');
    if(!(+out.income>0))warn.push('⚠️ לא נקראה הכנסה חייבת');
    showModal('<h2 style="margin-top:0">📷 תוצאת קריאת 106</h2>'+
    (warn.length?'<div class="alert warn">'+warn.map(esc).join('<br>')+'</div>':'')+
    '<p class="mut">קריאה אוטומטית — בדוק מול הטופס לפני הוספה:</p>'+
    '<label class="f">מעסיק</label><input id="ocr_name" value="'+esc(out.employer||'')+'">'+
    '<div class="grid2"><div><label class="f">הכנסה חייבת</label><input id="ocr_income" type="number" value="'+esc(Math.max(0,+out.income||0)||'')+'"></div>'+
    '<div><label class="f">מס שנוכה</label><input id="ocr_withheld" type="number" value="'+esc(Math.max(0,+out.withheld||0)||'')+'"></div>'+
    '<div><label class="f">חודשים</label><input id="ocr_months" type="number" value="'+esc(Math.min(12,Math.max(1,+out.months||12)))+'"></div></div>'+
    '<div class="row" style="margin-top:14px"><button class="btn grow" onclick="applyOcr()">הוסף למחשבון</button>'+
    '<button class="btn ghost" onclick="closeModal()">ביטול</button></div>',{kind:'ocr'});
  }catch(e){toast('קריאת ה־106 נכשלה: '+e.message);}
  input.value='';
}
function applyOcr(){
  const c=client(),d=yearData(c,state.ui.year);
  d.incomes.push({kind:'salary',name:$('#ocr_name').value||'מעסיק',income:$('#ocr_income').value,
    withheld:$('#ocr_withheld').value,months:$('#ocr_months').value||12});
  save();closeModal(true);toast('הנתונים נוספו ✓');render();
}

/* ---------- הגדרות, גיבוי, עדכונים ---------- */
function viewSettings(){
  const s=state.settings;
  return '<div class="card"><h2>הגדרות</h2>'+
  '<div class="switch-row"><span>מצב בהיר</span><input type="checkbox" class="sw" '+(s.theme==='light'?'checked':'')+
  ' onchange="state.settings.theme=this.checked?\'light\':\'dark\';save();render()"></div>'+
  '<div class="grid2"><div><label class="f">עמלה ברירת מחדל (%)</label><input type="number" value="'+s.commissionPct+'" onchange="state.settings.commissionPct=num(this.value);save()"></div>'+
  '<div><label class="f">מע״מ (%)</label><input type="number" value="'+s.vatPct+'" onchange="state.settings.vatPct=num(this.value);save()"></div></div>'+
  '<h3>נעילת PIN</h3><p class="mut">מומלץ: נתוני הלקוחות רגישים ונשמרים במכשיר בלבד.</p>'+
  '<div class="row"><input id="pinInput" dir="ltr" type="password" inputmode="numeric" placeholder="PIN חדש (4+ ספרות)" style="flex:1">'+
  '<button class="btn small" onclick="setPin()">קבע PIN</button>'+
  (s.pinHash?'<button class="btn small danger" onclick="state.settings.pinHash=\'\';save();render();toast(\'הנעילה בוטלה\')">בטל נעילה</button>':'')+'</div></div>'+

  '<div class="card"><h2>Gemini — קריאת טפסי 106</h2>'+
  '<div class="alert warn">המפתח נשמר במכשיר בלבד. <b>לעולם אל תשלח מפתח API בצ׳אט, בוואטסאפ או בצילום מסך.</b> אם שיתפת מפתח — מחק אותו ב־Google AI Studio וצור חדש.</div>'+
  '<label class="f">מפתח Gemini אישי'+(s.geminiKey?' (מפתח שמור במכשיר)':'')+'</label><input type="password" value="" placeholder="'+(s.geminiKey?'להחלפה הדבק מפתח חדש':'הדבק כאן בלבד')+'" onchange="if(this.value.trim()){state.settings.geminiKey=this.value.trim();save();toast(\'המפתח נשמר במכשיר\');render();}">'+
  '<label class="f">מודל</label><select onchange="state.settings.geminiModel=this.value;save()">'+
  ['gemini-3.5-flash-lite'].map(m=>
    '<option value="'+m+'"'+(s.geminiModel===m?' selected':'')+'>'+m+(m==='gemini-3.5-flash-lite'?' (מומלץ)':'')+'</option>').join('')+'</select>'+
  '<button class="btn small danger" style="margin-top:10px" onclick="state.settings.geminiKey=\'\';save();render();toast(\'המפתח נמחק\')">מחק מפתח</button></div>'+

  '<div class="card"><h2>טבלאות מס</h2><p class="mut">מדרגות ונקודת זיכוי לשנים 2020–2026 לפי לוחות הניכויים של רשות המסים. '+
  'אומת 29.12.2026: 2020 — נקודה 219₪/חודש, מדרגות 75,960/108,960/174,960/243,120/505,920/651,600, הגשה עד 31.12.2026 (דף טופס 135 ב־gov.il). נקודות ילדים מחושבות לפי כללי כל שנה (שינויי 2022 ו־2024). 2026 ניתנת לעריכה אם תתעדכן.</p>'+
  '<table><tr><th>שנה</th><th>נקודת זיכוי/חודש</th><th>מדרגות שנתיות</th></tr>'+
  Object.keys(TaxCalc.TAX_YEARS).map(y=>{const t=(s.tables&&s.tables[y])||TaxCalc.TAX_YEARS[y];
    return '<tr><td>'+y+'</td><td>'+t.creditPoint+'₪</td><td style="font-size:12px">'+
    t.brackets.map(b=>(b[0]==null||b[0]===Infinity?'מעל':(+b[0]).toLocaleString('he-IL'))+': '+Math.round(b[1]*100)+'%').join(' · ')+'</td></tr>';}).join('')+'</table>'+
  '<details><summary>עריכת טבלאות (JSON)</summary><textarea id="tablesJson" rows="8" dir="ltr" style="text-align:left;font-size:12px">'+
  esc(JSON.stringify(s.tables||TaxCalc.TAX_YEARS,null,1))+'</textarea>'+
  '<div class="row" style="margin-top:8px"><button class="btn small" onclick="saveTables()">שמור טבלאות</button>'+
  '<button class="btn small ghost" onclick="state.settings.tables=null;save();render();toast(\'שוחזרו טבלאות ברירת המחדל\')">שחזר ברירת מחדל</button></div></details></div>'+

  '<div class="card"><h2>גיבוי ופרטיות</h2>'+
  '<p class="mut">כל הנתונים מקומיים במכשיר, בלי חשבון ובלי שרת. גיבוי מלא כולל לקוחות, חישובים ו<b>קבצי המסמכים עצמם</b> — לא מפתח Gemini ולא PIN. שמור את הגיבוי במקום מוצפן.</p><p class="mut">💾 '+backupAgeText()+'</p>'+
  '<div class="row"><button class="btn small" onclick="exportBackup()">ייצוא גיבוי</button>'+
  '<label class="btn small ghost" style="cursor:pointer">ייבוא גיבוי<input type="file" accept="application/json" hidden onchange="importBackup(this)"></label></div></div>'+

  '<div class="card"><h2>אודות ועדכונים</h2><p class="mut">מס־חכם · גרסה '+APP_VERSION+'<br>'+
  'מקורות: <a target="_blank" href="'+GOV_135+'">שירות טופס 135 ב־gov.il</a> · '+
  '<a target="_blank" href="'+GOV_SIMULATOR+'">סימולטור רשות המסים</a> · לוחות ניכויים.<br>'+
  'האפליקציה מספקת הערכה מקצועית; הקביעה הסופית בידי רשות המסים.</p>'+
  '<label class="f">כתובת version.json</label><input dir="ltr" style="text-align:left" value="'+esc(s.versionUrl||DEFAULT_VERSION_URL)+'" onchange="if(validUpdateUrl(this.value.trim())){state.settings.versionUrl=this.value.trim();save();}else{toast(\'מטעמי אבטחה מותרת רק כתובת העדכונים הרשמית\');render();}">'+
  '<div class="row" style="margin-top:10px"><button class="btn small" onclick="checkUpdate()">בדוק עדכון</button><button class="btn small" onclick="shareApk()">שתף את האפליקציה</button></div>'+
  '<div id="updateStatus" style="margin-top:8px"></div>'+
  '<p class="mut" id="updateDiag" style="margin-top:8px;font-size:12.5px">'+esc(updateDiagText())+'</p></div>';
}
function saveTables(){
  try{const v=normalizeTables(JSON.parse($('#tablesJson').value));
    if(!v)throw new Error('bad');
    state.settings.tables=v;save();toast('הטבלאות נשמרו ✓');render();
  }catch(e){toast('JSON לא תקין');}
}
async function sha256Hex(bytes){
  const d=await crypto.subtle.digest('SHA-256',bytes);
  return [...new Uint8Array(d)].map(b=>b.toString(16).padStart(2,'0')).join('');
}
async function setPin(){
  const v=$('#pinInput').value.trim();
  if(v.length<4){toast('PIN חייב 4 ספרות לפחות');return;}
  state.settings.pinHash=await sha256Hex(new TextEncoder().encode('mashechzer:'+v));
  save();toast('הנעילה הופעלה 🔒');render();
}
async function blobToB64(blob){const buf=new Uint8Array(await blob.arrayBuffer());let s='';
  for(let i=0;i<buf.length;i+=32768)s+=String.fromCharCode.apply(null,buf.subarray(i,i+32768));return btoa(s);}
function b64ToBlob(b64,type){const bin=atob(b64),buf=new Uint8Array(bin.length);
  for(let i=0;i<bin.length;i++)buf[i]=bin.charCodeAt(i);return new Blob([buf],{type:type||'application/octet-stream'});}
async function exportBackup(){
  toast('מכין גיבוי מלא כולל מסמכים…');
  try{
    const clients=JSON.parse(JSON.stringify(state.clients));let fileCount=0,missing=0;
    for(const c of clients)for(const y of Object.keys(c.years||{})){
      const docs=(c.years[y]||{}).docs||{};
      for(const k of Object.keys(docs))for(const f of (docs[k].files||[])){
        if(f.key){const blob=await idbGet(f.key);
          if(blob){f.dataB64=await blobToB64(blob);fileCount++;}else missing++;}
      }
    }
    try{localStorage.setItem('mas_last_backup',String(Date.now()))}catch(e){}
    const data={app:'mashechzer',version:APP_VERSION,exportedAt:new Date().toISOString(),includesDocuments:true,
      clients:clients,settings:{theme:state.settings.theme,commissionPct:state.settings.commissionPct,
      vatPct:state.settings.vatPct,tables:state.settings.tables}};
    const text=JSON.stringify(data);
    const name='mashechzer-backup-full-'+new Date().toISOString().slice(0,10)+'.json';
    if(window.AndroidBridge&&AndroidBridge.downloadText){
      AndroidBridge.downloadText(name,text,'application/json');
    }else{
      const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type:'application/json'}));
      a.download=name;a.click();
    }
    toast('גיבוי מלא יוצא: '+clients.length+' לקוחות, '+fileCount+' מסמכים'+(missing?' ('+missing+' קבצים חסרו במכשיר)':'')+' — שמור במקום מוצפן');
  }catch(e){toast('הגיבוי נכשל: '+e.message);}
}
async function importBackup(input){
  const f=input.files&&input.files[0];if(!f)return;
  try{const data=JSON.parse(await f.text());
    if(!Array.isArray(data.clients))throw new Error('מבנה לא תקין');
    const hasDocs=data.clients.some(c=>Object.values(c.years||{}).some(y=>Object.values((y||{}).docs||{}).some(d=>(d.files||[]).some(x=>x.dataB64))));
    if(!confirm('לייבא '+data.clients.length+' לקוחות'+(hasDocs?' כולל קבצי המסמכים':' (גיבוי ישן — בלי קבצי מסמכים)')+'? הנתונים הנוכחיים יוחלפו.'))return;
    for(const c of state.clients)for(const y of Object.keys(c.years||{})){
      const docs=(c.years[y]||{}).docs||{};
      for(const k of Object.keys(docs))for(const ff of (docs[k].files||[]))
        if(ff.key)await idbDel(ff.key);
    }
    const keep={geminiKey:state.settings.geminiKey,geminiModel:state.settings.geminiModel,
      versionUrl:state.settings.versionUrl,pinHash:state.settings.pinHash};
    const imported=normalizeState(data,false); /* בלי PIN/מפתח/כתובת עדכונים מהקובץ */
    /* שחזור קבצי המסמכים ל־IndexedDB (מפתחות חדשים, בלי לסמוך על מפתחות מהקובץ) */
    let restored=0;
    for(const c of imported.clients)for(const y of Object.keys(c.years||{})){
      const docs=(c.years[y]||{}).docs||{};
      for(const k of Object.keys(docs))for(const ff of (docs[k].files||[])){
        if(ff.dataB64){const key=c.id+'_'+y+'_'+k+'_'+uid();
          try{await idbPut(key,b64ToBlob(ff.dataB64,ff.type));ff.key=key;restored++;}catch(e){ff.key='';}
          delete ff.dataB64;
        }else ff.key='';
      }
    }
    state.clients=imported.clients;
    Object.assign(state.settings,imported.settings,keep);
    state.ui.clientId=state.clients[0]?state.clients[0].id:null;
    save();toast('הגיבוי יובא ✓'+(restored?' שוחזרו '+restored+' מסמכים':''));render();
  }catch(e){toast('ייבוא נכשל: '+e.message);}
  input.value='';
}
let pendingUpdate=null;
const UPDATE_PREFIX='https://raw.githubusercontent.com/hillelitzkovitz-source/Hillel-Apps/main/tax/';
function validUpdateUrl(u){return typeof u==='string'&&u.trim().startsWith(UPDATE_PREFIX);}
function updateUrl(){const u=state.settings&&state.settings.versionUrl;return validUpdateUrl(u)?u.trim():DEFAULT_VERSION_URL;}
/* כתובת שמורה ריקה/ישנה/לא רשמית לא תשבור את הבדיקה בשקט — חוזרים לברירת המחדל הרשמית */
try{if(state.settings&&state.settings.versionUrl&&!validUpdateUrl(state.settings.versionUrl))state.settings.versionUrl=DEFAULT_VERSION_URL;}catch(e){}
const UPDATE_DIAG_KEY='mashechzer_update_diag_v1';
const UPDATE_RESUME_MS=60*60*1000; /* בדיקה חוזרת בחזרה לאפליקציה אם עברה שעה */
let updateColdDone=false,updatePending=false,updateInFlight=false,updateRetryTimer=null;
function updateLocked(){return !!$('#pinLock');}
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
  (v.mandatory?'<div class="alert warn">זהו עדכון חובה — יש לעדכן כדי להמשיך להשתמש באפליקציה.</div>':'')+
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
    updateStatus('<p><b>יש גרסה חדשה: '+esc(v.versionName||'')+'</b>'+(v.mandatory?' (עדכון חובה)':'')+(v.changelog?'<br>'+esc(v.changelog):'')+
    '<br><span class="mut">ההורדה תאומת ב־SHA-256, ואנדרואיד יבקש אישור להתקנה מעל הקיים. הנתונים נשמרים.</span></p>'+
    '<button class="btn small" id="dlUpdateBtn" onclick="downloadUpdate()">הורד והתקן</button><div id="updateProgress"></div>');
  }catch(e){writeUpdateDiag({t:started,result:'error',error:String((e&&e.message)||e),source:'manual'});updateStatus('<p class="mut">בדיקת העדכון נכשלה ('+esc(e.message)+'). בדוק חיבור ונסה שוב.</p>');}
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
    const b=window.AndroidBridge||null;
    if(b&&b.canInstallApks&&!b.canInstallApks()){
      setProg(0,'צריך לאשר פעם אחת התקנה מהאפליקציה. נפתח מסך ההגדרות — אשר וחזור לכאן.');
      b.openInstallSettings();updSetBtns(btns,false);updBusy=false;return;}
    const urls=v.apkBase64Parts&&v.apkBase64Parts.length?v.apkBase64Parts:(v.apkBase64Url?[v.apkBase64Url]:[]);
    if(urls.length&&!urls.every(validUpdateUrl))throw new Error('כתובת הורדה לא מאושרת — העדכון בוטל');
    if(!urls.length){
      if(v.apkUrl){(function(u){window.open(u,'_blank');})(v.apkUrl);setProg(100,'ההורדה נפתחה בדפדפן. פתח את הקובץ שהורד כדי להתקין מעל הקיים.');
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
    const name='mashechzer-'+(v.versionName||'update')+'.apk';
    await updWriteApk(b,name,clean,setProg);
    setProg(100,'פותח את ההתקנה — אשר כדי לעדכן מעל הקיים.');
    if(b.installSavedApk(name)!=='ok')throw new Error('לא ניתן לפתוח את ההתקנה');
    updBusy=false;
  }catch(e){
    updBusy=false;updSetBtns(btns,false);
    updShowError(prog,(e&&e.message)||String(e),'downloadUpdate');
    toast('העדכון נכשל');
  }
}

/* ---------- נעילה והפעלה ---------- */
let pinFails=0,pinLockUntil=0,hiddenAt=0;
document.addEventListener('visibilitychange',()=>{
  if(document.hidden)hiddenAt=Date.now();
  else{
    const willLock=hiddenAt&&Date.now()-hiddenAt>120000&&state.settings.pinHash&&!$('#pinLock');
    hiddenAt=0;
    if(willLock){if(!updateColdDone||updateDue())updatePending=true;maybeLock();}
    else if(window.__onAppResume)window.__onAppResume();
  }
});
async function maybeLock(){
  if(!state.settings.pinHash){autoCheckUpdate();return;}
  if($('#pinLock'))return;
  const div=document.createElement('div');div.id='pinLock';
  div.innerHTML='<div class="box"><div style="font-size:44px">🔒</div><h2>מס־חכם</h2>'+
  '<p style="color:#bcd0f2">הזן PIN כדי לפתוח. נתוני הלקוחות נשמרים במכשיר בלבד.</p>'+
  '<input id="pinTry" dir="ltr" type="password" inputmode="numeric" placeholder="PIN" style="text-align:center;font-size:22px;letter-spacing:6px">'+
  '<button class="btn" style="width:100%;margin-top:14px" id="pinGo">פתח</button><div id="pinErr" style="color:#ff9b9b;margin-top:10px"></div></div>';
  document.body.appendChild(div);
  const tryOpen=async()=>{
    if(Date.now()<pinLockUntil){$('#pinErr').textContent='יותר מדי ניסיונות — נסה שוב בעוד דקה';return;}
    const h=await sha256Hex(new TextEncoder().encode('mashechzer:'+$('#pinTry').value.trim()));
    if(h===state.settings.pinHash){pinFails=0;div.remove();autoCheckUpdate();}
    else{pinFails++;
      if(pinFails>=5){pinFails=0;pinLockUntil=Date.now()+60000;$('#pinErr').textContent='יותר מדי ניסיונות — נעול לדקה';}
      else $('#pinErr').textContent='PIN שגוי';
      $('#pinTry').value='';}
  };
  $('#pinGo').onclick=tryOpen;
  $('#pinTry').addEventListener('keydown',e=>{if(e.key==='Enter')tryOpen();});
  setTimeout(()=>$('#pinTry').focus(),100);
}
render();
maybeLock();

function shareApk(){if(window.AndroidBridge&&AndroidBridge.shareApk)AndroidBridge.shareApk();else toast('השיתוף אינו זמין בגרסה זו');}
