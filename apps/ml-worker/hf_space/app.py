"""NaviSuRe Private ML Inference Space (Gradio 5 + Hugging Face ZeroGPU).

Hosting split within Free ZeroGPU tier (16 GB RAM, 50 GB Disk, 48 GB VRAM GPU, 300 GPU-sec/day):
- CPU-resident (`0s` ZeroGPU quota):
  1. `sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2` (uses fine-tuned `minilm-insurance-ft`)
  2. `ai4bharat/IndicBERTv2-MLM-only` (uses fine-tuned 6-class `indicbert-intent-ft`)
- ZeroGPU-accelerated (`@spaces.GPU`, packed onto disk via `.to("cuda")` at startup when `spaces` active):
  3. `BAAI/bge-reranker-base` (`duration=5`)
  4. `facebook/bart-large-mnli` (`duration=8`)
  5. `google/flan-t5-base` (`duration=10`)
  6. `impira/layoutlm-document-qa` (`duration=10`; replaces blocked `microsoft/layoutlmv3-base`)

Non-negotiable honesty & governance rules:
- Strictly blocks `microsoft/layoutlmv3-base` (`cc-by-nc-sa-4.0`).
- Preserves exact revision pins and explicit fine-tuned (synthetic domain) vs pretrained provenance.
- Never fabricates inference results when a model failed to load or ZeroGPU 300s/day quota is exhausted.
"""

from __future__ import annotations

import gc
import hashlib
import json
import os
import threading
import time
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any

# Redirect caches safely inside Spaces sandbox writable storage when present.
os.environ.setdefault("HF_HOME", "/tmp/huggingface" if os.path.isdir("/tmp") else os.path.expanduser("~/.cache/huggingface"))
os.environ.setdefault("TOKENIZERS_PARALLELISM", "false")

# MUST import `spaces` BEFORE `torch`, `transformers`, `sentence_transformers`, and `gradio`
# so ZeroGPU patches CUDA initialization cleanly for worker subprocesses.
try:
    import spaces  # type: ignore[import-not-found]

    HAS_SPACES = True
except Exception:  # noqa: BLE001
    HAS_SPACES = False

    class _NoOpSpaces:
        @staticmethod
        def GPU(duration: int = 60):
            def _decorator(fn):
                return fn

            return _decorator

    spaces = _NoOpSpaces()  # type: ignore[assignment]

import gradio as gr
import torch
from huggingface_hub import snapshot_download
from sentence_transformers import SentenceTransformer
from transformers import (
    AutoModelForDocumentQuestionAnswering,
    AutoModelForSeq2SeqLM,
    AutoModelForSequenceClassification,
    AutoTokenizer,
    LayoutLMForQuestionAnswering,
)

SPACE_ROOT = Path(__file__).resolve().parent
CHECKPOINTS_DIR = SPACE_ROOT / "checkpoints"
REPO_MODELS_CACHE = (
    SPACE_ROOT.parents[2] / "models" / "cache"
    if len(SPACE_ROOT.parents) > 2
    else SPACE_ROOT / "models" / "cache"
)

MINILM_FT_DIR = (
    CHECKPOINTS_DIR / "minilm-insurance-ft"
    if (CHECKPOINTS_DIR / "minilm-insurance-ft").exists()
    else REPO_MODELS_CACHE / "minilm-insurance-ft"
)
INDICBERT_FT_DIR = (
    CHECKPOINTS_DIR / "indicbert-intent-ft"
    if (CHECKPOINTS_DIR / "indicbert-intent-ft").exists()
    else REPO_MODELS_CACHE / "indicbert-intent-ft"
)

MANIFEST_PATH = SPACE_ROOT / "artifacts_manifest.json"


def _load_manifest_sha256() -> dict[str, str]:
    if not MANIFEST_PATH.exists():
        return {}
    try:
        raw = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
        out: dict[str, str] = {}
        for m in raw.get("models", []):
            mid = str(m.get("model_id", "")).strip()
            sha = str(m.get("safetensors_sha256", "")).strip().lower()
            if mid and sha:
                out[mid] = sha
        return out
    except Exception:  # noqa: BLE001
        return {}


MANIFEST_SHA256: dict[str, str] = _load_manifest_sha256()


def _verify_safetensors_sha256(file_path: Path, expected_sha256: str | None) -> str:
    h = hashlib.sha256()
    with file_path.open("rb") as fh:
        while chunk := fh.read(4 * 1024 * 1024):
            h.update(chunk)
    digest = h.hexdigest().lower()
    if not expected_sha256:
        app_env = os.getenv("APP_ENV", "production").strip().lower()
        if app_env not in {"development", "dev", "test", "local"}:
            raise RuntimeError(
                f"SHA-256 manifest entry missing for {file_path.name}; refusing unverified weights in APP_ENV='{app_env}'."
            )
    elif digest != expected_sha256.lower():
        raise RuntimeError(
            f"SHA-256 verification failed for {file_path.name}: got {digest}, expected {expected_sha256}"
        )
    return digest


