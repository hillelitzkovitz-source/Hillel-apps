'use strict';
const assert=require('assert');
const N=require('../assets/nature.js');
let n=0;const ok=(c,m)=>{assert(c,m);n++;};
// tags from Hebrew names
ok(N.natureTags('קינואה אורגנית 500 גרם').includes('organic'),'organic he');
ok(N.natureTags('טופו טבעוני').includes('vegan'),'vegan he');
ok(N.natureTags('פסטה ללא גלוטן').includes('glutenFree'),'gf he');
ok(N.natureTags('ריבה ללא תוספת סוכר').includes('sugarFree'),'sf he');
ok(N.natureTags('שמן זית טבעי').includes('natural'),'natural he');
ok(N.natureTags('Organic Oat Milk').includes('organic'),'organic en');
ok(N.natureTags('חלב 3% תנובה').length===0,'plain milk no tags');
ok(!N.natureTags('טבעוני').includes('natural'),'vegan is not natural tag');
// OFF labels
ok(N.natureTags('מוצר','',['en:organic','en:vegan']).join()=== 'organic,vegan','off labels');
ok(N.natureTags('מוצר','',['en:no-added-sugar']).includes('sugarFree'),'off sugar');
ok(N.natureTags('מוצר','',['en:gluten-free']).includes('glutenFree'),'off gf');
// filters: AND semantics
ok(N.matchesNatureFilters(['organic','vegan'],['organic']),'filter subset');
ok(!N.matchesNatureFilters(['organic'],['organic','vegan']),'filter AND');
ok(N.matchesNatureFilters([],[]),'no filter passes');
// ranking: nature above plain, filtered tag above other nature
ok(N.natureScore(['organic'],[])>N.natureScore([],[]),'organic boost');
ok(N.natureScore(['vegan'],['vegan'])>N.natureScore(['natural'],['vegan']),'filter boost');
// stores honesty
const byId=id=>N.NATURE_STORES.find(s=>s.id===id);
ok(byId('shufersalgreen').status==='connected','green connected');
for(const id of ['nizat','tevcastel','anise','binyamina','eranorgani','zest','vegansupplies'])
  ok(byId(id).status==='link'&&byId(id).home.startsWith('https://'),id+' link only');
ok(byId('edenteva').status==='excluded'&&!byId('edenteva').home,'eden excluded, no link');
ok(N.storeSearchUrl(byId('edenteva'),'קינואה')===null,'eden no search url');
ok(N.storeSearchUrl(byId('nizat'),'קינואה אורגנית').includes('site%3Anizat.com')&&N.storeSearchUrl(byId('nizat'),'קינואה אורגנית').includes(encodeURIComponent('קינואה אורגנית')),'nizat prepared site search');
ok(N.storeSearchUrl(byId('anise'),'קינואה').startsWith('https://anise-teva.co.il/?s='),'anise site search');
ok(N.storeSearchUrl(byId('tevcastel'),'קינואה').includes('wolt.com/he/isr/tel-aviv/venue/teva-castel'),'teva castel wolt store');
for(const id of ['eranorgani','zest','vegansupplies'])
  ok(N.storeSearchUrl(byId(id),'טופו').includes(encodeURIComponent('טופו')),id+' prepared search');
ok(N.storeSearchUrl(byId('binyamina'),'עדשים').includes(encodeURIComponent('עדשים')),'binyamina search query');
ok(!JSON.stringify(N.NATURE_STORES).includes('tivtaam'),'no tiv taam store');
// manual price validation
ok(N.validManualPrice(24.9,'2026-12-21'),'manual ok');
ok(!N.validManualPrice(0,'2026-12-21'),'manual zero rejected');
ok(!N.validManualPrice(-5,'2026-12-21'),'manual negative rejected');
ok(!N.validManualPrice(10,'2999-01-01'),'manual future rejected');
ok(!N.validManualPrice(10,'21/12/2026'),'manual bad date rejected');
console.log('nature tests: '+n+'/'+n+' passed');
