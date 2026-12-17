# NaviSuRe ML Inference Worker (`apps/ml-worker`)

Gradio 5 + Hugging Face ZeroGPU Space worker (`hf_space/app.py`, hosted at `chvramaraju/navisure-ml-worker`) and local development adapter (`server.py`, `worker.py`).

## Compute Split (`Free ZeroGPU 300 GPU-sec/day Tier`)
- **CPU Resident (`0s` quota):** `sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2` (`minilm-insurance-ft`) and `ai4bharat/IndicBERTv2-MLM-only` (`indicbert-intent-ft`)
- **ZeroGPU Accelerated (`@spaces.GPU`):** `BAAI/bge-reranker-base` (`5s`), `facebook/bart-large-mnli` (`8s`), `google/flan-t5-base` (`10s`), `impira/layoutlm-document-qa` (`10s`, MIT license)
- **License Governance Guard:** Strictly blocks non-commercial `microsoft/layoutlmv3-base` (`cc-by-nc-sa-4.0`) and tracks daily ZeroGPU consumption via thread-safe `SpaceQuotaLedger` + SHA-256 verification against `hf_space/artifacts_manifest.json`.
