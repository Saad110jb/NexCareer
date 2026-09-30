# ── AI Engine Dockerfile ─────────────────────────────────────────────
FROM python:3.11-slim AS base

RUN groupadd -r nexcareer && useradd -r -g nexcareer -d /app -s /sbin/nologin nexcareer

WORKDIR /app
ENV HF_HOME=/opt/huggingface

# Build deps for numpy, xgboost, etc.
RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential \
    && rm -rf /var/lib/apt/lists/*

COPY pyproject.toml ./
RUN pip install --no-cache-dir -e ".[dev]"

# Pre-fetch the configured sentence encoder for offline service startup.
RUN mkdir -p /opt/huggingface && python -c "from sentence_transformers import SentenceTransformer; SentenceTransformer('all-MiniLM-L6-v2')"

COPY . .

RUN chown -R nexcareer:nexcareer /app
RUN chown -R nexcareer:nexcareer /opt/huggingface
USER nexcareer

EXPOSE 8000

HEALTHCHECK --interval=15s --timeout=5s --start-period=30s --retries=3 \
    CMD python -c "import httpx; r = httpx.get('http://localhost:8000/healthz'); exit(0 if r.status_code == 200 else 1)"

CMD ["uvicorn", "engine.main:app", "--host", "0.0.0.0", "--port", "8000", "--workers", "1"]
