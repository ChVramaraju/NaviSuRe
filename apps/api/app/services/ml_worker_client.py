"""Bounded HTTP/Gradio client to NaviSuRe ML Worker (REST or HF Private ZeroGPU Space).

Non-negotiable engineering boundaries:
- Never replaces deterministic financial arithmetic or hard suitability rules.
- Never relaxes PolicyLens citation/human-review requirements.
- Never fabricates inference outputs or silently claims success when offline or quota-exhausted.
- Tracks shared 300 GPU-seconds/day ZeroGPU quota across GPU-dependent models and bounds
  concurrency/queueing so Railway Free/Trial stays well inside its 1 GB RAM envelope.
"""

from __future__ import annotations

import asyncio
import json
import secrets
import threading
import time
from dataclasses import dataclass, field
from datetime import UTC, datetime, timedelta
from typing import Any

import httpx

from app.core.config import is_trusted_hf_space_url

_ML_TIMEOUT = httpx.Timeout(timeout=65.0, connect=3.0)
_HEALTH_TIMEOUT = httpx.Timeout(timeout=6.0, connect=2.5)

CANONICAL_MODEL_STATES: tuple[str, ...] = (
    "registered",
    "configured",
    "loading",
    "ready",
    "healthy",
    "degraded",
    "quota_exhausted",
    "unavailable",
    "not_deployed",
)

# Declared ZeroGPU reservation seconds per model call (0.0 = CPU-resident on Space).
MODEL_GPU_RESERVATION_SECONDS: dict[str, float] = {
    "sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2": 0.0,
    "ai4bharat/IndicBERTv2-MLM-only": 0.0,
    "BAAI/bge-reranker-base": 5.0,
    "facebook/bart-large-mnli": 8.0,
    "google/flan-t5-base": 10.0,
    "impira/layoutlm-document-qa": 10.0,
}

_PATH_TO_GRADIO_API: dict[str, str] = {
    "/health": "health",
    "/v1/embed": "embed",
    "/v1/rerank": "rerank",
    "/v1/verify-claim-nli": "verify_claim_nli",
    "/v1/summarize": "summarize",
    "/v1/classify-intent": "classify_intent",
    "/v1/layout-parse": "layout_parse",
}

_PATH_TO_MODEL_ID: dict[str, str] = {
    "/v1/embed": "sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2",
    "/v1/rerank": "BAAI/bge-reranker-base",
    "/v1/verify-claim-nli": "facebook/bart-large-mnli",
    "/v1/summarize": "google/flan-t5-base",
    "/v1/classify-intent": "ai4bharat/IndicBERTv2-MLM-only",
    "/v1/layout-parse": "impira/layoutlm-document-qa",
}


def _utc_now_iso() -> str:
    return datetime.now(UTC).isoformat()


def _next_quota_reset_iso() -> str:
    now = datetime.now(UTC)
    tomorrow = (now + timedelta(days=1)).replace(hour=0, minute=0, second=0, microsecond=0)
    return tomorrow.isoformat()


@dataclass
class ModelRuntimeTelemetry:
    model_id: str
    status: str = "registered"
    compute_tier: str = "cpu"
    last_healthcheck_at: str | None = None
    last_inference_at: str | None = None
    last_latency_ms: float | None = None
    last_error: str | None = None
    checkpoint_provenance: str | None = None


@dataclass
class ZeroGpuQuotaSnapshot:
    daily_limit_seconds: float = 300.0
    used_seconds: float = 0.0
    remaining_seconds: float = 300.0
    exhausted: bool = False
    reset_at: str = field(default_factory=_next_quota_reset_iso)
    last_exhausted_reason: str | None = None


