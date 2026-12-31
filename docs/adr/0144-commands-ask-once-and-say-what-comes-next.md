# ADR 0144: Commands ask once, before they write, and end with the next step

- **Status**: Proposed, 2026-12-30.
- **Governs**: the terminal screens and questions of `agents`, `agents add`, `agents init`, `agents list` (its install), `agents update`, `agents remove`, `agents start` and `agents doctor`.
- **Builds on**: [ADR 0142](0142-edited-files-are-saved-before-they-are-replaced-or-deleted.md), [ADR 0141](0141-claude-code-is-the-pilot-harness.md), [ADR 0022](0022-canonical-store-optional-installs.md).

## Context

A study of the terminal screens found these faults, each one seen in a simulated terminal:

- Ctrl+C at the scope, method and session-guard questions of `agents add` did not cancel. The install went on with the default answer.
- `agents remove` deleted a whole install without a question, also right after a choice from its menu.
- The result of `agents add software-engineering` was about 300 lines long, that of `digital-agency` about 2,500. `agents start` was not named in it.
- `agents add` asked for the method (symlink or copy) where the answer changed nothing: the store-less install for Claude Code always holds copies.
- `agents` alone and a mistyped command printed nothing and ended with exit code 0. An unknown option printed a stack trace.
- A short name of a Bundle worked in `add` and not in `update` and `start`. `agents update not-a-bundle` said that everything was up to date.

The maintainer chose the proposal "Clearer screens" together with the repair of these faults.

## Decision

1. **One question before an install.** `agents add` asks for the department and the Bundle, then once: install, change settings, or cancel. The home folder and the session guard are under "change settings". What the session guard blocks, and the settings file it is written to, is said before the question, because "install" agrees to it.
2. **The method is asked only where it has an effect.** The result never names a method that was not used.
3. **Cancel is cancel.** Ctrl+C or Esc at any question of these commands ends the command, and nothing was written.
4. **`remove` asks before it deletes.** The question names the Bundle, the number of files, what stays because another Bundle needs it, and the edited files that are saved first. The default answer is no.
5. **`update` asks only when it would replace a file that the user edited.** It names the files and says that a copy is saved. The default answer is no. With no such file it asks nothing.
6. **`-y` skips every question.** So does `--all` for `update`. A run without a terminal, where the input or the output is not one, never asks. ([ADR 0154](0154-nothing-is-written-where-nobody-can-be-asked.md) changed what follows from that: such a run now writes nothing without `-y`. Until then a script behaved as before.) Neither does any command where `CI` is set: some runners offer a terminal that nobody reads. `--force` does not skip a question.
7. **What a question says is taken from a dry run of the same command,** so a question and the command cannot disagree about which files are edited. What the command would refuse, the dry run refuses too: a Bundle that is not installed, and in `remove` an edited file that needs `--force`. The refusal comes before the question, and before the first file is deleted.
8. **A result is one short screen**: what was installed, the next command, what is optional. `agents start` is named only where the role it opens is there, and `agents start --dry-run` makes the same check. The full list of files is in `agents add <name> --dry-run`, with one line for the session guard that the question adds. Warnings are never shortened away. The list of saved files keeps its place directly above the closing line (ADR 0142, point 9).
9. **One set of names.** `add`, `init`, `update`, `remove` and `start` understand the same names. A name that is installed under exactly that text wins over a short name. Every printed command holds the real name of the Bundle. An unknown name, and a Bundle that is not installed, is an error with exit code 1. So is `agents update` of an item that only a Bundle holds: the error names the Bundle and its command.
10. **Misuse gets a sentence, the right command and exit code 1**: an unknown command, an unknown option, a missing argument, a missing name in a run without a terminal. `agents` alone shows a first screen and ends with exit code 0.
11. **`agents doctor` shows missing MCP servers as one optional line.** They no longer count as something that needs attention, because the roles work without them. The commands to add them are in `agents doctor --host claude`.

