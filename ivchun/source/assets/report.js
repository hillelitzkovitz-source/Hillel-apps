/* אבחון־פרו 1.0.4 — פרופיל יכולות, פענוח, דוח, הגדרות ועדכונים */
'use strict';
function profileOf(e){return computeProfile(e,allTests(),DOMAINS,QUAL_PCT);}
function reportCtx(e){
  return {tests:allTests(),profileResult:profileOf(e),
    diagnostician:state.settings.diagnostician,license:state.settings.license};
}

/* ---------- פרופיל ---------- */
function viewProfile(){
  const e=currentEx();
  if(!e)return needExamineeHtml('פרופיל יכולות');
  const pr=profileOf(e);
  let h=examineePickerHtml();
  h+='<div class="card"><h2>פרופיל יכולות — '+esc(e.name||'')+'</h2>'+
    '<p class="mut">אחוזון ממוצע לכל תחום מהמדדים שהוזנו (אחוזון ישיר, או המרה מציון תקן). '+
    'הקו האמצעי הוא אחוזון 50. תחום בלי מדדים לא נמדד — לא מומצא ציון.</p>';
  pr.profile.forEach(p=>{
    h+='<div class="bar-row"><div><b>'+esc(p.domain)+'</b></div>'+
      '<div class="bar-track"><div class="bar-mid"></div>'+
      (p.percentile!=null?'<div class="bar-fill" style="width:'+p.percentile+'%"></div>':'')+'</div>'+
      '<div class="small">'+(p.percentile!=null?p.percentile+' · '+esc(p.band):'<span class="mut">לא נמדד</span>')+'</div></div>';
  });
  h+='<div class="kpi">'+
    '<div class="box"><div class="v">'+(pr.mean==null?'—':pr.mean)+'</div><div class="k">ממוצע תחומים</div></div>'+
    '<div class="box"><div class="v">'+pr.strengths.length+'</div><div class="k">תחומי חוזק</div></div>'+
    '<div class="box"><div class="v">'+pr.weaknesses.length+'</div><div class="k">תחומים לחיזוק</div></div>'+
    '<div class="box"><div class="v">'+pr.gaps.length+'</div><div class="k">פערים בולטים</div></div></div>';
  if(pr.strengths.length)h+='<p>💪 <b>חוזקות:</b> '+pr.strengths.map(p=>esc(p.domain)+' ('+p.percentile+')').join(', ')+'</p>';
  if(pr.weaknesses.length)h+='<p>🎯 <b>לחיזוק:</b> '+pr.weaknesses.map(p=>esc(p.domain)+' ('+p.percentile+')').join(', ')+'</p>';
  if(pr.gaps.length){
    h+='<h3>פערים בין תחומים (30+ נקודות אחוזון)</h3><ul>'+
      pr.gaps.map(g=>'<li>'+esc(g.a)+' מול '+esc(g.b)+': פער כ־'+g.diff+' (גבוה יותר: '+esc(g.higher)+')</li>').join('')+'</ul>'+
      '<p class="mut small">פער הוא רמז לבדיקה מקצועית, לא מסקנה אבחונית בפני עצמו.</p>';
  }
  h+='<h3>מקורות המדדים</h3>';
  pr.profile.forEach(p=>{
    if(p.sources.length)h+='<p class="small"><b>'+esc(p.domain)+':</b><br>'+p.sources.map(esc).join('<br>')+'</p>';
  });
  h+='</div>';
  h+=viewInterpretation(e,pr);
  h+=viewRecommendations(e,pr);
  h+=viewTahi(e,pr);
  return h;
}

