# Source and provenance

| Field | Value |
| --- | --- |
| Repository | `vercel-labs/ui` |
| Tag | `@ui-sdk/web@0.1.0-beta.26` (our six packages are released together; upstream now also releases `@ui-sdk/angular`, which we do not pin) |
| Full commit | `c6507be6c850ecf69147101ec01d8b8aeff181c6` (committed 2026-12-18T01:46:28Z) |
| Upstream Skill | `packages/core/skills/ui-sdk/` at that commit; it also ships in the npm package at `node_modules/@ui-sdk/core/skills/ui-sdk/` |
| Licence | Apache-2.0, Copyright 2026 Vercel, Inc. (`LICENSE` at the repository root, no NOTICE file) |
| Beta | The upstream README says that the framework, APIs and behaviour may change before general availability. Until `0.1.0-beta.20` it also linked the Vercel beta terms (<https://vercel.com/docs/release-phases/public-beta-agreement>). Upstream removed that link on 2026-12-14 (pull request 2257). Whether those terms still apply is not known: say so when the user asks. |

## Link, don't copy

This Skill never copies upstream Skill text into the repository. It reads the Skill from `node_modules` after a pinned install, or from the catalog entry `vercel-ui/ui-sdk` in `external-skill-catalog` at the full commit above. Copied `browser/` files keep their `LICENSE` beside them.

## Why the Claude layer exists

ADR 0069 decision 2: Claude's sandboxed HTML preview allows scripts from jsdelivr but stylesheets only from Google Fonts, so the Claude layer holds that host-specific no-build variant, which the shared text cannot state in a host-neutral way. No Bundle binding records it yet, so this line does.

## Release

Released on 2026-12-17 under the maintainer's exception (Plan 053 UI-2, decision D35). The pin of that day, `0.1.0-beta.20`, met the age rule (18 days). The `ui-sdk` row and the five test-set rows of `registry/tested-pins.json` are `current`, with the evidence of a real-install eval in a scratch React 19 and Vite app outside the repository, judged by two independent reviewers. The eval ended with "pass with conditions". The [known limits](fit-and-conflicts.md#known-limits) are written down. `frontend-engineering` and `full` list the Skill, and the two Consultation Maps point to it. The catalog entry stays hidden because it is opened only through this Skill. A later pin can be a `candidate` again; then the agent says so.

## Evidence read on 2026-11-29

All six packages are at `0.1.0-beta.20` for both `latest` and `beta` on npm, with provenance attestations, no runtime dependencies and no install hooks. See the `ui-sdk` row of `registry/tested-pins.json` for the integrity hashes.

## The move to 0.1.0-beta.26 on 2026-12-24

The newest release, published on 2026-12-18, was 6 days old. The maintainer lifted the 14-day minimum age for it on 2026-12-24 ([ADR 0122](https://github.com/NeoAnthropocene/agents-universe/blob/dev/docs/adr/0122-minimum-age-lifted-for-named-versions.md)); the next release waits 14 days again. The security read found nothing: no advisory, no install hook, no runtime dependency, provenance on all six packages, and no new network call or eval in core, React and web. The app and the 12 tests of 2026-12-17 passed unchanged, and so did the no-build page. The `ui-sdk` row of `registry/tested-pins.json` has the figures.