12. **What is in the way is found before the first write** (added 2026-12-31). `add`, `init` and `update` refuse, with exit code 1, when a file that is not ours stands where one of ours belongs, when a folder stands in the place of a file or a file in the place of a folder, and, for `add` and `init`, when a copy of the main library was edited. All such files are named at once, the first five and the number of the others. Nothing is written, and a dry run refuses in the same words. Before this, `add` met such a file halfway: it stopped, and left up to a few hundred files without a record, which `agents doctor` did not see. `update` wrote over a file that no record named, after saving it. It now stops there too: the file was never ours. `--force` saves such a file and replaces it, but never a folder. A write that fails for another reason, such as a full disk, can still leave files behind; the same command, run again, finishes the install.
    The check reads one list of every file that the run writes, and the write asks nothing of it again: with its own list for each kind of file, the check had missed the files beside a `SKILL.md`, rules, workflows and the companion rules of Antigravity. A dry run returns that list, and a test compares it with what is written.
    - A file that no record names is refused in `.claude/` and in the main library `.agents/` alike, for agents, Skills, rules and workflows. A copy in the main library that was edited is refused, an edited rule too. An edited copy in `.claude/` that a record names is saved and replaced, as ADR 0142 decided.
    - An install in `.claude/.agents-universe/` that this run first moves into `.agents/` is read where it stands before the move. An edit there is refused before anything moves. The move from the former name (ADR 0132) refuses an edited file by itself, also before it moves anything.
    - A text in `.agents/workflows/` that no record names, and that the move of the old workflows (ADR 0016) would take for one of ours, is refused by `add`.
    - Versions that recorded only the `SKILL.md` of a Skill left its other files without a record. In such a Skill they count as ours.
    - `.claude/.agents-universe/` is our own folder. A file without a record there comes from a run that stopped: it is saved and taken over, as point 15 says.
    - A text of ours whose only change is its line endings, for example after a Git checkout, is ours.
    - `update` names the files in the way of all Bundles at once. A Skill in the main library that it already recorded, and in which the user has work, is still left as it is with a warning; the rest goes on.
    - Limits: a guard that is asked for in the user's settings file from inside a project (`--session-guard user`) writes outside the project; a file in the place of `~/.claude/hooks/` is not found before the first write. When a new version of a Skill brings a folder where an earlier version had a file, or the other way round, our own old file is named as in the way.

13. **The questions are drawn by `@clack/prompts` 1.9.0, pinned to that version** (added 2026-12-31). Its notes wrap to the terminal, and a wrapped line of a list keeps its bar; the guided setup builds on that. It brings five packages: `@clack/core` 1.6.0, `sisteransi` 2.0.1, `fast-wrap-ansi` 0.2.4, `fast-string-width` 3.0.2 and `fast-string-truncated-width` 3.0.3. All six are MIT. Their code was read before they went in: no install scripts, no network, no child processes, no `eval`, no file writes; the only file reads are in the `path` question, which we do not use. The pin is exact, so a new version comes in by a decision and after the minimum age (ADR 0122). Its line of key help under a list is switched off, and a note that goes to a pipe or a file is not wrapped: a command in it stays whole.
14. **`agents doctor` offers its repair** (added 2026-12-31). Below the report it asks once whether to run it; the default is no. A yes runs what `agents update` runs, for the names that the report gave, in the install that was checked and nowhere else, and checks again. An edited file that the repair replaces is named above the question and saved first (ADR 0142). It never offers a repair with `--force`, a removal, an MCP server, or Claude Code itself. It asks only with a terminal on both sides, and not where `CI` is set or with `--no-repair`; the report and its exit code are then as before. After a repair the exit code is that of the second check.
15. **Files that an `add` left halfway are named** (added 2026-12-31). `agents doctor` counts the agents, Skills and rules in `.claude/.agents-universe/` that no record names, from a version before point 12 or a write that failed. It says so in one warning and deletes nothing: a later `add` takes over what it brings.

### How the question of `update` fits ADR 0142

ADR 0142 rejected two answers to an edited file: to refuse the update, and to merge. It did not weigh a question. The question changes neither point: saying yes, `-y`, `--all` and a script all do what ADR 0142 decided, which is to save the file and then replace it. Saying no changes nothing at all. (Since [ADR 0154](0154-nothing-is-written-where-nobody-can-be-asked.md) a script needs `-y` or `--all` for this.) The saved copy protects the text. The question protects the moment: an instruction the user relies on does not stop working without them knowing.

`add` over an existing install does not ask about edited files. It still saves them and lists them. Its one question is already asked, and its wording would have to depend on a second look at the disk.

## Consequences and limits

- `remove` and, in a terminal, `update` read the install twice. In the tests on Windows a dry run took less than a second.
- A dry run does not list the saves of a few rare cases (see the limits of ADR 0142). In those cases `update` replaces the file without a question. The file is still saved and listed.
- A script that called `agents remove` or `agents update` with a wrong name, or `agents remove` with no name, and relied on exit code 0 now gets 1.
- `agents remove <name>` typed in a terminal needs one more key press. `-y` keeps the old way.
- An install that is not a Bundle (a single Skill, a whole department) left its Skills in the install record, where Claude Code does not see them. [ADR 0145](0145-departments-and-single-items-reach-claude-code-as-bundles-do.md) repairs this.
