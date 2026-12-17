"""NaviSuRe Stage 2 Backend-to-Database Contracts (Typed Interface for apps/api).

Defines canonical enum mirrors, JWT verification context contracts, and SQL table
ownership boundaries derived from migrations 0001..0009. FastAPI routes and
SQLAlchemy async session engines will consume these contracts in Stage 2
(`ramaraju-backend`), preserving `postgresql` + Row-Level Security as the system of record.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Literal

AppRole = Literal["customer", "advisor", "admin", "ops"]
SupportedLocale = Literal["en", "hi", "te", "ta", "kn", "ml", "bn", "mr", "gu"]
ConsentPurpose = Literal[
    "financial_analysis",
    "ai_advisory",
    "insurance_suitability_matching",
    "policy_document_intelligence",
    "voice_calling",
    "email_notifications",
    "sms_notifications",
    "whatsapp_notifications",
]

RLS_PROTECTED_TABLES: tuple[str, ...] = (
    "users",
    "user_roles",
    "consent_templates",
    "customer_consents",
    "customer_consent_events",
    "privacy_requests",
    "customer_profiles",
    "customer_profile_field_states",
    "customer_dependents",
    "customer_income_streams",
    "customer_expense_items",
    "customer_assets",
    "customer_liabilities",
    "customer_goals",
    "customer_existing_covers",
    "customer_discovery_snapshots",
    "financial_calculation_runs",
    "financial_calculation_breakdowns",
    "financial_scenario_runs",
    "futureshield_scenario_runs",
    "insurers",
    "insurance_products",
    "product_versions",
    "eligibility_rules",
    "policy_documents",
    "policy_document_sections",
    "evidence_chunks",
    "policy_claim_verifications",
    "policylens_human_reviews",
    "ingestion_jobs",
    "product_extraction_evidence",
    "recommendation_runs",
    "recommendation_hard_filter_results",
    "recommendation_candidates",
    "recommendation_audit_findings",
    "advisors",
    "advisor_availability_slots",
    "appointments",
    "appointment_events",
    "advisor_follow_ups",
    "feedback_items",
    "notification_preferences",
    "notifications",
    "outbox_events",
    "webhook_deliveries",
    "audit_logs",
    "model_registry_entries",
    "model_evaluation_runs",
    "global_platform_config",
    "ai_conversations",
    "ai_messages",
    "ai_checkpoints",
    "ai_tool_execution_records",
)

EXPECTED_SYNTHETIC_COUNTS: dict[str, int] = {
    "consent_templates": 8,
    "insurers": 10,
    "insurance_products": 14,
    "eligibility_rules": 3,
    "advisors": 15,
    "advisor_availability_slots": 35,
    "customer_profiles": 200,
    "model_registry_entries": 6,
}


@dataclass(frozen=True, slots=True)
class AuthenticatedDbContext:
    """Server-verified session context injected per HTTP request into SQLAlchemy/PostgreSQL RLS.

    Backend must execute:
      SELECT set_config('request.jwt.claims', json_build_object('sub', user_id, 'role', 'authenticated')::text, true);
      SET LOCAL ROLE authenticated;
    NEVER trust client-supplied `role` or `user_id` headers/body fields.
    """

    user_id: str
    role: AppRole
    account_status: Literal["active", "suspended", "pending_verification", "deletion_requested", "deactivated"]
    jwt_subject: str
