/* חותם 1.0.5 (לשעבר כשרות־בית) */
const APP_VERSION='1.0.7', APP_VERSION_CODE=8;
const DEFAULT_VERSION_URL='https://raw.githubusercontent.com/hillelitzkovitz-source/Hillel-Apps/main/kashrut/version.json';
const UPDATE_PREFIX='https://raw.githubusercontent.com/hillelitzkovitz-source/Hillel-Apps/main/kashrut/';
function validUpdateUrl(u){return typeof u==='string'&&u.trim().startsWith(UPDATE_PREFIX)}
/* כתובת שמורה ריקה/לא תקפה -> תמיד ברירת המחדל הרשמית, כדי שבדיקה לא תישבר בשקט */
function effectiveVersionUrl(){const u=state&&state.settings?state.settings.versionUrl:'';return validUpdateUrl(u)?u.trim():DEFAULT_VERSION_URL}
const $=s=>document.querySelector(s);
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
/* מחרוזת JS בטוחה בתוך onclick="..." — esc לבד לא מספיק (&#39; מפוענח חזרה לגרש) */
const jsq=s=>"'"+String(s==null?'':s).replace(/\\/g,'\\\\').replace(/'/g,"\\'").replace(/\r/g,'\\r').replace(/\n/g,'\\n').replace(/&/g,'&amp;').replace(/"/g,'&quot;')+"'";
function openExternalUrl(url){try{if(window.AndroidBridge&&AndroidBridge.openExternal&&AndroidBridge.openExternal(url))return}catch(e){}window.open(url,'_blank')}
function printPage(){try{if(window.AndroidBridge&&AndroidBridge.printPage){AndroidBridge.printPage();return}}catch(e){}window.print()}
function fetchTimeout(url,opts,ms){const c=new AbortController();const h=setTimeout(()=>c.abort(),ms||9000);
 return fetch(url,Object.assign({},opts||{},{signal:c.signal})).finally(()=>clearTimeout(h))}
const GEMINI_MODELS=['gemini-3.5-flash-lite','gemini-3.8-flash','gemini-4-hydrogen','gemini-4-neon','gemini-4-carbon'];

let state=load();
function defaults(){return{
  products:[], recent:[], favorites:[],
  standards:{accepted:['rabanut','rabanut-mehadrin','eda','beit-yosef','ou','ok','star-k'],
    chalavYisrael:false,bishulYisrael:false,glatt:false,pesachStrict:false,waiting:'6h'},
  settings:{theme:'dark',versionUrl:DEFAULT_VERSION_URL,geminiKey:'',geminiModel:'gemini-3.5-flash-lite'},
  pesachChecks:{}, timers:{}
}}
function normalizeState(s){
  const d=defaults();if(!s||typeof s!=='object')return d;
  const st={...d,...s,standards:{...d.standards,...(s.standards||{})},
    settings:{...d.settings,...(s.settings||{})}};
  if(!Array.isArray(st.products))st.products=[];
  if(!Array.isArray(st.recent))st.recent=[];
  if(!Array.isArray(st.favorites))st.favorites=[];
  if(!Array.isArray(st.standards.accepted))st.standards.accepted=d.standards.accepted;
  if(!st.pesachChecks||typeof st.pesachChecks!=='object'||Array.isArray(st.pesachChecks))st.pesachChecks={};
  if(!st.timers||typeof st.timers!=='object'||Array.isArray(st.timers))st.timers={};
  Object.keys(st.timers).forEach(k=>{const t=st.timers[k];
    if(!t||typeof t.end!=='number'||!/^[A-Za-z0-9_-]+$/.test(k))delete st.timers[k]});
  st.products=st.products.filter(p=>p&&typeof p==='object').map(p=>{
    if(!/^[A-Za-z0-9_-]+$/.test(String(p.id||'')))p.id=uid();
    p.barcode=String(p.barcode||'').replace(/\D/g,'');
    return p});
  const ids=new Set(st.products.map(p=>p.id));
  st.favorites=st.favorites.filter(f=>ids.has(f));
  st.recent=st.recent.filter(r=>r&&/^\d+$/.test(String(r.barcode||''))).slice(0,20);
  if(!GEMINI_MODELS.includes(st.settings.geminiModel))st.settings.geminiModel='gemini-3.5-flash-lite';
  return st;
}
function load(){let raw=null;try{raw=localStorage.getItem('kashrutBayit');
  if(!raw)return defaults();
  return normalizeState(JSON.parse(raw))}catch(e){
  try{if(raw)localStorage.setItem('kashrutBayit_corrupt',raw)}catch(_){}
  return defaults()}}
function save(){try{localStorage.setItem('kashrutBayit',JSON.stringify(state))}catch(e){toast('האחסון מלא — מחק תמונות ישנות')}}
let toastT=null;
function toast(msg){const t=$('#toast');t.textContent=msg;t.classList.remove('hidden');
  clearTimeout(toastT);toastT=setTimeout(()=>t.classList.add('hidden'),3200);
  if(window.AndroidBridge&&AndroidBridge.vibrate)AndroidBridge.vibrate(25);}
let currentTab='home';
function go(name){
  currentTab=name;
  document.querySelectorAll('.screen').forEach(s=>s.classList.remove('active'));
  $('#scr-'+name).classList.add('active');
  document.querySelectorAll('.tab').forEach(t=>t.classList.toggle('active',t.dataset.scr===name));
  ({home:renderHome,scan:renderScan,products:renderProducts,guides:renderGuides,settings:renderSettings}[name]||(()=>{}))();
  window.scrollTo(0,0);
}
function toggleTheme(){state.settings.theme=state.settings.theme==='dark'?'light':'dark';save();applyTheme()}
function applyTheme(){document.body.classList.toggle('light',state.settings.theme==='light')}
function hechsherName(id){const h=HECHSHERIM.find(x=>x.id===id);return h?h.name:(id||'לא צוין')}
function statusBadge(p){
  if(!p)return '<span class="badge warn">אין מידע</span>';
  if(p.status==='kosher')return '<span class="badge ok">✓ כשר</span>';
  if(p.status==='not')return '<span class="badge bad">✕ לא כשר</span>';
  return '<span class="badge warn">? ספק</span>';
}
function typeBadge(p){
  const m={milchig:'חלבי',fleishig:'בשרי',pareve:'פרווה'};
  return p&&m[p.type]?'<span class="badge info">'+m[p.type]+'</span>':'';
}
/* התאמה לסטנדרטים שלי */
function matchStandards(p){
  const st=state.standards,issues=[];
  if(!p)return{ok:false,issues:['אין מידע על המוצר']};
  if(p.status==='not')return{ok:false,issues:['סומן כלא כשר']};
  if(p.status!=='kosher')return{ok:false,issues:['הכשרות בספק / לא סומנה ככשרה']};
  if(!p.hechsher)
    issues.push('לא צוין הכשר — אי אפשר לאמת מול הסטנדרטים שלי');
  else if(!st.accepted.includes(p.hechsher))
    issues.push('ההכשר ('+hechsherName(p.hechsher)+') לא ברשימת ההכשרים שלי');
  if(st.chalavYisrael&&(p.type==='milchig'||!p.type)&&p.chalavYisrael!==true)
    issues.push(p.type==='milchig'?'לא מסומן כחלב ישראל':'לא צוין סוג (חלבי/בשרי/פרווה) ולא סומן כחלב ישראל');
  if(st.bishulYisrael&&p.bishulYisrael!==true&&(p.needsBishul||p.type==='fleishig'))
    issues.push('לא מסומן כבישול ישראל');
  if(st.glatt&&p.type==='fleishig'&&p.glatt!==true)
    issues.push('לא מסומן כגלאט');
  if(st.pesachStrict&&p.pesach!==true)
    issues.push('לא מסומן ככשר לפסח');
  return{ok:issues.length===0,issues};
}
function matchBadge(p){
  const m=matchStandards(p);
  return m.ok?'<span class="badge ok">✓ מתאים לסטנדרטים שלי</span>'
             :'<span class="badge warn">⚠ לא מתאים לסטנדרטים שלי</span>';
}

