# ADR 0099: HyperFrames follows its latest release after a security check

- **Status**: Accepted, 2026-12-18, by the maintainer.
- **Amends**: [ADR 0085](0085-one-tested-pins-list-and-the-follow-pins-routine.md), decisions 2, 4 and 5 for package age. It follows the form of [ADR 0090](0090-comfy-mcp-follows-latest.md).

## Context

The catalog had pinned HyperFrames at v0.9.106 (2026-11-29). By 2026-12-18 the maker had released v0.10.46, 932 commits later, with hardened install helpers in its own Skill. The community Skills of the maker had been written for 0.8.x. Holding a pin for 14 days put the catalog weeks behind a renderer that moves daily. The maintainer, 2026-12-18: "We should always add the new version to our catalog after the security check."

## Decision

1. At each review, move the HyperFrames pins to the maker's latest release once its security check passes:
   - the `hyperframes` source in `external-skill-catalog/sources.json`, at the release tag's full commit;
   - the npm CLI, `hyperframes@<version>`, in the HyperFrames card and its tested-pins row, which carries `track: "latest"` with this ADR in `decided`.
2. The security check, recorded in the tested-pins row before the move:
   - the tag commit is on the default branch, the root licence is still Apache-2.0, and the npm provenance names that commit;
   - the npm package has no install scripts; its dependency changes are listed, and each new dependency is checked for install scripts;
   - osv.dev has no advisory for the package or a new dependency;
   - telemetry, update checks and any command that sends frames or audio out are re-read, and their off switches still work;
   - every script of an indexed Skill that is new or changed is read and summarised, and new Skills are read before they are indexed;
   - a real composition passes `lint`, `check` and a full render on the new version.
3. The community Skills source (`hyperframes-community`) follows its default branch the same way: read every new or changed script before the pin moves.
4. Every other npm and PyPI pin keeps the 14-day minimum.

## Consequences

The maintainer accepts the risk of taking a regression before a release has had 14 days of public use. The smoke render is the guard: if it fails, the pin stays and the failure is recorded. The catalog's lessons are measured on one version: say which one, and re-measure a lesson when it matters.
