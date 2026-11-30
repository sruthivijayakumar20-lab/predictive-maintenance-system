# Predictive Maintenance System

A production-style SEEQ application(prototype) predictive-maintenance platform that monitors industrial motors, processes sensor readings, generates failure probabilities, stores predictions and events, and provides a Seeq-style interactive workbench for monitoring the entire fleet.

Link: https://predictive-maintenance-sruthi.duckdns.org/

The system combines a **machine-learning prediction service**, **FastAPI backend**, **SQLite persistence**, **React + Vite + Plotly visualization layer**, **Docker**, and an **Oracle Cloud Always Free deployment** with **Caddy HTTPS** and **DuckDNS**.

---

## 1. What This Project Does

The system is designed to answer a practical predictive-maintenance question:

> **"Based on the current and historical sensor behavior of a motor, how likely is that motor to experience a failure within the next 48 hours?"**

The system receives sensor readings from industrial motors and performs:

1. Sensor-data ingestion
2. Data validation
3. Historical feature generation
4. Rolling-window calculations
5. Machine-learning inference
6. Failure-probability calculation
7. Threshold evaluation
8. Prediction persistence
9. Fleet-level monitoring
10. Alert/event visualization
11. Feedback collection

The application supports multiple motors and can process a simulated streaming feed to demonstrate how the system behaves as new sensor readings arrive.

---

# 2. High-Level Architecture

```text
                         ┌──────────────────────┐
                         │       User           │
                         │   Chrome / Browser   │
                         └──────────┬───────────┘
                                    │
                                    │ HTTPS
                                    ▼
                  ┌─────────────────────────────────┐
                  │            DuckDNS              │
                  │ predictive-maintenance-        │
                  │ sruthi.duckdns.org             │
                  └───────────────┬─────────────────┘
                                  │
                                  ▼
                  ┌─────────────────────────────────┐
                  │             Caddy               │
                  │       Reverse Proxy / TLS       │
                  │             :443                │
                  └───────────────┬─────────────────┘
                                  │
                                  │ reverse_proxy
                                  ▼
        ┌───────────────────────────────────────────────────┐
        │                 FastAPI Service                    │
        │                   Docker                          │
        │                                                    │
        │  ┌──────────────┐    ┌────────────────────────┐  │
        │  │ API Endpoints│───▶│ Prediction Engine      │  │
        │  │              │    │ pm_core.py              │  │
        │  └──────────────┘    └────────────┬───────────┘  │
        │                                   │              │
        │                                   ▼              │
        │                         ┌──────────────────┐     │
        │                         │ ML Model Bundle  │     │
        │                         │ pm_bundle.joblib │     │
        │                         └──────────────────┘     │
        │                                   │              │
        │                                   ▼              │
        │                         ┌──────────────────┐     │
        │                         │ SQLite Database  │     │
        │                         │    pm.db         │     │
        │                         └────────┬─────────┘     │
        │                                  │               │
        └──────────────────────────────────┼───────────────┘
                                           │
                                           ▼
                              ┌─────────────────────────┐
                              │ React + Vite + Plotly   │
                              │ PM Insight Workbench     │
                              └─────────────────────────┘
```

---

# 3. Technology Stack

## Backend

| Technology | Purpose |
|---|---|
| Python 3.12 | Application runtime |
| FastAPI | REST API |
| Uvicorn | ASGI application server |
| Pydantic | Request/data validation |
| Pandas | Data processing |
| NumPy | Numerical computation |
| SciPy | Scientific computation |
| Scikit-learn | ML preprocessing/model ecosystem |
| CatBoost | Predictive model |
| imbalanced-learn | Imbalanced-data processing |
| Joblib | Model serialization |
| SQLite | Persistent application database |

## Frontend

| Technology | Purpose |
|---|---|
| React | UI |
| Vite | Frontend build tooling |
| Plotly | Interactive charts |
| JavaScript | Frontend application logic |

## Infrastructure

