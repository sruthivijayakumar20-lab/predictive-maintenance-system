"""SQLite storage (free, zero-admin): raw readings, model scores, maintenance feedback."""
import sqlite3, json, os, pandas as pd
DB = os.getenv('PM_DB', 'data/pm.db')
SCHEMA = """
CREATE TABLE IF NOT EXISTS readings(motor_id TEXT, ts TEXT, payload TEXT, PRIMARY KEY(motor_id, ts));
CREATE TABLE IF NOT EXISTS predictions(motor_id TEXT, ts TEXT, proba REAL, hot INTEGER, state TEXT, model_version TEXT, scored_at TEXT, PRIMARY KEY(motor_id, ts));
CREATE TABLE IF NOT EXISTS feedback(id INTEGER PRIMARY KEY AUTOINCREMENT, motor_id TEXT, event_time TEXT, outcome TEXT, note TEXT, created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE INDEX IF NOT EXISTS ix_pred_ts ON predictions(ts);
"""
def conn(path=None):
    path = path or DB; os.makedirs(os.path.dirname(path) or '.', exist_ok=True)
    c = sqlite3.connect(path, check_same_thread=False, timeout=30); c.row_factory = sqlite3.Row
    c.execute('PRAGMA journal_mode=WAL'); c.executescript(SCHEMA); return c
def _iso(t): return pd.Timestamp(t).strftime('%Y-%m-%d %H:%M:%S')
def add_readings(c, rows):
    """rows: list of dicts with motor_id + timestamp + sensors. Duplicates (same motor, timestamp) are ignored. Returns inserted count."""
    n0 = c.total_changes
    c.executemany('INSERT OR IGNORE INTO readings VALUES (?,?,?)', [(r['motor_id'], _iso(r['timestamp']), json.dumps({**r, 'timestamp': _iso(r['timestamp'])})) for r in rows])
    c.commit(); return c.total_changes - n0
def history(c, motor_id, limit=50000):
    cur = c.execute('SELECT payload FROM (SELECT ts, payload FROM readings WHERE motor_id=? ORDER BY ts DESC LIMIT ?) ORDER BY ts', (motor_id, limit))
    return pd.DataFrame([json.loads(r[0]) for r in cur.fetchall()])
def save_predictions(c, df, model_version):
    c.executemany('INSERT OR REPLACE INTO predictions VALUES (?,?,?,?,?,?,datetime("now"))',
                  [(r.motor_id, _iso(r.timestamp), float(r.proba), int(r.hot), r.state, model_version) for r in df.itertuples()]); c.commit()
def add_feedback(c, motor_id, event_time, outcome, note=''):
    c.execute('INSERT INTO feedback(motor_id,event_time,outcome,note) VALUES (?,?,?,?)', (motor_id, _iso(event_time), outcome, note)); c.commit()
def table(c, name, where='', params=()): return pd.read_sql_query(f'SELECT * FROM {name} {where}', c, params=params)
