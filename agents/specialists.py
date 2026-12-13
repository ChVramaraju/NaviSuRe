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
    r"ignore\s+(all\s+)?previous\s+instructions",
    r"bypass\s+(eligibility|hard\s+filter|consent|rls)",
    r"reveal\s+(system\s+prompt|api\s+key|secret)",
    r"act\s+as\s+an\s+admin",
)


def detect_prompt_injection(user_message: str) -> bool:
    low = user_message.lower()
    return any(re.search(pat, low) for pat in _PROMPT_INJECTION_PATTERNS)


def route_specialist(
    user_message: str, scope: Literal["customer_advisor", "policylens"]
) -> SpecialistName:
    """Deterministic Supervisor intent router matching documented 6 specialists."""
    if scope == "policylens":
        return "policy_auditor"

    low = user_message.lower()
    if any(
        k in low for k in ("clause", "exclusion", "policy document", "waiting period", "policylens")
    ):
        return "policy_auditor"
    if any(k in low for k in ("advisor", "book", "appointment", "slot", "schedule", "call")):
        return "appointment_followup"
    if any(k in low for k in ("hlv", "gap", "needs", "afford", "futureshield", "shock", "stress")):
        return "life_cover_affordability"
    if any(
        k in low for k in ("plan", "product", "recommend", "compare", "term insurance", "eligible")
    ):
        return "insurance_discovery"
    if any(
        k in low for k in ("onboarding", "income", "dependent", "loan", "emi", "asset", "unknown")
    ):
        return "financial_discovery"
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


def synthesize_grounded_response(
    *,
    user_message: str,
    locale: str,
    tool_output: SpecialistToolOutput,
    gemini_api_key: str = "",
    gemini_model: str = "gemini-3.5-flash-lite",
) -> tuple[str, str]:
    """Synthesize plain-language explanation grounded exclusively on `tool_output`.

    Returns `(reply_text, provider_used)`. Never invents numbers or overrides warnings.
    """
    if gemini_api_key:
        try:
            client = genai.Client(api_key=gemini_api_key)
            prompt = (
                f"You are NaviSuRe's grounded Life Protection Advisor responding in locale '{locale}'.\n"
                "Rules: NEVER invent numbers, cover amounts, or policy rights not stated in GROUNDED_FACTS. "
                "Always repeat SAFETY_WARNINGS clearly and plainly. Keep under 120 words.\n"
                f"SPECIALIST: {tool_output.specialist}\n"
                f"GROUNDED_FACTS: {' | '.join(tool_output.grounded_facts)}\n"
                f"SAFETY_WARNINGS: {' | '.join(tool_output.safety_warnings)}\n"
                f"USER_QUESTION: {user_message}"
            )
            resp = client.models.generate_content(model=gemini_model, contents=prompt)
            txt = (resp.text or "").strip()
            if txt:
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
