# ADR 0142: Edited files are saved before they are replaced or deleted

- **Status**: Proposed, 2026-12-30.
- **Governs**: `agents add`, `agents init`, `agents update`, `agents remove` and the repair text of `agents doctor`, for every managed file.
- **Closes**: the open point "Edits are overwritten" of [ADR 0141](0141-claude-code-is-the-pilot-harness.md).

## Context

The tool treats a file with its managed marker as its own. `agents update` wrote over an edit in such a file, also without `--force`, and `agents remove` deleted it. `agents doctor` could name the file beforehand, but the text was lost if the user went on. Two things were held back: a changed main-library copy, and a file whose marker was removed. Under `--force` they were lost too.

The maintainer decided on this goal: no command of the tool loses text that a user edited in a managed file.

## Decision

1. A managed file is **edited** when its bytes differ from the hash recorded for it. A difference in line endings alone is not an edit. Where no hash is recorded, a file that differs from what will be written counts as edited, and so does a file that is about to be removed. A file that already holds the new content needs no copy.
2. An ordinary install must never save a file that nobody edited. Files that had no record of their own, such as the root `AGENTS.md`, now have their hash in the lockfile field `writtenHashes`.
3. Before an edited file is written over or deleted, it is copied to `.agents-universe-backup/<run>/<path from the root>`. The root is the workspace folder, or the home folder for a home install. `<run>` is the start time of the command in UTC; a second run in the same second gets its own folder.
4. The folder holds a `.gitignore` with `*`. It is written once and never changed. The tool never deletes, prunes or reads the copies.
5. This holds for every path that replaces or deletes a managed file, with and without `--force`: a new `add`, `init`, `update`, the switch between native and translated, the automatic move, files that a new version no longer has, `remove`, guard scripts, the main-library copies and the move of an install under the former name. Settings and MCP files are not covered: the tool only adds or takes out its own entries there.
6. What was held stays held without `--force`. With `--force` it is saved, then replaced or deleted.
7. A link in the place of a managed item is only unlinked. Nothing is saved for it, and its target is not touched.
8. **Save first.** When a save fails, that file is neither written nor deleted, and the command stops with exit code 1 and names the file and the reason. A backup folder that is a file, cannot be written, or is a link, wherever it leads, is refused before the first write, also with `--follow-links` ([ADR 0140](0140-project-installs-stay-inside-the-workspace.md)).
9. `add`, `init`, `update` and `remove` end with one list of the saved files and their copies, directly before the closing line. Nothing is printed when nothing was saved. A dry run writes nothing, not even the folder, and lists what would be saved.
10. A text of the user's stays theirs when an install moves, also when the move does not rewrite it. It is saved once, under the path it had. When two such texts need the same place in one run, the second copy ends in `.2`.
11. When a command stops after its first write, the recorded hashes of the files that it already wrote are brought up to date. The next run then does not take our own text for an edit.
12. Where `agents doctor` or a refusal says that a change will be written over, it also says that the version is saved first.

### Why the folder is outside `.claude/`

The install record `.claude/.agents-universe/` is deleted with the last bundle, and an emptied `.claude/` goes with it. A copy must outlive the install.

### Why save, not refuse or merge

- **Refuse**: every update would stop at the first edited file, and the user would have to use `--force`, which lost the text before.
- **Merge**: the tool would have to combine its own new text with the user's text in instructions for a model. It cannot check that the result still says what both meant.
- **Save**: the command does what it did before, and the user still has the text. A lasting change belongs in a file under a name of one's own.

## Consequences and limits

- The folder grows with each run that saves something. The user removes old copies. There is no restore command.
- An unusable backup folder stops `add`, `init`, `update` and `remove`, in a dry run too.
- A dry run does not list the saves of a few rare cases: the old `.agents/workflows` migration, the move from the sidecar to the main library, guard scripts under the former name in a move with `--force`, the Antigravity companion rules and legacy rule, the `generative_ui` rename, and in Cline installs the refresh of a parent Bundle on `add` and shadowed Skills. The real run still saves.
- Point 11 does not help when the process is killed, or when the copy of a whole folder fails partway. The next run can then hold a file of ours as edited; `--force` goes on.
- What is held is decided as before: a main-library copy whose line endings alone changed still counts as changed there. Nothing is saved for it.
- Installs made before this version have no recorded hash for the root `AGENTS.md` and for roles of harnesses without records. Such a file can be saved once although nobody edited it.
- An edited session guard script is left as it is. It is not written over or deleted, so it is not saved.
- Not tested on Windows.