/* ---------- פענוח ---------- */
function draftInterpretation(e,pr){
  const L=[];
  const age=ageYears(e.birthdate);
  L.push((e.name||'הנבדק/ת')+(age?', '+age.label:'')+(e.grade?', כיתה '+e.grade:'')+', הופנה/תה לאבחון בעקבות: '+(e.referral||'—')+'.');
  if(pr.strengths.length)L.push('תחומי החוזק הבולטים הם '+pr.strengths.map(p=>p.domain+' (אחוזון '+p.percentile+')').join(', ')+'.');
  if(pr.weaknesses.length)L.push('הקשיים המרכזיים נצפו בתחומי '+pr.weaknesses.map(p=>p.domain+' (אחוזון '+p.percentile+')').join(', ')+'.');
  if(pr.gaps.length)L.push('נמצא פער משמעותי בין '+pr.gaps[0].a+' ל־'+pr.gaps[0].b+', המצביע על פרופיל לא אחיד ומצריך התייחסות בהתאמות ובהוראה.');
  const obs=(e.observations||[]).map(o=>o.text);
  if(obs.length)L.push('במהלך האבחון נצפה: '+[...new Set(obs)].slice(0,6).join(', ')+'.');
  L.push('לסיכום, [השלימי את המסקנה האבחונית שלך, האבחנות המבדלות שנשקלו, והמשמעות התפקודית בבית הספר ובבית].');
  return L.join('\n');
}
function viewInterpretation(e,pr){
  const interp=e.interpretation||{text:'',approved:false};
  return '<div class="card"><h3 style="margin-top:0">פענוח וסיכום</h3>'+
    '<p class="mut small">טיוטה מובנית מהפרופיל והתצפיות, או טיוטת Gemini עם המפתח האישי שלך. '+
    'את עורכת, מתקנת ומאשרת — ההחלטה האבחונית שלך בלבד.</p>'+
    '<textarea id="interp_text" rows="9" placeholder="כתבי כאן את הפענוח, או צרי טיוטה…">'+esc(interp.text)+'</textarea>'+
    '<div class="row" style="margin-top:10px">'+
    '<button class="btn small gold" onclick="makeDraft()">טיוטה מהפרופיל</button>'+
    '<button class="btn small" onclick="geminiDraft()" id="geminiBtn">טיוטת Gemini</button>'+
    '<button class="btn small" onclick="saveInterpretation(false)">שמירה</button>'+
    '<button class="btn small '+(interp.approved?'ghost':'')+'" onclick="saveInterpretation(true)">'+
    (interp.approved?'✓ אושר על ידך':'אישור הפענוח')+'</button></div>'+
    '<p class="mut small">ל־Gemini נשלח סיכום מדדים בלי שם מלא (ראשי תיבות בלבד). המפתח נשמר במכשיר בלבד ואינו נכנס לגיבוי.</p></div>';
}
function captureInterp(){
  const e=currentEx();const el=document.getElementById('interp_text');
  if(e&&el){e.interpretation=e.interpretation||{text:'',approved:false};
    e.interpretation.text=el.value;}
}
function makeDraft(){
  const e=currentEx();if(!e)return;
  const el=document.getElementById('interp_text');
  if(el.value.trim()&&!confirm('להחליף את הטקסט הקיים בטיוטה חדשה?'))return;
  el.value=draftInterpretation(e,profileOf(e));
  toast('הטיוטה נוצרה — ערכי ואשרי');
}
function saveInterpretation(approve){
  const e=currentEx();if(!e)return;
  e.interpretation={text:document.getElementById('interp_text').value,approved:approve||!!(e.interpretation&&e.interpretation.approved)};
  if(approve)e.interpretation.approved=true;
  save();toast(approve?'הפענוח אושר ✓':'הפענוח נשמר');render();
}
async function geminiDraft(){
  const e=currentEx();if(!e)return;
  const key=(state.settings.geminiKey||'').trim();
  if(!key){toast('הזיני קודם מפתח Gemini אישי בלשונית עוד');setTabKeep('more');return;}
  const pr=profileOf(e);
  const initials=(e.name||'').split(/\s+/).map(w=>w[0]||'').join('.');
  const age=ageYears(e.birthdate);
  const scrub=t=>{let out=String(t||'');
    (e.name||'').split(/\s+/).filter(w=>w.length>1).forEach(w=>{
      out=out.split(w).join('הנבדק/ת');});
    return out;};
  const summary='נבדק/ת '+initials+(age?', '+age.label:'')+(e.grade?', כיתה '+e.grade:'')+
    '\nסיבת הפניה: '+scrub(e.referral||'—')+
    '\nפרופיל אחוזונים: '+pr.profile.map(p=>p.domain+'='+(p.percentile==null?'לא נמדד':p.percentile)).join(', ')+
    '\nחוזקות: '+pr.strengths.map(p=>p.domain).join(', ')+
    '\nלחיזוק: '+pr.weaknesses.map(p=>p.domain).join(', ')+
    '\nפערים: '+pr.gaps.map(g=>g.a+' מול '+g.b+' ('+g.diff+')').join('; ')+
    '\nתצפיות: '+scrub([...new Set((e.observations||[]).map(o=>o.text))].join(', '));
  const prompt='את מסייעת למאבחנת דידקטית בישראל. כתבי טיוטת פענוח מקצועית בעברית, זהירה ומאוזנת, '+
    'על סמך הנתונים הבאים בלבד. אל תמציאי ציונים או נורמות, אל תקבעי אבחנה סופית — הציגי השערות לשיקול המאבחנת. '+
    'מבנה: תמונה כללית, חוזקות, קשיים, פערים ומשמעותם, כיווני התערבות.\n\n'+summary;
  const btn=document.getElementById('geminiBtn');
  if(btn){btn.disabled=true;btn.textContent='Gemini חושב…';}
  try{
    const model=state.settings.geminiModel||'gemini-3.5-flash-lite';
    let text=await callGemini(key,model,prompt);
    if(!text&&model!=='gemini-3.5-flash-lite')text=await callGemini(key,'gemini-3.5-flash-lite',prompt);
    if(!text)throw new Error('לא התקבלה תשובה');
    const el=document.getElementById('interp_text');
    if(el.value.trim()&&!confirm('להחליף את הטקסט הקיים בטיוטת Gemini?'))return;
    el.value=text;
    toast('טיוטת Gemini מוכנה — ערכי ואשרי');
  }catch(err){
    toast('Gemini נכשל: '+err.message);
  }finally{
    if(btn){btn.disabled=false;btn.textContent='טיוטת Gemini';}
  }
}
async function callGemini(key,model,prompt){
  const r=await fetch('https://generativelanguage.googleapis.com/v1beta/models/'+
    encodeURIComponent(model)+':generateContent',{
    method:'POST',headers:{'Content-Type':'application/json','x-goog-api-key':key},
    body:JSON.stringify({contents:[{parts:[{text:prompt}]}]})});
  if(r.status===404)return null;
  if(!r.ok)throw new Error('HTTP '+r.status);
  const data=await r.json();
  const parts=data&&data.candidates&&data.candidates[0]&&data.candidates[0].content&&data.candidates[0].content.parts;
  return parts?parts.map(p=>p.text||'').join('').trim():null;
}

