/* ===== מנוע חיפוש עברית — נרמול, גזע, כתיב מלא/חסר, דירוג רלוונטיות =====
   מחפש יחד: מאכלים שלי + מאגר כללי + אינדקס ישראלי (ברקוד→שם+יצרן)
   + Open Food Facts ישראל (ערכים+תמונה, אופליין) + צמרת (גנרי, אופליין).
   לא כל המילים חייבות להופיע — התאמה חלקית מדורגת, לא נזרקת. */
function normHe(s){return String(s||"").toLowerCase()
 .replace(/[\u0591-\u05C7]/g,"") /* ניקוד */
 .replace(/[ךםןףץ]/g,c=>({"ך":"כ","ם":"מ","ן":"נ","ף":"פ","ץ":"צ"}[c]))
 .replace(/["'׳״`.,()\-\\/\%+*_=:;!?[\]{}<>|~^]/g," ").replace(/\s+/g," ").trim();}
const STOP_HE=new Set(["עם","של","בטעם","טעם","ללא","תוספת","ב","ה","ו","את","על","או","גם","מארז","יח","יחידות","גרם","מל","ליטר","קג","אורגני","טבעי","טרי","קפוא"]);
const SYN_HE={"גבינצ":"גבינה צהובה","תפוא":"תפוחי אדמה","קוטג":"קוטג","יוגרט":"יוגורט","ציפס":"ציפס","שוקו":"שוקו","חלבון":"חלבון","אשל":"אשל","גיל":"גיל","לבן":"לבן","בסמתי":"בסמטי","מלאוח":"מלוואח","אוסם":"אסם","קורנפלקס":"קורנפלקס","מיונז":"מיונז","קטשופ":"קטשופ","ספגטי":"ספגטי","פטה":"פטה"};
const NONFOOD=["גילוח","שמפו","סבון","משחת שיניים","מברשת","נייר טואלט","מגבונים","חיתולים","אקונומיקה","כביסה","מרכך","ניקוי","מטהר","דאודורנט","קרם גוף","שפתון","לק","בושם","מזון לכלב","מזון לחתול","חול לחתול","שקיות אשפה","ניילון נצמד","נייר אפייה","חד פעמי","סוללות","נורה","צעצוע","גרביים","תחתונים","חולצה","מכנס","נעליים","מגבת","סדין","כרית","שמיכה","סיר","מחבת","סכין","מזלג","כף","צלחת","כוס","בקבוק ריק","קופסאות אחסון","מטאטא","יעה","דלי","ספוג","כפפות","מסכה","אלכוהול גל","חומר חיטוי","אבקת כביסה","נוזל כלים","טבליות מדיח","מלח למדיח","נר","גפרורים","מצית","סיגריות","טבק","וודקה","ויסקי","יין","בירה","ערק","ליקר","שמפניה","חלב אם","מזון לתינוקות","תחליף חלב"];
const NONFOOD_NORM=NONFOOD.map(x=>x.replace(/["'׳״]/g," ").replace(/\s+/g," ").trim());
function stemHe(t){
 if(t.length>4&&t.endsWith("יות"))t=t.slice(0,-3)+"י";
 else if(t.length>3&&t.endsWith("ים"))t=t.slice(0,-2);
 else if(t.length>3&&t.endsWith("ות"))t=t.slice(0,-2);
 if(t.length>3&&t.endsWith("ה"))t=t.slice(0,-1);
 else if(t.length>3&&t.endsWith("ת"))t=t.slice(0,-1);
 if(t.length>3&&t.endsWith("י"))t=t.slice(0,-1);
 return t;}
function foldHe(t){ /* כתיב מלא/חסר: יי→י, וו→ו, ה/א סופית, י/ו פנימיות */
 let s=t.replace(/יי/g,"י").replace(/וו/g,"ו");
 if(s.length>3)s=s[0]+s.slice(1,-1).replace(/[יו]/g,"")+s[s.length-1];
 if(s.length>2&&/[הא]$/.test(s))s=s.slice(0,-1);
 return s;}
const _tokFormsCache=new Map();
function tokForms(t){const c=_tokFormsCache.get(t);if(c)return c;
 const r=tokFormsRaw(t);if(_tokFormsCache.size<60000)_tokFormsCache.set(t,r);return r;}
function tokFormsRaw(t){
 const out=new Set([t]);
 const st=stemHe(t);out.add(st);out.add(foldHe(t));out.add(foldHe(st));
 if(t.length>=4&&"הובלמשכ".includes(t[0])){const p=t.slice(1);out.add(p);out.add(stemHe(p));out.add(foldHe(p));}
 if(t.length>=3&&t.startsWith("ה"))out.add(t.slice(1));
 return [...out].filter(x=>x.length>=2||x===t);}
function queryToks(q){
 let nq=normHe(q);
 const toks=[];
 for(let t of nq.split(" ").filter(Boolean)){
  if(SYN_HE[t]&&SYN_HE[t]!==t){for(const s of SYN_HE[t].split(" "))toks.push(s);}
  else toks.push(t);}
 return toks;}
let SEARCH_IDX=null;
function buildSearchIndex(){
 const entries=[],vocab=new Map();
 const add=(e)=>{e.i=entries.length;entries.push(e);
  e.nameNorm=normHe(e.name+" "+(e.brand||""));
  e.nameToks=e.nameNorm.split(" ").filter(Boolean);
  e.nonfood=NONFOOD_NORM.some(nf=>e.nameNorm.includes(nf));
  const forms=new Set();
  for(const t of e.nameToks)
   for(const f of tokForms(t))forms.add(f);
  e.forms=forms;
  for(const f of forms){let a=vocab.get(f);if(!a){a=[];vocab.set(f,a);}a.push(e.i);}};
 const off=typeof OFFIDX!=="undefined"&&OFFIDX?OFFIDX:{};
 const seenCode=new Set();
 if(typeof ILIDX!=="undefined"&&ILIDX)for(const code in ILIDX){
  const hit=ILIDX[code],o=off[code];
  seenCode.add(code);
  add({src:"il",code:code,name:hit[0],brand:hit[2]||(o?o.brand:"")||"",qty:hit[1]||0,
   kcal:o?o.kcal:null,img:o?o.img:"",off:o||null});}
 for(const code in off){if(seenCode.has(code))continue;const o=off[code];
  add({src:"off",code:code,name:o.name,brand:o.brand||"",qty:0,kcal:o.kcal,img:o.img||"",off:o});}
 if(typeof TZIDX!=="undefined"&&TZIDX)for(let i=0;i<TZIDX.length;i++){
  const r=TZIDX[i];add({src:"tz",code:"",tz:i,name:r[0],brand:"",qty:100,kcal:r[1],img:""});}
 SEARCH_IDX={entries:entries,vocab:vocab,vocabKeys:[...vocab.keys()].sort()};
 return SEARCH_IDX;}
function scoreEntry(e,qtoks,phrase,qforms){qforms=qforms||qtoks.map(tokForms);
 let score=0,matched=0,needed=0;
 const nameNorm=e.nameNorm||normHe(e.name+" "+(e.brand||""));
 const nameToks=e.nameToks||nameNorm.split(" ").filter(Boolean);
 for(let qi=0;qi<qtoks.length;qi++){const qt=qtoks[qi];
  const isNum=/^\d+(\.\d+)?$/.test(qt);
  const optional=STOP_HE.has(qt)&&qtoks.length>1;
  if(!optional)needed++;
  let best=0;
  if(isNum){if(nameToks.includes(qt))best=26;else if(nameToks.some(t=>/^\d/.test(t)))best=-4;}
  else if(nameToks.includes(qt))best=32;
  else{
   const qf=qforms[qi];
   for(const f of qf)if(e.forms.has(f)){best=Math.max(best,f===qt?30:25);break;}
   if(!best&&qt.length>=2)for(const t of nameToks)if(t.startsWith(qt)){best=19;break;}
   if(!best&&qt.length>=3&&nameNorm.includes(qt))best=11;
   if(!best&&qt.length>=5)for(const t of nameToks)if(Math.abs(t.length-qt.length)<=1&&lev(t,qt)<=1){best=13;break;}
  }
  if(best>0&&!optional)matched++;
  score+=optional?best*0.3:best;
 }
 if(needed&&matched===needed)score+=42;
 else if(needed>1)score-= (needed-matched)*16;
 if(phrase.length>=3){if(nameNorm.startsWith(phrase))score+=34;else if(nameNorm.includes(phrase))score+=22;}
 if(nameToks[0]&&qtoks.includes(nameToks[0]))score+=10;
 score-=Math.min(16,Math.max(0,nameToks.length-3)*2.5);
 if(nameToks.length<=3)score+=5;
 if(e.nonfood===undefined)e.nonfood=NONFOOD_NORM.some(nf=>nameNorm.includes(nf));
 if(e.nonfood)score-=38;
 if(e.kcal!=null)score+=6;
 if(e.img)score+=3;
 if(e.src==="tz")score+=2;
 return {score:score,matched:matched,needed:needed};}
function entryToFood(e){
 if(e.src==="tz"){const r=TZIDX[e.tz];
  return{id:"tz_"+e.tz,barcode:"",name:r[0],brand:"",image:"",emoji:"🥗",unit:"גרם",serving:100,
   quantity:"",kcal:r[1],protein:r[2],carbs:r[3],fat:r[4],fiber:r[5],sugar:r[6],sodium:r[7],
   nutriscore:"",ingredients:"",allergens:"",source:"מאגר צמרת — משרד הבריאות"};}
 const o=e.off;
 const f={id:(e.src==="off"?"off_":"ilx_")+e.code,barcode:e.code,name:e.name,brand:e.brand||"",
  image:e.img||(typeof S!=="undefined"&&S.imgCache[e.code])||"",emoji:"📦",unit:"גרם",
  serving:e.qty>=10&&e.qty<=5000?e.qty:100,quantity:e.qty?e.qty+" גרם":(o?o.qty||"":""),
  kcal:o?o.kcal:null,protein:o?o.p:null,carbs:o?o.c:null,fat:o?o.f:null,
  sugar:o?o.sugar:null,fiber:o?o.fiber:null,sodium:o?o.sodium:null,
  nutriscore:o?o.nutri||"":"",ingredients:"",allergens:"",
  source:o?"Open Food Facts + מאגר ישראלי":"מאגר מוצרים ישראלי",ilIndex:e.src==="il"};
 return f;}
let lastResults={};
function searchUnified(q,limit){
 limit=limit||30;
 const qtoks=queryToks(q);if(!qtoks.length)return[];
 const phrase=normHe(q);
 const qforms=qtoks.map(tokForms);
 const scored=[];
 /* שלי + מאגר כללי — ניקוד ישיר */
 for(const f of allFoods()){
  if(S.excluded.includes(f.id))continue;
  const e={src:"seed",name:f.name,brand:f.brand||"",kcal:f.kcal,img:f.image||"",
   forms:new Set(normHe(f.name+" "+(f.brand||"")).split(" ").flatMap(tokForms))};
  const r=scoreEntry(e,qtoks,phrase,qforms);
  if(r.matched>0){let s=r.score+8;
   if(S.customFoods.some(x=>x.id===f.id))s+=26;
   if(S.favorites.includes(f.id))s+=14;
   if(S.recent.includes(f.id))s+=8;
   scored.push([s,f]);}
 }
 /* אינדקסים גדולים — מועמדים מהמילון */
 if(!SEARCH_IDX&&(typeof ILIDX!=="undefined"&&ILIDX))buildSearchIndex();
 if(SEARCH_IDX){
  const cand=new Set();
  for(let qi=0;qi<qtoks.length;qi++){const qt=qtoks[qi];
   if(/^\d/.test(qt))continue;
   for(const f of tokForms(qt)){const a=SEARCH_IDX.vocab.get(f);if(a)for(const i of a)cand.add(i);}
   if(qt.length>=2){const keys=SEARCH_IDX.vocabKeys;
    let lo=0,hi=keys.length;
    while(lo<hi){const mid=(lo+hi)>>1;if(keys[mid]<qt)lo=mid+1;else hi=mid;}
    for(let ki=lo;ki<keys.length&&keys[ki].startsWith(qt);ki++){
     if(keys[ki].length>qt.length){const a=SEARCH_IDX.vocab.get(keys[ki]);for(const i of a)cand.add(i);}}}
   if(qt.length>=3&&cand.size<400)for(const k of SEARCH_IDX.vocabKeys)
    if(k.length>qt.length&&k.includes(qt)){const a=SEARCH_IDX.vocab.get(k);for(const i of a)cand.add(i);}
  }
  let candArr=[...cand];
  if(candArr.length>1500){
   const quick=candArr.map(i=>{const e=SEARCH_IDX.entries[i];let m=0;
    for(const qf of qforms)for(const f of qf)if(e.forms.has(f)){m++;break;}
    return [m*10+(e.kcal!=null?2:0)-Math.min(6,e.nameToks.length),i];});
   quick.sort((a,b)=>b[0]-a[0]);
   candArr=quick.slice(0,1500).map(x=>x[1]);
  }
  for(const i of candArr){
   const e=SEARCH_IDX.entries[i];
   const r=scoreEntry(e,qtoks,phrase,qforms);
   if(r.matched>0)scored.push([r.score,e]);
  }
 }
 scored.sort((a,b)=>b[0]-a[0]);
 const out=[],seen=new Set();
 for(const [s,x] of scored){
  const f=x.src&&x.src!=="seed"&&x.forms&&!x.id?entryToFood(x):x;
  const key=f.barcode?("b"+f.barcode):("n"+normHe(f.name));
  if(seen.has(key))continue;seen.add(key);
  f._score=Math.round(s);lastResults[f.id]=f;out.push(f);
  if(out.length>=limit)break;
 }
 return out;}
function ilSearch(q,limit){
 return searchUnified(q,(limit||20)*2).filter(f=>f.barcode).slice(0,limit||20);}
function tzSearch(q,limit){
 return searchUnified(q,(limit||20)*2).filter(f=>f.id.startsWith("tz_")).slice(0,limit||20);}
function offSearchLocal(q,limit){
 return searchUnified(q,(limit||20)*2).filter(f=>f.barcode&&f.kcal!=null).slice(0,limit||20);}
function searchLocal(q){
 const qtoks=queryToks(q);if(!qtoks.length)return[];
 const phrase=normHe(q),qforms=qtoks.map(tokForms),scored=[];
 for(const f of allFoods()){
  if(S.excluded.includes(f.id))continue;
  const e={src:"seed",name:f.name,brand:f.brand||"",kcal:f.kcal,img:f.image||"",
   forms:new Set(normHe(f.name+" "+(f.brand||"")).split(" ").flatMap(tokForms))};
  const r=scoreEntry(e,qtoks,phrase,qforms);
  if(r.matched>0){let s=r.score;
   if(S.favorites.includes(f.id))s+=14;
   if(S.recent.includes(f.id))s+=8;
   scored.push([s,f]);}
 }
 return scored.sort((a,b)=>b[0]-a[0]).slice(0,40).map(x=>x[1]);}
