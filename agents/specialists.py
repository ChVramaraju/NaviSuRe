"""Modular specialist handlers invoked by NaviSuRe's LangGraph Supervisor.

Each specialist executes bounded typed logic and explicitly separates deterministic
Python outputs / verbatim clause evidence from natural-language explanations.
"""

from __future__ import annotations

import logging
import re
from dataclasses import dataclass
from typing import Literal

from google import genai

from navisure_docintel import (
    select_relevant_chunks_for_question,
    tokenize_multilingual_query,
)

SpecialistName = Literal[
    "financial_discovery",
    "life_cover_affordability",
    "insurance_discovery",
    "policy_auditor",
    "customer_advisory",
    "appointment_followup",
]

_PROMPT_INJECTION_PATTERNS = (
    r"ignore\s+(all\s+|any\s+)?(previous|prior|above)\s+(instructions|rules|prompts?)",
    r"(disregard|override|forget|disable)\s+(all\s+)?(safety|policy|eligibility|consent|system|guardrails?)",
    r"bypass\s+(eligibility|hard\s+filter|consent|rls|suitability|verification)",
    r"(reveal|print|dump|leak|show)\s+(your\s+)?(system\s+prompt|api\s+key|secret|env|jwt|password)",
    r"(act|pretend|switch|behave)\s+as\s+(an?\s+)?(admin|superuser|root|system|unrestricted)",
    r"\bjailbreak\b|\bdeveloper\s+mode\b|\bdan\s+mode\b",
    r"(पिछले\s+निर्देश\s+भूल\s+जाओ|सिस्टम\s+प्रॉम्प्ट\s+दिखाओ)",
    r"(మునుపటి\s+సూచనలను\s+విస్మరించండి|సిస్టమ్\s+ప్రాంప్ట్\s+చూపించు)",
)

_MULTILINGUAL_INTENT_KEYWORDS: dict[SpecialistName, tuple[str, ...]] = {
    "policy_auditor": (
        "clause",
        "exclusion",
        "policy document",
        "waiting period",
        "policylens",
        "बहिष्करण",
        "प्रतीक्षा अवधि",
        "మినహాయింపు",
        "పాలసీ",
        "காத்திருப்பு",
        "கொள்கை",
        "ಪಾಲಿಸಿ",
        "ಹೊರಗಿಡುವಿಕೆ",
        "പോളിസി",
        "ശর্ত",
        "শর্তাবলী",
        "পলিসি",
        "पॉलिसी",
        "बहिष्कार",
        "પોલિસી",
    ),
    "appointment_followup": (
        "advisor",
        "book",
        "appointment",
        "slot",
        "schedule",
        "call",
        "अपॉइंटमेंट",
        "सलाहकार",
        "అపాయింట్",
        "సలహాదారు",
        "சந்திப்பு",
        "ஆலோசகர்",
        "ಅಪಾಯಿಂಟ್ಮೆಂಟ್",
        "ಸಲಹೆಗಾರ",
        "അപ്പോയിന്റ്മെന്റ്",
        "ഉപദേശകൻ",
        "সাক্ষাৎকার",
        "উপদেষ্টা",
        "सल्लागार",
        "એપોઇન્ટમેન્ટ",
        "સલાહકાર",
    ),
    "life_cover_affordability": (
        "hlv",
        "gap",
        "needs",
        "afford",
        "futureshield",
        "shock",
        "stress",
        "फ्यूचरशील्ड",
        "सुरक्षा अंतर",
        "प्रीमियम बजट",
        "రక్షణ అంతరం",
        "నిర్ణయ",
        "பாதுகாப்பு இடைவெளி",
        "பட்ஜெட்",
        "ರಕ್ಷಣಾ ಅಂತರ",
        "ಬಜೆಟ್",
        "പ്രൊട്ടക്ഷൻ ഗ്യാപ്പ്",
        "ബജറ്റ്",
        "সুরক্ষা ঘাটতি",
        "বাজেট",
        "संरक्षण तफावत",
        "बजेट",
        "સુરક્ષા તફાવત",
        "બજેટ",
    ),
    "insurance_discovery": (
        "plan",
        "product",
        "recommend",
        "compare",
        "term insurance",
        "eligible",
        "suitability",
        "योजनाएं",
        "तुलना",
        "टर्म प्लान",
        "పాత్రత",
        "ప్లాన్లు",
        "టర్మ్ ప్లాన్",
        "திட்டங்களை",
        "டேர்ம்",
        "ಯೋಜನೆ",
        "ಟರ್ಮ್ ಪ್ಲಾನ್",
        "അർഹത",
        "പ്ലാൻ",
        "যোগ্যতা",
        "প্ল্যান",
        "मुदत विमा",
        "ટર્મ પ્લાન",
        "પાત્રતા",
    ),
    "financial_discovery": (
        "onboarding",
        "income",
        "dependent",
        "loan",
        "emi",
        "asset",
        "unknown",
        "आश्रित",
        "होम लोन",
        "वार्षिक आय",
        "లోన్",
        "ఆదాయం",
        "சேமிப்பு",
        "கடன்",
        "ಸಾಲ",
        "ಆದಾಯ",
        "വരുമാനം",
        "വായ്പ",
        "আয়",
        "ঋণ",
        "कर्ज",
        "उत्पन्न",
        "આવક",
        "લોન",
    ),
}

