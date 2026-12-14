"""NaviSuRe Local ML Inference Service serving the 5 commercially cleared Hugging Face models.

Enforces license compliance strictly: `microsoft/layoutlmv3-base` (`cc-by-nc-sa-4.0`)
remains blocked from commercial serving (`HTTP 403`) and `navisure_docintel` handles
commercial PDF/DOCX extraction.
"""

from __future__ import annotations

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
import os
from functools import lru_cache
from pathlib import Path
from typing import Any

import torch
from fastapi import FastAPI, HTTPException, status
from huggingface_hub import snapshot_download
from pydantic import BaseModel, ConfigDict, Field
from sentence_transformers import SentenceTransformer
from transformers import (
    AutoModelForSeq2SeqLM,
    AutoModelForSequenceClassification,
    AutoTokenizer,
)

ROOT_DIR = Path(__file__).resolve().parents[2]
CACHE_DIR = ROOT_DIR / "models" / "cache"

MINILM_FT = CACHE_DIR / "minilm-insurance-ft"
INDICBERT_FT = CACHE_DIR / "indicbert-intent-ft"

_PRELOADED_OK = False


@asynccontextmanager
async def _lifespan(_: FastAPI) -> AsyncIterator[None]:
    global _PRELOADED_OK
    if os.getenv("ML_PRELOAD_ON_STARTUP", "1") == "1":
        _load_minilm()
        _load_reranker()
        _load_bart_mnli()
        _load_flan_t5()
        _load_indicbert_intent()
        _PRELOADED_OK = True
    yield


app = FastAPI(title="NaviSuRe ML Inference Worker", version="0.1.0", lifespan=_lifespan)


class EmbedRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    texts: list[str] = Field(..., min_length=1, max_length=64)


class RerankRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    query: str = Field(..., min_length=2, max_length=1000)
    passages: list[str] = Field(..., min_length=1, max_length=32)


class NliRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    premise: str = Field(..., min_length=5, max_length=3000)
    claim: str = Field(..., min_length=5, max_length=1000)


class SummarizeRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    clause_text: str = Field(..., min_length=10, max_length=3000)


class IntentRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    text: str = Field(..., min_length=2, max_length=1000)


def _offline_only() -> bool:
    return os.getenv("HF_HUB_OFFLINE", "1") == "1"


def _local_repo_path(repo_id: str) -> str:
    snap_root = (
        Path.home()
        / ".cache"
        / "huggingface"
        / "hub"
        / f"models--{repo_id.replace('/', '--')}"
        / "snapshots"
    )
    if snap_root.exists():
        dirs = sorted([d for d in snap_root.iterdir() if d.is_dir()])
        if dirs:
            return str(dirs[-1])
    return snapshot_download(repo_id, local_files_only=_offline_only())


@lru_cache(maxsize=1)
def _load_minilm() -> SentenceTransformer:
    if MINILM_FT.exists():
        return SentenceTransformer(str(MINILM_FT), device="cpu")
    return SentenceTransformer(
        _local_repo_path("sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2"),
        device="cpu",
    )


@lru_cache(maxsize=1)
def _load_reranker() -> tuple[Any, Any]:
    path = _local_repo_path("BAAI/bge-reranker-base")
    tok = AutoTokenizer.from_pretrained(path, local_files_only=_offline_only())
    mdl = AutoModelForSequenceClassification.from_pretrained(path, local_files_only=_offline_only())
    mdl.eval()
    return tok, mdl


@lru_cache(maxsize=1)
def _load_bart_mnli() -> tuple[Any, Any]:
    path = _local_repo_path("facebook/bart-large-mnli")
    tok = AutoTokenizer.from_pretrained(path, local_files_only=_offline_only())
    mdl = AutoModelForSequenceClassification.from_pretrained(path, local_files_only=_offline_only())
    mdl.eval()
    return tok, mdl


@lru_cache(maxsize=1)
def _load_flan_t5() -> tuple[Any, Any]:
    path = _local_repo_path("google/flan-t5-base")
    tok = AutoTokenizer.from_pretrained(path, local_files_only=_offline_only())
    mdl = AutoModelForSeq2SeqLM.from_pretrained(path, local_files_only=_offline_only())
    mdl.eval()
    return tok, mdl


@lru_cache(maxsize=1)
def _load_indicbert_intent() -> tuple[Any, Any]:
    target = str(INDICBERT_FT) if INDICBERT_FT.exists() else _local_repo_path("ai4bharat/IndicBERTv2-MLM-only")
    tok = AutoTokenizer.from_pretrained(target, local_files_only=True)
    mdl = AutoModelForSequenceClassification.from_pretrained(target, local_files_only=True)
    mdl.eval()
    return tok, mdl


