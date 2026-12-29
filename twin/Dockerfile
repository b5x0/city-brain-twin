FROM python:3.12.16-slim-bookworm

ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
WORKDIR /app

# Unprivileged runtime user. The code stays root-owned; only the data volumes are writable.
RUN useradd --uid 10001 --system --no-create-home --home-dir /tmp app \
    && mkdir -p /app/data /app/keys /app/timeline_logs \
    && chown app /app/data /app/keys /app/timeline_logs

# Every dependency ships a wheel, so no compiler or apt packages are needed.
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY src/ ./src/
COPY dashboard.py ./
COPY mocks/ ./mocks/
COPY console/ ./console/
COPY .streamlit/ ./.streamlit/

ENV PYTHONPATH=/app/src \
    HOME=/tmp \
    KAFKA_BOOTSTRAP_SERVERS="kafka:9092" \
    KAFKA_TOPIC="twin.sensors" \
    MCP_HOST="0.0.0.0" \
    MCP_PORT="8000" \
    WAIT_FOR_KAFKA="true" \
    SIM_SEED="42"

USER 10001
EXPOSE 8000 8501

# Twin Layer unified runtime (10 Hz simulation stream + MCP server)
CMD ["python", "-m", "twin.main"]
