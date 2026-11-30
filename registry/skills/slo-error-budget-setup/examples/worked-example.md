# Worked Example: Illustrative Checkout API

Every input below is **illustrative**: no real traffic, latency or incident data was measured. Replace each one with the service's own figures before use.

## Inputs (illustrative)

- Service: checkout API (illustrative)
- Journey: place an order (illustrative)
- Window: 30 days rolling = 720h = 43,200 minutes (illustrative choice)
- SLO: 99.9% availability (illustrative target)
- Valid requests per window: 120,000,000 (illustrative)
- Critical dependencies (illustrative): database 99.95%, queue 99.99%

## SLI

`availability SLI = requests answered with status below 500 / valid requests` (health checks and 4xx excluded).

## Dependency ceiling

`ceiling = 0.9995 × 0.9999 = 0.99940005` (about 99.94%). The 99.9% target is below it, with about 0.04 percentage points of headroom for the service's own failures. Check: 0.9995 × 0.9999 = 0.9995 − 0.00009995 = 0.99940005.

## Budget

- Budget fraction: 1 − 0.999 = 0.001
- Allowed bad requests: 120,000,000 × 0.001 = 120,000
- Allowed bad minutes: 43,200 × 0.001 = 43.2
- Check: 43.2 ÷ 43,200 = 0.001; 120,000 ÷ 120,000,000 = 0.001

## Alerts

Traffic is assumed even: 120,000,000 ÷ 720h = 166,666.67 requests per hour.

| Severity | Burn rate | Long / short window | Error ratio threshold | Bad requests at the long-window threshold | Budget consumed |
|---|---|---|---|---|---|
| Page | 14.4x | 1h / 5m | 14.4 × 0.001 = 1.44% | 166,666.67 × 0.0144 = 2,400 | 2,400 ÷ 120,000 = 2% (14.4 × 1 ÷ 720) |
| Page | 6x | 6h / 30m | 6 × 0.001 = 0.6% | 1,000,000 × 0.006 = 6,000 | 6,000 ÷ 120,000 = 5% (6 × 6 ÷ 720) |
| Ticket | 1x | 3 days / 6h | 1 × 0.001 = 0.1% | 12,000,000 × 0.001 = 12,000 | 12,000 ÷ 120,000 = 10% (1 × 72 ÷ 720) |

Check of the traffic per window: 6h = 166,666.67 × 6 = 1,000,000; 72h = 166,666.67 × 72 = 12,000,000.

Each page needs both windows over the threshold. For the queries and recording rules, use the `external-skill-catalog` Skill and its `grafana/promql` entry (sre domain).

## Policy excerpt (draft, not approved)

- Policy owner: `<service owner>` (signs off; this draft is not approved until they do)
- 50% of 120,000 = 60,000 bad requests (21.6 minutes): `<service owner>` is told and the top reliability item enters planning.
- 75% = 90,000 bad requests (32.4 minutes): reliability work takes priority over features.
- 100% = 120,000 bad requests (43.2 minutes): feature freeze, only reliability and security fixes ship; exit when consumption is back under 75%.

Check: 0.5 × 43.2 = 21.6; 0.75 × 43.2 = 32.4; 0.75 × 120,000 = 90,000.
