'use strict';
/* מנוע חיפוש עברי משותף — קנייה חכמה + בית.
   מבין: אותיות סופיות, גרשיים/מקפים, קיצורים (מ״ל/ק״ג/גר׳), אחוזים,
   יחיד/רבים, מילים חלקיות, סדר מילים חופשי ושגיאות כתיב קטנות.
   החיפוש תמיד על כל המאגר הארצי — הרדיוס משפיע על דירוג ומחיר מוצג,
   לעולם לא מסתיר מוצר.
   29.12.2026 (פסק מכשיר: ״סנו סושי לא נמצא, פי 6 פחות מוצרים״):
   - המאגר נבנה פעם אחת ומתווסף אליו בהדרגה (addEntries) — לא נבנה
     מחדש בכל סנכרון סניף (בנייה מלאה: ~2.5 שנ׳ ו~60MB במחשב, במכשיר
     הרבה יותר, והיא חזרה על עצמה בכל invalidate).
   - דירוג: מוצר שנמכר ביותר רשתות (pop) קודם — ״סנו סושי״ היה
     במקום 72 מתוך 135 ומתחת לקו התצוגה; עכשיו בעשירייה הראשונה.
   - search מחזיר גם total כדי שהממשק יציג ״נמצאו N״ ו״הצג עוד״ —
     שום תוצאה לא נחתכת בשקט. */
