# SLA credit math

1. Identify the service and the measurement period. A fixed 30-day basis has 43,200 minutes. A calendar-month basis uses the actual month (28, 29, 30 or 31 days × 1,440 minutes), in the contract's measurement time zone. Apply any service-hours limitation, partial-month rule or time adjustment the terms specify.
2. Determine eligible minutes and counted downtime using the clause's exclusions. For example, scheduled maintenance may be excluded from counted downtime while the denominator stays fixed, or the clause may subtract it from eligible time too. Avoid double-counting overlapping outages. Cite the clause and state any uncertainty about timestamps or exclusions.
3. Convert the target percentage into a fraction. At an uptime target of 99.9%, allowed downtime is `eligible minutes × (1 − 0.999)`. Calculate measured uptime as `100 × (eligible minutes − counted downtime) / eligible minutes`. Where eligible minutes are zero or unavailable, identify the missing basis. Round for display only unless the terms prescribe rounding.
4. Match the exact tier thresholds to measured uptime. Apply the tier rate to the eligible fee base. Apply the cap to the period or service named in the terms, taking other credits into account where the cap is shared. Check deadlines and notice requirements separately.

## Worked calculation

Assume a 30-day denominator retained in full and an uptime target of 99.9%. The downtime allowance is 43.2 minutes. On a 31-day calendar-month basis with all minutes eligible, the same target allows 44.64 minutes.

Assume 150 total outage minutes, of which 30 are excluded for scheduled maintenance. Counted downtime is 120 minutes. Uptime is `100 × (43,200 − 120) / 43,200 ≈ 99.7222%`.

| Measured uptime | Credit rate |
|---|---:|
| At least 99.9% | 0% |
| At least 99.5% and below 99.9% | 10% |
| Below 99.5% | 20% |

The 10% tier on $2,000 of affected-service fees yields $200 before the $150 monthly cap. With no other credits, the calculated credit is `min($200, $150) = $150`.
