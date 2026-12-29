
const APP_VERSION='1.4.0',APP_VERSION_CODE=11;
const INSTALLED_VC=(window.AndroidBridge&&AndroidBridge.versionCode&&AndroidBridge.versionCode())||APP_VERSION_CODE;
const VERSION_URL='https://raw.githubusercontent.com/hillelitzkovitz-source/Hillel-Apps/main/violin/version.json';
const Bridge=window.AndroidBridge||null;
const CHARACTER_MAP={
 noble:{id:'noble',label:'מינואט',badge:'👑 אצילות',shortTip:'קשת ארוכה, נושמת ושקטה — כתר על הראש',color:'#6b4e9b',bg:'#f3eefb',sticker:'כתר זהב'},
 playful:{id:'playful',label:'קאן-קאן',badge:'🎪 שובבות',shortTip:'קשת קלה וקופצנית, קצב יציב ומדויק',color:'#c95c2d',bg:'#fdf1ea',sticker:'כובע ליצן'},
 festive:{id:'festive',label:'ריקוד יהודי',badge:'✨ שמחה',shortTip:'הדגשת פעמה ומעברים חדים בין שקט לשמח',color:'#1f7a6e',bg:'#eaf6f4',sticker:'כוכב מרקד'}};
const DEFAULT_ASSIGNMENTS=[
 {id:'asg_minuet',title:'מינואט — משפט פתיחה',category:'piece',character:'noble',status:'active',targetMinutes:4,teacherNote:'קשת אחידה, סיום רך במשפט',stickerEarned:false,difficulty:'🌟'},
 {id:'asg_cancan',title:'קאן-קאן — קטע קופצני',category:'piece',character:'playful',status:'active',targetMinutes:4,teacherNote:'מפרק קליל, לא למהר בפזמון',stickerEarned:false,difficulty:'🌟🌟'},
 {id:'asg_jewish_dance',title:'ריקוד יהודי — מעבר לפזמון',category:'piece',character:'festive',status:'active',targetMinutes:4,teacherNote:'הדגשה ברורה של הפעמה ומעבר חד לשמחה',stickerEarned:false,difficulty:'🌟🌟'}];
let S=load();
function def(){return {profile:{name:'חנה',age:7,targetMinutes:12,weeklyGoal:5,teacherName:'',stageName:'נסיכת הצלילים'},assignments:JSON.parse(JSON.stringify(DEFAULT_ASSIGNMENTS)),sessions:[],maintenance:{stringsDate:'',bowHair:'',rosin:'',shoulderRest:'',teacherCheck:''},settings:{teacherPhone:'',grandmaPhone:'',reminderHour:17,reminderOn:true,parentPin:'',petOutfit:'🎀'},stars:0,rescueCards:1,lastPractice:'',streak:0,encouragementAudio:'',pieces:[],analyses:[],lesson:{step:0,done:{},posture:{}},review:{},micChecks:[]}}
function load(){try{const s=JSON.parse(localStorage.getItem('kinor'));if(s&&s.assignments){const m=Object.assign(def(),s);m.profile=Object.assign(def().profile,s.profile||{});if(!m.profile.name)m.profile.name='חנה';if(m.profile.stageName==='נסיכת המינואט')m.profile.stageName='נסיכת הצלילים';return m}}catch(e){}return def()}
function saveStateAuto(){try{localStorage.setItem('kinor',JSON.stringify(S))}catch(e){}}
const $=s=>document.querySelector(s);
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function toast(t){const el=$('#toast');el.textContent=t;el.classList.remove('hidden');setTimeout(()=>el.classList.add('hidden'),2600)}
function openModal(h){$('#modalCard').innerHTML=h;$('#modal').classList.remove('hidden')}
function closeModal(){$('#modal').classList.add('hidden');if(window.__updShowing){window.__updShowing=false;if(window.__snoozeUpdate)window.__snoozeUpdate();}}
$('#modal').addEventListener('click',e=>{if(e.target.id==='modal')closeModal()});
let cur='home',activeCharacterFilter='all';
function go(scr){cur=scr;document.querySelectorAll('.screen').forEach(e=>e.classList.toggle('active',e.id==='scr-'+scr));document.querySelectorAll('.tab').forEach(e=>e.classList.toggle('active',e.dataset.scr===scr));render();window.scrollTo(0,0)}
window.appBack=function(){if(!$('#modal').classList.contains('hidden')){closeModal();return true}if(cur!=='home'){go('home');return true}return false};
function today(){return new Date().toISOString().slice(0,10)}
function weekSessions(){const d=new Date();d.setDate(d.getDate()-6);return S.sessions.filter(x=>x.date>=d.toISOString().slice(0,10))}
function pet(mood){const eye=mood==='sleep'?'<path d="M58 62q7 6 14 0M92 62q7 6 14 0" stroke="#38251a" stroke-width="3" fill="none" stroke-linecap="round"/>':'<circle cx="65" cy="60" r="5" fill="#38251a"/><circle cx="99" cy="60" r="5" fill="#38251a"/>';
 return '<div class="pet-art" aria-label="חתולה מוזיקלית"><svg viewBox="0 0 164 124"><path d="M48 44L40 12l30 20M116 44l8-32-30 20" fill="#f2c14e" stroke="#b97a1e" stroke-width="3" stroke-linejoin="round"/><ellipse cx="82" cy="66" rx="46" ry="40" fill="#f7d774" stroke="#b97a1e" stroke-width="3"/>'+eye+'<path d="M76 76q6 5 12 0" stroke="#38251a" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M30 70h24M110 70h24M34 82l20-4M130 82l-20-4" stroke="#b97a1e" stroke-width="2.5" stroke-linecap="round"/><path d="M62 34l8-16 12 12 12-12 8 16z" fill="#d99a2b"/><ellipse cx="126" cy="96" rx="20" ry="15" fill="#a85a2a" transform="rotate(-24 126 96)"/><path d="M138 84l16-30" stroke="#5b3a24" stroke-width="5" stroke-linecap="round"/><path d="M104 112l52-58" stroke="#ffe9b0" stroke-width="4" stroke-linecap="round"/><text x="18" y="34" font-size="22" fill="#6b4e9b">♪</text><text x="132" y="30" font-size="17" fill="#d99a2b">♫</text></svg></div>'}
function journey(){const n=S.sessions.length;const stops=[['🌲','יער המיתרים',0],['🏰','ארמון המינואט',3],['🎪','קרקס הקאן-קאן',8],['🏡','כפר הריקוד היהודי',15]];
 return '<div class="card"><h2>מַפַּת הַמַּסָּע הַמּוּזִיקָלִית 🗺️</h2><div class="row" style="justify-content:space-between;text-align:center">'+stops.map(s=>'<div style="flex:1;opacity:'+(n>=s[2]?1:.45)+'"><div style="font-size:34px">'+s[0]+(n>=s[2]&&n<s[2]+5?'🐱':'')+'</div><div class="note">'+s[1]+'</div></div>').join('<div>➜</div>')+'</div></div>'}
function renderHome(){
 const ws=weekSessions(),mins=ws.reduce((a,x)=>a+(x.minutes||0),0);
 const active=S.assignments.find(a=>a.status==='active');
 $('#scr-home').innerHTML=
 '<div class="hero"><img class="hero-art" src="logo.png" alt=""><div class="hero-text"><h1>שָׁלוֹם'+(S.profile.name?', '+esc(S.profile.name):'')+'</h1><p>'+esc(S.profile.stageName||'נסיכת הצלילים')+'</p></div></div>'+
 pet('awake')+lessonCard()+reviewCard()+
 '<div class="card"><div class="row" style="justify-content:space-between"><b>השבוע</b><span class="stars">'+'⭐'.repeat(Math.min(5,ws.length))+'☆'.repeat(Math.max(0,5-ws.length))+'</span></div>'+
 '<p class="note">'+ws.length+' מתוך '+S.profile.weeklyGoal+' אימונים · '+mins+' דקות · רצף '+S.streak+' ימים · כרטיס הצלה: '+S.rescueCards+' 🛟</p>'+
 '<button class="btn gold big" onclick="startPractice()">▶ מַתְחִילִים לְנַגֵּן</button></div>'+
 '<div class="card"><h2>התווים שלי 🎼</h2><button class="btn gold big" onclick="go(\'notes\')">פתחי את התווים</button></div>'+
 (active?'<div class="card"><h2>המשימה שלי</h2>'+assignmentCard(active)+'</div>':'')+
 journey()+
 '<div class="card"><h2>תחזוקה 🎻</h2><button class="btn ghost" onclick="go(\'tools\')">לצ׳ק־ליסט</button></div>'+
 '<div class="card"><h2>לילה רגוע 🌙</h2><button class="btn ghost" onclick="bedtime()">ספרו לי</button></div>';
}
function assignmentCard(a){const c=CHARACTER_MAP[a.character]||CHARACTER_MAP.noble;
 return '<article class="assignment-card" dir="rtl"><div class="row" style="justify-content:space-between"><b style="font-size:18px">'+esc(a.title)+'</b><span class="char-badge" style="background:'+c.bg+';color:'+c.color+'">'+c.badge+'</span></div>'+
 '<p class="note">'+c.shortTip+'<br>🎯 יעד: '+a.targetMinutes+' דקות · קושי '+(a.difficulty||'🌟')+(a.teacherNote?'<br>📝 הערת מורה: '+esc(a.teacherNote):'')+'</p>'+
 '<div class="row"><button class="btn small grow" onclick="startPractice(\''+a.id+'\')">נגני את זה</button><button class="btn small gold" onclick="openNotesFor(\''+(a.noteLevel||'')+'\',\''+(a.noteScale||'')+'\')">🎼 תווים</button><button class="btn small ghost" onclick="archiveAssignment(\''+a.id+'\')">'+(a.status==='active'?'לארכיון':'החזירי')+'</button></div>'+
 '<button class="sticker-btn'+(a.stickerEarned?' earned':'')+'" onclick="toggleSticker(\''+a.id+'\')">'+(a.stickerEarned?'⭐ הושגה מדבקת '+c.sticker+'!':'סמן כהושלם וקבל מדבקת '+c.sticker)+'</button></article>'}
function renderAssignments(){
 const list=S.assignments.filter(a=>activeCharacterFilter==='all'||a.character===activeCharacterFilter);
 return '<section dir="rtl" aria-label="רפרטואר ודרכון אופיים"><h2>רפרטואר ודרכון אופיים 🎭</h2>'+
 '<div class="character-filters">'+[['all','הכול'],['noble','👑 מינואט'],['playful','🎪 קאן-קאן'],['festive','✨ ריקוד יהודי']].map(f=>'<button class="filter-chip'+(activeCharacterFilter===f[0]?' active':'')+'" onclick="setCharacterFilter(\''+f[0]+'\')">'+f[1]+'</button>').join('')+'</div>'+
 '<div class="assignments-list">'+(list.length?list.map(assignmentCard).join(''):'<p class="note">אין משימות באופי הזה עדיין.</p>')+'</div></section>';
}
function setCharacterFilter(f){activeCharacterFilter=f;render()}
function toggleSticker(id){const a=S.assignments.find(x=>x.id===id);if(!a)return;a.stickerEarned=!a.stickerEarned;if(a.stickerEarned){S.stars++;confetti();bell();toast('⭐ מדבקה הושגה!')}saveStateAuto();render()}
function archiveAssignment(id){const a=S.assignments.find(x=>x.id===id);if(a)a.status=a.status==='active'?'archived':'active';saveStateAuto();render()}
function confetti(){if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;const d=document.createElement('div');d.textContent='🎵 👑 ⭐ 🎻 ✨';d.style.cssText='position:fixed;top:30%;left:50%;transform:translateX(-50%);font-size:44px;z-index:40';document.body.appendChild(d);setTimeout(()=>d.remove(),1800)}
/* practice */
let practice=null,practiceTimer=null;
function startPractice(id){go('practice');const a=S.assignments.find(x=>x.id===id)||S.assignments.find(x=>x.status==='active');
 practice={assignmentId:a?a.id:'',started:Date.now(),seconds:0,station:0,running:true};
 clearInterval(practiceTimer);practiceTimer=setInterval(()=>{if(practice&&practice.running){practice.seconds++;const el=$('#practiceClock');if(el)el.textContent=fmt(practice.seconds)}},1000);renderPractice()}
