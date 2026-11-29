> **Not legal advice.** This is a structured review to prepare a qualified lawyer's review; it is not legal advice and creates no lawyer-client relationship.

# Contract clause review

Fictional excerpts from draft v2 for Brindle Finch Maps (customer and requesting party) and Umber Kite Hosting (provider). The scope covers the SLA and one MSA liability clause. The MSA names the law of England and Wales. The customer's playbook seeks 99.9% availability, targets a credit cap of at least $200 with a $150–$199 negotiable range, and requires a general liability cap of at least 12 months of fees.

## Clause inventory and risk

| Clause | Draft term | Tier and reason |
|---|---|---|
| SLA §2, availability | 99.9% measured over a fixed 30-day period. Scheduled maintenance is excluded from counted downtime, with the denominator fixed. | Low. The stated target meets the customer's position. |
| SLA §3, service credits | On affected-service fees, 0% at or above 99.9%, 10% at or above 99.5% and below 99.9%, and 20% below 99.5%. Total credits are capped at $150 per period. | Medium. The cap is below the customer's $200 target but within its stated negotiable range. |
| MSA §8, liability | Each party's aggregate liability is capped at three months of fees paid. | Dealbreaker. Three months falls short of the customer's express 12-month minimum. |

## SLA credit calculation

The outage log shows 150 minutes, including 30 minutes of scheduled maintenance. With a fixed denominator of 43,200 minutes, the allowance at 99.9% is 43.2 minutes. The counted outage is 120 minutes and the measured uptime is 100 × (43,200 − 120) / 43,200 ≈ 99.7222%. The 10% tier on $2,000 of affected-service fees yields $200 before the cap. With no other credits this period, the calculated credit is min($200, $150) = **$150**.

## Proposed redlines for the reviewing lawyer

- SLA §3. Consider replacing “$150” with “$200” in the per-period credit cap to meet the customer's target.
- MSA §8. Consider replacing “three months of fees paid” with “fees paid in the preceding 12 months” to reflect the customer's minimum term.

## Open questions

- Is there a separate claim deadline or notice procedure in an order form?
- Does another MSA section contain liability carve-outs or a separate cap?

## Human review required
- Reviewer: a qualified lawyer admitted where the contract's governing law applies
- Status: NOT REVIEWED. Do not sign, accept or send redlines before this review.
- Decisions for the reviewer:
  - Decide how to define the 12-month liability base for claims arising in the first contract year and whether any claims need separate caps.
  - Decide whether to propose the $200 credit cap after checking how credits interact with other remedies.
