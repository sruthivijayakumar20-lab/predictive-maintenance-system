"""Track a model version in MLflow (free, local: sqlite + folder). Logs params, metrics, data hash, the bundle + model card, registers a version.
   python mlflow_log.py --bundle models/pm_bundle.joblib --data data/training_data.csv --card models/model_card.md --version v1
   mlflow ui --backend-store-uri sqlite:///mlflow.db        (browse at http://localhost:5000)"""
import argparse, hashlib, json, subprocess, os, joblib, mlflow
from pm_core import _register_pickle_names
ap = argparse.ArgumentParser(); ap.add_argument('--bundle', default='models/pm_bundle.joblib'); ap.add_argument('--data', default='data/training_data.csv')
ap.add_argument('--card', default='models/model_card.md'); ap.add_argument('--version', default='v1'); ap.add_argument('--reference', default='models/reference.json'); a = ap.parse_args()
sha = lambda p: hashlib.sha256(open(p, 'rb').read()).hexdigest()
_register_pickle_names(); b = joblib.load(a.bundle)
mlflow.set_tracking_uri(os.getenv('MLFLOW_TRACKING_URI', 'sqlite:///mlflow.db')); mlflow.set_experiment('motor-failure-48h')
try: git = subprocess.check_output(['git', 'rev-parse', '--short', 'HEAD'], stderr=subprocess.DEVNULL).decode().strip()
except Exception: git = 'n/a'
with mlflow.start_run(run_name=a.version) as run:
    mlflow.log_params(dict(model=b['chosen_model'], imbalance=b['imbalance'], selection=b['selection'], split=b['split_method'], threshold=b['threshold'], n_features=len(b['features']), refit_train_val=b['refit_on_train_val']))
    mlflow.log_metrics({f'test_{k}': float(v) for k, v in b['test_metrics'].items()}); mlflow.log_metrics({f'lomo_{k}': float(v) for k, v in b['lomo'].items()})
    mlflow.set_tags(dict(data_sha256=sha(a.data), bundle_sha256=sha(a.bundle), git_commit=git, **{f'lib_{k}': v for k, v in b['versions'].items()}))
    for p in (a.bundle, a.card, a.reference):
        if os.path.exists(p): mlflow.log_artifact(p, 'model')
    try:                       # register the artifact folder as a model version (works on MLflow 2.x and 3.x) and mark it 'champion'
        cl = mlflow.MlflowClient()
        try: cl.create_registered_model('motor-failure-48h')
        except Exception: pass
        mv = cl.create_model_version('motor-failure-48h', f'{run.info.artifact_uri}/model', run.info.run_id); cl.set_registered_model_alias('motor-failure-48h', 'champion', mv.version)
        print('registered version', mv.version, 'alias champion')
    except Exception as e: print('registry step skipped:', repr(e)[:200])
    print('run', run.info.run_id)
