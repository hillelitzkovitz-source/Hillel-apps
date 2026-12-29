'use strict';
/* Coverage sample: before (v1.3.1 logic, nearest store only) vs
   after (v1.4 built-in catalog + Hebrew search, offline).
   Before simulation = exactly what 1.3.1 did on הלל's phone:
   discoverChain synced ONE nearest store (BE גבעת שמואל, a pharmacy,
   5,062 items / ~21 nature-tagged), search = every query word must
   be a substring of name+manufacturer+barcode (old normHe), and a
   result needed a live offer inside the radius.
   After = matchScore over the built-in catalog, no sync at all.
   Live-price column = barcode present in one of 6 nearby Shufersal
   stores fetched live 2026-12-29 (70,241,164,757,645,287). */
const fs=require('fs');
const N=require('../assets/nature.js');
global.window={};require('../assets/catalog.js');
const catalog=window.NATURE_CATALOG;
const be=JSON.parse(fs.readFileSync('/tmp/shuf_645.json','utf8'));
const nearCodes=new Set();
for(const sid of ['70','241','164','757','645','287']){
 try{for(const i of JSON.parse(fs.readFileSync('/tmp/shuf_'+sid+'.json','utf8')))nearCodes.add(i.ItemCode);}catch(e){}
}
const oldNorm=s=>String(s||'').replace(/["'׳״]/g,'').replace(/-/g,' ').replace(/\s+/g,' ').trim().toLowerCase();
function before(q){
 const words=oldNorm(q).split(' ').filter(Boolean);
 return be.filter(i=>{const hay=oldNorm(i.ItemName+' '+(i.ManufacturerName||'')+' '+i.ItemCode);
  return words.every(w=>hay.includes(w));}).length;
}
function after(q){
 const scored=[];
 for(const r of catalog){
  const s=N.matchScore(q,r[1],r[2],r[0]);
  if(s>0)scored.push({r,s});
 }
 scored.sort((a,b)=>b.s-a.s);
 const top=scored[0];
 return {n:scored.length,top:top?top.r[1]:'',score:top?top.s:0,
  priced:scored.slice(0,30).some(x=>nearCodes.has(x.r[0]))};
}
const SAMPLE=['קינואה','קינואה אורגנית','טחינה אורגנית','טחינה גולמית','חלב שקדים','משקה סויה',
 'קמח כוסמין','שמן קוקוס','גרנולה','טופו','חטיפי אנרגיה','תמרים','אגוזים','קפה אורגני','דבש',
 'סילאן','חומץ תפוחים','זרעי צ׳יה','פשתן','עדשים','שעועית','אורז מלא','פסטה מלאה','שוקולד מריר',
 'יוגורט סויה','גבינה טבעונית','ביצים אורגניות','ירקות אורגניים','מיץ','תה צמחים','ויטמינים',
 'פרוביוטיקה','חלבון אפונה','מייפל','אגבה','קקאו','מאצ׳ה','ספירולינה','כלורלה','מיסו','טמפה',
 'סייטן','חמאת בוטנים טבעית','שיבולת שועל','קוואקר','כוסמת','חומוס','שקדים','קשיו','צימוקים',
 'שמן זית','ללא גלוטן','ללא סוכר','טבעוני','אורגני','קינוא','טחינא','גרנולא','שוקולד מריר 70',
 'quinoa','tofu','חלב שיבולת שועל','קמח שקדים','אבקת חלבון','נבטים','עגבניות אורגניות'];
let bFound=0,aFound=0,pFound=0;
const lines=[];
for(const q of SAMPLE){
 const b=before(q),a=after(q);
 const bf=b>0,af=a.score>=40;
 if(bf)bFound++;if(af)aFound++;if(af&&a.priced)pFound++;
 lines.push([q,bf?b:'—',af?a.n:'—',af&&a.priced?'₪':'',a.top].join('\t'));
}
const pct=n=>Math.round(100*n/SAMPLE.length)+'%';
const summary={sample:SAMPLE.length,before:bFound,beforePct:pct(bFound),
 after:aFound,afterPct:pct(aFound),afterWithLivePriceNear:pFound,
 afterWithLivePricePct:pct(pFound),catalog:catalog.length,
 beforeStore:'BE גבעת שמואל (הקרוב ביותר, היחיד שסונכרן ב־1.3.1)',beforeItems:be.length};
console.log(lines.join('\n'));
console.log(JSON.stringify(summary,null,1));
fs.writeFileSync(__dirname+'/search-sample-results.json',
 JSON.stringify({summary,rows:lines.map(l=>l.split('\t'))},null,1));
