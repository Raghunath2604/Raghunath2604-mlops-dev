# External 60-Second Multi-Region Synthetic Uptime Monitors

GitHub Actions scheduled workflows have a minimum 5-minute interval. For true **60-second multi-region** monitoring, configure BetterStack, Checkly, or Cloudflare Health Checks using the targets below:

| Monitor | URL | Method | Expected | Interval | Regions |
|---|---|---|---|---|---|
| Marketing Root | `https://mlopsde.me/` | GET | `200` | 60s | US-East, EU-Central, AP-South |
| Public Status Page | `https://mlopsde.me/status` | GET | `200` | 60s | US-East, EU-Central, AP-South |
| API Healthz | `https://mlopsde.me/api/healthz` | GET | `200` + `"status":"ok"` | 60s | US-East, EU-Central, AP-South |
| Readiness Gate | `https://mlopsde.me/readyz` | GET | `200` + `"ready":true` | 60s | US-East, EU-Central, AP-South |

Alert routing:
- 2 consecutive failures across >= 2 regions → Slack `#ops-alerts` + PagerDuty/on-call email.
- Configure Sentry alert rule: **New 5xx issue** → Slack `#ops-alerts`.

## Sentry Full-Stack Setup
- **Backend:** Set `SENTRY_DSN` and `SENTRY_RELEASE` (git SHA) in Vercel / Render; install `sentry-sdk[flask]` in production image if enabling remote capture.
- **Frontend:** Set `window.MLOPS_SENTRY_DSN` and `window.MLOPS_RELEASE` before `/analytics.js` loads to capture uncaught errors and unhandled promise rejections, and upload source maps during CI release builds.

## Zero-Downtime Rollback
- **Vercel:** `npx vercel rollback <previous-deployment-url> --scope raghunathareddygr94-9147s-projects`
- **Render:** Deployments gate traffic behind `healthCheckPath: /readyz` (`sdk/server/render.yaml`); 1-click rollback via Render Dashboard → Events → Rollback.