| Technology | Purpose |
|---|---|
| Oracle Cloud Infrastructure | Cloud hosting |
| OCI Compute | Application VM |
| Ubuntu 24.04 | Server OS |
| Docker | Application containerization |
| Docker Compose | Container orchestration |
| Caddy | Reverse proxy and HTTPS |
| DuckDNS | DNS |
| GitHub | Source-code/version control |

---

# 4. Repository Structure

```text
predictive-maintenance-system/
│
├── frontend/
│   ├── src/
│   ├── dist/
│   ├── package.json
│   ├── package-lock.json
│   ├── vite.config.js
│   └── index.html
│
├── pm_deploy/
│   │
│   ├── app.py
│   ├── pm_core.py
│   ├── store.py
│   ├── alerts.py
│   ├── viz_api.py
│   ├── monitor.py
│   ├── make_reference.py
│   ├── retrain_export.py
│   ├── simulate_feed.py
│   ├── alert_config.json
│   │
│   ├── Dockerfile
│   ├── docker-compose.yml
│   ├── requirements.txt
│   │
│   ├── models/
│   │   └── pm_bundle.joblib
│   │
│   ├── data/
│   │   └── pm.db
│   │
│   └── frontend_dist/
│
├── predictive_maintenance_pipeline.ipynb
├── pm_bundle.joblib
├── model_card.md
├── requirements.txt
├── README.md
└── .gitignore
```

---

# 5. Core Components

## 5.1 `app.py`

`app.py` is the main FastAPI application.

It exposes endpoints for:

- Health checks
- Stateless prediction
- Sensor-reading ingestion
- Feedback
- Alerts
- Dashboard/API integration

The application receives sensor data, invokes the prediction engine, and persists the resulting predictions.

---

# 6. Prediction Engine

The main prediction logic is implemented in:

```text
pm_core.py
```

The prediction engine is responsible for:

```text
Raw sensor data
      │
      ▼
Data preparation
      │
      ▼
Missing-value handling
      │
      ▼
Feature engineering
      │
      ▼
Rolling features
      │
      ▼
Historical/baseline features
      │
      ▼
ML model
      │
      ▼
Failure probability
      │
      ▼
Prediction state
```

---

# 7. Sensor Features

The system works with sensor attributes including:

```text
ambient_temperature_c
motor_temperature_c
vibration_mm_s
rotational_speed_rpm
motor_current_a
voltage_v
power_factor
load_pct
discharge_pressure_bar
acoustic_level_db
oil_debris_ppm
relative_humidity_pct
runtime_hours
```

Additional metadata includes:

```text
motor_id
timestamp
plant_area
sensor_gateway_id
operating_mode
```

---

# 8. Feature Engineering

The ML model does not rely only on the raw sensor values.

The prediction pipeline creates derived features such as:

```text
real_power_kw
vibration_per_load
current_per_load
acoustic_per_load
```

It also generates historical features using rolling windows.

Examples include:

```text
rolling mean
rolling standard deviation
short-term slope
long-term slope
difference from previous observation
deviation from baseline
```

Rolling windows include short- and longer-term history, such as:

```text
10 observations
60 observations
```

This allows the model to detect not only absolute sensor values, but also **changes and trends in motor behavior**.

---

# 9. Warmup State

Because some features depend on historical observations, a motor cannot immediately produce a fully mature prediction when the first few records arrive.

The system therefore supports:

```text
warmup
```

For example:

```text
First readings
      │
      ▼
Insufficient historical context
      │
      ▼
state = warmup
```

After sufficient history is accumulated:

```text
Historical data available
      │
      ▼
Feature generation
      │
      ▼
Model inference
      │
      ▼
Normal prediction state
```

This behavior is intentional.

---

# 10. ML Model Bundle

The production model is stored as:

```text
pm_deploy/models/pm_bundle.joblib
```

The bundle contains the serialized prediction artifacts required by the application.

The project uses custom preprocessing components such as:

```text
CorrFilter
ChainSel
```

The prediction engine registers the required custom classes before loading the Joblib bundle.

This is necessary because serialized custom Python classes cannot be restored correctly unless their names are available during deserialization.

---

# 11. Model Prediction

