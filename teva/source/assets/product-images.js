'use strict';
/* קנייה אורגנית — product image chain (pure logic, unit-tested).
   הלל 29.12: ״התמונות של המוצרים זה סתם אנשים שצילמו… למה אין מאגר
   תמונות מוצרים אמיתי וברמה גבוהה??״
   Research 2026-12-29 (docs/product-images-research.md): there is no
   legally accessible official packshot source for Israeli groceries
   without a commercial licence — retailer sites forbid reuse in their
   terms, GS1/Verified-by-GS1 and Brandbank are licence/API-key services,
   manufacturer sites have no barcode API. So the chain is honest:
     1. official licensed image (OFFICIAL_IMAGES — empty until a licence
        exists; never fill it by scraping a retailer/manufacturer site)
     2. best exact-barcode Open Food Facts front photo (CC BY-SA),
        quality-gated, labelled in the UI as a user photo
     3. clean category illustration (never a bad/wrong photo)
   No name-search fallback: a photo of a different product is worse
   than an illustration. */
(function(root){
/* Fill ONLY from a licensed feed (GS1/Brandbank/retailer agreement).
   code -> {url,urlFull,w,h,source} */
const OFFICIAL_IMAGES={};
const IMG_TTL_OK=30*86400000;    /* recheck a found image monthly */
const IMG_TTL_NONE=7*86400000;   /* recheck a miss weekly */
const OFF_MAX_PER_MIN=12;        /* OFF published limit: 15 product reads/min/IP */

function pickOfficial(code,table){
 const t=table||OFFICIAL_IMAGES;
 const e=t&&t[code];
 if(!e||!e.url)return null;
 return {s:'official',u:e.url,uf:e.urlFull||e.url,w:e.w||0,h:e.h||0,src:e.source||'רשמי'};
}
/* Best OFF front photo for an exact barcode product object.
   Prefers the selected front crop (he > en > any language), uses the
   full-resolution crop for the product page, and rejects photos that
   are too small or extreme-aspect instead of showing junk. */
function bestOffFront(p){
 if(!p)return {ok:false,reason:'not-in-off'};
 const sel=p.selected_images&&p.selected_images.front;
 const disp=sel&&sel.display;
 if(disp){
  const langs=Object.keys(disp);
  const lang=langs.includes('he')?'he':langs.includes('en')?'en':langs[0];
  const meta=p.images&&p.images['front_'+lang];
  const full=meta&&meta.sizes&&meta.sizes.full;
  const d400=meta&&meta.sizes&&meta.sizes['400'];
  const w=(full&&full.w)||(d400&&d400.w)||0;
  const h=(full&&full.h)||(d400&&d400.h)||0;
  const url=disp[lang];
  const verdict=qualityGate(w,h);
  if(!verdict.ok)return {ok:false,reason:verdict.reason,w,h,lang};
  return {ok:true,s:'off',u:url,
   uf:(full&&Math.max(full.w,full.h)>400)?url.replace(/\.400\.jpg$/,'.full.jpg'):url,
   w,h,lang,
   uploader:(meta&&p.images[meta.imgid]&&p.images[meta.imgid].uploader)||''};
 }
 if(p.image_front_url){
  /* legacy field, no dimensions known — accept but mark unknown size */
  return {ok:true,s:'off',u:p.image_front_url,uf:p.image_front_url,w:0,h:0,lang:'',uploader:'',legacy:true};
 }
 return {ok:false,reason:'no-front'};
}
function qualityGate(w,h){
 if(!w||!h)return {ok:true}; /* unknown dims: OFF display is 400px-capped */
 if(Math.max(w,h)<200)return {ok:false,reason:'too-small '+w+'x'+h};
 if(Math.min(w,h)<100)return {ok:false,reason:'too-narrow '+w+'x'+h};
 if(Math.max(w,h)/Math.min(w,h)>3.2)return {ok:false,reason:'extreme-aspect '+w+'x'+h};
 return {ok:true};
}
/* Full chain for one barcode. offProduct may be null (not fetched yet
   is the caller's state; here null means OFF has no such product). */
function imageChain(code,offProduct,table){
 const off=pickOfficial(code,table);
 if(off)return off;
 const best=bestOffFront(offProduct);
 if(best.ok)return best;
 return {s:'icon',reason:best.reason};
}
function cacheFresh(entry,now){
 if(!entry||!entry.t)return false;
 const ttl=entry.s==='icon'?IMG_TTL_NONE:IMG_TTL_OK;
 return (now||Date.now())-entry.t<ttl;
}
/* ms to wait before the next OFF product read, given past read times. */
function offWaitMs(readTimes,now){
 now=now||Date.now();
 const recent=(readTimes||[]).filter(t=>now-t<60000);
 if(recent.length<OFF_MAX_PER_MIN)return 0;
 return Math.max(0,60000-(now-Math.min.apply(null,recent))+250);
}
function sourceLabel(entry){
 if(!entry)return '';
 if(entry.s==='official')return 'תמונת יצרן רשמית'+(entry.src?' · '+entry.src:'');
 if(entry.s==='off')return 'תמונת משתמשים מ־Open Food Facts (CC BY-SA) — לא תמונת יצרן';
 return 'איור קטגוריה — אין תמונה איכותית למוצר זה';
}
/* Clean line illustrations per category (no emoji, no fake photo). */
const ART={
 grains:'<path d="M32 56V22M32 30c-7-1-11-6-12-13 7 1 11 6 12 13Zm0 0c7-1 11-6 12-13-7 1-11 6-12 13ZM32 42c-7-1-11-6-12-13 7 1 11 6 12 13Zm0 0c7-1 11-6 12-13-7 1-11 6-12 13Z"/>',
 legumes:'<path d="M22 14c10 4 18 14 18 26 0 8-5 13-11 13S18 47 18 38c0-10 2-18 4-24Z"/><circle cx="29" cy="30" r="3"/><circle cx="29" cy="41" r="3"/>',
 nuts:'<path d="M32 12c9 7 14 14 14 23a14 14 0 1 1-28 0c0-9 5-16 14-23Z"/><path d="M32 22v26"/>',
 plant:'<path d="M32 54V34M32 34C32 24 25 17 14 16c1 11 8 18 18 18Zm0-6c0-9 6-15 16-16-1 10-7 16-16 16Z"/><path d="M18 56h28"/>',
 drinks:'<path d="M27 10h10v8l4 6v30a4 4 0 0 1-4 4H27a4 4 0 0 1-4-4V24l4-6Z"/><path d="M23 36h18"/>',
 spreads:'<path d="M24 16h16M26 16v6l-3 6v24a4 4 0 0 0 4 4h10a4 4 0 0 0 4-4V28l-3-6v-6"/><circle cx="32" cy="42" r="6"/>',
 sweet:'<path d="M24 22h16l3 8v22a4 4 0 0 1-4 4H25a4 4 0 0 1-4-4V30Z"/><path d="M24 22c0-5 16-5 16 0M21 38h22"/>',
 snacks:'<rect x="16" y="18" width="32" height="30" rx="4"/><path d="M16 30h32M27 18v30M38 18v30"/>',
 tea:'<path d="M16 26h28v12a12 12 0 0 1-24 0Z"/><path d="M44 29h3a6 6 0 0 1 0 12h-4M25 18c0-3 4-3 4-6M35 18c0-3 4-3 4-6"/>',
 supp:'<rect x="14" y="24" width="36" height="16" rx="8" transform="rotate(-35 32 32)"/><path d="M27 21l10 14"/>',
 fresh:'<path d="M32 34v20M32 34c-9 0-16-6-16-14 0-7 6-11 11-10 1-4 5-6 9-5 6 1 10 6 9 12 4 2 5 7 2 11-3 4-9 6-15 6Z"/>',
 baking:'<path d="M14 34a10 10 0 0 1 4-19 14 14 0 0 1 28 0 10 10 0 0 1 4 19v16a4 4 0 0 1-4 4H18a4 4 0 0 1-4-4Z"/><path d="M24 28l6 6M36 26l6 6"/>',
 other:'<path d="M32 54V36M32 36C32 25 24 17 12 16c1 12 9 20 20 20Zm0-8c0-10 7-17 19-18-1 11-8 18-19 18Z"/>'};
function categoryArt(catId){
 const p=ART[catId]||ART.other;
 return '<svg class="cat-art" viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+p+'</svg>';
}
const api={OFFICIAL_IMAGES,IMG_TTL_OK,IMG_TTL_NONE,OFF_MAX_PER_MIN,
 pickOfficial,bestOffFront,qualityGate,imageChain,cacheFresh,offWaitMs,
 sourceLabel,categoryArt};
root.ProductImages=api;
for(const k of Object.keys(api))root[k]=api[k];
if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