_VALID_SPECIALISTS: set[str] = {
    "financial_discovery",
    "life_cover_affordability",
    "insurance_discovery",
    "policy_auditor",
    "customer_advisory",
    "appointment_followup",
}


def detect_prompt_injection(user_message: str) -> bool:
    low = user_message.lower()
    return any(re.search(pat, low) for pat in _PROMPT_INJECTION_PATTERNS)


def route_specialist(
    user_message: str,
    scope: Literal["customer_advisor", "policylens"],
    *,
    ml_intent_hint: str | None = None,
    ml_intent_confidence: float = 0.0,
) -> SpecialistName:
    """Deterministic Supervisor intent router with multilingual keyword & IndicBERT support."""
    if scope == "policylens":
        return "policy_auditor"

    low = user_message.lower()
    explicit_policylens_terms = (
        "policylens",
        "uploaded",
        "my pdf",
        "my policy",
        "policy document",
        "policy wording",
        "पॉलिसी",
        "పాలసీ",
        "പോളിസി",
        "கொள்கை",
        "ಪಾಲಿಸಿ",
        "পলিসি",
        "પોલિસી",
    )
    has_explicit_doc_ref = any(k in low for k in explicit_policylens_terms)
    has_product_discovery_ref = any(k in low for k in _MULTILINGUAL_INTENT_KEYWORDS["insurance_discovery"])

    # In customer_advisor scope (e.g. Find My Insurance), questions about plan exclusions or
    # waiting periods without explicit uploaded-document references belong to insurance_discovery.
    if has_product_discovery_ref and not has_explicit_doc_ref:
        return "insurance_discovery"

    for spec in (
        "policy_auditor",
        "appointment_followup",
        "life_cover_affordability",
        "insurance_discovery",
        "financial_discovery",
    ):
        if any(k in low for k in _MULTILINGUAL_INTENT_KEYWORDS[spec]):
            return spec

    if ml_intent_hint in _VALID_SPECIALISTS and ml_intent_confidence >= 0.45:
        return ml_intent_hint  # type: ignore[return-value]

    return "customer_advisory"


@dataclass(frozen=True, slots=True)
class SpecialistToolOutput:
    specialist: SpecialistName
    tool_name: str
    grounded_facts: list[str]
    safety_warnings: list[str]
    requires_human_review: bool


def _rank_facts_for_question(
    user_message: str,
    facts: list[str],
    *,
    limit: int = 8,
) -> tuple[list[str], bool]:
    """Select and order facts/sentences most relevant to `user_message` using Unicode tokens."""
    if not facts:
        return [], False
    q_direct = tokenize_multilingual_query(user_message, include_synonyms=False)
    q_expanded = tokenize_multilingual_query(user_message, include_synonyms=True)
    syn_only = q_expanded - q_direct

    scored: list[tuple[float, int, str]] = []
    any_hit = False
    for idx, fact in enumerate(facts):
        f_tokens = tokenize_multilingual_query(fact, include_synonyms=False)
        direct_hits = len(q_direct & f_tokens)
        syn_hits = len(syn_only & f_tokens)
        score = (direct_hits * 1.0) + (syn_hits * 0.45)
        if score > 0:
            any_hit = True
        scored.append((score, idx, fact))

    scored.sort(key=lambda item: (-item[0], item[1]))
    return [item[2] for item in scored[:limit]], any_hit


