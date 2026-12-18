"""Comprehensive unit & FastAPI integration tests for PolicyLens + Find My Insurance repairs."""

from __future__ import annotations

import io
import uuid
from datetime import UTC, datetime
from typing import Any

import httpx
import pymupdf
import pytest
from docx import Document as DocxDocument

from agents.specialists import _has_ungrounded_financial_numbers, route_specialist
from agents.supervisor import advisor_supervisor_graph
from app.core.config import Settings
from app.core.deps import get_current_principal, get_rls_session
from app.core.security import AuthenticatedPrincipal
from app.main import create_app
from navisure_docintel import (
    parse_policy_bytes,
    select_relevant_chunks_for_question,
    verify_claim_against_chunks,
)
from navisure_docintel.parser import _chunk_text


def _build_multipage_policy_pdf() -> bytes:
    """Create a 10-page synthetic PDF with distinct clauses on early and late pages."""
    doc = pymupdf.open()
    p1 = doc.new_page()
    p1.insert_text(
        (56, 64),
        "SECTION 1. DEATH BENEFIT AND FREE-LOOK CANCELLATION\n"
        "The nominee shall receive the full Base Sum Assured of Rs 15,00,000 on death during the active term.\n"
        "Free-Look Period: Policyholder may cancel within 30 days of receipt of the electronic policy document for a full premium refund subject only to proportionate risk premium and stamp duty.\n",
    )
    p2 = doc.new_page()
    p2.insert_text(
        (56, 64),
        "SECTION 2. GRACE PERIOD AND PREMIUM PAYMENT\n"
        "A grace period of 30 days is allowed for annual, half-yearly, and quarterly premium modes (15 days for monthly mode).\n"
        "If death occurs during the grace period, the overdue unpaid premium is deducted from the death benefit payout.\n",
    )
    for page_idx in range(3, 9):
        filler = doc.new_page()
        filler.insert_text(
            (56, 64),
            f"SECTION {page_idx}. GENERAL ADMINISTRATIVE PROVISIONS (PAGE {page_idx})\n"
            "Standard KYC, correspondence address updates, and nomination endorsement rules apply uniformly across policy servicing branches.",
        )
    p9 = doc.new_page()
    p9.insert_text(
        (56, 64),
        "SECTION 9. SURRENDER VALUE AND PAID-UP BENEFITS\n"
        "Surrender Value is nil for pure protection variants with zero return of premium; for Limited Pay Return variants, Surrender Value acquires after two full policy years of premium payment.\n",
    )
    p10 = doc.new_page()
    p10.insert_text(
        (56, 64),
        "SECTION 10. EXCLUSIONS AND SUICIDE WAITING PERIOD\n"
        "Suicide Waiting Period: If the Life Assured dies by suicide within 12 months from the date of commencement of risk or revival, the nominee receives 80% of total premiums paid.\n"
        "Exclusions: Pure term cover excludes hospitalization reimbursement and involuntary job loss.\n",
    )
    return doc.tobytes()


def _build_policy_docx() -> bytes:
    doc = DocxDocument()
    doc.add_paragraph("1. Schedule Overview & Free-Look Clause")
    doc.add_paragraph(
        "Free-Look Period allows cancellation within 30 days from policy receipt. Grace period is 30 days for yearly mode."
    )
    table = doc.add_table(rows=3, cols=2)
    table.cell(0, 0).text = "Sum Assured"
    table.cell(0, 1).text = "INR 1,50,00,000"
    table.cell(1, 0).text = "Surrender Value"
    table.cell(1, 1).text = "Nil (Pure Risk Term Policy)"
    table.cell(2, 0).text = "Suicide Waiting Period"
    table.cell(2, 1).text = "12 Months from commencement or revival"
    buf = io.BytesIO()
    doc.save(buf)
    return buf.getvalue()


class _FakeMappingsResult:
    def __init__(self, rows: list[dict[str, Any]]) -> None:
        self._rows = rows

    def first(self) -> dict[str, Any] | None:
        return self._rows[0] if self._rows else None

    def one(self) -> dict[str, Any]:
        if not self._rows:
            raise AssertionError("Expected 1 SQL row in mock DB result, got 0")
        return self._rows[0]

    def all(self) -> list[dict[str, Any]]:
        return self._rows


