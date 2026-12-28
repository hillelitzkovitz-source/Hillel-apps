/* אבחון־פרו 1.0.4 — עוזר המאבחנת הדידקטית.
   כלי תיעוד, הזנת ציונים ופענוח מסייע. אינו מכיל פריטי מבחן או נורמות
   של מבחנים תקניים; ההעברה בחומרים המורשים והאבחנה באחריות המאבחנת. */
'use strict';
const APP_VERSION='1.0.8',APP_VERSION_CODE=9;
const DEFAULT_VERSION_URL='https://raw.githubusercontent.com/hillelitzkovitz-source/Hillel-Apps/main/ivchun/version.json';
const LS_KEY='ivchunbayit_v1';
const $=s=>document.querySelector(s);
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8);
let toastTimer=null;
function toast(msg){const t=$('#toast');t.textContent=msg;t.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.classList.remove('show'),3000);
  if(window.AndroidBridge&&AndroidBridge.vibrate)try{AndroidBridge.vibrate(18)}catch(e){}}
function bridge(){return window.AndroidBridge||null;}
function openExternal(url){const b=bridge();if(b&&b.openUrl)b.openUrl(url);else window.open(url,'_blank');}
function shareText(title,text){const b=bridge();if(b&&b.shareText)b.shareText(title,text);
  else if(navigator.share)navigator.share({title:title,text:text}).catch(()=>{});
  else if(navigator.clipboard){navigator.clipboard.writeText(text);toast('הטקסט הועתק');}}
