# Comfy MCP, local (`comfy-mcp`)

An opt-in card of the `mcp-setup` skill (Plan 053 IMG-5, D20, D25, D28). Facts read 2026-11-29 from PyPI and Comfy's docs (https://docs.comfy.org/agent-tools/mcp, repository https://github.com/Comfy-Org/comfy-mcp).

## When it is offered

Only when the System Specs sheet has `comfyui.status` `found` (any `via`: `folder`, `desktop app` or `comfy-cli`). When the sheet says `not found` or `not determined`, the card is not offered. The card itself probes nothing: it reads the sheet and never searches the machine.

## What it is

`comfy-mcp` is the official MCP server for a local ComfyUI, a stdio console script. It needs Python 3.10 or newer and wraps `comfy-cli` (1.14.0 or newer on PATH, Comfy's words: "the engine every tool wraps"). It needs no key, token or account.

- ComfyUI itself is never installed by this card: the lead never runs `comfy install`. The user's existing workspace is pointed to with `comfy set-default <path>`, which the user runs.
- A running ComfyUI is needed for the execution tools. The user starts it with `comfy launch`; the server does not start or launch it.

## Steps, after the user picks the option

1. The two `uv tool install` lines install user-wide tools, so the lead asks one follow-up question (D20), then prints the two `uv tool install` lines for the user to run in their own terminal. The lead never runs them. Comfy's docs use pip; this repository uses `uv` for every Python tool (D25), so the `uv` form is ours.

```bash
uv tool install "comfy-cli==1.26.0"
uv tool install "comfy-mcp==0.11.0"
```

2. The user runs `comfy set-default <path>` for the workspace, and `comfy launch` when a generation is wanted.
3. After a yes, the lead may run the project registration, like the other servers that need no key (the restart rules of `references/claude-code.md` apply):

```bash
claude mcp add --scope project comfy-mcp -- comfy-mcp
```

Before registering, the user confirms in their own terminal that `comfy` and `comfy-mcp` are found (for example `comfy --help` and `comfy-mcp --help`); the lead does not register a server the user has not installed. Only when `comfy` is not on the client's PATH, the registration sets `COMFY_BIN` after the name and before the `--`:

```bash
claude mcp add --scope project comfy-mcp --env COMFY_BIN=<absolute path to comfy> -- comfy-mcp
```

## Pins and licences

| Tool | Pin | Status | Licence |
|---|---|---|---|
| `comfy-cli` | 1.26.0 (2026-11-11) | current: the newest release at least 14 days old on 2026-11-29 (1.27.0 and 1.28.0 of 2026-11-18 and 1.29.0 of 2026-11-24 are younger) | GPL-3.0-only |
| `comfy-mcp` | 0.11.0 (2026-11-16) | candidate until 2026-11-30: 13 days old on 2026-11-29, it may become current on or after that day through `workflow-follow-pins` | AGPL-3.0-or-later or the Comfy commercial licence |

Both are used as separate tools, run from the user's tool folder and never vendored; ComfyUI is the user's own install. The pins are rows of `registry/tested-pins.json`.

## Comfy Cloud (option B)

Comfy Cloud (OAuth, a paid subscription to run generations) is a service under option B of the creative triage; this card only points to it and does not set it up.

## Unverified

Unverified: no install or run was done: the commands come from Comfy's docs, read 2026-11-29. The version of `comfy-cli` on the user's machine and whether `comfy` is on PATH are not in the sheet; the user's own terminal tells.
