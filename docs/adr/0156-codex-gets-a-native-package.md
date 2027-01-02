# ADR 0156: Codex gets a native package, built in slices from the golden base

- **Status**: Accepted, 2027-01-01, by the maintainer, who merged it (PR 543). Amended below.
- **Builds on**: [ADR 0141](0141-claude-code-is-the-pilot-harness.md) (Codex is next after Claude Code and is TBA).
- **Changes in part**: [ADR 0149](0149-codex-gets-its-services-first-and-stays-tba.md), decision 1: "no role or Skill is written for it". Point 8 limits its decision 3, "Codex has no project option".

## Context

ADR 0141 wants one golden base and a native package per harness. ADR 0149 gave Codex its services and nothing else. A study of Codex's documentation and source followed on 2027-01-01. No Codex session was run for it. Six test sessions followed the same day, on native Windows with 0.180.0. [The record](../../host-library/codex/observations/2027-01-01-codex-0.180.0-specialists-lead-and-guards.md) says what they showed. Most points were seen once or twice, so they are evidence and no promise.

## Decision

1. **Codex gets a native package made from the golden base, built in slices.** It stays TBA, refused without `--allow-tba-hosts`, until point 9 is met. The package will hold no translated copy. Codex installs that exist already keep working as ADR 0141, decision 6, says.
2. **First `software-engineering`, then `deep-research`.** The first is marked stable and its five roles are already native for two harnesses, so differences are easy to see. The second is small and has no scripted workflow, but its roles are mostly read-only, which Codex cannot lock.
3. **The lead is a Skill that our launcher names in the first message.** No documented way to start a session as a custom role was found in the pages read. `AGENTS.md` belongs to the user, and specialists seem to get it too (one session, known only from what the lead relayed). A test lead made this way worked in two sessions of three short prompts each. A long session was not tried. We do not write the user's `AGENTS.md` or `config.toml`. The way back is `developer_instructions` in a separate Codex profile, which would be a new decision.
4. **Where the parts go:**
   - Specialists: `.codex/agents/*.toml`, with the golden text word for word.
   - Skills: `.agents/skills`. Since 0.176.0 the model's first list of Skills holds names and locations only by default, no descriptions (Skills page). So a Skill's name has to say its job, or the lead's or the role's text names the Skill.
   - Guards: `.codex/hooks.json`, as single recorded entries, never by a marker inside a user's file. It is the one user file that we add to:
     - The user's entries stay as they are and in their order.
     - `remove` takes out only our recorded entries. A file that we created and that holds nothing else afterwards goes away.
     - When the file is no valid JSON, the install stops, names the file and writes nothing.
5. **"Read-only" on Codex is instructions plus a guard, and we say openly that it is no lock.** A role file cannot change sandbox, approvals or MCP servers: these "don't override the parent configuration" (subagents page). The guard cannot simply refuse the shell: no page read names another tool that reads or searches text files, so a reviewer without a shell could probably not read code. For the same reason `features.shell_tool = false` is no answer. So the guard has to judge each command, and what is sent to a program that already runs (`write_stdin`) does not pass it again (hooks page). A guard can tell roles apart: the same kind of edit was allowed for the main session and refused for a specialist (seen once). A specialist also wrote a file through the shell and not with the edit tool, so a role's guard has to judge both. A guard on a read-only role was not seen, because the test role declined to write by itself. Approvals are no lock either. The 0.180.0 release note sends the approvals of eligible `workspace-write` sessions to an automatic reviewer by default, and a 0.175.0 entry says it of eligible OpenAI sessions, while the Auto-review page and the config reference say that the CLI asks the user unless it is configured otherwise. We build on neither.
6. **We never claim a guard works when we cannot tell.** A project hook runs only after the user trusted its exact definition, and a changed definition is skipped until trusted again (hooks page). For a changed script behind the same definition the page promises a new review only for hooks of a plugin. In two headless sessions a changed script of a project hook ran without new trust, so `agents doctor` has to compare the script with the recorded one. Trust in the folder is not trust in the hooks. After the first, Codex shows a screen "Hooks need review". Once "Continue without trusting (hooks won't run)" was preselected, so Enter meant no guards; another time it was "Review hooks" (both told by whoever sat it, no saved screen). We do not count on either. The launcher therefore tells the user before the first start, and `agents doctor` never takes the one for the other. A trusted guard can still be off: the user can disable one hook in `/hooks` or all with `hooks = false` under `[features]`, and a managed `allow_managed_hooks_only = true` skips project hooks (hooks page). A guard is to block when it fails, by `onFailure: "block"`. The source is the 0.173.0 release note. The library's hooks page does not name it. It was seen to block once, for a hook that ended with exit code 1; the same failure without it let the command run, once, and neither the events nor stderr of that headless session named the failure. A guard has to use the tool names that a hook really gets: a start arrives as `collaborationspawn_agent`, and our test guard, which looked for the documented names `spawn_agent` and `Agent`, let a forbidden start through until it was corrected. A specialist can also get a new task without a new start (`collaborationfollowup_task`), so a guard on starts alone does not see all work that is handed out. Whether a matcher `spawn_agent` or `Agent` catches a start was not tried.
7. **Tests of guards use a checkout of their own.** In a linked Git worktree Codex can read a project's hooks from the matching folder of the main checkout (hooks page). A guard changed in a worktree may not be the one that runs there.
8. **Scope of the first package:**
   - Project installs only at first. The lowest Codex version is 0.180.0.
   - Services stay with `agents connect --host codex` (ADR 0149), for the user and not for the project. Codex documents MCP servers in a trusted project's `config.toml` (`extend/mcp` page), but we do not write that file. The sentence "Codex has no project option" in ADR 0149 holds for its commands, not for that file.
   - The agent factory stays on Claude Code.
   - Copilot, Aider and Zed share the old `AGENTS.md` row with Codex in the code. They get nothing from this package.
