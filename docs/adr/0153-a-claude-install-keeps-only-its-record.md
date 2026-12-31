# 153. A Claude Code install keeps only its record

**Status:** Accepted, 2026-12-31, by the maintainer. Changes [ADR 0022](0022-canonical-store-optional-installs.md): the private folder holds no copy of the package's files any more.

## Context

An install for Claude Code alone wrote a second copy of its agents, Skills and rules into `.claude/.agents-universe/`, beside the record: 1,106 files and 20 MB for `digital-agency`. Claude Code reads none of them. `doctor`, `update`, `remove` and `start` work without them. Only the move to a `.agents/` library used them.

The record also did not show which workflows, the Skills named `workflow-…` ([ADR 0016](0016-workflows-to-skills-migration.md)), belong to which Bundle.

## Decision

1. `add`, `init` and `update` for Claude Code alone write the Claude files and the record, nothing else, into `.claude/.agents-universe/`.
2. The record's `files` map still names, with hash and owners, the library file behind each agent, Skill and rule that Claude Code gets. Ownership between Bundles is read from it. A file that is written nowhere has no record.
3. Copies from an earlier release are taken out by the next `add`, `update` or `remove`. An edited one is saved in `.agents-universe-backup/` first; since nothing reads it, the edit no longer stops the run. Files in the folder that the program did not write stay.
4. A move into `.agents/` writes the library from the package, for every recorded Bundle and single item. The record is written there last, so a run that stops is finished by the next one. A recorded Bundle that the release no longer has stops the move before the first write.
5. The record has a map `bundleWorkflows` at the top, before `installed`: the workflows each Bundle brings, its own first. `doctor`, the install result and the catalogue show them. An empty `installed.workflows` is no longer written.

`.agents/` installs and Antigravity do not change.

## Consequences

- A Claude Code install is about half as many files. The same release can always write the library again.
- A move needs the package to have every recorded Bundle. A retired one has to be removed first.
- The move writes what this release ships, not what was copied at the time of the install.
- With the last Bundle, a file of the user's in `.claude/.agents-universe/` stays, and the folder with it.
- `doctor` reads the MCP servers of an install from the package's agents.
