/* לשון־פרו 1.2.3 — הכנת מבחנים, סריקה ובדיקה, הערכת תח״י */
'use strict';
const EXAM_SKILLS=['הבנת הנקרא','הבעה בכתב','ידע לשוני','הכתבה'];
const Q_TYPES=['איתור מידע','הסקת מסקנות','אוצר מילים','רעיון מרכזי','דקדוק','כתיבה'];
const TAHI_DOMAINS=['קריאה','כתיבה','הבנת הנקרא','ידע לשוני','הבעה'];
const GEMINI_MODELS=[['gemini-3.5-flash-lite','Gemini 3.5 Flash-Lite (מומלץ · חינמי)'],
 ['gemini-3.8-flash','Gemini 3.8 Flash'],['gemini-4-hydrogen','Gemini 4 Hydrogen']];
const Q_TEMPLATES=[
 {type:'איתור מידע',kind:'open',points:10,text:'לפי הטקסט, מה קרה בתחילת הסיפור? כתבו במילים שלכם.',answer:'תשובה המבוססת על פרט מפורש מהטקסט.',rubric:'10 — פרט מדויק מהטקסט; 5 — חלקי; 0 — לא מהטקסט.'},
 {type:'איתור מידע',kind:'mc',points:10,text:'לפי הטקסט, היכן התרחש האירוע?',options:['בבית הספר','בגן','בבית','בים'],correct:0,answer:'האפשרות הנכונה לפי הטקסט.',rubric:'10 — נכון; 0 — שגוי.'},
 {type:'הסקת מסקנות',kind:'open',points:15,text:'מה אפשר ללמוד על הדמות הראשית מהמעשים שלה? נמקו לפי הטקסט.',answer:'תכונה + ראיה מהטקסט.',rubric:'15 — תכונה ונימוק מהטקסט; 8 — תכונה בלי נימוק; 0 — לא קשור.'},
 {type:'אוצר מילים',kind:'open',points:10,text:'מה פירוש המילה המודגשת בטקסט? היעזרו בהקשר וכתבו משפט משלכם עם המילה.',answer:'פירוש נכון + משפט תקין.',rubric:'5 — פירוש; 5 — משפט תקין.'},
 {type:'אוצר מילים',kind:'mc',points:10,text:'איזו מילה היא נרדפת למילה שבטקסט?',options:['גדול','קטן','מהיר','שקט'],correct:0,answer:'המילה הנרדפת.',rubric:'10 — נכון; 0 — שגוי.'},
 {type:'רעיון מרכזי',kind:'open',points:15,text:'מהו הרעיון המרכזי של הטקסט? כתבו אותו במשפט אחד.',answer:'רעיון מרכזי מנוסח בקצרה.',rubric:'15 — רעיון מדויק וקצר; 8 — חלקי/מפורט מדי; 0 — פרט שולי.'},
 {type:'דקדוק',kind:'open',points:10,text:'העתיקו מהטקסט פועל אחד וכתבו את השורש ואת הזמן שלו.',answer:'פועל + שורש + זמן נכונים.',rubric:'4 — פועל; 3 — שורש; 3 — זמן.'},
 {type:'דקדוק',kind:'mc',points:10,text:'באיזה משפט יש שם תואר?',options:['הילד רץ מהר.','הילד הגבוה רץ.','הילד רץ לגן.','הילד אוהב לרוץ.'],correct:1,answer:'הילד הגבוה רץ.',rubric:'10 — נכון; 0 — שגוי.'},
 {type:'כתיבה',kind:'open',points:25,text:'כתבו חיבור קצר (8–12 שורות) בנושא שבחרתם: פתיחה, גוף וסיום.',answer:'לפי מחוון הכתיבה המצורף.',rubric:'תוכן 10, מבנה 5, שפה 5, כתיב ופיסוק 5.'},
 {type:'כתיבה',kind:'open',points:20,text:'כתבו מכתב קצר לחבר/ה וספרו בו על חוויה שעברתם.',answer:'לפי מחוון מכתב.',rubric:'מבנה מכתב 5, תוכן 8, התאמה לנמען 3, שפה וכתיב 4.'}
];
function examById(id){return (state.exams||[]).find(e=>e.id===id)||null;}
function examTotal(ex){return (ex.questions||[]).reduce((s,q)=>s+(+q.points||0),0);}
function shuffled(arr,seed){
  const a=arr.slice();let s=seed||12345;
  const rnd=()=>{s=(s*1103515245+12345)%2147483648;return s/2147483648;};
  for(let i=a.length-1;i>0;i--){const j=Math.floor(rnd()*(i+1));const t=a[i];a[i]=a[j];a[j]=t;}
  return a;
}
function examVersionQuestions(ex,version){
  const qs=(ex.questions||[]).map((q,i)=>Object.assign({},q,{origIndex:i}));
  if(version!=='B')return qs;
  return shuffled(qs,987654).map(q=>{
    if(q.kind==='mc'&&q.options&&q.options.length>1){
      const order=shuffled(q.options.map((o,i)=>i),555+q.origIndex*77);
      q.options=order.map(i=>q.options[i]);
      q.correct=order.indexOf(q.correct);
    }
    return q;
  });
}
function viewExams(){
  if(!state.exams)state.exams=[];if(!state.graded)state.graded=[];
  let h='<div class="card"><div class="row between"><h2 style="margin:0">📝 מבחנים</h2>'+
   '<button class="btn small" onclick="editExam(null)">＋ מבחן חדש</button></div>'+
   '<p class="mut">בניית מבחן לפי כיתה, מיומנות ורמה, עם בנק שאלות, מפתח תשובות ומחוון, גרסאות א׳/ב׳ והדפסה לתלמיד ולמורה. אחר כך סורקים את המבחן הפתור והאפליקציה עוזרת לבדוק ולתת ציון.</p>'+
   '<div class="kpi"><div class="box"><div class="v">'+state.exams.length+'</div><div class="k">מבחנים</div></div>'+
   '<div class="box"><div class="v">'+state.graded.length+'</div><div class="k">מבחנים שנבדקו</div></div>'+
   '<div class="box"><div class="v">'+(state.settings.geminiKey?'✓':'—')+'</div><div class="k">בדיקת AI (Gemini)</div></div></div>'+
   '<div class="row"><button class="iconbtn" onclick="geminiSettings()">🤖 הגדרת בדיקת AI</button>'+
   '<button class="iconbtn" onclick="gradeStart(null)">📷 סריקת מבחן ובדיקה</button></div></div>';
  if(!state.exams.length)h+='<div class="card"><p class="mut">עדיין אין מבחנים. צרי את הראשון.</p></div>';
  h+=state.exams.map(ex=>{
    const tot=examTotal(ex);
    const graded=state.graded.filter(g=>g.examId===ex.id);
    return '<div class="doc"><div class="row between"><h3>'+esc(ex.title)+'</h3>'+
     '<span class="badge teal">כיתה '+GRADE_NAMES[ex.grade]+'</span></div>'+
     '<div class="row"><span class="badge terra">'+esc(ex.skill)+'</span><span class="badge gold">'+esc(ex.level)+'</span>'+
     '<span class="badge">'+ex.questions.length+' שאלות · '+tot+' נקודות'+(ex.totalPoints&&+ex.totalPoints!==tot?' (יעד: '+ex.totalPoints+')':'')+'</span>'+
     (ex.duration?'<span class="badge">⏱️ '+esc(ex.duration)+' דקות</span>':'')+
     (graded.length?'<span class="badge ok">נבדקו: '+graded.length+'</span>':'')+'</div>'+
     (ex.assignedTo?'<p class="mut small">שויך ל: '+esc(ex.assignedTo)+'</p>':'')+
     '<div class="acts">'+
     '<button class="iconbtn" onclick="printExam(\''+ex.id+'\',\'A\',false)">🖨️ מבחן לתלמיד (א׳)</button>'+
     '<button class="iconbtn" onclick="printExam(\''+ex.id+'\',\'B\',false)">🖨️ גרסה ב׳</button>'+
     '<button class="iconbtn" onclick="printExam(\''+ex.id+'\',\'A\',true)">🔑 למורה + מפתח</button>'+
     '<button class="iconbtn" onclick="waExam(\''+ex.id+'\')">💬 וואטסאפ</button>'+
     '<button class="iconbtn" onclick="downloadExam(\''+ex.id+'\')">⬇️ הורדה</button>'+
     '<button class="btn small terra" onclick="gradeStart(\''+ex.id+'\')">📷 סרוק ובדוק</button>'+
     '<button class="iconbtn" onclick="assignExam(\''+ex.id+'\')">🧒 שיוך לתלמיד</button>'+
     '<button class="iconbtn" onclick="editExam(\''+ex.id+'\')">✏️ עריכה</button>'+
     '<button class="iconbtn" onclick="duplicateExam(\''+ex.id+'\')">📄 שכפל</button>'+
     '<button class="iconbtn" onclick="deleteExam(\''+ex.id+'\')">מחק</button></div></div>';
  }).join('');
  if(state.graded.length){
    h+='<div class="card"><h3>בדיקות אחרונות</h3>'+state.graded.slice(0,8).map(g=>
     '<div class="row between" style="border-bottom:1px solid var(--line);padding:8px 0">'+
     '<span><b>'+esc(g.studentName)+'</b> · '+esc(g.examTitle)+' <span class="mut small">'+esc(g.date)+'</span></span>'+
     '<span><b>'+g.grade+'</b> <button class="iconbtn" onclick="openGraded(\''+g.id+'\')">פתח</button></span></div>').join('')+'</div>';
  }
  return h;
}
let examDraft=null;
function editExam(id){
  const ex=id?JSON.parse(JSON.stringify(examById(id))):
    {id:uid(),title:'מבחן בלשון',grade:3,skill:'הבנת הנקרא',level:'בינוני',duration:45,totalPoints:100,
     textTitle:'',textBody:'',textSource:'',questions:[],assignedTo:'',date:localISO()};
  examDraft=ex;
  renderExamEditor();
}
function examDraftFromForm(){
  if(!examDraft)return;
  const g=id=>{const el=document.getElementById(id);return el?el.value:null;};
  if(g('ex_title')!=null)examDraft.title=g('ex_title');
  if(g('ex_grade')!=null)examDraft.grade=+g('ex_grade');
  if(g('ex_skill')!=null)examDraft.skill=g('ex_skill');
  if(g('ex_level')!=null)examDraft.level=g('ex_level');
  if(g('ex_duration')!=null)examDraft.duration=+g('ex_duration')||'';
  if(g('ex_total')!=null)examDraft.totalPoints=+g('ex_total')||100;
  if(g('ex_texttitle')!=null)examDraft.textTitle=g('ex_texttitle');
  if(g('ex_textbody')!=null)examDraft.textBody=g('ex_textbody');
  if(g('ex_assigned')!=null)examDraft.assignedTo=g('ex_assigned');
}
function renderExamEditor(){
  const ex=examDraft;if(!ex)return;
  const tot=examTotal(ex);
  const catalogOpts=CATALOG.filter(d=>d.grade===ex.grade);
  const textOpts=TEXTS.filter(d=>d.grade===ex.grade);
  const mineOpts=(state.mine||[]).filter(d=>d.text);
  showModal('<h2 style="margin-top:0">📝 '+(state.exams.some(e=>e.id===ex.id)?'עריכת מבחן':'מבחן חדש')+'</h2>'+
   '<label class="f">כותרת המבחן</label><input id="ex_title" value="'+esc(ex.title)+'">'+
   '<div class="grid2"><div><label class="f">כיתה</label><select id="ex_grade" onchange="examDraftFromForm();renderExamEditor()">'+
   [1,2,3,4,5,6].map(g=>'<option value="'+g+'"'+(ex.grade===g?' selected':'')+'>'+GRADE_NAMES[g]+'</option>').join('')+'</select></div>'+
   '<div><label class="f">מיומנות</label><select id="ex_skill">'+
   EXAM_SKILLS.map(s=>'<option'+(ex.skill===s?' selected':'')+'>'+s+'</option>').join('')+'</select></div></div>'+
   '<div class="grid2"><div><label class="f">רמה</label><select id="ex_level">'+
   LEVELS.map(l=>'<option'+(ex.level===l?' selected':'')+'>'+l+'</option>').join('')+'</select></div>'+
   '<div><label class="f">משך (דקות)</label><input id="ex_duration" type="number" value="'+esc(ex.duration||'')+'"></div></div>'+
   '<div class="grid2"><div><label class="f">סך נקודות יעד</label><input id="ex_total" type="number" value="'+esc(ex.totalPoints||100)+'"></div>'+
   '<div><label class="f">שויך לתלמיד/כיתה</label><input id="ex_assigned" value="'+esc(ex.assignedTo||'')+'" placeholder="שם תלמיד או כיתה"></div></div>'+
   '<h3>טקסט המבחן</h3>'+
   '<label class="f">בחירה מספריית הטקסטים של האפליקציה (כיתה '+GRADE_NAMES[ex.grade]+') — ממלא טקסט ושאלות</label><select onchange="examPickText(this.value)">'+
   '<option value="">— בחרי טקסט לקריאה —</option>'+
   textOpts.map(d=>'<option value="'+d.id+'">'+esc(d.title)+' ('+esc(d.type)+', '+d.words+' מילים)</option>').join('')+'</select>'+
   '<label class="f">בחירה מהמאגר הרשמי (כיתה '+GRADE_NAMES[ex.grade]+')</label><select id="ex_pickcat" onchange="examPickCatalog(this.value)">'+
   '<option value="">— בחרי טקסט מהמאגר —</option>'+
   catalogOpts.map(d=>'<option value="'+d.id+'">'+esc(d.title)+' ('+esc(d.type)+')</option>').join('')+'</select>'+
   (mineOpts.length?'<label class="f">או מהספרייה שלי</label><select onchange="examPickMine(this.value)"><option value="">— בחרי מסמך אישי —</option>'+
    mineOpts.map(d=>'<option value="'+d.id+'">'+esc(d.title)+'</option>').join('')+'</select>':'')+
   '<label class="f">כותרת הטקסט</label><input id="ex_texttitle" value="'+esc(ex.textTitle||'')+'">'+
   '<label class="f">גוף הטקסט (הדביקי או כתבי; אם בחרת מהמאגר הרשמי, הורידי אותו מהמקור והדביקי כאן)</label>'+
   '<textarea id="ex_textbody" rows="7" placeholder="הטקסט שעליו השאלות…">'+esc(ex.textBody||'')+'</textarea>'+
   (ex.textSource?'<p class="mut small">מקור: '+esc(ex.textSource)+'</p>':'')+
   '<h3>שאלות ('+ex.questions.length+') · סך נקודות: <b style="color:'+(tot===(+ex.totalPoints||100)?'var(--ok)':'var(--terra)')+'">'+tot+'</b> / '+(ex.totalPoints||100)+'</h3>'+
   '<label class="f">הוספה מבנק השאלות</label><div class="chips">'+
   Q_TEMPLATES.map((t,i)=>'<button class="chip" onclick="examAddTemplate('+i+')">＋ '+esc(t.type)+' ('+t.points+')</button>').join('')+'</div>'+
   '<div class="row"><button class="iconbtn" onclick="examAddQuestion(\'open\')">＋ שאלה פתוחה</button>'+
   '<button class="iconbtn" onclick="examAddQuestion(\'mc\')">＋ שאלת בחירה</button></div>'+
   ex.questions.map((q,i)=>examQuestionEditor(q,i)).join('')+
   '<div class="row" style="margin-top:16px"><button class="btn grow" onclick="saveExam()">💾 שמור מבחן</button>'+
   '<button class="btn ghost" onclick="examDraft=null;closeModal();render()">ביטול</button></div>',{kind:'examEditor'});
}
function examQuestionEditor(q,i){
  return '<div class="doc"><div class="row between"><b>שאלה '+(i+1)+'</b><span>'+
   '<button class="iconbtn" onclick="examMoveQ('+i+',-1)">↑</button> '+
   '<button class="iconbtn" onclick="examMoveQ('+i+',1)">↓</button> '+
   '<button class="iconbtn" onclick="examDelQ('+i+')">✕</button></span></div>'+
   '<div class="grid2"><div><label class="f">סוג</label><select onchange="examDraft.questions['+i+'].type=this.value">'+
   Q_TYPES.map(t=>'<option'+(q.type===t?' selected':'')+'>'+t+'</option>').join('')+'</select></div>'+
   '<div><label class="f">נקודות</label><input type="number" value="'+(+q.points||0)+'" onchange="examDraftFromForm();examDraft.questions['+i+'].points=+this.value||0;renderExamEditor()"></div></div>'+
   '<label class="f">נוסח השאלה</label><textarea rows="2" onchange="examDraft.questions['+i+'].text=this.value">'+esc(q.text)+'</textarea>'+
   (q.kind==='mc'?'<label class="f">אפשרויות (שורה לכל אפשרות)</label><textarea rows="4" onchange="examSetOptions('+i+',this.value)">'+
     esc((q.options||[]).join('\n'))+'</textarea>'+
     '<label class="f">האפשרות הנכונה (מספר)</label><input type="number" min="1" value="'+((q.correct||0)+1)+'" onchange="examDraft.questions['+i+'].correct=Math.max(0,Math.min((examDraft.questions['+i+'].options||[]).length-1,(+this.value||1)-1))">'
    :'')+
   '<label class="f">מפתח תשובות</label><textarea rows="2" onchange="examDraft.questions['+i+'].answer=this.value">'+esc(q.answer||'')+'</textarea>'+
   '<label class="f">מחוון לשאלה</label><textarea rows="2" onchange="examDraft.questions['+i+'].rubric=this.value">'+esc(q.rubric||'')+'</textarea></div>';
}
function examPickText(id){
  if(!id)return;examDraftFromForm();
  const t=textById(id);if(!t)return;
  const n=t.questions.length,base=Math.floor(100/n),rem=100-base*n;
  examDraft.textTitle=t.title;examDraft.textBody=stripNikud(t.body);
  examDraft.textSource=TEXT_SOURCE;examDraft.level=t.level;
  examDraft.questions=t.questions.map((q,i)=>({type:i===0?'איתור מידע':i<3?'הסקת מסקנות':'רעיון מרכזי',
    kind:'open',points:base+(i<rem?1:0),text:q[0],answer:q[1],
    rubric:'תשובה מלאה ומדויקת לפי הטקסט — ניקוד מלא; תשובה חלקית — ניקוד חלקי.'}));
  renderExamEditor();
  toast('הטקסט והשאלות מולאו מהספרייה ✓');
}
function examPickCatalog(id){
  if(!id)return;examDraftFromForm();
  const d=CATALOG.find(x=>x.id===id);if(!d)return;
  examDraft.textTitle=d.title;
  examDraft.textSource=d.source+' · '+d.url;
  renderExamEditor();
  toast('נבחר מהמאגר — פתחי את המקור, הורידי והדביקי את הטקסט');
  openExternal(d.url);
}
function examPickMine(id){
  if(!id)return;examDraftFromForm();
  const d=(state.mine||[]).find(x=>x.id===id);if(!d)return;
  examDraft.textTitle=d.title;examDraft.textBody=d.text||'';examDraft.textSource='הספרייה שלי';
  renderExamEditor();
}
function examAddTemplate(i){
  examDraftFromForm();
  const t=Q_TEMPLATES[i];
  examDraft.questions.push(JSON.parse(JSON.stringify(t)));
  renderExamEditor();
}
function examAddQuestion(kind){
  examDraftFromForm();
  examDraft.questions.push({type:'איתור מידע',kind:kind,points:10,text:'',
    options:kind==='mc'?['','','','']:undefined,correct:0,answer:'',rubric:''});
  renderExamEditor();
}
function examSetOptions(i,val){
  examDraft.questions[i].options=val.split('\n').map(x=>x.trim()).filter(Boolean);
  const q=examDraft.questions[i];
  q.correct=Math.max(0,Math.min(q.options.length-1,q.correct||0));
}
function examMoveQ(i,dir){
  examDraftFromForm();
  const qs=examDraft.questions,j=i+dir;
  if(j<0||j>=qs.length)return;
  const t=qs[i];qs[i]=qs[j];qs[j]=t;renderExamEditor();
}
function examDelQ(i){examDraftFromForm();examDraft.questions.splice(i,1);renderExamEditor();}
function saveExam(){
  examDraftFromForm();
  if(!examDraft.title.trim()){toast('הזיני כותרת');return;}
  if(!examDraft.questions.length){toast('הוסיפי לפחות שאלה אחת');return;}
  const emptyIdx=examDraft.questions.findIndex(q=>!String(q.text||'').trim());
  if(emptyIdx>=0){toast('שאלה '+(emptyIdx+1)+' ריקה — מלאי או מחקי אותה');return;}
  const badMc=examDraft.questions.findIndex(q=>q.kind==='mc'&&(!q.options||q.options.length<2));
  if(badMc>=0){toast('לשאלת הבחירה '+(badMc+1)+' צריך לפחות שתי אפשרויות');return;}
  examDraft.questions.forEach(q=>{if(q.kind==='mc')
    q.correct=Math.max(0,Math.min(q.options.length-1,q.correct||0));});
  const tot=examTotal(examDraft),target=+examDraft.totalPoints||100;
  if(tot!==target&&!confirm('סך הנקודות הוא '+tot+' ולא '+target+'. לשמור בכל זאת?'))return;
  const i=state.exams.findIndex(e=>e.id===examDraft.id);
  if(i>=0)state.exams[i]=examDraft;else state.exams.unshift(examDraft);
  examDraft=null;save();closeModal();toast('המבחן נשמר ✓');render();
}
function deleteExam(id){
  if(!confirm('למחוק את המבחן?'))return;
  state.exams=state.exams.filter(e=>e.id!==id);save();render();
}
function duplicateExam(id){
  const ex=examById(id);if(!ex)return;
  const copy=JSON.parse(JSON.stringify(ex));
  copy.id=uid();copy.title=ex.title+' (עותק)';
  state.exams.unshift(copy);save();render();toast('שוכפל ✓');
}
function assignExam(id){
  const ex=examById(id);if(!ex)return;
  showModal('<h2 style="margin-top:0">שיוך מבחן — '+esc(ex.title)+'</h2>'+
   '<label class="f">תלמיד/ה מהמאגר</label><select id="as_student"><option value="">— כיתה שלמה / ללא שיוך —</option>'+
   state.students.map(s=>'<option value="'+esc(s.name)+'"'+(ex.assignedTo===s.name?' selected':'')+'>'+esc(s.name)+' (כיתה '+GRADE_NAMES[s.grade]+')</option>').join('')+'</select>'+
   '<label class="f">או שם חופשי (כיתה/קבוצה)</label><input id="as_free" value="'+esc(ex.assignedTo||'')+'">'+
   '<div class="row" style="margin-top:14px"><button class="btn grow" onclick="doAssignExam(\''+id+'\')">שמור שיוך</button>'+
   '<button class="btn ghost" onclick="closeModal()">ביטול</button></div>',{kind:'assignExam'});
}
function doAssignExam(id){
  const ex=examById(id);if(!ex)return;
  ex.assignedTo=$('#as_student').value||$('#as_free').value.trim();
  save();closeModal();toast('שויך ✓');render();
}
function examPrintHtml(ex,version,teacher){
  const qs=examVersionQuestions(ex,version);
  let h='<h1 style="text-align:center">'+esc(ex.title)+' — גרסה '+version+'</h1>'+
   '<p style="text-align:center">לשון · כיתה '+GRADE_NAMES[ex.grade]+' · '+esc(ex.skill)+' · רמה: '+esc(ex.level)+
   (ex.duration?' · זמן: '+ex.duration+' דקות':'')+' · סך הכול: '+examTotal(ex)+' נקודות</p>'+
   '<p>שם התלמיד/ה: ______________________ &nbsp; כיתה: ______ &nbsp; תאריך: ____________</p><hr>';
  if(ex.textTitle||ex.textBody){
    h+='<h2>'+esc(ex.textTitle||'הטקסט')+'</h2>'+
     '<div style="font-size:19px;line-height:1.95;white-space:pre-wrap">'+esc(ex.textBody||'(הטקסט מצורף בנפרד)')+'</div>'+
     (ex.textSource?'<p class="mut small">מקור: '+esc(ex.textSource)+'</p>':'')+'<hr>';
  }
  h+=qs.map((q,i)=>{
    let s='<div style="margin:18px 0"><p><b>'+(i+1)+'. ('+q.points+' נקודות) ['+esc(q.type)+']</b> '+esc(q.text)+'</p>';
    if(q.kind==='mc'&&q.options){
      s+=q.options.map((o,j)=>'<p style="margin:4px 18px">'+'אבגדהוזחטי'[j]||(j+1)+'. '+esc(o)+
        (teacher&&j===q.correct?' <b>✔</b>':'')+'</p>').join('');
    }else if(!teacher){
      s+='<p style="border-bottom:1px solid #999;height:34px"></p><p style="border-bottom:1px solid #999;height:34px"></p>';
    }
    if(teacher){
      s+='<div class="alert"><b>מפתח:</b> '+esc(q.answer||'—')+
       (q.rubric?'<br><b>מחוון:</b> '+esc(q.rubric):'')+'</div>';
    }
    return s+'</div>';
  }).join('');
  if(teacher){
    const rub=rubricById(ex.skill==='הבעה בכתב'?'rub-story':'rub-reading');
    if(rub)h+='<hr>'+rubricPrintHtml(rub,null);
  }
  h+='<p style="text-align:center;margin-top:24px">בהצלחה! 🌸</p>';
  return h;
}
function printExam(id,version,teacher){
  const ex=examById(id);if(!ex)return;
  showPrint(examPrintHtml(ex,version,teacher),ex.title+' גרסה '+version+(teacher?' למורה':''));
}
function examText(ex,version,teacher){
  const qs=examVersionQuestions(ex,version||'A');
  let t='📝 '+ex.title+' — גרסה '+(version||'A')+'\nלשון · כיתה '+GRADE_NAMES[ex.grade]+' · '+ex.skill+
   (ex.duration?' · '+ex.duration+' דקות':'')+' · '+examTotal(ex)+' נקודות\n';
  if(ex.textTitle)t+='\n📖 '+ex.textTitle+'\n'+(ex.textBody||'')+'\n';
  qs.forEach((q,i)=>{
    t+='\n'+(i+1)+'. ('+q.points+' נק׳) '+q.text;
    if(q.kind==='mc'&&q.options)t+='\n'+q.options.map((o,j)=>'   '+'אבגדהוזחטי'[j]||(j+1)+'. '+o).join('\n');
    if(teacher)t+='\n   🔑 '+q.answer+(q.rubric?'\n   📏 '+q.rubric:'');
    t+='\n';
  });
  return t;
}
function waExam(id){
  const ex=examById(id);if(!ex)return;
  waShare(examText(ex,'A',false));
}
function downloadExam(id){
  const ex=examById(id);if(!ex)return;
  const text=examText(ex,'A',false)+'\n\n———— גרסה ב׳ ————\n'+examText(ex,'B',false)+
   '\n\n———— למורה: מפתח ומחוון ————\n'+examText(ex,'A',true);
  const b=bridge();
  if(b&&b.saveTextFile){
    const r=b.saveTextFile('lashon-exam.txt','text/plain',btoa(unescape(encodeURIComponent(text))));
    toast(r&&String(r).startsWith('ok')?'המבחן נשמר בהורדות ✓':'השמירה נכשלה');
  }else{
    const a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob([text],{type:'text/plain;charset=utf-8'}));
    a.download='exam.txt';a.click();toast('המבחן הורד ✓');
  }
}

