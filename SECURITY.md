# Security Policy

NaviSuRe handles sensitive financial and identity-related information by design. Treat security and privacy as release requirements.

- Never commit secrets, API keys, tokens, private keys, or production data.
- Use least-privilege access, server-side authorization, and PostgreSQL Row-Level Security.
- Minimize collected data; record purpose, consent, retention, and deletion requirements.
- Encrypt data in transit and at rest using managed platform capabilities.
- Scrub personal and financial data from telemetry and error reports.
- Validate uploads and webhooks; use signed webhooks, idempotency, rate limits, and audit events.
- Protect AI tools with explicit permissions, input validation, prompt-injection defenses, and human review for consequential actions.
- Report suspected vulnerabilities privately to the repository owner; do not publish exploit details in issues.

This document is a project baseline, not a claim of regulatory certification or completed security review.
