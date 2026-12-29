/* שפה יפה 1.5.0 — כלי עבודה: נעילת PIN, תוכנית אישית, דוח חודשי להורה,
   ביטול/דחיית שיעור, ומד כיסוי תוכן חי. נתוני תלמידים במכשיר בלבד. */
'use strict';

/* ---------- PIN ---------- */
window.__pinLocked=false;
let pinEntry='';
async function pinHashOf(pin,salt){
  const bytes=new TextEncoder().encode(salt+':'+pin);
  return sha256Hex(bytes);
}
function pinIsSet(){return !!(state.settings&&state.settings.pinHash);}
function pinOverlay(){
  let el=document.getElementById('pinLock');
  if(!el){el=document.createElement('div');el.id='pinLock';document.body.appendChild(el);}
  el.innerHTML='<div class="pin-box"><div class="pin-logo">🔒</div><h2>שפה יפה נעולה</h2>'+
   '<p class="mut">הזיני קוד PIN בן 4 ספרות</p>'+
   '<div class="pin-dots" dir="ltr">'+[0,1,2,3].map(i=>'<span class="'+(pinEntry.length>i?'on':'')+'"></span>').join('')+'</div>'+
   '<div class="pin-pad" dir="ltr">'+[1,2,3,4,5,6,7,8,9,'',0,'⌫'].map(k=>
     k===''?'<span></span>':'<button onclick="pinKey(\''+k+'\')">'+k+'</button>').join('')+'</div>'+
   '<p class="mut small" id="pinMsg"></p></div>';
  el.style.display='flex';
}
async function pinKey(k){
  if(k==='⌫'){pinEntry=pinEntry.slice(0,-1);pinOverlay();return;}
  if(pinEntry.length>=4)return;
  pinEntry+=k;pinOverlay();
  if(pinEntry.length===4){
    const h=await pinHashOf(pinEntry,state.settings.pinSalt||'');
    if(h===state.settings.pinHash){
      pinEntry='';window.__pinLocked=false;
      const el=document.getElementById('pinLock');if(el)el.style.display='none';
      render();if(typeof autoCheckUpdate==='function')autoCheckUpdate();
      toast('ברוכה הבאה 🌸');
    }else{
      pinEntry='';pinOverlay();
      const m=document.getElementById('pinMsg');if(m)m.textContent='קוד שגוי — נסי שוב';
      if(window.AndroidBridge&&AndroidBridge.vibrate)try{AndroidBridge.vibrate(120);}catch(e){}
    }
  }
}
function pinLockNow(){
  if(!pinIsSet())return;
  window.__pinLocked=true;pinEntry='';
  const app=document.getElementById('app');if(app)app.innerHTML='';
  pinOverlay();
}
function pinCard(){
  const on=pinIsSet();
  return '<div class="card"><h2>🔒 נעילת PIN</h2>'+
   '<p class="mut">'+(on?'הנעילה פעילה. האפליקציה תינעל בפתיחה ובחזרה אחרי דקה ברקע.':'קוד בן 4 ספרות שמגן על נתוני התלמידים אם הטלפון עובר לידיים אחרות.')+'</p>'+
   '<div class="row"><button class="btn small" onclick="pinSetModal()">'+(on?'החלפת קוד':'הגדרת קוד PIN')+'</button>'+
   (on?'<button class="btn small ghost" onclick="pinRemoveModal()">הסרת נעילה</button>'+
       '<button class="btn small ghost" onclick="pinLockNow()">נעלי עכשיו</button>':'')+'</div>'+
   '<p class="mut small">הקוד נשמר כגיבוב (hash) במכשיר בלבד. אם שכחת אותו — מחיקת נתוני האפליקציה תמחק גם את הנתונים, לכן שמרי גיבוי.</p></div>';
}
function pinSetModal(){
  showModal('<h2 style="margin-top:0">הגדרת קוד PIN</h2>'+
   (pinIsSet()?'<label class="f">קוד נוכחי</label><input id="pin_cur" inputmode="numeric" maxlength="4" dir="ltr" style="text-align:center;letter-spacing:8px">':'')+
   '<label class="f">קוד חדש (4 ספרות)</label><input id="pin_new" inputmode="numeric" maxlength="4" dir="ltr" style="text-align:center;letter-spacing:8px">'+
   '<label class="f">אישור קוד חדש</label><input id="pin_new2" inputmode="numeric" maxlength="4" dir="ltr" style="text-align:center;letter-spacing:8px">'+
   '<div class="row" style="margin-top:14px"><button class="btn grow" onclick="pinSave()">שמור</button>'+
   '<button class="btn ghost" onclick="closeModal()">ביטול</button></div>',{kind:'pinSet'});
}
async function pinSave(){
  const nw=(document.getElementById('pin_new')||{}).value||'';
  const nw2=(document.getElementById('pin_new2')||{}).value||'';
  if(!/^\d{4}$/.test(nw)){toast('הקוד חייב להיות 4 ספרות');return;}
  if(nw!==nw2){toast('הקודים אינם זהים');return;}
  if(pinIsSet()){
    const cur=(document.getElementById('pin_cur')||{}).value||'';
    if(await pinHashOf(cur,state.settings.pinSalt||'')!==state.settings.pinHash){toast('הקוד הנוכחי שגוי');return;}
  }
  const salt=uid()+uid();
  state.settings.pinSalt=salt;
  state.settings.pinHash=await pinHashOf(nw,salt);
  save();closeModal();render();toast('קוד PIN נשמר ✓');
}
function pinRemoveModal(){
  showModal('<h2 style="margin-top:0">הסרת נעילה</h2>'+
   '<label class="f">הזיני את הקוד הנוכחי</label><input id="pin_rm" inputmode="numeric" maxlength="4" dir="ltr" style="text-align:center;letter-spacing:8px">'+
   '<div class="row" style="margin-top:14px"><button class="btn danger grow" onclick="pinRemove()">הסר נעילה</button>'+
   '<button class="btn ghost" onclick="closeModal()">ביטול</button></div>',{kind:'pinRemove'});
}
async function pinRemove(){
  const cur=(document.getElementById('pin_rm')||{}).value||'';
  if(await pinHashOf(cur,state.settings.pinSalt||'')!==state.settings.pinHash){toast('קוד שגוי');return;}
  delete state.settings.pinHash;delete state.settings.pinSalt;
  save();closeModal();render();toast('הנעילה הוסרה');
}
/* נעילה אוטומטית: בפתיחה, ובחזרה מרקע אחרי דקה */
(function(){
  let hiddenAt=0;
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden)hiddenAt=Date.now();
    else if(pinIsSet()&&hiddenAt&&Date.now()-hiddenAt>60000&&!window.__pinLocked)pinLockNow();
  });
  if(pinIsSet())pinLockNow();
})();