class MLWorkerRuntimeLedger:
    """Thread-safe shared ZeroGPU quota ledger + bounded concurrency/queue coordinator."""

    def __init__(self, daily_limit_seconds: float = 300.0, max_concurrency: int = 4) -> None:
        self._lock = threading.Lock()
        self._daily_limit = float(daily_limit_seconds)
        self._used_seconds = 0.0
        self._reset_day = datetime.now(UTC).date()
        self._exhausted_override = False
        self._last_exhausted_reason: str | None = None
        self._max_concurrency = max(1, int(max_concurrency))
        self._semaphores: dict[int, asyncio.Semaphore] = {}
        self._worker_status: str = "not_deployed"
        self._worker_error: str | None = None
        self._last_probe_at: str | None = None
        self._last_health_payload: dict[str, Any] | None = None
        self._models: dict[str, ModelRuntimeTelemetry] = {
            mid: ModelRuntimeTelemetry(
                model_id=mid,
                compute_tier="zero_gpu" if sec > 0 else "cpu",
            )
            for mid, sec in MODEL_GPU_RESERVATION_SECONDS.items()
        }

    def _roll_day_if_needed_locked(self) -> None:
        today = datetime.now(UTC).date()
        if today != self._reset_day:
            self._reset_day = today
            self._used_seconds = 0.0
            self._exhausted_override = False
            self._last_exhausted_reason = None

    def get_semaphore(self) -> asyncio.Semaphore:
        loop_id = id(asyncio.get_running_loop())
        with self._lock:
            sem = self._semaphores.get(loop_id)
            if sem is None:
                sem = asyncio.Semaphore(self._max_concurrency)
                self._semaphores[loop_id] = sem
            return sem

    def can_reserve_gpu(self, model_id: str) -> tuple[bool, ZeroGpuQuotaSnapshot]:
        duration = MODEL_GPU_RESERVATION_SECONDS.get(model_id, 0.0)
        with self._lock:
            self._roll_day_if_needed_locked()
            snap = self._snapshot_locked()
            if duration <= 0.0:
                return True, snap
            if snap.exhausted or snap.remaining_seconds < duration:
                self._exhausted_override = True
                if not self._last_exhausted_reason:
                    self._last_exhausted_reason = (
                        f"Shared ZeroGPU daily budget insufficient for {model_id} "
                        f"({duration:.0f}s needed, {snap.remaining_seconds:.1f}s remaining)."
                    )
                return False, self._snapshot_locked()
            return True, snap

    def record_gpu_reservation(self, model_id: str) -> ZeroGpuQuotaSnapshot:
        duration = MODEL_GPU_RESERVATION_SECONDS.get(model_id, 0.0)
        with self._lock:
            self._roll_day_if_needed_locked()
            if duration > 0.0:
                self._used_seconds = min(self._daily_limit, self._used_seconds + duration)
                if self._used_seconds >= self._daily_limit:
                    self._exhausted_override = True
            return self._snapshot_locked()

    def mark_quota_exhausted(self, model_id: str, reason: str) -> ZeroGpuQuotaSnapshot:
        with self._lock:
            self._roll_day_if_needed_locked()
            self._exhausted_override = True
            self._used_seconds = self._daily_limit
            self._last_exhausted_reason = reason[:300]
            rec = self._models.get(model_id)
            if rec is not None:
                rec.status = "quota_exhausted"
                rec.last_error = reason[:300]
            return self._snapshot_locked()

    def sync_server_quota(self, server_quota: dict[str, Any]) -> None:
        with self._lock:
            self._roll_day_if_needed_locked()
            raw_limit = server_quota.get("daily_limit_seconds")
            if isinstance(raw_limit, int | float) and raw_limit > 0:
                self._daily_limit = float(raw_limit)
            raw_used = server_quota.get("used_seconds")
            if isinstance(raw_used, int | float) and raw_used >= 0:
                self._used_seconds = max(self._used_seconds, min(self._daily_limit, float(raw_used)))
            if bool(server_quota.get("exhausted")):
                self._exhausted_override = True

    def record_inference_outcome(
        self,
        model_id: str,
        *,
        status: str,
        latency_ms: float | None = None,
        error: str | None = None,
        checkpoint_provenance: str | None = None,
    ) -> None:
        with self._lock:
            rec = self._models.setdefault(model_id, ModelRuntimeTelemetry(model_id=model_id))
            rec.status = status
            rec.last_inference_at = _utc_now_iso()
            if latency_ms is not None:
                rec.last_latency_ms = round(latency_ms, 2)
            rec.last_error = error[:300] if error else None
            if checkpoint_provenance:
                rec.checkpoint_provenance = checkpoint_provenance

    def record_probe_outcome(
        self,
        *,
        worker_status: str,
        payload: dict[str, Any] | None = None,
        error: str | None = None,
    ) -> None:
        with self._lock:
            now = _utc_now_iso()
            self._last_probe_at = now
            self._worker_status = worker_status
            self._worker_error = error[:300] if error else None
            if payload is not None:
                self._last_health_payload = payload
                raw_quota = payload.get("zerogpu_quota")
                if isinstance(raw_quota, dict):
                    raw_limit = raw_quota.get("daily_limit_seconds")
                    if isinstance(raw_limit, int | float) and raw_limit > 0:
                        self._daily_limit = float(raw_limit)
                    raw_used = raw_quota.get("used_seconds")
                    if isinstance(raw_used, int | float) and raw_used >= 0:
                        self._used_seconds = max(
                            self._used_seconds, min(self._daily_limit, float(raw_used))
                        )
                    if bool(raw_quota.get("exhausted")):
                        self._exhausted_override = True
                per_model = payload.get("model_statuses")
                if isinstance(per_model, dict):
                    for mid, info in per_model.items():
                        rec = self._models.setdefault(mid, ModelRuntimeTelemetry(model_id=mid))
                        rec.last_healthcheck_at = now
                        if isinstance(info, dict):
                            st = str(info.get("status") or "ready").lower()
                            mapped = st if st in CANONICAL_MODEL_STATES else "degraded"
                            if info.get("compute_tier"):
                                rec.compute_tier = str(info["compute_tier"])
                            if info.get("checkpoint_provenance"):
                                rec.checkpoint_provenance = str(info["checkpoint_provenance"])
                            # Preserve fresher runtime failure state rather than masking it with startup "ready".
                            if (
                                mapped == "ready"
                                and rec.status in {"degraded", "unavailable", "quota_exhausted"}
                                and rec.last_inference_at
                            ):
                                pass
                            else:
                                rec.status = mapped
                                rec.last_error = (
                                    str(info["error"])[:300] if info.get("error") else None
                                )
                        elif isinstance(info, str):
                            rec.status = info if info in CANONICAL_MODEL_STATES else "degraded"
            else:
                for rec in self._models.values():
                    rec.last_healthcheck_at = now
                    if worker_status in {"not_deployed", "unavailable", "degraded", "quota_exhausted"}:
                        rec.status = worker_status
                        rec.last_error = self._worker_error

    def _snapshot_locked(self) -> ZeroGpuQuotaSnapshot:
        remaining = max(0.0, self._daily_limit - self._used_seconds)
        exhausted = self._exhausted_override or remaining <= 0.0
        return ZeroGpuQuotaSnapshot(
            daily_limit_seconds=round(self._daily_limit, 2),
            used_seconds=round(self._used_seconds, 2),
            remaining_seconds=round(remaining, 2),
            exhausted=exhausted,
            reset_at=_next_quota_reset_iso(),
            last_exhausted_reason=self._last_exhausted_reason,
        )

    def get_snapshot(self) -> dict[str, Any]:
        with self._lock:
            self._roll_day_if_needed_locked()
            q = self._snapshot_locked()
            return {
                "worker_status": self._worker_status,
                "worker_error": self._worker_error,
                "last_probe_at": self._last_probe_at,
                "zerogpu_quota": {
                    "daily_limit_seconds": q.daily_limit_seconds,
                    "used_seconds": q.used_seconds,
                    "remaining_seconds": q.remaining_seconds,
                    "exhausted": q.exhausted,
                    "reset_at": q.reset_at,
                    "last_exhausted_reason": q.last_exhausted_reason,
                },
                "models": {
                    mid: {
                        "status": rec.status,
                        "compute_tier": rec.compute_tier,
                        "last_healthcheck_at": rec.last_healthcheck_at,
                        "last_inference_at": rec.last_inference_at,
                        "last_latency_ms": rec.last_latency_ms,
                        "last_error": rec.last_error,
                        "checkpoint_provenance": rec.checkpoint_provenance,
                    }
                    for mid, rec in self._models.items()
                },
            }

    def reset_for_tests(self, daily_limit_seconds: float = 300.0) -> None:
        with self._lock:
            self._daily_limit = float(daily_limit_seconds)
            self._used_seconds = 0.0
            self._exhausted_override = False
            self._last_exhausted_reason = None
            self._worker_status = "not_deployed"
            self._worker_error = None
            self._last_probe_at = None
            self._last_health_payload = None
            self._semaphores.clear()
            for mid, sec in MODEL_GPU_RESERVATION_SECONDS.items():
                self._models[mid] = ModelRuntimeTelemetry(
                    model_id=mid,
                    compute_tier="zero_gpu" if sec > 0 else "cpu",
                )