function printNow(job){const b=bridge();if(b&&b.printPage)b.printPage(job||'ivchun-bayit');else window.print();}
function waTo(phone,text){
  let p=String(phone||'').replace(/\D/g,'');
  if(p.startsWith('00'))p=p.slice(2);
  if(p.startsWith('0'))p='972'+p.slice(1);
  if(p.length<9||p.length>15){toast('מספר הטלפון לא תקין');return;}
  openExternal('https://wa.me/'+p+'?text='+encodeURIComponent(text));
}
function localISO(d){d=d||new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');}

/* ---------- מצב ---------- */
function defaultExaminee(){return {id:uid(),name:'',birthdate:'',grade:'',school:'',parentName:'',parentPhone:'',
  referral:'',background:'',history:'',assessmentDate:localISO(),status:'חדש',
  tags:[],battery:[],results:{},observations:[],documents:[],questionnaires:{parent:{},teacher:{}},
  interpretation:{text:'',approved:false},selectedRecs:[],tahiGoals:[],followUpDate:'',createdAt:Date.now()};}
function defaultSettings(){return {theme:'light',fontScale:1,contrast:false,pinHash:'',pinLen:0,
  diagnostician:'',license:'',versionUrl:DEFAULT_VERSION_URL,
  geminiKey:'',geminiModel:'gemini-3.5-flash-lite'};}
function normalizeExaminee(e){
  const d=defaultExaminee();
  Object.keys(d).forEach(k=>{if(e[k]==null)e[k]=d[k];});
  if(!e.results||typeof e.results!=='object')e.results={};
  if(!e.questionnaires||typeof e.questionnaires!=='object')e.questionnaires={parent:{},teacher:{}};
  if(!e.questionnaires.parent)e.questionnaires.parent={};
  if(!e.questionnaires.teacher)e.questionnaires.teacher={};
  if(!e.interpretation||typeof e.interpretation!=='object')e.interpretation={text:'',approved:false};
  ['tags','battery','observations','documents','selectedRecs','tahiGoals'].forEach(k=>{
    if(!Array.isArray(e[k]))e[k]=[];});
  return e;
}
function normalizeState(s){
  s.settings=Object.assign(defaultSettings(),s.settings||{});
  if(!Array.isArray(s.examinees))s.examinees=[];
  if(!Array.isArray(s.normTables))s.normTables=[];
  s.examinees.forEach(normalizeExaminee);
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
let ui={tab:'home',examineeId:null,sub:null,q:'',batteryCat:'',sessionTest:null};
let unlocked=false,pinEntry='',pinSetupStep=0,pinFirst='';
let saveTimer=null;
function saveNow(){try{localStorage.setItem(LS_KEY,JSON.stringify(state));}
  catch(e){toast('האחסון מלא — מחקי מסמכים ישנים');}}
function save(){clearTimeout(saveTimer);saveTimer=setTimeout(saveNow,150);}
let hiddenAt=0;
document.addEventListener('visibilitychange',()=>{
  if(document.hidden){clearTimeout(saveTimer);saveNow();hiddenAt=Date.now();}
  else{
    const willLock=unlocked&&hiddenAt&&Date.now()-hiddenAt>5*60*1000;
    hiddenAt=0;
    if(willLock){lockNow();toast('האפליקציה ננעלה מטעמי פרטיות');}
    /* נעול (כולל נעילה הרגע) — __onAppResume רק מסמן בדיקה ממתינה לפתיחה, לא מציג חלון */
    if(window.__onAppResume)window.__onAppResume();
  }
});
window.addEventListener('pagehide',()=>{clearTimeout(saveTimer);saveNow();});
function exById(id){return state.examinees.find(e=>e.id===id)||null;}
function currentEx(){return exById(ui.examineeId);}
function applySettings(){
  document.body.classList.toggle('dark',state.settings.theme==='dark');
  document.body.classList.toggle('contrast',!!state.settings.contrast);
  document.documentElement.style.setProperty('--fs',(16*(state.settings.fontScale||1))+'px');
}

/* ---------- IndexedDB למסמכים ותמונות ---------- */
let idb=null;
function openIdb(){return new Promise((res,rej)=>{if(idb)return res(idb);
  const rq=indexedDB.open('ivchunbayit_files',1);
  rq.onupgradeneeded=()=>rq.result.createObjectStore('files');
  rq.onsuccess=()=>{idb=rq.result;res(idb);};rq.onerror=()=>rej(rq.error);});}
async function idbPut(k,v){const db=await openIdb();return new Promise((res,rej)=>{
  const tx=db.transaction('files','readwrite');tx.objectStore('files').put(v,k);
  tx.oncomplete=res;tx.onerror=()=>rej(tx.error);});}
async function idbGet(k){const db=await openIdb();return new Promise((res,rej)=>{
  const rq=db.transaction('files').objectStore('files').get(k);
  rq.onsuccess=()=>res(rq.result);rq.onerror=()=>rej(rq.error);});}
async function idbDel(k){const db=await openIdb();return new Promise(res=>{
  const tx=db.transaction('files','readwrite');tx.objectStore('files').delete(k);
  tx.oncomplete=res;tx.onerror=res;});}
function hydrateFiles(){
  document.querySelectorAll('img[data-file]').forEach(async img=>{
    try{const v=await idbGet(img.dataset.file);if(v)img.src=v;}catch(e){}});
}
function fileToDataUrl(file,maxPx){
  return new Promise((res,rej)=>{
    if(!file.type.startsWith('image/')){
      const r=new FileReader();r.onload=()=>res(r.result);r.onerror=rej;r.readAsDataURL(file);return;}
    const img=new Image();
    img.onload=()=>{
      const scale=Math.min(1,(maxPx||1000)/Math.max(img.width,img.height));
      const c=document.createElement('canvas');
      c.width=Math.round(img.width*scale);c.height=Math.round(img.height*scale);
      c.getContext('2d').drawImage(img,0,0,c.width,c.height);
      res(c.toDataURL('image/jpeg',0.75));};
    img.onerror=rej;
    img.src=URL.createObjectURL(file);
  });
}

/* ---------- PIN ---------- */
async function hashPin(pin){ /* פורמט ישן — לאימות ולשדרוג בלבד */
  try{const d=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('ivchun:'+pin));
    return [...new Uint8Array(d)].map(b=>b.toString(16).padStart(2,'0')).join('');}
  catch(e){let h=0;const s='ivchun:'+pin;for(let i=0;i<s.length;i++)h=(h*31+s.charCodeAt(i))>>>0;return 'h'+h;}
}
function hexOf(buf){return [...new Uint8Array(buf)].map(b=>b.toString(16).padStart(2,'0')).join('');}
async function setPin(pin){
  try{
    const salt=crypto.getRandomValues(new Uint8Array(16));
    const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(pin),'PBKDF2',false,['deriveBits']);
    const bits=await crypto.subtle.deriveBits(
      {name:'PBKDF2',salt:salt,iterations:120000,hash:'SHA-256'},key,256);
    state.settings.pinHash='v2:'+hexOf(salt)+':'+hexOf(bits);
  }catch(e){state.settings.pinHash=await hashPin(pin);}
  state.settings.pinLen=pin.length;
}
async function verifyPin(pin){
  const stored=state.settings.pinHash||'';
  if(stored.startsWith('v2:')){
    try{
      const parts=stored.split(':');
      const salt=new Uint8Array(parts[1].match(/../g).map(h=>parseInt(h,16)));
      const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(pin),'PBKDF2',false,['deriveBits']);
      const bits=await crypto.subtle.deriveBits(
        {name:'PBKDF2',salt:salt,iterations:120000,hash:'SHA-256'},key,256);
      return hexOf(bits)===parts[2];
    }catch(e){return false;}
  }
  return await hashPin(pin)===stored;
}
let pinFailures=0,pinLockUntil=0;
function viewLock(){
  const setup=!state.settings.pinHash;
  const title=setup?(pinSetupStep===0?'הגדרת קוד PIN':'אימות הקוד'):'אבחון־פרו נעולה';
  const sub=setup?'בחרי קוד בן 4 ספרות לפחות. הנתונים במכשיר בלבד.'
    :'הזיני את קוד ה־PIN כדי להמשיך.';
  return '<div class="card" style="text-align:center;max-width:420px;margin:30px auto">'+
    '<div style="font-size:44px">🔒</div><h2>'+title+'</h2><p class="mut">'+sub+'</p>'+
    '<div class="pindots">'+'●'.repeat(pinEntry.length)+'</div>'+
    '<div class="pinpad">'+[1,2,3,4,5,6,7,8,9,'',0,'⌫'].map(n=>
      n===''?'<span></span>':'<button onclick="pinKey(\''+n+'\')">'+n+'</button>').join('')+'</div>'+
    (setup?'':'<p class="mut small">שכחת את הקוד? אין שחזור.</p>')+
    '</div>';
}
async function pinKey(k){
  if(Date.now()<pinLockUntil){toast('יותר מדי ניסיונות — נסי שוב בעוד דקה');return;}
  if(k==='⌫')pinEntry=pinEntry.slice(0,-1);
  else if(pinEntry.length<8)pinEntry+=k;
  render();
  const setup=!state.settings.pinHash;
  if(setup){
    if(pinSetupStep===0&&pinEntry.length>=4){
      showModal('<h2 style="margin-top:0">קוד בן '+pinEntry.length+' ספרות</h2>'+
        '<div class="row"><button class="btn grow" onclick="pinConfirmFirst()">המשך לאימות</button>'+
        '<button class="btn ghost" onclick="closeModal();pinEntry=\'\';render()">בחירה מחדש</button></div>');
    }else if(pinSetupStep===1&&pinEntry.length===pinFirst.length){
      if(pinEntry===pinFirst){
        await setPin(pinEntry);saveNow();
        pinEntry='';pinFirst='';pinSetupStep=0;unlocked=true;
        toast('הקוד הוגדר ✓');render();setTimeout(autoCheckUpdate,800);
      }else{pinEntry='';pinFirst='';pinSetupStep=0;toast('הקודים לא תאמו — נסי שוב');render();}
    }
  }else if(pinEntry.length>=4){
    const expectedLen=state.settings.pinLen||0;
    if(expectedLen&&pinEntry.length<expectedLen)return;
    if(await verifyPin(pinEntry)){
      if(!state.settings.pinHash.startsWith('v2:')||!expectedLen){
        await setPin(pinEntry);saveNow(); /* שדרוג פורמט ישן */
      }
      pinFailures=0;pinEntry='';unlocked=true;render();setTimeout(autoCheckUpdate,800);
    }else if(expectedLen||pinEntry.length>=8){
      pinEntry='';pinFailures++;
      if(pinFailures>=5){pinFailures=0;pinLockUntil=Date.now()+60000;
        toast('יותר מדי ניסיונות שגויים — המתיני דקה');}
      else toast('קוד שגוי');
      render();
    }
  }
}
function pinConfirmFirst(){pinFirst=pinEntry;pinEntry='';pinSetupStep=1;closeModal();render();}
function lockNow(){unlocked=false;pinEntry='';ui.examineeId=null;ui.sub=null;
  modalStack=[];renderModal();stopTimer();render();}

/* ---------- ניווט, מודאלים, חזרה ---------- */
function setTab(tab){ui.tab=tab;if(tab==='home'){ui.examineeId=null;ui.sub=null;}render();}
document.querySelectorAll('#tabs button').forEach(b=>b.onclick=()=>{if(unlocked)setTab(b.dataset.tab);});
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
  if(kind){
    const idx=modalStack.findIndex(m=>m.kind===kind);
    if(idx>=0){modalStack.length=idx+1;
      modalStack[idx]={html:html,fields:modalStack[idx].fields,kind:kind,mandatory:!!(opts&&opts.mandatory)};
      renderModal();return;}}
  modalStack.push({html:html,fields:{},kind:kind,mandatory:!!(opts&&opts.mandatory)});renderModal();}
