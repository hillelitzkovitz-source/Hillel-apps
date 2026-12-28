#!/usr/bin/env python3
"""Build a compact local GTFS index (.bin) for one service date from the
official MOT GTFS zip. Pattern compression: in Israel GTFS each route has
(one) stop pattern + time profile, trips differ only by start time, so a
full national day fits in ~2MB instead of 624MB of stop_times.

Usage: build-gtfs-index.py <gtfs.zip> <YYYYMMDD> <out.bin>
Format (little-endian):
  header: magic 'MSL1', date u32, nStops u32, nRoutes u32, nPatterns u32, nTrips u32
  stops:  code u32, lat i32 (1e5), lon i32 (1e5), nameOff u32, nameLen u16, pad u16
  routes: shortOff u32, shortLen u16, type u8, agencyIdx u16, longOff u32, longLen u16
  agencies: count u16, then off u32 len u16 each
  patterns: routeIdx u16, nStops u16, then stopIdx u16[], arrOff u16[] (sec), depOff u16[]
  trips: patternIdx u16, startSec u32  (sorted by pattern, then start)
  string blob: utf8 bytes referenced by offsets above (blob starts after trips;
  offsets are relative to blob start, stored in header as blobOff u32)
"""
import csv, io, struct, sys, zipfile, datetime

def sec(s):
    h, m, x = s.split(':'); return int(h) * 3600 + int(m) * 60 + int(x)

def main():
    zpath, date, out = sys.argv[1], sys.argv[2], sys.argv[3]
    dow = ['monday','tuesday','wednesday','thursday','friday','saturday','sunday'][
        datetime.date(int(date[:4]), int(date[4:6]), int(date[6:])).weekday()]
    z = zipfile.ZipFile(zpath)
    def rows(name):
        return csv.DictReader(io.TextIOWrapper(z.open(name), 'utf-8-sig'))
    active = {r['service_id'] for r in rows('calendar.txt')
              if r['start_date'] <= date <= r['end_date'] and r[dow] == '1'}
    trip_route = {}
    for r in rows('trips.txt'):
        if r['service_id'] in active:
            trip_route[r['trip_id']] = int(r['route_id'])
    seqs = {}
    f = io.TextIOWrapper(z.open('stop_times.txt'), 'utf-8-sig', newline='')
    next(f)
    for line in f:
        p = line.split(',')
        if p[0] in trip_route:
            seqs.setdefault(p[0], []).append((int(p[4]), int(p[3]), sec(p[1]), sec(p[2])))
    # stops
    stops = []  # (stop_id, code, lat, lon, name)
    for r in rows('stops.txt'):
        try:
            stops.append((int(r['stop_id']), int(r['stop_code'] or 0),
                          float(r['stop_lat']), float(r['stop_lon']), r['stop_name']))
        except ValueError:
            pass
    stops.sort()
    stop_idx = {s[0]: i for i, s in enumerate(stops)}
    # agencies + routes (only routes with trips that day)
    agencies = {int(r['agency_id']): r['agency_name'] for r in rows('agency.txt')}
    used_routes = sorted(set(trip_route.values()))
    route_idx = {rid: i for i, rid in enumerate(used_routes)}
    routes_meta = {}
    for r in rows('routes.txt'):
        rid = int(r['route_id'])
        if rid in route_idx:
            routes_meta[rid] = (r['route_short_name'], int(r['route_type'] or 3),
                                int(r['agency_id'] or 0), r['route_long_name'])
    agency_list = sorted({m[2] for m in routes_meta.values()})
    agency_idx = {a: i for i, a in enumerate(agency_list)}
    # patterns + trips
    patterns = {}   # (route_id, stop tuple, arrOff tuple, depOff tuple) -> idx
    pat_list = []
    trips = []      # (patternIdx, startSec)
    for tid, lst in seqs.items():
        lst.sort()
        if any(s[1] not in stop_idx for s in lst):
            continue
        base = lst[0][3]
        key = (trip_route[tid], tuple(stop_idx[s[1]] for s in lst),
               tuple(s[2] - base for s in lst), tuple(s[3] - base for s in lst))
        if key not in patterns:
            patterns[key] = len(pat_list); pat_list.append(key)
        trips.append((patterns[key], base))
    trips.sort()
    # string blob
    blob = bytearray(); intern = {}
    def put(s):
        if s in intern: return intern[s]
        b = s.encode('utf-8'); off = len(blob); blob.extend(b)
        intern[s] = (off, len(b)); return intern[s]
    stop_recs = [(s[1], round(s[2] * 1e5), round(s[3] * 1e5), put(s[4])) for s in stops]
    route_recs = []
    for rid in used_routes:
        short, typ, ag, lng = routes_meta.get(rid, ('', 3, 0, ''))
        route_recs.append((put(short), typ, agency_idx.get(ag, 0), put(lng), rid))
    agency_recs = [put(agencies.get(a, '')) for a in agency_list]
    out_b = bytearray()
    header_len = 4 + 4 * 6
    body = bytearray()
    for code, lat, lon, (off, ln) in stop_recs:
        body += struct.pack('<IiiIHH', code, lat, lon, off, ln, 0)
    for (so, sl), typ, ag, (lo, ll), rid in route_recs:
        body += struct.pack('<IHHHIH', so, sl, typ, ag, lo, ll)
        body += struct.pack('<I', rid)  # route_id = Stride line_ref (reliability join)
    body += struct.pack('<H', len(agency_recs))
    for off, ln in agency_recs:
        body += struct.pack('<IH', off, ln)
    for rid, sidx, arr, dep in pat_list:
        body += struct.pack('<HH', route_idx[rid], len(sidx))
        body += struct.pack('<%dH' % len(sidx), *sidx)
        body += struct.pack('<%dH' % len(arr), *[min(a, 65535) for a in arr])
        body += struct.pack('<%dH' % len(dep), *[min(d, 65535) for d in dep])
    for pidx, start in trips:
        body += struct.pack('<HI', pidx, start)
    blob_off = header_len + len(body)
    out_b += b'MSL1' + struct.pack('<IIIIII', int(date), len(stop_recs),
                                    len(route_recs), len(pat_list), len(trips), blob_off)
    out_b += body + blob
    open(out, 'wb').write(out_b)
    print(f'{out}: date={date} stops={len(stop_recs)} routes={len(route_recs)} '
          f'patterns={len(pat_list)} trips={len(trips)} bytes={len(out_b)}')

if __name__ == '__main__':
    main()