class _FakeExecuteResult:
    def __init__(self, rows: list[dict[str, Any]] | None = None, scalar: Any = None) -> None:
        self._rows = rows or []
        self._scalar = scalar

    def mappings(self) -> _FakeMappingsResult:
        return _FakeMappingsResult(self._rows)

    def scalar_one(self) -> Any:
        return self._scalar

    def scalar_one_or_none(self) -> Any:
        return self._scalar

    def first(self) -> Any:
        return self._rows[0] if self._rows else None


class _FakeRlsSession:
    """Deterministic fake AsyncSession exercising SQL orchestration without PostgreSQL."""

    def __init__(self) -> None:
        self.consents: dict[str, bool] = {
            "ai_advisory": True,
            "policy_document_intelligence": True,
            "financial_analysis": True,
            "insurance_suitability_matching": True,
        }
        self.conversations: dict[str, dict[str, Any]] = {}
        self.documents: dict[str, dict[str, Any]] = {}
        self.chunks_by_doc: dict[str, list[dict[str, Any]]] = {}
        self.products: dict[str, dict[str, Any]] = {}
        self.product_evidence: dict[str, list[dict[str, Any]]] = {}
        self.financial_run: dict[str, Any] | None = {
            "net_required_cover_inr": 15000000,
            "protection_gap_inr": 12000000,
            "engine_version": "navisure-fin-2026.2",
        }
        self.committed = False

    async def execute(self, stmt: Any, params: dict[str, Any] | None = None) -> _FakeExecuteResult:
        sql = str(stmt)
        p = params or {}

        if "navisure_has_consent" in sql:
            for purpose, granted in self.consents.items():
                if f"'{purpose}'" in sql:
                    return _FakeExecuteResult(scalar=granted)
            return _FakeExecuteResult(scalar=True)

        if "navisure_has_pgvector" in sql:
            return _FakeExecuteResult(scalar=False)

        if "FROM public.ai_conversations" in sql and "SELECT" in sql:
            cid = str(p.get("cid", ""))
            row = self.conversations.get(cid)
            return _FakeExecuteResult(rows=[row] if row else [])

        if "INSERT INTO public.ai_conversations" in sql:
            cid = str(uuid.uuid4())
            self.conversations[cid] = {
                "id": cid,
                "persona": p.get("persona", "unified_advisor"),
                "policy_document_id": p.get("doc_id") or None,
                "locale": p.get("loc", "en"),
            }
            return _FakeExecuteResult(rows=[{"id": cid}])

        if "FROM public.ai_messages" in sql and "SELECT" in sql:
            return _FakeExecuteResult(rows=[])

        if "INSERT INTO public.ai_messages" in sql or "INSERT INTO public.ai_checkpoints" in sql or "INSERT INTO public.ai_tool_execution_records" in sql:
            return _FakeExecuteResult()

        if "FROM public.policy_documents" in sql and "SELECT" in sql:
            aid = str(p.get("did") or p.get("aid") or "")
            doc = self.documents.get(aid)
            if not doc:
                for cand in self.documents.values():
                    if str(cand.get("id")) == aid or str(cand.get("document_code")) == aid:
                        doc = cand
                        break
            return _FakeExecuteResult(rows=[doc] if doc else [])

        if "INSERT INTO public.policy_documents" in sql:
            did = str(uuid.uuid4())
            self.documents[did] = {
                "id": did,
                "document_code": p.get("dcode"),
                "file_name": p.get("fname"),
                "checksum": p.get("cksum"),
                "parser_version": p.get("pver"),
                "extraction_status": p.get("ext_status"),
                "created_at": datetime.now(UTC),
            }
            return _FakeExecuteResult(rows=[self.documents[did]])

        if "INSERT INTO public.policy_document_sections" in sql:
            return _FakeExecuteResult(scalar=str(uuid.uuid4()))

        if "INSERT INTO public.evidence_chunks" in sql:
            return _FakeExecuteResult()

        if "FROM public.evidence_chunks" in sql and "SELECT" in sql:
            did = str(p.get("did", ""))
            return _FakeExecuteResult(rows=list(self.chunks_by_doc.get(did, [])))

        if "FROM public.recommendation_runs" in sql:
            return _FakeExecuteResult(rows=[{"id": str(p.get("rid", "run-local-1"))}])

        if "FROM public.financial_calculation_runs" in sql:
            return _FakeExecuteResult(rows=[self.financial_run] if self.financial_run else [])

        if "FROM public.insurance_products" in sql:
            pid = p.get("pid")
            if pid is not None:
                match = self.products.get(str(pid))
                return _FakeExecuteResult(rows=[match] if match else [])
            return _FakeExecuteResult(rows=list(self.products.values()))

        if "FROM public.product_extraction_evidence" in sql:
            pvid = str(p.get("pvid", ""))
            return _FakeExecuteResult(rows=list(self.product_evidence.get(pvid, [])))

        return _FakeExecuteResult()

    async def commit(self) -> None:
        self.committed = True


