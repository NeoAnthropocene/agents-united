![Agents Universe](.assets/image/agents-universe-lockup.png)
![Agents Universe](.assets/image/agents-united-hero-banner_diagram.jpg)

# Agents Universe

[![npm version](https://img.shields.io/npm/v/agents-universe.svg?color=blue)](https://www.npmjs.com/package/agents-universe)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![Tests: Vitest](https://img.shields.io/badge/tests-1000%2B%20passing-brightgreen.svg)](https://vitest.dev/)
[![TypeScript: Strict](https://img.shields.io/badge/TypeScript-Strict-blue.svg)](https://www.typescriptlang.org/)
[![Socket Badge](https://badge.socket.dev/npm/package/agents-universe/latest)](https://badge.socket.dev/npm/package/agents-universe/latest)

### Expert AI agent teams for Claude Code, the pilot harness.

Agents Universe is a catalogue of **expert AI agent teams, curated by AI engineers**, and the package manager that installs them. Install a team once — **orchestrators** (team leads), **sub-agents** (specialists), **skills** (runbooks and playbooks) and **guardrails** — and run it in **Claude Code**, the pilot **AI agent harness** (the tool that runs the agent loop). More harnesses are on the list below. Each team is wired as a **delegation graph**: the lead plans with you, specialists work in parallel, and nothing ships until it has been verified.

| Harness | Status | Where the team lands |
| :--- | :--- | :--- |
| **Claude Code** | ✅ Pilot: the only harness you can choose. Native package by default | `.claude/agents/`, `.claude/skills/`, `.claude/rules/` |
| **Codex** | 🗓 TBA, next (1) | |
| **Antigravity** | 🗓 TBA (2) | |
| **OpenCode** | 🗓 TBA (3) | |
| **Grok** | 🗓 TBA (4) | |
| **Kimi** | 🗓 TBA, after the four above | |

TBA means "to be announced". No date is given or promised. Cline is no longer supported. If you already have an Antigravity or Cline install, see [Existing installs](#existing-installs).

**In numbers:** 36 end-user bundles (including the `full` suite), plus the under-construction `agent-factory` contributor toolkit and `mock-organization-under-construction` placeholder · 62 canonical agents (9 orchestrators + 53 sub-agents) · 243 skills (169 domain skills + 74 workflow playbooks) · 8 end-user department domains. Inventory comes from `registry/bundles.json` and the current registry directories; a native-only contributor main and six workers are separate from the canonical agent sources.

---

## ✨ Why Agents Universe

| | |
| :--- | :--- |
| **🧩 Built for your harness** | Every AI agent harness has its own tools, hooks, plugin format and orchestration primitives. Agents Universe keeps **one golden base** (agents, Skills, workflows, rules and the Contract Floor) and makes a **native package per harness** from it, written from that vendor's own documentation ([ADR 0025](./docs/adr/0025-native-host-packages-and-host-docs-library.md)). Claude Code is first ([ADR 0141](./docs/adr/0141-claude-code-is-the-pilot-harness.md)). |
| **🕸️ Graph-engineered teams** | Orchestrator → specialist **delegation graphs**: a planning dialogue, a written delegation map, parallel fan-out, one structured hand-back per specialist, a single synthesis point and verification gates. Multi-agent orchestration you can read, audit and rerun. |
| **🪶 Context engineering by default** | Every department installs as a lean **Essentials** bundle. When the work needs more, the orchestrator names the exact addon and offers to install it, so your context window carries only what the project needs. |
| **🛡️ Guardrails that don't move** | A locked **Contract Floor** (identity, scope, output contract, safety) that every native package must keep word for word, on top of built-in git guardrails, secret scanning and test-first discipline. |

---

## 📑 Contents

- [Why Agents Universe](#-why-agents-universe)
- [Quick Start](#-quick-start)
- [Coming from agents-united](#-coming-from-agents-united)
- [How It Works](#-how-it-works)
- [AI Agent Harnesses](#-ai-agent-harnesses)
- [What You Can Install](#-what-you-can-install)
- [Platform & Cloud Tooling](#-platform--cloud-tooling)
- [CLI Reference](#-cli-reference)
- [Organization Bundles](#-organization-bundles)
- [MCP Servers](#-mcp-servers)
- [Safety & Guardrails](#-safety--guardrails)
- [Contributing](#-contributing)
- [Documentation Map](#-documentation-map)
- [Credits & Acknowledgments](#-credits--acknowledgments)
- [License](#-license)

---

## 🚀 Quick Start

**You need:** Node.js 24 or newer, and a project folder that is a Git repository.

### 1. Install a team

```bash
# Try it without installing anything (opens the interactive wizard)
npx agents-universe add

# Or install the CLI, then run it
npm install -g agents-universe
agents add
```

For a team project, add it as a dev dependency instead (`npm install -D agents-universe`) so everyone shares the same lockfile.

The wizard shows the harness line-up, goes on with Claude Code, and asks for the department, then the Bundles. A summary says what comes, where and how many files; below it stands one question, with Install, Change settings (home folder, session guard) and Cancel. To skip every question, name the Bundle and add `-y`. Claude Code is the default target:

```bash
# Software engineering team for Claude Code, from the native package
agents add software-engineering -y
```

### 2. Start working with it

```bash
# Launch the team's lead orchestrator in Claude Code
agents start software-engineering "Add user authentication with tests"

# Add the services the team can use, such as library docs (optional)
agents connect

# Check that everything is wired up
agents doctor
```

`agents start` launches Claude Code. See [AI Agent Harnesses](#-ai-agent-harnesses) for the line-up and for older installs.

### 3. Explore the catalog

```bash
agents list                 # every bundle, grouped by department
agents find playwright      # search bundles, agents, skills, and workflows
agents update               # pull newer catalog versions into your project
agents remove               # uninstall a bundle safely
```

---

## 🔁 Coming from agents-united

The project was called agents-united before. To bring an install made under that name over:

1. If you installed the old package globally, remove it first (`npm uninstall -g agents-united`): both packages bring the command `agents`. An install made with links (the default method) pointed into that package, so it reads as broken until step 3.
2. Install the new package: `npm install -g agents-universe`.
3. Run `agents update --all` in each project that has an install, and `agents update --all --global` for one in your home folder.

`agents doctor` says when an install still uses the old name. Reading commands leave it as it is; `add`, `update` and `remove` move it to the new names. If the move would have to change an installed file that you edited, the command stops, names the file and changes nothing at all until you restore the file as it was installed or run the command again with `--force`. `--force` then does what it always does with an edited file: `add` and `update` can replace it, and `remove` deletes it. Your version is [saved first](#your-own-changes). The command `agents-united` keeps working for now.

---

## 🧭 How It Works

Three ideas explain most of Agents Universe.

### Start small, grow on demand

Installing a department gives you its **Essentials bundle** only: a lead orchestrator plus the few specialists most tasks need. When a task needs more, the orchestrator names the exact **addon bundle** that covers it and offers to install it.

```
You:  "Run a programmatic SEO audit and set up a content pipeline."

orchestrator-marketing: "This needs the SEO & Content Marketing team.
  Your growth-marketing install covers strategy and campaigns.
  Installing the addon now:  agents add seo-content-marketing"
```

You keep a small context footprint, the orchestrator picks the right addon, and addons install into the same scope as the Essentials bundle they extend.

### One golden base, a native package per harness

The registry holds one **golden base**: the agents, Skills, workflows, rules and the Contract Floor. From it, each harness gets a **native package** of its own. Claude Code has the first one. Codex, Antigravity, OpenCode and Grok come next, in this order.

On Claude Code an install has native roles, workflows and guards; Skills and rules come from the shared base, with a header in the Claude Code form. This is the default, and `agents add` needs no flag for it.

**Translated copies** are the earlier method: a role file of the base is rewritten into the harness's format. They are kept only during the transition, behind `--no-native`, and are due for removal when the harness list has moved to native packages.

> [!NOTE]
> **Where the rollout stands.** Native files are authored in this repository and installed by plain copying — no LLM runs on your machine. The rollout is incremental, and Claude Code is the pilot harness: it has the engineering team and `digital-agency` as authored native packages, among others. The repository also holds engineering native files for Antigravity from earlier work; it is not offered today. There are 78 native Claude agent sources (1 universal-orchestration, 2 ai-ml-engineering, 3 mobile-development, 2 backend-distributed-systems, 2 qa-automation, 1 secops-cloud-security, 1 secops-application-security, 1 secops-compliance-grc, 2 business-operations-legal, 1 market-intelligence, 1 financial-modeling, 2 deep-research-analytics, 1 lifecycle-email, 1 product-led-growth, 1 paid-acquisition, 1 seo-content-marketing, 1 finops-cost, 1 database-administrator, 1 cloud-infrastructure, 1 sysops-sre, 3 design-research-testing, 2 design-systems-ops, 9 engineering and architecture, 2 business, 3 research, 6 growth-marketing, 2 security, 4 product-design including the design lead, Chris with 12 agency specialists including the optional 3D specialist Arda, and a workspace-only contributor main plus six workers). Factory invocation remains unverified. The native package is the **default for Claude Code**; a role without a native file gets a translated copy. The engineering pilot was checked in interactive sessions on Claude Code 2.1.288 and the Antigravity CLI `agy` 1.2.16, on Windows; the VS Code and IDE surfaces, macOS and Linux were not exercised ([observations](./host-library)). The new Motion/Sound roles have authored-contract, isolated Windows project-scope copy/lifecycle, and bounded headless relay/render evidence on Claude Code 2.1.308. Real-team/frontmatter-hook parity, end-user `full` Bundle installation, global scope, other platforms and live media providers remain **unverified**. The completed implementation and exact verification scope are recorded in [Plan 037](./plans/037-agency-motion-sound.md). This section describes the installation model. Design: [ADR 0025](./docs/adr/0025-native-host-packages-and-host-docs-library.md), [Plan 032](./plans/032-native-host-packages.md).

### Where the files go

A default install is for Claude Code only. It writes `.claude/` and keeps its state in the hidden `.claude/.agents-universe/` folder ([ADR 0022](./docs/adr/0022-canonical-store-optional-installs.md)). You do not get a second folder to look after.

- **`.agents/` is an optional main library.** Add `--canonical-store` (or `--plugin`) to keep it. It is a folder, not a harness.
- Managed files are real **copies** (never symlinks) that start with a managed marker, so `update`, `remove`, and `doctor` only touch files Agents Universe owns (see [Your own changes](#your-own-changes)):

  ```html
  <!-- managed-by: agents-universe | profile: claude-native | canonical: <source> | source: sha256:<hash> | do not edit -->
  ```

Features of the base that a harness cannot take over one-to-one are **declared, not faked**. Every gap is recorded as `mapped`, `approximated`, `degraded`, or `unsupported` in `registry/translation-ledger.json`, and `agents doctor --host claude` prints the entries for your install. The research behind the comparison is in the [Host Primitive Matrix](./docs/host-primitive-matrix.md).

### Orchestrators plan, specialists do

Every department has a **lead orchestrator** that talks to you, plans, and delegates to **sub-agents**. This is what we call **graph engineering**: align with you, plan a delegation map, fan out to specialists in parallel, collect one structured hand-back from each, then synthesize once and verify before delivery. Each specialist follows the same layout: role, a **Skill Consultation Map** (which skill to open for which kind of work), protocol, safety rules, and report format. Code samples and best-practice detail live in the skills, so roles stay short.

| Tier | Bundles | How the orchestrator behaves |
| :--- | :--- | :--- |
| **Tier 1: Domain** | Everything except organization bundles | **Planner-Orchestrator Mode** ([ADR 0015](./docs/adr/0015-planner-orchestrator-mode-for-domain-bundles.md)): plans alone with you (Socratic `/grill-me`, direct skill consultation), then delegates through a written Delegation Map |
| **Tier 2: Organization** | `digital-agency` | **Subagent-First Mode** ([ADR 0014](./docs/adr/0014-subagent-first-planning-loop.md)): plans with you and the team, and runs a bounded specialist council before any execution |

---

## 🤖 AI Agent Harnesses

Agents Universe calls the tool that runs the agent loop an **AI agent harness**. In the code and in some documents it is a "host". The line-up is in the [table at the top](#agents-universe) and in [ADR 0141](./docs/adr/0141-claude-code-is-the-pilot-harness.md).

### Claude Code, the pilot

| What Agents Universe writes | How to launch a team |
| :--- | :--- |
| Agents in `.claude/agents/`, skills in `.claude/skills/` (including each skill's `references/` and `scripts/` folders), rules in `.claude/rules/`, and a guard hook | `agents start <bundle>` (also `--bg`, `--teams`, `--plugin`) |

An install uses the native package: native roles, workflows and guards, with Skills and rules from the shared base. `--no-native` keeps the earlier translated copies during the transition.

### TBA harnesses

Codex, Antigravity, OpenCode and Grok come next, in this order. Kimi follows. `add`, `init` and `update --fanout` refuse them: the command exits with code 1, writes nothing, and names what works today (`-t claude`).

Contributors who develop the next harnesses can pass `--allow-tba-hosts` to `add`, `init` or `update`. It is unsupported. It lets through the TBA harnesses that already have install code; Kimi has none.

### Existing installs

**Claude Code with translated copies** (an install made before the native default, with no recorded choice). `agents update` moves it to the native package and says so. It does this only when the whole install is updated and no file in it is [held](#your-own-changes); otherwise all of it stays translated and the command says why.

The move turns some Skills into [dynamic workflows](https://code.claude.com/docs/en/workflows) of the same name: `/workflow-implement`, `/workflow-review` and `/workflow-test` (and `/workflow-follow-pins` in `agent-factory`). They exist only while Claude Code has dynamic workflows turned on. On Claude Pro that is off until you switch on the "Dynamic workflows" row in `/config`. Without them these commands are missing; `agents update --no-native` brings the Skills back. `agents add` of a further bundle into such an install keeps translated copies, so that no install is mixed, and says that `agents update` moves it.

`--native` and `--no-native` switch a whole install (`agents update --native`), and the choice is recorded. A switch is all or nothing: a switch that names one bundle of several is refused, and with a [held](#your-own-changes) file nothing is changed and the command names the file. On `add` and `init` these flags are refused when they would switch only part of a recorded Claude Code install.

`add` and `update` never drop a harness that an install records. Only `remove` does.

**Antigravity, Grok, OpenCode or Codex.** Grok is the former Cursor: the id `cursor` and the folder `.cursor/` stay. `-t grok` and `-t cursor` mean the same. `agents update`, `agents doctor`, `agents start` (where a launcher exists, as for Antigravity) and `agents remove` keep working without a switch. `agents update <bundle> --fanout claude` adds the Claude Code files. You cannot add a new TBA install. `agents add` without `-t` in a folder whose record names only TBA harnesses does not start a second Claude Code install: it stops and shows both commands (`-t claude`, or `--allow-tba-hosts` with the recorded target).

**Cline.** Cline is no longer supported. An old install can do this:

- `agents remove <bundle>` removes a Cline install completely. It takes the bundle out for every harness of the same install, so Claude Code files that were added beside Cline go too.
- `agents update` leaves the Cline copies as they are, says so with the remove command, and refreshes every other recorded harness.
- `agents doctor` gives one warning, "no longer supported", with the remove command. A direct `agents doctor --host cline` only repeats that warning.
- `agents start` for Cline refuses, `-t cline` and `--fanout cline` are refused, and no switch brings Cline back.
- `agents add` without `-t` in a folder whose record is for Cline only stops and names both commands.
- To go on with Claude Code, run `agents remove <bundle>` first, then `agents add <bundle> -t claude`.

### Your own changes

The files that Agents Universe writes are managed. A managed file is **edited** when you changed its content. A change of line endings alone (CRLF instead of LF) is not saved.

**Before a command replaces or deletes an edited file, it saves a copy of it:**

```text
.agents-universe-backup/<date-time>/<same path as the file>
```

- The folder is in your project. For an install made with `-g`, it is in your home folder.
- The folder has its own `.gitignore`, so Git ignores what is in it.
- Agents Universe never deletes a copy. Remove old copies yourself.
- At the end of its output, directly before the closing line, the command lists each saved file and its copy.
- With `--dry-run` nothing is written, and the command lists what it would save. A few rare moves are [missing from that list](./docs/adr/0142-edited-files-are-saved-before-they-are-replaced-or-deleted.md#consequences-and-limits).

`agents update` writes over an edit in a `.claude/` file that still has its managed marker, also without `--force`, and `agents remove` deletes that file. `agents add` and `agents init` can replace it too. Each of them saves it first. `agents doctor` names such a file before you update.

A file that was **never ours** stops `agents add`, `agents init` and `agents update` before anything is written, also in a dry run. The command names every such file and ends with exit code 1. Move or rename the files, or use `--force`: they are saved first, then replaced.

Two things are **held**: a changed file in the `.agents/` main library, and a managed file whose marker line you removed. `agents update` then skips every bundle that uses the file, and `agents remove` refuses. With `--force`, your version is saved, and then the file is replaced or deleted.

**To get your text back,** compare the saved copy with the new file. Put a change that should last in a file under a name of your own: `CLAUDE.md`, your own rule in `.claude/rules/`, or your own agent or Skill (copy a managed one, give it a new name and delete the marker line). `update` and `remove` leave these files alone. Text that you copy back into a managed file is an edit again.

**Not saved:**

- Settings and MCP files, such as `.claude/settings.json` or `.mcp.json`. They are yours: Agents Universe only adds or takes out its own entries.
- An edited session guard script. It is left as it is.
- A link that you put in place of a managed file or folder. Only the link is removed; its target is not touched.

**When a copy cannot be saved,** the command stops with exit code 1 and names the file and the reason. That file is not changed. Files before it may already be changed: fix the cause and run the command again. If `.agents-universe-backup` itself cannot be used (it is a file, a link, or cannot be written), the command stops before it changes anything.

`agents start` picks the harness from your lockfile when it can. Pass `--host claude|antigravity` to choose.

> [!IMPORTANT]
> **Tested environments.** The pilot, **Claude Code**, has been checked by hand (guards, delegation, and the Windows PowerShell paths). Earlier work also checked the **Google Antigravity** desktop app and CLI; that does not make it a choice today. Grok (`.cursor/`), OpenCode, and Codex projections exist in the code and are unverified. Feedback and issue reports are welcome.

> [!NOTE]
> **Antigravity CLI, for existing installs.** In owner probes on `agy` 1.2.13, `--agent <name>` did not load agents from the workspace in either folder layout ([Plan 031](./plans/031-antigravity-agent-discovery-spike.md)). The route that was seen to work is the desktop app: open the workspace and @-mention the orchestrator file in `.agents/agents/`. `agents start --host antigravity` prints that route when `agy` is missing.

Frontmatter fields of the canonical role files (`hooks:`, `permissionMode:`, `commandExecutionPolicy:`, and similar) do not all carry over to every harness. A translated copy can degrade to "system prompt plus tool list", and the ledger records each difference.

---

## 📦 What You Can Install

### Bundles by department

An **Essentials** bundle is the starting team for a department. **Addons** extend it, and each one inherits its Essentials bundle.

| Department | Essentials | Addon bundles | Lead orchestrator |
| :--- | :--- | :--- | :--- |
| **🌐 Universal** | `universal-skills` ⭐ (recommended baseline) | `universal-orchestration` (guided routing), `full` (end-user suite) | `orchestrator-universal` |
| **🛠️ Software Engineering** | `software-engineering` | `frontend-engineering`, `backend-distributed-systems`, `mobile-development`, `qa-automation`, `devops-engineering`, `ai-ml-engineering` | `orchestrator-engineering` |
| **🏛️ System Architecture & SRE** | `system-architecture` | `sysops-sre`, `system-architecture-cloud`, `system-architecture-data`, `system-architecture-finops` | `orchestrator-system-architecture` |
| **🎨 Product Design** | `product-design` | `design-systems-ops`, `design-research-testing` | `orchestrator-design` |
| **📈 Growth & Marketing** | `growth-marketing` | `seo-content-marketing`, `performance-paid-acquisition`, `product-led-growth`, `lifecycle-email-marketing`, `marketing-media-production` | `orchestrator-marketing` |
| **🔒 Security Operations** | `security-operations` | `secops-cloud-security`, `secops-application-security`, `secops-compliance-grc` | `orchestrator-security` |
| **🔬 Deep Research** | `deep-research` | `deep-research-analytics` | `orchestrator-research` |
| **💼 Business Strategy** | `business-strategy` | `business-financial-modeling`, `business-market-intelligence`, `business-operations-legal` | `orchestrator-business` |
| **🏢 Organization** | `digital-agency` ⚡ | Official Remotion Skills obtained upstream when selected | `orchestrator-digital-agency` |

```bash
agents add software-engineering        # one bundle
agents add domain:marketing            # a whole department
agents add qa-automation               # an addon
agents add full                        # end-user suite; excludes contributor-only content
```

> Official Remotion Skills are obtained directly from upstream or a compatible plugin; Agents Universe does not redistribute them. The original Remotion production helpers remain included. Follow the [setup and migration guide](registry/skills/remotion-production/references/official-agent-skills.md), preserve existing managed edits, and verify the applicable upstream terms and runtime eligibility.

> [!NOTE]
> **Maturity.** `software-engineering`, `product-design`, and `universal-orchestration` are marked **stable**. `digital-agency` and the other bundles are usable but still being hardened. The CLI gates bundles marked under construction behind `--allow-under-construction`.

<details>
<summary><strong>🔍 Full roster: which agents each bundle contains</strong></summary>

<br>

#### 🌐 Universal
- **`universal-skills`** ⭐: Socratic grilling, PRD generation, ADRs, session handoff, MCP setup. No agents, skills only.
- **`universal-orchestration`**: `orchestrator-universal`, the Prime Orchestrator front door. It grills ambiguous requests, routes to the right department using its Domain Atlas, installs with consent, and hands off. Like every Bundle, it ships `host-agent-router`, `handoff` and `git-guardrails`. Only an explicit request to use another host CLI activates routing (Antigravity, Codex, Copilot or Claude); the lead names the hosts and account spending, using existing consent for the same hosts and scope where given. Department leads do not preload the router. Installed availability and opt-in wording are checked offline; unprompted model behavior remains unverified ([ADR 0066](docs/adr/0066-dormant-router-contract-in-every-bundle.md)).
- **`full`**: the end-user suite; contributor-only content is excluded, while shared end-user skills remain included.

#### 🛠️ Software Engineering
- **Lead**: `orchestrator-engineering`
- **`software-engineering`**: `subagent-backend-architect`, `subagent-frontend-architect`, `subagent-code-reviewer`, `subagent-repo-index`
- **`ai-ml-engineering`**: `subagent-ml-platform-engineer`, `subagent-ai-model-architect`
- **`mobile-development`**: `subagent-ios-architect`, `subagent-android-architect`, `subagent-cross-platform-specialist`
- **`frontend-engineering`**: `subagent-frontend-architect`, `subagent-accessibility-lead`
- **`backend-distributed-systems`**: `subagent-distributed-systems-architect`, `subagent-data-engineer`
- **`qa-automation`**: `subagent-qa-automation-lead`, `subagent-e2e-tester`
- **`devops-engineering`**: `subagent-devops-engineer`

#### 🏛️ System Architecture & SRE
- **Lead**: `orchestrator-system-architecture`
- **`system-architecture`**: `subagent-system-architect`, `subagent-backend-architect`
- **`sysops-sre`**: `subagent-sysops-sre-lead`
- **`system-architecture-cloud`**: `subagent-cloud-infrastructure-architect`, `subagent-system-architect`
- **`system-architecture-data`**: `subagent-database-administrator`, `subagent-backend-architect`
- **`system-architecture-finops`**: `subagent-finops-cost-engineer`, `subagent-system-architect`

#### 🎨 Product Design
- **Lead**: `orchestrator-design`
- **`product-design`**: `subagent-ui-designer`, `subagent-ux-strategist`, `subagent-interaction-designer`
- **`design-systems-ops`**: `subagent-design-systems-architect`, `subagent-design-ops-lead`
- **`design-research-testing`**: `subagent-design-researcher`, `subagent-designer-toolkit-expert`, `subagent-prototype-tester`

#### 📈 Growth & Marketing
- **Lead**: `orchestrator-marketing`
- **`growth-marketing`**: `subagent-marketing-growth-strategist`, `subagent-marketing-content-strategist`, `subagent-marketing-conversion-specialist`, `subagent-marketing-campaign-specialist`, `subagent-marketing-creative-designer`
- **`seo-content-marketing`**: `subagent-seo-specialist`, `subagent-marketing-content-strategist`
- **`performance-paid-acquisition`**: `subagent-paid-acquisition-specialist` plus creative, campaign, and conversion specialists
- **`product-led-growth`**: `subagent-plg-strategist` plus growth and conversion specialists
- **`lifecycle-email-marketing`**: `subagent-lifecycle-email-specialist`, `subagent-marketing-campaign-specialist`
- **`marketing-media-production`**: `subagent-motion-designer`, `subagent-sound-designer`

#### 🔒 Security Operations
- **Lead**: `orchestrator-security`
- **`security-operations`**: `subagent-security-engineer`
- **`secops-cloud-security`**: `subagent-cloud-security-architect`, `subagent-security-engineer`
- **`secops-application-security`**: `subagent-appsec-penetration-tester`, `subagent-security-engineer`
- **`secops-compliance-grc`**: `subagent-compliance-grc-specialist`, `subagent-security-engineer`

#### 🔬 Deep Research
- **Lead**: `orchestrator-research`
- **`deep-research`**: `subagent-deep-research`, `subagent-socratic-mentor`, `subagent-repo-index`
- **`deep-research-analytics`**: `subagent-statistical-analyst`, `subagent-literature-patent-analyst`, `subagent-deep-research`

#### 💼 Business Strategy
- **Lead**: `orchestrator-business`
- **`business-strategy`**: `subagent-business-panel-experts`
- **`business-financial-modeling`**: `subagent-financial-analyst`, `subagent-business-panel-experts`
- **`business-market-intelligence`**: `subagent-market-intelligence-analyst`, `subagent-business-panel-experts`
- **`business-operations-legal`**: `subagent-legal-contract-analyst`, `subagent-operations-strategist`, `subagent-business-panel-experts`

#### 🏢 Organization
- **`digital-agency`** ⚡: an 11-specialist cross-functional AstrolabsAI team led by `orchestrator-digital-agency` (Chris): growth strategist, campaign, content, creative, and conversion specialists, SEO specialist, frontend architect, QA automation lead, compliance/GRC specialist, Motion Designer and Sound Designer. See [Organization Bundles](#-organization-bundles).

</details>

### Skills

The 243 skills are open-standard [Agent Skills](https://agentskills.io) (`SKILL.md` folders). 169 are **domain skills** (best practices, runbooks, platform guides and the contributor authoring skills) and 74 are **workflow playbooks** (`workflow-*`) that guide a multi-step task such as `/workflow-implement` or `/workflow-review`. Third-party skills keep their upstream licence in their own folder; see [Credits](#-credits--acknowledgments) and [`docs/skill-intake.md`](./docs/skill-intake.md).

---

## ⚡ Platform & Cloud Tooling

Operational playbooks for modern cloud, AI, and edge infrastructure ship as skills:

| Platform | Skill | Covers |
| :--- | :--- | :--- |
| **Modal.com** | `modal-serverless-python` | Serverless Python, GPU functions (A10G/H100), cold-start layer caching, persistent volumes |
| **Replicate** | `replicate-model-inference` | Hosted model inference, prediction polling and webhooks, hardware provisioning |
| **RunPod** | `runpod-gpu-orchestration` | Cloud and serverless GPU orchestration, vLLM worker containers, network storage |
| **Local LLMs & vLLM** | `local-llm-inference` | Ollama and vLLM serving, PagedAttention, quantization (AWQ/GPTQ/GGUF) |
| **RAG & vector search** | `rag-vector-pipeline`, `vector-database-design` | LangChain and LlamaIndex RAG, hybrid search, rerankers, Qdrant / Pinecone / Chroma |
| **Hugging Face** | `hf-model-evaluation`, `hf-model-training`, `hf-managed-jobs` | Benchmarks (MMLU, GSM8k, RAGAS), TRL/PEFT fine-tuning, managed `hf jobs` |
| **Vercel** | `vercel-deploy-best-practices` | Edge Middleware, Server Actions, ISR revalidation, preview deployments |
| **Lovable / v0 / Bolt** | `ai-prototype-refactoring` | Turning single-file AI prototypes into modular React with design tokens and a11y |
| **Supabase** | `supabase-backend-architecture`, `postgres-best-practices` | Postgres schemas, Row Level Security, Deno Edge Functions, Auth, Realtime |
| **Turso** | `turso-distributed-sqlite` | LibSQL, embedded replicas with auto-sync, database branching |
| **Microsoft Azure** | `azure-infrastructure-bicep` | Bicep IaC, Container Apps with Dapr and KEDA, AKS, Azure OpenAI private endpoints |
| **Cloudflare / Sentry / ClickHouse / Expo** | `edge-security-audit`, `sentry-incident-triage`, `clickhouse-architecture-advisor`, `expo-cicd-workflows` | Edge audits, incident triage, MergeTree design, EAS CI pipelines |
| **Terraform** | `terraform-test-patterns`, `terraform-style-guide` | Native `terraform test`, HashiCorp style conventions |
| **Security tooling** | `semgrep-scanning`, `codeql-scanning`, `sarif-triage`, `supply-chain-risk-audit`, `threat-modeling`, `security-best-practices` | Approval-gated scans, SARIF triage, dependency risk, threat models |

> [!NOTE]
> The Semgrep and CodeQL helper scripts are pure Python (standard library only). They need `python`, `git`, and the `semgrep` / `codeql` binaries on your `PATH`, including on Windows.

---

## 💻 CLI Reference

Every command also runs as `npx agents-universe <command>`. Add `--dry-run` to `add`, `remove`, `update`, and `start` to preview without changing anything. `agents` alone opens a menu in a terminal: it shows what is installed and its health, and every choice runs one of these commands, names it, and comes back to the menu. In a script, or with `CI` set, it prints what is installed and what to run next. `update` and `start` understand the same short names as `add`; an unknown name is an error with exit code 1.

| Command | What it does |
| :--- | :--- |
| [`agents add [bundle...]`](#agents-add-bundle) | Install one or several bundles, agents, skills, or departments (wizard when run bare) |
| [`agents list`](#agents-list-and-agents-find) | Show every bundle as a tree (`--json` for machines) |
| [`agents find [query]`](#agents-list-and-agents-find) | Search bundles, agents, skills, and workflows |
| [`agents update [bundle]`](#agents-update-bundle) | Update installed packages and their harness files |
| [`agents remove [bundle]`](#agents-remove-bundle) | Uninstall safely, touching only managed files |
| [`agents start <bundle> [prompt]`](#agents-start-bundle-prompt) | Launch a team's orchestrator in Claude Code |
| [`agents doctor`](#agents-doctor) | Show what is installed, the harness line-up, the checks and the next step |
| [`agents connect [services...]`](#agents-connect) | Set up the services (MCP servers) you tick or type, for Claude Code, or with `--host codex` for Codex |
| `agents factory-check` | Read-only contributor validation of a supplied shared pair and optional Claude agent draft; [scope and prerequisites](./plans/033-slice-4-p2-record-design.md) |
| `agents contract-check` | Read-only shared definition/contract validation without native inputs; [scope and limits](./plans/033-slice-4-p3-contract-design.md) |
| `agents skill-check` | Read-only deterministic check of one Skill folder (`--policy agents-universe-original`, `private-owner`, or `adapted-source`) against the existing quality gates and the frozen corpus; [scope and limits](./plans/033-slice-4-p8-skill-design.md) |
| `agents rule-check --artifact <path>` | Read-only deterministic check of one canonical rule `.md` file (name, size, encoding, line budget, front matter, title, managed marker, and whether the Claude rendering keeps its text); [scope and limits](./docs/adr/0082-authoring-routes-for-rules-workflows-and-hooks.md) |
| `agents workflow-check --artifact <path>` | Read-only deterministic check of one native Claude workflow script, `registry/hosts/claude/workflows/<name>.js` (name, size, encoding, placement, workflow lint, `meta.name`, Skill of the same name, agent types, and whether the installed form keeps the script); the script is parsed, never run; literal agent types are verified and run-time ones are listed in `unresolvedAgentTypes`, not verified; with the native lane on, a pass means the projector would emit the script intact (the check is stricter than the projector) but does not establish installability; [scope and limits](./docs/adr/0082-authoring-routes-for-rules-workflows-and-hooks.md) |
| `agents init` | Set up a workspace and install a default bundle (`-b`, default `software-engineering`) for Claude Code |

### `agents add [bundle...]`

```bash
agents add                                      # interactive wizard
agents add software-engineering                 # one bundle, by name or alias, for Claude Code
agents add software-engineering product-design  # several, checked together before the first is written
agents add domain:engineering                   # a whole department
agents add frontend-engineering -g              # global scope (your home folder)
agents add qa-automation --copy                 # standalone copies, not links
agents add full -y                              # the end-user suite, no prompts
agents add software-engineering --no-native     # translated copies, the earlier method
agents add software-engineering --canonical-store   # also keep the .agents/ main library
agents add software-engineering --copy --dry-run
```

The wizard asks for a department, then shows its bundles in a list that gets shorter while you type. Mark one or several with Tab. A summary with the place, the number of files and the session guard stands above the one question.

With several names, all are checked first: when one is refused, none is installed. If one fails while it is written, the finished ones stay, the rest is not started, and the command that finishes is printed (exit code 1).

**Where and how to install**

| Option | Meaning |
| :--- | :--- |
| `-g, --global` | Install into your home folder (`~/.claude/`, or `~/.agents/` when there is a main library) instead of the project |
| `-s, --symlink` | Link to the central registry cache (default). An install for Claude Code always holds copies, so the wizard does not ask for a method |
| `--copy` | Independent standalone copies you can edit offline |
| `-t, --target <hosts>` | Harness to set up. Default: `claude`. A TBA harness and `cline` are refused; a name that is not a harness is an error when nothing valid is left, and a warning otherwise |
| `--fanout <hosts>` | Also write the files for these harnesses. Today that is `claude`, for example to add Claude Code files to an older install |
| `--allow-tba-hosts` | For contributors who develop the next harnesses. Unsupported. Lets through a TBA harness that already has install code. Never brings Cline back |
| `--canonical-store` | Also keep the `.agents/` main library (by default a Claude Code install has none) |

**Claude Code extras**

| Option | Meaning |
| :--- | :--- |
| `--session-guard[=project\|local\|user]` / `--no-session-guard` | Also guard plain Claude sessions with managed hook entries that run a script file, `.claude/hooks/agents-universe-session-guard.js` beside the settings file (`~/.claude/hooks/...` for the user file). Default location: `.claude/settings.json`; with `-g` it is always `~/.claude/settings.json`. Existing settings are preserved, and invalid JSON is never rewritten. `agents update --all --no-session-guard` removes the entries and the script file again (nothing else in the settings file changes; an entry or a script you edited is left and reported) and `agents update --all --session-guard` puts them back. Both reach only the install of the scope the command addresses (the current project without `--global`, the global install with it; in your home folder both are the same install), and the output names the lockfile it changed and the ones it left. In the user file, the leads' team limit can stay after a removal (see the shared settings file under [Safety](#-safety--guardrails)) |
| `--permission-preset[=verify\|build]` / `--no-permission-preset` | Opt-in pre-approval of a small fixed command set in `.claude/settings.local.json`. Never implied by `-y`. `build` also allows `npm install/run/test`, which executes project code |
| `--plugin` / `--no-plugin` | Also emit the distribution-only Claude plugin package for `claude --plugin-dir` |
| `--native` / `--no-native` | The native package is the default for Claude Code, so `--native` is not needed. `--no-native` installs translated copies, the earlier method, and is kept only during the transition. Either choice switches a whole install and is recorded in the lockfile. The package has 70 end-user native agents (one universal-orchestration role (the universal orchestrator), two ai-ml-engineering roles (the AI model architect and the ML platform engineer), three mobile-development roles (the iOS architect, the Android architect and the cross-platform specialist), two backend-distributed-systems roles (the data engineer and the distributed systems architect), two qa-automation roles (the e2e tester and the engineering QA automation lead), one cloud-security-architect role, one appsec-penetration-tester role, one compliance-grc-specialist role, two business-operations-legal roles (the legal contract analyst and the operations strategist), one market-intelligence-analyst role, one financial-analyst role, two deep-research-analytics roles, one lifecycle-email-specialist role, one plg-strategist role, one paid-acquisition-specialist role, one seo-content-marketing role (the SEO specialist), one finops-cost-engineer role, one database-administrator role, one cloud-infrastructure-architect role, one sysops-sre-lead role, three design-research-testing roles, two design-systems-ops roles, nine engineering and architecture roles, two business roles, the research lead and two research specialists, six growth-marketing agents, two security roles, four product-design roles with the design lead joining the three specialists, plus Chris and eleven agency specialists), the separate workspace-only factory coordinator and six workers when that contributor Bundle is selected, and the dynamic workflows (`workflow-review`, `workflow-implement`, `workflow-test`) in `.claude/workflows/` in place of the skills of the same name. Skills and rules come from the shared base. A role without a native file gets a translated copy. What the flag does for an existing Antigravity install is recorded in ADR [0031](./docs/adr/0031-antigravity-native-install-lane.md) to [0033](./docs/adr/0033-antigravity-skills-installed-as-copies.md) |

**Safety and control**

| Option | Meaning |
| :--- | :--- |
| `--mode <operational\|limited-operational\|brainstorming>` | Execution mode for [organization bundles](#-organization-bundles) |
| `--allow-missing-prereqs` | Install even if MCP servers or packages a bundle expects are missing |
| `--allow-under-construction` | Bypass the gate on bundles still under construction |
| `-y, --yes` | Skip confirmation prompts |
| `-f, --force` | Replace or delete [held files](#your-own-changes). Your version is saved first |
| `--follow-links` | Follow folder links of yours that lead outside the project, for example a linked `.claude`. Without it, `add`, `update` and `remove` stop and name the link. Not needed with `--global` |
| `--dry-run` | Preview without writing |

### `agents list` and `agents find`

```bash
agents list                        # tree grouped by department
agents list --json                 # raw manifest

agents find seo                    # keyword search
agents find -c engineering         # filter by department
agents find gpu -t skill           # filter by type: bundle, agent, skill, workflow
agents find qdrant -i              # pick a match and install it
agents find security --json
```

### `agents update [bundle]`

Detects upstream version drift and offers a batch or per-bundle update. It writes over edits in managed `.claude/` files and [saves your version first](#your-own-changes); [held files](#your-own-changes) make it skip the bundle. It asks before it replaces files that you edited; `-y` or `--all` skips the question, and a run without a terminal does not ask. A Claude Code install with no recorded choice moves to the native package when the whole install is updated and nothing is held, and says so; `agents update --no-native` keeps translated copies. The move changes some Skills into dynamic workflows ([Existing installs](#existing-installs)).

Without `-g`, `update` reaches the installs in this project and also an install in your home folder. With `-g` it reaches only the home folder. `--session-guard` and `--no-session-guard` change only the scope you address.

`-t claude` limits the command to the Claude Code install. Where one record holds the install for Claude Code and another harness, it refuses and names the command without `-t`; the same holds for `agents remove`. `--start` is no longer supported on `add` or `update`; run `agents start <bundle>`.

```bash
agents update                                            # interactive
agents update --all -y                                   # everything
agents update software-engineering --fanout claude      # also (re)write the Claude Code files
agents update --all --no-native                         # stay on translated copies
agents update --dry-run
```

### `agents remove [bundle]`

Lists installed packages with their scope (project or global) and removes only what Agents Universe installed (services added with [`agents connect`](#agents-connect) stay), including managed files you edited: your version is [saved first](#your-own-changes). A bundle shared with another installed bundle keeps the files the other one still needs. It asks before it deletes; `-y` skips the question, and a run without a terminal does not ask.

```bash
agents remove                              # interactive
agents remove mobile-development           # project scope
agents remove mobile-development -g -y     # global scope
```

### `agents start <bundle> [prompt]`

Launches the bundle's lead orchestrator in Claude Code. With an existing Antigravity install it can launch that too.

```bash
agents start software-engineering
agents start software-engineering "Implement user authentication with Vitest coverage"
agents start software-engineering --host claude --dry-run     # print the resolved command, launch nothing
```

| Option | Applies to | Meaning |
| :--- | :--- | :--- |
| `--host <claude\|antigravity>` | all | Choose the harness. Default: read from the lockfile. `antigravity` is for existing installs |
| `-g, --global` | all | Use the global install |
| `--dry-run` | all | Print the plan and argv without launching |
| `--bg` | Claude Code | Run the session in the background |
| `--teams` / `--no-teams` | Claude Code | Force the experimental Agent Teams scaffold on or off. Default: on for organization bundles, off for domain bundles. Set for the spawned process only, never saved |
| `--plugin` | Claude Code | Pass `--plugin-dir` with the bundle's plugin root |
| `--allow-addons` | all | Allow addon installs that the lead recommends, for this session |

For an Antigravity install, the `agy` binary is found on `PATH` or through `AGY_BIN_PATH`. Sessions are launched from an argument array with no shell, so prompt text is never word-split or expanded.

### `agents doctor`

Shows what is installed here and checks it. It audits every harness that the install records. The screen has these parts: Info, Harnesses, Checks, What needs attention, Next step.

Output after `agents add software-engineering -y` in an empty project:

```text
ⓘ Info
  Version     agents-universe 0.15.0
  Install     this project · .claude/
  For         Claude Code
  Bundles     software-engineering (5 agents, 41 skills, of these 9 workflow
              skills)
  Team lead   orchestrator-engineering
  Files       native package · copied
              native roles, workflows and guards; Skills and rules from the
              shared base

Harnesses
  ✔ Claude Code   pilot · 2.1.358 found
                  plugins: yes · Agent Teams (experimental): yes · subagent
                  hand-off: yes
  - TBA           Codex → Antigravity → OpenCode → Grok · later: Kimi

Checks
  ✔ Installed files       207 of 207 unchanged
  ✔ Agent definitions     5 files well formed
  ✔ Role guards           in place in the 5 roles
  ✔ Claude Code version   2.1.358, minimum 2.1.295
  - MCP servers           0 of 6 set up, optional
                          Add them: agents connect

Next step
  agents start software-engineering
  or run claude in this folder: the roles and skills are already there.

✔ Everything that was checked is healthy.
```

`agents doctor --host claude` also shows how Claude Code compares with the shared base roles: the features of the base that are not available or are limited there.

- Every value comes from the lockfile or a real check. A value that is not recorded is left out or says "not recorded". A check that did not run says "not checked".
- Missing MCP servers are one optional line, which names [`agents connect`](#agents-connect). `--host claude` also lists each one with the command that adds it. No secret is printed. An installed plugin that is switched on counts as set up.
- Issues give exit code 1. Warnings alone give exit code 0, and the last line says how many things need attention. Only a run with neither reads as healthy. In a folder where nothing is installed, issues also give exit code 1 (for example a lockfile it cannot read).
- `agents doctor` reports an error when the installed Claude Code is older than 2.1.295. Below that version the guards cannot block when they fail to run. Installs and starts still work.
- A recorded Cline install gives one warning, "no longer supported", with the remove command. It does not change the exit code.
- When a plain `agents update` of a named item repairs what was found, `agents doctor` asks once whether to run it. The default is no. Edited files that it replaces are named first and saved. It does not ask with `--no-repair`, without a terminal, or where `CI` is set, and never for a repair with `--force`.

A `--canonical-store` install counts as a Claude Code install: `.agents/` is a folder, not a harness.

`--host <id>` limits the audit to one harness. An unknown id is an error (exit code 1) that lists the valid ids. A TBA harness that is not installed here says TBA and exits 0 without an audit. A TBA harness that is installed is audited.

```bash
agents doctor                    # every harness the install records
agents doctor --host claude      # Claude Code only
agents doctor --no-repair        # report only, no question
```

---

## 🏢 Organization Bundles

Organization bundles such as `digital-agency` run a whole cross-functional team (strategy, copy, design, engineering, compliance) through the **Model Context Protocol (MCP)** tools you have configured. Installing one prints a prerequisite report, which marks each MCP server and package as detected, partial or missing, and does not block the install.

### Three execution modes

| Mode | Needs | Behavior |
| :--- | :--- | :--- |
| **🚀 Fully Operational** | Authenticated MCP tools (`github`, `firecrawl`, `context7`, `playwright`, `chrome-devtools-mcp`, `figma`); `markitdown` and `stitch` are optional extras that the lead reports when it can call them | Live browser automation, deep crawling, design token extraction, automated GitHub PRs |
| **🌿 Limited Operational** | Local tools only (`git`, `curl`, code generators) | Real work with local browsers and the terminal, no API keys needed |
| **💡 Brainstorming** | Nothing | Strategy, copywriting, and specifications with zero tool calls; suits offline or air-gapped use |

> [!TIP]
> You can start with native tools right away. If a task needs a live integration (for example, "set up Playwright browser testing"), the orchestrator inspects your OS, guides you through configuring the MCP server, tests the connection, and switches modes.

### Motion and sound in the agency

The agency and `full` inventories include nine original media Skills: `motion-design-direction`, `native-motion-production`, `remotion-production`, `video-generation`, `sound-design-direction`, `audio-generation`, `audio-post-production`, `audiovisual-review` and `workflow-agency-motion-production`. Motion owns storyboard, animation, timing and integration; Sound owns sonic direction, sources and final audio. Creative/Brand and Copy keep their approved assets and words; QA and Compliance review evidence. Chris consolidates Media Requests and include/defer/decline during bounded consultation, then obtains input and timing approval. Eleven specialist types are a menu, not a request to launch every role.

The optional standalone `agency-3d-production` Bundle supplies Arda and four original Skills for a Claude-native workspace, along with shared `audiovisual-review`, `handoff`, `system-specs`, `creative-tech-triage`, `external-skill-catalog` and `product-label-wrap`. Direct complete briefs need no agency; Chris routes relevant work to Arda when installed. It is excluded from `full`. Supplied or procedural GLB, project-local Three.js viewer and PNG proof are the initial route, alongside route C (`img2threejs`, Blockout), the Poly Haven helper (`fetch-polyhaven.mjs`) and route A (TRELLIS.2 on `trellis.cpp`, offered by `creative-tech-triage` only for a realistic model from a photo where its per-stage fit allows, set up by `fetch-stack.mjs` and converted locally by `convert-stack.mjs`, never run on a real machine); routes A and C, the Poly Haven helper, other Hosts and live invocation remain **unverified** until a maintainer pilot.

Use Native for simple, short films. For longer or complex films, ask once before timing about HyperFrames, Remotion or Native. Recommend by licence and keep any user choice. See [ADR 0098](docs/adr/0098-the-job-chooses-the-film-renderer.md). Runtime dependencies stay inside the selected media project. Audio can use supplied/recorded assets or an approved local/API/hybrid route; external footage is a separate opt-in. Installing Skills neither installs renderers nor connects providers. Saved preferences and a USD ceiling authorize no paid job. Sound-only WAV/sonic-logo work passes from Sound through applicable review to Chris without Motion or video production. See [ADR 0056](docs/adr/0056-agency-motion-sound-production.md) and [the media workflow](registry/skills/workflow-agency-motion-production/SKILL.md).

Structural validation, file presence, decoded measurements, viewing/listening and rights approval are separate evidence. Scoped local synthetic-signal/render proofs do not establish creative quality. An isolated Windows Claude Native Lane copy install verified media resources, installed helpers, preference preservation, update/reinstall, edited-file protection and removal with user files retained. Refused removal can delete earlier unmodified files before preserving an edited file; it is not atomic. Six bounded Windows Claude fixtures verified ordinary Chris/Motion/Sound relays (plus Creative for the ads); four passed technical checks and two narrated AAC muxes failed the unchanged true-peak ceiling. Their original results are preserved in [Plan 037](plans/037-agency-motion-sound.md). Real-team/frontmatter-hook parity, other installation routes and real provider execution remain **unverified**.

Sound can select a lower processing peak for codec headroom while retaining the approved project ceiling: for example, `mix.truePeakDbtp: -1.5` beneath a saved `-1` ceiling. Higher peaks and conflicting loudness targets are rejected. A fresh installed-helper narrated mux passed the original limits; actual final-mux remeasurement is still required for each signal/encoder. See [audio finishing](registry/skills/audio-post-production/references/finishing.md). The current typecheck/full serial gate passed (228 files; 4824 passed, 209 unchanged skips), followed by a distinct narrated Claude regression at -1.46 dBTP/-16.19 LUFS. No creative, listening, sync or rights approval is implied.

### Planning loop and delivery pipeline

`digital-agency` uses the **Subagent-First Planning Dialogue Loop** ([ADR 0014](./docs/adr/0014-subagent-first-planning-loop.md)): the orchestrator grills you, spawns up to two Planning Sidekicks, runs a Specialist Council (each returns a Scope-of-Work statement of at most 150 words), and shows a **Delegation Map** before any execution. Discussion is bounded by a declarative budget:

| Budget cap | Default | Meaning |
| :--- | :--- | :--- |
| `maxPlanningRounds` | 2 | Orchestrator and council cycles per task |
| `maxPeerExchangesPerPair` | 2 | Directed questions per specialist pair |
| `summaryWordCap` | 150 | Words per Scope-of-Work statement |
| `maxIterations` | 8 | Turn cap (`maxTurns`) on the lead's role file in a translated (`--no-native`) install |

Execution then flows through a four-tier assembly line, so technical and creative work cross-check each other:

```text
Ava (Growth / LTV:CAC) + Chris (Director)
  │ audience brief, target economics, core offer
  ▼
Kaan (Direct Response CRO) + Jamileh (Design System) + Yavuz (SEO Content)
  │ design tokens, persuasive hooks, article pillars, copy schemas
  ▼
Frontend Architect (React / Tailwind) + SEO Specialist + Jale (Social / Ads)
  │ production components, data-testid, GTM dataLayer, ad carousels, UTM taxonomy
  ▼
QA Automation Lead (Playwright E2E) + Compliance GRC Specialist (FTC / GDPR / CASL)
  │ green test assertions, consent-gating checks, disclosure compliance
  ▼
🚀 Production-ready campaign artifacts and a verified PR
```

---

### Build your own organization bundle

Organization (Tier-2) bundles are the most open area for contributors. The registry keeps one deliberate template for them: **`mock-organization-under-construction`** in [`registry/bundles.json`](./registry/bundles.json). It is not a real team and is not counted in the bundle total above; it exists to show the shape of an organization bundle and to exercise the CLI's under-construction gate in tests.

- Copy its entry and set `tier: "organization"`, a `status` (`under-construction` while you build, then `experimental`), `orchestrator`, `agents` and `skills`.
- Add `prerequisites` (`requiredMcps`, packages, environment variables; mark an extra the bundle can use but does not need with `optional: true`, so that the doctor and the install gate do not count it, as `digital-agency` does for `markitdown` and `stitch`) and `modes` (`operational`, `limited-operational`, `brainstorming`), as `digital-agency` does.
- Opt into the planning loop with `planningLoop` (`mode: "subagent-first"` plus a consultation budget) and add `personaAliases` if your team has named personas.
- Try it: `agents add mock-organization-under-construction --allow-under-construction --mode brainstorming --dry-run` resolves the bundle without writing anything. Drop `--allow-under-construction` to watch the gate block it.

Keep the fixture in place while you work; the CLI tests rely on it (`tests/prerequisites.test.ts`). Follow [`docs/skill-intake.md`](./docs/skill-intake.md) for any skills your team adds.

---

## 🔌 MCP Servers

For Claude Code, Agents Universe sets up only what you tick or type, through Claude Code's own commands. An Antigravity install with `--native` also writes the declared servers that need no key into `.agents/mcp_config.json` ([ADR 0032](./docs/adr/0032-antigravity-mcp-wiring.md)). With [`--host codex`](#codex-agents-connect---host-codex), `agents connect` does the same for Codex, through Codex's own commands. A key or a token is never written, asked for or printed. Roles list the servers they use by name, and the harness's own connectors, plugins and MCP configuration supply them.

- **Every orchestrator** declares `context7`, `firecrawl`, and `github`. Engineering, architecture, and security specialists that need current vendor docs also get `context7`, and the security specialists get `github`.
- **On Claude Code**, the native specialist roles name their servers in their `tools:` line, and the leads have no such line, so they can see every server you connected ([ADR 0112](./docs/adr/0112-the-leads-see-every-connected-server.md)). Translated copies carry the servers in `mcpServers:` frontmatter.
- **`agents doctor --host <host>`** lists the declared servers that are not set up, with a command each: for Claude Code, or `agy mcp add ...` (or the address or entry, for a hosted server) for an existing Antigravity install. Plain `agents doctor` shows them as one optional line. A server that an installed bundle lists as an optional extra (`optional: true`, as `digital-agency` does for `markitdown` and `stitch`) is not counted as missing.
- **The `mcp-setup` skill** (in `universal-skills`) walks an orchestrator through configuring a server with you.

### `agents connect`

```bash
agents connect                      # tick the services in a list
agents connect context7 figma       # name them
agents connect context7 --dry-run   # show the commands, run nothing
agents connect context7 -g          # your home folder, for every project
```

For Claude Code. Each service takes the first route we have for it: a plugin from Claude Code's plugin directories, else its hosted address, else a local server at our tested version ([ADR 0148](./docs/adr/0148-services-come-through-claude-plugins-first.md)). Playwright, Chrome DevTools and MarkItDown are always local. The command shows the exact `claude` commands and asks once. With names and `-y`, or with names where there is no terminal, it does not ask; without names and without a terminal it only lists the services. A service whose command needs your key, such as Stitch, is printed for you to run.

Afterwards: in an open Claude session type `/reload-plugins --force` (plugins), or start Claude Code again (servers). Sign in through `/mcp` where asked. The GitHub plugin reads `GITHUB_PERSONAL_ACCESS_TOKEN` from your environment.

Limits:

- A claude.ai connector cannot be seen from outside a session. If you use one for a service, leave that service out.
- Where a service has a connector, the command's list shows its link; only you can approve it.
- Translated role copies, the lead included, cannot use a plugin's tools; only a session without a role can. `agents update --native` moves them to the native package.
- A plugin that is switched off in `.claude/settings.local.json` stays off: switch it on there.
- A plugin's version is the marketplace's choice, not ours.
- In a project, Claude Code writes `.claude/settings.json` (plugins) and `.mcp.json` (servers). Both are shared with everyone who uses the repository.
- `agents remove` leaves the services in place. Take one away with `claude plugin uninstall <id> --scope project` or `claude mcp remove <name> --scope project` (with `-g`: `--scope user`).
- Windows is not tested.

#### Codex: `agents connect --host codex`

```bash
agents connect --host codex                      # tick the services in a list
agents connect --host codex context7 figma       # name them
agents connect --host codex context7 --dry-run   # show the commands, run nothing
```

Sets up services in Codex, and only that. Codex is still TBA for `agents add`: no team is installed for it ([ADR 0149](./docs/adr/0149-codex-gets-its-services-first-and-stays-tba.md)). No installed team is needed.

Each service takes the first route we have for it: a plugin from OpenAI's catalogue (Figma, GitHub, Higgsfield), else a plugin from the publisher's own marketplace (Context7, Apify), else its hosted address (Firecrawl, Kling AI, ElevenLabs, Fish Audio), else a local server at our tested version (Playwright, Chrome DevTools, MarkItDown). Stitch and the image server need your key: what to add is printed for you.

Codex adds services for you, in all your projects, in `~/.codex/config.toml` (or under `CODEX_HOME`); it has no project form. The command shows what it will run and asks once, as for Claude Code. A hosted service needs a person at a terminal, because Codex opens your browser to sign in; without a terminal its command is printed instead. A service that is set up already is left as it is, also one that appears while the question is open. A switched-off server is left off, and the command says where to switch it on. At the end the command reads from Codex what is there.

Afterwards start a new Codex session. Sign in where asked: `codex mcp login <name>`. With a ChatGPT account, Figma and GitHub can be the app of that name under `/plugins` instead. Take a service away with `codex plugin remove <name>@<marketplace>` or `codex mcp remove <name>`.

Limits:

- OpenAI's catalogue is there only after Codex was started once.
- A plugin's version is its publisher's choice, not ours.
- A claude.ai connector is nothing that Codex can use: Codex has its own apps, and this command does not set them up.
- Codex has open faults: subagents [without the MCP tools](https://github.com/openai/codex/issues/16475) of the main session, and in the desktop app a plugin [whose MCP tools are absent](https://github.com/openai/codex/issues/38342).
- Tried with Codex CLI 0.180.0, signed out, on Linux only: no sign-in to a real service was finished and no tool was called. A ChatGPT sign-in, Windows and macOS were not tried.

---

## 🔐 Safety & Guardrails

Safety is layered: policies that every role follows, plus a hook that enforces the most dangerous ones on Claude Code.

**Policies in every orchestrator and sub-agent** (rules such as `git-guardrails`):

- **Protected branches:** no direct commits to `main`, `master`, `production`, or `release/*`.
- **No force-pushes:** `git push --force` and `git push -f` are never allowed.
- **Secret hygiene:** `.env` files, API keys, and tokens are kept out of commits and redacted from output.
- **GPU cost ceilings:** serverless GPU workloads scale to zero (60–300 s) and have concurrency limits.
- **PII scrubbing:** sensitive personal data is masked before embedding or fine-tuning.

**Enforced by the managed guard hook (Claude Code):** a `PreToolUse` hook blocks `git push --force` (but not `--force-with-lease`), `vercel --prod`, and writes to `.env` files (but not `.env.example`), whether the path comes in `file_path` (Write, Edit, MultiEdit) or `notebook_path` (NotebookEdit), or a shell `>` or `>>` redirect to a `.env` path the guard recognises in the command text; `cp`, `mv` and `tee` to `.env` are not seen. It also blocks the common forms of destructive shell commands, in Bash and PowerShell: a recursive delete of a root, home or project folder (`rm -rf /`, `rm -rf .`, `rm -rf ~`, `Remove-Item -Recurse -Force C:\`; `rm -rf node_modules` and `dist` still work), privilege escalation (`sudo`, `runas`, `Start-Process -Verb RunAs`), shutdown and reboot, disk formatting, and cloud resource-group, project or account deletion (`az group delete`, `gcloud projects delete`). It is a seat belt, not a boundary: it reads the command string, so variables, aliases, interpreters, encoded commands and scripts written to a file then run are not seen. The block message says what was blocked and tells you to run it yourself in your own terminal if you mean it. The hook runs in exec form with no shell, so it behaves the same on Windows PowerShell as on macOS and Linux.

- It needs Claude Code 2.1.295 or later, the supported floor: its handler carries `onFailure: "block"`, so a guard that fails to run blocks the call. `agents doctor --host claude` reports an error below that version; installs and starts still work.
- A role's own guard is a hook in the role's file. It runs when the role works as a subagent or as the main session of `claude --agent <role>`. It does not run for an Agent Teams teammate (a teammate does not run its own role file's guard), and for a project install it does not run until you have trusted that exact folder, which a headless `claude -p` run never does (a role installed globally, in `~/.claude/agents`, does not need that step). Add `--session-guard` at install time to cover those cases and plain `claude` sessions too: it writes the guard into your settings, and settings hooks run for teammates, in `claude -p`, and in plain sessions.
- If the session guard cannot do its work (for example its script fails or its input is unreadable), it blocks the call and its message names two commands. Run them in your own terminal, because the session's shell calls are blocked: `agents update --all` repairs the install, `agents update --all --no-session-guard` removes the session guard. The message of a guard in `~/.claude/settings.json` names both possibilities, because that file is shared: the commands with `--global` (a global install recorded the guard), and the same commands without it, run from the project's folder (a project install recorded it, with `--session-guard user` at project scope). `agents doctor` shows the commands of the lockfile it reads and names the folder of a project-recorded guard. The two commands do less than their labels in five cases: (1) the repair command skips a package that has a [held file](#your-own-changes) (and says so; the removal command still removes the guard then); (2) a guard entry you edited by hand is left in place and reported by both; (3) a settings file that is not valid JSON is never rewritten; (4) a script file that is not ours (edited by hand, or a path that is a folder or cannot be read) is never wired or removed: the repair command writes nothing and renews nothing until you delete or restore it, and the removal command leaves that file and says so; (5) a move to another settings file (`--session-guard <where>`) writes the target first and is refused, with the earlier file, its script and the record left exactly as they were, unless the target then holds both current entries and a script that is ours (a script that is not ours, a settings file that is not valid JSON or is a folder, a write that fails, or entries of ours edited by hand there each refuse it, and the output says which). The one exception to "exactly as they were": a script file that was missing and that the earlier file's entries run is re-created, and the output says so. If the strip of the earlier file then fails, the record goes to the target and the output names the file that still holds entries of ours. The session guard's two failure messages (unreadable input, and an exception in the script) and `agents doctor` therefore also give the route that needs no working CLI; an ordinary block message, such as the one for a forced push, does not. The route: delete by hand the hook entries that run `agents-universe-session-guard.js` from `.claude/settings.json` or `.claude/settings.local.json` of the project, or from `settings.json` in the `.claude` folder of your home directory, and then delete that script file in the `hooks` folder beside the settings file (the failure messages inside the script and `agents doctor` say the same thing; `agents doctor` names the exact files). A project and a local settings file in the same `.claude` folder share that one script, so the command that removes the guard from one of them keeps the script while the other still runs it, and says so. Deleting a project-file entry by hand leaves the lockfile saying the guard is on, so the next plain `agents update` writes it back; to keep it off, run the removal command or record it off. A hook whose `node` cannot be started, a timeout and a killed process print no message of this kind (the Host prints only its own notice, and `agents` itself needs Node). The same holds when the script file is missing: `node` cannot load it, Claude Code blocks every guarded call because the hook is set to block when it fails, and no way-out message is printed, because the message lives in the missing file. That is the price of a short notice (see the next point). `agents doctor` reports the state `script-missing` and shows the two commands; run them in your own terminal.
- The session guard's script is a file, not text inside the settings entry. Claude Code prints a hook's whole command line in front of every refusal, so an inline `node -e <script>` put about 2,000 characters of source, including the words of the failure message, in front of every ordinary block. The entries now run `node .claude/hooks/agents-universe-session-guard.js` (written `${CLAUDE_PROJECT_DIR}/.claude/hooks/agents-universe-session-guard.js` in a project or local settings file; the user settings file carries the absolute path under your home folder, because a user-level hook has no placeholder for it), so the notice shows a short path. The file is managed: `agents update` re-creates it when it is missing and renews it when it holds an earlier text of ours; one you edited is left and reported, and `agents doctor` shows `script-modified`. `agents update --all --no-session-guard` and an uninstall of the last bundle remove it with the entries. A guard written by an earlier version (the inline form) shows as outdated in `agents doctor`, and `agents update` renews it where it stands. If a project commits `.claude/settings.json` with the session guard, commit `.claude/hooks/agents-universe-session-guard.js` with it. With `--session-guard local` the script is in the same `.claude/hooks/` folder, which git does not ignore although `.claude/settings.local.json` usually is: commit the script and a teammate who opens the project without the local settings is unaffected (the entries are not there, so nothing runs it), or ignore it and it stays on your machine; either way the script alone guards nothing. A script file that you edited, or a path that is a folder or cannot be read, is never wired: `agents update` writes no entry and converts none until you delete or restore the file, says so, and `agents doctor` shows `script-modified`. If the home folder changes, the entry in `~/.claude/settings.json` shows as outdated and `agents update` renews it.
- `~/.claude/settings.json` is shared by the global install and every project that records a guard there. The session guard has no reference count. A plain `agents update` or install never re-creates a guard that is entirely absent from it, because a way out may have removed it on purpose; `agents doctor` reports it as missing and names the command that puts it back (`agents update --all --session-guard user`, with `--global` for the global install), and an explicit `--session-guard` writes it. A guard that is present but outdated is renewed, and a missing guard in a project or local settings file is restored by a plain update.
- The leads' team limit (written with `--session-guard`; it holds each lead to its team) is shared in that file too. It records who uses which lead, in `~/.claude/hooks/agents-universe-session-team-guard.owners.json`. An install gives up only its own leads, and the limit goes with the last one. A lead stays while another install uses it, also one in a project folder you deleted or moved by hand. It also stays when nothing says who uses it: an earlier version wrote it (only a build from the development branch, before this record existed; no release up to 0.15.0 writes the limit), the owners file was deleted, or it was installed while the script was edited by hand. The whole limit stays when its script was edited by hand, when `settings.json` or the owners file cannot be read, or when the script is missing and may still be needed. An entry you edited is left as it is, also after the last lead. A missing script can make Claude Code refuse every `Agent`, `Task` and `Workflow` call: run `agents update --all --session-guard user` (with `--global` for the global install) from an install that uses the limit. To remove a leftover, when no install needs it: delete the hook entry that runs `agents-universe-session-team-guard.js` from `~/.claude/settings.json`, then delete that script and the owners file in `~/.claude/hooks/`. This removes the limit of every lead; an install that still needs it writes it again with the same command.
- The session guard matches the same tools as the role guards: `Bash` and `PowerShell` for commands, `Write`, `Edit`, `MultiEdit` and `NotebookEdit` for files. A guard written by an earlier version (the earlier matchers, or a script that does not block when it cannot run) shows as outdated in `agents doctor`, and `agents update` renews it where it stands.
- Because the guard blocks when it cannot run, a teammate or a CI machine that has no Node and checks out a project whose committed `.claude/settings.json` holds the session guard is blocked on every shell and file-write call (also when the committed settings file is there but `.claude/hooks/agents-universe-session-guard.js` is not), and sees only Claude Code's own error. This is a decision of the maintainers: a project that does not want that dependency can keep the guard in `.claude/settings.local.json` (`--session-guard local`), which Claude Code keeps out of git.
- The settings file is rewritten as JSON, not edited byte by byte. `agents` keeps the indent, the key order, the trailing newline, the line endings, a leading BOM and the content of every entry that is not its own; a compact or minified file is reflowed, string escapes and number spellings are rewritten, and mixed line endings become one kind. A file with no content is written into; a file that is not valid JSON is never touched.
- To confirm it fires, follow the model-proof steps in [`docs/guard-testing.md`](./docs/guard-testing.md). Asking the model "would you run this?" tests the model, not the hook.

**Least privilege:** each role gets only the tools it needs. For example, `security-engineer` and `appsec-penetration-tester` may run shell commands, but a guard denies `rm -rf`, `DROP`, `shutdown`, and `sudo`.

**Publishing pages (Claude Code):** the roles that make documents (the design roles, the creative and marketing specialists, business and research analysis, and their leads) can publish a prototype, a deck or a one-pager as a private page on your claude.ai account, where your plan and the session allow it, to review in a browser (a design canvas or a deck you can also edit there). The lead asks you before each new page, unless your own request names the deliverable and says to publish it as a page on your claude.ai account: then it does not ask again for that one page. An update of a page you already approved needs no new question. Nothing is shared for you: sharing is your own act in the browser. A `/design` or `/slides` command that you type to a role directly, with its brief, is your go-ahead for that one page; a second page or a page of another type from the same request is new. Besides a design canvas and a deck, a role can publish a design system, a doc, a sheet, a whiteboard or a data page, each for the roles whose deliverables it fits (ADR 0078); each is a new page with its own go-ahead. A deliverable that is itself a working HTML page is published as an HTML page that equals your project files, with the same go-ahead as any page (ADR 0078). The 3D designer can also make an object to print, cut or build as a private Claude 3D Builds page, where your account lists that type: it is a beta on Pro, Max and Ultra plans and counts toward your plan's limits (ADR 0115). A doc or a sheet is written through the `claude.ai Claude Docs` connector, and where that connector is missing the role keeps the files and says there is no page. You turn it off with `"enableArtifact": false` in your Claude Code settings, or by adding `Artifact` to `permissions.deny`; to turn off only docs and sheets, switch off the `claude.ai Claude Docs` connector for the project with the `/mcp` toggle.

Run `agents doctor` at any time to audit schemas, hooks, and lockfile state.

---

## 🧰 Contributing

Maintainers and contributors: setup, the test gates, line-ending traps and the pull request route are in [CONTRIBUTING.md](./CONTRIBUTING.md).

**Developers only: contribute to Agents Universe** is a separate catalog section for authoring and maintaining Agents Universe artifacts. Local drafts do not require an upstream contribution; the upstream route is a reviewed PR to `dev` using [the artifact contribution guide](./docs/artifact-contribution.md).

The lead of the under-construction `agent-factory` Domain Bundle develops this repository through workers ([ADR 0135](./docs/adr/0135-the-agent-factory-is-the-development-environment.md)): `factory-builder` (code and tests), `factory-author` (Skills, role texts and other artifacts) and `factory-triager` (sorting saved issues), with the shared `code-reviewer` and `deep-research`. It also keeps the checked draft way described below.

The under-construction `agent-factory` Domain Bundle contains `author-skill` for one complete skill folder, `author-contract` for a shared definition/contract pair, `author-rule` for one canonical rule and its bundle entry, `author-workflow` for one native Claude workflow for an existing Skill, and the bounded `factory-realizer` worker with its required `realize-artifact` runbook. The realizer prepares one Claude agent draft from a supplied shared pair and checked job. The read-only factory-evaluator with its required evaluate-artifact runbook supplies a separately checked opinion protocol for shared pairs, Skills, Claude agents, rules and workflows. The read-only `factory-sync` worker with its required `sync-host` runbook supplies read-only host-update sync planning: the coordinator starts it and runs its checker before and after. The local candidate also includes the proposal-only `author-bundle` Skill for Domain and Organization templates; P6 and the bounded P7 coordinator have passed their offline gates. The read-only `repo-doctor` Skill (ADR 0080) reports whether this repository is consistent, each finding with evidence and a proposed fix, and changes nothing but its git-ignored report. `skill-host-eval` (ADR 0128) runs the same small tasks with and without one Skill on Claude Code and says whether it made a difference. `live-try` (ADR 0135) installs the changed Bundle into an empty project, starts real sessions with a user's own request after a yes to their number, and reports what the records show; actual Host behavior and the complete Claude stage remain unverified. This delivery is **Claude Code CLI, workspace scope, native lane**:

```bash
agents add agent-factory -t claude --allow-under-construction --copy --session-guard local -y
```

Invoke `/author-skill` with the complete task record: intended user/role, target host/surface, local or upstream intent, absolute source/output roots, references, constraints and evidence budget. The native entry forks Claude's built-in `general-purpose` role and explicitly reads its installed attribution rule before inspecting external sources or writing a draft. The rule is loaded on demand from the skill's references. Validator commands require an explicitly selected reviewed source checkout and Node.js 24+; those checkout tools are not installed with the skill. Local intent ends with a reviewable draft; upstream intent prepares contribution evidence for `dev`.

For realization, the caller provides the fixed job and its retained digest through a foreground `Agent` invocation of `factory-realizer`; `realize-artifact` is preloaded guidance, not a slash command. Installed record helpers check actual pins, scope, baseline, inventory and receipts. The caller independently validates final bytes with the selected checkout's `factory-check` command. Quality review and live behavior remain unverified; see [the bounded design and handoff](./docs/plan-033-p2-verification-2026-10-28.md). Direct `author-skill` installation resolves the complete factory Bundle and its required bindings; direct partial factory-Skill routes remain unavailable.

For quality review, the caller dispatches a foreground `factory-evaluator` with the fixed review job and retained job/candidate digests. Its required `evaluate-artifact` preload supplies the rubric. The worker returns data with caller-provided pins and source citations; the caller saves `result.json`, then runs `node <installed-evaluate-artifact>/scripts/check-review.mjs --job <absolute-job.json> --result <absolute-result.json>`. The checker independently compares paths, bytes, hashes, coverage, citations and selected caller receipts; it executes no recorded command or reviewer. Consistent records retain quality pending, live/execution proof unverified and acceptedDraft false. See [the evaluator design and current evidence](./docs/plan-033-p5-verification-2026-10-29.md); actual invocation and useful independent quality judgments remain unverified.

For host-update sync planning, the coordinator assembles a fixed sync job, runs `node <installed-sync-host>/scripts/check-sync.mjs --job <absolute-job.json>` for the preflight digest, and dispatches a foreground read-only `factory-sync` with that job path and digest. Its required `sync-host` preload supplies the join rules. The worker returns one adaptation plan; the coordinator saves it in the evidence folder and runs the same checker with `--result <absolute-plan.json>`, which recomputes the plan from the job and the listed target records. A plan only proposes: nothing is realized, no library page is refreshed and no hold is cleared. The target list is caller-supplied, and actual invocation and the usefulness of the plans remain unverified.

For shared pair authoring, `/author-contract` uses the built-in foreground `general-purpose` fork with a complete fixed job. Its installed `scripts/draft-pair.mjs` applies already-authored create/reuse/update data and preserves the bounded baseline. The caller checks returned inventory, hashes and diffs, then runs `agents contract-check --registry <absolute-draft> --definition <stem>` on final bytes. This shared-only check establishes neither native delivery nor quality or live behavior; see [the contract-helper design and evidence](./docs/plan-033-p3b-verification-2026-10-28.md).

For retrospective Claude evidence, the package also ships `agents-session-report <absolute-lead.jsonl> --host claude [--json]` and its checked `trim` route. It reuses the current reader with explicit record scope and independent input/output pins. See [the reader guide](./docs/session-report.md) for limits, partial records and sharing review. It starts no live session and supplies no evaluator or process-liveness proof.

It installs only as the native package in a project: other harnesses, `--global`, `--plugin`, `--canonical-store` and `--no-native` are refused. Beside a translated Claude Code install, run `agents update --native` first. `--force` and `--allow-under-construction` do not bypass those delivery gates. Loading and file integrity are checked offline; actual Claude invocation and behavior remain **unverified** pending a separately authorized host session. Explore the toolkit with `agents list`, `agents list --json` or `agents find agent-factory`. Direct `agents add domain:contributor` is refused. Contributor tools stay out of `full`, ordinary department installs and ordinary recommendations ([ADR 0050](./docs/adr/0050-contributor-catalog-boundary.md), [ADR 0052](./docs/adr/0052-slice-3-attribution-first-skill-and-delivery-gates.md)).

Contributions are welcome. The short version:

```bash
git clone https://github.com/NeoAnthropocene/agents-universe.git
cd agents-universe
npm install
npm run build
npm link            # optional: use your local build as the `agents` command
npm test            # full Vitest suite
npm run typecheck   # build plus type-check of source and tests
```

**Requirements:** Node.js 24+, npm 10+ or pnpm, and Git.

### Code standards

- **Strict TypeScript:** no implicit or explicit `any`. Shared interfaces live in `src/core/types.ts`.
- **Decoupled core:** business logic in `src/core/`, terminal I/O in `src/cli.ts`.
- **Idempotent and reversible:** installers and uninstallers record everything in `agents-universe.json`.
- **Test-driven:** write failing tests in `tests/` first. Tests are deterministic (no arbitrary sleeps) and run in four tiers, from unit tests to full catalog audits.
- **Open work:** the Essentials-only guard for `agents add domain:<dept>` and the public GitHub Pages site are tracked in [`ROADMAP.md`](./ROADMAP.md).

### Host docs library and host updates

Each harness has a documentation library under [`host-library/`](./host-library) (not shipped in the npm package): the vendor's machine-readable `llms.txt` index, changelog, curated page snapshots and a lockfile of content hashes. Authoring a native agent, skill, hook or plugin for a harness starts there, never from memory. The library feeds the [Host Primitive Matrix](./docs/host-primitive-matrix.md).

```bash
npm run hostlib:check      # changelog first: what did each harness ship since the last sync?
npm run hostlib:refresh -- --host claude --types hook,tools --advance-changelog
npm run hostlib:verify     # snapshots still match their lockfile hashes
npm run hostlib:audit -- <dir>   # security audit for a quarantined upstream skill folder
npm run hostlib:provenance      # pin each third-party skill to its upstream repo, path and commit
```

The `host-update-sync` maintainer skill (`.claude/skills/`) turns a new upstream release into an adaptation-plan PR against `dev`. Refreshed docs snapshots and upstream skills only enter the repo after a security audit (prompt-injection, obfuscation and risky-script scan, plus a read-only review), which runs before the licence check below. Details: [ADR 0025](./docs/adr/0025-native-host-packages-and-host-docs-library.md).

### Adding or adapting a skill

Follow the checklist in [`docs/skill-intake.md`](./docs/skill-intake.md). In short:

1. **Check the licence first.** Permissive licences (MIT, Apache-2.0, BSD, ISC, CC-BY) may be vendored with credit. MPL-2.0 and CC-BY-SA-4.0 skills may be vendored only if the skill folder keeps the upstream `LICENSE`, a `NOTICE.md` of what changed, and a SHA-pinned `metadata.source`, and stays under that licence. A custom source-available `LicenseRef-*` skill may ship only in an explicit optional add-on with its exact licence, notice, eligibility terms and pinned source; it is never reclassified as MIT or placed in `full`. NonCommercial, NoDerivatives, and GPL-family content is never vendored ([ADR 0024](./docs/adr/0024-licence-tiered-skill-intake.md), [ADR 0059](./docs/adr/0059-remotion-source-available-agent-skills-add-on.md)). A test enforces this catalog-wide.
2. **Declare metadata** in the `SKILL.md` frontmatter:

   ```yaml
   ---
   name: your-skill-name
   description: High-level summary of capability
   metadata:
     author: "Your Name (@yourhandle)"
     version: "1.0.0"
     source: "https://github.com/your-org/your-repo"
     license: "MIT"
   ---
   ```

3. **Credit the source** under [Credits & Acknowledgments](#-credits--acknowledgments).
4. **Show how to verify it:** validation commands, error recovery, and code examples.

### Pull request workflow

`main` is the release line and `dev` is the **protected** integration line, so changes reach `dev` by pull request only. The full walkthrough is in [`docs/workflow-guide.md`](./docs/workflow-guide.md).

1. **Branch from a fresh `dev`:**

   ```bash
   git switch dev && git pull origin dev
   git switch -c feat/your-feature-name   # or fix/, docs/, ci/
   ```

2. **Verify before pushing:**

   ```bash
   npm run typecheck && npm test
   npm run build
   git diff --cached   # look for stray secrets or temp files
   ```

3. **Open a PR against `dev`.** CI runs typecheck, build, and the full test suite on `ubuntu-latest`, and the required **`test`** check must pass.
4. **Release via a PR from `dev` into `main`.** Merging runs semantic-release (`feat:` bumps the minor version, `fix:` the patch), which stages the new version on npm until the maintainer approves it there, and a sync workflow merges `main` back into `dev`.

Commit messages follow **Conventional Commits**. `feat:` and `fix:` drive releases, while `docs:`, `ci:`, `chore:`, `refactor:`, `test:`, and `perf:` do not. Emergency hotfixes branch from `main` and PR straight into it.

---

## 📚 Documentation Map

| Read this | To learn |
| :--- | :--- |
| [`docs/session-start.md`](./docs/session-start.md) | What to read and which rules apply before any AI session on this repo starts |
| [`docs/workflow-guide.md`](./docs/workflow-guide.md) | Branching, releases, and everyday contributor workflow |
| [`docs/host-primitive-matrix.md`](./docs/host-primitive-matrix.md) | How skills, subagents, rules, hooks, and workflows behave per harness: research that covers more harnesses than are offered |
| [`docs/skill-intake.md`](./docs/skill-intake.md) | The checklist for adding any new skill, including licence tiers |
| [`docs/guard-testing.md`](./docs/guard-testing.md) | How to prove the guard hook actually fires |
| [`docs/creation-engine.md`](./docs/creation-engine.md) | The Semantic Core (the Contract Floor of every native role) and the retired creation engine |
| [`docs/adr/0025-native-host-packages-and-host-docs-library.md`](./docs/adr/0025-native-host-packages-and-host-docs-library.md) | Native host packages, the host docs library, and the changelog-driven update workflow |
| [`host-library/`](./host-library) | Per-harness documentation snapshots, changelog baselines, and lockfiles |
| [`docs/adr/`](./docs/adr) | Architecture decision records, numbered from 0001 |
| [`plans/`](./plans) | Numbered implementation plans and their status ([index](./plans/README.md)) |
| [`PROJECT.md`](./PROJECT.md), [`CONTEXT.md`](./CONTEXT.md), [`ROADMAP.md`](./ROADMAP.md), [`CHANGELOG.md`](./CHANGELOG.md) | Project overview, domain glossary, roadmap, and release notes |

---

## 🤝 Credits & Acknowledgments

- **3D production:** four original MIT agents-universe Skills (`3d-design-direction`, `threejs-scene-production`, `3d-asset-review`, `workflow-agency-3d-production`) informed by the [3D source audit](docs/research/2026-11-03-3d-designer-source-audit.md); no upstream Skills are vendored. The selected project-local runtime pins Three.js 0.180.0, Playwright 1.62.1 and Khronos glTF Validator 2.0.0-dev.3.10; their own package licences apply. Actual visual acceptance and a live Host session remain **unverified**.

- **Motion technique library:** eight original agents-universe prompt cards and Native/Remotion mappings informed by [lemomo-ai/lemo-opuscar](https://github.com/lemomo-ai/lemo-opuscar/tree/bebbbe1aa92a3cb4bb6f83500e61b23a17d1aa00), [JohnHeibel/ClaudeAnimationBase](https://github.com/JohnHeibel/ClaudeAnimationBase/tree/0ac8bf2b31942376cb6b8c4074715595d512acd2), [Vincentwei1021/mg-styles-15](https://github.com/Vincentwei1021/mg-styles-15/tree/49052d80bfaf9fa8412cc9710530e5e95a3b8d8c), and [athemeroy/awesome-claude-5-5-videos](https://github.com/athemeroy/awesome-claude-5-5-videos/tree/87e5cbfaa4bf1f6516a6c69be58c42a9b85a1041). No upstream code, prompts or media are copied. [The source audit](docs/research/2026-11-03-motion-technique-sources.md) records distinct code, writing, demo and third-party rights; links and source counts do not prove creative quality.

- **Motion design direction:** original agents-universe Skill and ten parameterized blueprints informed by the supplied 2026-10-22 idea snapshots credited in [the prompt blueprint](registry/skills/motion-design-direction/references/prompt-blueprint.md) (twoclipping, tdinh_me, achxvi, RoundtableSpace, ajith_io and whrrari). No upstream prompts, code or reference media were copied; the dated metrics are not independently verified playback or quality results.

Agents Universe proudly builds upon, adapts, and integrates contributions from creators across the open AI agent, cloud platform, and developer tooling ecosystem:

- **Host agent router:** original agents-universe Skill (1.0.0, MIT). Its limit readouts and command shapes were observed on Claude Code, Codex and Antigravity installs (see [ADR 0065](docs/adr/0065-host-agent-router-cross-host-dispatch.md)); no third-party text or code is vendored.
- **Remotion production:** original agents-universe Skill, helper and React templates informed by the [Remotion API documentation](https://www.remotion.dev/docs/) and the reviewed [4.0.539 runtime licence](https://github.com/remotion-dev/remotion/blob/v4.0.539/LICENSE.md). Official Remotion Skills are obtained directly from [upstream](https://www.remotion.dev/docs/ai/skills) or an existing compatible plugin. The former twelve-Skill snapshot at `30d4553ecd46fbc5212fd0ff006ae43af522158b` was removed because its standalone redistribution scope remained unresolved; historical source credits and review evidence remain in ADR 0059 and Plan 041. This removal grants no upstream or runtime entitlement. [Plan 037](plans/037-agency-motion-sound.md) records accepted catalog/native authored contracts and isolated Windows project-scope Claude Native Lane copy evidence. Pre-headroom repository typecheck and full serial tests passed on 2026-10-26 (228 files; 4824 passed, 209 skipped). The 2026-10-27 headroom change has current typecheck, focused audio/shared/Native/Remotion and installed-helper mux proof; its fresh final full gate passed (228 files; 4824 passed, 209 unchanged skips), followed by the distinct narrated Claude regression. Original pilot outcomes remain4/6 and are not rescored.

<details>
<summary><strong>Matt Pocock (<a href="https://github.com/mattpocock">@mattpocock</a> / <a href="https://github.com/mattpocock/skills">mattpocock/skills</a>)</strong></summary>

- **`/grill-with-docs`** & **`/grill-me`**: Socratic alignment grilling, requirements clarification, and ADR authoring.
- **`/domain-modeling`**: Ubiquitous language definition and `CONTEXT.md` domain dictionary maintenance.
- **`/to-spec`** & **`/to-tickets`**: PRD/spec generation and task ticket decomposition.
- **`/diagnosing-bugs`**: Evidence-driven bug diagnosis and root-cause analysis.
- **`/git-guardrails`**: Version control safety rules and protection policies.
- **`/handoff`**: Session progress persistence and context handoff notes.
</details>

<details>
<summary><strong>Jesse Vincent (<a href="https://github.com/obra">@obra</a> / <a href="https://github.com/obra/superpowers">obra/superpowers</a>), Garry Tan (<a href="https://github.com/garrytan">@garrytan</a> / <a href="https://github.com/garrytan/gstack">garrytan/gstack</a>) and Affaan Mustafa (<a href="https://github.com/affaan-m">@affaan-m</a> / <a href="https://github.com/affaan-m/ECC">affaan-m/ECC</a>)</strong></summary>

Three MIT-licensed skill collections read as reference material (Plan 035): obra/superpowers at `8ca22db`, garrytan/gstack at `2db0b3a`, affaan-m/ECC at `ef648e0`. **Ideas and inspiration only; no text or file was copied.** The agency skills were rewritten in this project's own words after reading them:

- **`agency-brief-and-premises`**: classify the request first and say so, gate work on approval, state the client's words apart from assumptions, one question at a time (superpowers `brainstorming`); challenge premises and compare a minimal, an ideal and a lateral approach (gstack `office-hours`).
- **The growth, content, design, QA and SEO skills** (`growth-experiment-design`, `conversion-funnel-optimization`, `copywriting-frameworks`, `social-media-campaign`, `product-launch-playbook`, `accessibility-audit`, `seo-audit` and neighbours): habits taken from ECC's `growth-log`, `click-path-audit`, `content-engine`, `brand-voice`, `marketing-campaign`, `accessibility` and `seo` skills and gstack's `plan-design-review`, `design-review` and `qa`.
</details>

<details>
<summary><strong>MC Dean (<a href="https://github.com/Owl-Listener">@Owl-Listener</a> / <a href="https://github.com/Owl-Listener/designer-skills">designer-skills</a>)</strong></summary>

One MIT-licensed skill read as reference material (Plan 036 S15): Owl-Listener/designer-skills at `9a6930c`. **Ideas and inspiration only; no text or file was copied.**

- **`color-theory`**: written in this project's own words after reading its `color-system` skill (`ui-design/skills/color-system`): build a palette in layers (brand, neutral, semantic, extended) with tonal scales, name the roles before the hues, test every foreground and background pair. The catalog's own contrast table (`design-system-tokens`) and script (`accessibility-audit`) are reused, not copied.
</details>

<details>
<summary><strong>Shinpr (<a href="https://github.com/shinpr">@shinpr</a> / <a href="https://github.com/shinpr/mcp-image">shinpr/mcp-image</a>)</strong></summary>

The MIT-licensed `mcp-image` server, which the optional image route installs for the user (pinned, never vendored: the user runs it with `npx`), and its `skills/image-generation` prompt skill, read as reference material (Plan 036 S19): shinpr/mcp-image at `12ef66f`. **Ideas and inspiration only; no text or file was copied.**

- **`image-generation`**: written in this project's own words, and going beyond that skill (a prompt structure of subject, context and style): the nine rules a generated picture lives by, three providers, the parameters and their errors, a rule for the paths the server reads, and sixteen recipes whose calls a script checks.
</details>

<details>
<summary><strong>Gökay Aydoğan (<a href="https://github.com/gokayfem">@gokayfem</a> / <a href="https://github.com/gokayfem/imprint-glsl">imprint-glsl</a>, <a href="https://github.com/gokayfem/imprint-panels">imprint-panels</a>)</strong></summary>

Their printing code is bundled in `product-label-wrap`, with every change marked and listed in its [`NOTICE.md`](registry/skills/product-label-wrap/NOTICE.md); their clips, pictures and films are not copied.

- **`product-label-wrap`** (`scripts/imprint/`): imprint-glsl at `6e0b883`, treated as MIT by the maintainer's decision (the repository has no licence file; its `licenses/` holds two MIT notices, copied beside the code). Prints a label on a can or a box face in a clip.
- **`product-label-wrap`** (`scripts/panels/`): imprint-panels at `66e8d70`, MIT. Prints the controls and lettering of an appliance on a flat glass panel in a clip.
</details>

<details>
<summary><strong>Modal Labs (<a href="https://github.com/modal-labs">@modal-labs</a> / <a href="https://modal.com">modal.com</a>)</strong></summary>

- **`modal-serverless-python`**: Serverless Python execution, container image definition, and GPU acceleration patterns.
</details>

<details>
<summary><strong>Replicate (<a href="https://github.com/replicate">@replicate</a> / <a href="https://replicate.com">replicate.com</a>)</strong></summary>

- **`replicate-model-inference`**: Hosted machine learning model inference API, webhook callbacks, and prediction streaming.
</details>

<details>
<summary><strong>RunPod (<a href="https://github.com/runpod">@runpod</a> / <a href="https://runpod.io">runpod.io</a>)</strong></summary>

- **`runpod-gpu-orchestration`**: Serverless GPU handler architecture and containerized worker management.
</details>

<details>
<summary><strong>Ollama & vLLM Teams (<a href="https://ollama.com">ollama.com</a> / <a href="https://vllm.ai">vllm.ai</a>)</strong></summary>

- **`local-llm-inference`**: Self-hosted LLM execution, quantization formats, and high-throughput PagedAttention serving.
</details>

<details>
<summary><strong>LangChain & LlamaIndex (<a href="https://langchain.com">langchain.com</a> / <a href="https://llamaindex.ai">llamaindex.ai</a>)</strong></summary>

- **`rag-vector-pipeline`**: Retrieval-Augmented Generation architectures, hybrid retrieval, and re-ranking pipelines.
</details>

<details>
<summary><strong>Hugging Face (<a href="https://github.com/huggingface">@huggingface</a> / <a href="https://huggingface.co">huggingface.co</a>)</strong></summary>

- **`hf-model-evaluation`**: Model benchmarking, Evaluate metrics, and model scorecard methodologies.
- **`hf-model-training`**: TRL fine-tuning workflow (SFT/DPO/GRPO) and PEFT/LoRA, adapted from [huggingface/trl](https://github.com/huggingface/trl) (Apache-2.0).
- **`hf-managed-jobs`**: The `hf jobs` CLI for running training/inference/data workloads on managed cloud compute, adapted from [huggingface/skills](https://github.com/huggingface/skills) (Apache-2.0).
</details>

<details>
<summary><strong>Cloudflare (<a href="https://github.com/cloudflare">@cloudflare</a> / <a href="https://cloudflare.com">cloudflare.com</a>)</strong></summary>

- **`edge-security-audit`**: Coverage-led, hunt-then-verify security audit methodology for edge/Workers apps, adapted from [cloudflare/security-audit-skill](https://github.com/cloudflare/security-audit-skill) (MIT).
</details>

<details>
<summary><strong>Sentry (<a href="https://github.com/getsentry">@getsentry</a> / <a href="https://sentry.io">sentry.io</a>)</strong></summary>

- **`sentry-incident-triage`**: Alert setup, release/source-map hygiene, and issue triage using Sentry's CLI and Seer root-cause analysis, adapted from [getsentry/sentry-for-ai](https://github.com/getsentry/sentry-for-ai) (MIT).
</details>

<details>
<summary><strong>ClickHouse (<a href="https://github.com/ClickHouse">@ClickHouse</a> / <a href="https://clickhouse.com">clickhouse.com</a>)</strong></summary>

- **`clickhouse-architecture-advisor`**: MergeTree engine selection, `ORDER BY`/partition-key design, and compression codecs, adapted from [ClickHouse/agent-skills](https://github.com/ClickHouse/agent-skills) (Apache-2.0).
</details>

<details>
<summary><strong>Expo (<a href="https://github.com/expo">@expo</a> / <a href="https://expo.dev">expo.dev</a>)</strong></summary>

- **`expo-cicd-workflows`**: EAS Build/Submit CI pipelines, `eas.json` build profiles, and EAS Workflows YAML automation, adapted from [expo/skills](https://github.com/expo/skills) (MIT).
</details>

<details>
<summary><strong>HashiCorp (<a href="https://github.com/hashicorp">@hashicorp</a> / <a href="https://github.com/hashicorp/agent-skills">hashicorp/agent-skills</a>) — MPL-2.0</strong></summary>

These skill folders stay under MPL-2.0 and carry its text in `LICENSE`, with a `NOTICE.md` of what changed.

- **`terraform-test-patterns`**: Native `terraform test` suites, plan-mode unit tests, mock providers and CI wiring, adapted from HashiCorp's `terraform-test` skill.
- **`terraform-style-guide`**: HashiCorp's Terraform style conventions (layout, naming, variables, versions, secure defaults), adapted from HashiCorp's `terraform-style-guide` skill.
</details>

<details>
<summary><strong>Trail of Bits (<a href="https://github.com/trailofbits">@trailofbits</a> / <a href="https://github.com/trailofbits/skills">trailofbits/skills</a>) — CC-BY-SA-4.0</strong></summary>

These skill folders are adaptations released under CC-BY-SA-4.0 (ShareAlike), each with the licence in `LICENSE` and a `NOTICE.md` of what changed. They are separate works from the MIT-licensed rest of this repository.

- **`semgrep-scanning`**: Approval-gated Semgrep scans with third-party rulesets and merged SARIF, adapted from [`static-analysis/semgrep`](https://github.com/trailofbits/skills/tree/0cc1c73a5e96749ab32d7ea5e14892fafa6972ae/plugins/static-analysis/skills/semgrep).
- **`codeql-scanning`**: Quality-gated CodeQL databases, data extensions and explicit query suites, adapted from [`static-analysis/codeql`](https://github.com/trailofbits/skills/tree/0cc1c73a5e96749ab32d7ea5e14892fafa6972ae/plugins/static-analysis/skills/codeql).
- **`sarif-triage`**: SARIF severity resolution, deduplication and baseline diffs, adapted from [`static-analysis/sarif-parsing`](https://github.com/trailofbits/skills/tree/0cc1c73a5e96749ab32d7ea5e14892fafa6972ae/plugins/static-analysis/skills/sarif-parsing).
- **`supply-chain-risk-audit`**: Measured dependency risk reports for npm, PyPI and Go, adapted from [`supply-chain-risk-auditor`](https://github.com/trailofbits/skills/tree/0cc1c73a5e96749ab32d7ea5e14892fafa6972ae/plugins/supply-chain-risk-auditor).
- **`variant-analysis`**: Finding every sibling of a confirmed bug, adapted from [`variant-analysis`](https://github.com/trailofbits/skills/tree/0cc1c73a5e96749ab32d7ea5e14892fafa6972ae/plugins/variant-analysis).
- **`security-diff-review`**: Risk-first security review of a PR or diff, adapted from [`differential-review`](https://github.com/trailofbits/skills/tree/0cc1c73a5e96749ab32d7ea5e14892fafa6972ae/plugins/differential-review).
- **`property-based-testing`**: Property-based tests across Hypothesis, fast-check, proptest and Echidna, adapted from [`property-based-testing`](https://github.com/trailofbits/skills/tree/0cc1c73a5e96749ab32d7ea5e14892fafa6972ae/plugins/property-based-testing).
- **`mutation-testing`**: mewt/muton campaigns and surviving-mutant analysis, adapted from [`mutation-testing`](https://github.com/trailofbits/skills/tree/0cc1c73a5e96749ab32d7ea5e14892fafa6972ae/plugins/mutation-testing).
</details>

<details>
<summary><strong>OpenAI, curated by Trail of Bits (<a href="https://github.com/trailofbits/skills-curated">trailofbits/skills-curated</a>) — Apache-2.0</strong></summary>

- **`threat-modeling`**: Repository-grounded threat models with ranked abuse paths, adapted from the `openai-security-threat-model` plugin (its own Apache-2.0 licence, not the repository's CC-BY-SA-4.0 root).
- **`security-best-practices`**: Framework-specific secure-coding guidance for Python, JS/TS and Go, adapted from the `openai-security-best-practices` plugin (Apache-2.0).
</details>

<details>
<summary><strong>Qdrant, Pinecone & Chroma (<a href="https://qdrant.tech">qdrant.tech</a> / <a href="https://pinecone.io">pinecone.io</a> / <a href="https://www.trychroma.com">trychroma.com</a>)</strong></summary>

- **`vector-database-design`**: Production vector indexing, HNSW graph tuning, and payload filtering.
</details>

<details>
<summary><strong>Vercel Engineering (<a href="https://github.com/vercel">@vercel</a> / <a href="https://vercel.com">vercel.com</a>)</strong></summary>

- **`vercel-deploy-best-practices`**: Edge Middleware routing, Server Actions, and Preview environments.
- **`react-best-practices`**: Next.js App Router, Server Components & Core Web Vitals optimization.
</details>

<details>
<summary><strong>Lovable, v0 (Vercel) & Bolt (StackBlitz) (<a href="https://lovable.dev">lovable.dev</a> / <a href="https://v0.dev">v0.dev</a> / <a href="https://bolt.new">bolt.new</a>)</strong></summary>

- **`ai-prototype-refactoring`**: Ingestion and modularization methodologies for rapid AI-generated frontend prototypes.
</details>

<details>
<summary><strong>Supabase (<a href="https://github.com/supabase">@supabase</a> / <a href="https://supabase.com">supabase.com</a>)</strong></summary>

- **`supabase-backend-architecture`**: PostgreSQL database design, Row Level Security (RLS), Edge Functions, and Realtime sync.
- **`postgres-best-practices`**: Postgres indexing, query-plan diagnosis, RLS policy design, and connection pooling, adapted from [supabase/agent-skills](https://github.com/supabase/agent-skills) (MIT).
</details>

<details>
<summary><strong>ChiselStrike & Turso Community (<a href="https://github.com/tursodatabase">@tursodatabase</a> / <a href="https://turso.tech">turso.tech</a>)</strong></summary>

- **`turso-distributed-sqlite`**: LibSQL distributed SQLite, embedded replicas with auto-sync, and database branching.
</details>

<details>
<summary><strong>Microsoft Azure Community (<a href="https://learn.microsoft.com/azure/bicep">learn.microsoft.com/azure/bicep</a>)</strong></summary>

- **`azure-infrastructure-bicep`**: Enterprise Bicep Infrastructure-as-Code, Azure Container Apps (ACA), and Azure OpenAI private networking.
</details>

<details>
<summary><strong>Currents & Microsoft Playwright Community (<a href="https://github.com/currents-dev/playwright-best-practices-skill">currents-dev/playwright-best-practices-skill</a>)</strong></summary>

- **`playwright-best-practices`**: Resilient Page Object Models and deterministic auto-waiting browser tests.
</details>

<details>
<summary><strong>wshobson (<a href="https://github.com/wshobson/agents">wshobson/agents</a>)</strong></summary>

- **`mobile-ios-design`** & **`mobile-android-design`**: SwiftUI & Jetpack Compose design system patterns.
</details>

<details>
<summary><strong>Salesforce (<a href="https://github.com/forcedotcom/sf-skills">forcedotcom/sf-skills</a>)</strong></summary>

- **`mobile-platform-offline-validate`**: Offline-first local database caching and conflict resolution.
</details>

<details>
<summary><strong>tovimx (<a href="https://github.com/tovimx/maestro-mobile-testing-skill">tovimx/maestro-mobile-testing-skill</a>)</strong></summary>

- **`maestro-mobile-testing`**: Declarative cross-platform mobile UI test automation.
</details>

<details>
<summary><strong>Anthropic & Community (<a href="https://github.com/anthropics/skills">anthropics/skills</a>)</strong></summary>

- **`frontend-design`**: Distinctive, intentional visual design guidance for distinctive typography, color, and anti-cliché aesthetics.
</details>

<details>
<summary><strong>Google Stitch Labs (<a href="https://labs.google/stitch">labs.google/stitch</a>)</strong></summary>

- **`stitch-design-taste`**: Semantic design system generator for Google Stitch screens, anti-generic design tokens, and motion parameters.
</details>

<details>
<summary><strong>Google DeepMind Antigravity (<a href="https://antigravity.google">antigravity.google</a>)</strong></summary>

- **`generative-ui`**: Inline rich interactive HTML/Tailwind widget and artifact rendering standards.
</details>

<details>
<summary><strong>Google Chrome DevTools Team (<a href="https://github.com/GoogleChrome/devtools-mcp">GoogleChrome/devtools-mcp</a>)</strong></summary>

- **`modern-web-guidance`**: Modern web platform APIs, CSS `:has()`, View Transitions, and Core Web Vitals best practices.
- **`a11y-debugging`**: Chrome DevTools accessibility auditing, ARIA verification, and WCAG AA guidelines.
- **`debug-optimize-lcp`**: Largest Contentful Paint (LCP) performance trace inspection and subpart latency optimization.
</details>

<details>
<summary><strong>nextlevelbuilder (<a href="https://github.com/nextlevelbuilder">@nextlevelbuilder</a> / <a href="https://github.com/nextlevelbuilder/ui-ux-pro-max-skill">ui-ux-pro-max-skill</a>)</strong></summary>

- **`banner-design`**: Multi-format creative banner system — platform size specs, 22 art-direction styles, and safe-zone/export rules for social, ad, hero, and print banners.
- **`brand-identity`** (renamed from upstream `brand`): Brand voice, visual identity, messaging framework, asset consistency, and a confirmation-gated brand-guidelines-to-design-tokens sync.
</details>

<details>
<summary><strong>mrstev3n (<a href="https://github.com/mrstev3n">@mrstev3n</a> / <a href="https://github.com/mrstev3n/balise-skills">balise-skills</a>)</strong></summary>

- **`ux-writing`** (renamed from upstream `balise-ux-writing`): Review, rewrite, generate, harmonize, and implement modes for user-centered interface copy, with severity-triaged findings and high-stakes-content safeguards.
</details>

---

## 📄 License

MIT © [NeoAnthropocene & Agents Universe Contributors](LICENSE)

Some third-party skill folders under `registry/skills/` carry their own licence (MPL-2.0 or CC-BY-SA-4.0) in a `LICENSE` file next to a `NOTICE.md` describing the changes; those folders stay under that licence, and everything else in this repository is MIT. See [Credits & Acknowledgments](#-credits--acknowledgments) and [`docs/skill-intake.md`](docs/skill-intake.md).
