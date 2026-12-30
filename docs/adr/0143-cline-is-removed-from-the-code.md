# ADR 0143: Cline is removed from the code

- **Status**: Proposed, 2026-12-30.
- **Governs**: what is left in the repository for Cline, what `agents` still does for an existing Cline install, and the Cline route of the `host-agent-router` Skill.
- **Closes**: the open point on Cline's code of [ADR 0141](0141-claude-code-is-the-pilot-harness.md).

## Context

ADR 0141 retired Cline: no new install, and no switch that brings it back. It left the code in the repository and named its deletion as a second job. On 2026-12-30 the maintainer decided to delete it. Cline is no longer supported by this project.

People may still have a Cline install. They must be able to see it and to take it out completely.

## Decision

### What is gone

1. The code, native package, host docs library, MCP locations, Skill text and tests that existed only for Cline. That includes the projector, the launcher and the capability probe.
2. Nothing writes, renders or updates a Cline file, also when an engine is called directly. An install, an update or a dry run leaves every recorded Cline copy and its lockfile record as they are.

### What stays, and why

3. **Recognise.** Cline stays a known harness with the status `retired`, with its folders and markers. `-t cline`, `--fanout cline` and `agents start` for Cline refuse as before, with the same words and exit codes.
4. **Warn.** `agents doctor`, in every form, says one thing about Cline: it is no longer supported, with the remove command. It does not run the Cline program and does not check its copies, guard or MCP settings. Cline never changes the exit code.
5. **Remove.** `agents remove` takes a Cline install out completely, from the lockfile records alone, also beside Claude Code files, with `-g`, and after a move from the former name. It leaves no empty folder of ours. An edited file is saved first ([ADR 0142](0142-edited-files-are-saved-before-they-are-replaced-or-deleted.md)). A bundle that was added later for another harness does not keep Cline copies alive; a second bundle that was installed for Cline keeps what it shares. When the last Cline record is gone, the lockfile no longer names Cline.
6. **Old lockfiles stay readable.** `nativeLanes.cline`, a projection for the host `cline` and `fanout: ['cline']` are read, and an update of a mixed install does not drop them. The move from the former name still moves a Cline install.
7. A Skill that a recorded native Cline workflow replaces (same name, `.cline/workflows/<name>.md`) still stays out of an implicit `.agents/` store ([ADR 0034](0034-implicit-agents-store-and-shadowed-cline-workflows.md)). The lockfile record says so; no native package is needed.
8. **Folder safety lists** keep `.cline`: they name folders that must not be written or read as project content. The word list of the docs audit keeps the word, because it guards against prompt injection.
9. **History** keeps its words: the changelog, the ADRs, the plans, the research and the dated records. A link in them to a deleted file points to that file at commit `c8dc6262`. Upstream pages and observations kept for other harnesses are records and are not edited.

### The host agent router

10. The router has no Cline host: no route, guard hook or quota text, no `cline-pass` provider, and not the free NVIDIA models that ran only through Cline. The shipped priority is Antigravity, Codex, Copilot, Claude.
11. A user's own config that names `cline` beside other hosts is read without it, and one sentence says so. A config whose priority lists only `cline` stops with a plain error, so that no account the user did not list is spent. An explicit request for Cline is refused, and the answer names the hosts that exist.

## Consequences

- A recorded Cline copy stays as it was last written until the user removes it. No change in the registry reaches it.
- What the lockfile does not record is not removed.
- `agents remove` now also clears the empty Skill folders it leaves in `.agents/skills/`, for every harness.
- An earlier release could write a full Cline package for a bundle that was added only for Claude Code. That looks like a real Cline install, so those copies stay until that bundle is removed.
- The tests for recognising and removing use small recorded installs, made by the code at `c8dc6262`. The code that could make a new one is gone.
- Contributors can no longer develop Cline behind `--allow-tba-hosts`. Bringing it back means writing it again; the old code is in the git history.
- A router user whose first choice was Cline now gets the next host in the priority, with that host's account and quota.

## Open

- Removal is checked on the recorded installs only, not against a real Cline program.
- How long the tool keeps recognising old installs is not decided.
