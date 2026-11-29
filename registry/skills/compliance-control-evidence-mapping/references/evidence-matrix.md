# Evidence matrix

One row per control and evidence item. Keep the columns in this order.

| Column | What to record |
|---|---|
| Control id | The organisation's own id for the control. |
| Requirement ref | Public ids the user supplied or that are public identifiers, such as `CC6.1` or `A.5.15`. No standard text. |
| Control owner | A named role, not a team alias. |
| Evidence item | The artefact that shows the control operating: a ticket export, a configuration screenshot, a review record, a log extract. |
| Where it lives | System and location, so the owner can collect it. |
| Frequency | How often the evidence is produced: continuous, monthly, quarterly, per event, annual. |
| Period covered | The dates the evidence covers. |
| Freshness | Inside or outside the audit period, and the collection date. |
| Gap status | One of the statuses below. |

## Gap statuses

- **Evidenced**: evidence exists, is dated, covers the stated period and falls inside the audit period.
- **Partial**: evidence exists but is stale, covers only part of the period, is undated, or shows the control for some systems only. Say what is missing.
- **Missing**: no evidence was supplied. Do not infer that the control does not exist.
- **Not applicable**: only with a stated reason and the person who decided it. The reviewer confirms it.

## Freshness rule

Evidence must fall inside the audit period. A record from before the period, or one that does not show activity inside it, is Partial, never Evidenced. Where a control runs on a schedule, one sample is Partial; cover each interval or state the sampling the user gave.

Evidenced means only that the evidence supplied matches the row. It is not a statement that the control works or that an auditor will accept it.
