'use strict';
/* חיוך רחב 1.2.1 — צחצוח נכון לפי הנחיות משרד הבריאות, ADA ו-NHS */
const APP_VERSION='1.3.0', APP_VERSION_CODE=9;
const INSTALLED_VC=(window.AndroidBridge&&AndroidBridge.versionCode&&AndroidBridge.versionCode())||APP_VERSION_CODE;
const VERSION_URL='https://raw.githubusercontent.com/hillelitzkovitz-source/Hillel-Apps/main/smile/version.json';
const $=s=>document.querySelector(s);
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const Bridge=window.AndroidBridge||window.Android||null;
function toast(m){const t=$('#toast');t.textContent=m;t.classList.remove('hidden');clearTimeout(t._h);t._h=setTimeout(()=>t.classList.add('hidden'),3400);}
function buzz(ms){try{if(Bridge&&Bridge.vibrate)Bridge.vibrate(ms);else if(navigator.vibrate)navigator.vibrate(ms);}catch(e){}}
function speak(t){try{if(Bridge&&Bridge.speak)Bridge.speak(t);}catch(e){}}
function openExternal(url){try{if(Bridge&&Bridge.openExternal&&Bridge.openExternal(url))return;}catch(e){}window.open(url,'_blank');}

/* ---------- state ---------- */
let S={theme:'light',profile:'me',profiles:{me:{name:'אני',emoji:'😁',log:{},floss:{},points:0}},
  voice:true,sound:true,remindMorning:'07:30',remindEvening:'21:30',remindersOn:false,
  brushDate:'',dentistDate:'',quizDone:{},shabbatMode:true};
