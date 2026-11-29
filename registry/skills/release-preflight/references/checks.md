# Release Preflight Checks Reference

Use this reference when inspecting a repository without a shell or when diagnosing a failing preflight check. All checks are strictly read-only; no network call, fetch, push, commit, or tag creation is ever performed.

## Check Matrix

| Check ID | Pass | Warn | Fail | Fix |
|---|---|---|---|---|
| `git-work-tree` | Inside a git work tree | — | Outside any git repository | Change into the repository root before running preflight |
| `working-tree` | No modified, staged, or untracked files | — | Any uncommitted or untracked path | Commit, stash, or discard local changes |
| `branch-named` | HEAD points to a named branch | — | Detached HEAD | Check out the target release branch |
| `branch-rule` | Matches `.agents-united/release.json` `branch`, or `main`/`master`/`release/*` | Non-standard branch for non-`production` env without configured `branch` | Mismatches configured `branch`, or non-`main`/`master`/`release/*` for `production` | Switch to the configured or allowed release branch |
| `upstream-sync` | 0 behind and 0 ahead of `@{u}` (as of last fetch) | Ahead of `@{u}`, or no upstream configured (as of last fetch) | Behind `@{u}` as of the last fetch | Let the user fetch/pull or fast-forward before releasing |
| `head-tag` | HEAD carries no tag | HEAD already carries one or more tags | — | Confirm whether re-releasing an already-tagged commit is intentional |
| `release-command` | Found in `.agents-united/release.json` or `package.json` | No command configured for `<env>` | — | Add `.agents-united/release.json` or confirm the manual release step |
| `release-config` | Valid JSON (omitted when absent) | — | `.agents-united/release.json` is invalid JSON | Fix JSON syntax in `.agents-united/release.json` |

## Manual Read-Only Git Checks (No Shell)

When running without shell execution, ask the user or use read-only repository inspection to collect the outputs of these commands in order:

```bash
git rev-parse --is-inside-work-tree
git status --porcelain
git branch --show-current
git rev-list --left-right --count @{u}...HEAD
git describe --tags --abbrev=0
git tag --points-at HEAD
```

- `git rev-list --left-right --count @{u}...HEAD` prints `<behind>\t<ahead>`. Because preflight never runs `git fetch`, this reflects remote state **as of the last fetch**.
- If `@{u}` is not configured, treat `upstream-sync` as `warn` (no upstream tracking branch).

## Project Release Configuration (`.agents-united/release.json`)

The preflight script looks up the environment's release command and optional branch constraint in `.agents-united/release.json` first:

```json
{
  "environments": {
    "staging": {
      "command": "npm run deploy:staging",
      "branch": "main"
    },
    "production": {
      "command": "npm run release:production",
      "branch": "main"
    }
  }
}
```

If `.agents-united/release.json` is absent or omits `environments.<env>.command`, `scripts/preflight.mjs` checks `package.json` `scripts` in this order:
1. `release:<env>` -> `npm run release:<env>`
2. `deploy:<env>` -> `npm run deploy:<env>`
3. `release` -> `npm run release`
