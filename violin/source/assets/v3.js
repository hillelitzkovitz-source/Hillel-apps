/* מיתרי חנה 1.4.0 — שליטה במשפטי המינואט, מעבדת קצב, סולם האזנה, תוכנית היום */
'use strict';
function ensureV3(){if(!S.phraseProg)S.phraseProg={};if(!S.listen)S.listen={best:2,rounds:0};if(!S.rhythm)S.rhythm={taps:0,close:0};return S}
ensureV3();
const TEMPO_LADDER=[50,60,72,84];
function phraseState(i){ensureV3();if(!S.phraseProg[i])S.phraseProg[i]={reps:0,tempoIdx:0,heard:0,sang:0};return S.phraseProg[i]}
function phraseCard(){const rows=MINUET_PHRASES.map((p,i)=>{const st=phraseState(i);
 const stars='⭐'.repeat(Math.min(3,st.tempoIdx))+'☆'.repeat(3-Math.min(3,st.tempoIdx));
 return '<div class="assignment-card"><b>משפט '+(i+1)+'</b> <span class="src">'+stars+'</span>'+
 '<p class="note">שמעתי '+st.heard+' · שרתי '+st.sang+' · ניגנתי '+st.reps+' · קצב יעד '+TEMPO_LADDER[st.tempoIdx]+'</p>'+
 '<div class="row wrap"><button class="btn small ghost" onclick="phraseStep('+i+',\'heard\')">👂 שמעתי</button>'+
 '<button class="btn small ghost" onclick="phraseStep('+i+',\'sang\')">🎤 שרתי</button>'+
 '<button class="btn small gold" onclick="phraseStep('+i+',\'reps\')">🎻 ניגנתי לאט</button>'+
 '<button class="btn small" onclick="openPhrase('+i+')">למשפט בתווים</button></div></div>'}).join('');
 return '<div class="card"><h2>שליטה במינואט 👑</h2><p class="note">משפט קטן בכל פעם. שלוש נגינות רגועות בקצב — ועולים מדרגת קצב. בלי ציון מעניש.</p>'+rows+'</div>'}
function phraseStep(i,k){const st=phraseState(i);st[k]++;
 if(k==='reps'&&st.reps%3===0&&st.tempoIdx<TEMPO_LADDER.length-1){st.tempoIdx++;confetti();toast('🌟 מדרגת קצב חדשה למשפט '+(i+1)+': '+TEMPO_LADDER[st.tempoIdx])}
 else toast('יפה! עוד צעד קטן 🌸');
 saveStateAuto();render()}
function openPhrase(i){noteExercise='minuet';notePhrase=i;noteTempo=TEMPO_LADDER[phraseState(i).tempoIdx];go('notes')}
/* מעבדת קצב: הקשה על הפעמה ב־3/4 */
let tapBeat={running:false,next:0,bpm:72,timer:null};
function rhythmCard(){ensureV3();const r=S.rhythm;
 return '<div class="card"><h2>מעבדת קצב 🥁</h2><p class="note">מטרונום 3/4. הקישי על הכפתור הגדול בדיוק על הפעמה החזקה (1). קרוב = נהדר, רחוק = מנסים שוב, בלי ניקוד.</p>'+
 '<div class="row"><button class="btn grow" id="tapStart" onclick="toggleTapBeat()">'+(tapBeat.running?'⏹ עצרי':'▶ התחילי מטרונום')+'</button>'+
 '<select id="tapBpm" onchange="tapBeat.bpm=+this.value" style="width:auto"><option>60</option><option selected>72</option><option>84</option></select></div>'+
 '<button class="btn gold big" style="height:96px;font-size:26px;margin-top:12px" onclick="tapNow()">👏 הקישי כאן על ה־1</button>'+
 '<p class="note" id="tapMsg">הקשות קרובות לפעמה: '+r.close+' מתוך '+r.taps+'</p>'+
 '<div class="row wrap"><button class="btn small ghost" onclick="clapPattern([1,0,0])">מחאי: 1</button>'+
 '<button class="btn small ghost" onclick="clapPattern([1,1,0])">מחאי: 1־2</button>'+
 '<button class="btn small ghost" onclick="clapPattern([1,1,1])">מחאי: 1־2־3</button>'+
 '<button class="btn small ghost" onclick="clapPattern([2,1])">ארוך־קצר</button></div></div>'}
function toggleTapBeat(){if(tapBeat.running){clearInterval(tapBeat.timer);tapBeat.running=false;stopMetro();render();return}
 tapBeat.running=true;const beatMs=60000/(tapBeat.bpm||72);let n=0;
 tapBeat.next=performance.now()+beatMs*3;
 const tick=()=>{n++;tone(n%3===1?1568:1046,.12,'sine',.13);
  const d=document.getElementById('tapMsg');if(d&&n%3===1)d.textContent='עכשיו ה־1! 👏'};
 tick();tapBeat.timer=setInterval(tick,beatMs);render()}
function tapNow(){ensureV3();if(!tapBeat.running){toast('קודם מתחילים מטרונום ▶');return}
 const beatMs=60000/(tapBeat.bpm||72);const now=performance.now();
 const phase=((now-tapBeat.next)%(beatMs*3)+beatMs*3)%(beatMs*3);
 const off=Math.min(phase,beatMs*3-phase);S.rhythm.taps++;
 const close=off<beatMs*.22;if(close){S.rhythm.close++;bell()}
 saveStateAuto();const d=document.getElementById('tapMsg');
 if(d)d.textContent=(close?'🎉 בדיוק על הפעמה!':'🌸 קרוב! הקשיבי ל־1 החזק ונסי שוב')+' · קרובות: '+S.rhythm.close+'/'+S.rhythm.taps}