_RUNTIME_LEDGER = MLWorkerRuntimeLedger()


def get_ml_runtime_snapshot() -> dict[str, Any]:
    """Return shared ZeroGPU quota + per-model runtime telemetry snapshot."""
    return _RUNTIME_LEDGER.get_snapshot()


def reset_ml_runtime_ledger_for_tests(daily_limit_seconds: float = 300.0) -> None:
    """Reset runtime ledger in isolated unit tests."""
    _RUNTIME_LEDGER.reset_for_tests(daily_limit_seconds=daily_limit_seconds)


def _is_hf_gradio_url(base_url: str, mode: str = "auto") -> bool:
    norm_mode = mode.strip().lower()
    if norm_mode == "rest":
        return False
    if norm_mode in {"auto", "hf_gradio"}:
        return is_trusted_hf_space_url(base_url)
    return False


def _build_headers(hf_token: str, request_id: str) -> dict[str, str]:
    headers = {
        "Content-Type": "application/json",
        "X-Request-ID": request_id,
    }
    tok = hf_token.strip()
    if tok:
        headers["Authorization"] = f"Bearer {tok}"
    return headers


def _looks_like_quota_error(status_code: int | None, body_text: str) -> bool:
    if status_code == 429:
        return True
    low = body_text.lower()
    return (
        "exceeded your gpu quota" in low
        or "zerogpu quota" in low
        or "quota_exhausted" in low
        or "daily gpu quota" in low
    )