/* ---------- בית ---------- */
function renderHome(){
  const favs=state.products.filter(p=>state.favorites.includes(p.id)).slice(0,5);
  const recent=state.recent.slice(0,5);
  const wait=WAITING_CUSTOMS.find(w=>w.id===state.standards.waiting)||WAITING_CUSTOMS[0];
  $('#scr-home').innerHTML=
  '<div class="card hero"><h2>מה בודקים היום?</h2>'+
  '<p>סרוק · בדוק מול הסטנדרטים שלך · שמור.</p>'+
  '<div class="row" style="margin-top:14px"><button class="btn" onclick="go(\'scan\')">▦ סרוק מוצר</button>'+
  '<button class="btn ghost" onclick="editProduct()">＋ הוסף מוצר</button></div></div>'+

  '<h2>כלים מהירים</h2><div class="grid2">'+
  '<button class="tile" onclick="openGuide(\'challah\')"><span class="t-ic">🍞</span><b>מחשבון הפרשת חלה</b><span>חישוב ברכה</span></button>'+
  '<button class="tile" onclick="startWaiting()"><span class="t-ic">⏳</span><b>טיימר בשר→חלב</b><span>לפי המנהג שלי: '+esc(wait.name)+'</span></button>'+
  '<button class="tile" onclick="openGuide(\'tevilah\')"><span class="t-ic">🍽️</span><b>טבילת כלים</b><span>מה טובלים</span></button>'+
  '<button class="tile" onclick="openHechsherim()"><span class="t-ic">✦</span><b>מדריך הכשרים</b><span>מי זה מי</span></button>'+
  '</div><div id="timerBox"></div>'+
  '<div class="card"><h3>טיימר מותאם</h3>'+
  '<div class="row"><input id="customTimerMin" type="number" inputmode="numeric" placeholder="דקות" style="flex:1">'+
  '<input id="customTimerLabel" placeholder="שם הטיימר" style="flex:2">'+
  '<button class="btn small" onclick="startCustomTimer()">הפעל</button></div>'+
  '<p class="note">מצלצל גם ברקע.</p></div>'+

  (favs.length?'<h2>מועדפים</h2>'+favs.map(p=>prodCard(p)).join(''):'')+
  (recent.length?'<h2>נסרקו לאחרונה</h2>'+recent.map(r=>
    '<div class="card prod" role="button" tabindex="0" onclick="lookupBarcode('+jsq(r.barcode)+')">'+
    (r.image?'<img src="'+esc(r.image)+'" alt="">':'<div class="ph">▦</div>')+
    '<div class="p-main"><div class="p-name">'+esc(r.name||r.barcode)+'</div>'+
    '<div class="p-sub" dir="ltr" style="text-align:right">'+esc(r.barcode)+'</div></div></div>').join('')
   :'<div class="card"><h3>איך זה עובד?</h3><p class="note">1. סורקים ברקוד.<br>'+
    '2. מסמנים הכשר מהאריזה פעם אחת.<br>'+
    '3. בוחרים סטנדרטים בהגדרות.</p></div>')+
  '<div class="disclaimer">כלי עזר אישי בלבד. אינו גוף כשרות ואינו פסק הלכה — בכל ספק לבדוק את האריזה ולשאול רב.</div>';
  renderTimers();
}
function prodCard(p){
  return '<div class="card prod" role="button" tabindex="0" onclick="showProduct('+jsq(p.id)+')">'+
  (p.photo?'<img src="'+esc(p.photo)+'" alt="">':'<div class="ph">✦</div>')+
  '<div class="p-main"><div class="p-name">'+esc(p.name)+'</div>'+
  '<div class="p-sub">'+esc(p.brand||'')+(p.brand&&p.hechsher?' · ':'')+esc(p.hechsher?hechsherName(p.hechsher):'')+'</div>'+
  '<div class="row" style="margin-top:6px">'+statusBadge(p)+typeBadge(p)+'</div></div>'+
  '<button class="icon-btn" onclick="event.stopPropagation();toggleFav('+jsq(p.id)+')" aria-label="מועדף">'+
  (state.favorites.includes(p.id)?'★':'☆')+'</button></div>';
}
function toggleFav(id){
  const i=state.favorites.indexOf(id);
  if(i>=0)state.favorites.splice(i,1);else state.favorites.push(id);
  save();go(document.querySelector('.tab.active').dataset.scr);
}

/* ---------- טיימרים ----------
   נשמרים במכשיר ומתוזמנים גם כהתראה נייטיב, כך שהם מצלצלים
   גם כשהאפליקציה ברקע, המסך כבוי או האפליקציה נסגרה. */
let timerInt=null;
function scheduleNativeTimer(key,t){
  try{
    if(window.AndroidBridge&&AndroidBridge.scheduleTimerNotification){
      AndroidBridge.scheduleTimerNotification(key,t.label+' — הסתיים',Math.max(0,t.end-Date.now()));
      t.native=true;return;
    }
  }catch(e){}
  t.native=false;
}
function cancelNativeTimer(key){
  try{if(window.AndroidBridge&&AndroidBridge.cancelTimerNotification)
    AndroidBridge.cancelTimerNotification(key)}catch(e){}
}
function armTimer(key,label,end){
  state.timers[key]={label,end,done:false};
  try{if(window.AndroidBridge&&AndroidBridge.requestNotifyPermission)AndroidBridge.requestNotifyPermission()}catch(e){}
  scheduleNativeTimer(key,state.timers[key]);
  save();renderTimers();
}
function startWaiting(){
  const w=WAITING_CUSTOMS.find(x=>x.id===state.standards.waiting)||WAITING_CUSTOMS[0];
  const cur=state.timers.waiting;
  if(cur&&!cur.done&&cur.end>Date.now()&&
     !confirm('כבר פועל טיימר המתנה ('+fmtLeft(cur.end-Date.now())+' נותרו). להתחיל מחדש?'))return;
  armTimer('waiting','המתנה בשר → חלב ('+w.name+')',Date.now()+w.hours*3600*1000);
  toast('הטיימר הופעל: '+w.name);
}
function startTimer(label,minutes){
  armTimer('t'+uid(),label,Date.now()+minutes*60*1000);
  toast('טיימר: '+label);
}
function startCustomTimer(){
  const min=+($('#customTimerMin').value||0);
  const label=$('#customTimerLabel').value.trim()||'טיימר';
  if(!(min>0)){toast('הזן מספר דקות');return}
  startTimer(label,min);
}
function cancelTimer(key){cancelNativeTimer(key);delete state.timers[key];save();renderTimers()}
function renderTimers(){
  const box=$('#timerBox');if(!box)return;
  const keys=Object.keys(state.timers);
  if(!keys.length){box.innerHTML='';clearInterval(timerInt);timerInt=null;return}
  box.innerHTML='<h2>טיימרים פעילים</h2>'+keys.map(k=>{
    const t=state.timers[k],left=t.end-Date.now();
    return '<div class="card"><h3>'+esc(t.label)+'</h3>'+
    '<div class="big-num" data-timer="'+esc(k)+'">'+fmtLeft(left)+'</div>'+
    '<p class="note" style="text-align:center">מסתיים ב־'+new Date(t.end).toLocaleTimeString('he-IL',{hour:'2-digit',minute:'2-digit'})+'</p>'+
    '<div class="row" style="justify-content:center"><button class="btn small '+(left<=0?'':'danger')+'" onclick="cancelTimer('+jsq(k)+')">'+(left<=0?'סיימתי ✓':'בטל')+'</button></div></div>';
  }).join('');
  clearInterval(timerInt);timerInt=null;
  if(keys.some(k=>!state.timers[k].done&&state.timers[k].end>Date.now())){
    timerInt=setInterval(()=>{
      let active=false;
      document.querySelectorAll('[data-timer]').forEach(el=>{
        const t=state.timers[el.dataset.timer];if(!t)return;
        const left=t.end-Date.now();el.textContent=fmtLeft(left);
        if(left>0)active=true;
        if(left<=0&&!t.done){t.done=true;save();
          toast('⏰ '+t.label+' — הסתיים');
          if(!t.native&&window.AndroidBridge&&AndroidBridge.notify)AndroidBridge.notify('חותם',t.label+' הסתיים');
          if(window.AndroidBridge&&AndroidBridge.vibrate)AndroidBridge.vibrate(400);
          renderTimers();}
      });
      if(!active){clearInterval(timerInt);timerInt=null}
    },1000);
  }
}
function fmtLeft(ms){
  if(ms<=0)return '00:00:00';
  const s=Math.ceil(ms/1000),h=Math.floor(s/3600),m=Math.floor(s%3600/60),ss=s%60;
  return [h,m,ss].map(n=>String(n).padStart(2,'0')).join(':');
}

/* ---------- סריקה ----------
   סורק נייטיב (ZXing) דרך AndroidBridge — לא דרך ה־WebView,
   שנתקע במסך שחור / לא סרק בחלק ממכשירי Xiaomi. */
