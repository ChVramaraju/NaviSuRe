# NaviSuRe — n8n Migration Dependency, Compatibility & Credential Checklist

## 1. Compatibility Differences: Docker n8n (`3.5.6`) → n8n Cloud (`3.6.6` Trial)

1. **Docker Internal Hostname Unavailable in n8n Cloud:**
   - **Docker source:** Fallback URL used `'http://host.docker.internal:58000'`.
   - **Cloud adjustment:** Fallback URL updated to `'https://api.syntraxapp.xyz'` (live Railway backend API).
2. **`$env` Expression Access Restricted in n8n Cloud:**
   - **Docker source:** `($env.NAVISURE_API_BASE_URL || '...')` and `$env.N8N_WEBHOOK_SECRET || 'navisure-local-n8n-hmac-dev-key'`.
   - **Cloud adjustment:** Replaced `$env.NAVISURE_API_BASE_URL` with n8n Cloud Project/Instance Variable **`$vars.NAVISURE_API_BASE_URL`** (`Variables` feature verified enabled on `ramaraju.app.n8n.cloud`).
3. **Elimination of Hardcoded Dev Secret Fallback (`05` & `06`):**
   - **Docker source:** Scheduled HTTP Request nodes fell back to literal `'navisure-local-n8n-hmac-dev-key'`.
   - **Cloud adjustment:** Removed dev fallback completely and configured those two scheduled nodes (`05` & `06`) to require an encrypted n8n **`HTTP Header Auth`** credential (`authentication: "genericCredentialType"`, `genericAuthType: "httpHeaderAuth"`) carrying header `X-NaviSuRe-Cron-Secret`.
4. **Activation Safety:**
   - All 8 workflows are adapted with `"active": false` so nothing runs live or sends customer/ingestion triggers without explicit authorization and credential verification.

---

## 2. Discovered Service Dependencies

- **Backend API (`https://api.syntraxapp.xyz` / Railway `navisure-api`):**
  - `POST /api/v1/automation/n8n-event` — called by webhook reconciliation nodes across all 8 workflows (`01`..`08`); enforces HMAC-SHA256 `X-NaviSuRe-Signature` verification and `idempotency_key` deduplication in `public.webhook_deliveries` + `public.outbox_events`.
  - `POST /api/v1/automation/scheduled/appointment-reminders` — called hourly by Workflow `05`; verifies `X-NaviSuRe-Cron-Secret` and queues `appointment.reminder_24h` outbox events.
  - `POST /api/v1/automation/scheduled/olostep-refresh` — called daily by Workflow `06`; verifies `X-NaviSuRe-Cron-Secret`, probes allowed insurer URLs server-side via Olostep (`OLOSTEP_API_KEY` on FastAPI/Railway), and records checksum drift into `public.outbox_events`.
- **PostgreSQL (`public.outbox_events`, `public.webhook_deliveries`, `public.notification_preferences`, `public.appointments`, `public.ingestion_jobs`) & Redis + ARQ (`automation/workers/outbox_processor.py`):**
  - Note: In current Railway free/hybrid deployment, FastAPI invokes n8n endpoints on demand or via configured `N8N_WEBHOOK_BASE_URL`; ARQ outbox worker (`navisure-worker`) and Resend (`RESEND_API_KEY`) run backend/worker-side rather than calling Gemini/Hugging Face/Resend/Sarvam nodes directly inside n8n workflows.
- **External APIs Referenced Directly by n8n Nodes vs Backend:**
  - Directly in n8n nodes (`01`..`08`): **NaviSuRe Backend HTTP REST API ONLY** (`webhooks` + `httpRequest`).
  - Indirectly via FastAPI backend when triggered by Workflow `06`: **Olostep Web Scrape API** (uses Railway `OLOSTEP_API_KEY`).
  - Gemini AI, Hugging Face Space, Supabase, PostgreSQL, Resend, and Sarvam AI are **NOT** configured as direct n8n credentials in the 8 workflows (they are invoked by FastAPI/ARQ backend services directly).

---

## 3. Destination n8n Cloud Variable & Credential Checklist

| Item | Type | Workflows Using It | Required Value / Format (No Secrets Stored Here) | Status |
|---|---|---|---|---|
| `NAVISURE_API_BASE_URL` | n8n Variable (`$vars`) | All `01`–`08` | `https://api.syntraxapp.xyz` (non-secret URL) | Configured in UI (Phase A3/A4) |
| `NaviSuRe Cron Auth` | n8n Credential (`HTTP Header Auth`) | `05` (`Run Scheduled Appointment Reminders`), `06` (`Run Scheduled Olostep Freshness Check`) | Header Name: `X-NaviSuRe-Cron-Secret` · Value: owner's live Railway `N8N_WEBHOOK_SECRET` | **Pending Owner Secret Entry / Link** (workflows kept `Inactive`) |
| `X-NaviSuRe-Signature` | Dynamic Inbound Request Header | Webhook-triggered nodes `01`–`08` | Dynamic pass-through `={{ $json.headers['x-navisure-signature'] || '' }}` verified by FastAPI | Preserved in workflow JSON (no n8n credential required) |
| Backend Webhook Target (`N8N_WEBHOOK_BASE_URL` / ARQ `N8N_BASE_URL`) | Backend env var (not inside n8n) | Outbound triggers from NaviSuRe → n8n | Production webhooks will target `https://ramaraju.app.n8n.cloud/webhook/...` once workflows are approved for activation | Pending activation approval |