REVISION_PINS: dict[str, str] = {
    "sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2": "e8f8c211226b894fcb81acc59f3b34ba3efd5f42",
    "BAAI/bge-reranker-base": "2cfc18c9415c912f9d8155881c133215df768a70",
    "facebook/bart-large-mnli": "d7645e127eaf1aefc7862fd59a17a5aa8558b8ce",
    "google/flan-t5-base": "7bcac572ce56db69c1ea7c8af255c5d7c9672fc2",
    "impira/layoutlm-document-qa": "beed3c4d02d86017ebca5bd0fdf210046b907aa6",
    "ai4bharat/IndicBERTv2-MLM-only": "8598f13fe52443bc3fc054fcd665944560145b5c",
}

GPU_DURATIONS: dict[str, float] = {
    "sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2": 0.0,
    "ai4bharat/IndicBERTv2-MLM-only": 0.0,
    "BAAI/bge-reranker-base": 5.0,
    "facebook/bart-large-mnli": 8.0,
    "google/flan-t5-base": 10.0,
    "impira/layoutlm-document-qa": 10.0,
}

DAILY_QUOTA_SECONDS = float(os.getenv("ZEROGPU_DAILY_QUOTA_SECONDS", "300.0"))
GPU_DEVICE = "cpu"  # Load on CPU at startup; move to CUDA cleanly inside @spaces.GPU worker subprocess.


class SpaceQuotaLedger:
    """Thread-safe tracker for Hugging Face ZeroGPU 300 GPU-seconds/day reserved quota."""

    def __init__(self, daily_limit: float = DAILY_QUOTA_SECONDS) -> None:
        self._lock = threading.Lock()
        self._limit = float(daily_limit)
        self._used = 0.0
        self._day = datetime.now(UTC).date()
        self._exhausted_override = False
        self._reason: str | None = None

    def _roll_locked(self) -> None:
        today = datetime.now(UTC).date()
        if today != self._day:
            self._day = today
            self._used = 0.0
            self._exhausted_override = False
            self._reason = None

    def try_reserve(self, model_id: str, duration_sec: float) -> tuple[bool, dict[str, Any]]:
        with self._lock:
            self._roll_locked()
            if duration_sec <= 0.0:
                return True, self._snapshot_locked()
            remaining = max(0.0, self._limit - self._used)
            if self._exhausted_override or remaining < duration_sec:
                self._exhausted_override = True
                if not self._reason:
                    self._reason = (
                        f"Daily ZeroGPU quota exhausted ({self._used:.1f}s / {self._limit:.0f}s used; "
                        f"{model_id} requires {duration_sec:.0f}s)."
                    )
                return False, self._snapshot_locked()
            self._used = min(self._limit, self._used + duration_sec)
            if self._used >= self._limit:
                self._exhausted_override = True
            return True, self._snapshot_locked()

    def release_reservation(self, duration_sec: float) -> dict[str, Any]:
        with self._lock:
            self._roll_locked()
            if duration_sec > 0.0:
                self._used = max(0.0, self._used - duration_sec)
                if self._used < self._limit:
                    self._exhausted_override = False
            return self._snapshot_locked()

    def mark_platform_exhausted(self, reason: str) -> dict[str, Any]:
        with self._lock:
            self._roll_locked()
            self._exhausted_override = True
            self._used = self._limit
            self._reason = reason[:300]
            return self._snapshot_locked()

    def snapshot(self) -> dict[str, Any]:
        with self._lock:
            self._roll_locked()
            return self._snapshot_locked()

    def _snapshot_locked(self) -> dict[str, Any]:
        rem = max(0.0, self._limit - self._used)
        now = datetime.now(UTC)
        reset_at = (now + timedelta(days=1)).replace(hour=0, minute=0, second=0, microsecond=0).isoformat()
        return {
            "daily_limit_seconds": round(self._limit, 2),
            "used_seconds": round(self._used, 2),
            "remaining_seconds": round(rem, 2),
            "exhausted": self._exhausted_override or rem <= 0.0,
            "reset_at": reset_at,
            "last_exhausted_reason": self._reason,
        }