/* ---------- המלצות ותח״י ---------- */
function viewRecommendations(e,pr){
  let h='<div class="card"><h3 style="margin-top:0">בנק המלצות</h3>'+
    '<p class="mut small">המלצות לפי פרופיל קושי — השערות לשיקולך, לא אבחנה אוטומטית. סמני מה שייכנס לדוח.</p>';
  RECOMMENDATIONS.forEach(group=>{
    h+='<h3>'+esc(group.title)+'</h3>';
    group.items.forEach(item=>{
      const on=(e.selectedRecs||[]).includes(item);
      h+='<div class="row" style="padding:5px 0"><button class="chip'+(on?' on':'')+
        '" onclick="toggleRec(this)" data-rec="'+esc(item)+'">'+(on?'✓ ':'')+esc(item)+'</button></div>';
    });
  });
  h+='<label class="f">המלצה חופשית</label><div class="row"><input id="rec_free" class="grow" placeholder="המלצה נוספת…">'+
    '<button class="btn small" onclick="addFreeRec()">הוסף</button></div></div>';
  return h;
}
function toggleRec(btn){
  const e=currentEx();if(!e)return;captureInterp();
  const item=btn.dataset.rec;
  e.selectedRecs=e.selectedRecs||[];
  e.selectedRecs=e.selectedRecs.includes(item)?e.selectedRecs.filter(x=>x!==item):e.selectedRecs.concat(item);
  save();render();
}
function addFreeRec(){
  captureInterp();
  const e=currentEx();const el=document.getElementById('rec_free');
  if(!e||!el.value.trim())return;
  e.selectedRecs=(e.selectedRecs||[]).concat(el.value.trim());
  save();render();
}
function viewTahi(e,pr){
  let h='<div class="card"><h3 style="margin-top:0">מטרות תח״י ומעקב</h3>'+
    '<p class="mut small">מטרות נגזרות מהתחומים לחיזוק, לעריכה שלך. תזכורת מעקב תופיע במסך הבית.</p>'+
    '<button class="btn small gold" onclick="deriveTahi()">גזור מטרות מהפרופיל</button>';
  (e.tahiGoals||[]).forEach((g,i)=>{
    h+='<div style="border:1px solid var(--line);border-radius:12px;padding:10px;margin-top:10px">'+
      '<b>'+esc(g.domain)+'</b>'+
      '<label class="f">מטרה</label><input id="tahi_goal_'+i+'" value="'+esc(g.goal)+'">'+
      '<div class="grid2"><div><label class="f">קו בסיס</label><input id="tahi_base_'+i+'" value="'+esc(g.baseline||'')+'"></div>'+
      '<div><label class="f">יעד</label><input id="tahi_target_'+i+'" value="'+esc(g.target||'')+'"></div></div>'+
      '<label class="f">אופן מדידה</label><input id="tahi_measure_'+i+'" value="'+esc(g.measure||'')+'">'+
      '<button class="btn small ghost" style="margin-top:8px" onclick="delTahi('+i+')">מחק מטרה</button></div>';
  });
  h+='<div class="row" style="margin-top:12px"><button class="btn small" onclick="saveTahi()">שמירת מטרות</button>'+
    '<button class="btn small ghost" onclick="addTahi()">+ מטרה ידנית</button></div>'+
    '<label class="f">תאריך מעקב / אבחון חוזר</label>'+
    '<input type="date" value="'+esc(e.followUpDate||'')+'" onchange="currentEx().followUpDate=this.value;save();toast(\'התזכורת נשמרה\')">'+
    '</div>';
  return h;
}
function readTahi(e){
  (e.tahiGoals||[]).forEach((g,i)=>{
    const v=id=>{const el=document.getElementById(id);return el?el.value.trim():'';};
    g.goal=v('tahi_goal_'+i);g.baseline=v('tahi_base_'+i);
    g.target=v('tahi_target_'+i);g.measure=v('tahi_measure_'+i);
  });
}
function deriveTahi(){
  const e=currentEx();if(!e)return;
  captureInterp();readTahi(e);
  const existing=new Set((e.tahiGoals||[]).map(g=>g.domain));
  const suggested=suggestTahiGoals(profileOf(e)).filter(g=>!existing.has(g.domain));
  if(!suggested.length){toast('אין תחומים חדשים לחיזוק בפרופיל כרגע');return;}
  e.tahiGoals=(e.tahiGoals||[]).concat(suggested);
  save();toast('נוספו '+suggested.length+' מטרות מוצעות');render();
}
function addTahi(){
  const e=currentEx();if(!e)return;
  captureInterp();readTahi(e);
  e.tahiGoals=(e.tahiGoals||[]).concat({domain:'כללי',goal:'',baseline:'',target:'',measure:''});
  save();render();
}
function delTahi(i){
  const e=currentEx();if(!e)return;
  captureInterp();readTahi(e);e.tahiGoals.splice(i,1);save();render();
}
function saveTahi(){
  const e=currentEx();if(!e)return;
  captureInterp();readTahi(e);save();toast('המטרות נשמרו ✓');render();
}

