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

ADR 0069 decision 2: Claude Artifacts allow scripts from jsdelivr but stylesheets only from Google Fonts, so the Claude layer must name the pinned jsdelivr `web.js` module and inline `web.css`, which the shared text cannot say in a host-neutral way. No Bundle binding records it yet, so this line does.

## Release

The pins are `candidate` rows in `registry/tested-pins.json`. Release is step UI-2 of Plan 053 (decision D35): not before 2026-12-13, after the real-install eval passes and the pin is 14 days old. Until then no Bundle lists the Skill and the catalog entry is hidden.

## Evidence read on 2026-11-29

All six packages are at `0.1.0-beta.20` for both `latest` and `beta` on npm, with provenance attestations, no runtime dependencies and no install hooks. See the `ui-sdk` row of `registry/tested-pins.json` for the integrity hashes.
