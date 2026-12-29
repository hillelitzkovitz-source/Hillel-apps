'use strict';
const assert=require('assert');
const I=require('../assets/product-images.js');
let n=0;const ok=(c,m)=>{assert(c,m);n++;};

/* official tier wins, but only from a licensed table */
ok(I.pickOfficial('123')===null,'official table empty by default (no licence)');
ok(I.pickOfficial('123',{'123':{url:'https://x/y.jpg',source:'GS1'}}).s==='official','official from licensed table');
const offProd={selected_images:{front:{display:{en:'https://images.openfoodfacts.org/images/products/729/000/004/2442/front_en.15.400.jpg'}}},
 images:{front_en:{imgid:'4',sizes:{full:{w:300,h:400},'400':{w:300,h:400}}},'4':{uploader:'someone'}}};
ok(I.imageChain('123',offProd,{'123':{url:'https://x/y.jpg'}}).s==='official','official beats OFF');

/* OFF exact-barcode front: he preferred, full-res crop for product page */
const heProd={selected_images:{front:{display:{en:'https://i/front_en.3.400.jpg',he:'https://i/front_he.5.400.jpg'}}},
 images:{front_he:{imgid:'9',sizes:{full:{w:900,h:1200},'400':{w:300,h:400}}},'9':{uploader:'u1'}}};
const he=I.bestOffFront(heProd);
ok(he.ok&&he.lang==='he','he front preferred');
ok(he.uf==='https://i/front_he.5.full.jpg','full-res crop url');
ok(he.uploader==='u1','uploader kept for attribution/diagnostics');
const milk=I.bestOffFront(offProd);
ok(milk.ok&&milk.w===300&&milk.h===400,'milk front passes gate at 300x400');
ok(milk.uf===milk.u,'no fake upscale when full<=400');

/* quality gate: bad photo -> illustration, never junk */
const tiny={selected_images:{front:{display:{en:'https://i/front_en.1.400.jpg'}}},
 images:{front_en:{imgid:'1',sizes:{full:{w:80,h:60}}}}};
ok(!I.bestOffFront(tiny).ok,'tiny photo rejected');
const strip={selected_images:{front:{display:{en:'https://i/front_en.1.400.jpg'}}},
 images:{front_en:{imgid:'1',sizes:{full:{w:1200,h:200}}}}};
ok(!I.bestOffFront(strip).ok,'extreme aspect rejected');
ok(I.imageChain('729',null).s==='icon','not in OFF -> illustration');
ok(I.imageChain('729',{selected_images:{}}).s==='icon','no front -> illustration');
ok(I.bestOffFront({image_front_url:'https://i/x.400.jpg'}).ok,'legacy front accepted');

/* cache TTLs + OFF rate limit */
const now=Date.now();
ok(I.cacheFresh({s:'off',t:now-1000},now),'fresh off cache');
ok(!I.cacheFresh({s:'off',t:now-I.IMG_TTL_OK-1},now),'stale off cache rechecked');
ok(!I.cacheFresh({s:'icon',t:now-I.IMG_TTL_NONE-1},now),'miss rechecked weekly');
ok(I.offWaitMs([],now)===0,'no wait when idle');
const burst=Array.from({length:I.OFF_MAX_PER_MIN},(_,i)=>now-i*1000);
ok(I.offWaitMs(burst,now)>0,'wait after burst (OFF 15/min limit)');
ok(I.OFF_MAX_PER_MIN<15,'under published OFF limit');

/* labels + illustration */
ok(I.sourceLabel({s:'off'}).includes('לא תמונת יצרן'),'OFF labelled as user photo');
ok(I.sourceLabel({s:'icon'}).includes('איור'),'icon labelled');
for(const c of ['grains','legumes','nuts','plant','drinks','spreads','sweet','snacks','tea','supp','fresh','baking','other','unknown'])
  ok(I.categoryArt(c).startsWith('<svg'),'art for '+c);
console.log('image tests: '+n+'/'+n+' passed');
