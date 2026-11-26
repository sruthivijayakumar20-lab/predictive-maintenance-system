FROM python:3.12-slim
ENV PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1 PM_BUNDLE=models/pm_bundle.joblib PM_DB=/data/pm.db MONITOR_REPORT=/data/monitor_report.json
RUN apt-get update && apt-get install -y --no-install-recommends libgomp1 && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY requirements.txt .
RUN pip install -r requirements.txt
COPY pm_core.py alerts.py store.py app.py viz_api.py monitor.py make_reference.py retrain_export.py simulate_feed.py alert_config.json ./
COPY models/ models/
RUN useradd -m app && mkdir -p /data && chown app /data
USER app
EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s CMD python -c "import urllib.request;urllib.request.urlopen('http://localhost:8000/health')" || exit 1
CMD ["uvicorn", "app:app", "--host", "0.0.0.0", "--port", "8000"]
COPY frontend_dist/ frontend_dist/
