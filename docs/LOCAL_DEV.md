# Local Development Without Docker

Docker Compose is retained as deployment/configuration source, but Compose is not verified on this machine. Local development requires Python environments, frontend npm dependencies, and a reachable MongoDB deployment. MongoDB may be local or Atlas; set `MONGO_URI` and `MONGO_DB` before starting services.

## One-Command Launcher

Create `backend/.venv` and install the backend development extra, install the AI engine dependencies in that environment (or configure a compatible Python environment), and run `npm install` under `frontend/`. Then run from the repository root:

```powershell
.
scripts\dev_local.ps1
```
.\scripts\dev_local.ps1
```
- FastAPI backend at `http://127.0.0.1:8000`
- AI engine at `http://127.0.0.1:8001` (`/healthz`)
- Vite frontend at `http://127.0.0.1:5173`
- Celery worker with `--pool=solo` when explicitly requested with `-StartWorker`

In eager mode the worker is normally unnecessary; queued Celery tasks execute in the calling process. Starting a separate worker requires a reachable Redis broker.

Pass an explicit Mongo connection when needed:

```powershell
.\scripts\dev_local.ps1 -MongoUri 'mongodb+srv://...'
```

The launcher does not print credentials from `.env`. Ensure Atlas network access and database credentials are configured before launch.

## Manual Startup

In each terminal, use the same database and internal key values. Set the local-mode flags in every process:

```powershell
$env:LOCAL_DEV = '1'
$env:VECTOR_BACKEND = 'local'
$env:MONGO_URI = 'mongodb://127.0.0.1:27017/nexcareer'
$env:MONGO_DB = 'nexcareer'
$env:AI_INTERNAL_KEY = 'change-me'
```

Backend, from `backend/`:

```powershell
$env:AI_ENGINE_URL = 'http://127.0.0.1:8001'
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

AI engine, from `ai-engine/`:

```powershell
$env:PYTHONPATH = (Get-Location).Path
.\..\backend\.venv\Scripts\python.exe -m uvicorn engine.main:app --host 127.0.0.1 --port 8001 --reload
```

Frontend, from `frontend/`:

```powershell
$env:VITE_API_URL = 'http://127.0.0.1:8000/api/v1'
npm run dev -- --host 127.0.0.1
```

Celery, from `backend/`:

```powershell
.\.venv\Scripts\python.exe -m celery -A app.workers.celery_app worker --pool=solo --loglevel=info
```

## Redis Behavior

With `LOCAL_DEV=1`, the backend does not connect to Redis, the rate limiter uses in-memory storage, Celery uses eager execution, and the AI engine uses the local vector store. Redis-backed scraper queueing and cross-process coordination are therefore unavailable in this mode. For the scheduled scraper worker or multi-process event behavior, use Redis and the normal non-local configuration.

## Direct Verification

Run backend tests and lint from the repository root:

```powershell
$env:PYTHONPATH = 'backend;.'
backend\.venv\Scripts\python.exe -m pytest backend\app\tests scraper\tests -q
backend\.venv\Scripts\python.exe -m ruff check backend\app scraper
backend\.venv\Scripts\python.exe -m mypy backend\app\core backend\app\services
```

Run the frontend checks from `frontend/`:

```powershell
npm test -- --run
npm run lint
npm run build
```

Once MongoDB is reachable, verify process health directly:

```powershell
Invoke-RestMethod http://127.0.0.1:8000/api/v1/health/live
Invoke-RestMethod http://127.0.0.1:8001/healthz
```

The backend readiness endpoint checks MongoDB and reports Redis as skipped in local mode.

The sandbox runner requires Linux seccomp and `resource` limits. It is not executable on native Windows; the runner fails closed there. On a Linux host, run its Python service separately with the checked-in seccomp profile and a tmpfs-mounted `/tmp`. On this Windows-only setup, validate its request contracts and fail-closed behavior through `pytest sandbox-runner/tests`; the live process-level isolation test is Linux-only.

Seed the approved development question bank after taxonomy skills exist:

```powershell
$env:PYTHONPATH = 'backend;.'
backend\.venv\Scripts\python.exe scripts\seed\questions\seed_questions.py
```