function closeModal(){const top=modalStack[modalStack.length-1];
  if(!top){$('#modalRoot').innerHTML='';document.body.classList.remove('has-modal');return;}
  if(top.kind==='timer'&&timerState&&timerState.running&&!timerClosingIntentional)
    toast('הטיימר ממשיך ברקע ויתריע בסיום');
  captureModalFields(top);modalStack.pop();renderModal();}
function modalBackdrop(e){if(e.target!==e.currentTarget)return;
  const top=modalStack[modalStack.length-1];if(top&&top.mandatory)return;closeModal();}
function appBack(){
  if(!unlocked)return false;
  const top=modalStack[modalStack.length-1];
  if(top){if(top.mandatory)return true;closeModal();return true;}
  if(ui.sub){
    if(ui.sub==='edit'&&!confirm('לצאת מעריכת התיק בלי לשמור?'))return true;
    if(ui.sub.startsWith('test:')&&!confirm('לצאת מכרטיס המבחן בלי לשמור ציונים?'))return true;
    ui.sub=null;render();return true;}
  if(ui.tab!=='home'){ui.tab='home';render();return true;}
  if(ui.examineeId){ui.examineeId=null;render();return true;}
  return false;
}
window.appBack=appBack;

let lastViewKey=null;
function render(){
  const viewKey=[unlocked,ui.tab,ui.sub,ui.examineeId].join('|');
  const keepScroll=viewKey===lastViewKey;lastViewKey=viewKey;
  const sy=window.scrollY||0;
  const ae=document.activeElement,aeId=ae&&ae.id?ae.id:null;
  const selStart=ae&&typeof ae.selectionStart==='number'?ae.selectionStart:null;
  applySettings();
  document.querySelectorAll('#tabs button').forEach(b=>b.classList.toggle('on',b.dataset.tab===ui.tab));
  const app=$('#app');
  if(!unlocked){app.innerHTML=viewLock();return;}
  if(ui.tab==='home')app.innerHTML=ui.examineeId?viewExaminee():viewHome();
  else if(ui.tab==='battery')app.innerHTML=viewBattery();
  else if(ui.tab==='profile')app.innerHTML=viewProfile();
  else if(ui.tab==='report')app.innerHTML=viewReport();
  else app.innerHTML=viewMore();
  hydrateFiles();
  window.scrollTo(0,keepScroll?sy:0);
  if(aeId){const el=document.getElementById(aeId);
    if(el&&document.activeElement!==el){el.focus();
      if(selStart!=null&&el.setSelectionRange)try{el.setSelectionRange(selStart,selStart);}catch(e){}}}
}
function disclaimerHtml(){
  return '<div class="alert"><b>גבול מקצועי:</b> האפליקציה היא כלי תיעוד, הזנת ציונים ופענוח מסייע. '+
    'היא אינה מכילה פריטי מבחן, גירויים או טבלאות נורמות של מבחנים תקניים (MOXO, Rey, Raven, וכסלר ועוד) — '+
    'ההעברה נעשית בחומרים המורשים שבידייך, והמרת ציונים רק מטבלאות שהזנת בעצמך. האבחנה וההמלצות באחריותך המקצועית.</div>';
}
function needExamineeHtml(what){
  return '<div class="card"><h2>'+what+'</h2><p class="mut">קודם בחרי נבדק מהרשימה.</p>'+
    '<button class="btn" onclick="setTab(\'home\')">לרשימת הנבדקים</button></div>';
}
function examineePickerHtml(){
  if(!state.examinees.length)return '';
  return '<div class="card no-print"><label class="f" style="margin-top:0">נבדק</label>'+
    '<select onchange="if(window.captureInterp)captureInterp();ui.examineeId=this.value;render()">'+
    state.examinees.map(e=>'<option value="'+e.id+'"'+(e.id===ui.examineeId?' selected':'')+'>'+
      esc(e.name||'ללא שם')+(e.grade?' · כיתה '+esc(e.grade):'')+'</option>').join('')+'</select></div>';
}

/* ---------- בית: רשימת נבדקים ---------- */
function viewHome(){
  const q=(ui.q||'').trim();
  const list=state.examinees.filter(e=>!q||(e.name||'').includes(q));
  const due=state.examinees.filter(e=>e.followUpDate&&e.followUpDate<=localISO());
  let h='<div class="card"><div class="row between"><h2 style="margin:0">תיקי נבדקים</h2>'+
    '<button class="btn" onclick="newExaminee()">+ נבדק חדש</button></div>'+
    '<input id="home_q" placeholder="חיפוש לפי שם…" value="'+esc(ui.q)+'" oninput="ui.q=this.value;render()" style="margin-top:12px">'+
    '</div>';
  if(due.length)h+='<div class="alert">⏰ <b>מעקב/אבחון חוזר הגיע מועדו:</b> '+
    due.map(e=>esc(e.name)+' ('+fmtDate(e.followUpDate)+')').join(', ')+'</div>';
  if(!list.length)h+='<div class="card"><p class="mut">אין עדיין נבדקים.</p></div>';
  list.forEach(e=>{
    const age=ageYears(e.birthdate);
    const done=(e.battery||[]).filter(id=>e.results[id]&&e.results[id].done).length;
    h+='<div class="card"><div class="row between"><h3 style="margin:0">'+esc(e.name||'ללא שם')+'</h3>'+
      '<span class="badge">'+esc(e.status||'')+'</span></div>'+
      '<p class="mut" style="margin:6px 0">'+(age?age.label+' · ':'')+(e.grade?'כיתה '+esc(e.grade)+' · ':'')+
      (e.school?esc(e.school)+' · ':'')+'מבחנים: '+done+'/'+(e.battery||[]).length+'</p>'+
      ((e.battery||[]).length?'<div class="progress"><div style="width:'+Math.round(done/e.battery.length*100)+'%"></div></div>':'')+
      '<div class="row" style="margin-top:10px"><button class="btn small" onclick="openExaminee(\''+e.id+'\')">פתח תיק</button>'+
      '<button class="btn small ghost" onclick="ui.examineeId=\''+e.id+'\';setTabKeep(\'profile\')">פרופיל</button>'+
      '<button class="btn small ghost" onclick="ui.examineeId=\''+e.id+'\';setTabKeep(\'report\')">דוח</button></div></div>';
  });
  return h;
}
function setTabKeep(tab){ui.tab=tab;render();}
function newExaminee(){
  const e=defaultExaminee();state.examinees.unshift(e);save();
  ui.examineeId=e.id;ui.sub='edit';render();
}
function openExaminee(id){ui.examineeId=id;ui.sub=null;ui.tab='home';render();}

