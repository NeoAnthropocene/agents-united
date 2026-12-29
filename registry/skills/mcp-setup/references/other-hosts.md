# Claude Desktop Chat and OpenCode: connect a service

A page of the `mcp-setup` skill. The order of routes is in `SKILL.md`.

**Checked** 2026-12-29: nothing here was run.

## Claude Desktop Chat

The Chat tab is not the Code tab (for the Code tab use `claude-code.md`). Connectors are added in the app's connector settings and authorised by the user; prefer one the service publishes. A local or hosted server can be set in `claude_desktop_config.json` (Windows `%APPDATA%\Claude\`, macOS `~/Library/Application Support/Claude/`) as `mcpServers` entries, with the pins of the Claude Code page; the user edits it, since it can hold keys, and restarts the app. Plugin routes for the Chat tab and its tool names: not documented here. Source: the config locations and shape from this skill's earlier text, not re-read.

## OpenCode

From https://opencode.ai/docs/mcp-servers.md (read through Context7):

- **See what is connected:** `opencode mcp list`, or `/mcps` in the session.
- **Plugin:** a service's own MCP plugin is not documented.
- **Hosted address:** `opencode mcp add context7 --url https://mcp.context7.com/mcp`; sign in with `opencode mcp auth <name>` (the user).
- **Local, pinned:** in `opencode.json`, under `mcp.servers.<name>`: `{ "type": "local", "command": ["npx", "-y", "@playwright/mcp@0.0.83"] }`. Variables go in `environment`, set by the user.
- **Tool names and restart:** not documented here; a configured server connects when OpenCode starts.

## ComfyUI

Two ways, each with this Host's form: [local](comfy-local.md) and [cloud](comfy-cloud.md).
