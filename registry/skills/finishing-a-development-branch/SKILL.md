---
name: finishing-a-development-branch
description: Production-grade Branch Finalization playbook for clean git
  history, branch updates, and automated release validation.
metadata:
  author: agents-universe
  version: 2.0.0
  icon: 🏁
disable-slash-command: true
---

# Development Branch Finalization, Cleanup & PR Readiness

## Overview & Purpose
The Development Branch Finalization, Cleanup & PR Readiness skill provides a deterministic, battle-tested framework for executing finishing-a-development-branch processes across the Agents Universe multi-agent ecosystem.

Following this skill ensures high quality, zero-regression execution, rigorous testing gates, and seamless cross-functional team alignment.

## Execution Triggers & Prerequisites
### Execution Triggers
- Direct request or workflow step invoking finishing-a-development-branch.
- Auditing, implementing, or standardizing finishing-a-development-branch procedures.
- Addressing technical debt, architectural reviews, or production readiness gates.
- Preparing pull requests or automated release validations.

### Prerequisites
- Active project repository workspace with version control configured.
- Operational testing, typechecking, and build toolchains.
- Domain requirements, architectural constraints, or user stories defined.
- Clean git working tree before beginning execution.

## Input & Output Requirements
### Inputs
| Parameter | Type | Required | Description |
|---|---|---|---|
| `target_scope` | String | Yes | Target module, service, component, or file path |
| `config` | Object | Optional | Specific domain configurations, thresholds, and options |
| `output_dir` | Directory Path | Optional | Destination directory for generated artifacts and reports |
| `strict_mode` | Boolean | Optional | Enforce strict zero-warning validation and high test coverage |

### Outputs
| Artifact | Path / Format | Description |
|---|---|---|
| Specification Document | `docs/finishing-a-development-branch/spec.md` | Full technical specification and architectural plan |
| Implementation Files | `src/finishing-a-development-branch/*` | Production-ready source code, tests, and configurations |
| Execution Report | `reports/finishing-a-development-branch/summary.json` | Verification metrics, test results, and audit summary |

## Nothing goes out without a yes

Before a push, a public post, a mail send, a paid launch, or a change to live infrastructure or a shared database, name the exact action and its target and wait for the user's yes to that step. An accepted plan is not that yes, unless the user's own words name the action. A worker that cannot ask the user hands the step to its lead.

## Step-by-Step Execution Runbook

### Phase 1: Working Tree Audit & Temporary File Cleanup
1. Check git working directory status: git status --short.
2. Remove temporary debug files, scratch scripts, and editor artifacts.
3. Search for stray console.log, debugger, and unresolved TODO statements.
4. Verify no sensitive secrets, API keys, or .env files are tracked in git.
5. Ensure all modified files are properly staged.

### Phase 2: Update from the Project Base
1. Read the base branch from the project's instructions. If they do not name it, check the open pull request or the remote's default branch. If still unclear, ask the user.
2. Fetch the base from that remote. Bring the branch up to date the way the project does. Rewrite history only for commits that were never pushed and only when the user asks.
3. Resolve any merge conflicts cleanly, validating code logic after each resolved chunk.
4. If conflicts remain, stop and use the project's recovery steps for the operation in progress. Preserve local changes.
5. Check that the branch is up to date and commit messages follow Conventional Commits.

### Phase 3: Verification & Quality Gate Execution
1. Run complete TypeScript typecheck: npm run typecheck.
2. Execute full test suite: npm test.
3. Execute production build: npm run build.
4. Execute workspace doctor check: npx agents-universe doctor.
5. Confirm 100% test pass rate with zero lint or build errors.

### Phase 4: Pull Request Description & Documentation Assembly
1. Generate structured PR description covering Summary, Motivation, Changes, and Testing.
2. Attach visual evidence (before/after screenshots or terminal recordings) for UI/CLI changes.
3. Link related issue tickets and architecture decision records.
4. Update project README and documentation files if features or flags were modified.
5. Verify CI workflow requirements and reviewer assignments.

### Phase 5: Push & PR Submission
1. Push to the named remote branch only after the user's yes to this step (`git push -u <remote> <branch>`). If rejected, stop and check what changed upstream.
2. Open the pull request against the named base only after the user's yes to this step.
3. Check CI on the submitted branch.
4. Send a review request to each named reviewer only after the user's yes to this step.
5. Without a yes, give the user the staged changes, PR draft and exact steps for each pending action. Leave the merge to the user.

## Code & Configuration Exemplars

### Exemplar 1: Development Branch Finalization, Cleanup & PR Readiness Configuration & Specification
```sh
# Use the remote and base identified in Phase 2.
git fetch "$remote" "$base"
git merge-base --is-ancestor FETCH_HEAD HEAD
git log --oneline FETCH_HEAD..HEAD
# Ensure all commits follow Conventional Commits standard:
# feat(scope): add feature description
# fix(scope): resolve issue description
```

### Exemplar 2: Development Branch Finalization, Cleanup & PR Readiness TypeScript Type Contract
```typescript
export interface BranchChecklist {
  branchName: string;
  baseBranch: string;
  isUpToDate: boolean;
  cleanWorkingTree: boolean;
  testsPassing: boolean;
  typecheckPassing: boolean;
  buildPassing: boolean;
  conventionalCommits: boolean;
}
```

## Edge Cases & Error Recovery Procedures

### Scenario A: Validation Failure in Development Branch Finalization, Cleanup & PR Readiness
1. **Diagnosis**: Static analysis, typechecking, or unit tests fail validation rules during execution.
2. **Recovery Protocol**:
   - Step 1: Inspect detailed error log output in test/build terminal.
   - Step 2: Formulate targeted hypothesis and isolate failing line or assertion.
   - Step 3: Implement surgical code fix and re-run verification suite.

### Scenario B: Missing or Incompatible Dependency
1. **Diagnosis**: Required toolchain binary or library dependency is missing from the environment.
2. **Recovery Protocol**:
   - Step 1: Verify `package.json` engine requirements and local environment versions.
   - Step 2: Install required peer dependencies cleanly with lockfile sync.
   - Step 3: Resume runbook from Phase 1.

## Verification & Validation Checklist
- [ ] Frontmatter conforms strictly to `author: "agents-universe"` and `version: "2.0.0"`.
- [ ] All 7 mandatory sections present with explicit headers.
- [ ] Step-by-Step Execution Runbook body contains >= 50 lines.
- [ ] Code exemplars provided with valid syntax fencing.
- [ ] Zero dummy placeholder strings or unpopulated template markers present.
- [ ] Project build, test suite, and doctor check pass 100% cleanly.
- [ ] Branch is current with the project base. Report each remote step as completed or held.
