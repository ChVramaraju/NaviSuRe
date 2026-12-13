# NaviSuRe Authentication & Row-Level Security Specification

## 1. Supabase Auth Baseline (`supabase/config.toml`)

- **Project ID:** `navisure-platform`
- **Public Signup (`enable_signup = true`):** Allowed for customers only (`enable_anonymous_sign_ins = false`); 6-digit email OTP confirmation (`otp_length = 6`, `otp_expiry = 600`, `double_confirm_changes = true`); minimum 8-character alphanumeric + mixed-case password policy (`lower_upper_letters_digits`).
- **Gated Channels Disabled by Default:** `[auth.sms]` (`enable_signup = false`, `enable_confirmations = false`) and `[auth.external.google]` (`enabled = false`) stay disabled until Indian provider/regulatory verification is completed.
- **Private Storage Bucket:** `policy-documents` (`public = false`, `15MiB`, PDF & DOCX MIME whitelist only).
- **Custom Access Token Hook:** `[auth.hook.custom_access_token]` invokes `pg-functions://postgres/public/custom_access_token_hook`.

---

## 2. Identity Provisioning & Anti-Escalation Architecture (`0003`)

1. **Auth Signup Provisioning Trigger (`on_auth_user_created` -> `handle_new_auth_user()`):**
   - Fires `AFTER INSERT ON auth.users`.
   - Upserts `public.users` (`data_origin = 'live_verified'`, validated locale from the 9 supported languages defaulting to `'en'`).
   - Unconditionally inserts `('customer'::public.app_role, is_active = true)` into `public.user_roles`, ignoring any client-supplied role in `raw_user_meta_data`.
2. **JWT Claim Authority (`custom_access_token_hook(event jsonb)`):**
   - Resolves highest active role from `public.user_roles` (`admin > ops > advisor > customer`) and `account_status` from `public.users`.
   - Injects `app_metadata.navisure_role` and `app_metadata.account_status` into the issued JWT claims.
3. **Database Session Identity Helpers:**
   - `navisure_current_user_id()` extracts UUID strictly from `current_setting('request.jwt.claims', true)` (`sub`) and rejects `deactivated` accounts.
   - `navisure_current_role()` ignores client headers/metadata and queries active roles in `public.user_roles` (`active` or `pending_verification` accounts only).
4. **Anti-Self-Lockout & Column Governance Triggers:**
   - `enforce_user_role_governance()` (`BEFORE UPDATE OR DELETE ON public.user_roles`) blocks demoting or deleting the final active `admin`.
   - `enforce_user_column_governance()` (`BEFORE UPDATE ON public.users`) permits self-edits of preference fields (`full_name`, `preferred_locale`, `city_band`) while blocking customers/advisors from altering `account_status` or provenance flags without `admin`/`service_role`.
   - `enforce_advisor_column_governance()` (`BEFORE UPDATE ON public.advisors`) splits practice profile updates (self advisor), checklist pre-review (`ops` toggle `checklist_reviewed` only), and formal `verification_stage` decisions (`admin` only).

---

## 3. Complete Role & RLS Access Matrix (`0009_rls_policies.sql`)

All **52 domain tables** enforce both `ENABLE ROW LEVEL SECURITY` and `FORCE ROW LEVEL SECURITY`.

| Domain / Tables | `anon` | `customer` | `advisor` | `ops` | `admin` | `service_role` |
|---|---|---|---|---|---|---|
| `insurers`, `insurance_products`, `product_versions` | `SELECT` published items only | `SELECT` published items | `SELECT` published items | `SELECT` all + draft governance | Full catalog lifecycle (`draft`/`published_demo`/`published_live`) | Full |
| `eligibility_rules`, `consent_templates` | `SELECT` active items | `SELECT` active items | `SELECT` active items | `SELECT` all | Full governance | Full |
| `users`, `user_roles` | Denied (no grant + RLS) | Own `users` profile (`SELECT`/safe `UPDATE`), own roles (`SELECT` only) | Own profile + role (`SELECT`) | `SELECT` governance | Manage roles (anti-lockout guarded) | Full |
| `customer_consents`, `customer_consent_events`, `privacy_requests` | Denied | Full own consent grant/revoke + requests | No access | View/triage `privacy_requests` (cannot forge consent) | View/triage `privacy_requests` (cannot silently flip customer consent) | Full |
| `customer_profiles`, dependents, income, expenses, assets, liabilities, goals, covers, snapshots | Denied | Full CRUD on own rows | **Zero direct table access** | **Zero raw financial table access** (uses scrubbed view) | **Zero raw financial table access** (uses scrubbed view) | Full |
| `financial_calculation_*`, `financial_scenario_runs`, `futureshield_scenario_runs` | Denied | Own runs (`SELECT`/`INSERT`) | Zero direct access | Zero direct access | Zero raw access | Full |
| `policy_documents`, `sections`, `evidence_chunks`, `claim_verifications`, `ingestion_jobs` | Denied | Own private docs + catalog docs (`SELECT`); manage own uploads | **Zero access** (`isolated_strict_rls`) | Operational triage | `policylens_human_reviews` + catalog doc governance | Full |
| `recommendation_*`, `recommendation_audit_findings` | Denied | Own recommendation runs/candidates | Zero direct access | Read audit findings | Read & triage `recommendation_audit_findings` | Full |
| `advisors`, `advisor_availability_slots` | `SELECT` **verified** advisors + open slots | `SELECT` verified advisors + open slots | Manage own profile text (`checklist_reviewed` / `verification_stage` locked) + own slots | `SELECT` all + toggle `checklist_reviewed` ONLY | Verify / suspend / reject advisors | Full |
| `appointments`, `appointment_events`, `advisor_follow_ups` | Denied | Own appointments; follow-ups only if `share_follow_up_with_customer = true` | Assigned appointments + write own follow-ups | `SELECT` ops view | Read/manage governance | Full via `book_advisor_slot()` |
| `admin_customer_scrubbed_summaries` (View) | Denied | 0 rows (`security_barrier = true`) | 0 rows | PII-scrubbed counts & status only | PII-scrubbed counts & status only | Full |
| `advisor_consented_customer_briefs` (View) | Denied | Denied unless admin/assigned advisor | Assigned appointments ONLY; gap/horizon/shortlist auto-redacted to `NULL`/`[]` when share toggle OR `customer_consents` revoked | Denied | Read governance | Full |
| `audit_logs` (WORM) | Denied | Denied | Denied | `SELECT` audit trail | `SELECT` audit trail (`UPDATE`/`DELETE` blocked for ALL roles incl. `service_role`) | `INSERT` + `SELECT` only |
| `model_registry_entries`, `model_evaluation_runs`, `global_platform_config` | Denied | Denied | Denied | `SELECT` | Governance updates (locked safety constraints cannot be bypassed) | Full |
| `ai_conversations`, `ai_messages`, `ai_checkpoints`, `ai_tool_execution_records` | Denied | Own rows only (`policy_document_id` scoped when `policylens`) | **Zero access** | **Zero access** | **Zero access** | Full |
