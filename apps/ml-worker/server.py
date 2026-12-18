"""NaviSuRe Local ML Inference Service serving all 6 commercially cleared Hugging Face models.

Enforces license compliance strictly: `microsoft/layoutlmv3-base` (`cc-by-nc-sa-4.0`)
remains blocked from commercial serving (`HTTP 403`), replaced by MIT-licensed
`impira/layoutlm-document-qa` (`LayoutLMForQuestionAnswering`) paired with `navisure_docintel`.
"""

from __future__ import annotations

import gc
import hmac
import os
import threading
from collections import OrderedDict
from collections.abc import AsyncIterator, Callable
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any

import torch
from fastapi import Depends, FastAPI, Header, HTTPException, status
from huggingface_hub import snapshot_download
from pydantic import BaseModel, ConfigDict, Field
from sentence_transformers import SentenceTransformer
from transformers import (
    AutoModelForDocumentQuestionAnswering,
    AutoModelForSeq2SeqLM,
    AutoModelForSequenceClassification,
    AutoTokenizer,
)

ROOT_DIR = Path(__file__).resolve().parents[2]
CACHE_DIR = ROOT_DIR / "models" / "cache"

MINILM_FT = CACHE_DIR / "minilm-insurance-ft"
INDICBERT_FT = CACHE_DIR / "indicbert-intent-ft"

_PRELOADED_OK = False
_MAX_RESIDENT_MODELS = max(1, int(os.getenv("ML_MAX_RESIDENT_MODELS", "2")))
_MODEL_LRU: OrderedDict[str, Any] = OrderedDict()
_MODEL_LOCK = threading.RLock()


def _get_or_load_bounded(key: str, loader: Callable[[], Any]) -> Any:
    with _MODEL_LOCK:
        if key in _MODEL_LRU:
            _MODEL_LRU.move_to_end(key)
            return _MODEL_LRU[key]
        while len(_MODEL_LRU) >= _MAX_RESIDENT_MODELS:
            evicted_key, evicted_val = _MODEL_LRU.popitem(last=False)
            del evicted_val
            del evicted_key
            gc.collect()
        instance = loader()
        _MODEL_LRU[key] = instance
        return instance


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


class LayoutParseRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    words: list[str] = Field(..., min_length=1, max_length=384)
    boxes: list[list[int]] = Field(..., min_length=1, max_length=384)
    questions: list[str] = Field(..., min_length=1, max_length=8)
    model_id: str | None = Field(default=None, max_length=120)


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


def _load_minilm() -> SentenceTransformer:
    def _build() -> SentenceTransformer:
        if MINILM_FT.exists():
            return SentenceTransformer(str(MINILM_FT), device="cpu")
        return SentenceTransformer(
            _local_repo_path("sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2"),
            device="cpu",
        )

    return _get_or_load_bounded("minilm", _build)


def _load_reranker() -> tuple[Any, Any]:
    def _build() -> tuple[Any, Any]:
        path = _local_repo_path("BAAI/bge-reranker-base")
        tok = AutoTokenizer.from_pretrained(path, local_files_only=_offline_only())
        mdl = AutoModelForSequenceClassification.from_pretrained(path, local_files_only=_offline_only())
        mdl.eval()
        return tok, mdl

    return _get_or_load_bounded("reranker", _build)


def _load_bart_mnli() -> tuple[Any, Any]:
    def _build() -> tuple[Any, Any]:
        path = _local_repo_path("facebook/bart-large-mnli")
        tok = AutoTokenizer.from_pretrained(path, local_files_only=_offline_only())
        mdl = AutoModelForSequenceClassification.from_pretrained(path, local_files_only=_offline_only())
        mdl.eval()
        return tok, mdl

    return _get_or_load_bounded("bart_mnli", _build)


def _load_flan_t5() -> tuple[Any, Any]:
    def _build() -> tuple[Any, Any]:
        path = _local_repo_path("google/flan-t5-base")
        tok = AutoTokenizer.from_pretrained(path, local_files_only=_offline_only())
        mdl = AutoModelForSeq2SeqLM.from_pretrained(path, local_files_only=_offline_only())
        mdl.eval()
        return tok, mdl

    return _get_or_load_bounded("flan_t5", _build)


