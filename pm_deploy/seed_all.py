"""Fill pm.db with readings + scores for EVERY motor in a CSV so the UI has something to show (the shipped pm.db only holds MTR-004).
   python seed_all.py data/training_data.csv            # all motors
   python seed_all.py data/training_data.csv --reset    # wipe readings/predictions first
Uses exactly the same Predictor + alert logic as the API, one motor at a time (each motor's FULL history, as /predict requires)."""
import argparse, numpy as np, pandas as pd
from pm_core import Predictor
import store, alerts, os

ap = argparse.ArgumentParser(); ap.add_argument('csv'); ap.add_argument('--bundle', default=os.getenv('PM_BUNDLE', 'models/pm_bundle.joblib')); ap.add_argument('--reset', action='store_true')
ap.add_argument('--version', default=os.getenv('MODEL_VERSION', 'v1')); a = ap.parse_args()
P = Predictor(a.bundle); cfg = alerts.load_cfg(); c = store.conn()
if a.reset: c.execute('DELETE FROM readings'); c.execute('DELETE FROM predictions'); c.commit()
d = pd.read_csv(a.csv).drop(columns=['failure_within_48h'], errors='ignore')
for m, g in d.groupby('motor_id'):
    g = g.sort_values('timestamp'); rows = [{k: (None if pd.isna(v) else v) for k, v in r.items()} for r in g.to_dict('records')]
    store.add_readings(c, rows)
    h = store.history(c, m)
    for col in P.NUM:
        if col not in h: h[col] = np.nan
    s = P.score(h).rename(columns={P.G: 'motor_id', P.T: 'timestamp'}).sort_values('timestamp').reset_index(drop=True)
    s['state'] = alerts.alert_states(s.hot.values, cfg); store.save_predictions(c, s, a.version)
    print(m, len(s), s.state.value_counts().to_dict())
