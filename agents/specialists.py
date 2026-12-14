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

from navisure_docintel import verify_claim_against_chunks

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
        "मినహాయింపు",
        "காத்திருப்பு",
        "শর্তাবলী",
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
        "சந்திப்பு",
        "એપોઇન્ટમેન્ટ",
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
        "பாதுகாப்பு இடைவெளி",
        "പ്രൊട്ടക്ഷൻ ഗ്യാപ്പ്",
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
        "పాత్రత",
        "ప్లాన్లు",
        "திட்டங்களை",
        "मुदत विमा",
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
        "சேமிப்பு",
        "আয়",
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


def run_specialist_tool(
    *,
    specialist: SpecialistName,
    user_message: str,
    policy_chunks: list[tuple[str, int | None, str | None]] | None = None,
    financial_summary: str | None = None,
    eligible_products_summary: list[str] | None = None,
) -> SpecialistToolOutput:
    """Execute bounded deterministic specialist tool logic (zero LLM math)."""
    if specialist == "policy_auditor":
        verdict = verify_claim_against_chunks(user_message, policy_chunks or [])
        facts = [f"Verdict: {verdict.verdict}", verdict.explanation] + verdict.supporting_quotes
        return SpecialistToolOutput(
            specialist="policy_auditor",
            tool_name="verify_policy_claim",
            grounded_facts=facts,
            safety_warnings=(
                ["Evidence is insufficient or conflicting; escalated for human review."]
                if verdict.requires_human_review
                else []
            ),
            requires_human_review=verdict.requires_human_review,
        )

    if specialist == "life_cover_affordability":
        facts = [
            financial_summary
            or "Deterministic Python financial calculation not run yet; complete discovery inputs or trigger POST /api/v1/financial-engine/runs."
        ]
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
        facts = eligible_products_summary or [
            "Auditable deterministic eligibility and suitability hard filters run before product ranking."
        ]
        return SpecialistToolOutput(
            specialist="insurance_discovery",
            tool_name="filter_eligibility_and_rank",
            grounded_facts=facts,
            safety_warnings=[
                "ML ranking cannot override failed eligibility or suitability rules; check exclusions and synthetic fixture notices."
            ],
            requires_human_review=False,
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
        return SpecialistToolOutput(
            specialist="financial_discovery",
            tool_name="identify_missing_information",
            grounded_facts=[
                "Unknown inputs (such as unknown employer group life cover) remain Unknown and are never converted to ₹0.",
                "Primary/illiquid real estate is excluded from liquid cover offsets.",
            ],
            safety_warnings=[],
            requires_human_review=False,
        )

    return SpecialistToolOutput(
        specialist="customer_advisory",
        tool_name="explain_customer_guidance",
        grounded_facts=[
            "NaviSuRe guides you through discovery, deterministic gap sizing, suitability-gated plans, PolicyLens evidence checks, and human advisor support."
        ],
        safety_warnings=[],
        requires_human_review=False,
    )


def _has_ungrounded_financial_numbers(
    reply_text: str,
    grounded_facts: list[str],
    user_message: str,
) -> bool:
    """Prevent LLM synthesis from inventing rupee figures absent from grounded facts."""
    allowed_blob = " ".join(grounded_facts) + " " + user_message
    allowed_nums = set(re.findall(r"\b\d[\d,]*(?:\.\d+)?\b", allowed_blob))
    currency_nums = re.findall(
        r"(?:₹|INR|Rs\.?|rupees?)\s*([\d,]+(?:\.\d+)?)\b|\b([\d,]{4,}(?:\.\d+)?)\s*(?:INR|rupees?|crore|lakh)",
        reply_text,
        flags=re.IGNORECASE,
    )
    for g1, g2 in currency_nums:
        val = (g1 or g2).replace(",", "")
        normalized_allowed = {n.replace(",", "") for n in allowed_nums}
        if val and val not in normalized_allowed:
            return True
    return False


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
    if gemini_api_key:
        try:
            client = genai.Client(api_key=gemini_api_key)
            history_lines = "\n".join(
                f"{role.upper()}: {content[:240]}" for role, content in (conversation_history or [])[-6:]
            )
            prompt = (
                f"You are NaviSuRe's grounded Life Protection Advisor responding in locale '{locale}'.\n"
                "Rules: NEVER invent numbers, cover amounts, or policy rights not stated in GROUNDED_FACTS. "
                "Always repeat SAFETY_WARNINGS clearly and plainly. Keep under 120 words.\n"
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
        except Exception as exc:
            logging.getLogger(__name__).warning(
                "Gemini synthesis unavailable (%s); using deterministic grounded response.",
                type(exc).__name__,
            )

    parts = [f"[{tool_output.specialist}] " + " ".join(tool_output.grounded_facts)]
    if tool_output.safety_warnings:
        parts.append("Note: " + " ".join(tool_output.safety_warnings))
    return "\n".join(parts), "deterministic_grounded_fallback"
