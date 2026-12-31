# ADR 0146: `agents add` takes several Bundles, searches while you type, and asks once

- **Status**: Accepted
- **Date**: 2026-12-31
- **Builds on**: ADR 0144 (commands ask once and say what comes next), ADR 0142 (edited files are saved first), ADR 0145 (departments and single items)

## Context

The wizard of `agents add` took one Bundle, or a whole department. Who wanted two teams ran it twice. The search asked for a word first and then showed a second list. The one question named the Bundle and the place, but not how many files would come. The maintainer approved the screens of this change on 2026-12-30.

## Decision

1. **`agents add <name> <name>` installs several.** Bundles, departments and single items can be mixed. A name that is given twice counts once. The flags hold for all of them.
2. **The wizard has one list that gets shorter while you type.** It looks at the name, title, department, short text and aliases, and every word must be found. Marks stay when the word changes. The two stages stay: first a department, then its Bundles. "All departments" goes straight to the search, and "One agent, Skill or workflow" has a list of its own. Esc in the second list goes back to the departments, and Ctrl+C leaves the command. A last row "Back" would not do here: in a list with marks it could be marked together with Bundles. "All Bundles of this department" and single marks of the same department are both recorded, as when they are typed. Bundles under construction are not in the list; `agents add <name>` still reaches them with its question. The entry for contributors leads straight to that question.
3. **A summary stands above the one question**: what, where with the number of files, and the session guard. The number comes from a dry run, so it is the number that is written. Settings files of the user and the scripts of the guard are in the guard line and not in the number; the summary of `update` counts the same way. `add -g --session-guard` means the user settings file, the only one an install in the home folder can use; `project` or `local` typed there is not used, and the result says so.
4. **All are checked before the first is written.** When one is refused, none is installed, and every file in the way is named at once (ADR 0144, point 12). This check also runs without a terminal and with `-y`, when there is more than one name. A name that nobody knows is reported before the files in the way.
   A Skill that Claude Code cannot run is named in the result and not counted as installed for it, also among several names.
5. **Then one after another, a parent Bundle before the ones that build on it.** Every chosen Bundle is recorded, also a parent that another one contains, so removing one never takes away another that was chosen.
6. **An error while writing stops the rest.** Its cause, such as a full disk, would usually hit the next one too. What is finished stays installed. The screen says which are installed, which failed and which were not started, and prints the command that finishes, with the place and the method that were chosen. A file whose writing broke off holds only the beginning of our text: it counts as ours, so that command does not stop at it. The exit code is 1. There is no automatic undo: the finished Bundles are complete and recorded, and undoing them could fail for the same reason.

## Consequences

- Scripts that call `agents add <name>` work as before. A second name was ignored; now it is installed.
- The question no longer names the Bundle and the place; the summary above it does.
- The dry run before the question takes about 0.3 seconds for each name.
- A file that cannot be written at all, for example for a missing permission, is found only while writing.
- "2 items selected" and "Please select at least one item" are texts of clack and cannot be changed.
