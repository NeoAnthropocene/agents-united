# Error Budget Math

`budget fraction = 1 - SLO`
`allowed bad events = budget fraction × valid events in the window`
`allowed bad minutes = budget fraction × window minutes`

Window minutes: 28 days = 40,320; 30 days = 43,200.

## Budget in minutes

| SLO | Budget fraction | 28 days | 30 days |
|---|---|---|---|
| 99.5% | 0.005 | 201.6 min | 216 min |
| 99.9% | 0.001 | 40.32 min | 43.2 min |
| 99.95% | 0.0005 | 20.16 min | 21.6 min |

## Budget as event counts

Illustrative volume: 120,000,000 valid events per window (label it illustrative in any real answer).

| SLO | Allowed bad events |
|---|---|
| 99.5% | 120,000,000 × 0.005 = 600,000 |
| 99.9% | 120,000,000 × 0.001 = 120,000 |
| 99.95% | 120,000,000 × 0.0005 = 60,000 |

Event counts scale linearly with the real volume; ask for the real volume of the window.

## Dependency ceiling

A service cannot promise more than the product of its critical, serial dependencies' availability (and its own).

`ceiling = A1 × A2 × ... × An`

Example (illustrative): database 99.95% and queue 99.99%: 0.9995 × 0.9999 = 0.99940005, a ceiling of about 99.94% before the service adds its own failures. A 99.9% target leaves about 0.04 percentage points of headroom; a 99.99% target is impossible.

Redundancy or graceful degradation (cache, fallback, a retry that works) can lift the ceiling for a journey; show the mechanism, do not assume it.

Check the ceiling before accepting any target, and ask for user evidence that the target is worth its cost.
