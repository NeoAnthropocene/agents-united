---
name: workflow-marketing-launch
description: Structured workflow for coordinating product launches across
  Product Hunt, social channels, press releases, customer emails, and community
  platforms. Use when executing product launch playbook execution workflows,
  phase transitions, and verification gates.
metadata:
  author: Agents Universe
  version: 1.0.0
  source: https://github.com/NeoAnthropocene/agents-universe
  license: MIT
  icon: 🔄
---

# Workflow: Product Launch Playbook Execution

## Overview & Scope
The Launch workflow coordinates product launch execution. It orchestrates Product Hunt launches, social media announcements, customer email blasts, press releases, and real-time launch operations.

## Execution Flowchart
```mermaid
graph TD
    Start([Start Workflow]) --> P1[Phase 1: Context & Reconnaissance]
    P1 --> InputCheck{"Prerequisites & Tools Valid?"}
    InputCheck -->|No| Abort1[Abort & Request Inputs]
    InputCheck -->|Yes| P2[Phase 2: Execution & Orchestration]
    P2 --> Gate1{"Verification Gate: Automated Checks Pass?"}
    Gate1 -->|Fail| Rollback[Prepare fallback steps]
    Rollback --> P2
    Gate1 -->|Pass| P3[Phase 3: Verification & Closure]
    P3 --> Gate2{"Final Acceptance Gate Passed?"}
    Gate2 -->|Fail| P3Fix[Remediate Documentation / Artifacts]
    P3Fix --> P3
    Gate2 -->|Pass| Done([Workflow Complete & Logged])
```

## Required Tool Inputs & Context
- Product release notes & feature highlights
- Media kit assets (logos, screenshots, promotional videos)
- Multi-channel launch checklist

## Nothing goes out without a yes

Before a push, a public post, a mail send, a paid launch, or a change to live infrastructure or a shared database, name the exact action and its target and wait for the user's yes to that step. An accepted plan is not that yes, unless the user's own words name the action. A worker that cannot ask the user hands the step to its lead.

## Phase 1: Context & Reconnaissance
- Confirm product stability and verify production environment readiness.
- Verify all promotional creative, media kits, and link destinations are staged.
- Align launch team roles and monitoring responsibilities for launch day.

## Phase 2: Execution & Orchestration
- Publish each post on its named channel (Product Hunt, Hacker News, Twitter/X or LinkedIn) only after the user's yes to this step.
- Send the launch email to the named subscriber list only after the user's yes to this step.
- Post each reply in the named thread only after the user's yes to this step.
- Without a yes, give the user the staged posts, email and replies with exact steps for each channel and list. Skip checks that need a live launch.

## Phase 3: Verification & Closure
- Monitor server infrastructure load, signup conversion rates, and error logs.
- Compile day-1 launch analytics summary (upvotes, signups, traffic sources).
- Publish Post-Launch Retrospective report.

## Phase Transition Criteria & Deterministic Verification Gates
| Transition | Prerequisites | Verification Command / Gate | Success Criteria |
|---|---|---|---|
| Phase 1 -> Phase 2 | Tool inputs verified & environment ready | `npx agents-universe doctor` | Doctor health check succeeds with 0 errors |
| Phase 2 -> Phase 3 | Execution steps complete | `npm run test --if-present` | Launch checklist validator confirms 100% prerequisite tasks complete |
| Phase 3 -> Completion | Verification complete & artifacts signed off | Read the post-launch report and the error logs | If live, the report has the signups, traffic sources and errors. Without a yes, every unsent post, email and reply is marked as staged |

## Validation Checkpoints & Recovery
- **Validation Checkpoint 1**: Product onboarding and signup flows verified operational under traffic load.
- **Validation Checkpoint 2**: Check each approved post and mark unsent posts as staged.
- **Recovery**: During downtime, divert traffic to the named fallback page only after the user's yes to this step. Otherwise give the user the routing steps.