/* ---------- Gemini: בדיקת מבחן סרוק ---------- */
function geminiSettings(){
  const s=state.settings;
  showModal('<h2 style="margin-top:0">🤖 בדיקת מבחנים עם Gemini</h2>'+
   '<p class="mut">עם מפתח אישי שלך, האפליקציה קוראת את כתב היד מהצילום ובודקת מול מפתח התשובות והמחוון. התוצאה היא <b>טיוטה</b> — את מאשרת או מתקנת כל ציון לפני שמירה.</p>'+
   '<div class="alert">🔐 המפתח נשמר רק במכשיר הזה, לא נשלח לאף אחד ולא נכנס לגיבוי. לעולם אל תשלחי אותו בוואטסאפ או בצילום מסך. אם נחשף — מחקי אותו ב־Google AI Studio והנפיקי חדש. שימי לב: צילומי מבחנים של תלמידים נשלחים לגוגל לצורך הבדיקה — השתמשי רק אם זה מקובל בבית הספר ועל ההורים.</div>'+
   '<label class="f">מפתח Gemini API אישי</label>'+
   '<input id="gm_key" type="password" dir="ltr" style="text-align:left" value="'+esc(s.geminiKey||'')+'" placeholder="הדביקי כאן את המפתח שלך">'+
   '<label class="f">מודל</label><select id="gm_model">'+
   GEMINI_MODELS.map(m=>'<option value="'+m[0]+'"'+((s.geminiModel||'gemini-3.5-flash-lite')===m[0]?' selected':'')+'>'+m[1]+'</option>').join('')+'</select>'+
   '<p class="mut small">מפתח חינמי מנפיקים ב־Google AI Studio. בלי מפתח אפשר לבדוק ידנית עם מחוון לצד הצילום.</p>'+
   '<div class="row" style="margin-top:14px"><button class="btn grow" onclick="saveGemini()">שמור</button>'+
   (s.geminiKey?'<button class="btn danger" onclick="state.settings.geminiKey=\'\';save();closeModal();toast(\'המפתח נמחק\');render()">מחק מפתח</button>':'')+
   '<button class="btn ghost" onclick="closeModal()">סגור</button></div>',{kind:'geminiSettings'});
}
function saveGemini(){
  state.settings.geminiKey=$('#gm_key').value.trim();
  state.settings.geminiModel=$('#gm_model').value;
  save();closeModal();toast(state.settings.geminiKey?'Gemini חובר ✓':'נשמר בלי מפתח');render();
}
async function geminiGrade(ex,images,version){
  const key=state.settings.geminiKey;
  if(!key)throw new Error('אין מפתח Gemini');
  const model=state.settings.geminiModel||'gemini-3.5-flash-lite';
  const versionQs=examVersionQuestions(ex,version||'A');
  const qs=versionQs.map((q,i)=>({n:i+1,type:q.type,kind:q.kind,points:+q.points||0,
    text:q.text,options:q.options||undefined,correctOption:q.kind==='mc'?(q.correct||0)+1:undefined,
    answerKey:q.answer||'',rubric:q.rubric||''}));
  const prompt='את בודקת מבחן בלשון עברית לכיתה '+GRADE_NAMES[ex.grade]+' (רמה: '+ex.level+'). '+
   'בתמונות: מבחן פתור בכתב יד של תלמיד/ה. קראי את התשובות ובדקי מול המפתח והמחוון. '+
   'היי הוגנת ומעודדת, תני ניקוד חלקי לפי המחוון, ואל תמציאי תשובות שלא נראות בתמונה — אם לא קריא, צייני זאת. '+
   'החזירי JSON בלבד במבנה: {"perQuestion":[{"n":1,"studentAnswer":"מה כתב התלמיד","score":0,"max":10,"comment":"הערה קצרה","errorType":"אחד מסוגי הטעויות או ריק"}],'+
   '"feedback":"משוב חם ומעודד לתלמיד בעברית, 2-3 משפטים","strengths":["..."],"toImprove":["..."]}\n'+
   'סוגי טעויות אפשריים: '+ERROR_TYPES.join(', ')+'.\n'+
   'מיומנות: '+ex.skill+' · גרסה '+(version||'A')+' (סדר השאלות והאפשרויות כפי שמופיע בגרסה זו)\n'+
   (ex.textBody?'הטקסט:\n'+ex.textBody+'\n':'')+
   'שאלות ומפתח:\n'+JSON.stringify(qs,null,1);
  const parts=[{text:prompt}].concat(images.map(im=>({inlineData:{mimeType:im.mime,data:im.data}})));
  const call=async m=>{
    const r=await fetch('https://generativelanguage.googleapis.com/v1beta/models/'+encodeURIComponent(m)+':generateContent',{
      method:'POST',headers:{'Content-Type':'application/json','x-goog-api-key':key},
      body:JSON.stringify({contents:[{parts:parts}],
        generationConfig:{responseMimeType:'application/json',temperature:0.2}})});
    if(!r.ok){
      let msg='Gemini החזיר שגיאה '+r.status;
      if(r.status===400)msg='הבקשה נדחתה (400) — בדקי את המפתח והמודל';
      if(r.status===403)msg='המפתח נדחה (403) — בדקי שהמפתח תקף';
      if(r.status===404)msg='המודל לא נמצא (404)';
      if(r.status===429)msg='חרגת מהמכסה החינמית (429) — נסי מאוחר יותר';
      throw new Error(msg);
    }
    const data=await r.json();
    const text=((data.candidates||[])[0]||{}).content&&data.candidates[0].content.parts
      ?data.candidates[0].content.parts.map(p=>p.text||'').join(''):'';
    if(!text)throw new Error('Gemini לא החזיר תוצאה');
    return JSON.parse(text.replace(/```json|```/g,'').trim());
  };
  try{return await call(model);}
  catch(e){
    if(/404/.test(e.message)&&model!=='gemini-3.5-flash-lite'){
      state.settings.geminiModel='gemini-3.5-flash-lite';save();
      return call('gemini-3.5-flash-lite');
    }
    throw e;
  }
}

