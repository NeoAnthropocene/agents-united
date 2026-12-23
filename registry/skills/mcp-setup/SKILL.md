---
name: mcp-setup
description: Comprehensive setup, configuration, and hardening runbook for Model
  Context Protocol (MCP) servers across all AI clients (Antigravity, Cursor,
  Cline, Claude, OpenCode, Codex) in Fully Operational and Limited Operational
  modes.
metadata:
  author: agents-united
  version: 2.0.0
  license: MIT
  icon: 🔌
---

# MCP Server Setup & Multi-Client Hardening

## Overview & Purpose
On Claude Code, a lead that proposes an install reads [installs, restarts and routes](references/lead-preflight.md) before it asks.

The `mcp-setup` skill provides deterministic instructions, configuration templates, and hardening procedures for installing and managing Model Context Protocol (MCP) servers across all supported AI developer clients and runtime environments.

For opted-in audio or generated footage, open [media setup](references/media-setup.md), then the dated [provider/auth cards](references/media-providers.md). This branch includes a credential-free HTTP template and a bounded Kie/BytePlus API helper; accounts, keys, OAuth and paid jobs remain explicit project choices. Local/supplied media remains available. Read this media branch before applying the general modes below to a media service.

It defines exact configuration patterns for:
1. **Fully Operational Mode**: Authenticated with API keys/bearer tokens for the selected provider capabilities and account limits, authorized private repository mutations, and deep crawling.
2. **Limited Operational Mode**: Unauthenticated, free-tier, local, or self-hosted configurations operating within public rate limits without external API keys.
3. **Brainstorming / Native Fallback**: Seamless fallback to native workspace tools (`run_command` with git/curl, `grep_search`, `write_to_file`) when MCP servers are omitted.

---

## Supported Host Clients & Config Locations

| AI Client / Host | Configuration File Path | Format / Provisioning Command |
|---|---|---|
| **Antigravity CLI / App** | `~/.gemini/antigravity/mcp/<serverName>` or `.gemini/antigravity/mcp/` | `agy mcp add <name> --type stdio|http --command <cmd> --args <args> --env KEY=VAL` |
| **Cursor** | `.cursor/mcp.json` (Workspace) or `~/.cursor/mcp.json` (Global) | Standard JSON `{ "mcpServers": { ... } }` |
| **Cline (VS Code)** | `cline_mcp_settings.json` (Workspace) or `%APPDATA%/Code/User/globalStorage/saoudrizwan.claude-dev/settings/cline_mcp_settings.json` | JSON with `"disabled": false, "autoApprove": []` |
| **Claude Desktop Chat** | `%APPDATA%/Claude/claude_desktop_config.json` (Win) / `~/Library/Application Support/Claude/claude_desktop_config.json` (Mac) | Standard JSON `{ "mcpServers": { ... } }` |
| **Claude Code (CLI)** | `.mcp.json` (project scope, in the working folder) or `~/.claude.json` (local and user scopes) | `claude mcp add --scope project <name> -- <command> [args...]`; the three routes (manual, plugin, connector), the exact commands of the eight servers, the checks and the restart are in `references/claude-code.md` |
| **Claude Desktop Code tab** | `.mcp.json` (project) or `~/.claude.json` (local/user) | Claude Code configuration, distinct from Chat; follow `references/claude-code.md` |
| **Claude Code VS Code extension** | `.mcp.json` (project) or `~/.claude.json` (local/user) | `anthropic.claude-code`; follow `references/claude-code.md` and start a new conversation after setup |
| **OpenCode** | `opencode.json` or `.opencode/mcp.json` | `opencode mcp install <name>` |
| **OpenAI Codex CLI** | `codex_config.json` (Workspace) | Injected via environment / stdio tool descriptors |

---

## MCP Server Matrix & Setup Modes

### 1. GitHub MCP (`github` / `github-mcp-server`)
- **Purpose**: Repository management, branch creation, pull request workflows, issue triage.
- **Host Naming Note**:
  - In **Google Antigravity**, the server directory identifier is `github-mcp-server` (`~/.gemini/antigravity/mcp/github-mcp-server` or `agy mcp add github-mcp-server ...`).
  - In **Cursor, Cline, and Claude Desktop**, standard configuration keys use `"github"`.
