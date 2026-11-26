"""Monitoring + retraining trigger. Run on a schedule (docker-compose 'monitor' service loops it). Writes data/monitor_report.json/.md.
Checks: data quality, drift (vs training reference AND each motor vs its own baseline), alert behaviour, performance from maintenance feedback."""
import os, json, time, argparse, numpy as np, pandas as pd
from pm_core import Predictor
import store, alerts
BUNDLE = os.getenv('PM_BUNDLE', 'models/pm_bundle.joblib'); REF = os.getenv('PM_REFERENCE', 'models/reference.json'); OUT = os.getenv('MONITOR_REPORT', 'data/monitor_report.json')
HIST = OUT.replace('monitor_report.json', 'monitor_history.jsonl')
RULES = dict(window_rows=480,              # recent window per motor (1 row = 3 min -> 24 h)
             min_rows=120,                 # skip motors with fewer rows in the window
             psi_alert=0.25,               # PSI above this = significant shift
             self_drift_share=0.30,        # INFORMATIONAL only: share of sensors far from the motor's own baseline (degrading motors do this by design)
             missing_rate_warn=0.05, out_of_limit_warn=0.01,
             min_reviewed_alerts=20, min_alert_precision=0.60,   # needs maintenance feedback
             max_missed_failures=0,        # a confirmed failure with no alert in the 48h before it
             new_motors_with_outcomes=3)   # enough new labelled motors to justify retraining
def psi(recent, edges, ref_props):
    e = np.array([-np.inf if x is None and i == 0 else (np.inf if x is None else x) for i, x in enumerate(edges)])
    pr = np.clip(np.histogram(recent, e)[0] / max(len(recent), 1), 1e-4, None); pb = np.clip(np.array(ref_props), 1e-4, None); return float(np.sum((pr - pb) * np.log(pr / pb)))
def self_psi(base, recent, bins=10):
    q = np.unique(np.quantile(base, np.linspace(0, 1, bins + 1))); q[0], q[-1] = -np.inf, np.inf
    return psi(recent, [None if np.isinf(x) else x for x in q], np.histogram(base, q)[0] / len(base))
def cond_self_psi(base, last, col, mode='operating_mode', min_n=30):
    """PSI of one sensor, computed within each operating mode and averaged by the recent mode mix (load/temperature depend strongly on mode)."""
    vals, w = [], []
    for m in set(base[mode].dropna()) & set(last[mode].dropna()):
        b, l = base.loc[base[mode] == m, col].dropna(), last.loc[last[mode] == m, col].dropna()
        if len(b) >= min_n and len(l) >= min_n: vals.append(self_psi(b, l)); w.append(len(l))
    return float(np.average(vals, weights=w)) if vals else None
