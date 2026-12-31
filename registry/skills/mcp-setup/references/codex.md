# OpenAI Codex: connect a service

A page of the `mcp-setup` skill. The order of routes is in `SKILL.md`.

**Checked** 2026-12-31 with Codex CLI 0.180.0 on Linux, signed out, in a throwaway home: adding marketplaces and plugins, the lists with `--json`, `codex mcp add` up to the start of a sign-in, one finished sign-in against a stand-in server on the test machine, and how Codex reads the Stitch block and `disabled_tools`. No sign-in to a real service was finished. Not run: a tool call, a session with a prompt, a ChatGPT sign-in, the desktop app, Windows, macOS. The rest comes from the documentation snapshot `host-library/codex/pages/` (`mcp/mcp.md`, `plugin/plugins.md`, `command/cli-commands.md`) and from the services' own pages, named where used. The one earlier run with tools is in `comfy-local.md`.

## `agents connect --host codex`

This package has a command that uses the routes of this page: `agents connect --host codex <names>` (for example `agents connect --host codex context7 figma`). You may offer it: the user runs it, reads the exact commands and confirms. Do not run it yourself: in a shell without a terminal, names run without a question. Offer it only when `agents connect --help` is there and lists `--host`; else the command is not on this computer: follow the steps below, and download nothing for it.

It runs only Codex's own commands and writes no key. It does not make Codex a harness that `agents add` offers.

Without the command, the lead may run the plugin and local commands of this page after the user's yes, once the user has checked that no server of that name is there; a hosted one is the user's to run.

## See what is connected

In the TUI, `/mcp` lists the active servers; `/plugins` shows installed plugins. The desktop app shows servers under Settings, MCP servers. `codex plugin list` shows the plugins. `codex mcp list` shows the servers, those of enabled plugins too; let the user run it and report one server's status, because it can show values and keys of other servers. It also asks each hosted server for its sign-in state over the network.

## Where it is written

`codex plugin add` and `codex mcp add` write for the user, in every project: there is no project option. `codex mcp add` replaces an entry of the same name without asking and drops the user's own header settings, so look first. A claude.ai connector is nothing that Codex can use: Codex has its own apps, under `/plugins`.

A `[mcp_servers.<name>]` table that holds only `enabled` makes every Codex command fail ("invalid transport"). Never write one to switch a service on or off. `enabled = false` in a trusted project's `.codex/config.toml` wins over the user's file.

## Plugin

| Service | Commands |
|---|---|
| figma, github, higgsfield | `codex plugin add figma@openai-api-curated`, `github@...`, `higgsfield@...` from the same catalogue |
| context7 | `codex plugin marketplace add upstash/context7`, then `codex plugin add context7@context7-marketplace` |
| apify | `codex plugin marketplace add apify/apify-codex-plugin`, then `codex plugin add apify@apify-plugins` |

OpenAI's catalogue is `openai-api-curated` when signed out or with an API key, and `openai-curated` with a ChatGPT sign-in (from Codex's source, not seen). `codex plugin marketplace list` shows which one is there; use that name. It is there only after Codex was started once: before that, the list is empty and the add fails with "was not found".

GitHub's plugin signs in through the browser and needs no token (read in its manifest). `codex plugin add` starts no sign-in, and on a switched-off plugin it switches it on. The publisher chooses a plugin's version, not we. With a ChatGPT sign-in Codex can use the app of the same name instead of the plugin's server (Figma, GitHub; from Codex's source). Start a new session before using the plugin. The IDE extension does not support plugins.

A plugin's server can be limited in `config.toml` under `plugins.<plugin>.mcp_servers.<server>` (`enabled`, `enabled_tools`, `disabled_tools`, `default_tools_approval_mode`).

## Hosted address

For Firecrawl and the media servers:

```bash
codex mcp add firecrawl --url https://mcp.firecrawl.dev/v2/mcp-oauth
codex mcp add klingai --url https://kling.ai/mcp
codex mcp add elevenlabs --url https://api.elevenlabs.io/v1/mcp
codex mcp add fish-audio --url https://api.fish.audio/mcp
```

The user runs these. Where the server asks for a sign-in, `codex mcp add --url` saves the entry, prints an address, opens the browser and waits; no option stops that. The entry stays when the wait is ended.

For Firecrawl, switch off the tool that can overwrite a team's saved instructions, in the table that was written:

```toml
[mcp_servers.firecrawl]
url = "https://mcp.firecrawl.dev/v2/mcp-oauth"
disabled_tools = ["firecrawl_save_skill"]
```

Where a plugin does not fit, the other hosted addresses are GitHub `https://api.githubcopilot.com/mcp/`, Context7 `https://mcp.context7.com/mcp`, Apify `https://mcp.apify.com` and Figma `https://mcp.figma.com/mcp`. A token comes from an environment variable the user sets (`bearer_token_env_var = "NAME"`), never from a value in the file.

## Local, pinned

```bash
codex mcp add playwright -- npx -y @playwright/mcp@0.0.83
codex mcp add chrome-devtools-mcp -- npx -y chrome-devtools-mcp@1.10.1
codex mcp add markitdown -- uvx markitdown-mcp@0.0.1a7
```

Context7 has a plugin; for a fixed version use this instead:

```bash
codex mcp add context7 -- npx -y @upstash/context7-mcp@4.9.2
```

The pins are the ones of the Claude Code page. The servers were not started by Codex.

## A service that needs your key

The lead never asks for the value and never runs these.

**Stitch.** `codex mcp add` has no option for a header, so the user puts this in `~/.codex/config.toml`. It names a variable and holds no key; the user sets `STITCH_API_KEY` in the environment that Codex starts in.

```toml
[mcp_servers.stitch]
url = "https://stitch.googleapis.com/mcp"
env_http_headers = { "X-Goog-Api-Key" = "STITCH_API_KEY" }
```

**image-gen.** The user runs `codex mcp add image-gen --env GEMINI_API_KEY=<your-ai-studio-key> ...` with the other settings and the version of the Claude Code page. The entry is for every project, so `IMAGE_OUTPUT_DIR` names one folder for all of them.

## Tool names, sign-in, restart

- A configured server's tools are named `mcp__<server>__<tool>` (the hooks page of the docs). The names of a plugin server's tools are not documented.
- Sign in with `codex mcp login <name>` (OAuth, HTTP servers, a plugin's server too); the user does this. `--no-browser` prints the address instead of opening it.
- After a plugin install or a new server, start a new session. In the desktop app, restart after saving a server.
- Take one away with `codex plugin remove <plugin>@<marketplace>` or `codex mcp remove <name>`.
- A `config.toml` that Codex cannot read stops every command; the message names the file and the line.

## Open faults of Codex

Subagents can lack the MCP tools of the main session ([issue 16475](https://github.com/openai/codex/issues/16475)). In the desktop app, a plugin's Skill can load while its MCP tools are absent ([issue 38342](https://github.com/openai/codex/issues/38342)). Check the tools where they are used.

## ComfyUI

Two ways, each with this Host's form: [local](comfy-local.md) and [cloud](comfy-cloud.md).