@app.get("/health")
def ml_health() -> dict[str, object]:
    return {
        "status": "ok",
        "service": "navisure-ml-worker",
        "deployed_commercial_models": [
            "sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2",
            "BAAI/bge-reranker-base",
            "facebook/bart-large-mnli",
            "google/flan-t5-base",
            "ai4bharat/IndicBERTv2-MLM-only",
        ],
        "blocked_non_commercial_models": [
            {
                "model_id": "microsoft/layoutlmv3-base",
                "license": "cc-by-nc-sa-4.0",
                "status": "not_deployed",
            }
        ],
        "minilm_finetuned_checkpoint_present": MINILM_FT.exists(),
        "indicbert_finetuned_checkpoint_present": INDICBERT_FT.exists(),
        "models_preloaded": _PRELOADED_OK,
    }


@app.post("/v1/embed")
def embed_endpoint(payload: EmbedRequest) -> dict[str, object]:
    model = _load_minilm()
    vecs = model.encode(payload.texts, normalize_embeddings=True)
    return {
        "model_id": "sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2",
        "checkpoint": "minilm-insurance-ft" if MINILM_FT.exists() else "base",
        "dimension": int(len(vecs[0])),
        "embeddings": [[round(float(x), 6) for x in row] for row in vecs],
    }


@app.post("/v1/rerank")
def rerank_endpoint(payload: RerankRequest) -> dict[str, object]:
    tok, mdl = _load_reranker()
    pairs = [[payload.query, p] for p in payload.passages]
    with torch.no_grad():
        inputs = tok(pairs, padding=True, truncation=True, max_length=256, return_tensors="pt")
        logits = mdl(**inputs).logits.view(-1).tolist()
    ranked = sorted(
        [{"index": idx, "passage": payload.passages[idx], "score": round(float(sc), 4)} for idx, sc in enumerate(logits)],
        key=lambda item: float(item["score"]),
        reverse=True,
    )
    return {"model_id": "BAAI/bge-reranker-base", "ranked": ranked}


@app.post("/v1/verify-claim-nli")
def nli_endpoint(payload: NliRequest) -> dict[str, object]:
    tok, mdl = _load_bart_mnli()
    with torch.no_grad():
        inputs = tok(payload.premise, payload.claim, truncation=True, max_length=512, return_tensors="pt")
        logits = mdl(**inputs).logits[0]
        probs = torch.softmax(logits, dim=-1).tolist()
    # facebook/bart-large-mnli label mapping: 0=contradiction, 1=neutral, 2=entailment
    p_contra, p_neutral, p_entail = float(probs[0]), float(probs[1]), float(probs[2])
    if p_entail >= 0.70 and p_entail > p_contra:
        verdict = "supported"
    elif p_contra >= 0.70 and p_contra > p_entail:
        verdict = "contradicted"
    else:
        verdict = "unknown_requires_review"
    return {
        "model_id": "facebook/bart-large-mnli",
        "verdict": verdict,
        "probabilities": {
            "contradiction": round(p_contra, 4),
            "neutral": round(p_neutral, 4),
            "entailment": round(p_entail, 4),
        },
    }


@app.post("/v1/summarize")
def summarize_endpoint(payload: SummarizeRequest) -> dict[str, object]:
    tok, mdl = _load_flan_t5()
    prompt = f"Summarize this life insurance clause concisely without adding outside facts: {payload.clause_text}"
    with torch.no_grad():
        inputs = tok(prompt, truncation=True, max_length=256, return_tensors="pt")
        out_ids = mdl.generate(**inputs, max_new_tokens=48, do_sample=False, num_beams=1)
        summary = tok.decode(out_ids[0], skip_special_tokens=True).strip()
    return {"model_id": "google/flan-t5-base", "summary": summary}


@app.post("/v1/classify-intent")
def classify_intent_endpoint(payload: IntentRequest) -> dict[str, object]:
    tok, mdl = _load_indicbert_intent()
    with torch.no_grad():
        inputs = tok(payload.text, truncation=True, max_length=128, return_tensors="pt")
        logits = mdl(**inputs).logits[0]
        probs = torch.softmax(logits, dim=-1).tolist()
    id2label = getattr(mdl.config, "id2label", {})
    top_idx = int(max(range(len(probs)), key=lambda i: probs[i]))
    label = str(id2label.get(top_idx, id2label.get(str(top_idx), f"label_{top_idx}")))
    return {
        "model_id": "ai4bharat/IndicBERTv2-MLM-only",
        "checkpoint": "indicbert-intent-ft" if INDICBERT_FT.exists() else "base",
        "intent": label,
        "confidence": round(float(probs[top_idx]), 4),
    }


@app.post("/v1/layout-parse")
def blocked_layoutlmv3_endpoint() -> dict[str, object]:
    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="microsoft/layoutlmv3-base carries non-commercial license cc-by-nc-sa-4.0 and is blocked from commercial deployment; use navisure_docintel (PyPDF/python-docx) instead.",
    )
