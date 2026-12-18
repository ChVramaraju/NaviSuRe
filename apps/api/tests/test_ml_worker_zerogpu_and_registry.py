"""Tests for production ML config, LayoutLM extractions fix, HF Gradio ZeroGPU client, and 9-state Admin telemetry."""

from __future__ import annotations

import json
from unittest.mock import patch

import httpx

from app.core.config import Settings
from app.core.database import dispose_all_engines
from app.main import create_app
from app.services.ml_worker_client import (
    CANONICAL_MODEL_STATES,
    classify_intent_via_worker,
    embed_texts_via_worker,
    enhance_parsed_policy_sections_via_worker,
    extract_layout_qa_via_worker,
    get_ml_runtime_snapshot,
    probe_ml_worker_health,
    rerank_passages_via_worker,
    reset_ml_runtime_ledger_for_tests,
    summarize_clause_via_worker,
    verify_claim_nli_via_worker,
)
from conftest import mint_test_jwt, psql_exec


def test_production_config_never_leaks_localhost_ml_worker() -> None:
    prod_unset = Settings(app_env="production", ml_worker_url="")
    assert prod_unset.effective_ml_worker_url == ""

    prod_localhost = Settings(app_env="production", ml_worker_url="http://127.0.0.1:58002")
    assert prod_localhost.effective_ml_worker_url == ""

    prod_space = Settings(
        app_env="production",
        ml_worker_url="https://chvramaraju-navisure-ml-worker.hf.space/",
    )
    assert prod_space.effective_ml_worker_url == "https://chvramaraju-navisure-ml-worker.hf.space"
    assert prod_space.is_hf_space_worker is True


