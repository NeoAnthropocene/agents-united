---
name: workflow-follow-pins
description: "Use when the maintainer asks to follow, check or bump the tested pins in registry/tested-pins.json, on the weekly or monthly rhythm or before a release; trigger phrases: follow pins, follow-pins, check tested pins, bump tested pins. Skip for installing or running anything, adding a new pin, and anything outside registry/tested-pins.json."
metadata:
  author: agents-united
  version: "1.0.0"
  license: MIT
---

# Workflow: Follow Pins

## Overview & Purpose
Follow the entries of `registry/tested-pins.json` using upstream evidence only: registry metadata, release pages, upstream CI results, changelogs, commit lists, advisories and Hugging Face listings. Tarballs or upstream files may be read as data, never executed. Hard boundaries: installs and runs nothing (`npm install`, `npx`, `pip`, `uv`/`uvx`, binaries or models), never commits, pushes, merges, opens or comments on a pull request (the maintainer opens it through the `agent-factory` Bundle), never tags or publishes, never changes `policy`, exemptions or unasked entries, and edits no Skill except exact `usedBy.match` texts of a bumped entry.

## Execution Triggers
Run on the weekly (`npm`, `pypi`) or monthly (all other kinds) rhythm, or before a release. Skip for adding a new pin, installing or executing packages, or editing files outside `registry/tested-pins.json`, bumped `usedBy` texts and matching tests.

## Input/Output Requirements
Inputs: `ids` (default every `current`/`candidate` entry with `nextReview` <= `today`), `all`, `today` (`YYYY-MM-DD`; without it the Detect agent supplies the date), `dryRun` (decide and report, no edits), `size` (`small` default <=4 agents, `medium` <=16). Any truthy `merge`, `push`, `openPr`, `commit`, `install`, `run` or `publish` refuses before any phase: `{ verdict: 'Refused', reason }` naming the flag and the rule.
Outputs: `{ verdict, today, checked, decisions, prepared, filesChanged, unverified }` and a Markdown `# Follow-pins report <today>` with one table row per entry. Verdicts: `Nothing to bump`, `Bumps prepared`, `Bumps decided (dry run)`, `Bumps decided (prepare incomplete)` (the prepare agent failed), `Held`, `Refused`.

## Step-by-Step Runbook
1. **Detect** - read `registry/tested-pins.json`, select due entries, read each upstream source for its kind and record `{ id, kind, name, pinned, latest, latestPublishedAt, newer, securityFix, source }` (`remote-service`: `latest: null`).
2. **Evidence** - for `newer: true`: upstream CI at the release commit, changelog/commits since the pin, removed or renamed flags the Skill uses, regression issues since release, changed `revision`/SHA-256 for model files (`regression`, `removedFlags`, `changedPaths`, `evidence`).
3. **Security** - for `newer: true`: run every upstream check in [controls](references/controls.md) without executing code (`findings`, `checks`).
4. **Decide** - per entry, deterministically:
   - `newer: false` -> **keep** (`no newer release`).
   - Newer, `latestPublishedAt + policy.minAgeDays > today`, no `securityFix` -> **keep** (`wait until <date> (minimum age N days)`).
   - Any security finding -> **hold** with the findings.
   - Missing Evidence or Security output -> **hold** (`evidence incomplete`).
   - `policy.humanReview` or non-empty `changedPaths` -> **hold for review** (never `ready`).
   - Non-empty `removedFlags` -> **hold for review**; non-empty `regression` -> **hold for review**.
   - Otherwise **bump**: prepare `pin` and `publishedAt`, `checked` (`by: 'workflow-follow-pins (prepared, review pending)'`, `method: 'upstream-evidence'`), `nextReview` (`today` +7d weekly, +30d monthly), `status: 'current'` and each `usedBy` replacement.
5. **Prepare & Hand-off** - unless `dryRun`, apply only the prepared edits, update matching tests under `tests/`, run `node scripts/tested-pins.mjs`. Never commit. Hand the dated report to the maintainer: review the diff, run `npx vitest run tests/tested-pins.test.ts`, open the bump pull request to `dev` through the `agent-factory` Bundle (a person merges).

## Code & Config Exemplars
See [kinds](references/kinds.md) for sources, age rules and `usedBy` replacement, and [controls](references/controls.md) for the checklist and review rule. In the Claude native lane, `/workflow-follow-pins` runs `registry/hosts/claude/workflows/workflow-follow-pins.js` in place of this Skill.
Example, `today` 2026-11-29: `mcp-image` 0.18.0 -> 0.19.0 (published 2026-11-05, 24 days >= 14, clean) -> **bump**, `nextReview` 2026-12-06; `ai-figma-mcp` at latest -> **keep**; verdict `Bumps prepared`.

## Edge Cases & Error Recovery
- **Refused flag**: stops before Detect, returns `Refused`.
- **No network or failed read**: **hold** (`evidence incomplete`), record the gap in `unverified`; never guess or pass.
- **Candidate**: bumped to `current` only when the evidence and age gates pass. **Remote service**: only the review date moves, never a bump.
- Anti-patterns: running `npm install`/`npx`/`uvx` to test a release, reporting `ready` for `changedPaths` or `humanReview`, altering `policy` or unasked entries, committing or opening a pull request.

## Verification Checklist
- [ ] Detect, Evidence, Security, Decide ran in order; no refused action executed.
- [ ] Every finding, missing result, `changedPaths`, `humanReview`, removed flag or regression held.
- [ ] Nothing installed, run, committed, pushed, merged or opened as a pull request.
- [ ] Unless `dryRun`, entries, `usedBy` texts, tests and `registry/tested-pins.md` match; report handed off.