def _parse_gradio_sse_response(raw_sse: str) -> tuple[dict[str, object] | None, str | None]:
    """Parse Gradio /gradio_api/call/<api_name>/<event_id> SSE stream payload."""
    last_event = ""
    last_data = ""
    for line in raw_sse.splitlines():
        if line.startswith("event:"):
            last_event = line.split(":", 1)[1].strip()
        elif line.startswith("data:"):
            last_data = line.split(":", 1)[1].strip()
            if last_event == "complete":
                try:
                    parsed = json.loads(last_data)
                    if isinstance(parsed, list) and parsed:
                        first = parsed[0]
                        if isinstance(first, dict):
                            return first, None
                        if isinstance(first, str):
                            nested = json.loads(first)
                            if isinstance(nested, dict):
                                return nested, None
                    elif isinstance(parsed, dict):
                        return parsed, None
                except json.JSONDecodeError as exc:
                    return None, f"Invalid Gradio JSON payload: {exc}"
            elif last_event == "error":
                return None, f"Gradio Space error: {last_data[:300]}"
    if last_event == "error":
        return None, f"Gradio Space error: {last_data[:300]}"
    return None, "Incomplete Gradio SSE response (no complete event)."


async def _invoke_gradio_api(
    client: httpx.AsyncClient,
    root: str,
    api_name: str,
    data_args: list[object],
    headers: dict[str, str],
) -> tuple[dict[str, object] | None, int | None, str | None]:
    """Invoke a Gradio 5 `/gradio_api/call/<api_name>` endpoint and read SSE completion."""
    post_resp = await client.post(
        f"{root}/gradio_api/call/{api_name}",
        json={"data": data_args},
        headers=headers,
    )
    if post_resp.status_code != 200:
        return None, post_resp.status_code, post_resp.text[:300]

    post_json = post_resp.json()
    event_id = str(post_json.get("event_id") or "").strip() if isinstance(post_json, dict) else ""
    if not event_id:
        return None, post_resp.status_code, "Gradio POST did not return event_id."

    sse_resp = await client.get(
        f"{root}/gradio_api/call/{api_name}/{event_id}",
        headers={k: v for k, v in headers.items() if k != "Content-Type"},
    )
    if sse_resp.status_code != 200:
        return None, sse_resp.status_code, sse_resp.text[:300]
    parsed, err = _parse_gradio_sse_response(sse_resp.text)
    return parsed, sse_resp.status_code, err


