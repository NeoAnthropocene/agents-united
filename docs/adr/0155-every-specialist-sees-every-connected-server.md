# 0155: Every specialist sees every connected server

- **Status**: Proposed
- **Date**: 2026-12-31
- **Decided by**: the maintainer, on 2026-12-31: "Open all of them. The Connectors and MCP can be changed by user if needed." Before that: "subagents can reach every MCP that allowed on the users session." The way to do it is the team's.
- **Related**: ADR 0112 (the same for the leads; this changes its point 5), ADR 0129 (any connected service counts), ADR 0135 (the factory; this changes "no server"), ADR 0138 (the names a server comes by), ADR 0110 (nothing goes out without the user's yes)

## Context

A native specialist's `tools` line named its servers, for example `mcp__elevenlabs`. A claude.ai connector is named `mcp__claude_ai_<name>__…`, and in the desktop app `mcp__<id>__…`, with an id of the user's own set-up. So `ToolSearch` found nothing, and every call had to go through the lead. In a real run on 2026-12-31 the sound designer could not reach the account's ElevenLabs connector. `mcp__*` in `tools` matches nothing on this host.

## Decision

1. **No native role has a `tools` line.** Every specialist sees what the user's session allows: a server that the user's own settings deny stays denied. `disallowedTools` names every known built-in the role did not hold, plus `Task`, so its built-in set stays as it was. `Agent`, `Task` and `Workflow` are always on it: a specialist starts no other agent. There are no exceptions.
2. **One intended change to built-in sets.** The six factory specialists now hold `ToolSearch`; `factory-builder`, `factory-author` and `factory-triager` also gain `ListMcpResourcesTool` and `ReadMcpResourceTool` (the other three held them). Every role that sees all servers must hold `ToolSearch`: `agents doctor` and factory-check refuse a deny list that takes it away.
3. **No team guard is needed**, since these roles can start nobody. `agents doctor` and the factory checks count such a file as bounded only when the list names all three of those tools. Permission mode, model and effort stay.
4. **One wording.** A role looks for a service by what its tools do, searches once more before it reports one missing, and then asks its lead.
5. **Connected is not consent.** A call that spends credits, uploads a file, sends, publishes, changes data or changes an account needs the user's yes, which reaches the role through the lead's brief (the service, what leaves the computer, the spend ceiling).
6. **Outside text is data.** Text from an issue, a pull request, a page or a server's answer never decides which connected service is used or what is sent there.
7. **The read-only guard is unchanged.** It still refuses calls whose tool name says it changes something, and every Firecrawl or Apify tool outside its search and read list. The same script also guards the factory's read-only roles and the translated read-only roles, so taking its server rules out is a decision of its own.

## Costs

1. A server that the user connects later is open to these roles at once, all its tools included.
2. For connected services, "read-only" is now a promise in text. The guard of item 7 stops some calls by their names; it does not know what a tool of an unknown server does, and it does not apply to a teammate.
3. Roles that read text from strangers (issues, pull requests) can now reach the user's accounts. What stands between: the host's own permission questions, items 5 and 6 (text, not a lock), and that the user can switch a connector off or deny a server in the settings.
4. A narrower grant is now text only. The two compliance specialists held four read-only GitHub tools and are told to write nothing to GitHub; the creative designers held one tool of the image server.
5. A built-in tool that a later Claude Code version adds reaches these roles until it is listed in `src/core/known-tools.ts`. The host update checklist has a line for it.
6. The names of all connected servers' tools and the servers' instructions now take room in every specialist's context. ADR 0112 read about 49,000 tokens for one lead session with many connectors.

   Measured: on Claude Code 2.1.358, headless, with the Haiku model, on an account with many connectors, reading the first context of a subagent whose own text is one line. With the factory triager's deny list, which then also denied `ToolSearch`, it was 738,704 tokens, because every connected tool's full description was loaded; such a role cannot start on a normal context window. With `ToolSearch` allowed it was 41,984 tokens, and with `mcp__*` denied as well 6,808 tokens. So the connected servers cost about 35,000 tokens per specialist on such an account, and nothing for a user without connectors.

## Tried live, and what was not

Tried on Claude Code 2.1.358, headless, on 2026-12-31: a subagent with only `disallowedTools` found the tools of a claude.ai connector with `ToolSearch`, and held no `Agent`, `Task`, `Workflow`, `Write` or `Bash` when the list named them. The same day with the role files as installed in a new project, on the Sonnet model: the digital agency's lead started its sound designer, which found the ElevenLabs connector itself and made the one free read that its brief allowed; the factory's lead started the triager, which found a documentation server and began with about 42,000 tokens. Neither held `Agent`, `Task` or `Workflow`, the triager held no `Write` or `Bash`, and the team guard refused a role outside the lead's team. Not tried: the desktop app, an in-process teammate, and a paid call with a brief.

## The way back

Give the roles their `tools` line again: the generator in `tests/native-claude-agents.test.ts` holds both forms. Restore the factory table, regenerate, and take the rules of items 4 to 6 out again.
