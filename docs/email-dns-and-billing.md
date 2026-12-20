# Domain 10: Email DNS Authentication (SPF, DKIM, DMARC) & Dual-Gateway Billing

## Live DNS Audit (`mlopsde.me`, verified 2026-12-20)

| Record | Status | Value / Action |
|---|---|---|
| `mlopsde.me` `TXT` (root SPF) | ✅ Live | `v=spf1 include:_spf.mx.cloudflare.net ~all` |
| `send.mlopsde.me` `TXT` (Resend SPF) | ✅ Live | `v=spf1 include:amazonses.com ~all` |
| `resend._domainkey.mlopsde.me` `TXT` (DKIM) | ✅ Live | RSA DKIM key published |
| `_dmarc.mlopsde.me` `TXT` (DMARC) | ❌ Missing | **Action Required:** add record below in Cloudflare DNS |

### Required DMARC DNS Record (Cloudflare)
Add a `TXT` record (DNS-only, TTL Auto):
- **Name:** `_dmarc` (`_dmarc.mlopsde.me`)
- **Week 1 (monitoring):** `v=DMARC1; p=none; rua=mailto:dmarc@mlopsde.me; pct=100; adkim=r; aspf=r`
- **Production enforcement (after clean reports):** `v=DMARC1; p=quarantine; rua=mailto:dmarc@mlopsde.me; pct=100; adkim=s; aspf=r` (upgrade to `p=reject` once all senders pass DKIM/SPF).

## Dual-Gateway Pricing & Plan Catalog
- `free`: $0 / 10 devices / 2 GB hard-example storage / 30 compile min
- `starter_pro`: $49 / ₹3,999 / 25 devices / 25 GB / 200 compile min
- `growth`: $99 / ₹7,999 / 50 devices / 100 GB / 600 compile min
- `team` (`fleet`): $499 / 500 devices / 500 GB / 3,000 compile min
- **Hard-example storage overage:** `$0.08/GB` reconciled daily via `POST /v1/admin/billing/reconcile`.
- **Paid tier unlocking rule:** strictly inside verified webhook handlers (`POST /v1/billing/webhook` for Stripe, `POST /v1/billing/razorpay/webhook` for Razorpay) — never via frontend checkout redirects.

## GST / Tax-Compliant Invoices
- Configure `SELLER_LEGAL_NAME`, `SELLER_GSTIN`, and `SELLER_ADDRESS` env vars on Vercel/Render for production tax invoices.
- INR/Razorpay paid invoices include **18% GST** (SAC `998314`) breakdown; USD/Stripe export invoices default to **0% (export of services)**.
- Users view/download invoices via `GET /v1/billing/invoices` and `GET /v1/billing/invoices/<invoice_number>?format=html`.

## Environment Variables
- **Email provider:** `EMAIL_PROVIDER=resend|postmark|ses`, `RESEND_API_KEY` (or `POSTMARK_SERVER_TOKEN` / `AWS_SES_REGION`), `UNSUBSCRIBE_SECRET`.
- **Stripe:** `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRICE_{STARTER_PRO,GROWTH,TEAM}`.
- **Razorpay:** `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `RAZORPAY_PLAN_{STARTER_PRO,GROWTH,TEAM}`.
