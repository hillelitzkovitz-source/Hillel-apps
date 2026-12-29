/* מדידת כיסוי חיפוש לפני/אחרי על אותו מדגם.
   לפני: האלגוריתם הישן (כל מילה חייבת להופיע כמחרוזת) על סניף אחד
   לכל רשת שנדגמה — כמו שהאפליקציה חיפשה בפועל ליד הבית.
   אחרי: SearchCore על המאגר הארצי המובנה המלא. */
global.window=global;
const fs=require('fs'),path=require('path');
const base='/home/hatch/workspace/prices-app-apk';
require(path.join(base,'assets/search-core.js'));
require(path.join(base,'assets/product-index.js'));
const queries=JSON.parse(fs.readFileSync(path.join(base,'search-audit/sample-queries.json'),'utf8'));
const beforeCorpus=JSON.parse(fs.readFileSync(path.join(base,'search-audit/before-corpus.json'),'utf8'));

/* --- old algorithm, exact port --- */
const normOld=s=>String(s||'').replace(/["'׳״]/g,'').replace(/-/g,' ').replace(/\s+/g,' ').trim().toLowerCase();
const oldIdx=beforeCorpus.map(p=>({code:p[0],name:p[1],manuf:p[2]||'',
  hay:normOld(p[1]+' '+(p[2]||'')+' '+p[0]),nameHay:normOld(p[1])}));
function searchOld(q,limit){
  const words=normOld(q).split(' ').filter(Boolean);if(!words.length)return[];
  const scored=[];
  for(const p of oldIdx){
    if(!words.every(w=>p.hay.includes(w)))continue;
    let score=p.code===String(q).trim()?100:0;
    for(const w of words){
      if(p.nameHay.startsWith(w))score+=10;
      else if(p.nameHay.split(' ').some(x=>x.startsWith(w)))score+=6;
      else if(p.nameHay.includes(w))score+=3;else score+=1;
    }
    scored.push({p,score});
  }
  scored.sort((a,b)=>b.score-a.score||a.p.name.length-b.p.name.length);
  return scored.slice(0,limit||30).map(x=>x.p);
}
/* --- new --- */
const entries=Object.keys(PRODUCT_INDEX).map(code=>{
  const a=PRODUCT_INDEX[code];
  return {code,name:a[0],manuf:a[1]||'',qty:a[2]||'',unit:a[3]||'',
    boost:a[4]>0?0:-6,indexPrice:a[4]||0};
});
const t0=Date.now();
const U=SearchCore.buildUniverse(entries);
const buildMs=Date.now()-t0;
function found(results,expect){
  const ne=SearchCore.normHe(expect);
  return results.some(r=>{
    const name=r.entry?r.entry.name:r.name;
    return name.includes(expect)||SearchCore.normHe(name).includes(ne);
  });
}
const rows=[];let oldHit=0,newHit=0,oldTop=0,newTop=0;
const times=[];
for(const {q,expect,kind} of queries){
  const o=searchOld(q,30);
  const ts=Date.now();
  const n=SearchCore.search(U,q,40);
  times.push(Date.now()-ts);
  const of=found(o,expect),nf=found(n,expect);
  const ot=o.length&&found(o.slice(0,5),expect),nt=n.length&&found(n.slice(0,5),expect);
  if(of)oldHit++;if(nf)newHit++;if(ot)oldTop++;if(nt)newTop++;
  rows.push({q,expect,kind,before:of,after:nf,beforeTop5:!!ot,afterTop5:!!nt,
    beforeFirst:o[0]?o[0].name:null,afterFirst:n[0]?n[0].entry.name:null,
    afterRelaxed:n.length?!!n[0].relaxed:false});
}
/* barcode queries: 10 known products from the index */
const barcodeSeeds=['חלב תנובה','במבה','קוטג','שוקולד פרה','קוקה קולה','ביסלי','טונה','לחם אחיד','יוגורט','חומוס'];
const barcodeRows=[];
for(const seed of barcodeSeeds){
  const hit=SearchCore.search(U,seed,1)[0];
  if(!hit)continue;
  const code=hit.entry.code;
  const o=searchOld(code,30),n=SearchCore.search(U,code,40);
  barcodeRows.push({seed,code,name:hit.entry.name,
    before:o.some(p=>p.code===code),after:n.some(r=>r.entry.code===code)});
}
const pct=(a,b)=>Math.round(1000*a/b)/10;
const report={
  built:new Date().toISOString(),
  beforeCorpusProducts:oldIdx.length,
  afterUniverseProducts:entries.length,
  afterWithObservedPrice:entries.filter(e=>e.indexPrice>0).length,
  universeBuildMs:buildMs,
  avgSearchMs:Math.round(times.reduce((a,b)=>a+b,0)/times.length*10)/10,
  maxSearchMs:Math.max.apply(null,times),
  queries:queries.length,
  beforeFound:oldHit,beforePct:pct(oldHit,queries.length),
  afterFound:newHit,afterPct:pct(newHit,queries.length),
  beforeTop5:oldTop,beforeTop5Pct:pct(oldTop,queries.length),
  afterTop5:newTop,afterTop5Pct:pct(newTop,queries.length),
  barcodeQueries:barcodeRows.length,
  barcodeBefore:barcodeRows.filter(r=>r.before).length,
  barcodeAfter:barcodeRows.filter(r=>r.after).length,
  missesAfter:rows.filter(r=>!r.after),
  missesBefore:rows.filter(r=>!r.before).map(r=>r.q),
  rows,barcodeRows
};
fs.writeFileSync(path.join(base,'search-audit/measure-results.json'),
  JSON.stringify(report,null,1));
console.log(JSON.stringify({...report,rows:undefined,barcodeRows},null,1));
