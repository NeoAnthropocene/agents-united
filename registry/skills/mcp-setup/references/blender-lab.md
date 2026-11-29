# Blender Lab MCP (official, opt-in)

An opt-in card of the `mcp-setup` skill (Plan 053 3D-4, D34, ADR 0089 decisions 5 and 7). Facts read 2026-11-29 from the Gitea API of projects.blender.org (repository https://projects.blender.org/lab/blender_mcp); Blender's own page (https://www.blender.org/lab/mcp-server/) was recorded 2026-11-03 / 2026-11-29, not re-read.

## When it is offered

Only when the user asks to connect Blender: never suggested by default, never by the 3D designer, never auto-approved. Blender for the 3D designer stays deferred (ADR 0089 decision 7), so this card is not part of `agency-3d-production` or of the 3D designer's tools; the designer's contract, Skills and tools do not change.

## Say this first

Blender's own warning, as recorded: the server "will execute LLM generated code in Blender without any guards". Its advice is to use it only on a machine without sensitive data, ideally a virtual machine. The lead says this before any step, and waits for the user's yes.

## What it is

Two parts that talk over a TCP socket: a Blender add-on (`addon/blender_mcp_addon/`, installed and enabled inside Blender) and an MCP server (Python package `mcp/blmcp/`, entry point `blender-mcp`, started by the MCP client over stdio). Data flow: MCP client, stdio, `blender-mcp`, TCP, Blender add-on. Blender's page says Blender 5.1 or newer (recorded 2026-11-03 / 2026-11-29, not re-read). It needs no key, token or account.

## Routes

- Claude Desktop: the "Blender" connector in the connector directory, built by the Blender developers (research record, 2026-11-29). The user adds it in the app.
- Other hosts: the pinned release `v1.0.3` from https://projects.blender.org/lab/blender_mcp/releases: the `blender-1.0.3.mcpb` bundle (5,500,672 bytes) or the add-on plus the `blender-mcp` server (`mcp-1.0.3.zip`, 17,975 bytes). The files are downloaded and installed by the user, never by the lead. No SHA-256 is published for them. The add-on is installed and enabled by the user inside Blender.
- Registration: the lead may register a project-scope server only when the user gives the exact command line of their installed `blender-mcp` and says yes (`claude mcp add --scope project blender -- <the user's exact command line>`). No command is guessed from memory. A project-scope server is written into the shared `.mcp.json`, so the lead says that the whole team then gets a server that runs model-generated code; for a private setup the user runs the same command with `--scope local` themselves.

## The community Blender server is not offered

There is no card for `ahujasid/mcp-for-blender`. It is not offered, and a request for it is declined with this reason (research record): GPL-3.0 from 2.4.0, it runs arbitrary Python, it sends telemetry unless disabled, and its installer is `curl | sh`. The user may still choose it on their own; the lead does not set it up.

## Pin and licence

| Tool | Pin | Status | Licence |
|---|---|---|---|
| `lab/blender_mcp` | `v1.0.3` (2026-09-11), commit `2cea8d566dde07fbac28a61d698909d69724e853` | current: the latest release read 2026-11-29 (earlier: v1.0.2, 2026-09-08; v1.0.0, 2026-04-27) | GPL-3.0 |

Used as the user's own tool and not vendored: nothing of it is copied into this repository. The pin is a row of `registry/tested-pins.json`.

## Unverified

Unverified: no install or run was done, and the lead never installs or runs it. The assets were not downloaded and have no published hash. Blender's version requirement and warning were recorded on 2026-11-03 / 2026-11-29 and not re-read today (blender.org sits behind a bot challenge). Whether the Claude Desktop directory entry still reads "Blender" is a research record, not re-read.
