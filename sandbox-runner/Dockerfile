# ── Sandbox Runner Dockerfile ────────────────────────────────────────
FROM python:3.11-slim

# Install Node.js for JavaScript execution
RUN apt-get update && apt-get install -y --no-install-recommends \
    nodejs \
    libseccomp2 \
    && rm -rf /var/lib/apt/lists/*

RUN groupadd -r sandbox && useradd -r -g sandbox -d /app -s /sbin/nologin sandbox

WORKDIR /app
COPY runner.py .
COPY seccomp.json /etc/seccomp.json

RUN chown -R sandbox:sandbox /app
USER sandbox

EXPOSE 8080

HEALTHCHECK --interval=10s --timeout=3s --retries=3 \
    CMD python -c "import http.client; c = http.client.HTTPConnection('localhost', 8080); c.request('GET', '/health'); exit(0 if c.getresponse().status == 200 else 1)"

CMD ["python", "runner.py"]
