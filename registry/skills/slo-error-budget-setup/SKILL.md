---
name: slo-error-budget-setup
description: "Use when service level objectives must be set up for one service: SLIs as good/valid ratios, SLO targets and windows, the error budget, multi-window burn-rate alerts and an error-budget policy. Trigger phrases: SLO, SLI, error budget, burn rate, burn-rate alert, service level objective, availability target, nines, budget policy, feature freeze policy. Skip it for instrumentation and dashboards (`telemetry-monitoring`), incident triage (`sentry-incident-triage`), chaos experiments or SLA contract terms."
metadata:
  author: agents-universe
  version: 1.0.0
  license: MIT
---

# SLO and Error Budget Setup

SLIs, targets, budget, burn-rate alerts and a budget policy for one service, with every number traceable to a stated input.

## Overview & Purpose

Turn user-facing journeys into SLIs, set SLO targets the dependencies can support, compute the error budget, design multi-window multi-burn-rate alerts and draft the error-budget policy.

This Skill never invents traffic, latency or incident numbers: ask for them or label them `illustrative`. It never sets a target because it sounds good: the dependency ceiling and user evidence come first. It never pages on a single-window threshold that fires on a blip of a few seconds. The policy needs a named human owner who signs it off; the Skill drafts, the owner approves.

## Execution Triggers

Load when a team asks for SLOs, a budget, burn-rate alerts or a freeze policy. For instrumentation, metrics and dashboards use `telemetry-monitoring` instead.

## Input/Output Requirements

Gather the service, its user journeys, critical dependencies with their own SLOs, real or illustrative traffic per window, window length (rolling 28 or 30 days), current reliability and the policy owner. Deliver the SLI table, targets, budget in events and minutes, the alert table with budget consumed, the policy draft and the open questions.

## Step-by-Step Runbook

1. **Pick SLIs from journeys.** Load [SLI selection](references/sli-selection.md). Write each as good events / valid events: availability, latency, freshness, correctness.
2. **Check the ceiling.** Load [error budget math](references/error-budget-math.md). A target cannot exceed the product of its critical dependencies' availability; ask for user evidence before choosing a target.
3. **Set target and window.** Rolling 28 or 30 days. Compute budget as `(1 - SLO) × valid events` and `(1 - SLO) × window minutes`.
4. **Design the alerts.** Load [burn-rate alerts](references/burn-rate-alerts.md). Page at 14.4x over 1h (short window 5m) and 6x over 6h (30m); ticket at 1x over 3 days (6h). Show the budget each consumes.
5. **Hand off the queries.** For the queries, use the `external-skill-catalog` Skill and its `grafana/promql` entry (sre domain); follow that Skill's agreement, licence and pin rules. Do not write a PromQL tutorial here.
6. **Draft the policy.** Load [budget policy](references/budget-policy.md). Thresholds at 50%, 75% and 100% consumed, owner, exit rule. Hand approval to the named owner.

## Code & Config Exemplars

Recording-rule names, one per window (definitions come from the catalog entry): `sli:errors:ratio_rate5m`, `...30m`, `...1h`, `...6h`, `...3d`.

Burn-rate arithmetic for a 30-day window (720h): budget consumed = burn rate × alert window ÷ 720h. 14.4 × 1h ÷ 720h = 2%; 6 × 6h ÷ 720h = 5%; 1 × 72h ÷ 720h = 10%.

Read [the worked example](examples/worked-example.md) for one illustrative service with every figure recomputed.

Anti-patterns, with reasons:
- Picking 99.99% because it sounds good ignores the dependency ceiling and costs more than users notice.
- A single short-window page fires on seconds-long blips and trains people to ignore pages.
- Invented traffic or incident figures make the budget unreviewable.
- A policy no named person signed is not enforceable.
- SLIs measured from server health, not user journeys, miss what users feel.

## Edge Cases & Error Recovery

- **Target above the ceiling (e.g. 99.999% on a 99.95% database):** explain the ceiling, do not adopt it, offer a target at or below it.
- **No traffic data:** ask; otherwise use clearly labelled illustrative numbers.
- **Asked to approve the policy:** draft it, name the human owner who must approve, and mark it unapproved.
- **Asked to page on one window:** refuse; show the long and short window pair.
- **Low traffic:** widen windows or alert on event counts; say the budget is coarse.

## Verification Checklist

- [ ] Every SLI is good events / valid events from a user journey.
- [ ] Target does not exceed the dependency ceiling and has user evidence.
- [ ] Budget is shown in events and minutes with the formula.
- [ ] Each page pairs a long and a short window and shows budget consumed.
- [ ] PromQL is delegated to `grafana/promql`, not written here.
- [ ] Policy names an owner who approves; the Skill did not approve it.
- [ ] Every non-user number is labelled illustrative.
