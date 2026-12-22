## Summary
<!-- Briefly explain what changed and why. -->

## Type of Change
- [ ] Bug fix
- [ ] Feature / enhancement
- [ ] Performance / accessibility / SEO
- [ ] Security / dependencies
- [ ] Documentation

## Required Checklist
- [ ] **8/8 Server Parity:** If editing `sdk/server/*` or `frontend/api/*`, twin file is byte-identical.
- [ ] **Tests:** `python -m pytest sdk/tests/ -q` passes (if Python/API touched).
- [ ] **Edge Agent:** `go vet ./...` and `go test -v -race ./...` pass (if `edge-agent/` touched).
- [ ] **Frontend:** `npm run build` and `npm audit --omit=dev --audit-level=moderate` pass (if `frontend/` touched).
- [ ] **No Secrets:** No `.env*`, `.mlops_*`, `*.db`, tokens, or private keys added.
- [ ] **Copy / Pricing Alignment:** Uses `https://mlopsde.me` and matches `PLAN_CATALOG` (`$0/$49/$99/$499`, `₹0/₹3,999/₹7,999/₹41,999`).
