# NaviSuRe — Source-to-Destination n8n Migration Mapping

- **Source Instance:** Docker `navisure-n8n` (`n8nio/n8n:latest`, v`3.5.6`, `http://localhost:55678`, SQLite volume `navisure_n8n_data`)
- **Destination Instance:** `https://ramaraju.app.n8n.cloud` (n8n Cloud v`3.6.6` Trial)
- **Destination Owner & Project:** `CHEKURI VENKATA RAMA RAJU` (`25211a0595@bvrit.ac.in`), Project `Personal` (`5DM0HxVpZ1lMoyOA`)
- **Cloud Organization Folder Root:** `NaviSuRe` (`okaHMZGFVXbnEMXt`)
- **Cloud Environment Variable Created:** `NAVISURE_API_BASE_URL` = `https://api.syntraxapp.xyz` (`$vars.NAVISURE_API_BASE_URL`)

---

## Workflow ID Mapping Matrix (`8 / 8` Migrated)

| # | Source Docker ID | Source Verbatim File (`source-docker/`) | Destination Cloud ID | Destination Name | Destination Subfolder (`folderId`) | Cloud URL | Active State | Nodes / Conns |
|---|---|---|---|---|---|---|---|---|
| 1 | `nvWfAppt00000001` | `01_appointment_booking_outbox__docker_export.json` | `ucB3ccOwc5pmZrNB` | `NaviSuRe 01 - Appointment Booking Transactional Outbox` | `Customer & Appointments` (`1wG0I79i5gycOdcY`) | `https://ramaraju.app.n8n.cloud/workflow/ucB3ccOwc5pmZrNB` | **Inactive** (`false`) | 2 / 1 |
| 2 | `nvWfConsent00002` | `02_dpdp_consent_revocation_purge__docker_export.json` | `S32fVzJlaoFpkMmy` | `NaviSuRe 02 - DPDP Consent Revocation & Erasure SLA` | `Compliance & PolicyLens` (`3Kwu772UaaMd5cUm`) | `https://ramaraju.app.n8n.cloud/workflow/S32fVzJlaoFpkMmy` | **Inactive** (`false`) | 2 / 1 |
| 3 | `nvWfPolicy000003` | `03_policylens_human_review_escalation__docker_export.json` | `NAbycnukvulvrG7p` | `NaviSuRe 03 - PolicyLens Human Review Escalation` | `Compliance & PolicyLens` (`3Kwu772UaaMd5cUm`) | `https://ramaraju.app.n8n.cloud/workflow/NAbycnukvulvrG7p` | **Inactive** (`false`) | 2 / 1 |
| 4 | `nvWfReg000000004` | `04_customer_registration_welcome__docker_export.json` | `ptwDHmsFn0hrQiTm` | `NaviSuRe 04 - Customer Registration & Onboarding Welcome` | `Customer & Appointments` (`1wG0I79i5gycOdcY`) | `https://ramaraju.app.n8n.cloud/workflow/ptwDHmsFn0hrQiTm` | **Inactive** (`false`) | 2 / 1 |
| 5 | `nvWfRemind000005` | `05_appointment_reminder_dispatch__docker_export.json` | `gKoXLDo17sRuUtBp` | `NaviSuRe 05 - Appointment Reminder Dispatch` | `Customer & Appointments` (`1wG0I79i5gycOdcY`) | `https://ramaraju.app.n8n.cloud/workflow/gKoXLDo17sRuUtBp` | **Inactive** (`false`) | 4 / 2 |
| 6 | `nvWfOlostep00006` | `06_olostep_product_ingestion_refresh__docker_export.json` | `nRvZUAkTBu7iOw6h` | `NaviSuRe 06 - Olostep Product Ingestion & Freshness Refresh` | `Operations & Ingestion` (`RnMaVJ0w3Ew10FA5`) | `https://ramaraju.app.n8n.cloud/workflow/nRvZUAkTBu7iOw6h` | **Inactive** (`false`) | 4 / 2 |
| 7 | `nvWfNotif0000007` | `07_notification_channel_dispatch__docker_export.json` | `uXcb5YtQmArL2qS5` | `NaviSuRe 07 - Notification Channel Outbox Dispatch` | `Customer & Appointments` (`1wG0I79i5gycOdcY`) | `https://ramaraju.app.n8n.cloud/workflow/uXcb5YtQmArL2qS5` | **Inactive** (`false`) | 2 / 1 |
| 8 | `nvWfOpsAlert0008` | `08_operational_health_alert__docker_export.json` | `8NyWDP9WPbGfx0zW` | `NaviSuRe 08 - Operational Health & Dead-Letter Alert` | `Operations & Ingestion` (`RnMaVJ0w3Ew10FA5`) | `https://ramaraju.app.n8n.cloud/workflow/8NyWDP9WPbGfx0zW` | **Inactive** (`false`) | 2 / 1 |

## Conflict & Draft Handling Notes
- **ID Conflicts Prevented:** n8n Cloud assigns unique destination IDs (`ucB3ccOwc5pmZrNB` etc.) and regenerates UI canvas UUIDs (`node.id`, `webhookId`) on import while preserving all webhook route paths (`navisure/appointment-booked`, `navisure/consent-revoked`, `navisure/policylens-review`, `navisure/customer-registered`, `navisure/appointment-reminder`, `navisure/olostep-refresh`, `navisure/notification-dispatch`, `navisure/operational-alert`).
- **Pre-existing Unsaved Canvas Draft (`u3EjMuzU3Vq6rYzs`):** Left untouched and excluded from migration counts.
