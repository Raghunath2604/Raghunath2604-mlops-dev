# Multi-stage hardened runtime image (non-root, read-only rootfs compatible, minimal OS packages)
FROM python:3.11-slim AS builder

WORKDIR /build
RUN apt-get update && apt-get install -y --no-install-recommends libpq-dev gcc && rm -rf /var/lib/apt/lists/*
RUN python -m venv /opt/venv
ENV PATH="/opt/venv/bin:$PATH"
COPY frontend/requirements.txt ./requirements.txt
RUN pip install --no-cache-dir -r requirements.txt

FROM python:3.11-slim AS runtime

RUN apt-get update && apt-get install -y --no-install-recommends libpq5 && rm -rf /var/lib/apt/lists/* \
    && groupadd -g 65534 appuser || true \
    && useradd -u 65534 -g 65534 -M -s /usr/sbin/nologin appuser || true

WORKDIR /app
COPY --from=builder /opt/venv /opt/venv
COPY --chown=65534:65534 frontend /app/frontend

WORKDIR /app/frontend/api
ENV PATH="/opt/venv/bin:$PATH" \
    PYTHONPATH=/app/frontend \
    FLASK_APP=index.py \
    PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    TMPDIR=/tmp

USER 65534:65534
EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
    CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/v1/health', timeout=4)" || exit 1

CMD ["gunicorn", "-k", "gevent", "-w", "4", "--graceful-timeout", "30", "--timeout", "60", "--keep-alive", "5", "-b", "0.0.0.0:8000", "index:app"]
