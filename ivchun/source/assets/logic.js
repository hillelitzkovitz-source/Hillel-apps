/* אבחון־פרו — לוגיקה טהורה: פרופיל, נורמות שהוזנו ידנית, דוח.
   אין כאן נורמות של מבחנים תקניים — המרה רק מטבלה שהמאבחנת הזינה. */
'use strict';
function ageYears(birthdate,onDate){
  if(!birthdate)return null;
  const b=new Date(birthdate),o=onDate?new Date(onDate):new Date();
  if(isNaN(b)||isNaN(o)||b>o)return null;
  let y=o.getFullYear()-b.getFullYear();
  const m=o.getMonth()-b.getMonth();
  if(m<0||(m===0&&o.getDate()<b.getDate()))y--;
  let months=(o.getFullYear()-b.getFullYear())*12+(o.getMonth()-b.getMonth());
  if(o.getDate()<b.getDate())months--;
  return {years:y,months:months%12,totalMonths:months,label:y+' שנים ו־'+(months%12)+' חודשים'};
}
/* המרה מטבלת נורמות שהמאבחנת הזינה: שורות {raw,scaled,percentile}.
   בוחר את השורה הגבוהה ביותר ש-raw שלה <= הציון שהוזן. */
function convertNorm(rows,raw){
  if(!rows||!rows.length||raw==null||raw===''||isNaN(+raw))return null;
  const sorted=rows.filter(r=>r&&!isNaN(+r.raw)).slice().sort((a,b)=>+a.raw-+b.raw);
  if(!sorted.length)return null;
  let best=null;
  for(const r of sorted){if(+r.raw<=+raw)best=r;else break;}
  if(!best)return {scaled:null,percentile:null,matchedRaw:null,belowRange:true};
  return {scaled:(best.scaled==null||best.scaled==='')?null:+best.scaled,
          percentile:(best.percentile==null||best.percentile==='')?null:+best.percentile,
          matchedRaw:+best.raw};
}
function parseNormRows(text){
  const rows=[];
  String(text||'').split(/\n/).forEach(line=>{
    const p=line.trim().split(/[\s,;\t]+/).filter(x=>x!=='');
    const num=v=>v==='-'?null:(isNaN(+v)?undefined:+v);
    if(p.length>=2&&!isNaN(+p[0])){
      const scaled=num(p[1]),percentile=p[2]==null?null:num(p[2]);
      if(scaled!==undefined&&percentile!==undefined)
        rows.push({raw:+p[0],scaled:scaled,percentile:percentile});
    }
  });
  return rows.sort((a,b)=>a.raw-b.raw);
}
/* אחוזון מציון תקן: עד 19 = סולם תת־מבחן (ממוצע 10, סטיית תקן 3);
   מעל = סולם מדד (ממוצע 100, סטיית תקן 15). קירוב נורמלי. */
function erf(x){const s=x<0?-1:1;x=Math.abs(x);
  const t=1/(1+0.3275911*x);
  const y=1-((((1.061405429*t-1.453152027)*t+1.421413741)*t-0.284496736)*t+0.254829592)*t*Math.exp(-x*x);
  return s*y;}
function scaledToPercentile(scaled){
  if(scaled==null||scaled===''||isNaN(+scaled))return null;
  const v=+scaled;
  if(v>19&&v<40)return null; /* לא סולם תת־מבחן ולא סולם מדד — לא מנחשים */
  const z=v<=19?(v-10)/3:(v-100)/15;
  const p=50*(1+erf(z/Math.SQRT2));
  return Math.max(0.1,Math.min(99.9,Math.round(p*10)/10));
}
function pctBand(p){
  if(p==null)return '';
  if(p<2)return 'נמוך מאוד';if(p<9)return 'נמוך';if(p<25)return 'מתחת לממוצע';
  if(p<=75)return 'ממוצע';if(p<=91)return 'מעל הממוצע';if(p<=98)return 'גבוה';return 'גבוה מאוד';
}
/* פרופיל תחומים מתוצאות הנבדק.
   results: {testId:{fields:{},scaled:{},percentile:{},qual}}
   מחזיר לכל תחום ממוצע אחוזונים, מספר מדדים, ורשימת מקורות. */
