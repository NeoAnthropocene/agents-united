# ADR 0156: Codex gets a native package, built in slices from the golden base

- **Status**: Proposed, 2027-01-01. Merging it is the maintainer's acceptance.
- **Builds on**: [ADR 0141](0141-claude-code-is-the-pilot-harness.md) (Codex is next after Claude Code and is TBA).
- **Changes in part**: [ADR 0149](0149-codex-gets-its-services-first-and-stays-tba.md), decision 1: "no role or Skill is written for it". Point 8 limits its decision 3, "Codex has no project option".

## Context

ADR 0141 wants one golden base and a native package per harness. ADR 0149 gave Codex its services and nothing else. A study of Codex's documentation and source followed on 2027-01-01. No Codex session was run for it.

## Decision

1. **Codex gets a native package made from the golden base, built in slices.** It stays TBA, refused without `--allow-tba-hosts`, until point 9 is met. The package will hold no translated copy. Codex installs that exist already keep working as ADR 0141, decision 6, says.
2. **First `software-engineering`, then `deep-research`.** The first is marked stable and its five roles are already native for two harnesses, so differences are easy to see. The second is small and has no scripted workflow, but its roles are mostly read-only, which Codex cannot lock.
3. **The lead is a Skill that our launcher names in the first message.** No documented way to start a session as a custom role was found in the pages read. `AGENTS.md` belongs to the user and may be read by specialists too. We do not write the user's `AGENTS.md` or `config.toml`. The way back is `developer_instructions` in a separate Codex profile, which would be a new decision.
4. **Where the parts go:**
   - Specialists: `.codex/agents/*.toml`, with the golden text word for word.
   - Skills: `.agents/skills`. Since 0.176.0 the model's first list of Skills holds names and locations only by default, no descriptions (Skills page). So a Skill's name has to say its job, or the lead's or the role's text names the Skill.
   - Guards: `.codex/hooks.json`, as single recorded entries, never by a marker inside a user's file. It is the one user file that we add to:
     - The user's entries stay as they are and in their order.
     - `remove` takes out only our recorded entries. A file that we created and that holds nothing else afterwards goes away.
     - When the file is no valid JSON, the install stops, names the file and writes nothing.
5. **"Read-only" on Codex is instructions plus a guard, and we say openly that it is no lock.** A role file cannot change sandbox, approvals or MCP servers: these "don't override the parent configuration" (subagents page). The guard cannot simply refuse the shell: no page read names another tool that reads or searches text files, so a reviewer without a shell could probably not read code. For the same reason `features.shell_tool = false` is no answer. So the guard has to judge each command, and what is sent to a program that already runs (`write_stdin`) does not pass it again (hooks page). Approvals are no lock either. The 0.180.0 release note sends the approvals of eligible `workspace-write` sessions to an automatic reviewer by default, and a 0.175.0 entry says it of eligible OpenAI sessions, while the Auto-review page and the config reference say that the CLI asks the user unless it is configured otherwise. We build on neither.
6. **We never claim a guard works when we cannot tell.** A project hook runs only after the user trusted its exact definition, and a changed definition is skipped until trusted again (hooks page). For a changed script behind the same definition the page promises a new review only for hooks of a plugin. So we assume that a changed guard script runs without a new question until a session shows otherwise, and `agents doctor` will compare the script with the recorded one. A trusted guard can still be off: the user can disable one hook in `/hooks` or all with `hooks = false` under `[features]`, and a managed `allow_managed_hooks_only = true` skips project hooks (hooks page). A guard is to block when it fails, by `onFailure: "block"`. The source is the 0.173.0 release note. The library's hooks page does not name it, and it has not been seen.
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
- What the installer does when the user already has a role or a Skill with one of our names, or keeps hooks inline in `.codex/config.toml` (with both files Codex loads both and warns at startup, hooks page). It is decided before the installer is built.

## Consequences

- Claude Code's files and behaviour do not change. Its tests stay green in every slice.
- The terminal screens, made by another team, need to show the trust state of the project and of the guards.
- The limits on roles are weaker than on Claude Code, and the documents have to say it.

## Not seen yet

Only a session can show these:

- whether our specialists are started by name. If they are not, there is no native team and the work stops;
- whether a specialist reads `AGENTS.md`;
- whether a specialist can start others;
- whether the lead remains the lead through a long session;
- whether guards see that a specialist is started, see its calls and know its role;
- whether a guard blocks when it fails;
- whether a changed guard script needs the user's trust again;
- whether a specialist reaches connected services;
- who reviews an approval in a CLI session without a setting for it.

A record of observations follows in the same pull request. It may change decisions 3, 5 and 6.

The page quotes come from the documentation library as refreshed on 2027-01-01, with release notes up to Codex CLI 0.180.0. The pages do not say which release each of them describes.