For each motor observation, the system produces a failure probability.

Conceptually:

```text
Sensor history
      │
      ▼
Feature engineering
      │
      ▼
ML model
      │
      ▼
Failure probability
      │
      ▼
Threshold evaluation
      │
      ├───────────────┐
      ▼               ▼
   Normal          Alert/Watch
```

The dashboard displays the resulting probability as:

```text
Failure probability (48 h)
```

---

# 12. Backend API

The FastAPI service provides the application interface.

Important API areas include:

```text
/health
/predict
/readings
/feedback
/alerts
```

The visualization layer additionally exposes read-only APIs such as:

```text
/api/meta
/api/motors
/api/motors/{id}/timeseries
/api/fleet/scores
/api/events
/api/feedback
```

These endpoints provide the frontend with monitoring and visualization data without changing the underlying ML scoring logic.

---

# 13. Data Ingestion

Sensor readings are sent to:

```text
POST /readings
```

The flow is:

```text
Sensor / CSV / Streaming Simulator
              │
              ▼
         POST /readings
              │
              ▼
        FastAPI validation
              │
              ▼
       Store raw reading
              │
              ▼
      Prediction processing
              │
              ▼
       Store prediction
```

---

# 14. Simulated Streaming

For demonstration purposes, the project includes:

```text
simulate_feed.py
```

It replays historical CSV data as if it were arriving from a live sensor feed.

Example:

```bash
python simulate_feed.py data/training_data.csv \
    --motors MTR-001 \
    --chunk 120 \
    --url http://localhost:8000
```

For a slower streaming demonstration:

```bash
python simulate_feed.py data/training_data.csv \
    --motors MTR-004 \
    --sleep 2
```

The `--sleep` parameter introduces a delay between batches.

This allows the dashboard's **Auto-update** functionality to be demonstrated.

---

# 15. Database Architecture

The application uses SQLite:

```text
/data/pm.db
```

The database contains application state such as:

```text
readings
predictions
feedback
```

### Readings

Stores incoming motor sensor observations.

```text
motor_id
timestamp
payload
```

### Predictions

Stores model output.

Conceptually:

```text
motor_id
timestamp
probability
hot
state
model_version
scored_at
```

### Feedback

Stores feedback associated with the prediction/maintenance workflow.

---

# 16. Persistent Storage

Docker Compose mounts the host directory:

```text
./data:/data
```

Therefore:

```text
OCI VM
   │
   └── pm_deploy/data/
             │
             ▼
       Docker volume mount
             │
             ▼
       Container /data
             │
             ▼
          pm.db
```

This means the SQLite database is stored outside the container filesystem.

Recreating the application container does not automatically remove the database.

---

# 17. Frontend Architecture

The frontend is a:

```text
React + Vite + Plotly
```

application.

It provides a Seeq-style predictive-maintenance workbench called:

```text
PM Insight
```

The interface includes:

```text
Trend
Scatter
Histogram
Fleet overview
Model & monitoring
```

The workbench provides interactive monitoring of:

- Failure probability
- Vibration
- Motor temperature
- Motor current
- Alerts
- Watch conditions
- Maintenance events
- Failure events
- Fleet scores

---

# 18. Frontend Data Flow

```text
React UI
   │
   ▼
API request
   │
   ▼
FastAPI
   │
   ▼
SQLite / prediction layer
   │
   ▼
JSON response
   │
   ▼
React state
   │
   ▼
Plotly visualization
```

The frontend does not contain the ML model.

The model remains on the backend.

This separation keeps:

```text
UI
```

independent from:

```text
ML inference
```

---

# 19. Frontend Development

From the frontend directory:

```bash
cd frontend
npm install
npm run dev
```

The development server runs at:

```text
http://localhost:5173
```

The Vite development configuration proxies API requests to the FastAPI service running on port:

```text
8000
```

Logic tests can be executed using:

```bash
npm test
```

---

# 20. Production Frontend Build

Build the frontend:

```bash
cd frontend
npm run build
```

The generated production files are then copied to:

```text
pm_deploy/frontend_dist/
```