_QUOTA = SpaceQuotaLedger()
_LOAD_LOCK = threading.Lock()
_MODELS: dict[str, Any] = {}
_MODEL_STATES: dict[str, dict[str, Any]] = {
    mid: {
        "status": "loading",
        "compute_tier": "zero_gpu" if GPU_DURATIONS[mid] > 0 else "cpu",
        "revision_pin": REVISION_PINS[mid],
        "loaded": False,
        "checkpoint_provenance": None,
        "safetensors_sha256": None,
        "sha256_verified": False if mid in MANIFEST_SHA256 else None,
        "error": None,
        "last_verified_at": None,
    }
    for mid in REVISION_PINS
}


def _set_model_state(
    model_id: str,
    *,
    status: str,
    loaded: bool,
    provenance: str | None = None,
    safetensors_sha256: str | None = None,
    sha256_verified: bool | None = None,
    error: str | None = None,
) -> None:
    st = _MODEL_STATES[model_id]
    st["status"] = status
    st["loaded"] = loaded
    if provenance is not None:
        st["checkpoint_provenance"] = provenance
    if safetensors_sha256 is not None:
        st["safetensors_sha256"] = safetensors_sha256
    if sha256_verified is not None:
        st["sha256_verified"] = sha256_verified
    st["error"] = error[:300] if error else None
    if loaded and status in {"ready", "healthy"}:
        st["last_verified_at"] = datetime.now(UTC).isoformat()


def _init_all_models() -> None:
    """Initialize CPU models on CPU and pack ZeroGPU models at startup."""
    # 1. MiniLM (CPU, 0s GPU quota)
    minilm_id = "sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2"
    try:
        has_ft = (MINILM_FT_DIR / "model.safetensors").exists()
        src = str(MINILM_FT_DIR) if has_ft else minilm_id
        prov = "fine_tuned_synthetic_domain" if has_ft else "pretrained"
        digest = (
            _verify_safetensors_sha256(MINILM_FT_DIR / "model.safetensors", MANIFEST_SHA256.get(minilm_id))
            if has_ft
            else None
        )
        kw = {} if has_ft else {"revision": REVISION_PINS[minilm_id]}
        _MODELS["minilm"] = SentenceTransformer(src, device="cpu", **kw)
        _set_model_state(
            minilm_id,
            status="healthy",
            loaded=True,
            provenance=prov,
            safetensors_sha256=digest,
            sha256_verified=bool(digest),
        )
    except Exception as exc:  # noqa: BLE001
        _set_model_state(minilm_id, status="unavailable", loaded=False, error=str(exc))

    # 2. IndicBERTv2 intent head (CPU, 0s GPU quota) — never fake intent classification from MLM base!
    indic_id = "ai4bharat/IndicBERTv2-MLM-only"
    try:
        indic_repo = os.getenv("INDICBERT_FT_REPO_ID", "chvramaraju/navisure-indicbert-intent-ft").strip()
        indic_tok = os.getenv("INDICBERT_HF_TOKEN", "").strip() or os.getenv("HF_TOKEN", "").strip() or None
        if (INDICBERT_FT_DIR / "model.safetensors").exists():
            indic_local = INDICBERT_FT_DIR
        elif indic_repo and indic_tok:
            indic_local = Path(snapshot_download(repo_id=indic_repo, token=indic_tok))
        else:
            raise FileNotFoundError(
                "Fine-tuned indicbert-intent-ft artifact/token missing; refusing random head on BertForMaskedLM base."
            )
        st_file = indic_local / "model.safetensors"
        if not st_file.exists():
            raise FileNotFoundError("Downloaded indicbert-intent-ft missing model.safetensors")
        digest = _verify_safetensors_sha256(st_file, MANIFEST_SHA256.get(indic_id))
        tok = AutoTokenizer.from_pretrained(str(indic_local), local_files_only=True)
        mdl = AutoModelForSequenceClassification.from_pretrained(str(indic_local), local_files_only=True).to("cpu").eval()
        _MODELS["indicbert_intent"] = (tok, mdl)
        _set_model_state(
            indic_id,
            status="healthy",
            loaded=True,
            provenance="fine_tuned_synthetic_domain",
            safetensors_sha256=digest,
            sha256_verified=True,
        )
    except Exception as exc:  # noqa: BLE001
        _set_model_state(
            indic_id,
            status="degraded",
            loaded=False,
            provenance="pretrained_mlm_no_head",
            sha256_verified=False,
            error=str(exc),
        )
    gc.collect()

    # 3. BGE Reranker Base (ZeroGPU)
    rerank_id = "BAAI/bge-reranker-base"
    try:
        tok = AutoTokenizer.from_pretrained(rerank_id, revision=REVISION_PINS[rerank_id])
        mdl = AutoModelForSequenceClassification.from_pretrained(
            rerank_id, revision=REVISION_PINS[rerank_id]
        ).to(GPU_DEVICE).eval()
        _MODELS["reranker"] = (tok, mdl)
        _set_model_state(rerank_id, status="ready", loaded=True, provenance="pretrained")
    except Exception as exc:  # noqa: BLE001
        _set_model_state(rerank_id, status="unavailable", loaded=False, error=str(exc))
    gc.collect()

    # 4. BART-Large MNLI (ZeroGPU)
    bart_id = "facebook/bart-large-mnli"
    try:
        tok = AutoTokenizer.from_pretrained(bart_id, revision=REVISION_PINS[bart_id])
        mdl = AutoModelForSequenceClassification.from_pretrained(
            bart_id, revision=REVISION_PINS[bart_id]
        ).to(GPU_DEVICE).eval()
        _MODELS["bart_mnli"] = (tok, mdl)
        _set_model_state(bart_id, status="ready", loaded=True, provenance="pretrained")
    except Exception as exc:  # noqa: BLE001
        _set_model_state(bart_id, status="unavailable", loaded=False, error=str(exc))
    gc.collect()

    # 5. Flan-T5 Base (ZeroGPU)
    flan_id = "google/flan-t5-base"
    try:
        tok = AutoTokenizer.from_pretrained(flan_id, revision=REVISION_PINS[flan_id])
        mdl = AutoModelForSeq2SeqLM.from_pretrained(
            flan_id, revision=REVISION_PINS[flan_id]
        ).to(GPU_DEVICE).eval()
        _MODELS["flan_t5"] = (tok, mdl)
        _set_model_state(flan_id, status="ready", loaded=True, provenance="pretrained")
    except Exception as exc:  # noqa: BLE001
        _set_model_state(flan_id, status="unavailable", loaded=False, error=str(exc))
    gc.collect()

    # 6. LayoutLM Document QA (MIT commercial replacement, ZeroGPU)
    lqa_id = "impira/layoutlm-document-qa"
    try:
        tok = AutoTokenizer.from_pretrained(lqa_id, revision=REVISION_PINS[lqa_id])
        try:
            mdl = AutoModelForDocumentQuestionAnswering.from_pretrained(
                lqa_id, revision=REVISION_PINS[lqa_id]
            ).to(GPU_DEVICE).eval()
        except Exception:  # noqa: BLE001
            mdl = LayoutLMForQuestionAnswering.from_pretrained(
                lqa_id, revision=REVISION_PINS[lqa_id]
            ).to(GPU_DEVICE).eval()
        _MODELS["layout_qa"] = (tok, mdl)
        _set_model_state(lqa_id, status="ready", loaded=True, provenance="pretrained")
    except Exception as exc:  # noqa: BLE001
        _set_model_state(lqa_id, status="unavailable", loaded=False, error=str(exc))
    gc.collect()


