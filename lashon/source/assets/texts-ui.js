/* שפה יפה 1.3.0 — ספריית טקסטים מקוריים מובנית + קורא */
'use strict';
const TEXT_SOURCE='טקסט מקורי של האפליקציה, מותאם לתוכנית הלימודים בחינוך לשוני';
function textRubric(t){
  if(t.genre==='טיעוני')return 'rub-argument';
  if(t.genre==='מידעי')return 'rub-info';
  if(t.grade<=2)return 'rub-young';
  return 'rub-reading';
}
function wordCount(s){return String(s||'').replace(/[\u0591-\u05C7]/g,'').trim().split(/\s+/).filter(Boolean).length;}
const TEXTS=(typeof TEXTS_G1!=='undefined'?TEXTS_G1:[])
 .concat(typeof TEXTS_G2!=='undefined'?TEXTS_G2:[])
 .concat(typeof TEXTS_G3!=='undefined'?TEXTS_G3:[])
 .concat(typeof TEXTS_G4!=='undefined'?TEXTS_G4:[])
 .concat(typeof TEXTS_G5!=='undefined'?TEXTS_G5:[])
 .concat(typeof TEXTS_G6!=='undefined'?TEXTS_G6:[])
 .concat(typeof TEXTS_EXTRA_A!=='undefined'?TEXTS_EXTRA_A:[])
 .concat(typeof TEXTS_EXTRA_B!=='undefined'?TEXTS_EXTRA_B:[])
 .concat(typeof TEXTS_EXTRA_C!=='undefined'?TEXTS_EXTRA_C:[])
 .map(t=>Object.assign({},t,{type:t.genre,embedded:true,official:false,source:TEXT_SOURCE,
   words:wordCount(t.body),rubric:textRubric(t)}));
function textById(id){return TEXTS.find(t=>t.id===id)||null;}
function stripNikud(s){return String(s||'').replace(/[\u0591-\u05C7]/g,'');}
function hasNikud(s){return /[\u05B0-\u05BD]/.test(s||'');}

