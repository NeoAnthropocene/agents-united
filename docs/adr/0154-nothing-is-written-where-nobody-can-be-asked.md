# ADR 0154: Nothing is written where nobody can be asked

- **Status**: Proposed, 2026-12-31.
- **Governs**: `agents add`, `agents remove` and `agents update` in a run without a terminal or with `CI` set; the commands that the screens name; an install that holds something this release no longer has.
- **Changes**: point 6 of [ADR 0144](0144-commands-ask-once-and-say-what-comes-next.md), and its paragraph "How the question of `update` fits ADR 0142", for a run that cannot ask.
- **Builds on**: [ADR 0142](0142-edited-files-are-saved-before-they-are-replaced-or-deleted.md).

## Context

ADR 0144 gave `add`, `remove` and `update` one question before they write, and let a run without a terminal go on without it: "a script behaves as before". Coding agents run commands without a terminal. So the one user who most needs the question never met it: an agent that types `agents remove digital-agency` would delete about 1,100 files, and nobody has said yes.

The same check of the screens found that a person who runs the program through `npx agents-universe` was told to type `agents …`, a command that person does not have. It also found that `agents update --all` stopped for every Bundle when one recorded Bundle was gone from the release.

## Decision

1. **Where a command would ask and cannot, it writes nothing.** It names the exact command with `-y`, with the options that were typed, and ends with exit code 1. `-y` is the yes. What the command would refuse anyway, it refuses first, in its own words. `--dry-run` needs no yes.
2. **`update` stops only where a terminal would have asked**: with no name, or when it would replace an edited file. `-y` and `--all` both say yes. A named update that replaces no edited file runs as before.
3. **A flag that answers a question is the answer in a terminal too.** `--allow-under-construction` skips that question; the notice stays. `--force` answers no question (ADR 0144).
4. **A screen names a command as this person can type it**: `npx agents-universe …` where npx runs the program, else `agents …`. Text that is written into files or given to a model keeps `agents`.
5. **A recorded Bundle or item that this release no longer has stops nobody else.** `update --all` updates the others and names the missing one with its `agents remove` command. `update` of the missing one alone is an error. `remove` works from the record. `doctor` says the same.
6. **A file whose only change is its line endings is not an edited file**, for `doctor`, `update` and `remove`, as point 12 of ADR 0144 already said for `add`. The check that `agents start` makes before it opens the contributor Bundle still compares the exact bytes.

## Consequences and limits

- A script that called `agents add <name>` or `agents remove <name>` without `-y` now gets exit code 1 and has to add it.
- `agents connect <service>` still runs without a question where nobody can be asked. It adds an entry to a settings file and deletes nothing.
- npx is recognised by the folder it runs from and by the variables that npm 11 sets. A later npm may change them; the screens then name `agents` again.