_INITIALIZED = False


def _ensure_initialized() -> None:
    global _INITIALIZED
    if _INITIALIZED:
        return
    with _LOAD_LOCK:
        if not _INITIALIZED:
            _init_all_models()
            _INITIALIZED = True


# When running under HF ZeroGPU, modules using `.to("cuda")` must initialize at import time
# so ZeroGPU's startup hook can serialize weights cleanly before serving requests.
if HAS_SPACES or os.getenv("ML_PRELOAD_ON_STARTUP", "1") == "1":
    _ensure_initialized()


def health() -> dict[str, Any]:
    """CPU-only Space health endpoint (0s ZeroGPU quota)."""
    _ensure_initialized()
    quota_snap = _QUOTA.snapshot()
    statuses = {mid: dict(info) for mid, info in _MODEL_STATES.items()}
    if quota_snap["exhausted"]:
        for mid, info in statuses.items():
            if GPU_DURATIONS[mid] > 0:
                info["status"] = "quota_exhausted"

    deployed = [
        mid for mid, info in statuses.items() if info["loaded"] and info["status"] in {"ready", "healthy"}
    ]
    any_loaded = any(info["loaded"] for info in statuses.values())
    all_ok = all(info["status"] in {"ready", "healthy"} for info in statuses.values())
    worker_status = "healthy" if all_ok else ("degraded" if any_loaded else "unavailable")
    return {
        "status": "ok" if any_loaded else "unavailable",
        "worker_status": worker_status,
        "provider": "huggingface_zerogpu_gradio" if HAS_SPACES else "local_gradio_cpu",
        "has_spaces_zerogpu": HAS_SPACES,
        "torch_version": torch.__version__,
        "torch_cuda_version": getattr(torch.version, "cuda", None),
        "hf_space_flavor": os.environ.get("HF_SPACE_FLAVOR"),
        "hf_space_gpu_count": os.environ.get("HF_SPACE_GPU_COUNT"),
        "zerogpu_v2": os.environ.get("ZEROGPU_V2"),
        "deployed_commercial_models": deployed,
        "blocked_non_commercial_models": [
            {
                "model_id": "microsoft/layoutlmv3-base",
                "license": "cc-by-nc-sa-4.0",
                "status": "not_deployed",
                "superseded_by": "impira/layoutlm-document-qa",
            }
        ],
        "resident_models": list(_MODELS.keys()),
        "model_statuses": statuses,
        "zerogpu_quota": quota_snap,
    }


