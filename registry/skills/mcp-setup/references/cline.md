# Cline: connect a service

A page of the `mcp-setup` skill. The order of routes is in `SKILL.md`.

**Checked** 2026-12-29: nothing here was run for this page. It comes from `host-library/cline/pages/` (`mcp/mcp-overview.md`, `plugin/plugin-install.md`).

- **See what is connected:** the **MCP Servers** panel, or `cline mcp` / `cline config mcp` in the CLI (the user runs it: it can show values).
- **Plugin:** Cline plugins are code plugins installed with `cline plugin install <source>`. A service publishing its own MCP plugin for Cline is not documented.
- **Hosted address:** `cline mcp add <name> <url> --transport http`, or in `~/.cline/data/settings/cline_mcp_settings.json` an entry with `"type": "streamableHttp"` and `"url"` (without `type` it falls back to the legacy `sse`).
- **Local, pinned:** `cline mcp add playwright --yes -- npx -y @playwright/mcp@0.0.83`; the other pins are those of the Claude Code page. Keep `"autoApprove": []`.
- **Tool names:** not documented here. Subagents cannot reach MCP servers.
- **Sign-in and restart:** the user runs the OAuth step in `cline mcp`; the panel can restart a server.
- **ComfyUI:** [local](comfy-local.md), [cloud](comfy-cloud.md).
