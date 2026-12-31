# ADR 0148: Services come through Claude Code's own plugins first, and `agents connect` sets them up

- **Status**: Accepted
- **Date**: 2026-12-31
- **Builds on**: [ADR 0138](0138-connected-services-and-plugins-before-local-servers.md) (the order of routes), [ADR 0144](0144-commands-ask-once-and-say-what-comes-next.md) (one question before a write), [ADR 0147](0147-plain-agents-opens-a-home-menu.md) (the menu writes nothing).

## Context

The maintainer, 2026-12-30: until now, local servers were the first priority in the installer. Each harness now gets a registry of its own, so its own connectors and plugins come first. Claude Code comes first; the other harnesses follow later, each with its own routes.

ADR 0138 put the routes in one order for the lead in a session. The command line did not follow it: `agents add` and `agents doctor` showed lines for `claude mcp add` for the user to type, and ADR 0147 noted that no command set up MCP servers. A plugin that the user had installed was not counted as set up.

## Decision

1. **A command of its own, `agents connect [services...]`, for Claude Code.** ADR 0144 gives `add` one question, so the choice of services is not a second question there. `add`, the home menu and `doctor` name the command.
2. **Nothing is installed that was not ticked or typed.** Without names it opens a list with nothing marked. Before it runs anything it shows the exact commands and asks once. With names and `-y`, or with names where there is no terminal, it runs without a question. Without names and without a terminal it only lists the services.
3. **Each service takes the first route we have for it** (ADR 0138): the plugin from a plugin directory of Claude Code, else the hosted address, else a local server at our tested version. Playwright, Chrome DevTools and MarkItDown stay local. It has no connector route: for a service that has a connector its list shows the link, and only you can approve it.
4. **Claude Code's own commands do the work**: `claude plugin install` and `claude mcp add`. We write no settings file for a service. No key or token is written, asked for or printed. A service whose command needs a key is printed for the user to run and never run.
5. **An installed plugin counts as set up** in `doctor`, in the prerequisite report of an install and in `connect`: one that is switched on for this folder and installed for it or for the user.

## What this changes

- The README no longer says that Agents Universe never installs MCP servers. It now says: only what the user ticks or types, through Claude Code's own commands.
- The last consequence of ADR 0147, "No command sets up MCP servers": the menu row runs `connect`. The menu itself still writes nothing and answers no question.
- What `doctor` counts: an installed plugin, too.

## Consequences

- A user gets a service without typing its command, and on the plugin route without a restart (`/reload-plugins --force`).
- A claude.ai connector cannot be seen from outside a session. `connect` says so and never calls a connector missing or connected.
- Translated role copies, the lead included, cannot use a plugin's tools; the native package can.
- A plugin that is switched off in `.claude/settings.local.json` stays off; the command does not report it as added.
- A plugin's version is the marketplace's choice, not ours to pin.
- Sign-ins stay with the user (`/mcp`), and so does the variable that the GitHub plugin reads. A service that was added can still need both before it has tools.
- What is set up in a project is shared through the repository: `.claude/settings.json` and `.mcp.json`. A teammate who has not installed an enabled plugin sees an error, and it does not load.
- `agents remove` leaves the services in place; the result of `connect` names the commands that take one away.
- Windows is not tested.
- The other harnesses are not covered.
