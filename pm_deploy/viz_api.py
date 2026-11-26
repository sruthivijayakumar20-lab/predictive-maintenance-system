"""Read-only endpoints that feed the React workbench (frontend/).  Nothing here changes the model or the scoring logic.

Wire-up (in app.py):   import viz_api;  app.include_router(viz_api.build_router(P, auth, db))
"""
import os, math
import numpy as np, pandas as pd
from fastapi import APIRouter, Depends, HTTPException

EVENTS_DIR = os.getenv('PM_EVENTS_DIR', 'data')          # motor_failure_records.csv / motor_maintenance_records.csv live here

# label, unit, group for every signal the UI can trace. Anything the model sees but is not listed is still served (group "Other").
SENSOR_META = {
    'failure_probability':    ('Failure probability (48 h)', '',     'Model'),
    'motor_temperature_c':    ('Motor temperature',          '°C',   'Thermal'),
    'ambient_temperature_c':  ('Ambient temperature',        '°C',   'Thermal'),
    'vibration_mm_s':         ('Vibration',                  'mm/s', 'Mechanical'),
    'rotational_speed_rpm':   ('Rotational speed',           'rpm',  'Mechanical'),
    'acoustic_level_db':      ('Acoustic level',             'dB',   'Mechanical'),
    'oil_debris_ppm':         ('Oil debris',                 'ppm',  'Mechanical'),
    'motor_current_a':        ('Motor current',              'A',    'Electrical'),
    'voltage_v':              ('Voltage',                    'V',    'Electrical'),
    'power_factor':           ('Power factor',               '',     'Electrical'),
    'load_pct':               ('Load',                       '%',    'Process'),
    'discharge_pressure_bar': ('Discharge pressure',         'bar',  'Process'),
    'relative_humidity_pct':  ('Relative humidity',          '%',    'Environment'),
    'real_power_kw':          ('Real power (derived)',       'kW',   'Derived'),
    'temp_rise_c':            ('Temperature rise (derived)', '°C',   'Derived'),
    'vibration_per_load':     ('Vibration per load (derived)', 'mm/s/%', 'Derived'),
}


def _clean(v, nd=4):
    return None if v is None or (isinstance(v, float) and not math.isfinite(v)) else round(float(v), nd)


def _col(s, nd=4):
    return [_clean(x, nd) for x in s.astype(float).tolist()]


def build_router(P, auth, db):
    import store, alerts
    r = APIRouter(prefix='/api', dependencies=[Depends(auth)])

    def _motor_history(c, motor_id):
        h = store.history(c, motor_id, int(os.getenv('HISTORY_MAX_ROWS', '50000')))
        if h.empty: raise HTTPException(404, f'no readings for {motor_id}')
        h['timestamp'] = pd.to_datetime(h['timestamp']); return h.sort_values('timestamp').reset_index(drop=True)

    def _csv(name):
        p = os.path.join(EVENTS_DIR, name)
        return pd.read_csv(p) if os.path.exists(p) else pd.DataFrame()

    @r.get('/meta')
    def meta():
        sig = [dict(name=k, label=v[0], unit=v[1], group=v[2]) for k, v in SENSOR_META.items()]
        lim = {k: dict(lo=v[0], hi=v[1]) for k, v in P.limits.items()}
        return dict(signals=sig, limits=lim, threshold=P.threshold, alert_cfg=alerts.load_cfg())

    @r.get('/motors')
    def motors():
        c = db(); preds = store.table(c, 'predictions')
        if preds.empty: return []
        out = []
        for m, g in preds.groupby('motor_id'):
            g = g.sort_values('ts'); last = g.iloc[-1]
            first = store.history(c, m, 1); meta_row = first.iloc[0] if len(first) else {}
            sc = g.state.value_counts().to_dict()
            out.append(dict(motor_id=m, plant_area=meta_row.get('plant_area'), gateway=meta_row.get('sensor_gateway_id'),
                            rows=len(g), first_ts=g.ts.iloc[0], last_ts=str(last.ts), state=last.state, proba=_clean(last.proba),
                            hot_rate=_clean(g.hot.mean()), state_counts=sc,
                            mean_proba_last_60=_clean(g.proba.tail(60).mean())))
        return out

    @r.get('/motors/{motor_id}/timeseries')
    def timeseries(motor_id: str):
        """Columnar cleaned sensor data + score + alert state, one call per motor (a few thousand rows -> well under 1 MB)."""
        c = db(); h = _motor_history(c, motor_id)
        for col in P.NUM:
            if col not in h: h[col] = np.nan
        bad = {}
        for col, (lo, hi) in P.limits.items():                      # same cleaning as training: out-of-range -> missing
            if col in h:
                m = pd.Series(False, index=h.index)
                if lo is not None: m |= h[col] < lo
                if hi is not None: m |= h[col] > hi
                bad[col] = int(m.sum()); h.loc[m, col] = np.nan
        h['real_power_kw'] = np.sqrt(3) * h.voltage_v * h.motor_current_a * h.power_factor / 1000
        h['temp_rise_c'] = h.motor_temperature_c - h.ambient_temperature_c
        h['vibration_per_load'] = h.vibration_mm_s / h.load_pct.clip(lower=1)
        p = store.table(c, 'predictions', 'WHERE motor_id=?', (motor_id,))
        p['timestamp'] = pd.to_datetime(p.ts); h = h.merge(p[['timestamp', 'proba', 'hot', 'state']], on='timestamp', how='left')
        h['failure_probability'] = h.proba
        signals = {k: _col(h[k], 3) for k in SENSOR_META if k in h}
        stamp = h.timestamp.dt.strftime('%Y-%m-%d %H:%M:%S').tolist()
        return dict(motor_id=motor_id, plant_area=h.get('plant_area', pd.Series([None])).iloc[0], gateway=h.get('sensor_gateway_id', pd.Series([None])).iloc[0],
                    timestamps=stamp, signals=signals, mode=h.operating_mode.fillna('').tolist(), state=h.state.fillna('unscored').tolist(),
                    hot=[int(x) if pd.notna(x) else 0 for x in h.hot], out_of_limit=bad, threshold=P.threshold)

    @r.get('/fleet/scores')
    def fleet_scores():
        """Light payload for the fleet timeline: time, probability and state of every motor."""
        p = store.table(db(), 'predictions', 'ORDER BY motor_id, ts'); out = {}
        for m, g in p.groupby('motor_id'): out[m] = dict(ts=g.ts.tolist(), proba=_col(g.proba), state=g.state.tolist())
        return out

    @r.get('/events')
    def events():
        f, mt = _csv('motor_failure_records.csv'), _csv('motor_maintenance_records.csv')
        return dict(failures=f.where(f.notna(), None).to_dict('records'), maintenance=mt.where(mt.notna(), None).to_dict('records'))

    @r.get('/feedback')
    def feedback_list():
        return store.table(db(), 'feedback', 'ORDER BY id DESC LIMIT 200').to_dict('records')

    return r
