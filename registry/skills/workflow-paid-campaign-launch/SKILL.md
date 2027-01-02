---
name: workflow-paid-campaign-launch
description: PPC campaign setup, ad copy testing, conversion tracking pixel
  verification, and launch budgeting. Use when executing paid campaign
  architecture & launch workflow workflows, phase transitions, and verification
  gates.
metadata:
  author: Agents Universe
  version: 1.0.0
  source: https://github.com/NeoAnthropocene/agents-universe
  license: MIT
  icon: 🔄
---

# Workflow: Paid Campaign Architecture & Launch

## Overview & Scope
This workflow orchestrates paid acquisition campaigns across Google Search, Meta Ads, and LinkedIn, ensuring proper conversion tracking, negative keyword lists, and creative variant testing.

## Execution Flowchart
```mermaid
graph TD
    Start([Start Campaign Launch]) --> P1[Phase 1: Conversion Tracking & Pixel Audit]
    P1 --> InputCheck{"Pixels, CAPI & UTM Parameters Configured?"}
    InputCheck -->|No| Abort1[Stop and prepare tracking settings]
    InputCheck -->|Yes| P2[Phase 2: Ad Copy, Creative & Keyword Assembly]
    P2 --> Gate1{"Verification Gate: Negative Lists & Creative Sizing Valid?"}
    Gate1 -->|Fail| P2Fix[Update Keyword Match Types & Asset Sizes]
    P2Fix --> P2
    Gate1 -->|Pass| P3[Phase 3: Campaign Publishing & Real-Time Monitoring]
    P3 --> Gate2{"Health Gate: CTR >= Baseline & Zero Tracking Errors?"}
    Gate2 -->|Fail| P3Tune[Draft bid or copy changes]
    P3Tune --> P3
    Gate2 -->|Pass| Done([Campaign Live & Tracking])
```

## Nothing goes out without a yes

Before a push, a public post, a mail send, a paid launch, or a change to live infrastructure or a shared database, name the exact action and its target and wait for the user's yes to that step. An accepted plan is not that yes, unless the user's own words name the action. A worker that cannot ask the user hands the step to its lead.

## Phase 1: Conversion Tracking & Pixel Audit
- Verify Google Tag Manager / Meta Pixel / LinkedIn Insight Tag firing on conversion events.
- Test server-side Conversions API (CAPI) deduplication.

## Phase 2: Ad Copy, Creative & Keyword Assembly
- Group keywords into tightly themed ad sets and stage the negative keyword lists.
- Stage 3-5 creative hook variants and responsive ad copy variations.

## Phase 3: Campaign Publishing & Real-Time Monitoring
- Name the ad account, campaign, audience and budget cap. Launch each campaign only after the user's yes to this step.
- Monitor search terms. Change negative keywords, bid caps or copy on the named live campaign only after the user's yes to this step for each change.
- Without a yes, give the user the staged ads, targeting, budget and exact steps to launch or apply the changes. Skip live checks for campaigns on hold.

## Phase Transition Criteria & Deterministic Verification Gates
| Transition | Prerequisites | Verification Command / Gate | Success Criteria |
|---|---|---|---|
| Phase 1 -> Phase 2 | Tracking active | Look at the test events in each ad platform, or ask the user to look | Every conversion event arrives, and pixel and server events are not counted twice |
| Phase 2 -> Phase 3 | Assets assembled | `npm run test --if-present` | All creative dimensions and copy lengths valid |
| Phase 3 -> Completion | Campaigns live or staged | Look at each campaign in the ad account, or ask the user to look | Verify attribution if live, otherwise record the staged campaign |
