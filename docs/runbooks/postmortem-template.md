# Incident Postmortem Template

- **Incident ID:** INC-YYYYMMDD-XX
- **Severity:** SEV-1 / SEV-2 / SEV-3
- **Date / Duration (UTC):** YYYY-MM-DD HH:MM – HH:MM (XX min)
- **Incident Commander:** @handle
- **Affected Services / Tenants:** (e.g., `/v1/sync`, Jetson fleet ring `10%`, region)

## Summary
One-paragraph plain-English description of what happened, user/fleet impact, and how service was restored.

## Timeline (UTC)
- `HH:MM` — First alert fired (monitor / Sentry / Prometheus rule)
- `HH:MM` — On-call acknowledged & began triage
- `HH:MM` — Mitigation applied (e.g., canary paused / Vercel rollback / pooler scaled)
- `HH:MM` — Metrics returned to SLO (`/readyz` 200, p99 < 300ms, 5xx < 0.5%)

## Root Cause & Contributing Factors
- Primary technical root cause
- Why automated guards did not catch it sooner

## Action Items
| Owner | Action | Priority | Due Date | Status |
|---|---|---|---|---|
| @handle | Add regression test / alert / runbook step | P0 | YYYY-MM-DD | Open |
