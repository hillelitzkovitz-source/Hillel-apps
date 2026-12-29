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
ok(byId('nizat').status==='connected','nizat live prices in-app (1.5.1)');
for(const id of ['tevcastel','anise','binyamina','eranorgani','zest','vegansupplies','zinger','michaeli','farmdirect','htiveit','megozim','shoval'])
  ok(byId(id).status==='link'&&byId(id).home.startsWith('https://'),id+' link only');
ok(byId('edenteva').status==='excluded'&&!byId('edenteva').home,'eden excluded, no link');
ok(N.storeSearchUrl(byId('edenteva'),'קינואה')===null,'eden no search url');
ok(N.storeSearchUrl(byId('nizat'),'קינואה אורגנית').includes('nizat.com/productslist.aspx?wsearch=')&&N.storeSearchUrl(byId('nizat'),'קינואה אורגנית').includes(encodeURIComponent('קינואה אורגנית')),'nizat official search');
ok(N.storeSearchUrl(byId('anise'),'קינואה')==='https://www.anise-teva.co.il','anise no online store, home only');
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

// v1.4 search engine
ok(N.normalizeHe('קינואה אורגנית')===N.normalizeHe('קינואה אורגנית'),'norm final letters');
ok(N.normalizeHe('לל"ג')===N.normalizeHe('ללא גלוטן'),'norm abbreviation');
ok(N.matchScore('קינואה','קינואה אדומה אורגנית 500','')>60,'exact token');
ok(N.matchScore('חלב שקדים','משקה שקדים קלוי 1ל','אלפרו')>40,'synonym milk/drink');
ok(N.matchScore('קוואקר','שיבולת שועל עבה 500','')>0,'synonym oats');
ok(N.matchScore('טחינא','טחינה גולמית 500','')>0,'typo 1 edit');
ok(N.matchScore('quinoa','קינואה 1 ק"ג','')>40,'english quinoa');
ok(N.matchScore('מיסו','קרמוגית קרם בטעם טירמיסו','')<40,'miso not tiramisu full');
ok(N.classifyNature('קינואה אורגנית 500')==='grains','classify quinoa');
ok(N.classifyNature('טופו קשה 500')==='plant','classify tofu');
ok(N.classifyNature('תפוציפס בטעם טבעי 50')===null,'junk excluded');
ok(N.classifyNature('שמפו אורגני')===null,'cosmetic excluded');
ok(N.classifyNature('עגבניה אורגנית במשקל')==='fresh','organic produce fresh');
ok(N.isNatureRelevant('עדשים כתומות 500'),'lentils relevant');
console.log('nature tests v1.4 extra passed, total '+n);
// v1.5.2 fast paths
ok(N.isNatureQuick('טחינה גולמית 500'),'quick tahini');
ok(N.isNatureQuick('קינואה אורגנית'),'quick quinoa');
ok(!N.isNatureQuick('קולה 1.5 ליטר'),'quick cola negative');
ok(!N.isNatureQuick('לחם אחיד פרוס'),'quick plain bread negative');
{const e=N.prepareEntry({code:'7290013927804',name:'אחווה טחינה גולמית',manuf:''});
 ok(N.matchScorePrepared(N.expandQuery('טחינה'),N.normalizeHe('טחינה'),e)>60,'prepared match');
 ok(N.matchScorePrepared(N.expandQuery('7290013927804'),N.normalizeHe('7290013927804'),e)===1000,'prepared barcode');}
console.log('nature tests v1.5.2 extra passed, total '+n);
