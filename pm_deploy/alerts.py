"""Alert logic on top of raw model scores. Raw 'hot' = proba >= bundle threshold (a cost-based cut chosen for recall).
Because the model card shows many false alarms on new/never-failing motors, an alert needs a warm-up and sustained evidence."""
import numpy as np, pandas as pd, json, os
DEFAULT_ALERT_CFG = dict(warmup_rows=240,   # rows (3 min each) before a motor may alert: = longest rolling window (12 h)
                         window=20,         # rows in the smoothing window (1 h)
                         watch_frac=0.5,    # share of hot rows in window -> 'watch'
                         alert_frac=0.8)    # share of hot rows in window -> 'alert'
def load_cfg(path=None):
    cfg = dict(DEFAULT_ALERT_CFG); path = path or os.getenv('ALERT_CFG', 'alert_config.json')
    if os.path.exists(path): cfg.update(json.load(open(path)))
    return cfg
def alert_states(hot, cfg):
    """hot: 0/1 array for ONE motor in time order -> array of 'warmup'|'ok'|'watch'|'alert'"""
    hot = pd.Series(np.asarray(hot, float)); frac = hot.rolling(cfg['window'], min_periods=cfg['window']).mean().fillna(0).values
    state = np.where(frac >= cfg['alert_frac'], 'alert', np.where(frac >= cfg['watch_frac'], 'watch', 'ok')).astype(object)
    state[np.arange(len(hot)) < cfg['warmup_rows']] = 'warmup'; return state