/* ---------- דוח ---------- */
function viewReport(){
  const e=currentEx();
  if(!e)return needExamineeHtml('דוח אבחון');
  const ctx=reportCtx(e);
  const report=assembleReport(e,ctx);
  const summary=parentSummary(e,ctx);
  return examineePickerHtml()+
    '<div class="card no-print"><h2>דוח אבחון — '+esc(e.name||'')+'</h2>'+
    ((e.interpretation&&e.interpretation.approved)
      ?'<span class="badge ok">הפענוח אושר על ידך</span>'
      :'<span class="badge warn">הפענוח טרם אושר — מומלץ לאשר בלשונית פרופיל לפני מסירה</span>')+
    '<div class="row" style="margin-top:12px">'+
    '<button class="btn" onclick="printNow(\'ivchun-report\')">🖨 הדפסה / PDF</button>'+
    '<button class="btn ghost" onclick="shareText(\'דוח אבחון\',assembleReport(currentEx(),reportCtx(currentEx())))">שיתוף הדוח</button>'+
    '<button class="btn ghost" onclick="downloadReport()">הורדת קובץ</button></div>'+
    '<h3>סיכום להורים</h3><div class="report-paper" style="white-space:pre-wrap">'+esc(summary)+'</div>'+
    '<div class="row" style="margin-top:10px">'+
    '<button class="btn gold" onclick="sendParentSummary()">שלח סיכום להורה בוואטסאפ</button>'+
    '<button class="btn ghost" onclick="shareText(\'סיכום אבחון\',parentSummary(currentEx(),reportCtx(currentEx())))">שיתוף סיכום</button></div></div>'+
    '<div class="card"><div class="report-paper">'+esc(report)+'</div></div>';
}
function sendParentSummary(){
  const e=currentEx();if(!e)return;
  const text=parentSummary(e,reportCtx(e));
  if(e.parentPhone)waTo(e.parentPhone,text);
  else shareText('סיכום אבחון',text);
}
function downloadReport(){
  const e=currentEx();if(!e)return;
  const text=assembleReport(e,reportCtx(e));
  const b=bridge();
  const name='ivchun-report.txt'; /* בלי שם הנבדק בשם הקובץ בהורדות */
  if(b&&b.saveTextFile){
    const bytes=new TextEncoder().encode(text);
    let bin='';bytes.forEach(x=>bin+=String.fromCharCode(x));
    const r=b.saveTextFile(name,'text/plain',btoa(bin));
    toast(r&&r.startsWith('ok')?'הדוח נשמר בהורדות ✓':'השמירה נכשלה');
  }else{
    const a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob([text],{type:'text/plain;charset=utf-8'}));
    a.download=name;a.click();
  }
}