/* ---------- סריקה ובדיקה ---------- */
let gradeDraft=null;
function gradeStart(examId){
  if(!state.exams.length){toast('צרי קודם מבחן');return;}
  gradeDraft={examId:examId||state.exams[0].id,studentId:'',studentName:'',images:[],result:null,manual:false,version:'A'};
  renderGradeStart();
}
function renderGradeStart(){
  const g=gradeDraft;if(!g)return;
  showModal('<h2 style="margin-top:0">📷 סריקת מבחן ובדיקה</h2>'+
   '<label class="f">מבחן</label><select id="gr_exam" onchange="gradeDraft.examId=this.value">'+
   state.exams.map(e=>'<option value="'+e.id+'"'+(g.examId===e.id?' selected':'')+'>'+esc(e.title)+' (כיתה '+GRADE_NAMES[e.grade]+', '+examTotal(e)+' נק׳)</option>').join('')+'</select>'+
   '<label class="f">גרסת המבחן שהתלמיד/ה פתר/ה</label><select id="gr_version" onchange="gradeDraft.version=this.value">'+
   '<option value="A"'+(g.version!=='B'?' selected':'')+'>גרסה א׳</option>'+
   '<option value="B"'+(g.version==='B'?' selected':'')+'>גרסה ב׳ (סדר שאלות ואפשרויות שונה)</option></select>'+
   '<label class="f">תלמיד/ה</label><select id="gr_student" onchange="gradeDraft.studentId=this.value;gradeDraft.studentName=this.options[this.selectedIndex].text">'+
   '<option value="">— בחרי מהמאגר או כתבי שם —</option>'+
   state.students.map(s=>'<option value="'+s.id+'"'+(g.studentId===s.id?' selected':'')+'>'+esc(s.name)+'</option>').join('')+'</select>'+
   '<label class="f">שם (אם לא במאגר)</label><input id="gr_name" value="'+esc(g.studentName||'')+'" placeholder="שם התלמיד/ה">'+
   '<h3>צילומי המבחן הפתור ('+g.images.length+' עמודים)</h3>'+
   '<div class="row"><label class="btn small terra" style="cursor:pointer">📷 צילום עמוד<input type="file" accept="image/*" capture="environment" hidden onchange="gradeAddImages(this)"></label>'+
   '<label class="btn small" style="cursor:pointer">🖼️ מהגלריה (אפשר כמה)<input type="file" accept="image/*" multiple hidden onchange="gradeAddImages(this)"></label></div>'+
   (g.images.length?'<div class="row" style="margin-top:10px">'+g.images.map((im,i)=>
     '<span style="position:relative"><img src="data:'+im.mime+';base64,'+im.data+'" style="width:92px;height:120px;object-fit:cover;border-radius:10px;border:1px solid var(--line)">'+
     '<button class="iconbtn" style="position:absolute;top:2px;left:2px;padding:2px 7px" onclick="gradeDraft.images.splice('+i+',1);renderGradeStart()">✕</button></span>').join('')+'</div>'
    :'<p class="mut">צלמי כל עמוד בנפרד, באור טוב וישר מלמעלה.</p>')+
   '<div class="row" style="margin-top:16px">'+
   (state.settings.geminiKey
     ?'<button class="btn terra grow" id="gr_ai_btn" onclick="gradeWithAi()">🤖 בדוק עם Gemini</button>'
     :'<button class="btn ghost grow" onclick="geminiSettings()">🤖 חברי Gemini לבדיקה אוטומטית</button>')+
   '<button class="btn grow" onclick="gradeManual()">✍️ בדיקה ידנית עם מחוון</button></div>'+
   '<p class="mut small">בדיקת AI היא טיוטה בלבד — את מאשרת או מתקנת כל ציון לפני שמירה. בלי מפתח, הבדיקה הידנית מציגה את הצילום לצד המחוון.</p>'+
   '<div class="row"><button class="btn ghost" onclick="gradeDraft=null;closeModal();render()">ביטול</button></div>',{kind:'gradeStart'});
}
function gradeSyncForm(){
  const ex=$('#gr_exam');if(ex)gradeDraft.examId=ex.value;
  const ver=$('#gr_version');if(ver)gradeDraft.version=ver.value;
  const st=$('#gr_student');if(st&&st.value){gradeDraft.studentId=st.value;}
  const nm=$('#gr_name');if(nm&&nm.value.trim())gradeDraft.studentName=nm.value.trim();
  if(gradeDraft.studentId){
    const s=state.students.find(x=>x.id===gradeDraft.studentId);
    if(s)gradeDraft.studentName=s.name;
  }
}
async function gradeAddImages(input){
  gradeSyncForm();
  const files=[...(input.files||[])];
  for(const f of files){
    const dataUrl=await new Promise((res,rej)=>{const r=new FileReader();
      r.onload=()=>res(r.result);r.onerror=rej;r.readAsDataURL(f);});
    const shrunk=await shrinkImage(dataUrl,1400);
    gradeDraft.images.push({mime:'image/jpeg',data:shrunk.split(',')[1]});
  }
  input.value='';renderGradeStart();
}
function shrinkImage(dataUrl,maxSide){
  return new Promise(res=>{
    const img=new Image();
    img.onload=()=>{
      const scale=Math.min(1,maxSide/Math.max(img.width,img.height));
      if(scale>=1&&dataUrl.startsWith('data:image/jpeg'))return res(dataUrl);
      const c=document.createElement('canvas');
      c.width=Math.round(img.width*scale);c.height=Math.round(img.height*scale);
      c.getContext('2d').drawImage(img,0,0,c.width,c.height);
      res(c.toDataURL('image/jpeg',0.85));
    };
    img.onerror=()=>res(dataUrl);
    img.src=dataUrl;
  });
}
async function gradeWithAi(){
  gradeSyncForm();
  const ex=examById(gradeDraft.examId);if(!ex)return;
  if(!gradeDraft.images.length){toast('צלמי קודם את המבחן');return;}
  const btn=$('#gr_ai_btn');if(btn){btn.disabled=true;btn.textContent='🤖 קורא ובודק…';}
  try{
    const result=await geminiGrade(ex,gradeDraft.images,gradeDraft.version);
    gradeDraft.result=normalizeGradeResult(ex,result,gradeDraft.version);
    gradeDraft.manual=false;
    renderGradeReview();
  }catch(e){
    toast('הבדיקה נכשלה: '+e.message);
    if(btn){btn.disabled=false;btn.textContent='🤖 בדוק עם Gemini';}
  }
}
function normalizeGradeResult(ex,result,version){
  const per=(result.perQuestion||[]);
  const versionQs=examVersionQuestions(ex,version||'A');
  const rows=versionQs.map((q,pos)=>{
    const r=per.find(p=>+p.n===pos+1)||{};
    const max=+q.points||0;
    return {n:q.origIndex+1,origIndex:q.origIndex,type:q.type,studentAnswer:r.studentAnswer||'',
      score:Math.max(0,Math.min(max,Math.round(+r.score||0))),max:max,
      comment:r.comment||'',errorType:r.errorType||''};
  });
  return {perQuestion:rows,feedback:result.feedback||'',
    strengths:result.strengths||[],toImprove:result.toImprove||[]};
}
function gradeManual(){
  gradeSyncForm();
  const ex=examById(gradeDraft.examId);if(!ex)return;
  gradeDraft.manual=true;
  gradeDraft.result=normalizeGradeResult(ex,{perQuestion:ex.questions.map((q,i)=>({n:i+1,score:0}))},gradeDraft.version);
  renderGradeReview();
}
function gradeTotals(rows){
  const score=rows.reduce((s,r)=>s+(+r.score||0),0);
  const max=rows.reduce((s,r)=>s+(+r.max||0),0);
  return {score:score,max:max,grade:max?Math.round(100*score/max):0};
}
function renderGradeReview(){
  const g=gradeDraft,ex=examById(g.examId);if(!g||!ex)return;
  const rows=g.result.perQuestion,tot=gradeTotals(rows);
  showModal('<h2 style="margin-top:0">'+(g.manual?'✍️ בדיקה ידנית':'🤖 טיוטת בדיקת AI')+' — '+esc(ex.title)+' (גרסה '+(g.version||'A')+')</h2>'+
   '<p class="mut">'+(g.manual?'הזיזי את הסליידרים לפי המחוון, לצד צילום המבחן.':'קראי, תקני ואשרי — הציון הסופי שלך.')+'</p>'+
   '<label class="f">שם התלמיד/ה</label><input id="grv_name" value="'+esc(g.studentName||'')+'">'+
   (g.images.length?'<div class="row">'+g.images.map(im=>
     '<img src="data:'+im.mime+';base64,'+im.data+'" style="width:31%;border-radius:10px;border:1px solid var(--line)">').join('')+'</div>':'')+
   rows.map((r,i)=>{
     const q=ex.questions[r.origIndex!=null?r.origIndex:i];
     return '<div class="doc"><div class="row between"><b>שאלה '+r.n+' ['+esc(r.type)+']</b>'+
      '<span><input type="number" min="0" max="'+r.max+'" value="'+r.score+'" style="width:76px;display:inline-block" '+
      'onchange="gradeSetScore('+i+',this.value)"> / '+r.max+'</span></div>'+
      '<p class="mut small">'+esc(q.text)+'</p>'+
      (r.studentAnswer?'<p>✍️ תשובת התלמיד: '+esc(r.studentAnswer)+'</p>':'')+
      '<p class="mut small">🔑 מפתח: '+esc(q.answer||'—')+(q.rubric?'<br>📏 מחוון: '+esc(q.rubric):'')+'</p>'+
      '<input type="range" min="0" max="'+r.max+'" step="1" value="'+r.score+'" oninput="gradeSetScore('+i+',this.value,true)">'+
      '<label class="f">הערה</label><input value="'+esc(r.comment||'')+'" onchange="gradeDraft.result.perQuestion['+i+'].comment=this.value">'+
      '<label class="f">סוג טעות (אם יש)</label><select onchange="gradeDraft.result.perQuestion['+i+'].errorType=this.value">'+
      '<option value="">— אין —</option>'+ERROR_TYPES.map(t=>'<option'+(r.errorType===t?' selected':'')+'>'+t+'</option>').join('')+
      '</select></div>';
   }).join('')+
   '<div class="card" style="margin:0"><div class="row between"><h3 style="margin:0">ציון: <span id="grv_grade">'+tot.grade+'</span></h3>'+
    '<span class="mut"><span id="grv_score">'+tot.score+'</span>/'+tot.max+' נקודות</span></div>'+
   '<label class="f">משוב לתלמיד/ה</label><textarea id="grv_feedback" rows="3" onchange="gradeDraft.result.feedback=this.value">'+esc(g.result.feedback||'')+'</textarea>'+
   ((g.result.strengths||[]).length?'<p>💪 חוזקות: '+g.result.strengths.map(esc).join(' · ')+'</p>':'')+
   ((g.result.toImprove||[]).length?'<p>🎯 לשיפור: '+g.result.toImprove.map(esc).join(' · ')+'</p>':'')+
   '</div>'+
   '<div class="row" style="margin-top:14px"><button class="btn terra grow" onclick="saveGraded()">💾 אישור ושמירת ציון</button>'+
   '<button class="btn ghost" onclick="renderGradeStart()">חזרה</button></div>',{kind:'gradeReview'});
}
function gradeSetScore(i,val,fromSlider){
  const r=gradeDraft.result.perQuestion[i];
  r.score=Math.max(0,Math.min(r.max,Math.round(+val||0)));
  const tot=gradeTotals(gradeDraft.result.perQuestion);
  const ge=$('#grv_grade'),se=$('#grv_score');
  if(ge)ge.textContent=tot.grade;if(se)se.textContent=tot.score;
  if(fromSlider)renderGradeReviewSoft(i);
}
function renderGradeReviewSoft(i){
  /* עדכון שדה המספר בלי לרנדר הכול מחדש באמצע גרירה */
  const inputs=document.querySelectorAll('#modalRoot input[type=number]');
  if(inputs[i])inputs[i].value=gradeDraft.result.perQuestion[i].score;
}
function saveGraded(){
  const g=gradeDraft,ex=examById(g.examId);if(!g||!ex)return;
  const name=($('#grv_name')||{}).value||g.studentName;
  if(!name||!name.trim()){toast('הזיני שם תלמיד/ה');return;}
  const fb=$('#grv_feedback');if(fb)g.result.feedback=fb.value;
  const tot=gradeTotals(g.result.perQuestion);
  const student=state.students.find(s=>s.id===g.studentId)||state.students.find(s=>s.name===name.trim());
  const record={id:uid(),examId:ex.id,examTitle:ex.title,skill:ex.skill,gradeLevel:ex.grade,
    studentId:student?student.id:'',studentName:name.trim(),
    date:localISO(),version:g.version||'A',
    perQuestion:g.result.perQuestion.slice().sort((a,b)=>a.n-b.n),score:tot.score,max:tot.max,grade:tot.grade,
    feedback:g.result.feedback||'',strengths:g.result.strengths||[],toImprove:g.result.toImprove||[],
    aiUsed:!g.manual,pages:g.images.length};
  state.graded.unshift(record);
  /* רישום סוגי טעויות בתיק התלמיד */
  if(student){
    if(!student.errors)student.errors=[];
    record.perQuestion.forEach(r=>{
      if(r.errorType&&r.score<r.max)
        student.errors.push({date:record.date,type:r.errorType,count:1});
    });
  }
  save();gradeDraft=null;closeKinds(['gradeStart','gradeReview']);
  toast('הציון נשמר: '+record.grade+' ✓');render();
  openGraded(record.id);
}
function gradedById(id){return (state.graded||[]).find(g=>g.id===id)||null;}
function gradedAnalysis(g){
  const byType={};
  g.perQuestion.forEach(r=>{
    if(!byType[r.type])byType[r.type]={score:0,max:0};
    byType[r.type].score+=+r.score||0;byType[r.type].max+=+r.max||0;
  });
  return byType;
}
function openGraded(id){
  const g=gradedById(id);if(!g)return;
  const byType=gradedAnalysis(g);
  const student=state.students.find(s=>s.id===g.studentId);
  showModal('<h2 style="margin-top:0">'+esc(g.studentName)+' — '+esc(g.examTitle)+'</h2>'+
   '<div class="kpi"><div class="box"><div class="v">'+g.grade+'</div><div class="k">ציון</div></div>'+
   '<div class="box"><div class="v">'+g.score+'/'+g.max+'</div><div class="k">נקודות</div></div>'+
   '<div class="box"><div class="v">'+esc(g.date)+'</div><div class="k">'+(g.aiUsed?'נבדק בסיוע AI, אושר על ידך':'נבדק ידנית')+'</div></div></div>'+
   '<h3>ניתוח לפי סוג שאלה</h3>'+
   Object.entries(byType).map(([t,v])=>{
     const pct=v.max?Math.round(100*v.score/v.max):0;
     return '<div class="row"><span style="width:140px">'+esc(t)+'</span>'+
      '<div class="progress" style="flex:1"><div style="width:'+pct+'%"></div></div><b>'+v.score+'/'+v.max+'</b></div>';
   }).join('')+
   g.perQuestion.map(r=>'<p><b>שאלה '+r.n+'</b> ['+esc(r.type)+'] '+r.score+'/'+r.max+
     (r.comment?' — '+esc(r.comment):'')+(r.errorType?' <span class="badge terra">'+esc(r.errorType)+'</span>':'')+'</p>').join('')+
   (g.feedback?'<div class="alert">💬 '+esc(g.feedback)+'</div>':'')+
   ((g.strengths||[]).length?'<p>💪 חוזקות: '+g.strengths.map(esc).join(' · ')+'</p>':'')+
   ((g.toImprove||[]).length?'<p>🎯 לשיפור: '+g.toImprove.map(esc).join(' · ')+'</p>':'')+
   '<div class="row" style="margin-top:14px">'+
   '<button class="btn terra grow" onclick="waGraded(\''+g.id+'\',\'parent\')">💬 ציון להורה</button>'+
   '<button class="iconbtn" onclick="waGraded(\''+g.id+'\',\'student\')">💬 לתלמיד</button>'+
   '<button class="iconbtn" onclick="printGraded(\''+g.id+'\')">🖨️ סיכום בדיקה</button>'+
   (student?'<button class="iconbtn" onclick="tahiModal(\''+student.id+'\')">🎯 תח״י</button>':'')+
   '<button class="iconbtn" onclick="deleteGraded(\''+g.id+'\')">מחק</button>'+
   '<button class="btn ghost" onclick="closeModal();render()">סגור</button></div>',{kind:'graded'});
}
function gradedText(g){
  let t='📝 '+g.studentName+' — '+g.examTitle+'\nציון: '+g.grade+' ('+g.score+'/'+g.max+' נקודות) · '+g.date+'\n';
  if(g.feedback)t+='\n💬 '+g.feedback+'\n';
  if((g.strengths||[]).length)t+='💪 חוזקות: '+g.strengths.join(' · ')+'\n';
  if((g.toImprove||[]).length)t+='🎯 לשיפור: '+g.toImprove.join(' · ')+'\n';
  return t;
}
function waGraded(id,who){
  const g=gradedById(id);if(!g)return;
  const s=state.students.find(x=>x.id===g.studentId);
  const phone=s?(who==='parent'?s.parentPhone:(s.waPhone||s.parentPhone)):'';
  if(phone)waTo(phone,'שלום 🌸\n'+gradedText(g));
  else waShare(gradedText(g));
}
function printGraded(id){
  const g=gradedById(id);if(!g)return;
  const byType=gradedAnalysis(g);
  showPrint('<h1>סיכום בדיקת מבחן — '+esc(g.studentName)+'</h1>'+
   '<p>'+esc(g.examTitle)+' · '+esc(g.date)+' · ציון: <b>'+g.grade+'</b> ('+g.score+'/'+g.max+')</p>'+
   '<h3>לפי סוג שאלה</h3><table><tr><th>סוג</th><th>נקודות</th></tr>'+
   Object.entries(byType).map(([t,v])=>'<tr><td>'+esc(t)+'</td><td>'+v.score+'/'+v.max+'</td></tr>').join('')+'</table>'+
   '<h3>לפי שאלה</h3>'+g.perQuestion.map(r=>'<p><b>שאלה '+r.n+'</b> ['+esc(r.type)+'] '+r.score+'/'+r.max+
     (r.studentAnswer?'<br>תשובת התלמיד: '+esc(r.studentAnswer):'')+
     (r.comment?'<br>'+esc(r.comment):'')+'</p>').join('')+
   (g.feedback?'<h3>משוב</h3><p>'+esc(g.feedback)+'</p>':'')+
   ((g.strengths||[]).length?'<p>חוזקות: '+g.strengths.map(esc).join(' · ')+'</p>':'')+
   ((g.toImprove||[]).length?'<p>לשיפור: '+g.toImprove.map(esc).join(' · ')+'</p>':''),
   'בדיקה '+g.studentName);
}
function deleteGraded(id){
  if(!confirm('למחוק את רשומת הבדיקה?'))return;
  const rec=gradedById(id);
  state.graded=state.graded.filter(g=>g.id!==id);save();closeModal();render();
  const top=modalStack[modalStack.length-1];
  if(top&&top.kind==='studentExams'&&rec&&rec.studentId)studentExams(rec.studentId);
}
function studentExams(studentId){
  const s=state.students.find(x=>x.id===studentId);if(!s)return;
  const mine=(state.graded||[]).filter(g=>g.studentId===studentId||g.studentName===s.name);
  const avg=mine.length?Math.round(mine.reduce((a,g)=>a+g.grade,0)/mine.length):null;
  showModal('<h2 style="margin-top:0">📝 מבחנים וציונים — '+esc(s.name)+'</h2>'+
   (avg!=null?'<p>ממוצע: <b>'+avg+'</b> · '+mine.length+' מבחנים</p>':'<p class="mut">עדיין אין מבחנים שנבדקו.</p>')+
   (mine.length?'<h3>מגמה</h3>'+mine.slice().reverse().map(g=>
     '<div class="row"><span style="width:110px">'+esc(g.date)+'</span>'+
     '<div class="progress" style="flex:1"><div style="width:'+g.grade+'%"></div></div><b>'+g.grade+'</b></div>').join(''):'')+
   mine.map(g=>'<div class="row between" style="border-bottom:1px solid var(--line);padding:8px 0">'+
     '<span><b>'+esc(g.examTitle)+'</b> <span class="mut small">'+esc(g.date)+' · '+esc(g.skill)+'</span></span>'+
     '<span><b>'+g.grade+'</b> <button class="iconbtn" onclick="openGraded(\''+g.id+'\')">פתח</button></span></div>').join('')+
   '<div class="row" style="margin-top:14px"><button class="btn terra grow" onclick="gradeStartForStudent(\''+studentId+'\')">📷 סרוק ובדוק מבחן</button>'+
   '<button class="btn ghost" onclick="closeModal();render()">סגור</button></div>',{kind:'studentExams'});
}
function gradeStartForStudent(studentId){
  const s=state.students.find(x=>x.id===studentId);
  gradeStart(null);
  if(gradeDraft&&s){gradeDraft.studentId=s.id;gradeDraft.studentName=s.name;renderGradeStart();}
}