def embed(texts_json: str) -> dict[str, Any]:
    """CPU MiniLM 384-d embeddings (`0s` ZeroGPU quota)."""
    _ensure_initialized()
    mid = "sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2"
    model = _MODELS.get("minilm")
    if model is None:
        return {"model_id": mid, "error": _MODEL_STATES[mid]["error"] or "Model not loaded"}
    texts = json.loads(texts_json) if isinstance(texts_json, str) else list(texts_json)
    clean = [str(t)[:1500] for t in texts[:64] if str(t).strip()]
    if not clean:
        return {"model_id": mid, "error": "Empty text list"}
    t0 = time.perf_counter()
    vecs = model.encode(clean, normalize_embeddings=True)
    _set_model_state(mid, status="healthy", loaded=True)
    return {
        "model_id": mid,
        "checkpoint": _MODEL_STATES[mid]["checkpoint_provenance"] or "fine_tuned_synthetic_domain",
        "dimension": len(vecs[0]),
        "embeddings": [[round(float(x), 6) for x in row] for row in vecs],
        "latency_ms": round((time.perf_counter() - t0) * 1000.0, 2),
        "zerogpu_quota": _QUOTA.snapshot(),
    }


def classify_intent(text: str) -> dict[str, Any]:
    """CPU IndicBERTv2 intent classification (`0s` ZeroGPU quota)."""
    _ensure_initialized()
    mid = "ai4bharat/IndicBERTv2-MLM-only"
    pair = _MODELS.get("indicbert_intent")
    if pair is None:
        return {
            "model_id": mid,
            "error": _MODEL_STATES[mid]["error"] or "Fine-tuned intent checkpoint unavailable.",
            "degraded": True,
        }
    tok, mdl = pair
    t0 = time.perf_counter()
    with torch.no_grad():
        inputs = tok(str(text)[:1000], truncation=True, max_length=128, return_tensors="pt")
        logits = mdl(**inputs).logits[0]
        probs = torch.softmax(logits, dim=-1).tolist()
    id2label = getattr(mdl.config, "id2label", {})
    top_idx = int(max(range(len(probs)), key=lambda i: probs[i]))
    label = str(id2label.get(top_idx, id2label.get(str(top_idx), f"label_{top_idx}")))
    all_probs = {
        str(id2label.get(idx, id2label.get(str(idx), f"label_{idx}"))): round(float(probs[idx]), 4)
        for idx in range(len(probs))
    }
    _set_model_state(mid, status="healthy", loaded=True)
    return {
        "model_id": mid,
        "checkpoint": "indicbert-intent-ft (fine_tuned_synthetic_domain)",
        "intent": label,
        "confidence": round(float(probs[top_idx]), 4),
        "probabilities": all_probs,
        "sha256_verified": bool(_MODEL_STATES[mid].get("sha256_verified")),
        "latency_ms": round((time.perf_counter() - t0) * 1000.0, 2),
        "zerogpu_quota": _QUOTA.snapshot(),
    }


def _run_with_zerogpu_or_cpu_fallback(
    model_id: str,
    duration_sec: float,
    gpu_fn: Any,
    cpu_fn: Any,
    *args: Any,
) -> dict[str, Any]:
    """Run on ZeroGPU first; charge quota only when GPU runs; never fake quota bypasses."""
    ok, quota = _QUOTA.try_reserve(model_id, duration_sec)
    if not ok:
        _set_model_state(model_id, status="quota_exhausted", loaded=True, error=quota.get("last_exhausted_reason"))
        return {
            "model_id": model_id,
            "quota_exhausted": True,
            "error": quota["last_exhausted_reason"],
            "zerogpu_quota": quota,
        }

    try:
        res = gpu_fn(*args)
        if isinstance(res, dict) and not res.get("error"):
            _set_model_state(model_id, status="healthy", loaded=True)
            res["zerogpu_quota"] = _QUOTA.snapshot()
            return res
    except Exception as exc:  # noqa: BLE001
        err_msg = str(exc).lower()
        if "exceeded your gpu quota" in err_msg or "gpu quota" in err_msg:
            q_exh = _QUOTA.mark_platform_exhausted(str(exc))
            _set_model_state(model_id, status="quota_exhausted", loaded=True, error=str(exc))
            return {
                "model_id": model_id,
                "quota_exhausted": True,
                "error": str(exc)[:300],
                "zerogpu_quota": q_exh,
            }
        # ZeroGPU worker_init CUDA driver unavailability: release unspent GPU reservation and run genuine CPU pass.
        _QUOTA.release_reservation(duration_sec)
        cpu_res = cpu_fn(*args)
        if isinstance(cpu_res, dict) and not cpu_res.get("error"):
            cpu_res["zerogpu_fallback_reason"] = f"ZeroGPU worker unavailable ({type(exc).__name__}); executed genuine CPU inference on Space."
            cpu_res["zerogpu_quota"] = _QUOTA.snapshot()
            _MODEL_STATES[model_id]["compute_tier"] = "cpu"
            _set_model_state(model_id, status="healthy", loaded=True)
        return cpu_res

    _QUOTA.release_reservation(duration_sec)
    cpu_res = cpu_fn(*args)
    if isinstance(cpu_res, dict) and not cpu_res.get("error"):
        cpu_res["zerogpu_fallback_reason"] = "ZeroGPU GPU execution returned non-complete payload; executed genuine CPU inference on Space."
        cpu_res["zerogpu_quota"] = _QUOTA.snapshot()
        _MODEL_STATES[model_id]["compute_tier"] = "cpu"
        _set_model_state(model_id, status="healthy", loaded=True)
    return cpu_res