- **Fully Operational (Auth)**:
  ```json
  "github": {
    "command": "npx",
    "args": ["-y", "@modelcontextprotocol/server-github"],
    "env": {
      "GITHUB_PERSONAL_ACCESS_TOKEN": "ghp_yourPersonalAccessTokenHere"
    }
  }
  ```
  *For Antigravity CLI*:
  ```bash
  agy mcp add github-mcp-server --type stdio --command npx --args -y,@modelcontextprotocol/server-github --env GITHUB_PERSONAL_ACCESS_TOKEN=ghp_...
  ```
- **Limited Operational (Unauthenticated)**:
  ```json
  "github": {
    "command": "npx",
    "args": ["-y", "@modelcontextprotocol/server-github"]
  }
  ```
  *(Allows querying public repositories, issues, and releases subject to GitHub unauthenticated IP rate limit of 60 req/hr).*
- **Fallback (No MCP)**: Agents use native Git CLI commands (`git status`, `git checkout -b`, `git commit`, `git push`) via `run_command`.

---

### 2. Firecrawl MCP (`firecrawl`)
- **Purpose**: Deep web crawling, competitor SERP scraping, full-site markdown extraction.
- **Fully Operational (Auth)**:
  ```json
  "firecrawl": {
    "command": "npx",
    "args": ["-y", "firecrawl-mcp"],
    "env": {
      "FIRECRAWL_API_KEY": "fc-yourFirecrawlApiKeyHere"
    }
  }
  ```
- **Limited Operational (Self-Hosted / Local Instance)**:
  ```json
  "firecrawl": {
    "command": "npx",
    "args": ["-y", "firecrawl-mcp"],
    "env": {
      "FIRECRAWL_API_URL": "http://localhost:3002"
    }
  }
  ```
  *(Connects to a local open-source Firecrawl Docker container running on localhost).*
- **Fallback (No MCP)**: Agents use `curl` / `fetch` or static mock market models via `run_command`.

---

### 3. Context7 MCP (`context7`)
- **Purpose**: Up-to-date documentation retrieval, framework library resolution.
- **Fully Operational (Auth)**:
  ```json
  "context7": {
    "command": "npx",
    "args": ["-y", "@upstash/context7-mcp"],
    "env": {
      "UPSTASH_REDIS_REST_URL": "https://your-upstash-url.upstash.io",
      "UPSTASH_REDIS_REST_TOKEN": "your-upstash-token"
    }
  }
  ```
- **Limited Operational (Unauthenticated Public Mode)**:
  ```json
  "context7": {
    "command": "npx",
    "args": ["-y", "@upstash/context7-mcp"]
  }
  ```
  *(Queries public cached library docs without persistent user storage).*
- **Fallback (No MCP)**: Agents search local markdown documentation and codebase types via `grep_search` and `view_file`.

---

### 4. Playwright MCP (`playwright`)
- **Purpose**: Headless browser automation, visual snapshotting, CRO conversion funnel testing.
- **Fully & Limited Operational (Local Node Runner - No API Key Required)**:
  ```json
  "playwright": {
    "command": "npx",
    "args": ["-y", "@executeautomation/playwright-mcp-server"]
  }
  ```
- **Fallback (No MCP)**: Agents run Playwright scripts via terminal (`npx playwright test`) using `run_command`.

---

### 5. MarkItDown MCP (`markitdown`)
- **Purpose**: High-fidelity document conversion (PDF, DOCX, PPTX, XLSX, HTML) to clean Markdown.
- **Fully & Limited Operational (Local Python/Node CLI - No API Key Required)**:
  ```json
  "markitdown": {
    "command": "uvx",
    "args": ["markitdown-mcp"]
  }
  ```
  *Alternative via Python*:
  ```json
  "markitdown": {
    "command": "python",
    "args": ["-m", "markitdown_mcp"]
  }
  ```
