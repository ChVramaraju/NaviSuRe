"""LangGraph Supervisor StateGraph orchestrating NaviSuRe's 6 Specialist Agents."""

from __future__ import annotations

from typing import Any, Literal, TypedDict

from langchain_core.runnables import RunnableConfig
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
    policy_chunks: list[tuple[str, int | None, str | None] | tuple[str, int | None, str | None, str | None]]
    retrieval_method: str
    doc_extraction_status: str | None
    financial_summary: str | None
    eligible_products_summary: list[str] | None
    conversation_history: list[tuple[str, str]]
    ml_intent_hint: str | None
    ml_intent_confidence: float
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
    loc = str(state.get("locale") or "en")
    if detect_prompt_injection(msg):
        localized_refusals = {
            "en": "I cannot bypass NaviSuRe consent, eligibility, or security rules. Ask about your protection needs, plans, or policy clauses and I will help transparently.",
            "hi": "मैं NaviSuRe की सहमति, पात्रता या सुरक्षा नियमों को बायपास नहीं कर सकता। अपनी सुरक्षा ज़रूरतों, योजनाओं या पॉलिसी शर्तों के बारे में पूछें।",
            "te": "NaviSuRe సమ్మతి, అర్హత లేదా భద్రతా నియమాలను నేను దాటవేయలేను. మీ రక్షణ అవసరాలు, ప్లాన్లు లేదా పాలసీ నిబంధనల గురించి అడగండి.",
            "ta": "NaviSuRe ஒப்புதல், தகுதி அல்லது பாதுகாப்பு விதிகளை என்னால் மீற முடியாது. உங்கள் பாதுகாப்பு தேவைகள் அல்லது பாலிசி விதிகள் குறித்து கேளுங்கள்.",
            "kn": "NaviSuRe ಸಮ್ಮತಿ, ಅರ್ಹತೆ ಅಥವಾ ಭದ್ರತಾ ನಿಯಮಗಳನ್ನು ನಾನು ಮೀರಲು ಸಾಧ್ಯವಿಲ್ಲ. ನಿಮ್ಮ ರಕ್ಷಣಾ ಅಗತ್ಯಗಳು ಅಥವಾ ಪಾಲಿಸಿ ನಿಯಮಗಳ ಬಗ್ಗೆ ಕೇಳಿ.",
            "ml": "NaviSuRe സമ്മതമോ യോഗ്യതയോ സുരക്ഷാ നിയമങ്ങളോ മറികടക്കാൻ എനിക്കാവില്ല. നിങ്ങളുടെ സുരക്ഷാ ആവശ്യങ്ങളോ പോളിസി വ്യവസ്ഥകളോ ചോദിക്കാം.",
            "bn": "আমি NaviSuRe-এর সম্মতি, যোগ্যতা বা নিরাপত্তা নিয়ম লঙ্ঘন করতে পারি না। আপনার সুরক্ষা প্রয়োজন বা পলিসি শর্ত সম্পর্কে জিজ্ঞাসা করুন।",
            "mr": "मी NaviSuRe ची संमती, पात्रता किंवा सुरक्षा नियम बाजूला सारू शकत नाही. तुमच्या संरक्षण गरजा किंवा पॉलिसी अटींबद्दल विचारा.",
            "gu": "હું NaviSuRe ની સંમતિ, પાત્રતા અથવા સુરક્ષા નિયમો ઓળંગી શકતો નથી. તમારી સુરક્ષા જરૂરિયાતો કે પોલિસીની શરતો વિશે પૂછો.",
        }
        return {
            "blocked_injection": True,
            "selected_specialist": "customer_advisory",
            "tool_name": "security_injection_guard",
            "grounded_facts": [
                "Request blocked: NaviSuRe cannot bypass eligibility filters, consent checks, or system safeguards."
            ],
            "safety_warnings": [],
            "requires_human_review": False,
            "assistant_reply": localized_refusals.get(loc, localized_refusals["en"]),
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
        scope=state.get("scope", "customer_advisor"),
        policy_chunks=state.get("policy_chunks"),
        financial_summary=state.get("financial_summary"),
        eligible_products_summary=state.get("eligible_products_summary"),
        retrieval_method=str(state.get("retrieval_method") or "none"),
        doc_extraction_status=state.get("doc_extraction_status"),
    )
    return {
        "selected_specialist": out.specialist,
        "tool_name": out.tool_name,
        "grounded_facts": out.grounded_facts,
        "safety_warnings": out.safety_warnings,
        "requires_human_review": out.requires_human_review,
    }


def _synthesizer_node(state: AdvisorGraphState, config: RunnableConfig | None = None) -> AdvisorGraphState:
    configurable = (config or {}).get("configurable") or {}
    gemini_api_key = str(configurable.get("gemini_api_key") or "")
    gemini_model = str(
        configurable.get("gemini_model") or state.get("gemini_model") or "gemini-3.5-flash-lite"
    )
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
        gemini_api_key=gemini_api_key,
        gemini_model=gemini_model,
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