def _rerank_core(query: str, passages_json: str, *, force_cpu: bool = False) -> dict[str, Any]:
    _ensure_initialized()
    mid = "BAAI/bge-reranker-base"
    pair_obj = _MODELS.get("reranker")
    if pair_obj is None:
        return {"model_id": mid, "error": _MODEL_STATES[mid]["error"] or "Model not loaded"}
    tok, mdl = pair_obj
    dev = torch.device("cpu" if force_cpu or not torch.cuda.is_available() else "cuda")
    if next(mdl.parameters()).device != dev:
        mdl.to(dev)
    passages = [str(p)[:1500] for p in (json.loads(passages_json) if isinstance(passages_json, str) else passages_json)[:32]]
    if not passages:
        return {"model_id": mid, "error": "No passages supplied"}
    pairs = [[str(query)[:1000], p] for p in passages]
    t0 = time.perf_counter()
    with torch.no_grad():
        inputs = tok(pairs, padding=True, truncation=True, max_length=256, return_tensors="pt").to(dev)
        logits = mdl(**inputs).logits.view(-1).detach().cpu().tolist()
    if dev.type == "cuda":
        mdl.to("cpu")
    ranked = sorted(
        [{"index": idx, "passage": passages[idx], "score": round(float(sc), 4)} for idx, sc in enumerate(logits)],
        key=lambda item: float(item["score"]),
        reverse=True,
    )
    return {
        "model_id": mid,
        "checkpoint": "pretrained",
        "execution_device": dev.type,
        "ranked": ranked,
        "latency_ms": round((time.perf_counter() - t0) * 1000.0, 2),
    }


@spaces.GPU(duration=5)
def _rerank_gpu(query: str, passages_json: str) -> dict[str, Any]:
    return _rerank_core(query, passages_json, force_cpu=False)


def rerank(query: str, passages_json: str) -> dict[str, Any]:
    """Cross-encoder passage reranker (`BAAI/bge-reranker-base`)."""
    return _run_with_zerogpu_or_cpu_fallback(
        "BAAI/bge-reranker-base",
        GPU_DURATIONS["BAAI/bge-reranker-base"],
        _rerank_gpu,
        lambda q, p: _rerank_core(q, p, force_cpu=True),
        query,
        passages_json,
    )


def _verify_claim_nli_core(premise: str, claim: str, *, force_cpu: bool = False) -> dict[str, Any]:
    _ensure_initialized()
    mid = "facebook/bart-large-mnli"
    pair_obj = _MODELS.get("bart_mnli")
    if pair_obj is None:
        return {"model_id": mid, "error": _MODEL_STATES[mid]["error"] or "Model not loaded"}
    tok, mdl = pair_obj
    dev = torch.device("cpu" if force_cpu or not torch.cuda.is_available() else "cuda")
    if next(mdl.parameters()).device != dev:
        mdl.to(dev)
    t0 = time.perf_counter()
    with torch.no_grad():
        inputs = tok(str(premise)[:3000], str(claim)[:1000], truncation=True, max_length=512, return_tensors="pt").to(dev)
        logits = mdl(**inputs).logits[0].detach().cpu()
        probs = torch.softmax(logits, dim=-1).tolist()
    if dev.type == "cuda":
        mdl.to("cpu")
    p_contra, p_neutral, p_entail = float(probs[0]), float(probs[1]), float(probs[2])
    if p_entail >= 0.70 and p_entail > p_contra:
        verdict = "supported"
    elif p_contra >= 0.70 and p_contra > p_entail:
        verdict = "contradicted"
    else:
        verdict = "unknown_requires_review"
    return {
        "model_id": mid,
        "checkpoint": "pretrained",
        "execution_device": dev.type,
        "verdict": verdict,
        "probabilities": {
            "contradiction": round(p_contra, 4),
            "neutral": round(p_neutral, 4),
            "entailment": round(p_entail, 4),
        },
        "latency_ms": round((time.perf_counter() - t0) * 1000.0, 2),
    }