def _seed_sample_products(db: _FakeRlsSession) -> None:
    pv1 = str(uuid.uuid4())
    pv2 = str(uuid.uuid4())
    db.products["syn-prod-01"] = {
        "product_code": "syn-prod-01",
        "product_name": "JanRakshak Pure Term Plan",
        "insurer_name": "Synthetic Life Co",
        "category": "pure_term",
        "is_synthetic_fixture": True,
        "data_origin": "synthetic_demo",
        "pv_id": pv1,
        "source_url": "https://synthetic.example.com/janrakshak",
        "product_version": "2026.1",
        "checksum": "a" * 64,
        "uin": "SYN101N001V01",
        "product_type": "Pure Risk Term",
        "min_entry_age": 18,
        "max_entry_age": 60,
        "min_sum_assured_inr": 2500000,
        "max_sum_assured_inr": 20000000,
        "min_tenure_years": 10,
        "max_tenure_years": 40,
        "indicative_annual_premium_inr": 14500,
        "death_benefit_summary": "Nominee receives 100% Base Sum Assured in lump sum or monthly income.",
        "maturity_benefit_summary": "Nil maturity benefit under pure risk option.",
        "survival_benefit_summary": None,
        "conditions_summary": "30-day free-look period from receipt of policy bond.",
        "surrender_provisions": "Nil surrender value for regular-pay pure protection cover.",
        "loan_provisions": "Policy loan is not available under this pure term plan.",
        "grace_period_summary": "30 days grace period for annual mode and 15 days for monthly mode.",
        "revival_conditions": "Revival allowed within 5 years with overdue premiums and health declaration.",
        "tax_information": "Eligible tax deduction depends on chosen Indian tax regime and Section 80C limits.",
        "rider_eligibility_summary": "Optional Accidental Death Benefit Rider and Critical Illness Accelerator.",
        "premium_notes": "Indicative non-smoker tier rate only.",
        "key_benefits": ["Pure risk lump-sum death payout", "Optional Critical Illness Accelerator rider"],
        "key_exclusions": [
            "12-month suicide waiting period (80% premiums refunded)",
            "Hospitalization reimbursement and job loss are not covered",
        ],
        "limitations": ["No maturity payout on survival", "Insurer underwriting required"],
    }
    db.products["syn-prod-02"] = {
        "product_code": "syn-prod-02",
        "product_name": "KisanSathi TROP Plan",
        "insurer_name": "Synthetic Bharat Assurance",
        "category": "return_of_premium",
        "data_origin": "synthetic_demo",
        "pv_id": pv2,
        "source_url": "https://synthetic.example.com/kisansathi",
        "product_version": "2026.1",
        "checksum": "b" * 64,
        "uin": "SYN102N002V01",
        "product_type": "Term with Return of Premium",
        "min_entry_age": 21,
        "max_entry_age": 55,
        "min_sum_assured_inr": 1000000,
        "max_sum_assured_inr": 10000000,
        "min_tenure_years": 15,
        "max_tenure_years": 30,
        "indicative_annual_premium_inr": 26800,
        "death_benefit_summary": "Nominee receives full Sum Assured on Death during active term.",
        "maturity_benefit_summary": "100% of base premiums paid (excluding taxes and rider charges) returned on survival.",
        "survival_benefit_summary": None,
        "conditions_summary": "15-day free-look window for non-distance marketing channels.",
        "surrender_provisions": "Special Surrender Value acquired after paying at least 2 full annual premiums.",
        "loan_provisions": "Loan up to 60% of acquired Surrender Value is permitted.",
        "grace_period_summary": "30 days yearly grace window.",
        "revival_conditions": "Revival within 5 years of first unpaid premium.",
        "tax_information": "Subject to Income Tax Act limits.",
        "rider_eligibility_summary": "Waiver of Premium on Permanent Disability only (no Critical Illness rider).",
        "premium_notes": "Return-of-premium tier charges higher annualized outlay.",
        "key_benefits": ["100% base premium refund on maturity survival"],
        "key_exclusions": ["12-month suicide exclusion", "GST and rider charges excluded from maturity refund"],
        "limitations": ["Higher annual premium outlay than pure term"],
    }
    db.product_evidence[pv1] = [
        {
            "field_key": "grace_period_summary",
            "extracted_value_text": "30 days annual / 15 days monthly",
            "supporting_text": "A grace period of 30 days (15 days monthly) is allowed from premium due date.",
            "page_number": 6,
            "section_ref": "Clause 7.2",
        }
    ]
    db.product_evidence[pv2] = [
        {
            "field_key": "surrender_provisions",
            "extracted_value_text": "After 2 full years",
            "supporting_text": "Guaranteed Surrender Value vests upon payment of two consecutive annual premiums.",
            "page_number": 9,
            "section_ref": "Clause 9.1",
        }
    ]


