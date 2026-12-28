// המסלול המהיר — RAPTOR מקומי על אינדקס GTFS דחוס (שלב 3)
// Pure logic: Node tests + WebView. No network in this file.
(function (root) {
  'use strict';
  var WALK_M_PER_MIN = 80, DETOUR = 1.3;
  function hav(lat1, lon1, lat2, lon2) {
    var R = 6371000, p = Math.PI / 180, x = (lat2 - lat1) * p, y = (lon2 - lon1) * p;
    var h = Math.sin(x / 2) * Math.sin(x / 2) +
      Math.cos(lat1 * p) * Math.cos(lat2 * p) * Math.sin(y / 2) * Math.sin(y / 2);
    return 2 * R * Math.asin(Math.sqrt(h));
  }
  function walkSec(m) { return m <= 20 ? 0 : Math.round(m * DETOUR / WALK_M_PER_MIN * 60); }

  function parseIndex(buf) {
    var dv = new DataView(buf), u8 = new Uint8Array(buf), pos = 0;
    function u16() { var v = dv.getUint16(pos, true); pos += 2; return v; }
    function u32() { var v = dv.getUint32(pos, true); pos += 4; return v; }
    function i32() { var v = dv.getInt32(pos, true); pos += 4; return v; }
    var magic = String.fromCharCode(u8[0], u8[1], u8[2], u8[3]); pos = 4;
    if (magic !== 'MSL1') throw new Error('bad index magic');
    var date = u32(), nStops = u32(), nRoutes = u32(), nPatterns = u32(),
        nTrips = u32(), blobOff = u32();
    var dec = typeof TextDecoder !== 'undefined' ? new TextDecoder('utf-8') : null;
    function str(off, len) {
      var bytes = u8.subarray(blobOff + off, blobOff + off + len);
      return dec ? dec.decode(bytes) : Buffer.from(bytes).toString('utf8');
    }
    var stops = [], i, j;
    for (i = 0; i < nStops; i++) {
      var code = u32(), lat = i32() / 1e5, lon = i32() / 1e5, no = u32(), nl = u16(); u16();
      stops.push({ code: code, lat: lat, lon: lon, name: str(no, nl) });
    }
    var routes = [];
    for (i = 0; i < nRoutes; i++) {
      var so = u32(), sl = u16(), type = u16(), ag = u16(), lo = u32(), ll = u16(), rid = u32();
      routes.push({ short: str(so, sl), type: type, agencyIdx: ag, long: str(lo, ll), routeId: rid });
    }
    var nAg = u16(), agencies = [];
    for (i = 0; i < nAg; i++) { var ao = u32(), al = u16(); agencies.push(str(ao, al)); }
    routes.forEach(function (r) { r.agency = agencies[r.agencyIdx] || ''; });
    var patterns = [], stopPatterns = stops.map(function () { return []; });
    for (i = 0; i < nPatterns; i++) {
      var routeIdx = u16(), n = u16(), sidx = [], arr = [], dep = [];
      for (j = 0; j < n; j++) sidx.push(u16());
      for (j = 0; j < n; j++) arr.push(u16());
      for (j = 0; j < n; j++) dep.push(u16());
      patterns.push({ route: routes[routeIdx], stops: sidx, arr: arr, dep: dep, trips: [] });
      sidx.forEach(function (s, k) { stopPatterns[s].push({ p: i, k: k }); });
    }
    for (i = 0; i < nTrips; i++) { var pidx = u16(), start = u32(); patterns[pidx].trips.push(start); }
    patterns.forEach(function (p) { p.trips.sort(function (a, b) { return a - b; }); });
    return { date: date, stops: stops, routes: routes, patterns: patterns, stopPatterns: stopPatterns };
  }

  // Footpaths: grid neighbours within radius, built once per index.
  function buildFootpaths(idx, radiusM) {
    if (idx._foot) return idx._foot;
    var cell = 0.006, grid = {}, foot = idx.stops.map(function () { return []; });
    idx.stops.forEach(function (s, i) {
      var key = Math.floor(s.lat / cell) + ':' + Math.floor(s.lon / cell);
      (grid[key] = grid[key] || []).push(i);
    });
    idx.stops.forEach(function (s, i) {
      var cx = Math.floor(s.lat / cell), cy = Math.floor(s.lon / cell);
      for (var a = -1; a <= 1; a++) for (var b = -1; b <= 1; b++) {
        var lst = grid[(cx + a) + ':' + (cy + b)] || [];
        for (var t = 0; t < lst.length; t++) {
          var j = lst[t]; if (j === i) continue;
          var d = hav(s.lat, s.lon, idx.stops[j].lat, idx.stops[j].lon);
          if (d <= radiusM) foot[i].push({ to: j, sec: walkSec(d), dist: Math.round(d) });
        }
      }
    });
    idx._foot = foot; return foot;
  }

  function nearStops(idx, p, radiusM, limit) {
    var out = [];
    for (var i = 0; i < idx.stops.length; i++) {
      var s = idx.stops[i], d = hav(p.lat, p.lon, s.lat, s.lon);
      if (d <= radiusM) out.push({ stop: i, dist: Math.round(d), walkSec: walkSec(d) });
    }
    out.sort(function (a, b) { return a.dist - b.dist; });
    return out.slice(0, limit || 25);
  }

  function earliestTrip(pat, k, readySec) {
    // first trip with dep at position k >= readySec
    var trips = pat.trips, off = pat.dep[k], lo = 0, hi = trips.length - 1, ans = -1;
    while (lo <= hi) {
      var mid = (lo + hi) >> 1;
      if (trips[mid] + off >= readySec) { ans = trips[mid]; hi = mid - 1; } else lo = mid + 1;
    }
    return ans;
  }

  // RAPTOR earliest arrival. departSec = seconds from service-day midnight.
  // Returns Pareto options by leg count: [{arriveSec, legs:[...], walkSec}]
  function plan(idx, from, to, departSec, opts) {
    opts = opts || {};
    var maxLegs = opts.maxLegs || 4, accessM = opts.accessM || 1200,
        slack = opts.transferSlackSec != null ? opts.transferSlackSec : 90;
    var foot = buildFootpaths(idx, 600);
    var N = idx.stops.length, INF = 1e12;
    var tau = new Float64Array(N).fill(INF);
    var parents = []; // per round: Map stop -> parent
    var access = nearStops(idx, from, accessM, 30);
    var egress = nearStops(idx, to, accessM, 30);
    var marked = new Set();
    access.forEach(function (a) {
      var t = departSec + a.walkSec;
      if (t < tau[a.stop]) { tau[a.stop] = t; marked.add(a.stop); }
    });
    var accessParent = new Map();
    access.forEach(function (a) { accessParent.set(a.stop, { type: 'walk', fromPoint: true, dist: a.dist, sec: a.walkSec }); });
    var results = [];
    var directWalk = hav(from.lat, from.lon, to.lat, to.lon);
    if (directWalk <= 2500) results.push({ arriveSec: departSec + walkSec(directWalk), legs: [], walkDist: Math.round(directWalk), walkOnly: true });

    function relaxFootpaths(markedSet, parentMap) {
      // Dijkstra over walk edges from marked stops
      var queue = Array.from(markedSet), inQ = new Set(queue), improved = new Set();
      while (queue.length) {
        var s = queue.shift(); inQ.delete(s);
        var edges = foot[s];
        for (var e = 0; e < edges.length; e++) {
          var t = tau[s] + edges[e].sec;
          if (t < tau[edges[e].to]) {
            tau[edges[e].to] = t;
            parentMap.set(edges[e].to, { type: 'walk', fromStop: s, dist: edges[e].dist, sec: edges[e].sec });
            improved.add(edges[e].to);
            if (!inQ.has(edges[e].to)) { queue.push(edges[e].to); inQ.add(edges[e].to); }
          }
        }
      }
      return improved;
    }

    for (var round = 0; round < maxLegs; round++) {
      var parentMap = new Map();
      parents.push(parentMap);
      // patterns serving marked stops, earliest boarding position per pattern
      var patQueue = new Map();
      marked.forEach(function (s) {
        idx.stopPatterns[s].forEach(function (sp) {
          if (!patQueue.has(sp.p) || sp.k < patQueue.get(sp.p)) patQueue.set(sp.p, sp.k);
        });
      });
      var newMarked = new Set();
      patQueue.forEach(function (startK, pidx) {
        var pat = idx.patterns[pidx], curTrip = -1, boardStop = -1, boardK = -1, boardTime = 0;
        for (var k = startK; k < pat.stops.length; k++) {
          var s = pat.stops[k];
          if (curTrip >= 0) {
            var arrT = curTrip + pat.arr[k];
            if (arrT < tau[s]) {
              tau[s] = arrT;
              parentMap.set(s, { type: 'ride', pattern: pidx, tripStart: curTrip,
                                 boardStop: boardStop, boardK: boardK, alightK: k,
                                 depTime: boardTime, arrTime: arrT });
              newMarked.add(s);
            }
          }
          if (marked.has(s)) {
            var ready = tau[s] + (round === 0 && accessParent.has(s) ? 0 : slack);
            var trip = earliestTrip(pat, k, ready);
            if (trip >= 0 && (curTrip < 0 || trip + pat.dep[k] < curTrip + pat.dep[k])) {
              // board earlier trip only if it departs this stop sooner
              if (curTrip < 0 || trip < curTrip) {
                curTrip = trip; boardStop = s; boardK = k; boardTime = trip + pat.dep[k];
              }
            }
          }
        }
      });
      if (!newMarked.size) break;
      var walked = relaxFootpaths(newMarked, parentMap);
      walked.forEach(function (s) { newMarked.add(s); });
      // evaluate egress after this round
      var best = null;
      egress.forEach(function (e) {
        if (tau[e.stop] < INF) {
          var total = tau[e.stop] + e.walkSec;
          if (!best || total < best.arriveSec) best = { arriveSec: total, egressStop: e.stop, egressWalk: e };
        }
      });
      if (best) {
        best.legs = reconstruct(idx, parents, accessParent, best.egressStop, round);
        best.walkDist = best.egressWalk.dist;
        results.push(best);
      }
      marked = newMarked;
    }
    // dedupe: keep strictly improving arrival as legs grow
    results.forEach(function (r) { r.rankSec = r.arriveSec + Math.max(0, r.legs.length - 1) * 240; });
    results.sort(function (a, b) { return a.rankSec - b.rankSec; });
    var out = [], seenLegs = {};
    results.forEach(function (r) {
      var key = r.legs.length + ':' + r.arriveSec;
      if (!seenLegs[key]) { seenLegs[key] = 1; out.push(r); }
    });
    return out.slice(0, 4);
  }

  function reconstruct(idx, parents, accessParent, stop, round) {
    var legs = [], s = stop, r = round, guard = 0;
    while (r >= 0 && guard++ < 50) {
      var p = parents[r].get(s);
      if (!p) { r--; continue; }
      if (p.type === 'walk') { s = p.fromStop; continue; } // same round walk, then ride
      var pat = idx.patterns[p.pattern];
      legs.unshift({
        line: pat.route.short || (pat.route.type === 2 ? 'רכבת' : 'קו'), agency: pat.route.agency, type: pat.route.type,
        routeId: pat.route.routeId, long: pat.route.long,
        boardStop: idx.stops[p.boardStop], alightStop: idx.stops[s],
        boardIdx: p.boardStop, alightIdx: s,
        depTime: p.depTime, arrTime: p.arrTime, stopsCount: p.alightK - p.boardK
      });
      s = p.boardStop; r--;
      // walk parents may live in earlier round maps; loop handles via r--
      while (r >= 0 && parents[r].has(s) && parents[r].get(s).type === 'walk') {
        s = parents[r].get(s).fromStop;
      }
    }
    return legs;
  }

  // Reliability: map routeId -> [planned, actual] over a measured window.
  function reliabilityOf(relMap, routeId) {
    var v = relMap && relMap[routeId];
    if (!v || !v[0]) return null;
    var score = v[1] / v[0];
    return { score: Math.round(score * 1000) / 1000, planned: v[0], actual: v[1],
             label: score >= 0.97 ? 'גבוהה' : score >= 0.92 ? 'בינונית' : 'נמוכה' };
  }
  function annotateReliability(option, relMap) {
    var penalty = 0;
    option.legs.forEach(function (leg) {
      leg.reliability = reliabilityOf(relMap, leg.routeId);
      if (leg.reliability) penalty += (1 - leg.reliability.score) * 900; // expected disruption sec
    });
    option.adjustedArriveSec = option.arriveSec + Math.round(penalty);
    return option;
  }

  // "צא עכשיו או חכה": one clear answer with honest buffer.
  // depSec/nowSec in same clock; walkMin to stop; reliability score 0..1 or null;
  // liveEtaMin = minutes until vehicle reaches stop per live report (optional).
  function leaveNow(args) {
    var depInMin = (args.depSec - args.nowSec) / 60;
    var vehicleInMin = args.liveEtaMin != null ? args.liveEtaMin : depInMin;
    var bufferMin = 2 + (args.reliabilityScore != null ? (1 - args.reliabilityScore) * 12 : 3);
    var leaveInMin = vehicleInMin - args.walkMin - bufferMin;
    var verdict, text;
    if (vehicleInMin < args.walkMin - 0.5) { verdict = 'missed'; text = 'כנראה לא תספיק לקו הזה'; }
    else if (leaveInMin <= 0) { verdict = 'now'; text = 'צא עכשיו'; }
    else if (leaveInMin <= 5) { verdict = 'soon'; text = 'צא בעוד ' + Math.ceil(leaveInMin) + ' דק׳'; }
    else { verdict = 'wait'; text = 'יש זמן, צא בעוד ' + Math.round(leaveInMin) + ' דק׳'; }
    return { verdict: verdict, text: text, leaveInMin: Math.round(leaveInMin * 10) / 10,
             bufferMin: Math.round(bufferMin * 10) / 10, vehicleInMin: Math.round(vehicleInMin * 10) / 10,
             walkMin: args.walkMin, basedOnLive: args.liveEtaMin != null };
  }

  var api = { parseIndex: parseIndex, plan: plan, nearStops: nearStops, hav: hav,
              walkSec: walkSec, reliabilityOf: reliabilityOf,
              annotateReliability: annotateReliability, leaveNow: leaveNow };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.Raptor = api;
})(typeof window !== 'undefined' ? window : globalThis);