@spaces.GPU(duration=8)
def _verify_claim_nli_gpu(premise: str, claim: str) -> dict[str, Any]:
    return _verify_claim_nli_core(premise, claim, force_cpu=False)


def verify_claim_nli(premise: str, claim: str) -> dict[str, Any]:
    """PolicyLens NLI verification (`facebook/bart-large-mnli`)."""
    return _run_with_zerogpu_or_cpu_fallback(
        "facebook/bart-large-mnli",
        GPU_DURATIONS["facebook/bart-large-mnli"],
        _verify_claim_nli_gpu,
        lambda p, c: _verify_claim_nli_core(p, c, force_cpu=True),
        premise,
        claim,
    )


def _summarize_core(clause_text: str, *, force_cpu: bool = False) -> dict[str, Any]:
    _ensure_initialized()
    mid = "google/flan-t5-base"
    pair_obj = _MODELS.get("flan_t5")
    if pair_obj is None:
        return {"model_id": mid, "error": _MODEL_STATES[mid]["error"] or "Model not loaded"}
    tok, mdl = pair_obj
    dev = torch.device("cpu" if force_cpu or not torch.cuda.is_available() else "cuda")
    if next(mdl.parameters()).device != dev:
        mdl.to(dev)
    prompt = f"Summarize this life insurance clause concisely without adding outside facts: {str(clause_text)[:3000]}"
    t0 = time.perf_counter()
    with torch.no_grad():
        inputs = tok(prompt, truncation=True, max_length=256, return_tensors="pt").to(dev)
        out_ids = mdl.generate(**inputs, max_new_tokens=48, do_sample=False, num_beams=1)
        summary = tok.decode(out_ids[0], skip_special_tokens=True).strip()
    if dev.type == "cuda":
        mdl.to("cpu")
    return {
        "model_id": mid,
        "checkpoint": "pretrained",
        "execution_device": dev.type,
        "summary": summary,
        "latency_ms": round((time.perf_counter() - t0) * 1000.0, 2),
    }


@spaces.GPU(duration=10)
def _summarize_gpu(clause_text: str) -> dict[str, Any]:
    return _summarize_core(clause_text, force_cpu=False)


def summarize(clause_text: str) -> dict[str, Any]:
    """Clause summarization (`google/flan-t5-base`)."""
    return _run_with_zerogpu_or_cpu_fallback(
        "google/flan-t5-base",
        GPU_DURATIONS["google/flan-t5-base"],
        _summarize_gpu,
        lambda c: _summarize_core(c, force_cpu=True),
        clause_text,
    )


