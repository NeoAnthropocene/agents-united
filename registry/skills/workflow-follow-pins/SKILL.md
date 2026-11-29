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
Follow the entries of `registry/tested-pins.json` using upstream evidence only: registry metadata, release pages, upstream CI results, changelogs, commit lists, advisories and Hugging Face listings. Tarballs or upstream files may be read as data, never executed. Hard boundaries: installs and runs nothing (`npm install`, `npx`, `pip`, `uv`/`uvx`, binaries or models), never commits, pushes, merges, opens or comments on a pull request, never tags or publishes, never changes `policy`, exemptions or unasked entries, and edits no Skill except exact `usedBy.match` texts of a bumped entry.

## Execution Triggers
Run on the weekly (`npm`, `pypi`) or monthly (all other kinds) review rhythm, or before a release when checking `registry/tested-pins.json`. Skip for adding a new pin (handled by the PR that adds the download instruction), installing or executing packages locally, or editing files outside `registry/tested-pins.json`, bumped `usedBy` texts and matching tests.

## Input/Output Requirements
Inputs: `ids` (optional list; default every `current` and `candidate` entry with `nextReview` on or before `today`), `all` (boolean, check all `current`/`candidate` entries), `today` (`YYYY-MM-DD`, default real date), `dryRun` (boolean, decide and report only, no edits), `size` (`small` default: <=4 agents; `medium`: <=16 agents). Unknown args are ignored. Any truthy `merge`, `push`, `openPr`, `commit`, `install`, `run` or `publish` flag refuses before any phase and returns `{ verdict: 'Refused', reason }` naming the flag and rule ("installs and runs nothing, never commits, merges or opens a pull request").
Outputs: `{ verdict, today, checked, decisions, prepared, filesChanged, unverified }` and Markdown `# Follow-pins report <today>` with one decision table row per entry, prepared edits, and next steps. Verdicts: `Nothing to bump`, `Bumps prepared`, `Bumps decided (dry run)`, `Held`, `Refused`.

## Step-by-Step Runbook
1. **Detect** — Read `registry/tested-pins.json`, select due `current`/`candidate` entries (or `ids`/`all`), read each upstream source for its kind, and record `{ id, kind, name, pinned, latest, latestPublishedAt, newer, securityFix, source }` (for `remote-service`: `latest: null`, `changelogRead`, `pricePageDate`).
2. **Evidence** — For entries with `newer: true`, gather upstream CI status at the release commit, changelog/commits since the pin, removed/renamed flags used by the Skill, regression issues opened since release, and changed `revision`/SHA-256 for model files (`regression`, `removedFlags`, `changedPaths`, `evidence`). `changedPaths` lists changed scripts, CDN links, hooks or lockfiles.
3. **Security** — For entries with `newer: true`, run every upstream check in [controls](references/controls.md) without executing code (`findings`, `checks`).
4. **Decide** — Apply rules deterministically per entry:
   - `newer: false` -> **keep** (`no newer release`).
   - Newer, `latestPublishedAt + policy.minAgeDays > today` and not `securityFix` -> **keep** (`wait until <date> (minimum age N days)`).
   - Any security finding -> **hold** with the findings as reason.
   - Missing Evidence or Security output -> **hold** (`evidence incomplete`).
   - `policy.humanReview` true or `changedPaths` non-empty -> **hold for review** listing changed paths (D3: never `ready`).
   - `removedFlags` non-empty -> **hold for review** listing removed flags.
   - Otherwise -> **bump**. Prepare `pin` value and `publishedAt` (date part of `latestPublishedAt`), `checked: { on: today, by: 'workflow-follow-pins (prepared, review pending)', method: 'upstream-evidence', evidence }`, `nextReview` (`today + 7d` weekly or `+ 30d` monthly), `status: 'current'`, and every `usedBy` replacement (`from` -> `to`).
5. **Prepare & Hand-off** — Unless `dryRun`, apply only the prepared edits to `registry/tested-pins.json` and each `usedBy` path, update matching version tests under `tests/`, and run `node scripts/tested-pins.mjs` to regenerate `registry/tested-pins.md`. Never commit. Hand off the dated report to the maintainer: review the diff, run `npx vitest run tests/tested-pins.test.ts`, and open the bump pull request to `dev` through the `agent-factory` Bundle (a person merges).

## Code & Config Exemplars
Read [the kinds reference](references/kinds.md) for upstream sources, age rules and `usedBy` replacement per kind, and [the security controls](references/controls.md) for the security checklist and D3 review rule. In the Claude native lane, `/workflow-follow-pins` runs `registry/hosts/claude/workflows/workflow-follow-pins.js` in place of this Skill.
Worked example: on `today` 2026-11-29, `mcp-image` (npm, pinned 0.18.0) has latest 0.19.0 published 2026-11-05 (24 days >= 14), clean evidence and no security findings -> **bump** 0.18.0 -> 0.19.0, `nextReview` 2026-12-06, four `usedBy` replacements prepared; `ai-figma-mcp` (1.0.8 = latest) -> **keep**; verdict `Bumps prepared` (or `Bumps decided (dry run)` with `dryRun`).

## Edge Cases & Error Recovery
- **Refused flag**: any truthy `merge`, `push`, `openPr`, `commit`, `install`, `run` or `publish` stops before Detect and returns `Refused`.
- **Incomplete evidence / no network**: if upstream reads or Evidence/Security outputs are missing or fail, mark the entry **hold** (`evidence incomplete`) and record the gap in `unverified`; never guess or pass.
- **Candidate entry**: included when due or named; bumped entries set `status: 'current'` only when evidence and `minAgeDays` gates pass.
- **Remote service**: `latest` is `null`; read changelog and price page dates and keep/update review date, never bump.
- Anti-patterns: running `npm install`/`npx`/`uvx` to test a release, reporting `ready` when `changedPaths` or `humanReview` applies, altering `policy` or unasked entries, committing or opening a pull request.

## Verification Checklist
- [ ] All four phases ran in order (Detect, Evidence, Security, Decide) with no refused action executed.
- [ ] Every security finding or missing Evidence/Security held; every `changedPaths`/`humanReview` bump marked `hold for review`.
- [ ] Nothing was installed, downloaded for execution, committed, pushed, merged or opened as a pull request.
- [ ] Unless `dryRun`, bumped entries, `usedBy` texts, affected `tests/` and regenerated `registry/tested-pins.md` match; dated report handed off to the maintainer.
