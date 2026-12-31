# ADR 0147: Plain `agents` opens a home menu in a terminal

- **Status**: Accepted
- **Date**: 2026-12-31
- **Builds on**: ADR 0144 (commands ask once and say what comes next), ADR 0146 (guided add)
- **Changed by**: ADR 0152 (Esc goes one step back; in a second list of the menu, Ctrl+C goes to the first)

## Context

`agents` alone printed the state and the commands to type. Who does not know the commands had to read, choose and type for each step, and each command ended the program. The maintainer chose the "Home menu" from the proposals of 2026-12-30.

## Decision

1. **The menu opens only for plain `agents`, with input and output on a terminal, and where `CI` is not set.** Everywhere else the short screen stays as it was, with exit code 0.
2. **A state, one menu.** Above the question stand what is installed here and at home, whether Claude Code is there, and how many files are unchanged. With nothing installed the first row sets up a team; with an install it starts the team. Where doctor has a repair to offer, its row is chosen. After an `add` that installed something the question is "What next?"; after a start it is the ordinary one, because the session may have taken hours. Where the record of this folder cannot be read, the words of doctor stand there and "Check and repair" is the first row. Where the record of the home folder cannot be read, the file is named and the first row runs `agents doctor` there. "Update or remove" is there only when something readable is installed.
3. **Each choice runs its command as a program of its own**, in the same terminal, after the line `Same as: agents ...`. The commands end the program in about forty places. As a program of its own, a command runs exactly the code that it runs when it is typed, and its error or its Ctrl+C ends only itself. No command had to change for the menu. It costs about 0.2 seconds.
   The menu starts this same program again with the same Node, never the name `agents`, so `npx` and a local build start themselves. While the command runs, the menu ignores Ctrl+C; after it, the menu puts the terminal back (raw mode on and off again, because a single "off" does nothing after a command that was killed; cursor on). A command that cannot be started is said in one sentence.
   **A command that is stopped while its spinner turns ends with exit code 130**, in `add`, `remove`, `update`, `init`, `find`, `list` and the repair of `doctor`. While it writes, it says that files may be missing or half written, and names the command that finishes, with the answers given to the questions (`--no-session-guard` after a No, the packages picked in `update`); while it only reads or in a dry run, that nothing was changed. Before, clack ended it with 0, as if the work were done. clack cannot tell Esc from Ctrl+C there, so both stop it. All spinners come from one helper of ours.
4. **The menu writes and deletes nothing, and answers no question.** It never adds `-y`, `--force` or `--all`; a test checks every row.
5. **It always comes back**: after a success, an error, a cancelled question and a stopped command. After an error, or a command that Ctrl+C stopped, it says so in one line. A doctor that found a fault is not an error here: the state shows it. Leave, or Ctrl+C in the menu, ends it.
6. **The exit code is 0 on leaving, also after an error inside.** The user saw that error, and a script never gets the menu.

## What differs from the approved drawings

- A department has no page of its own in the menu: "Set up a team" opens `agents add`, which asks for the department itself. Two lists would ask the same question twice.
- "Set up a team now?" is no separate question: with nothing installed it is the first row, already chosen.

## Consequences

- The state comes from `DoctorEngine`, so the menu and `agents doctor` agree. The check takes about one second each time the menu opens.
- The health line is about this folder. An install in the home folder is named and can be started, updated and removed from the menu; `agents doctor` in the home folder checks it.
- `agents update` and `agents remove` list what is in both places themselves, so the menu gives them no `-g`. In the home folder itself both places are the same folder: they listed an install twice, and now list it once, with the scope that it records. `update --session-guard` and `--no-session-guard` reach it with and without `-g`, because it is one install; `--session-guard project` means the user settings file there, which is the same file.
- No command sets up MCP servers, so that row shows them and says how.
