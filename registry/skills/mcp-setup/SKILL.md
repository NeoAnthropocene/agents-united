---
name: mcp-setup
description: Connect a service to an AI client. Use what is already connected, else
  the service's own plugin or connector, else its hosted server, else a pinned
  local MCP server. Claude Code, Codex, Antigravity, Cursor, Claude
  Desktop and OpenCode, with the check after the setup.
metadata:
  author: agents-universe
  version: 2.1.0
  license: MIT
  icon: 🔌
---

# Connect services: connected, plugin, hosted, local

On Claude Code, a lead that proposes an install reads [installs, restarts and routes](references/lead-preflight.md) before it asks.

For audio or generated footage that the user opted into, read [media setup](references/media-setup.md) and then the dated [provider cards](references/media-providers.md) first. Local or supplied media stays available.

## The order

Take the first route that exists: what the user already has connected; else the service's own plugin or connector; else its hosted address; else a local server at a pinned version. A tool that works on this computer, and a user who wants a fixed version, get the local server. Playwright and Chrome DevTools stay local and pinned.

- **(a) Connected.** Use it under whatever name it has. A second copy adds tool names, a sign-in and tokens, and no new capability.
- **(b) The service's own plugin or connector.** Only the publisher's own; a third party's plugin of the same name is not offered. The publisher keeps it up to date and the sign-in is often in the browser, with no key in a file.
- **(c) The hosted address.** No package to run or pin on this computer.
- **(d) A local server, pinned.** When there is no hosted form, when the tool works on this computer (a browser, a file converter, ComfyUI, Blender), or when the user wants a fixed version. Playwright and Chrome DevTools plugins start the same local servers, so a plugin only saves the restart there.

## Ask once, with the reasons

One question, per service: the route; what it needs (a sign-in, a key, a restart); that a plugin's version is the marketplace's choice, not ours to pin; and what else it brings (Skills, agents, hooks, more context in every session; on Claude Code `claude plugin details <name>` shows it). Say when a run can cost money or credits. Nothing is installed without a yes. Never ask for a key or token in the chat, and never write one in a file or a command you run: print a placeholder for the user.

## Check it

The sign-in is the user's act. A server shown as "connected" is not the check: the service's tools must be there (on Claude Code, `ToolSearch` returns them). Report what you saw. Do not read credential-bearing MCP configuration, dump environment values or inspect auth tokens; mark missing evidence unverified.

## Modes

- **Fully Operational**: the needed services answer, signed in or with keys.
- **Limited Operational**: only what needs no account or key, or runs locally. Name what is missing.
- **Brainstorming**: no servers. Use native tools (git, the shell, search, file writes).

The user can switch with `/mode operational`, `/mode limited-operational` or `/mode brainstorming`.

## Hosts

Open the page of the Host you run in: how to see what is connected, how to install, sign in and restart, and what the tools are called.

| Host | Page |
|---|---|
| **Claude Code (CLI)** | [claude-code.md](references/claude-code.md): the order above, `.mcp.json`, `claude mcp add --scope project <name> -- <command> [args...]`, plugins and connectors |
| **Claude Desktop Code tab**, **Claude Code VS Code extension** | [claude-code.md](references/claude-code.md) |
| **OpenAI Codex** | [codex.md](references/codex.md) |
| **Google Antigravity** | [antigravity.md](references/antigravity.md) |
| **Cursor** | [cursor.md](references/cursor.md) |
| **Claude Desktop Chat**, **OpenCode** | [other-hosts.md](references/other-hosts.md) |

## After the yes

1. **On Claude Code, follow [claude-code.md](references/claude-code.md).** You may offer `agents connect <names>`: the user runs it in the project, reads the commands and confirms; it uses the same routes. Where it is not on this computer, take the route below. Install after the yes, project scope only. A `claude mcp add` server needs a restart; a plugin needs the user's `/reload-plugins --force`; a connector only the user can authorise. To look for a plugin, run `node ${CLAUDE_SKILL_DIR}/scripts/find-plugin.mjs <word>` (read-only). A command with a key or keys is printed with placeholders for the user to run. For `image-gen` in Desktop, use **Desktop Code image setup** on that page.
2. **On another Host,** use its page. If a command is not on the page, do not guess one.
3. Check, then report per service: connected, waiting for the user's sign-in, or not working.

## Cards the user asks for

### ComfyUI: local (`comfy-mcp`) or Comfy Cloud
- Offer it when `comfyui.status` in the System Specs sheet is `found`, or when the user names ComfyUI; without one, the cloud.
- Local: one pinned command, eight tools denied, no ComfyUI install: [comfy-local.md](references/comfy-local.md).
- Cloud: an account and a subscription to generate, no install: [comfy-cloud.md](references/comfy-cloud.md).

### Blender Lab MCP (official, opt-in)
- Offered only when the user asks to connect Blender: never by default, never by the 3D designer, never auto-approved.
- First say Blender's warning: it "will execute LLM generated code in Blender without any guards". The user installs it; the lead guesses no command. Details: [blender-lab.md](references/blender-lab.md).

## Nothing goes out without a yes

Before a push, a public post, a mail send, a paid launch, or a change to live infrastructure or a shared database, name the exact action and its target and wait for the user's yes to that step. An accepted plan is not that yes, unless the user's own words name the action. A worker that cannot ask the user hands the step to its lead.