function fmt(s){return Math.floor(s/60)+':'+String(s%60).padStart(2,'0')}
function renderPractice(){
 if(!practice){$('#scr-practice').innerHTML=pieceSearchCard()+'<div class="card"><h2>אימון מיקרו</h2><p class="note">12 דקות · 3 תחנות</p><button class="btn gold big" onclick="startPractice()">▶ מתחילים</button></div>'+renderAssignments();return}
 const stations=[['🌡️','חימום ומיתרים','מיתרים פתוחים לאט, קשת ארוכה'],['🎯','טכניקה','חלק קטן, לאט, עם מטרונום'],['👑','היצירה','המינואט כמו בארמון, כתר על הראש']];
 const st=stations[practice.station];
 $('#scr-practice').innerHTML='<div class="card" style="text-align:center">'+pet('dance')+'<div class="big-emoji">'+st[0]+'</div><h2>'+st[1]+'</h2><p class="note">'+st[2]+'</p><div style="font-size:52px;font-weight:900" id="practiceClock">'+fmt(practice.seconds)+'</div>'+
 '<div class="row"><button class="btn ghost grow" onclick="practice.running=!practice.running;renderPractice()">'+(practice.running?'⏸ הפסקה':'▶ המשך')+'</button>'+
 (practice.station<2?'<button class="btn gold grow" onclick="practice.station++;renderPractice()">לתחנה הבאה ➜</button>':'<button class="btn gold grow" onclick="finishPractice()">סיימתי ✨</button>')+'</div></div>'+
 '<div class="card"><h2>נגני איתי 🎹</h2><p class="note">מטרונום 3/4 וליווי רך למינואט, ספירת כניסה 1־2־3.</p><div class="row"><button class="btn grow" onclick="playAlong(60)">לאט</button><button class="btn grow" onclick="playAlong(84)">רגיל</button><button class="btn ghost grow" onclick="stopMetro()">עצור</button></div><div class="metro-dot" id="metroDot">♪</div></div>'+
 renderAssignments();
}
function finishPractice(){clearInterval(practiceTimer);const mins=Math.max(1,Math.round(practice.seconds/60));
 openModal('<h2>אֵיךְ הָיָה? 🌈</h2><div class="row" style="font-size:40px;justify-content:space-around">'+['😍','😊','😐','😴'].map(m=>'<button class="btn ghost" onclick="saveSession(\''+m+'\','+mins+')">'+m+'</button>').join('')+'</div><p class="note">כל מצב רוח בסדר. העיקר שניגנת.</p>')}
function saveSession(mood,mins){const t=today();if(S.lastPractice!==t){const y=new Date();y.setDate(y.getDate()-1);S.streak=(S.lastPractice===y.toISOString().slice(0,10))?S.streak+1:1;S.lastPractice=t}
 S.sessions.push({date:t,minutes:mins,mood,stars:1,assignmentId:practice?practice.assignmentId:''});S.stars++;practice=null;saveStateAuto();closeModal();confetti();bell();toast('כוכב נוסף! החתולה הולכת לישון');go('home')}
/* audio */
let AC=null;function ac(){if(!AC)AC=new (window.AudioContext||window.webkitAudioContext)();return AC}
function tone(freq,dur,type,vol,when){const c=ac(),o=c.createOscillator(),g=c.createGain();o.type=type||'sine';o.frequency.value=freq;g.gain.setValueAtTime(vol||.15,c.currentTime+(when||0));g.gain.exponentialRampToValueAtTime(.001,c.currentTime+(when||0)+(dur||1));o.connect(g).connect(c.destination);o.start(c.currentTime+(when||0));o.stop(c.currentTime+(when||0)+(dur||1)+.05)}
function bell(){tone(1318,.8,'sine',.12);tone(1760,.8,'sine',.08,.15)}
let metroInt=null,beat=0;
function playAlong(bpm){stopMetro();beat=0;const notes=[392,494,587,494,440,494,392,0,330,392,440,392];
 const tick=()=>{beat++;const b=((beat-1)%3)+1;const d=$('#metroDot');if(d){d.textContent=b;d.classList.add('beat');setTimeout(()=>d.classList.remove('beat'),140)}
  tone(b===1?1568:1046,.12,'sine',.12);if(beat<=3&&Bridge&&Bridge.speak)Bridge.speak(String(b));
  if(beat>3){const n=notes[(beat-4)%notes.length];if(n)tone(n,60/bpm*.9,'triangle',.10);if(b===1)tone(196,60/bpm*2.6,'sine',.08)}};
 tick();metroInt=setInterval(tick,60000/bpm)}
function stopMetro(){if(metroInt)clearInterval(metroInt);metroInt=null}
/* stage */
function performances(){try{return JSON.parse(Bridge.listPerformances())}catch(e){return[]}}
function renderStage(){
 const ps=Bridge?performances():[];
 $('#scr-stage').innerHTML='<div class="hero"><h1>קוֹנְצֶרְט 🎥</h1></div>'+
 analysisCard()+'<div class="card"><button class="btn gold big" onclick="recordVideo()">🎥 צַלְּמוּ אוֹתִי מְנַגֶּנֶת</button>'+
 '<div class="row" style="margin-top:10px"><button class="btn grow" id="audioBtn" onclick="toggleAudio()">🎙️ הקלטת שמע</button><button class="btn ghost grow" onclick="posture()">🧍 בדיקת יציבה</button></div>'+
 '<p class="note">הכל על המכשיר. שליחה רק בלחיצה שלך.</p></div>'+
 '<div class="card"><h2>ההופעות שלי 🏆</h2>'+(ps.length?ps.map(p=>'<div class="perf"><div style="font-size:30px">'+(p.type==='video'?'🎥':'🎙️')+'</div><div class="grow"><b>'+(()=>{const d=new Date(p.time);return d.getDate()+'.'+(d.getMonth()+1)+'.'+d.getFullYear()})()+'</b><div class="note">'+(p.type==='video'?'הופעה':'הקלטה')+' · כרטיס הופעה ⭐</div></div>'+
 '<button class="btn small ghost" onclick="Bridge.playPerformance(\''+p.name+'\')">▶</button>'+
 '<button class="btn small" onclick="sharePerf(\''+p.name+'\',\'teacher\')">למורה</button>'+
 '<button class="btn small gold" onclick="sharePerf(\''+p.name+'\',\'grandma\')">💗 לסבתא</button>'+
 '<button class="btn small ghost" onclick="if(confirm(\'למחוק?\')){Bridge.deletePerformance(\''+p.name+'\');render()}">🗑</button></div>').join(''):'<p class="note">עוד אין הופעות. הראשונה מחכה לך ✨</p>')+'</div>'+
 '<div class="card"><h2>השוואה 🌱</h2><p class="note">נגני הופעה היום והקשיבי להופעה ישנה. שומעת כמה גדלת?</p></div>';
}
function recordVideo(){if(Bridge&&Bridge.recordVideoNative)Bridge.recordVideoNative();else toast('מצלמה זמינה באפליקציה')}
window.onNativeVideo=function(name){toast('🎥 הופעה נשמרה!');confetti();render();openModal('<h2>הופעה מוכנה 🎉</h2><p class="note">לשלוח עכשיו?</p><div class="row"><button class="btn grow" onclick="sharePerf(\''+name+'\',\'teacher\')">למורה</button><button class="btn gold grow" onclick="sharePerf(\''+name+'\',\'grandma\')">💗 לסבתא</button><button class="btn ghost grow" onclick="closeModal()">אחר כך</button></div>')};
window.onNativeVideoError=function(){toast('הצילום בוטל, לא נורא 🌸')};
let recording=false;
function toggleAudio(){if(!Bridge)return;if(!recording){const r=Bridge.startAudioRecording();if(r==='permission'){toast('אשרי מיקרופון ולחצי שוב');return}recording=true;$('#audioBtn').textContent='⏹ עצרי הקלטה'}
 else{recording=false;const n=Bridge.stopAudioRecording();toast('🎙️ הקלטה נשמרה');render()}}
function sharePerf(name,who){const phone=who==='teacher'?S.settings.teacherPhone:S.settings.grandmaPhone;
 const msg=who==='teacher'?'שלום'+(S.profile.teacherName?' '+S.profile.teacherName:'')+', הנה ההופעה שלי 🎻👑':'סבתא, הכנתי לך הופעה עם לבבות 💗🎻';
 if(Bridge&&Bridge.sharePerformance(name,phone||'',msg))closeModal();else toast('השליחה נכשלה, נסי שוב')}
function posture(){openModal('<h2>יציבה כמו כתר 👑</h2><div class="bow-demo">🎻</div><p class="note">כינור על הכתף, סנטר רך, קשת ישרה, גב גבוה כמו מלכה במינואט. צלמי תמונה ובדקי בעצמך, בלי זיהוי פנים ובלי העלאה.</p><button class="btn gold big" onclick="closeModal();recordVideo()">צלמי הופעה</button>')}
/* tools */
function renderTools(){
 $('#scr-tools').innerHTML=
 '<div class="card"><h2>כוונון מיתרים 🎵</h2><p class="note">לחצי על מיתר, הקשיבי, וכווני לאט.</p><div class="row">'+[['סול',196],['רה',293.66],['לה',440],['מי',659.25]].map(s=>'<button class="btn ghost string-btn" onclick="tone('+s[1]+',2.5,\'triangle\',.18)">'+s[0]+'</button>').join('')+'</div></div>'+
 '<div class="card"><h2>מטרונום 3/4 🕰️</h2><div class="metro-dot" id="metroDot">♪</div><label>קצב: <span id="bpmVal">72</span></label><input type="range" min="40" max="140" value="72" oninput="document.getElementById(\'bpmVal\').textContent=this.value" id="bpm">'+
 '<div class="row"><button class="btn grow" onclick="playAlong(+document.getElementById(\'bpm\').value)">▶ התחילי</button><button class="btn ghost grow" onclick="stopMetro()">⏹ עצרי</button></div></div>'+
 '<div class="card"><h2>תרגילי קשת 🪄</h2><div class="bow-demo">🎻〰️</div><p class="note">קשת ארוכה כמו נהר, חלוקת קשת לשניים, מעבר מיתר עם מרפק שקט. נשימה ויציבה כמו כתר.</p></div>'+
 '<div class="card"><h2>משחקי אוזן וקצב 🎲</h2><div class="row wrap"><button class="btn ghost" onclick="earGame()">שמעי ומצאי מיתר</button><button class="btn ghost" onclick="clapGame()">מחאי 3/4</button><button class="btn ghost" onclick="highLow()">גבוה או נמוך?</button></div><p class="note" id="gameMsg">בלי ניקוד מעניש, רק כיף.</p></div>'+
 '<div class="card"><h2>צ׳ק־ליסט כיוון ותחזוקה 🧰</h2>'+[['stringsDate','מיתרים נבדקו'],['bowHair','מתיחת קשת'],['rosin','רוזין'],['shoulderRest','כרית כתף'],['teacherCheck','בדיקת מורה']].map(m=>'<label class="row"><input type="checkbox" style="width:auto" '+(S.maintenance[m[0]]?'checked':'')+' onchange="S.maintenance[\''+m[0]+'\']=this.checked?today():\'\';saveStateAuto()"> '+m[1]+'</label>').join('')+'</div>'+
 fingerMapCard()+
 '<div class="card"><h2>אחיזה, יציבה ובדיקת צליל 🧍🎙️</h2><div class="row wrap">'+'<button class="btn ghost grow" onclick="openPosture()">רשימת יציבה ואחיזה</button>'+'<button class="btn ghost grow" onclick="openMicCheck()">בדיקת צליל במיקרופון</button></div></div>'+
 '<div class="card"><h2>הדבקת משימה מהמורה 📋</h2><textarea id="teacherPaste" rows="3" placeholder="הדביקי כאן הודעה מהמורה"></textarea><button class="btn" onclick="pasteAssignment()">הפכי למשימה</button></div>';
}
let earAnswer=0;
function earGame(){const strings=[['סול',196],['רה',293.66],['לה',440],['מי',659.25]];earAnswer=Math.floor(Math.random()*4);tone(strings[earAnswer][1],2,'triangle',.18);
 $('#gameMsg').innerHTML='איזה מיתר שמעת? '+strings.map((s,i)=>'<button class="btn small ghost" onclick="earGuess('+i+')">'+s[0]+'</button>').join(' ')}
