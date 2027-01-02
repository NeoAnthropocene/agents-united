# Command reference

Run the program in your project folder. There are three ways, and in each the teams go into the project:

```bash
npx agents-universe add            # nothing to install first
npm install -g agents-universe     # gives you the command `agents`
npm install -D agents-universe     # dev dependency: one version for the whole team
```

This page writes `agents`. Without the global install, write `npx agents-universe` in its place. The screens do that for you: run through npx, they name the command as `npx agents-universe`.

`agents` alone opens a menu in a terminal, with what is installed and its health. Each choice runs one of these commands and names it. In a script, or with `CI` set, it prints what is installed and what to run next.

In the menu and in every command that asks, Esc goes one step back and Ctrl+C ends the command. Under the menu that brings you back to the menu. In the first question of a typed command, Esc ends it, and nothing is changed.

`--dry-run` on `add`, `start`, `connect`, `update` or `remove` previews and changes nothing. `update` and `start` understand the same short names as `add`. An unknown name is an error with exit code 1.

| Command | What it does |
| :--- | :--- |
| [`agents add [bundle...]`](#agents-add) | Add Bundles, agents, Skills or departments |
| [`agents list`, `agents find [query]`](#agents-list-and-agents-find) | Show and search the catalogue |
| [`agents update [bundle]`](#agents-update) | Update installed Bundles |
| [`agents remove [bundle]`](#agents-remove) | Remove only what the program installed |
| [`agents start <bundle> [prompt]`](#agents-start) | Start a team's lead in Claude Code or Codex |
| [`agents doctor`](#agents-doctor) | Show what is installed and check it |
| [`agents connect [services...]`](#agents-connect) | Add optional services (MCP servers) |
| [`agents init`](#agents-init) | Set up a project with a default Bundle |

## agents add

```bash
agents add                                      # menu
agents add software-engineering product-design  # several
agents add domain:engineering                   # a whole department
agents add frontend-engineering -g              # your home folder
```

With several names, all are checked first; one refusal installs none. If one fails while being written, the finished ones stay, the rest is not started, and the command that finishes the job is printed (exit code 1).

**Where and how**

| Option | Meaning |
| :--- | :--- |
| `-g, --global` | Install into your home folder (`~/.claude/`, or `~/.agents/` when there is a main library), for every project. The project is the recommended place; this is for the rare case |
| `-s, --symlink` | Link to the central registry cache (default). An install for Claude Code alone holds copies and no main library |
| `--copy` | Standalone copies you can edit offline |
| `-t, --target <hosts>` | Harness to set up. Default: `claude`. A TBA harness and `cline` are refused. A name that is not a harness is an error when nothing valid is left, else a warning |
| `--fanout <hosts>` | Also write the files for these harnesses. Today only `claude`, for example to add Claude Code files to an older install |
| `--allow-tba-hosts` | For contributors who build the next harnesses. Unsupported. Lets through a TBA harness that already has install code. Never brings Cline back |
| `--canonical-store` | Also keep the [`.agents/` main library](harnesses.md#what-is-written-where) |

**Claude Code extras**

| Option | Meaning |
| :--- | :--- |
| `--session-guard[=project\|local\|user]` | Also guard plain Claude sessions. See below |
| `--no-session-guard` | Leave it off |
| `--permission-preset[=verify\|build]` | Pre-approve a small fixed set of commands in `.claude/settings.local.json`. `verify` (default) covers `git status`, `diff`, `log` and `npx tsc --noEmit`, `npx vitest run`, `npx eslint`. `build` adds `npm install`, `run` and `test`, which run project code. Never implied by `-y`. Ignored with `-g` |
| `--no-permission-preset` | Turn the preset off |
| `--plugin` / `--no-plugin` | Also write the Claude plugin package for `claude --plugin-dir`. Recorded, so `update` keeps it |
| `--native` / `--no-native` | Native package (default) or [translated copies](harnesses.md#what-is-written-where). Switches a whole install and is recorded |

With `-t codex --allow-tba-hosts`, `software-engineering` installs the [native Codex package](harnesses.md#the-native-codex-package). `--no-native` gives the earlier Codex files instead. With `codex` as the only target it chooses only those files, and an install beside them keeps its method. There is no switch between the two: remove one before you add the other.

**The session guard for Codex** has the same words and defaults as for Claude Code: `--session-guard` and `--no-session-guard`; the menu has it on, `-y` alone leaves it off. Codex has one guard script in the project, so `local` and `user` do not exist. Without the switch the destructive rules hold the lead and the specialists; with it, every Codex session in the project. The guard knows the lead by a sentence of its Skill in the session's own record, so a session that only reads that file counts too; where that record cannot be read, the destructive rules hold the session. It knows a specialist by its name, so a role of yours with one of the four names is held too. See [the Codex guards](harnesses.md#the-codex-guards).

**The session guard for Claude Code** adds entries to a settings file, which run `agents-universe-session-guard.js` in a `hooks/` folder beside it. It blocks [what the role guards block](safety.md#what-the-guard-blocks). It also holds each installed lead to its team. Without it, a headless run has no team limit.

The default place is `.claude/settings.json`. With `-g` it is always `~/.claude/settings.json`. Your other settings are kept, and a file with invalid JSON is never rewritten.

`agents update --all --no-session-guard` removes the entries and the script; `--session-guard` puts them back. An entry or script that you edited is left and reported. Both act only on this project, or on the home folder with `-g`, and name the lockfile they changed and the ones they left. More in [Safety](safety.md#the-session-guard).

**Safety and control**

| Option | Meaning |
| :--- | :--- |
| `--mode <operational\|limited-operational\|brainstorming>` | Execution mode for [organization Bundles](organization-bundles.md#three-modes) |
| `--allow-missing-prereqs` | Kept for older scripts. Missing MCP servers or packages do not block an install |
| `--allow-under-construction` | Install a Bundle that is still being built |
| `-y, --yes` | Skip questions. Needed where nobody can be asked (without a terminal or with `CI` set): otherwise `add` and `remove` write nothing, name the command with `-y` and exit with 1 |
| `-f, --force` | Replace or delete [held files](safety.md#your-own-changes), and files of yours that are in the way. Your version is saved first. Also installs a Bundle that is still being built |
| `--follow-links` | Follow your folder links that lead outside the project, such as a linked `.claude`. Without it, `add`, `update` and `remove` stop and name the link. Not needed with `-g` |
| `--dry-run` | Preview without writing |

## agents init

Sets up the project folder and installs one Bundle. `-b, --bundle` names it (default `software-engineering`). It also takes `-s`, `--copy`, `-t`, `--allow-tba-hosts`, `--native`, `--no-native` and `--follow-links`.

## agents list and agents find

```bash
agents list                   # all Bundles, by department
agents list --json            # the raw manifest

agents find -c engineering    # filter by department
agents find gpu -t skill      # type: bundle, agent, skill, workflow
agents find qdrant -i --json  # -i: pick and install; --json: for scripts
```

## agents update

Brings installed Bundles up to date with the installed program.

```bash
agents update --all -y                              # everything
agents update software-engineering --fanout claude  # also (re)write the Claude Code files
agents update --all --no-native                     # stay on translated copies
```

- It writes over your edits in managed `.claude/` files and [saves your version first](safety.md#your-own-changes). It asks before it does. `-y` or `--all` skips the question. Without a terminal or with `CI` set, such a run writes nothing unless one of them is given; so does `agents update` with no name, which in a terminal asks what to update.
- A [held file](safety.md#your-own-changes) makes it skip the Bundle.
- Without `-g`, it reaches the installs in this project and also one in your home folder. With `-g`, only the home folder. The two session guard options act only on the scope you address.
- `-t claude` limits it to the Claude Code install. Where one record holds Claude Code and another harness, it refuses and names the command without `-t`. The same holds for `agents remove`.
- An older Claude Code install can [move to the native package](harnesses.md#existing-installs) during an update.
- A recorded Bundle or item that this release no longer has is not updated: its files stay, the others update, and `agents remove <name>` takes it out. By name it is refused. While there is one, `--native` and `--no-native` are refused.
- `--start` is not supported here or on `add`; use `agents start`.

`-y`, `-f`, `--follow-links`, `--allow-tba-hosts`, `--native` and `--no-native` work as for `add`.

## agents remove

```bash
agents remove                              # interactive
agents remove mobile-development -g -y     # home folder
```

It lists installed packages with their scope and removes only what the program installed. Managed files that you edited go too; your version is [saved first](safety.md#your-own-changes). Files that another installed Bundle needs are kept. Services added with `agents connect` stay.

It asks before it deletes. `-y` skips the question. Without a terminal or with `CI` set it deletes nothing unless `-y` is given. It also takes `-t`, `-f`, `--follow-links` and `--dry-run`.

## agents start

Starts the Bundle's lead in Claude Code, or in [Codex](harnesses.md#the-native-codex-package).

```bash
agents start software-engineering "Add user login with tests"
agents start software-engineering --host codex "Add user login with tests"
agents start software-engineering --dry-run     # print the command, launch nothing
```

| Option | Meaning |
| :--- | :--- |
| `--host <claude\|codex\|antigravity>` | Choose the harness. Default: read from the lockfile; for Codex see [when it starts without `--host`](harnesses.md#the-native-codex-package). `antigravity` is for [existing installs](harnesses.md#antigravity-grok-opencode-and-codex) |
| `-g, --global` | Use the home folder install |
| `--dry-run` | Print the plan and the arguments without launching |
| `--bg` | Run the session in the background (Claude Code) |
| `--teams` / `--no-teams` | Turn the experimental Agent Teams setup on or off (Claude Code). Default: on for organization Bundles, off for others. Set for that run only |
| `--plugin` | Pass `--plugin-dir` with the Bundle's plugin folder (Claude Code) |
| `--allow-addons` | Allow, for this session, the add-on installs that the lead recommends |

The harness is started with no shell, so your prompt text is never split or expanded. For Antigravity, `agy` is found on `PATH` or through `AGY_BIN_PATH`; Codex is found on `PATH` or through `CODEX_BIN_PATH`. A task that begins with "-" needs a space before it: `" - fix the login"`.

With Codex:

- Codex versions before 0.180.0 are refused.
- `-g`, `--headless`, `--bg`, `--teams`, `--no-teams`, `--plugin`, `--team` and `--allow-addons` are refused by name.
- Put the task in quotes. Extra words are refused, and so is a task too long for your system.
- Your task is handed over only when Codex reports our guard as trusted, or the guard is switched off. Otherwise Codex starts without it, and you are told why and what to do. See [the native Codex package](harnesses.md#the-native-codex-package).
- `--dry-run` runs the same checks, asks Codex about the guard too, and prints the program, the folder and the arguments, with the message that would really go: your task is in it only when it would be handed over. Otherwise Agents Universe does not print the task. But a single word directly after `agents start` is read as a Bundle name, and a wrong name is named in the answer; an unknown option is named too.
- No model, sandbox or approval options are passed on: use Codex's own settings.
- The command ends with Codex's exit code.

## agents doctor

Checks files, agent definitions, guards, the Claude Code version and MCP servers for every harness the install records, and names the next step.

```bash
agents doctor --host claude      # one harness only
agents doctor --no-repair        # report only, no question
```

- Issues give exit code 1, also where nothing is installed (for example an unreadable lockfile). Warnings alone give exit code 0, and the last line says how many things need attention.
- A Claude Code older than 2.1.295 is an error. Below it, the guards cannot block when they fail to run. Installs and starts still work.
- It lists the [workflows](adr/0016-workflows-to-skills-migration.md) of each Bundle, without the `workflow-` prefix, and how to start one. The record holds the same names under `bundleWorkflows`.
- A recorded Cline install gives one warning with the remove command. The exit code does not change.
- When updating the items it names would repair what was found, it asks once whether to run that update. The default is no. It first names edited files that would be replaced. It does not ask with `--no-repair`, without a terminal or with `CI` set, and never offers `--force`.
- `--host claude` also shows which features of the [golden base](harnesses.md#what-is-written-where) are missing or limited in Claude Code, and each missing MCP server with its command.
- `--host <id>` checks one harness. An unknown id is an error (exit code 1) that lists the valid ids. A TBA harness that is not installed says TBA and exits 0. An installed one is audited.
- A `--canonical-store` install counts as a Claude Code install. `.agents/` is a folder, not a harness.

## agents connect

```bash
agents connect                      # tick services in a list
agents connect context7 figma       # name them
agents connect context7 --dry-run   # show the commands, run nothing
agents connect context7 -g          # your home folder, for every project
```

For Claude Code, `agents connect` sets up only what you tick or type, through Claude Code's own commands. A key or a token is never written, asked for or printed.

Each service takes the first route the program has: a plugin from Claude Code's plugin directories, else its hosted address, else a local server at a tested version ([ADR 0148](adr/0148-services-come-through-claude-plugins-first.md)). Playwright, Chrome DevTools and MarkItDown are always local.

The command shows the exact `claude` commands and asks once. With names and `-y`, or with names and no terminal, it does not ask. Without names and without a terminal it only lists the services. A command that needs your key, such as for Stitch, is printed for you to run.

Afterwards, type `/reload-plugins --force` in an open session (plugins), or start Claude Code again (servers). Sign in through `/mcp` where asked. The GitHub plugin reads `GITHUB_PERSONAL_ACCESS_TOKEN` from your environment.

Limits:

- A claude.ai connector cannot be seen from outside a session; if you use one, leave that service out. The list shows a connector's link; only you can approve it.
- Translated role copies, the lead included, cannot use a plugin's tools. A plain `claude` session can. `agents update --native` moves them to the native package.
- A plugin that is switched off in `.claude/settings.local.json` stays off: switch it on there. Its marketplace chooses its version.
- In a project, Claude Code writes `.claude/settings.json` (plugins) and `.mcp.json` (servers). Both are shared with everyone who uses the repository.
- `agents remove` leaves the services in place. Take one away with `claude plugin uninstall <id> --scope project` or `claude mcp remove <name> --scope project` (with `-g`: `--scope user`).
- Windows is not tested. For Codex, see below.

### agents connect --host codex

```bash
agents connect --host codex                     # tick services in a list
agents connect --host codex context7 figma      # name them
agents connect --host codex context7 --dry-run  # show the commands, run nothing
```

Sets up services in Codex, through Codex's own commands. Codex is still TBA for `agents add`: no team is offered for it, and none is needed here ([ADR 0149](adr/0149-codex-gets-its-services-first-and-stays-tba.md)). Without `--host`, or with `--host claude`, the command works as above.

Each service takes the first route the program has: a plugin from OpenAI's catalogue (Figma, GitHub, Higgsfield), else from the publisher's own marketplace (Context7, Apify), else its hosted address (Firecrawl, Kling AI, ElevenLabs, Fish Audio), else a local server at a tested version (Playwright, Chrome DevTools, MarkItDown). Stitch and the image server take your key: what to add is printed, never run.

Codex adds services for you, in all your projects, in `~/.codex/config.toml` (or under `CODEX_HOME`); `-g` changes nothing. The command shows the commands and asks once. With names and `-y`, or with names and no terminal, it does not ask. Without names, where it cannot ask, it only lists the services.

- A hosted service opens your browser to sign in. Where nobody is at a terminal (without a terminal or with `CI` set), a hosted service is not run; its command is printed.
- A service that is set up already is left as it is, also one that appears while the question is open. A switched-off server is left off, and the command says where to switch it on.
- OpenAI's catalogue is there only after Codex was started once. Until then its services are not run.
- What counts is what Codex lists afterwards. If it cannot be read, the result says "Could not be confirmed": run the same command again.
- A chosen service that was not added, or an end that could not be confirmed, gives exit code 1. Without Codex on the computer, the command says how to get it and shows the commands it knows.

Afterwards, start a new Codex session. Sign in with `codex mcp login <name>`. With a ChatGPT account, Figma and GitHub can be apps under `/plugins` instead. Take a service away with `codex plugin remove <name>@<marketplace>` or `codex mcp remove <name>`.

Limits:

- A claude.ai connector is nothing that Codex can use: Codex has its own apps, and this command does not set them up.
- A plugin's version is its publisher's choice.
- Open faults of Codex: subagents [without the MCP tools](https://github.com/openai/codex/issues/16475) of the main session, and in the desktop app a plugin [whose MCP tools are absent](https://github.com/openai/codex/issues/38342).
- Tried with Codex CLI 0.180.0, signed out, on Linux only: no sign-in to a real service was finished and no tool was called. A ChatGPT sign-in, Windows and macOS were not tried.

## MCP servers

MCP servers are optional services that give roles more tools. Your harness's connectors, plugins and MCP configuration supply them.

- **Every lead** declares `context7`, `firecrawl` and `github`. Some specialists declare `context7` or `github`.
- **On Claude Code**, the leads and every specialist can see every server your session allows ([ADR 0112](adr/0112-the-leads-see-every-connected-server.md), [ADR 0155](adr/0155-every-specialist-sees-every-connected-server.md)). Translated copies list the servers under `mcpServers:`.
- **`agents doctor --host <host>`** lists declared servers that are not set up, with a command for each. Plain `agents doctor` shows one optional line. A server that a Bundle marks `optional: true` (such as `markitdown` and `stitch` in `digital-agency`) is not counted as missing. An installed plugin that is switched on counts as set up.
- **The `mcp-setup` Skill** (in `universal-skills`) lets a lead configure a server with you.
- An Antigravity install with `--native` also writes the declared servers that need no key into `.agents/mcp_config.json`.

## Commands for contributors

These only read. Passing does not mean useful, installable or tried live. Options: `agents <command> --help`.

| Command | What it checks |
| :--- | :--- |
| `agents factory-check` | A shared role definition and contract, with an optional Claude agent draft ([scope](../plans/033-slice-4-p2-record-design.md)) |
| `agents contract-check` | A shared definition and contract, without native inputs ([scope](../plans/033-slice-4-p3-contract-design.md)) |
| `agents skill-check` | One Skill folder, under the policy `agents-universe-original`, `private-owner` or `adapted-source` ([scope](../plans/033-slice-4-p8-skill-design.md)) |
| `agents rule-check --artifact <path>` | One canonical rule `.md` file ([scope](adr/0082-authoring-routes-for-rules-workflows-and-hooks.md)) |
| `agents workflow-check --artifact <path>` | One native Claude workflow script; it is parsed, never run, and run-time agent types are listed, not verified ([scope](adr/0082-authoring-routes-for-rules-workflows-and-hooks.md)) |
| `agents bundle-check` | One drafted Bundle proposal folder against one registry folder ([scope](adr/0067-claude-factory-realization-delivery.md)) |
