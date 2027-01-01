# Governance, BCDR, Acceptable Use & Compliance Reference

*Last updated: January 2027 · Operated pre-incorporation by Raghunathareddy GR (Bengaluru, Karnataka, India).*

> **Plain-English disclaimer:** This document summarizes implemented technical controls and planned governance milestones for customer diligence questionnaires. It is **not** legal advice and does **not** assert third-party SOC 2, ISO 27001, HIPAA, or notified-body certification.

## 1. SOC 2 / ISO 27001 Readiness Roadmap (#111)

- **Current status:** Not certified (pre-seed stage).
- **Phase 1 (Implemented):** Least-privilege `main` ruleset (PR + Code Owners + 5 required CI/security checks), `argon2-cffi` password hashing, CSRF/Origin guards, tenant isolation, append-only SHA-256 audit chain, `gitleaks`, `govulncheck`, `npm audit`, RFC 9116 `security.txt`, `/security`, and `/dpa` (PR #35).
- **Phase 2 (Post-Incorporation / Seed):** Enroll compliance automation (Vanta/Drata), formalize risk register, vendor reviews, employee onboarding/offboarding, and complete **SOC 2 Type I** observation.
- **Phase 3 (Growth):** Complete **SOC 2 Type II** (6–12 month window) and **ISO 27001** readiness, plus independent third-party penetration testing.

## 2. Acceptable Use Policy (AUP) (#124)

Customers and operators may **not** use `mlopsde.me`, its APIs, SDKs, or cloud control plane to:

- Deploy malware, botnets, unauthorized command-and-control payloads, or cryptominers.
- Operate autonomous weapon systems or cause unlawful physical harm.
- Conduct unauthorized surveillance, stalking, or violations of applicable privacy laws.
- Probe, disrupt, or bypass tenant boundaries, rate limits, or cryptographic signatures of other workspaces.

Violations may result in immediate API key revocation and workspace suspension. Report abuse to `security@mlopsde.me`.

## 3. Data Retention, Export & Offboarding (#116, #127)

| Data Category | Default Policy / Mechanism |
| :--- | :--- |
| **Account & Workspace Data** | Retained while active; self-serve export via `GET /v1/auth/export` (JSON) and permanent deletion via `DELETE /v1/auth/me` (minimal billing/tax records retained where legally required). |
| **On-Device Offline Buffer** | Bounded SQLite WAL ring buffer (`500 MB` default cap); FIFO eviction preserves critical rollback incidents. |
| **Audit Chain (`audit_log`)** | Append-only SHA-256 hash chain with DB triggers blocking `UPDATE`/`DELETE`; retained per workspace lifecycle. |
| **Soft-Deleted Models** | `7–30` day recovery window prior to purge. |
| **Backups** | Rotated off schedule according to configured object-storage lifecycle rules once `BACKUP_S3_*` is active. |

## 4. Business Continuity & Disaster Recovery (BCDR) (#125)

- **Edge Autonomy:** Deployed field nodes run **fully offline** using local `slots/{A,B}` and SQLite WAL; a cloud control-plane outage does **not** stop active inference or local watchdog rollbacks.
- **Automated Backup Workflow:** `.github/workflows/backup-and-restore-drill.yml` schedules:
  - Daily PostgreSQL snapshot check (`03:00 UTC`) via `scripts/backup-postgres-pitr.sh` — **requires founder to set GitHub Actions secrets (`DATABASE_URL`, `BACKUP_S3_*`) before live `pg_dump` runs**.
  - Monthly restore drill (`1st of month, 04:00 UTC`) verifying snapshot recovery and schema migrations via `scripts/restore-drill.py`.
- **Target RPO / RTO (post-secret activation):** RPO `<= 24 hours` (daily snapshot; tighter with Neon PITR); RTO `<= 4 hours` (re-deploy control plane to Vercel/Docker/Helm + restore Postgres snapshot).

## 5. EU AI Act & NIST AI RMF Evidence Mapping (#120)

- `GET /v1/compliance/evidence-pack?standard=eu_ai_act|iec_62304|as9100|all` emits an Ed25519-signed provenance bundle (artifact SHA-256, signing metadata, verified `audit_log` row hashes, honest `evidenced` / `pending_*` status flags).
- Intended to accelerate customer risk-management documentation — **not** a substitute for formal regulatory conformity assessment or legal sign-off.

## 6. Export Control & Cryptographic Software Notice (#117)

`mlopsde.me` distributes open-source software (Apache 2.0 `edge-agent/`) and client tooling utilizing standard publicly available cryptography (`Ed25519`, `SHA-256`, `TLS 1.2/1.3`, and optional `AES-256-GCM`). Publicly available open-source encryption software is commonly eligible for export exemptions (such as US EAR TSU / ECCN 5D002 notice workflows), **but** importers and commercial deployers remain responsible for verifying compliance with local import/export laws (including restricted jurisdictions and end-use rules).

## 7. Endpoint & Repository Access Security Policy (#128)

All founders and collaborators with push access to `Raghunath2604/Raghunath2604-mlops-dev` are expected to maintain:

1. Full-disk encryption (BitLocker / FileVault / LUKS) and OS auto-updates enabled.
2. Strong unique password manager credentials + MFA (TOTP or hardware security key) on GitHub, Vercel, Cloudflare, Neon, and email. *(Action item pending: reset GitHub password + enable TOTP before Jan 15, 2027.)*
3. Least-privilege repository access (`Write` collaborator role only for developers; `main` protected by ruleset with empty bypass list).
4. Zero production secrets committed to Git or pasted in chat/PR descriptions (enforced by `gitleaks` and `secret-and-bundle-scan`).

## 8. Open Corporate / Legal Items Tracked Outside Code (#118, #119, #123)

- **Legal Entity & IP Assignment:** Currently pre-incorporation under founder Raghunathareddy GR; formal incorporation (Indian Pvt Ltd or Delaware C-Corp) with IP assignment deed planned prior to enterprise annual MSAs or institutional investment.
- **Tech E&O / Cyber Insurance:** To be procured after incorporation as required by enterprise procurement contracts.
- **Trademark Clearance:** Formal trademark search planned before large-scale brand investment / 2028 migration to `mlopsdev.com`.
- **Database Region Verification:** Verify Neon PostgreSQL hosting region matches privacy policy wording (`frontend/privacy.html`).
