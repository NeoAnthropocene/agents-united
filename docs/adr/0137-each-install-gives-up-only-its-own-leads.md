# ADR 0137: Each install gives up only its own leads in the shared team guard

- **Status**: Proposed, 2026-12-29.
- **Changes**: [ADR 0112](0112-the-leads-see-every-connected-server.md) (the team limit in a settings file) and, for this guard only, the shared-file rule of [ADR 0068](0068-guard-failure-mode-and-claude-floor.md).

## Context

With `--session-guard`, the leads' team limit is also written into a settings file: one hook entry and one script. In `~/.claude/settings.json` every install shares them.

An install that had no lead left deleted both whole. That happened when its last bundle was removed, when its last lead was removed while a bundle without a lead stayed, when a bundle without a lead was installed, with `--no-session-guard`, and on a move to another settings file. The leads of another install then had no limit in a headless run: they could start any worker. This was reproduced with the CLI on 2026-12-29, in invented folders.

The script holds a map of lead to worker types. It cannot say whose a lead is. So the same lead in two places was lost too.

## Decision

This holds for the user settings file. A project or local settings file belongs to one project and works as before.

1. **An owners file** beside the script, `~/.claude/hooks/agents-universe-session-team-guard.owners.json`, records who uses which lead. It holds `version`, `installs` and `unknown`. An install is named by the real path of its workspace folder.
2. **An install gives up only its own leads.** A lead leaves the map when no install uses it. The entry, the script and the owners file go with the last lead. The guard stays instead, and the command prints a note, when:
   - the script or the entry was edited by hand;
   - `settings.json` is not valid JSON or cannot be read;
   - the script is missing and another install is recorded, a lead is unknown or the owners file cannot be read.
3. **A lead of unknown owner is kept.** A lead is `unknown` when nothing says who else uses it: an earlier version wrote it, the owners file was deleted, or it was installed while the script was edited by hand. It stays `unknown`, also when an install of today uses the same lead, until the limit is removed by hand; a name that the script does not hold can also be taken out of the owners file by hand. agents-universe never removes such a lead by itself; the one exception is a missing script without an owners file (see Limits). A note says how to remove it by hand when a command gives the lead up or takes the guard out.
4. **An owners file that cannot be read keeps every lead.** So does one in another form. It is left as it is.
5. **The script text and the hook entry do not change**, so no install becomes outdated.
6. **An install is recorded even when the limit could not be written**, so that another install that leaves does not take a shared lead. An owners file that cannot be read is the exception.
7. **A script that is written again holds only what is known.** After the script was missing, that is the leads of the install that writes it. A warning names the recorded and unknown leads that it lacks. An install that uses them must run `agents update --all --session-guard user` (with `--global` for the global install). If no install uses them, the warning says to take their names out of the owners file by hand. When the owners file cannot be read either, the warning says that every other install that uses the limit must run that command.
8. **A plain install or update keeps an existing team guard current**, also when the session guard is no longer in the user file. It never re-creates a team guard whose entry is absent there.

The plain session guard does not change. The rule of ADR 0068 still holds for it: the last bundle of an install takes it out of the shared file.

## Consequences

- **Whoever wrote the shared team limit with a build from before this record keeps a leftover**, also with one install. After its leads are removed, the team limit stays until the user deletes it by hand. No release is affected: up to v0.15.0 none writes this limit, so only installs from the development branch can have it.
- To remove it: delete the hook entry that runs `agents-universe-session-team-guard.js` from `~/.claude/settings.json`, then the script and the owners file in `~/.claude/hooks/`. This takes out the limit of every lead. An install that still needs it writes it again with `agents update --all --session-guard user` (with `--global` for the global install).
- While the entry is there and the script is missing, the entry fails closed. Claude Code may then refuse every `Agent`, `Task` and `Workflow` call, until the script is written again or the entry is deleted by hand.
- When the install that created `settings.json` leaves first and the team limit stays, a later removal can leave `{}` in the file.

## Limits

- An older version of the package on the same computer can still delete the whole guard. A lead that it adds, and that a newer install already records, goes when that newer install gives it up.
- Two installs may use the same lead with different lists of types (different versions). The list written last counts, also after that install leaves, until the other one updates.
- A lead first installed while the script is edited by hand is `unknown`, so it stays also when only that install used it.
- An install that leaves while the entry or the script is edited loses its record. After a repair and a new install, a lead that only it used is `unknown`.
- With a script that is edited or cut off, `--no-session-guard` removes the session guard and leaves the team entry, also for the only install. The note gives the way to remove it by hand.
- For a missing script, `agents doctor` says that a headless run does not hold the leads to their teams, while the calls may in fact be refused.
- An install folder that is deleted or moved by hand keeps its leads. Removing them is the manual step above.
- Two lockfiles in one folder (the store and the sidecar) count as one install.
- When the script is missing and there is no owners file either, nothing says that another install uses the guard. The install that leaves then takes the entry out. Another install has its limit again after `agents update --all --session-guard user`.
- A lead whose role file is missing or no longer readable as a lead, for example on another branch, counts as given up at the next command. It comes back with the next update that finds the file. When it was the last lead, the entry went too, and it takes `agents update --all --session-guard user`.
- When the store and the sidecar of one folder hold different leads, the record follows the one that the last command used.
- When a file of the limit cannot be written during a removal, the session guard still goes and a note says so. The record can then name an install that has left, and it is corrected by hand.
- There is no lock against two commands that run at once.
- Not tried in a live Claude Code session. Tried on Windows only; the tests run the script as the host would.

## Alternatives

- **Subtract only the own leads, without a record.** A lead that two places use is lost.
- **Remove leads of unknown owner.** An install that is not updated can lose its limit.
- **Keep the owners inside the script.** Its text changes, and every install becomes outdated.
