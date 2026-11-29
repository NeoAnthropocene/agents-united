# Unit economics

Use one currency and a stated acquisition window. If spend leads conversion, use a stated lag or cohort attribution so spend and acquired customers describe the same effort.

| Metric | Formula and inputs |
|---|---|
| Blended CAC | Fully loaded acquisition spend / all first-time paying customers acquired. Include acquisition sales and marketing payroll and commissions, media, agencies and tools. Document allocations for shared staff and spend. |
| Paid CAC | Spend attributable to paid channels / first-time paying customers attributed to those channels. Include paid media and the associated creative, agency and allocated acquisition costs. Count a customer once. |
| Monthly ARPA | Monthly recurring revenue / active paying accounts, measured on the same basis. |
| Gross margin % | (Revenue - COGS including cloud infrastructure) / revenue, for the same period. Use the fraction in formulas. |
| Gross-margin LTV | Monthly ARPA × gross margin fraction × min(1 / max(monthly logo churn, churn floor), horizon cap in months). Use cohort or segment economics consistent with CAC. |
| LTV:CAC | Gross-margin LTV / CAC for the matching segment or acquisition basis. |
| Payback months | CAC / (monthly ARPA × gross margin fraction). |

Keep retention and account management expenses out of acquisition CAC unless an identified portion supports acquisition. Exclude reactivations from new-customer denominators. Show blended and paid results separately and report unavailable where the denominator or contribution margin makes the metric undefined or meaningless.

Choose a positive churn floor supported by cohort history or mark it as an assumption. Set the horizon cap in months from the planning horizon or observed customer lives. Show observed churn, the floor, effective lifetime and capped LTV. At 0.3% monthly churn, the raw reciprocal implies 333⅓ months. Show that uncapped sensitivity when finite and explain the floor and cap. At zero observed churn flag the raw estimate as undefined. The formula assumes constant monthly churn, ARPA and margin. Use cohort gross profit over the capped horizon if those assumptions materially fail.

**SaaS Magic Number** = 4 × (current-quarter recurring subscription revenue - prior-quarter recurring subscription revenue) / prior-quarter sales and marketing expense. Use two comparable full quarters and the same recurring revenue definition. Show the timing and mark it unavailable if the prior expense is zero or a required quarter is missing.

**Rule of 40** = year-over-year revenue growth % + profit margin %. Use the same annual or trailing 12-month period for both components and name the profit basis, for example EBITDA margin. Show both percentages as well as their sum in percentage points. Mark it unavailable if the comparable revenue base or margin is missing.