function renderScan(){
  $('#scr-scan').innerHTML=
  '<h2>סריקת מוצר</h2>'+
  '<div class="card">'+
  '<div id="camMsg" class="note">הסורק יפתח את המצלמה ויזהה את הברקוד אוטומטית. תמיד אפשר להקליד ידנית או לבחור תמונה של ברקוד מהגלריה.</div>'+
  '<div class="row" style="margin-top:12px"><button class="btn" id="camBtn" onclick="toggleCam()">📷 סרוק ברקוד</button>'+
  '<button class="btn ghost" onclick="pickPhoto(\'barcode\',false)">🖼 ברקוד מתמונה</button></div>'+
  '<label class="f">או הקלד ברקוד</label>'+
  '<div class="row"><input id="barcodeIn" inputmode="numeric" dir="ltr" placeholder="7290000000000" style="flex:1">'+
  '<button class="btn" onclick="lookupBarcode(document.getElementById(\'barcodeIn\').value)">חפש</button></div></div>'+
  '<div id="scanResult"></div>'+
  '<div class="card"><h3>צילום תווית / סמל הכשר</h3>'+
  '<p class="note">צלם או בחר מהגלריה תמונה של סמל ההכשר. '+
  (state.settings.geminiKey?'עם מפתח Gemini שהזנת, האפליקציה תנסה לקרוא את הסמל ולהציע הכשר לאישורך.'
   :'בלי מפתח AI התמונה נשמרת עם המוצר ואתה מסמן את ההכשר ידנית — בלי המצאות.')+'</p>'+
  '<div class="row"><button class="btn ghost" onclick="pickPhoto(\'label\',true)">📷 צלם</button>'+
  '<button class="btn ghost" onclick="pickPhoto(\'label\',false)">🖼 מהגלריה</button></div>'+
  '<div id="labelResult"></div></div>';
}
function toggleCam(){
  if(window.AndroidBridge&&AndroidBridge.startBarcodeScan){
    const msg=$('#camMsg');if(msg)msg.textContent='פותח סורק…';
    AndroidBridge.startBarcodeScan();
    return;
  }
  scanError('unsupported');
}
window.onNativeBarcode=function(code){
  code=String(code||'').trim();if(!code)return;
  if(currentTab!=='scan')go('scan');
  lookupBarcode(code);
  const inp=$('#barcodeIn');if(inp)inp.value=code.replace(/\D/g,'')||code;
};
window.onNativeBarcodeError=function(kind){scanError(kind||'cancelled')};
function scanError(kind){
  if(currentTab!=='scan')go('scan');
  if(!$('#camMsg'))renderScan();
  const texts={
    cancelled:'הסריקה בוטלה. אפשר לסרוק שוב, לבחור תמונה של ברקוד מהגלריה, או להקליד את המספר ידנית.',
    denied:'בלי הרשאת מצלמה אי אפשר לסרוק. אפשר לנסות שוב ולאשר את ההרשאה, לפתוח את הגדרות האפליקציה, או להקליד את הברקוד ידנית.',
    permanent:'הרשאת המצלמה חסומה לאפליקציה. פתח את ההגדרות ואפשר מצלמה תחת הרשאות (ב־Xiaomi לפעמים זה תחת ״הרשאות אחרות״) — או הקלד את הברקוד ידנית.',
    busy:'המצלמה תפוסה או לא נפתחה כרגע. סגור אפליקציות מצלמה אחרות ונסה שוב, או הקלד את הברקוד ידנית.',
    unsupported:'הסריקה במצלמה לא נתמכת במכשיר/בגרסה הזו. אפשר לבחור תמונה של ברקוד מהגלריה או להקליד את המספר ידנית.',
    notfound:'לא זוהה ברקוד בתמונה שנבחרה. נסה תמונה חדה וקרובה יותר, סרוק במצלמה, או הקלד את המספר ידנית.'
  };
  const msg=$('#camMsg');if(!msg)return;
  let h='<p class="note" style="margin:0">'+(texts[kind]||texts.cancelled)+'</p>'+
    '<div class="row" style="margin-top:10px"><button class="btn small" onclick="toggleCam()">נסה שוב</button>';
  if((kind==='denied'||kind==='permanent'||kind==='busy')&&window.AndroidBridge&&AndroidBridge.openAppSettings)
    h+='<button class="btn small ghost" onclick="AndroidBridge.openAppSettings()">פתח הגדרות</button>';
  h+='</div>';
  msg.innerHTML=h;
}
let lookupSeq=0;
function eanChecksumOk(code){
  if(!/^\d{8}$|^\d{13}$/.test(code))return null;
  const digits=code.split('').map(Number),check=digits.pop();
  let sum=0;
  digits.reverse().forEach((d,i)=>{sum+=d*(i%2===0?3:1)});
  return (10-(sum%10))%10===check;
}
async function lookupBarcode(code){
  code=String(code||'').replace(/\D/g,'');
  if(!code){toast('הזן ברקוד');return}
  const seq=++lookupSeq;
  go('scan');
  const box=$('#scanResult');
  const mine=state.products.find(p=>p.barcode===code);
  box.innerHTML='<div class="card"><p class="note">מחפש מוצר '+esc(code)+'…</p></div>';
  let off=null;
  try{
    const r=await fetchTimeout('https://world.openfoodfacts.org/api/v2/product/'+code+
      '.json?fields=product_name,product_name_he,brands,image_front_small_url,labels_tags,ingredients_text,allergens_tags,categories_tags',{},9000);
    const j=await r.json();
    if(j&&j.status===1&&j.product)off=j.product;
  }catch(e){}
  if(seq!==lookupSeq)return; /* חיפוש חדש יותר כבר החליף את התוצאה */
  const name=(off&&(off.product_name_he||off.product_name))||(mine&&mine.name)||'';
  state.recent=[{barcode:code,name:name||code,image:off?off.image_front_small_url||'':''},
    ...state.recent.filter(r=>r.barcode!==code)].slice(0,20);
  save();
  box.innerHTML=scanResultHtml(code,off,mine);
}
function kashrutLabelsFromOff(off){
  if(!off||!off.labels_tags)return[];
  return off.labels_tags.filter(t=>/(^|[:\-])(kosher|kashrut|hechsher|badatz|ou|ok|star-k|kof-k)([:\-]|$)/i.test(t))
    .map(t=>t.replace(/^[a-z]{2}:/,'').replace(/-/g,' '));
}
function scanResultHtml(code,off,mine){
  const labels=kashrutLabelsFromOff(off);
  let h='<div class="card">';
  if(off&&off.image_front_small_url)h+='<img class="hero-img" src="'+esc(off.image_front_small_url)+'" alt="">';
  if(eanChecksumOk(code)===false)h+='<p class="note">⚠ ספרת הביקורת של הברקוד לא תקינה — ייתכן שהמספר הוקלד עם טעות.</p>';
  h+='<h3 style="margin-top:12px">'+esc((off&&(off.product_name_he||off.product_name))||(mine&&mine.name)||'מוצר לא מוכר')+'</h3>'+
     '<p class="note">'+esc(off&&off.brands?off.brands:'')+' · ברקוד <span dir="ltr">'+esc(code)+'</span></p>';
  if(mine){
    const m=matchStandards(mine);
    h+='<div class="row">'+statusBadge(mine)+typeBadge(mine)+matchBadge(mine)+'</div>'+
       '<p class="note" style="margin-top:10px">מהמאגר האישי שלך: הכשר <b>'+esc(hechsherName(mine.hechsher))+'</b>'+
       (mine.notes?'<br>'+esc(mine.notes):'')+'</p>'+
       (m.issues.length?'<p class="note">⚠ '+m.issues.map(esc).join('<br>⚠ ')+'</p>':'')+
       '<div class="row"><button class="btn small" onclick="showProduct('+jsq(mine.id)+')">פתח מוצר</button>'+
       '<button class="btn small ghost" onclick="editProduct('+jsq(mine.id)+')">ערוך</button></div>';
  }else if(labels.length){
    h+='<p class="note">תוויות כשרות ממאגר Open Food Facts (מקור חיצוני, לא אימות):</p>'+
       '<div class="row">'+labels.map(l=>'<span class="badge info">'+esc(l)+'</span>').join('')+'</div>'+
       '<p class="note">בדוק את הסמל על האריזה עצמה לפני שמסתמכים על זה.</p>';
  }else{
    h+='<p class="note"><b>אין מידע כשרות במאגר</b> על המוצר הזה. בדוק את סמל ההכשר על האריזה וסמן אותו כאן — בפעם הבאה הסריקה תזהה אותו מיד.</p>';
  }
  if(off&&(off.ingredients_text||off.allergens_tags)){
    h+='<details><summary>רכיבים ואלרגנים (Open Food Facts)</summary><p class="note">'+
      esc(off.ingredients_text||'')+
      (off.allergens_tags&&off.allergens_tags.length?'<br>אלרגנים: '+esc(off.allergens_tags.join(', ').replace(/[a-z]{2}:/g,'')):'')+
      '</p></details>';
  }
  if(!mine){
    window._scanName=(off&&(off.product_name_he||off.product_name))||'';
    h+='<div class="row" style="margin-top:12px"><button class="btn" onclick="editProduct(null,'+jsq(code)+',window._scanName)">סמן הכשר ושמור</button></div>';
  }
  return h+'</div>';
}

/* ---------- מוצרים ---------- */
let prodFilter='all',prodQuery='';
function renderProducts(){
  const list=state.products.filter(p=>{
    if(prodFilter==='fav'&&!state.favorites.includes(p.id))return false;
    if(prodFilter==='kosher'&&p.status!=='kosher')return false;
    if(prodFilter==='match'&&!matchStandards(p).ok)return false;
    if(prodQuery&&!(p.name+' '+(p.brand||'')+' '+hechsherName(p.hechsher)).includes(prodQuery))return false;
    return true;
  });
  $('#scr-products').innerHTML='<h2>המאגר האישי שלי</h2>'+
  '<div class="row"><input id="prodSearch" placeholder="חיפוש מוצר, מותג או הכשר…" value="'+esc(prodQuery)+'" style="flex:1" oninput="prodQuery=this.value;renderProducts();const i=document.getElementById(\'prodSearch\');i.focus();i.setSelectionRange(i.value.length,i.value.length)">'+
  '<button class="btn" onclick="editProduct()">＋ מוצר</button></div>'+
  '<div class="chips">'+[['all','הכול'],['fav','★ מועדפים'],['kosher','כשר'],['match','מתאים לי']]
    .map(([k,l])=>'<button class="chip'+(prodFilter===k?' on':'')+'" onclick="prodFilter=\''+k+'\';renderProducts()">'+l+'</button>').join('')+'</div>'+
  (list.length?list.map(p=>prodCard(p)).join('')
   :'<div class="card"><p class="note">אין מוצרים להצגה. סרוק ברקוד או הוסף מוצר ידנית, סמן את ההכשר מהאריזה, והמאגר יגדל איתך.</p></div>');
}
/* ---------- ניווט וכפתור חזרה ----------
   מחסנית חזרה: מודאל על מודאל -> מודאל -> מסך־משנה (תוצאת סריקה/מצלמה)
   -> טאב שאינו בית -> בית. בבית מחזירים false והאפליקציה נסגרת. */