try{const r=localStorage.getItem('hiyuch');if(r)S=Object.assign(S,JSON.parse(r));}catch(e){}
function save(){try{localStorage.setItem('hiyuch',JSON.stringify(S));}catch(e){}}
function prof(){return S.profiles[S.profile]||S.profiles.me;}
function todayKey(d){d=d||new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');}
function dayLog(key){return prof().log[key||todayKey()]||{};}
function slotNow(){const h=new Date().getHours();return h<15?'morning':'evening';}
/* Shabbat quiet window: Friday from 16:00 and all Saturday (device clock).
   Reminders are skipped natively too (skipShabbat extra); this mirrors it in UI. */
function inShabbatWindow(d){d=d||new Date();const day=d.getDay();
 return day===6||(day===5&&d.getHours()>=16);}
function shabbatQuiet(){return S.shabbatMode!==false&&inShabbatWindow();}
function streak(){
  let n=0;const d=new Date();
  const full=k=>{const l=prof().log[k]||{};return l.morning&&l.evening;};
  if(!full(todayKey(d)))d.setDate(d.getDate()-1);
  while(full(todayKey(d))){n++;d.setDate(d.getDate()-1);if(n>3650)break;}
  return n;
}
function totalBrushes(){let n=0;for(const k in prof().log){if(prof().log[k].morning)n++;if(prof().log[k].evening)n++;}return n;}

/* ---------- navigation / back ---------- */
let navStack=['home'],currentScreen='home',modalOpen=false;
function go(scr){if(scr!==currentScreen){stopLearnMedia();navStack.push(scr);currentScreen=scr;}render();}
window.appBack=function(){
  if(modalOpen){closeModal();return true;}
  if(timer.running){pauseTimer();toast('הטיימר הושהה');return true;}
  if(navStack.length>1){stopLearnMedia();navStack.pop();currentScreen=navStack[navStack.length-1];render();return true;}
  return false;
};
function openModal(html){modalOpen=true;$('#modalCard').innerHTML=html;$('#modal').classList.remove('hidden');}
function closeModal(){modalOpen=false;$('#modal').classList.add('hidden');if(window.__updShowing){window.__updShowing=false;if(window.__snoozeUpdate)window.__snoozeUpdate();}}
$('#modal').addEventListener('click',e=>{if(e.target.id==='modal')closeModal();});
function toggleTheme(){S.theme=S.theme==='dark'?'light':'dark';save();applyTheme();}
function applyTheme(){document.body.classList.toggle('dark',S.theme==='dark');}
function render(){
  document.querySelectorAll('.screen').forEach(el=>el.classList.toggle('active',el.id==='scr-'+currentScreen));
  document.querySelectorAll('.tab').forEach(el=>el.classList.toggle('active',el.dataset.scr===currentScreen));
  ({home:renderHome,timer:renderTimer,learn:renderLearn,rules:renderRules,progress:renderProgress}[currentScreen]||renderHome)();
  if(currentScreen!=='timer')window.scrollTo(0,0);
}

/* ---------- content ---------- */
const ZONES=[
 {name:'עליון ימין',tip:'מברשת ב־45° לקו החניכיים, תנועות קצרות ועדינות. חוץ, פנים ולעיסה.'},
 {name:'עליון שמאל',tip:'אותו דבר בצד השני. לא ללחוץ חזק — עדינות מנצחת.'},
 {name:'תחתון שמאל',tip:'כולל המשטח הפנימי לכיוון הלשון, שם מצטברת אבנית.'},
 {name:'תחתון ימין + לשון',tip:'מסיימים את הרבע האחרון, ואז צחצוח עדין של הלשון.'}
];
const TIPS=[
 'הצחצוח לפני השינה הוא החשוב ביותר ביום — אחריו לא אוכלים ולא שותים (מים מותר).',
 'יורקים ולא שוטפים: כך הפלואוריד נשאר על השיניים וממשיך להגן.',
 'מברשת רכה מנקה כמו קשה, בלי לפגוע בחניכיים ובאמייל.',
 'חוט דנטלי פעם ביום מגיע לאן שהמברשת לא מגיעה.',
 'אחרי משקה חומצי או הקאה חכו כ־30 דקות לפני צחצוח, ושטפו במים בינתיים.',
 'מים הם המשקה הכי טוב לשיניים. סוכר תכוף = חומצה תכופה.',
 'החליפו מברשת כל 3 חודשים, או כשהסיבים מתפצלים.',
 'דימום חניכיים הוא סימן לדלקת — לא מפסיקים לצחצח, ואם זה נמשך פונים לרופא.',
 'שטיפת פה לא מחליפה צחצוח, ואם משתמשים — בזמן אחר, לא מיד אחרי.',
 'שיניים קדמיות מבפנים: מברשת אנכית, תנועות מעלה־מטה.'
];
const RULES=[
 ['🌙','פעמיים ביום, לפני שינה הכי חשוב','בוקר וערב, כשתי דקות בכל פעם. הצחצוח שלפני השינה מגן כל הלילה, כשפחות רוק זורם.'],
 ['🪥','מברשת רכה, ראש קטן','סיבים רכים מגיעים לכל הפה בלי לשרוט אמייל או לגרות חניכיים. לחץ קל, כמו אחיזת עט.'],
 ['📐','זווית 45° לקו החניכיים','הסיבים נוגעים גם בשן וגם בקצה החניכיים, בתנועות קצרות ועדינות ברוחב שן־שתיים.'],
 ['🦷','כל המשטחים, לפי סדר','חיצוני, פנימי ולעיסה בכל רבע של הפה. שיניים קדמיות מבפנים — מברשת אנכית.'],
 ['👅','גם הלשון','כמה תנועות עדינות על הלשון מפחיתות חיידקים וריח רע.'],
 ['💧','משחת פלואוריד, לירוק לא לשטוף','מגיל 6: 1,400–1,500 חל״מ פלואוריד. יורקים את העודף ולא שוטפים במים, כדי שהפלואוריד יישאר ויעבוד.'],
 ['👶','ילדים לפי גיל','עד גיל שנתיים: כמות כגרגר אורז, 1,000 חל״מ. גיל 2–6: כגודל אפונה, 1,000 חל״מ. מגיל 6: משחת מבוגרים 1,400–1,500 חל״מ. עד גיל 8 לפחות — בהשגחת מבוגר.'],
 ['🧵','בין השיניים פעם ביום','חוט דנטלי, קיסמים או מברשיות בין־שיניות — מה שמתאים למרווחים שלך. בעדינות, בצורת C סביב כל שן, בלי להקפיץ לתוך החניכיים.'],
 ['🍋','לא מיד אחרי חומצה','אחרי פירות הדר, משקה מוגז, חומץ או הקאה — חכו כ־30 דקות. בינתיים שטפו במים. צחצוח מידי שוחק אמייל מרוכך.'],
 ['🔄','החלפת מברשת כל 3 חודשים','או מוקדם יותר אם הסיבים מתפצלים ומתעקמים. גם ראש של מברשת חשמלית.'],
 ['🍬','פחות סוכר, פחות חומצה','חיידקי הפלאק הופכים סוכר לחומצה שמפרקת אמייל. התדירות חשובה לא פחות מהכמות. מים במקום משקה ממותק.'],
 ['🚭','לא לעשן','עישון פוגע בחניכיים, מאט ריפוי ומעלה סיכון למחלת חניכיים ולסרטן הפה.'],
 ['🏃','מגן שיניים בספורט ובחריקה','בספורט מגע ובחריקת שיניים בלילה, מגן מותאם אצל רופא שיניים שומר על השיניים.'],
 ['🩺','בדיקה וניקוי תקופתיים','ביקור אצל רופא שיניים ושיננית לפי המלצת הרופא — לרוב כל חצי שנה עד שנה.'],
 ['⚠️','מתי לפנות לרופא בלי לחכות','כאב, נפיחות, דימום שלא עובר תוך שבועיים, רגישות חזקה או מתמשכת, שן שבורה/רופפת, פצע שלא נרפא תוך שבועיים, ריח רע מתמשך.']
];
const VIDEOS=[
 {id:'xm9c5HAUBpY',title:'איך מצחצחים נכון — ADA',sub:'האיגוד האמריקאי לרפואת שיניים (באנגלית)'},
 {id:'HhdoPXNKNm4',title:'איך משתמשים בחוט דנטלי — ADA',sub:'טכניקת ה־C צעד אחר צעד (באנגלית)'},
 {id:'BapR9J86ZZw',title:'הדגמת צחצוח — NHS',sub:'שירות הבריאות הבריטי (באנגלית)'},
 {id:'v_AXlYN24_Q',title:'צחצוח לילדים — Childsmile NHS',sub:'מדריך להורים לפי גיל (באנגלית)'}
];
const SOURCES=[
 {title:'משרד הבריאות — הנחיות פלואוריד ובריאות השן',url:'https://www.gov.il/BlobFolder/policy/dt02-03/he/files_circulars_dt_DT02_03.pdf'},
 {title:'משרד הבריאות — עששת אצל ילדים, מניעה וטיפול',url:'https://me.health.gov.il/parenting/raising-children/early-childhood-care/dental-and-oral-health/caries'},
 {title:'ADA — Home Oral Care',url:'https://www.ada.org/resources/ada-library/oral-health-topics/home-care'},
 {title:'ADA MouthHealthy — Flossing',url:'https://www.mouthhealthy.org/all-topics-a-z/flossing'}
];
const QUIZ=[
 {q:'כמה זמן צריך לצחצח?',opts:['30 שניות','דקה','שתי דקות'],a:2,why:'שתי דקות, כ־30 שניות לכל רבע של הפה (ADA/NHS).'},
 {q:'מה עושים מיד אחרי הצחצוח?',opts:['שוטפים היטב במים','יורקים ולא שוטפים','שותים מיץ'],a:1,why:'לירוק ולא לשטוף — הפלואוריד נשאר ומגן.'},
 {q:'איזו מברשת מומלצת?',opts:['קשה, שתנקה חזק','רכה','לא משנה'],a:1,why:'רכה מנקה פלאק בלי לפגוע בחניכיים ובאמייל.'},
 {q:'שתית לימונדה. מתי מצחצחים?',opts:['מיד','אחרי כ־30 דקות','אסור באותו יום'],a:1,why:'חומצה מרככת אמייל; מחכים כ־30 דקות ושוטפים במים.'},
 {q:'כל כמה זמן מחליפים מברשת?',opts:['כל שנה','כל 3 חודשים','רק כשהיא נשברת'],a:1,why:'כל 3 חודשים או כשהסיבים מתפצלים.'},
 {q:'חוט דנטלי — כמה פעמים?',opts:['פעם בשבוע','פעם ביום','רק כשנתקע אוכל'],a:1,why:'ניקוי בין־שיני פעם ביום, בחוט/קיסמים/מברשיות.'}
];

/* ---------- animations (offline SVG) ---------- */
function toothSvg(brushAngle){
  return '<svg viewBox="0 0 320 190" width="100%" role="img" aria-label="הדגמת צחצוח">'+
  '<defs><linearGradient id="gum" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffb3a7"/><stop offset="1" stop-color="#ff8a76"/></linearGradient></defs>'+
  '<rect x="20" y="18" width="280" height="52" rx="24" fill="url(#gum)"/>'+
  [0,1,2,3].map(i=>'<g><rect x="'+(48+i*62)+'" y="52" width="48" height="86" rx="16" fill="#ffffff" stroke="#d7e8e4" stroke-width="2"/>'+
    '<rect x="'+(58+i*62)+'" y="126" width="12" height="34" rx="6" fill="#ffffff" stroke="#d7e8e4" stroke-width="2"/>'+
    '<rect x="'+(80+i*62)+'" y="126" width="12" height="34" rx="6" fill="#ffffff" stroke="#d7e8e4" stroke-width="2"/></g>').join('')+
  '<g class="brush-move"><g transform="rotate('+brushAngle+' 205 78)">'+
  '<rect x="196" y="30" width="17" height="58" rx="8" fill="#12b5a0"/>'+
  '<rect x="188" y="80" width="34" height="15" rx="7" fill="#0a7c6e"/>'+
  [0,1,2,3,4].map(i=>'<line x1="'+(192+i*7)+'" y1="95" x2="'+(192+i*7)+'" y2="108" stroke="#bfe9e1" stroke-width="3.4" stroke-linecap="round"/>').join('')+
  '<rect x="200" y="84" width="14" height="7" rx="3.5" fill="#7dd8ff"/></g></g>'+
  '<text x="252" y="42" font-size="17" font-weight="700" fill="#07332f">45°</text>'+
  '<circle class="sparkle" cx="52" cy="34" r="4" fill="#f5c542"/><circle class="sparkle" cx="282" cy="150" r="4" fill="#f5c542"/>'+
  '</svg>';
}
function flossSvg(){
  return '<svg viewBox="0 0 320 190" width="100%" role="img" aria-label="הדגמת חוט דנטלי">'+
  '<rect x="20" y="128" width="280" height="44" rx="22" fill="#ffb3a7"/>'+
  [0,1,2].map(i=>'<rect x="'+(66+i*66)+'" y="42" width="54" height="96" rx="17" fill="#ffffff" stroke="#d7e8e4" stroke-width="2"/>').join('')+
  '<g class="floss-move"><path d="M160 8 C 150 60, 150 96, 160 132" fill="none" stroke="#0a7c6e" stroke-width="4" stroke-linecap="round"/>'+
  '<path d="M160 96 C 146 104, 140 118, 144 134" fill="none" stroke="#12b5a0" stroke-width="4" stroke-linecap="round"/></g>'+
  '<text x="176" y="52" font-size="16" font-weight="700" fill="#07332f">צורת C</text>'+
  '<circle class="sparkle" cx="262" cy="36" r="4" fill="#f5c542"/></svg>';
}
function mouthSvg(active){
  const cells=[[0,'עליון ימין'],[1,'עליון שמאל'],[2,'תחתון שמאל'],[3,'תחתון ימין']];
  return '<div class="mouth"><svg viewBox="0 0 320 170" width="100%">'+
  cells.map(([i,label])=>{
    const x=i%2===0?18:166, y=i<2?12:90;
    const fill=i===active?'#12b5a0':(i<active?'#9fe3d8':'#dcebe8');
    return '<rect x="'+x+'" y="'+y+'" width="136" height="66" rx="30" fill="'+fill+'"/>'+
    '<text x="'+(x+68)+'" y="'+(y+40)+'" text-anchor="middle" font-size="16" font-weight="700" fill="'+(i===active?'#ffffff':'#07332f')+'">'+label+'</text>';
  }).join('')+'</svg></div>';
}

/* ---------- home ---------- */
function profileChips(){
  return '<div class="chips">'+Object.keys(S.profiles).map(id=>
    '<button class="chip'+(S.profile===id?' on':'')+'" onclick="setProfile(\''+id+'\')">'+esc(S.profiles[id].emoji)+' '+esc(S.profiles[id].name)+'</button>').join('')+
    '<button class="chip" onclick="addProfile()">+ פרופיל</button></div>';
}
function setProfile(id){S.profile=id;save();render();}
function addProfile(){
  openModal('<h2>פרופיל חדש</h2><p class="note">למשל ילד או בת זוג. כל פרופיל עם רצף ונקודות משלו, הכול במכשיר בלבד.</p>'+
  '<label class="f">שם</label><input type="text" id="npName" placeholder="שם">'+
  '<label class="f">סמל</label><select id="npEmoji"><option>😁</option><option>🧒</option><option>👧</option><option>👦</option><option>⭐</option><option>🦷</option></select>'+
  '<div class="row" style="margin-top:16px"><button class="btn gold grow" onclick="saveProfile()">שמור</button>'+
  '<button class="btn ghost" onclick="closeModal()">ביטול</button></div>');
}
function saveProfile(){
  const name=($('#npName').value||'').trim();if(!name){toast('צריך שם');return;}
  const id='p'+Date.now();
  S.profiles[id]={name,emoji:$('#npEmoji').value,log:{},floss:{},points:0};
  S.profile=id;save();closeModal();render();toast('הפרופיל נוסף '+S.profiles[id].emoji);
}
function renderHome(){
  const el=$('#scr-home');const l=dayLog();const st=streak();
  const tip=TIPS[Math.floor(Date.now()/86400000)%TIPS.length];
  el.innerHTML=(shabbatQuiet()?'<div class="shabbat-banner"><b>🕯️ שבת שלום</b><p style="margin:6px 0 0">מצב שבת פעיל — בלי תזכורות בשבת. מצחצחים בקצב רגוע.</p></div>':'')+'<div class="card hero"><h1>'+esc(prof().emoji)+' שלום '+esc(prof().name)+', מוכנים לחיוך?</h1>'+
  '<p>2 דקות · 4 אזורים</p>'+
  '<div class="kpi" style="margin-top:14px"><div class="box"><b>'+st+'</b><span>ימי רצף</span></div>'+
  '<div class="box"><b>'+totalBrushes()+'</b><span>צחצוחים</span></div>'+
  '<div class="box"><b>'+(prof().points||0)+'</b><span>נקודות</span></div></div></div>'+
  '<div class="card">'+profileChips()+
  '<h3>היום</h3><div class="today">'+
  '<div class="slot'+(l.morning?' done':'')+'"><div class="ic">☀️</div><b>בוקר</b><span class="note">'+(l.morning?'הושלם ✓':'עדיין לא')+'</span></div>'+
  '<div class="slot'+(l.evening?' done':'')+'"><div class="ic">🌙</div><b>ערב</b><span class="note">'+(l.evening?'הושלם ✓':'החשוב ביותר')+'</span></div></div>'+
  '<button class="btn gold big" style="margin-top:16px" onclick="go(\'timer\');startTimer()">▶ התחל · 2 דקות</button>'+
  '<div class="row" style="margin-top:10px"><button class="btn ghost small grow" onclick="markFloss()">🧵 חוט דנטלי היום'+(prof().floss[todayKey()]?' ✓':'')+'</button>'+
  '<button class="btn ghost small grow" onclick="go(\'learn\')">🎬 סרטונים והדגמות</button></div></div>'+
  '<div class="card"><h2>טיפ היום</h2><p style="margin:0;line-height:1.7">'+esc(tip)+'</p></div>'+
  '<div class="card big-demo"><h2>הדגמה גדולה — טכניקה נכונה</h2><div class="anim-box">'+toothSvg(-32)+'</div>'+
  '<p class="note" style="margin:0">רכה, 45° לחניכיים, תנועות עדינות. לשון בסוף. יורקים, לא שוטפים.</p></div>';
}
function markFloss(){
  const k=todayKey();
  if(prof().floss[k]){toast('כבר סומן להיום 🧵');return;}
  prof().floss[k]=1;prof().points=(prof().points||0)+5;save();buzz(60);render();
  toast('כל הכבוד! +5 נקודות על חוט דנטלי 🧵');
}

/* ---------- timer ---------- */
let timer={running:false,left:120,zone:0,int:null,slot:null,skipped:0};
function fmt(s){return Math.floor(s/60)+':'+String(s%60).padStart(2,'0');}
function renderTimer(){
  const el=$('#scr-timer');const z=ZONES[Math.min(timer.zone,3)];
  const pct=((120-timer.left)/120)*100;
  const C=2*Math.PI*118;
  el.innerHTML='<div class="card timer-wrap"><h2>טיימר צחצוח</h2>'+
  '<div class="chips" style="justify-content:center"><button class="chip'+(timer.slot==='morning'?' on':'')+'" onclick="setSlot(\'morning\')">☀️ בוקר</button>'+
  '<button class="chip'+(timer.slot==='evening'?' on':'')+'" onclick="setSlot(\'evening\')">🌙 ערב</button></div>'+
  '<div class="ring"><svg width="270" height="270" viewBox="0 0 270 270">'+
  '<circle cx="135" cy="135" r="118" fill="none" stroke="var(--line)" stroke-width="16"/>'+
  '<circle cx="135" cy="135" r="118" fill="none" stroke="url(#tg)" stroke-width="16" stroke-linecap="round" stroke-dasharray="'+C+'" stroke-dashoffset="'+(C*(1-pct/100))+'"/>'+
  '<defs><linearGradient id="tg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#12b5a0"/><stop offset="1" stop-color="#f5c542"/></linearGradient></defs></svg>'+
  '<div class="center"><div class="time">'+fmt(timer.left)+'</div><div class="zone">'+esc(z.name)+'</div>'+
  '<div class="note">אזור '+(Math.min(timer.zone,3)+1)+' מתוך 4</div></div></div>'+
  mouthSvg(timer.zone)+
  '<p style="line-height:1.65;margin:6px 0 14px">'+esc(z.tip)+'</p>'+
  '<div class="zones">'+ZONES.map((zz,i)=>'<div class="zone-cell'+(i===timer.zone?' on':(i<timer.zone?' done':''))+'">'+(i<timer.zone?'✓ ':'')+esc(zz.name)+'</div>').join('')+'</div>'+
  '<div class="row" style="justify-content:center">'+
  (timer.running?'<button class="btn gold" onclick="pauseTimer()">⏸ השהה</button>'
    :'<button class="btn gold" onclick="startTimer()">▶ '+(timer.left<120?'המשך':'התחל')+'</button>')+
  '<button class="btn ghost" onclick="skipZone()">דלג לאזור הבא ⏭</button>'+
  '<button class="btn ghost" onclick="resetTimer()">איפוס</button></div>'+
  '<div class="switch-row"><span class="grow">🔊 קול עברי במעבר אזור</span><button class="chip'+(S.voice?' on':'')+'" onclick="S.voice=!S.voice;save();render()">'+(S.voice?'פועל':'כבוי')+'</button></div>'+
  '<p class="note">בסיום: יורקים ולא שוטפים. אם אכלת משהו חומצי לפני רגע — חכה כ־30 דקות.</p></div>';
}
function setSlot(s){timer.slot=s;renderTimer();}
function beep(freq,dur){
  if(!S.sound)return;
  try{const ctx=beep.ctx||(beep.ctx=new (window.AudioContext||window.webkitAudioContext)());
  const o=ctx.createOscillator(),g=ctx.createGain();
  o.frequency.value=freq||880;o.connect(g);g.connect(ctx.destination);
  g.gain.setValueAtTime(.18,ctx.currentTime);g.gain.exponentialRampToValueAtTime(.001,ctx.currentTime+(dur||.25));
  o.start();o.stop(ctx.currentTime+(dur||.25));}catch(e){}
}
function announceZone(){
  const z=ZONES[timer.zone];if(!z)return;
  buzz(180);beep(880,.22);
  if(S.voice)speak(z.name+'. '+z.tip);
}
function startTimer(){
  if(timer.running)return;
  if(timer.left<=0)resetTimer();
  if(!timer.slot)timer.slot=slotNow();
  timer.running=true;
  try{if(Bridge&&Bridge.keepAwake)Bridge.keepAwake(true);}catch(e){}
  if(timer.left===120)announceZone();
  clearInterval(timer.int);
  timer.int=setInterval(tick,1000);
  renderTimer();
}
function tick(){
  timer.left--;
  const newZone=Math.min(3,Math.floor((120-timer.left)/30));
  if(timer.left>0&&newZone!==timer.zone){timer.zone=newZone;announceZone();}
  if(timer.left<=0){finishTimer();return;}
  if(currentScreen==='timer')renderTimer();
}
function pauseTimer(){
  timer.running=false;clearInterval(timer.int);
  try{if(Bridge&&Bridge.keepAwake)Bridge.keepAwake(false);}catch(e){}
  if(currentScreen==='timer')renderTimer();
}
function skipZone(){
  if(timer.zone>=3){timer.left=0;finishTimer();return;}
  timer.skipped=(timer.skipped||0)+1;timer.zone++;timer.left=120-timer.zone*30;announceZone();
  if(currentScreen==='timer')renderTimer();
}
function resetTimer(){
  pauseTimer();timer.left=120;timer.zone=0;timer.slot=null;timer.skipped=0;
  if(currentScreen==='timer')renderTimer();
}
function finishTimer(){
  pauseTimer();timer.left=0;timer.zone=3;
  buzz(500);beep(1174,.4);setTimeout(()=>beep(1568,.5),250);
  const slot=timer.slot||slotNow();const k=todayKey();
  if(timer.skipped>0){timer.skipped=0;
    openModal('<div style="text-align:center"><div style="font-size:52px">🪥</div><h2>צחצוח חלקי</h2><p style="line-height:1.7">דילגת על אזור, אז זה לא נספר כצחצוח מלא ולא נכנס לרצף. בפעם הבאה — 30 שניות לכל אזור, בלי דילוגים 💪</p><div class="row"><button class="btn gold grow" onclick="closeModal();resetTimer();startTimer()">צחצוח מלא עכשיו</button><button class="btn ghost grow" onclick="closeModal();resetTimer()">אחר כך</button></div></div>');
    if(currentScreen==='timer')renderTimer();return;}
  if(!prof().log[k])prof().log[k]={};
  const already=prof().log[k][slot];
  prof().log[k][slot]=1;
  if(!already)prof().points=(prof().points||0)+10;
  save();
  if(S.voice)speak('סיימת. כל הכבוד. יורקים ולא שוטפים.');
  openModal('<div style="text-align:center"><div style="font-size:56px">😁✨</div><h2>סיימת צחצוח מלא!</h2>'+
  '<p style="line-height:1.7">שתי דקות, ארבעה אזורים. עכשיו <b>יורקים ולא שוטפים</b> — הפלואוריד ממשיך לעבוד.'+
  (slot==='evening'?'<br>זה היה הצחצוח החשוב של היום. לילה טוב 🌙':'')+'</p>'+
  '<p class="note">רצף נוכחי: '+streak()+' ימים · נקודות: '+(prof().points||0)+(already?'':' · +10 נקודות')+'</p>'+
  '<div class="row"><button class="btn gold grow" onclick="closeModal();resetTimer();go(\'home\')">מעולה</button>'+
  '<button class="btn ghost grow" onclick="closeModal();markFloss()">🧵 גם חוט דנטלי</button></div></div>');
  if(currentScreen==='timer')renderTimer();
}

/* ---------- learn ---------- */
/* ---------- embedded YouTube + canvas demos ---------- */
let playingVideo=null;
function stopLearnMedia(){
  playingVideo=null;
  document.querySelectorAll('.yt-frame').forEach(f=>{f.src='about:blank';f.remove();});
  stopDemos();
}
function playVideo(id,btn){
  const wrap=document.getElementById('yt-'+id);if(!wrap)return;
  document.querySelectorAll('.yt-frame').forEach(f=>{if(f.id!=='frame-'+id){f.src='about:blank';f.remove();}});
  document.querySelectorAll('.yt-thumb').forEach(t=>t.style.display='');
  if(document.getElementById('frame-'+id))return;
  wrap.querySelector('.yt-thumb').style.display='none';
  const f=document.createElement('iframe');
  f.id='frame-'+id;f.className='yt-frame';
  f.src='https://www.youtube-nocookie.com/embed/'+id+'?autoplay=1&playsinline=1&rel=0&modestbranding=1';
  f.title='סרטון הדרכה';f.allow='accelerometer; autoplay; encrypted-media; picture-in-picture; fullscreen';
  f.setAttribute('allowfullscreen','');f.setAttribute('referrerpolicy','strict-origin-when-cross-origin');
  wrap.appendChild(f);playingVideo=id;
}
const demos={};
function demoBox(id,title,desc){
  return '<div class="demo"><h3>'+title+'</h3><div class="anim-box"><canvas id="cv-'+id+'" width="640" height="380" aria-label="'+title+'"></canvas></div>'+
  '<div class="row"><button class="btn small gold" id="db-'+id+'" onclick="toggleDemo(\''+id+'\')">⏸ השהה הדגמה</button></div>'+
  '<p class="note">'+desc+'</p></div>';
}
function toggleDemo(id){
  const d=demos[id];if(!d)return;
  d.on=!d.on;
  const b=document.getElementById('db-'+id);if(b)b.textContent=d.on?'⏸ השהה הדגמה':'▶ הפעל הדגמה';
  if(d.on)demoLoop(id);
}
function stopDemos(){Object.values(demos).forEach(d=>{d.on=false;if(d.raf)cancelAnimationFrame(d.raf);});}
function rr(ctx,x,y,w,h,r){ctx.beginPath();ctx.moveTo(x+r,y);ctx.arcTo(x+w,y,x+w,y+h,r);ctx.arcTo(x+w,y+h,x,y+h,r);ctx.arcTo(x,y+h,x,y,r);ctx.arcTo(x,y,x+w,y,r);ctx.closePath();}
function drawTeeth(ctx){
  ctx.fillStyle='#e8f7f4';ctx.fillRect(0,0,640,380);
  ctx.fillStyle='#ff9d8a';rr(ctx,40,36,560,104,48);ctx.fill();
  for(let i=0;i<4;i++){const x=96+i*124;
    ctx.fillStyle='#ffffff';ctx.strokeStyle='#cfe6e0';ctx.lineWidth=4;
    rr(ctx,x,104,96,172,32);ctx.fill();ctx.stroke();
    rr(ctx,x+14,252,26,68,13);ctx.fill();ctx.stroke();
    rr(ctx,x+56,252,26,68,13);ctx.fill();ctx.stroke();}
}
function drawDemo(id,t){
  const cv=document.getElementById('cv-'+id);if(!cv)return;
  const ctx=cv.getContext('2d');const ph=t/1000;
  if(id==='angle'){
    drawTeeth(ctx);
    const dx=Math.sin(ph*4)*26;
    ctx.save();ctx.translate(410+dx,156);ctx.rotate(-0.78);
    ctx.fillStyle='#12b5a0';rr(ctx,-17,-150,34,150,17);ctx.fill();
    ctx.fillStyle='#0a7c6e';rr(ctx,-34,0,68,30,15);ctx.fill();
    ctx.strokeStyle='#bfe9e1';ctx.lineWidth=7;ctx.lineCap='round';
    for(let i=0;i<5;i++){ctx.beginPath();ctx.moveTo(-24+i*12,30);ctx.lineTo(-24+i*12,58);ctx.stroke();}
    ctx.fillStyle='#7dd8ff';rr(ctx,-14,6,28,14,7);ctx.fill();
    ctx.restore();
    ctx.strokeStyle='#07332f';ctx.lineWidth=4;ctx.beginPath();ctx.arc(410+dx,156,86,Math.PI,Math.PI*1.25);ctx.stroke();
    ctx.fillStyle='#07332f';ctx.font='bold 40px sans-serif';ctx.fillText('45°',500,84);
    ctx.font='bold 30px sans-serif';ctx.fillText('תנועות קצרות ועדינות',150,356);
  }else if(id==='zones'){
    ctx.fillStyle='#e8f7f4';ctx.fillRect(0,0,640,380);
    const active=Math.floor(ph/1.4)%4;
    const labels=['עליון ימין','עליון שמאל','תחתון שמאל','תחתון ימין'];
    labels.forEach((label,i)=>{
      const x=i%2===0?36:330,y=i<2?30:196;
      ctx.fillStyle=i===active?'#12b5a0':'#dcebe8';rr(ctx,x,y,274,132,56);ctx.fill();
      ctx.fillStyle=i===active?'#ffffff':'#07332f';ctx.font='bold 34px sans-serif';ctx.textAlign='center';
      ctx.fillText(label,x+137,y+68);
      ctx.font='26px sans-serif';ctx.fillText(i===active?'30 שניות עכשיו':'30 שניות',x+137,y+106);
      ctx.textAlign='start';
    });
  }else if(id==='floss'){
    drawTeeth(ctx);
    const dy=Math.sin(ph*2.6)*22;
    ctx.strokeStyle='#0a7c6e';ctx.lineWidth=8;ctx.lineCap='round';
    ctx.beginPath();ctx.moveTo(320,10+dy);ctx.bezierCurveTo(300,110+dy,300,190+dy,320,264+dy);ctx.stroke();
    ctx.strokeStyle='#12b5a0';
    ctx.beginPath();ctx.moveTo(320,192+dy);ctx.bezierCurveTo(292,208+dy,280,236+dy,288,268+dy);ctx.stroke();
    ctx.fillStyle='#07332f';ctx.font='bold 36px sans-serif';ctx.fillText('עוטפים בצורת C',360,84);
    ctx.font='bold 30px sans-serif';ctx.fillText('מעלה־מטה, בעדינות',170,356);
  }
}
function demoLoop(id){
  const d=demos[id];if(!d||!d.on)return;
  drawDemo(id,performance.now());
  d.raf=requestAnimationFrame(()=>demoLoop(id));
}
function startDemos(){
  ['angle','zones','floss'].forEach(id=>{
    demos[id]={on:true,raf:null};
    drawDemo(id,performance.now());
    demoLoop(id);
  });
}
function renderLearn(){
  $('#scr-learn').innerHTML=
  '<div class="card"><h2>🎬 סרטוני הדרכה</h2><p class="note">מתנגנים כאן בתוך האפליקציה. לחץ ▶ כדי לצפות.</p>'+
  VIDEOS.map(v=>'<div class="video-block"><h3>'+esc(v.title)+'</h3><p class="note" style="margin:0 0 8px">'+esc(v.sub)+'</p>'+
  '<div class="yt-wrap" id="yt-'+v.id+'"><button class="yt-thumb" onclick="playVideo(\''+v.id+'\',this)" aria-label="נגן את '+esc(v.title)+'">'+
  '<img src="https://i.ytimg.com/vi/'+v.id+'/hqdefault.jpg" alt="" loading="lazy"><span class="yt-play">▶</span></button></div>'+
  '<p class="note" style="margin:6px 0 0">מקור: <a href="#" onclick="openExternal(\'https://www.youtube.com/watch?v='+v.id+'\');return false">YouTube</a></p></div>').join('')+'</div>'+
  '<div class="card"><h2>🦷 הדגמות גדולות וברורות</h2><p class="note">כל אזור בהדגמה גדולה, עובד גם בלי אינטרנט. אפשר להשהות ולהפעיל כל הדגמה.</p>'+
  demoBox('angle','1. זווית 45° ותנועה עדינה','הסיבים נוגעים בשן ובקצה החניכיים. תנועות קצרות ועדינות, ברוחב שן־שתיים, בלי לחץ חזק. עוברים על חוץ, פנים ולעיסה.')+
  demoBox('zones','2. ארבעת האזורים','מחלקים את הפה לארבעה רבעים, כ־30 שניות לכל אחד, תמיד באותו סדר — כך שום אזור לא נשכח. הטיימר מוביל אותך.')+
  demoBox('floss','3. חוט דנטלי בצורת C','מחליקים בעדינות בין השיניים, עוטפים כל שן בצורת C ומזיזים מעלה־מטה. לא מקפיצים את החוט לתוך החניכיים.')+
  '</div>'+
  '<div class="card"><h2>🧠 חידון מיתוסים</h2><div id="quizBox"></div></div>';
  startDemos();
  renderQuiz(0);
}
let quizState={i:0,score:0,answered:false};
function renderQuiz(i){
  quizState={i:i||0,score:quizState.score||0,answered:false};
  const box=$('#quizBox');if(!box)return;
  if(quizState.i>=QUIZ.length){
    box.innerHTML='<p style="line-height:1.7">סיימת! ציון: <b>'+quizState.score+'/'+QUIZ.length+'</b> '+
    (quizState.score===QUIZ.length?'🏆 מושלם!':'💪 עוד קצת וזה מושלם.')+'</p>'+
    '<button class="btn small ghost" onclick="quizState.score=0;renderQuiz(0)">שחק שוב</button>';
    return;
  }
  const q=QUIZ[quizState.i];
  box.innerHTML='<p class="note">שאלה '+(quizState.i+1)+' מתוך '+QUIZ.length+'</p><h3 style="margin-top:0">'+esc(q.q)+'</h3>'+
  q.opts.map((o,j)=>'<button class="quiz-opt" id="qo'+j+'" onclick="answerQuiz('+j+')">'+esc(o)+'</button>').join('')+
  '<div id="quizWhy"></div>';
}
function answerQuiz(j){
  if(quizState.answered)return;quizState.answered=true;
  const q=QUIZ[quizState.i];const right=j===q.a;
  if(right){quizState.score++;buzz(80);}else buzz(200);
  q.opts.forEach((o,k)=>{const b=$('#qo'+k);if(b)b.classList.add(k===q.a?'right':(k===j?'wrong':''));});
  $('#quizWhy').innerHTML='<p style="line-height:1.65">'+(right?'✓ נכון! ':'✗ לא בדיוק. ')+esc(q.why)+'</p>'+
  '<button class="btn small gold" onclick="renderQuiz('+(quizState.i+1)+')">'+(quizState.i+1<QUIZ.length?'הבא':'לתוצאה')+'</button>';
}

/* ---------- rules ---------- */
function renderRules(){
  $('#scr-rules').innerHTML='<div class="card"><h2>✦ כללי הזהב לשיניים בריאות וחזקות</h2>'+
  RULES.map(r=>'<div class="rule"><div class="ric">'+r[0]+'</div><div><b>'+esc(r[1])+'</b><p>'+esc(r[2])+'</p></div></div>').join('')+'</div>'+
  '<div class="card"><h2>מקורות</h2>'+
  SOURCES.map(s=>'<p style="margin:8px 0"><a href="#" onclick="openExternal(\''+s.url+'\');return false">'+esc(s.title)+' ↗</a></p>').join('')+
  '<p class="note">המידע באפליקציה הוא הדרכה כללית לפי הנחיות משרד הבריאות, ה־ADA וה־NHS, ואינו תחליף לבדיקה או לייעוץ של רופא שיניים. בכאב, נפיחות או דימום מתמשך — פונים לרופא.</p></div>';
}

/* ---------- progress ---------- */
function badges(){
  const st=streak(),tot=totalBrushes(),fl=Object.keys(prof().floss).length;
  return [
   ['🌱','צחצוח ראשון',tot>=1],['🔥','רצף 3 ימים',st>=3],['⭐','רצף 7 ימים',st>=7],
   ['🏆','רצף 30 יום',st>=30],['🧵','חוט דנטלי 7 פעמים',fl>=7],['💎','100 צחצוחים',tot>=100]
  ];
}
function renderProgress(){
  const now=new Date(),y=now.getFullYear(),m=now.getMonth();
  const first=new Date(y,m,1),days=new Date(y,m+1,0).getDate();
  let cal='';
  for(let i=0;i<first.getDay();i++)cal+='<div></div>';
  for(let d=1;d<=days;d++){
    const k=todayKey(new Date(y,m,d));const l=prof().log[k]||{};
    const marks=(l.morning?'☀️':'')+(l.evening?'🌙':'')+(prof().floss[k]?'🧵':'');
    cal+='<div class="d'+(l.morning&&l.evening?' full':'')+(d===now.getDate()?' today':'')+'"><b>'+d+'</b>'+marks+'</div>';
  }
  const brushDays=S.brushDate?Math.floor((Date.now()-new Date(S.brushDate).getTime())/86400000):null;
  $('#scr-progress').innerHTML=
  '<div class="card"><h2>★ ההתקדמות של '+esc(prof().name)+'</h2>'+profileChips()+
  '<div class="kpi plain" style="margin-top:12px"><div class="box"><b>'+streak()+'</b><span>ימי רצף</span></div>'+
  '<div class="box"><b>'+totalBrushes()+'</b><span>צחצוחים</span></div>'+
  '<div class="box"><b>'+Object.keys(prof().floss).length+'</b><span>ימי חוט</span></div>'+
  '<div class="box"><b>'+(prof().points||0)+'</b><span>נקודות</span></div></div>'+
  '<h3>תגים</h3>'+badges().map(b=>'<span class="badge'+(b[2]?' earned':'')+'">'+b[0]+' '+esc(b[1])+(b[2]?' ✓':'')+'</span>').join('')+
  '<h3>'+now.toLocaleDateString('he-IL',{month:'2-digit',year:'numeric'})+'</h3><div class="cal">'+cal+'</div></div>'+
  '<div class="card"><h2>🔔 תזכורות</h2>'+
  '<div class="switch-row"><span class="grow">🕯️ מצב שבת — בלי תזכורות בשבת</span><button class="chip'+(S.shabbatMode!==false?' on':'')+'" onclick="toggleShabbatMode()">'+(S.shabbatMode!==false?'פעיל':'כבוי')+'</button></div>'+'<p class="note">כשמצב שבת פעיל, תזכורות בוקר/ערב ועדכונים לא יופיעו מיום שישי ב־16:00 ועד מוצאי שבת (לפי שעון המכשיר).</p>'+'<div class="switch-row"><span class="grow">תזכורת בוקר וערב</span><button class="chip'+(S.remindersOn?' on':'')+'" onclick="toggleReminders()">'+(S.remindersOn?'פועלות':'כבויות')+'</button></div>'+
  '<label class="f">שעת בוקר</label><input type="time" id="remM" value="'+esc(S.remindMorning)+'">'+
  '<label class="f">שעת ערב</label><input type="time" id="remE" value="'+esc(S.remindEvening)+'">'+
  '<button class="btn small" style="margin-top:12px" onclick="saveReminders()">שמור תזכורות</button>'+
  '<p class="note">התזכורות מקומיות במכשיר. אם הן לא מגיעות, בדוק שהתראות מופעלות לאפליקציה בהגדרות הטלפון.</p></div>'+
  '<div class="card"><h2>🪥 מברשת וביקורת</h2>'+
  '<label class="f">מתי התחלת להשתמש במברשת הנוכחית?</label><input type="date" id="brushDate" value="'+esc(S.brushDate)+'">'+
  (brushDays!=null?'<p class="note">עברו '+brushDays+' ימים. '+(brushDays>=90?'הגיע זמן להחליף מברשת! 🪥':'מחליפים בעוד כ־'+(90-brushDays)+' ימים, או כשהסיבים מתפצלים.')+'</p>':'')+
  '<label class="f">ביקור הבא אצל רופא/שיננית</label><input type="date" id="dentistDate" value="'+esc(S.dentistDate)+'">'+
  '<button class="btn small" style="margin-top:12px" onclick="saveCareDates()">שמור תאריכים</button></div>'+
  '<div class="card"><h2>אודות</h2><p class="note">חיוך גרסה '+APP_VERSION+' · כל הנתונים נשמרים במכשיר בלבד.<br>'+
  'ההנחיות לפי משרד הבריאות, ADA ו־NHS. אינו תחליף לרופא שיניים.</p>'+
  '<div class="row"><button class="btn small ghost" onclick="checkUpdate(true)">בדוק עדכון</button>'+'<button class="btn small" onclick="shareApk()">שתף את האפליקציה</button></div>'+
  '<p class="note" id="updateStatus"></p></div>';
}
function toggleShabbatMode(){S.shabbatMode=!(S.shabbatMode!==false);save();applyReminders();render();toast(S.shabbatMode?'מצב שבת פעיל — בלי תזכורות בשבת 🕯️':'מצב שבת כבוי');}
function toggleReminders(){S.remindersOn=!S.remindersOn;save();applyReminders();render();}
function saveReminders(){
  S.remindMorning=$('#remM').value||'07:30';S.remindEvening=$('#remE').value||'21:30';
  S.remindersOn=true;save();applyReminders();toast('התזכורות נשמרו 🔔');render();
}
function applyReminders(){
  try{
    if(!Bridge)return;
    if(Bridge.requestNotifyPermission)Bridge.requestNotifyPermission();
    if(S.remindersOn&&(Bridge.scheduleDailyReminderShabbat||Bridge.scheduleDailyReminder)){
      const m=S.remindMorning.split(':'),e=S.remindEvening.split(':');
      const skip=S.shabbatMode!==false;
      if(Bridge.scheduleDailyReminderShabbat){
        Bridge.scheduleDailyReminderShabbat('hiyuch-morning','חיוך רחב ☀️','זמן לצחצוח בוקר של 2 דקות',+m[0],+m[1],skip);
        Bridge.scheduleDailyReminderShabbat('hiyuch-evening','חיוך רחב 🌙','צחצוח לפני שינה — החשוב ביותר היום',+e[0],+e[1],skip);
      }else{
        Bridge.scheduleDailyReminder('hiyuch-morning','חיוך רחב ☀️','זמן לצחצוח בוקר של 2 דקות',+m[0],+m[1]);
        Bridge.scheduleDailyReminder('hiyuch-evening','חיוך רחב 🌙','צחצוח לפני שינה — החשוב ביותר היום',+e[0],+e[1]);
      }
    }else if(Bridge.cancelTimerNotification){
      Bridge.cancelTimerNotification('hiyuch-morning');
      Bridge.cancelTimerNotification('hiyuch-evening');
    }
  }catch(e){}
}
function saveCareDates(){
  S.brushDate=$('#brushDate').value;S.dentistDate=$('#dentistDate').value;save();
  if(S.dentistDate&&Bridge&&Bridge.scheduleTimerNotification){
    const when=new Date(S.dentistDate+'T09:00:00').getTime()-Date.now();
    if(when>0)Bridge.scheduleTimerNotification('hiyuch-dentist','מחר/היום ביקור אצל רופא שיניים 🦷',when);
  }
  toast('נשמר ✓');render();
}

/* ---------- auto-update (GitHub) ---------- */
let pendingUpdate=null,updateBusy=false,autoUpdateChecked=false;
function updateSnoozed(vc){try{const s=JSON.parse(localStorage.getItem('smile-upd-snooze')||'null');return !!(s&&s.vc===vc&&Date.now()-s.at<864e5)}catch(e){return false}}
window.__snoozeUpdate=function(){if(pendingUpdate)try{localStorage.setItem('smile-upd-snooze',JSON.stringify({vc:pendingUpdate.versionCode,at:Date.now()}))}catch(e){}};
async function sha256Hex(buf){
  const h=await crypto.subtle.digest('SHA-256',buf);
  return Array.from(new Uint8Array(h)).map(b=>b.toString(16).padStart(2,'0')).join('');
}
async function checkUpdate(manual){
  if(!manual&&shabbatQuiet())return; /* no update noise on Shabbat */
  if(!manual){if(autoUpdateChecked)return;autoUpdateChecked=true;}
  const st=$('#updateStatus');
  try{
    const r=await fetch(VERSION_URL+'?t='+Date.now(),{cache:'no-store'});
    if(!r.ok)throw new Error('HTTP '+r.status);
    const v=await r.json();
    if(v.versionCode>INSTALLED_VC){
      if(!manual&&updateSnoozed(v.versionCode))return;
      pendingUpdate=v;window.__updShowing=true;
      openModal('<div style="text-align:center"><div style="font-size:48px">🦷✨</div><h2>יש עדכון זמין</h2>'+
      '<p>גרסה '+esc(v.versionName||'')+' מוכנה להתקנה.</p>'+
      (v.changelog?'<p class="note">'+esc(v.changelog)+'</p>':'')+
      '<div class="row"><button class="btn gold grow" id="updNow" onclick="doUpdate()">עדכן עכשיו</button>'+
      '<button class="btn ghost grow" id="updLater" onclick="closeModal()">אחר כך</button></div>'+
      '<p class="note" id="updStatus"></p></div>');
    }else if(manual){if(st)st.textContent='הגרסה עדכנית ✓ ('+APP_VERSION+')';toast('הגרסה עדכנית ✓');}
  }catch(e){if(manual){if(st)st.textContent='בדיקת העדכון נכשלה — בדוק חיבור.';}}
}
/* --- מעדכן: אחוזים אמיתיים, timeout בלי התקדמות, ניסיון חוזר --- */
let updBusy=false;
const updYield=()=>new Promise(r=>setTimeout(r,0));
function updBarHTML(pct){const p=Math.max(0,Math.min(100,pct));return '<div style="height:8px;border-radius:99px;background:rgba(127,127,127,.28);overflow:hidden;margin:10px 0"><div style="height:100%;width:'+p+'%;background:linear-gradient(90deg,#ffb35c,#ff7a1a);transition:width .2s"></div></div>';}
async function updFetchPart(url,onProgress){
 let lastErr=null;
 for(let attempt=0;attempt<2;attempt++){
  const ctrl=(typeof AbortController!=='undefined')?new AbortController():null;
  let timedOut=false,timer=null;
  const arm=()=>{if(timer)clearTimeout(timer);timer=setTimeout(()=>{timedOut=true;if(ctrl)try{ctrl.abort();}catch(e){}},60000);};
  try{
   arm();
   const r=await fetch(url+(url.includes('?')?'&':'?')+'t='+Date.now(),{cache:'no-store',signal:ctrl?ctrl.signal:undefined});
   if(!r.ok)throw new Error('HTTP '+r.status);
   const total=+r.headers.get('content-length')||0;
   if(onProgress)onProgress(0,total,false);
   let text='';
   if(r.body&&r.body.getReader){
    const reader=r.body.getReader(),dec=new TextDecoder(),chunks=[];let got=0;
    for(;;){const res=await reader.read();if(res.done)break;arm();got+=res.value.length;chunks.push(dec.decode(res.value,{stream:true}));if(onProgress)onProgress(got,total,false);}
    chunks.push(dec.decode());text=chunks.join('');
   }else{text=await r.text();if(onProgress)onProgress(total||text.length,total||text.length,false);}
   if(timer)clearTimeout(timer);
   return {text:text.replace(/\s/g,''),size:total};
  }catch(e){
   if(timer)clearTimeout(timer);
   lastErr=timedOut?new Error('ההורדה נתקעה — אין התקדמות כבר דקה'):e;
   if(attempt===0){if(onProgress)onProgress(0,0,true);await updYield();}
  }
 }
 throw lastErr||new Error('ההורדה נכשלה');
}
async function updDownloadParts(parts,setProg,expectedTotal){
 const sizes=new Array(parts.length).fill(0),doneBytes=new Array(parts.length).fill(0),texts=[];let maxPct=0;
 const report=(i,suffix)=>{
  const known=sizes.filter(x=>x>0),assumed=known.length?Math.max.apply(null,known):0;
  const totalEst=expectedTotal>0?expectedTotal:sizes.reduce((s,x)=>s+(x||assumed),0);
  const gotEst=expectedTotal>0?doneBytes.reduce((s,x)=>s+x,0):doneBytes.reduce((s,x,j)=>s+Math.min(x,sizes[j]||assumed||x),0);
  let pct=totalEst>0?Math.round(100*gotEst/totalEst):Math.round(100*i/parts.length);
  pct=Math.max(maxPct,Math.max(0,Math.min(99,pct)));maxPct=pct;
  const partLabel=parts.length>1?' (חלק '+(i+1)+' מתוך '+parts.length+')':'';
  setProg(pct,'מוריד עדכון… '+pct+'%'+partLabel+(suffix||''));
 };
 for(let i=0;i<parts.length;i++){
  report(i,'');
  const part=await updFetchPart(parts[i],(got,total,retry)=>{
   if(retry){doneBytes[i]=0;report(i,' — מנסה שוב');return;}
   if(total)sizes[i]=total;doneBytes[i]=got;report(i,'');
  });
  if(!sizes[i])sizes[i]=part.text.length;
  doneBytes[i]=Math.max(doneBytes[i],sizes[i]);
  texts.push(part.text);report(i,'');await updYield();
 }
 setProg(100,'מוריד עדכון… 100%');
 return texts.join('');
}
async function updVerifyAndWrite(b64,shaHex,bridge,name,setProg,shaFn){
 const pad=b64.endsWith('==')?2:(b64.endsWith('=')?1:0);
 const bytes=new Uint8Array(Math.max(0,Math.floor(b64.length/4)*3-pad));
 let off=0;const CH=399992;
 for(let i=0;i<b64.length;i+=CH){
  const bin=atob(b64.slice(i,i+CH));
  for(let j=0;j<bin.length&&off<bytes.length;j++)bytes[off++]=bin.charCodeAt(j);
  const pct=Math.min(99,Math.round(100*Math.min(b64.length,i+CH)/b64.length));
  setProg(pct,'מאמת… '+pct+'%');await updYield();
 }
 if(shaHex){
  setProg(100,'מאמת… 100%');
  const hex=await shaFn(off===bytes.length?bytes:bytes.subarray(0,off));
  if(String(hex).toLowerCase()!==String(shaHex).toLowerCase())throw new Error('אימות הקובץ נכשל — ההורדה פגומה');
 }
 if(!bridge||!bridge.beginApk)throw new Error('התקנה מתוך האפליקציה אינה זמינה כאן');
 const bres=bridge.beginApk(name);if(bres&&bres!=='ok')throw new Error('לא ניתן לשמור את הקובץ במכשיר');
 for(let i=0;i<b64.length;i+=199996){
  const res=bridge.appendApkChunk(name,b64.slice(i,i+199996));
  if(res&&res!=='ok')throw new Error('שמירת הקובץ נכשלה');
  const pct=Math.round(100*Math.min(b64.length,i+199996)/b64.length);
  setProg(pct,'מכין התקנה… '+pct+'%');await updYield();
 }
}
function updExpectedTotal(v){return (v&&(+v.apkBase64Size||(v.apkSize?Math.ceil(v.apkSize/3)*4:0)||+v.size))||0;}
async function doUpdate(){
  const v=pendingUpdate;if(!v||updateBusy||updBusy)return;updateBusy=true;updBusy=true;
  const now=$('#updNow'),later=$('#updLater');
  if(now)now.disabled=true;if(later)later.disabled=true;
  const setProg=(pct,msg)=>{const st=$('#updStatus');if(st)st.innerHTML=esc(msg)+updBarHTML(pct);};
  try{
    const parts=(v.apkBase64Parts&&v.apkBase64Parts.length)?v.apkBase64Parts:(v.apkBase64Url?[v.apkBase64Url]:[]);
    if(!parts.length)throw new Error('אין קישור הורדה בעדכון');
    const b64=await updDownloadParts(parts,setProg,updExpectedTotal(v));
    await updVerifyAndWrite(b64,v.sha256,Bridge,'smile-update.apk',setProg,buf=>sha256Hex(buf));
    setProg(100,'פותח התקנה… 100%');
    const res=Bridge.installSavedApk('smile-update.apk');
    if(res&&res!=='ok')throw new Error('לא ניתן לפתוח את ההתקנה');
    window.__updShowing=false;closeModal();
  }catch(e){
    setProg(0,'העדכון נכשל: '+((e&&e.message)||e)+'. בדקו חיבור ונסו שוב.');
    if(now){now.disabled=false;now.textContent='נסה שוב';}
    if(later){later.disabled=false;later.textContent='סגור';}
  }finally{updateBusy=false;updBusy=false;}
}
window.__onAppResume=function(){}; // auto update check runs once per launch only

/* ---------- init ---------- */
applyTheme();
render();
try{if(S.remindersOn)applyReminders();}catch(e){}
setTimeout(()=>checkUpdate(false),1200);

function shareApk(){if(window.AndroidBridge&&AndroidBridge.shareApk)AndroidBridge.shareApk();else toast('השיתוף אינו זמין בגרסה זו');}
