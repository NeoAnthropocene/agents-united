# ADR 0141: Claude Code is the pilot harness with the native package as default, the others are TBA, and Cline is retired

- **Status**: Proposed, 2026-12-30.
- **Governs**: the harnesses that `agents add`, `agents init`, `agents update` and the wizard offer, what a Claude Code install contains by default, and what `agents doctor` shows.
- **Changes in part**: [ADR 0008](0008-universal-host-projection-architecture.md) and [ADR 0034](0034-implicit-agents-store-and-shadowed-cline-workflows.md) (`-t agents` is no longer the default); [ADR 0013](0013-cline-native-discovery-projection.md), [ADR 0025](0025-native-host-packages-and-host-docs-library.md), [ADR 0029](0029-cline-native-install-lane.md) and [ADR 0031](0031-antigravity-native-install-lane.md), where they offer Cline or Antigravity to users, or make the native files of Claude Code something the user has to ask for.

A "harness" is the tool that runs the agent loop, such as Claude Code or Codex. The code calls it a "host".

## Context

The documents and the installer offered three supported harnesses: Claude Code, Antigravity and Cline. Claude Code has 78 native agent sources in `registry/hosts/claude/agents`; the other two have far fewer native files. Antigravity had a working install lane, with five native agents for the engineering bundle and translated copies for the rest. Cline had a similar lane.

The maintainer decided to build one harness at a time and to remove Cline from the list.

The native files were opt-in (`--native`). Without the flag a Claude Code install had translated copies: files of the registry rewritten into the harness's format. In the maintainer's words, translated copies "was a previously tried method"; the transition goes "gradually to native host copies for each individual harness from a golden standard base registries (agents, skills, workflows, etc)", and then "there won't be any translated copy".

## Decision

1. **Claude Code is the pilot harness.** It is the only harness a user can choose. It is the default target of `add` and `init`.
2. **The other harnesses are TBA** (to be announced). The next ones, in this order: Codex, Antigravity, OpenCode, Grok. Then Kimi. No date is given or promised. Kimi is a name on the list only: there is no code for it, and no file layout is guessed. Grok is the former Cursor: the two are one harness, and this project calls it "Grok" by the maintainer's decision to use one name. Its code is the existing one, with the host id `cursor` and the folder `.cursor/`. Public sources, read 2026-12-30, say that Cursor took the name Grok Build on 30 November 2026 and that the desktop app still reads `.cursor/`; the terminal tool is reported to keep its settings in `~/.grok`, which no code here handles, and no official announcement was read.
3. **Antigravity becomes TBA although it had a working lane.** It stays TBA until its native bundles are ready. Its `agents` and `gemini` ids are one row, "Antigravity".
4. **A TBA harness is refused** by `add`, `init` and `update --fanout`: exit code 1, nothing written, and the message says what works today. The switch `--allow-tba-hosts` lets contributors develop the next harnesses. It is unsupported.
5. **Cline is retired.** We removed Cline by our decision. News reports say that its paid services end on 15 January 2027 after Replit bought it and that the open-source tool goes on; its own page could not be read. No switch brings Cline back.
6. **Existing installs keep working.** For an existing Antigravity, Grok, OpenCode or Codex install, `update`, `doctor`, `start` (where a launcher exists) and `remove` work without the switch. `add` and `update` never drop a harness that an install records; only `remove` does. For an existing Cline install, `remove` works completely, `update` leaves the Cline copies as they are and prints the remove command, `start` refuses, and `doctor` warns.
7. **`.agents/` stays.** It is a folder for the main library (`--canonical-store`, `--plugin`), not a harness. Such a library for Claude Code alone is recorded as an implicit store (`implicitStore`, ADR 0034).
8. **The goal is one golden base and a native package per harness**, and no translated copies. The golden base is the registry agents, Skills, workflows, rules and the Contract Floor.
9. **The native package is the default for Claude Code.** A new install by `add` or `init` uses it and records it. An existing install with no recorded choice is moved by `agents update` only when the whole install is updated and nothing in it is held; otherwise all of it stays translated, and the command says why. `--native` and `--no-native` switch a whole install and are recorded; they are all or nothing: naming one bundle of several is refused, and with a held file nothing is changed. The move turns the Skills `workflow-implement`, `workflow-review`, `workflow-test` (and `workflow-follow-pins`) into dynamic workflows, which exist only while Claude Code has dynamic workflows turned on. `add` of a further bundle into such an install keeps its present method, so that no install is mixed. `--no-native` stays during the transition as the old method and is recorded. `--native` stays valid and is no longer needed. The default does not switch on the native lane of another harness.
10. **`agent-factory` is the one bundle that refuses forms**: it installs natively in a project only, so `--global`, `--plugin` and `--canonical-store` are refused. Beside a translated install, `agents update --native` comes first.
11. **`add --start` and `update --start` are refused** and name `agents start`. `remove -t claude` and `update -t claude` work; where one record holds the install for Claude Code and another harness, they refuse and name the command without `-t`.
12. **`agents doctor` opens with an Info section** (version, install folder, bundles, team lead, file kind) and then lists the harnesses: the pilot, and the TBA ones in order. A value that is not recorded is not invented.

## Consequences

- A user who starts today gets Claude Code, with native roles, workflows and guards. Skills and rules come from the shared base, so not every file of an install is native.
- A plain `add` must not become worse for a bundle or scope that the native package does not take.
- A workspace whose record names only TBA harnesses does not get a second Claude Code install by accident: `add` without `-t` stops and shows both commands.
- Someone who used Antigravity or Cline for a new project can no longer add it without the contributor switch, and for Cline not at all.
- The documents no longer say "one library, every assistant" as an offer.
- The code, the tests and the native files of the TBA harnesses stay in the repository and keep being tested.

## Amendment, 2026-12-31: DeepSeek is on the list

The maintainer added DeepSeek. The last part of the list is now "later: DeepSeek, Kimi"; the four before it and their order stay. Like Kimi, DeepSeek is a name on the list only: it has no host id and no code, and no file layout is guessed. No date is given.

## Open

- **Edits are overwritten.** An edit in a `.claude/` file that keeps its managed marker is written over by `agents update`, also without `--force`, and deleted by `agents remove`. Only a changed main-library copy, or a file whose marker was removed, is held back.
  Closed by [ADR 0142](0142-edited-files-are-saved-before-they-are-replaced-or-deleted.md): the edited file is now saved first.
- **The translation ledger's Claude entries** (`registry/translation-ledger.json`) describe translated copies, not the native package.
- **Cline's code is still there**: projector, launcher, native package, host docs library, MCP locations, text in Skills and the Cline route of the host router. Deleting it is a second job.
  Closed by [ADR 0143](0143-cline-is-removed-from-the-code.md): the code is deleted.
- The native packages of the next harnesses.
- The terminal tool of Grok Build and its `~/.grok` folder: no code here handles them.
- The removal of the translated copies and `--no-native`: the last step, after the harness list. No date is set.
