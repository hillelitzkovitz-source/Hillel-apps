// Real-route tests for planner.js against live Open Bus Stride.
// Usage: node test-planner.js
const Planner = require('./assets/planner.js');
const stopsData = require('./assets/stops.json');
const stops = stopsData.stops.map(s => ({ code: s[0], lat: s[1], lon: s[2], name: s[3], city: s[4] }));
const STRIDE = 'https://open-bus-stride-api.hasadna.org.il';
function dateIL(d) { return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem' }).format(d); }
async function jget(url) { const r = await fetch(url); if (!r.ok) throw new Error(r.status + ' ' + url); return r.json(); }
const api = {
  departures(code, from, hours, limit, extra) {
    const to = new Date(from.getTime() + hours * 3600e3);
    const q = new URLSearchParams({ limit, gtfs_stop__code: code, gtfs_stop__date_from: dateIL(from), gtfs_stop__date_to: dateIL(to), arrival_time_from: from.toISOString(), arrival_time_to: to.toISOString(), order_by: 'arrival_time', ...(extra || {}) });
    return jget(STRIDE + '/gtfs_ride_stops/list?' + q);
  },
  async rideStops(id) {
    const d = await jget(STRIDE + '/gtfs_ride_stops/list?' + new URLSearchParams({ limit: 300, gtfs_ride_ids: id }));
    return d.sort((a, b) => a.stop_sequence - b.stop_sequence);
  }
};
const fmt = d => new Date(d).toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jerusalem' });
const ROUTES = [
  ['גבעת שמואל (ז׳בוטינסקי) ← ת״א סבידור', { lat: 32.0700, lon: 34.8509 }, { lat: 32.0835, lon: 34.7950 }],
  ['פתח תקווה מרכז ← ירושלים מרכזית', { lat: 32.0910, lon: 34.8870 }, { lat: 31.7890, lon: 35.2030 }],
  ['בני ברק ← חיפה מרכזית המפרץ', { lat: 32.0850, lon: 34.8330 }, { lat: 32.7930, lon: 35.0380 }],
  ['ת״א דיזנגוף ← באר שבע מרכזית', { lat: 32.0780, lon: 34.7740 }, { lat: 31.2430, lon: 34.7970 }],
  ['גבעת שמואל ← בני ברק (קצר)', { lat: 32.0700, lon: 34.8509 }, { lat: 32.0850, lon: 34.8330 }],
];
(async () => {
  console.log('now IL', fmt(new Date()), dateIL(new Date()), 'stops', stops.length, 'snapshot', stopsData.date);
  for (const [name, A, B] of ROUTES.filter(r => !process.env.ONLY || r[0].includes(process.env.ONLY))) {
    const t0 = Date.now();
    try {
      const r = await Planner.planRoutes({ api, origin: A, dest: B, stops, start: new Date(), radius: 1000, pref: 'fast' });
      console.log('\n==', name, '|', ((Date.now() - t0) / 1000).toFixed(1) + 's', '| candidates', r.all, '| firstRides', r.firstRides, r.error || '');
      r.itins.forEach((it, i) => {
        console.log(i + 1 + '.', it.label || '', 'leaveBy', fmt(it.leaveBy), 'arr', fmt(it.arr), it.total + 'min',
          'legs', it.legs.map(l => l.line + ' ' + fmt(l.depTime) + ' ' + (l.board.gtfs_stop__name || '') + ' -> ' + fmt(l.arrTime) + ' ' + (l.alight.gtfs_stop__name || '')).join(' | '),
          'walk', Math.round(it.walk1) + '+' + Math.round(it.walkTransfer) + '+' + Math.round(it.walk2) + 'm',
          'buffers', it.buffers, 'score', Math.round(it.score), JSON.stringify(it.scoreParts));
      });
      // sanity checks
      r.itins.forEach(it => {
        if (it.leaveBy < new Date(Date.now() - 60000)) console.log('  !! leaveBy in past');
        it.legs.forEach(l => { if (new Date(l.arrTime) <= new Date(l.depTime)) console.log('  !! leg time order', l.line); });
      });
    } catch (e) { console.log('\n==', name, 'ERROR', e.message); }
  }
})();
