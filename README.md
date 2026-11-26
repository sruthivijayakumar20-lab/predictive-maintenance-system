# PM Insight – Seeq-style workbench for the predictive-maintenance service

React + Vite + Plotly frontend on top of your existing FastAPI service (`pm_deploy`). Model, scoring and alert logic are untouched.

## 1. Backend pieces (into `pm_deploy/`)
1. Copy `backend/viz_api.py` and `backend/seed_all.py` into `pm_deploy/`.
2. Append `backend/app_patch.py` to the END of `pm_deploy/app.py` (CORS + new router + optional UI mount).
3. Copy `motor_failure_records.csv` and `motor_maintenance_records.csv` into `pm_deploy/data/` (failure / maintenance markers).
4. Fill the DB with every motor (shipped `pm.db` only has MTR-004): `python seed_all.py data/training_data.csv --reset`
5. `uvicorn app:app --port 8000`

New read-only endpoints: `/api/meta, /api/motors, /api/motors/{id}/timeseries, /api/fleet/scores, /api/events, /api/feedback`.

## 2. Frontend
```bash
cd frontend
npm install
npm run dev     # http://localhost:5173 (proxies the API on :8000)
npm test        # logic tests
```
`PM_API_KEY` set on the API? Put `VITE_API_KEY=...` in `frontend/.env`. Other API host: `VITE_API_URL=http://host:8000`.

## 3. One deployment (optional)
`npm run build`, copy `frontend/dist` to `pm_deploy/frontend_dist` -> UI at `http://localhost:8000/`.

## Streaming demo
Switch on **Auto-update** (top right), then `python simulate_feed.py data/training_data.csv --motors MTR-004 --sleep 2`.
