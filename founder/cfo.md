# Unit economics: mlopsde.me (Edge AI Control Plane SaaS — Growth Tier Baseline)

Every number below comes from the input file. Nothing is looked up or guessed.

## One subscription_month

| line | per subscription_month |
| --- | ---: |
| Price | $99.00 |
| Cloudflare & Edge Bandwidth (estimate) | -$3.50 |
| Managed PostgreSQL & Cache Share (estimate) | -$5.00 |
| Payment Processing (Stripe 2.9% + $0.30) | -$3.17 |
| Telemetry & Ring-Buffer Storage (estimate) | -$2.50 |
| **Contribution** (what each subscription_month leaves to pay the fixed costs) | **$84.83** (86%) |

## The margin that matters

Fixed costs: $101 a month (Hosting (Vercel Pro / Render baseline, estimate) $45, Observability & Monitoring (Sentry / logs, estimate) $26, Domain & Mail Routing (mlopsde.me, estimate) $10, CI/CD & Security Tooling (estimate) $20).

- **Break-even: 1 subscription_months a day.** Below that you lose money every month.
- **Profit margin at your plan** (2 a day): **84%** of every sale, after every cost.
- Capacity: 50 a day.

## Year 1, month by month

| month | subscription_months a day | revenue | profit | cumulative (after $750 startup) |
| ---: | ---: | ---: | ---: | ---: |
| 1 | 0 | $297 | $153 | -$597 |
| 2 | 0 | $594 | $408 | -$189 |
| 3 | 0 | $1,188 | $917 | $728 |
| 4 | 1 | $1,782 | $1,426 | $2,154 |
| 5 | 1 | $2,376 | $1,935 | $4,089 |
| 6 | 1 | $2,970 | $2,444 | $6,533 |
| 7 | 1 | $3,564 | $2,953 | $9,486 |
| 8 | 1 | $4,158 | $3,462 | $12,948 |
| 9 | 2 | $4,752 | $3,971 | $16,919 |
| 10 | 2 | $5,346 | $4,480 | $21,399 |
| 11 | 2 | $5,643 | $4,734 | $26,133 |
| 12 | 2 | $5,940 | $4,989 | $31,122 |

- **Year 1 operating profit: $31,872** on $38,610 of revenue.
- After the $750 startup spend: $31,122.
- Startup money earned back: month 3.
- Cash you need before it pays for itself: **$750**.

## What if

| scenario | margin at plan | break-even a day | year 1 profit |
| --- | ---: | ---: | ---: |
| Base plan | 84% | 1 | $31,872 |
| Price -10% | 82% | 1 | $28,011 |
| Volume -20% | 84% | 1 | $25,255 |
| Unit costs +15% | 82% | 1 | $31,043 |

No red flags in these numbers. They are only as good as the inputs: check every cost against a real quote.
