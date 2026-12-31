# Google Antigravity: connect a service

A page of the `mcp-setup` skill. The order of routes is in `SKILL.md`.

**Checked** 2026-12-29 and, for the sign-ins, 2026-12-30. The host's behaviour comes from the documentation snapshot `host-library/antigravity/pages/` (`mcp/mcp.md`, `plugin/plugins.md`, `plugin/marketplace.md`, `agent/subagents.md`); the hosted addresses of Context7, Apify, Figma, Firecrawl and Stitch come from the vendors' own repositories, read on 2026-12-29. From `agy`, Context7's connected without an account, and Apify's, Figma's and Firecrawl's after a sign-in (seen); Stitch's is not tested. Only the lines marked "seen" were run (`host-library/antigravity/observations/`, agy 1.2.16, 1.6.4, 1.6.5 and 1.6.6).

## See what is connected

In the CLI, `/mcp` opens the MCP manager with each server's status, and `/plugin` lists installed plugins (`agy plugin list --json` from the shell names their servers). In the App, **Customizations**, **Installed**. `agy mcp list` shows only the global servers and prints header and argument values in plain text (seen), so the lead does not run it.

## Plugin

A plugin can carry Skills, MCP servers, agents, rules and hooks. Install from the official marketplace with `agy plugin install <name>@antigravity-plugins-official` or `/plugin install ...` (needs an `agy` sign-in); the App has a **Marketplace** tab; the CLI's `/plugin` has a **Discover** tab. `agy plugin install https://github.com/<owner>/<repo>` installs a repository: use it only for the publisher's own. A plugin that needs a key stays off until the user fills its dialog; an OAuth plugin asks for a browser sign-in when it connects. The App, CLI and IDE (MCP Store) also list ready servers, GitHub among them.

## Hosted address

`mcp_config.json`, global `~/.gemini/config/mcp_config.json` or workspace `.agents/mcp_config.json`, with `serverUrl` (Streamable HTTP):

```json
{ "mcpServers": { "context7": { "serverUrl": "https://mcp.context7.com/mcp" } } }
```

The native install (`--native`) writes some of these into the workspace file and prints the others; it leaves out a name that the user already has in the global file and that it has not written before, or that it wrote and the user has since deleted from the workspace file. If the global file cannot be read as strict JSON, no new or deleted server is written.

| Server | `serverUrl` | Native install | The user |
|---|---|---|---|
| context7 | `https://mcp.context7.com/mcp` | writes it | needs no account |
| apify | `https://mcp.apify.com` | writes it | signs in through `/mcp` |
| figma | `https://mcp.figma.com/mcp` | writes it | signs in through `/mcp` |
| firecrawl | `https://mcp.firecrawl.dev/v2/mcp-oauth` | writes it, with `"disabledTools": ["firecrawl_save_skill"]` | signs in through `/mcp` |
| stitch | `https://stitch.googleapis.com/mcp` | prints it | adds it to the global file with a key |
| github | `https://api.githubcopilot.com/mcp/` | prints it | adds it to the global file with a token |

`firecrawl_save_skill` can overwrite or disable a team's saved instructions. A workspace `serverUrl` entry's `disabledTools` is honoured, and this name is the right one on the hosted server (seen on 1.6.6).

In a headless session without a sign-in, the Apify, Figma and Firecrawl entries showed no tools and no message (seen). A missing server there can mean a missing sign-in: check `/mcp` in an interactive session. One sign-in also counted in other projects on the same computer (seen).

Firecrawl's `people_company_search`, `people_company_enrich` and `jobs_search` spend the account's credits (facts, from the local package, in [claude-code.md](claude-code.md)); a user who does not want that adds them to `disabledTools`, which the install does not do; the hosted server has the same three names (seen). An entry changed this way counts as edited by hand: doctor says so on every run, and updates and removal leave it alone. The other way is an own `firecrawl` entry in the global file before the install, which the install then leaves alone; keep `firecrawl_save_skill` in its `disabledTools`.

Stitch, in the global file only, the user typing the key:

```json
{ "mcpServers": { "stitch": { "serverUrl": "https://stitch.googleapis.com/mcp", "headers": { "X-Goog-Api-Key": "<your-key>" } } } }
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

**Firecrawl, local,** for a user who wants a fixed version or their own Firecrawl address:

```json
{ "mcpServers": { "firecrawl": { "command": "npx", "args": ["-y", "firecrawl-mcp@3.43.1"], "env": { "FIRECRAWL_MCP_LIBRARY_SKILLS": "false" } } } }
```

The user sets `FIRECRAWL_API_KEY` in the environment `agy` starts from (a stdio server receives it, seen), or types it in `env` of an entry in the global file. Never put it in the workspace file, which is committed. Their own address goes in `FIRECRAWL_API_URL` (from the package's settings, not run). Replace a `firecrawl` entry that is already there rather than adding a second one: which file wins for the same name is not known. Seen on 1.6.4 with a made-up key: `agy` started this package from a workspace file and the switch removed `firecrawl_save_skill`; no tool was called.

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