def _gradio_data_for_path(path: str, payload: dict[str, object]) -> list[object]:
    if path == "/v1/embed":
        return [json.dumps(payload.get("texts") or [])]
    if path == "/v1/rerank":
        return [str(payload.get("query") or ""), json.dumps(payload.get("passages") or [])]
    if path == "/v1/verify-claim-nli":
        return [str(payload.get("premise") or ""), str(payload.get("claim") or "")]
    if path == "/v1/summarize":
        return [str(payload.get("clause_text") or "")]
    if path == "/v1/classify-intent":
        return [str(payload.get("text") or "")]
    if path == "/v1/layout-parse":
        return [
            json.dumps(payload.get("words") or []),
            json.dumps(payload.get("boxes") or []),
            json.dumps(payload.get("questions") or []),
            str(payload.get("model_id") or ""),
        ]
    return [json.dumps(payload)]


async def probe_ml_worker_health(
    base_url: str,
    *,
    hf_token: str = "",
    mode: str = "auto",
    timeout_seconds: float = 6.0,
) -> dict[str, Any] | None:
    """Probe ML worker health (REST `/health` or HF Gradio `/gradio_api/call/health`).

    Records honest worker/model lifecycle states without fabricating healthy results.
    """
    root = base_url.strip().rstrip("/")
    if not root:
        _RUNTIME_LEDGER.record_probe_outcome(worker_status="not_deployed", error="ML_WORKER_URL unset")
        return None

    is_gradio = _is_hf_gradio_url(root, mode)
    req_id = f"ml-health-{secrets.token_hex(4)}"
    headers = _build_headers(hf_token, req_id)
    timeout = httpx.Timeout(timeout=timeout_seconds, connect=min(3.0, timeout_seconds))

    for attempt in range(2):
        try:
            async with httpx.AsyncClient(trust_env=False, timeout=timeout) as client:
                if is_gradio:
                    parsed, sc, err = await _invoke_gradio_api(client, root, "health", [], headers)
                else:
                    resp = await client.get(f"{root}/health", headers=headers)
                    sc = resp.status_code
                    if sc == 200:
                        raw = resp.json()
                        parsed = raw if isinstance(raw, dict) else {"status": "ok"}
                        err = None
                    else:
                        parsed = None
                        err = resp.text[:300]

            if parsed is not None:
                worker_st = str(parsed.get("worker_status") or parsed.get("status") or "ok").lower()
                mapped_st = (
                    "healthy"
                    if worker_st in {"ok", "healthy"}
                    else (worker_st if worker_st in CANONICAL_MODEL_STATES else "degraded")
                )
                _RUNTIME_LEDGER.record_probe_outcome(worker_status=mapped_st, payload=parsed)
                return parsed

            if sc in {401, 403}:
                msg = (
                    f"Authentication failed probing ML worker (HTTP {sc}); "
                    "check ML_WORKER_API_KEY (or HF_TOKEN for private HF Space)."
                )
                _RUNTIME_LEDGER.record_probe_outcome(worker_status="configured", error=msg)
                return None

            if _looks_like_quota_error(sc, err or ""):
                _RUNTIME_LEDGER.mark_quota_exhausted(
                    "facebook/bart-large-mnli", err or "ZeroGPU quota exhausted"
                )
                _RUNTIME_LEDGER.record_probe_outcome(worker_status="quota_exhausted", error=err)
                return None

            if sc in {502, 503, 504} and attempt == 0:
                _RUNTIME_LEDGER.record_probe_outcome(
                    worker_status="loading",
                    error=f"Worker cold-start/wake (HTTP {sc}); retrying...",
                )
                await asyncio.sleep(0.5)
                continue

            _RUNTIME_LEDGER.record_probe_outcome(
                worker_status="loading" if sc in {502, 503} else "unavailable",
                error=err or f"HTTP {sc}",
            )
            return None
        except httpx.TimeoutException:
            if attempt == 0:
                _RUNTIME_LEDGER.record_probe_outcome(
                    worker_status="loading",
                    error="Timeout probing ML worker (possible Space cold start).",
                )
                await asyncio.sleep(0.4)
                continue
            _RUNTIME_LEDGER.record_probe_outcome(
                worker_status="unavailable",
                error="Timed out connecting to ML worker.",
            )
            return None
        except Exception as exc:  # noqa: BLE001
            _RUNTIME_LEDGER.record_probe_outcome(
                worker_status="unavailable",
                error=f"ML worker unreachable: {type(exc).__name__}",
            )
            return None
    return None