function earGuess(i){$('#gameMsg').textContent=i===earAnswer?'🎉 נכון! אוזן של מוזיקאית':'🌸 קרוב! נסי שוב';if(i===earAnswer)bell()}
function clapGame(){$('#gameMsg').textContent='מחאי עם המטרונום: 1 חזק, 2־3 רך';playAlong(72)}
function highLow(){const a=440,b=Math.random()>.5?659.25:293.66;tone(a,1,'triangle',.15);tone(b,1,'triangle',.15,1.1);
 $('#gameMsg').innerHTML='הצליל השני גבוה או נמוך? <button class="btn small ghost" onclick="hlGuess('+(b>a)+',true)">גבוה</button> <button class="btn small ghost" onclick="hlGuess('+(b>a)+',false)">נמוך</button>'}
function hlGuess(isHigh,guess){$('#gameMsg').textContent=isHigh===guess?'🎉 נכון!':'🌸 נסי עוד פעם';if(isHigh===guess)bell()}
function pasteAssignment(){const t=$('#teacherPaste').value.trim();if(!t)return;S.assignments.unshift({id:'asg_'+Date.now(),title:t.slice(0,60),category:'piece',character:'noble',status:'active',targetMinutes:4,teacherNote:'מהמורה בוואטסאפ',stickerEarned:false,difficulty:'🌟'});saveStateAuto();toast('משימה נוספה 🎻');go('practice')}
function bedtime(){openModal('<h2>🌙 סיפור המינואט</h2><p class="note" style="font-size:17px;line-height:1.8">בארמון קטן על גבעה, נסיכה בת שבע הרימה כינור. הקשת רקדה לאט, אחת־שתיים־שלוש, והכתר על ראשה לא נפל, כי היא נשמה עמוק וניגנה מהלב. הכוכבים מחאו כפיים בשקט, והחתולה המוזיקלית נרדמה. לילה טוב 👑</p><button class="btn gold big" onclick="closeModal()">לילה טוב 💤</button>')}
/* parents */
function openParents(){
 if(S.settings.parentPin){const p=prompt('קוד הורים');if(p!==S.settings.parentPin){toast('קוד שגוי');return}}
 openModal('<h2>מסך הורים ⚙️</h2>'+
 '<label>שם הילדה</label><input id="pName" value="'+esc(S.profile.name)+'">'+
 '<label>שם במה</label><input id="pStage" value="'+esc(S.profile.stageName)+'">'+
 '<label>שם המורה</label><input id="pTeacher" value="'+esc(S.profile.teacherName)+'">'+
 '<label>טלפון מורה לוואטסאפ</label><input id="pTeacherPhone" dir="ltr" value="'+esc(S.settings.teacherPhone)+'">'+
 '<label>טלפון סבתא לוואטסאפ</label><input id="pGrandmaPhone" dir="ltr" value="'+esc(S.settings.grandmaPhone)+'">'+
 '<label>יעד דקות לאימון</label><input id="pTarget" type="number" value="'+S.profile.targetMinutes+'">'+
 '<label>אביזר לחתולה</label><select id="pOutfit">'+['🎀','👑','🎩','🌸','⭐'].map(o=>'<option '+(S.settings.petOutfit===o?'selected':'')+'>'+o+'</option>').join('')+'</select>'+
 '<label>קוד הורים (ריק = בלי)</label><input id="pPin" dir="ltr" value="'+esc(S.settings.parentPin)+'">'+
 '<button class="btn gold big" onclick="saveParents()">שמירה</button>'+
 '<div class="card"><h2>משימה חדשה</h2><input id="newTitle" placeholder="כותרת"><select id="newChar"><option value="noble">👑 מינואט</option><option value="playful">🎪 קאן-קאן</option><option value="festive">✨ ריקוד יהודי</option></select><input id="newNote" placeholder="הערת מורה"><label>רמת תווים למשימה</label><select id="newLevel"><option value="beginner">מתחילה</option><option value="intermediate">מתקדמת</option><option value="challenging">מאתגרת</option></select><label>סולם למשימה</label><select id="newScale"><option value="G">סול מז׳ור</option><option value="D">רה מז׳ור</option><option value="A">לה מז׳ור</option><option value="C">דו מז׳ור</option></select><button class="btn" onclick="addAssignment()">הוספה</button></div>'+
 '<div class="card"><h2>עדכוני אפליקציה</h2><button class="btn gold big" onclick="checkUpdate(true)">בדוק עדכון עכשיו</button><button class="btn ghost big" style="margin-top:8px" onclick="shareApkFile()">שתף APK</button><p class="note" id="updateStatus">'+esc(updateStatusText())+'</p></div>'+'<div class="row wrap"><button class="btn gold" onclick="openReport()">📋 דוח למורה/הורים</button><button class="btn ghost" onclick="weeklySummary()">סיכום למורה</button><button class="btn ghost" onclick="exportBackup()">ייצוא גיבוי</button><button class="btn ghost" onclick="importBackup()">ייבוא</button></div><p class="note">הכל על המכשיר, בלי חשבונות ובלי פרסומות.</p>');
}
function saveParents(){S.profile.name=$('#pName').value;S.profile.stageName=$('#pStage').value;S.profile.teacherName=$('#pTeacher').value;S.settings.teacherPhone=$('#pTeacherPhone').value;S.settings.grandmaPhone=$('#pGrandmaPhone').value;S.profile.targetMinutes=+$('#pTarget').value||12;S.settings.petOutfit=$('#pOutfit').value;S.settings.parentPin=$('#pPin').value;saveStateAuto();scheduleReminder();closeModal();render();toast('נשמר ✓')}
function addAssignment(){const t=$('#newTitle').value.trim();if(!t)return;S.assignments.unshift({id:'asg_'+Date.now(),title:t,category:'piece',character:$('#newChar').value,status:'active',targetMinutes:4,teacherNote:$('#newNote').value,noteLevel:$('#newLevel').value,noteScale:$('#newScale').value,stickerEarned:false,difficulty:'🌟'});saveStateAuto();closeModal();go('practice')}
function weeklySummary(){const ws=weekSessions();const txt='שלום'+(S.profile.teacherName?' '+S.profile.teacherName:'')+', סיכום שבועי 🎻\nאימונים: '+ws.length+' · דקות: '+ws.reduce((a,x)=>a+(x.minutes||0),0)+'\nמדבקות: '+S.assignments.filter(a=>a.stickerEarned).length+' · רצף: '+S.streak+' ימים';
 if(Bridge&&Bridge.openExternal)Bridge.openExternal('https://wa.me/'+(S.settings.teacherPhone||'').replace(/[^0-9]/g,'')+'?text='+encodeURIComponent(txt));else toast(txt)}
function exportBackup(){const data=JSON.stringify(S);if(Bridge&&Bridge.saveTextFile)Bridge.saveTextFile('kinor-backup.json',data);toast('גיבוי נשמר בתיקיית הורדות')}
function importBackup(){const t=prompt('הדביקו JSON של גיבוי');if(!t)return;try{S=Object.assign(def(),JSON.parse(t));saveStateAuto();closeModal();render();toast('יובא ✓')}catch(e){toast('קובץ לא תקין')}}
function scheduleReminder(){if(!Bridge||!Bridge.scheduleDailyReminder)return;const d=new Date();if(d.getDay()===6)return;Bridge.scheduleDailyReminder('kinor','מיתרי חנה','חנה, זמן לנגן מנגינה קטנה? 👑',S.settings.reminderHour||17,0)}
function render(){if(cur==='home')renderHome();else if(cur==='notes')renderNotes();else if(cur==='practice')renderPractice();else if(cur==='stage')renderStage();else renderTools()}
/* pieces: search legal sheet music + library */
const HE2EN={'מינואט':'Minuet','באך':'Bach','בטהובן':'Beethoven','מוצרט':'Mozart','ויוולדי':'Vivaldi','הנדל':'Handel','שיר':'song','עם':'folk','ריקוד':'dance','יהודי':'Jewish','קאן':'can','סול':'G major','רה':'D major','לה':'A major','מי':'E major','דו':'C major','פא':'F major','כינור':'violin','סוזוקי':'Suzuki','פרח':'flower','יונתן':'Yonatan','קטן':'small'};
function translateQuery(q){return q.split(/\s+/).map(w=>HE2EN[w]||w).join(' ').trim()}
let fetchSeq=0;const fetchCbs={};
window.__fetchCb=function(id,ok,text){const cb=fetchCbs[id];delete fetchCbs[id];if(cb)cb(ok,text)};
function fetchText(url){return new Promise(res=>{
 if(Bridge&&Bridge.fetchText){const id='f'+(++fetchSeq);fetchCbs[id]=(ok,t)=>res(ok?t:null);Bridge.fetchText(url,id);
  setTimeout(()=>{if(fetchCbs[id]){delete fetchCbs[id];res(null)}},25000);}
 else fetch(url).then(r=>r.ok?r.text():null).then(res).catch(()=>res(null));})}
