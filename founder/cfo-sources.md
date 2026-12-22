# mlopsde.me — CFO Sources & Assumptions

Every number in `founder/numbers.json` is either a published fee/price or an explicit estimate to replace with actual invoices once live traffic grows:

| Input | Value | Basis |
| --- | ---: | --- |
| `price` (Growth tier) | `$99.00/mo` | Published live pricing in `sdk/server/billing.py` (`PLAN_CATALOG["growth"]`) & `https://mlopsde.me/pricing` (`₹7,999/mo` India, GST 18% SAC `998314` extra on INR) |
| Stripe processing fee | `$3.17` | Published US standard card pricing (`2.9% + $0.30` on `$99.00`); international/FX or Razorpay INR fees differ |
| Cloudflare & edge bandwidth | `$3.50/unit` | **Estimate** (currently on Free plan; accounts for future R2/egress usage at scale) |
| Managed Postgres & cache share | `$5.00/unit` | **Estimate** (amortized Neon PostgreSQL + Redis hot-state cache cost) |
| Telemetry & ring-buffer storage | `$2.50/unit` | **Estimate** (amortized object storage; overages billed at `$0.08/GB`) |
| Fixed monthly costs | `$101.00/mo` | **Estimate** (Vercel/Render baseline `$45`, Sentry/logs `$26`, domain/mail `$10`, CI/security `$20`) |
| Startup spend | `$750.00` | **Estimate** (domain/setup `$150`, pilot test boards `$400`, launch prep `$200`) |
| Ramp (`0.1` to `2.0/day`) | 12 months | **Estimate** — replace with actual signup-to-paid conversion rates after launch |

*Not financial, legal, or tax advice. Have an accountant verify GST/tax treatment, payment fees, and entity transition (Individual → Pvt Ltd) before scaling revenue.*
