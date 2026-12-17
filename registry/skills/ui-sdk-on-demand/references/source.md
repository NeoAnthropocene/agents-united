# Source and provenance

| Field | Value |
| --- | --- |
| Repository | `vercel-labs/ui` |
| Tag | `@ui-sdk/web@0.1.0-beta.20` (the six packages are released together) |
| Full commit | `308522b1be92bde6d0137a5058ccd264a88e5f57` (committed 2026-11-29T11:35:04Z) |
| Upstream Skill | `packages/core/skills/ui-sdk/` at that commit; it also ships in the npm package at `node_modules/@ui-sdk/core/skills/ui-sdk/` |
| Licence | Apache-2.0, Copyright 2026 Vercel, Inc. (`LICENSE` at the repository root, no NOTICE file) |
| Beta terms | The upstream README says the beta is subject to the Vercel beta terms: <https://vercel.com/docs/release-phases/public-beta-agreement>. The link was read in that README (section "Beta terms") at the pinned commit on 2026-11-29. |

## Link, don't copy

This Skill never copies upstream Skill text into the repository. It reads the Skill from `node_modules` after a pinned install, or from the catalog entry `vercel-ui/ui-sdk` in `external-skill-catalog` at the full commit above. Copied `browser/` files keep their `LICENSE` beside them.

## Why the Claude layer exists

ADR 0069 decision 2: Claude's sandboxed HTML preview allows scripts from jsdelivr but stylesheets only from Google Fonts, so the Claude layer holds that host-specific no-build variant, which the shared text cannot state in a host-neutral way. No Bundle binding records it yet, so this line does.

## Release

Released on 2026-12-17 under the maintainer's exception (Plan 053 UI-2, decision D35). The pin met the age rule (18 days). The `ui-sdk` row and the five test-set rows of `registry/tested-pins.json` are `current`, with the evidence of a real-install eval in a scratch React 19 and Vite app outside the repository, judged by two independent reviewers. The eval ended with "pass with conditions". The [known limits](fit-and-conflicts.md#known-limits) are written down. `frontend-engineering` and `full` list the Skill, and the two Consultation Maps point to it. The catalog entry stays hidden because it is opened only through this Skill. A later pin can be a `candidate` again; then the agent says so.

## Evidence read on 2026-11-29

All six packages are at `0.1.0-beta.20` for both `latest` and `beta` on npm, with provenance attestations, no runtime dependencies and no install hooks. See the `ui-sdk` row of `registry/tested-pins.json` for the integrity hashes.

## Evidence read on 2026-12-17

The newest UI SDK release on npm is `0.1.0-beta.25`, published on 2026-12-10. It is 7 days old, under the 14-day minimum age, and it was not tested, so the pin stays at `0.1.0-beta.20`.
