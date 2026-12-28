// Stage-3 tests: local GTFS RAPTOR + reliability + leave-now. node test-raptor.js
const fs = require('fs');
const Raptor = require('./assets/raptor.js');
const rel = JSON.parse(fs.readFileSync('./assets/reliability.json', 'utf8'));
const fmt = s => String(Math.floor(s / 3600)).padStart(2, '0') + ':' + String(Math.floor(s % 3600 / 60)).padStart(2, '0');
const idx = Raptor.parseIndex(fs.readFileSync('./assets/gtfs/20261229.bin').buffer);
console.log('index date', idx.date, 'stops', idx.stops.length, 'patterns', idx.patterns.length,
            'reliability lines', Object.keys(rel.lines).length, rel.from, '→', rel.to);
const ROUTES = [
  ['גבעת שמואל ← עזריאלי ת״א', { lat: 32.0700, lon: 34.8509 }, { lat: 32.0744, lon: 34.7920 }, 8 * 3600],
  ['פתח תקווה מרכז ← ירושלים תחנה מרכזית', { lat: 32.0880, lon: 34.8870 }, { lat: 31.7890, lon: 35.2030 }, 8 * 3600],
  ['בני ברק (רבי עקיבא) ← חיפה מרכזית המפרץ', { lat: 32.0853, lon: 34.8328 }, { lat: 32.7935, lon: 35.0395 }, 8 * 3600],
  ['בני ברק ← חיפה הדר', { lat: 32.0853, lon: 34.8328 }, { lat: 32.8090, lon: 34.9980 }, 9 * 3600],
  ['בתוך פתח תקווה', { lat: 32.0880, lon: 34.8870 }, { lat: 32.1020, lon: 34.8630 }, 10 * 3600],
  ['גבעת שמואל ← בני ברק (קצר)', { lat: 32.0700, lon: 34.8509 }, { lat: 32.0853, lon: 34.8328 }, 8 * 3600],
];
let fail = 0;
for (const [name, from, to, dep] of ROUTES) {
  const t0 = Date.now();
  const opts = Raptor.plan(idx, from, to, dep, { maxLegs: 4 });
  const ms = Date.now() - t0;
  if (!opts.length) { console.log('FAIL no route:', name); fail++; continue; }
  const o = Raptor.annotateReliability(opts[0], rel.lines);
  console.log(`\n${name}  יציאה ${fmt(dep)} ← הגעה ${fmt(o.arriveSec)} (${Math.round((o.arriveSec - dep) / 60)} דק׳, ${o.legs.length} קווים, חישוב ${ms}ms)`);
  o.legs.forEach(l => console.log(`  קו ${l.line} ${l.agency} | ${fmt(l.depTime)} ${l.boardStop.name} ← ${fmt(l.arrTime)} ${l.alightStop.name} (${l.stopsCount} תחנות)` +
    (l.reliability ? ` | אמינות ${Math.round(l.reliability.score * 100)}% (${l.reliability.actual}/${l.reliability.planned})` : ' | אמינות: אין מדגם')));
  if (opts[1]) console.log('  חלופה:', fmt(opts[1].arriveSec), opts[1].legs.map(l => l.line).join('+') || 'הליכה');
}
// leave-now unit checks
const cases = [
  [{ nowSec: 0, depSec: 20 * 60, walkMin: 6, reliabilityScore: 0.99 }, 'wait'],
  [{ nowSec: 0, depSec: 9 * 60, walkMin: 6, reliabilityScore: 0.99 }, 'soon'],
  [{ nowSec: 0, depSec: 4 * 60, walkMin: 6, reliabilityScore: 0.99 }, 'missed'],
  [{ nowSec: 0, depSec: 30 * 60, walkMin: 6, reliabilityScore: 0.85, liveEtaMin: 11 }, 'soon'],
];
for (const [args, want] of cases) {
  const r = Raptor.leaveNow(args);
  console.log('leaveNow', r.verdict, r.text, '| buffer', r.bufferMin);
  if (r.verdict !== want) { console.log('FAIL leaveNow want', want); fail++; }
}
console.log(fail ? `\n${fail} FAILURES` : '\nALL OK');
process.exit(fail ? 1 : 0);
