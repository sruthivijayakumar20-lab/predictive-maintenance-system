# Motor failure (48 h) – scoring service, monitoring, feedback loop

Everything here is free software and runs on one small machine (API ≈ 230 MB RAM measured; SQLite storage; no paid services).

## 1. Run it
```bash
docker compose up -d --build              # API on :8000   (docs: http://localhost:8000/docs)
python simulate_feed.py data/training_data.csv --motors MTR-004 --chunk 120      # replay a motor like a live feed
curl localhost:8000/alerts
docker compose run --rm monitor           # monitoring report -> data/monitor_report.md / .json  (put this in cron, e.g. every 6 h)
```
Without Docker: `pip install -r requirements.txt && uvicorn app:app --port 8000`.
**scikit-learn must stay at 1.7.2** – the bundle cannot be loaded by 1.8 (tested). All pins are in `requirements.txt`.

## 2. API
| Endpoint | Use |
|---|---|
| `POST /readings` | **Live use.** Stores readings (duplicates ignored, safe to replay), rebuilds that motor's history, scores new rows, updates alert state. |
| `POST /predict` | Stateless batch scoring. Send the motor's **full history from its first reading** (12 h rolling windows and the expanding baseline need it). |
| `GET /alerts`, `GET /motors/{id}/status` | Current `alert` / `watch` motors; recent scores. |
| `POST /feedback` | Maintenance outcomes: `failure`, `no_failure`, `false_alarm`, `confirmed_alert` (+ `event_time`). |
| `GET /monitor/latest`, `GET /health` | Latest monitor report; model/threshold/metrics. |

Reading body: `motor_id`, `timestamp`, `operating_mode` + the 13 sensor columns (missing values allowed → imputed as in training).
Set `PM_API_KEY` in `.env` to require an `x-api-key` header. No TLS built in: keep it on a private network or put a TLS proxy in front.

## 3. Alert logic (`alerts.py`, `alert_config.json`)
Raw score ≥ 0.08 (cost-based threshold from the notebook) = "hot" row. A motor is **warmup** for its first 240 rows (12 h = longest rolling window), then **watch** if ≥50 % of the last 20 rows are hot, **alert** if ≥80 %.
These four numbers are *assumptions*, not tuned values. Check on the two held-out motors: smoothing cut false alarms from 9 % to 0 % (MTR-002) and from 30 % to 15 % (MTR-009, still high) at a cost of ~4 points of recall (85 % → 81 %). The never-failing motors have only 240 rows in total, so the warm-up covers their whole recording and cannot be validated – tune on real post-warm-up data.

## 4. Monitoring & retraining triggers (`monitor.py`)
Reports data quality (missing, out-of-limit sensor values), drift vs training (`make_reference.py`) and vs each motor's own baseline (conditioned on operating mode), alert behaviour, and performance from feedback.
**Retrain is recommended when:** a confirmed failure had no alert in the preceding 48 h; alert precision < 0.60 over ≥ 20 reviewed alerts; or ≥ 3 motors have maintenance outcomes.
Drift is informational only: in this data failing motors' sensors drift as they degrade (that is the signal), so drift alone is not a retrain trigger. All thresholds are in `RULES` at the top of `monitor.py`.

## 5. Feedback loop → retraining
`python retrain_export.py --out data/retrain.csv` joins stored readings with `failure` events into `failure_within_48h` labels (last 48 h without a failure are dropped – label unknown), same schema as the original CSV. Re-run the notebook on it, then:
```bash
python make_reference.py data/retrain.csv --exclude <test motors>
python mlflow_log.py --version v2 --data data/retrain.csv     # logs params, metrics, data hash, artifacts; alias 'champion'
mlflow ui --backend-store-uri sqlite:///mlflow.db             # http://localhost:5000
```
Then replace `models/*`, set `MODEL_VERSION=v2`, rebuild. Rollback = redeploy the previous image tag. Version the bundle/data with git-lfs or DVC (free).

## 6. Free hosting
* **Your own PC / any always-on machine with Docker:** free, simplest.
* **AWS EC2 t3.micro (1 GB):** fits (API ≈ 230 MB; run the monitor as a cron one-shot, not a resident loop). It is only free on legacy accounts (before 15 Jul 2025, 12 months) or within the credits of the newer Free plan (up to 6 months); afterwards it is paid. Add a $1 budget alarm, open port 8000 to your IP only, add 1 GB swap.
* Always-free AWS pieces (Lambda 1M requests/month, DynamoDB 25 GB) don't fit this image without rework (container size, ECR storage not verified as free).

## 7. Known limits (from the model card)
Only 10 motors; label is largely motor identity. On a **new** motor expect many false alarms (never-failing motors: specificity 0.39 mean at the row level). Treat alerts as a ranking until a motor has a baseline period; review per-motor alert rates before acting.
The Dockerfile and compose file were not build-tested here (no Docker daemon); the Python service, tests, monitor, export and MLflow logging were run in a venv with the pinned versions.
