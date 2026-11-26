"""FastAPI service: /predict (stateless), /readings (stateful, for live feeds / streaming later), /feedback, /alerts, /health."""
import os, json, logging
from typing import List, Optional, Literal
import numpy as np, pandas as pd
from fastapi import FastAPI, HTTPException, Header, Depends
from pydantic import BaseModel, ConfigDict
from datetime import datetime
from pm_core import Predictor
import store, alerts

log = logging.getLogger('pm'); BUNDLE = os.getenv('PM_BUNDLE', 'models/pm_bundle.joblib'); API_KEY = os.getenv('PM_API_KEY')   # set PM_API_KEY to require x-api-key
HISTORY_MAX_ROWS = int(os.getenv('HISTORY_MAX_ROWS', '50000')); MODEL_VERSION = os.getenv('MODEL_VERSION', 'v1')
P = Predictor(BUNDLE); ACFG = alerts.load_cfg(); app = FastAPI(title='Motor failure (48h) scoring service', version=MODEL_VERSION)
def auth(x_api_key: Optional[str] = Header(None)):
    if API_KEY and x_api_key != API_KEY: raise HTTPException(401, 'invalid api key')
def db(): return store.conn()

class Reading(BaseModel):
    model_config = ConfigDict(extra='allow')       # sensor columns + optional plant_area / sensor_gateway_id
    motor_id: str; timestamp: datetime; operating_mode: str
class Batch(BaseModel): readings: List[Reading]
class Feedback(BaseModel):
    motor_id: str; event_time: datetime
    outcome: Literal['failure', 'no_failure', 'false_alarm', 'confirmed_alert']; note: str = ''

def to_frame(readings):
    df = pd.DataFrame([r.model_dump() for r in readings])
    for c in P.NUM:                                        # sensors missing from a payload become NaN -> imputed exactly as in training
        if c not in df: df[c] = np.nan
    return df
def score_with_states(raw_df):
    s = P.score(raw_df).rename(columns={P.G: 'motor_id', P.T: 'timestamp'}); s['state'] = ''
    for m, idx in s.groupby('motor_id').groups.items():
        g = s.loc[idx].sort_values('timestamp'); s.loc[g.index, 'state'] = alerts.alert_states(g.hot.values, ACFG)
    return s

@app.get('/health')
def health():
    return dict(status='ok', model_version=MODEL_VERSION, model=P.meta['chosen_model'], threshold=P.threshold, n_features=len(P.features),
                alert_cfg=ACFG, trained_with=P.meta['versions'], test_metrics=P.meta['test_metrics'], unseen_motor_behaviour=P.meta['lomo'])

@app.post('/predict', dependencies=[Depends(auth)])
def predict(b: Batch):
    """Stateless scoring. Send the COMPLETE history of each motor from its first reading (rolling windows up to 12 h and the
    expanding baseline need it); a short snippet gives different features than the model was trained on."""
    if not b.readings: raise HTTPException(422, 'empty batch')
    s = score_with_states(to_frame(b.readings)); s['timestamp'] = s.timestamp.astype(str)
    return dict(n=len(s), results=s.to_dict('records'))

@app.post('/readings', dependencies=[Depends(auth)])
def ingest(b: Batch):
    """Stateful: store readings, rebuild each affected motor's history, score the new rows, update alert state."""
    if not b.readings: raise HTTPException(422, 'empty batch')
    c = db(); rows = [r.model_dump() for r in b.readings]; inserted = store.add_readings(c, rows); out = {}
    for m in sorted({r['motor_id'] for r in rows}):
        h = store.history(c, m, HISTORY_MAX_ROWS)
        for col in P.NUM:
            if col not in h: h[col] = np.nan
        s = score_with_states(h); new_ts = {pd.Timestamp(r['timestamp']) for r in rows if r['motor_id'] == m}
        store.save_predictions(c, s[s.timestamp.isin(new_ts)], MODEL_VERSION)
        last = s.sort_values('timestamp').iloc[-1]
        out[m] = dict(rows_stored=len(s), last_timestamp=str(last.timestamp), proba=round(float(last.proba), 4), state=last.state)
    return dict(received=len(rows), inserted=inserted, duplicates_ignored=len(rows) - inserted, motors=out)

@app.get('/motors/{motor_id}/status', dependencies=[Depends(auth)])
def status(motor_id: str, last: int = 20):
    p = store.table(db(), 'predictions', 'WHERE motor_id=? ORDER BY ts DESC LIMIT ?', (motor_id, last))
    if p.empty: raise HTTPException(404, 'no predictions for this motor')
    return dict(motor_id=motor_id, latest=p.iloc[0].to_dict(), recent=p.iloc[::-1].to_dict('records'))

@app.get('/alerts', dependencies=[Depends(auth)])
def current_alerts():
    p = store.table(db(), 'predictions', 'WHERE ts=(SELECT MAX(ts) FROM predictions p2 WHERE p2.motor_id=predictions.motor_id)')
    return dict(alert=p[p.state == 'alert'].to_dict('records'), watch=p[p.state == 'watch'].to_dict('records'))

@app.post('/feedback', dependencies=[Depends(auth)])
def feedback(f: Feedback):
    store.add_feedback(db(), f.motor_id, f.event_time, f.outcome, f.note); return dict(saved=True)

@app.get('/monitor/latest', dependencies=[Depends(auth)])
def monitor_latest():
    p = os.getenv('MONITOR_REPORT', 'data/monitor_report.json')
    if not os.path.exists(p): raise HTTPException(404, 'no monitor report yet (run monitor.py)')
    return json.load(open(p))




# ============ PM Insight workbench (append to the END of app.py) ==========================================================
import viz_api
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
app.add_middleware(CORSMiddleware, allow_origins=os.getenv('PM_CORS', 'http://localhost:5173').split(','), allow_methods=['*'], allow_headers=['*'])
app.include_router(viz_api.build_router(P, auth, db))
_UI = os.getenv('PM_UI_DIR', 'frontend_dist')                  # copy frontend/dist here -> UI served at http://localhost:8000/ (mount must stay LAST)
if os.path.isdir(_UI): app.mount('/', StaticFiles(directory=_UI, html=True), name='ui')


# ---- PM Insight workbench endpoints ----
from fastapi.middleware.cors import CORSMiddleware
import viz_api

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_methods=["*"],
    allow_headers=["*"],
)
app.include_router(viz_api.build_router(P, auth, db))