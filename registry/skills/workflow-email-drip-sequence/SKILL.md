---
name: workflow-email-drip-sequence
description: Workflow for architecting automated email nurture sequences,
  behavioral trigger rules, deliverability testing, and churn prevention
  playbooks. Use when executing automated email drip sequence & lifecycle
  nurturing workflows, phase transitions, and verification gates.
metadata:
  author: Agents Universe
  version: 1.0.0
  source: https://github.com/NeoAnthropocene/agents-universe
  license: MIT
  icon: 🔄
---

# Workflow: Automated Email Drip Sequence & Lifecycle Nurturing

## Overview & Scope
The Email Drip Sequence workflow creates lifecycle email automation campaigns. It designs onboarding welcome drips, behavioral re-engagement triggers, trial-to-paid conversion sequences, and churn prevention playbooks while enforcing deliverability and compliance standards.

## Execution Flowchart
```mermaid
graph TD
    Start([Start Workflow]) --> P1[Phase 1: Audience Segmentation & Trigger Mapping]
    P1 --> InputCheck{"User Segments & Event Triggers Valid?"}
    InputCheck -->|No| Abort1[Abort & Request Segment Definitions]
    InputCheck -->|Yes| P2[Phase 2: Email Copywriting & Template Staging]
    P2 --> Gate1{"Verification Gate: Deliverability & HTML Checks Pass?"}
    Gate1 -->|Fail| Rollback[Review the failed checks]
    Rollback --> P2
    Gate1 -->|Pass| P3[Phase 3: Deliverability Testing & Workflow Activation]
    P3 --> Gate2{"Final Acceptance Gate Passed?"}
    Gate2 -->|Fail| P3Fix[Remediate Rendering / Spam Score Issues]
    P3Fix --> P3
    Gate2 -->|Pass| Done([Workflow Complete & Logged])
```

## Required Tool Inputs & Context
- Lifecycle stage definitions (New User, Active Free, Trial Expiring, Inactive At-Risk, Churned)
- Behavioral event triggers (User Signed Up, Feature Unused after 7 Days, Trial Day 11, Churn Risk Score > 70)
- Responsive email HTML templates and merge tag syntax specification
- Deliverability configuration (SPF, DKIM, DMARC, List-Unsubscribe headers)

## Nothing goes out without a yes

Before a push, a public post, a mail send, a paid launch, or a change to live infrastructure or a shared database, name the exact action and its target and wait for the user's yes to that step. An accepted plan is not that yes, unless the user's own words name the action. A worker that cannot ask the user hands the step to its lead.

## Phase 1: Audience Segmentation & Trigger Mapping
- Map lifecycle trigger rules and delay cadences (Day 0: Welcome, Day 2: Key Feature Tutorial, Day 5: Case Study, Day 10: Upgrade Offer).
- Define audience inclusion and exclusion filters (e.g., exclude paying customers from upgrade drips).
- Configure frequency capping rules to prevent subscriber email fatigue.
- Set primary conversion goals per sequence (Activation, Upgrade, Feature Adoption, Re-activation).

## Phase 2: Email Copywriting & Template Staging
- Draft compelling subject lines, preview text, and body copy using proven copywriting frameworks (PAS, AIDA).
- Build responsive HTML/CSS email templates with dynamic merge tags (`first_name`, `company_name`, `usage_stat`).
- Implement plain-text email fallbacks and one-click unsubscribe links compliant with CAN-SPAM and GDPR.
- Configure A/B split testing for subject lines and CTA button copy.

## Phase 3: Deliverability Testing & Workflow Activation
- Audit authentication records (SPF, DKIM, DMARC) and run automated spam score analysis (SpamAssassin score < 2.0).
- Perform cross-client rendering test across mobile, desktop, web clients, and Dark Mode.
- Verify webhook bounce handling and unsubscribe event processing.
- Name the platform, list, messages and schedule. Activate automatic sends to that list only after the user's yes to this step. Send any separate test email to the named address only after the user's yes to this step.
- Without a yes, leave automation off and give the user the staged emails, schedule, list filters and exact steps to activate and send.

## Phase Transition Criteria & Deterministic Verification Gates
| Transition | Prerequisites | Verification Command / Gate | Success Criteria |
|---|---|---|---|
| Phase 1 -> Phase 2 | Tool inputs verified & environment ready | `npx agents-universe doctor` | Doctor health check succeeds with 0 errors |
| Phase 2 -> Phase 3 | Execution steps complete | `npm run test --if-present` | Email template validator confirms responsive HTML layout, merge tag syntax, and link tracking |
| Phase 3 -> Completion | Verification complete & artifacts signed off | `npm run build --if-present` | Automation sequence configuration and email templates compile without errors |

## Validation Checkpoints & Recovery
- **Validation Checkpoint 1**: Email spam test produces zero deliverability warnings and passes SPF/DKIM verification.
- **Validation Checkpoint 2**: HTML templates render correctly across 100% of tested client configurations including dark mode.
- **Validation Checkpoint 3**: Unsubscribe links and physical mailing address headers are present in all message templates.
- **Recovery**: If bounces exceed 2.5% or spam complaints exceed 0.08%, flag this at once. Pause the named sequence or suppress a named segment only after the user's yes to this step for each action. Otherwise give the user the steps.
