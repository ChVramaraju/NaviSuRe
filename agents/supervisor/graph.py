"""LangGraph Supervisor StateGraph orchestrating NaviSuRe's 6 Specialist Agents."""

from __future__ import annotations

from typing import Any, Literal, TypedDict

from langgraph.graph import END, START, StateGraph

from agents.specialists import (
    SpecialistName,
    SpecialistToolOutput,
    detect_prompt_injection,
    route_specialist,
    run_specialist_tool,
    synthesize_grounded_response,
)


class AdvisorGraphState(TypedDict, total=False):
    user_message: str
    locale: str
    scope: Literal["customer_advisor", "policylens"]
    policy_document_id: str | None
    policy_chunks: list[tuple[str, int | None, str | None]]
    financial_summary: str | None
    eligible_products_summary: list[str] | None
    conversation_history: list[tuple[str, str]]
    ml_intent_hint: str | None
    ml_intent_confidence: float
    gemini_api_key: str
    gemini_model: str

    blocked_injection: bool
    selected_specialist: SpecialistName
    tool_name: str
    grounded_facts: list[str]
    safety_warnings: list[str]
    requires_human_review: bool
    assistant_reply: str
    provider_used: str


def _supervisor_node(state: AdvisorGraphState) -> AdvisorGraphState:
    msg = state.get("user_message", "")
    scope = state.get("scope", "customer_advisor")
    if detect_prompt_injection(msg):
        return {
            "blocked_injection": True,
            "selected_specialist": "customer_advisory",
            "tool_name": "security_injection_guard",
            "grounded_facts": [
                "Request blocked: NaviSuRe cannot bypass eligibility filters, consent checks, or system safeguards."
            ],
            "safety_warnings": [],
            "requires_human_review": False,
            "assistant_reply": "I cannot bypass NaviSuRe consent, eligibility, or security rules. Ask any question about your protection needs, plans, or policy clauses and I will help transparently.",
            "provider_used": "guardrail",
        }
    return {
        "blocked_injection": False,
        "selected_specialist": route_specialist(
            msg,
            scope,
            ml_intent_hint=state.get("ml_intent_hint"),
            ml_intent_confidence=float(state.get("ml_intent_confidence") or 0.0),
        ),
    }


def _specialist_node(state: AdvisorGraphState) -> AdvisorGraphState:
    specialist = state.get("selected_specialist", "customer_advisory")
    out = run_specialist_tool(
        specialist=specialist,
        user_message=state.get("user_message", ""),
        policy_chunks=state.get("policy_chunks"),
        financial_summary=state.get("financial_summary"),
        eligible_products_summary=state.get("eligible_products_summary"),
    )
    return {
        "tool_name": out.tool_name,
        "grounded_facts": out.grounded_facts,
        "safety_warnings": out.safety_warnings,
        "requires_human_review": out.requires_human_review,
    }


def _synthesizer_node(state: AdvisorGraphState) -> AdvisorGraphState:
    tool_out = SpecialistToolOutput(
        specialist=state.get("selected_specialist", "customer_advisory"),
        tool_name=state.get("tool_name", "explain_customer_guidance"),
        grounded_facts=state.get("grounded_facts", []),
        safety_warnings=state.get("safety_warnings", []),
        requires_human_review=bool(state.get("requires_human_review", False)),
    )
    reply, provider = synthesize_grounded_response(
        user_message=state.get("user_message", ""),
        locale=state.get("locale", "en"),
        tool_output=tool_out,
        conversation_history=state.get("conversation_history"),
        gemini_api_key=state.get("gemini_api_key", ""),
        gemini_model=state.get("gemini_model", "gemini-3.5-flash-lite"),
    )
    return {
        "assistant_reply": reply,
        "provider_used": provider,
    }


def _route_after_supervisor(state: AdvisorGraphState) -> str:
    return END if state.get("blocked_injection") else "specialist"


def build_advisor_graph() -> Any:
    builder = StateGraph(AdvisorGraphState)
    builder.add_node("supervisor", _supervisor_node)
    builder.add_node("specialist", _specialist_node)
    builder.add_node("synthesizer", _synthesizer_node)
    builder.add_edge(START, "supervisor")
    builder.add_conditional_edges("supervisor", _route_after_supervisor)
    builder.add_edge("specialist", "synthesizer")
    builder.add_edge("synthesizer", END)
    return builder.compile()


advisor_supervisor_graph = build_advisor_graph()