/* ---------- תוכנית אישית ---------- */
const PLAN_FOCUS={
 'הבנת הנקרא':['איתור מידע','הסקת מסקנות','רצף אירועים'],
 'כתיבה':['מבנה טיעוני','כתיבת מכתב'],
 'שטף קריאה':['הבנת הנקרא'],
 'אוצר מילים':['איתור מידע'],
 'כתיב':['איתור מידע'],
 'ידע לשוני':['איתור מידע']};
function planTextsFor(s,focus){
  const skills=PLAN_FOCUS[focus]||['הבנת הנקרא'];
  let pool=TEXTS.filter(t=>t.grade===s.grade&&skills.includes(t.skill));
  if(pool.length<4)pool=pool.concat(TEXTS.filter(t=>t.grade===s.grade&&!pool.includes(t)));
  const lv={'בסיסי':0,'בינוני':1,'מתקדם':2,'חינוך מיוחד מותאם':0}[s.level]||1;
  pool.sort((a,b)=>Math.abs(({'בסיסי':0,'בינוני':1,'מתקדם':2,'חינוך מיוחד מותאם':0}[a.level]||1)-lv)-
                    Math.abs(({'בסיסי':0,'בינוני':1,'מתקדם':2,'חינוך מיוחד מותאם':0}[b.level]||1)-lv));
  return pool.slice(0,8);
}
function personalPlan(id){
  const s=state.students.find(x=>x.id===id);if(!s)return;
  if(!s.plan)s.plan={focus:'הבנת הנקרא',weeks:8,done:{},created:localISO()};
  const p=s.plan;
  const texts=planTextsFor(s,p.focus);
  const dict=(typeof DICTATION_EXTRA!=='undefined'?DICTATION_EXTRA:[]).filter(d=>d.grade===s.grade);
  const flu=(typeof FLUENCY_EXTRA!=='undefined'?FLUENCY_EXTRA:[]).filter(f=>f.grade===s.grade);
  const gram=(typeof GRAMMAR_EXTRA!=='undefined'?GRAMMAR_EXTRA:[]).filter(x=>x.grade===s.grade);
  const rows=[];
  for(let w=1;w<=p.weeks;w++){
    const t=texts[(w-1)%Math.max(1,texts.length)];
    const items=[];
    if(t)items.push({k:'t'+w,label:'טקסט: '+t.title+' ('+t.skill+')',open:"openText('"+t.id+"')"});
    if(p.focus==='כתיב'&&dict.length)items.push({k:'d'+w,label:'הכתבה: '+dict[(w-1)%dict.length].title});
    if(p.focus==='שטף קריאה'&&flu.length)items.push({k:'f'+w,label:'שטף: '+flu[(w-1)%flu.length].title});
    if(p.focus==='ידע לשוני'&&gram.length)items.push({k:'g'+w,label:'ידע לשוני: '+gram[(w-1)%gram.length].topic});
    if(p.focus==='כתיבה')items.push({k:'w'+w,label:'כתיבה לפי מתכנן חיבור + מחוון'});
    if(p.focus==='אוצר מילים')items.push({k:'v'+w,label:'אוצר מילים: 10 מילים חדשות + משפט לכל מילה'});
    if(p.focus==='הבנת הנקרא')items.push({k:'q'+w,label:'שאלות הבנה + סיכום בעל־פה'});
    rows.push({w:w,items:items});
  }
  const total=rows.reduce((n,r)=>n+r.items.length,0);
  const doneN=rows.reduce((n,r)=>n+r.items.filter(i=>p.done[i.k]).length,0);
  const pct=total?Math.round(doneN/total*100):0;
  showModal('<h2 style="margin-top:0">🎯 תוכנית אישית — '+esc(s.name)+'</h2>'+
   '<p class="mut small">כיתה '+GRADE_NAMES[s.grade]+' · '+esc(s.level)+(s.goals?' · מטרות: '+esc(s.goals):'')+'</p>'+
   '<div class="row"><label class="f" style="margin:0">מוקד</label><select id="plan_focus" onchange="planSet(\''+id+'\',\'focus\',this.value)">'+
   Object.keys(PLAN_FOCUS).map(f=>'<option'+(p.focus===f?' selected':'')+'>'+f+'</option>').join('')+'</select>'+
   '<label class="f" style="margin:0">שבועות</label><select onchange="planSet(\''+id+'\',\'weeks\',+this.value)">'+
   [4,6,8,10,12].map(n=>'<option value="'+n+'"'+(p.weeks===n?' selected':'')+'>'+n+'</option>').join('')+'</select></div>'+
   '<div class="progress" style="margin:10px 0"><div style="width:'+pct+'%"></div></div>'+
   '<p class="mut small">הושלמו '+doneN+' מתוך '+total+' משימות ('+pct+'%)</p>'+
   rows.map(r=>'<h3 style="margin:12px 0 4px">שבוע '+r.w+'</h3>'+r.items.map(i=>
     '<div class="row between" style="border-bottom:1px solid var(--line);padding:7px 0">'+
     '<label class="row" style="gap:8px"><input type="checkbox" style="width:auto" '+(p.done[i.k]?'checked':'')+
     ' onchange="planToggle(\''+id+'\',\''+i.k+'\',this.checked)"><span>'+esc(i.label)+'</span></label>'+
     (i.open?'<button class="iconbtn" onclick="'+i.open+'">פתח</button>':'')+'</div>').join('')).join('')+
   '<div class="row" style="margin-top:14px"><button class="btn grow" onclick="planPrint(\''+id+'\')">🖨️ הדפס תוכנית</button>'+
   '<button class="btn terra" onclick="planShare(\''+id+'\')">💬 להורה</button>'+
   '<button class="btn ghost" onclick="closeModal();render()">סגור</button></div>',{kind:'plan'});
}
function planSet(id,k,v){const s=state.students.find(x=>x.id===id);if(!s||!s.plan)return;
  s.plan[k]=v;save();personalPlan(id);}