async def _post_worker_json(
    base_url: str,
    path: str,
    payload: dict[str, object],
    *,
    hf_token: str = "",
    mode: str = "auto",
    timeout_seconds: float = 65.0,
    max_retries: int = 1,
    queue_wait_seconds: float = 3.0,
) -> dict[str, object] | None:
    """Shared bounded POST helper supporting both REST ML worker and HF Gradio ZeroGPU Spaces."""
    root = base_url.strip().rstrip("/")
    if not root:
        return None

    model_id = _PATH_TO_MODEL_ID.get(path, "unknown-model")
    can_run, _quota = _RUNTIME_LEDGER.can_reserve_gpu(model_id)
    if not can_run:
        _RUNTIME_LEDGER.record_inference_outcome(
            model_id,
            status="quota_exhausted",
            error="ZeroGPU daily 300s quota exhausted or insufficient remaining reservation.",
        )
        return None

    sem = _RUNTIME_LEDGER.get_semaphore()
    try:
        await asyncio.wait_for(sem.acquire(), timeout=max(0.2, queue_wait_seconds))
    except TimeoutError:
        _RUNTIME_LEDGER.record_inference_outcome(
            model_id,
            status="degraded",
            error="Bounded worker request queue saturated.",
        )
        return None

    is_gradio = _is_hf_gradio_url(root, mode)
    api_name = _PATH_TO_GRADIO_API.get(path, path.strip("/"))
    req_id = f"ml-{secrets.token_hex(6)}"
    headers = _build_headers(hf_token, req_id)
    timeout = httpx.Timeout(timeout=timeout_seconds, connect=3.0)

    try:
        for attempt in range(max(0, max_retries) + 1):
            t0 = time.perf_counter()
            try:
                async with httpx.AsyncClient(trust_env=False, timeout=timeout) as client:
                    if is_gradio:
                        data, sc, err = await _invoke_gradio_api(
                            client, root, api_name, _gradio_data_for_path(path, payload), headers
                        )
                    else:
                        resp = await client.post(f"{root}{path}", json=payload, headers=headers)
                        sc = resp.status_code
                        if sc == 200:
                            raw = resp.json()
                            data = raw if isinstance(raw, dict) else None
                            err = None if data is not None else "Non-object JSON payload"
                        else:
                            data = None
                            err = resp.text[:300]

                elapsed_ms = (time.perf_counter() - t0) * 1000.0
                if data is not None:
                    if bool(data.get("quota_exhausted")):
                        _RUNTIME_LEDGER.mark_quota_exhausted(
                            model_id, str(data.get("error") or "ZeroGPU quota exhausted")
                        )
                        return None
                    if isinstance(data.get("zerogpu_quota"), dict):
                        _RUNTIME_LEDGER.sync_server_quota(data["zerogpu_quota"])  # type: ignore[arg-type]
                    if not data.get("zerogpu_fallback_reason") and data.get("execution_device") != "cpu":
                        _RUNTIME_LEDGER.record_gpu_reservation(model_id)
                    _RUNTIME_LEDGER.record_inference_outcome(
                        model_id,
                        status="healthy",
                        latency_ms=elapsed_ms,
                        checkpoint_provenance=(
                            str(data.get("checkpoint")) if data.get("checkpoint") else None
                        ),
                    )
                    return data

                err_str = err or f"HTTP {sc}"
                if _looks_like_quota_error(sc, err_str):
                    _RUNTIME_LEDGER.mark_quota_exhausted(model_id, err_str)
                    return None

                if sc in {502, 503, 504} and attempt < max_retries:
                    _RUNTIME_LEDGER.record_inference_outcome(
                        model_id, status="loading", error=f"Cold-start HTTP {sc}; retrying..."
                    )
                    await asyncio.sleep(0.5 * (attempt + 1))
                    continue

                if sc in {401, 403}:
                    _RUNTIME_LEDGER.record_inference_outcome(
                        model_id, status="configured", error=f"Auth error HTTP {sc}"
                    )
                    return None

                _RUNTIME_LEDGER.record_inference_outcome(
                    model_id,
                    status="degraded" if sc and sc < 500 else "unavailable",
                    latency_ms=elapsed_ms,
                    error=err_str,
                )
                return None
            except httpx.TimeoutException:
                if attempt < max_retries:
                    _RUNTIME_LEDGER.record_inference_outcome(
                        model_id, status="loading", error="Worker request timed out; retrying..."
                    )
                    await asyncio.sleep(0.5 * (attempt + 1))
                    continue
                _RUNTIME_LEDGER.record_inference_outcome(
                    model_id, status="unavailable", error="ML worker inference timed out."
                )
                return None
            except Exception as exc:  # noqa: BLE001
                _RUNTIME_LEDGER.record_inference_outcome(
                    model_id,
                    status="unavailable",
                    error=f"ML worker transport error: {type(exc).__name__}",
                )
                return None
        return None
    finally:
        sem.release()


