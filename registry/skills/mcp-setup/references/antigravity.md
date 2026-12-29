# Google Antigravity: connect a service

A page of the `mcp-setup` skill. The order of routes is in `SKILL.md`.

**Checked** 2026-12-29: nothing here was run for this page. It comes from the documentation snapshot `host-library/antigravity/pages/` (`mcp/mcp.md`, `plugin/plugins.md`, `plugin/marketplace.md`, `agent/subagents.md`), and the lines marked "seen" come from `host-library/antigravity/observations/` (agy 1.2.16).

## See what is connected

In the CLI, `/mcp` opens the MCP manager with each server's status, and `/plugin` lists installed plugins (`agy plugin list --json` from the shell names their servers). In the App, **Customizations**, **Installed**. `agy mcp list` shows only the global servers and prints header and argument values in plain text (seen), so the lead does not run it.

## Plugin

A plugin can carry Skills, MCP servers, agents, rules and hooks. Install from the official marketplace with `agy plugin install <name>@antigravity-plugins-official` or `/plugin install ...` (needs an `agy` sign-in); the App has a **Marketplace** tab; the CLI's `/plugin` has a **Discover** tab. `agy plugin install https://github.com/<owner>/<repo>` installs a repository: use it only for the publisher's own. A plugin that needs a key stays off until the user fills its dialog; an OAuth plugin asks for a browser sign-in when it connects. The App, CLI and IDE (MCP Store) also list ready servers, GitHub among them.

## Hosted address

`mcp_config.json`, global `~/.gemini/config/mcp_config.json` or workspace `.agents/mcp_config.json`, with `serverUrl` (Streamable HTTP):

```json
{ "mcpServers": { "context7": { "serverUrl": "https://mcp.context7.com/mcp" } } }
```

OAuth sign-in is automatic for servers that support it; the user clicks **Authenticate**. A key goes in `headers`, typed by the user in the global file only: the workspace file is meant to be committed, and agy did not expand `${VAR}` in `env` (seen).

## Local, pinned

```json
{
  "mcpServers": {
    "playwright": { "command": "npx", "args": ["-y", "@playwright/mcp@0.0.83"] },
    "chrome-devtools-mcp": { "command": "npx", "args": ["-y", "chrome-devtools-mcp@1.10.1"] },
    "markitdown": { "command": "uvx", "args": ["markitdown-mcp@0.0.1a7"] }
  }
}
```

A server marked `disabled: true` in the workspace file still started (seen once): do not ship a switched-off server. `disabledTools` and `enabledTools` limit a server's tools.

## Names, sign-in, restart

- Permissions name a tool `mcp(server/tool)`; a plugin's server is named `<plugin-name>_<server-name>`.
- **GitHub:** earlier setups and our helpers call the server `github-mcp-server`; our roles' `mcpServers` lists use the server name they declare. Keep the name the roles declare, and check an existing one before you add a second copy.
- The CLI's MCP manager reloads server configurations; whether a running agent session picks up a new server is not documented: start a new session.

## Tool safety for subagents

> [!WARNING]
> **Tool Validation Hang Safeguard:** an unmapped or misspelled tool name in a custom subagent's `tools:` list can make the subagent hang at startup (the docs call this a known issue).

1. List only verified built-in tool names in `tools:` (`view_file`, `write_to_file`, `replace_file_content`, `grep_search`, `list_dir`, `run_command`, `search_web`, `read_url_content`, `generate_image`, `manage_task`, `schedule`).
2. Never put a guessed MCP tool name there. Give servers through the `mcpServers:` list, or call them with `call_mcp_tool`.
3. Give subagents the domain Skills, so that without a server they can still work with native tools.

## ComfyUI

Two ways, each with this Host's form: [local](comfy-local.md) and [cloud](comfy-cloud.md).
