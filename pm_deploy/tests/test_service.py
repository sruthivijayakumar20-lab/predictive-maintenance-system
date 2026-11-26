import os, tempfile, numpy as np, pandas as pd, pytest
os.environ['PM_DB'] = os.path.join(tempfile.mkdtemp(), 'test.db'); os.environ['PM_BUNDLE'] = 'models/pm_bundle.joblib'
from fastapi.testclient import TestClient
import app as appmod
client = TestClient(appmod.app); SAMPLE = pd.read_csv('tests/sample_motor.csv')
def payload(df): return dict(readings=[{k: (None if pd.isna(v) else v) for k, v in r.items()} for r in df.to_dict('records')])
def test_health():
    r = client.get('/health').json(); assert r['status'] == 'ok' and abs(r['threshold'] - 0.08) < 1e-9 and r['n_features'] == 105
def test_predict_stateless():
    r = client.post('/predict', json=payload(SAMPLE.head(60))); assert r.status_code == 200
    res = r.json()['results']; assert len(res) == 60 and all(0 <= x['proba'] <= 1 for x in res) and all(x['state'] == 'warmup' for x in res)
def test_ingest_idempotent_and_status():
    body = payload(SAMPLE); r1 = client.post('/readings', json=body).json(); assert r1['inserted'] == len(SAMPLE)
    r2 = client.post('/readings', json=body).json(); assert r2['inserted'] == 0 and r2['duplicates_ignored'] == len(SAMPLE)   # replays are safe
    s = client.get('/motors/MTR-009/status').json(); assert len(s['recent']) == 20 and s['latest']['state'] in ('warmup', 'ok', 'watch', 'alert')
    assert 'alert' in client.get('/alerts').json()
def test_feedback_and_monitor():
    assert client.post('/feedback', json=dict(motor_id='MTR-009', event_time='2026-09-04T00:00:00', outcome='false_alarm')).json()['saved']
    import monitor; monitor.OUT = os.path.join(tempfile.mkdtemp(), 'monitor_report.json'); monitor.HIST = monitor.OUT.replace('.json', '.jsonl'); rep = monitor.run()
    assert 'retrain_recommended' in rep and 'MTR-009' in rep['motors']
def test_bad_input():
    assert client.post('/predict', json=dict(readings=[])).status_code == 422
    assert client.post('/feedback', json=dict(motor_id='x', event_time='2026-01-01T00:00:00', outcome='bogus')).status_code == 422
def test_api_key(monkeypatch):
    monkeypatch.setattr(appmod, 'API_KEY', 'secret'); assert client.get('/alerts').status_code == 401; assert client.get('/alerts', headers={'x-api-key': 'secret'}).status_code == 200
