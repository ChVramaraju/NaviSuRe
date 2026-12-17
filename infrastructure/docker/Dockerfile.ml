FROM python:3.13-slim

WORKDIR /workspace
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    HF_HUB_OFFLINE=1 \
    ML_PRELOAD_ON_STARTUP=1

COPY apps/ml-worker/pyproject.toml /workspace/apps/ml-worker/pyproject.toml
COPY apps/ml-worker/server.py /workspace/apps/ml-worker/server.py

RUN pip install --no-cache-dir --index-url https://download.pytorch.org/whl/cpu torch==2.6.0 \
    && pip install --no-cache-dir \
        "transformers>=4.46.0" \
        "sentence-transformers>=3.3.0" \
        "scikit-learn>=1.5.0" \
        "numpy>=2.1.0" \
        "fastapi>=0.115.0" \
        "uvicorn[standard]>=0.32.0" \
        "httpx>=0.28.0" \
        "huggingface_hub>=0.28.0"

WORKDIR /workspace/apps/ml-worker
EXPOSE 8002
CMD ["uvicorn", "server:app", "--host", "0.0.0.0", "--port", "8002"]