async def test_layoutlm_extractions_key_and_gradio_zerogpu_sse_flow() -> None:
    reset_ml_runtime_ledger_for_tests(300.0)
    seen_auth_headers: list[str] = []

    def _gradio_handler(request: httpx.Request) -> httpx.Response:
        seen_auth_headers.append(request.headers.get("authorization", ""))
        path = request.url.path
        if request.method == "POST" and path.startswith("/gradio_api/call/"):
            api_name = path.split("/")[-1]
            return httpx.Response(200, json={"event_id": f"evt-{api_name}"})

        if request.method == "GET" and path.startswith("/gradio_api/call/"):
            parts = path.split("/")
            api_name = parts[-2]
            payload_by_api: dict[str, dict[str, object]] = {
                "health": {
                    "status": "ok",
                    "worker_status": "healthy",
                    "deployed_commercial_models": [
                        "sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2",
                        "ai4bharat/IndicBERTv2-MLM-only",
                        "BAAI/bge-reranker-base",
                        "facebook/bart-large-mnli",
                        "google/flan-t5-base",
                        "impira/layoutlm-document-qa",
                    ],
                    "resident_models": ["minilm", "indicbert_intent", "reranker", "bart_mnli", "flan_t5", "layout_qa"],
                    "model_statuses": {
                        "sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2": {"status": "healthy", "compute_tier": "cpu", "loaded": True},
                        "ai4bharat/IndicBERTv2-MLM-only": {"status": "healthy", "compute_tier": "cpu", "loaded": True},
                        "BAAI/bge-reranker-base": {"status": "ready", "compute_tier": "zero_gpu", "loaded": True},
                        "facebook/bart-large-mnli": {"status": "ready", "compute_tier": "zero_gpu", "loaded": True},
                        "google/flan-t5-base": {"status": "ready", "compute_tier": "zero_gpu", "loaded": True},
                        "impira/layoutlm-document-qa": {"status": "ready", "compute_tier": "zero_gpu", "loaded": True},
                    },
                    "zerogpu_quota": {"daily_limit_seconds": 300.0, "used_seconds": 0.0, "remaining_seconds": 300.0, "exhausted": False},
                },
                "embed": {
                    "model_id": "sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2",
                    "checkpoint": "fine_tuned_synthetic_domain",
                    "dimension": 384,
                    "embeddings": [[0.1] * 384],
                },
                "classify_intent": {
                    "model_id": "ai4bharat/IndicBERTv2-MLM-only",
                    "checkpoint": "indicbert-intent-ft (fine_tuned_synthetic_domain)",
                    "intent": "policy_auditor",
                    "confidence": 0.91,
                },
                "rerank": {
                    "model_id": "BAAI/bge-reranker-base",
                    "ranked": [{"index": 0, "passage": "Term plan A", "score": 3.2}],
                },
                "verify_claim_nli": {
                    "model_id": "facebook/bart-large-mnli",
                    "verdict": "supported",
                    "probabilities": {"contradiction": 0.02, "neutral": 0.05, "entailment": 0.93},
                },
                "summarize": {
                    "model_id": "google/flan-t5-base",
                    "summary": "30-day grace window applies.",
                },
                "layout_parse": {
                    "model_id": "impira/layoutlm-document-qa",
                    "extractions": [
                        {"question": "What is the grace period?", "answer": "30 days", "confidence": 0.88, "bbox": [10, 20, 80, 40]}
                    ],
                },
            }
            sse = f"event: complete\ndata: {json.dumps([payload_by_api[api_name]])}\n\n"
            return httpx.Response(200, text=sse)
        return httpx.Response(404)

    transport = httpx.MockTransport(_gradio_handler)
    real_async_client = httpx.AsyncClient

    def _patched_client(*args: object, **kwargs: object) -> httpx.AsyncClient:
        kwargs["transport"] = transport
        kwargs.pop("trust_env", None)
        return real_async_client(**kwargs)  # type: ignore[arg-type]

    space_url = "https://chvramaraju-navisure-ml-worker.hf.space"
    with patch("app.services.ml_worker_client.httpx.AsyncClient", side_effect=_patched_client):
        h = await probe_ml_worker_health(space_url, hf_token="hf_test_secret")
        assert h is not None and h["status"] == "ok"

        emb = await embed_texts_via_worker(space_url, ["synthetic grace period clause"], hf_token="hf_test_secret")
        assert emb is not None and emb["dimension"] == 384

        intent = await classify_intent_via_worker(space_url, "check synthetic policy wording", hf_token="hf_test_secret")
        assert intent is not None and intent["intent"] == "policy_auditor"

        rk = await rerank_passages_via_worker(space_url, "term cover", ["Term plan A"], hf_token="hf_test_secret")
        assert rk is not None and rk["ranked"][0]["index"] == 0

        nli = await verify_claim_nli_via_worker(space_url, "Grace period is 30 days.", "Grace period is 30 days.", hf_token="hf_test_secret")
        assert nli is not None and nli["verdict"] == "supported"

        sm = await summarize_clause_via_worker(space_url, "A thirty day grace period is provided on annual renewals.", hf_token="hf_test_secret")
        assert sm is not None and sm["summary"] == "30-day grace window applies."

        lq = await extract_layout_qa_via_worker(
            space_url, ["Grace", "Period", "30", "days"], [[10, 10, 20, 20]] * 4, ["What is the grace period?"], hf_token="hf_test_secret"
        )
        assert lq is not None and lq["extractions"][0]["answer"] == "30 days"

        # Verify enhance_parsed_policy_sections_via_worker reads `extractions` properly
        class _DummySec:
            section_index = 0
            verbatim_wording = "Grace period for annual premium renewal is 30 days from due date."
            plain_language_summary = "Base summary"

        fake_pdf = b"%PDF-1.4\n"
        with patch("navisure_docintel.extract_pdf_layout_words_boxes", return_value=(["Grace", "30", "days"], [[10, 10, 20, 20]] * 3)):
            summaries, qa_res = await enhance_parsed_policy_sections_via_worker(
                space_url, "application/pdf", fake_pdf, [_DummySec()], hf_token="hf_test_secret"
            )
        assert qa_res is not None
        assert "30 days" in summaries[0]
        assert "Flan-T5 Advisory Summary" in summaries[0]

    assert all(h == "Bearer hf_test_secret" for h in seen_auth_headers)
    snap = get_ml_runtime_snapshot()
    # 0 + 0 + 5 + 8 + 10 (summarize) + 10 (direct layout) + 10 (enhance layout) + 10 (enhance summarize) = 53s
    assert snap["zerogpu_quota"]["used_seconds"] == 53.0
    assert snap["zerogpu_quota"]["remaining_seconds"] == 247.0


