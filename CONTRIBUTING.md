# Contributing to mlopsde.me

Thank you for helping improve `mlopsde.me`! Read [AGENTS.md](AGENTS.md) for architecture conventions and invariants before opening a PR.

## Local Setup

```bash
git clone https://github.com/Raghunath2604/Raghunath2604-mlops-dev.git
cd Raghunath2604-mlops-dev

# Backend & SDK dependencies
pip install -r requirements.txt

# Frontend dependencies & build
cd frontend
npm ci
npm run build
```

## Critical Invariant: 8/8 Server Parity

All 8 file pairs between `sdk/server/` and `frontend/api/` **must stay byte-identical** (enforced by SHA-256 check in CI):

| `sdk/server/` | `frontend/api/` |
| --- | --- |
| `api.py` | `index.py` |
| `billing.py` | `billing.py` |
| `ota_crypto.py` | `ota_crypto.py` |
| `copilot.py` | `copilot.py` |
| `email_service.py` | `email_service.py` |
| `resilience.py` | `resilience.py` |
| `model_safety.py` | `model_safety.py` |
| `validators.py` | `validators.py` |

Whenever you edit any file in either directory, copy it to its twin before committing.

## Verification Checklist Before Opening a PR

1. **SDK & API tests:**
   ```bash
   python -m pytest sdk/tests/ -q
   ```
2. **Go Edge Agent (Go 1.26+):**
   ```bash
   cd edge-agent
   go vet ./...
   go test -v -race ./...
   ```
3. **Frontend build & audit (when touching `frontend/`):**
   ```bash
   cd frontend
   npm run build
   npm audit --omit=dev --audit-level=moderate
   ```
4. **No secrets or local DB files:** Never commit `.env*`, `.mlops_*`, `*.db`, or raw credentials. Run `python secret_scan.py` if adding config or scripts.
5. **Domain & pricing consistency:** Always use `https://mlopsde.me` and keep pricing aligned with `PLAN_CATALOG` (`$0` / `$49` / `$99` / `$499`, `₹0` / `₹3,999` / `₹7,999` / `₹41,999`).

## Reporting Bugs or Security Issues

- Bugs & feature requests: open an issue using the repository templates.
- Security vulnerabilities: **do not** open a public issue — email `security@mlopsde.me` (see [SECURITY.md](SECURITY.md)).

## Branch Workflow & Developer Certificate of Origin (DCO 1.1)

- **Branches:** `main` (locked production — PR + approval + 5 required checks, zero bypass) → `staging` (integration) → `feature/<name>` or `fix/<name>`. Open feature PRs against **`staging`**, never directly against `main`.
- **DCO Sign-off:** External contributions must include a `Signed-off-by:` trailer (`git commit -s`) certifying that you have the right to submit the work under the repository's Apache 2.0 license ([developercertificate.org](https://developercertificate.org/)).
- **Governance & BCDR:** See [docs/GOVERNANCE_BCDR_AND_COMPLIANCE.md](docs/GOVERNANCE_BCDR_AND_COMPLIANCE.md).
