'use strict';
/* Live image-source coverage sample, 2026-12-29.
   OFF product reads paced 4.3s apart (published limit 15/min/IP). */
const fs=require('fs');
global.window={};require('/home/hatch/workspace/teva-app-apk/assets/catalog.js');
const catalog=window.NATURE_CATALOG;
const N=require('/home/hatch/workspace/teva-app-apk/assets/nature.js');
const QUERIES=['קינואה אורגנית','טחינה גולמית','חלב שקדים','משקה סויה','קמח כוסמין','שמן קוקוס','גרנולה','טופו','דבש','סילאן','חומץ תפוחים','זרעי צ׳יה','עדשים','אורז מלא','שוקולד מריר','יוגורט סויה','תה צמחים','פרוביוטיקה','מייפל','קקאו','ספירולינה','חמאת בוטנים','שיבולת שועל','כוסמת','שקדים','קשיו','שמן זית','קמח שקדים','אבקת חלבון','חטיפי אנרגיה','תמרים','קפה אורגני','פסטה מלאה','גבינה טבעונית','מיסו','אגבה','מאצ׳ה','צימוקים','חומוס','אגוזים'];
const sample=[];const seen=new Set();
function add(code,name,src){if(!code||seen.has(code)||String(code).startsWith('gen:'))return;seen.add(code);sample.push({code,name,src});}
/* milk — הלל's example */
add('7290000042442','חלב תנובה 3% קרטון 1 ליטר','milk');
add('7290000042008','חלב תנובה 3% שקית 1 ליטר','milk');
add('7290004125578','משקה סויה אלטרנטיב 1 ליטר','milk-alt');
for(const q of QUERIES){
 let best=null,bs=0;
 for(const r of catalog){const s=N.matchScore(q,r[1],r[2],r[0]);if(s>bs){bs=s;best=r;}}
 if(best)add(best[0],best[1],'query:'+q);
}
/* deterministic spread across catalog to reach >=48 */
for(let i=97;sample.length<48&&i<catalog.length;i+=97)add(catalog[i][0],catalog[i][1],'spread');
console.log('sample',sample.length);
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const rows=[];
 for(const [idx,it] of sample.entries()){
  if(idx)await sleep(4300);
  const row={...it,offFound:false,front:null,quality:'icon',reason:''};
  try{
   const r=await fetch('https://world.openfoodfacts.org/api/v2/product/'+it.code+'.json?fields=code,product_name,brands,selected_images,images,image_front_url,image_front_small_url,labels_tags',
     {headers:{'User-Agent':'KniyaOrganit-Research - Android - Version 1.4.0'}});
   row.http=r.status;
   const j=await r.json();
   const p=j&&j.product;
   if(p){
    row.offFound=true;row.offName=p.product_name||'';
    const sel=p.selected_images&&p.selected_images.front;
    const langs=sel&&sel.display?Object.keys(sel.display):[];
    const lang=langs.includes('he')?'he':langs.includes('en')?'en':langs[0];
    const imgMeta=lang&&p.images?p.images['front_'+lang]:null;
    const full=imgMeta&&imgMeta.sizes&&imgMeta.sizes.full;
    const disp=imgMeta&&imgMeta.sizes&&imgMeta.sizes['400'];
    if(sel&&lang){
     row.front={lang,url:sel.display[lang],fullW:full&&full.w,fullH:full&&full.h,dispW:disp&&disp.w,dispH:disp&&disp.h,
       uploader:imgMeta&&p.images[imgMeta.imgid]?p.images[imgMeta.imgid].uploader:''};
     const w=(full&&full.w)||(disp&&disp.w)||0,h=(full&&full.h)||(disp&&disp.h)||0;
     const ratio=w&&h?Math.max(w,h)/Math.min(w,h):99;
     if(Math.max(w,h)>=200&&Math.min(w,h)>=100&&ratio<=3.2)row.quality='off';
     else{row.quality='icon';row.reason='front too small/extreme '+w+'x'+h;}
    }else if(p.image_front_url){row.front={url:p.image_front_url,legacy:true};row.quality='off-legacy';}
    else row.reason='no front image';
   }else row.reason='not in OFF';
  }catch(e){row.reason='fetch error '+e.message;}
  rows.push(row);
  console.log(idx+1,it.code,row.quality,row.front?(row.front.fullW+'x'+row.front.fullH+' '+row.front.lang+' up='+(row.front.uploader||'')):'',it.name.slice(0,40),row.reason);
 }
 const n=rows.length;
 const off=rows.filter(r=>r.quality.startsWith('off')).length;
 const icon=n-off;
 const summary={date:'2026-12-29',sample:n,official:0,officialPct:'0%',
   off,offPct:Math.round(100*off/n)+'%',icon,iconPct:Math.round(100*icon/n)+'%',
   offFound:rows.filter(r=>r.offFound).length,
   note:'official=0: no legally accessible official source (see research doc); OFF=exact-barcode front passing quality gate; icon=clean category illustration'};
 console.log(JSON.stringify(summary,null,1));
 fs.writeFileSync('/tmp/img-sample-results.json',JSON.stringify({summary,rows},null,1));
})();