let reader=null;
function openText(id){
  const t=textById(id);if(!t)return;touchRecent(id);
  reader={id:id,font:t.grade===1?1.55:t.grade===2?1.4:1.25,space:t.grade<=2?2.2:2,
    nikud:true,ruler:false,line:0,answers:false};
  renderReader();
}
function readerParas(t){
  let body=reader.nikud?t.body:stripNikud(t.body);
  return body.split(/\n\s*\n|\n/).map(p=>p.trim()).filter(Boolean);
}
function highlightVocab(t,para){
  let html=esc(para);
  (t.vocab||[]).forEach((v,i)=>{
    const w=esc(v[0]);
    if(w&&html.includes(w))
      html=html.split(w).join('<span class="vocab" onclick="vocabTap(\''+t.id+'\','+i+')">'+w+'</span>');
  });
  return html;
}
function vocabTap(id,i){
  const t=textById(id);if(!t||!t.vocab[i])return;
  toast(t.vocab[i][0]+' — '+t.vocab[i][1]);
}
function renderReader(){
  const t=textById(reader.id);if(!t)return;
  const paras=readerParas(t);
  if(reader.line>=paras.length)reader.line=paras.length-1;
  const fav=state.favs.includes(t.id);
  let h='<div class="row between"><h2 style="margin:0">📖 '+esc(t.title)+'</h2>'+
   '<button class="iconbtn'+(fav?' on':'')+'" onclick="toggleFav(\''+t.id+'\');renderReader()">'+(fav?'⭐':'☆')+'</button></div>'+
   '<div class="row" style="margin:8px 0"><span class="badge teal">כיתה '+GRADE_NAMES[t.grade]+'</span>'+
   '<span class="badge terra">'+esc(t.genre)+'</span><span class="badge">'+esc(t.skill)+'</span>'+
   '<span class="badge gold">'+esc(t.level)+'</span><span class="badge">'+t.words+' מילים</span>'+
   (t.topic?'<span class="badge">'+esc(t.topic)+'</span>':'')+'</div>'+
   '<p class="mut small">'+TEXT_SOURCE+'. '+(t.adapt?'התאמה: '+esc(t.adapt):'')+'</p>'+
   '<div class="reader-tools no-print">'+
   '<button class="iconbtn" onclick="reader.font=Math.min(2,reader.font+0.1);renderReader()">א+</button>'+
   '<button class="iconbtn" onclick="reader.font=Math.max(0.9,reader.font-0.1);renderReader()">א−</button>'+
   '<button class="iconbtn" onclick="reader.space=Math.min(2.6,reader.space+0.15);renderReader()">↕ ריווח</button>'+
   (hasNikud(t.body)?'<button class="iconbtn'+(reader.nikud?' on':'')+'" onclick="reader.nikud=!reader.nikud;renderReader()">ניקוד</button>':'')+
   '<button class="iconbtn'+(reader.ruler?' on':'')+'" onclick="reader.ruler=!reader.ruler;renderReader()">📏 סרגל קריאה</button>'+
   '<button class="iconbtn" onclick="speak(stripNikud(textById(\''+t.id+'\').body))">🔊 הקראה</button>'+
   '<button class="iconbtn" onclick="stopSpeak()">⏹ עצור</button></div>';
  if(reader.ruler){
    h+='<div class="row no-print" style="margin:8px 0"><button class="btn small" onclick="reader.line=Math.max(0,reader.line-1);renderReader()">⬆ פסקה קודמת</button>'+
     '<span class="mut small">פסקה '+(reader.line+1)+' מתוך '+paras.length+'</span>'+
     '<button class="btn small" onclick="reader.line=Math.min('+(paras.length-1)+',reader.line+1);renderReader()">⬇ פסקה הבאה</button></div>';
  }
  h+='<div class="reader text-body" style="font-size:'+reader.font+'em;line-height:'+reader.space+'">'+
   paras.map((p,i)=>'<p class="tpara'+(reader.ruler&&i===reader.line?' ruler-on':'')+
     (reader.ruler&&i!==reader.line?' ruler-dim':'')+'" onclick="reader.line='+i+';if(reader.ruler)renderReader()">'+
     highlightVocab(t,p)+'</p>').join('')+'</div>';
  if(t.vocab&&t.vocab.length){
    h+='<h3>מילים חדשות <span class="mut small">(לחצי על מילה לפירוש)</span></h3><div class="chips">'+
     t.vocab.map((v,i)=>'<button class="chip" onclick="vocabTap(\''+t.id+'\','+i+')">'+esc(v[0])+'</button>').join('')+'</div>'+
     '<div id="vocabDef" class="mut small"></div>';
  }
  h+='<div class="row between" style="margin-top:16px"><h3 style="margin:0">שאלות הבנה</h3>'+
   '<button class="iconbtn'+(reader.answers?' on':'')+'" onclick="reader.answers=!reader.answers;renderReader()">'+
   (reader.answers?'🙈 הסתר תשובות':'👩‍🏫 הצג תשובות (מורה)')+'</button></div><ol class="qlist">'+
   t.questions.map(q=>'<li>'+esc(q[0])+
     (reader.answers?'<div class="answer">✔ '+esc(q[1])+'</div>':'<div class="write-line"></div>')+'</li>').join('')+'</ol>';
  if(t.writing)h+='<div class="alert"><b>✍️ משימת כתיבה:</b> '+esc(t.writing)+'</div>';
  h+='<div class="acts reader-acts no-print">'+
   '<button class="btn small" onclick="printText(\''+t.id+'\',false)">🖨️ הדפסה לתלמיד</button>'+
   '<button class="iconbtn" onclick="printText(\''+t.id+'\',true)">🖨️ עם תשובות</button>'+
   '<button class="iconbtn" onclick="downloadText(\''+t.id+'\')">⬇️ הורדה</button>'+
   '<button class="iconbtn" onclick="waShare(textShareText(textById(\''+t.id+'\'),false))">💬 וואטסאפ</button>'+
   '<button class="iconbtn'+(inBundle(t.id)?' on':'')+'" onclick="toggleBundle(\''+t.id+'\');renderReader()">'+(inBundle(t.id)?'✓ במקבץ':'＋ למקבץ')+'</button>'+
   '<button class="iconbtn" onclick="examFromText(\''+t.id+'\')">📝 צור מבחן מהטקסט</button>'+
   '<button class="iconbtn" onclick="assignTextStudent(\''+t.id+'\')">🧒 שלח לתלמיד</button>'+
   '<button class="iconbtn" onclick="openRubric(\''+t.rubric+'\')">📏 מחוון</button>'+
   '<button class="iconbtn" onclick="markUsed(\''+t.id+'\')">סמן שימוש</button>'+
   '<button class="btn ghost small" onclick="closeModal();render()">סגור</button></div>';
  /* החלפת תוכן המודאל בלי לדחוף שכבה חדשה בכל רינדור */
  const top=modalStack[modalStack.length-1];
  if(top&&top.kind==='reader'){top.html=h;renderModal();}
  else showModal(h,{kind:'reader'});
}
function textPlain(t,withAnswers){
  let s='📖 '+t.title+'\nכיתה '+GRADE_NAMES[t.grade]+' · '+t.genre+' · '+t.level+' · '+t.words+' מילים\n'+
   TEXT_SOURCE+'\n\n'+stripNikud(t.body)+'\n';
  if(t.vocab&&t.vocab.length)s+='\nמילים חדשות:\n'+t.vocab.map(v=>'• '+v[0]+' — '+v[1]).join('\n')+'\n';
  s+='\nשאלות הבנה:\n'+t.questions.map((q,i)=>(i+1)+'. '+q[0]+(withAnswers?'\n   ✔ '+q[1]:'')).join('\n');
  if(t.writing)s+='\n\n✍️ משימת כתיבה: '+t.writing;
  return s;
}
function textShareText(t,withAnswers){return textPlain(t,withAnswers);}
function textPrintHtml(t,withAnswers){
  const paras=stripNikud(t.body).split(/\n\s*\n|\n/).map(p=>p.trim()).filter(Boolean);
  let h='<h1 style="text-align:center">'+esc(t.title)+'</h1>'+
   '<p style="text-align:center">כיתה '+GRADE_NAMES[t.grade]+' · '+esc(t.genre)+' · '+esc(t.level)+
   ' · '+t.words+' מילים<br><span style="font-size:12px">'+TEXT_SOURCE+'</span></p>'+
   '<p>שם: ______________________ &nbsp; כיתה: _______ &nbsp; תאריך: __________</p><hr>'+
   '<div style="font-size:'+(t.grade<=2?'22px':'18px')+';line-height:1.9">'+
   paras.map(p=>'<p>'+esc(p)+'</p>').join('')+'</div>';
  if(t.vocab&&t.vocab.length)
    h+='<h3>מילים חדשות</h3><table>'+t.vocab.map(v=>'<tr><td><b>'+esc(v[0])+'</b></td><td>'+esc(v[1])+'</td></tr>').join('')+'</table>';
  h+='<h3>שאלות הבנה</h3><ol>'+t.questions.map(q=>'<li style="margin-bottom:14px">'+esc(q[0])+
    (withAnswers?'<div><b>✔ '+esc(q[1])+'</b></div>':'<div style="border-bottom:1px solid #999;height:34px"></div>')+'</li>').join('')+'</ol>';
  if(t.writing)h+='<h3>✍️ משימת כתיבה</h3><p>'+esc(t.writing)+'</p>'+
    (withAnswers?'':'<div style="border-bottom:1px solid #999;height:34px"></div><div style="border-bottom:1px solid #999;height:34px"></div><div style="border-bottom:1px solid #999;height:34px"></div>');
  return h;
}
function printText(id,withAnswers){
  const t=textById(id);if(!t)return;touchRecent(id);
  showPrint(textPrintHtml(t,withAnswers),t.title);
}
function downloadText(id){
  const t=textById(id);if(!t)return;touchRecent(id);
  const text=textPlain(t,true);
  const b=bridge();
  const name='lashon-'+t.id+'.txt';
  if(b&&b.saveTextFile){
    const r=b.saveTextFile(name,'text/plain',btoa(unescape(encodeURIComponent(text))));
    toast(r&&r.startsWith('ok')?'הטקסט נשמר בהורדות ✓':'השמירה נכשלה');
  }else{
    const a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob([text],{type:'text/plain;charset=utf-8'}));
    a.download=name;a.click();toast('הטקסט הורד ✓');
  }
}
function assignTextStudent(id){
  const t=textById(id);if(!t)return;
  if(!state.students.length){toast('אין תלמידים במאגר — הוסיפי בלשונית תלמידים');return;}
  showModal('<h2 style="margin-top:0">שליחת טקסט לתלמיד</h2><p class="mut">״'+esc(t.title)+'״ יישלח בוואטסאפ עם השאלות (בלי תשובות).</p>'+
   state.students.map(s=>'<div class="row between" style="border-bottom:1px solid var(--line);padding:9px 0">'+
    '<span><b>'+esc(s.name)+'</b> <span class="mut small">כיתה '+GRADE_NAMES[s.grade||3]+'</span></span><span>'+
    '<button class="iconbtn" onclick="sendTextTo(\''+id+'\',\''+s.id+'\',\'student\')">💬 לתלמיד</button> '+
    '<button class="iconbtn" onclick="sendTextTo(\''+id+'\',\''+s.id+'\',\'parent\')">💬 להורה</button></span></div>').join('')+
   '<div class="row" style="margin-top:12px"><button class="btn ghost" onclick="closeModal()">סגור</button></div>',{kind:'assignText'});
}
function sendTextTo(id,studentId,who){
  const t=textById(id),s=state.students.find(x=>x.id===studentId);
  if(!t||!s)return;
  const phone=who==='parent'?s.parentPhone:(s.waPhone||s.parentPhone);
  if(!phone){toast('אין מספר טלפון לתלמיד/הורה');return;}
  markUsedSilent(id,s.name);
  waTo(phone,'שלום '+s.name+' 🌸\nהנה טקסט לתרגול בבית:\n\n'+textPlain(t,false)+'\n\nבהצלחה!');
}
function markUsedSilent(id,name){
  if(!state.used[id])state.used[id]=[];
  if(!state.used[id].includes(name))state.used[id].push(name);
  save();
}
function examFromText(id){
  const t=textById(id);if(!t)return;
  const totalForQs=t.writing?80:100;
  const n=t.questions.length,base=Math.floor(totalForQs/n),rem=totalForQs-base*n;
  examDraft={id:uid(),title:'מבחן: '+t.title,grade:t.grade,skill:'הבנת הנקרא',level:t.level,
    duration:t.grade<=2?30:45,totalPoints:100,textTitle:t.title,
    textBody:stripNikud(t.body),textSource:TEXT_SOURCE,assignedTo:'',
    date:localISO(),
    questions:t.questions.map((q,i)=>({type:i===0?'איתור מידע':i<3?'הסקת מסקנות':'רעיון מרכזי',
      kind:'open',points:base+(i<rem?1:0),text:q[0],answer:q[1],
      rubric:'תשובה מלאה ומדויקת לפי הטקסט — ניקוד מלא; תשובה חלקית — ניקוד חלקי.'}))};
  if(t.writing)examDraft.questions.push({type:'כתיבה',kind:'open',points:20,
    text:t.writing,answer:'לפי מחוון הכתיבה',rubric:'לפי מחוון כתיבה מתאים לכיתה.'});
  ui.tab='exams';render();renderExamEditor();
  toast('המבחן נבנה מהטקסט — בדקי נקודות ושמרי');
}
/* הורדת פריט רשמי למכשיר כשיש קובץ ישיר */
async function downloadOfficial(id){
  const d=docById(id);if(!d||!d.url)return;
  toast('מנסה להוריד מהמקור הרשמי…');
  try{
    const r=await fetch(d.url);
    const ct=(r.headers.get('content-type')||'').toLowerCase();
    if(!r.ok||ct.includes('text/html')){
      showModal('<h2 style="margin-top:0">הורדה מהמקור הרשמי</h2>'+
       '<p class="mut">הקישור של ״'+esc(d.title)+'״ מוביל לעמוד במאגר ראמ״ה, לא לקובץ ישיר, '+
       'ולכן אי אפשר להוריד אותו ישירות לתוך האפליקציה. פתחי את המאגר, חפשי את הכותרת והורידי משם — '+
       'ואז אפשר להעלות את הקובץ לספרייה האישית בלשונית ״עוד״, ומשם הוא יעבוד כמו כל מסמך.</p>'+
       '<div class="row"><button class="btn grow" onclick="openExternal(\''+d.url+'\')">פתח את מאגר ראמ״ה</button>'+
       '<button class="btn ghost" onclick="copyText(\''+esc(d.title)+'\')">העתק כותרת</button>'+
       '<button class="iconbtn" onclick="closeModal()">סגור</button></div>',{kind:'downloadOfficial'});
      return;
    }
    const buf=new Uint8Array(await r.arrayBuffer());
    const ext=ct.includes('pdf')?'pdf':ct.includes('word')?'docx':'bin';
    const b=bridge();
    if(b&&b.saveTextFile){
      const res=b.saveTextFile('rama-'+id+'.'+ext,ct,bytesToB64(buf));
      toast(res&&res.startsWith('ok')?'הקובץ נשמר בהורדות ✓':'השמירה נכשלה');
    }else toast('הורדה ישירה זמינה באפליקציית האנדרואיד');
  }catch(e){
    toast('ההורדה נכשלה — פותחת את המקור הרשמי');
    openExternal(d.url);
  }
}