def test_chunker_overlap_and_indian_financial_currency_guards() -> None:
    sample_text = " ".join(f"ClauseWord{i}" for i in range(180))
    chunks = _chunk_text(sample_text, max_chars=250, overlap_chars=60)
    assert len(chunks) >= 3
    # Last words of chunk 0 should overlap into chunk 1
    tail_words = chunks[0].split()[-4:]
    assert all(w in chunks[1] for w in tail_words)

    assert _has_ungrounded_financial_numbers(
        "Your protection gap is ₹15 lakh (Rs. 1.50 crore total cap).",
        ["protection_gap=1500000 INR net_required_cover=15000000 INR"],
        "en",
    ) is False
    assert _has_ungrounded_financial_numbers(
        "You should buy INR 95000000 extra cover.",
        ["protection_gap=1500000 INR"],
        "en",
    ) is True


def test_pdf_docx_extraction_later_page_retrieval_and_ocr_failures(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    pdf_parsed = parse_policy_bytes(
        "multipage_term.pdf", "application/pdf", _build_multipage_policy_pdf()
    )
    assert not pdf_parsed.ocr_failed
    assert any((sec.page_number or 0) >= 9 for sec in pdf_parsed.sections)

    docx_parsed = parse_policy_bytes(
        "schedule_policy.docx",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        _build_policy_docx(),
    )
    assert len(docx_parsed.chunks) >= 1
    assert any("1,50,00,000" in c.chunk_text or "Free-Look" in c.chunk_text for c in docx_parsed.chunks)

    tuples = [(c.chunk_text, c.page_number, c.section_ref, "multipage_term.pdf") for c in pdf_parsed.chunks]
    q_freelook = select_relevant_chunks_for_question("What is the free-look cancellation period?", tuples)
    q_grace = select_relevant_chunks_for_question("How long is the grace period if premium is overdue?", tuples)
    q_surrender = select_relevant_chunks_for_question("What is the surrender value after 2 years?", tuples)
    q_exclusions = select_relevant_chunks_for_question("Explain the suicide waiting period and exclusions", tuples)

    assert q_freelook.has_direct_match
    assert "30 days" in q_freelook.selected_chunks[0].chunk_text and "free-look" in q_freelook.selected_chunks[0].chunk_text.lower()
    assert q_grace.has_direct_match and "grace period" in q_grace.selected_chunks[0].chunk_text.lower()
    assert q_surrender.has_direct_match and q_surrender.selected_chunks[0].page_number == 9
    assert q_exclusions.has_direct_match and q_exclusions.selected_chunks[0].page_number == 10

    # Hindi Unicode query matches relevant grace / suicide terms without ASCII rejection
    q_hindi = select_relevant_chunks_for_question("ग्रेस पीरियड और आत्महत्या प्रतीक्षा अवधि क्या है?", tuples)
    assert len(q_hindi.selected_chunks) >= 1

    # Strict claim verifier preserved for /verify-claim
    strict_supported = verify_claim_against_chunks(
        "The nominee shall receive the full Base Sum Assured of Rs 15,00,000 on death during the active term",
        [(c.chunk_text, c.page_number, c.section_ref) for c in pdf_parsed.chunks],
    )
    strict_unsupported = verify_claim_against_chunks(
        "Policy guarantees helicopter evacuation in Zurich",
        [(c.chunk_text, c.page_number, c.section_ref) for c in pdf_parsed.chunks],
    )
    assert strict_supported.verdict == "supported"
    assert strict_unsupported.verdict in {"unverified", "insufficient_evidence"}

    # Two-doc fair quota balance
    dual_chunks = [
        ("Doc A free-look cancellation is 30 days.", 1, "Clause 1", "doc-a.pdf"),
        ("Doc A grace period is 30 days annual.", 2, "Clause 2", "doc-a.pdf"),
        ("Doc B surrender value is zero in pure term.", 4, "Clause 4", "doc-b.pdf"),
        ("Doc B suicide waiting period is 12 months.", 5, "Clause 5", "doc-b.pdf"),
    ]
    dual_res = select_relevant_chunks_for_question(
        "Compare free-look and surrender clauses", dual_chunks, top_k=4
    )
    labels_returned = {m.doc_label for m in dual_res.selected_chunks}
    assert labels_returned == {"doc-a.pdf", "doc-b.pdf"}

    # Empty PDF + OCR error propagation
    empty_doc = pymupdf.open()
    empty_doc.new_page()
    monkeypatch.setattr(
        "navisure_docintel.parser._ocr_pdf_page_with_status",
        lambda _p: ("", True),
    )
    failed_ocr_parsed = parse_policy_bytes("scanned_broken.pdf", "application/pdf", empty_doc.tobytes())
    assert failed_ocr_parsed.ocr_failed is True
    assert failed_ocr_parsed.sections == []
    assert any("OCR" in msg or "unreadable" in msg.lower() for msg in failed_ocr_parsed.missing_information)


def test_specialist_routing_and_gemini_fallback_question_diversity(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    # Product exclusion questions under customer_advisor must NOT hit policy_auditor
    assert route_specialist("What are the exclusions in JanRakshak Pure Term Plan?", scope="customer_advisor") == "insurance_discovery"
    assert route_specialist("Does policy cover hospitalization?", scope="customer_advisor") in {
        "insurance_discovery",
        "customer_advisory",
    }
    assert route_specialist("Check my uploaded policy exclusion", scope="customer_advisor") == "policy_auditor"
    assert route_specialist("Anything here", scope="policylens") == "policy_auditor"

    # Gemini exception fallback returns question-aware deterministic reply (no crash, no static canned blurb)
    class _BoomGeminiClient:
        def __init__(self, **_kwargs: Any) -> None:
            raise RuntimeError("Simulated Gemini outage")

    monkeypatch.setattr("agents.specialists.genai.Client", _BoomGeminiClient)

    parsed = parse_policy_bytes("term.pdf", "application/pdf", _build_multipage_policy_pdf())
    chunks = [(c.chunk_text, c.page_number, c.section_ref) for c in parsed.chunks]

    res_free = advisor_supervisor_graph.invoke(
        {
            "user_message": "What is the free-look cancellation period?",
            "locale": "en",
            "scope": "policylens",
            "policy_chunks": chunks,
        },
        config={"configurable": {"gemini_api_key": "dummy-gemini-key-for-fallback-test"}},
    )
    res_surrender = advisor_supervisor_graph.invoke(
        {
            "user_message": "What is the surrender value clause on page 9?",
            "locale": "en",
            "scope": "policylens",
            "policy_chunks": chunks,
        },
        config={"configurable": {"gemini_api_key": "dummy-gemini-key-for-fallback-test"}},
    )
    res_missing = advisor_supervisor_graph.invoke(
        {
            "user_message": "Does this include submarine rescue cover in Antarctica?",
            "locale": "en",
            "scope": "policylens",
            "policy_chunks": chunks,
        },
        config={"configurable": {"gemini_api_key": "dummy-gemini-key-for-fallback-test"}},
    )
    assert res_free["selected_specialist"] == "policy_auditor"
    assert "30 days" in res_free["assistant_reply"]
    assert "surrender" in res_surrender["assistant_reply"].lower()
    assert res_free["assistant_reply"] != res_surrender["assistant_reply"]
    assert res_missing["requires_human_review"] is True
    assert "insufficient" in res_missing["assistant_reply"].lower() or "not" in res_missing["assistant_reply"].lower()


async def test_fastapi_endpoints_isolation_compare_discovery_qa_and_failures(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    fake_db = _FakeRlsSession()
    _seed_sample_products(fake_db)

    principal = AuthenticatedPrincipal(
        user_id=uuid.uuid4(),
        role="customer",
        account_status="active",
        email="qa@navisure.test",
        jwt_subject="qa-sub-1",
    )

    parsed_a = parse_policy_bytes("policy_a.pdf", "application/pdf", _build_multipage_policy_pdf())
    parsed_b = parse_policy_bytes(
        "policy_b.docx",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        _build_policy_docx(),
    )
    doc_a_id = str(uuid.uuid4())
    doc_b_id = str(uuid.uuid4())
    fake_db.documents[doc_a_id] = {"id": doc_a_id, "file_name": "policy_a.pdf", "extraction_status": "completed"}
    fake_db.documents[doc_b_id] = {"id": doc_b_id, "file_name": "policy_b.docx", "extraction_status": "completed"}
    fake_db.chunks_by_doc[doc_a_id] = [
        {"chunk_text": c.chunk_text, "page_number": c.page_number, "section_ref": c.section_ref}
        for c in parsed_a.chunks
    ]
    fake_db.chunks_by_doc[doc_b_id] = [
        {"chunk_text": c.chunk_text, "page_number": c.page_number, "section_ref": c.section_ref}
        for c in parsed_b.chunks
    ]

    # Simulate ML-worker timeout / unavailability cleanly
    async def _timeout_ml(*_args: Any, **_kwargs: Any) -> dict[str, Any]:
        return {"status": "unavailable", "reason": "timeout"}

    monkeypatch.setattr("app.api.v1.ai_advisor.embed_texts_via_worker", _timeout_ml)
    monkeypatch.setattr("app.api.v1.ai_advisor.rerank_passages_via_worker", _timeout_ml)

    settings = Settings(gemini_api_key="", ml_worker_url="http://127.0.0.1:59999")
    app = create_app(settings)
    app.dependency_overrides[get_current_principal] = lambda: principal
    app.dependency_overrides[get_rls_session] = lambda: fake_db

    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://testserver") as client:
        # 1. PolicyLens turn 1: free-look vs turn 2: late-page surrender (same doc + ML degraded)
        t1 = await client.post(
            "/api/v1/ai/advisor/turn",
            json={
                "message": "What is the free-look cancellation period?",
                "scope": "policylens",
                "policy_document_id": doc_a_id,
                "locale": "en",
            },
        )
        assert t1.status_code == 200
        d1 = t1.json()
        assert d1["retrieval_degraded"] is True
        assert "30 days" in d1["assistant_reply"]
        conv_a = d1["conversation_id"]

        t2 = await client.post(
            "/api/v1/ai/advisor/turn",
            json={
                "message": "Explain surrender value and paid-up rules on page 9",
                "scope": "policylens",
                "policy_document_id": doc_a_id,
                "conversation_id": conv_a,
                "locale": "en",
            },
        )
        assert t2.status_code == 200
        d2 = t2.json()
        assert d2["assistant_reply"] != d1["assistant_reply"]
        assert "surrender" in d2["assistant_reply"].lower()

        # 2. Cross-document conversation_id reuse MUST be rejected
        cross_doc = await client.post(
            "/api/v1/ai/advisor/turn",
            json={
                "message": "What is sum assured?",
                "scope": "policylens",
                "policy_document_id": doc_b_id,
                "conversation_id": conv_a,
                "locale": "en",
            },
        )
        assert cross_doc.status_code in {403, 404}

        # 3. 2-document comparison allocates chunks from BOTH docs
        cmp_res = await client.post(
            "/api/v1/ai/advisor/turn",
            json={
                "message": "Compare surrender value and free-look across these two documents",
                "scope": "policylens",
                "policy_document_id": doc_a_id,
                "secondary_policy_document_id": doc_b_id,
                "locale": "en",
            },
        )
        assert cmp_res.status_code == 200
        assert cmp_res.json()["retrieved_chunk_count"] >= 2

        # 4. Find My Insurance: /ai/advisor/turn (customer_advisor) text + voice modes
        adv_txt = await client.post(
            "/api/v1/ai/advisor/turn",
            json={
                "message": "Compare JanRakshak Pure Term Plan exclusions against KisanSathi",
                "scope": "customer_advisor",
                "input_mode": "text",
                "locale": "en",
            },
        )
        assert adv_txt.status_code == 200
        assert adv_txt.json()["selected_specialist"] == "insurance_discovery"

        adv_voice = await client.post(
            "/api/v1/ai/advisor/turn",
            json={
                "message": "What riders does JanRakshak Pure Term Plan support?",
                "scope": "customer_advisor",
                "input_mode": "voice",
                "locale": "en",
                "conversation_id": adv_txt.json()["conversation_id"],
            },
        )
        assert adv_voice.status_code == 200
        assert adv_voice.json()["selected_specialist"] == "insurance_discovery"
        assert adv_voice.json()["assistant_reply"] != adv_txt.json()["assistant_reply"]

        # 5. Recommendation Q&A: two distinct product questions, different products stay separate, unknown flagged
        r_grace = await client.post(
            "/api/v1/recommendations/run-local-1/qa",
            json={"productId": "syn-prod-01", "question": "What is the grace period for JanRakshak?"},
        )
        r_rider = await client.post(
            "/api/v1/recommendations/run-local-1/qa",
            json={"productId": "syn-prod-01", "question": "Which riders are available under JanRakshak?"},
        )
        r_p2_loan = await client.post(
            "/api/v1/recommendations/run-local-1/qa",
            json={"productId": "syn-prod-02", "question": "Is policy loan available under KisanSathi TROP Plan?"},
        )
        r_unknown = await client.post(
            "/api/v1/recommendations/run-local-1/qa",
            json={"productId": "syn-prod-01", "question": "Does it provide helicopter evacuation in Zurich?"},
        )
        assert r_grace.status_code == 200 and r_rider.status_code == 200
        assert r_grace.json()["answer"] != r_rider.json()["answer"]
        assert "30 days" in r_grace.json()["answer"] or "grace" in r_grace.json()["answer"].lower()
        assert "critical illness" in r_rider.json()["answer"].lower() or "accidental" in r_rider.json()["answer"].lower()
        assert "60%" in r_p2_loan.json()["answer"] or "loan" in r_p2_loan.json()["answer"].lower()
        assert r_unknown.json()["status"] == "unknown_requires_review"

        # 6. Upload empty OCR-failed PDF -> explicitly returns requires_review + ocr_failed=True
        empty_pdf = pymupdf.open()
        empty_pdf.new_page()
        monkeypatch.setattr("navisure_docintel.parser._ocr_pdf_page_with_status", lambda _p: ("", True))
        monkeypatch.setattr("app.api.v1.policylens.open_service_session", lambda _s: None)
        up = await client.post(
            "/api/v1/policylens/upload",
            files={"file": ("broken_scan.pdf", empty_pdf.tobytes(), "application/pdf")},
        )
        assert up.status_code == 201
        assert up.json()["extractionStatus"] == "requires_review"
        assert up.json()["ocrFailed"] is True


def test_paraphrased_multilingual_and_multi_passage_policylens_retrieval() -> None:
    pdf_parsed = parse_policy_bytes(
        "multipage_term.pdf", "application/pdf", _build_multipage_policy_pdf()
    )
    tuples = [(c.chunk_text, c.page_number, c.section_ref, "multipage_term.pdf") for c in pdf_parsed.chunks]

    # Paraphrased cooling-off question -> matches free-look cancellation
    paraphrase = select_relevant_chunks_for_question(
        "Can I back out within the cooling-off window after getting the policy bond?",
        tuples,
    )
    assert paraphrase.has_direct_match
    assert "free-look" in paraphrase.selected_chunks[0].chunk_text.lower()

    # Malayalam question -> non-empty Unicode tokenization & graceful fallback ranking
    malayalam = select_relevant_chunks_for_question("പോളിസി ഗ്രേസ് പീരിയഡ് എന്താണ്?", tuples)
    assert len(malayalam.selected_chunks) >= 1

    # Multi-passage synthesis across early (page 2) + late (page 9 & 10) pages
    composite = select_relevant_chunks_for_question(
        "Compare grace period, surrender value, and suicide waiting rules",
        tuples,
        top_k=6,
    )
    pages_covered = {m.page_number for m in composite.selected_chunks if m.page_number is not None}
    assert 2 in pages_covered
    assert 9 in pages_covered or 10 in pages_covered

    # Strict verifier rejects contradicted claims
    contradicted = verify_claim_against_chunks(
        "Coverage excludes no hospitalization bills and covers job loss",
        [(c.chunk_text, c.page_number, c.section_ref) for c in pdf_parsed.chunks],
    )
    assert contradicted.verdict in {"contradicted", "unverified", "insufficient_evidence"}

    # Generic umbrella word ("term", "india", "insurance") + unrelated topic must NOT false-positive
    generic_fp = select_relevant_chunks_for_question(
        "Does India term insurance pay solar flare damage in Zurich?",
        tuples,
    )
    assert generic_fp.has_direct_match is False
    assert generic_fp.coverage_status == "no_direct_evidence"


async def test_cross_user_isolation_and_batched_policylens_listing() -> None:
    user_a = AuthenticatedPrincipal(
        user_id=uuid.uuid4(),
        role="customer",
        account_status="active",
        email="user-a@navisure.test",
        jwt_subject="user-a-sub",
    )
    user_b = AuthenticatedPrincipal(
        user_id=uuid.uuid4(),
        role="customer",
        account_status="active",
        email="user-b@navisure.test",
        jwt_subject="user-b-sub",
    )

    doc_a_id = str(uuid.uuid4())
    doc_b_id = str(uuid.uuid4())
    sql_log: list[str] = []

    class _TenantIsolatedDb(_FakeRlsSession):
        def __init__(self) -> None:
            super().__init__()
            self.active_uid: str = str(user_a.user_id)
            now = datetime.now(UTC)
            self.owned_docs = {
                doc_a_id: {
                    "id": doc_a_id,
                    "owner_user_id": str(user_a.user_id),
                    "file_name": "user_a_secret.pdf",
                    "extraction_status": "completed",
                    "publisher": "Test",
                    "source_url": "urn:a",
                    "document_version": "1.0",
                    "retrieval_timestamp": now,
                    "checksum": "a" * 64,
                    "parser_version": "navisure-docintel-2026.2",
                    "conflicts_detected": [],
                    "missing_information": [],
                },
                doc_b_id: {
                    "id": doc_b_id,
                    "owner_user_id": str(user_b.user_id),
                    "file_name": "user_b_secret.pdf",
                    "extraction_status": "completed",
                    "publisher": "Test",
                    "source_url": "urn:b",
                    "document_version": "1.0",
                    "retrieval_timestamp": now,
                    "checksum": "b" * 64,
                    "parser_version": "navisure-docintel-2026.2",
                    "conflicts_detected": [],
                    "missing_information": [],
                },
            }

        async def execute(self, stmt: Any, params: dict[str, Any] | None = None) -> _FakeExecuteResult:
            sql = str(stmt)
            sql_log.append(sql)
            p = params or {}
            if "FROM public.policy_documents" in sql and "SELECT" in sql:
                aid = p.get("did") or p.get("aid")
                if aid:
                    d = self.owned_docs.get(str(aid))
                    if d and d["owner_user_id"] == self.active_uid:
                        return _FakeExecuteResult(rows=[d])
                    return _FakeExecuteResult(rows=[])
                mine = [d for d in self.owned_docs.values() if d["owner_user_id"] == self.active_uid]
                return _FakeExecuteResult(rows=mine)
            if "FROM public.policy_document_sections" in sql:
                return _FakeExecuteResult(rows=[])
            if "FROM public.policy_claim_verifications" in sql:
                return _FakeExecuteResult(rows=[])
            return await super().execute(stmt, params)

    db = _TenantIsolatedDb()
    current_user = {"principal": user_a}

    def _get_rls() -> _TenantIsolatedDb:
        db.active_uid = str(current_user["principal"].user_id)
        return db

    app = create_app(Settings(gemini_api_key=""))
    app.dependency_overrides[get_current_principal] = lambda: current_user["principal"]
    app.dependency_overrides[get_rls_session] = _get_rls

    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://testserver") as client:
        # User A creates conversation on Doc A
        res_a = await client.post(
            "/api/v1/ai/advisor/turn",
            json={"message": "Summarize my policy", "scope": "policylens", "policy_document_id": doc_a_id},
        )
        assert res_a.status_code == 200
        conv_a = res_a.json()["conversation_id"]

        # Switch active identity to User B -> User B cannot access User A's document or conversation
        current_user["principal"] = user_b
        cross_user_doc = await client.post(
            "/api/v1/ai/advisor/turn",
            json={"message": "Leak doc A", "scope": "policylens", "policy_document_id": doc_a_id},
        )
        assert cross_user_doc.status_code == 404

        cross_user_conv = await client.post(
            "/api/v1/ai/advisor/turn",
            json={
                "message": "Leak conv A",
                "scope": "policylens",
                "policy_document_id": doc_b_id,
                "conversation_id": conv_a,
            },
        )
        assert cross_user_conv.status_code == 404

        # Batched list_policylens_analyses uses 4 SQL queries total (consent + docs + sections + claims), zero N+1
        sql_log.clear()
        list_res = await client.get("/api/v1/policylens/analyses")
        assert list_res.status_code == 200
        assert len(list_res.json()) == 1
        assert list_res.json()[0]["fileName"] == "user_b_secret.pdf"
        assert len(sql_log) <= 4
