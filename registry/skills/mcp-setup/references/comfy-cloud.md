# Comfy Cloud (hosted Comfy MCP)

A page of the `mcp-setup` skill. The hosted server at `https://cloud.comfy.org/mcp` runs workflows on Comfy Cloud's graphics cards; nothing is installed. Read 2026-12-29 from https://docs.comfy.org/agent-tools/mcp.

**Checked** 2026-12-29: the address answers 401 with an OAuth challenge without a sign-in. No sign-in was made and no Comfy Cloud tool was called. The connector link was given by the maintainer and was not opened by us.

## Local or cloud

| | Local ([comfy-local.md](comfy-local.md)) | Cloud (this page) |
|---|---|---|
| Fits | a user who already runs ComfyUI and wants their own models and custom nodes | a user without a suitable machine, or in claude.ai or ChatGPT (they take only the cloud one) |
| Machine | Comfy's guide: 24 GB of VRAM or more does most things; 8 to 24 GB is fine for images, video is slow or does not fit; under 8 GB use the cloud. On a Mac, Comfy recommends the cloud | any |
| Cost | the user's own machine; partner models spend credits (denied by our card) | a subscription |

Both can run side by side, each with its own sign-in.

## What it needs

A Comfy account, and for a generation an active Comfy Cloud subscription of any tier: credits alone are not enough. Searching is free with an account. Comfy's page says new users who sign in with Google get 5 free runs of open-source models; its pricing page says Google or GitHub, so the two pages differ.

## Claude (claude.ai, Desktop, Claude Code): the connector

The ready-made link. Only the user can open it and confirm it, then sign in:

https://claude.ai/customize/connectors?modal=add-custom-connector&connectorName=Comfy&connectorUrl=https%3A%2F%2Fcloud.comfy.org%2Fmcp

A connector of the account also reaches Claude Code signed in with that account. In the CLI its tools would be `mcp__claude_ai_Comfy__*` (the name form, not seen).

## Claude Code without a connector

```bash
claude mcp add --scope project --transport http comfy-cloud https://cloud.comfy.org/mcp
```

The lead runs it after the yes. The user restarts, then signs in from `/mcp`.

### The plugin, for a user who wants its commands

```bash
claude plugin marketplace add Comfy-Org/comfy-skills --scope project
claude plugin install comfy-cloud@comfy-skills --scope project
```

Comfy's own marketplace (MIT, read at commit `919ca17d`). Seen on 2.1.358: `comfy-cloud` 0.2.1 adds one hosted server, 12 Skills and 12 commands, about 1,370 tokens in every session, no hooks and nothing pre-approved; its server showed "needs-auth" before the sign-in. Its tools would be `mcp__plugin_comfy-cloud_comfy-cloud__*` (name form, not seen). Its `clone-voice` Skill needs the written consent of the voice's owner. The plugin's version is the marketplace's choice. The user runs `/reload-plugins --force`, then signs in from `/mcp`.

## Other Hosts

Each from the documentation, none run. The user signs in.

- **Codex:** `codex mcp add comfy-cloud --url https://cloud.comfy.org/mcp`, then `codex mcp login comfy-cloud`. Comfy's page lists a repeated sign-in problem in Codex and its workarounds.
- **Cursor:** in `.cursor/mcp.json` or `~/.cursor/mcp.json`: `{ "mcpServers": { "comfy-cloud": { "url": "https://cloud.comfy.org/mcp" } } }`.
- **Antigravity:** in `mcp_config.json`: `{ "mcpServers": { "comfy-cloud": { "serverUrl": "https://cloud.comfy.org/mcp" } } }`.
- **Cline:** `cline mcp add comfy-cloud https://cloud.comfy.org/mcp --transport http`.
- **OpenCode:** `opencode mcp add comfy-cloud --url https://cloud.comfy.org/mcp`, then `opencode mcp auth comfy-cloud`.
- **Other clients:** a remote HTTP server entry with that address (Windsurf calls the field `serverUrl`).

An API key is only for headless use, where no browser can open. The user creates it and sets it in their own environment (header `X-API-Key`, the forms are on Comfy's page): never in chat or in a shared file.

## Check it

On Claude Code, `ToolSearch` must return the server's tools. Then run a free search such as `search_templates`, never a generation.

## Before anything spends or publishes

- Ask before every run that spends, and say what is known of the price. A standard run is billed per active GPU second. `estimate_credits` prices only partner nodes, so 0 does not mean free.
- Ask before `share_workflow`, which publishes to anyone with the link, and before anything else that publishes or sends.

## Getting the files

`get_output` returns a signed download command. Run it unchanged, only for the user's own job, and only when it is a plain download to a path in the project.
