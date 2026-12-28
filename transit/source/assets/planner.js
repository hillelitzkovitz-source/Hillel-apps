// המסלול המהיר — מנוע תכנון (שלב 2)
// Pure planning logic, shared by the app (WebView) and Node tests.
// api = { departures(code, fromDate, hours, limit) -> Promise<rows>,
//         rideStops(rideId) -> Promise<rows sorted by stop_sequence> }
// Rows are Open Bus Stride gtfs_ride_stops rows.
(function (root) {
  'use strict';
  function hav(a, b, c, d) {
    var R = 6371000, p = Math.PI / 180, x = (c - a) * p, y = (d - b) * p;
    var h = Math.sin(x / 2) * Math.sin(x / 2) + Math.cos(a * p) * Math.cos(c * p) * Math.sin(y / 2) * Math.sin(y / 2);
    return 2 * R * Math.asin(Math.sqrt(h));
  }
  // Walking: 80 m/min with a 1.3 detour factor (streets are not straight lines).
  function walkMin(m) { return m <= 20 ? 0 : Math.max(1, Math.round(m * 1.3 / 80)); }
  function mins(a, b) { return (new Date(b) - new Date(a)) / 60000; }
  function nearStops(stops, p, radius, limit) {
    var seen = {}, out = [];
    for (var i = 0; i < stops.length; i++) {
      var s = stops[i];
      if (seen[s.code]) continue;
      var dist = hav(p.lat, p.lon, s.lat, s.lon);
      if (dist <= radius) { seen[s.code] = 1; out.push({ code: s.code, lat: s.lat, lon: s.lon, name: s.name, city: s.city, dist: dist }); }
    }
    out.sort(function (a, b) { return a.dist - b.dist; });
    return out.slice(0, limit || 12);
  }
  function legFrom(dep, board, alight) {
    return {
      line: dep.gtfs_route__route_short_name || (dep.gtfs_route__route_type === 2 ? 'רכבת' : 'קו'), agency: dep.gtfs_route__agency_name,
      lineRef: dep.gtfs_route__line_ref, rideId: dep.gtfs_ride_id, board: board, alight: alight,
      depTime: board.departure_time || board.arrival_time, arrTime: alight.arrival_time,
      long: dep.gtfs_route__route_long_name, type: dep.gtfs_route__route_type
    };
  }
  // Diverse candidate rides: earliest overall, but never let one frequent
  // line crowd out every other line (stage-1 bug: 55 earliest could be
  // mostly one line, hiding a faster direct line leaving 3 minutes later).
  function diverse(cands, cap, perLine) {
    cands.sort(function (a, b) { return new Date(a.dep.arrival_time) - new Date(b.dep.arrival_time); });
    var seenRide = {}, perLineCount = {}, out = [], rest = [];
    for (var i = 0; i < cands.length; i++) {
      var c = cands[i];
      if (seenRide[c.dep.gtfs_ride_id]) continue;
      seenRide[c.dep.gtfs_ride_id] = 1;
      var k = c.dep.gtfs_route__line_ref;
      perLineCount[k] = (perLineCount[k] || 0) + 1;
      if (perLineCount[k] <= perLine && out.length < cap) out.push(c); else rest.push(c);
    }
    for (var j = 0; j < rest.length && out.length < cap; j++) out.push(rest[j]);
    return out;
  }
  // Second-leg sampling must spread across the time window: earliest
  // arrivals at a far destination are rides already near it, useless for
  // a transfer that happens an hour from now.
  function diverseSpread(cands, cap, perLine) {
    var pool = diverse(cands, Math.max(cap * 4, cap), perLine);
    if (pool.length <= cap) return pool;
    pool.sort(function (a, b) { return new Date(a.dep.arrival_time) - new Date(b.dep.arrival_time); });
    var out = [], step = pool.length / cap;
    for (var i = 0; i < cap; i++) out.push(pool[Math.floor(i * step)]);
    return out;
  }
  async function fetchRides(api, cands) {
    var out = [];
    for (var i = 0; i < cands.length; i += 10) {
      var batch = await Promise.all(cands.slice(i, i + 10).map(async function (c) {
        try { var stops = await api.rideStops(c.dep.gtfs_ride_id); return Object.assign({}, c, { stops: stops }); }
        catch (e) { return null; }
      }));
      batch.forEach(function (b) { if (b && b.stops && b.stops.length) out.push(b); });
    }
    return out;
  }

  // Score: total minutes is the base. Penalties are transparent and shown
  // to the user as reasons, not hidden magic.
  function scoreItin(it, pref) {
    var transferPenalty = (it.legs.length - 1) * (pref === 'direct' ? 25 : 8);
    var walkPenalty = pref === 'walk' ? walkMin(it.walk1 + it.walk2 + (it.walkTransfer || 0)) * 1.5 : 0;
    // Risk: a tight connection (<7 min buffer) can break the whole trip;
    // a very long wait is wasted time already counted in total.
    var risk = 0;
    (it.buffers || []).forEach(function (b) { if (b < 5) risk += 12; else if (b < 8) risk += 5; });
    // Waiting at the first stop beyond 12 min is dead time a later
    // departure could avoid; small penalty so "leave later, arrive same"
    // wins ties.
    var wait1 = Math.max(0, it.wait1 - 12) * 0.3;
    it.scoreParts = { total: it.total, transfer: transferPenalty, walk: Math.round(walkPenalty), risk: risk, wait: Math.round(wait1) };
    return it.total + transferPenalty + walkPenalty + risk + wait1;
  }

  async function planRoutes(opts) {
    var api = opts.api, A = opts.origin, B = opts.dest, stops = opts.stops;
    var start = opts.start, radius = opts.radius || 1000, pref = opts.pref || 'fast';
    var oStops = A.code ? [{ code: A.code, lat: A.lat, lon: A.lon, name: A.name, city: A.city, dist: 0 }] : nearStops(stops, A, radius, 10);
    var dStops = B.code ? [{ code: B.code, lat: B.lat, lon: B.lon, name: B.name, city: B.city, dist: 0 }] : nearStops(stops, B, radius, 12);
    if (!oStops.length || !dStops.length) return { itins: [], error: 'no-stops', oStops: oStops, dStops: dStops };

    // Boarding must respect walking time to the stop (stage-1 bug: a bus
    // leaving in 2 min was offered for a stop 9 min away on foot).
    var depLists = await Promise.all(oStops.map(function (s) {
      var earliest = new Date(start.getTime() + walkMin(s.dist) * 60000);
      return api.departures(s.code, earliest, 2.5, 150).catch(function () { return []; });
    }));
    var cand = [];
    depLists.forEach(function (list, i) {
      list.forEach(function (d) { if (d.pickup_type !== 1) cand.push({ dep: d, boardStop: oStops[i] }); });
    });
    // Intercity lines leaving later than 60 local departures would be
    // crowded out; add a pool filtered to routes naming the destination city.
    var destCity = dStops[0] && dStops[0].city, originCity = oStops[0] && oStops[0].city;
    if (destCity && destCity !== originCity) {
      var cityLists = await Promise.all(oStops.slice(0, 6).map(function (s) {
        var earliest = new Date(start.getTime() + walkMin(s.dist) * 60000);
        return api.departures(s.code, earliest, 3, 80, { gtfs_route__route_long_name_contains: destCity }).catch(function () { return []; });
      }));
      cityLists.forEach(function (list, i) {
        list.forEach(function (d) { if (d.pickup_type !== 1) cand.push({ dep: d, boardStop: oStops[i], targeted: 1 }); });
      });
    }
    var firstLegs = await fetchRides(api, diverse(cand.filter(function(c){return c.targeted;}), 18, 3)
      .concat(diverse(cand.filter(function(c){return !c.targeted;}), 34, 3)));

    var itins = [];
    firstLegs.forEach(function (f) {
      var bi = f.stops.findIndex(function (s) { return s.gtfs_stop__code === f.boardStop.code; });
      if (bi < 0) return;
      f._bi = bi;
      var bestAlight = null;
      for (var i = bi + 1; i < f.stops.length; i++) {
        var s = f.stops[i];
        if (s.drop_off_type === 1) continue;
        var dd = hav(B.lat, B.lon, s.gtfs_stop__lat, s.gtfs_stop__lon);
        if (dd > radius) continue;
        var cost = new Date(s.arrival_time).getTime() + walkMin(dd) * 60000;
        if (!bestAlight || cost < bestAlight.cost) bestAlight = { s: s, dd: dd, cost: cost };
      }
      if (bestAlight) itins.push({ legs: [legFrom(f.dep, f.stops[bi], bestAlight.s)], walk1: f.boardStop.dist || 0, walk2: bestAlight.dd, walkTransfer: 0, buffers: [] });
    });

    // One transfer, including walking to a nearby stop (<=350 m), not only
    // the identical stop code (stage-1 limit).
    if (itins.length < 6 || hav(A.lat,A.lon,B.lat,B.lon) > 15000) {
      var arrFrom = new Date(start.getTime() + 15 * 60000);
      // Two pools: routes naming the origin city (direct intercity) and
      // untargeted arrivals (hub transfers, e.g. local -> Savidor -> train
      // to Jerusalem, whose route names Tel Aviv, not the origin city).
      var arrLists = await Promise.all(dStops.slice(0, 8).map(function (s) {
        return api.departures(s.code, arrFrom, 4, 120).catch(function () { return []; });
      }));
      var arr = [];
      arrLists.forEach(function (list, i) { list.forEach(function (d) { arr.push({ dep: d, alightStop: dStops[i] }); }); });
      var arrTargeted = [];
      // Hub cities: intercity rides into the destination usually name a
      // hub (Tel Aviv/Haifa/Jerusalem...), not the traveller's origin city.
      var hubStops = dStops.filter(function (s) { return /מרכזית|מסוף|ת\. רכבת|רציפים|לב המפרץ|סבידור|השלום/.test(s.name || ''); }).slice(0, 3);
      if (!hubStops.length) hubStops = [dStops[0]];
      var hubs = [originCity, 'תל אביב', 'חיפה', 'ירושלים', 'באר שבע', 'נתניה', 'אשדוד', 'פתח תקווה']
        .filter(function (c, i, a) { return c && c !== destCity && a.indexOf(c) === i; });
      var tJobs = [];
      hubs.forEach(function (city) { hubStops.forEach(function (hs) { tJobs.push({ extra: { gtfs_route__route_long_name_contains: city }, hs: hs }); }); });
      // Rail routes name their termini (e.g. Nahariya<->Modiin), not the
      // hub city you board at; pull rail arrivals explicitly.
      hubStops.forEach(function (hs) { tJobs.push({ extra: { gtfs_route__route_type: 2 }, hs: hs }); });
      var tLists = await Promise.all(tJobs.map(function (j) {
        return api.departures(j.hs.code, arrFrom, 5, 60, j.extra).catch(function () { return []; });
      }));
      tLists.forEach(function (list, i) { list.forEach(function (d) { arrTargeted.push({ dep: d, alightStop: tJobs[i].hs }); }); });
      var second = await fetchRides(api, diverseSpread(arrTargeted, 40, 4).concat(diverseSpread(arr, 24, 3)));
      second.forEach(function (s2) {
        s2._ai = s2.stops.findIndex(function (s) { return s.gtfs_stop__code === s2.alightStop.code; });
      });
      firstLegs.forEach(function (f) {
        if (f._bi === undefined || f._bi < 0) return;
        var after = f.stops.slice(f._bi + 1);
        second.forEach(function (s2) {
          if (s2._ai <= 0 || s2.dep.gtfs_ride_id === f.dep.gtfs_ride_id) return;
          if (s2.dep.gtfs_route__line_ref === f.dep.gtfs_route__line_ref) return;
          var best = null;
          for (var t = 0; t < s2._ai; t++) {
            var tStop = s2.stops[t];
            if (tStop.pickup_type === 1) continue;
            for (var u = 0; u < after.length; u++) {
              var fStop = after[u];
              if (fStop.drop_off_type === 1) continue;
              var wDist = (fStop.gtfs_stop__code === tStop.gtfs_stop__code) ? 0
                : hav(fStop.gtfs_stop__lat, fStop.gtfs_stop__lon, tStop.gtfs_stop__lat, tStop.gtfs_stop__lon);
              if (wDist > 600) continue;
              var need = walkMin(wDist) + 2; // walk + safety buffer
              var gap = mins(fStop.arrival_time, tStop.departure_time || tStop.arrival_time);
              if (gap < need || gap > 60) continue;
              if (!best || gap < best.gap) best = { fStop: fStop, tStop: tStop, wDist: wDist, gap: gap };
            }
          }
          if (best) {
            itins.push({
              legs: [legFrom(f.dep, f.stops[f._bi], best.fStop), legFrom(s2.dep, best.tStop, s2.stops[s2._ai])],
              walk1: f.boardStop.dist || 0, walk2: s2.alightStop.dist || 0,
              walkTransfer: best.wDist, buffers: [Math.round(best.gap - walkMin(best.wDist))]
            });
          }
        });
      });
    }

    itins.forEach(function (it) {
      var last = it.legs[it.legs.length - 1];
      it.arr = new Date(new Date(last.arrTime).getTime() + walkMin(it.walk2) * 60000);
      it.leaveBy = new Date(new Date(it.legs[0].depTime).getTime() - walkMin(it.walk1) * 60000);
      it.wait1 = Math.max(0, Math.round(mins(it.leaveBy, it.legs[0].depTime)));
      it.total = Math.round(mins(start, it.arr));
      it.rideMin = Math.round(mins(it.legs[0].depTime, last.arrTime));
      it.score = scoreItin(it, pref);
    });
    itins = itins.filter(function (it) { return it.total > 0 && it.total < 600; });
    itins.sort(function (a, b) { return a.score - b.score; });

    // Dedupe identical line+departure combos; keep Pareto variety:
    // fastest, direct, least walking, latest departure.
    var seen = {}, dedup = [];
    itins.forEach(function (it) {
      var k = it.legs.map(function (l) { return l.lineRef + '@' + l.depTime; }).join('|');
      if (!seen[k]) { seen[k] = 1; dedup.push(it); }
    });
    dedup = dedup.filter(function (it) { return mins(start, it.legs[0].depTime) <= 100; });
    var picked = [], perFirst = {};
    dedup.forEach(function (it) {
      var k = it.legs[0].lineRef; perFirst[k] = (perFirst[k] || 0) + 1;
      if (picked.length < 5 && perFirst[k] <= 2) picked.push(it);
    });
    function ensure(label, fn) {
      var candIt = dedup.filter(fn).sort(function (a, b) { return a.score - b.score; })[0];
      if (candIt && picked.indexOf(candIt) < 0) { candIt.label = label; picked.push(candIt); }
    }
    if (picked[0]) picked[0].label = 'הכי מהיר';
    ensure('ישיר', function (it) { return it.legs.length === 1; });
    ensure('פחות הליכה', function (it) { return walkMin(it.walk1 + it.walk2 + it.walkTransfer) <= 6; });
    var latest = dedup.slice().sort(function (a, b) { return new Date(b.leaveBy) - new Date(a.leaveBy); })[0];
    if (latest && picked.indexOf(latest) < 0 && picked[0] && mins(picked[0].arr, latest.arr) <= 10) {
      latest.label = 'לצאת מאוחר יותר'; picked.push(latest);
    }
    picked.sort(function (a, b) { return a.score - b.score; });
    return { itins: picked.slice(0, 7), all: dedup.length, oStops: oStops, dStops: dStops, firstRides: firstLegs.length };
  }

  var apiObj = { hav: hav, walkMin: walkMin, nearStops: nearStops, planRoutes: planRoutes, scoreItin: scoreItin };
  if (typeof module !== 'undefined' && module.exports) module.exports = apiObj;
  root.Planner = apiObj;
})(typeof window !== 'undefined' ? window : globalThis);
