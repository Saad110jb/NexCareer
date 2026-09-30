# ─────────────────────────────────────────────────────────────────────
# NexCareer — Makefile
# ─────────────────────────────────────────────────────────────────────

.PHONY: up down build seed test lint train clean logs

# Start all services
up:
	docker compose up -d --build

# Stop all services
down:
	docker compose down

# Build images only
build:
	docker compose build

# Seed database with demo data
seed:
	docker compose exec backend python -m scripts.seed_db
	docker compose exec backend python -m scripts.create_super_admin

# Run all tests
test: test-backend test-ai test-frontend

test-backend:
	docker compose exec backend python -m pytest app/tests/ -v --tb=short

test-ai:
	docker compose exec ai-engine python -m pytest engine/tests/ -v --tb=short

test-frontend:
	cd frontend && npm test

# Lint all code
lint: lint-backend lint-ai lint-frontend

lint-backend:
	cd backend && python -m ruff check app/

lint-ai:
	cd ai-engine && python -m ruff check engine/

lint-frontend:
	cd frontend && npm run lint

# Train initial models
train:
	docker compose exec ai-engine python -m scripts.train_initial_models

# View logs
logs:
	docker compose logs -f

# Clean volumes
clean:
	docker compose down -v
	docker system prune -f