/* ---------- תיק נבדק ---------- */
function viewExaminee(){
  const e=currentEx();if(!e){ui.examineeId=null;return viewHome();}
  if(ui.sub==='edit')return viewExamineeEdit(e);
  if(ui.sub==='planner')return viewPlanner(e);
  if(ui.sub==='session')return viewSession(e);
  if(ui.sub==='questionnaires')return viewQuestionnaires(e);
  if(ui.sub&&ui.sub.startsWith('test:'))return viewTestCard(e,ui.sub.slice(5));
  const age=ageYears(e.birthdate);
  const pr=computeProfile(e,allTests(),DOMAINS,QUAL_PCT);
  let h='<div class="card"><div class="row between"><h2 style="margin:0">'+esc(e.name||'ללא שם')+'</h2>'+
    '<span class="badge">'+esc(e.status||'')+'</span></div>'+
    '<p class="mut">'+(age?age.label:'גיל לא הוזן')+(e.grade?' · כיתה '+esc(e.grade):'')+(e.school?' · '+esc(e.school):'')+
    '<br>תאריך אבחון: '+fmtDate(e.assessmentDate)+
    (e.parentName?'<br>הורה: '+esc(e.parentName)+(e.parentPhone?' · <span dir="ltr">'+esc(e.parentPhone)+'</span>':''):'')+'</p>'+
    (e.referral?'<p><b>סיבת הפניה:</b> '+esc(e.referral)+'</p>':'')+
    '<div class="row">'+
    '<button class="btn small" onclick="ui.sub=\'edit\';render()">עריכת תיק</button>'+
    '<button class="btn small gold" onclick="ui.sub=\'planner\';render()">תכנון סוללה</button>'+
    '<button class="btn small" onclick="ui.sub=\'session\';render()">▶ מפגש אבחון</button>'+
    '<button class="btn small ghost" onclick="ui.sub=\'questionnaires\';render()">שאלונים</button>'+
    '<button class="btn small ghost" onclick="setTabKeep(\'profile\')">פרופיל</button>'+
    '<button class="btn small ghost" onclick="setTabKeep(\'report\')">דוח</button></div></div>';
  h+='<div class="card"><h3 style="margin-top:0">סוללת המבחנים ('+(e.battery||[]).length+')</h3>';
  if(!(e.battery||[]).length)h+='<p class="mut">טרם נבחרה סוללה.</p>';
  (e.battery||[]).forEach((id,i)=>{
    const t=testById(id);if(!t)return;
    const r=e.results[id]||{};
    h+='<div class="row between" style="padding:8px 0;border-bottom:1px solid var(--line)">'+
      '<div><b>'+(i+1)+'. '+esc(t.name)+'</b><br><span class="mut small">'+esc(t.cat)+' · '+esc(t.domain)+'</span></div>'+
      '<div class="row">'+(r.done?'<span class="badge ok">הושלם</span>':'<span class="badge warn">ממתין</span>')+
      '<button class="btn small" onclick="ui.sub=\'test:'+id+'\';render()">ציונים</button></div></div>';
  });
  h+='</div>';
  if(pr.strengths.length||pr.weaknesses.length){
    h+='<div class="card"><h3 style="margin-top:0">תמונת פרופיל מהירה</h3>'+
      (pr.strengths.length?'<p>💪 <b>חוזקות:</b> '+pr.strengths.map(p=>esc(p.domain)).join(', ')+'</p>':'')+
      (pr.weaknesses.length?'<p>🎯 <b>לחיזוק:</b> '+pr.weaknesses.map(p=>esc(p.domain)).join(', ')+'</p>':'')+
      '<button class="btn small ghost" onclick="setTabKeep(\'profile\')">לפרופיל המלא</button></div>';
  }
  h+='<div class="card"><h3 style="margin-top:0">מסמכים וסריקות</h3>'+
    '<div class="row" style="flex-wrap:wrap;gap:10px">'+
    (e.documents||[]).map(d=>'<div style="text-align:center">'+
      ((d.mime==='application/pdf'||/\.pdf$/i.test(d.name||''))
        ?'<div class="thumb" style="display:flex;align-items:center;justify-content:center;font-size:34px;background:var(--chip)">📄</div>'
        :'<img class="thumb" data-file="'+d.fileId+'" alt="">')+
      '<div class="small">'+esc(d.name)+'</div>'+
      '<button class="btn small ghost" onclick="delDocument(\''+d.id+'\')">מחק</button></div>').join('')+
    '</div><label class="f">הוספת מסמך/צילום (אבחון קודם, תוצר, דוח בית ספר)</label>'+
    '<input type="file" accept="image/*,.pdf" capture="environment" onchange="addDocument(this)">'+
    '<p class="mut small">נשמר במכשיר בלבד. קבצי PDF נשמרים כקובץ; תמונות מוצגות כממוזערות.</p></div>';
  h+='<div class="card"><button class="btn danger small" onclick="deleteExaminee()">מחיקת תיק הנבדק</button></div>';
  return h;
}
function viewExamineeEdit(e){
  const f=(label,id,val,type)=>'<label class="f">'+label+'</label><input id="'+id+'" type="'+(type||'text')+'" value="'+esc(val||'')+'">';
  return '<div class="card"><h2>תיק נבדק</h2>'+
    f('שם מלא','ex_name',e.name)+
    '<div class="grid2"><div>'+f('תאריך לידה','ex_birth',e.birthdate,'date')+'</div>'+
    '<div>'+f('כיתה','ex_grade',e.grade)+'</div></div>'+
    f('בית ספר','ex_school',e.school)+
    '<div class="grid2"><div>'+f('שם הורה','ex_parent',e.parentName)+'</div>'+
    '<div>'+f('טלפון הורה (וואטסאפ)','ex_phone',e.parentPhone,'tel')+'</div></div>'+
    '<div class="grid2"><div>'+f('תאריך אבחון','ex_date',e.assessmentDate,'date')+'</div>'+
    '<div><label class="f">סטטוס</label><select id="ex_status">'+
    ['חדש','בתהליך אבחון','ממתין לשאלונים','בפענוח','דוח מוכן','הסתיים'].map(s=>
      '<option'+(e.status===s?' selected':'')+'>'+s+'</option>').join('')+'</select></div></div>'+
    '<label class="f">סיבת הפניה / שאלת הפניה</label><textarea id="ex_referral" rows="3">'+esc(e.referral)+'</textarea>'+
    '<label class="f">רקע התפתחותי ורפואי רלוונטי</label><textarea id="ex_background" rows="4">'+esc(e.background)+'</textarea>'+
    '<label class="f">היסטוריה לימודית ואבחונים קודמים</label><textarea id="ex_history" rows="4">'+esc(e.history)+'</textarea>'+
    f('תאריך מעקב / אבחון חוזר','ex_follow',e.followUpDate,'date')+
    '<div class="row" style="margin-top:14px"><button class="btn grow" onclick="saveExamineeEdit()">שמירה</button>'+
    '<button class="btn ghost" onclick="ui.sub=null;render()">חזרה</button></div></div>';
}
function saveExamineeEdit(){
  const e=currentEx();if(!e)return;
  const v=id=>{const el=document.getElementById(id);return el?el.value.trim():'';};
  e.name=v('ex_name');e.birthdate=v('ex_birth');e.grade=v('ex_grade');e.school=v('ex_school');
  e.parentName=v('ex_parent');e.parentPhone=v('ex_phone');e.assessmentDate=v('ex_date');
  e.status=v('ex_status');e.referral=v('ex_referral');e.background=v('ex_background');
  e.history=v('ex_history');e.followUpDate=v('ex_follow');
  save();ui.sub=null;toast('התיק נשמר ✓');render();
}
function deleteExaminee(){
  const e=currentEx();if(!e)return;
  if(!confirm('למחוק את תיק "'+(e.name||'')+'" וכל נתוניו? לא ניתן לשחזר.'))return;
  (e.documents||[]).forEach(d=>idbDel(d.fileId));
  state.examinees=state.examinees.filter(x=>x.id!==e.id);save();
  ui.examineeId=null;ui.sub=null;toast('התיק נמחק');render();
}
async function addDocument(input){
  const e=currentEx();const file=input.files&&input.files[0];if(!e||!file)return;
  try{
    const dataUrl=await fileToDataUrl(file,1200);
    const fileId='doc_'+uid();
    await idbPut(fileId,dataUrl);
    e.documents.push({id:uid(),fileId:fileId,name:file.name.slice(0,40),mime:file.type||'',date:Date.now()});
    save();toast('המסמך נשמר ✓');render();
  }catch(err){toast('שמירת המסמך נכשלה');}
  input.value='';
}
function delDocument(id){
  const e=currentEx();if(!e)return;
  const d=e.documents.find(x=>x.id===id);
  if(d)idbDel(d.fileId);
  e.documents=e.documents.filter(x=>x.id!==id);save();render();
}

