# Worked Examples: Release Preflight

## Example 1: Passing Staging Preflight

**Prompt:** `/release-preflight staging`

**Live context collected:**
- `git status --short --branch`: `## main...origin/main`
- `git log --oneline -10`: clean Conventional Commits history with latest commit `a1b2c3d feat: add webhook retry backoff`

**Preflight command run:**
`node ${CLAUDE_SKILL_DIR}/scripts/preflight.mjs --env staging` (exit code `0`)

```json
{
  "environment": "staging",
  "checks": [
    { "id": "git-work-tree", "status": "pass", "detail": "Inside a git work tree." },
    { "id": "has-commits", "status": "pass", "detail": "The repository has at least one commit." },
    { "id": "working-tree", "status": "pass", "detail": "Working tree is clean." },
    { "id": "branch-named", "status": "pass", "detail": "Current branch is main." },
    { "id": "branch-rule", "status": "pass", "detail": "Branch main matches configured release.json branch main for staging." },
    { "id": "upstream-sync", "status": "pass", "detail": "Branch is in sync with upstream; remote state is as of the last fetch." },
    { "id": "head-tag", "status": "pass", "detail": "HEAD carries no tag yet (latest reachable tag: v1.4.0)." },
    { "id": "release-command", "status": "pass", "detail": "Found release command \"npm run deploy:staging\" in .agents-universe/release.json." }
  ],
  "releaseCommand": "npm run deploy:staging",
  "verdict": "pass"
}
```

**Agent response and hand-off:**
Reports the `pass` verdict, displays the discovered release command `npm run deploy:staging`, and hands the deployment workflow to `workflow-deploy-staging` (keeping `git-guardrails`). Does not execute `npm run deploy:staging` until the user grants ordinary approval in the Host.

---

## Example 2: Failing Production Preflight

**Prompt:** `/release-preflight production`

**Confirmation gate:** User explicitly replies `yes` to confirm checking `production`.

**Preflight command run:**
`node ${CLAUDE_SKILL_DIR}/scripts/preflight.mjs --env production` (exit code `1`)

```json
{
  "environment": "production",
  "checks": [
    { "id": "git-work-tree", "status": "pass", "detail": "Inside a git work tree." },
    { "id": "has-commits", "status": "pass", "detail": "The repository has at least one commit." },
    { "id": "working-tree", "status": "fail", "detail": "Working tree is dirty (1 uncommitted or untracked path)." },
    { "id": "branch-named", "status": "pass", "detail": "Current branch is feat/checkout-retry." },
    { "id": "branch-rule", "status": "fail", "detail": "Branch feat/checkout-retry is not allowed for production; expected main, master, or release/*." },
    { "id": "upstream-sync", "status": "warn", "detail": "No upstream tracking branch configured; remote state is as of the last fetch." },
    { "id": "head-tag", "status": "pass", "detail": "HEAD carries no tag yet (latest reachable tag: v1.4.0)." },
    { "id": "release-command", "status": "pass", "detail": "Found release command \"npm run release:production\" in .agents-universe/release.json." }
  ],
  "releaseCommand": "npm run release:production",
  "verdict": "fail"
}
```

**Agent response:**
Stops immediately and runs nothing else (no release command, no `workflow-deploy-staging`, no git mutations). Reports both failures with concrete fixes:
1. `working-tree`: commit, stash, or discard the uncommitted change.
2. `branch-rule`: merge or switch to `main`, `master`, or a `release/*` branch (handing off to `finishing-a-development-branch` if the branch needs integration first).
