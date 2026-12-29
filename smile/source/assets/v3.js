/* חיוך רחב 1.3.0 — הרגלים משפחתיים, אתגר שבועי, פלואוריד לפי גיל, חידון מורחב */
'use strict';
QUIZ.push(
 {q:'שטיפת פה — מתי?',opts:['מיד אחרי צחצוח','בזמן אחר ביום','במקום צחצוח'],a:1,why:'לא מיד אחרי צחצוח, כדי לא לשטוף את הפלואוריד (NHS).'},
 {q:'ילד בן 4 — כמה משחה?',opts:['כגודל אפונה, 1,000 חל״מ','פס מלא על המברשת','בלי משחה'],a:0,why:'גיל 2–6: כגודל אפונה, 1,000 חל״מ פלואוריד, בהשגחה.'},
 {q:'החניכיים מדממות קצת. מה עושים?',opts:['מפסיקים לצחצח שם','ממשיכים בעדינות, ואם נמשך — לרופא','מצחצחים חזק יותר'],a:1,why:'דימום הוא סימן לדלקת; ממשיכים בעדינות ובודקים אצל רופא אם נמשך.'},
 {q:'מה הכי מזיק לשיניים?',opts:['סוכר בתדירות גבוהה','מים','גבינה'],a:0,why:'התדירות של סוכר/חומצה חשובה לא פחות מהכמות.'},
 {q:'מברשת חשמלית — איך?',opts:['ללחוץ חזק ולשפשף','להניח בעדינות ולתת לה לעבוד','רק דקה אחת'],a:1,why:'מניחים בעדינות בכל שן, שתי דקות, בלי שפשוף חזק.'},
 {q:'אחרי צחצוח ערב, מה מותר?',opts:['חטיף קטן','מים בלבד','מיץ'],a:1,why:'אחרי צחצוח לפני שינה — רק מים.'});
function ensureHabits(){if(!S.habits)S.habits={};if(!S.habits[S.profile])S.habits[S.profile]={};return S.habits[S.profile]}
const HABITS=[['water','💧 מים במקום מתוק'],['nosnack','🌙 בלי חטיף אחרי צחצוח ערב'],['floss2','🧵 ניקוי בין־שיני']];
function toggleHabit(k){const h=ensureHabits();const day=h[todayKey()]||(h[todayKey()]={});
 if(day[k]){delete day[k]}else{day[k]=1;prof().points=(prof().points||0)+3;buzz(50)}
 save();render()}
function weekStats(p){let full=0,brush=0,fl=0;for(let i=0;i<7;i++){const d=new Date();d.setDate(d.getDate()-i);
 const k=todayKey(d);const l=p.log[k]||{};if(l.morning&&l.evening)full++;if(l.morning)brush++;if(l.evening)brush++;if(p.floss[k])fl++}
 return{full,brush,fl}}
function familyBoard(){const rows=Object.keys(S.profiles).map(id=>{const p=S.profiles[id];const w=weekStats(p);
 return '<div class="switch-row"><span class="grow">'+esc(p.emoji)+' <b>'+esc(p.name)+'</b></span><span class="note">'+w.brush+'/14 צחצוחים · '+w.full+' ימים מלאים · 🧵 '+w.fl+'</span></div>'}).join('');
 return '<div class="card"><h2>👨‍👩‍👧 אתגר משפחתי — 7 ימים אחרונים</h2>'+rows+
 '<p class="note">המטרה: 14 צחצוחים מלאים בשבוע לכל אחד. יום שפספסתם לא מוחק כלום — ממשיכים מהיום.</p></div>'}
function careCard(){const parts=[];
 if(S.brushDate){const d=Math.floor((Date.now()-new Date(S.brushDate).getTime())/86400000);
  parts.push(d>=90?'🪥 זמן להחליף מברשת ('+d+' ימים)':'🪥 מברשת: עוד כ־'+(90-d)+' ימים להחלפה')}
 if(S.dentistDate){const d=Math.ceil((new Date(S.dentistDate+'T09:00:00').getTime()-Date.now())/86400000);
  parts.push(d>=0?'🩺 ביקורת בעוד '+d+' ימים':'🩺 תאריך הביקורת עבר — לקבוע חדש')}
 if(!parts.length)return'';
 return '<div class="card"><h2>תחזוקה</h2>'+parts.map(x=>'<p style="margin:6px 0">'+x+'</p>').join('')+
 '<button class="btn ghost small" onclick="go(\'progress\')">לעדכון תאריכים</button></div>'}
function fluorideHelper(){openModal('<h2>משחה לפי גיל 🦷</h2>'+
 '<label class="f">גיל (שנים)</label><input type="number" id="flAge" min="0" max="99" value="7" style="width:100%">'+
 '<p id="flOut" style="line-height:1.7;font-size:17px"></p>'+
 '<p class="note">לפי הנחיות משרד הבריאות / NHS. בהשגחת מבוגר עד גיל 8 לפחות.</p>'+
 '<button class="btn gold big" onclick="closeModal()">סגירה</button>');
 const upd=()=>{const a=+document.getElementById('flAge').value||0;
  document.getElementById('flOut').innerHTML=a<2?'כמות <b>כגרגר אורז</b>, <b>1,000 חל״מ</b> פלואוריד.':
  a<6?'כמות <b>כגודל אפונה</b>, <b>1,000 חל״מ</b> פלואוריד. לירוק, לא לבלוע.':
  '<b>1,400–1,500 חל״מ</b> פלואוריד, כמות כגודל אפונה עד פס קצר. לירוק ולא לשטוף.'};
 document.getElementById('flAge').addEventListener('input',upd);upd()}
const _renderHomeV3=renderHome;
renderHome=function(){_renderHomeV3();const el=document.getElementById('scr-home');if(!el)return;
 const h=ensureHabits()[todayKey()]||{};const w=weekStats(prof());
 const div=document.createElement('div');
 div.innerHTML='<div class="card"><h2>הרגלי היום · +3 נקודות כל אחד</h2>'+
  HABITS.map(x=>'<div class="switch-row"><span class="grow">'+x[1]+'</span><button class="chip'+(h[x[0]]?' on':'')+'" onclick="toggleHabit(\''+x[0]+'\')">'+(h[x[0]]?'בוצע ✓':'סמן')+'</button></div>').join('')+
  '<p class="note">השבוע: '+w.brush+'/14 צחצוחים מלאים · '+w.full+' ימים מלאים</p>'+
  '<div class="row"><button class="btn ghost small grow" onclick="fluorideHelper()">🦷 משחה לפי גיל</button>'+
  '<button class="btn ghost small grow" onclick="go(\'progress\')">👨‍👩‍👧 אתגר משפחתי</button></div></div>'+careCard();
 el.appendChild(div)};
const _renderProgressV3=renderProgress;
renderProgress=function(){_renderProgressV3();const el=document.getElementById('scr-progress');
 if(el)el.insertAdjacentHTML('beforeend',familyBoard())};