function ageWarning(t,ageY){
  if(ageY==null||!t.age||t.age==='כל גיל')return '';
  const m=String(t.age).match(/^([\d.]+)–([\d.]+|מבוגרים)$/);
  if(!m)return '';
  const from=parseFloat(m[1]),to=m[2]==='מבוגרים'?999:parseFloat(m[2]);
  return (ageY<from||ageY>to)?' <span class="badge warn">מחוץ לטווח הגיל של המבחן</span>':'';
}
/* ---------- מתכנן סוללה ---------- */
function viewPlanner(e){
  const age=ageYears(e.birthdate);
  let h='<div class="card"><h2>תכנון סוללת מבחנים</h2>'+
    '<p class="mut">'+esc(e.name||'')+(age?' · '+age.label:'')+'. בחרי שאלות הפניה — האפליקציה תציע סוללה, ואת מחליטה מה להעביר בפועל מהחומרים המורשים שלך.</p>'+
    '<div class="chips">'+REFERRAL_TAGS.map(t=>
      '<button class="chip'+((e.tags||[]).includes(t[0])?' on':'')+'" onclick="toggleTag(\''+t[0]+'\')">'+esc(t[1])+'</button>').join('')+'</div>'+
    '<button class="btn gold" onclick="applySuggestedBattery()">הצע סוללה לפי הבחירה</button></div>';
  BATTERY.forEach(cat=>{
    h+='<div class="card"><h3 style="margin-top:0">'+esc(cat.cat)+'</h3>';
    cat.tests.forEach(t=>{
      const on=(e.battery||[]).includes(t.id);
      h+='<div class="row between" style="padding:8px 0;border-bottom:1px solid var(--line)">'+
        '<div class="grow"><b>'+esc(t.name)+'</b>'+ageWarning(t,age?age.years:null)+'<br><span class="mut small">גיל '+esc(t.age)+' · '+esc(t.domain)+'</span></div>'+
        '<button class="chip'+(on?' on':'')+'" onclick="toggleBatteryTest(\''+t.id+'\')">'+(on?'✓ בסוללה':'הוסף')+'</button></div>';
    });
    h+='</div>';
  });
  h+='<div class="card"><button class="btn grow" onclick="ui.sub=null;render()">סיום — חזרה לתיק</button></div>';
  return h;
}
function toggleTag(tag){
  const e=currentEx();if(!e)return;
  e.tags=e.tags||[];
  e.tags=e.tags.includes(tag)?e.tags.filter(t=>t!==tag):e.tags.concat(tag);
  save();render();
}
function applySuggestedBattery(){
  const e=currentEx();if(!e)return;
  const age=ageYears(e.birthdate);
  const suggested=suggestBattery(e.tags||[],REFERRAL_TAGS,age?age.years:null);
  if(!suggested.length){toast('בחרי קודם שאלת הפניה');return;}
  e.battery=[...new Set((e.battery||[]).concat(suggested))];
  save();toast('נוספו '+suggested.length+' מבחנים מוצעים');render();
}
function toggleBatteryTest(id){
  const e=currentEx();if(!e)return;
  e.battery=e.battery||[];
  e.battery=e.battery.includes(id)?e.battery.filter(x=>x!==id):e.battery.concat(id);
  save();render();
}

