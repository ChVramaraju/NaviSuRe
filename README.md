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

## Verification & Local Commands

```bash
# Lint all ML, Agents, DocIntel, Voice & Outbox code with Ruff
./apps/api/.venv/Scripts/ruff.exe check --config pyproject.toml agents automation document-intelligence ml apps/ml-worker apps/voice-service

# Run ML Specialist & OOD Benchmarks (using configured checkpoints/HF Space)
./apps/api/.venv/Scripts/python.exe ml/evaluation/benchmark_specialists.py
```
