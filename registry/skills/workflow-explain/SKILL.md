---
name: workflow-explain
description: Workflow for explaining complex codebase architectures, technical
  concepts, design patterns, and code implementations clearly. Use when
  executing architectural explanation & technical walkthrough workflows, phase
  transitions, and verification gates.
metadata:
  author: Agents Universe
  version: 1.0.0
  source: https://github.com/NeoAnthropocene/agents-universe
  license: MIT
  icon: 🔄
---

# Workflow: Architectural Explanation & Technical Walkthrough

## Overview & Scope
The Explain workflow creates clear technical explanations. It structures walkthroughs using progressive disclosure (High-level summary -> Diagram -> Code inspection -> Edge cases) tailored to audience experience.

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
- Target codebase files or technical concept
- Target audience experience profile (Beginner, Intermediate, Senior Engineer)
- Explanation document template

## Phase 1: Context & Reconnaissance
- Analyze target code module to understand core mechanisms and data flows.
- Identify key concepts requiring explanation and potential points of confusion.
- Determine appropriate depth level based on audience profile.

## Phase 2: Execution & Orchestration
- Construct high-level summary overview of the component or architecture.
- Draw system interaction diagram illustrating data flow between modules.
- Provide step-by-step code walkthrough with line-by-line commentary.

## Phase 3: Verification & Closure
- Review explanation for clarity, technical accuracy, and tone.
- Add FAQ section covering common edge cases and troubleshooting tips.
- Publish Technical Explanation Document.

## Phase Transition Criteria & Deterministic Verification Gates
| Transition | Prerequisites | Verification Command / Gate | Success Criteria |
|---|---|---|---|
| Phase 1 -> Phase 2 | Tool inputs verified & environment ready | `npx agents-universe doctor` | Doctor health check succeeds with 0 errors |
| Phase 2 -> Phase 3 | Execution steps complete | Read the explanation beside the code | It has a summary, a diagram of the data flow and a walkthrough, and each says what the code does |
| Phase 3 -> Completion | Verification complete & artifacts signed off | `npm run typecheck --if-present` | Code snippets inside explanation compile cleanly |

## Validation Checkpoints & Automated Rollback Protocols
- **Validation Checkpoint 1**: Explanation tailored appropriately to target audience technical level.
- **Validation Checkpoint 2**: Code commentary verified against actual implementation logic.
- **Automated Rollback Protocol**: Clarify ambiguous sections if peer review identifies inaccurate commentary.
