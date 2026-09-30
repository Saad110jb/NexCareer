# NexCareer Runbook

## Quick Start
```bash
cp .env.example .env
# Edit .env with your values
docker compose up -d
# or: make up
```

## Health Checks
- Backend: http://localhost:8000/api/v1/health/live
- AI Engine: http://localhost:8000/healthz (internal)
- Frontend: http://localhost:8080

## Monitoring
- Prometheus: http://localhost:9090
- Grafana: http://localhost:3001 (admin/admin)
- MailHog: http://localhost:8025

## Common Operations
- `make seed` — Seed demo data
- `make test` — Run all tests
- `make train` — Train ML models
- `make logs` — Follow all service logs
- `make clean` — Remove all volumes and rebuild

*Operational procedures expanded in Phase 12.*