def run():
    P = Predictor(BUNDLE); c = store.conn(); rep = dict(generated_at=pd.Timestamp.now().isoformat(), rules=RULES, motors={}, flags=[], retrain_reasons=[])
    DRIFT = [c for c in P.NUM if c in P.roll_cols]            # only sensors the model uses (runtime_hours / ambient just rise with time)
    ref = json.load(open(REF))['sensors'] if os.path.exists(REF) else None
    if ref is None: rep['flags'].append('no reference.json – run make_reference.py (population drift skipped)')
    pred = store.table(c, 'predictions'); fb = store.table(c, 'feedback'); self_drift_hits = []
    for m in store.table(c, 'readings')['motor_id'].unique():
        h = store.history(c, m, 100000)
        if h.empty: continue
        h[P.T] = pd.to_datetime(h[P.T]); h = h.sort_values(P.T); rec = h.tail(RULES['window_rows']); info = dict(rows_total=len(h), rows_window=len(rec))
        if len(rec) < RULES['min_rows']: info['note'] = 'too few rows for statistics'; rep['motors'][m] = info; continue
        for col in P.NUM:
            if col not in h: h[col] = np.nan; rec = h.tail(RULES['window_rows'])
        info['missing_rate'] = {k: round(v, 4) for k, v in rec[P.NUM].isna().mean().items() if v > 0}
        ool = {k: int((rec[k] < lo).sum() if lo is not None else 0) + int((rec[k] > hi).sum() if hi is not None else 0) for k, (lo, hi) in P.limits.items() if k in rec}
        info['out_of_limit_rate'] = {k: round(v / len(rec), 4) for k, v in ool.items() if v}
        if any(v > RULES['missing_rate_warn'] for v in info['missing_rate'].values()): rep['flags'].append(f'{m}: high missing rate')
        if any(v > RULES['out_of_limit_warn'] for v in info['out_of_limit_rate'].values()): rep['flags'].append(f'{m}: sensor values outside physical limits (possible sensor fault)')
        clean = P.clean_raw(rec.assign(**{P.T: rec[P.T]})); 
        if ref: info['psi_vs_training'] = {k: round(psi(clean[k].dropna(), ref[k]['edges'], ref[k]['props']), 3) for k in DRIFT if clean[k].notna().sum() > 30}
        if len(h) >= 240 + 2 * 240:                                   # self-baseline: rows 240-480 (after warm-up) vs the latest 240
            base = P.clean_raw(h.iloc[240:480]); last = P.clean_raw(h.tail(240))
            sp = {k: round(v, 3) for k in DRIFT if (v := cond_self_psi(base, last, k)) is not None}
            info['psi_vs_own_baseline'] = sp; share = float(np.mean([v > RULES['psi_alert'] for v in sp.values()])); info['own_drift_share'] = round(share, 3); self_drift_hits.append(share)
        p = pred[pred.motor_id == m].sort_values('ts').tail(RULES['window_rows'])
        if len(p): info['alerts'] = dict(hot_rate=round(float(p.hot.mean()), 3), state_counts=p.state.value_counts().to_dict())
        if info.get('own_drift_share', 0) >= RULES['self_drift_share'] and not ({'alert', 'watch'} & set(info.get('alerts', {}).get('state_counts', {}))):
            rep['flags'].append(f'{m}: sensors moved a lot vs own baseline but the model shows no watch/alert – worth a manual look')
        rep['motors'][m] = info
    # ---- performance from maintenance feedback
    perf = dict(failures_reported=0, failures_missed=0, alerts_reviewed=0, alert_precision=None)
    if len(fb) and len(pred):
        pred['ts'] = pd.to_datetime(pred.ts); fb['event_time'] = pd.to_datetime(fb.event_time)
        for f in fb[fb.outcome == 'failure'].itertuples():
            perf['failures_reported'] += 1; w = pred[(pred.motor_id == f.motor_id) & (pred.ts >= f.event_time - pd.Timedelta(hours=48)) & (pred.ts <= f.event_time)]
            if not (w.state == 'alert').any(): perf['failures_missed'] += 1
        tp = int((fb.outcome == 'confirmed_alert').sum()); fp = int((fb.outcome == 'false_alarm').sum()); perf['alerts_reviewed'] = tp + fp
        perf['alert_precision'] = round(tp / (tp + fp), 3) if tp + fp else None
    rep['performance'] = perf; reasons = rep['retrain_reasons']
    if perf['failures_missed'] > RULES['max_missed_failures']: reasons.append(f"{perf['failures_missed']} confirmed failure(s) with no alert in the preceding 48 h")
    if perf['alerts_reviewed'] >= RULES['min_reviewed_alerts'] and perf['alert_precision'] is not None and perf['alert_precision'] < RULES['min_alert_precision']:
        reasons.append(f"alert precision {perf['alert_precision']} < {RULES['min_alert_precision']} over {perf['alerts_reviewed']} reviewed alerts")
    new_labelled = len(set(fb.motor_id)) if len(fb) else 0
    if new_labelled >= RULES['new_motors_with_outcomes']: reasons.append(f'{new_labelled} motors now have maintenance outcomes (enough new labelled data)')
    cur = float(np.mean(self_drift_hits)) if self_drift_hits else 0.0
    rep['self_drift_mean'] = round(cur, 3); rep['retrain_recommended'] = bool(reasons)
    os.makedirs(os.path.dirname(OUT) or '.', exist_ok=True); json.dump(rep, open(OUT, 'w'), indent=1, default=str)
    open(HIST, 'a').write(json.dumps(dict(at=rep['generated_at'], self_drift_mean=rep['self_drift_mean'], retrain=rep['retrain_recommended'])) + '\n')
    md = [f"# Monitor report {rep['generated_at']}", f"**Retrain recommended: {rep['retrain_recommended']}**", *[f'- {r}' for r in reasons], '', '## Flags', *([f'- {f}' for f in rep['flags']] or ['- none']), '', '## Performance (needs maintenance feedback)', json.dumps(perf)]
    open(OUT.replace('.json', '.md'), 'w').write('\n'.join(md)); return rep
if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('--every-hours', type=float, default=0); a = ap.parse_args()
    while True:
        r = run(); print(time.strftime('%F %T'), 'retrain_recommended =', r['retrain_recommended'], '| flags:', len(r['flags']), flush=True)
        if not a.every_hours: break
        time.sleep(a.every_hours * 3600)
