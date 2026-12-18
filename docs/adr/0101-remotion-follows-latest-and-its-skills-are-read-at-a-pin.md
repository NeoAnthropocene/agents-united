# ADR 0101: Remotion follows its latest release, and its official Skills are read at a pin

- **Status**: Accepted, 2026-12-18, by the maintainer ("Yes, with the film", on a proposal with these points).
- **Written by**: an AI session (the team lead of Plan 054).
- **Amends**: [ADR 0099](0099-hyperframes-follows-latest-after-a-security-check.md), decision 4, for Remotion only; [ADR 0059](0059-remotion-source-available-agent-skills-add-on.md), the install route of its upstream-only amendment.

## Context

ADR 0099 lets HyperFrames follow its newest release after a security check. Remotion stayed on 4.0.541 (2026-11-05) while 4.0.550 was out, and its review date had passed. The older versions also carry a known fault: they need `ws` 8.21.0, which has a high-severity advisory (GHSA-37g9-w4hg-h9qr, fixed in 8.23.0).

The guide for the official Remotion Skills told the agent to run `npx skills add remotion-dev/skills`. That command takes whatever is newest, writes into the Skill folder of the host, and the files were not reviewed.

## Decision

1. New Remotion projects use the newest release once its security check passes. The tested-pins row has `track: "latest"`. An existing project keeps its locked version.
2. The check, recorded in the row before the move:
   - the publisher is the same, the file hashes match, and no Remotion package has an install script; each changed dependency is listed and looked up on osv.dev;
   - `npm audit` is read, and for each finding we say if our render uses the code;
   - the licence at the new tag is compared with the old one;
   - usage events, update checks and any command that sends files out are read again;
   - real scenes render on the old and the new version, and the decoded frames are compared.
3. The official Skills are opened as files at one reviewed commit, only the file that a shot needs. They are not installed, and their text stays out of this repository and out of the project's git. An official plugin that the user already has may be used instead.
4. Every other npm and PyPI pin keeps the 14-day minimum, except those with a decision of their own (ADRs 0090 and 0099).

## Consequences

This check is weaker than the one for HyperFrames. The Remotion packages have no npm provenance and do not name their commit, so nothing proves that a package was built from the public tag. We rely on the publisher account, the hashes and our reading of the files. This is written in the row.

The Skills repository states no licence of its own. Reading a file there is what its maker offers it for. ADR 0059 still holds: we ship no copy and claim no rights.

A new release can break something that 14 days of public use would have shown. The comparison of rendered frames is the guard. If it fails, the pin stays.
