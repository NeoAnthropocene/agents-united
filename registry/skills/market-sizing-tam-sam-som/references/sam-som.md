# SAM and SOM

SAM and SOM narrow the anchored TAM (usually the bottom-up build because countable accounts and ACV connect directly to go-to-market execution) to what the business can actually serve and realistically capture.

## Serviceable Addressable Market (SAM)

`SAM = Anchored TAM × Product Fit × Geography Fit × Channel Fit × Segment Fit`

Apply each narrowing filter sequentially on the remaining eligible pool (or state conditional rates) so overlapping criteria are not double-counted:

| Filter | What it excludes |
|---|---|
| Product fit | Accounts lacking required integrations, cloud/OS prerequisites, deployment model or compliance certifications (e.g. FedRAMP, HIPAA) in the target horizon. |
| Geography | Regions where the product is not localised, legally authorised, supported or priced. |
| Channel | Buyers unreachable through the active motion (self-serve, inside sales, enterprise field or partner ecosystem). |
| Segment | Accounts below minimum seat/volume thresholds or outside the supported vertical and company-size band. |

Show both the filtered account count and the resulting currency total (`Eligible SAM Accounts × Realised ACV`), alongside `SAM / TAM %`.

## Serviceable Obtainable Market (SOM)

SOM is the revenue obtainable over a stated horizon (typically 3 years) given concrete execution constraints. Never set SOM to a bare percentage of SAM.

Choose the tighter of sales capacity and delivery/onboarding capacity, or cross-check against comparable peer shares:

1. **Sales capacity build (year by year):**
   - `New Wins_t = Ramped Sales Reps_t × Qualified Opps per Rep per Year × Win Rate`
   - `Ending Active Accounts_t = Ending Active Accounts_{t-1} × (1 - Annual Logo Churn) + New Wins_t`
   - `SOM_t = Ending Active Accounts_t × Realised ACV` (or roll forward ARR directly as `Opening ARR × (1 - Annual Gross Churn) + Expansion + New Wins × ACV`).
   - For self-serve motions, substitute `Qualified Signups × Paid Conversion Rate` for rep-led opps × win rate, bounded by funnel traffic and onboarding support capacity.
2. **Delivery / onboarding capacity check:** verify that implementation hours, customer-success ratio or compute/support capacity can absorb `Ending Active Accounts_t` and `New Wins_t`. Where delivery capacity is smaller than sales capacity, delivery caps SOM.
3. **Comparable shares:** when capacity plans are early, anchor Year-N share against named comparable companies at a similar stage, GTM motion and capital base; log each comparable in the source log.

Always report the implied share `SOM / SAM %` as a derived sanity check, never as the starting input.

## Common Traps

- **Bare 1%–5% SOM heuristic:** stating "we will capture 3% of a $2B SAM = $60M" without showing how many reps, leads, win rates or onboarding teams produce $60M in the stated horizon.
- **SAM equal to TAM:** claiming 100% of TAM is immediately serviceable ignores language, compliance, integration and channel limits.
- **Ignoring churn in multi-year SOM:** summing Year 1 + Year 2 + Year 3 new bookings without subtracting churn overstates Year-3 recurring revenue.
