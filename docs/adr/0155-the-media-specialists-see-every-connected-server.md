# 0155: The media specialists see every connected server

- **Status**: Proposed
- **Date**: 2026-12-31
- **Related**: ADR 0112 (the same for the leads; this changes its point 5 for these roles), ADR 0129 (any connected service counts), ADR 0138 (the names a server comes by), ADR 0110 (nothing goes out without the user's yes)

## Context

A native specialist's `tools` line named its servers, for example `mcp__elevenlabs`. A claude.ai connector is named `mcp__claude_ai_<name>__…`, and in the desktop app `mcp__<id>__…`, with an id of the user's own set-up. So `ToolSearch` found nothing, and every call had to go through the lead. In a real run on 2026-12-31 the sound designer could not reach the account's ElevenLabs connector. `mcp__*` in `tools` matches nothing on this host.

## Decision

1. **The media-making specialists have no `tools` line**: `agency-sound-designer`, `agency-motion-designer`, `agency-creative-designer`, `agency-3d-designer` and `marketing-creative-designer`. `disallowedTools` names every known built-in the role did not hold, plus `Task`, so its built-in set stays as it was. `Agent`, `Task` and `Workflow` are always on it: a specialist starts no other agent. No other role changes.
2. **No team guard is needed**, since these roles can start nobody. `agents doctor` and the factory checks count such a file as bounded only when the list names all three of those tools.
3. **The role looks for a service by what its tools do**, searches once more before it reports one missing, and then asks its lead as before.
4. **Connected is not consent.** A call that spends credits, uploads a file, sends, publishes or changes an account needs the user's yes, which reaches the role through the lead's brief (the service, what leaves the computer, the spend ceiling).

## Costs

1. A server that the user connects later is open to these roles at once, all its tools included. Point 4 and the host's own permission questions stand between that and a step that goes out. They are text and questions, not a lock.
2. A built-in tool that a later Claude Code version adds reaches these roles until it is listed in `src/core/known-tools.ts`. The host update checklist has a line for it.
3. The names of the servers' tools take room in each of these roles' context.
4. The image server was limited to its one tool; the creative designers now reach whatever else it may gain.

## Tried live, and what was not

Tried on Claude Code 2.1.358, headless, on 2026-12-31: a subagent with only `disallowedTools` found the tools of a claude.ai connector with `ToolSearch`, and held no `Agent`, `Task`, `Workflow`, `Write` or `Bash` when the list named them. Not tried: the five role files as installed, the desktop app, an in-process teammate, and a paid call with a brief.

## The way back

Give the five roles their `tools` line again and take them out of `OPEN_SERVER_ROLES`: the generator holds both, so it is one change and one regeneration. The rules of points 3 and 4 then need their former wording.
