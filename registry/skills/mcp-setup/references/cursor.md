# Cursor: connect a service

A page of the `mcp-setup` skill. The order of routes is in `SKILL.md`.

**Checked** 2026-12-29: nothing here was run. It comes from Cursor's documentation: https://cursor.com/docs/plugins and https://cursor.com/docs/mcp, which on that date redirected to https://docs.grok.com/build/agents-window/plugins and `.../mcp` and call the product "Grok Build". There is no Cursor snapshot in `host-library/`.

## See what is connected

Open **Customize** in the sidebar: it lists installed plugins, MCP servers, rules and Skills, and switches servers on or off. For connection errors, the Output panel, "MCP Logs".

## Plugin

A plugin can carry rules, Skills, agents, commands, MCP servers and hooks. In **Customize**, search the marketplace (also https://cursor.com/marketplace), select **Install** and choose project or user scope. Some services give a chat command, for example `/add-plugin figma` (Figma's docs).

## Hosted address

`.cursor/mcp.json` (project) or `~/.cursor/mcp.json` (every project):

```json
{ "mcpServers": { "context7": { "url": "https://mcp.context7.com/mcp" } } }
```

A token goes in `headers` as `"Bearer ${env:NAME}"`, with the variable set by the user; never a value in the file.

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

## Names, sign-in, restart

- Tool names per route: not documented.
- A remote server with OAuth opens a browser sign-in; the user does it.
- A general restart step is not documented. After editing a custom server's files, the docs say to restart the app.

## ComfyUI

Two ways, each with this Host's form: [local](comfy-local.md) and [cloud](comfy-cloud.md).