async def classify_intent_via_worker(
    base_url: str, text: str, *, hf_token: str = "", mode: str = "auto"
) -> dict[str, object] | None:
    """Call fine-tuned IndicBERTv2 intent classifier on the ML inference worker."""
    if len(text.strip()) < 2:
        return None
    return await _post_worker_json(
        base_url, "/v1/classify-intent", {"text": text[:1000]}, hf_token=hf_token, mode=mode
    )


async def verify_claim_nli_via_worker(
    base_url: str, premise: str, claim: str, *, hf_token: str = "", mode: str = "auto"
) -> dict[str, object] | None:
    """Call BART-large-MNLI NLI verification endpoint when evidence excerpts are available."""
    if len(premise.strip()) < 5 or len(claim.strip()) < 5:
        return None
    return await _post_worker_json(
        base_url,
        "/v1/verify-claim-nli",
        {"premise": premise[:3000], "claim": claim[:1000]},
        hf_token=hf_token,
        mode=mode,
    )


async def summarize_clause_via_worker(
    base_url: str, clause_text: str, *, hf_token: str = "", mode: str = "auto"
) -> dict[str, object] | None:
    """Call Flan-T5-base plain-language summarization helper on the ML inference worker."""
    if len(clause_text.strip()) < 10:
        return None
    return await _post_worker_json(
        base_url,
        "/v1/summarize",
        {"clause_text": clause_text[:3000]},
        hf_token=hf_token,
        mode=mode,
    )


async def rerank_passages_via_worker(
    base_url: str, query: str, passages: list[str], *, hf_token: str = "", mode: str = "auto"
) -> dict[str, object] | None:
    """Call BAAI/bge-reranker-base post-filter ranking ONLY on hard-filter-approved items."""
    if len(query.strip()) < 2 or not passages:
        return None
    return await _post_worker_json(
        base_url,
        "/v1/rerank",
        {"query": query[:1000], "passages": [p[:1500] for p in passages[:32]]},
        hf_token=hf_token,
        mode=mode,
    )