function clapPattern(pat){const beatMs=60000/72;let t=0;
 pat.forEach(p=>{if(p)tone(1318,.15,'sine',.15,t/1000);t+=beatMs*(p===2?2:1)});
 toast('שמעי, ואז מחאי אותו דבר 👏')}
/* סולם האזנה: הד צלילים */
let echoSeq=[],echoPos=0,echoLen=2;
const ECHO_NOTES=[['סול',392],['לה',440],['סי',493.88],['רה',587.33],['מי',659.25]];
function listenCard(){ensureV3();
 return '<div class="card"><h2>סולם האזנה 👂</h2><p class="note">האפליקציה מנגנת רצף קצר — חזרי עליו בלחיצה על שמות התווים, באותו סדר. מתחילים ב־2 צלילים וגדלים לאט. השיא שלך: '+S.listen.best+' צלילים.</p>'+
 '<div class="row"><button class="btn gold grow" onclick="echoStart()">▶ נגני לי רצף ('+echoLen+')</button>'+
 '<button class="btn ghost" onclick="echoLen=Math.max(2,echoLen-1);render()">קצר יותר</button>'+
 '<button class="btn ghost" onclick="echoLen=Math.min(5,echoLen+1);render()">ארוך יותר</button></div>'+
 '<div class="row wrap" style="margin-top:12px">'+ECHO_NOTES.map((n,i)=>'<button class="btn ghost grow" onclick="echoTap('+i+')">'+n[0]+'</button>').join('')+'</div>'+
 '<p class="note" id="echoMsg">מוכנה?</p></div>'}
function echoStart(){echoSeq=[];echoPos=0;for(let i=0;i<echoLen;i++)echoSeq.push(Math.floor(Math.random()*ECHO_NOTES.length));
 echoSeq.forEach((n,i)=>tone(ECHO_NOTES[n][1],.7,'triangle',.16,i*.75));
 const d=document.getElementById('echoMsg');if(d)d.textContent='עכשיו תורך — '+echoLen+' צלילים באותו סדר 🎻'}
function echoTap(i){tone(ECHO_NOTES[i][1],.6,'triangle',.16);const d=document.getElementById('echoMsg');
 if(!echoSeq.length){if(d)d.textContent='קודם לוחצים ▶ נגני לי רצף';return}
 if(i===echoSeq[echoPos]){echoPos++;
  if(echoPos>=echoSeq.length){ensureV3();S.listen.rounds++;
   if(echoLen>S.listen.best)S.listen.best=echoLen;saveStateAuto();confetti();bell();
   echoSeq=[];if(d)d.innerHTML='🎉 בדיוק! אוזן של מוזיקאית. רוצה רצף ארוך יותר?'}
  else if(d)d.textContent='יפה! עוד '+(echoSeq.length-echoPos)+' צלילים'}
 else{echoPos=0;if(d)d.textContent='🌸 כמעט! שומעים שוב מההתחלה — לחצי ▶'}}
function todayPlanCard(){ensureV3();
 let weakest=0;MINUET_PHRASES.forEach((p,i)=>{if(phraseState(i).reps<phraseState(weakest).reps)weakest=i});
 const due=(typeof reviewDue==='function')?reviewDue().filter(x=>x.due).length:0;
 return '<div class="card"><h2>תוכנית היום · 12 דקות 🎯</h2>'+
 '<p class="note">2 דק׳ יציבה ומיתרים פתוחים · 3 דק׳ שומעים־שרים · 4 דק׳ מינואט משפט '+(weakest+1)+' (הכי פחות מתורגל) בקצב '+TEMPO_LADDER[phraseState(weakest).tempoIdx]+' · 3 דק׳ קצב/האזנה'+(due?' · '+due+' חזרות מחכות':'')+'</p>'+
 '<div class="row wrap"><button class="btn gold grow" onclick="openPhrase('+weakest+')">למשפט '+(weakest+1)+' בתווים</button>'+
 '<button class="btn ghost grow" onclick="go(\'tools\')">לקצב והאזנה</button></div></div>'}
const _renderHomeV3=renderHome;
renderHome=function(){_renderHomeV3();const el=document.getElementById('scr-home');
 if(el)el.insertAdjacentHTML('beforeend',todayPlanCard()+phraseCard())};
const _renderNotesV3=renderNotes;
renderNotes=function(){_renderNotesV3();const el=document.getElementById('scr-notes');
 if(el)el.insertAdjacentHTML('beforeend',phraseCard())};
const _renderToolsV3=renderTools;
renderTools=function(){_renderToolsV3();const el=document.getElementById('scr-tools');
 if(el)el.insertAdjacentHTML('beforeend',rhythmCard()+listenCard())};
const _reportTextV3=reportText;
reportText=function(){ensureV3();let t=_reportTextV3();
 t+='\nשליטה במינואט: '+MINUET_PHRASES.map((p,i)=>{const s=phraseState(i);return 'משפט '+(i+1)+' נוגן '+s.reps+' פעמים, קצב יעד '+TEMPO_LADDER[s.tempoIdx]}).join('; ');
 t+='\nהאזנה: רצף של עד '+S.listen.best+' צלילים · קצב: '+S.rhythm.close+' הקשות קרובות לפעמה מתוך '+S.rhythm.taps;
 return t};