let modalStack=[],modalKind=null;
function isModalOpen(){return !$('#modal').classList.contains('hidden')}
function openModal(html,opts){
  opts=opts||{};
  if(isModalOpen()){
    if(!opts.replace)modalStack.push({html:$('#modalCard').innerHTML,kind:modalKind});
  }else modalStack=[];
  modalKind=opts.kind||null;
  $('#modalCard').innerHTML=html;$('#modal').classList.remove('hidden');
}
function closeModal(){
  if(modalKind==='update-mandatory')return false;
  $('#modal').style.zIndex='';
  $('#modal').classList.add('hidden');$('#modalCard').innerHTML='';
  modalStack=[];modalKind=null;
  return true;
}
/* חזרה לשכבה הקודמת במודאל (למשל ביטול עריכה חוזר לכרטיס המוצר) */
function modalBack(){
  if(modalKind==='update-mandatory')return false;
  if(modalStack.length){
    const prev=modalStack.pop();
    $('#modal').style.zIndex='';
    modalKind=prev.kind;$('#modalCard').innerHTML=prev.html;
    return true;
  }
  return closeModal();
}
$('#modal').addEventListener('click',e=>{if(e.target.id==='modal')closeModal()});
function appBack(){
  if(isModalOpen()){
    if(modalKind==='update-mandatory')return true;
    modalBack();return true;
  }
  if(currentTab==='scan'){
    const sr=$('#scanResult'),lr=$('#labelResult');
    if((sr&&sr.innerHTML.trim())||(lr&&lr.innerHTML.trim())){
      if(sr)sr.innerHTML='';if(lr)lr.innerHTML='';
      return true;
    }
  }
  if(currentTab!=='home'){go('home');return true}
  return false;
}
window.appBack=appBack;
function showProduct(id,replace){
  const p=state.products.find(x=>x.id===id);if(!p)return;
  const m=matchStandards(p);
  const yn=v=>v===true?'כן':v===false?'לא':'לא צוין';
  openModal(
   (p.photo?'<img class="hero-img" src="'+esc(p.photo)+'" alt="">':'')+
   '<h2>'+esc(p.name)+'</h2><p class="note">'+esc(p.brand||'')+
   (p.barcode?' · ברקוד <span dir="ltr">'+esc(p.barcode)+'</span>':'')+'</p>'+
   '<div class="row">'+statusBadge(p)+typeBadge(p)+matchBadge(p)+'</div>'+
   (m.issues.length?'<p class="note">⚠ '+m.issues.map(esc).join('<br>⚠ ')+'</p>':'')+
   '<div class="kv"><span>הכשר</span><b>'+esc(hechsherName(p.hechsher))+'</b></div>'+
   '<div class="kv"><span>חלב ישראל</span><b>'+yn(p.chalavYisrael)+'</b></div>'+
   '<div class="kv"><span>בישול ישראל</span><b>'+yn(p.bishulYisrael)+'</b></div>'+
   '<div class="kv"><span>גלאט</span><b>'+yn(p.glatt)+'</b></div>'+
   '<div class="kv"><span>כשר לפסח</span><b>'+yn(p.pesach)+'</b></div>'+
   (p.notes?'<p class="note" style="margin-top:10px">'+esc(p.notes)+'</p>':'')+
   (p.updated?'<p class="note">עודכן לאחרונה: '+new Date(p.updated).toLocaleDateString('he-IL')+
     (Date.now()-p.updated>180*86400000?' — עבר זמן, כדאי לוודא שההכשר לא השתנה על האריזה':'')+'</p>':'')+
   '<div class="row" style="margin-top:16px">'+
   '<button class="btn small" onclick="editProduct('+jsq(p.id)+')">ערוך</button>'+
   '<button class="btn small ghost" onclick="toggleFav('+jsq(p.id)+');showProduct('+jsq(p.id)+',true)">'+(state.favorites.includes(p.id)?'★ במועדפים':'☆ מועדף')+'</button>'+
   '<button class="btn small ghost" onclick="shareProduct('+jsq(p.id)+')">שתף בוואטסאפ</button>'+
   '<button class="btn small danger" onclick="deleteProduct('+jsq(p.id)+')">מחק</button>'+
   '<button class="btn small ghost" onclick="closeModal()">סגור</button></div>',{replace:!!replace});
}
function shareProduct(id){
  const p=state.products.find(x=>x.id===id);if(!p)return;
  const txt='חותם: '+p.name+(p.brand?' ('+p.brand+')':'')+' — '+
    (p.status==='kosher'?'כשר':p.status==='not'?'לא כשר':'ספק')+
    ', הכשר: '+hechsherName(p.hechsher)+
    (p.type?', '+({milchig:'חלבי',fleishig:'בשרי',pareve:'פרווה'}[p.type]||''):'')+
    (p.barcode?', ברקוד '+p.barcode:'')+'. נא לבדוק את האריזה.';
  openExternalUrl('https://wa.me/?text='+encodeURIComponent(txt));
}
function deleteProduct(id){
  if(!confirm('למחוק את המוצר מהמאגר?'))return;
  state.products=state.products.filter(p=>p.id!==id);
  state.favorites=state.favorites.filter(f=>f!==id);
  save();closeModal();go('products');toast('המוצר נמחק');
}
let editPhoto=null;
function editProduct(id,barcode,prefillName){
  const p=id?state.products.find(x=>x.id===id):null;
  editPhoto=p?p.photo||null:null;
  const sel=(cur,opts)=>opts.map(([v,l])=>'<option value="'+v+'"'+(cur===v?' selected':'')+'>'+l+'</option>').join('');
  const ynSel=cur=>sel(cur===true?'yes':cur===false?'no':'',[['','לא צוין'],['yes','כן'],['no','לא']]);
  openModal('<h2>'+(p?'עריכת מוצר':'מוצר חדש')+'</h2>'+
  '<label class="f">שם המוצר *</label><input id="epName" value="'+esc(p?p.name:(prefillName||''))+'">'+
  '<label class="f">מותג</label><input id="epBrand" value="'+esc(p?p.brand||'':'')+'">'+
  '<label class="f">ברקוד</label><input id="epBarcode" dir="ltr" inputmode="numeric" value="'+esc(p?p.barcode||'':(barcode||''))+'">'+
  '<div class="grid2"><div><label class="f">סטטוס</label><select id="epStatus">'+
    sel(p?p.status:'kosher',[['kosher','כשר'],['not','לא כשר'],['doubt','ספק']])+'</select></div>'+
  '<div><label class="f">סוג</label><select id="epType">'+
    sel(p?p.type||'':'',[['','לא צוין'],['milchig','חלבי'],['fleishig','בשרי'],['pareve','פרווה']])+'</select></div></div>'+
  '<label class="f">הכשר (מהאריזה)</label><select id="epHechsher">'+
    '<option value="">לא צוין</option>'+
    HECHSHERIM.map(h=>'<option value="'+h.id+'"'+(p&&p.hechsher===h.id?' selected':'')+'>'+esc(h.name)+'</option>').join('')+
  '</select>'+
  '<div class="grid2">'+
  '<div><label class="f">חלב ישראל</label><select id="epChalav">'+ynSel(p?p.chalavYisrael:null)+'</select></div>'+
  '<div><label class="f">בישול ישראל</label><select id="epBishul">'+ynSel(p?p.bishulYisrael:null)+'</select></div>'+
  '<div><label class="f">גלאט</label><select id="epGlatt">'+ynSel(p?p.glatt:null)+'</select></div>'+
  '<div><label class="f">כשר לפסח</label><select id="epPesach">'+ynSel(p?p.pesach:null)+'</select></div></div>'+
  '<label class="check-item" style="border:0"><input type="checkbox" id="epNeedsBishul" '+
  ((p?(p.needsBishul||p.type==='fleishig'):false)?'checked':'')+
  '><span>מוצר מבושל שדורש בישול ישראל (בשר מבושל, תבשיל מוכן וכדומה)</span></label>'+
  '<label class="f">הערות</label><textarea id="epNotes" placeholder="למשל: רק באריזה הכחולה, נבדק בתאריך…">'+esc(p?p.notes||'':'')+'</textarea>'+
  '<label class="f">תמונת המוצר / סמל ההכשר</label>'+
  '<div id="epPhotoBox">'+(editPhoto?'<img class="hero-img" src="'+esc(editPhoto)+'" alt="">':'')+'</div>'+
  '<div class="row" style="margin-top:10px"><button class="btn small ghost" onclick="pickPhoto(\'product\',true)">📷 צלם</button>'+
  '<button class="btn small ghost" onclick="pickPhoto(\'product\',false)">🖼 מהגלריה</button></div>'+
  '<div class="row" style="margin-top:18px"><button class="btn" onclick="saveProduct('+jsq(id||'')+')">שמור מוצר</button>'+
  '<button class="btn ghost" onclick="modalBack()">ביטול</button></div>');
}
function ynVal(id){const v=document.getElementById(id).value;return v==='yes'?true:v==='no'?false:null}
function saveProduct(id){
  const name=$('#epName').value.trim();
  if(!name){toast('צריך שם מוצר');return}
  const data={name,brand:$('#epBrand').value.trim(),
    barcode:$('#epBarcode').value.replace(/\D/g,''),
    status:$('#epStatus').value,type:$('#epType').value,
    hechsher:$('#epHechsher').value,
    chalavYisrael:ynVal('epChalav'),bishulYisrael:ynVal('epBishul'),
    glatt:ynVal('epGlatt'),pesach:ynVal('epPesach'),
    needsBishul:document.getElementById('epNeedsBishul').checked||$('#epType').value==='fleishig',
    notes:$('#epNotes').value.trim(),photo:editPhoto,updated:Date.now()};
  const dup=!id&&data.barcode?state.products.find(p=>p.barcode===data.barcode):null;
  if(id){Object.assign(state.products.find(p=>p.id===id),data)}
  else if(dup){Object.assign(dup,data);toast('הברקוד כבר היה במאגר — המוצר הקיים עודכן')}
  else state.products.unshift({id:uid(),...data});
  save();closeModal();if(!dup)toast('המוצר נשמר במאגר ✓');go('products');
}
/* תמונות: מצלמה או גלריה בכל נקודה */
let photoTarget=null;
function pickPhoto(target,camera){
  photoTarget=target;
  if(camera&&window.AndroidBridge&&AndroidBridge.takePhotoNative){
    AndroidBridge.takePhotoNative();return;
  }
  const inp=$('#photoInput');
  if(camera)inp.setAttribute('capture','environment');else inp.removeAttribute('capture');
  inp.value='';inp.click();
}
function handlePhotoDataUrl(dataUrl){
  if(photoTarget==='product'){
    editPhoto=dataUrl;
    const box=$('#epPhotoBox');if(box)box.innerHTML='<img class="hero-img" src="'+dataUrl+'" alt="">';
  }else if(photoTarget==='label'){
    handleLabelPhoto(dataUrl);
  }else if(photoTarget==='barcode'){
    let code='';
    try{
      if(window.AndroidBridge&&AndroidBridge.decodeBarcodeImage)
        code=AndroidBridge.decodeBarcodeImage(dataUrl)||'';
    }catch(e){}
    if(code)window.onNativeBarcode(code);
    else scanError(window.AndroidBridge&&AndroidBridge.decodeBarcodeImage?'notfound':'unsupported');
  }
}
window.onNativePhoto=function(dataUrl){handlePhotoDataUrl(dataUrl)};
window.onNativePhotoError=function(reason){
  if(reason&&reason!=='cancelled')toast('הצילום לא הצליח — אפשר לבחור תמונה מהגלריה');
};
$('#photoInput').addEventListener('change',e=>{
  const f=e.target.files&&e.target.files[0];if(!f)return;
  const img=new Image();
  img.onload=()=>{
    const c=document.createElement('canvas'),max=(photoTarget==='barcode'?1600:900);
    const sc=Math.min(1,max/Math.max(img.width,img.height));
    c.width=Math.round(img.width*sc);c.height=Math.round(img.height*sc);
    c.getContext('2d').drawImage(img,0,0,c.width,c.height);
    const dataUrl=c.toDataURL('image/jpeg',.82);
    URL.revokeObjectURL(img.src);
    handlePhotoDataUrl(dataUrl);
  };
  img.src=URL.createObjectURL(f);
});

