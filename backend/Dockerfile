# ── Backend Dockerfile (multi-stage) ─────────────────────────────────
FROM python:3.11-slim AS base

# Non-root user
RUN groupadd -r nexcareer && useradd -r -g nexcareer -d /app -s /sbin/nologin nexcareer

WORKDIR /app

# System deps for pdfplumber, tesseract, argon2
RUN apt-get update && apt-get install -y --no-install-recommends \
    tesseract-ocr \
    libffi-dev \
    build-essential \
    && rm -rf /var/lib/apt/lists/*

COPY pyproject.toml ./
RUN pip install --no-cache-dir -e ".[dev]"

COPY . .

RUN chown -R nexcareer:nexcareer /app
USER nexcareer

EXPOSE 8000

HEALTHCHECK --interval=15s --timeout=5s --start-period=10s --retries=3 \
    CMD python -c "import httpx; r = httpx.get('http://localhost:8000/api/v1/health/live'); exit(0 if r.status_code == 200 else 1)"

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--workers", "1"]
