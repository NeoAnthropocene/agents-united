---
name: workflow-git
description: Workflow for managing git feature branches, atomic commit
  formatting, branch updates, PR preparation, and merge readiness. Use when
  executing git version control & branch strategy workflows, phase transitions,
  and verification gates.
metadata:
  author: Agents Universe
  version: 1.0.0
  source: https://github.com/NeoAnthropocene/agents-universe
  license: MIT
  icon: 🔄
---

# Workflow: Git Version Control & Branch Strategy

## Overview & Scope
The Git workflow establishes best practices for version control operations. It covers branch creation, atomic Conventional Commits, branch updates, merge conflict resolution, and pull request preparation.

## Execution Flowchart
```mermaid
graph TD
    Start([Start Workflow]) --> P1[Phase 1: Context & Reconnaissance]
    P1 --> InputCheck{"Prerequisites & Tools Valid?"}
    InputCheck -->|No| Abort1[Abort & Request Inputs]
    InputCheck -->|Yes| P2[Phase 2: Execution & Orchestration]
    P2 --> Gate1{"Verification Gate: Automated Checks Pass?"}
    Gate1 -->|Fail| Rollback[Stop and review the failed update]
    Rollback --> P2
    Gate1 -->|Pass| P3[Phase 3: Verification & Closure]
    P3 --> Gate2{"Final Acceptance Gate Passed?"}
    Gate2 -->|Fail| P3Fix[Remediate Documentation / Artifacts]
    P3Fix --> P3
    Gate2 -->|Pass| Done([Workflow Complete & Logged])
```

## Required Tool Inputs & Context
- Git CLI tool
- Conventional Commit naming convention guidelines
- Project base branch and remote

## Nothing goes out without a yes

Before a push, a public post, a mail send, a paid launch, or a change to live infrastructure or a shared database, name the exact action and its target and wait for the user's yes to that step. An accepted plan is not that yes, unless the user's own words name the action. A worker that cannot ask the user hands the step to its lead.

## Phase 1: Context & Reconnaissance
- Check that the folder is a git repository (`git rev-parse --is-inside-work-tree` prints `true`). If it is not, stop here: this workflow needs one. Run no `git init` unless the user asks for one; say that the folder has no repository and name the files you wrote.
- Inspect `git status` to verify current working directory state.
- Read the base branch from the project's instructions. If they do not name it, check the open pull request or the remote's default branch. If still unclear, ask the user. Fetch the base from that remote.
- Review pending uncommitted changes and organize them into logical, atomic change sets.

## Phase 2: Execution & Orchestration
- Stage changes incrementally (`git add -p`) and craft conventional commit messages (`feat:`, `fix:`, `docs:`).
- Bring the branch up to date the way the project does. Rewrite history only for commits that were never pushed and only when the user asks.
- Resolve any merge conflicts cleanly, running tests after each resolved conflict.

## Phase 3: Verification & Closure
- Verify git commit history hygiene (no fixup commits, clean messages).
- Push the feature branch to the named remote only after the user's yes to this step (`git push -u <remote> <feature-branch>`). Without a yes, give the user the staged changes and exact steps to push.
- Prepare PR description linking related issues, summarizing changes, and listing verification commands.

## Phase Transition Criteria & Deterministic Verification Gates
| Transition | Prerequisites | Verification Command / Gate | Success Criteria |
|---|---|---|---|
| Phase 1 -> Phase 2 | Tool inputs verified & environment ready | `npx agents-universe doctor` | Doctor health check succeeds with 0 errors |
| Phase 2 -> Phase 3 | Execution steps complete | `git status` | Working tree is clean with no unstaged changes or untracked files |
| Phase 3 -> Completion | Verification complete & artifacts signed off | `git merge-base --is-ancestor <remote>/<base> HEAD` and `git log --oneline <remote>/<base>..HEAD` | Branch is current with the project base and messages follow Conventional Commits |

## Validation Checkpoints & Recovery
- **Validation Checkpoint 1**: Branch is up to date with the project base and conflicts are resolved.
- **Validation Checkpoint 2**: PR description is ready. Report whether the branch was pushed or held.
- **Recovery**: If conflicts remain, stop and follow the project's recovery steps for the operation in progress. Preserve local changes.