/* ---------- מדריכים ---------- */
function renderGuides(){
  $('#scr-guides').innerHTML='<h2>מדריכי כשרות</h2>'+
  '<div class="disclaimer">מידע כללי ללימוד ולארגון הבית. אינו פסק הלכה — בכל שאלה מעשית לשאול רב.</div>'+
  '<div class="grid2" style="margin-top:14px">'+
  GUIDES.map(g=>'<button class="tile" onclick="openGuide(\''+g.id+'\')"><span class="t-ic">'+g.icon+
    '</span><b>'+esc(g.title)+'</b><span>'+esc(g.sub)+'</span></button>').join('')+
  '<button class="tile" onclick="openHechsherim()"><span class="t-ic">✦</span><b>מדריך הכשרים</b><span>חיפוש והסברים</span></button>'+
  '</div>';
}
function challahCalc(grams){
  if(!grams||grams<=0)return null;
  if(grams<CHALLAH.noBrachaBelow)
    return{level:'none',text:'מתחת ל־1.2 ק״ג קמח — לפי רוב הדעות אין חובת הפרשה בברכה; יש המפרישים בלי ברכה כבר מכ־1 ק״ג.'};
  if(grams<CHALLAH.brachaFrom)
    return{level:'nobracha',text:'מפרישים חלה בלי ברכה (שיעור ביניים בין הדעות).'};
  if(grams<CHALLAH.strictBrachaFrom)
    return{level:'bracha',text:'מפרישים עם ברכה לפי הדעה המקובלת (מ־1.66 ק״ג). המחמירים כשיעור חזון איש מברכים רק מ־2.25 ק״ג.'};
  return{level:'bracha',text:'מפרישים עם ברכה לכל הדעות.'};
}
function openGuide(id,replace){
  const g=GUIDES.find(x=>x.id===id);if(!g)return;
  let extra='';
  if(g.calc){
    extra='<div class="card"><h3>מחשבון הפרשת חלה</h3>'+
    '<label class="f">כמות קמח (גרם)</label>'+
    '<input id="challahGrams" type="number" inputmode="numeric" placeholder="למשל 2000" oninput="challahUpdate()">'+
    '<div class="chips">'+[1000,1200,1660,2000,2250].map(g=>'<button class="chip" onclick="document.getElementById(\'challahGrams\').value='+g+';challahUpdate()">'+(g/1000)+' ק״ג</button>').join('')+'</div>'+
    '<div id="challahOut" style="margin-top:12px"></div>'+
    '<p class="note">'+esc(CHALLAH.amount)+'</p>'+
    '<div class="row"><button class="btn small ghost" onclick="startTimer(\'התפחת חלה\',60);closeModal();go(\'home\')">טיימר התפחה שעה</button>'+
    '<button class="btn small ghost" onclick="startTimer(\'אפיית חלה\',35);closeModal();go(\'home\')">טיימר אפייה 35 דק׳</button></div></div>';
  }
  if(g.table==='tevilah'){
    extra='<div class="card"><h3>טבלת טבילה לפי חומר</h3><table><tr><th>חומר / כלי</th><th>דין</th></tr>'+
    TEVILAH_TABLE.map(r=>'<tr><td>'+esc(r[0])+'</td><td>'+esc(r[1])+'</td></tr>').join('')+'</table></div>';
  }
  if(g.checklist==='pesach'){
    const done=PESACH_CHECKLIST.filter((_,i)=>state.pesachChecks[i]).length;
    extra='<div class="card"><h3>צ׳ק־ליסט הכשרת מטבח לפסח</h3>'+
    '<div class="progress"><div style="width:'+Math.round(100*done/PESACH_CHECKLIST.length)+'%"></div></div>'+
    '<p class="note">'+done+' מתוך '+PESACH_CHECKLIST.length+' הושלמו</p>'+
    PESACH_CHECKLIST.map((item,i)=>
      '<label class="check-item'+(state.pesachChecks[i]?' done':'')+'">'+
      '<input type="checkbox" '+(state.pesachChecks[i]?'checked':'')+' onchange="togglePesach('+i+',this.checked)">'+
      '<span>'+esc(item)+'</span></label>').join('')+
    '<div class="row" style="margin-top:12px"><button class="btn small ghost" onclick="state.pesachChecks={};save();openGuide(\'pesach\',true)">אפס צ׳ק־ליסט</button></div></div>';
  }
  openModal('<h2>'+g.icon+' '+esc(g.title)+'</h2><p class="note">'+esc(g.sub)+'</p>'+
    extra+g.body.map(p=>'<p style="line-height:1.7">'+esc(p)+'</p>').join('')+
    '<div class="disclaimer">מידע כללי בלבד, אינו פסק הלכה. לשאול רב.</div>'+
    '<div class="row" style="margin-top:14px"><button class="btn ghost" onclick="printPage()">הדפסה</button>'+
    '<button class="btn ghost" onclick="closeModal()">סגור</button></div>',{replace:!!replace});
}
function challahUpdate(){
  const g=+($('#challahGrams').value||0),out=$('#challahOut'),r=challahCalc(g);
  if(!r){out.innerHTML='';return}
  const badge=r.level==='bracha'?'<span class="badge ok">עם ברכה</span>'
    :r.level==='nobracha'?'<span class="badge warn">בלי ברכה</span>'
    :'<span class="badge info">בלי חובה</span>';
  out.innerHTML='<div class="row">'+badge+'</div><p style="line-height:1.65">'+esc(r.text)+'</p>';
}
function togglePesach(i,on){state.pesachChecks[i]=on;save();openGuide('pesach',true)}
let hechQuery='';
function openHechsherim(replace){
  const list=HECHSHERIM.filter(h=>!hechQuery||(h.name+' '+h.type+' '+h.desc).includes(hechQuery));
  openModal('<h2>✦ מדריך הכשרים</h2>'+
  '<p class="note">הסברים טקסטואליים בלבד — בלי לוגואים מועתקים. תמיד לבדוק את הסמל והשם על האריזה עצמה.</p>'+
  '<input id="hechSearch" placeholder="חיפוש הכשר…" value="'+esc(hechQuery)+'" oninput="hechQuery=this.value;openHechsherim(true);const i=document.getElementById(\'hechSearch\');i.focus();i.setSelectionRange(i.value.length,i.value.length)">'+
  list.map(h=>'<div class="card"><div class="row" style="justify-content:space-between"><b>'+esc(h.name)+'</b>'+
    '<span class="badge info">'+esc(h.type)+'</span></div>'+
    '<p class="note" style="margin:8px 0">'+esc(h.desc)+'</p>'+
    '<label class="check-item" style="border:0;padding:4px 0"><input type="checkbox" '+
    (state.standards.accepted.includes(h.id)?'checked':'')+
    ' onchange="toggleAccepted(\''+h.id+'\',this.checked)"><span>מקובל עלי</span></label></div>').join('')+
  '<div class="row"><button class="btn ghost" onclick="closeModal()">סגור</button></div>',{replace:!!replace});
}
function toggleAccepted(id,on){
  const a=state.standards.accepted;
  if(on&&!a.includes(id))a.push(id);
  if(!on)state.standards.accepted=a.filter(x=>x!==id);
  save();
}

