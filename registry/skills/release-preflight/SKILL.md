---
name: release-preflight
description: "Use when the user asks to run a release preflight before shipping to an environment; checks working tree state, branch rules, upstream sync as of the last fetch, HEAD tags and the project's release command without mutating the repo. Trigger phrases: release preflight, /release-preflight staging, preflight before production, check before we release. Skip it for deploying itself, for CI configuration, and when nobody asked for a release check."
invocation: user-only
arguments: [environment]
argumentHint: "<environment: staging, production or another name the project uses>"
tools:
  allow:
    - script: scripts/preflight.mjs
liveContext:
  - git status --short --branch
  - git log --oneline -10
metadata:
  author: agents-universe
  version: 1.0.0
  license: MIT
---

# Release Preflight

A read-only release gate that checks repo readiness and hands off execution to the user and deployment Skills.

## Overview & Purpose

Inspect working tree cleanliness, branch rules, upstream sync as of the last fetch, existing HEAD tags, and the project's configured release command for `$environment`. This Skill never pushes, tags, fetches, or deploys by itself, and pre-approves only its own read-only check script.

## Execution Triggers

Load only when the user explicitly invokes `/release-preflight` or asks for a release preflight check. Skip it for deploying itself, for CI configuration, and when nobody asked for a release check.

## Input/Output Requirements

Gather `$environment` (`staging`, `production`, or another project environment name), injected git context, and optional `.agents-universe/release.json` (or, made before the rename, `.agents-united/release.json`) or `package.json` scripts. Output the JSON preflight report as evidence, each check's status, the discovered `releaseCommand` (if any), and either remediation fixes on `fail` or the hand-off target on `pass`.

## Step-by-Step Runbook

1. **Validate the environment input.** If no environment argument was given, ask the user which environment to check and stop until answered. Only the exact environment name `production` gets the production branch rule and the explicit-`yes` gate (require the user's explicit `yes` before any later step); other names such as `prod` follow the general rule unless `.agents-universe/release.json` names a branch. If the argument contains spaces or shell metacharacters, do not run the script; ask for a plain name (letters, digits, `.`, `_`, `-`).
2. **Read live context.** Inspect the injected `git status --short --branch` and `git log --oneline -10` output. On Hosts without injection, follow the Host note to collect them first.
3. **Run the read-only preflight check.** Execute `node ${CLAUDE_SKILL_DIR}/scripts/preflight.mjs --env <environment>`. Without a shell, perform the read-only checks manually using [references/checks.md](references/checks.md).
4. **Stop on `fail`.** If `verdict` is `"fail"`, report every failing check with its fix and stop; run nothing else.
5. **Hand off on `pass`.** Show the JSON evidence and the found `releaseCommand`, then hand off the release to the right existing Skill while keeping `git-guardrails`: `workflow-deploy-staging` for web or container staging (paired with `vercel-deploy-best-practices` or `docker-deployment` when applicable), `workflow-app-store-release` for store builds, or `finishing-a-development-branch` when the branch is not yet merged. Run any release command only after the user approves it in the Host's ordinary way.

## Code & Config Exemplars

Command run for `staging`:

```bash
node ${CLAUDE_SKILL_DIR}/scripts/preflight.mjs --env staging
```

Read [examples/worked-example.md](examples/worked-example.md) for a full worked example of both a passing `staging` run and a failing `production` run, and [references/checks.md](references/checks.md) for `.agents-universe/release.json` configuration.

Anti-patterns, with reasons:
- Running a release command after a `fail` verdict bypasses the gate.
- Fetching, pushing, or tagging inside preflight mutates remote state without consent.
- Pre-approving project release scripts grants write permissions beyond this read-only gate.

## Edge Cases & Error Recovery

- **No release command found (`releaseCommand: null`):** report the `warn` check, ask the user for the project's release command or `.agents-universe/release.json`, and hand off without guessing.
- **No upstream configured:** `upstream-sync` returns `warn` ("as of the last fetch"); verify with the user before shipping.
- **Invalid `.agents-universe/release.json`:** fix the JSON syntax error before re-running preflight.
- **Outside a git repository:** the injected git commands fail, and on Claude Code a failing injected command aborts the Skill before it starts (ADR 0087); change into the repository and invoke it again.

## Verification Checklist

- [ ] Target `$environment` was supplied (and `production` received explicit user `yes`).
- [ ] `scripts/preflight.mjs` ran read-only and its JSON evidence is reported.
- [ ] On `fail`, execution stopped with fixes and no release command ran.
- [ ] On `pass`, `releaseCommand` was shown, handed off to the matching Skill, and never executed without ordinary Host approval.