/* ---------- לשונית סוללה: קטלוג מבחנים ---------- */
function viewBattery(){
  const e=currentEx();
  let h=disclaimerHtml();
  h+='<div class="card"><h2>סוללת המבחנים</h2>'+
    '<p class="mut">מסכי הזנת ציונים לכל מבחן: מטרה, צ׳ק־ליסט העברה, טיימר, ציוני גלם, ציון תקן ואחוזון. '+
    'ההעברה עצמה בחומרים המורשים שלך.</p>'+
    (e?'<p>נבדק נוכחי: <b>'+esc(e.name||'ללא שם')+'</b></p>'
      :'<p class="mut">לא נבחר נבדק — בחירת מבחן תבקש לבחור תיק.</p>')+'</div>';
  BATTERY.forEach(cat=>{
    h+='<div class="card"><h3 style="margin-top:0">'+esc(cat.cat)+'</h3>';
    cat.tests.forEach(t=>{
      const inBat=e&&(e.battery||[]).includes(t.id);
      const done=e&&e.results[t.id]&&e.results[t.id].done;
      h+='<div style="padding:9px 0;border-bottom:1px solid var(--line)">'+
        '<div class="row between"><b>'+esc(t.name)+'</b>'+
        '<span>'+(done?'<span class="badge ok">הושלם</span> ':'')+(inBat?'<span class="badge">בסוללה</span>':'')+'</span></div>'+
        '<p class="mut small" style="margin:4px 0">'+esc(t.purpose)+'</p>'+
        '<span class="mut small">גיל '+esc(t.age)+' · תחום '+esc(t.domain)+'</span>'+
        '<div class="row" style="margin-top:7px">'+
        '<button class="btn small" onclick="openTestFromCatalog(\''+t.id+'\')">פתח כרטיס ציונים</button>'+
        (e&&!inBat?'<button class="btn small ghost" onclick="toggleBatteryTest(\''+t.id+'\')">הוסף לסוללה</button>':'')+
        '</div></div>';
    });
    h+='</div>';
  });
  return h;
}
function openTestFromCatalog(id){
  if(!currentEx()){toast('בחרי קודם נבדק');setTab('home');return;}
  ui.tab='home';ui.sub='test:'+id;render();
}

/* ---------- כרטיס מבחן: ציונים ---------- */
function resultOf(e,testId){
  e.results[testId]=e.results[testId]||{fields:{},scaled:{},percentile:{},qual:'',notes:'',done:false,photos:[],durationSec:0};
  const r=e.results[testId];
  r.fields=r.fields||{};r.scaled=r.scaled||{};r.percentile=r.percentile||{};r.photos=r.photos||[];
  return r;
}
function normTableFor(testId,fieldKey,ageY){
  const tables=state.normTables.filter(t=>t.testId===testId&&t.fieldKey===fieldKey);
  if(!tables.length)return null;
  if(ageY!=null){
    const exact=tables.find(t=>ageY>=+t.ageFrom&&ageY<=+t.ageTo);
    if(exact)return exact;
  }
  return tables[0];
}
function viewTestCard(e,testId){
  const t=testById(testId);if(!t)return '<div class="card">מבחן לא נמצא</div>';
  const r=resultOf(e,testId);
  const age=ageYears(e.birthdate);
  let h='<div class="card"><div class="row between"><h2 style="margin:0">'+esc(t.name)+'</h2>'+
    (r.done?'<span class="badge ok">הושלם</span>':'<span class="badge warn">בתהליך</span>')+'</div>'+
    '<p class="mut">'+esc(e.name||'')+(age?' · '+age.label:'')+' · גילי המבחן '+esc(t.age)+' · תחום '+esc(t.domain)+'</p>'+
    '<p>'+esc(t.purpose)+'</p>'+
    (age?ageWarning(t,age.years):'')+
    (t.scaleNote?'<div class="alert">'+esc(t.scaleNote)+'</div>':'')+
    (r.durationSec?'<p class="mut small">זמן מצטבר בטיימר האפליקציה: '+Math.round(r.durationSec/60)+' דקות</p>':'')+
    '<h3>צ׳ק־ליסט העברה</h3><ul>'+t.checklist.map(c=>'<li>'+esc(c)+'</li>').join('')+'</ul>'+
    (t.timer?'<div class="row"><button class="btn small gold" onclick="startTimer(\''+testId+'\','+t.timer+')">⏱ טיימר '+Math.round(t.timer/60)+' דקות</button>'+
      '<span class="mut small">זמן מומלץ בלבד; ההנחיות המחייבות במדריך המבחן.</span></div>':'')+
    '</div>';
  h+='<div class="card"><h3 style="margin-top:0">ציונים</h3>'+
    '<p class="mut small">הזיני ציון גלם מההעברה שלך. ציון תקן/אחוזון: ידנית מהמדריך, או אוטומטית מטבלת נורמות שהזנת בעצמך (בלשונית עוד). בלי טבלה — לא יומצאו נורמות.</p>'+
    '<table><tr><th>מדד</th><th>ציון גלם</th><th>ציון תקן</th><th>אחוזון</th></tr>';
  t.fields.forEach(f=>{
    const key=f[0];
    const isText=(f[1].includes('(טקסט)'));
    const hasNorm=!!normTableFor(testId,key,age?age.years:null);
    h+='<tr><td>'+esc(f[1])+(f[2]?' <span class="mut small">('+esc(f[2])+')</span>':'')+
      (hasNorm?' <span class="badge ok">יש טבלה שלך</span>':'')+'</td>'+
      '<td><input id="raw_'+key+'" value="'+esc(r.fields[key]==null?'':r.fields[key])+'" '+(isText?'':'inputmode="decimal"')+'></td>'+
      '<td>'+(isText?'<span class="mut">—</span>':'<input id="scaled_'+key+'" inputmode="decimal" value="'+esc(r.scaled[key]==null?'':r.scaled[key])+'">')+'</td>'+
      '<td>'+(isText?'<span class="mut">—</span>':'<input id="pct_'+key+'" inputmode="decimal" value="'+esc(r.percentile[key]==null?'':r.percentile[key])+'">')+'</td></tr>';
  });
  h+='</table>'+
    '<div class="row"><button class="btn small ghost" onclick="applyNormTables(\''+testId+'\')">המר מטבלאות הנורמות שלי</button>'+
    '<span class="mut small">ממלא ציון תקן ואחוזון רק למדדים שיש להם טבלה שהזנת.</span></div>'+
    '<label class="f">הערכה איכותית כללית למבחן</label><select id="test_qual">'+
    QUAL_LEVELS.map(q=>'<option value="'+esc(q)+'"'+(r.qual===q?' selected':'')+'>'+(q||'— ללא —')+'</option>').join('')+'</select>'+
    '<label class="f">הערות ותצפיות במבחן</label><textarea id="test_notes" rows="3">'+esc(r.notes||'')+'</textarea>'+
    '<label class="f">צילום תוצר הנבדק (למשל ציור, כתיבה)</label>'+
    '<input type="file" accept="image/*" capture="environment" onchange="addTestPhoto(this,\''+testId+'\')">'+
    '<div class="row" style="gap:10px;margin-top:8px">'+
    r.photos.map(p=>'<div style="text-align:center"><img class="thumb" data-file="'+p.fileId+'" alt="">'+
      '<div><button class="btn small ghost" onclick="delTestPhoto(\''+testId+'\',\''+p.id+'\')">מחק</button></div></div>').join('')+'</div>'+
    '<div class="row" style="margin-top:14px">'+
    '<button class="btn grow" onclick="saveTestCard(\''+testId+'\',true)">שמירה וסימון כהושלם</button>'+
    '<button class="btn ghost" onclick="saveTestCard(\''+testId+'\',false)">שמירת טיוטה</button>'+
    '<button class="btn ghost" onclick="exitTestCard()">חזרה לתיק</button></div></div>';
  return h;
}
function exitTestCard(){
  if(confirm('לצאת בלי לשמור את הציונים שהוזנו במסך זה?')){ui.sub=null;render();}
}
function readTestCard(testId){
  const e=currentEx();const t=testById(testId);const r=resultOf(e,testId);
  t.fields.forEach(f=>{
    const key=f[0];
    const raw=document.getElementById('raw_'+key);
    const sc=document.getElementById('scaled_'+key);
    const pc=document.getElementById('pct_'+key);
    if(raw)r.fields[key]=raw.value.trim();
    if(sc)r.scaled[key]=sc.value.trim();
    if(pc)r.percentile[key]=pc.value.trim();
  });
  const q=document.getElementById('test_qual');if(q)r.qual=q.value;
  const n=document.getElementById('test_notes');if(n)r.notes=n.value;
  return r;
}
function saveTestCard(testId,markDone){
  const e=currentEx();if(!e)return;
  const r=readTestCard(testId);
  if(markDone){r.done=true;r.doneDate=localISO();
    if(!(e.battery||[]).includes(testId))e.battery=(e.battery||[]).concat(testId);}
  save();toast(markDone?'המבחן נשמר והושלם ✓':'הטיוטה נשמרה');
  ui.sub=null;render();
}
function applyNormTables(testId){
  const e=currentEx();const t=testById(testId);if(!e||!t)return;
  readTestCard(testId);
  const r=resultOf(e,testId);
  const age=ageYears(e.birthdate);
  let applied=0,below=0;
  t.fields.forEach(f=>{
    const key=f[0];
    const table=normTableFor(testId,key,age?age.years:null);
    if(!table)return;
    const conv=convertNorm(table.rows,r.fields[key]);
    if(!conv)return;
    if(conv.belowRange){below++;return;}
    if(conv.scaled!=null)r.scaled[key]=String(conv.scaled);
    if(conv.percentile!=null)r.percentile[key]=String(conv.percentile);
    applied++;
  });
  save();
  toast(applied?('הומרו '+applied+' מדדים מהטבלאות שלך ✓'+(below?' · '+below+' מתחת לטווח הטבלה — לא הומרו':''))
    :(below?'הציון מתחת לשורה הנמוכה בטבלה שלך — לא הומצאה נורמה':'אין טבלת נורמות שלך למדדים עם ציון גלם'));
  render();
}
async function addTestPhoto(input,testId){
  const e=currentEx();const file=input.files&&input.files[0];if(!e||!file)return;
  readTestCard(testId);
  try{
    const dataUrl=await fileToDataUrl(file,1200);
    const fileId='photo_'+uid();
    await idbPut(fileId,dataUrl);
    resultOf(e,testId).photos.push({id:uid(),fileId:fileId});
    save();toast('הצילום נשמר ✓');render();
  }catch(err){toast('שמירת הצילום נכשלה');}
  input.value='';
}
function delTestPhoto(testId,photoId){
  const e=currentEx();if(!e)return;
  readTestCard(testId);
  const r=resultOf(e,testId);
  const p=r.photos.find(x=>x.id===photoId);
  if(p)idbDel(p.fileId);
  r.photos=r.photos.filter(x=>x.id!==photoId);save();render();
}

