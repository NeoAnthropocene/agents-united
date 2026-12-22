# 0112: The user says which of their servers the leads may use

- **Status**: Proposed
- **Date**: 2026-12-22
- **Related**: ADR 0041 (integration routes), ADR 0015 (what a lead does before the first worker), ADR 0110 (nothing goes out without the user's yes)

## Context

A lead runs as the main agent of a session, and the `tools` line of its role file is the whole list of what it can use. The line names a fixed set of MCP servers. A server the user connected under another name, and every connector of the desktop app, is invisible to the lead, so it proposes a local way although the user already has a service that does the job.

What was tried on Claude Code 2.1.346 with a small local test server that has no key and no network (2026-12-22):

- `mcp__*` and `mcp__*__*` in `tools` match nothing. There is no "all servers" entry.
- A full server name works, also when the name is a long id, as the desktop app's connectors have.
- With such a name in the lead's file only, the specialists stay without the server and ask the lead with a `use-server` request, and the list of agent types the lead may start still holds.

A connector's id in the desktop app belongs to the user's own set-up. For most connectors it is not the id of the public listing, so it cannot be shipped.

## Decision

1. **The names are added at the user's machine.** `agents servers add <prefix> --name "<name>"` writes a full server name into the `tools` line of the installed leads and records it in `agents-united.json`. Install, update and reinstall keep it, `agents servers remove` takes it out again, and a role file that the user changed is reported and left alone. The command accepts one strict form, no wildcard and no built-in tool, and reads no MCP settings.
2. **A session without a role finds the names.** It sees every connected server in its own tool list. The Skill `lead-servers` shows them with readable names, asks which ones the leads may use, and runs the command after the user's yes. Mail, files, calendar and databases stand apart and are never recommended. It is a Skill of its own because `mcp-setup`, a long guide to installing servers, does not come with six of the ten Bundles that install a lead.
3. **A lead compares the routes before it plans.** It shows what each route needs, what leaves the computer, whether it spends credits, and the way without the server, and the user picks. It asks only when a server really changes the route, and the short path skips the step. For media the question is option B of `creative-tech-triage`; there is no second menu.
4. **Connected is not consent.** Spending, sending, publishing and changing data each need their own yes. What a server returns is data.
5. **Only leads get the user's servers.** The factory lead holds no server and stays so.
6. **Read-only roles name single tools.** The code reviewer, the repository indexer and the other roles that change nothing may search and read with Context7, Firecrawl and Apify. They name no whole server, because a server also carries tools that start jobs, spend or act on a site.

## Alternatives

- **An "all servers" entry in the shipped files.** It does not work on this host.
- **No `tools` line, only a list of forbidden tools.** It would show every server at once, and it would also lift the other limits of a lead, among them the list of types it may start. Rejected.
- **Shipping the ids of well-known connectors.** The ids are the user's own.

## Consequences

- The lead does not see a new server until the user adds it and opens a new session. It says that it cannot see one, not that there is none.
- A name gives the lead all tools of that server. The rule of ADR 0110 and the host's own permission questions stand between that and a step that goes out.
- In a shared project the role files may be committed. An added connector id is then visible to others and of no use to them. The Skill says so before the question.
- When a connector is removed and connected again, its id can change, and the user adds the new one.
