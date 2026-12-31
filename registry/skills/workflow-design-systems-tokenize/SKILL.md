---
name: workflow-design-systems-tokenize
description: Workflow for defining, transforming, and distributing design tokens
  across CSS, Tailwind, TypeScript, and JSON platforms. Use when executing
  design token extraction & transformation workflows, phase transitions, and
  verification gates.
metadata:
  author: Agents Universe
  version: 1.0.0
  source: https://github.com/NeoAnthropocene/agents-universe
  license: MIT
  icon: 🔄
---

# Workflow: Design Token Extraction & Transformation

## Overview & Scope
This workflow automates design token pipeline management. It ingests source tokens, transforms them across platform formats (CSS custom properties, Tailwind, TS types, iOS/Android formats), and validates output files.

## Execution Flowchart
```mermaid
graph TD
    Start([Start Workflow]) --> P1[Phase 1: Context & Reconnaissance]
    P1 --> InputCheck{"Prerequisites & Tools Valid?"}
    InputCheck -->|No| Abort1[Abort & Request Inputs]
    InputCheck -->|Yes| P2[Phase 2: Execution & Orchestration]
    P2 --> Gate1{"Verification Gate: Automated Checks Pass?"}
    Gate1 -->|Fail| Rollback[Restore the previous local package]
    Rollback --> P2
    Gate1 -->|Pass| P3[Phase 3: Verification & Closure]
    P3 --> Gate2{"Final Acceptance Gate Passed?"}
    Gate2 -->|Fail| P3Fix[Remediate Documentation / Artifacts]
    P3Fix --> P3
    Gate2 -->|Pass| Done([Workflow Complete & Logged])
```

## Required Tool Inputs & Context
- Source design token JSON / Figma Tokens file
- Token transformation tool (`Style Dictionary`)
- Target platform format configurations

## Nothing goes out without a yes

Before a push, a public post, a mail send, a paid launch, or a change to live infrastructure or a shared database, name the exact action and its target and wait for the user's yes to that step. An accepted plan is not that yes, unless the user's own words name the action. A worker that cannot ask the user hands the step to its lead.

## Phase 1: Context & Reconnaissance
- Inspect raw token source files for valid DTCG (Design Tokens Community Group) schema compliance.
- Check token naming conventions (category-type-item-variant-state).
- Verify output build configuration rules.

## Phase 2: Execution & Orchestration
- Execute transformation build scripts using Style Dictionary.
- Generate platform-specific outputs: CSS custom properties (`tokens.css`), JS/TS constants (`tokens.ts`), Tailwind config extension.
- Validate that generated token values contain no unresolved references or `undefined` properties.

## Phase 3: Verification & Closure
- Run token integration tests against sample UI components.
- Publish the named design token package and version to the named registry only after the user's yes to this step. Without a yes, give the user the staged package and exact steps to publish.
- Document token release notes detailing added, changed, or deprecated tokens.

## Phase Transition Criteria & Deterministic Verification Gates
| Transition | Prerequisites | Verification Command / Gate | Success Criteria |
|---|---|---|---|
| Phase 1 -> Phase 2 | Tool inputs verified & environment ready | `npx agents-universe doctor` | Doctor health check succeeds with 0 errors |
| Phase 2 -> Phase 3 | Execution steps complete | `npm run build --if-present` | Style Dictionary compilation builds with exit code 0 |
| Phase 3 -> Completion | Verification complete & artifacts signed off | `npm run test --if-present` | Token validation suite confirms zero undefined token values |

## Validation Checkpoints & Recovery
- **Validation Checkpoint 1**: Style Dictionary transformation executes without warnings or errors.
- **Validation Checkpoint 2**: Generated CSS/TS token files pass syntax validation.
- **Recovery**: If the transform fails, restore the previous package locally. Leave the published version alone.
