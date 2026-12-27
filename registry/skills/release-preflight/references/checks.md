# Release Preflight Checks Reference

Use this reference when inspecting a repository without a shell or when diagnosing a failing preflight check. All checks are strictly read-only; no network call, fetch, push, commit, or tag creation is ever performed.

## Check Matrix

| Check ID | Pass | Warn | Fail | Fix |
|---|---|---|---|---|
| `git-work-tree` | Inside a git work tree | — | Outside any git repository | Change into the repository root before running preflight |
| `has-commits` | The repository has at least one commit | — | No commits yet (`the repository has no commits yet`); `upstream-sync` and `head-tag` are skipped | Make the first commit before releasing |
| `working-tree` | No modified, staged, or untracked files, ignoring the untracked fetch folder `.agents-universe/external-skills/` | — | Any other uncommitted or untracked path | Commit, stash, or discard local changes |
| `branch-named` | HEAD points to a named branch | — | Detached HEAD | Check out the target release branch |
| `branch-rule` | Matches `.agents-universe/release.json` `branch`, or `main`/`master`/`release/*` | Non-standard branch for any env other than the exact name `production` without configured `branch` | Mismatches configured `branch`, or non-`main`/`master`/`release/*` for the exact env name `production` | Switch to the configured or allowed release branch |
| `upstream-sync` | 0 behind and 0 ahead of `@{u}` (as of last fetch) | Ahead of `@{u}`, or no upstream configured (as of last fetch) | Behind `@{u}` as of the last fetch | Let the user fetch/pull or fast-forward before releasing |
| `head-tag` | HEAD carries no tag | HEAD already carries one or more tags | — | Confirm whether re-releasing an already-tagged commit is intentional |
| `release-command` | Found in `.agents-universe/release.json` or an environment-specific `package.json` script (`release:<env>`, `deploy:<env>`) | No command configured for `<env>`, or only the bare `release` script exists (reported as `releaseCommand` but generic, not specific to `<env>`) | — | Add `.agents-universe/release.json` or confirm the manual release step |
| `release-config` | Valid JSON (omitted when absent) | — | `.agents-universe/release.json` is invalid JSON | Fix JSON syntax in `.agents-universe/release.json` |
| `internal-error` | Never emitted on success | — | An unexpected error in the script itself; the JSON report still prints with verdict `fail` and exit code 1 | Report the detail, then run the manual checks below |

`--env` must match `^[A-Za-z0-9][A-Za-z0-9._-]*$`; anything else (spaces, shell metacharacters, a leading `-`) is a usage error (exit 2, message on stderr). `.agents-universe/release.json` and `package.json` are read from the repository root (`git rev-parse --show-toplevel`), not the current directory.

## Manual Read-Only Git Checks (No Shell)

When running without shell execution, ask the user or use read-only repository inspection to collect the outputs of these commands in order:

```bash
git rev-parse --is-inside-work-tree
git status --porcelain -- . ":(exclude).agents-universe/external-skills"
git rev-parse --verify HEAD
git branch --show-current
git rev-list --left-right --count @{u}...HEAD
git describe --tags --abbrev=0
git tag --points-at HEAD
```

- `git rev-list --left-right --count @{u}...HEAD` prints `<behind>\t<ahead>`. Because preflight never runs `git fetch`, this reflects remote state **as of the last fetch**.
- If `@{u}` is not configured, treat `upstream-sync` as `warn` (no upstream tracking branch).

## Project Release Configuration (`.agents-universe/release.json`)

The preflight script looks up the environment's release command and optional branch constraint in `.agents-universe/release.json` first:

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

A file made before the rename, `.agents-united/release.json`, is read while the new one is absent, and the fetch folder there is ignored like the new one.

If `.agents-universe/release.json` is absent or omits `environments.<env>.command`, `scripts/preflight.mjs` checks `package.json` `scripts` in this order:
1. `release:<env>` -> `npm run release:<env>`
2. `deploy:<env>` -> `npm run deploy:<env>`
3. `release` -> `npm run release` (generic: reported as `releaseCommand`, but the `release-command` check is `warn`)