def _load_indicbert_intent() -> tuple[Any, Any]:
    def _build() -> tuple[Any, Any]:
        target = (
            str(INDICBERT_FT)
            if INDICBERT_FT.exists()
            else _local_repo_path("ai4bharat/IndicBERTv2-MLM-only")
        )
        tok = AutoTokenizer.from_pretrained(target, local_files_only=True)
        mdl = AutoModelForSequenceClassification.from_pretrained(target, local_files_only=True)
        mdl.eval()
        return tok, mdl

    return _get_or_load_bounded("indicbert_intent", _build)


def _load_layout_qa() -> tuple[Any, Any]:
    def _build() -> tuple[Any, Any]:
        path = _local_repo_path("impira/layoutlm-document-qa")
        tok = AutoTokenizer.from_pretrained(path, local_files_only=_offline_only())
        mdl = AutoModelForDocumentQuestionAnswering.from_pretrained(
            path, local_files_only=_offline_only()
        )
        mdl.eval()
        return tok, mdl

    return _get_or_load_bounded("layout_qa", _build)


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
            "impira/layoutlm-document-qa",
            "ai4bharat/IndicBERTv2-MLM-only",
        ],
        "blocked_non_commercial_models": [
            {
                "model_id": "microsoft/layoutlmv3-base",
                "license": "cc-by-nc-sa-4.0",
                "status": "not_deployed",
                "superseded_by": "impira/layoutlm-document-qa",
            }
        ],
        "minilm_finetuned_checkpoint_present": MINILM_FT.exists(),
        "indicbert_finetuned_checkpoint_present": INDICBERT_FT.exists(),
        "models_preloaded": _PRELOADED_OK,
        "resident_models": list(_MODEL_LRU.keys()),
        "max_resident_models": _MAX_RESIDENT_MODELS,
    }


_DISALLOWED_ML_WORKER_KEYS = {
    "<replace-with-secure-ml-worker-api-key>",
    "navisure_local_dev_only",
    "navisure-local-n8n-hmac-dev-key",
    "navisure-dev-ephemeral-signing-key",
}


def _require_ml_worker_auth(
    authorization: str | None = Header(default=None),
) -> None:
    """Enforce dedicated bearer authentication (`ML_WORKER_API_KEY`) on `/v1/*` endpoints.

    Never falls back to `HF_TOKEN` (which is reserved strictly for Hugging Face Hub access).
    In non-dev environments (`APP_ENV` not in development/dev/test/local), fails
    closed (`HTTP 503`) if `ML_WORKER_API_KEY` is missing or uses an insecure placeholder.
    """
    expected = os.getenv("ML_WORKER_API_KEY", "").strip()
    app_env = os.getenv("APP_ENV", "development").strip().lower()
    is_non_dev = app_env not in {"development", "dev", "test", "local"}
    if not expected:
        if is_non_dev:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="ML worker authentication secret is not configured.",
            )
        return
    if is_non_dev and expected in _DISALLOWED_ML_WORKER_KEYS:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="ML worker authentication secret uses an insecure default.",
        )
    provided = ""
    if authorization and authorization.lower().startswith("bearer "):
        provided = authorization[7:].strip()
    if not provided or not hmac.compare_digest(provided, expected):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Unauthorized ML worker request.",
        )


@app.post("/v1/embed", dependencies=[Depends(_require_ml_worker_auth)])
def embed_endpoint(payload: EmbedRequest) -> dict[str, object]:
    model = _load_minilm()
    vecs = model.encode(payload.texts, normalize_embeddings=True)
    return {
        "model_id": "sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2",
        "checkpoint": "minilm-insurance-ft" if MINILM_FT.exists() else "base",
        "dimension": len(vecs[0]),
        "embeddings": [[round(float(x), 6) for x in row] for row in vecs],
    }


@app.post("/v1/rerank", dependencies=[Depends(_require_ml_worker_auth)])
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


@app.post("/v1/verify-claim-nli", dependencies=[Depends(_require_ml_worker_auth)])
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


@app.post("/v1/summarize", dependencies=[Depends(_require_ml_worker_auth)])
def summarize_endpoint(payload: SummarizeRequest) -> dict[str, object]:
    tok, mdl = _load_flan_t5()
    prompt = f"Summarize this life insurance clause concisely without adding outside facts: {payload.clause_text}"
    with torch.no_grad():
        inputs = tok(prompt, truncation=True, max_length=256, return_tensors="pt")
        out_ids = mdl.generate(**inputs, max_new_tokens=48, do_sample=False, num_beams=1)
        summary = tok.decode(out_ids[0], skip_special_tokens=True).strip()
    return {"model_id": "google/flan-t5-base", "summary": summary}


