# Worked example: six-month SaaS model

Unaudited management forecast. All inputs below are illustrative assumptions owned by the model author. Amounts are in USD. M1–M6 are consecutive months.

## Assumptions register

| Driver | Assumed value |
|---|---|
| Opening customers and cash | 20 active accounts in one existing cohort and $16,000 before M1 |
| Price and collections | $100 per active account per month. Planning revenue and receipts equal closing MRR each month under a simplified full-month billing and same-month collection convention. |
| Base new accounts, M1–M6 | 6, 10, 8, 9, 18, 8 |
| M5 new accounts by scenario | Downside 8, Base 18, Growth 28. This is the only scenario override. |
| Churned accounts, M1–M6 | 0, 1, 1, 2, 1, 2, all from the opening cohort. No expansion, contraction or reactivation. |
| COGS | $20 cloud and $5 other delivery cost per active account per month |
| Operating headcount | One product role active from M1 with $5,000 monthly loaded cost in R&D opex |
| Acquisition spend | $100 blended per new account, all in sales and marketing, with the channel mix held constant across scenarios. In Base M5 the $1,800 splits into $1,440 of paid-channel spend for 12 of the 18 new accounts and $360 of shared spend for the other 6. |
| Other costs and flows | No other expenses or cash flows. Costs are paid in the month incurred. |
| LTV and model check bounds | 1% monthly logo churn floor and 24-month horizon cap. Expect 0–5% monthly logo churn and 0–60% monthly MRR growth through M6. |
| Runway extrapolation | After M6, hold each scenario's M6 receipts and payments constant for the runway calculation. |

## Base cohorts and bridge

Cohort cells are closing active accounts. Multiply each cell by $100 for its closing MRR.

| Cohort | M1 | M2 | M3 | M4 | M5 | M6 |
|---|---:|---:|---:|---:|---:|---:|
| Opening | 20 | 19 | 18 | 16 | 15 | 13 |
| M1 | 6 | 6 | 6 | 6 | 6 | 6 |
| M2 | 0 | 10 | 10 | 10 | 10 | 10 |
| M3 | 0 | 0 | 8 | 8 | 8 | 8 |
| M4 | 0 | 0 | 0 | 9 | 9 | 9 |
| M5 | 0 | 0 | 0 | 0 | 18 | 18 |
| M6 | 0 | 0 | 0 | 0 | 0 | 8 |
| Total | 26 | 35 | 42 | 49 | 66 | 72 |

| Month | Opening MRR | New | Expansion | Reactivation | Contraction | Churn | Closing MRR | ARR (× 12) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| M1 | 2,000 | 600 | 0 | 0 | 0 | 0 | 2,600 | 31,200 |
| M2 | 2,600 | 1,000 | 0 | 0 | 0 | 100 | 3,500 | 42,000 |
| M3 | 3,500 | 800 | 0 | 0 | 0 | 100 | 4,200 | 50,400 |
| M4 | 4,200 | 900 | 0 | 0 | 0 | 200 | 4,900 | 58,800 |
| M5 | 4,900 | 1,800 | 0 | 0 | 0 | 100 | 6,600 | 79,200 |
| M6 | 6,600 | 800 | 0 | 0 | 0 | 200 | 7,200 | 86,400 |

In M5, NRR = GRR = (4,900 - 100) / 4,900 = 48/49 (about 97.96%). New MRR belongs to the new cohort. Monthly logo churn = 1/49 (about 2.04%), and MRR growth = (6,600 - 4,900) / 4,900 = 17/49 (about 34.69%).

## Base unit economics and cash

In M5, ARPA = $6,600 / 66 = $100. Gross margin = ($6,600 - $1,650) / $6,600 = 75%. Gross profit per account = $100 × 75% = $75 per month.

| M5 metric | Calculation |
|---|---|
| Blended CAC | $1,800 / 18 = $100 |
| Paid CAC | $1,440 / 12 = $120 |
| Capped gross-margin LTV | $75 × min(1 / max(1/49, 1%), 24) = $75 × 24 = $1,800. The cap binds. Uncapped at observed churn, $75 × 49 = $3,675. |
| LTV:CAC, blended and paid | $1,800 / $100 = 18:1 and $1,800 / $120 = 15:1. This assumes identical account economics across channels. |
| CAC payback, blended and paid | $100 / $75 = 4/3 months and $120 / $75 = 1.6 months |

The Magic Number is 4 × ($18,700 - $10,300) / $2,400 = 14 using the two modeled quarters. Rule of 40 is unavailable because there is no comparable prior-year revenue.

| Month | Receipts | Cloud COGS | Other COGS | Gross profit | R&D opex | Acquisition opex | Net burn | Closing cash |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| M1 | 2,600 | 520 | 130 | 1,950 | 5,000 | 600 | 3,650 | 12,350 |
| M2 | 3,500 | 700 | 175 | 2,625 | 5,000 | 1,000 | 3,375 | 8,975 |
| M3 | 4,200 | 840 | 210 | 3,150 | 5,000 | 800 | 2,650 | 6,325 |
| M4 | 4,900 | 980 | 245 | 3,675 | 5,000 | 900 | 2,225 | 4,100 |
| M5 | 6,600 | 1,320 | 330 | 4,950 | 5,000 | 1,800 | 1,850 | 2,250 |
| M6 | 7,200 | 1,440 | 360 | 5,400 | 5,000 | 800 | 400 | 1,850 |

Net burn = cloud COGS + other COGS + R&D opex + acquisition opex - receipts. Closing cash = prior cash - net burn.

## Scenario runway

M1–M4 are identical in all scenarios. The M5 cohort alone changes in M5 and M6. Each scenario keeps 75% gross margin. Downside burns less in M5 because the acquisition spend saved exceeds the gross profit lost that month.

| Scenario | M5 bridge | M6 bridge | M5 burn / closing cash | M6 burn / closing cash | Runway at M6 | First nonpositive month-end |
|---|---|---|---|---|---|---|
| Conservative/Downside | 4,900 + 800 - 100 = 5,600 | 5,600 + 800 - 200 = 6,200 | 1,600 / 2,500 | 1,150 / 1,350 | 1,350 / 1,150 = 27/23 months | End M8 |
| Base | 4,900 + 1,800 - 100 = 6,600 | 6,600 + 800 - 200 = 7,200 | 1,850 / 2,250 | 400 / 1,850 | 1,850 / 400 = 4.625 months | End M11 |
| Optimistic/Growth | 4,900 + 2,800 - 100 = 7,600 | 7,600 + 800 - 200 = 8,200 | 2,100 / 2,000 | -350 / 2,350 | No finite runway at this rate | None at this rate |

## Check results

- The bridges tie in all six months of each scenario. Closing MRR carries forward and equals cohort totals × $100. All account counts stay nonnegative.
- Monthly logo churn and MRR growth stay within the registered bounds. ARR uses the monthly closing run rate × 12. LTV uses monthly contributions and its 24-month cap.
- Cash reconciles to receipts less payments in all scenarios. After M6, Downside cash is $200 at M7 end and -$950 at M8 end. Base cash is $250 at M10 end and -$150 at M11 end. Growth gains $350 each month at the stated rate.
- Revenue is ordered Downside ≤ Base ≤ Growth in all six months. All model inputs trace to the register.