async def embed_texts_via_worker(
    base_url: str, texts: list[str], *, hf_token: str = "", mode: str = "auto"
) -> dict[str, object] | None:
    """Call fine-tuned MiniLM 384-d semantic embedding endpoint for pgvector storage/retrieval."""
    clean_texts = [t[:1500] for t in texts[:64] if t and t.strip()]
    if not clean_texts:
        return None
    return await _post_worker_json(
        base_url, "/v1/embed", {"texts": clean_texts}, hf_token=hf_token, mode=mode
    )


async def extract_layout_qa_via_worker(
    base_url: str,
    words: list[str],
    boxes: list[list[int]],
    questions: list[str],
    *,
    hf_token: str = "",
    mode: str = "auto",
) -> dict[str, object] | None:
    """Call MIT-licensed `impira/layoutlm-document-qa` for 2D bounding-box field extraction."""
    if not words or len(words) != len(boxes) or not questions:
        return None
    return await _post_worker_json(
        base_url,
        "/v1/layout-parse",
        {
            "words": [w[:80] for w in words[:384]],
            "boxes": boxes[:384],
            "questions": [q[:240] for q in questions[:8]],
        },
        hf_token=hf_token,
        mode=mode,
    )


async def enhance_parsed_policy_sections_via_worker(
    base_url: str,
    mime_type: str,
    raw_bytes: bytes,
    sections: list[object],
    *,
    hf_token: str = "",
    mode: str = "auto",
) -> tuple[dict[int, str], dict[str, object] | None]:
    """Run LayoutLM-QA + Flan-T5 plain-language enrichment without altering verbatim wording."""
    summaries_by_idx: dict[int, str] = {}
    layout_qa_res: dict[str, object] | None = None
    if not base_url.strip() or not sections:
        return summaries_by_idx, layout_qa_res

    layout_note = ""
    if mime_type == "application/pdf":
        from navisure_docintel import extract_pdf_layout_words_boxes

        words, boxes = extract_pdf_layout_words_boxes(raw_bytes)
        if words and boxes:
            layout_qa_res = await extract_layout_qa_via_worker(
                base_url,
                words,
                boxes,
                [
                    "What is the grace period?",
                    "What is the waiting period?",
                    "What is the sum assured?",
                ],
                hf_token=hf_token,
                mode=mode,
            )
            # Accept canonical worker key `extractions` as well as legacy `answers`.
            raw_answers = None
            if isinstance(layout_qa_res, dict):
                raw_answers = (
                    layout_qa_res.get("extractions")
                    if layout_qa_res.get("extractions") is not None
                    else layout_qa_res.get("answers")
                )
            answers: list[Any] = raw_answers if isinstance(raw_answers, list) else []
            extracted_bits = [
                f"{item.get('question')} -> {item.get('answer')}"
                for item in answers
                if isinstance(item, dict)
                and str(item.get("answer") or "").strip()
                and float(item.get("confidence") or 0.0) >= 0.45
            ]
            if extracted_bits:
                layout_note = (
                    " [LayoutLM-QA (MIT, verify against PDF): "
                    + "; ".join(extracted_bits[:3])
                    + "]"
                )

    for idx, sec in enumerate(sections[:3]):
        s_idx = int(getattr(sec, "section_index", idx))
        verb = str(getattr(sec, "verbatim_wording", ""))
        base_sum = str(getattr(sec, "plain_language_summary", ""))
        flan = await summarize_clause_via_worker(base_url, verb, hf_token=hf_token, mode=mode)
        ml_sum = str(flan.get("summary") or "").strip() if isinstance(flan, dict) else ""
        updated = (
            f"[Flan-T5 Advisory Summary — policy wording governs] {ml_sum}"
            if ml_sum
            else base_sum
        )
        if idx == 0 and layout_note:
            updated = f"{updated}{layout_note}".strip()
        if updated != base_sum:
            summaries_by_idx[s_idx] = updated

    if not summaries_by_idx and layout_note:
        first_idx = int(getattr(sections[0], "section_index", 0))
        first_base = str(getattr(sections[0], "plain_language_summary", ""))
        summaries_by_idx[first_idx] = f"{first_base}{layout_note}".strip()

    return summaries_by_idx, layout_qa_res
