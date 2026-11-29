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
Follow the entries of `registry/tested-pins.json` using upstream evidence only (registry metadata, release pages, upstream CI, changelogs, commit lists, advisories, Hugging Face listings); files are data, never executed. Boundaries: installs and runs nothing (`npm install`, `npx`, `pip`, `uv`/`uvx`, binaries or models), never commits, pushes, merges, tags, publishes, or opens or comments on a pull request (the maintainer does, via the `agent-factory` Bundle), never changes `policy`, exemptions or unasked entries, and edits only exact `usedBy.match` texts of a bumped entry.

## Execution Triggers
Run weekly (`npm`, `pypi`) or monthly (other kinds), or before a release. Skip for adding a pin, installing or executing packages, or editing outside the pins list, bumped `usedBy` texts and matching tests.

## Input/Output Requirements
Inputs: `ids` (default every `current`/`candidate` entry with `nextReview` <= `today`), `all`, `today` (`YYYY-MM-DD`; else Detect supplies it), `dryRun` (decide and report only), `size` (`small` default <=4 agents, `medium` <=16). Any truthy `merge`, `push`, `openPr` (also `openPR`, `createPr`, `createPR`, `pr`), `tag`, `commit`, `install`, `run` or `publish`, or `args` that is not a plain object, refuses before any phase: `{ verdict: 'Refused', reason }`. With `ids`, other records are ignored; a requested id without a record is a `hold` (`no upstream record`) and `unverified`.
Outputs: `{ verdict, today, checked, decisions, prepared, filesChanged, unverified }` and a Markdown `# Follow-pins report <today>`, a row per entry. Verdicts: `Nothing to bump`, `Bumps prepared`, `Bumps decided (dry run)` or `(prepare incomplete)`, `Held`, `Refused`.

## Step-by-Step Runbook
1. **Detect** - read the pins list, select due entries, read each upstream source, record `{ id, kind, name, status, pinned, latest, latestPublishedAt, newer, securityFix, source }` (`remote-service`: `latest: null`, `readOn`).
2. **Evidence** - for entries still open: upstream CI at the release commit, changelog/commits since the pin, removed or renamed flags, regression issues, changed `revision`/SHA-256 (`regression`, `removedFlags`, `changedPaths`, `evidence`).
3. **Security** - for the same entries: run every upstream check in [controls](references/controls.md) without executing code (`findings`, `checks`).
4. **Decide** - in code; agent values are checked first (version pattern per kind, `newer` recomputed, text stripped of control characters and capped, see [controls](references/controls.md)).
   - `remote-service`: **keep** (`read on <readOn or today>`); newer -> **hold for review**; unknown kind -> **hold**.
   - Not newer -> **keep** (`no newer release`) or **hold** (`not newer`); prerelease over a stable pin or unorderable pair -> **hold for review**.
   - No usable `policy` -> **hold** (`policy missing`). Id embeds the pinned version (`react-19-0-0`, `playwright-1-62`) or a shared `name` -> **hold for review** (`pinned line; a new line is a new entry`).
   - Age < max(floor, `minAgeDays`), no `securityFix` -> **keep** (`wait until <date> (minimum age N days)`). Floors: npm, pypi 14; `leejet/stable-diffusion.cpp` 7.
   - `github-release` without a 40-hex `latestCommit` -> **hold** (`commit missing`); `hf-file` -> **hold for review**.
   - A `usedBy` text without the pinned value exactly once as a whole token -> **hold for review** (`match ambiguous`).
   - Security finding, or missing or empty Evidence or `checks` -> **hold** (`evidence incomplete`).
   - `humanReview`, `changedPaths`, any `git-commit`, `removedFlags` or `regression` -> **hold for review** (never `ready`).
   - Otherwise **bump**: `pin`, `publishedAt`, `checked` (`by: 'workflow-follow-pins (prepared, review pending)'`), `nextReview` (+7d weekly, +30d monthly), the entry's own `status` (a `candidate` stays one: `bump (stays candidate)`) and each `usedBy` replacement.
5. **Prepare & Hand-off** - unless `dryRun`, apply only the prepared edits (each `from` text exactly once per file; any other count changes nothing), update matching tests, run `node scripts/tested-pins.mjs`. Never commit. Hand over the report: review the diff, run `npx vitest run tests/tested-pins.test.ts`, open the bump pull request to `dev` through the `agent-factory` Bundle (a person merges).

## Code & Config Exemplars
See [kinds](references/kinds.md) for sources and replacements, [controls](references/controls.md) for checks and review rules. In the Claude native lane `/workflow-follow-pins` runs `registry/hosts/claude/workflows/workflow-follow-pins.js` instead of this Skill.
Example, `today` 2026-11-29: `mcp-image` 0.18.0 -> 0.19.0 (24 days old, clean) -> **bump**, `nextReview` 2026-12-06; `ai-figma-mcp` at latest -> **keep**.

## Edge Cases & Error Recovery
- **Failed read**: **hold** (`evidence incomplete`), gap in `unverified`; never guess.
- **Unknown date**: Evidence and Security are skipped, every entry holds. **Prepare agent**: its command limit is a prompt rule, not a sandbox; review the diff.
- Anti-patterns: `npx`/`uvx` to test a release, `ready` for held entries, altering `policy`.

## Verification Checklist
- [ ] Detect, Evidence, Security, Decide ran in order.
- [ ] Every finding, missing or empty result, `changedPaths`, `humanReview`, removed flag or regression held.
- [ ] Nothing installed, run, committed, merged or opened as a pull request.
- [ ] Unless `dryRun`, entries, `usedBy` texts, tests and `registry/tested-pins.md` match.