/* ---------- תח״י: תוכנית חינוכית יחידנית ---------- */
function tahiOf(studentId){
  if(!state.tahi)state.tahi={};
  if(!state.tahi[studentId])state.tahi[studentId]={goals:[],evals:[]};
  return state.tahi[studentId];
}
function tahiEvidence(student,goal){
  const ev=[];
  (state.graded||[]).filter(g=>g.studentId===student.id||g.studentName===student.name)
    .forEach(g=>{
      const relevant=g.skill===goal.domain||goal.domain==='הבנת הנקרא'&&g.skill==='הבנת הנקרא'||
        goal.domain==='כתיבה'&&g.skill==='הבעה בכתב'||goal.domain==='הבעה'&&g.skill==='הבעה בכתב';
      if(relevant)ev.push({date:g.date,kind:'מבחן',text:g.examTitle+' — ציון '+g.grade,score:g.grade});
    });
  if(goal.domain==='קריאה'&&(student.fluency||[]).length){
    student.fluency.slice(0,5).forEach(f=>ev.push({date:f.date,kind:'שטף קריאה',
      text:f.wpm+' מילים לדקה, דיוק '+f.acc+'%',score:f.acc}));
  }
  const hw=student.homework||[];
  if(hw.length){
    const done=hw.filter(x=>x.done).length;
    ev.push({date:localISO(),kind:'שיעורי בית',
      text:done+'/'+hw.length+' הושלמו',score:Math.round(100*done/hw.length)});
  }
  return ev.sort((a,b)=>String(b.date).localeCompare(String(a.date)));
}
function tahiProgress(goal,evidence){
  const scored=evidence.filter(e=>e.score!=null);
  if(!scored.length)return {status:'טרם נמדד',pct:0,latest:null};
  const latest=scored[0].score;
  const base=+goal.baseline||0,target=+goal.target||100;
  let pct;
  if(target>base)pct=Math.round(100*(latest-base)/(target-base));
  else pct=latest>=target?100:Math.round(100*latest/Math.max(1,target));
  pct=Math.max(0,Math.min(100,pct));
  const status=latest>=target?'הושג':(pct>=40?'בהתקדמות':'טרם הושג');
  return {status:status,pct:pct,latest:latest};
}
function tahiModal(studentId){
  const s=state.students.find(x=>x.id===studentId);if(!s)return;
  const t=tahiOf(studentId);
  showModal('<h2 style="margin-top:0">🎯 תח״י — '+esc(s.name)+'</h2>'+
   '<p class="mut">תוכנית חינוכית יחידנית: מטרות לפי תחום, קו בסיס ויעד, מדידה ממבחנים, שיעורי בית ושטף קריאה, והערכת התקדמות עם ראיות. הכלי תומך בשיקול הדעת שלך — אינו קביעה רשמית.</p>'+
   (t.goals.length?t.goals.map((goal,i)=>{
     const ev=tahiEvidence(s,goal),prog=tahiProgress(goal,ev);
     const badge=prog.status==='הושג'?'ok':prog.status==='בהתקדמות'?'gold':'terra';
     return '<div class="doc"><div class="row between"><h3>'+esc(goal.domain)+': '+esc(goal.text)+'</h3>'+
      '<span class="badge '+badge+'">'+prog.status+'</span></div>'+
      '<p class="mut small">קו בסיס: '+esc(goal.baseline)+' · יעד: '+esc(goal.target)+
      (prog.latest!=null?' · מדידה אחרונה: '+prog.latest:'')+' · מדידה: '+esc(goal.method||'מבחנים')+
      (goal.due?' · עד '+esc(goal.due):'')+'</p>'+
      '<div class="progress"><div style="width:'+prog.pct+'%"></div></div>'+
      (ev.length?'<p class="mut small" style="margin-top:8px">ראיות: '+ev.slice(0,4).map(e=>esc(e.date)+' '+esc(e.kind)+': '+esc(e.text)).join(' · ')+'</p>'
       :'<p class="mut small">אין ראיות עדיין — בדקי מבחן או רשמי שטף/שיעורי בית.</p>')+
      '<div class="acts"><button class="iconbtn" onclick="tahiEvalGoal(\''+studentId+'\','+i+')">📋 הערכת התקדמות</button>'+
      '<button class="iconbtn" onclick="tahiEditGoal(\''+studentId+'\','+i+')">✏️ עריכה</button>'+
      '<button class="iconbtn" onclick="tahiDeleteGoal(\''+studentId+'\','+i+')">מחק</button></div></div>';
   }).join(''):'<p class="mut">עדיין אין מטרות תח״י. הוסיפי את הראשונה.</p>')+
   '<div class="row" style="margin-top:12px"><button class="btn grow" onclick="tahiEditGoal(\''+studentId+'\',-1)">＋ מטרה חדשה</button>'+
   '<button class="btn terra grow" onclick="tahiReport(\''+studentId+'\')">🖨️ דוח תח״י תקופתי</button>'+
   '<button class="iconbtn" onclick="waTahi(\''+studentId+'\')">💬 וואטסאפ</button>'+
   '<button class="btn ghost" onclick="closeModal();render()">סגור</button></div>',{kind:'tahi'});
}
function tahiEditGoal(studentId,idx){
  const s=state.students.find(x=>x.id===studentId);if(!s)return;
  const t=tahiOf(studentId);
  const goal=idx>=0?t.goals[idx]:{domain:'הבנת הנקרא',text:'',baseline:'',target:80,method:'מבחנים',due:''};
  showModal('<h2 style="margin-top:0">'+(idx>=0?'עריכת מטרה':'מטרת תח״י חדשה')+' — '+esc(s.name)+'</h2>'+
   '<label class="f">תחום</label><select id="th_domain">'+
   TAHI_DOMAINS.map(d=>'<option'+(goal.domain===d?' selected':'')+'>'+d+'</option>').join('')+'</select>'+
   '<label class="f">המטרה</label><textarea id="th_text" rows="2" placeholder="למשל: יענה על שאלות איתור מידע בדיוק של 80% לפחות">'+esc(goal.text)+'</textarea>'+
   '<div class="grid2"><div><label class="f">קו בסיס (ציון/מדידה)</label><input id="th_base" type="number" value="'+esc(goal.baseline)+'"></div>'+
   '<div><label class="f">יעד</label><input id="th_target" type="number" value="'+esc(goal.target)+'"></div></div>'+
   '<div class="grid2"><div><label class="f">אופן מדידה</label><select id="th_method">'+
   ['מבחנים','שטף קריאה','שיעורי בית','תצפית','מחוון'].map(m=>'<option'+(goal.method===m?' selected':'')+'>'+m+'</option>').join('')+'</select></div>'+
   '<div><label class="f">תאריך יעד</label><input id="th_due" type="date" value="'+esc(goal.due||'')+'"></div></div>'+
   '<div class="row" style="margin-top:14px"><button class="btn grow" onclick="tahiSaveGoal(\''+studentId+'\','+idx+')">שמור מטרה</button>'+
   '<button class="btn ghost" onclick="tahiModal(\''+studentId+'\')">ביטול</button></div>',{kind:'tahiEdit'});
}
function tahiSaveGoal(studentId,idx){
  const t=tahiOf(studentId);
  const goal={domain:$('#th_domain').value,text:$('#th_text').value.trim(),
    baseline:$('#th_base').value,target:+$('#th_target').value||80,
    method:$('#th_method').value,due:$('#th_due').value};
  if(!goal.text){toast('הזיני נוסח מטרה');return;}
  if(idx>=0)t.goals[idx]=goal;else t.goals.push(goal);
  save();toast('המטרה נשמרה ✓');tahiModal(studentId);
}
function tahiDeleteGoal(studentId,idx){
  if(!confirm('למחוק את המטרה?'))return;
  tahiOf(studentId).goals.splice(idx,1);save();tahiModal(studentId);
}
function tahiNextSteps(goal,prog){
  if(prog.status==='הושג')return 'להעלות את רמת האתגר ולקבוע מטרת המשך בתחום '+goal.domain+'.';
  if(prog.status==='בהתקדמות')return 'להמשיך בתרגול ממוקד ב'+goal.domain+', לחזק עם משימות קצרות ומשוב מיידי, ולמדוד שוב בעוד 3–4 שבועות.';
  if(prog.status==='טרם נמדד')return 'לבצע מדידת בסיס (מבחן/שטף) כדי לקבוע נקודת פתיחה למטרה.';
  return 'לפרק את המטרה לצעדים קטנים, להגביר תמיכה (הדגמה, מחוון, זמן נוסף) ולבדוק התאמות נוספות.';
}
function tahiEvalGoal(studentId,idx){
  const s=state.students.find(x=>x.id===studentId);if(!s)return;
  const goal=tahiOf(studentId).goals[idx];if(!goal)return;
  const ev=tahiEvidence(s,goal),prog=tahiProgress(goal,ev);
  showModal('<h2 style="margin-top:0">📋 הערכת התקדמות — '+esc(s.name)+'</h2>'+
   '<p><b>'+esc(goal.domain)+':</b> '+esc(goal.text)+'</p>'+
   '<div class="kpi"><div class="box"><div class="v">'+esc(goal.baseline||'—')+'</div><div class="k">קו בסיס</div></div>'+
   '<div class="box"><div class="v">'+(prog.latest!=null?prog.latest:'—')+'</div><div class="k">מדידה אחרונה</div></div>'+
   '<div class="box"><div class="v">'+esc(goal.target)+'</div><div class="k">יעד</div></div>'+
   '<div class="box"><div class="v">'+prog.pct+'%</div><div class="k">'+prog.status+'</div></div></div>'+
   '<div class="progress"><div style="width:'+prog.pct+'%"></div></div>'+
   '<h3>ראיות</h3>'+(ev.length?ev.map(e=>'<p><b>'+esc(e.date)+'</b> · '+esc(e.kind)+': '+esc(e.text)+'</p>').join('')
     :'<p class="mut">אין ראיות עדיין.</p>')+
   '<label class="f">הערכת המורה</label><textarea id="th_eval" rows="3" placeholder="מה השתנה, מה עבד, מה עדיין קשה…"></textarea>'+
   '<label class="f">צעדים הבאים (מוצע — אפשר לערוך)</label><textarea id="th_next" rows="3">'+esc(tahiNextSteps(goal,prog))+'</textarea>'+
   '<div class="row" style="margin-top:14px"><button class="btn grow" onclick="tahiSaveEval(\''+studentId+'\','+idx+')">💾 שמור הערכה</button>'+
   '<button class="btn ghost" onclick="tahiModal(\''+studentId+'\')">חזרה</button></div>',{kind:'tahiEval'});
}
function tahiSaveEval(studentId,idx){
  const s=state.students.find(x=>x.id===studentId);if(!s)return;
  const t=tahiOf(studentId),goal=t.goals[idx];
  const prog=tahiProgress(goal,tahiEvidence(s,goal));
  t.evals.unshift({date:localISO(),domain:goal.domain,goal:goal.text,
    status:prog.status,pct:prog.pct,latest:prog.latest,
    evaluation:$('#th_eval').value,nextSteps:$('#th_next').value});
  save();toast('ההערכה נשמרה ✓');tahiModal(studentId);
}
function tahiReportHtml(s){
  const t=tahiOf(s.id);
  let h='<h1>דוח תח״י תקופתי — '+esc(s.name)+'</h1>'+
   '<p>כיתה '+GRADE_NAMES[s.grade]+' · רמה: '+esc(s.level)+(s.school?' · '+esc(s.school):'')+
   ' · '+new Date().toLocaleDateString('he-IL')+'</p>'+
   (s.goals?'<p><b>מטרות כלליות:</b> '+esc(s.goals)+'</p>':'')+
   (s.difficulties?'<p><b>מוקדי עבודה:</b> '+esc(s.difficulties)+'</p>':'');
  h+='<h2>מטרות והתקדמות</h2>';
  if(!t.goals.length)h+='<p>לא הוגדרו מטרות.</p>';
  h+=t.goals.map(goal=>{
    const ev=tahiEvidence(s,goal),prog=tahiProgress(goal,ev);
    return '<div style="border:1px solid #ccc;border-radius:12px;padding:12px;margin:10px 0">'+
     '<p><b>'+esc(goal.domain)+':</b> '+esc(goal.text)+'</p>'+
     '<p>קו בסיס: '+esc(goal.baseline||'—')+' · מדידה אחרונה: '+(prog.latest!=null?prog.latest:'—')+
     ' · יעד: '+esc(goal.target)+' · <b>'+prog.status+'</b> ('+prog.pct+'%)</p>'+
     (ev.length?'<p>ראיות: '+ev.slice(0,5).map(e=>esc(e.date)+' '+esc(e.kind)+': '+esc(e.text)).join(' · ')+'</p>':'')+
     '<p>צעדים הבאים: '+esc(tahiNextSteps(goal,prog))+'</p></div>';
  }).join('');
  if(t.evals.length){
    h+='<h2>הערכות קודמות</h2>'+t.evals.map(e=>'<p><b>'+esc(e.date)+'</b> · '+esc(e.domain)+': '+esc(e.goal)+
     ' — '+esc(e.status)+' ('+e.pct+'%)'+(e.evaluation?'<br>'+esc(e.evaluation):'')+
     (e.nextSteps?'<br>צעדים הבאים: '+esc(e.nextSteps):'')+'</p>').join('');
  }
  const mine=(state.graded||[]).filter(g=>g.studentId===s.id||g.studentName===s.name);
  if(mine.length)h+='<h2>ציוני מבחנים</h2>'+mine.map(g=>'<p><b>'+esc(g.date)+'</b> · '+esc(g.examTitle)+' — '+g.grade+'</p>').join('');
  h+='<p class="mut small">הדוח הופק בלשון־פרו כתמיכה בשיקול הדעת המקצועי, ואינו קביעה רשמית.</p>';
  return h;
}
function tahiReport(studentId){
  const s=state.students.find(x=>x.id===studentId);if(!s)return;
  showPrint(tahiReportHtml(s),'דוח תח״י '+s.name);
}
function waTahi(studentId){
  const s=state.students.find(x=>x.id===studentId);if(!s)return;
  const t=tahiOf(studentId);
  let text='🎯 סיכום תח״י — '+s.name+'\n';
  t.goals.forEach(goal=>{
    const prog=tahiProgress(goal,tahiEvidence(s,goal));
    text+='\n• '+goal.domain+': '+goal.text+'\n  '+prog.status+' ('+prog.pct+'%)'+
      (prog.latest!=null?' · מדידה אחרונה: '+prog.latest:'')+' · יעד: '+goal.target;
  });
  if(s.parentPhone)waTo(s.parentPhone,text);else waShare(text);
}
