# Comfy MCP, local (`comfy-mcp`)

An opt-in card of the `mcp-setup` skill (Plan 053 IMG-5, D20, D25, D28, extended to every host on 2026-12-12). Facts read 2026-11-29 from PyPI and Comfy's docs (https://docs.comfy.org/agent-tools/mcp, repository https://github.com/Comfy-Org/comfy-mcp). On 2026-12-12 Team SCOUT read the `comfy-mcp` README at tag `v0.11.0` (commit `df37dc8963aabd7a2f66fd401a23cee8190cd4e0`), the 0.12.0 release notes and PyPI metadata. The maintainer adopted the beta server that day. On 2026-12-29 the card moved to 0.14.0 and to one `uvx` line.

## When it is offered

Unasked, it is offered only when the System Specs sheet has `comfyui.status` `found` (any `via`: `folder`, `desktop app` or `comfy-cli`). When the sheet says `not found` or `not determined`, it is not offered unasked. The card itself probes nothing: it reads the sheet and never searches the machine.

The moments: when the user asks to connect ComfyUI, when the user asks for ComfyUI by name, and once the user picks a ComfyUI route in `creative-tech-triage` (a pick whose entry has `runtime: "comfyui"`). If no ComfyUI is found on the machine, say that the local route needs a ComfyUI and offer the cloud ([comfy-cloud.md](comfy-cloud.md)). Which of the two fits whom: [local or cloud](comfy-cloud.md#local-or-cloud).

Then the lead says in one line what the server adds (the agent can search templates, check a workflow against the running server, run it and fetch the outputs) and asks once. A no changes nothing: `run-template.mjs` of `creative-tech-triage` finds, runs and fetches a workflow without this server, and the runbook steps of the route still work by hand.

## What it is

`comfy-mcp` is the official MCP server for a local ComfyUI, a stdio console script. It needs Python 3.10 or newer and wraps `comfy-cli` (1.14.0 or newer, Comfy's words: "the engine every tool wraps"). It needs no key, token or account for local work. The only thing to install first is `uv`: one line fetches both pinned packages from PyPI into uv's own cache and starts the server, and nothing is installed user-wide.

```bash
uvx --from comfy-mcp==0.14.0 --with comfy-cli==1.33.0 comfy-mcp
```

- ComfyUI itself is never installed by this card: the lead never runs `comfy install`, and the server's `install_comfyui` tool is denied. The server takes comfy-cli's default workspace. When that is not the user's ComfyUI, the user runs `uvx --from comfy-cli==1.33.0 comfy set-default <path>` in their own terminal, or the registration sets `COMFY_PROJECT` to the absolute path of the ComfyUI folder (optional: comfy-cli then runs from that folder and takes it as the workspace, seen in the pilot). `COMFY_PROJECT` is a path of this one machine: keep it out of a file the team shares, and use the host's user-wide or local form for it.
- `COMFY_BIN` is not needed in the usual case, because `--with` puts the pinned `comfy` beside the server.
- A running ComfyUI is needed for the execution tools. The user starts it as they always do (`comfy launch`, the desktop app or their own script); the server does not start or launch it here, because `launch_comfyui` and the other lifecycle tools are left to the user.
- The server offers 44 tools (0.14.0). Eight of them are denied or refused in every host below.
- Two tools added in 0.12.0 are read-only. `check_template` checks whether the required models are present. `workflow_models` lists missing models but needs `comfy-cli` 1.31.0 or newer. The pinned 1.33.0 has it. An older one answers `No such command 'models'` and does not name the version it needs (seen with 1.29.0 on 2026-12-24). Even when it returns arguments for `download_model`, that tool stays denied.
- comfy-cli keeps its own settings and job records in the user's app-data folder. Telemetry is switched off with `DO_NOT_TRACK=1` and `COMFY_NO_TELEMETRY=1` in the server's environment; both are passed through to comfy-cli, and every host block below sets them.
- 0.14.0 also has an HTTP transport. It is off by default, and this card does not switch it on.
- **Not the `comfy-local` plugin:** Comfy's own plugin (0.1.0, read at commit `919ca17d`) starts `comfy-mcp>=0.11,<0.12`, an older server without `comfy-cli` (so `comfy` must be on PATH), with no telemetry opt-out and nothing denied.

## The eight denied tools

| Tool | Why it is denied |
|---|---|
| `download_model` | it downloads model files with no hash check; models come from the triage's pinned, hash-checked fetch |
| `download` | the same, for any file URL |
| `install_node` | it installs a third-party custom node pack (runs its code); custom nodes go through `references/custom-nodes.md` of `creative-tech-triage` |
| `install_comfyui` | new in 0.13.0; this card never installs ComfyUI |
| `update_comfyui` | it moves ComfyUI or every node pack to newer code; the user updates their own install |
| `switch_comfyui_version` | it rewrites the ComfyUI checkout (stashes local changes) and reinstalls its dependencies |
| `partner_generate` | it spends Comfy credits on partner APIs; paid services are option B of the triage |
| `auth_login` | it signs in to a Comfy account; this card works with no account |

The server's own confirmation prompts stay on as a second guard: never set `COMFY_MCP_ASSUME_CONSENT`.

## Steps, after the user picks the option

1. The lead asks once. The one yes names both packages, their versions and their source: `comfy-mcp` 0.14.0 and `comfy-cli` 1.33.0 from PyPI, fetched by `uvx`. This replaces D20's "the user runs them", because nothing is installed user-wide any more.
2. After that yes, the lead runs this check, with `DO_NOT_TRACK=1` and `COMFY_NO_TELEMETRY=1` set for the command. It fetches and checks both packages:

```bash
uvx --from comfy-mcp==0.14.0 --with comfy-cli==1.33.0 comfy --version
```

3. The lead registers the server for the host it runs in, with the block of that host below. Where the user edits the file, the lead prints the block.
4. The host is restarted (or a new conversation started) so it loads the server, and the lead checks it with `server_info`: the ComfyUI version, the server address and the graphics card. The user starts ComfyUI when a generation is wanted.

### Claude Code

The CLI, the Desktop Code tab and the VS Code extension read the same files (the restart rules of `references/claude-code.md` apply):

```bash
claude mcp add --scope project comfy-mcp --env DO_NOT_TRACK=1 --env COMFY_NO_TELEMETRY=1 -- uvx --from comfy-mcp==0.14.0 --with comfy-cli==1.33.0 comfy-mcp
```

The server's tools are then named `mcp__comfy-mcp__*`.

Then the deny rules, in the project's `.claude/settings.json` (a deny removes the tool from the model's context):

```json
{
  "permissions": {
    "deny": [
      "mcp__comfy-mcp__partner_generate",
      "mcp__comfy-mcp__auth_login",
      "mcp__comfy-mcp__download_model",
      "mcp__comfy-mcp__download",
      "mcp__comfy-mcp__install_node",
      "mcp__comfy-mcp__install_comfyui",
      "mcp__comfy-mcp__update_comfyui",
      "mcp__comfy-mcp__switch_comfyui_version"
    ]
  }
}
```

The lead merges these into the file and keeps the user's own rules. It writes no allow rule: each remaining tool asks the first time.

### Codex

Codex keeps MCP servers in `config.toml`: the user-wide `~/.codex/config.toml`, or `.codex/config.toml` in a trusted project. The user-wide form is one command for the user to run:

```bash
codex mcp add comfy-mcp --env DO_NOT_TRACK=1 --env COMFY_NO_TELEMETRY=1 -- uvx --from comfy-mcp==0.14.0 --with comfy-cli==1.33.0 comfy-mcp
```

and then the user adds the deny list to the `[mcp_servers.comfy-mcp]` table it wrote. In a trusted project the lead may write the whole table to `.codex/config.toml` after a yes:

```toml
[mcp_servers.comfy-mcp]
command = "uvx"
args = ["--from", "comfy-mcp==0.14.0", "--with", "comfy-cli==1.33.0", "comfy-mcp"]
disabled_tools = ["partner_generate", "auth_login", "download_model", "download", "install_node", "install_comfyui", "update_comfyui", "switch_comfyui_version"]
startup_timeout_sec = 60
tool_timeout_sec = 600

[mcp_servers.comfy-mcp.env]
DO_NOT_TRACK = "1"
COMFY_NO_TELEMETRY = "1"
```

`startup_timeout_sec` is raised because the first start fetches the packages and the server probes the machine once at start; `tool_timeout_sec` because a generation can take minutes. Each tool call asks for approval. A non-interactive `codex exec` refuses every call that needs approval, so a scripted run approves the read-only tools one by one (`[mcp_servers.comfy-mcp.tools.server_info]` with `approval_mode = "approve"`), never the whole server.

### Cline

Cline has no per-tool deny for MCP: a server's tools are all offered, and `autoApprove` lists the ones that run without asking. So the entry keeps `autoApprove` empty and every call asks; the user refuses any call to `partner_generate`, `auth_login`, `download_model`, `download`, `install_node`, `install_comfyui`, `update_comfyui` or `switch_comfyui_version`, and the lead never makes one. The entry goes under `mcpServers` in Cline's MCP settings file (the CLI's is `~/.cline/data/settings/cline_mcp_settings.json`; the IDE extensions open theirs from the MCP Servers panel); the user adds it, or the `cline mcp add` wizard fills it:

```json
{
  "mcpServers": {
    "comfy-mcp": {
      "command": "uvx",
      "args": ["--from", "comfy-mcp==0.14.0", "--with", "comfy-cli==1.33.0", "comfy-mcp"],
      "env": { "DO_NOT_TRACK": "1", "COMFY_NO_TELEMETRY": "1" },
      "disabled": false,
      "autoApprove": []
    }
  }
}
```

### Antigravity

Antigravity reads one `mcpServers` object from `mcp_config.json`: the user's `~/.gemini/config/mcp_config.json`, or the workspace's `.agents/mcp_config.json`, which is meant to be committed (so no `COMFY_BIN` or `COMFY_PROJECT` path goes in it). After a yes the lead merges this entry into the workspace file and keeps the user's servers:

```json
{
  "mcpServers": {
    "comfy-mcp": {
      "command": "uvx",
      "args": ["--from", "comfy-mcp==0.14.0", "--with", "comfy-cli==1.33.0", "comfy-mcp"],
      "env": { "DO_NOT_TRACK": "1", "COMFY_NO_TELEMETRY": "1" },
      "disabledTools": [
        "partner_generate",
        "auth_login",
        "download_model",
        "download",
        "install_node",
        "install_comfyui",
        "update_comfyui",
        "switch_comfyui_version"
      ]
    }
  }
}
```

The other tools run in Ask mode until the user allows them (`mcp(comfy-mcp/<tool>)`).

### Cursor

Comfy's page puts the server in `~/.cursor/mcp.json` (every project) or `.cursor/mcp.json` (one project):

```json
{
  "mcpServers": {
    "comfy-mcp": {
      "command": "uvx",
      "args": ["--from", "comfy-mcp==0.14.0", "--with", "comfy-cli==1.33.0", "comfy-mcp"],
      "env": { "DO_NOT_TRACK": "1", "COMFY_NO_TELEMETRY": "1" }
    }
  }
}
```

There is no per-tool deny documented here for Cursor: the user turns these tools off if the app offers it, and refuses any call to `partner_generate`, `auth_login`, `download_model`, `download`, `install_node`, `install_comfyui`, `update_comfyui` or `switch_comfyui_version`. The lead never makes one.

### Claude Desktop Chat

The user edits `claude_desktop_config.json` (Settings, Developer, Edit Config), adds the entry and restarts the app (Comfy's page):

```json
{
  "mcpServers": {
    "comfy-mcp": {
      "command": "uvx",
      "args": ["--from", "comfy-mcp==0.14.0", "--with", "comfy-cli==1.33.0", "comfy-mcp"],
      "env": { "DO_NOT_TRACK": "1", "COMFY_NO_TELEMETRY": "1" }
    }
  }
}
```

There is no per-tool deny documented here for this app: the user turns these tools off if the app offers it, and refuses any call to `partner_generate`, `auth_login`, `download_model`, `download`, `install_node`, `install_comfyui`, `update_comfyui` or `switch_comfyui_version`. If the app does not find `uvx`, give its absolute path in that file.

## Pins and licences

| Tool | Pin | Status | Licence |
|---|---|---|---|
| `comfy-cli` | 1.33.0 (2026-12-22) | current (the maintainer lifted the 14-day minimum age for it on 2026-12-24) | GPL-3.0-only |
| `comfy-mcp` | 0.14.0 (2026-12-23) | current (follows the latest release by the maintainer's decision, ADR 0090) | AGPL-3.0-or-later or the Comfy commercial licence |

Both are used as separate tools, run by `uvx` from uv's cache and never vendored; ComfyUI is the user's own install. The pins are rows of `registry/tested-pins.json`. `comfy-cli` asks for `comfy-sdk` without an upper limit, so a new fetch can take a newer one (0.9.0 on 2026-12-29).

## Comfy Cloud

The hosted connection is its own page: [comfy-cloud.md](comfy-cloud.md). Local and cloud can run side by side, each with its own sign-in.

## Pilot (2026-12-12)

One Windows 11 machine with a 16 GB NVIDIA card and a running ComfyUI 0.48.2 (a local git install with custom node packs). `comfy-cli` 1.26.0 and `comfy-mcp` 0.11.0 were installed into a scratch virtual environment (not `uv tool install`), with `COMFY_BIN`, `COMFY_PROJECT` (the ComfyUI folder), `DO_NOT_TRACK` and `COMFY_NO_TELEMETRY` set. Run by Team SCOUT (Claude Opus 5.5).

- **A plain MCP client** (the Python `mcp` package, no AI host): 41 tools listed. The machine snapshot was in the server's instructions. `server_info` gave the ComfyUI version, `http://127.0.0.1:8188`, the graphics card and the workspace (taken from `COMFY_PROJECT`, no `comfy set-default`); comfy-cli's tracking setting stayed unset. `search_templates` with "ideogram" gave 14 templates. `run_workflow` refused a Z-Image workflow whose text encoder file was not installed, naming the node, the file and the closest installed names, before anything was queued. With the installed file, the run finished in 9.9 s, and `fetch_outputs` copied the 1,031,046-byte image to the folder asked for.
- **Codex 0.172.0**, with the table above given as `-c` overrides to `codex exec` (no config file written): the model saw 34 tools, and none of the seven denied ones. With approval needed, the calls were refused, as the host says. With `approval_mode = "approve"` on `server_info` and `search_templates` only, both ran and gave the same version, address, card and 14 templates.
- **Cline CLI 3.0.76**, with the entry above in a scratch settings file named by `CLINE_MCP_SETTINGS_PATH`, `autoApprove` set to those two read-only tools for the run, and a free model: both calls ran and gave the same answers.

In a second pilot in a scratch virtual environment with `comfy-cli` 1.29.0, `comfy-mcp` 0.11.0 and both telemetry opt-outs set, a plain MCP client listed 41 tools, `server_info` returned the `COMFY_PROJECT` workspace, `run_workflow` ran the Z-Image Turbo API workflow with the same prompt and seed from ComfyUI's cache in 0.54 s, and `fetch_outputs` copied the 1,031,046-byte image.

With `comfy-mcp` 0.12.0, `comfy-cli` 1.29.0, `mcp` 2.3.0 and both telemetry opt-outs set in a scratch virtual environment, a plain MCP client listed 43 tools, `server_info` and `search_templates` succeeded, `run_workflow` generated a fresh Z-Image Turbo image with a new seed in 3.2 s, and `fetch_outputs` copied the 1,054,056-byte image.

On 2026-12-24 the CLI pin moved to 1.33.0. In a scratch virtual environment with `comfy-mcp` 0.12.0 and both telemetry opt-outs set, a plain MCP client listed the same 43 tools, and 15 read-only tools answered, `check_template` and `workflow_models` among them. This ran against a small stand-in server, not a real ComfyUI: no picture was made with 1.33.0.

## Check of 2026-12-29

One Windows 11 machine, `uv` 0.12.23, Claude Code 2.1.358, with the one-line form above. The first fetch took about 11 seconds (76 packages), a start about 7 seconds. On 2026-12-29 a plain MCP client listed 44 tools; `server_info` answered with `comfy-cli` 1.33.0; `search_templates` with "ideogram" gave 14 templates; `check_template` said the server is unreachable, because no ComfyUI was running yet. In Claude Code the registration above was accepted, and a headless session given that `.mcp.json` showed the server connected with 44 tools named `mcp__comfy-mcp__*`.

Later that day, against a running ComfyUI 0.49.0 with a 16 GB NVIDIA card: `check_template` named the one file missing for the template `image_z_image_turbo_int8`; `fetch_template` said which installed text encoder comes closest; `set_workflow_slot` put it in; `validate_workflow` passed and said no credits are spent; `run_workflow` made a 768 x 768 picture in 7.9 seconds; `fetch_outputs` copied the 768,784-byte file. The picture matched its prompt.

The diff from 0.12.0 to 0.14.0 was read by pattern (process starts, network addresses, `eval`, environment use), not line by line. New: an optional HTTP transport (off by default, loopback only unless `COMFY_MCP_ALLOW_REMOTE_BIND` is set, no authentication), the client's name passed to comfy-cli as `COMFY_MCP_CLIENT`, and `install_comfyui` (0.13.0). OSV listed nothing for `comfy-mcp` 0.14.0 or `comfy-sdk` 0.9.0.

## Not verified

- Claude Code: no tool was called, and the deny rules come from the Claude Code docs.
- Codex, Cline and Antigravity with the one-line form; Cursor and Claude Desktop Chat at all (their blocks come from Comfy's page). Antigravity was not run in any pilot (the host's weekly allowance was nearly used up); `disabledTools` comes from its docs, and an earlier probe saw `disabled` not honoured in a workspace file, so whether `disabledTools` is honoured there is open.
- `comfy set-default`, `COMFY_PROJECT` with the one-line form, the Cline IDE extensions, `cline mcp add`, a project `.codex/config.toml`, a Mac or Linux machine, and the ComfyUI desktop app or portable package.
