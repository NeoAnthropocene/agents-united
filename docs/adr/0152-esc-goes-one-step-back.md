# ADR 0152: Esc goes one step back, Ctrl+C ends the command

- **Status**: Accepted
- **Date**: 2026-12-31
- **Builds on**: ADR 0147 (plain `agents` opens a home menu)

## Context

In a real Windows terminal, Esc often ended a whole command or the whole program where the user wanted the question before. In the two second lists of the home menu, Esc or Ctrl+C ended the program.

Between two questions, while a command started and while the menu read its state, the terminal was not in raw mode. Ctrl+C was then a signal to every program of that console. `npx` and PowerShell stopped and showed their prompt, the menu ignored the signal and kept drawing, and two programs shared one keyboard.

## Decision

1. **Esc is one step back**, to the question before, with its answer still chosen. In the first question of a command it ends the command. In the first menu it leaves. A question with a step before it says "Esc goes back."
2. **Ctrl+C ends the command.** Under the menu that means back to the menu. In a second list of the menu it goes to the first list, and in the first list it leaves with exit code 0.
3. **The terminal stays in raw mode while the menu, or a command that may ask, runs.** So Ctrl+C is a key and never a signal. It is given back before a harness starts in the same terminal, and on exit. A command of the menu leaves it on, and the menu takes it over.
4. **Keys pressed while something loads are dropped.** Where a command works for a while between two questions, it shows "Checking...", and Ctrl+C ends it there.
5. **A command tells the menu that the user stepped out.** The menu starts it with one variable, `AGENTS_UNIVERSE_MENU`. Only then does Esc, "No" or a Cancel row, with nothing changed, end with exit code 75. The menu says nothing and opens the list again that the command came from, and the catalogue stays open. The command removes the variable, so no other program gets it.

## Consequences

- A typed command without a menu ends as before: "Cancelled. Nothing was changed.", exit code 0.
- While a command writes, its spinner still treats Esc and Ctrl+C alike and stops it with exit code 130 (ADR 0147, point 3).
- "Checking..." uses the spinner of clack without its key listener, which would end the program on Esc.
- On Linux and macOS a program that starts in a raw terminal cannot set it back. A harness that was started from the menu gets the terminal raw there, and sets its own mode. This was not tried on these systems.
