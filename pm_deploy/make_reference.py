"""Build reference distributions (raw sensors, after cleaning) from the TRAINING motors. Run once per model version:
   python make_reference.py data/training_data.csv --exclude MTR-002 MTR-009      (exclude = motors held out as test in the notebook)"""
import argparse, json, numpy as np, pandas as pd
from pm_core import Predictor
ap = argparse.ArgumentParser(); ap.add_argument('csv'); ap.add_argument('--bundle', default='models/pm_bundle.joblib'); ap.add_argument('--out', default='models/reference.json')
ap.add_argument('--exclude', nargs='*', default=[]); ap.add_argument('--bins', type=int, default=10); a = ap.parse_args()
P = Predictor(a.bundle); raw = pd.read_csv(a.csv); raw = raw[~raw[P.G].isin(a.exclude)]
d = P.apply_impute(P.clean_raw(raw.assign(**{P.T: pd.to_datetime(raw[P.T])}), dedupe=True)); ref = {}
for c in P.NUM:
    edges = np.unique(np.quantile(d[c], np.linspace(0, 1, a.bins + 1))); edges[0], edges[-1] = -np.inf, np.inf
    ref[c] = dict(edges=[None if np.isinf(e) else float(e) for e in edges], props=(np.histogram(d[c], edges)[0] / len(d)).tolist(), mean=float(d[c].mean()), std=float(d[c].std()))
json.dump(dict(n_rows=len(d), motors=sorted(d[P.G].unique().tolist()), sensors=ref), open(a.out, 'w')); print('reference written:', a.out, '| rows', len(d), '| sensors', len(ref))
