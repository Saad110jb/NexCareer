# ── Scraper Worker Dockerfile ────────────────────────────────────────
FROM python:3.11-slim

RUN groupadd -r scraper && useradd -r -g scraper -d /app -s /sbin/nologin scraper

WORKDIR /app

# Chromium for Selenium
RUN apt-get update && apt-get install -y --no-install-recommends \
    chromium \
    chromium-driver \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt

COPY . ./scraper
RUN chown -R scraper:scraper /app
USER scraper

CMD ["python", "-m", "scraper.pipeline.runner"]
