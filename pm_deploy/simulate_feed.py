"""Replay a CSV into the running API in time-ordered chunks (stand-in for a live sensor feed).
   python simulate_feed.py data/training_data.csv --motors MTR-002 MTR-009 --chunk 120 --url http://localhost:8000"""
import argparse, json, time, urllib.request, pandas as pd, numpy as np
ap = argparse.ArgumentParser(); ap.add_argument('csv'); ap.add_argument('--url', default='http://localhost:8000'); ap.add_argument('--motors', nargs='*'); ap.add_argument('--chunk', type=int, default=120)
ap.add_argument('--sleep', type=float, default=0); ap.add_argument('--api-key', default=None); a = ap.parse_args()
d = pd.read_csv(a.csv); d = d[d.motor_id.isin(a.motors)] if a.motors else d; d = d.drop(columns=[c for c in ['failure_within_48h'] if c in d]).sort_values(['timestamp', 'motor_id'])
for i in range(0, len(d), a.chunk):
    rows = [{k: (None if pd.isna(v) else v) for k, v in r.items()} for r in d.iloc[i:i + a.chunk].to_dict('records')]
    req = urllib.request.Request(a.url + '/readings', json.dumps(dict(readings=rows)).encode(), {'Content-Type': 'application/json', **({'x-api-key': a.api_key} if a.api_key else {})})
    r = json.load(urllib.request.urlopen(req)); print(i, {m: (v['state'], v['proba']) for m, v in r['motors'].items()}); time.sleep(a.sleep)