/* ---------- מפגש אבחון: סדר, טיימרים, תצפיות ---------- */
let timerState=null,timerInt=null,timerClosingIntentional=false;
function fmtClock(sec){
  sec=Math.max(0,Math.round(sec));
  const m=Math.floor(sec/60),s=sec%60;
  return String(m).padStart(2,'0')+':'+String(s).padStart(2,'0');
}
function recordTimerElapsed(){
  const e=currentEx();
  if(!e||!timerState||!timerState.testId)return;
  const elapsed=Math.round((Date.now()-timerState.startedAt)/1000)-timerState.pausedTotal;
  if(elapsed>0){
    const r=resultOf(e,timerState.testId);
    r.durationSec=(r.durationSec||0)+elapsed;save();
  }
}
function startTimer(testId,seconds){
  stopTimer();
  timerState={testId:testId,total:seconds,left:seconds,running:true,
    startedAt:Date.now(),endAt:Date.now()+seconds*1000,pausedAt:0,pausedTotal:0};
  showModal(timerHtml(),{kind:'timer'});
  timerInt=setInterval(()=>{
    if(!timerState||!timerState.running)return;
    timerState.left=Math.max(0,Math.round((timerState.endAt-Date.now())/1000));
    const el=document.getElementById('timerClock');
    if(el)el.textContent=fmtClock(timerState.left);
    if(timerState.left<=0){
      recordTimerElapsed();
      stopTimerKeep();
      const b=bridge();
      if(b&&b.vibrate)b.vibrate(400);
      if(b&&b.notify)b.notify('אבחון־פרו','הטיימר הסתיים');
      toast('⏰ הזמן הסתיים');
      const el2=document.getElementById('timerClock');if(el2)el2.textContent='00:00';
    }
  },500);
}
function timerHtml(){
  const t=timerState?testById(timerState.testId):null;
  return '<h2 style="margin-top:0">⏱ '+(t?esc(t.name):'טיימר')+'</h2>'+
    '<div class="timer-big" id="timerClock">'+fmtClock(timerState?timerState.left:0)+'</div>'+
    '<p class="mut" style="text-align:center">זמן מומלץ בלבד — ההנחיות המחייבות במדריך המבחן.</p>'+
    '<div class="row"><button class="btn grow" onclick="toggleTimer()">השהה / המשך</button>'+
    '<button class="btn ghost" onclick="addTimerMinute()">+ דקה</button>'+
    '<button class="btn ghost" onclick="finishTimer()">סיום וסגירה</button></div>';
}
function toggleTimer(){
  if(!timerState)return;
  if(timerState.running){timerState.running=false;timerState.pausedAt=Date.now();
    timerState.left=Math.max(0,Math.round((timerState.endAt-Date.now())/1000));}
  else{timerState.running=true;
    timerState.pausedTotal+=Math.round((Date.now()-timerState.pausedAt)/1000);
    timerState.endAt=Date.now()+timerState.left*1000;}
}
function addTimerMinute(){if(timerState){timerState.left+=60;timerState.endAt+=60000;
  const el=document.getElementById('timerClock');if(el)el.textContent=fmtClock(timerState.left);}}