function computeProfile(examinee,tests,domains,qualPct){
  const byDomain={};
  domains.forEach(d=>byDomain[d]={domain:d,values:[],sources:[]});
  const results=(examinee&&examinee.results)||{};
  const qualCandidates=[];
  Object.keys(results).forEach(testId=>{
    const t=tests.find(x=>x.id===testId);if(!t)return;
    const r=results[testId]||{};
    t.fields.forEach(f=>{
      const key=f[0],domain=f[3]||t.domain;
      if(!byDomain[domain])return;
      let pct=null,src=null;
      const p=r.percentile&&r.percentile[key];
      const s=r.scaled&&r.scaled[key];
      if(p!=null&&p!==''&&!isNaN(+p)){pct=Math.max(0,Math.min(100,+p));src='אחוזון '+p;}
      else if(t.scaledProfile!==false&&s!=null&&s!==''&&!isNaN(+s)){
        pct=scaledToPercentile(+s);src='ציון תקן '+s;}
      if(pct!=null){byDomain[domain].values.push(pct);
        byDomain[domain].sources.push(t.name+' — '+f[1]+' ('+src+')');}
    });
    if(r.qual&&qualPct[r.qual]!=null)qualCandidates.push({t:t,qual:r.qual});
  });
  /* הערכה איכותית נכנסת רק לתחום שאין בו שום מדד מספרי — בלי תלות בסדר */
  qualCandidates.forEach(({t,qual})=>{
    if(byDomain[t.domain]&&!byDomain[t.domain].values.length){
      byDomain[t.domain].values.push(qualPct[qual]);
      byDomain[t.domain].sources.push(t.name+' — הערכה איכותית: '+qual);
    }
  });
  const profile=domains.map(d=>{
    const v=byDomain[d].values;
    const avg=v.length?Math.round(v.reduce((a,b)=>a+b,0)/v.length*10)/10:null;
    return {domain:d,percentile:avg,band:pctBand(avg),count:v.length,sources:byDomain[d].sources};
  });
  const scored=profile.filter(p=>p.percentile!=null);
  const mean=scored.length?scored.reduce((a,p)=>a+p.percentile,0)/scored.length:null;
  profile.forEach(p=>{
    p.relative=(p.percentile!=null&&mean!=null)?Math.round((p.percentile-mean)*10)/10:null;
    p.strength=p.percentile!=null&&(p.percentile>=60||(p.relative!=null&&p.relative>=20));
    p.weakness=p.percentile!=null&&(p.percentile<=25||(p.relative!=null&&p.relative<=-20));
  });
  const gaps=[];
  for(let i=0;i<scored.length;i++)for(let j=i+1;j<scored.length;j++){
    const diff=Math.abs(scored[i].percentile-scored[j].percentile);
    if(diff>=30)gaps.push({a:scored[i].domain,b:scored[j].domain,diff:Math.round(diff),
      higher:scored[i].percentile>scored[j].percentile?scored[i].domain:scored[j].domain});
  }
  gaps.sort((x,y)=>y.diff-x.diff);
  return {profile:profile,mean:mean==null?null:Math.round(mean*10)/10,gaps:gaps,
    strengths:profile.filter(p=>p.strength),weaknesses:profile.filter(p=>p.weakness)};
}
function suggestBattery(tagKeys,referralTags,ageY){
  const set=new Set();
  referralTags.forEach(t=>{if(tagKeys.includes(t[0]))t[2].forEach(id=>set.add(id));});
  if(ageY!=null&&ageY<6){set.delete('wisc');set.delete('moxo');set.add('wppsi');}
  if(ageY!=null&&ageY>=6)set.delete('wppsi');
  if(ageY!=null&&ageY>=17){set.delete('wisc');set.delete('wppsi');}
  return [...set];
}
function questionnaireScore(answers){
  const vals=Object.values(answers||{}).map(Number)
    .filter(v=>isFinite(v)&&v>=0&&v<=3);
  if(!vals.length)return null;
  const sum=vals.reduce((a,b)=>a+b,0),max=vals.length*3;
  return {sum:sum,max:max,answered:vals.length,pct:Math.round(sum/max*100)};
}
function fmtDate(iso){
  if(!iso)return '';
  const d=new Date(iso);if(isNaN(d))return iso;
  return d.toLocaleDateString('he-IL');
}
/* הרכבת דוח טקסט מלא מהנתונים — המאבחנת עורכת ומאשרת */
function assembleReport(ex,ctx){
  const L=[];
  const age=ageYears(ex.birthdate);
  L.push('דוח אבחון דידקטי');
  L.push('שם הנבדק/ת: '+(ex.name||'')+(age?' | גיל: '+age.label:'')+(ex.grade?' | כיתה: '+ex.grade:'')+(ex.school?' | בית ספר: '+ex.school:''));
  L.push('תאריך האבחון: '+fmtDate(ex.assessmentDate||new Date().toISOString().slice(0,10)));
  if(ctx&&ctx.diagnostician)L.push('המאבחנת: '+ctx.diagnostician+(ctx.license?' (רישיון/הסמכה: '+ctx.license+')':''));
  L.push('');
  L.push('1. רקע וסיבת הפניה');
  L.push(ex.referral||'—');
  if(ex.background){L.push('');L.push('רקע התפתחותי ולימודי:');L.push(ex.background);}
  if(ex.history){L.push('');L.push('היסטוריה לימודית ואבחונים קודמים:');L.push(ex.history);}
  L.push('');
  L.push('2. כלי האבחון');
  const administered=(ex.battery||[])
    .filter(id=>ex.results&&ex.results[id]&&ex.results[id].done)
    .map(id=>ctx.tests.find(t=>t.id===id)).filter(Boolean);
  const planned=(ex.battery||[])
    .filter(id=>!(ex.results&&ex.results[id]&&ex.results[id].done))
    .map(id=>ctx.tests.find(t=>t.id===id)).filter(Boolean);
  if(administered.length){L.push('הועברו והושלמו:');
    administered.forEach(t=>L.push('• '+t.name));}
  else L.push('טרם סומנו מבחנים כהושלמו.');
  if(planned.length)L.push('תוכננו וטרם הושלמו: '+planned.map(t=>t.name).join(', ')+'.');
  L.push('המבחנים הועברו בחומרים המקוריים והמורשים; הציונים והנורמות לפי מדריכי המבחנים.');
  L.push('');
  L.push('3. ממצאים לפי תחום');
  ctx.profileResult.profile.forEach(p=>{
    if(p.percentile==null){L.push('• '+p.domain+': לא נמדד באבחון זה.');return;}
    L.push('• '+p.domain+': אחוזון ממוצע '+p.percentile+' ('+p.band+'), על סמך '+p.count+' מדדים.');
    (p.sources||[]).forEach(src=>L.push('    – '+src));
  });
  if(ctx.profileResult.gaps.length){
    L.push('');
    L.push('פערים בולטים בין תחומים:');
    ctx.profileResult.gaps.slice(0,5).forEach(g=>L.push('• פער של כ־'+g.diff+' נקודות אחוזון בין '+g.a+' ל־'+g.b+' (גבוה יותר: '+g.higher+').'));
  }
  const obs=(ex.observations||[]);
  if(obs.length){L.push('');L.push('תצפית במהלך האבחון:');
    obs.forEach(o=>L.push('• '+(o.time?o.time+' ':'')+o.text));}
  L.push('');
  L.push('4. סיכום ופענוח');
  L.push((ex.interpretation&&ex.interpretation.text)||'—');
  L.push('');
  L.push('5. המלצות');
  const recs=ex.selectedRecs||[];
  if(recs.length)recs.forEach(r=>L.push('• '+r));else L.push('—');
  if((ex.tahiGoals||[]).length){
    L.push('');L.push('6. מטרות תח״י מוצעות');
    ex.tahiGoals.forEach(g=>L.push('• ['+g.domain+'] '+g.goal+(g.measure?' | מדידה: '+g.measure:'')+(g.target?' | יעד: '+g.target:'')));
  }
  L.push('');
  L.push('הופק באבחון־פרו.');
  L.push('הערה: דוח זה נערך בסיוע כלי ממוחשב לתיעוד ולחישוב; הפענוח, המסקנות וההמלצות הם באחריותה המקצועית של המאבחנת החתומה.');
  return L.join('\n');
}
function parentSummary(ex,ctx){
  const L=[];
  L.push('שלום, סיכום קצר של האבחון של '+(ex.name||'ילדכם')+':');
  const s=ctx.profileResult.strengths.map(p=>p.domain);
  const w=ctx.profileResult.weaknesses.map(p=>p.domain);
  if(s.length)L.push('תחומי חוזק: '+s.join(', ')+'.');
  if(w.length)L.push('תחומים שזקוקים לחיזוק: '+w.join(', ')+'.');
  const recs=(ex.selectedRecs||[]).slice(0,4);
  if(recs.length){L.push('המלצות עיקריות:');recs.forEach(r=>L.push('• '+r));}
  L.push('הדוח המלא יימסר בפגישת הסיכום. נשמח לתאם מועד.');
  if(ctx&&ctx.diagnostician)L.push(ctx.diagnostician);
  return L.join('\n');
}
function suggestTahiGoals(profileResult){
  const goals=[];
  profileResult.weaknesses.forEach(p=>{
    goals.push({domain:p.domain,
      goal:'שיפור בתחום '+p.domain+' (אחוזון נוכחי כ־'+p.percentile+')',
      baseline:'אחוזון '+p.percentile,target:'',measure:'מדד חוזר באותו כלי / מבדק כיתתי'});
  });
  return goals;
}
if(typeof module!=='undefined'&&module.exports){
  module.exports={ageYears,convertNorm,parseNormRows,scaledToPercentile,pctBand,computeProfile,
    suggestBattery,questionnaireScore,fmtDate,assembleReport,parentSummary,suggestTahiGoals};
}