async def test_zerogpu_quota_exhaustion_and_cold_start_retry() -> None:
    reset_ml_runtime_ledger_for_tests(12.0)  # Tight 12s test cap
    calls = {"nli": 0}

    def _quota_and_retry_handler(request: httpx.Request) -> httpx.Response:
        if request.url.path == "/v1/verify-claim-nli":
            calls["nli"] += 1
            if calls["nli"] == 1:
                return httpx.Response(503, text="Space waking up")
            return httpx.Response(
                200,
                json={"model_id": "facebook/bart-large-mnli", "verdict": "supported", "probabilities": {"entailment": 0.9}},
            )
        if request.url.path == "/v1/embed":
            return httpx.Response(
                200,
                json={"model_id": "sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2", "dimension": 384, "embeddings": [[0.2] * 384]},
            )
        return httpx.Response(429, text="You have exceeded your GPU quota")

    transport = httpx.MockTransport(_quota_and_retry_handler)
    real_async_client = httpx.AsyncClient

    def _patched_client(*args: object, **kwargs: object) -> httpx.AsyncClient:
        kwargs["transport"] = transport
        kwargs.pop("trust_env", None)
        return real_async_client(**kwargs)  # type: ignore[arg-type]

    try:
        with patch("app.services.ml_worker_client.httpx.AsyncClient", side_effect=_patched_client):
            # 1. Cold-start 503 retries once and succeeds (uses 8s of 12s)
            nli_ok = await verify_claim_nli_via_worker("http://ml-worker:58002", "Premise text here.", "Claim text here.")
            assert nli_ok is not None and calls["nli"] == 2

            # 2. Second GPU call needs 10s, only 4s left -> blocked cleanly with None (no fake inference!)
            flan_blocked = await summarize_clause_via_worker("http://ml-worker:58002", "Long synthetic clause for summary test.")
            assert flan_blocked is None

            # 3. CPU-resident MiniLM (`0s` GPU cost) STILL works even after ZeroGPU quota exhausted!
            cpu_emb = await embed_texts_via_worker("http://ml-worker:58002", ["CPU model unaffected by GPU quota"])
            assert cpu_emb is not None and cpu_emb["dimension"] == 384

        snap = get_ml_runtime_snapshot()
        assert snap["zerogpu_quota"]["exhausted"] is True
        assert snap["models"]["google/flan-t5-base"]["status"] == "quota_exhausted"
        assert snap["models"]["sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2"]["status"] == "healthy"
    finally:
        reset_ml_runtime_ledger_for_tests(300.0)