function planToggle(id,k,on){const s=state.students.find(x=>x.id===id);if(!s||!s.plan)return;
  s.plan.done[k]=!!on;save();personalPlan(id);}
function planText(s){
  const p=s.plan||{focus:'הבנת הנקרא',weeks:8,done:{}};
  const texts=planTextsFor(s,p.focus);
  let t='🎯 תוכנית אישית בלשון — '+s.name+'\nכיתה '+GRADE_NAMES[s.grade]+' · מוקד: '+p.focus+' · '+p.weeks+' שבועות\n';
  if(s.goals)t+='מטרות: '+s.goals+'\n';
  for(let w=1;w<=p.weeks;w++){
    const tx=texts[(w-1)%Math.max(1,texts.length)];
    t+='שבוע '+w+': '+(tx?'טקסט ״'+tx.title+'״':'')+'\n';
  }
  return t;
}
function planShare(id){const s=state.students.find(x=>x.id===id);if(!s)return;
  waTo(s.parentPhone||'',planText(s));}
function planPrint(id){const s=state.students.find(x=>x.id===id);if(!s)return;
  showPrint('<h1>תוכנית אישית בלשון — '+esc(s.name)+'</h1><pre style="white-space:pre-wrap;font-family:inherit">'+
   esc(planText(s))+'</pre><p class="mut small">הופק בשפה יפה · נתונים במכשיר בלבד</p>','תוכנית '+s.name);}

