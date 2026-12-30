---
name: workflow-implement
description: End-to-end procedural workflow for code implementation,
  refactoring, and feature execution with TDD validation and regression checks.
  Use when executing implement feature or fix workflows, phase transitions, and
  verification gates.
metadata:
  author: Agents Universe
  version: 1.0.0
  source: https://github.com/NeoAnthropocene/agents-universe
  license: MIT
  icon: 🔄
---
<!-- managed-by: agents-universe | profile: cline | canonical: skills/workflow-implement/SKILL.md | do not edit -->

# Workflow: Implement Feature or Fix

## Overview & Scope
The Implement workflow guides developers and autonomous agents through a rigorous implementation process. It enforces Test-Driven Development (TDD) principles, incremental code modifications, and strict phase verification gates to ensure code quality and zero regressions.

## Execution Flowchart
```mermaid
graph TD
    Start([Start Workflow]) --> P1[Phase 1: Context & Reconnaissance]
    P1 --> InputCheck{"Prerequisites & Tools Valid?"}
    InputCheck -->|No| Abort1[Abort & Request Inputs]
    InputCheck -->|Yes| P2[Phase 2: Execution & Orchestration]
    P2 --> Gate1{"Verification Gate: Automated Checks Pass?"}
    Gate1 -->|Fail| Rollback[Execute Automated Rollback Protocol]
    Rollback --> P2
    Gate1 -->|Pass| P3[Phase 3: Verification & Closure]
    P3 --> Gate2{"Final Acceptance Gate Passed?"}
    Gate2 -->|Fail| P3Fix[Remediate Documentation / Artifacts]
    P3Fix --> P3
    Gate2 -->|Pass| Done([Workflow Complete & Logged])
```

## Required Tool Inputs & Context
- Target file paths & module interfaces
- Feature requirements or issue specification document
- Test suite execution command (`npm test`)
- Linter & static type-checker (`npm run typecheck`, `npm run lint`)

## Phase 1: Context & Reconnaissance
- Analyze the feature specification or issue report to understand functional goals and constraints.
- Inspect existing codebase state, git branch status, and relevant module dependencies.
- Identify target test files and code components that will be affected by the implementation.

## Phase 2: Execution & Orchestration
- Write red unit tests covering expected new functionality or bug reproduction.
- Implement minimum viable code changes required to transition tests from failing to passing (green state).
- Refactor implementation for readability, performance, and style consistency while maintaining passing tests.

## Phase 3: Verification & Closure
- Run the full project test suite to verify no regressions were introduced in existing functionality.
- Execute static type checking (`tsc --noEmit`) and linter checks to ensure compliance with codebase standards.
- Summarize implementation details, updated files, and test results for reviewer handoff.

## Phase Transition Criteria & Deterministic Verification Gates
| Transition | Prerequisites | Verification Command / Gate | Success Criteria |
|---|---|---|---|
| Phase 1 -> Phase 2 | Tool inputs verified & environment ready | `npx agents-universe doctor` | Doctor health check succeeds with 0 errors |
| Phase 2 -> Phase 3 | Execution steps complete | `npm run typecheck --if-present` | 0 type errors across all project files |
| Phase 3 -> Completion | Verification complete & artifacts signed off | `npm run test --if-present` | 100% of unit and integration tests passing cleanly |

## Validation Checkpoints & Automated Rollback Protocols
- **Validation Checkpoint 1**: Red-Green-Refactor test cycle verified before staging changes.
- **Validation Checkpoint 2**: Static type checking and linting pass without errors or warnings.
- **Automated Rollback Protocol**: Execute `git checkout -- .` or `git reset --hard HEAD` to revert incomplete or failing edits if verification fails. If the workspace is not a git repository (`git rev-parse --is-inside-work-tree` fails), restore the pre-change file contents from your own copies or re-apply the inverse edits instead — rollback must never depend on git being present.
