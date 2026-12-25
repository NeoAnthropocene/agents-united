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
Follow `registry/tested-pins.json` using only upstream evidence. Three repository scripts do the cheap reading; an agent reads only what they cannot settle. Read files as data. Never install or run packages, binaries or models. Never commit, push, merge, tag, publish, or open or comment on a pull request. Preserve `policy`, exemptions and unasked entries. Edit only exact `usedBy.match` texts for bumped entries.

## Execution Triggers
Run weekly (`npm`, `pypi`) or monthly (other kinds), or before a release. Skip for adding a pin, installing or running packages, or editing outside the pins list, bumped `usedBy` texts and matching tests.

## Input/Output Requirements
Inputs: `ids` (default every `current`/`candidate` entry with `nextReview` <= `today`), `all`, `today` (`YYYY-MM-DD`; else Detect supplies it), `dryRun` (decide and report only), `size` (`small` default <=4 agents, `medium` <=16). Any truthy `merge`, `push`, `openPr` (or `createPr`, `pr`), `tag`, `commit`, `install`, `run` or `publish`, or malformed `args` or `ids`, refuses before any phase: `{ verdict: 'Refused', reason }`. A requested id without a record is a `hold` (`no upstream record`).
Outputs: `{ verdict, today, checked, decisions, prepared, filesChanged, unverified }` and a Markdown `# Follow-pins report <today>`, a row per entry. Verdicts: `Nothing to bump`, `Bumps prepared`, `Bumps decided (dry run)` or `(prepare incomplete)`, `Held`, `Refused`.

## Step-by-Step Runbook
### Phase 1: Detect
`scripts/detect-pins.mjs --due` lists what is due. `--out <folder>` reads the sources and gives each row a `need`; `scripts/compare-packages.mjs --out <folder>` compares archives as data. A failed read is a problem, never "nothing newer". No `need`: no agent. `remote-service` rows need a reader.

### Phase 2: Evidence
For entries still open, check CI at the release commit, changelog, removed flags, regression issues and changed files (`regression`, `removedFlags`, `changedPaths`, `evidence`).

### Phase 3: Security
For the same entries, run every upstream check in [controls](references/controls.md) without executing code (`findings`, `checks`).

### Phase 4: Decide
Decide in code after checking agent values (version pattern, order, dates) and stripping and capping text per [controls](references/controls.md).
- `remote-service`: **keep**; newer -> **hold for review**; unknown kind -> **hold**.
- Not newer -> **keep** or **hold**; prerelease over a stable pin or unorderable pair -> **hold for review**.
- No usable `policy` -> **hold** (`policy missing`). Id embeds the pinned version (`react-19-0-0`, `playwright-1-62`) or a shared `name` -> **hold for review** (`pinned line; a new line is a new entry`).
- Below max(floor, `minAgeDays`) -> **keep** until due, or **hold for review** with `securityFix`. Floors: 14 days (npm, PyPI), 7 (`leejet/stable-diffusion.cpp`).
- With `track: "latest"` and a recorded decision, pin the newest release each review. Skip only age. Accept only after the check its ADR names (`comfy-mcp`: ADR 0090; `hyperframes-npm`: ADR 0099; `remotion-npm`: ADR 0101).
- `need` is `owner`, `withdrawn` or `security` -> never a silent keep; a changed owner is always **hold for review**.
- `github-release` not published after `pinnedPublishedAt`, or a publish date after `today` -> **hold**.
- `github-release` without a 40-hex `latestCommit` -> **hold** (`commit missing`); `hf-file` -> **hold for review**.
- A `usedBy` text without the pinned value exactly once as a whole token -> **hold for review** (`match ambiguous`).
- Security finding, missing or empty Evidence or `checks`, or conflicting duplicate results -> **hold**.
- `humanReview`, `changedPaths`, any `git-commit`, `removedFlags` or `regression` -> **hold for review** (never `ready`).
- Otherwise **bump**: `pin`, `publishedAt`, `checked` (`by: 'workflow-follow-pins (prepared, review pending)'`), `nextReview` (+7d weekly, +30d monthly), the entry's own `status` (a `candidate` stays one) and each `usedBy` replacement.

### Phase 5: Prepare & Hand-off
Unless `dryRun`, write only with `scripts/record-review.mjs --out <folder> --decisions <file>` (each `from` text exactly once per file), update matching tests, run `node scripts/tested-pins.mjs`. It gives a read row its next date and a held row `putOff` (since, times, reason). Unread rows, and rows with a fault but no decision, keep their date. Never commit. Hand over: review the diff, run `npx vitest run tests/tested-pins.test.ts`, open the pull request to `dev`.

## Code & Config Exemplars
See [kinds](references/kinds.md) for sources and replacements, [controls](references/controls.md) for checks and review rules. In the Claude native lane `/workflow-follow-pins` runs the native workflow instead.
See [the worked example](examples/worked-example.md) for a dry run with mocked responses.

## Edge Cases & Error Recovery
- **Failed read**: **hold**, gap in `unverified`; never guess. **Unknown date**: every entry holds. **Prepare agent**: its command limit is a prompt rule, not a sandbox; review the diff.
- Anti-patterns: `npx`/`uvx` to test a release, `ready` for held entries.

## Verification Checklist
- [ ] Detect, Evidence, Security, Decide ran in order.
- [ ] Every finding, missing result, `changedPaths`, `humanReview`, removed flag or regression held.
- [ ] Nothing installed, run, committed, merged or opened as a pull request.
- [ ] Unless `dryRun`, entries, `usedBy` texts, tests and `registry/tested-pins.md` match.
