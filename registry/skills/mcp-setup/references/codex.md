# OpenAI Codex: connect a service

A page of the `mcp-setup` skill. The order of routes is in `SKILL.md`.

**Checked** 2026-12-29: nothing here was run for this page. It comes from the documentation snapshot `host-library/codex/pages/` (`mcp/mcp.md`, `plugin/plugins.md`, `command/cli-commands.md`) and from the services' own pages, named where used. The one earlier run is in `comfy-local.md`.

## See what is connected

In the TUI, `/mcp` lists the active servers; `/plugins` shows installed plugins. The desktop app shows servers under Settings, MCP servers. `codex mcp list` also exists; let the user run it and report one server's status, because it can show values of other servers.

## Plugin

Codex installs plugins that carry Skills and MCP servers. In the CLI, `/plugins` opens the browser; in the desktop app, the **Plugins** tab. From the shell: `codex plugin marketplace add <owner/repo>` for the publisher's own marketplace (`--ref` pins a Git ref), then `codex plugin add <plugin>@<marketplace>`. Example from Context7's own page (context7.com/docs/resources/all-clients): `codex plugin marketplace add upstash/context7`, then `codex plugin add context7@context7-marketplace`. Start a new session before using the plugin. The IDE extension does not support plugins.

A plugin's server can be limited in `config.toml` under `plugins.<plugin>.mcp_servers.<server>` (`enabled`, `enabled_tools`, `disabled_tools`, `default_tools_approval_mode`).

## Hosted address

`codex mcp add <name> --url <url>`, or in `~/.codex/config.toml` (or `.codex/config.toml` of a trusted project):

```toml
[mcp_servers.context7]
url = "https://mcp.context7.com/mcp"
```

A token comes from an environment variable the user sets (`bearer_token_env_var = "NAME"`), never from a value in the file. Addresses: GitHub `https://api.githubcopilot.com/mcp/`, Firecrawl `https://mcp.firecrawl.dev/v2/mcp-oauth`, Apify `https://mcp.apify.com/`, Figma `https://mcp.figma.com/mcp`.

## Local, pinned

```bash
codex mcp add playwright -- npx -y @playwright/mcp@0.0.83
codex mcp add chrome-devtools-mcp -- npx -y chrome-devtools-mcp@1.10.1
codex mcp add context7 -- npx -y @upstash/context7-mcp@4.9.2
codex mcp add markitdown -- uvx markitdown-mcp@0.0.1a7
```

The pins are the ones of the Claude Code page. They were not run on Codex.

## Tool names, sign-in, restart

- A configured server's tools are named `mcp__<server>__<tool>` (the hooks page of the docs). The names of a plugin server's tools are not documented.
- Sign in with `codex mcp login <name>` (OAuth, HTTP servers); the user does this.
- After a plugin install, start a new session. In the desktop app, restart after saving a server. Whether a running CLI session loads a new server is not documented: start a new session.

## ComfyUI

Two ways, each with this Host's form: [local](comfy-local.md) and [cloud](comfy-cloud.md).
