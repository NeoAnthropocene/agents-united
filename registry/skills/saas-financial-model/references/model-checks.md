# Model checks

Record each result by month and scenario, with the first failing row and its arithmetic. For checks across the entire model, report the scope and any exception. Recompute after correcting a driver or formula.

| Check | What it catches |
|---|---|
| Opening MRR + new + expansion + reactivation - contraction - churn equals closing MRR every month, and closing carries into the next opening. | Dropped or duplicated movements and breaks between periods. |
| Sum closing cohort MRR and compare with total MRR for every month. | Missing cohorts, duplicated tiers and mismatched aggregation. |
| Opening and closing customer counts stay nonnegative, and each customer roll-forward ties. | Churn or transfers larger than the available base and misclassified adds. |
| Churn and growth stay within the stated bounds. Churn fractions must be in [0, 1], and GRR must be in [0, 1] with a valid opening balance. Inspect outlying NRR and growth against the registered assumptions. | Implausible cohort behavior, denominator errors and unexpected movements. |
| Label periods and units in each calculation. Verify ARR is 12 × MRR and conversions are applied where required. | Monthly and annual rates, costs or revenue mixed in one formula. |
| Recompute LTV with the registered positive churn floor and a finite horizon cap. Show observed churn and the binding constraint. | A near-zero churn estimate driving implausibly high LTV. |
| Closing cash - opening cash equals inflows - outflows each month, with continuous opening balances. | Missing collections, double-counted outflows and cash forecasts linked to revenue instead of receipts. |
| Compare monthly revenue across scenarios. Downside ≤ Base ≤ Upside unless a stated driver explains a crossover. Diff the inputs against Base. | Reversed assumptions and hidden scenario overrides. |
| Trace every hard-coded number to the assumptions register. Give the source or label it as an assumption. | Hidden overrides and unverifiable inputs. |

Attach reconciled bridge rows, input provenance, metric formulas and check results as evidence. Hand off driver uncertainties to the lead with their impact on the model.
