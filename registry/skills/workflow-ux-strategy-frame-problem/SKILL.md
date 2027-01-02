---
name: workflow-ux-strategy-frame-problem
description: Workflow for defining core user problem statements, Jobs-to-be-Done
  (JTBD), success metrics, and project constraints. Use when executing problem
  framing & user intent alignment workflows, phase transitions, and verification
  gates.
metadata:
  author: Agents Universe
  version: 1.0.0
  source: https://github.com/NeoAnthropocene/agents-universe
  license: MIT
  icon: 🔄
---

# Workflow: Problem Framing & User Intent Alignment

## Overview & Scope
This workflow aligns product initiatives with genuine user needs. It frames problem statements, constructs Jobs-to-be-Done (JTBD) frameworks, and defines measurable UX success metrics.

## Execution Flowchart
```mermaid
graph TD
    Start([Start Workflow]) --> P1[Phase 1: Context & Reconnaissance]
    P1 --> InputCheck{"Prerequisites & Tools Valid?"}
    InputCheck -->|No| Abort1[Abort & Request Inputs]
    InputCheck -->|Yes| P2[Phase 2: Execution & Orchestration]
    P2 --> Gate1{"Verification Gate: Checks Pass?"}
    Gate1 -->|Fail| Rollback[Execute Automated Rollback Protocol]
    Rollback --> P2
    Gate1 -->|Pass| P3[Phase 3: Verification & Closure]
    P3 --> Gate2{"Final Acceptance Gate Passed?"}
    Gate2 -->|Fail| P3Fix[Remediate Documentation / Artifacts]
    P3Fix --> P3
    Gate2 -->|Pass| Done([Workflow Complete & Logged])
```

## Required Tool Inputs & Context
- User research data, interview notes, or support ticket trends
- Business goals and strategic objectives
- Problem framing canvas template

## Phase 1: Context & Reconnaissance
- Analyze incoming user feedback, support logs, and analytics data.
- Identify root user pain points vs surface-level feature requests.
- Define target user persona profiles and context of use.

## Phase 2: Execution & Orchestration
- Craft core Problem Statement using standard format: "User [X] needs [Y] because [Z]".
- Develop Jobs-to-be-Done (JTBD) statements: "When [situation], I want to [motivation], so that [outcome]".
- Formulate "How Might We" (HMW) opportunity prompts for solution generation.

## Phase 3: Verification & Closure
- Define quantitative UX success metrics (Task Completion Time, Error Rate, System Usability Scale).
- Validate problem framing canvas with key stakeholders.
- Publish Problem Framing Canvas artifact.

## Phase Transition Criteria & Deterministic Verification Gates
| Transition | Prerequisites | Verification Command / Gate | Success Criteria |
|---|---|---|---|
| Phase 1 -> Phase 2 | Tool inputs verified & environment ready | `npx agents-universe doctor` | Doctor health check succeeds with 0 errors |
| Phase 2 -> Phase 3 | Execution steps complete | Read the problem framing | The problem statement names the user, the need and the reason, and the JTBD statements and HMW prompts are written |
| Phase 3 -> Completion | Verification complete & artifacts signed off | `npm run test --if-present` | Validation test suite confirms presence of metrics and JTBD fields |

## Validation Checkpoints & Automated Rollback Protocols
- **Validation Checkpoint 1**: Problem statement focused on user pain points rather than pre-conceived solution implementations.
- **Validation Checkpoint 2**: Measurable target metrics explicitly defined for problem validation.
- **Automated Rollback Protocol**: Refine problem framing scope if statement is determined to be overly broad or solution-biased.