(function(root){
const FINAL={'ך':'כ','ם':'מ','ן':'נ','ף':'פ','ץ':'צ'};
const ABBR={'גר':'גרמ','גרם':'גרמ','מיליליטר':'מל','מילי':'מל','קילוגרם':'קג','קילו':'קג',
 'יחידה':'יח','יחידות':'יח','יחיד':'יח','אחוז':'','אחוזים':'','ליטרים':'ליטר','גרמים':'גרמ'};
function normHe(s){
 let t=String(s==null?'':s).toLowerCase()
  .replace(/[\u0591-\u05C7"'׳״`]/g,'')            /* ניקוד+גרשיים: מ"ל -> מל */
  .replace(/[%()[\]{}.,:;|/\\_+=*&^$#@!~<>?\-–—]/g,' ');
 t=t.replace(/[ךםןףץ]/g,c=>FINAL[c]);
 return t.replace(/\s+/g,' ').trim();
}
function canonToken(w){
 if(ABBR[w]!=null)return ABBR[w];
 if(/^\d+$/.test(w))return String(parseInt(w,10)); /* 03 -> 3 */
 return w;
}
function tokens(s){
 return normHe(s).split(' ').filter(Boolean).map(canonToken).filter(Boolean);
}
const STOP=new Set(['של','עם','את','על','אל','מן','או','גם','כל']);
function stem(w){
 if(w.length>=5&&/(ימ|ות)$/.test(w))return w.slice(0,-2);
 if(w.length>=4&&/(ה|ת|י)$/.test(w))return w.slice(0,-1);
 return w;
}
function editDist(a,b,max){
 const la=a.length,lb=b.length;
 if(Math.abs(la-lb)>max)return max+1;
 let prev=new Array(lb+1),cur=new Array(lb+1);
 for(let j=0;j<=lb;j++)prev[j]=j;
 for(let i=1;i<=la;i++){
  cur[0]=i;let best=cur[0];
  for(let j=1;j<=lb;j++){
   cur[j]=Math.min(prev[j]+1,cur[j-1]+1,prev[j-1]+(a[i-1]===b[j-1]?0:1));
   if(cur[j]<best)best=cur[j];
  }
  if(best>max)return max+1;
  const tmp=prev;prev=cur;cur=tmp;
 }
 return prev[lb];
}
/* ניקוד התאמה של מילת חיפוש למילה במאגר */
function tokenScore(q,w){
 if(q===w)return 10;
 if(q.length>=2&&w.startsWith(q))return w.length-q.length<=2?7:5; /* חלקי: חלב -> חלבי */
 if(w.length>=3&&q.startsWith(w)&&q.length-w.length<=3)return 6; /* רבים: גבינות/גבינה */
 const sq=stem(q),sw=stem(w);
 if(sq.length>=3&&sq===sw)return 6;                            /* יחיד/רבים */
 if(q.length>=3&&w.includes(q))return 4;
 if(q.length>=4){
  const max=q.length>=7?2:1;
  const d=editDist(q,w,max);
  if(d===1)return q.length===w.length?6:5; /* שגיאת אות אחת */
  if(d===2&&max===2)return 3;
 }
 return 0;
}
function indexEntry(U,e){
 const idx=U.list.length;
 e._nameToks=tokens(e.name);
 const seen=new Set();
 const addToks=toks=>{
  for(const t of toks){
   if(seen.has(t))continue;seen.add(t);
   let arr=U.vocab.get(t);
   if(!arr){arr=[];U.vocab.set(t,arr);U.vocabKeys.push(t);}
   arr.push(idx);
  }
 };
 addToks(e._nameToks);
 if(e.manuf)addToks(tokens(e.manuf));
 U.list.push(e);
 if(!U.byCode.has(e.code))U.byCode.set(e.code,e);
 return e;
}
function buildUniverse(entries){
 const U={list:[],vocab:new Map(),byCode:new Map(),vocabKeys:[],_matchCache:new Map()};
 for(const e of entries){
  if(!e||!e.code||!e.name)continue;
  if(U.byCode.has(e.code))continue;
  indexEntry(U,e);
 }
 return U;
}
/* הוספה הדרגתית: מוצרים חדשים נכנסים, קיימים מקבלים boost/pop גבוה
   יותר ושם ארוך יותר אם הגיע ממקור טוב יותר. בלי בנייה מחדש. */
function addEntries(U,entries){
 if(!U)return 0;
 let added=0;
 for(const e of entries){
  if(!e||!e.code||!e.name)continue;
  const cur=U.byCode.get(e.code);
  if(!cur){indexEntry(U,e);added++;continue;}
  if((e.boost||0)>(cur.boost||0))cur.boost=e.boost;
  if((e.pop||0)>(cur.pop||0))cur.pop=e.pop;
  if(e.indexPrice&&!cur.indexPrice){
   cur.indexPrice=e.indexPrice;cur.indexChain=e.indexChain;
   cur.indexCity=e.indexCity;cur.indexDate=e.indexDate;cur.chainsSeen=e.chainsSeen;
  }
  if(!cur.manuf&&e.manuf)cur.manuf=e.manuf;
  if(!cur.qty&&e.qty)cur.qty=e.qty;
  if(!cur.unit&&e.unit)cur.unit=e.unit;
 }
 if(added&&U._matchCache)U._matchCache.clear();
 return added;
}
/* לכל מילת חיפוש: מפה idx -> הניקוד הטוב ביותר */
function matchToken(U,q){
 const cached=U._matchCache.get(q);if(cached)return cached;
 const out=new Map();
 for(const w of U.vocabKeys){
  const sc=tokenScore(q,w);
  if(!sc)continue;
  for(const idx of U.vocab.get(w)){
   if((out.get(idx)||0)<sc)out.set(idx,sc);
  }
 }
 if(U._matchCache.size>400)U._matchCache.clear();
 U._matchCache.set(q,out);
 return out;
}
function search(U,query,limit){
 limit=limit||40;
 const raw=String(query||'').trim();if(!raw||!U)return[];
 /* ברקוד: מדויק, עם/בלי אפסים מובילים, או תחילית */
 const digits=raw.replace(/[\s-]/g,'');
 if(/^\d{6,13}$/.test(digits)){
  const hits=[];
  const stripped=digits.replace(/^0+/,'');
  for(const e of U.list){
   const c=String(e.code);
   if(c===digits||c.replace(/^0+/,'')===stripped)hits.push({entry:e,score:1000,relaxed:false});
   else if(digits.length>=8&&c.startsWith(digits))hits.push({entry:e,score:500,relaxed:false});
  }
  hits.sort((a,b)=>b.score-a.score||(b.entry.boost||0)-(a.entry.boost||0));
  const out=hits.slice(0,limit);out.total=hits.length;return out;
 }
 const qtoks=tokens(raw);
 if(!qtoks.length)return[];
 const required=qtoks.filter(t=>!STOP.has(t));
 const useToks=required.length?required:qtoks;
 const maps=useToks.map(t=>matchToken(U,t));
 function collect(activeMaps,relaxed){
  /* מתחילים מהמפה הקטנה ביותר */
  let base=0;
  for(let i=1;i<activeMaps.length;i++)if(activeMaps[i].size<activeMaps[base].size)base=i;
  const out=[];
  for(const [idx,sc0] of activeMaps[base]){
   let total=sc0,ok=true;
   for(let i=0;i<activeMaps.length;i++){
    if(i===base)continue;
    const sc=activeMaps[i].get(idx);
    if(!sc){ok=false;break;}
    total+=sc;
   }
   if(!ok)continue;
   const e=U.list[idx];
   let score=total*10+(e.boost||0);
   /* נמכר ביותר רשתות = כנראה זה שחיפשו (סנו סושי: 10 רשתות) */
   score+=Math.min(24,(e.pop||e.chainsSeen||0)*2);
   if(e._nameToks[0]===useToks[0])score+=15;
   else if(e._nameToks.includes(useToks[0]))score+=6;
   /* השם מתחיל בדיוק בביטוי שחופש */
   if(useToks.length>=2&&useToks.every((t,i)=>e._nameToks[i]===t))score+=12;
   if(e._nameToks.length<=useToks.length+2)score+=4;
   score-=Math.min(10,Math.max(0,e._nameToks.length-useToks.length-2));
   out.push({entry:e,score,relaxed:!!relaxed});
  }
  out.sort((a,b)=>b.score-a.score||a.entry.name.length-b.entry.name.length);
  return out;
 }
 let res=collect(maps,false);
 if(!res.length&&useToks.length>=2){
  /* ריכוך: מוותרים על המילה עם הכי מעט התאמות, ומסמנים כתוצאות קרובות */
  let drop=0;
  for(let i=1;i<maps.length;i++)if(maps[i].size<maps[drop].size)drop=i;
  res=collect(maps.filter((_,i)=>i!==drop),true);
 }
 const out=res.slice(0,limit);out.total=res.length;return out;
}
root.SearchCore={normHe,tokens,stem,tokenScore,buildUniverse,addEntries,search};
})(typeof window!=='undefined'?window:globalThis);