/* ---------- דוח חודשי להורה + סטטוס שיעור ---------- */
function monthStatement(id){
  const s=state.students.find(x=>x.id===id);if(!s)return;
  const now=new Date();
  const ym=localISO(now).slice(0,7);
  const lessons=(s.lessons||[]).filter(l=>String(l.date).startsWith(ym));
  const held=lessons.filter(l=>l.status!=='cancelled');
  const cancelled=lessons.filter(l=>l.status==='cancelled');
  const paid=held.filter(l=>l.paid).reduce((a,l)=>a+lessonPrice(s,l),0);
  const unpaid=held.filter(l=>!l.paid).reduce((a,l)=>a+lessonPrice(s,l),0);
  const monthName=now.toLocaleDateString('he-IL',{month:'long',year:'numeric'});
  const fills=fillsForStudent(s).filter(f=>String(f.date).startsWith(ym));
  const hw=(s.homework||[]);
  let t='שלום'+(s.parentName?' '+s.parentName:'')+' 🌸\nדוח חודשי בלשון — '+s.name+' ('+monthName+'):\n';
  t+='📚 שיעורים שהתקיימו: '+held.length+(cancelled.length?' (בוטלו/נדחו: '+cancelled.length+')':'')+'\n';
  if(s.goals)t+='🎯 מטרות: '+s.goals+'\n';
  if(fills.length)t+='📏 הערכה אחרונה: '+fills[0].total+'/'+fills[0].max+'\n';
  t+='✅ שיעורי בית שהושלמו: '+hw.filter(x=>x.done).length+' מתוך '+hw.length+'\n';
  t+='💳 שולם החודש: ₪'+paid+(unpaid?' · נותר לתשלום: ₪'+unpaid:' · אין יתרה פתוחה')+'\n';
  t+='תודה על שיתוף הפעולה 🌷';
  showModal('<h2 style="margin-top:0">🧾 דוח חודשי — '+esc(s.name)+'</h2>'+
   '<div class="kpi"><div class="box"><div class="v">'+held.length+'</div><div class="k">שיעורים החודש</div></div>'+
   '<div class="box"><div class="v">₪'+paid+'</div><div class="k">שולם</div></div>'+
   '<div class="box"><div class="v">₪'+unpaid+'</div><div class="k">נותר</div></div></div>'+
   '<textarea id="ms_text" rows="9">'+esc(t)+'</textarea>'+
   '<div class="row" style="margin-top:12px"><button class="btn terra grow" onclick="waTo('+jsArg(s.parentPhone||'')+',document.getElementById(\'ms_text\').value);closeModal()">💬 שלח להורה</button>'+
   '<button class="btn" onclick="statementPrint(\''+id+'\')">🖨️ הדפס</button>'+
   '<button class="btn ghost" onclick="closeModal()">סגור</button></div>',{kind:'statement'});
}
function statementPrint(id){
  const s=state.students.find(x=>x.id===id);if(!s)return;
  const txt=(document.getElementById('ms_text')||{}).value||'';
  showPrint('<h1>דוח חודשי בלשון — '+esc(s.name)+'</h1><pre style="white-space:pre-wrap;font-family:inherit">'+
   esc(txt)+'</pre><p class="mut small">הופק בשפה יפה</p>','דוח חודשי '+s.name);
}
function toggleLessonCancelled(id,i){
  const s=state.students.find(x=>x.id===id);if(!s||!s.lessons[i])return;
  s.lessons[i].status=s.lessons[i].status==='cancelled'?'held':'cancelled';
  if(s.lessons[i].status==='cancelled')s.lessons[i].paid=false;
  save();studentHistory(id);
}

