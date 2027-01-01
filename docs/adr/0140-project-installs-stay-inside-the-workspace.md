# ADR 0140: Project installs stay inside the workspace folder

- **Status**: Proposed, 2026-12-29.
- **Governs**: `agents add`, `agents update`, `agents remove` and the session guard choice in a project.

## Context

A project install records what it wrote in `agents-universe.json`, and later commands work from that record. Host folders such as `.claude` can also be folder links. The commands had no single rule for how far a recorded path or a link may lead.

## Decision

1. In a project, these commands write, move and delete only inside the real workspace folder.
2. The lockfile is checked before it is used. An entry that cannot be used stops the command, and the message names the entry.
3. A folder link that leads out of the workspace stops the command, in a dry run too. The message lists each such link and where it leads.
4. `--follow-links` is for links the user made. It is given on the command line each time, and is never recorded or read from a file of the project.
5. A link in the place of one of our own files or Skill folders is replaced or unlinked, never followed.
6. A global install follows links as before, because its root is the user's own home folder.
7. An update leaves extra files in a Skill folder where they are, and keeps files the user edited unless `--force` is given.
8. The build drops spaces and comments, so `dist/cli.js` stays under the 1 MiB that the factory's review jobs allow. Since 2027-01-02 it also shortens identifiers, because the program had all but reached that limit. Function and class names are kept, so an error stack can still be read.

## Consequences

- A user whose `.claude` or `.agents` is a link to a folder outside the project adds `--follow-links` to each command.
- `agents doctor` reports a lockfile entry that cannot be used.
- A file that was edited can still stop a removal partway without `--force`, as before.
- Checked on Windows by the test suite and by hand with the built CLI. macOS was not tried.
