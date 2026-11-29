# Revenue build

Build one monthly row per signup cohort and tier. Record opening customers, additions, reactivations, cancellations and transfers in and out. Closing customers equal opening plus additions, reactivations and transfers in, less cancellations and transfers out. Carry each closing balance forward. Move upgrades and downgrades between tiers without counting them as new or churned customers.

Apply the registered recurring price to each closing tier balance, or add contracted recurring amounts where customers pay different rates. Normalize recurring charges to monthly amounts and keep one-off fees, bookings and collections separate. Sum cohort MRR to total MRR.

| MRR movement | Monthly value |
|---|---|
| New | Closing MRR from first-time customers |
| Expansion | Increases among customers active at opening and closing |
| Reactivation | Closing MRR from returning customers inactive at opening |
| Contraction | Decreases among customers active at opening and closing |
| Churn | Opening MRR lost from customers inactive at closing |

Use nonnegative movement magnitudes and consistent customer-level opening and closing snapshots. Classify each customer's net change once, and use the same method each month.

- **MRR bridge** = opening + new + expansion + reactivation - contraction - churn = closing.
- **Net revenue retention (NRR)** = (opening MRR + expansion - contraction - churn) / opening MRR.
- **Gross revenue retention (GRR)** = (opening MRR - contraction - churn) / opening MRR.
- **Logo churn** = customers lost from the opening base / opening customers. **Gross MRR churn** = (contraction MRR + churn MRR) / opening MRR = 1 - GRR; **cancellation MRR churn** = churn MRR / opening MRR. **Expansion rate** = expansion MRR / opening MRR.

Retention tracks only the customers active at the start of the measurement window. For annual retention, follow that opening population through the year. With a zero opening denominator, mark the rate unavailable.

With constant monthly churn `m`, annual churn is `1 - (1 - m)^12`. Convert annual churn `a` back with `1 - (1 - a)^(1/12)`. Apply cohort survival month by month when churn varies. ARR is closing MRR × 12, a run rate measured at period end.