/* ---------- הגדרות וסטנדרטים ---------- */
function switchRow(key,title,sub){
  const on=!!state.standards[key];
  return '<div class="switch-row"><div class="s-main"><b>'+title+'</b><span>'+sub+'</span></div>'+
  '<label class="tgl"><input type="checkbox" '+(on?'checked':'')+
  ' onchange="state.standards.'+key+'=this.checked;save();toast(\'הסטנדרטים עודכנו\')"><span class="tr"></span></label></div>';
}
function renderSettings(){
  const st=state.standards;
  $('#scr-settings').innerHTML='<h2>הסטנדרטים שלי</h2>'+
  '<div class="card"><h3>הכשרים מקובלים עלי</h3>'+
  '<p class="note">מוצר עם הכשר שלא סומן יקבל התראה ״לא מתאים לסטנדרטים שלי״.</p>'+
  HECHSHERIM.map(h=>'<label class="check-item"><input type="checkbox" '+
    (st.accepted.includes(h.id)?'checked':'')+
    ' onchange="toggleAccepted(\''+h.id+'\',this.checked)"><span>'+esc(h.name)+
    ' <span class="badge info">'+esc(h.type)+'</span></span></label>').join('')+'</div>'+
  '<div class="card"><h3>הקפדות</h3>'+
  switchRow('chalavYisrael','חלב ישראל בלבד','מוצרי חלב חייבים להיות מסומנים כחלב ישראל')+
  switchRow('bishulYisrael','בישול ישראל','מוצרי בשר מבושלים חייבים בישול ישראל')+
  switchRow('glatt','גלאט','בשר חייב להיות מסומן כגלאט')+
  switchRow('pesachStrict','הקפדת פסח','כל מוצר חייב להיות מסומן ככשר לפסח')+
  '<label class="f">מנהג המתנה בשר → חלב</label>'+
  '<select onchange="state.standards.waiting=this.value;save();toast(\'המנהג עודכן\')">'+
  WAITING_CUSTOMS.map(w=>'<option value="'+w.id+'"'+(st.waiting===w.id?' selected':'')+'>'+
    esc(w.name)+' — '+esc(w.desc)+'</option>').join('')+'</select></div>'+

  '<div class="card"><h3>קריאת תווית עם Gemini (אופציונלי)</h3>'+
  '<p class="note">עם מפתח אישי משלך, צילום סמל הכשר יישלח ל־Gemini לקריאה ולהצעת הכשר לאישורך. '+
  'המפתח נשמר רק במכשיר הזה, לא עובר בשיתוף האפליקציה, ואין מפתח מובנה. בלי מפתח הכול עובד ידנית.</p>'+
  '<div class="disclaimer">⚠ לעולם אל תשלח את המפתח בצ׳אט, בוואטסאפ או בצילום מסך. אם שיתפת אותו — מחק אותו ב־Google AI Studio וצור חדש.</div>'+
  '<label class="f">מפתח Gemini API</label>'+
  '<input id="gemKey" type="password" dir="ltr" placeholder="AIza…" value="'+esc(state.settings.geminiKey||'')+'">'+
  '<label class="f">מודל</label><select id="gemModel">'+
  [['gemini-3.5-flash-lite','3.5 Flash-Lite (מומלץ)'],['gemini-3.8-flash','3.8 Flash'],
   ['gemini-4-hydrogen','4 Hydrogen'],['gemini-4-neon','4 Neon'],['gemini-4-carbon','4 Carbon']]
   .map(([v,l])=>'<option value="'+v+'"'+(state.settings.geminiModel===v?' selected':'')+'>'+l+'</option>').join('')+
  '</select>'+
  '<div class="row" style="margin-top:12px"><button class="btn small" onclick="saveGemini()">שמור</button>'+
  '<button class="btn small ghost" onclick="testGemini()">בדוק חיבור</button>'+
  '<button class="btn small danger" onclick="state.settings.geminiKey=\'\';save();renderSettings();toast(\'המפתח נמחק מהמכשיר\')">מחק מפתח</button></div>'+
  '<div id="gemStatus"></div></div>'+

  '<div class="card"><h3>גיבוי ונתונים</h3>'+
  '<p class="note">המאגר, הסטנדרטים והמועדפים נשמרים במכשיר. גיבוי JSON לא כולל את מפתח ה־Gemini.</p>'+
  '<div class="row"><button class="btn small ghost" onclick="exportBackup()">ייצא גיבוי</button>'+
  '<button class="btn small ghost" onclick="document.getElementById(\'importInput\').click()">ייבא גיבוי</button>'+
  '<button class="btn small danger" onclick="wipeData()">מחק את כל הנתונים</button></div></div>'+
  '<div class="card" id="aboutCard"></div>';
  renderUpdateCard();
}
function saveGemini(){
  state.settings.geminiKey=$('#gemKey').value.trim();
  state.settings.geminiModel=$('#gemModel').value;
  save();toast(state.settings.geminiKey?'המפתח נשמר במכשיר':'נשמר בלי מפתח');
}
async function geminiCall(parts){
  const key=state.settings.geminiKey;
  if(!key)throw new Error('אין מפתח Gemini');
  const model=state.settings.geminiModel||'gemini-3.5-flash-lite';
  const call=async m=>{
    const r=await fetch('https://generativelanguage.googleapis.com/v1beta/models/'+encodeURIComponent(m)+':generateContent',{
      method:'POST',headers:{'Content-Type':'application/json','x-goog-api-key':key},
      body:JSON.stringify({contents:[{parts}],
        systemInstruction:{parts:[{text:'אתה עוזר קריאת תוויות כשרות. ענה בעברית, בזהירות, בלי לקבוע כשרות — רק לדווח מה נראה בתמונה.'}]},
        generationConfig:{responseMimeType:'application/json'}})});
    if(!r.ok)throw new Error('Gemini החזיר שגיאה '+r.status);
    const j=await r.json();
    const txt=j.candidates&&j.candidates[0]&&j.candidates[0].content&&
      j.candidates[0].content.parts.map(p=>p.text||'').join('');
    const clean=String(txt||'').replace(/```json|```/g,'').trim();
    try{return JSON.parse(clean)}catch(e){
      const m2=clean.match(/\{[\s\S]*\}/);
      if(m2)return JSON.parse(m2[0]);
      throw new Error('תשובת Gemini לא הייתה JSON תקין');
    }
  };
  try{return await call(model)}
  catch(e){
    if(/404/.test(e.message)&&model!=='gemini-3.5-flash-lite'){
      state.settings.geminiModel='gemini-3.5-flash-lite';save();
      return call('gemini-3.5-flash-lite');
    }
    throw e;
  }
}
async function testGemini(){
  saveGemini();
  const box=$('#gemStatus');
  if(!state.settings.geminiKey){box.innerHTML='<p class="note">הזן מפתח קודם.</p>';return}
  box.innerHTML='<p class="note">בודק חיבור…</p>';
  try{
    const r=await geminiCall([{text:'החזר JSON: {"ok":true}'}]);
    box.innerHTML='<p class="note">✓ החיבור עובד ('+esc(state.settings.geminiModel)+')</p>';
  }catch(e){
    box.innerHTML='<p class="note">החיבור נכשל: '+esc(e.message)+
    (/400|403/.test(e.message)?' — בדוק שהמפתח תקין ושה־API מופעל.':/429/.test(e.message)?' — חריגה ממכסת החינם, נסה מאוחר יותר.':'')+'</p>';
  }
}
async function handleLabelPhoto(dataUrl){
  go('scan');
  const box=$('#labelResult');
  if(!state.settings.geminiKey){
    window._lp=dataUrl;
    box.innerHTML='<img class="hero-img" src="'+dataUrl+'" alt="">'+
    '<p class="note">התמונה צולמה. בלי מפתח Gemini אין קריאה אוטומטית — סמן את ההכשר ידנית במוצר, והתמונה תישמר איתו.</p>'+
    '<div class="row"><button class="btn small" onclick="editProduct();pendingLabelPhoto=window._lp;applyPendingPhoto()">צור מוצר עם התמונה</button></div>';
    return;
  }
  box.innerHTML='<img class="hero-img" src="'+dataUrl+'" alt=""><p class="note">קורא את התווית עם Gemini…</p>';
  try{
    const names=HECHSHERIM.map(h=>h.id+'='+h.name).join(', ');
    const r=await geminiCall([
      {text:'בתמונה יש אריזת מזון. זהה סמל/שם הכשר, שם מוצר, חלבי/בשרי/פרווה, חלב ישראל, כשר לפסח. '+
        'החזר JSON בלבד: {"hechsherId":"אחד מהרשימה או ריק","hechsherText":"מה שכתוב","productName":"","type":"milchig|fleishig|pareve|","chalavYisrael":true/false/null,"pesach":true/false/null,"confidence":"high|medium|low"}. רשימת הכשרים: '+names},
      {inlineData:{mimeType:'image/jpeg',data:dataUrl.split(',')[1]}}]);
    window._lp=dataUrl;window._lr=r;
    box.innerHTML='<img class="hero-img" src="'+dataUrl+'" alt="">'+
    '<p style="line-height:1.65">Gemini זיהה: <b>'+esc(r.hechsherText||hechsherName(r.hechsherId)||'לא זוהה הכשר')+'</b>'+
    (r.productName?'<br>מוצר: '+esc(r.productName):'')+
    '<br>ביטחון: '+esc({high:'גבוה',medium:'בינוני',low:'נמוך'}[r.confidence]||r.confidence||'')+
    '<br><span class="note">זו הצעה בלבד — אשר מול האריזה לפני שמירה.</span></p>'+
    '<div class="row"><button class="btn small" onclick="productFromLabel()">צור מוצר מהזיהוי</button></div>';
  }catch(e){
    window._lp=dataUrl;
    box.innerHTML='<img class="hero-img" src="'+dataUrl+'" alt="">'+
    '<p class="note">הקריאה נכשלה ('+esc(e.message)+'). אפשר לסמן ידנית — התמונה תישמר עם המוצר.</p>'+
    '<div class="row"><button class="btn small" onclick="editProduct();pendingLabelPhoto=window._lp;applyPendingPhoto()">צור מוצר ידנית עם התמונה</button></div>';
  }
}
let pendingLabelPhoto=null;
function applyPendingPhoto(){
  editPhoto=pendingLabelPhoto||window._lp;
  const b=$('#epPhotoBox');if(b&&editPhoto)b.innerHTML='<img class="hero-img" src="'+editPhoto+'" alt="">';
}
function productFromLabel(){
  const r=window._lr||{};
  editProduct(null,'',r.productName||'');
  editPhoto=window._lp;applyPendingPhoto();
  /* זיהוי AI הוא הצעה בלבד: הסטטוס נשאר ״ספק״ עד שאתה מאשר מול האריזה */
  $('#epStatus').value='doubt';
  if(r.hechsherId&&HECHSHERIM.some(h=>h.id===r.hechsherId))$('#epHechsher').value=r.hechsherId;
  if(['milchig','fleishig','pareve'].includes(r.type))$('#epType').value=r.type;
  if(r.chalavYisrael===true||r.chalavYisrael===false)$('#epChalav').value=r.chalavYisrael?'yes':'no';
  if(r.pesach===true||r.pesach===false)$('#epPesach').value=r.pesach?'yes':'no';
  if(r.hechsherText)$('#epNotes').value='זוהה מהתמונה: '+r.hechsherText+' (לאשר מול האריזה)';
  toast('בדוק את הפרטים מול האריזה ושנה את הסטטוס לכשר רק אם וידאת');
}
function exportBackup(){
  const copy=JSON.parse(JSON.stringify(state));
  copy.settings.geminiKey='';
  const content=JSON.stringify(copy,null,2);
  /* ב־WebView הורדת blob לא עובדת בלי גשר נייטיב */
  try{if(window.AndroidBridge&&AndroidBridge.saveTextFile&&
      AndroidBridge.saveTextFile('kashrut-bayit-backup.json',content)==='ok'){
    toast('הגיבוי נשמר בתיקיית ההורדות (בלי מפתח Gemini)');return;
  }}catch(e){}
  const blob=new Blob([content],{type:'application/json'});
  const a=document.createElement('a');
  a.href=URL.createObjectURL(blob);a.download='kashrut-bayit-backup.json';a.click();
  toast('הגיבוי הורד (בלי מפתח Gemini)');
}
$('#importInput').addEventListener('change',e=>{
  const f=e.target.files&&e.target.files[0];if(!f)return;
  f.text().then(t=>{
    try{
      const j=JSON.parse(t);
      if(!j||!Array.isArray(j.products))throw new Error('פורמט לא תקין');
      const key=state.settings.geminiKey,vurl=state.settings.versionUrl;
      state=normalizeState(j);
      state.settings.geminiKey=key;
      state.settings.versionUrl=vurl;
      save();applyTheme();go('home');toast('הגיבוי יובא ✓');
    }catch(err){toast('ייבוא נכשל: '+err.message)}
  });
});
function wipeData(){
  if(!confirm('למחוק את כל המוצרים, הסטנדרטים והמפתח מהמכשיר?'))return;
  state=defaults();save();applyTheme();go('home');toast('הנתונים נמחקו');
}

