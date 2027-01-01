# ADR 0149: Codex gets its services first, through `agents connect --host codex`, and stays TBA

- **Status**: Accepted
- **Date**: 2026-12-31
- **Builds on**: [ADR 0138](0138-connected-services-and-plugins-before-local-servers.md) (the order of routes), [ADR 0141](0141-claude-code-is-the-pilot-harness.md) (Codex is TBA), [ADR 0148](0148-services-come-through-claude-plugins-first.md) (`agents connect`).
- **Amended by**: [ADR 0156](0156-codex-gets-a-native-package.md), once it is accepted (decision 1: roles and Skills are written for Codex; decision 3: "no project option" holds for its commands, not for a project's `config.toml`).

## Context

The maintainer, 2026-12-31: write the plan for Codex, keep the Codex installation unavailable because that harness does not exist here yet, and solve the MCP part first. ADR 0148 gave Claude Code its own routes and left the other harnesses for later. Codex has plugins and `codex mcp add` of its own.

## Decision

1. **`agents connect --host codex [services...]` sets up services in Codex.** It makes no exception to anything in ADR 0141: Codex stays TBA, `add`, `init` and `update --fanout` refuse it, and no role or Skill is written for it. Without `--host`, or with `--host claude`, `connect` is as before.
2. **Codex's own plugins come first** (ADR 0138): a plugin from OpenAI's catalogue, else from the publisher's own marketplace, else the hosted address, else a local server at our tested version.
3. **Always for the user**, in all projects: Codex has no project option.
4. **What is there is never touched**: an enabled plugin, or a server of that name, switched on or off. A switched-off plugin that the user ticks is added again, which switches it on.
5. **The truth is read back from Codex.** A service counts as added when Codex lists it as enabled, whatever the exit code of the command said.
6. **Sign-ins stay with the user**, and a hosted service is run only where a person is at a terminal.
7. **We write no file and no key is written or printed.** A service that needs your key is only printed, with a placeholder or the name of a variable.

## Consequences

- A user of Codex gets the services before the harness is offered.
- OpenAI's catalogue is there only after Codex was started once; until then the services from it are not run.
- The name of the catalogue depends on the sign-in (`openai-curated` or `openai-api-curated`). With a ChatGPT sign-in Codex can use the app of the same name instead of a plugin's server (read in its source, not seen).
- A marketplace's plugin version is its publisher's choice, not ours to pin.
- `agents add`, `agents doctor` and the home menu do not count or offer anything for Codex that they did not before.
- Open faults of Codex: subagents without the MCP tools of the main session ([issue 16475](https://github.com/openai/codex/issues/16475)), and in the desktop app a plugin whose Skill loads while its MCP tools are absent ([issue 38342](https://github.com/openai/codex/issues/38342)).
- Tried with Codex CLI 0.180.0, signed out, on Linux only: no sign-in to a real service was finished and no tool was called. A ChatGPT sign-in, Windows and macOS were not tried.
