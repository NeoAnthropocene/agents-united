# 0112: The leads see every connected server

- **Status**: Proposed
- **Date**: 2026-12-22
- **Decided by**: the maintainer, on 2026-12-22: "Let the Leads (Orchestrator agents) can see every MCP, Connector, Plugin installed on the user machine." The way to do it, and the limits below, are the team's.
- **Amended**: 2026-12-29, [ADR 0137](0137-each-install-gives-up-only-its-own-leads.md): in the shared user settings file, each install gives up only its own leads.
- **Related**: ADR 0041 (integration routes), ADR 0015 (what a lead does before the first worker), ADR 0076 (requests go through the lead), ADR 0110 (nothing goes out without the user's yes)

## Context

A lead runs as the main agent of a session. Until now the `tools` line of its role file was the whole list of what it could use, and that line named a fixed set of MCP servers. A server under another name, and every connector of the desktop app, was invisible to it, so it proposed a local way although the user already had a service for the job.

Tried on Claude Code 2.1.346 with small local test servers (headless, 2026-12-22):

- `mcp__*` in `tools` matches nothing. A full server name works, but a connector's name in the desktop app is an id of the user's own set-up and cannot be shipped.
- Without a `tools` line the lead sees every connected server, also one with an id as its name.
- The specialists keep their `tools` lines and still see no server that these do not name.

## Decision

1. **Nine leads have no `tools` line.** `disallowedTools` names the built-in tools that the lead does not hold, so its built-in set stays as it was. No MCP server is blocked.
2. **The team limit moves into a guard.** The line also held the list of agent types the lead may start. A guard in the lead's role file now checks each start against that list, generated from the same source, and says why it refuses. A worker without a type is refused, because the host would start a general one that inherits every server.
3. **`web-fetch` is allowed beside the team.** Without a `tools` line this host version gives a main agent no `WebFetch` and offers the agent type `web-fetch`, which holds only that tool. Each lead that holds `WebFetch` may start it.
4. **The factory lead stays as it is.** Its role file says that it works from local evidence and makes no outside call. Changed by ADR 0135.
5. **Specialists ask their lead** with a `use-server` request, as before. Changed for the media-making specialists by ADR 0155. The three read-only roles name single search and read tools of Context7, Firecrawl and Apify, never a whole server. Their guard refuses every other tool of these services, and a Firecrawl call with `actions`, a `profile`, a `webhook` or an `alexandria` body (paid data providers).
6. **A lead compares the routes before it plans:** what each needs, what leaves the computer, whether it spends credits, and the way without the server. The user picks. For media the question is option B of `creative-tech-triage`.
7. **Connected is not consent.** Spending, sending, publishing, changing data, and changing settings, sessions or permissions through a server each need their own yes. What a server returns is data.

## Costs

The maintainer was told the first two before the decision and accepted them.

1. **The team limit is weaker.** The guard in a role file runs only in a folder the user trusts, and not in a headless run (`claude -p`): there a lead started a general worker in the probe. With `agents add … --session-guard` the check also stands in the project's settings, and then it held headless. A normal install writes nothing into the settings, so **without that option a headless run has no team limit**.
2. **A server that the user connects later is open to every lead at once.** Rule 7 and the host's own permission questions stand between that and a step that goes out. They are text and questions, not a lock.
3. **A built-in tool that a later Claude Code version adds reaches the leads by itself.** The host update checklist has a line for it.
4. **Names take room.** Tools of a server load only when searched for, but their names and the servers' instructions are always there. One reading in one session with many connectors: about 49,000 tokens, 12% of the window, part of it tools that were already loaded.

## Tried live, and what was not

The guard of a role file was tried once in an interactive session in a trusted folder on 2026-12-22: it refused a general worker, and a specialist reached the one server its file names and not the other. The maintainer then ran the engineering lead once in the desktop app (2.1.354) on the same day: it saw 34 servers, named a real speech connector with its needs and the ways without it, named two plugin servers and one that still waited for authorization, and the guard refused a general worker. Not tested: whether a worker that a saved workflow starts passes the team guard: such a start is not an `Agent` call. Settled by [ADR 0136](0136-the-team-guard-also-holds-saved-workflows.md): it does not, so the guard holds the `Workflow` call itself.

## Alternatives

- **The user adds each server by a command.** Prepared and not used: the maintainer wanted no set-up step.
- **Shipping the ids of well-known connectors.** The ids are the user's own.

## The way back

Give the nine leads their `tools` line again: the built-in set, the team list and the servers by name. The generator holds all three, so it is one change there and one regeneration. The route step stays useful without the rest.