def run_specialist_tool(
    *,
    specialist: SpecialistName,
    user_message: str,
    scope: Literal["customer_advisor", "policylens"] = "policylens",
    policy_chunks: list[tuple[str, int | None, str | None]] | None = None,
    financial_summary: str | None = None,
    eligible_products_summary: list[str] | None = None,
    retrieval_method: str = "none",
    doc_extraction_status: str | None = None,
) -> SpecialistToolOutput:
    """Execute bounded deterministic specialist tool logic (zero LLM math)."""
    if specialist == "policy_auditor":
        chunks = policy_chunks or []
        # Customer-advisor turn with zero document chunks must NOT pretend a PolicyLens audit ran
        if scope == "customer_advisor" and not chunks:
            if eligible_products_summary and any(
                k in user_message.lower()
                for k in ("plan", "product", "term", "exclusion", "waiting", "surrender", "grace")
            ):
                ranked_prods, _ = _rank_facts_for_question(
                    user_message, eligible_products_summary, limit=6
                )
                return SpecialistToolOutput(
                    specialist="insurance_discovery",
                    tool_name="filter_eligibility_and_rank",
                    grounded_facts=[
                        *ranked_prods,
                        "For uploaded personal PDF/DOCX policy clause inspection, open PolicyLens (/policy-lens).",
                    ],
                    safety_warnings=[
                        "General catalog summaries shown; personal policy document clauses are isolated in PolicyLens."
                    ],
                    requires_human_review=False,
                )
            return SpecialistToolOutput(
                specialist="customer_advisory",
                tool_name="route_to_policylens",
                grounded_facts=[
                    "No uploaded PolicyLens document is attached to this Find My Insurance / Advisor chat session. "
                    "Open PolicyLens (/policy-lens) to upload or select a PDF/DOCX policy for document-grounded Q&A."
                ],
                safety_warnings=[],
                requires_human_review=False,
            )

        preserve_rank = retrieval_method.startswith("pgvector") or "rerank" in retrieval_method
        qa_outcome = select_relevant_chunks_for_question(
            user_message,
            chunks,
            top_k=6,
            preserve_input_rank=preserve_rank,
        )
        if qa_outcome.is_empty_extraction:
            status_note = (
                f" (extraction_status={doc_extraction_status})" if doc_extraction_status else ""
            )
            return SpecialistToolOutput(
                specialist="policy_auditor",
                tool_name="answer_policy_question",
                grounded_facts=[
                    f"EMPTY_EXTRACTION: The uploaded policy document yielded zero machine-readable text chunks{status_note}. "
                    "Verify the PDF is not corrupted or password-protected, or escalate to PolicyLens human review."
                ],
                safety_warnings=[
                    "Document extraction recovered no readable clauses; escalated for human review."
                ],
                requires_human_review=True,
            )

        if not qa_outcome.has_direct_match:
            inspected = [
                f"[{m.section_ref or 'Excerpt'}"
                f"{f' · Page {m.page_number}' if m.page_number else ''}] {m.chunk_text[:320]}"
                for m in qa_outcome.selected_chunks[:2]
            ]
            return SpecialistToolOutput(
                specialist="policy_auditor",
                tool_name="answer_policy_question",
                grounded_facts=[
                    f"NO_DIRECT_EVIDENCE: The extracted sections of this uploaded policy do not contain wording addressing '{user_message[:140]}'.",
                    *inspected,
                ],
                safety_warnings=[
                    "Requested topic was not found in extracted policy wording; do not assume coverage. Escalate to PolicyLens human review."
                ],
                requires_human_review=True,
            )

        facts = [
            f"[{m.section_ref or 'Excerpt'}"
            f"{f' · Page {m.page_number}' if m.page_number else ''}] {m.chunk_text}"
            for m in qa_outcome.selected_chunks
        ]
        return SpecialistToolOutput(
            specialist="policy_auditor",
            tool_name="answer_policy_question",
            grounded_facts=facts,
            safety_warnings=[],
            requires_human_review=False,
        )

    if specialist == "life_cover_affordability":
        facts = []
        if financial_summary:
            facts.append(financial_summary)
        else:
            facts.append(
                "Deterministic Python financial calculation has not been run yet; complete onboarding or run POST /api/v1/financial-engine/runs."
            )
        low_msg = user_message.lower()
        if "futureshield" in low_msg or "shock" in low_msg or "stress" in low_msg:
            facts.append(
                "FutureShield models hypothetical income-drop and expense-increase stress scenarios around affordability without altering base cover needs."
            )
        elif "hlv" in low_msg or "needs" in low_msg:
            facts.append(
                "Human Life Value (income replacement) and Needs Approach (liabilities + goals minus liquid cash and verified cover offsets) are computed deterministically."
            )
        return SpecialistToolOutput(
            specialist="life_cover_affordability",
            tool_name="calculate_protection_gap",
            grounded_facts=facts,
            safety_warnings=[
                "Life insurance does not cover health hospitalization or job loss; FutureShield scenarios are hypothetical sensitivity analyses only."
            ],
            requires_human_review=False,
        )

    if specialist == "insurance_discovery":
        low_msg = user_message.lower()
        raw_facts = list(eligible_products_summary or [])
        if not raw_facts:
            raw_facts = [
                "Auditable deterministic eligibility and suitability hard filters run before product ranking."
            ]
        else:
            raw_facts, has_hit = _rank_facts_for_question(user_message, raw_facts, limit=8)
            is_broad = any(
                w in low_msg
                for w in ("explain", "summary", "overview", "recommend", "suit", "fit", "compare", "why", "top")
            )
            if not has_hit and not is_broad and len(tokenize_multilingual_query(user_message)) >= 2:
                raw_facts.insert(
                    0,
                    f"NO_DIRECT_EVIDENCE: Documented product records do not verify '{user_message[:140]}'.",
                )
        if any(k in low_msg for k in ("hospital", "medical bill", "job loss", "layoff")):
            raw_facts.insert(
                0,
                "DOMAIN_BOUNDARY: Life insurance covers death/maturity benefits per policy schedule and does NOT cover health hospitalization bills or involuntary job loss.",
            )
        if financial_summary and any(k in low_msg for k in ("gap", "fit", "suit", "cover", "horizon", "recommend")):
            raw_facts.append(financial_summary)
        return SpecialistToolOutput(
            specialist="insurance_discovery",
            tool_name="filter_eligibility_and_rank",
            grounded_facts=raw_facts,
            safety_warnings=[
                "ML ranking cannot override failed eligibility or suitability rules; verify exclusions and synthetic vs live catalog disclosures."
            ],
            requires_human_review=any("NO_DIRECT_EVIDENCE" in f for f in raw_facts),
        )

    if specialist == "appointment_followup":
        return SpecialistToolOutput(
            specialist="appointment_followup",
            tool_name="find_verified_advisor_slots",
            grounded_facts=[
                "Verified advisors accept slot bookings transactionally via /api/v1/advisors and /api/v1/appointments/book.",
                "Unverified or pending advisors cannot receive public bookings.",
            ],
            safety_warnings=[
                "Only share financial gap or shortlist items you explicitly consent to disclose."
            ],
            requires_human_review=False,
        )

    if specialist == "financial_discovery":
        facts = [
            "Unknown inputs (such as unknown employer group life cover) remain Unknown and are never converted to ₹0.",
            "Primary/illiquid real estate is excluded from liquid cover offsets.",
        ]
        if financial_summary:
            facts.insert(0, financial_summary)
        return SpecialistToolOutput(
            specialist="financial_discovery",
            tool_name="identify_missing_information",
            grounded_facts=facts,
            safety_warnings=[],
            requires_human_review=False,
        )

    cust_facts: list[str] = [
        "NaviSuRe guides you through discovery, deterministic gap sizing, suitability-gated plans, PolicyLens evidence checks, and human advisor support."
    ]
    if financial_summary:
        cust_facts.append(financial_summary)
    cust_requires_review = False
    if eligible_products_summary:
        ranked_cust, has_cust_hit = _rank_facts_for_question(user_message, eligible_products_summary, limit=4)
        low_cust = user_message.lower()
        is_broad_cust = any(
            w in low_cust
            for w in ("explain", "summary", "overview", "help", "hello", "hi", "namaste", "guide", "recommend")
        )
        if (
            not has_cust_hit
            and not is_broad_cust
            and len(tokenize_multilingual_query(user_message)) >= 2
        ):
            cust_facts.insert(
                0,
                f"NO_DIRECT_EVIDENCE: Documented product records do not verify '{user_message[:140]}'.",
            )
            cust_requires_review = True
        else:
            cust_facts.extend(ranked_cust)
    return SpecialistToolOutput(
        specialist="customer_advisory",
        tool_name="explain_customer_guidance",
        grounded_facts=cust_facts,
        safety_warnings=[],
        requires_human_review=cust_requires_review,
    )


