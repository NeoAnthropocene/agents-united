# Harnesses

A **harness** is the tool that runs the AI agents. Code and some documents call it a "host".

## The line-up

| Harness | Status |
| :--- | :--- |
| **Claude Code** | Works today (pilot) |
| **Codex**, **Antigravity**, **OpenCode**, **Grok** | TBA, in this order |
| **DeepSeek**, **Kimi** | TBA, after these four |

TBA means "to be announced". There is no date ([ADR 0141](adr/0141-claude-code-is-the-pilot-harness.md)).

`add`, `init` and `update --fanout` refuse a TBA harness. The command exits with code 1, writes nothing and names what works today (`-t claude`).

Services can already be set up: [`agents connect --host codex`](cli.md#agents-connect---host-codex) sets them up for Codex, which stays TBA.

For contributors, the unsupported [`--allow-tba-hosts`](cli.md#agents-add) lets through the TBA harnesses that already have install code; DeepSeek and Kimi have none.

### The native Codex package

`agents add software-engineering -t codex --allow-tba-hosts` installs it into a project ([ADR 0156](adr/0156-codex-gets-a-native-package.md)). It was seen working in two short, read-only sessions on Windows ([what was seen](../host-library/codex/observations/2027-01-01-codex-0.180.0-native-package.md)). Two more short sessions ran [the guards](#the-codex-guards). A team job that changes files, long sessions, Linux and macOS were not tried. Codex stays TBA.

| Place | What is in it |
| :--- | :--- |
| `.agents/skills/software-engineering-lead/` | The lead, as a Skill |
| `.agents/skills/` | The Bundle's Skills, without `role-session`, which needs the Claude desktop app |
| `.codex/agents/` | Four specialists, one `.toml` file each |
| `.codex/hooks.json` | One entry of ours for [the guards](#the-codex-guards); your hooks stay |
| `.codex/hooks/` | The guard script, `agents-universe-guard.cjs` |
| `.codex/.agents-universe/` | The program's record of this install |

- **Start it** in the project folder: `agents start software-engineering --host codex "Add user login with tests"`. The first message names the lead; without a task, the lead asks for one. In `codex` itself, name `$software-engineering-lead` in your first message. Options and exit code: [`agents start`](cli.md#agents-start).
- **Without `--host`**, Codex starts only where it is the only install of the Bundle, here and in your home folder. Only the current folder counts: an install in a folder above is named, and nothing starts.
- **It needs** Codex 0.180.0 or later.
- **A start is stopped** without Codex or a readable version of it, without the native package in this folder, with an unreadable record or `.codex/hooks.json`, without the lead's Skill, and when the guard script or its entry is missing, cut off or misplaced.
- **It is only said**, and Codex starts, when you edited the lead, a role, the guard script or its entry, a role is missing, or your `.codex/config.toml` switches hooks off. A guard script that is a link stops the start.
- **Your task waits for the guard.** Before a start, Codex is asked about our guard. The task is handed over when Codex reports it as [trusted](#the-codex-guards), or when the guard is switched off. Otherwise, also when Codex does not name it or does not answer, Codex starts without your task, and you are told why and what to do. Where the hooks file does not hold our entry as we install it, for example after you edited it, Codex also starts without your task, and you are told how to restore it. Where Codex would run the guard script of a folder above the project, one that you edited after its install is named and accepted; one that this program did not install there, or that is a link, a folder or cut off, keeps your task back while the guard is on.
- It is for one project and this Bundle only, not with `-g`, and not in one command with another harness.
- `--no-native` gives the earlier files instead (`AGENTS.md` and translated roles), which Copilot, Aider and Zed read. A project holds one or the other: remove the first before you add the second. An install that already has the earlier files stays on them.
- Your `AGENTS.md` and `.codex/config.toml` are not written. A file of yours in the way stops the command, as in [your own changes](safety.md#your-own-changes). So does a role file of yours that has the `name` of one of the four, also with `--force`.

#### The Codex guards

| The guard refuses | For whom |
| :--- | :--- |
| A forced push, a production deploy, a `.env` write and other [destructive commands](safety.md#what-the-guard-blocks), and a command too long to check | The lead and the four specialists. With `--session-guard`, every Codex session in the project |
| Starting an agent or giving one new work | The four specialists |
| A start without a role, or as `default`, `worker` or `explorer` | The lead |
| Commands and tools that do more than read | `code-reviewer`, `repo-index` |

The guard knows the lead by a sentence of its Skill in the session's own record, so a session that only reads that file counts too. Where that record cannot be read, the rules against destructive commands hold the session. It knows a specialist by its name: a role of yours with one of the four names is held too. `code-reviewer` and `repo-index` may read the resources of connected services.

The guard is no full lock; a reviewer's commands are checked against a list. In Codex itself it was seen refusing the lead, an ordinary session with `--session-guard`, `backend-architect` (for the words of a command that is itself harmless; no real forced push was tried) and `code-reviewer` (a command not on its list). The other refusals of the specialists, the two read-only ones included, only tests show (what was seen: [the guards](../host-library/codex/observations/2027-01-02-codex-0.180.0-guards.md), [the start](../host-library/codex/observations/2027-01-02-codex-0.180.0-start.md)). Node has to be on the PATH.

- **Trust them.** Codex runs a guard only after you trust it. Start `codex` in the project, choose "Review hooks" and trust the entry that names agents-universe-guard. Not "Trust all": that also trusts hooks we did not write. Later, use `/hooks`.
- **The switch.** `--session-guard` holds every Codex session in the project to the destructive rules, and `--no-session-guard` goes back. Switching needs no new trust. See [`agents add`](cli.md#agents-add).
- **Remove.** `agents remove` takes out our entry and script; your hooks stay. Hooks that you added after ours move up, and Codex may ask you to trust them again. After it, a command that still names our script is pointed out: Codex can refuse tool calls until you take it out.
- **Update.** `agents update` leaves a guard script that you edited. It leaves that script, repairs everything else, does not change the switch and says so. `--force` replaces it after saving a copy; it also takes every group of ours out of every event and puts our one entry at the end of `PreToolUse`, so hooks that you added after ours can move up here too. A cut-off script of ours is written again by a plain `agents update`. Where the record is missing, `agents add` takes over an unchanged script of the same version and keeps its switch, unless you choose another.
- **Everything is refused.** The guard could not run. Check that Node is on the PATH. Switch its entry off in `/hooks`. Or, in your own terminal, in the folder that the message names, run `agents update software-engineering -t codex --force`, or `agents remove software-engineering -t codex --force` (edited files are saved first). Then start Codex again. One more possible cause: Codex starts a background server of its own that can stay after you leave Codex, and it probably keeps the PATH of the terminal that started it (read in its source, not tried). To restart it, type `/daemon` in Codex and choose "Restart background server"; this may interrupt work in other chats.
- **Linked Git worktrees.** Codex takes the entry from the main checkout. If the worktree has its own `.codex/hooks/agents-universe-guard.cjs`, that copy runs, with its own switch; otherwise the main checkout's. So commit a change of the guard, or run the command in the worktree too.
- **Two installs in one checkout.** With installs in the top folder and in a subfolder, the script and the switch of the top folder count.
- **Share through Git.** Commit the whole install: `.codex/`, with `.codex/.agents-universe/` (the record), and `.agents/skills/`. Then `agents doctor`, `update` and `remove` work for your colleagues too. Look at `.codex/config.toml` first: that file is yours and may hold keys. Never commit `.codex/hooks.json` without `.codex/hooks/`: an entry without its script blocks a colleague who trusts it. Each person trusts for themselves.

## What is written where

The registry holds one **golden base**: agents, Skills, workflows, rules and the subagent contract. Each harness gets its own **native package** made from it.

By default, a Claude Code install has native roles, workflows and guards, and takes Skills and rules from the golden base. Files are copied to your machine; no AI model runs during an install.

**Translated copies**, the earlier method, rewrite a role file of the base into the harness's format. They remain for a transition behind `--no-native`. A role without a native file also gets one.

An install writes:

| Place | What is in it |
| :--- | :--- |
| `.claude/agents/` | The lead and specialists |
| `.claude/skills/` | Skills, with their `references/` and `scripts/` folders |
| `.claude/rules/` | Rules |
| `.claude/workflows/` | Dynamic workflows |
| `.claude/hooks/` | Guard scripts |
| `.claude/.agents-universe/` | The program's record of the install, one file: `agents-universe.json` |

The project is the recommended place. With `-g`, the files go into your home folder, for every project; this is for the rare case. You get a second folder, the **main library** `.agents/`, only with `--canonical-store` (or `--plugin`). It is a folder, not a harness.

Managed files are real copies, not links. They carry a marker, so `update`, `remove` and `doctor` know which files are theirs:

```html
<!-- managed-by: agents-universe | profile: claude-native | canonical: <source> | source: sha256:<hash> | do not edit -->
```

Edited files are covered in [your own changes](safety.md#your-own-changes).

A harness cannot take over every feature of the base one to one. Each gap is recorded in `registry/translation-ledger.json` as `mapped`, `approximated`, `degraded` or `unsupported`. `agents doctor --host claude` prints the entries for your install. See the [Host Primitive Matrix](host-primitive-matrix.md).

## Older installs

Only `remove` drops a harness that an install records.

### Existing installs

`agents update` moves a Claude Code install with translated copies and no recorded choice to the native package, and says so. It does this only when the whole install is updated and no file in it is [held](safety.md#your-own-changes). Otherwise all of it stays translated, and the command says why.

The move turns some Skills into [dynamic workflows](https://code.claude.com/docs/en/workflows) of the same name: `/workflow-implement`, `/workflow-review` and `/workflow-test` (and `/workflow-follow-pins` in `agent-factory`). They exist only while dynamic workflows are on in Claude Code. On Claude Pro they are off until you switch on "Dynamic workflows" in `/config`. `agents update --no-native` brings the Skills back.

Adding another Bundle to such an install keeps translated copies, so none is mixed.

`--native` and `--no-native` switch a whole install. A switch that names one Bundle of several is refused. With a held file, nothing changes and the command names the file. `add` and `init` refuse them when only some Bundles of an install would switch.

### Antigravity, Grok, OpenCode and Codex

You cannot add a new one. An existing install keeps working with `agents update`, `agents doctor`, `agents remove`, and `agents start` where a launcher exists (Antigravity, and Codex with [the native package](#the-native-codex-package)).

- `agents update <bundle> --fanout claude` adds the Claude Code files.
- `agents add` without `-t`, in a folder whose record names only TBA harnesses, stops and shows both commands (`-t claude`, or `--allow-tba-hosts` with the recorded target).
- Grok was formerly Cursor. The id `cursor` and the folder `.cursor/` stay; `-t grok` and `-t cursor` mean the same.

**Antigravity CLI.** On `agy` 1.2.13, `--agent <name>` did not load agents from the workspace. What worked was the desktop app: open the workspace and @-mention the lead's file in `.agents/agents/`. `agents start --host antigravity` prints that route when `agy` is missing.

### Cline

Cline is no longer supported.

- `agents remove <bundle>` removes a Cline install completely. It takes the Bundle out for every harness of the same install, so Claude Code files added beside Cline go too.
- `agents update` leaves the Cline copies as they are, says so with the remove command, and updates every other recorded harness.
- `agents doctor` gives one warning with the remove command. `agents doctor --host cline` only repeats it.
- `agents start` for Cline, `-t cline` and `--fanout cline` are refused. No option brings Cline back.
- `agents add` without `-t`, in a folder recorded for Cline only, stops and names both commands.

To go on with Claude Code, run `agents remove <bundle>`, then `agents add <bundle> -t claude`.

### Coming from agents-united

The project was called agents-united before. To move an install over:

1. If you installed the old package globally, remove it: `npm uninstall -g agents-united`. Both packages bring the command `agents`. An install made with links pointed into that package, so it looks broken until step 3.
2. [Install Agents Universe](../README.md#1-open-your-project).
3. Run `agents update --all` in each project with an install, and `agents update --all --global` for one in your home folder.

`agents doctor` says when an install uses the old name; `add`, `update` and `remove` move it to the new names, and reading commands leave it. If the move would change an installed file that you edited, the command stops, names the file and changes nothing. Restore the file, or run again with `--force`: `add` and `update` can then replace it, and `remove` deletes it. Your version is [saved first](safety.md#your-own-changes). The command `agents-united` still works for now.

## What was tested

- **Claude Code** was checked by hand: guards, delegation and the Windows PowerShell paths. The engineering team was checked in interactive sessions on Claude Code 2.1.288 on Windows.
- The Motion and Sound design roles were checked less: their definitions, a copy install in a Windows project, and short headless runs on 2.1.308.
- **Not checked:** the VS Code and IDE versions, macOS, Linux, the guards of those newer roles inside a real team, installing `full` as an end user, the home folder scope for those roles, and live media providers.
- **Antigravity** desktop app and `agy` 1.2.16 were checked in earlier work. That does not make it a choice today.
- Grok and OpenCode output, and the earlier Codex files (`--no-native`), exist in the code and are not verified.
- Running the contributor team `agent-factory` is not verified.

Notes on each harness are in [host-library](../host-library).