/* ---------- עדכונים מ־GitHub ---------- */
let pendingUpdate=null;
const UPDATE_DIAG_KEY='kashrut_update_diag';
function updateDiag(){try{const d=JSON.parse(localStorage.getItem(UPDATE_DIAG_KEY));return d&&typeof d==='object'?d:null}catch(e){return null}}
function recordUpdateCheck(result,remoteCode,msg){
 const d={at:Date.now(),result:result,remoteVersionCode:(typeof remoteCode==='number'?remoteCode:null),message:msg||''};
 try{localStorage.setItem(UPDATE_DIAG_KEY,JSON.stringify(d))}catch(e){}
 const el=document.getElementById('updateDiagLine');if(el)el.textContent=updateDiagText();
 return d;}
function updateDiagText(){
 const d=updateDiag();
 if(!d||!d.at)return 'בדיקת עדכון אחרונה: טרם בוצעה';
 const when=new Date(d.at).toLocaleString('he-IL');
 const res=d.result==='newer'?'נמצאה גרסה חדשה'+(d.remoteVersionCode?' (קוד גרסה מרוחק '+d.remoteVersionCode+')':'')
  :d.result==='up-to-date'?'הגרסה עדכנית'+(d.remoteVersionCode?' (קוד גרסה מרוחק '+d.remoteVersionCode+')':'')
  :'הבדיקה נכשלה'+(d.message?' ('+d.message+')':'');
 return 'בדיקת עדכון אחרונה: '+when+' · '+res;}
function renderUpdateCard(){
  const el=$('#aboutCard');if(!el)return;
  el.innerHTML='<h3>אודות ועדכונים</h3>'+
  '<p class="note">חותם גרסה '+APP_VERSION+' · עובד בלי אינטרנט, בלי פרסומות ובלי חשבון.</p>'+
  '<p class="note">עדכונים מ־GitHub: בפתיחת האפליקציה נבדק אוטומטית אם יש גרסה חדשה, ואפשר גם לבדוק ידנית בלחיצה על ״בדוק עדכון״. גרסה חדשה תורד, תאומת ב־SHA-256 ותיפתח להתקנה מעל הקיים, בלי למחוק נתונים. '+
  'אנדרואיד תמיד יבקש את אישורך להתקנה, וייתכן שתתבקש לאשר פעם אחת ״התקנה מאפליקציה זו״.</p>'+
  '<div class="row"><button class="btn small" onclick="checkUpdate()">בדוק עדכון</button>'+
  '<button class="btn small ghost" onclick="shareApp()">שתף את האפליקציה</button></div>'+
  '<div id="updateStatus"></div>'+
  '<p class="note" id="updateDiagLine" style="font-size:13px">'+esc(updateDiagText())+'</p>'+
  '<details><summary class="note">מתקדם: כתובת עדכונים</summary>'+
  '<label class="f">כתובת version.json</label>'+
  '<input id="versionUrl" dir="ltr" value="'+esc(state.settings.versionUrl||DEFAULT_VERSION_URL)+'">'+
  '<div class="row" style="margin-top:10px"><button class="btn small ghost" onclick="saveVersionUrl()">שמור כתובת</button>'+
  '<button class="btn small ghost" onclick="state.settings.versionUrl=DEFAULT_VERSION_URL;save();renderUpdateCard();toast(\'אופס לברירת מחדל\')">אפס לברירת מחדל</button></div></details>'+
  '<p class="note">מקורות: Open Food Facts לברקודים (עם ציון מקור) · המאגר האישי שלך · מדריכים כלליים. אין מאגר כשרות רשמי ב־API, ולכן כשרות מוצר נקבעת מהאריזה ומהרישום שלך.</p>';
}
function saveVersionUrl(){
  const u=($('#versionUrl').value||'').trim()||DEFAULT_VERSION_URL;
  if(!validUpdateUrl(u)){toast('מטעמי אבטחה מותרת רק כתובת העדכונים הרשמית של חותם');return}
  state.settings.versionUrl=u;
  save();toast('הכתובת נשמרה — לחץ ״בדוק עדכון״');
}
function shareApp(){
  const txt='חותם — אפליקציית כשרות אישית בעברית: סריקת ברקוד, סטנדרטים אישיים ומדריכים. שלח לחבר את קובץ ה־APK והוא מתקין ישירות.';
  openExternalUrl('https://wa.me/?text='+encodeURIComponent(txt));
}
function updateStatus(html){const s=$('#updateStatus');if(s)s.innerHTML=html}
function cmpVersionName(a,b){
  const pa=String(a||'0').split('.').map(n=>parseInt(n)||0),pb=String(b||'0').split('.').map(n=>parseInt(n)||0);
  for(let i=0;i<Math.max(pa.length,pb.length);i++){if((pa[i]||0)!==(pb[i]||0))return (pa[i]||0)-(pb[i]||0)}
  return 0;
}
function isNewerVersion(v){
  if(v&&typeof v.versionCode==='number')return v.versionCode>APP_VERSION_CODE;
  return !!(v&&v.versionName&&cmpVersionName(v.versionName,APP_VERSION)>0);
}
async function checkUpdate(){
  const url=effectiveVersionUrl();
  updateStatus('<p class="note">בודק גרסה חדשה…</p>');
  try{
    const r=await fetchTimeout(url+(url.includes('?')?'&':'?')+'t='+Date.now(),{cache:'no-store'},10000);
    if(!r.ok)throw new Error('HTTP '+r.status);
    const v=await r.json();
    recordUpdateCheck(isNewerVersion(v)?'newer':'up-to-date',typeof v.versionCode==='number'?v.versionCode:null);
    if(!isNewerVersion(v)){
      pendingUpdate=null;
      updateStatus('<p class="note">הגרסה שלך עדכנית ('+APP_VERSION+') ✓</p>');
      toast('הגרסה עדכנית ✓');return;
    }
    pendingUpdate=v;
    updateStatus('<p style="line-height:1.6"><b>יש גרסה חדשה: '+esc(v.versionName||'')+'</b>'+
      (v.mandatory?'<br>זהו עדכון חובה.':'')+
      (v.changelog?'<br>'+esc(v.changelog):'')+'</p>'+
      '<div class="row"><button class="btn small" id="dlUpdateBtn" onclick="downloadUpdate()">הורד והתקן</button></div>'+
      '<div id="updateProgress"></div>');
  }catch(e){
    recordUpdateCheck('error',null,e&&e.message?e.message:String(e));
    updateStatus('<p class="note">בדיקת העדכון נכשלה ('+esc(e.message)+'). בדוק חיבור לאינטרנט ונסה שוב.</p>');
  }
}
/* בדיקת עדכון שקטה: בלי הודעות כשאין עדכון או אין חיבור.
   ״אחר כך״ לא נשמר — הפופאפ יחזור בפתיחה הבאה. עדכון חובה לא ניתן לדחייה. */
