# ADR 0132: The project becomes agents-universe

- **Status**: Proposed, 2026-12-27. The maintainer decided the new name and that the rename comes before the agent factory moves to the cloud. How old installs are carried over is the orchestrating session's proposal, reviewed with this pull request.

## Context

The brand is "Agents Universe" since 2026-11-18, while the repository, the npm package, the command and the files on users' computers are still called agents-united. The npm name `agents-universe` is reserved since 2026-12-26 with a small package that starts the old one. An npm package cannot be renamed: a new one is published and the old one is marked as deprecated.

People have installs on their computers: a lockfile `agents-united.json`, the folder `.claude/.agents-united/`, guard scripts whose file names stand in their settings, and marker lines that prove which files are ours. A rename that forgets these would take our own files for the user's, refuse to update them, or leave old guards behind.

## Decision

1. **One name everywhere that is alive**: repository, package, command, texts, installed files, markers and variables say agents-universe.
2. **Historical records keep the old name**: earlier ADRs, plans, research, dated reports, the host library and the changelog. They describe what was true then.
3. **The old name is read, never written.** An install made under the old name is recognised by every command. A command that only reads leaves it as it is. A command that changes an install moves it to the new names and removes the old files that are ours and unedited. A file the user edited is kept and reported.
4. **The old names stand in one module**, so that support for them can be removed in one place later.
5. **The command `agents-united` keeps working** beside `agents-universe` and `agents`. When it goes is decided later.
6. **Old variables still count** when the new one is not set.
7. **Nothing is published by this change.** The first release under the new name, the deprecation of the old package and the connection between npm and GitHub are steps of their own, on the maintainer's word.

## How an old install is carried over

`src/core/carry-over.ts` runs before `add`, `update` or `remove` changes an old install. It moves only what the lockfile and the settings files show to be ours and needs no catalog, so a Bundle that no longer exists is moved too. If a file it would rewrite was edited by hand, it moves nothing and names the file; with `--force` the move goes ahead, the file still counts as edited, and the command then treats it as `--force` treats any edited file. It notes its moves in the new lockfile before the first one, writes the new files before it removes the old, and so a run that stops is finished by the next one. With an install under each name, the new one counts and the old one is left alone.

## Rejected

- Renaming only what people see and keeping the old names on disk: less risk today, but the old name would stay in every new install for good.
- Asking users to remove and install again: it loses their choices and leaves old guards in their settings.

## Consequences

- Positive: one name, and the cloud environment and the factory's new texts start with it.
- GitHub sends the old address on to the new one only while nobody creates a new repository under the old name.
- Links to the new address work only after the repository itself is renamed, so the rename comes right before the merge.
- With both packages installed globally npm reports a conflict, because both bring the command `agents`. The old one has to be removed first.