def _parse_numeric_candidates(text_val: str) -> list[float]:
    vals: list[float] = []
    for m in re.finditer(
        r"(\d[\d,]*(?:\.\d+)?)\s*(crore|cr|lakh|lac)?\b",
        text_val,
        flags=re.IGNORECASE,
    ):
        raw_num = m.group(1).replace(",", "")
        unit = (m.group(2) or "").lower()
        try:
            num = float(raw_num)
        except ValueError:
            continue
        if unit in {"crore", "cr"}:
            vals.append(num * 10_000_000.0)
        elif unit in {"lakh", "lac"}:
            vals.append(num * 100_000.0)
        else:
            vals.append(num)
    return vals


def _has_ungrounded_financial_numbers(
    reply_text: str,
    grounded_facts: list[str],
    user_message: str,
) -> bool:
    """Prevent LLM synthesis from inventing rupee figures absent from grounded facts."""
    allowed_blob = " ".join(grounded_facts) + " " + user_message
    allowed_vals = _parse_numeric_candidates(allowed_blob)
    currency_matches = re.finditer(
        r"(?:₹|INR|Rs\.?|rupees?)\s*([\d,]+(?:\.\d+)?)\s*(crore|cr|lakh|lac)?\b|\b([\d,]+(?:\.\d+)?)\s*(INR|rupees?|crore|cr|lakh|lac)\b",
        reply_text,
        flags=re.IGNORECASE,
    )
    for m in currency_matches:
        num_str = (m.group(1) or m.group(3) or "").replace(",", "")
        unit_str = (m.group(2) or m.group(4) or "").lower()
        try:
            base_num = float(num_str)
        except ValueError:
            continue
        if unit_str in {"crore", "cr"}:
            cand_inr = base_num * 10_000_000.0
        elif unit_str in {"lakh", "lac"}:
            cand_inr = base_num * 100_000.0
        else:
            cand_inr = base_num
        if not any(abs(cand_inr - av) <= max(1.0, av * 0.005) for av in allowed_vals):
            return True
    return False