@app.post("/v1/classify-intent", dependencies=[Depends(_require_ml_worker_auth)])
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


@app.post("/v1/layout-parse", dependencies=[Depends(_require_ml_worker_auth)])
def commercial_layout_qa_endpoint(payload: LayoutParseRequest) -> dict[str, object]:
    """Run MIT-licensed `impira/layoutlm-document-qa` 2D bounding-box QA; never bypass layoutlmv3 NC block."""
    if payload.model_id == "microsoft/layoutlmv3-base":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="microsoft/layoutlmv3-base carries non-commercial license cc-by-nc-sa-4.0 and remains strictly blocked; omit model_id or use impira/layoutlm-document-qa (MIT).",
        )
    if len(payload.words) != len(payload.boxes):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="words and boxes must have equal length.",
        )
    norm_boxes: list[list[int]] = []
    for box in payload.boxes:
        if len(box) != 4:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                detail="Each bbox must contain 4 coordinates [x0, y0, x1, y1].",
            )
        norm_boxes.append([max(0, min(1000, int(c))) for c in box])

    tok, mdl = _load_layout_qa()
    cls_id = int(tok.cls_token_id if tok.cls_token_id is not None else 0)
    sep_id = int(tok.sep_token_id if tok.sep_token_id is not None else 2)
    extractions: list[dict[str, object]] = []

    for question in payload.questions:
        q_clean = question.strip()[:240]
        if not q_clean:
            continue
        q_ids = tok.encode(q_clean, add_special_tokens=False)
        doc_enc = tok(
            payload.words,
            is_split_into_words=True,
            add_special_tokens=False,
            truncation=True,
            max_length=max(64, 512 - len(q_ids) - 4),
        )
        doc_wids = doc_enc.word_ids()
        prefix = [cls_id, *q_ids, sep_id]
        input_ids = prefix + list(doc_enc["input_ids"]) + [sep_id]
        bbox = (
            [[0, 0, 0, 0]] * len(prefix)
            + [norm_boxes[w] if w is not None else [0, 0, 0, 0] for w in doc_wids]
            + [[1000, 1000, 1000, 1000]]
        )
        doc_mask = [False] * len(prefix) + [True] * len(doc_enc["input_ids"]) + [False]
        with torch.no_grad():
            out = mdl(
                input_ids=torch.tensor([input_ids], dtype=torch.long),
                bbox=torch.tensor([bbox], dtype=torch.long),
                attention_mask=torch.ones((1, len(input_ids)), dtype=torch.long),
            )
        mask_t = torch.tensor(doc_mask, dtype=torch.bool)
        s_scores = out.start_logits[0].masked_fill(~mask_t, -1e9)
        e_scores = out.end_logits[0].masked_fill(~mask_t, -1e9)
        s_idx = int(torch.argmax(s_scores))
        e_limit = min(len(input_ids), s_idx + 24)
        e_idx = int(torch.argmax(e_scores[s_idx:e_limit]) + s_idx)
        answer = tok.decode(input_ids[s_idx : e_idx + 1], skip_special_tokens=True).strip()
        conf = float(
            torch.softmax(s_scores, dim=-1)[s_idx] * torch.softmax(e_scores, dim=-1)[e_idx]
        )
        span_boxes = [bbox[i] for i in range(s_idx, e_idx + 1) if bbox[i] != [0, 0, 0, 0]]
        merged_box = (
            [
                min(b[0] for b in span_boxes),
                min(b[1] for b in span_boxes),
                max(b[2] for b in span_boxes),
                max(b[3] for b in span_boxes),
            ]
            if span_boxes
            else None
        )
        extractions.append(
            {
                "question": q_clean,
                "answer": answer,
                "confidence": round(conf, 4),
                "bbox": merged_box,
            }
        )

    return {
        "model_id": "impira/layoutlm-document-qa",
        "license": "mit",
        "architecture": "LayoutLMForQuestionAnswering",
        "extractions": extractions,
    }
