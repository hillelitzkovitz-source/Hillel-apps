'use strict';
const fs=require('fs'),vm=require('vm');
const base=require('path').join(__dirname,'..','assets')+'/';
const assert=require('assert');
const storage={}; const els={};
function el(id){ if(!els[id]) els[id]={id,innerHTML:'',textContent:'',value:'',style:{},dataset:{},
 classList:{add(){},remove(){},toggle(){},contains(){return false}},
 addEventListener(){},focus(){},setSelectionRange(){}}; return els[id]; }
const ctx={console,setTimeout,clearTimeout,setInterval,clearInterval,
 localStorage:{getItem:k=>(k in storage?storage[k]:null),setItem:(k,v)=>{storage[k]=String(v)},removeItem:k=>{delete storage[k]}},
 navigator:{onLine:true,connection:{type:'wifi'}},
 document:{querySelector:s=>el(s),querySelectorAll:()=>[],addEventListener(){},body:{classList:{toggle(){}}},hidden:false,getElementById:id=>el('#'+id)},
 indexedDB:{open(){const r={};setTimeout(()=>{r.result={createObjectStore(){},transaction(){return{objectStore(){return{put(){},get(){const q={};setTimeout(()=>{q.result=undefined;q.onsuccess&&q.onsuccess()},0);return q},delete(){}}}}}};r.onsuccess&&r.onsuccess()},0);return r;}},
 fetch:()=>Promise.reject(new Error('offline-harness')),
 atob:s=>Buffer.from(s,'base64').toString('binary'),btoa:s=>Buffer.from(s,'binary').toString('base64'),
 TextDecoder,TextEncoder,URL,AbortController,CSS:{escape:s=>s},
 crypto:require('crypto').webcrypto,
 addEventListener(){},
};
ctx.window=ctx;ctx.globalThis=ctx;ctx.scrollTo=()=>{};
vm.createContext(ctx);
for(const f of ['nature.js','catalog.js','nature-ui.js','product-images.js','app.js']){
 try{vm.runInContext(fs.readFileSync(base+f,'utf8'),ctx,{filename:f});console.log('loaded',f,'OK');}
 catch(e){console.log('LOAD FAIL',f,e.stack.split('\n').slice(0,3).join(' | '));}
}
const run=s=>vm.runInContext(s,ctx);
(async()=>{
 await new Promise(r=>setTimeout(r,200));
 assert(run('catalogMap().size')>4000,'built-in catalog loaded');
 assert(run('_searchIndex.length')>4000,'search index built at init');
 for(const q of ['טחינה','קינואה','טופו','חלב שקדים','7290013927804','שיבולת שועל','טחינא']){
  const t0=Date.now();const res=run(`searchProducts(${JSON.stringify(q)},40)`);
  console.log('search',q,'->',res.length,'in',Date.now()-t0,'ms top:',res.slice(0,2).map(p=>p.name).join(' || '));
 }
 // hydrate 6 stores x 20k raw, ~5% nature names
 let t0=Date.now();
 await run(`(async()=>{for(let s=0;s<6;s++){const items=[];
   for(let i=0;i<20000;i++){const nature=i%20===0;
     items.push(['7290'+String(100000000+i),nature?('טחינה אורגנית '+i):('מוצר סופר רגיל '+i),'יצרן','500','גרם',10+(i%40),0,0]);}
   catalogs['shufersal|1|'+s]=await hydrate({key:'shufersal|1|'+s,chainId:'shufersal',storeName:'סניף '+s,city:'פתח תקווה',distKm:1+s},{items,promos:[],syncedAt:Date.now(),priceDate:'20261229'});}
  invalidateIndex();})()`);
 console.log('hydrate 6x20k raw:',Date.now()-t0,'ms kept per store',run("catalogs['shufersal|1|0'].items.size"));
 t0=Date.now();run('buildSearchIndex()');console.log('buildSearchIndex:',Date.now()-t0,'ms size',run('_searchIndex.length'));
 for(const q of ['טחינה','קינואה']){
  t0=Date.now();const res=run(`searchProducts(${JSON.stringify(q)},40)`);
  console.log('heavy search',q,'->',res.length,'in',Date.now()-t0,'ms priced',res.filter(p=>p.offers.length).length);
 }
 t0=Date.now();run(`searchQ='טחינה';currentScreen='search';renderSearchResults();`);
 console.log('renderSearchResults heavy:',Date.now()-t0,'ms html',String(els['#searchResults'].innerHTML).length);
 t0=Date.now();run('renderHome()');console.log('renderHome heavy:',Date.now()-t0,'ms');
 // nizat failure graceful (no bridge)
 run(`searchQ='טחינה';loadNizat('טחינה');`);
 await new Promise(r=>setTimeout(r,50));
 console.log('nizat diag',JSON.stringify(run('DIAG.nizat')));
 assert(run(`searchProducts('טחינה',5).length`)===5,'search works after nizat failure');
 assert(run('DIAG.nizat.ok')===false,'nizat failure recorded in diag');
 // barcode variants: catalog code 7290013927804 ; UPC variant drop leading? use code with leading zero in catalog
 const zeroCode=run(`[...catalogMap().keys()].find(c=>c.startsWith('0')&&c.length===13)||''`);
 console.log('zero-leading catalog code',zeroCode,'resolve 12-digit',zeroCode?run(`resolveBarcode('${zeroCode.slice(1)}')`):'-');
 run(`window.__onBarcode('7290013927804')`);
 assert(String(els['#modalCard'].innerHTML).includes('אחווה'),'catalog barcode opens product');
 run(`window.__onBarcodeError('denied')`);
 console.log('scan diag',JSON.stringify(run('DIAG.scan')));
 console.log('diagRows:\n'+run('diagRows().map(r=>r[0]+": "+r[1]).join("\\n")'));
 run(`currentScreen='settings';renderSettings();`);
 assert(String(els['#scr-settings'].innerHTML).includes('אבחון'),'diag card visible');
 assert(run(`searchProducts('טחינה',40).length`)>=20,'tahini results offline');
 console.log('app-search tests passed');
 process.exit(0);
})().catch(e=>{console.error(e);process.exit(1)});