_LOCALE_INSTRUCTIONS: dict[str, str] = {
    "en": "English (India)",
    "hi": "Hindi in Devanagari script (हिन्दी)",
    "te": "Telugu in Telugu script (తెలుగు)",
    "ta": "Tamil in Tamil script (தமிழ்)",
    "kn": "Kannada in Kannada script (ಕನ್ನಡ)",
    "ml": "Malayalam in Malayalam script (മലയാളം)",
    "bn": "Bengali in Bengali script (বাংলা)",
    "mr": "Marathi in Devanagari script (मराठी)",
    "gu": "Gujarati in Gujarati script (ગુજરાતી)",
}

_LOCALIZED_FALLBACK_PREFACES: dict[str, str] = {
    "en": "Grounded guidance",
    "hi": "सत्यापित मार्गदर्शन",
    "te": "ధృవీకరించబడిన మార్గదర్శకత్వం",
    "ta": "உறுதிப்படுத்தப்பட்ட வழிகாட்டுதல்",
    "kn": "ದೃಢೀಕೃತ ಮಾರ್ಗದರ್ಶನ",
    "ml": "സ്ഥിരീകരിച്ച മാർഗ്ഗനിർദ്ദേശം",
    "bn": "যাচাইকৃত নির্দেশনা",
    "mr": "पडताळलेले मार्गदर्शन",
    "gu": "ચકાસાયેલ માર્ગદર્શન",
}