/* ---------- עוד: הגדרות, נורמות, גיבוי ---------- */
function viewMore(){
  const s=state.settings;
  let h='<div class="card"><h2>הגדרות</h2>'+
    '<label class="f">שם המאבחנת (יופיע בדוח)</label><input value="'+esc(s.diagnostician)+'" onchange="state.settings.diagnostician=this.value.trim();save()">'+
    '<label class="f">רישיון / הסמכה</label><input value="'+esc(s.license)+'" onchange="state.settings.license=this.value.trim();save()">'+
    '<label class="f">ערכת נושא</label><div class="chips">'+
    '<button class="chip'+(s.theme!=='dark'?' on':'')+'" onclick="state.settings.theme=\'light\';save();render()">בהיר</button>'+
    '<button class="chip'+(s.theme==='dark'?' on':'')+'" onclick="state.settings.theme=\'dark\';save();render()">כהה</button>'+
    '<button class="chip'+(s.contrast?' on':'')+'" onclick="state.settings.contrast=!state.settings.contrast;save();render()">ניגודיות גבוהה</button></div>'+
    '<label class="f">גודל גופן</label><input type="range" min="0.9" max="1.5" step="0.05" value="'+(s.fontScale||1)+'" oninput="state.settings.fontScale=+this.value;save();applySettings()">'+
    '<div class="row" style="margin-top:10px"><button class="btn small ghost" onclick="changePin()">החלפת קוד PIN</button>'+
    '<button class="btn small ghost" onclick="lockNow()">🔒 נעילה עכשיו</button></div></div>';
  h+=viewNormEditor();
  h+='<div class="card"><h3 style="margin-top:0">Gemini (אופציונלי)</h3>'+
    '<p class="mut small">מפתח אישי שלך מ־Google AI Studio, נשמר במכשיר בלבד, לא נכנס לגיבוי ולא עובר עם האפליקציה. '+
    'אל תשלחי את המפתח לאף אחד. לטיוטת הפענוח נשלח סיכום מדדים בראשי תיבות בלבד.</p>'+
    '<label class="f">מפתח Gemini</label><input type="password" value="'+esc(s.geminiKey)+'" onchange="state.settings.geminiKey=this.value.trim();save();toast(\'המפתח נשמר במכשיר\')">'+
    '<label class="f">מודל</label><select onchange="state.settings.geminiModel=this.value;save()">'+
    ['gemini-3.5-flash-lite','gemini-3.8-flash','gemini-4-hydrogen'].map(m=>
      '<option'+(s.geminiModel===m?' selected':'')+'>'+m+'</option>').join('')+'</select>'+
    (s.geminiKey?'<button class="btn small danger" style="margin-top:10px" onclick="state.settings.geminiKey=\'\';save();render();toast(\'המפתח נמחק\')">מחיקת המפתח</button>':'')+
    '</div>';
  h+='<div class="card"><h3 style="margin-top:0">גיבוי</h3>'+
    '<p class="mut small">גיבוי JSON של תיקים, ציונים וטבלאות הנורמות שלך — בלי מפתח Gemini ובלי תמונות/מסמכים. שמרי במקום בטוח: זה מידע רגיש על ילדים.</p>'+
    '<div class="row"><button class="btn small" onclick="exportBackup()">ייצוא גיבוי</button>'+
    '<label class="btn small ghost" style="cursor:pointer">ייבוא גיבוי<input type="file" accept=".json,application/json" style="display:none" onchange="importBackup(this)"></label></div></div>';
  h+='<div class="card"><h3 style="margin-top:0">עדכונים</h3>'+
    '<p class="mut">גרסה '+APP_VERSION+'. בפתיחה האפליקציה בודקת עדכון ומציגה חלון אם יש גרסה חדשה.</p>'+
    '<label class="f">כתובת version.json</label><input dir="ltr" style="text-align:left" value="'+esc(s.versionUrl||DEFAULT_VERSION_URL)+'" onchange="if(validUpdateUrl(this.value.trim())){state.settings.versionUrl=this.value.trim();save();}else{toast(\'מטעמי אבטחה מותרת רק כתובת העדכונים הרשמית\');render();}">'+
    '<div class="row" style="margin-top:10px"><button class="btn small" onclick="checkUpdate()">בדוק עדכון</button><button class="btn small" onclick="shareApkFile()">שתף APK</button></div>'+
    '<div id="updateStatus"></div>'+
    '<p class="mut" id="updateDiag" style="margin-top:8px;font-size:12.5px">'+esc(updateDiagText())+'</p></div>';
  h+=disclaimerHtml();
  return h;
}
function changePin(){
  showModal('<h2 style="margin-top:0">החלפת קוד PIN</h2>'+
    '<label class="f">קוד נוכחי</label><input id="pin_old" type="password" inputmode="numeric">'+
    '<label class="f">קוד חדש (4 ספרות לפחות)</label><input id="pin_new" type="password" inputmode="numeric">'+
    '<div class="row" style="margin-top:14px"><button class="btn grow" onclick="doChangePin()">החלפה</button>'+
    '<button class="btn ghost" onclick="closeModal()">ביטול</button></div>',{kind:'changePin'});
}
async function doChangePin(){
  const oldPin=document.getElementById('pin_old').value.trim();
  const newPin=document.getElementById('pin_new').value.trim();
  if(!await verifyPin(oldPin)){toast('הקוד הנוכחי שגוי');return;}
  if(!/^\d{4,8}$/.test(newPin)){toast('הקוד החדש צריך להיות 4–8 ספרות');return;}
  await setPin(newPin);saveNow();
  closeModal();toast('הקוד הוחלף ✓');
}
function viewNormEditor(){
  let h='<div class="card"><h3 style="margin-top:0">טבלאות נורמות שלי</h3>'+
    '<p class="mut small">האפליקציה לא מכילה נורמות של מבחנים תקניים. כאן את מזינה פעם אחת טבלה מהחומרים המורשים שלך, '+
    'וההמרה בכרטיס המבחן תשתמש בה. כל שורה: ציון גלם, ציון תקן, אחוזון (למשל: 24, 10, 50).</p>';
  state.normTables.forEach((t,i)=>{
    const test=testById(t.testId);
    const field=test?test.fields.find(f=>f[0]===t.fieldKey):null;
    h+='<div class="row between" style="padding:7px 0;border-bottom:1px solid var(--line)">'+
      '<div><b>'+esc(test?test.name:t.testId)+'</b> — '+esc(field?field[1]:t.fieldKey)+
      '<br><span class="mut small">גיל '+t.ageFrom+'–'+t.ageTo+' · '+t.rows.length+' שורות</span></div>'+
      '<button class="btn small ghost" onclick="delNormTable('+i+')">מחק</button></div>';
  });
  h+='<label class="f">מבחן</label><select id="norm_test" onchange="renderNormFields()">'+
    allTests().map(t=>'<option value="'+t.id+'">'+esc(t.name)+'</option>').join('')+'</select>'+
    '<label class="f">מדד</label><select id="norm_field"></select>'+
    '<div class="grid2"><div><label class="f">מגיל</label><input id="norm_from" type="number" value="6"></div>'+
    '<div><label class="f">עד גיל</label><input id="norm_to" type="number" value="7"></div></div>'+
    '<label class="f">שורות הטבלה (גלם, תקן, אחוזון)</label>'+
    '<textarea id="norm_rows" rows="6" dir="ltr" style="text-align:left" placeholder="20, 8, 25&#10;24, 10, 50&#10;28, 12, 75"></textarea>'+
    '<button class="btn small" style="margin-top:10px" onclick="addNormTable()">שמירת טבלה</button></div>';
  setTimeout(renderNormFields,0);
  return h;
}
function renderNormFields(){
  const testSel=document.getElementById('norm_test');
  const fieldSel=document.getElementById('norm_field');
  if(!testSel||!fieldSel)return;
  const t=testById(testSel.value);
  fieldSel.innerHTML=t?t.fields.filter(f=>!f[1].includes('(טקסט)'))
    .map(f=>'<option value="'+f[0]+'">'+esc(f[1])+'</option>').join(''):'';
}
function addNormTable(){
  const testId=document.getElementById('norm_test').value;
  const fieldKey=document.getElementById('norm_field').value;
  const rows=parseNormRows(document.getElementById('norm_rows').value);
  if(!fieldKey||!rows.length){toast('הזיני לפחות שורת טבלה אחת תקינה');return;}
  state.normTables.push({id:uid(),testId:testId,fieldKey:fieldKey,
    ageFrom:+document.getElementById('norm_from').value||0,
    ageTo:+document.getElementById('norm_to').value||99,rows:rows});
  save();toast('הטבלה נשמרה ✓');render();
}
function delNormTable(i){
  if(!confirm('למחוק את טבלת הנורמות?'))return;
  state.normTables.splice(i,1);save();render();
}
function exportBackup(){
  const examinees=JSON.parse(JSON.stringify(state.examinees));
  examinees.forEach(e=>{
    e.documents=[];
    Object.values(e.results||{}).forEach(r=>{if(r)r.photos=[];});
  });
  const data={app:'ivchunbayit',version:APP_VERSION,exportedAt:new Date().toISOString(),
    examinees:examinees,normTables:state.normTables,
    settings:Object.assign({},state.settings,{geminiKey:'',pinHash:'',pinLen:0})};
  const name='ivchunbayit-backup-'+localISO()+'.json';
  const text=JSON.stringify(data,null,1);
  const b=bridge();
  if(b&&b.saveTextFile){
    const bytes=new TextEncoder().encode(text);
    let bin='';bytes.forEach(x=>bin+=String.fromCharCode(x));
    const r=b.saveTextFile(name,'application/json',btoa(bin));
    toast(r&&String(r).startsWith('ok')?'הגיבוי נשמר בהורדות ✓':'השמירה נכשלה');
  }else{
    const a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob([text],{type:'application/json'}));
    a.download=name;a.click();toast('הגיבוי יוצא ✓');
  }
}
async function importBackup(input){
  const f=input.files&&input.files[0];if(!f)return;
  try{
    const data=JSON.parse(await f.text());
    if(data.app!=='ivchunbayit')throw new Error('קובץ לא מתאים');
    if(!confirm('לייבא גיבוי? התיקים הנוכחיים יוחלפו.'))return;
    if(data.examinees)state.examinees=data.examinees;
    if(data.normTables)state.normTables=data.normTables;
    state=normalizeState(state); /* PIN ומפתח Gemini הנוכחיים לא נדרסים */
    save();toast('הגיבוי יובא ✓');render();
  }catch(e){toast('ייבוא נכשל: '+e.message);}
  input.value='';
}

