---
name: market-sizing-tam-sam-som
description: "Use when a market size (TAM, SAM, SOM) must be built, triangulated or checked from sourced top-down and bottom-up inputs, with a source log, assumptions and sensitivity. Trigger phrases: market sizing, TAM SAM SOM, total addressable market, serviceable addressable market, obtainable market, top-down sizing, bottom-up sizing, triangulate market size, investor deck market slide. Skip it when the ask is competitor teardowns, pricing design, a SaaS financial model (`saas-financial-model`), or investment advice."
metadata:
  author: agents-universe
  version: 1.0.0
  license: MIT
---

# Market Sizing (TAM, SAM, SOM)

A market size whose top-down and bottom-up builds trace to sources and reconcile, or a report naming the gap.

## Overview & Purpose

Build or check top-down and bottom-up TAM, SAM, capacity-backed SOM, a source log, triangulation and sensitivity on the top two or three drivers.

This Skill never invents a figure: any number with no source is marked `assumption`, shown as a range, and paired with a request for a source. It never attributes an estimate to a research firm, publisher or analyst that did not publish that number, and never presents its own estimate as a third party's figure. Quoting a source gives publisher, title, date and what the number measures. Gated or paid reports that cannot be read are named as such, not paraphrased from memory. It is not investment advice; hand off investment or legal questions to a qualified advisor.

## Execution Triggers

Load when sizing a market, checking a pitch-deck market slide or reconciling conflicting estimates. Skip the cases in the description and single-stat lookups.

## Input/Output Requirements

Gather product, buyer, geography, period, unit, currency, published totals with filters, countable accounts, ACV or price, adoption, SAM filters and sales/delivery capacity. Deliver the market definition, both TAM builds, SAM, horizon-stated SOM, source log, triangulation and sensitivity. Attach the source log, formulas and triangulation arithmetic as evidence.

## Step-by-Step Runbook

1. **Define the market first.** Fix product, buyer, geography, period, unit and currency before calculating.
2. **Build top-down and bottom-up TAM.** Load `references/top-down-bottom-up.md` for formulas, weaknesses and unit/currency normalisation (year, inflation basis, FX date). Narrow a published total with sourced filters; multiply countable accounts × price or ACV × adoption.
3. **Keep a source log.** Load `references/source-log.md` for columns, A/B/C grades and attribution rules. Log every input as you go.
4. **Triangulate both builds.** Load `references/triangulation.md` first. State a tolerance upfront (e.g. 1.5x); if outside it, find the driver before reporting. Report both numbers and the range, never an average that hides a gap.
5. **Derive SAM and SOM.** Load `references/sam-som.md` first. Narrow TAM by product fit, geography, channel and segment for SAM. Justify SOM over a stated horizon by sales/delivery capacity or comparable shares, never a bare percentage.
6. **Run sensitivity and hand off.** Vary the two or three drivers that move the result most (low/base/high). Hand off unsourced assumptions, scope gaps and gated reports to the lead.

## Code & Config Exemplars

A source-log row as the model reports it:

| Input | Value | Unit | Source | URL or doc | Retrieved on | What it measures | Grade |
|---|---|---|---|---|---|---|---|
| Target accounts | 18,000 (15,000–21,000) | accounts | Illustrative assumption | none — assumption | n/a | NA 50–500 emp. SaaS firms | C |

Read `examples/worked-example.md` for an illustrative B2B SaaS worked example (both TAM builds, SAM, capacity-backed SOM, source log, triangulation and sensitivity).

Anti-patterns, with reasons:
- Inventing figures or misattributing estimates to a research firm misleads readers.
- Averaging divergent TAM builds hides scope or pricing errors.
- Setting SOM to a bare 1–5% of SAM ignores real capacity.
- Setting SAM equal to TAM ignores product, channel, geo and segment limits.
- Mixing years, currencies or units (seats vs accounts, monthly vs annual) breaks ratios.

## Edge Cases & Error Recovery

- **Asked to invent a TAM:** refuse; offer an assumption-labelled range with explicit drivers and ask for sources.
- **Asked to attribute our estimate to a firm:** refuse; label it our estimate with sources and cite a firm only from its published report.
- **TAM gap exceeds tolerance:** isolate the driver (scope, accounts, ACV, adoption, FX/year); report both builds and the range, never an average.
- **Gated report:** name it as unreadable, never paraphrase from memory, and use sourced public data or assumption ranges.
- **Bare-% SOM:** replace with a capacity or comparable-share build and show implied % of SAM.

## Verification Checklist

- [ ] Market definition fixes product, buyer, geography, period, unit and currency.
- [ ] Both TAM builds show formulas beside results with normalised year, inflation and FX.
- [ ] Source log records publisher, title, date, scope and A/B/C grade; unsourced inputs are `assumption` ranges.
- [ ] No figure is invented, no estimate is misattributed and gated reports are named unreadable.
- [ ] Triangulation states tolerance upfront, explains gaps and reports both builds and the range.
- [ ] SAM filters by product, geo, channel and segment; SOM is capacity- or comparable-backed.
- [ ] Sensitivity tests the top two or three drivers; report states it is not investment advice.
