# Transactional Outbox & n8n Cloud Workflows (`automation/`)

Reliable, consent-aware automation layer uniting an ARQ + Redis worker with 8 migrated n8n Cloud workflows (`ramaraju.app.n8n.cloud`).

- `workers/outbox_processor.py` — Polls `notification_outbox_events` (`30s` cron), enforces **`21:00–08:00 IST` quiet hours**, weekly notification caps, constant-time HMAC-SHA256 headers, and idempotent dispatch.
- `n8n/workflows/` — 8 local source workflow definitions (`01..08`).
- `n8n/migration-archive/` — Full n8n Cloud migration proof containing 8 verbatim Docker exports, 8 cloud-adapted workflow JSONs, 4 Markdown verification specs, and 8 n8n Cloud UI screenshots (`evidence/*.png`).