The production application can then serve the UI through the FastAPI/Caddy deployment.

---

# 21. Docker Architecture

The backend is containerized using Docker.

The main service is:

```text
api
```

Docker Compose configuration:

```text
docker-compose.yml
```

The API container:

```text
Python 3.12
      │
      ├── FastAPI
      ├── Uvicorn
      ├── Pandas
      ├── NumPy
      ├── SciPy
      ├── Scikit-learn
      ├── CatBoost
      ├── Joblib
      └── ML bundle
```

The service listens on:

```text
8000
```

---

# 22. Container Resource Protection

The OCI VM has limited memory, so the API container is configured with a memory limit:

```yaml
mem_limit: 700m
```

The service also uses:

```yaml
restart: unless-stopped
```

This provides basic container-level resilience.

---

# 23. Docker Security

The Dockerfile creates a dedicated application user:

```text
app
```

The application does not run as root inside the container.

The container uses:

```text
USER app
```

The `/data` directory is assigned to this application user so that the API can write the SQLite database.

---

# 24. Cloud Deployment Architecture

The production deployment runs on:

```text
Oracle Cloud Infrastructure
```

Region:

```text
India South (Hyderabad)
ap-hyderabad-1
```

Compute:

```text
VM.Standard.E2.1.Micro
```

Configuration:

```text
1 OCPU
1 GB RAM
Ubuntu 24.04
```

The application runs inside the OCI VM using Docker.

---

# 25. OCI Network Architecture

```text
                    Internet
                       │
                       ▼
              Internet Gateway
                       │
                       ▼
              ┌─────────────────┐
              │       VCN       │
              │   10.0.0.0/16   │
              └────────┬────────┘
                       │
                       ▼
              Public Subnet
                10.0.0.0/24
                       │
                       ▼
                OCI Compute VM
                       │
              ┌────────┴────────┐
              │                 │
             :80               :443
              │                 │
              └────────┬────────┘
                       ▼
                    Caddy
                       │
                       ▼
                 Docker API
                    :8000
```

---

# 26. Network Security

The OCI security rules allow:

```text
TCP 22   SSH
TCP 80   HTTP
TCP 443  HTTPS
```

SSH is used for server administration.

HTTP/HTTPS traffic is handled by Caddy.

The application API itself runs internally on:

```text
localhost:8000
```

Users therefore access the application through the HTTPS reverse proxy rather than directly exposing port 8000.

---

# 27. DNS Architecture

The production URL is:

```text
https://predictive-maintenance-sruthi.duckdns.org/
```

DuckDNS maps the hostname to the OCI VM's public IP.

Architecture:

```text
Browser
   │
   │ predictive-maintenance-sruthi.duckdns.org
   ▼
DuckDNS
   │
   ▼
OCI Public IP
   │
   ▼
Caddy
   │
   ▼
FastAPI
```

This allowed the project to retain the same public hostname even after moving the application from the previous AWS environment to OCI.

---

# 28. HTTPS

Caddy handles HTTPS and TLS termination.

```text
Browser
    │
    │ HTTPS
    ▼
Caddy
    │
    │ HTTP
    ▼
FastAPI :8000
```

Caddy automatically manages the TLS certificate for the configured hostname.

The application is therefore available through:

```text
https://predictive-maintenance-sruthi.duckdns.org/
```

rather than requiring users to access an IP address and port.

---

# 29. Production Request Flow

A complete user request looks like this:

```text
User opens:
https://predictive-maintenance-sruthi.duckdns.org/

                │
                ▼

             DuckDNS

                │
                ▼

        OCI Public IP Address

                │
                ▼

             Caddy :443

                │
                ▼

       Reverse Proxy :8000

                │
                ▼

       FastAPI / Uvicorn

                │
                ▼

       Dashboard API Layer

                │
                ▼

          SQLite / Model

                │
                ▼

             JSON data

                │
                ▼

          React Frontend

                │
                ▼

          Plotly Charts

                │
                ▼

          User Dashboard
```

---

# 30. Live Prediction Flow

