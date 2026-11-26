"""Feedback loop -> training data. Joins stored readings with maintenance 'failure' events to build failure_within_48h labels, in the same
schema as the original CSV, so the notebook (Steps 1-21) can be re-run unchanged:   python retrain_export.py --out data/retrain.csv"""
import argparse, pandas as pd, store
ap = argparse.ArgumentParser(); ap.add_argument('--out', default='data/retrain.csv'); ap.add_argument('--horizon-h', type=float, default=48); a = ap.parse_args()
c = store.conn(); mot = store.table(c, 'readings')['motor_id'].unique(); fb = store.table(c, 'feedback'); fb['event_time'] = pd.to_datetime(fb.event_time); fail = fb[fb.outcome == 'failure']; frames = []
for m in mot:
    h = store.history(c, m, 10**7); h['timestamp'] = pd.to_datetime(h.timestamp); f = fail[fail.motor_id == m].event_time.sort_values().values; end = h.timestamp.max()
    nxt = pd.Series(pd.NaT, index=h.index, dtype='datetime64[ns]')
    if len(f): idx = pd.Series(f).searchsorted(h.timestamp.values, side='right'); nxt = pd.Series([pd.Timestamp(f[i]) if i < len(f) else pd.NaT for i in idx], index=h.index)
    gap = (nxt - h.timestamp); h['failure_within_48h'] = ((gap > pd.Timedelta(0)) & (gap <= pd.Timedelta(hours=a.horizon_h))).astype(int)
    h = h[(h.failure_within_48h == 1) | (h.timestamp <= end - pd.Timedelta(hours=a.horizon_h))]   # label unknown for the last 48 h without a failure -> drop
    frames.append(h)
out = pd.concat(frames); out.to_csv(a.out, index=False); print(f'{len(out)} labelled rows, {out.motor_id.nunique()} motors, positive rate {out.failure_within_48h.mean():.3f} -> {a.out}')
