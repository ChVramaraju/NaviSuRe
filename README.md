<div align="center">

# NaviSuRe — ML Constellation, LangGraph Agents, DocIntel, Voice & n8n Automation

**Branch:** `sanju-ml-agents-automation` · **Lead:** Sanju · **ZENITH 2K26 · Team SyNtRax (BFSI-02)**  
**ML Runtime:** Private Hugging Face ZeroGPU Space (`chvramaraju/navisure-ml-worker`) · **Automation:** ARQ + Redis + 8 n8n Cloud Workflows (`ramaraju.app.n8n.cloud`)

[![HF ZeroGPU](https://img.shields.io/badge/HF_Space-6_Commercial_Models-713B4A?style=for-the-badge)](apps/ml-worker/README.md)
[![LangGraph](https://img.shields.io/badge/LangGraph-1_Supervisor_+_6_Specialists-80617C?style=for-the-badge)](agents/README.md)
[![PolicyLens OCR](https://img.shields.io/badge/DocIntel-PyMuPDF_+_RapidOCR-D8B991?style=for-the-badge)](document-intelligence/README.md)
[![n8n Cloud](https://img.shields.io/badge/n8n_Cloud-8_Verified_Workflows-463A39?style=for-the-badge)](automation/README.md)

</div>

---

## AI / ML & Automation Workstream Responsibility (`sanju-ml-agents-automation`)

This owner branch unifies NaviSuRe's **commercial Hugging Face model constellation & ZeroGPU Space worker**, **LangGraph Supervisor + 6 bounded specialists**, **PyMuPDF + RapidOCR document intelligence (`navisure_docintel`)**, **isolated Voice/PSTN service guard**, **Redis/ARQ transactional outbox + 8 migrated n8n Cloud workflows**, and the **formal engineering deliverables (`docs/final-deliverables/`)**.

### Problem Solved & Core Purpose (`BFSI-02`)

- **Problem Addressed:** Insurance AI assistants frequently fabricate coverage figures, expose policy claims without verbatim citations, risk commercial-licensing violations (`cc-by-nc-sa-4.0`), fail to block prompt injections, or send unconsented notifications at inappropriate hours.
- **What This Workstream Solves:** Keeps deterministic arithmetic and hard suitability gates strictly outside LLMs, enforces commercial Apache-2.0/MIT model governance, grounds PolicyLens verification in PDF/OCR bounding spans + NLI entailment, locks unverified PSTN calling (`HTTP 423`), and enforces IST quiet hours & HMAC webhook signatures on outbox workflows.

---

## Hybrid CPU / ZeroGPU Inference & LangGraph Routing

![LangGraph Agents & PolicyLens Flow](docs/final-deliverables/diagrams/fig4_langgraph_agents_and_policylens_flow.png)

```mermaid
flowchart TB
  MSG["User Turn + Locale (en..gu)\n+ Scope (customer_advisor | policylens)"] --> GUARD["Prompt-Injection & Scope Shield\nDetects jailbreaks / role spoofing -> Blocked Safely"]
  GUARD -->|"IndicBERTv2 6-Class Classifier (CPU Resident)"| SUP["LangGraph Supervisor (agents/supervisor/graph.py)"]

  SUP --> S1["1. financial_discovery\nidentify_missing_information (26 Tri-State Fields)"]
  SUP --> S2["2. life_cover_affordability\ncalculate_protection_gap (Decimal Tool Only)"]
  SUP --> S3["3. insurance_discovery\nfilter_eligibility_and_rank (Hard Rules Pre-ML)"]
  SUP --> S4["4. policy_auditor (PolicyLens Only)\nverify_policy_claim -> pgvector + BART-MNLI + LayoutLM"]
  SUP --> S5["5. customer_advisory\nexplain_customer_guidance (DPDP Rights & Plain Copy)"]
  SUP --> S6["6. appointment_followup\nfind_verified_advisor_slots (Verified Advisors Only)"]

  S1 & S2 & S3 & S4 & S5 & S6 --> OUT["Tool-Grounded Response (gemini-3.5-flash-lite / Deterministic Template)\nZero Unverified Financial Arithmetic"]
```

---

## Six Commercial Hugging Face Models (`ml/registry/model_manifest.json`)

> **Commercial License Governance Verified:** Non-commercial `microsoft/layoutlmv3-base` (`cc-by-nc-sa-4.0`) is **explicitly blocked** across code, registry, and Space health checks and replaced with commercial MIT-licensed `impira/layoutlm-document-qa`.

| # | Model & Fine-Tuned Variant | License | Hosting Tier (`chvramaraju/navisure-ml-worker`) | Observed Benchmark (`ml/evaluation/reports/`) |
|---|---|---|---|---|
| `1` | `sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2` (`minilm-insurance-ft`) | Apache-2.0 | **CPU Resident** (`0s` GPU quota) | Test binary acc **`0.8333`** vs `0.6667` base (`+0.1666`), cosine margin `0.2293`; OOD **`0.8333`** |
| `2` | `ai4bharat/IndicBERTv2-MLM-only` (`indicbert-intent-ft`) | MIT | **CPU Resident** (`0s` GPU quota) | Val macro-F1 **`1.0`**, held-out test acc **`0.9167`** (`0.9111` macro-F1 vs `0.0476` base); OOD **`1.0`** |
| `3` | `BAAI/bge-reranker-base` | MIT | **ZeroGPU** (`5s/call`) | Pairwise OOD ranking **`1.0`** (`-3.488` positive vs `-10.057` negative score) |
| `4` | `facebook/bart-large-mnli` | MIT | **ZeroGPU** (`8s/call`) | Entailment `0.9767` (supported) vs `0.0004` (contradicted); OOD verdict **`0.6667`** |
| `5` | `google/flan-t5-base` | Apache-2.0 | **ZeroGPU** (`10s/call`) | Plain-language clause summary generation (`~1.7s` CPU benchmark) |
| `6` | `impira/layoutlm-document-qa` | MIT | **ZeroGPU** (`10s/call`) | Exact substring OOD accuracy **`1.0`**, extracted `30 days` (`0.9915` confidence) |

---

## Transactional Outbox & Migrated n8n Cloud Workflows (`automation/`)

<div align="center">
<img src="automation/n8n/migration-archive/evidence/02_n8n_cloud_overview_all_8.png" alt="All 8 Migrated NaviSuRe n8n Cloud Workflows" width="88%" />
<br/><sub><i>8/8 Docker workflows adapted, imported into <b>ramaraju.app.n8n.cloud</b> across 3 folders, and archived in <code>automation/n8n/migration-archive/</code> with full mapping & validation reports.</i></sub>
</div>

```mermaid
sequenceDiagram
  autonumber
  participant DB as PostgreSQL 18 (Outbox Table)
  participant ARQ as Redis + ARQ Outbox Worker
  participant GUARD as Quiet Hours & Weekly Cap Guard
  participant N8N as n8n Cloud Webhook

  ARQ->>DB: Poll pending notification_outbox_events (30s cron)
  ARQ->>GUARD: Check 21:00–08:00 IST quiet hours & weekly frequency cap
  alt Deferred for Quiet Hours or Weekly Cap
    GUARD-->>DB: Re-schedule after 08:00 IST cleanly
  else Eligible for Dispatch
    ARQ->>N8N: POST signed payload (X-NaviSuRe-Signature HMAC-SHA256)
    N8N-->>ARQ: HTTP 200 (Idempotent ack)
    ARQ->>DB: Mark dispatched + append audit telemetry
  end
```

---

## Directory Highlights & Formal Documentation Archive

- [`apps/ml-worker/`](apps/ml-worker/README.md) — Private Gradio 5 + ZeroGPU Space worker (`hf_space/app.py`, `300s/day` thread-safe `SpaceQuotaLedger`, SHA-256 `artifacts_manifest.json` verification, `upload_to_space.py`), local uvicorn server (`server.py`, `worker.py`).
- [`agents/`](agents/README.md) — `agents/supervisor/graph.py` & `agents/specialists.py` (`6/6` specialist routing accuracy, `injection_blocked: true` in `specialists_eval_report.json`).
- [`document-intelligence/`](document-intelligence/README.md) — `navisure_docintel` (`parser.py`) supporting digital PDF text extraction (`pymupdf` / `pypdf`), scanned PDF OCR (`rapidocr-onnxruntime`), `.docx` & `.txt`, deterministic section/page chunking, and claim evidence matching.
- [`apps/voice-service/`](apps/voice-service/README.md) — Isolated PSTN/telephony adapter deterministically returning `HTTP 423 Locked` until regulatory/provider checks pass (`TELEPHONY_PROVIDER_ENABLED=false`).
- [`automation/n8n/migration-archive/`](automation/n8n/migration-archive/VALIDATION_REPORT.md) — 8 source Docker exports, 8 cloud-adapted JSONs, 4 Markdown governance docs, and 8 UI verification screenshots (`evidence/*.png`).
- [`docs/final-deliverables/`](docs/final-deliverables/README.md) — Complete 5-document formal specification & engineering package (`01..05.{docx,pdf}`) + 6 high-resolution architecture & DFD figures (`diagrams/fig1..6*.png`).

---

## Environment, Data Locations, Running & Verification

### 1. Environment Variables & Data / Artifact Locations

| Variable Group | Key Variables | Purpose |
|---|---|---|
| **ML & HF ZeroGPU** | `HF_TOKEN`, `INDICBERT_HF_TOKEN`, `INDICBERT_FT_REPO_ID`, `ML_WORKER_URL`, `ML_WORKER_MODE`, `ML_ZEROGPU_DAILY_QUOTA_SECONDS`, `ML_DEVICE`, `ML_MAX_RESIDENT_MODELS`, `ML_PRELOAD_ON_STARTUP` | Controls HF Gradio ZeroGPU Space (`chvramaraju/navisure-ml-worker`), `300s/day` quota cap, and local CPU LRU cache |
| **Agents & Voice Guard** | `GEMINI_API_KEY`, `GEMINI_MODEL`, `TELEPHONY_PROVIDER_ENABLED=false` | Supervisor synthesis (`gemini-3.5-flash-lite`) and PSTN telephony safety lock (`HTTP 423`) |
| **Outbox & n8n Cloud** | `REDIS_URL`, `DATABASE_DIRECT_URL`, `N8N_CLOUD_URL`, `N8N_WEBHOOK_BASE_URL`, `N8N_WEBHOOK_SECRET` | Redis/ARQ outbox polling, `21:00–08:00 IST` quiet hours, and `X-NaviSuRe-Signature` HMAC webhooks |

- **Data, Corpora & Artifact Locations:**
  - Synthetic Training & Evaluation Corpus: `ml/datasets/synthetic_domain_corpus.py`.
  - Model Registry & Benchmark Reports: `ml/registry/model_manifest.json`, `ml/evaluation/reports/*.json`, `apps/ml-worker/hf_space/artifacts_manifest.json`.
  - Local Checkpoints Cache (gitignored): `models/cache/` (`*.safetensors` excluded from Git).
  - Workflow Definitions & Cloud Migration Evidence: `automation/n8n/workflows/*.json` and `automation/n8n/migration-archive/`.

### 2. Running Locally & Verification Commands

```bash
# Lint all ML, Agents, DocIntel, Voice & Outbox code with Ruff
./apps/api/.venv/Scripts/ruff.exe check --config pyproject.toml agents automation document-intelligence ml apps/ml-worker apps/voice-service

# Validate registry, eval report, HF artifacts & n8n workflow JSONs (matches CI check)
python -c "import json, pathlib; [json.loads(p.read_text(encoding='utf-8')) for pat in ('ml/registry/*.json','ml/evaluation/reports/*.json','automation/n8n/workflows/*.json','apps/ml-worker/hf_space/artifacts_manifest.json') for p in sorted(pathlib.Path('.').glob(pat))]"

# Run LangGraph Specialist Benchmark (6/6 routing accuracy + injection blocking)
./apps/api/.venv/Scripts/python.exe ml/evaluation/benchmark_specialists.py

# Run OOD & 6-Model ML Benchmarks / Fine-Tuning (requires ML dependencies from apps/ml-worker/pyproject.toml)
python ml/evaluation/benchmark_generalization.py
python ml/evaluation/benchmark_all_six_models.py
python ml/training/finetune_indicbert_intent.py
python ml/training/finetune_minilm_semantic.py

# Run Local ML Worker (:58002), Locked Voice Guard (:58001), or ARQ Outbox Worker
cd apps/ml-worker && uvicorn server:app --host 127.0.0.1 --port 58002
cd apps/voice-service && ../../apps/api/.venv/Scripts/uvicorn.exe app:app --host 127.0.0.1 --port 58001
./apps/api/.venv/Scripts/arq.exe automation.workers.outbox_processor.WorkerSettings
```

---

## AI Usage & Transparency (Models, APIs, Agents & Coding Assistants)

- **Models & APIs:** Combines the `6` commercial Hugging Face models above (`chvramaraju/navisure-ml-worker` Space via Gradio 5 + ZeroGPU) with **Google Gemini API** (`gemini-3.5-flash-lite`) for Supervisor synthesis, **LangGraph** (`1` Supervisor + `6` bounded specialists in `agents/`), **PyMuPDF + RapidOCR** (`document-intelligence/`), and the isolated PSTN telephony safety service (`apps/voice-service`, while browser 9-locale Sarvam/Gemini voice runs in `apps/api`).
- **AI Coding Assistants:** AI coding assistants (including Antigravity / Gemini coding assistants) assisted with scaffolding, refactoring, benchmark script creation, and formal deliverable structuring during ZENITH 2K26, with all license checks, model evaluations, and guardrails verified by Team SyNtRax.

---

## Originality Declaration, Pre-Built Code & Licences

- **Originality Declaration:** All agent graphs/specialists (`agents/`), document intelligence parsers (`document-intelligence/`), fine-tuning/benchmarking pipelines (`ml/`), Gradio ZeroGPU Space wrapper (`apps/ml-worker/`), voice safety gateway (`apps/voice-service/`), and ARQ/n8n workflow definitions (`automation/`) were originally authored by **Team SyNtRax** for **ZENITH 2K26 (BFSI-02)**. No code from prior projects, past hackathons, or other teams was reused.
- **Open-Source Frameworks, Libraries & Model Licences:**

| Component | Libraries / Checkpoints | Licence |
|---|---|---|
| **ML Inference & Training** | `torch`, `scikit-learn`, `numpy` (`BSD-3-Clause`); `transformers`, `sentence-transformers`, `datasets`, `accelerate`, `safetensors`, `gradio` (`Apache-2.0`) | `Apache-2.0` / `BSD-3-Clause` |
| **6 Mandatory HF Models** | `MiniLM-L12` (`Apache-2.0`), `flan-t5-base` (`Apache-2.0`), `IndicBERTv2-MLM-only` (`MIT`), `bge-reranker-base` (`MIT`), `bart-large-mnli` (`MIT`), `impira/layoutlm-document-qa` (`MIT`) | `Apache-2.0` / `MIT` (`microsoft/layoutlmv3-base` `cc-by-nc-sa-4.0` blocked) |
| **Agents & Services** | `langgraph`, `langchain-core`, `fastapi`, `pydantic`, `arq`, `redis`, `python-docx` (`MIT`); `httpx`, `uvicorn` (`BSD-3-Clause`) | `MIT` / `BSD-3-Clause` |
| **DocIntel OCR & Automation** | `rapidocr-onnxruntime` (`Apache-2.0`), `pypdf` (`BSD-3-Clause`), `pymupdf` (dual `AGPL-3.0` / Commercial), `n8n` workflows (`automation/n8n/`) | `Apache-2.0` / `BSD` / `AGPL-3.0` (`pymupdf`) / n8n Sustainable Use License |

> *Repository Licence Note:* No standalone root `LICENSE` file is bundled yet; all upstream libraries and model weights retain their declared licences.

---

## Limitations & Known Issues

1. **Synthetic Training & Evaluation Scale:** `ml/datasets/synthetic_domain_corpus.py` uses small curated synthetic corpora (`72` train / `12` val / `12` test for IndicBERTv2; `30` train / `6` val / `6` test for MiniLM-L12), and `ml/registry/model_manifest.json` explicitly sets `cloud_production_deployed: false` until real labelled production data passes validation.
2. **NLI & CPU Latency Bounds:** `facebook/bart-large-mnli` achieved `0.6667` verdict accuracy on `3` OOD cases (`generalization_and_agent_eval_report.json`); CPU fallback benchmarks showed `~23.7s` latency on `bge-reranker-base` (`pretrained_and_governance_report.json`). PolicyLens fails closed to `Unknown / Requires Human Review` on insufficient or illegible PDF evidence.
3. **ZeroGPU Daily Quota & Cold Starts:** Hosted HF ZeroGPU Space enforces a shared `300 GPU-sec/day` quota (`SpaceQuotaLedger`) with cold starts up to `~65s`.
4. **Gated Voice & External Automation Dependencies:** `apps/voice-service` deterministically returns `HTTP 423 Locked` (`TELEPHONY_PROVIDER_ENABLED=false`), and the ARQ/n8n Cloud pipeline requires live `REDIS_URL`, `DATABASE_DIRECT_URL`, and `N8N_WEBHOOK_SECRET` credentials.