9. **Codex may leave TBA when all of this holds**, each shown by a file, a test or a session record:
   1. `agents add software-engineering -t codex` works without the switch, in an empty project and in one with its own `AGENTS.md`, `.codex/` and `.agents/`. The user's files are unchanged, byte for byte, except `.codex/hooks.json`, where only our recorded entries are added.
   2. `update` and `remove` work, and `remove` leaves nothing of ours.
   3. All five roles carry the golden text word for word. No translated copy is installed.
   4. In two real tasks the lead shows a plan, starts at least two specialists by name, and delivers work whose tests pass.
   5. In a real session every guard refused its forbidden action, from the lead and from a specialist. Where a guard cannot, the documents say so plainly.
   6. `agents doctor` never reports a guard as working when it cannot tell whether the user trusted it and it is switched on.
   7. A specialist reached a connected service, or the limit is documented.
   8. Items 4 to 7 were seen on native Windows, and the install tests are green on Windows and Linux.
   9. The Claude Code tests are green, and this work left its installed files unchanged.
   10. The maintainer used it once and says yes.

**Open:**

- Whether native Windows is enough or WSL is needed too. It is decided at the last slice.

## Consequences

- Claude Code's files and behaviour do not change. Its tests stay green in every slice.
- The terminal screens, made by another team, need to show the trust state of the project and of the guards.
- The limits on roles are weaker than on Claude Code, and the documents have to say it.

## Not seen yet

The work was to stop if specialists were not started by name, because then there is no native team. That is not the case: the six sessions of the first record show 12 starts by name, and a later one with the installed package two more.

Only a session can show these, and none has yet:

- whether the lead remains the lead through a long session or after a compaction;
- whether a guard holds a read-only role, in its shell commands too (seen once since, for one command: see the last amendment);
- whether a matcher `spawn_agent` or `Agent` catches the start of a specialist;
- whether a guard blocks when it fails in another way than with exit code 1, for example by a timeout or a missing script;
- whether a specialist reaches a connected service other than a project's own server;
- who reviews an approval in a CLI session without a setting for it;
- whether the installed team delivers work that changes files: in no session with the package was it asked to.

The page quotes come from the documentation library as refreshed on 2027-01-01, with release notes up to Codex CLI 0.180.0. The pages do not say which release each of them describes.

## Amendment, 2027-01-01: the installer

Added with the installer. Merging it is the maintainer's acceptance.