function finishTimer(){
  recordTimerElapsed();stopTimer();
  timerClosingIntentional=true;closeModal();timerClosingIntentional=false;
  render();
}
function stopTimerKeep(){if(timerInt)clearInterval(timerInt);timerInt=null;if(timerState)timerState.running=false;}
function stopTimer(){stopTimerKeep();timerState=null;}

function viewSession(e){
  const battery=e.battery||[];
  let h='<div class="card"><h2>מפגש אבחון — '+esc(e.name||'')+'</h2>'+
    '<p class="mut">סדר ההעברה המומלץ: מהקל והמעניין לקשה, הפסקות בין מבחנים ארוכים, מבחני קשב לא בסוף כשהנבדק עייף. את קובעת את הסדר בפועל.</p>';
  if(!battery.length)h+='<p class="mut">אין סוללה. חזרי לתכנון סוללה.</p>';
  battery.forEach((id,i)=>{
    const t=testById(id);if(!t)return;
    const r=e.results[id]||{};
    h+='<div class="row between" style="padding:9px 0;border-bottom:1px solid var(--line)">'+
      '<div><b>'+(i+1)+'. '+esc(t.name)+'</b> '+(r.done?'<span class="badge ok">הושלם</span>':'')+
      '<br><span class="mut small">'+esc(t.cat)+(t.timer?' · כ־'+Math.round(t.timer/60)+' דק׳':'')+'</span></div>'+
      '<div class="row">'+
      (i>0?'<button class="btn small ghost" onclick="moveBattery(\''+id+'\',-1)">↑</button>':'')+
      (i<battery.length-1?'<button class="btn small ghost" onclick="moveBattery(\''+id+'\',1)">↓</button>':'')+
      (t.timer?'<button class="btn small gold" onclick="startTimer(\''+id+'\','+t.timer+')">⏱</button>':'')+
      '<button class="btn small" onclick="ui.sub=\'test:'+id+'\';render()">ציונים</button></div></div>';
  });
  h+='</div>';
  h+='<div class="card"><h3 style="margin-top:0">תצפית חיה</h3>'+
    '<div class="chips">'+OBS_CHIPS.map(c=>'<button class="chip" onclick="addObservation(\''+c+'\')">'+c+'</button>').join('')+'</div>'+
    '<div class="row"><input id="obs_text" class="grow" placeholder="תצפית חופשית…" value="'+esc(ui.obsDraft||'')+'" oninput="ui.obsDraft=this.value">'+
    '<button class="btn" onclick="addObservation(document.getElementById(\'obs_text\').value)">הוסף</button></div>'+
    ((e.observations||[]).length?'<ul>'+e.observations.map((o,i)=>
      '<li><span class="mut small">'+esc(o.time||'')+'</span> '+esc(o.text)+
      ' <button class="btn small ghost" onclick="delObservation('+i+')">✕</button></li>').join('')+'</ul>'
      :'<p class="mut">עדיין אין תצפיות.</p>')+
    '<button class="btn ghost" onclick="ui.sub=null;render()">חזרה לתיק</button></div>';
  return h;
}
function moveBattery(id,dir){
  const e=currentEx();if(!e)return;
  const i=e.battery.indexOf(id),j=i+dir;
  if(j<0||j>=e.battery.length)return;
  const tmp=e.battery[i];e.battery[i]=e.battery[j];e.battery[j]=tmp;
  save();render();
}
function addObservation(text){
  const e=currentEx();if(!e||!String(text||'').trim())return;
  const now=new Date();
  e.observations.push({time:String(now.getHours()).padStart(2,'0')+':'+String(now.getMinutes()).padStart(2,'0'),
    text:String(text).trim()});
  ui.obsDraft='';save();render();
}
function delObservation(i){
  const e=currentEx();if(!e)return;
  e.observations.splice(i,1);save();render();
}

/* ---------- שאלוני הורים ומורה ---------- */
function viewQuestionnaires(e){
  let h='<div class="card"><h2>שאלונים — '+esc(e.name||'')+'</h2>'+
    '<p class="mut">מילוי באפליקציה או שליחה בוואטסאפ להורה/מורה והזנת התשובות כאן. '+
    'הסיכום הוא מדד תיאורי בלבד, לא ציון תקני.</p></div>';
  [['parent','שאלון הורים',PARENT_Q],['teacher','שאלון מורה',TEACHER_Q]].forEach(([kind,title,qs])=>{
    const ans=e.questionnaires[kind]||{};
    const score=questionnaireScore(ans);
    h+='<div class="card"><div class="row between"><h3 style="margin:0">'+title+'</h3>'+
      (score?'<span class="badge">סיכום '+score.sum+'/'+score.max+' ('+score.pct+'%)</span>':'<span class="badge warn">לא מולא</span>')+'</div>';
    qs.forEach((q,i)=>{
      h+='<label class="f">'+(i+1)+'. '+esc(q)+'</label><div class="chips">'+
        LIKERT.map((l,v)=>'<button class="chip'+(ans[i]===v?' on':'')+
          '" onclick="setQAnswer(\''+kind+'\','+i+','+v+')">'+l+'</button>').join('')+'</div>';
    });
    h+='<div class="row" style="margin-top:10px">'+
      '<button class="btn small" onclick="sendQuestionnaireWa(\''+kind+'\')">שלח בוואטסאפ למילוי</button>'+
      '<button class="btn small ghost" onclick="clearQuestionnaire(\''+kind+'\')">נקה תשובות</button></div></div>';
  });
  h+='<div class="card"><button class="btn ghost" onclick="ui.sub=null;render()">חזרה לתיק</button></div>';
  return h;
}
function setQAnswer(kind,i,v){
  const e=currentEx();if(!e)return;
  e.questionnaires[kind][i]=v;save();render();
}
function clearQuestionnaire(kind){
  const e=currentEx();if(!e)return;
  if(!confirm('לנקות את תשובות השאלון?'))return;
  e.questionnaires[kind]={};save();render();
}
function sendQuestionnaireWa(kind){
  const e=currentEx();if(!e)return;
  const qs=kind==='parent'?PARENT_Q:TEACHER_Q;
  const title=kind==='parent'?'שאלון הורים':'שאלון מורה';
  const text='שלום, לקראת האבחון של '+(e.name||'הילד/ה')+' אשמח למילוי '+title+
    ' קצר. לכל היגד סמנו: אף פעם / לפעמים / לעתים קרובות / כמעט תמיד.\n\n'+
    qs.map((q,i)=>(i+1)+'. '+q).join('\n')+
    '\n\nאפשר להשיב כאן בוואטסאפ עם מספרי ההיגדים והתשובות. תודה!';
  if(kind==='parent'&&e.parentPhone)waTo(e.parentPhone,text);
  else shareText(title,text);
}
