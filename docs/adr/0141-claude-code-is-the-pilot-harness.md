# ADR 0141: Claude Code is the pilot harness, the others are TBA, and Cline is retired

- **Status**: Proposed, 2026-12-30.
- **Governs**: the harnesses that `agents add`, `agents init`, `agents update` and the wizard offer, and what `agents doctor` shows about them.
- **Changes in part**: [ADR 0013](0013-cline-native-discovery-projection.md), [ADR 0025](0025-native-host-packages-and-host-docs-library.md), [ADR 0029](0029-cline-native-install-lane.md) and [ADR 0031](0031-antigravity-native-install-lane.md), only where they offer Cline or Antigravity to users.

A "harness" is the tool that runs the agent loop, such as Claude Code or Codex. The code calls it a "host".

## Context

The documents and the installer offered three supported harnesses: Claude Code, Antigravity and Cline. Claude Code has 78 native agent sources in `registry/hosts/claude/agents`; the other two have far fewer native files. Antigravity had a working install lane, with five native agents for the engineering bundle and translated copies for the rest. Cline had a similar lane.

The maintainer decided to build one harness at a time and to remove Cline from the list.

## Decision

1. **Claude Code is the pilot harness.** It is the only harness a user can choose. It is the default target of `add` and `init`.
2. **The other harnesses are TBA** (to be announced). The next ones, in this order: Codex, Antigravity, OpenCode, Grok. Then Cursor and Kimi, without an order. No date is given or promised. Grok and Kimi are names on a list only: there is no code for them, and no file layout is guessed.
3. **Antigravity becomes TBA although it had a working lane.** It stays TBA until its native bundles are ready. Its `agents` and `gemini` ids are one row, "Antigravity".
4. **A TBA harness is refused** by `add`, `init` and `update --fanout`: exit code 1, nothing written, and the message says what works today. The switch `--allow-tba-hosts` lets contributors develop the next harnesses. It is unsupported.
5. **Cline is retired.** We removed Cline by our decision. News reports say that its paid services end on 15 January 2027 after Replit bought it and that the open-source tool goes on; its own page could not be read. No switch brings Cline back.
6. **Existing installs keep working.** For an existing Antigravity, Cursor, OpenCode or Codex install, `update`, `doctor`, `start` (where a launcher exists) and `remove` work without the switch. For an existing Cline install, `remove` works completely, `update` leaves the Cline copies as they are and prints the remove command, `start` refuses, and `doctor` warns.
7. **`.agents/` stays.** It is a folder for the main library (`--canonical-store`, `--plugin`), not a harness.
8. **`--native` stays a choice of the user.** Without it, a Claude Code install uses translated copies.
9. **`agents doctor` opens with an Info section** (version, install folder, bundles, team lead, file kind) and then lists the harnesses: the pilot, and the TBA ones in order. A value that is not recorded is not invented.

## Consequences

- A user who starts today gets Claude Code. A workspace whose record names only TBA harnesses does not get a second Claude Code install by accident: `add` without `-t` stops and shows both commands.
- Someone who used Antigravity or Cline for a new project can no longer add it without the contributor switch, and for Cline not at all.
- The documents no longer say "one library, every assistant" as an offer.
- The code, the tests and the native files of the TBA harnesses stay in the repository and keep being tested.

## Open

- **Cline's code is still there**: projector, launcher, native package, host docs library, MCP locations, text in Skills and the Cline route of the host router. Deleting it is a second job.
- Whether `--native` becomes the default.
- The native packages of the next harnesses.
