# Security Policy

## Supported Versions

| Component | Supported Version |
| --- | --- |
| Go Edge Agent (`edge-agent/`) | `v0.8.1` (latest release) |
| Control Plane API (`sdk/server/`, `frontend/api/`) | Live deployment at `https://mlopsde.me` |
| Python SDK / CLI (`sdk/mlops_dev/`) | Latest PyPI release (`mlops-dev`) |

Security updates are applied to the latest release line. Always verify downloaded agent binaries against `SHA256SUMS.txt` and `sbom.cdx.json` attached to each [GitHub Release](https://github.com/Raghunath2604/Raghunath2604-mlops-dev/releases).

## Reporting a Vulnerability

Please **do not** open a public GitHub issue for security vulnerabilities.

- **Email:** `security@mlopsde.me`
- **Human-readable security architecture & scope:** `https://mlopsde.me/security`
- **Data Processing Agreement (DPA):** `https://mlopsde.me/dpa`
- **Machine-readable policy:** `https://mlopsde.me/.well-known/security.txt` (expires `2027-12-31T23:59:59.000Z`)
- **Privacy policy:** `https://mlopsde.me/privacy`

Include, where possible:
1. Affected route, endpoint, binary version, or commit SHA.
2. Minimal reproduction steps or proof-of-concept request/payload.
3. Expected vs. actual security boundary behavior and estimated impact.

## Security Architecture Highlights

- **OTA Integrity & Explicit Scope:** Ed25519 manifest/artifact signature verification and SHA-256 checksum checks before atomic A/B **model/runtime slot** swap (`slots/{A,B}`). `mlopsd` does **not** replace OS/bootloader A/B rootfs partition tools (pair with NVIDIA L4T A/B rootfs, Mender, or OSTree for kernel/rootfs recovery).
- **Auth & Sessions:** `HttpOnly`, `Secure`, `SameSite=Lax` cookies, CSRF/Origin validation, RBAC (`Owner`, `Admin`, `Deployer`, `Viewer`), and scoped device tokens (`mlops_dev_...`).
- **Database & SQL Copilot:** Tenant-scoped queries and read-only SQL Copilot guardrails (`SELECT`-only, `LIMIT 100`, `2000ms` statement timeout).
- **Transport & Edge:** Cloudflare `Full (strict)` TLS 1.2/1.3, Turnstile on auth flows, strict CSP/HSTS/X-Frame-Options headers, and append-only SHA-256 audit chain.
- **Automated Scanning:** CI runs `gitleaks`, `govulncheck`, dependency audits, and secret scans (`secret_scan.py`).

Please allow reasonable time for triage and coordinated remediation before public disclosure.
