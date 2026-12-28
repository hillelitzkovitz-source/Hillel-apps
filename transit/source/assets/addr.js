// Exact-address helpers for המסלול המהיר.
// OpenStreetMap holds house numbers for many streets but not for newer ones.
// When the typed house number is missing from the map we estimate its point
// along the street geometry (interpolating from known numbers when they
// exist) and the UI labels it as an estimate the user can pin-adjust.
(function (root) {
  'use strict';

  // "הגליל 39 גני תקווה" -> 39 ; "39 הגליל" -> 39 ; station codes (5 digits) ignored.
  function parseHouseNumber(q) {
    var m = String(q || '').match(/(?:^|\s)(\d{1,4})(?:[א-ת])?(?=\s|$)/);
    if (!m) return null;
    var n = parseInt(m[1], 10);
    return n > 0 ? n : null;
  }

  function normAddr(s) {
    return String(s || '').replace(/[״"׳']/g, '').replace(/\s+/g, ' ').trim();
  }

  function havM(a, b, c, d) {
    var R = 6371000, p = Math.PI / 180, x = (c - a) * p, y = (d - b) * p;
    var h = Math.sin(x / 2) * Math.sin(x / 2) +
      Math.cos(a * p) * Math.cos(c * p) * Math.sin(y / 2) * Math.sin(y / 2);
    return 2 * R * Math.asin(Math.sqrt(h));
  }

  function segLen(pts) {
    var L = 0;
    for (var i = 0; i + 1 < pts.length; i++) L += havM(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]);
    return L;
  }

  // Chain street ways (arrays of [lat,lon]) into one polyline, starting from
  // the longest way and attaching ways that share an endpoint. Divided roads
  // have two parallel carriageways; chaining may run down one and back the
  // other, so we stop attaching once the chain would fold back near its own
  // start, and keep the longest simple run we can build.
  function chainWays(ways) {
    var segs = (ways || []).filter(function (w) { return w && w.length > 1; })
      .map(function (w) { return w.slice(); });
    if (!segs.length) return [];
    segs.sort(function (a, b) { return segLen(b) - segLen(a); });
    var chain = segs.shift();
    var changed = true;
    while (changed && segs.length) {
      changed = false;
      for (var i = 0; i < segs.length && !changed; i++) {
        var s = segs[i];
        var ends = [[0, chain[0]], [1, chain[chain.length - 1]]];
        for (var e = 0; e < 2 && !changed; e++) {
          var sEnds = [[0, s[0]], [1, s[s.length - 1]]];
          for (var j = 0; j < 2; j++) {
            if (havM(ends[e][1][0], ends[e][1][1], sEnds[j][1][0], sEnds[j][1][1]) < 35) {
              var add = sEnds[j][0] === 0 ? s : s.slice().reverse();
              var next = ends[e][0] === 0
                ? add.slice().reverse().concat(chain.slice(1))
                : chain.concat(add.slice(1));
              // Reject folds: new far end landing back near the opposite end
              // means we chained the return carriageway.
              if (segLen(next) > 300 &&
                  havM(next[0][0], next[0][1], next[next.length - 1][0], next[next.length - 1][1]) < 60) {
                continue;
              }
              chain = next;
              segs.splice(i, 1);
              changed = true;
              break;
            }
          }
        }
      }
    }
    return chain;
  }

  function chainLength(chain) { return segLen(chain); }

  // Project a point onto the chain: {along (m from start), side, dist}.
  function projectOnChain(chain, lat, lon) {
    if (!chain || chain.length < 2) return null;
    var olat = chain[0][0], olon = chain[0][1];
    function xy(la, lo) {
      return [(lo - olon) * 111320 * Math.cos(olat * Math.PI / 180), (la - olat) * 110540];
    }
    var P = xy(lat, lon), best = null, acc = 0;
    for (var i = 0; i + 1 < chain.length; i++) {
      var A = xy(chain[i][0], chain[i][1]), B = xy(chain[i + 1][0], chain[i + 1][1]);
      var vx = B[0] - A[0], vy = B[1] - A[1], L = Math.hypot(vx, vy);
      if (!L) continue;
      var t = Math.max(0, Math.min(1, ((P[0] - A[0]) * vx + (P[1] - A[1]) * vy) / (L * L)));
      var qx = A[0] + t * vx, qy = A[1] + t * vy;
      var dist = Math.hypot(P[0] - qx, P[1] - qy);
      var side = (vx * (P[1] - A[1]) - vy * (P[0] - A[0])) > 0 ? 1 : -1;
      if (!best || dist < best.dist) best = { along: acc + t * L, side: side, dist: dist };
      acc += L;
    }
    return best;
  }

  function pointAtAlong(chain, along) {
    if (!chain || chain.length < 2) return null;
    var total = chainLength(chain);
    var target = Math.max(0, Math.min(total, along)), acc = 0;
    for (var i = 0; i + 1 < chain.length; i++) {
      var L = havM(chain[i][0], chain[i][1], chain[i + 1][0], chain[i + 1][1]);
      if (acc + L >= target) {
        var t = L ? (target - acc) / L : 0;
        return {
          lat: chain[i][0] + t * (chain[i + 1][0] - chain[i][0]),
          lon: chain[i][1] + t * (chain[i + 1][1] - chain[i][1])
        };
      }
      acc += L;
    }
    var last = chain[chain.length - 1];
    return { lat: last[0], lon: last[1] };
  }

  // Estimate where house `num` sits along the chain.
  // known: [{num, along}] projected known house numbers on this street.
  // startAtEnd: when no known numbers, numbering is assumed to start at the
  // chain end nearer the town centre (caller decides) with ~9 m per number
  // increment counting both sides. Always an estimate; UI must label it.
  function estimateAlong(num, totalLen, known, startAtEnd) {
    var pts = (known || []).filter(function (k) { return k && isFinite(k.num) && isFinite(k.along); });
    if (pts.length >= 2) {
      var n = pts.length, sx = 0, sy = 0, sxx = 0, sxy = 0;
      pts.forEach(function (k) { sx += k.num; sy += k.along; sxx += k.num * k.num; sxy += k.num * k.along; });
      var den = n * sxx - sx * sx;
      if (den) {
        var slope = (n * sxy - sx * sy) / den;
        var intercept = (sy - slope * sx) / n;
        if (Math.abs(slope) >= 2 && Math.abs(slope) <= 60) {
          return clamp(intercept + slope * num, totalLen);
        }
      }
    }
    if (pts.length === 1) {
      // Direction unknown from a single anchor; assume numbers grow along
      // the chain away from the centre-side end.
      var dir = startAtEnd ? -1 : 1;
      return clamp(pts[0].along + dir * (num - pts[0].num) * 9, totalLen);
    }
    var fromStart = Math.min(totalLen * 0.95, num * 9);
    return startAtEnd ? totalLen - fromStart : fromStart;
  }
  function clamp(v, totalLen) { return Math.max(0, Math.min(totalLen, v)); }

  var api = {
    parseHouseNumber: parseHouseNumber,
    normAddr: normAddr,
    havM: havM,
    chainWays: chainWays,
    chainLength: chainLength,
    projectOnChain: projectOnChain,
    pointAtAlong: pointAtAlong,
    estimateAlong: estimateAlong
  };
  root.Addr = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