def _layout_parse_core(
    words_json: str, boxes_json: str, questions_json: str, model_id: str = "", *, force_cpu: bool = False
) -> dict[str, Any]:
    if str(model_id).strip() == "microsoft/layoutlmv3-base":
        return {
            "error": "HTTP 403 Blocked: microsoft/layoutlmv3-base carries cc-by-nc-sa-4.0 non-commercial license.",
            "blocked": True,
        }
    _ensure_initialized()
    mid = "impira/layoutlm-document-qa"
    pair_obj = _MODELS.get("layout_qa")
    if pair_obj is None:
        return {"model_id": mid, "error": _MODEL_STATES[mid]["error"] or "Model not loaded"}
    tok, mdl = pair_obj
    dev = torch.device("cpu" if force_cpu or not torch.cuda.is_available() else "cuda")
    if next(mdl.parameters()).device != dev:
        mdl.to(dev)

    words = [str(w)[:80] for w in (json.loads(words_json) if isinstance(words_json, str) else words_json)[:384]]
    boxes = json.loads(boxes_json) if isinstance(boxes_json, str) else list(boxes_json)[:384]
    questions = [str(q)[:240] for q in (json.loads(questions_json) if isinstance(questions_json, str) else questions_json)[:8]]
    if not words or len(words) != len(boxes):
        return {"model_id": mid, "error": "words and boxes must have equal non-empty length"}
    norm_boxes = [[max(0, min(1000, int(c))) for c in b] for b in boxes if len(b) == 4]
    if len(norm_boxes) != len(words):
        return {"model_id": mid, "error": "Each bbox must contain 4 coordinates [x0,y0,x1,y1]"}

    cls_id = int(tok.cls_token_id if tok.cls_token_id is not None else 0)
    sep_id = int(tok.sep_token_id if tok.sep_token_id is not None else 2)
    extractions: list[dict[str, Any]] = []
    t0 = time.perf_counter()

    for question in questions:
        q_clean = question.strip()
        if not q_clean:
            continue
        q_ids = tok.encode(q_clean, add_special_tokens=False)
        doc_enc = tok(
            words,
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
                input_ids=torch.tensor([input_ids], dtype=torch.long, device=dev),
                bbox=torch.tensor([bbox], dtype=torch.long, device=dev),
                attention_mask=torch.ones((1, len(input_ids)), dtype=torch.long, device=dev),
            )
        mask_t = torch.tensor(doc_mask, dtype=torch.bool)
        s_scores = out.start_logits[0].detach().cpu().masked_fill(~mask_t, -1e9)
        e_scores = out.end_logits[0].detach().cpu().masked_fill(~mask_t, -1e9)
        s_idx = int(torch.argmax(s_scores))
        e_limit = min(len(input_ids), s_idx + 24)
        e_idx = int(torch.argmax(e_scores[s_idx:e_limit]) + s_idx)
        answer = tok.decode(input_ids[s_idx : e_idx + 1], skip_special_tokens=True).strip()
        conf = float(torch.softmax(s_scores, dim=-1)[s_idx] * torch.softmax(e_scores, dim=-1)[e_idx])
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

    if dev.type == "cuda":
        mdl.to("cpu")
    return {
        "model_id": mid,
        "license": "mit",
        "checkpoint": "pretrained",
        "execution_device": dev.type,
        "architecture": "LayoutLMForQuestionAnswering",
        "extractions": extractions,
        "latency_ms": round((time.perf_counter() - t0) * 1000.0, 2),
    }


@spaces.GPU(duration=10)
def _layout_parse_gpu(words_json: str, boxes_json: str, questions_json: str, model_id: str = "") -> dict[str, Any]:
    return _layout_parse_core(words_json, boxes_json, questions_json, model_id, force_cpu=False)


def layout_parse(words_json: str, boxes_json: str, questions_json: str, model_id: str = "") -> dict[str, Any]:
    """Commercial MIT 2D document layout QA (`impira/layoutlm-document-qa`)."""
    if str(model_id).strip() == "microsoft/layoutlmv3-base":
        return {
            "error": "HTTP 403 Blocked: microsoft/layoutlmv3-base carries cc-by-nc-sa-4.0 non-commercial license.",
            "blocked": True,
        }
    return _run_with_zerogpu_or_cpu_fallback(
        "impira/layoutlm-document-qa",
        GPU_DURATIONS["impira/layoutlm-document-qa"],
        _layout_parse_gpu,
        lambda w, b, q, m="": _layout_parse_core(w, b, q, m, force_cpu=True),
        words_json,
        boxes_json,
        questions_json,
        model_id,
    )


def build_demo() -> gr.Blocks:
    with gr.Blocks(title="NaviSuRe Private ML Worker (ZeroGPU)") as demo:
        gr.Markdown(
            "# NaviSuRe Private ML Inference Space\n"
            "Authorized synthetic-evaluation & production model backend (`chvramaraju/navisure-ml-worker`). "
            "Never enter private customer PII in interactive forms."
        )
        # Headless API endpoints consumed by FastAPI `ml_worker_client.py`
        gr.api(health, api_name="health")
        gr.api(embed, api_name="embed")
        gr.api(classify_intent, api_name="classify_intent")
        gr.api(rerank, api_name="rerank")
        gr.api(verify_claim_nli, api_name="verify_claim_nli")
        gr.api(summarize, api_name="summarize")
        gr.api(layout_parse, api_name="layout_parse")

        with gr.Tab("Worker Health"):
            health_btn = gr.Button("Check Live Model & ZeroGPU Quota Status")
            health_out = gr.JSON(label="Health & ZeroGPU Quota")
            health_btn.click(fn=health, inputs=None, outputs=health_out, api_name=False)

        with gr.Tab("Synthetic Smoke Tester"):
            intent_in = gr.Textbox(value="What is the grace period for my synthetic term policy?", label="Synthetic Intent Query")
            intent_btn = gr.Button("Run IndicBERT Intent (CPU)")
            intent_out = gr.JSON(label="Intent Result")
            intent_btn.click(fn=classify_intent, inputs=intent_in, outputs=intent_out, api_name=False)

    return demo


demo = build_demo()

if __name__ == "__main__":
    demo.launch(server_name="0.0.0.0", server_port=int(os.getenv("PORT", "7860")))