- **Fallback (No MCP)**: Agents ingest plain text or markdown directly.

---

### 6. Chrome DevTools MCP (`chrome-devtools-mcp`)
- **Purpose**: Live DOM inspection, Core Web Vitals profiling (LCP, CLS, FID), network tracing.
- **Fully & Limited Operational (Local Chrome Instance - No API Key Required)**:
  ```json
  "chrome-devtools-mcp": {
    "command": "npx",
    "args": ["-y", "chrome-devtools-mcp"]
  }
  ```
  *Requires Chrome launched with remote debugging port*: `chrome.exe --remote-debugging-port=9222`.
- **Fallback (No MCP)**: Agents run static Lighthouse audits or bundle analyzers.

---

### 7. Google Stitch MCP (`stitch`)
- **Purpose**: AI visual UI generation, canvas rendering, design token construction.
- **Fully Operational (Auth)**:
  ```json
  "stitch": {
    "command": "npx",
    "args": [
      "-y",
      "mcp-remote",
      "https://stitch.googleapis.com/mcp",
      "--header",
      "X-Goog-Api-Key: your-google-stitch-api-key"
    ]
  }
  ```
- **Limited Operational (Unauthenticated / Remote Endpoint)**:
  ```json
  "stitch": {
    "command": "npx",
    "args": ["-y", "mcp-remote", "https://stitch.googleapis.com/mcp"]
  }
  ```
- **Fallback (No MCP)**: Agents generate Tailwind CSS / HTML / React code directly in workspace files.

---

### 8. Figma MCP (`figma`)
- **Purpose**: Design system token extraction, canvas layout inspection, asset exports.
- **Fully Operational (Auth)**:
  ```json
  "figma": {
    "command": "npx",
    "args": ["-y", "ai-figma-mcp"],
    "env": {
      "FIGMA_ACCESS_TOKEN": "figd_yourFigmaAccessTokenHere"
    }
  }
  ```
- **Limited Operational (Community Server)**:
  ```json
  "figma": {
    "command": "npx",
    "args": ["-y", "@modelcontextprotocol/server-figma"]
  }
  ```
  *(Queries public Community files by file ID without private organization access).*
- **Fallback (No MCP)**: Agents use local design tokens defined in `registry/skills/design-system-tokens` and native Antigravity skill `/generative-ui` for rich visual widgets, Tailwind layouts, and interactive UI previews.

---

### 9. Comfy MCP, local (`comfy-mcp`)
- **Purpose**: Drive the user's own local ComfyUI from the agent (official server, stdio, no key, token or account).
- **Offered only** when the System Specs sheet has `comfyui.status` `found` (also right after the user picks a ComfyUI route); never otherwise, and the card probes nothing. It never installs ComfyUI.
- **Install**: after the user picks it, ask one follow-up question, then print the two pinned `uv tool install` lines for the user to run; the lead never runs them. Registration is project scope, after a yes and once the user has confirmed the tools are found, with the card's block for the host (Claude Code, Codex, Cline, Antigravity): telemetry off, seven tools denied.
- **Details, pins, licences and what is unverified**: `references/comfy-local.md`. Comfy Cloud is option B and only pointed to.

---