let pieceResults=[];
function pieceSearchCard(){
 if(!S.pieces)S.pieces=[];
 return '<div class="card"><h2>מַנְגִּינָה חֲדָשָׁה 🎼</h2><p class="note">הורה רושם שם מנגינה, מלחין או ספר. נחפש תווים חוקיים ב־IMSLP וב־Mutopia ונוסיף לספרייה.</p>'+
 '<input id="pieceQuery" placeholder="למשל: מינואט באך / Minuet Bach">'+
 '<div class="row"><button class="btn gold grow" onclick="searchPieces()">חפשו לי תווים</button></div>'+
 '<p class="note" id="pieceStatus"></p><div id="pieceResults">'+pieceResults.map((r,i)=>pieceResultHtml(r,i)).join('')+'</div></div>'+
 '<div class="card"><h2>הספרייה שלי 📚</h2>'+(S.pieces.length?S.pieces.map(pieceHtml).join(''):'<p class="note">עוד אין מנגינות. חפשו למעלה או הוסיפו תמונת תווים מהמורה.</p>')+'</div>';
}
function pieceResultHtml(r,i){
 return '<div class="piece"><div class="row" style="justify-content:space-between"><b>'+esc(r.title)+'</b><span class="src">'+esc(r.source)+'</span></div>'+
 '<p class="note">'+esc(r.license)+'</p>'+
 (r.preview?'<img class="sheet" src="'+esc(r.preview)+'" alt="תווים">':'')+
 '<div class="row wrap"><button class="btn small gold" onclick="addPiece('+i+')">הוסיפו לספרייה</button>'+
 (r.pdf?'<button class="btn small ghost" onclick="openLink(\''+esc(r.pdf)+'\')">תווים PDF</button>':'')+
 '<button class="btn small ghost" onclick="openLink(\''+esc(r.url)+'\')">עמוד המקור</button></div></div>';
}
function pieceHtml(p){
 const c=CHARACTER_MAP[p.character]||CHARACTER_MAP.noble;
 return '<div class="piece"><div class="row" style="justify-content:space-between"><b>'+esc(p.title)+'</b><span class="char-badge" style="background:'+c.bg+';color:'+c.color+'">'+c.badge+'</span></div>'+
 '<p class="note"><span class="src">'+esc(p.source||'מההורה')+'</span> '+esc(p.license||'')+'<br>מטרונום מומלץ: '+p.bpm+' · חלקים: '+esc((p.parts||[]).join(' · '))+(p.teacherNote?'<br>הערת מורה: '+esc(p.teacherNote):'')+'</p>'+
 (p.preview?'<img class="sheet" src="'+esc(p.preview)+'" alt="תווים">':'')+
 (p.sheetImage?'<img class="sheet" src="'+p.sheetImage+'" alt="דף תווים">':'')+
 '<div class="row wrap"><button class="btn small" onclick="playAlong('+(p.bpm||72)+')">מטרונום</button>'+
 (p.pdf?'<button class="btn small ghost" onclick="openLink(\''+esc(p.pdf)+'\')">PDF</button>':'')+
 (p.url?'<button class="btn small ghost" onclick="openLink(\''+esc(p.url)+'\')">מקור</button>':'')+
 '<label class="btn small ghost" style="cursor:pointer">צרפו תמונת תווים<input type="file" accept="image/*,.pdf" style="display:none" onchange="attachSheet(this,\''+p.id+'\')"></label>'+
 '<button class="btn small ghost" onclick="editExpected(\''+p.id+'\')">תווי יעד</button></div></div>';
}
function openLink(u){if(Bridge&&Bridge.openExternal)Bridge.openExternal(u);else window.open(u,'_blank')}
async function searchPieces(){
 const q0=($('#pieceQuery')||{}).value||''; if(!q0.trim()){toast('רשמו שם מנגינה');return}
 const st=$('#pieceStatus'); if(st)st.textContent='מחפשים בארמון התווים…';
 const q=translateQuery(q0.trim()); pieceResults=[];
 const variants=[q]; if(/minuet/i.test(q)&&!/major/i.test(q))variants.push(q.replace(/minuet/i,'Minuet in G major'));
 for(const v of variants){
  const t=await fetchText('https://imslp.org/api.php?action=opensearch&search='+encodeURIComponent(v)+'&limit=6&format=json');
  if(t){try{const j=JSON.parse(t);(j[1]||[]).forEach(title=>{
   if(!pieceResults.some(r=>r.title===title))pieceResults.push({title,source:'IMSLP',
    license:'נחלת הכלל ברוב המדינות, בדקו רישיון בעמוד היצירה',
    url:'https://imslp.org/wiki/'+encodeURIComponent(title.replace(/ /g,'_'))});});}catch(e){}}
  if(pieceResults.length>=6)break;
 }
 const mt=await fetchText('https://www.mutopiaproject.org/cgibin/make-table.cgi?searchingfor='+encodeURIComponent(q.replace(/\s+/g,'+')));
 if(mt){
  const doc=new DOMParser().parseFromString(mt,'text/html');
  const links=[...doc.querySelectorAll('a[href*="piece-info"]')].slice(0,6);
  links.forEach(a=>{
   const row=a.closest('tr')||a.parentElement;
   const pdf=row?row.querySelector('a[href$="-a4.pdf"]'):null;
   const prev=row?row.querySelector('a[href$="-preview.png"]'):null;
   const title=(a.textContent||'').trim()||q;
   if(!pieceResults.some(r=>r.title===title))pieceResults.push({title,source:'Mutopia',
    license:'תווים פתוחים, רישיון בעמוד היצירה',
    url:'https://www.mutopiaproject.org/cgibin/'+a.getAttribute('href'),
    pdf:pdf?pdf.href:'',preview:prev?prev.href:''});
  });
 }
 if(st)st.textContent=pieceResults.length?('מצאנו '+pieceResults.length+' אפשרויות. בחרו והוסיפו לספרייה.'):'לא מצאנו תווים פתוחים לשם הזה. נסו שם באנגלית, או צרפו תמונת תווים מהמורה.';
 const box=$('#pieceResults'); if(box)box.innerHTML=pieceResults.map((r,i)=>pieceResultHtml(r,i)).join('');
}
function guessCharacter(title){return /can|קאן|circus|קרקס/i.test(title)?'playful':/jewish|יהודי|hora|הורה/i.test(title)?'festive':'noble'}
function addPiece(i){
 const r=pieceResults[i]; if(!r)return; if(!S.pieces)S.pieces=[];
 const character=guessCharacter(r.title);
 const piece={id:'piece_'+Date.now(),title:r.title,source:r.source,license:r.license,url:r.url,pdf:r.pdf||'',preview:r.preview||'',
  character,bpm:character==='playful'?112:character==='festive'?96:72,parts:['משפט פתיחה','אמצע','סיום'],teacherNote:'',expectedNotes:[]};
 S.pieces.unshift(piece);
 S.assignments.unshift({id:'asg_'+Date.now(),title:r.title,category:'piece',character,status:'active',targetMinutes:4,
  teacherNote:'מהספרייה, תווים מ־'+r.source,stickerEarned:false,difficulty:'🌟',pieceId:piece.id});
 saveStateAuto(); confetti(); toast('נוספה לספרייה ולמשימות'); render();
}
function attachSheet(input,id){
 const f=input.files&&input.files[0]; if(!f)return;
 if(f.size>2500000){toast('הקובץ גדול מדי, נסו תמונה קטנה יותר');return}
 const rd=new FileReader();
 rd.onload=()=>{const p=(S.pieces||[]).find(x=>x.id===id);if(!p)return;
  if(f.type.startsWith('image/'))p.sheetImage=rd.result; else p.sheetName=f.name;
  try{saveStateAuto();toast('דף התווים צורף');render()}catch(e){toast('אין מקום במכשיר לתמונה הזו')}};
 rd.readAsDataURL(f);
}
const NOTE_HE={'דו':0,'רה':2,'מי':4,'פה':5,'סול':7,'לה':9,'סי':11,'C':0,'D':2,'E':4,'F':5,'G':7,'A':9,'B':11};
function parseNotes(text){
 return String(text||'').split(/[\s,]+/).filter(Boolean).map(tok=>{
  const m=tok.match(/^([A-G])(#|b)?(\d)?$/i);
  if(m)return 12*(+(m[3]||4)+1)+NOTE_HE[m[1].toUpperCase()]+(m[2]==='#'?1:m[2]==='b'?-1:0);
  const h=Object.keys(NOTE_HE).find(k=>tok.startsWith(k));
  return h?60+NOTE_HE[h]:null;
 }).filter(x=>x!=null);
}
function editExpected(id){
 const p=(S.pieces||[]).find(x=>x.id===id); if(!p)return;
 const t=prompt('תווי יעד לפי סדר, למשל: סול לה סי או G A B', (p.expectedNotes||[]).join(' '));
 if(t==null)return; p.expectedNotes=parseNotes(t); saveStateAuto(); toast('תווי יעד נשמרו: '+p.expectedNotes.length);
}
/* gentle recording analysis */
let analysisRecording=false,lastAnalysis=null;
function analysisCard(){
 if(!S.analyses)S.analyses=[];
 const pieces=S.pieces||[];
 return '<div class="card"><h2>מַקְשִׁיבָה לָךְ 🎧</h2>'+
 '<p class="note">הקליטי קטע קצר, והחתולה תקשיב בעדינות: מה היה יפה ודבר אחד קטן לשפר. זו הערכת מחשב, לא מורה.</p>'+
 '<label>איזו מנגינה?</label><select id="analysisPiece"><option value="">בלי מנגינת יעד</option>'+
 pieces.map(p=>'<option value="'+p.id+'">'+esc(p.title)+'</option>').join('')+'</select>'+
 '<button class="btn gold big" id="analysisBtn" onclick="toggleAnalysis()">'+(analysisRecording?'⏹ עצרי והקשיבו לי':'🎙️ הקליטי לניתוח')+'</button>'+
 '<div id="analysisOut">'+(lastAnalysis?analysisHtml(lastAnalysis):'')+'</div></div>';
}
function toggleAnalysis(){
 if(!Bridge||!Bridge.startAnalysisRecording){toast('הניתוח זמין באפליקציה');return}
 if(!analysisRecording){
  const r=Bridge.startAnalysisRecording();
  if(r==='permission'){toast('אשרו מיקרופון ולחצו שוב');return}
  if(r!=='ok'){toast('המיקרופון לא נפתח, נסו שוב');return}
  analysisRecording=true; const b=$('#analysisBtn'); if(b)b.textContent='⏹ עצרי והקשיבו לי';
 }else{
  analysisRecording=false;
  const raw=Bridge.stopAnalysisRecording();
  let data=null; try{data=JSON.parse(raw)}catch(e){}
  if(!data||!data.frames||data.frames.length<5){toast('ההקלטה קצרה מדי, נסו שוב');render();return}
  const piece=(S.pieces||[]).find(p=>p.id===(($('#analysisPiece')||{}).value||''));
  lastAnalysis=analyzeFrames(data,piece);
  if(!S.analyses)S.analyses=[];
  S.analyses.unshift({date:today(),file:data.file,pieceTitle:piece?piece.title:'',summary:lastAnalysis.nice+' '+lastAnalysis.improve});
  S.analyses=S.analyses.slice(0,20); saveStateAuto(); confetti(); render();
  setTimeout(drawPitch,60);
 }
}
function freqToMidi(f){return 69+12*Math.log2(f/440)}
const NOTE_NAMES=['דו','דו♯','רה','רה♯','מי','פה','פה♯','סול','סול♯','לה','לה♯','סי'];
function analyzeFrames(data,piece){
 const frames=data.frames.filter(f=>f[1]>140&&f[1]<1300&&f[2]>0.012);
 const total=data.frames.length||1, voicedRatio=frames.length/total;
 const midis=frames.map(f=>freqToMidi(f[1]));
 const sorted=[...midis].sort((a,b)=>a-b);
 const median=sorted.length?sorted[Math.floor(sorted.length/2)]:0;
 const cents=midis.map(m=>(m-Math.round(m))*100);
 const avgAbsCents=cents.length?cents.reduce((a,c)=>a+Math.abs(c),0)/cents.length:0;
 const flatShare=cents.length?cents.filter(c=>c<-35).length/cents.length:0;
 const sharpShare=cents.length?cents.filter(c=>c>35).length/cents.length:0;
 // pauses: gaps in voiced frames
 let pauses=0,longestPause=0,lastT=null;
 frames.forEach(f=>{if(lastT!=null){const gap=f[0]-lastT;if(gap>0.55){pauses++;longestPause=Math.max(longestPause,gap)}}lastT=f[0]});
 // note onsets: midi change >=1 semitone sustained
 const onsets=[]; let curNote=null;
 frames.forEach(f=>{const n=Math.round(freqToMidi(f[1]));
  if(curNote==null||Math.abs(n-curNote)>=1){onsets.push(f[0]);curNote=n}});
 const intervals=[]; for(let i=1;i<onsets.length;i++){const d=onsets[i]-onsets[i-1];if(d>0.15&&d<3)intervals.push(d)}
 const medInt=intervals.length?[...intervals].sort((a,b)=>a-b)[Math.floor(intervals.length/2)]:0;
 const cv=intervals.length&&medInt?Math.sqrt(intervals.reduce((a,d)=>a+(d-medInt)**2,0)/intervals.length)/medInt:0;
 let nice,improve;
 if(voicedRatio<0.25){nice='שָׁמַעְתִּי הַתְחָלָה יָפָה וּשְׁקֵטָה.';improve='נְנַסֶּה קָרוֹב יוֹתֵר לַטֶּלֶפוֹן וּבְקֶשֶׁת אֲרֻכָּה, שֶׁהַצְּלִיל יִשָּׁמַע בָּרוּר.'}
 else if(avgAbsCents<28){nice='הַצְּלִילִים הָיוּ בַּמָּקוֹם, כְּמוֹ כֶּתֶר עַל הָרֹאשׁ.';improve=cv>0.45?'הַקֶּצֶב בָּרַח קְצָת בָּאֶמְצַע. נְנַסֶּה לְאַט עִם הַמֶּטְרוֹנוֹם, אַחַת־שְׁתַּיִם־שָׁלוֹשׁ.':'עַכְשָׁו נְנַסֶּה סִיּוּם רַךְ וְשָׁקֵט בְּסוֹף הַמִּשְׁפָּט.'}
 else if(flatShare>sharpShare){nice='נִגַּנְתְּ בְּרֶגֶשׁ וּבְקֶשֶׁת אֲרֻכָּה.';improve='חֵלֶק מֵהַצְּלִילִים הָיוּ קְצָת נְמוּכִים. נָזִיז אֶצְבַּע קְצָת קָדִימָה וְנַקְשִׁיב לַמֵּיתָר.'}
 else{nice='הַנְּגִינָה הָיְתָה שְׂמֵחָה וּבְטוּחָה.';improve='חֵלֶק מֵהַצְּלִילִים הָיוּ קְצָת גְּבוֹהִים. נָזִיז אֶצְבַּע קְצָת אָחוֹרָה וְנִנְשֹׁם.'}
 if(pauses>=3&&voicedRatio>=0.25)improve='הָיוּ כַּמָּה עֲצִירוֹת בָּאֶמְצַע. נְחַלֵּק לְחֵלֶק קָטָן וּנְנַגֵּן אוֹתוֹ בְּלִי לַעֲצֹר.';
 let expectedMsg='';
 if(piece&&piece.expectedNotes&&piece.expectedNotes.length){
  const played=[]; let last=null;
  frames.forEach(f=>{const n=Math.round(freqToMidi(f[1]));if(n!==last){played.push(n);last=n}});
  let hit=0; piece.expectedNotes.forEach(n=>{if(played.some(p=>Math.abs(p%12-n%12)===0))hit++});
  expectedMsg='מתוך תווי היעד שמעתי '+hit+' מתוך '+piece.expectedNotes.length+' צלילים. ';
 }
 return {frames:data.frames,durationSec:data.durationSec,voicedRatio,medianNote:NOTE_NAMES[((Math.round(median)%12)+12)%12],
  avgAbsCents:Math.round(avgAbsCents),pauses,onsets:onsets.length,medInt,cv,nice,improve,expectedMsg,
  pieceTitle:piece?piece.title:''};
}
function analysisHtml(a){
 return '<div class="feedback"><p>🌟 '+esc(a.nice)+'</p><p>🌱 '+esc(a.improve)+'</p>'+
 '<p class="note">'+esc(a.expectedMsg)+'הקלטה של '+a.durationSec+' שניות · צליל אמצעי '+esc(a.medianNote)+' · הערכת מחשב עדינה, המורה יודעת הכי טוב.</p></div>'+
 '<canvas class="pitch" id="pitchCanvas" width="600" height="150"></canvas>';
}
function drawPitch(){
 const cv=document.getElementById('pitchCanvas'); if(!cv||!lastAnalysis)return;
 const ctx=cv.getContext('2d'),W=cv.width,H=cv.height;
 ctx.clearRect(0,0,W,H);
 ctx.strokeStyle='rgba(255,233,176,.35)';ctx.lineWidth=1;
 for(let i=1;i<5;i++){ctx.beginPath();ctx.moveTo(0,H*i/5);ctx.lineTo(W,H*i/5);ctx.stroke()}
 const frames=lastAnalysis.frames.filter(f=>f[1]>140&&f[1]<1300);
 if(!frames.length)return;
 const midis=frames.map(f=>freqToMidi(f[1]));
 const lo=Math.min(...midis)-1,hi=Math.max(...midis)+1,dur=lastAnalysis.durationSec||frames[frames.length-1][0]||1;
 ctx.strokeStyle='#f2c14e';ctx.lineWidth=3;ctx.beginPath();
 frames.forEach((f,i)=>{const x=W*(f[0]/dur),y=H-((freqToMidi(f[1])-lo)/(hi-lo))*(H-16)-8;
  if(i===0)ctx.moveTo(x,y);else ctx.lineTo(x,y)});
 ctx.stroke();
 ctx.fillStyle='#ffe9b0';ctx.font='bold 15px sans-serif';ctx.fillText('הצלילים שלך לאורך זמן',12,20);
}

/* sheet music: big staff, levels and scales */
const LEVELS={
 beginner:{label:'מתחילה 🌱',desc:'תווים גדולים ולאט. מיתרים פתוחים, סולם ומשפט ראשון מהמינואט.',bpm:52},
 intermediate:{label:'מתקדמת 🎻',desc:'סולם עולה ויורד, שני משפטי מינואט ותרגיל קשת.',bpm:72},
 challenging:{label:'מאתגרת 👑',desc:'קצב מהיר יותר, יותר משפטים ותווים קצרים.',bpm:96}};
const SCALES={
 G:{label:'סול מז׳ור',sharps:1,desc:'הסולם של המינואט, הכי מתאים להתחלה.',notes:[['G',3,0,'פתוח','סול'],['A',3,0,'1','סול'],['B',3,0,'2','סול'],['C',4,0,'3','סול'],['D',4,0,'פתוח','רה'],['E',4,0,'1','רה'],['F',4,1,'2','רה'],['G',4,0,'3','רה']]},
 D:{label:'רה מז׳ור',sharps:2,desc:'צליל בהיר, שני דיאזים.',notes:[['D',4,0,'פתוח','רה'],['E',4,0,'1','רה'],['F',4,1,'2','רה'],['G',4,0,'3','רה'],['A',4,0,'פתוח','לה'],['B',4,0,'1','לה'],['C',5,1,'2','לה'],['D',5,0,'3','לה']]},
 A:{label:'לה מז׳ור',sharps:3,desc:'שלושה דיאזים, למתקדמות.',notes:[['A',4,0,'פתוח','לה'],['B',4,0,'1','לה'],['C',5,1,'2','לה'],['D',5,0,'3','לה'],['E',5,0,'פתוח','מי'],['F',5,1,'1','מי'],['G',5,1,'2','מי'],['A',5,0,'3','מי']]},
 C:{label:'דו מז׳ור',sharps:0,desc:'בלי דיאזים ובלי במולים.',notes:[['C',4,0,'3','סול'],['D',4,0,'פתוח','רה'],['E',4,0,'1','רה'],['F',4,0,'2','רה'],['G',4,0,'3','רה'],['A',4,0,'פתוח','לה'],['B',4,0,'1','לה'],['C',5,0,'2','לה']]}};
const NOTE_HE_NAME={C:'דו',D:'רה',E:'מי',F:'פה',G:'סול',A:'לה',B:'סי'};
const LETTER_SEMI={C:0,D:2,E:4,F:5,G:7,A:9,B:11};
const LETTER_STEP={C:0,D:1,E:2,F:3,G:4,A:5,B:6};
function mkNote(a,beats){const L=a[0],oct=a[1],sharp=a[2]||0;
 return {letter:L,oct,sharp,beats:beats||1,finger:a[3]||'',string:a[4]||'',
  midi:12*(oct+1)+LETTER_SEMI[L]+sharp,name:NOTE_HE_NAME[L]+(sharp?'♯':'')}}
function scaleNotes(key,upDown,beats){const up=SCALES[key].notes.map(a=>mkNote(a,beats||1));
 return upDown?up.concat(up.slice(0,-1).reverse()):up}
const MINUET_PHRASES=[
 [['D',5,0,'3','לה',1],['G',4,0,'3','רה',.5],['A',4,0,'פתוח','לה',.5],['B',4,0,'1','לה',.5],['C',5,0,'2','לה',.5]],
 [['D',5,0,'3','לה',1],['G',4,0,'3','רה',1],['G',4,0,'3','רה',1]],
 [['E',5,0,'פתוח','מי',1],['C',5,0,'2','לה',.5],['D',5,0,'3','לה',.5],['E',5,0,'פתוח','מי',.5],['F',5,1,'1','מי',.5]],
 [['G',5,0,'2','מי',1],['G',4,0,'3','רה',1],['G',4,0,'3','רה',1]]]
 .map(p=>p.map(a=>mkNote(a,a[5])));
let noteExercise='minuet',notePhrase=0,noteTempo=null,notePlaying=false,noteTimers=[];
function noteSettings(){if(!S.settings.noteLevel)S.settings.noteLevel='beginner';
 if(!S.settings.noteScale)S.settings.noteScale='G';return S.settings}
function exercisesFor(level){
 if(level==='beginner')return [['open','מיתרים פתוחים'],['scale','הסולם שלי'],['minuet','מינואט — משפט ראשון']];
 if(level==='intermediate')return [['scale','סולם עולה ויורד'],['minuet','מינואט — שני משפטים'],['bow','תרגיל קשת מקורי']];
 return [['scale','סולם מהיר'],['minuet','מינואט — ארבעה משפטים'],['cancan','קאן־קאן מקורי מהיר']]}
function currentExercise(){
 const st=noteSettings(),level=st.noteLevel,scale=st.noteScale;
 if(noteExercise==='open')return {title:'מיתרים פתוחים',source:'תרגיל מקורי של האפליקציה',time:'4/4',sharps:0,
  phrases:[[['G',3,0,'פתוח','סול'],['D',4,0,'פתוח','רה'],['A',4,0,'פתוח','לה'],['E',5,0,'פתוח','מי']].map(a=>mkNote(a,1))]};
 if(noteExercise==='scale')return {title:'סולם '+SCALES[scale].label,source:'תרגיל סולם מקורי של האפליקציה',time:'4/4',sharps:SCALES[scale].sharps,
  phrases:[scaleNotes(scale,level!=='beginner',level==='challenging'?.5:1)]};
 if(noteExercise==='bow')return {title:'תרגיל קשת',source:'תרגיל מקורי של האפליקציה',time:'4/4',sharps:SCALES[scale].sharps,
  phrases:[scaleNotes(scale,false,.5).slice(0,8)]};
 if(noteExercise==='cancan')return {title:'קאן־קאן שובב',source:'מנגינה מקורית של האפליקציה, בהשראת אופי הקאן־קאן',time:'2/4',sharps:2,
  phrases:[[['D',5,0,'3','לה'],['F',5,1,'1','מי'],['A',5,0,'3','מי'],['F',5,1,'1','מי'],['E',5,0,'פתוח','מי'],['D',5,0,'3','לה'],['B',4,0,'1','לה'],['D',5,0,'3','לה']].map(a=>mkNote(a,.5))]};
 const count=4; /* כל ארבעת המשפטים זמינים בכל רמה — משפט קטן בכל פעם */
 return {title:'מינואט בסול מז׳ור',source:'מינואט נחלת הכלל מהמחברת של אנה מגדלנה באך (פטצולד), משפטי פתיחה',time:'3/4',sharps:1,
  phrases:MINUET_PHRASES.slice(0,count)}}
function staffSvg(notes,ex){
 const W=680,H=300,top=64,gap=26,bottom=top+gap*4;
 const x0=118,x1=W-34,stepX=notes.length>1?(x1-x0)/(notes.length-1):0;
 const yOf=n=>{const step=(n.oct*7+LETTER_STEP[n.letter])-(4*7+LETTER_STEP.E);return bottom-step*gap/2};
 let s='<svg class="staff" viewBox="0 0 '+W+' '+H+'" dir="ltr" role="img" aria-label="תווים">';
 s+='<rect x="4" y="4" width="'+(W-8)+'" height="'+(H-8)+'" rx="20" fill="#fffdf6" stroke="#e3cf9f" stroke-width="2"/>';
 for(let i=0;i<5;i++)s+='<line x1="22" y1="'+(top+i*gap)+'" x2="'+(W-22)+'" y2="'+(top+i*gap)+'" stroke="#4a3a2a" stroke-width="2"/>';
 s+='<text x="34" y="'+(bottom+18)+'" font-size="104" fill="#4a0c1c">𝄞</text>';
 const sharpPos=[['F',5],['C',5],['G',5]];
 for(let i=0;i<(ex.sharps||0);i++){const p=sharpPos[i];const y=yOf({letter:p[0],oct:p[1]});
  s+='<text x="'+(86+i*17)+'" y="'+(y+11)+'" font-size="34" fill="#4a0c1c">♯</text>'}
 s+='<text x="'+(x0-34)+'" y="'+(top+gap*1.7)+'" font-size="30" font-weight="bold" fill="#4a0c1c">'+ex.time.split('/')[0]+'</text>';
 s+='<text x="'+(x0-34)+'" y="'+(bottom-4)+'" font-size="30" font-weight="bold" fill="#4a0c1c">'+ex.time.split('/')[1]+'</text>';
 notes.forEach((n,i)=>{const x=x0+i*stepX,y=yOf(n),up=y>top+gap*2;
  for(let ly=bottom+gap;ly<=y+2;ly+=gap)s+='<line x1="'+(x-24)+'" y1="'+ly+'" x2="'+(x+24)+'" y2="'+ly+'" stroke="#4a3a2a" stroke-width="2"/>';
  for(let ly=top-gap;ly>=y-2;ly-=gap)s+='<line x1="'+(x-24)+'" y1="'+ly+'" x2="'+(x+24)+'" y2="'+ly+'" stroke="#4a3a2a" stroke-width="2"/>';
  if(n.sharp&&!(ex.sharps>0))s+='<text x="'+(x-34)+'" y="'+(y+10)+'" font-size="32" fill="#4a0c1c">♯</text>';
  s+='<g class="staff-note" id="snote-'+i+'">';
  s+='<line x1="'+(up?x+15:x-15)+'" y1="'+y+'" x2="'+(up?x+15:x-15)+'" y2="'+(up?y-72:y+72)+'" stroke="#4a0c1c" stroke-width="3.5"/>';
  if(n.beats<1)s+='<path d="M'+(up?x+15:x-15)+' '+(up?y-72:y+72)+' q26 8 18 34" fill="none" stroke="#4a0c1c" stroke-width="4"/>';
  s+='<ellipse cx="'+x+'" cy="'+y+'" rx="17" ry="12" transform="rotate(-18 '+x+' '+y+')" fill="'+(n.beats>=2?'#fff':'#2b1840')+'" stroke="#4a0c1c" stroke-width="3"/></g>';
  s+='<text x="'+x+'" y="'+(bottom+52)+'" text-anchor="middle" font-size="25" font-weight="bold" fill="#8c2238">'+n.name+'</text>';
  s+='<text x="'+x+'" y="'+(bottom+80)+'" text-anchor="middle" font-size="19" fill="#8a6f57">'+(n.finger==='פתוח'?'מיתר '+n.string+' פתוח':'אצבע '+n.finger+' · '+n.string)+'</text>'});
 s+='</svg>';return s}
function renderNotes(){
 const st=noteSettings(),level=st.noteLevel,scale=st.noteScale;
 if(noteTempo==null)noteTempo=LEVELS[level].bpm;
 const exs=exercisesFor(level);
 if(!exs.some(e=>e[0]===noteExercise))noteExercise=exs[0][0];
 const ex=currentExercise();if(notePhrase>=ex.phrases.length)notePhrase=0;
 const notes=ex.phrases[notePhrase];
 const pieces=S.pieces||[];
 $('#scr-notes').innerHTML=
 '<div class="hero"><img class="hero-art" src="logo.png" alt="כינור"><div class="hero-text"><h1>הַתָּוִים שֶׁלִּי 🎼</h1></div></div>'+
 '<div class="card"><h2>רמה</h2><p class="note">לא בטוחים? התחילו כאן 👇</p>'+
 '<div class="row wrap">'+Object.keys(LEVELS).map(k=>'<button class="filter-chip'+(level===k?' active':'')+'" onclick="setNoteLevel(\''+k+'\')">'+LEVELS[k].label+'</button>').join('')+'</div>'+
 '<p class="note">'+LEVELS[level].desc+'</p>'+
 '<h2>סולם</h2><div class="row wrap">'+Object.keys(SCALES).map(k=>'<button class="filter-chip'+(scale===k?' active':'')+'" onclick="setNoteScale(\''+k+'\')">'+SCALES[k].label+'</button>').join('')+'</div>'+
 '<p class="note">'+SCALES[scale].desc+'</p></div>'+
 '<div class="card"><h2>מה מנגנים עכשיו?</h2><div class="row wrap">'+exs.map(e=>'<button class="filter-chip'+(noteExercise===e[0]?' active':'')+'" onclick="setNoteExercise(\''+e[0]+'\')">'+e[1]+'</button>').join('')+'</div>'+
 '<h2 style="margin-top:14px">'+esc(ex.title)+'</h2><p class="note">משפט '+(notePhrase+1)+' מתוך '+ex.phrases.length+' · '+esc(ex.source)+'</p>'+
 staffSvg(notes,ex)+
 '<div class="row" style="margin-top:10px"><button class="btn gold grow" onclick="playPhrase()">▶ נגני לי דוגמה</button><button class="btn ghost" onclick="stopPhrase()">⏹</button></div>'+
 '<label>קצב: <span id="noteTempoVal">'+noteTempo+'</span></label><input type="range" min="40" max="120" value="'+noteTempo+'" oninput="noteTempo=+this.value;document.getElementById(\'noteTempoVal\').textContent=this.value">'+
 '<div class="row wrap"><button class="btn ghost grow" onclick="noteTempo=50;renderNotes()">🐢 לאט־לאט</button>'+
 '<button class="btn ghost grow" onclick="playPhrase()">🔁 עוד פעם את המשפט</button>'+
 (notePhrase>0?'<button class="btn ghost grow" onclick="notePhrase--;renderNotes()">המשפט הקודם</button>':'')+
 (notePhrase<ex.phrases.length-1?'<button class="btn grow" onclick="notePhrase++;renderNotes()">המשפט הבא ➜</button>':'')+'</div>'+
 '<p class="note">התו שמתנגן נצבע בזהב. שם התו והאצבע כתובים מתחת לכל תו.</p></div>'+
 hearSingPlayCard()+fingerMapCard()+
 '<div class="card"><h2>תווים מהספרייה 📚</h2>'+(pieces.length?pieces.map(p=>
   '<div class="piece"><b>'+esc(p.title)+'</b><p class="note"><span class="src">'+esc(p.source||'מההורה')+'</span> '+esc(p.license||'')+'</p>'+
   (p.preview?'<img class="sheet" src="'+esc(p.preview)+'" alt="תווים">':'')+
   (p.sheetImage?'<img class="sheet" src="'+p.sheetImage+'" alt="דף תווים">':'')+
   '<div class="row wrap">'+((p.expectedNotes&&p.expectedNotes.length)?'<button class="btn small gold" onclick="showPieceNotes(\''+p.id+'\')">הציגי על חמשה</button>':'')+
   (p.pdf?'<button class="btn small ghost" onclick="openLink(\''+esc(p.pdf)+'\')">PDF</button>':'')+
   (p.url?'<button class="btn small ghost" onclick="openLink(\''+esc(p.url)+'\')">מקור</button>':'')+'</div></div>').join('')
  :'<p class="note">עוד אין מנגינות בספרייה. חפשו מנגינה לפי שם באימון, או צרפו תמונת תווים מהמורה, והיא תופיע כאן.</p>')+'</div>';
}
function setNoteLevel(k){noteSettings().noteLevel=k;noteTempo=LEVELS[k].bpm;notePhrase=0;saveStateAuto();renderNotes()}
function setNoteScale(k){noteSettings().noteScale=k;notePhrase=0;saveStateAuto();renderNotes()}
function setNoteExercise(k){noteExercise=k;notePhrase=0;stopPhrase();renderNotes()}
function openNotesFor(level,scale){const st=noteSettings();if(level&&LEVELS[level]){st.noteLevel=level;noteTempo=LEVELS[level].bpm}
 if(scale&&SCALES[scale])st.noteScale=scale;notePhrase=0;saveStateAuto();go('notes')}
function showPieceNotes(id){const p=(S.pieces||[]).find(x=>x.id===id);if(!p||!p.expectedNotes)return;
 const notes=p.expectedNotes.slice(0,12).map(m=>{const names=['C','C','D','D','E','F','F','G','G','A','A','B'];
  const L=names[m%12],sharp=[1,3,6,8,10].includes(m%12)?1:0,oct=Math.floor(m/12)-1;
  return mkNote([L,oct,sharp,'',''],1)});
 openModal('<h2>'+esc(p.title)+' 🎼</h2>'+staffSvg(notes,{sharps:0,time:'4/4'})+
 '<p class="note">תווי יעד שההורה הזין. אצבעות לפי המורה.</p><button class="btn gold big" onclick="closeModal()">סגירה</button>')}
function stopPhrase(){noteTimers.forEach(clearTimeout);noteTimers=[];notePlaying=false;
 document.querySelectorAll('.staff-note').forEach(e=>e.classList.remove('playing'))}
function playPhrase(){
 stopPhrase();const ex=currentExercise(),notes=ex.phrases[notePhrase],bpm=noteTempo||60,beatMs=60000/bpm;
 notePlaying=true;let t=0;
 // count-in clicks
 for(let i=0;i<3;i++)noteTimers.push(setTimeout(()=>tone(i===0?1568:1046,.12,'sine',.12),i*beatMs));
 t=3*beatMs;
 notes.forEach((n,i)=>{const start=t,dur=n.beats*beatMs;
  noteTimers.push(setTimeout(()=>{document.querySelectorAll('.staff-note').forEach(e=>e.classList.remove('playing'));
   const el=document.getElementById('snote-'+i);if(el)el.classList.add('playing');
   tone(440*Math.pow(2,(n.midi-69)/12),dur/1000*.92,'triangle',.16);
   tone(1568,.07,'sine',.05)},start));
  t+=dur});
 noteTimers.push(setTimeout(()=>{stopPhrase();toast('יפה! עכשיו תורך 🎻')},t+250));
}


/* ===== מיתרי חנה 1.3.1 — סדנת הצליל: שיעור מודרך, אחיזה/יציבה, שומעים־שרים־מנגנים,
   מפת אצבעות, בדיקת צליל עדינה במיקרופון, חזרה חכמה, דוח למורה/הורים ===== */
function ensureLearning(){if(!S.lesson)S.lesson={step:0,done:{},posture:{}};
 if(!S.review)S.review={};if(!S.micChecks)S.micChecks=[];return S}
ensureLearning();
const LESSON_STEPS=[
 {id:'posture',icon:'🧍',title:'יציבה ואחיזה',mins:2,
  body:'עומדים גבוה כמו כתר: רגליים יציבות, כינור על הכתף שמאלה, סנטר רך על משענת הסנטר — בלי ללחוץ. יד שמאל מחזיקה את הצוואר כמו כף קטנה, אגודל רגוע. אחיזת קשת: אגודל מעוגל ליד הפרוג, אצבעות רכות כמו מחזיקות ציפור קטנה.',
  action:'openPosture()',actionLabel:'רשימת בדיקה ליציבה ואחיזה'},
 {id:'open',icon:'🎵',title:'מיתרים פתוחים לאט',mins:2,
  body:'קשת ארוכה ואיטית על כל מיתר פתוח: סול, רה, לה, מי. מקשיבים לצליל נקי, בלי למהר. הקשת נוסעת ישר בין הגשר ללוח האצבעות.',
  action:"openNotesFor('beginner','G');noteExercise='open';renderNotes()",actionLabel:'למיתרים הפתוחים בתווים'},
 {id:'hsp',icon:'👂',title:'שומעים – שרים – מנגנים',mins:3,
  body:'קודם שומעים את המשפט מהאפליקציה, אחר כך שרים אותו בקול עם שמות התווים, ורק אז מנגנים לאט. האוזן מובילה את האצבעות.',
  action:"go('notes')",actionLabel:'לשומעים־שרים־מנגנים בתווים'},
 {id:'minuet',icon:'👑',title:'מינואט — משפט קטן',mins:3,
  body:'המינואט במשפטים קטנים: משפט אחד בכל פעם, לאט־לאט, עם שם תו ואצבע מתחת לכל תו. כשמשפט מרגיש קל — עוברים לבא.',
  action:"noteExercise='minuet';go('notes')",actionLabel:'למשפטי המינואט'},
 {id:'finger',icon:'🖐️',title:'מפת האצבעות',mins:2,
  body:'בודקים במפה איפה כל אצבע גרה על כל מיתר, לוחצים על צליל ושומעים אותו. אצבע 1, 2, 3 — ומיתר פתוח בלי אצבע.',
  action:"go('tools');setTimeout(()=>{const e=document.getElementById('fingerMapCard');if(e)e.scrollIntoView({behavior:'smooth'})},80)",actionLabel:'למפת האצבעות'},
 {id:'stage',icon:'🎥',title:'הופעה קטנה',mins:2,
  body:'מנגנים את המשפט הכי יפה מההתחלה עד הסוף, בלי לעצור גם אם יש טעות קטנה. אפשר לצלם הופעה ולשלוח למורה או לסבתא.',
  action:"go('stage')",actionLabel:'להופעה השבועית'}];
function lessonCard(){ensureLearning();const L=S.lesson;
 const doneCount=LESSON_STEPS.filter(s=>L.done[s.id]).length;
 const curStep=LESSON_STEPS[Math.min(L.step,LESSON_STEPS.length-1)];
 const allDone=doneCount===LESSON_STEPS.length;
 return '<div class="card"><h2>השיעור המודרך של היום 🎻</h2>'+
 '<p class="note">שש תחנות קצרות, בערך 12 דקות. תחנה אחת בכל פעם — בלי למהר.</p>'+
 '<div class="lesson-steps">'+LESSON_STEPS.map((s,i)=>'<div class="lesson-dot'+(L.done[s.id]?' done':i===L.step?' now':'')+'"></div>').join('')+'</div>'+
 '<p class="note">הושלמו '+doneCount+' מתוך '+LESSON_STEPS.length+' תחנות'+(allDone?' — כל הכבוד, השיעור שלם! 🌟':'')+'</p>'+
 (allDone?'<button class="btn gold big" onclick="resetLesson()">שיעור חדש מחר ↻</button>'
  :'<div class="assignment-card"><span class="step-num">'+(L.step+1)+'</span><b style="font-size:19px">'+curStep.icon+' '+curStep.title+'</b>'+
   '<span class="src" style="margin-right:8px">בערך '+curStep.mins+' דקות</span>'+
   '<p class="note" style="font-size:16px">'+curStep.body+'</p>'+
   '<div class="row wrap"><button class="btn gold grow" onclick="'+curStep.action+'">'+curStep.actionLabel+'</button>'+
   '<button class="btn grow" onclick="completeLessonStep()">סיימתי את התחנה ✓</button></div></div>')+
 '<div class="row wrap" style="margin-top:10px"><button class="btn ghost grow" onclick="openPosture()">🧍 אחיזה ויציבה</button>'+
 '<button class="btn ghost grow" onclick="openMicCheck()">🎙️ בדיקת צליל</button>'+
 '<button class="btn ghost grow" onclick="openReport()">📋 דוח למורה</button></div></div>'}
function completeLessonStep(){ensureLearning();const s=LESSON_STEPS[S.lesson.step];if(!s)return;
 S.lesson.done[s.id]=today();markReview('lesson:'+s.id,s.title);
 if(S.lesson.step<LESSON_STEPS.length-1)S.lesson.step++;
 saveStateAuto();confetti();bell();toast('תחנה הושלמה: '+s.title+' ⭐');render()}
function resetLesson(){ensureLearning();S.lesson={step:0,done:{},posture:S.lesson.posture||{}};
 saveStateAuto();render();toast('שיעור חדש מוכן 🎻')}
const POSTURE_ITEMS=[
 ['feet','רגליים','עומדים יציב, רגליים ברוחב כתפיים, ברכיים רכות.'],
 ['back','גב וכתפיים','גב גבוה כמו כתר, כתפיים רגועות למטה — לא מרימים כתף אל הכינור.'],
 ['chin','סנטר וכרית','הכינור על הכתף, סנטר רך על משענת הסנטר. הראש לא נופל ולא לוחץ.'],
 ['left','יד שמאל','הצוואר נשען על כף האצבע, אגודל רגוע מול אצבע 1, מפרק ישר — לא נשען על הצוואר.'],
 ['bow','אחיזת קשת','אגודל מעוגל ליד הפרוג, אצבעות רכות ומעוגלות, זרת קלה על המקל. כמו מחזיקים ציפור קטנה — לא מוחצים.'],
 ['path','מסלול הקשת','הקשת נוסעת ישר, בין הגשר ללוח האצבעות, ומקבילה לגשר. מרפק בגובה המיתר שמנגנים עליו.']];
function openPosture(){ensureLearning();const p=S.lesson.posture||{};
 openModal('<h2>אחיזה ויציבה 🧍</h2><p class="note">עוברים לאט על הרשימה לפני שמנגנים. מסמנים מה שכבר מרגיש נכון — זה נשמר.</p>'+
 POSTURE_ITEMS.map(it=>'<label class="check-row"><input type="checkbox" '+(p[it[0]]?'checked':'')+
  ' onchange="togglePosture(\''+it[0]+'\',this.checked)"><span><b>'+it[1]+'.</b> '+it[2]+'</span></label>').join('')+
 '<p class="note">טיפ להורה: צלמו תמונה מהצד פעם בשבוע והשוו יחד. בלי זיהוי פנים ובלי העלאה — הכול על המכשיר.</p>'+
 '<div class="row"><button class="btn gold grow" onclick="closeModal();recordVideo()">צלמי הופעה לבדיקה</button>'+
 '<button class="btn ghost grow" onclick="closeModal()">סגירה</button></div>')}
function togglePosture(id,on){ensureLearning();S.lesson.posture[id]=on?today():'';saveStateAuto();
 if(on&&POSTURE_ITEMS.every(it=>S.lesson.posture[it[0]])){markReview('posture','יציבה ואחיזה');toast('כל היציבה מסומנת — יופי! 👑')}}
/* שומעים־שרים־מנגנים + חצי משפט, בתוך מסך התווים */
function hearSingPlayCard(){return '<div class="card"><h2>שומעים – שרים – מנגנים 👂🎤🎻</h2>'+
 '<p class="note">שלושה צעדים לאותו משפט קטן: קודם רק מקשיבים, אחר כך שרים עם שמות התווים, ורק אז מנגנים.</p>'+
 '<div class="row wrap"><button class="btn grow" onclick="hspHear()">👂 1 · שומעים</button>'+
 '<button class="btn grow" onclick="hspSing()">🎤 2 · שרים</button>'+
 '<button class="btn gold grow" onclick="hspPlay()">🎻 3 · מנגנים</button></div>'+
 '<p class="note" id="hspMsg">התחילו בצעד 1.</p>'+
 '<div class="row wrap"><button class="btn ghost grow" onclick="toggleHalfPhrase()" id="halfBtn">'+(halfPhrase?'כל המשפט':'חצי משפט בלבד ✂️')+'</button>'+
 '<button class="btn ghost grow" onclick="openMicCheck()">🎙️ בדיקת צליל במיקרופון</button></div></div>'}
let halfPhrase=false;
function toggleHalfPhrase(){halfPhrase=!halfPhrase;renderNotes();
 toast(halfPhrase?'מנגנים רק חצי משפט — קטן וקל':'כל המשפט')}
function phraseNotes(){const ex=currentExercise();let notes=ex.phrases[notePhrase]||[];
 if(halfPhrase&&notes.length>2)notes=notes.slice(0,Math.ceil(notes.length/2));return notes}
function hspHear(){const m=document.getElementById('hspMsg');
 if(m)m.textContent='מקשיבים בלי לנגן. שימו לב לאן המנגינה הולכת…';playPhraseHalf()}
function hspSing(){const notes=phraseNotes();const m=document.getElementById('hspMsg');
 if(m)m.innerHTML='שרים יחד עם האפליקציה: <b>'+notes.map(n=>esc(n.name)).join(' · ')+'</b>';
 playPhraseHalf(true)}
function hspPlay(){const m=document.getElementById('hspMsg');
 if(m)m.textContent='עכשיו מנגנים לאט, עם המטרונום. טעות קטנה? ממשיכים עד סוף המשפט.';
 markReview('minuet:'+notePhrase,'מינואט משפט '+(notePhrase+1));playAlong(50)}
function playPhraseHalf(sing){stopPhrase();const notes=phraseNotes(),bpm=sing?44:(noteTempo||60),beatMs=60000/bpm;
 notePlaying=true;let t=0;
 for(let i=0;i<3;i++)noteTimers.push(setTimeout(()=>tone(i===0?1568:1046,.12,'sine',.12),i*beatMs));
 t=3*beatMs;
 notes.forEach((n,i)=>{const start=t,dur=n.beats*beatMs;
  noteTimers.push(setTimeout(()=>{document.querySelectorAll('.staff-note').forEach(e=>e.classList.remove('playing'));
   const el=document.getElementById('snote-'+i);if(el)el.classList.add('playing');
   tone(440*Math.pow(2,(n.midi-69)/12),dur/1000*.92,'triangle',.16);
   if(sing&&Bridge&&Bridge.speak)Bridge.speak(n.name.replace('♯',' דיאז'))},start));
  t+=dur});
 noteTimers.push(setTimeout(()=>{stopPhrase();toast(sing?'שרתם יפה! עכשיו מנגנים 🎻':'שמעתם? עכשיו שרים 🎤')},t+250))}
/* מפת אצבעות: מיקום ראשון, שם תו ואצבע בעברית */
const FINGER_MAP=[
 {string:'סול',cells:[['סול','פתוח',55],['לה','אצבע 1',57],['סי','אצבע 2',59],['דו','אצבע 3',60]]},
 {string:'רה',cells:[['רה','פתוח',62],['מי','אצבע 1',64],['פה♯','אצבע 2',66],['סול','אצבע 3',67]]},
 {string:'לה',cells:[['לה','פתוח',69],['סי','אצבע 1',71],['דו♯','אצבע 2',73],['רה','אצבע 3',74]]},
 {string:'מי',cells:[['מי','פתוח',76],['פה♯','אצבע 1',78],['סול♯','אצבע 2',80],['לה','אצבע 3',81]]}];
function fingerMapCard(){return '<div class="card" id="fingerMapCard"><h2>מפת האצבעות 🖐️</h2>'+
 '<p class="note">איפה כל אצבע גרה במיקום ראשון. לחצו על צליל כדי לשמוע אותו ולראות שם תו ואצבע.</p>'+
 '<div class="fingermap"><div class="fm-head">מיתר</div>'+['פתוח','אצבע 1','אצבע 2','אצבע 3'].map(h=>'<div class="fm-head">'+h+'</div>').join('')+
 FINGER_MAP.map(row=>'<div class="fm-string">מיתר '+row.string+'</div>'+row.cells.map(c=>
  '<button class="fm-cell" onclick="fingerTap(\''+row.string+'\',\''+c[0]+'\',\''+c[1]+'\','+c[2]+')">'+c[0]+'<small>'+c[1]+' · מיתר '+row.string+'</small></button>').join('')).join('')+
 '</div><p class="note" id="fingerMsg">למשל: סי במיתר לה — אצבע 1.</p></div>'}
function fingerTap(str,name,finger,midi){tone(440*Math.pow(2,(midi-69)/12),1.6,'triangle',.17);
 const m=document.getElementById('fingerMsg');
 if(m)m.innerHTML='🎵 <b>'+esc(name)+'</b> — '+esc(finger)+' על מיתר '+esc(str)+'. שמעו, שירו, ונסו לנגן.';
 markReview('finger:'+str+name,'מפת אצבעות: '+name+' במיתר '+str)}
/* בדיקת צליל עדינה במיקרופון: צליל יעד אחד, הקלטה קצרה, משוב רך */
const MIC_TARGETS=[['סול פתוח',55],['רה פתוח',62],['לה פתוח',69],['מי פתוח',76],
 ['לה · אצבע 1 במיתר סול',57],['סי · אצבע 1 במיתר לה',71],['רה · אצבע 3 במיתר לה',74],['סול · אצבע 3 במיתר רה',67]];
let micTarget=2,micBusy=false;
function openMicCheck(){openModal('<h2>בדיקת צליל 🎙️</h2>'+
 '<p class="note">בחרו צליל, שמעו אותו, ואז נגנו אותו בקשת ארוכה ליד הטלפון. האפליקציה מקשיבה בעדינות ואומרת אם הצליל במקום, קצת נמוך או קצת גבוה. זו הערכת מחשב רכה, לא ציון ולא מורה.</p>'+
 '<label>צליל יעד</label><select id="micSel" onchange="micTarget=+this.value">'+
 MIC_TARGETS.map((t,i)=>'<option value="'+i+'"'+(i===micTarget?' selected':'')+'>'+t[0]+'</option>').join('')+'</select>'+
 '<div class="row wrap"><button class="btn grow" onclick="micHear()">👂 שמעו את הצליל</button>'+
 '<button class="btn gold grow" id="micBtn" onclick="micRecord()">🎙️ נגנו ובדקו</button></div>'+
 '<div class="mic-meter"><div class="mic-needle" id="micNeedle" style="right:50%"></div></div>'+
 '<p class="note" id="micMsg">המחט באמצע = הצליל במקום.</p>'+
 '<button class="btn ghost big" onclick="closeModal()">סגירה</button>')}
function micHear(){const t=MIC_TARGETS[micTarget];
 tone(440*Math.pow(2,(t[1]-69)/12),2,'triangle',.17);
 const m=document.getElementById('micMsg');if(m)m.textContent='זה הצליל '+t[0]+'. שירו אותו, ואז נגנו.'}
function micRecord(){if(micBusy)return;
 if(!Bridge||!Bridge.startAnalysisRecording){toast('בדיקת המיקרופון זמינה באפליקציה');return}
 const r=Bridge.startAnalysisRecording();
 if(r==='permission'){toast('אשרו מיקרופון ולחצו שוב');return}
 if(r!=='ok'){toast('המיקרופון לא נפתח, נסו שוב');return}
 micBusy=true;const b=document.getElementById('micBtn'),m=document.getElementById('micMsg');
 if(b)b.textContent='מקשיבה… נגנו צליל ארוך 🎻';
 if(m)m.textContent='מקשיבה שלוש שניות…';
 setTimeout(()=>{micBusy=false;let data=null;
  try{data=JSON.parse(Bridge.stopAnalysisRecording())}catch(e){}
  const btn=document.getElementById('micBtn');if(btn)btn.textContent='🎙️ נגנו ובדקו';
  const msg=document.getElementById('micMsg'),needle=document.getElementById('micNeedle');
  if(!data||!data.frames){if(msg)msg.textContent='לא שמעתי מספיק. קרבו את הטלפון ונסו קשת ארוכה.';return}
  const target=MIC_TARGETS[micTarget];
  const freqs=data.frames.filter(f=>f[1]>140&&f[1]<1400&&f[2]>0.012).map(f=>f[1]).sort((a,b)=>a-b);
  if(freqs.length<4){if(msg)msg.textContent='הצליל היה שקט מדי. נסו קרוב יותר לטלפון, בקשת ארוכה ואיטית.';return}
  const med=freqs[Math.floor(freqs.length/2)];
  const cents=Math.round(1200*Math.log2(med/(440*Math.pow(2,(target[1]-69)/12))));
  const clamped=Math.max(-100,Math.min(100,cents));
  if(needle)needle.style.right=(50-clamped/2)+'%';
  let verdict;
  if(Math.abs(cents)<=25)verdict='🌟 הצליל במקום! '+target[0]+' נשמע יפה ונקי.';
  else if(cents<-25)verdict='🌱 קצת נמוך. הזיזו את האצבע מעט קדימה, לכיוון הגשר, ונסו שוב. (מיתר פתוח? אולי צריך כוונון עדין עם המורה.)';
  else verdict='🌱 קצת גבוה. הזיזו את האצבע מעט אחורה, לכיוון הראש, ונשמו.';
  if(msg)msg.innerHTML=verdict+'<br><span class="note">הפרש משוער: '+Math.abs(cents)+' סנט '+(cents<0?'למטה':'למעלה')+' · הערכה עדינה של המחשב.</span>';
  ensureLearning();S.micChecks.unshift({date:today(),target:target[0],cents});
  S.micChecks=S.micChecks.slice(0,30);markReview('mic:'+target[0],'בדיקת צליל: '+target[0]);
  saveStateAuto();if(Math.abs(cents)<=25){confetti();bell()}},3200)}
/* חזרה חכמה: מרווחים מתרחבים לפי תאריך תרגול אחרון */
function markReview(id,label){ensureLearning();const r=S.review[id]||{count:0};
 r.label=label;r.last=today();r.count=(r.count||0)+1;S.review[id]=r;saveStateAuto()}
function reviewDue(){ensureLearning();const now=new Date(today());
 return Object.keys(S.review).map(id=>{const r=S.review[id];
  const gap=r.count>=4?7:r.count>=2?3:1;
  const days=Math.round((now-new Date(r.last))/864e5);
  return {id,label:r.label,last:r.last,count:r.count,due:days>=gap,overdue:days-gap}})
  .sort((a,b)=>b.overdue-a.overdue)}
function reviewCard(){const due=reviewDue().filter(x=>x.due).slice(0,4);
 const seed=[['minuet:0','מינואט משפט 1'],['posture','יציבה ואחיזה'],['finger:להסי','מפת אצבעות: סי במיתר לה']];
 const items=due.length?due:seed.map(s=>({id:s[0],label:s[1],count:0}));
 return '<div class="card"><h2>חזרה חכמה 🔁</h2><p class="note">'+
 (due.length?'אלה הדברים שהגיע הזמן לחזור עליהם היום, לפי מתי תרגלתם אותם לאחרונה:':'עוד אין היסטוריית חזרה — הנה התחלה טובה להיום:')+'</p>'+
 items.map(it=>'<div class="review-item"><div class="grow"><b>'+esc(it.label)+'</b>'+
  '<div class="note">'+(it.count?'תורגל '+it.count+' פעמים · לאחרונה '+esc(it.last||''):'חדש')+'</div></div>'+
  '<button class="btn small gold" onclick="reviewGo(\''+esc(it.id)+'\')">חוזרים על זה</button></div>').join('')+'</div>'}
function reviewGo(id){if(id.indexOf('minuet:')===0){noteExercise='minuet';
   notePhrase=Math.min(+id.split(':')[1]||0,3);go('notes')}
 else if(id==='posture')openPosture();
 else if(id.indexOf('finger:')===0){go('tools');
   setTimeout(()=>{const e=document.getElementById('fingerMapCard');if(e)e.scrollIntoView({behavior:'smooth'})},80)}
 else if(id.indexOf('mic:')===0)openMicCheck();
 else go('practice')}
/* דוח למורה/הורים */
function reportText(){ensureLearning();const ws=weekSessions();
 const mins=ws.reduce((a,x)=>a+(x.minutes||0),0);
 const done=LESSON_STEPS.filter(s=>S.lesson.done[s.id]).map(s=>s.title);
 const stickers=S.assignments.filter(a=>a.stickerEarned).length;
 const lastMic=(S.micChecks||[]).slice(0,3).map(c=>c.target+' ('+(Math.abs(c.cents)<=25?'במקום':c.cents<0?'קצת נמוך':'קצת גבוה')+')').join(' · ');
 const lastAn=(S.analyses||[])[0];
 return 'דוח מיתרי חנה 🎻\n'+
 'שלום'+(S.profile.teacherName?' '+S.profile.teacherName:'')+', הנה סיכום התרגול של '+(S.profile.name||'חנה')+':\n'+
 '• אימונים השבוע: '+ws.length+' מתוך יעד '+S.profile.weeklyGoal+' · '+mins+' דקות · רצף '+S.streak+' ימים\n'+
 '• תחנות שיעור שהושלמו: '+(done.length?done.join(', '):'עוד לא סומנו')+'\n'+
 '• מדבקות: '+stickers+' · כוכבים: '+S.stars+'\n'+
 (lastMic?'• בדיקות צליל אחרונות: '+lastMic+'\n':'')+
 (lastAn?'• הקשבה אחרונה: '+lastAn.summary+'\n':'')+
 '• עובדים עכשיו על: מינואט במשפטים קטנים, שומעים־שרים־מנגנים, אחיזה ויציבה.\n'+
 'נשמח להכוונה לשבוע הבא. תודה!'}
function openReport(){const txt=reportText();
 openModal('<h2>דוח למורה / להורים 📋</h2><p class="note">הדוח נבנה מהתרגול שנשמר במכשיר. שליחה רק בלחיצה שלכם.</p>'+
 '<textarea id="reportTxt" rows="9" readonly>'+esc(txt)+'</textarea>'+
 '<div class="row wrap"><button class="btn gold grow" onclick="sendReport()">שליחה למורה בוואטסאפ</button>'+
 '<button class="btn grow" onclick="copyReport()">העתקה</button>'+
 '<button class="btn ghost grow" onclick="saveReport()">שמירה כקובץ</button></div>'+
 '<button class="btn ghost big" style="margin-top:8px" onclick="closeModal()">סגירה</button>')}
function sendReport(){const phone=(S.settings.teacherPhone||'').replace(/[^0-9]/g,'');
 const url='https://wa.me/'+phone+'?text='+encodeURIComponent(reportText());
 if(Bridge&&Bridge.openExternal)Bridge.openExternal(url);else toast('אין מספר מורה במסך ההורים')}
function copyReport(){const t=document.getElementById('reportTxt');if(!t)return;
 t.select();try{document.execCommand('copy');toast('הדוח הועתק ✓')}catch(e){toast('סמנו והעתיקו ידנית')}}
function saveReport(){if(Bridge&&Bridge.saveTextFile)Bridge.saveTextFile('meytarei-chana-report.txt',reportText());
 toast('הדוח נשמר בתיקיית הורדות')}

/* update */
let pendingUpdate=null,updateBusy=false,updateChecking=false,autoUpdateChecked=false;
function updateSnoozed(vc){try{const s=JSON.parse(localStorage.getItem('kinor-upd-snooze')||'null');return !!(s&&s.vc===vc&&Date.now()-s.at<864e5)}catch(e){return false}}
window.__snoozeUpdate=function(){if(pendingUpdate)try{localStorage.setItem('kinor-upd-snooze',JSON.stringify({vc:pendingUpdate.versionCode,at:Date.now()}))}catch(e){}};
function updateStatusText(){try{const u=JSON.parse(localStorage.getItem('kinorUpdate')||'null');if(!u)return 'גרסה '+APP_VERSION+' · טרם נבדק עדכון';const d=new Date(u.at);const hh=String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0');return 'גרסה '+APP_VERSION+' · בדיקת עדכון אחרונה '+hh+': '+u.result}catch(e){return 'גרסה '+APP_VERSION}}
function saveUpdateStatus(result){try{localStorage.setItem('kinorUpdate',JSON.stringify({at:Date.now(),result}))}catch(e){}const e=$('#updateStatus');if(e)e.textContent=updateStatusText()}
async function sha256Hex(buf){const h=await crypto.subtle.digest('SHA-256',buf);return Array.from(new Uint8Array(h)).map(b=>b.toString(16).padStart(2,'0')).join('')}
async function checkUpdate(manual){
 if(!manual){if(autoUpdateChecked)return;autoUpdateChecked=true;}
 if(updateChecking)return;updateChecking=true;
 try{const r=await fetch(VERSION_URL+'?t='+Date.now(),{cache:'no-store'});if(!r.ok)throw new Error('http '+r.status);const v=await r.json();
  if(v.versionCode>INSTALLED_VC){if(!manual&&updateSnoozed(v.versionCode))return;pendingUpdate=v;window.__updShowing=true;saveUpdateStatus('יש עדכון '+ (v.versionName||''));
   openModal('<div style="text-align:center"><div class="big-emoji">🎻✨</div><h2>יש עדכון זמין</h2><p>גרסה '+esc(v.versionName||'')+'</p>'+(v.changelog?'<p class="note">'+esc(v.changelog)+'</p>':'')+'<div class="row"><button class="btn gold grow" id="updNow" onclick="doUpdate()">עדכן עכשיו</button><button class="btn ghost grow" id="updLater" onclick="closeModal()">אחר כך</button></div><p class="note" id="updStatus"></p></div>')}
  else{saveUpdateStatus('הגרסה עדכנית ✓');if(manual)toast('הגרסה עדכנית ✓')}}
 catch(e){saveUpdateStatus('הבדיקה נכשלה');
   if(manual)toast('בדיקת עדכון נכשלה')}
 finally{updateChecking=false}}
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
 const setProg=(pct,msg)=>{const e=$('#updStatus');if(e)e.innerHTML=esc(msg)+updBarHTML(pct);};
 try{
  const parts=(v.apkBase64Parts&&v.apkBase64Parts.length)?v.apkBase64Parts:(v.apkBase64Url?[v.apkBase64Url]:[]);
  if(!parts.length)throw new Error('אין קישור הורדה בעדכון');
  const b64=await updDownloadParts(parts,setProg,updExpectedTotal(v));
  await updVerifyAndWrite(b64,v.sha256,Bridge,'kinor-update.apk',setProg,buf=>sha256Hex(buf));
  setProg(100,'פותח התקנה… 100%');
  const res=Bridge.installSavedApk('kinor-update.apk');
  if(res&&res!=='ok')throw new Error('לא ניתן לפתוח את ההתקנה');
  window.__updShowing=false;closeModal();
 }catch(e){
  setProg(0,'העדכון נכשל: '+((e&&e.message)||e)+'. בדקו חיבור ונסו שוב.');
  if(now){now.disabled=false;now.textContent='נסה שוב';}
  if(later){later.disabled=false;later.textContent='סגור';}
 }finally{updateBusy=false;updBusy=false;}
}
window.__onAppResume=function(){}; // auto update check runs once per launch only
render();scheduleReminder();setTimeout(()=>checkUpdate(false),600);

function shareApkFile(){try{if(window.AndroidBridge&&AndroidBridge.shareApk){AndroidBridge.shareApk();return;}}catch(e){}try{if(navigator.share)navigator.share({title:'מיתרי חנה',text:'https://raw.githubusercontent.com/hillelitzkovitz-source/Hillel-Apps/main/violin/version.json'});}catch(e){}}