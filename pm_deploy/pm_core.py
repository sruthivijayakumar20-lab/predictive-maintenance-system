"""Core inference code: everything the notebook did to turn raw sensor rows into a failure probability.
Must match the training notebook exactly (cleaning limits, imputation, feature engineering)."""
import sys, numpy as np, pandas as pd, joblib
from sklearn.base import BaseEstimator, TransformerMixin

# ---- custom classes that were pickled inside the bundle (as __main__.<name>) -------------------------------
class CorrFilter(BaseEstimator, TransformerMixin):
    def __init__(self, threshold=0.95): self.threshold = threshold
    def fit(self, X, y=None):
        c = np.nan_to_num(np.abs(np.corrcoef(np.asarray(X, float), rowvar=False)))
        self.support_ = ~(np.triu(c, 1) > self.threshold).any(axis=0); return self
    def transform(self, X): return np.asarray(X)[:, self.support_]
    def get_support(self): return self.support_

class ChainSel(BaseEstimator, TransformerMixin):
    """Chain of selectors (here: CorrFilter -> L1 SelectFromModel). Fitted steps live in self.fitted_."""
    def __init__(self, steps=None): self.steps = steps
    def transform(self, X):
        for s in self.fitted_: X = s.transform(X)
        return X
    def get_support(self): return self.support_

def _log1p(x): return np.log1p(np.clip(x, 0, None))

def _register_pickle_names():
    import __main__
    for o in (CorrFilter, ChainSel, _log1p): setattr(__main__, o.__name__, o)

# ---- predictor ---------------------------------------------------------------------------------------------
class Predictor:
    def __init__(self, bundle_path):
        _register_pickle_names()
        b = joblib.load(bundle_path)
        self.model, self.threshold, self.features = b['model'], float(b['threshold']), list(b['features'])
        self.state, self.cfg, self.limits, self.impute, self.fe, self.roll_cols = b['state'], b['cfg'], b['limits'], b['impute'], b['fe'], list(b['roll_cols'])
        self.meta = {k: b.get(k) for k in ['chosen_model', 'imbalance', 'selection', 'split_method', 'test_metrics', 'lomo', 'versions']}
        self.T, self.G = self.cfg['TIME_COL'], self.cfg['GROUP_COL']
        self.NUM = list(self.state['imp']['median'].index)           # raw numeric sensor columns used by the imputer
        if any(m == 'knn' for m in self.impute.values()): raise NotImplementedError('knn imputation not supported in service')
        if self.state['out']['action'] == 'flag': raise NotImplementedError('outlier flag action not supported in service')

    # Step 2 – cleaning
    def clean_raw(self, d, dedupe=False):
        d = d.copy()
        if dedupe: d = d.drop_duplicates()
        for c, (lo, hi) in self.limits.items():
            if c in d:
                if lo is not None: d.loc[d[c] < lo, c] = np.nan
                if hi is not None: d.loc[d[c] > hi, c] = np.nan
        return d.sort_values([self.G, self.T]).reset_index(drop=True)

    # Step 3 – imputation (parameters learned on train, stored in bundle)
    def apply_impute(self, d):
        S, G = self.state['imp'], self.G; d = d.copy()
        for c in S['flag_cols']: d[c + '_was_missing'] = d[c].isna().astype(int)
        for c in self.NUM:
            m, s = self.impute[c], d[c]
            if m == 'ffill': d[c] = s.groupby(d[G]).ffill()
            elif m == 'interpolate': d[c] = s.groupby(d[G]).transform(lambda x: x.interpolate(limit_direction='both'))
            elif m == 'motor_median': d[c] = s.fillna(d[G].map(S['motor_median'][c]))
            elif m == 'zero': d[c] = s.fillna(0)
            if m in ('ffill', 'interpolate'): d[c] = d[c].fillna(d[G].map(S['motor_median'][c]))
            d[c] = d[c].fillna(S['mean'][c] if m == 'mean' else S['median'][c])
        return d

    # Step 4 – outliers (action 'none' or 'cap')
    def apply_outliers(self, d):
        O = self.state['out']
        if O['action'] == 'cap': d = d.copy(); d[self.NUM] = d[self.NUM].clip(O['LO'], O['HI'], axis=1)
        return d

    # Step 8 – feature engineering (causal: each row sees only its own motor's past)
    def make_features(self, d):
        FE, G, T = self.fe, self.G, self.T
        d = d.sort_values([G, T]).reset_index(drop=True).copy(); g = d.groupby(G); new = {}
        if FE['time_feats']:
            new['hour'] = d[T].dt.hour; new['dayofweek'] = d[T].dt.dayofweek; new['hours_since_start'] = (d[T] - g[T].transform('min')).dt.total_seconds() / 3600
        if FE['domain_feats']:
            cs = set(d.columns); load = d.load_pct.clip(lower=1) if 'load_pct' in cs else None
            if {'voltage_v', 'motor_current_a', 'power_factor'} <= cs: new['real_power_kw'] = np.sqrt(3) * d.voltage_v * d.motor_current_a * d.power_factor / 1000
            if {'motor_temperature_c', 'ambient_temperature_c'} <= cs:
                new['temp_rise_c'] = d.motor_temperature_c - d.ambient_temperature_c
                if load is not None: new['temp_rise_per_load'] = new['temp_rise_c'] / load
            if load is not None:
                for col, name in [('vibration_mm_s', 'vibration_per_load'), ('motor_current_a', 'current_per_load'), ('acoustic_level_db', 'acoustic_per_load')]:
                    if col in cs: new[name] = d[col] / load
        for c in self.roll_cols:
            gc = g[c]
            if FE['rolling']:
                for w in FE['windows']:
                    r = gc.rolling(w, min_periods=1)
                    for s in FE['roll_stats']: new[f'{c}_r{w}_{s}'] = getattr(r, s)().reset_index(level=0, drop=True).fillna(0)
            if FE['slope']:
                for w in FE['windows']: new[f'{c}_slope{w}'] = ((d[c] - gc.shift(w)) / w).fillna(0)
            for sp in FE['ewm_spans']: new[f'{c}_ewm{sp}'] = gc.transform(lambda x: x.ewm(span=sp, adjust=False).mean())
            for l in FE['lags']: new[f'{c}_lag{l}'] = gc.shift(l).fillna(d[c])
            for k in FE['diffs']: new[f'{c}_diff{k}'] = gc.diff(k).fillna(0)
            if FE['baseline_dev']: new[f'{c}_dev_baseline'] = d[c] - gc.transform(lambda x: x.expanding().mean())
        return pd.concat([d, pd.DataFrame(new, index=d.index)], axis=1)

    def prepare(self, raw, dedupe=False):
        d = raw.copy(); d[self.T] = pd.to_datetime(d[self.T])
        return self.make_features(self.apply_outliers(self.apply_impute(self.clean_raw(d, dedupe))))

    def score(self, raw, dedupe=False):
        """raw sensor rows (with enough per-motor history) -> DataFrame[motor, time, proba, hot]"""
        d = self.prepare(raw, dedupe); missing = [f for f in self.features if f not in d]
        if missing: raise ValueError(f'missing features: {missing[:5]}')
        p = self.model.predict_proba(d[self.features])[:, 1]
        return d[[self.G, self.T]].assign(proba=p, hot=(p >= self.threshold).astype(int))
