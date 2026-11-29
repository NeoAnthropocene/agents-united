# Multi-Window Multi-Burn-Rate Alerts

`burn rate = observed error ratio / (1 - SLO)`. A burn rate of 1 spends exactly the whole budget over the SLO window.

`budget consumed = burn rate × alert window ÷ SLO window`

`error ratio threshold = burn rate × (1 - SLO)`

A page needs both windows over the threshold: the long window shows the problem is significant, the short window shows it is still happening (and resets the alert quickly). A single short window fires on a blip of a few seconds; a single long window stays red long after recovery.

## Table for a 30-day window (720h)

| Severity | Burn rate | Long window | Short window | Budget consumed | Time to exhaust the whole budget at this rate |
|---|---|---|---|---|---|
| Page | 14.4x | 1h | 5m | 14.4 × 1 ÷ 720 = 2% | 720 ÷ 14.4 = 50h |
| Page | 6x | 6h | 30m | 6 × 6 ÷ 720 = 5% | 720 ÷ 6 = 120h (5 days) |
| Ticket | 1x | 3 days (72h) | 6h | 1 × 72 ÷ 720 = 10% | 720h (30 days) |

For a 28-day window (672h) the same pairs consume 14.4 ÷ 672 = 2.14%, 36 ÷ 672 = 5.36% and 72 ÷ 672 = 10.71%; use burn rates 13.44, 5.6 and 0.933 to keep 2%, 5% and 10%.

## Error ratio thresholds by SLO

| SLO | 14.4x | 6x | 1x |
|---|---|---|---|
| 99.9% | 1.44% | 0.6% | 0.1% |
| 99.95% | 0.72% | 0.3% | 0.05% |
| 99.5% | 7.2% | 3% | 0.5% |

## Detection time in a full outage

In a total outage the error ratio is 100%, so the burn rate is `1 / (1 - SLO)` (1,000 at 99.9%). A long window of length L fires after `L × threshold burn ÷ outage burn`:

| Severity | At 99.9% |
|---|---|
| 14.4x / 1h | 60 min × 14.4 ÷ 1000 = 0.864 min (about 52 s) |
| 6x / 6h | 360 min × 6 ÷ 1000 = 2.16 min |
| 1x / 3d | 4,320 min × 1 ÷ 1000 = 4.32 min |

In practice the evaluation interval and the short window add to this. A slower, steady burn at exactly the threshold needs the whole long window to reach it.

## Rules

- Never page on a single-window threshold. Always pair a long and a short window.
- Pages are for fast budget loss; slow loss (1x) is a ticket.
- If low traffic makes ratios noisy, widen the windows or alert on event counts and say so.
- For the queries and recording rules, use the `external-skill-catalog` Skill and its `grafana/promql` entry (sre domain).