- **One of our names is taken.** At a path where we would write, a file that is not ours stops the command: nothing changes and the file is named. A file with exactly our text is accepted. `--force` saves the user's file in `.agents-universe-backup/` first, then writes ours. Another file in `.codex/agents/` whose `name` is one of our roles stops the command too, also with `--force`, because that file is not in our place. A `.toml` file there that cannot be read or understood is left as it is and named, and the install goes on.
- **The lead's name** is `software-engineering-lead`. It says the job and matches the Bundle's name.
- **An own record** in `.codex/.agents-universe/`. With the record in `.agents/`, adding Codex would move a Claude Code record there and write a library. With its own, Claude's record never moves ([ADR 0153](0153-a-claude-install-keeps-only-its-record.md)).
- **`-t codex` is the native package.** `--no-native` gives the earlier files, which Copilot, Aider and Zed read. A project holds one or the other, and an install that already has the earlier files stays on them.
- **`.agents/skills` beside an Antigravity install.** A Skill that the Codex record names is a real copy, not a link. Whoever writes a shared Skill brings both records up to date. `remove` leaves a file that the other record names.
- **`role-session` is left out**: it needs the Claude desktop app.
- **A run that fails puts back what stood there before.** What it cannot put back, the error names. A command over two installs takes back only the part that failed, and says so.
- **Seen with the installed package** in two headless, read-only sessions on native Windows ([record](../../host-library/codex/observations/2027-01-01-codex-0.180.0-native-package.md)): Codex accepted the files without a message, the lead started `code-reviewer` and `repo-index` by name, and beside an Antigravity install every Skill was listed once (the list is the model's own word). Point 9 is not met by this.

## Amendment, 2027-01-02: the guards

Added with the guards. Merging it is the maintainer's acceptance. Two sessions have shown a part of it, named in the last point. The source cited is Codex's, at `rust-v0.180.0`.

- **One entry, one script, three rules** (destructive commands, team, read-only): the user trusts one thing. The command line in the entry never changes, because trust is tied to it. A changed script runs without new trust, so `agents doctor` compares it.
- **Who the destructive rule holds.** Our four specialists and a session with our lead; with `--session-guard`, every session. The maintainer decided this as on Claude Code. The choice stands in the script's first line and in the record, so switching asks for no new trust. Whom it holds, it also refuses a command too long to check.
- **The lead** is known by one sentence of its Skill in the session's transcript, looked for only when a rule needs it. If the transcript cannot be read, the destructive rule refuses and the team rule passes: a refused start would stop ordinary work.
- **Team.** Our specialists start no agent and give no agent new work. Our lead starts no agent without a role, or as `default`, `worker` or `explorer`. Every other name passes, and without our lead no start of the main session or of the user's own roles is refused.
- **Read-only is a list of what is allowed**, for `code-reviewer` and `repo-index`. A list of forbidden commands would let changes pass that nobody sees. On Windows a command has to pass as PowerShell and as Bash. Tests and scripts go to the lead. The guard is no full lock; a reviewer's commands are checked against a list.
- **Connected services** are judged as on Claude Code (ADR 0155). The two read-only roles may also use Codex's own tools that only read or wait, among them the ones that read the resources of connected services.
- **Two installs in one checkout.** The entry runs one script: the script of the top folder counts, with its switch. Outside Git, the nearest.
- **Our group is the last in `PreToolUse`.** The trust key holds the group number and the handler number (`codex-rs/hooks/src/engine/discovery.rs`, line 891), so an install leaves the user's hooks their trust. Where hooks that the user added after ours move up, at a removal or a forced update, the command says that Codex may ask again. `remove` takes back unchanged groups of ours only, with `--force` every group of ours, and the file returns byte for byte where nobody changed it since.
- **A linked worktree** takes the entry from the main checkout (`codex-rs/config/src/loader/worktree_hooks_tests.rs`). If the worktree has its own guard script, that copy runs, with its own switch; otherwise the main checkout's.
- **Inline hooks in `.codex/config.toml`.** We install into `hooks.json` all the same and say in one line that Codex loads both and warns. We do not write `config.toml`.
- **A guard that cannot run blocks** (`onFailure: "block"`), so a broken guard stops every tool call in the project. An empty or cut-off script counts as broken: the entry asks for a value that only the whole script gives. The ways out: check that Node is on the PATH; switch the entry off in `/hooks`; or, in your own terminal in the project folder, run `agents update software-engineering -t codex --force`, or `agents remove software-engineering -t codex --force` (edited files are saved first). Then start Codex again.
- **`agents doctor`** says whether the script and the entry are there and unchanged, and that it cannot see the trust. It never says a guard works.
- **Seen in two headless sessions** on native Windows ([record](../../host-library/codex/observations/2027-01-02-codex-0.180.0-guards.md)): the guard refused the lead's forced push and its start without a role, and a forced push in an ordinary session with `--session-guard`. The user's trusted hooks stayed trusted, and the switch asked for no new trust, also at an interactive start. Not seen: a refusal of a specialist or of a read-only role. They did not try, by their own role text, so only tests show those rules. Point 9.5 is not met by this. A later session saw refusals of specialists: see the next amendment.

## Amendment, 2027-01-02: the start command

Added with `agents start --host codex`. Merging it is the maintainer's acceptance. Four sessions showed a part of it, named in the last points. "Read in its source" means Codex's source at `rust-v0.180.0`, not run.

- **The command** is `codex` with one first message, in the project folder, with the environment unchanged and no shell. The message is `$software-engineering-lead`, an empty line and the task as we received it, when it is handed over (below); without a task it is "I have not named a task yet. Ask me what to work on, and run nothing before I answer." The last words are a request, not a lock. It always begins with `$`, so no task becomes a subcommand or an option. A line break ends the Skill's name.
- **Which install starts.** `--host codex` always means Codex. Without `--host`, Codex starts only where it is the only install of that Bundle, here and in the home folder, so nobody who starts Claude Code today sees a change. Only the current folder counts, as in every command: an install in a folder above is named and the command stops. A linked worktree starts if it holds the install.
- **`--allow-tba-hosts` is not needed.** It guards writing an install, and `start` writes nothing (ADR 0141).
- **Never passed to the session:** model, effort, approval, sandbox, trust, profile, `-c` and `--no-daemon`, and there is no way to add them. They stay the user's own Codex settings; whoever wants another one starts `codex` and names the lead. Refused by name are `-g` (there is no home install), `--headless` (nobody could answer the trust question), `--bg`, `--teams`, `--no-teams`, `--plugin`, `--team` and `--allow-addons`. `--host` given twice is refused, for every harness.
- **What stops a start** (exit code 1): Codex not found, or a Windows `.cmd` shim that cannot be read; a version older than 0.180.0, or one that cannot be read (only a line `codex-cli <version>` counts), since an unrecognised program must not get the task; no native package in this folder; the record or `hooks.json` unreadable; the lead's Skill missing; the guard script or its entry missing, cut off or misplaced. In the last cases the team or its guard would not be there as installed.
- **What is only said:** an edited lead, role or script and a missing role, because the files are the user's to change; hooks switched off in the user's `.codex/config.toml`, which we do not write. A guard entry that the user edited is also only said; a guard script that is a link stops the start.
- **The task is handed over only when Codex itself says that our guard is trusted and enabled**, or when the guard is switched off by the user. Hooks off in the project's `.codex/config.toml` counts as the user's switch, also before the folder is trusted. Codex sends the first message of the command line without waiting for the user's answer about the hooks, so the trust has to be there before. `hooks/list` of Codex's app server names the trust. We ask it before the start, without a model turn, with a limit of 5 seconds, and with `-c features.plugins=false` for the question only (it keeps the question from syncing plugins; read in its source). Our entry has to be reported as often as the hooks file holds it.
- **The script that would run.** Where the entry would run the guard script of a folder above the project, that script is checked by that folder's record, unless the guard is off or no usable answer came. One edited after the install is named and accepted. With no record of ours, or as a link, a folder or cut off, the task is kept back.
- **When the task is kept back.** The guard is not trusted, Codex does not name it, or no usable answer came. Codex then gets the message of a start without a task, and we say why, to choose "Review hooks" and trust the entry that names agents-universe-guard, and not "Trust all". The task is also kept back where the hooks file that Codex reads does not hold our guard as we install it, for example after the user edited the entry; we then say how to restore it.
- **What we claim.** For trust we say only "Codex reports". Nothing protects against a change between the question and the start.
- **`agents doctor`** could ask the same way later; in this slice it still does not see the trust.
- **Exit code and Ctrl+C.** While Codex runs we ignore Ctrl+C, which reaches Codex too, and hand on SIGTERM and SIGHUP. We end with Codex's code, or 128 plus the signal number. No process of ours stays.
- **The background server stays Codex's own matter.** Plain `codex` starts one by itself, and we neither stop it nor keep it from starting. It probably keeps the PATH of the terminal that started it (read in its source); [the guide](../harnesses.md#the-codex-guards) names this under a guard that cannot run.
- **Seen in four sessions** on native Windows ([record](../../host-library/codex/observations/2027-01-02-codex-0.180.0-start.md)). With the start before this rule, the first message went while the list of hooks was open, and a step that the guard refuses ran. With the rule, a folder that Codex did not trust got the message without a task. The lead then read a little before the trust (the message did not yet ask it to wait). After the trust the next start handed over the whole task, and the guard refused the step in the first turn. With the message that asks it to wait, the lead asked for the task and showed no command: one session, seen on the screen only.
- **Point 9.5** is now seen for the lead and for specialists: `backend-architect` was refused for the words of a command that is itself harmless (no real forced push was tried), and `code-reviewer` a command that is not on its list. No session has shown the other refusals of the specialists.
