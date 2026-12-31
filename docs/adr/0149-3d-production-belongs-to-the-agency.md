# ADR 0149: 3D production belongs to the digital agency

- **Status**: Accepted
- **Date**: 2026-12-31
- **Amends**: [ADR 0062](0062-agency-3d-designer.md) (placement only)

## Context

ADR 0062 put the 3D designer, Arda, into a Bundle of their own, `agency-3d-production`. In the list of teams it stood beside the agency as if it were a second organization, but it holds one specialist and no lead. Every text of the agency needed a case for "3D is not installed". The template for contributors, `mock-organization-under-construction`, stood in the same list, and its entry was outdated.

## Decision

1. **`digital-agency` holds Arda and the four 3D Skills.** The Bundle `agency-3d-production` is gone. There is no alias and no migration, because no release had it under this package name.
2. **What Arda may do does not change:** tools, guard, limits and the question before an outside job stay. A direct complete brief without Chris still works.
3. **`full` does not change.** It holds neither the agency lead nor the 3D designer nor the 3D Skills.
4. **A Bundle can be `internal: true`.** No list, search or count shows it; its exact name still resolves. The only one is the template for organization Bundles. It has every field that `digital-agency` uses, and so has the template of the Skill `author-bundle`; a test fails when a field is missing.

## Consequences

- Users see 35 Bundles. The registry has 37 entries.
- The agency install is larger: one more role and four more Skills. Who wants only the 3D work installs the agency and starts Arda directly.