/* ---------- עדכונים מ־GitHub ---------- */
async function sha256Hex(bytes){
  const d=await crypto.subtle.digest('SHA-256',bytes);
  return [...new Uint8Array(d)].map(b=>b.toString(16).padStart(2,'0')).join('');
}
let pendingUpdate=null;
const UPDATE_PREFIX='https://raw.githubusercontent.com/hillelitzkovitz-source/Hillel-Apps/main/ivchun/';
function validUpdateUrl(u){return typeof u==='string'&&u.trim().startsWith(UPDATE_PREFIX);}
function updateUrl(){const u=state.settings&&state.settings.versionUrl;return validUpdateUrl(u)?u.trim():DEFAULT_VERSION_URL;}
/* כתובת שמורה ריקה/ישנה/לא רשמית לא תשבור את הבדיקה בשקט — חוזרים לברירת המחדל הרשמית */
try{if(state.settings&&state.settings.versionUrl&&!validUpdateUrl(state.settings.versionUrl))state.settings.versionUrl=DEFAULT_VERSION_URL;}catch(e){}
const UPDATE_DIAG_KEY='ivchunbayit_update_diag_v1';
const UPDATE_RESUME_MS=60*60*1000; /* בדיקה חוזרת בחזרה לאפליקציה אם עברה שעה */
let updateColdDone=false,updatePending=false,updateInFlight=false,updateRetryTimer=null;
function updateLocked(){return !unlocked;}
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
   (v.mandatory?'<div class="alert">זהו עדכון חובה — יש לעדכן כדי להמשיך.</div>':'')+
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
    updateStatus('<p><b>יש גרסה חדשה: '+esc(v.versionName||'')+'</b>'+(v.mandatory?' (עדכון חובה)':'')+
     (v.changelog?'<br>'+esc(v.changelog):'')+'</p>'+
     '<button class="btn small" id="dlUpdateBtn" onclick="downloadUpdate()">הורד והתקן</button><div id="updateProgress"></div>');
  }catch(e){writeUpdateDiag({t:started,result:'error',error:String((e&&e.message)||e),source:'manual'});updateStatus('<p class="mut">בדיקת העדכון נכשלה ('+esc(e.message)+'). בדקי חיבור ונסי שוב.</p>');}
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
    const b=bridge();
    if(b&&b.canInstallApks&&!b.canInstallApks()){
      setProg(0,'צריך לאשר פעם אחת התקנה מהאפליקציה. נפתח מסך ההגדרות — אשרי וחזרי לכאן.');
      b.openInstallSettings();updSetBtns(btns,false);updBusy=false;return;}
    const urls=v.apkBase64Parts&&v.apkBase64Parts.length?v.apkBase64Parts:(v.apkBase64Url?[v.apkBase64Url]:[]);
    if(urls.length&&!urls.every(validUpdateUrl))throw new Error('כתובת הורדה לא מאושרת — העדכון בוטל');
    if(!urls.length){
      if(v.apkUrl){openExternal(v.apkUrl);setProg(100,'ההורדה נפתחה בדפדפן. פתח את הקובץ שהורד כדי להתקין מעל הקיים.');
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
    const name='ivchunbayit-'+(v.versionName||'update')+'.apk';
    await updWriteApk(b,name,clean,setProg);
    setProg(100,'פותח את ההתקנה — אשרי כדי לעדכן מעל הקיים.');
    if(b.installSavedApk(name)!=='ok')throw new Error('לא ניתן לפתוח את ההתקנה');
    updBusy=false;
  }catch(e){
    updBusy=false;updSetBtns(btns,false);
    updShowError(prog,(e&&e.message)||String(e),'downloadUpdate');
    toast('העדכון נכשל');
  }
}

render();

function shareApkFile(){try{if(window.AndroidBridge&&AndroidBridge.shareApk){AndroidBridge.shareApk();return;}}catch(e){}try{AndroidBridge.shareText('אבחון־פרו','https://raw.githubusercontent.com/hillelitzkovitz-source/Hillel-Apps/main/ivchun/version.json');}catch(e){}}