For an incoming sensor record:

```text
Sensor Reading
      │
      ▼
POST /readings
      │
      ▼
Pydantic Validation
      │
      ▼
SQLite - readings
      │
      ▼
Historical Motor Data
      │
      ▼
Feature Engineering
      │
      ▼
Rolling Features
      │
      ▼
ML Model
      │
      ▼
Failure Probability
      │
      ▼
Threshold / State
      │
      ▼
SQLite - predictions
      │
      ▼
Fleet API
      │
      ▼
Dashboard
```

---

# 31. Fleet Monitoring

The system supports multiple motors.

Each motor has its own:

```text
sensor history
feature history
predictions
events
```

The fleet dashboard aggregates these results.

Example:

```text
Fleet
│
├── MTR-001
├── MTR-002
├── MTR-003
├── MTR-004
├── MTR-005
├── MTR-006
├── MTR-007
├── MTR-008
├── MTR-009
└── MTR-010
```

The dashboard can switch between individual motors and fleet-level views.

---

# 32. Events and Maintenance Markers

The visualization layer supports event information such as:

```text
Failure
Maintenance
Alert
Watch
Feedback
```

These events can be displayed alongside sensor trends so that an engineer can correlate:

```text
Sensor behavior
        +
Failure probability
        +
Maintenance history
        +
Failure events
```

This makes the application useful not only for model output, but also for operational analysis.

---

# 33. Model Monitoring

The workbench includes a:

```text
Model & monitoring
```

section.

The purpose is to expose model-related information alongside operational predictions.

The dashboard can be used to investigate:

```text
Prediction probability
Model version
Prediction state
Sensor behavior
Events
Feedback
```

---

# 34. Auto-Update / Streaming Demonstration

The dashboard supports an:

```text
Auto-update
```

mode.

The streaming demonstration works as:

```text
training_data.csv
       │
       ▼
simulate_feed.py
       │
       │ periodic batches
       ▼
POST /readings
       │
       ▼
FastAPI
       │
       ▼
Prediction
       │
       ▼
SQLite
       │
       ▼
Dashboard API
       │
       ▼
React
       │
       ▼
Plotly
       │
       ▼
Updated chart
```

This allows the project to demonstrate behavior similar to a continuously receiving sensor system without requiring a physical IoT device.

---

# 35. Local Development

## Backend

```bash
cd pm_deploy

pip install -r requirements.txt

uvicorn app:app --host 0.0.0.0 --port 8000
```

The backend becomes available at:

```text
http://localhost:8000
```

---

## Frontend

```bash
cd frontend

npm install

npm run dev
```

Frontend:

```text
http://localhost:5173
```

---

# 36. Docker Development

From the project root:

```bash
cd pm_deploy

docker compose up -d --build
```

Check running containers:

```bash
docker compose ps
```

Check logs:

```bash
docker compose logs -f api
```

Restart the API:

```bash
docker compose restart api
```

---

# 37. Health Check

The backend provides:

```text
/health
```

Example:

```bash
curl http://localhost:8000/health
```

The Docker container also contains a health check that periodically calls the health endpoint.

---

# 38. Loading Sensor Data

The simulator can be used to populate the database:

```bash
python simulate_feed.py data/training_data.csv \
    --chunk 120 \
    --url http://localhost:8000
```

For a specific motor:

```bash
python simulate_feed.py data/training_data.csv \
    --motors MTR-001 \
    --chunk 120 \
    --url http://localhost:8000
```

For a slower streaming demonstration:

```bash
python simulate_feed.py data/training_data.csv \
    --motors MTR-004 \
    --sleep 2 \
    --url http://localhost:8000
```

---

# 39. Database Verification

The SQLite database can be inspected from the container.

Example:

```bash
docker exec pm_deploy-api-1 python -c "
import sqlite3

c = sqlite3.connect('/data/pm.db')

print('readings:',
      c.execute('SELECT COUNT(*) FROM readings').fetchone()[0])

print('predictions:',
      c.execute('SELECT COUNT(*) FROM predictions').fetchone()[0])

print('feedback:',
      c.execute('SELECT COUNT(*) FROM feedback').fetchone()[0])
"
```