/* בדיקה אוטומטית: בכל פתיחה קרה, ובחזרה לאפליקציה אם עברה שעה מהבדיקה האחרונה.
   כישלון -> ניסיון חוזר אחד אחרי ~18 שניות או כשחוזר החיבור. בלי דיכוי אחרי ״אחר כך״. */
let autoUpdateInFlight=false,autoUpdateRetried=false,autoUpdateRetryTimer=null;
function scheduleAutoUpdateRetry(){
 if(autoUpdateRetried)return;autoUpdateRetried=true;
 const go=()=>{clearTimeout(autoUpdateRetryTimer);window.removeEventListener('online',go);autoCheckUpdate(true);};
 autoUpdateRetryTimer=setTimeout(go,18000);
 window.addEventListener('online',go);}
async function autoCheckUpdate(isRetry){
 if(autoUpdateInFlight)return;
 if(!isRetry)autoUpdateRetried=false;
 autoUpdateInFlight=true;
 try{
  const url=effectiveVersionUrl();
  const r=await fetchTimeout(url+(url.includes('?')?'&':'?')+'t='+Date.now(),{cache:'no-store'},10000);
  if(!r.ok)throw new Error('HTTP '+r.status);
  const v=await r.json();
  const newer=isNewerVersion(v);
  recordUpdateCheck(newer?'newer':'up-to-date',typeof v.versionCode==='number'?v.versionCode:null);
  if(newer){pendingUpdate=v;autoPopupRetries=0;showAutoUpdatePopup(v);}
 }catch(e){
  recordUpdateCheck('error',null,e&&e.message?e.message:String(e));
  scheduleAutoUpdateRetry();
 }finally{autoUpdateInFlight=false;}}
function maybeAutoCheckOnResume(){
 const d=updateDiag(),last=d&&d.at?d.at:0;
 if(Date.now()-last>3600000)autoCheckUpdate();}
window.__onAppResume=function(){maybeAutoCheckOnResume();};
document.addEventListener('visibilitychange',()=>{if(!document.hidden)maybeAutoCheckOnResume();});
let autoPopupRetries=0;
function showAutoUpdatePopup(v){
  if(isModalOpen()){
    if(++autoPopupRetries>30)return; /* לא להפריע באמצע עריכה ארוכה; יחזור בפתיחה הבאה */
    setTimeout(()=>showAutoUpdatePopup(v),2000);return;
  }
  const mandatory=!!v.mandatory;
  openModal('<h2>יש עדכון זמין</h2>'+
  '<p style="line-height:1.65"><b>גרסה '+esc(v.versionName||'')+'</b> זמינה להורדה.'+
  (v.changelog?'<br>'+esc(v.changelog):'')+'</p>'+
  (mandatory?'<p class="note">זהו עדכון חובה — יש לעדכן כדי להמשיך להשתמש באפליקציה.</p>':'')+
  '<div class="row" style="margin-top:16px">'+
  '<button class="btn" id="dlUpdateBtnAuto" onclick="downloadUpdate()">עדכן עכשיו</button>'+
  (mandatory?'':'<button class="btn ghost" onclick="closeModal()">אחר כך</button>')+'</div>'+
  '<div id="updateProgressAuto"></div>',
  {kind:mandatory?'update-mandatory':'update'});
  $('#modal').style.zIndex='999'; /* חלונית העדכון מעל כל שכבה אחרת */
}
async function sha256Hex(bytes){
  const d=await crypto.subtle.digest('SHA-256',bytes);
  return [...new Uint8Array(d)].map(b=>b.toString(16).padStart(2,'0')).join('');
}
function b64ToBytes(b64){
  const bin=atob(b64.replace(/\s+/g,'')),out=new Uint8Array(bin.length);
  for(let i=0;i<bin.length;i++)out[i]=bin.charCodeAt(i);
  return out;
}
function bytesToB64(bytes){
  let bin='';const CH=0x8000;
  for(let i=0;i<bytes.length;i+=CH)bin+=String.fromCharCode.apply(null,bytes.subarray(i,i+CH));
  return btoa(bin);
}
async function downloadUpdate(){
  const v=pendingUpdate;if(!v){toast('קודם לחץ ״בדוק עדכון״');return}
  const prog=isModalOpen()?$('#updateProgressAuto'):$('#updateProgress'),
        btn=isModalOpen()?$('#dlUpdateBtnAuto'):$('#dlUpdateBtn');
  const setProg=(pct,msg)=>{if(prog)prog.innerHTML='<p class="note">'+esc(msg)+'</p>'+
    '<div class="progress"><div style="width:'+pct+'%"></div></div>'};
  try{
    if(btn)btn.disabled=true;
    if(window.AndroidBridge&&AndroidBridge.canInstallApks&&!AndroidBridge.canInstallApks()){
      setProg(0,'צריך לאשר פעם אחת התקנה מחותם. נפתח מסך ההגדרות — אשר שם וחזור לכאן.');
      AndroidBridge.openInstallSettings();
      if(btn)btn.disabled=false;
      return;
    }
    let bytes=null;
    if(v.apkBase64Url){
      setProg(5,'מוריד את העדכון…');
      const r=await fetch(v.apkBase64Url+(v.apkBase64Url.includes('?')?'&':'?')+'t='+Date.now(),{cache:'no-store'});
      if(!r.ok)throw new Error('הורדה נכשלה (HTTP '+r.status+')');
      const total=+r.headers.get('content-length')||0;
      if(r.body&&r.body.getReader){
        const reader=r.body.getReader(),chunks=[];let got=0;
        for(;;){const{done,value}=await reader.read();if(done)break;
          chunks.push(value);got+=value.length;
          if(total)setProg(5+Math.round(70*got/total),'מוריד את העדכון… '+Math.round(100*got/total)+'%');}
        const all=new Uint8Array(got);let off=0;
        for(const c of chunks){all.set(c,off);off+=c.length}
        bytes=b64ToBytes(new TextDecoder().decode(all));
      }else bytes=b64ToBytes(await r.text());
    }else if(v.apkUrl){
      openExternalUrl(v.apkUrl);
      setProg(100,'ההורדה נפתחה בדפדפן. פתח את הקובץ שהורד כדי להתקין מעל הקיים.');
      if(btn)btn.disabled=false;return;
    }else throw new Error('אין קישור הורדה בקובץ הגרסה');
    setProg(80,'מאמת את הקובץ…');
    if(v.sha256){
      const hex=await sha256Hex(bytes);
      if(hex.toLowerCase()!==String(v.sha256).toLowerCase())
        throw new Error('אימות הקובץ נכשל — ההורדה פגומה. נסה שוב.');
    }
    if(!window.AndroidBridge||!AndroidBridge.beginApk)
      throw new Error('התקנה מתוך האפליקציה זמינה רק באפליקציית האנדרואיד');
    const name='kashrut-bayit-'+(v.versionName||'update')+'.apk';
    let res=AndroidBridge.beginApk(name);
    if(res!=='ok')throw new Error('לא ניתן לשמור את הקובץ במכשיר');
    const CHUNK=49152;
    for(let i=0;i<bytes.length;i+=CHUNK){
      res=AndroidBridge.appendApkChunk(name,bytesToB64(bytes.subarray(i,i+CHUNK)));
      if(res!=='ok')throw new Error('שמירת הקובץ נכשלה');
      setProg(80+Math.round(15*(i+CHUNK)/bytes.length),'מכין להתקנה…');
    }
    setProg(100,'פותח את ההתקנה — אשר כדי לעדכן מעל הקיים. הנתונים נשמרים.');
    res=AndroidBridge.installSavedApk(name);
    if(res!=='ok')throw new Error('לא ניתן לפתוח את ההתקנה');
    if(btn)btn.disabled=false; /* אם ביטלת את ההתקנה, אפשר לנסות שוב */
  }catch(e){
    setProg(0,'העדכון נכשל: '+e.message);
    if(btn)btn.disabled=false;
  }
}

/* ---------- אתחול ---------- */
applyTheme();
renderHome();
setTimeout(autoCheckUpdate,1500); /* בכל פתיחה קרה */
