# Safety

There are two layers: rules that every role follows, and a guard, a script that Claude Code runs before a tool call.

## What the guard blocks

**Enforced by the managed guard hook (Claude Code):** a `PreToolUse` hook checks commands (`Bash`, `PowerShell`) and file writes (`Write`, `Edit`, `MultiEdit`, `NotebookEdit`). It blocks `git push --force` and `-f` (not `--force-with-lease`), `vercel --prod`, and writes to `.env` files (but not `.env.example`), whether the path comes in `file_path` (Write, Edit, MultiEdit) or `notebook_path` (NotebookEdit), or a shell `>` or `>>` redirect to a `.env` path the guard recognises in the command text; `cp`, `mv` and `tee` to `.env` are not seen.

It also blocks the common forms of destructive shell commands:

| Blocked | Examples |
| :--- | :--- |
| Recursive delete of a root, home or project folder | `rm -rf /`, `rm -rf .`, `rm -rf ~`, `Remove-Item -Recurse -Force C:\` |
| Privilege escalation | `sudo`, `runas`, `Start-Process -Verb RunAs` |
| Shutdown and reboot | `shutdown`, `reboot` |
| Disk formatting | `mkfs`, `format C:` |
| Cloud resource-group, project or account deletion | `az group delete`, `gcloud projects delete`, closing an AWS account |

`rm -rf node_modules` and `rm -rf dist` still work. A tool call whose input the guard cannot read is blocked too.

The block message says what was blocked. If you mean it, run the command yourself in your own terminal.

**The guard is a seat belt, not a wall.** It reads only the text of a command, so it does not see variables, aliases, interpreters, encoded commands, or scripts that are written to a file and then run.

**Read-only roles**, such as `code-reviewer` and `repo-index`, have a stricter guard of their own instead. It blocks shell commands, file writes and tools that would hand work or output to someone else.

The guard needs Claude Code 2.1.295 or later, where a guard that cannot run blocks the call. On older versions [`agents doctor`](cli.md#agents-doctor) reports an error; installs and starts still work. The hook runs without a shell, so it is the same on Windows, macOS and Linux.

To check that it fires, follow [Testing the guard](guard-testing.md). Do not just ask the model: that tests the model, not the hook.

## When a guard runs

- A role's own guard is a hook in the role's file. It runs when the role works as a subagent or as the main session of `claude --agent <role>`. It does not run for an Agent Teams teammate (a teammate does not run its own role file's guard), and for a project install it does not run until you have trusted that exact folder, which a headless `claude -p` run never does (a role installed globally, in `~/.claude/agents`, does not need that step). Add `--session-guard` at install time to cover those cases and plain `claude` sessions too: it writes the guard into your settings, and settings hooks run for teammates, in `claude -p`, and in plain sessions.

## The session guard

The session guard matches the same tools as the role guards. It runs a script file:

```text
.claude/hooks/agents-universe-session-guard.js
```

| You want to | Command |
| :--- | :--- |
| Turn it on | `agents update --all --session-guard` |
| Repair the install | `agents update --all` |
| Remove it | `agents update --all --no-session-guard` |

`--session-guard` also takes `project` (`.claude/settings.json`), `local` (`.claude/settings.local.json`) or `user` (`~/.claude/settings.json`). For a global install add `--global`; its guard is always in the user file. [`agents add`](cli.md#agents-add) has the same option.

### What happens to the files

- `agents update` re-creates a missing script, and renews a guard from an earlier version (`agents doctor` shows it as outdated). It also renews the user file's entry after your home folder moved.
- A script that you edited, a folder in its place or an unreadable file is left and reported (`script-modified`). No entry is written until you delete or restore it.
- Removing the guard, or the last Bundle, deletes the entries and the script. Project and local settings share one script, which stays while the other file uses it.
- The settings file is rewritten as JSON. Your entries, indent, key order, line endings and BOM are kept; compact layout, some spellings of strings and numbers, and mixed line endings are not. An empty file is written into. Invalid JSON is never touched.

### Share a team through Git

Commit the whole `.claude/` folder, with `.claude/.agents-universe/` (the record of the install) and `.claude/hooks/` (the guard scripts). Then `agents doctor`, `update` and `remove` work for your colleagues too. Do not commit `.claude/settings.local.json`: it holds your own settings. The backup folder `.agents-universe-backup/` keeps itself out of Git.

On Windows, Git can change the line ends of the files, and `agents doctor` then calls them changed. Add this line to `.gitattributes` before the first commit:

```text
.claude/** -text
```

If you commit `.claude/settings.json` with the guard, commit the scripts in `.claude/hooks/` too. A teammate or CI machine without Node, or without the script, is then blocked on every guarded call and sees only Claude Code's own error. This is on purpose. Use `--session-guard local` to avoid it: Git usually ignores that settings file, and a script without its entry does nothing.

### Repair and removal

When the guard cannot do its work (unreadable input, or an error in the script), it blocks the call. Its message names the repair and the removal command.

1. Run one in your own terminal. The session's shell calls are blocked.
2. For a guard in `~/.claude/settings.json`, the message names both forms: with `--global` for a global install, and without it, run from the project's folder, for a project install. `agents doctor` shows the commands and the folder.

No message appears when the script is missing, `node` cannot start, or the hook times out or is killed. `agents doctor` reports a missing script (`script-missing`) and shows the commands.

The commands do less in these cases:

| Case | What happens |
| :--- | :--- |
| A package has a [held file](#your-own-changes) | Repair skips it and says so. Removal still removes the guard |
| You edited a guard entry by hand | It stays, and both commands report it |
| The settings file is not valid JSON | It is never rewritten |
| The script is not ours (edited, a folder, unreadable) | Repair writes nothing. Removal leaves the file and says so |
| You move the guard with `--session-guard <where>` | The new file is written first. If it cannot hold our entries and script, the move is refused |

A refused move leaves the old file, script and record as they were, and says why. A missing script that the old entries run is created again. If removing the old entries fails, the output names the file that still holds them.

**Without a working command:**

1. Delete the hook entries that run `agents-universe-session-guard.js` from `.claude/settings.json` or `.claude/settings.local.json` of the project, or from `settings.json` in the `.claude` folder of your home directory.
2. Delete that script in the `hooks` folder beside the settings file.

`agents doctor` names the exact files. After deleting a project entry by hand, the next `agents update` writes it back. To keep it off, run the removal command.

### The shared user settings file

The global install and every project that records a guard in `~/.claude/settings.json` share it. The guard does not count who uses it.

- A plain `agents add` or `agents update` never puts back a guard that is gone from this file, because someone may have removed it on purpose. A project or local file does get it back.
- `agents doctor` reports it as missing. Put it back with `agents update --all --session-guard user` (with `--global` for the global install).
- A guard that is there but outdated is renewed.

### The leads' team limit

`--session-guard` also holds each installed lead to its team, in headless runs too. It is a second entry and script, `agents-universe-session-team-guard.js`.

In the user file, `~/.claude/hooks/agents-universe-session-team-guard.owners.json` records which install uses which lead. An install gives up only its own leads, and the limit goes with the last one. It stays:

| What stays | When |
| :--- | :--- |
| A lead | Another install uses it, even one whose folder you deleted or moved by hand |
| A lead | Nothing records who uses it: an earlier version wrote it, the owners file was deleted, or it was installed while the script was edited |
| The whole limit | The script was edited by hand, the settings or owners file cannot be read, or the script is missing and may still be needed |
| An entry | You edited it, also after the last lead |

A missing script can make Claude Code refuse every `Agent`, `Task` and `Workflow` call. Run `agents update --all --session-guard user` (with `--global` for the global install) from an install that uses the limit.

To remove a leftover that no install needs, delete the hook entry that runs `agents-universe-session-team-guard.js` from `~/.claude/settings.json`, then delete that script and the owners file in `~/.claude/hooks/`. This removes every lead's limit. An install that still needs it writes it again with the command above.

## Your own changes

The files that Agents Universe writes are managed. A managed file is **edited** when you changed its content. Line endings alone (CRLF or LF) do not count.

**Before a command replaces or deletes an edited file, it saves a copy:**

```text
.agents-universe-backup/<date-time>/<same path as the file>
```

- The folder is in your project, or in your home folder for a `-g` install. Git ignores it.
- Agents Universe never deletes a copy.
- The command lists each saved file and its copy at the end. With `--dry-run` it writes nothing and lists what it would save; a few rare moves are [missing from that list](adr/0142-edited-files-are-saved-before-they-are-replaced-or-deleted.md#consequences-and-limits).

[`agents update`](cli.md#agents-update) writes over an edit in a `.claude/` file that still has its managed marker, also without `--force`. [`agents remove`](cli.md#agents-remove) deletes such a file, and `agents add` and `agents init` can replace it. `agents doctor` names it before you update.

A file that was **never ours** stops `add`, `init` and `update` before anything is written, also in a dry run. They name every such file and end with exit code 1. Move or rename the files, or use `--force`: they are saved first, then replaced.

Two things are **held**: a changed file in the `.agents/` main library, and a managed file whose marker line you removed. `update` then skips every Bundle that uses the file, and `remove` refuses. A refused removal can already have deleted unchanged files. With `--force`, your version is saved and the file is replaced or deleted.

**To keep a change,** put it in a file under a name of your own: `CLAUDE.md`, a rule in `.claude/rules/`, or your own agent or Skill (copy a managed one, rename it and delete the marker line). `update` and `remove` leave these alone. Text copied back into a managed file is an edit again.

**Not saved:**

- Settings and MCP files, such as `.claude/settings.json` or `.mcp.json`. Agents Universe only adds or takes out its own entries.
- An edited session guard script. It is left as it is.
- A link that you put in place of a managed file or folder. Only the link is removed, not its target.

**When a copy cannot be saved,** the command stops with exit code 1 and names the file and the reason. That file is unchanged; earlier files may be changed. Fix the cause and run it again. If `.agents-universe-backup` is a file, a link or cannot be written, nothing is changed.

## Rules every role follows

These are written instructions to the model, not a guard:

- **Protected branches:** no direct commits to `main`, `master`, `production` or `release/*`.
- **No force pushes:** `git push --force` and `git push -f` are never allowed.
- **Secrets:** `.env` files, API keys and tokens are kept out of commits and output.

Some specialists have more of their own, such as scale-to-zero limits for GPU work (60 to 300 seconds) and masking personal data before embedding or fine-tuning.

Each role gets only the tools it needs.

## Publishing pages

**Publishing pages (Claude Code):** the roles that make documents (the design roles, the creative and marketing specialists, business and research analysis, and their leads) can publish a prototype, a deck or a one-pager as a private page on your claude.ai account, where your plan and the session allow it, to review in a browser (a design canvas or a deck you can also edit there). The lead asks you before each new page, unless your own request names the deliverable and says to publish it as a page on your claude.ai account: then it does not ask again for that one page. An update of a page you already approved needs no new question. Nothing is shared for you: sharing is your own act in the browser. A `/design` or `/slides` command that you type to a role directly, with its brief, is your go-ahead for that one page; a second page or a page of another type from the same request is new. Besides a design canvas and a deck, a role can publish a design system, a doc, a sheet, a whiteboard or a data page, each for the roles whose deliverables it fits; each is a new page with its own go-ahead. A deliverable that is itself a working HTML page is published as an HTML page that equals your project files, with the same go-ahead as any page (ADR 0078).

- **3D Builds:** the 3D designer can make an object to print, cut or build as a private Claude 3D Builds page, where your account lists that type. It is a beta on Pro, Max and Ultra plans and counts toward your plan's limits.
- **Docs and sheets** are written through the `claude.ai Claude Docs` connector. Where it is missing, the role keeps the files and says there is no page.
- **Turn it off** with `"enableArtifact": false` in your Claude Code settings, or add `Artifact` to `permissions.deny`. To turn off only docs and sheets, switch off the `claude.ai Claude Docs` connector for the project with the `/mcp` toggle.
