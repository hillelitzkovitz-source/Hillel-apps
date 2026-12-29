/* מס־חכם — מנוע חישוב וטבלאות מס 2020-2026
   מקורות: לוחות הניכויים של רשות המסים, סעיף 121 לפקודה, דף שירות טופס 135 ב-gov.il.
   אומת 29.12.2026: מדרגות ונקודת זיכוי 2020 (219₪) ומועד 31.12.2026 מול דף טופס 135 ב־gov.il
   ומול טבלאות המבוססות על לוחות הניכויים; נקודות ילדים לפי שנה (שינויי 2022/2024). הערכים ניתנים לעריכה. */
(function (root) {
'use strict';
/* brackets: [ceilingAnnual, rate] ; last rate applies above previous ceiling (incl. surtax where noted) */
var TAX_YEARS = {
  2020: { creditPoint: 219, brackets: [[75960,.10],[108960,.14],[174960,.20],[243120,.31],[505920,.35],[651600,.47],[Infinity,.50]] },
  2021: { creditPoint: 218, brackets: [[75960,.10],[108960,.14],[174960,.20],[243120,.31],[505920,.35],[651600,.47],[Infinity,.50]] },
  2022: { creditPoint: 223, brackets: [[77400,.10],[110880,.14],[178080,.20],[247440,.31],[514920,.35],[663240,.47],[Infinity,.50]] },
  2023: { creditPoint: 235, brackets: [[81480,.10],[116760,.14],[187440,.20],[260520,.31],[542160,.35],[698280,.47],[Infinity,.50]] },
  2024: { creditPoint: 242, brackets: [[84120,.10],[120720,.14],[193800,.20],[269280,.31],[560280,.35],[721560,.47],[Infinity,.50]] },
  2025: { creditPoint: 242, brackets: [[84120,.10],[120720,.14],[193800,.20],[269280,.31],[560280,.35],[721560,.47],[Infinity,.50]] },
  2026: { creditPoint: 242, brackets: [[84120,.10],[120720,.14],[228000,.20],[301200,.31],[560280,.35],[721560,.47],[Infinity,.50]] }
};
/* שנים פתוחות להגשה: 6 שנים אחורה מהשנה הנוכחית (למשל ב־2026: 2020-2025) */
function openYears(now){ var y=(now||new Date()).getFullYear(), out=[];
  for(var i=y-6;i<y;i++) out.push(i); return out; }
var OPEN_YEARS = openYears();
/* מינימום תרומות סעיף 46 לפי שנה (מעל הסכום): 2020-2022: 190, 2023: 200, 2024+: 207 */
function donationMin(year){ return year<=2022?190:(year===2023?200:207); }
var DONATION_ABS_CAP = 10354816;
function nn(v){ var n=+v||0; return n>0?n:0; } /* clamp non-negative */
function deadlineFor(year){ return new Date(year+6,11,31,23,59,59); } /* 31.12 of year+6 */
function bracketTax(income, year, tables){
  var t=(tables&&tables[year])||TAX_YEARS[year]||TAX_YEARS[2025];
  income=Math.max(0,+income||0);
  var tax=0, prev=0, rows=[], marginal=0;
  for(var i=0;i<t.brackets.length;i++){
    var ceil=t.brackets[i][0], rate=t.brackets[i][1];
    if(ceil==null||ceil===Infinity||isNaN(+ceil)) ceil=Infinity; else ceil=+ceil;
    if(income<=prev) break;
    var part=Math.min(income,ceil)-prev;
    if(part>0){ tax+=part*rate; marginal=rate;
      rows.push({from:prev,to:Math.min(income,ceil),rate:rate,amount:part,tax:part*rate}); }
    prev=ceil;
  }
  return {tax:tax, rows:rows, marginal:marginal};
}
/* נקודות זיכוי לילדים לפי גיל בשנת המס. isMother: נקודות אם, אחרת אב */
function childPoints(age, isMother, year){
  year=+year||2025;
  if(age<0||age>18) return 0;
  if(year>=2024){
    if(age===0) return 2.5;
    if(age<=2) return 4.5;
    if(age===3) return 3.5;
    if(age<=5) return 2.5;
    if(age<=17) return isMother?2:1;
    return isMother?0.5:0;
  }
  if(age<=5) return age===0?1.5:2.5;
  if(age<=12) return year>=2022?(isMother?2:1):(isMother?1:0);
  if(age<=17) return isMother?1:0;
  return isMother?0.5:0; /* 18 */
}
function creditPoints(p, year){
  p=p||{}; var pts=2.25, detail=[['תושב ישראל',2.25]];
  if(p.sex==='female'){ pts+=0.5; detail.push(['אישה',0.5]); }
  if(p.singleParent){ pts+=1; detail.push(['הורה יחיד',1]); }
  var isMother = p.sex==='female'||!!p.singleParent;
  (p.children||[]).forEach(function(by){
    var age=year-(+by||0), cp=childPoints(age,isMother,year);
    if(cp>0){ pts+=cp; detail.push(['ילד/ה יליד/ת '+by+' (גיל '+age+')',cp]); }
  });
  [['olehPoints','עולה חדש'],['soldierPoints','חייל משוחרר'],['degreePoints','תואר אקדמי'],
   ['extraPoints','נקודות נוספות (ידני)']].forEach(function(f){
    var v=Math.min(10,nn(p[f[0]])); if(v>0){ pts+=v; detail.push([f[1],v]); } });
  if(p.pointsOverride!==''&&p.pointsOverride!=null&&!isNaN(+p.pointsOverride)){
    var ov=Math.min(30,nn(p.pointsOverride));
    return {points:ov, detail:[['הזנה ידנית',ov]], overridden:true};
  }
  return {points:Math.round(pts*100)/100, detail:detail, overridden:false};
}
/* זיכוי תרומות סעיף 46: 35%, מינימום שנתי, תקרה 30% מההכנסה החייבת */
function donationsCredit(donations, taxableIncome, year){
  donations=nn(donations);
  if(donations<=donationMin(year||2025)) return 0;
  var eligible=Math.min(donations, 0.30*nn(taxableIncome), DONATION_ABS_CAP);
  return eligible*0.35;
}
/* חישוב שנתי מלא ליחיד/זוג */
function calcYear(y, year, tables, now){
  y=y||{}; var p=y.personal||{}, inc=y.incomes||[], cr=y.credits||{}, sp=y.spouse||{};
  var t=(tables&&tables[year])||TAX_YEARS[year]||TAX_YEARS[2025];
  var salaryIncome=0, withheld=0, employers=0;
  inc.forEach(function(r){ salaryIncome+=nn(r.income); withheld+=nn(r.withheld); if(r.kind==='salary'||r.kind==='pension') employers++; });
  var other=nn(y.otherIncome), bl=nn(y.blBenefits);
  var taxable=Math.max(0, salaryIncome+other+bl - nn(cr.deductions));
  var cp=creditPoints(p,year);
  var pointsValue=cp.points*t.creditPoint*12;
  var donCredit=donationsCredit(cr.donations,taxable,year);
  var pensionCap=(cr.pensionCap===''||cr.pensionCap==null)?34000:nn(cr.pensionCap);
  var lifeCap=(cr.lifeCap===''||cr.lifeCap==null)?20000:nn(cr.lifeCap);
  var pensionCredit=0.35*Math.min(nn(cr.pensionDeposits), pensionCap);
  var lifeCredit=0.25*Math.min(nn(cr.lifeDeposits), lifeCap);
  var peripheryCap=(cr.peripheryCap===''||cr.peripheryCap==null)?Infinity:nn(cr.peripheryCap);
  var peripheryCredit=Math.min(taxable*Math.min(100,nn(cr.peripheryPct))/100, peripheryCap);
  var otherCredits=nn(cr.otherCredits);
  function taxFor(income, ptsVal, extraCredits){
    var b=bracketTax(income,year,tables);
    var due=Math.max(0, b.tax-ptsVal-extraCredits);
    return {bracket:b, due:due};
  }
  var mainCredits=donCredit+pensionCredit+lifeCredit+peripheryCredit+otherCredits;
  var separate, joint=null, chosen, mode='separate';
  var selfRes=taxFor(taxable,pointsValue,mainCredits);
  var spouseTaxable=sp.hasSpouse?Math.max(0,nn(sp.income)-nn(sp.deductions)):0;
  var spouseWithheld=sp.hasSpouse?nn(sp.withheld):0;
  /* בן/בת הזוג מקבל/ת נקודות ילדים בעמודה שלו/ה, לפי כללי אותה שנה */
  var spouseCp=creditPoints({sex:sp.sex,children:p.children||[]},year);
  var spousePointsValue=spouseCp.points*t.creditPoint*12;
  if(sp.hasSpouse && spouseTaxable>0){
    var spouseRes=taxFor(spouseTaxable,spousePointsValue,0);
    separate={due:selfRes.due+spouseRes.due, selfDue:selfRes.due, spouseDue:spouseRes.due, bracket:selfRes.bracket};
    var jointRes=taxFor(taxable+spouseTaxable, pointsValue+spousePointsValue, mainCredits);
    joint={due:jointRes.due, bracket:jointRes.bracket};
    if(joint.due<separate.due){ chosen=joint; mode='joint'; } else chosen=separate;
  } else {
    separate={due:selfRes.due, selfDue:selfRes.due, spouseDue:0, bracket:selfRes.bracket};
    chosen=separate;
  }
  /* רווח הון ודירה במסלולים נפרדים */
  var capGainTax=0.25*nn(y.capitalGains);
  var rentalTax=(y.rentalTrack==='marginal')?0:0.10*nn(y.rentalIncome);
  var rentalInTaxable = (y.rentalTrack==='marginal') ? nn(y.rentalIncome) : 0;
  if(rentalInTaxable){ /* חישוב מחדש כולל שכירות במס שולי */
    var redo=calcYear(Object.assign({},y,{otherIncome:nn(y.otherIncome)+rentalInTaxable,rentalIncome:0,rentalTrack:'flat'}),year,tables,now);
    redo.flags=detectFlags(y,employers,taxable,year);
    return redo;
  }
  var totalDue=chosen.due+capGainTax+rentalTax;
  var totalWithheld=withheld+spouseWithheld+nn(y.capitalWithheld);
  var diff=totalWithheld-totalDue; /* חיובי = החזר */
  var refund=Math.max(0,diff), owed=Math.max(0,-diff);
  /* ריבית והצמדה משוערות: 4% לשנה מתום שנת המס */
  var refDate=now||new Date();
  var yearsElapsed=Math.max(0,(refDate-new Date(year,11,31))/(365.25*24*3600*1000));
  var interest=refund*0.04*yearsElapsed;
  return {
    year:year, taxable:taxable, spouseTaxable:spouseTaxable, employers:employers,
    points:cp.points, pointsDetail:cp.detail, spousePoints:sp.hasSpouse?spouseCp.points:0, spousePointsDetail:sp.hasSpouse?spouseCp.detail:[], pointsValue:pointsValue, creditPointValue:t.creditPoint,
    donCredit:donCredit, pensionCredit:pensionCredit, lifeCredit:lifeCredit,
    peripheryCredit:peripheryCredit, otherCredits:otherCredits,
    bracket:chosen.bracket, mode:mode,
    separateDue:separate.due, jointDue:joint?joint.due:null,
    capGainTax:capGainTax, rentalTax:rentalTax,
    totalDue:totalDue, totalWithheld:totalWithheld,
    refund:refund, owed:owed, interest:interest, refundWithInterest:refund+interest,
    yearsElapsed:yearsElapsed,
    effectiveRate: taxable>0? (chosen.due/taxable*100):0,
    marginalRate: chosen.bracket.marginal*100,
    flags:detectFlags(y,employers,taxable,year)
  };
}
function detectFlags(y,employers,taxable,year){
  var flags=[], p=y.personal||{}, cr=y.credits||{};
  if(employers>=2) flags.push('שני מעסיקים או יותר באותה שנה — סיבה שכיחה להחזר');
  if(y.partialYear) flags.push('עבודה חלקית בשנה (התחלה/סיום באמצע שנה)');
  if(y.maternity) flags.push('חופשת לידה / דמי לידה מביטוח לאומי');
  if(y.unpaidLeave) flags.push('חופשה ללא תשלום');
  if(y.reserveDuty) flags.push('שירות מילואים');
  if(y.jobChange) flags.push('החלפת מקום עבודה במהלך השנה');
  if((p.children||[]).length) flags.push('נקודות זיכוי בגין ילדים — לוודא שדווחו למעסיק (טופס 101)');
  if(nn(cr.donations)>donationMin(year||2025)) flags.push('תרומות מוכרות סעיף 46 — זיכוי 35%');
  if(+cr.peripheryPct>0) flags.push('תושבות ביישוב מזכה — זיכוי פריפריה');
  if(p.degreePoints) flags.push('נקודות זיכוי בגין תואר אקדמי');
  if(p.soldierPoints) flags.push('נקודות זיכוי לחייל משוחרר');
  if(p.olehPoints) flags.push('נקודות זיכוי לעולה חדש');
  if(nn(y.capitalGains)>0) flags.push('רווחי הון (867) — לבדוק קיזוז הפסדים');
  if(nn(y.capitalGains)>721560) flags.push('רווחי הון מעל תקרת מס היסף — ייתכן מס נוסף מעבר ל־25%');
  if(taxable>0 && taxable<60000) flags.push('הכנסה שנתית נמוכה — ייתכן שנוכה מס ביתר');
  return flags;
}
function commission(refund,pct,vatPct){
  refund=nn(refund);
  var base=refund*Math.min(100,nn(pct))/100, vat=base*Math.min(100,nn(vatPct))/100;
  return {base:base,vat:vat,total:base+vat,netToClient:refund-base-vat};
}
var DOCS=[
 /* [id, title, category: must|need|optional, hint] */
 ['f106','טופס 106 מכל מעסיק','must','מכל מקום עבודה וקופת פנסיה באותה שנה'],
 ['bank','אישור ניהול חשבון / צילום צ׳ק','must','להפקדת ההחזר'],
 ['idcard','תעודת זהות + ספח','must','כולל פרטי ילדים'],
 ['bl','אישורי ביטוח לאומי','need','אבטלה, לידה, מילואים, פגיעה בעבודה'],
 ['f867','טופס 867 מהבנק/ברוקר','need','רווחי הון, ריבית, דיבידנד'],
 ['pension','אישורי הפקדות גמל וקרן השתלמות','need','לזיכוי לפי סעיפים 45א/47'],
 ['life','אישורי ביטוח חיים','need','לזיכוי 25%'],
 ['donations','קבלות תרומות סעיף 46','need','מקוריות, על שם הלקוח'],
 ['periphery','אישור תושבות יישוב מזכה','need','מהרשות המקומית'],
 ['discharge','תעודת שחרור מצה״ל/שירות לאומי','need','לנקודות חייל משוחרר'],
 ['degree','אישור זכאות לתואר','need','לנקודות תואר'],
 ['reserve','אישורי מילואים','need','טופס 3010'],
 ['f161','טופס 161 / אישורי פיצויים','need','פרישה, פיצויי פיטורין, פריסת מס'],
 ['divorce','הסכם גירושין / מזונות','need','להורה יחיד ומזונות'],
 ['oleh','תעודת עולה','need','לנקודות עולה חדש'],
 ['disability','אישורי נכות/פטור רפואי','need','ועדה רפואית'],
 ['rental','חוזי שכירות והכנסות מדירה','optional','אם יש הכנסת שכירות'],
 ['spouse106','טופס 106 של בן/בת הזוג','optional','לחישוב משותף/נפרד'],
 ['prev','שומות/אישורי הגשה משנים קודמות','optional','לבדיקת כפילות'],
 ['power','ייפוי כוח למייצג','optional','לטיפול מול רשות המסים']
];
function docProgress(docs){
  docs=docs||{}; var must=DOCS.filter(function(d){return d[2]==='must'});
  var done=0,total=DOCS.length,allDone=0,missing=[];
  DOCS.forEach(function(d){
    var s=docs[d[0]]&&docs[d[0]].status;
    if(s==='received'||s==='checked') allDone++;
    else if(d[2]==='must') missing.push(d[1]);
  });
  must.forEach(function(d){ var s=docs[d[0]]&&docs[d[0]].status; if(s==='received'||s==='checked') done++; });
  return {mustDone:done,mustTotal:must.length,allDone:allDone,total:total,
          pct:Math.round(allDone/total*100),mustPct:must.length?Math.round(done/must.length*100):100,missing:missing};
}
var api={TAX_YEARS:TAX_YEARS,OPEN_YEARS:OPEN_YEARS,openYears:openYears,donationMin:donationMin,deadlineFor:deadlineFor,bracketTax:bracketTax,
 childPoints:childPoints,creditPoints:creditPoints,donationsCredit:donationsCredit,
 calcYear:calcYear,detectFlags:detectFlags,commission:commission,DOCS:DOCS,docProgress:docProgress};
if(typeof module!=='undefined'&&module.exports) module.exports=api;
root.TaxCalc=api;
})(typeof window!=='undefined'?window:globalThis);