async def test_admin_models_and_monitoring_expose_nine_states_without_localhost_leak(
    pg18_test_settings: tuple[Settings, str],
) -> None:
    reset_ml_runtime_ledger_for_tests(300.0)
    base_settings, jwt_secret = pg18_test_settings
    # Simulate production with valid non-default secrets and unset ML_WORKER_URL
    # -> passes F-04 fail-closed startup check unpatched and must NEVER leak 127.0.0.1:58002
    prod_db_url = base_settings.database_url.replace(
        "navisure_local_dev_only", "Strong-Prod-Test-Pw-987654"
    )
    prod_settings = base_settings.model_copy(
        update={
            "app_env": "production",
            "database_url": prod_db_url,
            "n8n_webhook_secret": "ci-prod-test-n8n-webhook-secret-32c",
            "verification_proof_secret": "ci-prod-test-verification-proof-key-32c",
            "ml_worker_url": "",
        }
    )
    app = create_app(prod_settings)
    admin_id = psql_exec("SELECT md5('navisure:syn-admin-01')::uuid;").stdout.strip()
    admin_headers = {"Authorization": f"Bearer {mint_test_jwt(admin_id, jwt_secret)}"}

    # Route runtime queries to the local ephemeral CI DB engine without mocking secret validation
    from app.core.database import get_async_engine

    ci_engine = get_async_engine(base_settings)

    transport = httpx.ASGITransport(app=app)
    try:
        with patch("app.core.database.get_async_engine", return_value=ci_engine):
            async with httpx.AsyncClient(transport=transport, base_url="http://testserver") as client:
                st_res = await client.get("/api/v1/admin/platform/status", headers=admin_headers)
                assert st_res.status_code == 200
                st_json = st_res.json()
                svc_map = {s["serviceId"]: s for s in st_json["services"]}
                assert "127.0.0.1:58002" not in svc_map["svc-hf-worker"]["detail"]
                assert st_json["ml_worker_status"] == "not_deployed"

                models_res = await client.get("/api/v1/admin/models", headers=admin_headers)
                assert models_res.status_code == 200
                for row in models_res.json():
                    assert row["status"] in CANONICAL_MODEL_STATES
                    assert row["status"] == "not_deployed"

            # Verify all 9 canonical lifecycle states map cleanly when worker reports mixed states
            space_settings = base_settings.model_copy(
                update={
                    "app_env": "production",
                    "database_url": prod_db_url,
                    "n8n_webhook_secret": "ci-prod-test-n8n-webhook-secret-32c",
                    "verification_proof_secret": "ci-prod-test-verification-proof-key-32c",
                    "ml_worker_url": "https://chvramaraju-navisure-ml-worker.hf.space",
                }
            )
            app_space = create_app(space_settings)
            mixed_health = {
                "status": "ok",
                "worker_status": "degraded",
                "deployed_commercial_models": ["BAAI/bge-reranker-base"],
                "resident_models": ["minilm"],
                "model_statuses": {
                    "sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2": {"status": "healthy", "compute_tier": "cpu", "loaded": True},
                    "ai4bharat/IndicBERTv2-MLM-only": {"status": "loading", "compute_tier": "cpu", "loaded": False},
                    "BAAI/bge-reranker-base": {"status": "ready", "compute_tier": "zero_gpu", "loaded": True},
                    "facebook/bart-large-mnli": {"status": "degraded", "compute_tier": "zero_gpu", "loaded": False, "error": "warmup pending"},
                    "google/flan-t5-base": {"status": "unavailable", "compute_tier": "zero_gpu", "loaded": False},
                    "impira/layoutlm-document-qa": {"status": "registered", "compute_tier": "zero_gpu", "loaded": False},
                },
                "zerogpu_quota": {"daily_limit_seconds": 300.0, "used_seconds": 25.0, "remaining_seconds": 275.0, "exhausted": False},
            }
            with patch("app.api.v1.notifications_ops.probe_ml_worker_health", return_value=mixed_health):
                async with httpx.AsyncClient(
                    transport=httpx.ASGITransport(app=app_space), base_url="http://testserver"
                ) as client:
                    res2 = await client.get("/api/v1/admin/models", headers=admin_headers)
                    assert res2.status_code == 200
                    by_id = {m["model_id"]: m["status"] for m in res2.json()}
                    assert by_id["sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2"] == "healthy"
                    assert by_id["ai4bharat/IndicBERTv2-MLM-only"] == "loading"
                    assert by_id["BAAI/bge-reranker-base"] == "ready"
                    assert by_id["facebook/bart-large-mnli"] == "degraded"
                    assert by_id["google/flan-t5-base"] == "unavailable"
                    assert by_id["impira/layoutlm-document-qa"] == "registered"
    finally:
        await dispose_all_engines()
