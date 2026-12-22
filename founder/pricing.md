# mlopsde.me — Pricing Architecture (Synced to Live `PLAN_CATALOG`)

## 1. Live Pricing Ladder (`sdk/server/billing.py` & `https://mlopsde.me/pricing`)

| Plan | USD / mo | INR / mo (India) | Devices | Storage Included | Compile Mins / mo |
| --- | ---: | ---: | ---: | ---: | ---: |
| **Free** | `$0` | `₹0` | 10 | 2 GB | 30 |
| **Starter Pro** | `$49` | `₹3,999` | 25 | 25 GB | 200 |
| **Growth** | `$99` | `₹7,999` | 50 | 100 GB | 600 |
| **Fleet / Team** | `$499` | `₹41,999` | 500 | 500 GB | 3,000 |

- **Storage Overage Add-On:** `$0.08/GB` for hard-example ring-buffer storage (tracked via daily metering reconciliation).
- **Billing Rules:** 7-day soft-quota grace window at 80%/100% alerts; tiers unlock strictly upon verified Stripe or Razorpay backend webhooks (GST 18% on INR / SAC `998314`, 0% export on USD).

---

## 2. Historical Simulated Panel Note
The earlier 20-buyer simulated Van Westendorp run in `founder/panel/results.json` tested the previous `$149/mo` draft pitch (`PMC/OPP: $50.78`, `IPP: $150.00`, `PME: $399.26`, acceptable band `$50.78–$399.26/mo`). Current **Starter Pro (`$49`)**, **Growth (`$99`)**, and **Fleet / Team (`$499`)** should be re-validated against real pilot customers (or a fresh `/founder-consumer` panel run).