/* ---------- מד כיסוי תוכן חי ---------- */
function coverageCard(){
  const byGrade=[1,2,3,4,5,6].map(g=>{
    const t=TEXTS.filter(x=>x.grade===g);
    const skills={};t.forEach(x=>skills[x.skill]=(skills[x.skill]||0)+1);
    return {g:g,n:t.length,skills:skills,
      gram:(typeof GRAMMAR_EXTRA!=='undefined'?GRAMMAR_EXTRA:[]).filter(x=>x.grade===g).length,
      dict:(typeof DICTATION_EXTRA!=='undefined'?DICTATION_EXTRA:[]).filter(x=>x.grade===g).length,
      voc:(typeof VOCAB_EXTRA!=='undefined'?VOCAB_EXTRA:[]).filter(x=>x.grade===g)
            .reduce((n,x)=>n+x.words.length,0),
      flu:(typeof FLUENCY_EXTRA!=='undefined'?FLUENCY_EXTRA:[]).filter(x=>x.grade===g).length};
  });
  const totalQ=TEXTS.reduce((n,t)=>n+(t.questions||[]).length,0);
  return '<div class="card"><h2>📊 כיסוי תוכן</h2>'+
   '<p class="mut"><b>'+TEXTS.length+' טקסטים מקוריים</b> · '+totalQ+' שאלות הבנה עם תשובות · '+
   CATALOG.length+' פריטי ראמ״ה מקושרים ומסומנים · '+
   (typeof PROMPTS_EXTRA!=='undefined'?PROMPTS.length+PROMPTS_EXTRA.length:0)+' רעיונות כתיבה · '+
   allRubrics().length+' מחוונים.<br>הטקסטים מקוריים של האפליקציה, מותאמים לתוכנית הלימודים — לא של משרד החינוך ולא באישורו.</p>'+
   '<div style="overflow-x:auto"><table class="cov"><tr><th>כיתה</th><th>טקסטים</th><th>איתור</th><th>הסקה</th><th>טיעון/מכתב</th><th>ידע לשוני</th><th>הכתבות</th><th>מילים</th><th>שטף</th></tr>'+
   byGrade.map(r=>'<tr><td><b>'+GRADE_NAMES[r.g]+'</b></td><td>'+r.n+'</td><td>'+(r.skills['איתור מידע']||0)+
    '</td><td>'+(r.skills['הסקת מסקנות']||0)+'</td><td>'+((r.skills['מבנה טיעוני']||0)+(r.skills['כתיבת מכתב']||0))+
    '</td><td>'+r.gram+'</td><td>'+r.dict+'</td><td>'+r.voc+'</td><td>'+r.flu+'</td></tr>').join('')+
   '</table></div></div>';
}
