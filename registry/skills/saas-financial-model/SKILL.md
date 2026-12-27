---
name: saas-financial-model
description: "Use when a SaaS planning model has to be built or checked: revenue built from cohorts, the MRR movement bridge, MRR and ARR (MRR x 12), NRR and GRR, churn and expansion, CAC, LTV and CAC payback, the headcount and cost plan with cloud COGS in gross margin, burn, runway, the cash-zero date and the three scenarios. Trigger phrases: SaaS financial model, pro-forma, MRR bridge, ARR forecast, NRR GRR, unit economics, CAC LTV payback, churn model, burn and runway, cash-zero date, three-scenario forecast, check my model. Skip it when the ask is actuals versus budget variance (the `variance-analysis` entry of the `external-skill-catalog` Skill), pricing and packaging design (its `pricing` entry), or audited figures, tax and accounting treatment, which a qualified human must answer."
metadata:
  author: agents-universe
  version: 1.0.0
  license: MIT
---

# SaaS Financial Model

A model whose arithmetic ties, or a report that names what breaks it.

## Overview & Purpose

Build or check cohort revenue, the monthly MRR bridge, retention, unit economics, costs and cash in three scenarios (Base, Conservative/Downside, Optimistic/Growth). Cloud COGS belongs in gross margin. Only named drivers vary across scenarios.

This is a planning model, never an attestation: it never states that figures are audited, never gives tax, legal or accounting-treatment advice, and labels every output an unaudited management forecast with its assumptions. Those questions are a hand-off to a qualified human. Route budget-versus-actuals variance and its narrative to the `variance-analysis` entry of the `external-skill-catalog` Skill. Route pricing models, tiers and pricing-page teardowns to its `pricing` entry. Leave both methods to the catalog. When that Skill is not installed, say so to the user and do the modelling part only.

## Execution Triggers

Load when building, refreshing, stress-testing or checking a model. Skip the cases in the description and requests to quote a single metric from an existing report.

## Input/Output Requirements

Gather tier prices, monthly acquisitions, churn and expansion, sales and marketing spend, loaded headcount costs and start months, cloud and other COGS drivers, and opening cash. Deliver the assumptions register, cohort table, monthly bridge, NRR and GRR, unit economics, cost plan, burn, runway and cash-zero date for all three scenarios. Attach the monthly bridge reconciliations and model-check arithmetic as evidence.

## Step-by-Step Runbook

1. **Register the inputs.** Record every input with its value, unit, source or `assumption`, and owner.
2. **Build revenue from cohorts.** Load `references/revenue-build.md` for NRR, GRR, churn conversion and the MRR bridge. Closing = opening + new + expansion + reactivation - contraction - churn. ARR = MRR x 12.
3. **Do the unit economics.** `references/unit-economics.md` covers blended and paid CAC, gross-margin LTV with a churn floor and horizon cap, LTV:CAC, payback, Magic Number and Rule of 40. Load it before calculating ratios.
4. **Plan costs, cash and scenarios.** `references/costs-cash-scenarios.md` covers headcount, cloud COGS, opex, burn, runway, cash-zero date and scenario drivers. Load it for each cost plan and scenario.
5. **Check the model.** `references/model-checks.md` explains each check and what it catches. Run the full list before reporting and after fixes.
6. **Report and hand back.** Show formulas beside results, label the unaudited management forecast and its assumptions, and escalate uncertainties to the lead.

## Code & Config Exemplars

A bridge row as the model reports it:

| Month | Opening | New | Expansion | Reactivation | Contraction | Churn | Closing |
|---|---|---|---|---|---|---|---|
| M5 | 4,900 | 1,800 | 0 | 0 | 0 | 100 | 6,600 |

Read the six-month worked example in `examples/worked-example.md` to see how cohorts, the bridge, unit economics and runway tie.

Anti-patterns, with reasons:
- Mixing monthly and annual units distorts both run rates and churn.
- Uncapped LTV at 0.3% monthly churn assumes about 333 months of life.
- Silent changes between scenarios obscure which drivers moved the result.
- Cell overrides hide inputs from the assumptions register.
- Labelling the forecast audited misrepresents the assurance it carries.

## Edge Cases & Error Recovery

- **Bridge mismatch:** check for duplicate movements or the wrong churn base. Fix the cohort build and recompute.
- **A driver has no source:** mark it `assumption` and ask the lead to confirm it in the open items.
- **Catalog missing:** disclose the gap and do the modelling part only.
- **Churn near zero drives a huge LTV:** apply the churn floor and horizon cap. Show the uncapped result if finite.
- **Cash timing differs from bookings (including annual prepay):** model cash and bookings separately as stated assumptions. A qualified accountant must decide recognition and tax treatment.

## Verification Checklist

- [ ] The bridge ties every month, and closing equals the next month's opening.
- [ ] Cohorts sum to total MRR monthly; no customer count is negative.
- [ ] Churn and growth sit inside the stated bounds; LTV names the churn floor and the horizon cap.
- [ ] Monthly and annual units are labelled and never mixed.
- [ ] Cash equals opening cash minus the month's burn; runway names its burn rate.
- [ ] Downside <= Base <= Growth on revenue, unless a named driver explains otherwise.
- [ ] Every hard-coded number is in the register with a source or an assumption mark.
- [ ] Formulas sit beside results. Every check has a reported result.
- [ ] Nothing claims audited figures or gives tax, legal or accounting-treatment advice.