### 10. Blender Lab MCP (official, opt-in)
- **Offered only** when the user asks to connect Blender: never by default, never by the 3D designer, never auto-approved. Not part of `agency-3d-production`; Blender for the 3D designer stays deferred (ADR 0089).
- **Say first** (Blender's own warning): it "will execute LLM generated code in Blender without any guards"; use it only on a machine without sensitive data, ideally a virtual machine.
- **Install**: the user adds the Claude Desktop "Blender" connector, or downloads the pinned release `v1.0.3` and installs the add-on and `blender-mcp` themselves; the lead installs nothing and guesses no command. No card for the community Blender server.
- **Details, pins, licence and what is unverified**: `references/blender-lab.md`.

---

## Antigravity Subagent MCP & Tool Safety Guardrails

> [!WARNING]
> **Tool Validation Hang Safeguard**:
> In Google Antigravity, specifying an unmapped, misspelled, or unavailable tool name in a custom subagent's `tools:` list causes the subagent execution to **hang indefinitely** during startup.
>
> **Subagent Configuration Rules**:
> 1. **Strictly Native Tools in `tools:`**: Only list verified built-in tools (`view_file`, `write_to_file`, `replace_file_content`, `grep_search`, `list_dir`, `run_command`, `search_web`, `read_url_content`, `generate_image`, `manage_task`, `schedule`).
> 2. **Never Hardcode MCP Tool Names in `tools:`**: Do not list hypothetical or speculative MCP tool names (e.g. `mcp_stitch_generate_screen`, `figma_get_file`) in subagent frontmatter. MCP servers should be configured via the `mcpServers:` array or invoked via `call_mcp_tool`.
> 3. **Declare Domain Skills for Zero-MCP Fallback**: Equip subagents with domain skills (`skills:` frontmatter) so that in Brainstorming or Limited Operational modes (where MCPs are omitted), the specialist executes deterministic playbooks using native tools (`/generative-ui` for design, `run_command("npx playwright test")` for QA, `search_web` for growth).

---

## Universal Multi-Client Configuration Templates

### Cursor (`.cursor/mcp.json`)
```json
{
  "mcpServers": {
    "github": {
      "command": "npx",
      "args": ["-y", "@modelcontextprotocol/server-github"],
      "env": {
        "GITHUB_PERSONAL_ACCESS_TOKEN": "ghp_yourToken"
      }
    },
    "firecrawl": {
      "command": "npx",
      "args": ["-y", "firecrawl-mcp"],
      "env": {
        "FIRECRAWL_API_KEY": "fc_yourKey"
      }
    },
    "context7": {
      "command": "npx",
      "args": ["-y", "@upstash/context7-mcp"]
    },
    "playwright": {
      "command": "npx",
      "args": ["-y", "@modelcontextprotocol/server-playwright"]
    },
    "markitdown": {
      "command": "uvx",
      "args": ["markitdown-mcp"]
    },
    "chrome-devtools-mcp": {
      "command": "npx",
      "args": ["-y", "chrome-devtools-mcp"]
    },
    "stitch": {
      "command": "npx",
      "args": ["-y", "@google/stitch-mcp"]
    },
    "figma": {
      "command": "npx",
      "args": ["-y", "@modelcontextprotocol/server-figma"],
      "env": {
        "FIGMA_ACCESS_TOKEN": "figd_yourToken"
      }
    }
  }
}
```

### Cline (`cline_mcp_settings.json`)
```json
{
  "mcpServers": {
    "github": {
      "command": "npx",
      "args": ["-y", "@modelcontextprotocol/server-github"],
      "env": {
        "GITHUB_PERSONAL_ACCESS_TOKEN": "ghp_yourToken"
      },
      "disabled": false,
      "autoApprove": []
    },
    "firecrawl": {
      "command": "npx",
      "args": ["-y", "firecrawl-mcp"],
      "env": {
        "FIRECRAWL_API_KEY": "fc_yourKey"
      },
      "disabled": false,
      "autoApprove": []
    },
    "playwright": {
      "command": "npx",
      "args": ["-y", "@modelcontextprotocol/server-playwright"],
      "disabled": false,
      "autoApprove": []
    },
    "chrome-devtools-mcp": {
      "command": "npx",
      "args": ["-y", "chrome-devtools-mcp"],
      "disabled": false,
      "autoApprove": []
    }
  }
}
```

### Claude Desktop (`claude_desktop_config.json`)
```json
{
  "mcpServers": {
    "github": {
      "command": "npx",
      "args": ["-y", "@modelcontextprotocol/server-github"],
      "env": {
        "GITHUB_PERSONAL_ACCESS_TOKEN": "ghp_yourToken"
      }
    },
    "firecrawl": {
      "command": "npx",
      "args": ["-y", "firecrawl-mcp"],
      "env": {
        "FIRECRAWL_API_KEY": "fc_yourKey"
      }
    },
    "playwright": {
      "command": "npx",
      "args": ["-y", "@modelcontextprotocol/server-playwright"]
    }
  }
}
```

---

## Nothing goes out without a yes

Before a push, a public post, a mail send, a paid launch, or a change to live infrastructure or a shared database, name the exact action and its target and wait for the user's yes to that step. An accepted plan is not that yes, unless the user's own words name the action. A worker that cannot ask the user hands the step to its lead.

## Step-by-Step Orchestrator Execution Runbook

### Phase 1 — Host Discovery & Mode Detection
1. On Claude Code (CLI, VS Code extension or Desktop Code tab), identify the client and actual project folder; use `ToolSearch` and the user's selected-server connection status. Do not read credential-bearing MCP configuration (`~/.claude.json` or a potentially credentialed `.mcp.json`), dump environment values or inspect auth tokens. Mark missing evidence unverified. On other hosts, inspect the active environment and workspace configuration files (`.cursor/mcp.json`, `cline_mcp_settings.json`, `.gemini/antigravity/mcp/`, `claude_desktop_config.json`).
2. Classify the execution envelope:
   - **Fully Operational**: Target MCP servers present with valid auth tokens.
   - **Limited Operational**: MCP servers present without auth tokens.
   - **Brainstorming / Native Fallback**: Zero MCP servers configured.

### Phase 2 — Guided Setup & User Choice
1. On Claude Code, ask which providers or accounts the user has, never for credential values. Print placeholders for the user to configure outside the chat; the generic Fully Operational option below means that private human step. If prerequisites are missing or unauthenticated, the Orchestrator presents an interactive choice to the user:
   ```markdown
   > [!NOTE]
   > **MCP Tooling Setup Options**:
   > 1. **Fully Operational**: Provide API keys (e.g. `FIRECRAWL_API_KEY`, `GITHUB_PERSONAL_ACCESS_TOKEN`) for full cloud capabilities.
   > 2. **Limited Operational**: Run free/local MCP servers (Playwright, MarkItDown, Chrome DevTools, Context7) without API keys.
   > 3. **Brainstorming Mode**: Use native workspace tools (`git`, `curl`, `write_to_file`) with zero MCP setup.
   ```
2. The user can switch modes anytime via `/mode operational`, `/mode limited-operational`, or `/mode brainstorming`.

### Phase 3 — Provisioning & Validation
1. **On Claude Code, follow `references/claude-code.md`:** install only after the user's yes, in project scope with the `--` before the command; use `ToolSearch` and the user's connection-status report for credentialed servers, reserving `claude mcp get` and `claude mcp list` for known credential-free configuration; then restart, because a running session never loads a server added after it started. A credentialed server is printed with a placeholder for the user to run, never run for them. To look for a plugin that carries an integration, run `node ${CLAUDE_SKILL_DIR}/scripts/find-plugin.mjs <word>` (read-only: it prints the surfaces, the source and the install command from the catalogs on disk); a plugin install is followed by the user's `/reload-plugins --force`, not a restart, and a connector is a directory link that only the user can authorise. For `image-gen`, use the reference's **Desktop Code image setup** in Desktop: a credential-free project template with Gemini, OpenAI and Seedream holders, human entry of keys in the Local editor and a fresh GUI conversation. CLI and VS Code retain the user's terminal command route.
2. On the other hosts, if the user chooses to provision MCP servers, execute the corresponding client configuration or CLI commands:
   ```bash
   agy mcp add firecrawl --type stdio --command npx --args -y,firecrawl-mcp --env FIRECRAWL_API_KEY=fc_...
   ```
3. Validate server connectivity and report status in the session summary.

---

## Verification & Validation Checklist
- [ ] Config paths match host OS conventions (Windows `%APPDATA%`, macOS `~/Library/Application Support`).
- [ ] JSON blocks contain valid syntax with escaped quotes.
- [ ] Both Fully Operational (with env vars) and Limited Operational (without env vars) configurations provided.
- [ ] Fallback native tool alternatives documented for all 8 MCP servers.
- [ ] Mode switching syntax (`/mode operational`, `/mode limited-operational`, `/mode brainstorming`) documented.
