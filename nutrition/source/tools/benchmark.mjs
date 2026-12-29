// מדידת חיפוש: מריץ את לוגיקת החיפוש הנוכחית/החדשה מתוך index.html על המדגם.
// שימוש: node benchmark.mjs before|after
import fs from 'fs';
import vm from 'vm';
const mode = process.argv[2] || 'before';
const root = new URL('..', import.meta.url).pathname;
const beforeMode = mode.startsWith('before');
const html = fs.readFileSync(root + (beforeMode ? 'tools/before/index.html' : 'assets/index.html'), 'utf8');
const sample = JSON.parse(fs.readFileSync(root + 'tools/sample.json', 'utf8'));

// טעינת אינדקס + SEED + פונקציות חיפוש מתוך הקוד האמיתי
const ctx = { window: {}, console, setTimeout, clearTimeout };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(root + (beforeMode ? 'tools/before/il-index.js' : 'assets/il-index.js'), 'utf8'), ctx);
if (!beforeMode) try { vm.runInContext(fs.readFileSync(root + 'assets/off-index.js', 'utf8'), ctx); } catch (e) {}
if (!beforeMode) try { vm.runInContext(fs.readFileSync(root + 'assets/tzameret.js', 'utf8'), ctx); } catch (e) {}

// חילוץ SEED
const seedMatch = html.match(/const SEED=\[[\s\S]*?\]\.map\(/);
let SEED = [];
if (seedMatch) {
  const code = seedMatch[0].replace('const SEED=', 'SEED=') +
    '(a,i)=>({id:"seed"+i,name:a[0],kcal:a[1],protein:a[2],carbs:a[3],fat:a[4],unit:a[5],serving:a[6],emoji:a[7],cat:a[8],brand:"",image:""}))';
  SEED = vm.runInContext('let SEED; ' + code + '; SEED', vm.createContext({}));
}

// חילוץ פונקציות החיפוש מהקובץ (normHe עד סוף ilSearch / searchUnified)
function extractFn(name) {
  const i = html.indexOf('function ' + name + '(');
  if (i < 0) return null;
  let depth = 0, j = html.indexOf('{', i);
  for (let k = j; k < html.length; k++) {
    if (html[k] === '{') depth++;
    else if (html[k] === '}') { depth--; if (!depth) return html.slice(i, k + 1); }
  }
  return null;
}
const fnNames = ['normHe','lev','searchLocal','barcodeVariants','ilLookup','ilFood','ilSearch',
  'stemHe','foldHe','tokForms','tokFormsRaw','queryToks','scoreEntry','entryToFood','buildSearchIndex','searchUnified','tzSearch','offSearchLocal'];
let code = 'let ILIDX=window.IL_INDEX_ITEMS||{}; let OFFIDX=window.OFF_INDEX||null; let TZIDX=window.TZAMERET||null;\n' +
  'const S={customFoods:[],excluded:[],favorites:[],recent:[],cache:{},imgCache:{}};\n' +
  'function allFoods(){return S.customFoods.concat(SEED);}\nlet SEARCH_IDX=null;let lastResults={};const _tokFormsCache=new Map();\n';
for (const n of fnNames) { const f = extractFn(n); if (f) code += f + '\n'; }
// קבועים שהמנוע החדש עשוי להגדיר
for (const m of html.matchAll(/const (NONFOOD|NONFOOD_NORM|STOP_HE|SYN_HE|BRAND_HE)\s*=[\s\S]*?;\n/g)) code += m[0] + '\n';
code = code.replace(/let ILIDX=/, 'let ILIDX=');
code += 'if(typeof buildSearchIndex==="function")buildSearchIndex();\n';
code += '({normHe,searchLocal,ilSearch,barcodeVariants,ilLookup,' +
  'searchUnified:typeof searchUnified==="function"?searchUnified:null,' +
  'tzSearch:typeof tzSearch==="function"?tzSearch:null,OFFIDX:typeof OFFIDX!=="undefined"?OFFIDX:null,' +
  'offSearchLocal:typeof offSearchLocal==="function"?offSearchLocal:null,ILIDX})';
const api = vm.runInContext('const SEED=' + JSON.stringify(SEED) + ';\n' + code, ctx);

const norm = api.normHe;
function relevant(name, expect) {
  const nn = norm(name);
  return expect.some(e => nn.includes(norm(e)));
}

// --- חיפוש שם: כמו שהמשתמש רואה (מקומי + אינדקס) או המנוע המאוחד החדש ---
let nameTop10 = 0, nameVisible = 0; const nameFails = [], nameRows = [];
for (const item of sample.name) {
  let names;
  if (api.searchUnified) names = api.searchUnified(item.q, 30).map(f => f.name);
  else {
    const local = api.searchLocal(item.q).map(f => f.name);
    const il = api.ilSearch(item.q, 20).map(f => f.name);
    names = local.concat(il);
  }
  const idx = names.findIndex(n => relevant(n, item.expect));
  const top10 = idx >= 0 && idx < 10, vis = idx >= 0;
  if (top10) nameTop10++; if (vis) nameVisible++;
  nameRows.push({ q: item.q, cat: item.cat, rank: idx, top3: names.slice(0, 3) });
  if (!vis) nameFails.push(item.q + ' (' + item.cat + ') top3: ' + names.slice(0, 3).join(' | '));
}

// --- ברקודים: מהאינדקס (דגימה קבועה) + וריאציות + חיצוניים מהמדגם ---
const codes = Object.keys(api.ILIDX).filter(c => c.length >= 12);
const picked = [];
for (let i = 0; i < 24; i++) picked.push(codes[Math.floor(i * codes.length / 24)]);
const barcodeCases = [];
for (const c of picked) barcodeCases.push({ code: c, kind: 'באינדקס' });
for (const c of picked.slice(0, 8)) if (c.length === 13 && c[0] === '0') barcodeCases.push({ code: c.slice(1), kind: 'UPC-A' });
for (const c of picked.slice(8, 16)) barcodeCases.push({ code: '0' + c.replace(/^0+/, ''), kind: 'אפס מוביל' });
for (const c of (sample.barcodes_external || [])) barcodeCases.push({ code: c.code, kind: 'חיצוני OFF-IL', name: c.name });
let bcHit = 0; const bcFails = [];
for (const bc of barcodeCases) {
  const hit = api.ilLookup(bc.code) ||
    (api.OFFIDX && api.barcodeVariants(bc.code).some(v => api.OFFIDX[v]));
  if (hit) bcHit++; else bcFails.push(bc.code + ' ' + bc.kind + (bc.name ? ' ' + bc.name : ''));
}

const res = {
  mode, when: new Date().toISOString(),
  indexSize: Object.keys(api.ILIDX).length,
  offSize: ctx.window.OFF_INDEX ? Object.keys(ctx.window.OFF_INDEX).length : 0,
  tzSize: ctx.window.TZAMERET ? ctx.window.TZAMERET.length : 0,
  name: { total: sample.name.length, top10: nameTop10, visible: nameVisible,
    top10pct: +(100 * nameTop10 / sample.name.length).toFixed(1),
    visiblePct: +(100 * nameVisible / sample.name.length).toFixed(1), fails: nameFails },
  barcode: { total: barcodeCases.length, hit: bcHit,
    pct: +(100 * bcHit / barcodeCases.length).toFixed(1), fails: bcFails },
  nameRows
};
fs.writeFileSync(root + 'tools/results/benchmark-' + mode + '.json', JSON.stringify(res, null, 1));
console.log(JSON.stringify({ ...res, nameRows: undefined }, null, 1));
