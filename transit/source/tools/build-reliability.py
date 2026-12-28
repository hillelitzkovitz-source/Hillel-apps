#!/usr/bin/env python3
"""Reliability per line from Open Bus Stride historical execution:
planned vs actual rides per line_ref (= GTFS route_id) over a window.
Usage: build-reliability.py <days> <out.json>"""
import json, sys, urllib.request, datetime

days = int(sys.argv[1]) if len(sys.argv) > 1 else 14
out = sys.argv[2] if len(sys.argv) > 2 else 'assets/reliability.json'
today = datetime.date.today()
frm = today - datetime.timedelta(days=days)
url = ('https://open-bus-stride-api.hasadna.org.il/gtfs_rides_agg/group_by'
       f'?date_from={frm}&date_to={today - datetime.timedelta(days=1)}&group_by=line_ref')
print('GET', url)
with urllib.request.urlopen(url, timeout=300) as r:
    data = json.load(r)
rel = {}
for row in data:
    planned, actual = row.get('total_planned_rides') or 0, row.get('total_actual_rides') or 0
    if planned >= 10:  # enough sample to say anything
        rel[str(row['line_ref'])] = [planned, actual]
doc = {'from': str(frm), 'to': str(today - datetime.timedelta(days=1)),
       'source': 'Open Bus Stride (נתוני משרד התחבורה)', 'lines': rel}
open(out, 'w').write(json.dumps(doc, separators=(',', ':')))
scores = sorted(v[1] / v[0] for v in rel.values())
print(f'{out}: lines={len(rel)} median={scores[len(scores)//2]:.3f} '
      f'p10={scores[len(scores)//10]:.3f} bytes={len(json.dumps(doc))}')