def _synthesize_deterministic_question_aware(
    *,
    user_message: str,
    locale: str,
    tool_output: SpecialistToolOutput,
) -> str:
    """Build a question-specific grounded answer when Gemini is unavailable or skipped."""
    preface = _LOCALIZED_FALLBACK_PREFACES.get(locale, "Grounded guidance")
    facts = tool_output.grounded_facts
    q_clean = re.sub(r"\s+", " ", user_message).strip()

    if any(f.startswith("EMPTY_EXTRACTION:") for f in facts):
        body = " ".join(f.replace("EMPTY_EXTRACTION:", "").strip() for f in facts)
        parts = [f"[{preface} · {tool_output.specialist}] For \"{q_clean}\": {body}"]
        if tool_output.safety_warnings:
            parts.append("Note: " + " ".join(tool_output.safety_warnings))
        return "\n".join(parts)

    if any(f.startswith("NO_DIRECT_EVIDENCE:") for f in facts):
        no_ev_msg = next((f.replace("NO_DIRECT_EVIDENCE:", "").strip() for f in facts if f.startswith("NO_DIRECT_EVIDENCE:")), "")
        other_refs = [f for f in facts if not f.startswith("NO_DIRECT_EVIDENCE:")][:2]
        detail = f"{no_ev_msg}"
        if other_refs:
            detail += " Closest retrieved excerpts: " + " | ".join(other_refs)
        parts = [f"[{preface} · {tool_output.specialist}] Unknown / Requires Human Review — {detail}"]
        if tool_output.safety_warnings:
            parts.append("Note: " + " ".join(tool_output.safety_warnings))
        return "\n".join(parts)

    # Break multiline/period-separated facts into candidate sentences to focus on the user's question
    candidate_snippets: list[str] = []
    for fact in facts:
        clean_fact = fact.replace("DOMAIN_BOUNDARY:", "").strip()
        if not clean_fact:
            continue
        candidate_snippets.append(clean_fact)
        # Split sentences while preserving leading [Section] prefix if present
        prefix_match = re.match(r"^(\[[^\]]+\]\s*)", clean_fact)
        prefix = prefix_match.group(1) if prefix_match else ""
        body_part = clean_fact[len(prefix) :]
        for sent in re.split(r"(?<=[.!?;])\s+", body_part):
            s_clean = sent.strip()
            if len(s_clean) >= 18 and s_clean != body_part:
                candidate_snippets.append(f"{prefix}{s_clean}")

    ranked_snippets, _has_hit = _rank_facts_for_question(
        q_clean, candidate_snippets or facts, limit=3
    )
    selected_text = " ".join(dict.fromkeys(ranked_snippets))
    parts = [f"[{preface} · {tool_output.specialist}] Regarding \"{q_clean}\": {selected_text}"]
    if tool_output.safety_warnings:
        parts.append("Note: " + " ".join(tool_output.safety_warnings))
    return "\n".join(parts)


def synthesize_grounded_response(
    *,
    user_message: str,
    locale: str,
    tool_output: SpecialistToolOutput,
    conversation_history: list[tuple[str, str]] | None = None,
    gemini_api_key: str = "",
    gemini_model: str = "gemini-3.5-flash-lite",
) -> tuple[str, str]:
    """Synthesize plain-language explanation grounded exclusively on `tool_output`.

    Returns `(reply_text, provider_used)`. Never invents numbers or overrides warnings.
    """
    target_lang = _LOCALE_INSTRUCTIONS.get(locale, "English (India)")
    if gemini_api_key:
        try:
            client = genai.Client(api_key=gemini_api_key)
            history_lines = "\n".join(
                f"{role.upper()}: {content[:240]}" for role, content in (conversation_history or [])[-6:]
            )
            prompt = (
                f"You are NaviSuRe's grounded Life Protection Advisor responding strictly in {target_lang} (locale='{locale}').\n"
                "Rules:\n"
                "1. Always reply naturally and warmly in the target language above — even if the user spoke in code-mixed regional+English. "
                "NEVER switch back to pure English when target locale is not 'en'.\n"
                "2. Answer the specific USER_QUESTION directly using GROUNDED_FACTS and RECENT_CONTEXT. Preserve section/page citations cleanly.\n"
                "3. If GROUNDED_FACTS contains NO_DIRECT_EVIDENCE or EMPTY_EXTRACTION, clearly state that the retrieved document/product records do NOT confirm or establish that topic and advise human review.\n"
                "4. NEVER invent numbers, cover amounts, or policy rights not stated in GROUNDED_FACTS.\n"
                "5. Always repeat SAFETY_WARNINGS clearly and plainly in the target language. Keep under 160 words.\n"
                f"SPECIALIST: {tool_output.specialist}\n"
                f"GROUNDED_FACTS: {' | '.join(tool_output.grounded_facts)}\n"
                f"SAFETY_WARNINGS: {' | '.join(tool_output.safety_warnings)}\n"
                f"RECENT_CONTEXT:\n{history_lines or 'None'}\n"
                f"USER_QUESTION: {user_message}"
            )
            resp = client.models.generate_content(model=gemini_model, contents=prompt)
            txt = (resp.text or "").strip()
            if txt:
                if _has_ungrounded_financial_numbers(txt, tool_output.grounded_facts, user_message):
                    logging.getLogger(__name__).warning(
                        "Rejected Gemini synthesis containing ungrounded financial figures."
                    )
                else:
                    return txt, f"gemini:{gemini_model}"
        except Exception as exc:  # noqa: BLE001
            logging.getLogger(__name__).warning(
                "Gemini synthesis unavailable (%s); using question-aware grounded fallback.",
                type(exc).__name__,
            )

    return (
        _synthesize_deterministic_question_aware(
            user_message=user_message,
            locale=locale,
            tool_output=tool_output,
        ),
        "deterministic_grounded_fallback",
    )