This is useful for verifying that the ingestion and prediction pipeline is actually persisting data.

---

# 40. Production Deployment

The production deployment consists of:

```text
GitHub
   │
   ▼
OCI VM
   │
   ▼
Docker
   │
   ▼
FastAPI
   │
   ▼
Caddy
   │
   ▼
DuckDNS
   │
   ▼
HTTPS
   │
   ▼
Users
```

The application can be rebuilt with:

```bash
cd ~/predictive-maintenance-system/pm_deploy

sudo docker compose up -d --build
```

---

# 41. Deployment Configuration

The Docker Compose API service uses:

```yaml
api:
  build: .
  ports:
    - "8000:8000"
  environment:
    PM_API_KEY: ${PM_API_KEY:-}
    MODEL_VERSION: ${MODEL_VERSION:-v1}
  volumes:
    - "./data:/data"
  restart: unless-stopped
  mem_limit: 700m
```

This provides:

- Containerized deployment
- Environment-based API configuration
- Persistent database storage
- Automatic restart
- Memory protection

---

# 42. GitHub Version Control

The source code is maintained in:

```text
https://github.com/sruthivijayakumar20-lab/predictive-maintenance-system
```

The production model bundle is version-controlled with the application.

The current deployment update includes:

```text
pm_deploy/models/pm_bundle.joblib
```

The model bundle was updated from the original Git LFS pointer to the actual production model artifact.

The deployment commit is:

```text
f5dcfa1
Update predictive maintenance model bundle
```

---

# 43. Deployment Workflow

The current workflow is:

```text
Developer
    │
    ▼
Local development
    │
    ▼
Git commit
    │
    ▼
GitHub
    │
    ▼
OCI VM
    │
    ▼
Docker build
    │
    ▼
Docker Compose
    │
    ▼
FastAPI
    │
    ▼
Caddy
    │
    ▼
Production URL
```

---

# 44. Security Considerations

The project follows several basic production practices:

### HTTPS

External traffic is served through:

```text
HTTPS / TLS
```

### Reverse proxy

The FastAPI application is not directly exposed to the public Internet on port 8000.

### Non-root container

The API runs as:

```text
app
```

rather than root.

### Environment variables

Sensitive configuration such as:

```text
PM_API_KEY
```

is provided through environment variables rather than hardcoded into the application.

### Source control

Secrets and runtime files should remain excluded through:

```text
.gitignore
```

Never commit:

```text
API keys
passwords
private SSH keys
cloud credentials
production secrets
```

---

# 45. Current Production Architecture

The final deployed architecture is:

```text
                         INTERNET
                            │
                            ▼
                  predictive-maintenance-
                    sruthi.duckdns.org
                            │
                            ▼
                         DuckDNS
                            │
                            ▼
                OCI Public IP Address
                            │
                            ▼
                    ┌───────────────┐
                    │     Caddy     │
                    │ HTTPS / TLS   │
                    │ Reverse Proxy │
                    └───────┬───────┘
                            │
                            ▼
                    ┌───────────────┐
                    │    Docker     │
                    │               │
                    │ FastAPI       │
                    │ Uvicorn       │
                    │ ML Inference  │
                    │ API           │
                    └───────┬───────┘
                            │
              ┌─────────────┼─────────────┐
              │             │             │
              ▼             ▼             ▼
         pm_core.py      store.py      alerts.py
              │             │
              ▼             ▼
       pm_bundle.joblib   SQLite
                            │
                       ┌────┴────┐
                       │         │
                  readings  predictions
                       │         │
                       └────┬────┘
                            │
                            ▼
                      Visualization API
                            │
                            ▼
                   React + Plotly UI
                            │
                            ▼
                       PM Insight
```

---

# 46. End-to-End Data Flow

The complete business flow is:

```text
Industrial Motor
      │
      │ Sensor measurements
      ▼
Sensor Data
      │
      ▼
FastAPI /readings
      │
      ▼
Validation
      │
      ▼
Historical Context
      │
      ▼
Feature Engineering
      │
      ▼
Rolling Statistics
      │
      ▼
ML Model
      │
      ▼
48-Hour Failure Probability
      │
      ▼
Threshold / State
      │
      ▼
Prediction Database
      │
      ▼
Fleet API
      │
      ▼
PM Insight Dashboard
      │
      ▼
Maintenance Engineer
      │
      ▼
Maintenance / Feedback
```

---

# 47. Why This Architecture

The architecture separates responsibilities:

```text
Frontend
    ↓
Visualization only

FastAPI
    ↓
API and orchestration

pm_core.py
    ↓
Prediction logic

ML bundle
    ↓
Model artifact

SQLite
    ↓
Application persistence

Docker
    ↓
Packaging and isolation

Caddy
    ↓
HTTPS and reverse proxy

OCI
    ↓
Cloud infrastructure

DuckDNS
    ↓
Stable public hostname
```

This makes the system easier to maintain and allows individual components to be replaced independently.

---

# 48. Production Characteristics

The current deployment provides:

- Cloud-hosted application
- Public HTTPS URL
- DNS-based access
- Dockerized backend
- FastAPI REST API
- ML inference service
- Persistent SQLite database
- Multi-motor fleet monitoring
- Interactive React/Plotly dashboard
- Streaming simulation
- Historical feature engineering
- Failure-probability prediction
- Alert/event visualization
- Feedback support
- Health checks
- Container restart policy
- Non-root container execution
- GitHub version control

---

# 49. Future Production Scaling

The current architecture is intentionally lightweight and suitable for a POC/small deployment.

For larger production workloads, the architecture could evolve to:

```text
Sensors / IoT
      │
      ▼
Kafka / IoT ingestion
      │
      ▼
Streaming processing
      │
      ▼
Feature Store
      │
      ▼
Model Serving
      │
      ▼
Prediction Service
      │
      ├───────────────┐
      ▼               ▼
Operational DB    Data Lake
      │
      ▼
Analytics / BI
      │
      ▼
Monitoring Dashboard
```

SQLite can eventually be replaced by a managed relational database or distributed storage, depending on scale and availability requirements.

The current ML model can also be moved into a dedicated model-serving architecture when prediction volume requires independent scaling.

---

# 50. Quick Start

For a developer who wants to understand the project quickly:

```bash
# Clone
git clone https://github.com/sruthivijayakumar20-lab/predictive-maintenance-system.git

cd predictive-maintenance-system

# Backend
cd pm_deploy

# Install dependencies
pip install -r requirements.txt

# Run API
uvicorn app:app --host 0.0.0.0 --port 8000

# In another terminal
cd ../frontend

# Install frontend dependencies
npm install

# Start frontend
npm run dev
```

For Docker:

```bash
cd pm_deploy

docker compose up -d --build
```

Then access the application through the configured frontend/API URL.

---

# 51. Production URL

The deployed application is available at:

**https://predictive-maintenance-sruthi.duckdns.org/**

---

# 52. Project Summary

This project provides an end-to-end predictive-maintenance solution:

```text
                 PREDICTIVE MAINTENANCE PLATFORM

                         SENSOR DATA
                              │
                              ▼
                       DATA INGESTION
                              │
                              ▼
                    HISTORICAL PROCESSING
                              │
                              ▼
                     FEATURE ENGINEERING
                              │
                              ▼
                        ML INFERENCE
                              │
                              ▼
                   48-HOUR FAILURE SCORE
                              │
                              ▼
                       EVENT / ALERT
                              │
                              ▼
                       DATA PERSISTENCE
                              │
                              ▼
                     FLEET MONITORING
                              │
                              ▼
                     PM INSIGHT WORKBENCH
                              │
                              ▼
                     MAINTENANCE DECISION
```

The result is a complete application rather than only an ML notebook: the model is integrated into an API, the API is containerized, predictions are persisted, multiple motors can be monitored, sensor streams can be simulated, and the application is exposed through a stable HTTPS endpoint running on Oracle Cloud.
