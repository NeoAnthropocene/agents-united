# Agents Universe — Master Project Guideline & Architecture Blueprint

The universal package manager for AI agents. Curated teams of orchestrators, sub-agents, skills, and workflows — for AI agent harnesses (the tool that runs the agent loop; "host" in the code). **Claude Code** is the pilot harness and the only one a user can choose. **Codex**, **Antigravity**, **OpenCode** and **Grok** are next, in this order, then **Kimi**; all are TBA ([ADR 0141](./docs/adr/0141-claude-code-is-the-pilot-harness.md)).

---

## 📑 Table of Contents
1. [Executive Overview & Core Philosophy](#1-executive-overview--core-philosophy)
2. [Complete Granular Feature Inventory](#2-complete-granular-feature-inventory)
3. [Master Implementation Plans Index (plans/001–015)](#3-master-implementation-plans-index-plans001015)
4. [Architectural Decision Records (ADRs 0001–0017)](#4-architectural-decision-records-adrs-00010017)
5. [Ecosystem Architecture & Department Domains](#5-ecosystem-architecture--department-domains)
6. [Host Projection & Runtime Activation Engine](#6-host-projection--runtime-activation-engine)
7. [Interface Contracts & Specifications](#7-interface-contracts--specifications)
8. [CLI Commands & Lifecycle Guide](#8-cli-commands--lifecycle-guide)
9. [Codebase Layout & Component Map](#9-codebase-layout--component-map)
10. [Verification Matrix & Project Health](#10-verification-matrix--project-health)
11. [Branching Model, Protected `dev` & Release Automation](#11-branching-model-protected-dev--release-automation)

---

## 1. Executive Overview & Core Philosophy

### 1.1 Harness Line-up and the Install Model

| Harness | Status |
| :--- | :--- |
| Claude Code | Pilot, the default target and the only choice |
| Codex, Antigravity, OpenCode, Grok | TBA, next in this order |
| Kimi | TBA, after those |
| Cline | Retired: on no list; existing installs can be removed |

`add`, `init` and `update --fanout` refuse a TBA or retired harness and write nothing. `--allow-tba-hosts` is for contributors, unsupported, and never brings Cline back. Existing installs of TBA harnesses keep working with `update`, `doctor`, `start` (where a launcher exists) and `remove`. Grok is the former Cursor: the id `cursor` and the folder `.cursor/` stay.

**Native-authoring clarification, 2026-10-12:** the translated-copy description is the earlier installation model, still used by `--no-native` and by the lanes of the other harnesses during the transition. Under ADR 0025, `registry/core/` is the shared host-neutral Contract Floor and `registry/hosts/<host>/` contains the committed native implementations. Host-native artifacts evolve independently above that floor; authoring drafts stay outside managed install outputs. See [the confirmed working method](./docs/agent-factory-foundation.md#working-method--maintainer-clarification-2026-10-12) for source responsibilities, native rule/skill treatment, pending host-package versioning and legacy retirement conditions.

AI agent harnesses read different folder structures and frontmatter dialects. These are the ones the code has a projection for:
- **Anthropic Claude Code**: Reads `./.claude/agents/` with `tools: [...]` frontmatter.
- **Antigravity** (TBA): Reads `./.agents/` natively in interactive sessions (CLI TUI panel + Antigravity 2.0 desktop). Headless CLI mode (`-p` / `agy agents`) reads only the user-global store (agy 1.1.15, reconfirmed 1.1.27) — see [ADR 0009](./docs/adr/0009-host-conformance-targets.md).
- **Grok** (TBA): Reads `./.cursor/agents/` and `.cursor/rules/*.mdc`.
- **OpenCode** (TBA): Reads `./.opencode/agent/`.
- **Codex & AGENTS.md Readers** (TBA): Reads root `AGENTS.md` standard index.
- **Cline** (retired, code still present): the projection of [ADR 0013](./docs/adr/0013-cline-native-discovery-projection.md).

**Agents Universe** handles this as follows:
1. **A default install is for Claude Code, from the native package** ([ADR 0141](./docs/adr/0141-claude-code-is-the-pilot-harness.md)). Roles, workflows and guards are native; Skills and rules come from the shared base. It writes `.claude/` and keeps its state in `.claude/.agents-universe/` (ADR 0022). The goal is one golden base and a native package per harness.
2. **Canonical Store (`.agents/`)**: the optional **main library** (`--canonical-store`, `--plugin`, or an older install). It is a folder, not a harness.
3. **Deterministic Host Projections** (translated copies, the earlier method, kept during the transition; for Claude Code behind `--no-native`): machine-managed copies written to harness-specific loader directories, tracked in the lockfile (`agents-universe.json`), stamped with managed markers, refcounted across bundles, and kept in sync via `agents update`. An edit in a managed file that keeps its marker is written over by `agents update` and deleted by `agents remove`; a changed main-library copy, or a file whose marker was removed, is held until `--force`. In each case the edited file is saved under `.agents-universe-backup/` before it is replaced or deleted ([ADR 0142](./docs/adr/0142-edited-files-are-saved-before-they-are-replaced-or-deleted.md)).

### 1.2 Essentials-First Philosophy & Dynamic Auto-Installation
Projects start **lean**. Installing a department domain installs only the **Essentials bundle** (Lead Orchestrator + core sub-agents + foundational skills). When a task exceeds the installed capability:
- The Lead Orchestrator executes the **Cross-Bundle Dynamic Recommendation Protocol**.
- It identifies the exact addon bundle required, explains the capability to the user, and presents the exact command (`agents add <addon>` or `agents add domain:<department>`).
- In CLI-enabled interactive environments, it prompts or auto-installs the addon scoped to the active project.

### 1.3 Dual-Bridge Operational Model
Architectural separation between delivery and reliability:
- **Delivery Bridge (`devops-engineering`)**: Under *Software Engineering & Delivery* for developer velocity, CI/CD automation, Docker/Kubernetes containerization, and preview environments.
- **Reliability Bridge (`sysops-sre`)**: Under *System Architecture & SRE* for 99.999% uptime, Prometheus/Grafana telemetry, incident response, and disaster recovery.

---

## 2. Complete Granular Feature Inventory

| # | Feature | Description | Milestone | Status | Source |
|---|---------|-------------|-----------|--------|--------|
| 1 | `subagent-marketing-creative-designer.md` | Creative/visual designer agent for ad creatives, banner layouts, brand graphics, aspect ratios | M1 | DONE | ORIGINAL_REQUEST §R1 |
| 2 | `growth-marketing` Base Modularization | Essentials base bundle with lead strategist, campaign specialists, creative designer | M1 | DONE | ORIGINAL_REQUEST §R1 |
| 3 | `seo-content-marketing` Addon Bundle | Programmatic SEO, technical SEO audits, content pipeline automation, schema markup | M1 | DONE | ORIGINAL_REQUEST §R1 |
| 4 | `performance-paid-acquisition` Addon Bundle | Multi-channel PPC (Google/Meta/LinkedIn), ROAS/CAC attribution modeling, ad copy testing | M1 | DONE | ORIGINAL_REQUEST §R1 |
| 5 | `product-led-growth` Addon Bundle | Onboarding CRO, signup funnel optimization, viral referral loops, paywall upgrades | M1 | DONE | ORIGINAL_REQUEST §R1 |
| 6 | `lifecycle-email-marketing` Addon Bundle | Automated email drip sequences, churn prevention playbooks, newsletter workflows | M1 | DONE | ORIGINAL_REQUEST §R1 |
| 7 | Cross-Bundle Recommendation: `orchestrator-engineering.md` | Recommend engineering addons (mobile, frontend, backend, QA, devops, ai-ml) | M2 | DONE | ORIGINAL_REQUEST §R2 |
| 8 | Cross-Bundle Recommendation: `orchestrator-marketing.md` | Recommend marketing addons (SEO, performance, PLG, lifecycle) | M2 | DONE | ORIGINAL_REQUEST §R2 |
| 9 | Cross-Bundle Recommendation: `orchestrator-system-architecture.md` | Recommend architecture addons (sysops-sre) & cross-domain addons | M2 | DONE | ORIGINAL_REQUEST §R2 |
| 10 | Cross-Bundle Recommendation: `orchestrator-design.md` | Recommend design & cross-domain engineering/marketing addons | M2 | DONE | ORIGINAL_REQUEST §R2 |
| 11 | Cross-Bundle Recommendation: `orchestrator-research.md` | Recommend research & cross-domain business/AI addons | M2 | DONE | ORIGINAL_REQUEST §R2 |
| 12 | Cross-Bundle Recommendation: `orchestrator-business.md` | Recommend business & cross-domain PLG/architecture addons | M2 | DONE | ORIGINAL_REQUEST §R2 |
| 13 | Cross-Bundle Recommendation: `orchestrator-security.md` | Recommend security & cross-domain SRE/DevOps/AI safety addons | M2 | DONE | ORIGINAL_REQUEST §R2 |
| 14 | `ai-ml-engineering` Sub-Bundle | Dedicated 7th sub-bundle under Software Engineering & Delivery | M3 | DONE | ORIGINAL_REQUEST §R3 |
| 15 | `subagent-ml-platform-engineer.md` | Serverless GPU deployment, Modal/RunPod/Replicate, container serving, hardware profiling | M3 | DONE | ORIGINAL_REQUEST §R3 |
| 16 | `subagent-ai-model-architect.md` | LLM fine-tuning, HF model evaluation, RAG retrieval design, vector databases | M3 | DONE | ORIGINAL_REQUEST §R3 |
| 17 | `modal-serverless-python` Skill | Modal.com serverless Python, GPU functions, container image configs | M3 | DONE | ORIGINAL_REQUEST §R3 |
| 18 | `replicate-model-inference` Skill | Hosted model inference using Replicate API, predictions, webhooks | M3 | DONE | ORIGINAL_REQUEST §R3 |
| 19 | `runpod-gpu-orchestration` Skill | RunPod serverless & pod GPU orchestration, vLLM worker setup | M3 | DONE | ORIGINAL_REQUEST §R3 |
| 20 | `local-llm-inference` Skill | Self-hosted LLM inference with Ollama & vLLM, quantization, OpenAI proxy | M3 | DONE | ORIGINAL_REQUEST §R3 |
| 21 | `rag-vector-pipeline` Skill | Retrieval-Augmented Generation with LangChain & LlamaIndex, hybrid search, rerankers | M3 | DONE | ORIGINAL_REQUEST §R3 |
| 22 | `hf-model-evaluation` Skill | Benchmark evaluation with Hugging Face Evaluate (MMLU, GSM8k, RAGAS) | M3 | DONE | ORIGINAL_REQUEST §R3 |
| 23 | `vector-database-design` Skill | Production vector DB indexing across Qdrant, Pinecone, Chroma, pgvector | M3 | DONE | ORIGINAL_REQUEST §R3 |
| 24 | Scoped AI Safety: Secret Redaction | Interceptors preventing unencrypted API tokens from being logged or committed | M3 | DONE | ORIGINAL_REQUEST §R3 |
| 25 | Scoped AI Safety: GPU Cost Ceilings | Scale-to-zero timeouts (60-300s) and max concurrency limits | M3 | DONE | ORIGINAL_REQUEST §R3 |
| 26 | Scoped AI Safety: Training PII Scrubbing | Pre-processing checks to mask PII prior to RAG indexing or fine-tuning | M3 | DONE | ORIGINAL_REQUEST §R3 |
| 27 | `workflow-ml-eval.md` | Benchmark evaluation, model cards, regression rollback | M3 | DONE | ORIGINAL_REQUEST §R3 |
| 28 | `workflow-rag-pipeline-deploy.md` | Vector index provisioning, RAG endpoint deployment, quality gates | M3 | DONE | ORIGINAL_REQUEST §R3 |
| 29 | `workflow-serverless-gpu-deploy.md` | Serverless GPU container deployment, latency probe, cold-start validation | M3 | DONE | ORIGINAL_REQUEST §R3 |
| 30 | `vercel-deploy-best-practices` Skill | Vercel Edge middleware, Server Actions, ISR, preview deployments | M4 | DONE | ORIGINAL_REQUEST §R4 |
| 31 | `ai-prototype-refactoring` Skill | Converting Lovable/v0 AI prototype files into clean component hierarchies & tokens | M4 | DONE | ORIGINAL_REQUEST §R4 |
| 32 | `supabase-backend-architecture` Skill | PostgreSQL schemas, RLS policies, Edge Functions, Auth hooks | M4 | DONE | ORIGINAL_REQUEST §R4 |
| 33 | `turso-distributed-sqlite` Skill | LibSQL edge databases, embedded replicas, multi-tenant partitioning | M4 | DONE | ORIGINAL_REQUEST §R4 |
| 34 | `azure-infrastructure-bicep` Skill | Azure Bicep IaC, Container Apps, AKS, Azure OpenAI service | M4 | DONE | ORIGINAL_REQUEST §R4 |
| 35 | Enhanced `subagent-frontend-architect.md` | Equipped with Vercel deployment best practices & Lovable/v0 prototype refactoring | M4 | DONE | ORIGINAL_REQUEST §R4 |
| 36 | Enhanced `subagent-backend-architect.md` | Equipped with Supabase RLS & Turso LibSQL distributed SQLite architectures | M4 | DONE | ORIGINAL_REQUEST §R4 |
| 37 | Enhanced `subagent-devops-engineer.md` | Equipped with Azure Bicep IaC & Vercel CI/CD preview deployment workflows | M4 | DONE | ORIGINAL_REQUEST §R4 |
| 38 | Enhanced `subagent-designer-toolkit-expert.md` | Equipped with Lovable/v0 AI prototype component refactoring & DDR specs | M4 | DONE | ORIGINAL_REQUEST §R4 |
| 39 | Complete Registry Manifest `registry/bundles.json` | 18 bundles (8 Essentials + 10 Addons) + universal `full` suite | M5 | DONE | ORIGINAL_REQUEST §R5 |
| 40 | CLI Sync in `src/cli.ts` | `BUNDLE_DISPLAY_NAMES` and generalized `isEssentials` logic | M5 | DONE | ORIGINAL_REQUEST §R5 |
| 41 | Ubiquitous Domain Dictionary `CONTEXT.md` | Complete terminology definitions for new agents, bundles, and skills | M5 | DONE | ORIGINAL_REQUEST §R5 |
| 42 | Ecosystem Matrix & Attributions `README.md` | Matrix update, bundle table, external tool credits & acknowledgments | M5 | DONE | ORIGINAL_REQUEST §R5 |
| 43 | Test Suite Count Sync `tests/` | Synchronize 4-Tier test suite counts (41 agents, 77+ skills, 57+ workflows) | M5 | DONE | ORIGINAL_REQUEST §R5 |
| 44 | E2E Verification & Adversarial Hardening | 100% pass across all tests, doctor checks, TypeScript build, CLI verification | M6 | DONE | ORIGINAL_REQUEST Acceptance |
| 45 | Plan 007: Universal Multi-Host Projection Engine | Core `HostProjector`, `--fanout` flag, `projectedTo` lockfile tracking, managed markers | M6 | DONE | PLAN_007 |
| 46 | Plan 007: AGENTS.md Standard Index Bridge | Root `AGENTS.md` bridge projection for Codex and AGENTS.md readers | M6 | DONE | PLAN_007 |
| 47 | Plan 008: Cline 4-Part Compound Projection | Pure rendering for roles, skills, coordinator rules, and team manifests | M7 | DONE | PLAN_008 |
| 48 | Plan 008: Lockfile Projection Ownership Refcounting | Refcounted multi-bundle projection ownership in `lockfile.projections` | M7 | DONE | PLAN_008 |
| 49 | Plan 008: Side-Effect-Free Cline Capability Probe | Non-destructive resolution, version probe, `--team-name` parser probe | M7 | DONE | PLAN_008 |
| 50 | Plan 008: Safe Cline Launcher & TUI | Argument array construction, stable team name generation (`au-<bundle>-<hash8>`), `agents start` command | M7 | DONE | PLAN_008 |
| 51 | Plan 008: Addon Consent & Immediate Execution | Ephemeral `--allow-addons` pre-authorization and `--start` post-install flag | M7 | DONE | PLAN_008 |
| 52 | Plan 008: Host Auditing in Doctor Engine | Host runtime capability inspection via `agents doctor --host cline` | M7 | DONE | PLAN_008 |
| 53 | Organization Bundles & Prerequisite Engine | Tier 2 composite bundles, multi-host MCP detection across Cursor, Cline, Claude, Gemini | M8 | DONE | USER_REQUEST |
| 54 | Bundle Lifecycle State Management | Status taxonomy (`stable`, `experimental`, `under-construction`, `needs-audit`, `deprecated`) | M8 | DONE | USER_REQUEST |
| 55 | Under-Construction Blocking Gate | Interactive safety banner & CLI error gate with `--allow-under-construction` flag | M8 | DONE | USER_REQUEST |
| 56 | Digital Agency Cross-Functional Composite | Organization bundle placeholder (`digital-agency`) with Firecrawl & GitHub MCP tool wiring | M8 | DONE | USER_REQUEST |
| 57 | Plan 009: Universal Meta-Skills Extraction | Extracted 6 domain-agnostic meta-skills into shared `universal-skills` baseline (`status: "stable"`) | M8 | DONE | PLAN_009 |
| 58 | Plan 009: Software Engineering Slim-Down | Slimmed `software-engineering` from 26 to 16 core skills and graduated to `status: "stable"` | M8 | DONE | PLAN_009 |
| 59 | Plan 009: Product Design Decomposition | Decomposed monolithic `product-design` into Essentials + 2 Addons (`design-systems-ops`, `design-research-testing`) | M8 | DONE | PLAN_009 |
| 61 | Antigravity Schema Enhancement | Added typed `rules:`, `inheritCustomizations`, `disable-slash-command`, and `icon` | M1 | DONE | PLAN_010 |
| 62 | Catalog Frontmatter Modernization | Standardized 58 agents with `rules:` & reasoning `/effort`, 91 skills with `icon` & slash flags | M2 | DONE | PLAN_010 |
| 63 | Security Operations Subagent Expansion | Created `cloud-security-architect`, `appsec-penetration-tester`, `compliance-grc-specialist` | M3 | DONE | PLAN_010 |
| 64 | Business Strategy Subagent Expansion | Created `financial-analyst`, `market-intelligence-analyst`, `legal-contract-analyst`, `operations-strategist` | M3 | DONE | PLAN_010 |
| 65 | Deep Research Subagent Expansion | Created `statistical-analyst` and `literature-patent-analyst` | M3 | DONE | PLAN_010 |
| 66 | System Architecture Subagent Expansion | Created `cloud-infrastructure-architect`, `database-administrator`, `finops-cost-engineer` | M3 | DONE | PLAN_010 |
| 67 | Multimodal Tooling & Audio Ingestion | Formally integrated voice/audio memo intake into `grill-with-docs`, `grill-me`, and `to-spec` | M4 | DONE | PLAN_010 |
| 68 | Live Preview URL Cards & Visual Diffs | Integrated Storybook dev server cards, live URL previews, and visual diff checks | M4 | DONE | PLAN_010 |
| 69 | Reactive Liveness Timers & Task Delegation | Injected `manage_task` delegation and reactive `schedule` liveness timers across all 58 agents | M4 | DONE | PLAN_010 |
| 70 | Digital Agency 10-Agent Roster | Graduated `digital-agency` to `experimental` with 10-agent cross-functional AstrolabsAI team | M5 | DONE | PLAN_010 |
| 71 | Tri-Tier Execution Framework | Formalized Fully Operational, Limited Operational, and Brainstorming Fallback modes | M5 | DONE | PLAN_010 |
| 72 | Multi-Client MCP Auto-Provisioning | Upgraded `PrerequisiteChecker` to dynamically generate Cursor, Cline, Claude, & Antigravity configs | M5 | DONE | PLAN_010 |
| 73 | MCP Setup Runbook Skill | Authored comprehensive `mcp-setup` runbook for 8 ecosystem MCPs | M5 | DONE | PLAN_010 |
| 74 | Two-Stage Hybrid Evaluator Engine | Fast-fail deterministic gatekeeper (0ms) + schema-constrained semantic LLM judge (`zod`) | M6 | DONE | PLAN_010 |
| 75 | Stream-JSON Continuous Evaluation Harness | Built `tests/e2e-evals/runner.ts` and multi-hop DAG evaluation test suite for `digital-agency` | M6 | DONE | PLAN_010 |
| 76 | Subagent-First Planning Dialogue Loop | Opt-in `planningLoop` block (Consultation Budget + persona aliases) rendered into the coordinator rule, team manifest, and configured-agent `maxIterations`; Planning Dialogue Loop prompts across orchestrator, 9 roster subagents, and 6 agency workflows | M7 | DONE | PLAN_012 |
| 77 | Planning Loop Eval Gatekeeper | `PlanningLoopCriteriaSchema` + deterministic Stage-1 `PlanningLoopGatekeeper` (delegation-first, sidekick, council, budget-overflow, delegation-map) with adversarial stream scenarios | M7 | DONE | PLAN_012 |
| 78 | Planner-Orchestrator Mode for Tier-1 Domain Bundles | 30 Tier-1 bundles adopt `planningLoop.mode: 'planner-orchestrator'` — solo planning with direct skill consultation (Planning Aid Boundary), solo-composed delegation map, delegated execution. Renderer branches on mode; registry validation rejects budget/sidekicks for planner-orchestrator. Digital-agency migrated to explicit `mode: 'subagent-first'`. 7 shared orchestrator prompts updated with mode-conditional prose. | M7 | DONE | PLAN_013 |
| 79 | Planner-Orchestrator Eval Gatekeeper | `PlannerOrchestratorCriteriaSchema` + deterministic Stage-1 `PlannerOrchestratorGatekeeper` (solo-planning, planning-aid-boundary, delegation-map, execution-delegation-first) with 3 adversarial eval scenarios | M7 | DONE | PLAN_013 |
| 80 | Digital Agency Orchestrator DAG Assembly Line & 8 Canonical MCPs | Upgraded `orchestrator-digital-agency.md` (Campaign Director / Chris) with 4-tier deterministic execution DAG (Strategy → Creative/Copy → Production → QA/GRC), 8 canonical MCP tools (`github`, `firecrawl`, `context7`, `playwright`, `markitdown`, `chrome-devtools-mcp`, `stitch`, `figma`), 6 campaign workflows, and Plan/Act mode safety (`cline -p`) | M7 | DONE | USER_REQUEST |
| 81 | Subagent Platform Modernization (Google Antigravity & Cline CLI) | Modernized all 9 digital-agency subagents with AstrolabsAI persona aliases (`ava-manager`, `kaan-copy`, `jamileh-design`, `yavuz-content`, `jale-social`), peer clarification protocols (ADR 0014), KaTeX math formulas ($LTV$, $CAC$, $K$, sample size $n$), multimodal ingestion (`@path/to/file`), frontmatter `rules:` bindings, tool parity (`search_web`, `read_url_content`, `grep_search`, `list_dir`, `replace_file_content`), ad carousels, UTM taxonomy, and CAN-SPAM/FTC rules | M7 | DONE | USER_REQUEST |
| 82 | Workflows to Skills Full Cutover (ADR 0016) | Converted all 69 legacy workflows into standard Agent Skills (`registry/skills/workflow-*/SKILL.md`), total 166 skills, bundles.json catalog cutover, silent workspace auto-migration on update, Cline dual-benefit projection, and retired registry/workflows | M7 | DONE | ADR_0016 |

---

## 3. Master Implementation Plans Index (`plans/001`–`015`)

> Plans 016 onward (Claude projection, semantic core, native host packages, `agent-factory`) are indexed with their status in [`plans/README.md`](./plans/README.md), which is current; this section was last written for 001–015.

All foundational implementation plans (001–011) have been fully realized, tested under strict Test-Driven Development (TDD), and verified in production. Plan 012 is DONE — Cline + Antigravity manual rounds complete. Plan 013 is DONE — 30 Tier-1 bundles adopted Planner-Orchestrator Mode. Plan 014 is DONE — Workflows to Skills migration complete:

| Plan | Title | Category | Status | Key Deliverables & Milestones |
| :--- | :--- | :--- | :--- | :--- |
| **[001](./plans/001-project-setup-and-ci-release.md)** | Project Scaffolding & CI Release | Tooling / CI | **DONE** | TypeScript ESM setup, `tsup` dual build (ESM + DTS), Vitest runner, ESLint/Prettier, GitHub Actions automated semantic-release pipeline. |
| **[002](./plans/002-antigravity-2-agent-skills-workflows-porting.md)** | Antigravity 2.0 Porting & Schema | Core Catalog | **DONE** | Canonical agent definitions, 7 Lead Orchestrators, 38 subagents, 90 skills, 63 workflows, YAML frontmatter schemas, scoped AI safety policies. |
| **[003](./plans/003-cli-core-engine-and-manifest-tracking.md)** | CLI Engine & Lockfile Manager | Core Engine | **DONE** | `RegistryResolver`, `InstallEngine`, `UninstallEngine`, deterministic lockfile tracking (`agents-universe.json`), checksum verification, non-destructive removals. |
| **[004](./plans/004-tdd-unit-and-integration-suite.md)** | 4-Tier TDD Test Suite | Testing (TDD) | **DONE** | Tier 1 (Unit & schema checks), Tier 2 (Registry & installer logic), Tier 3 (E2E prompts & workflows), Tier 4 (Adversarial stress & CLI integration). |
| **[005](./plans/005-scope-and-installation-methods.md)** | Installation Scope & Methods | CLI / Scope | **DONE** | Project scope (`./.agents/`), Global scope (`~/.agents/`), Symlink mode (instant sync), Copy mode (standalone isolation), host target adapters. |
| **[006](./plans/006-sync-agent-structure-documentation.md)** | Ecosystem Docs & Attributions | Documentation | **DONE** | Complete ubiquitous domain vocabulary in `CONTEXT.md`, catalog tree visualizations, external platform attribution standards. |
| **[007](./plans/007-universal-multi-agent-host-projection.md)** | Universal Host Projection Engine | Core Engine | **DONE** | Host projection engine (`HostProjector`), `--fanout` flag, `projectedTo` refcounting, managed marker stamps, root `AGENTS.md` bridge. |
| **[008](./plans/008-cline-native-projection-and-team-activation.md)** | Cline Compound Projection & Team Activation | Runtime Integration | **DONE** | 4-part compound artifacts (`.cline/agents/`, `.cline/skills/`, `.cline/rules/`, `.cline/agents-universe/teams/`), `lockfile.projections` refcounting, `ClineCapabilityProbe`, `ClineLauncher`. |
| **[009](./plans/009-essentials-composition-audit.md)** | Essentials Bundle Composition Audit & Modularization | Architecture / Catalog | **DONE** | `universal-skills` extraction, `software-engineering` slimmed to 16 skills, `product-design` 2-addon decomposition, graduated to `stable`. |
| **[010](./plans/010-antigravity-august-features-and-department-expansion.md)** | Antigravity August Features Adoption & Department Expansion | Core / Architecture | **DONE** | Scoped `rules:`, `inheritCustomizations`, `disable-slash-command: true`, `metadata.icon`, `manage_task`, URL preview cards, department roster expansion across Security, Business, Research, Architecture, and Continuous Stream-JSON Evals harness. |
| **[011](./plans/011-cline-plugins-projection-migration.md)** | Migrate Cline Projection to Native Plugins (v4.0.0+) | Core / Runtime Integration | **SUPERSEDED (ADR 0013)** | The assumed "Cline 4.0.0+ plugin architecture" does not exist (latest CLI = 3.0.61); `cline plugin install` is a code-plugin installer and the `package.json` manifest contract was invalid. Replaced by ADR 0013 native discovery projection. |
| **[012](./plans/012-subagent-first-planning-loop.md)** | Subagent-First Orchestration & Bounded Planning Dialogue (`digital-agency` first) | Runtime Integration / Catalog / Evals | **DONE** (Cline + Antigravity manual rounds complete; desktop `invoke_subagent` harness limitation documented in ADR 0009) | Opt-in `planningLoop` block + Consultation Budget rendered into the coordinator rule, Cline `maxIterations` hard cap, Planning Dialogue Loop prompts, persona alias map, and planning-loop eval criteria. Per ADR 0014; digital-agency first, rollout to domain bundles completed in Plan 013 via Planner-Orchestrator Mode. |
| **[013](./plans/013-planner-orchestrator-mode-for-domain-bundles.md)** | Planner-Orchestrator Mode for Tier-1 Domain Bundles (ADR 0015) | Runtime Integration / Catalog / Evals | **DONE** (Cline manual rounds complete) | 30 Tier-1 bundles adopt `planningLoop.mode: 'planner-orchestrator'` with Planner-Orchestrator Policy (solo planning, Planning Aid Boundary, solo-composed delegation map, delegated execution). Renderer branches on mode; registry validation rejects budget/sidekicks for planner-orchestrator. Digital-agency migrated to explicit `mode: 'subagent-first'`. Parallel `PlannerOrchestratorGatekeeper` eval suite + 3 adversarial scenarios. 85 tests pass. |
| **[014](./plans/014-workflows-to-skills-migration.md)** | Workflows to Skills Migration (ADR 0016) | Core Catalog / Migration | **DONE** | Full canonical cutover of 69 legacy workflows to standard Agent Skills (`agentskills.io`, `SKILL.md`), total 166 skills, `bundles.json` catalog synchronization, silent workspace auto-migration on update, Cline dual-benefit projection, and 4-tier test suite validation (166 skills). |

---

## 4. Architectural Decision Records (ADRs 0001–0017)

> ADRs 0018 onward (Claude projection, semantic core, host primitive matrix, licence-tiered intake, native host packages and the per-host lanes 0025–0033) live in `docs/adr/` and are not summarised here; the directory listing is current. [ADR 0141](./docs/adr/0141-claude-code-is-the-pilot-harness.md) fixes the harness line-up and changes parts of ADR 0013, 0025, 0029 and 0031.

All architectural decisions recorded in `docs/adr/` are indexed and summarized below:

| ADR | Title | Status | Core Architectural Decision |
| :--- | :--- | :--- | :--- |
| **[0001](./docs/adr/0001-cli-distribution-and-runtime.md)** | CLI Distribution & Runtime | Accepted | TypeScript Node.js ESM binary published to npm as `agents-universe`, executed via `npx agents-universe` or global CLI. |
| **[0002](./docs/adr/0002-antigravity-2-agent-specification.md)** | Antigravity 2.0 Agent Schema Adoption | Accepted | Adopt Antigravity 2.0 markdown + frontmatter standard (`model`, `tools`, `permissionMode`, `commandExecutionPolicy`, `hooks`) as canonical format. |
| **[0003](./docs/adr/0003-manifest-and-bundle-architecture.md)** | Manifest & Installation Tracking | Accepted | Centralized `bundles.json` catalog and per-workspace `agents-universe.json` lockfile to guarantee clean, deterministic uninstallation and drift detection. |
| **[0004](./docs/adr/0004-hierarchical-orchestrator-subagent-architecture.md)** | Hierarchical Orchestrator-Subagent Bundle Architecture | Accepted | Strict hierarchy: `orchestrator-<domain>.md` coordinating specialized `subagent-<role>.md`, guided by `workflow-<task>.md` and `skills/<skill>/SKILL.md`. |
| **[0005](./docs/adr/0005-automated-release-and-semantic-versioning.md)** | Automated Release & Semantic Versioning | Accepted | Use `semantic-release` on `main` branch with GitHub Actions to automate versioning, changelog generation, git tagging, and npm package publishing. |
| **[0006](./docs/adr/0006-scope-and-installation-methods-architecture.md)** | Installation Scope & Methods Architecture | Accepted | Dual scope (`project` vs `global`), dual installation methods (`symlink` vs `copy`), and multi-host target adapters (`agents`, `claude`, `cursor`, `gemini`). |
| **[0007](./docs/adr/0007-package-inventory-removal-and-update-engine.md)** | Package Inventory, Removal & Update Engine | Accepted | `InventoryScanner` for active package discovery, scope-aware `agents remove` listing only installed packages, and interactive `UpdateEngine` with drift detection. |
| **[0008](./docs/adr/0008-universal-host-projection-architecture.md)** | Universal Host Projection & Cline Runtime Activation | Accepted | Canonical store (`.agents/`) with copy-only stamp-managed projections, AGENTS.md bridge, Cline 4-part compound artifacts, read-only capability probing, and safe runtime activation (`agents start`). |
| **[0009](./docs/adr/0009-host-conformance-targets.md)** | Host Conformance Targets | Accepted | Per-host conformance probes pinned to tested CLI versions: Cline = conformant (headless CI), Antigravity = interactive-scoped confirmed on agy 1.1.15 (CLI TUI + desktop read `.agents/` natively; headless `-p` not a target). No projection shim required for Antigravity. 2026-09-06: `invoke_subagent` verification complete — headless spawn of an exact roster copy **succeeded** (agy 1.1.27); Antigravity Desktop 2.12.2.0 GUI round **failed uniformly** (`not found or not allowed to be invoked`, incl. built-ins `research`/`self`) → artifacts 100% exonerated, desktop `invoke_subagent` harness limitation documented and reported upstream. |
| **[0010](./docs/adr/0010-universal-orchestration-bundle-and-domain-atlas.md)** | Universal Orchestration Bundle & Domain Atlas | Accepted | Prime Orchestrator (`orchestrator-universal.md`) with compact Domain Atlas, `handoff` / `grill-me`, and Route & Instruct Contract. |
| **[0011](./docs/adr/0011-antigravity-august-features-and-department-expansion.md)** | Antigravity August Features Adoption & Department Expansion | Accepted | Adoption of Antigravity 2.10 / CLI 1.1.21 schema enhancements (`rules: [...]`, `inheritCustomizations`, `disable-slash-command: true`, `metadata.icon`, `manage_task`, URL preview cards) and department subagent expansion. |
| **[0012](./docs/adr/0012-cline-native-plugins-projection.md)** | Cline Native Plugins Projection Architecture | Superseded by [0013](./docs/adr/0013-cline-native-discovery-projection.md) | Project Cline bundles as self-contained native plugins in `.agents/plugins/<bundle>/` with deterministic `package.json` manifests, skills, roles, rules, and team manifests, with automatic migration of legacy `.cline/` projections. Premise (Cline 4.0.0+ markdown plugin capabilities) disproved by runtime verification. |
| **[0013](./docs/adr/0013-cline-native-discovery-projection.md)** | Cline 3.x Native Discovery Projection & Agent Plugin Packaging | Accepted | Dual-lane Cline integration: agent-plugins.org `plugin.json` packages under `.agents/plugins/<bundle>/` (scanner hard-stop + cross-client portability) plus native discovery projections — configured agents `.cline/agents/*.yml` (spawnable `subagent_*` tools), coordinator rules `.cline/rules/`, slugified workflows `.cline/workflows/`, skills natively discovered from `.agents/skills/`. Verified against Cline CLI 3.0.61 (source commit `c853844` + binary analysis). |
| **[0014](./docs/adr/0014-subagent-first-planning-loop.md)** | Subagent-First Orchestration & Bounded Planning Dialogue | Accepted | Lead Orchestrators delegate to specialists **by default during planning**: opt-in per-bundle `planningLoop` flag (`digital-agency` first) declaring a Consultation Budget (`maxPlanningRounds`, `maxPeerExchangesPerPair`, `summaryWordCap`) rendered into the always-active coordinator rule, plus a host hard-cap layer (Cline `maxIterations` in configured-agent `.yml`), the Planning Dialogue Loop (grill → sidekick clarification → specialist council → delegation map), a persona alias map for the AstrolabsAI roster, and byte-identical rendering guarantees for non-planning-loop bundles. |
| **[0015](./docs/adr/0015-planner-orchestrator-mode-for-domain-bundles.md)** | Planner-Orchestrator Mode for Tier-1 Domain Bundles | Accepted | Tier-1 Domain Bundles adopt a second delegation posture: **Planner-Orchestrator Mode** — solo planning with direct skill consultation (Planning Aid Boundary: provisional answers allowed, concrete deliverables deferred), solo-composed Delegation Map, delegated execution via `subagent_*` tools. No Sidekicks, no Specialist Council, no Consultation Budget. Schema discriminator `planningLoop.mode: 'subagent-first' | 'planner-orchestrator'`; absent → `'subagent-first'` (ADR 0014 backward compat). Extends, does not supersede, ADR 0014. |
| **[0016](./docs/adr/0016-workflows-to-skills-migration.md)** | Workflows to Skills Migration | Accepted | Deprecate standalone Markdown workflows in favor of open Agent Skills standard (`agentskills.io`). Convert all 69 workflows to canonical skills with `workflow-` prefix (`registry/skills/workflow-*/SKILL.md`), total 166 skills, silent auto-migration in workspace installer/updater, dual-benefit projection for Cline (`/workflow-<slug>` slash command autocompletion), and complete catalog cutover. |
| **[0017](./docs/adr/0017-projection-staleness-detection.md)** | Renderer-Backed Projection Staleness Detection in `agents doctor` | Accepted | `DoctorEngine` re-renders the compound projection set for installed bundle owners (`RegistryResolver` + `ClineProjector`) and diffs it against disk, adding two previously undetectable diagnostic classes: **Projection Content Drift** (managed projection edited with its marker intact, caught via `LockfileProjection.hash`) and **Outdated Projection** (content matches its recorded hash but not the current render) — exactly one warning per path, each printing the self-healing remedy, and with **no lockfile schema change**. Surfaced and fixed a latent dual-writer defect in which the generic fanout lane overwrote compound-lane `.cline/agents/*.yml` roles (reproducible via the `domain:*` pseudo-bundle). |

---

## 5. Ecosystem Architecture & Department Domains

The ecosystem catalog maintains **62 canonical agents** (9 Lead/Prime/Organization Orchestrators + 53 Sub-Agents), and **243 modular skills & runbooks** (169 domain skills + 74 workflow playbooks) structured into **38 bundle entries in `registry/bundles.json`** (7 department Essentials, 24 Addons, the `full` suite, the two `universal-*` bundles, 3 organization bundles and the under-construction `agent-factory` contributor authoring toolkit). The README counts **36 end-user bundles**, excluding the contributor toolkit and `mock-organization-under-construction` placeholder. The registry has **8 end-user department domains**, plus the separate `organization` and `contributor` groups, for 10 distinct `domain` values; the README's department table has nine rows including Organization. A native-only factory main and its six own workers have shared pairs and native bindings without legacy carriers. Counts derive from the current registry:

```
🌐 Agents Universe Registry Catalog Tree
├── 🛠️  Software Engineering & Delivery (7 bundles)
│   ├── 📦 software-engineering (Essentials Base)
│   │   ├── 🤖 Lead: orchestrator-engineering
│   │   ├── 🤖 Sub-agents: backend-architect, frontend-architect, code-reviewer, repo-index
│   │   └── ⚡ Skills: test-driven-development, systematic-debugging, git-guardrails, ...
│   ├── 📦 ai-ml-engineering [inherits: software-engineering]
│   │   ├── 🤖 Sub-agents: ml-platform-engineer, ai-model-architect
│   │   └── ⚡ Skills: modal-serverless-python, runpod-gpu-orchestration, rag-vector-pipeline, ...
│   ├── 📦 mobile-development [inherits: software-engineering]
│   │   └── 🤖 Sub-agents: ios-architect, android-architect, cross-platform-specialist
│   ├── 📦 frontend-engineering [inherits: software-engineering]
│   │   └── 🤖 Sub-agents: frontend-architect, accessibility-lead
│   ├── 📦 backend-distributed-systems [inherits: software-engineering]
│   │   └── 🤖 Sub-agents: distributed-systems-architect, data-engineer
│   ├── 📦 qa-automation [inherits: software-engineering]
│   │   └── 🤖 Sub-agents: qa-automation-lead, e2e-tester
│   └── 📦 devops-engineering [inherits: software-engineering]
│       └── 🤖 Sub-agents: devops-engineer
├── 🏛️  System Architecture & SRE (5 bundles)
│   ├── 📦 system-architecture (Essentials Base)
│   │   ├── 🤖 Lead: orchestrator-system-architecture
│   │   └── 🤖 Sub-agents: system-architect, backend-architect
│   ├── 📦 sysops-sre [inherits: system-architecture]
│   │   └── 🤖 Sub-agents: sysops-sre-lead
│   ├── 📦 system-architecture-cloud [inherits: system-architecture]
│   │   └── 🤖 Sub-agents: cloud-infrastructure-architect
│   ├── 📦 system-architecture-data [inherits: system-architecture]
│   │   └── 🤖 Sub-agents: database-administrator
│   └── 📦 system-architecture-finops [inherits: system-architecture]
│       └── 🤖 Sub-agents: finops-cost-engineer
├── 🎨  Product Design & UI/UX (3 bundles)
│   ├── 📦 product-design (Essentials Base)
│   │   ├── 🤖 Lead: orchestrator-design
│   │   └── 🤖 Sub-agents: ui-designer, ux-strategist, interaction-designer, design-systems-architect, ...
│   ├── 📦 design-systems-ops [inherits: product-design]
│   └── 📦 interactive-prototyping [inherits: product-design]
├── 📈  Growth & Marketing Operations (6 bundles)
│   ├── 📦 growth-marketing (Essentials Base)
│   │   ├── 🤖 Lead: orchestrator-marketing
│   │   └── 🤖 Sub-agents: growth-strategist, creative-designer, content-strategist, ...
│   ├── 📦 seo-content-marketing [inherits: growth-marketing]
│   ├── 📦 performance-paid-acquisition [inherits: growth-marketing]
│   ├── 📦 product-led-growth [inherits: growth-marketing]
│   ├── 📦 lifecycle-email-marketing [inherits: growth-marketing]
│   └── 📦 marketing-media-production [inherits: growth-marketing]
├── 🔒  Security Operations (4 bundles)
│   ├── 📦 security-operations (Essentials Base)
│   │   ├── 🤖 Lead: orchestrator-security
│   │   └── 🤖 Sub-agents: security-engineer
│   ├── 📦 secops-cloud-security [inherits: security-operations]
│   │   └── 🤖 Sub-agents: cloud-security-architect
│   ├── 📦 secops-application-security [inherits: security-operations]
│   │   └── 🤖 Sub-agents: appsec-penetration-tester
│   └── 📦 secops-compliance-grc [inherits: security-operations]
│       └── 🤖 Sub-agents: compliance-grc-specialist
├── 🔬  Deep Technical Research (2 bundles)
│   ├── 📦 deep-research (Essentials Base)
│   │   ├── 🤖 Lead: orchestrator-research
│   │   └── 🤖 Sub-agents: deep-research, socratic-mentor, repo-index
│   └── 📦 deep-research-analytics [inherits: deep-research]
│       └── 🤖 Sub-agents: statistical-analyst, literature-patent-analyst
├── 💼  Business Strategy & Economics (4 bundles)
│   ├── 📦 business-strategy (Essentials Base)
│   │   ├── 🤖 Lead: orchestrator-business
│   │   └── 🤖 Sub-agents: business-panel-experts
│   ├── 📦 business-financial-modeling [inherits: business-strategy]
│   │   └── 🤖 Sub-agents: financial-analyst
│   ├── 📦 business-market-intelligence [inherits: business-strategy]
│   │   └── 🤖 Sub-agents: market-intelligence-analyst
│   └── 📦 business-operations-legal [inherits: business-strategy]
│       └── 🤖 Sub-agents: legal-contract-analyst, operations-strategist
├── 🏢  Organization Bundles (Cross-Functional) (1 bundle)
│   └── 📦 digital-agency ⚡ [Tri-Tier Execution Framework] [Planning Dialogue Loop (ADR 0014)]
│       ├── 🤖 Lead: orchestrator-digital-agency (Campaign Director / Chris)
│       ├── 🤖 Sub-agents: growth-strategist (Ava), conversion-specialist (Kaan), content-strategist (Yavuz), creative-designer (Jamileh), campaign-specialist (Jale), seo-specialist, frontend-architect, qa-automation-lead, compliance-grc-specialist, motion-designer, sound-designer
│       ├── 🔌 Prerequisites: github (MCP), firecrawl (MCP), context7 (MCP), playwright (MCP), markitdown (MCP), chrome-devtools (MCP), stitch (MCP), figma (MCP)
│       ├── 💡 Execution Tiers: Fully Operational (API Keys) / Limited Operational (Free/Public MCP) / Brainstorming (Native Fallback)
│       └── 🔁 Planning Dialogue Loop: grill → sidekicks (≤2) → Specialist Council → Delegation Map (Budget: 2 rounds / 2 peer exchanges per pair / 150 words / maxIterations 8)
├── 🌐  Universal Autonomous Department (1 bundle)
│   └── 📦 universal-skills (Global Capability Layer)
│       ├── 🤖 Lead: orchestrator-universal (Domain Atlas Dispatcher)
│       └── ⚡ Skills: grill-me, grill-with-docs, domain-modeling, to-spec, to-tickets, handoff
└── 🌟  Complete Suite
    └── 📦 full (Universal Suite — 59 listed agents, 226 end-user Skills: 154 domain + 72 workflows)
```

---

## 6. Host Projection & Runtime Activation Engine

This chapter describes what the code does. What is offered to users is the line-up in section 1.1: only Claude Code, where the native package is the default. The projection pipeline below is the earlier method (translated copies) and also writes the shared Skills and rules of a native install. The Antigravity, Grok, OpenCode and Codex lanes serve existing installs and contributors. The Cline parts describe code of a retired harness, which is still present.

### 6.1 Projection Pipeline
When a contributor runs `agents add <bundle> --allow-tba-hosts -t agents --fanout claude,codex` (a user runs `agents add <bundle>`, which writes the native Claude Code package into `.claude/`):
1. **Canonical Deployment**: Files are installed into `.agents/` (or global `~/.agents/`) via symlink or copy, when the install has a main library.
2. **Translation Matrix**:
   - `claude` (with `--no-native`, or for a role without a native file): Translates frontmatter to Claude Code dialect (`tools`, `model`), strips Antigravity execution keys.
   - `cursor`: Generates Grok agent definitions and `.cursor/rules/*.mdc`.
   - `cline` (retired; no new install): Emits the **ADR 0013 dual-lane projection** (Agent Plugin package `plugin.json` + native discovery: configured agents, rules, slugified workflows; skills activate natively from `.agents/skills/`).
   - `opencode`: Translates to OpenCode agent dialect in `.opencode/agent/`.
   - `codex`: Generates root `AGENTS.md` bridge indexing all canonical capabilities.
3. **Managed Marker Stamping**: Every projected markdown file receives a top comment:
   `<!-- managed-by: agents-universe | profile: <profile> | canonical: .agents/... | do not edit -->`
4. **Ownership Refcounting**: Recorded in `lockfile.projections[relPath].owners = [bundle1, bundle2]`. Removing `bundle1` preserves the file if `bundle2` still depends on it.

### 6.2 Safe Capability Probing & Optional Team-Session Launch
`agents start <bundle> [prompt]` launches Claude Code. For an existing Antigravity install it launches `agy`. For Cline it refuses; the Cline launcher described next is code that is still present.

In the retired Cline harness, bundles are **natively active** in any session after installation (ADR 0013 discovery — no launch step required).

Every Bundle explicitly ships the shared `host-agent-router`, `handoff` and `git-guardrails` Skills, including standalone addons, factory and optional 3D placement. Those shared declarations add no physical Skills; the registry now holds 243 Skills and `full` 226. Routing remains dormant until the user requests another host CLI and consents to its named hosts/account spending; existing consent for the same scope is valid. Department leads do not preload the router. Offline checks establish declarations and installation, while actual unprompted model behavior remains unverified ([ADR 0066](docs/adr/0066-dormant-router-contract-in-every-bundle.md)). Every Bundle also declares `external-skill-catalog` (Plan 053 CAT-2, ADR 0086); it stays dormant until a job asks for an outside Skill, which is model behaviour, unverified until a pilot.
1. **Capability Probing (`ClineCapabilityProbe`)**:
   - Resolves executable via `CLINE_BIN_PATH`, Windows Node wrapper (`<shim>/node_modules/cline/bin/cline`), Windows `cmd.exe` bridge for `.cmd`/`.bat` shims (Node ≥18.20 rejects spawning them with `shell: false`), or the POSIX binary.
   - Executes read-only semantic versioning check (`version`).
   - Executes parser probe (`--team-name agents-universe-capability-probe version`) under 5000ms timeout.
2. **Launch Strategy**:
   - `named-team`: Uses `--team-name au-<bundle>-<hash8>` if probe succeeds.
   - `adaptive-session`: Falls back to standard session with coordinator prompt.
3. **Safe Execution (`ClineLauncher`)**:
   - Pass argument array directly (`shell: false`), guaranteeing immunity from shell injection even when prompt strings contain `$()`, quotes, newlines, or pipes.

### 6.3 Antigravity ↔ Cline ↔ Claude Code Feature Projection Mapping
When Antigravity-specific capabilities (introduced in Google Antigravity 2.10–2.12+) are authored in canonical `.agents/` definitions, `ClineProjector` (ADR 0013) and `ClaudeProjector` (ADR 0018) deterministically translate them for Cline CLI (3.0.x / 4.x) and Claude Code respectively:

| Feature / Primitive | Google Antigravity Native | Cline Projected Equivalent | Claude Code Realization | Translation Mechanism |
| :--- | :--- | :--- | :--- | :--- |
| **Frontmatter Rules** | `rules: [multi-agent-coordination.md, ...]` | `.cline/rules/` + `.agents/plugins/<bundle>/rules/` | `.claude/rules/<name>.md`, referenced from frontmatter | Stripped from agent YAML to prevent parser crash; injected into active session coordinator rule (Cline) or the lean `.claude/rules/` lane (Claude) |
| **Skills (per-agent list)** | Native `skills:` list, read directly | `skills:` on `.cline/agents/<role>.yml` **filters** (does not preload) that agent's visible skill set (Plan 026 Step 4) | Not injected — Claude subagents discover project skills from `.claude/skills/` without a per-agent preload list (`degraded`, avoids paying the preload token cost on every spawn) | See `docs/host-primitive-matrix.md` §Skills |
| **Hooks** | Native `.agents/hooks.json` (`PreToolUse`/`PostToolUse`/`PreInvocation`/`PostInvocation`/`Stop`) | Not projected — Cline has no end-user hook file (`unsupported`) | The one enforced hook is the managed `PreToolUse` guard every role carries (Plan 022 H5); all other canonical prose hooks stay advisory (`unsupported`) | Dropped with a declared delta in both cases (`registry/translation-ledger.json`) |
| **Tool Calling Primitives** | `view_file`, `replace_file_content`, `run_command`, `grep_search`, `list_dir` | `read_file`, `replace_in_file`, `execute_command`, `search_files`, `list_files` | `Read`, `Edit`, `Bash`, `Grep`, `Glob` | Injected runtime note maps tool intents transparently without modifying canonical prompts |
| **Subagent Delegation** | Native `invoke_subagent(name, prompt)` | Spawnable `subagent_<role>` tool | `Agent` tool (allowlisted on coordinators) | Generated `.cline/agents/<role>.yml` (Cline, `maxIterations: 8` hard cap) or `.claude/agents/<role>.md` (Claude) |
| **Workflows** | Native markdown slash-command macros under `ide/workflows` — **deprecated in favour of skills from 2026-11-01** (`degraded`) | `.cline/workflows/<slug>.md`, a slugified frontmatter `name` surfacing as `/<slug>` (`mapped`) | Not a projection target — Claude Code workflows are unrelated JavaScript orchestration scripts (`unsupported`) | Canonical `workflow-*` skills are the durable cross-host form (ADR 0016) |
| **Planning Dialogue Loop** | In-prompt consultation protocol | Active Coordinator Rule | Planning Consultation Phase in the coordinator's own prompt | Consultation Budget (`maxPlanningRounds`, `maxPeerExchangesPerPair`, `summaryWordCap`) rendered into session rule (Cline) or prompt body (Claude) |
| **Multimodal Asset Intake** | `@path/to/file` (`StartPage`/`EndPage` for PDFs) | `@path/to/file` context inlining | `@path/to/file` context inlining | Fully standard across all three runtimes; referenced via direct relative file paths in prompt |
| **Econometric & Math Formulas** | Inline `\(...\)` / `$...$`, block `\[...\]` / `$$...$$` | KaTeX markdown rendering | KaTeX markdown rendering | Standard GitHub Flavored Markdown math rendering across all three runtimes |
| **Ad Carousels & Visuals** | 4-backtick ````carousel ... ```` block | Markdown carousels with fallback slides | Markdown carousels with fallback slides | Valid markdown with `<!-- slide -->` comments parsed gracefully across all three clients |
| **Execution Policy / Plan Mode** | `permissionMode: acceptEdits` | `cline -p` (Plan Mode) vs Act Mode | Claude's own `permissionMode` field (`default`/`acceptEdits`/`bypassPermissions`/`plan`) | Phase 0 & 1 Socratic grilling marked `[Plan Mode Safe]`; execution deferred to Phase 2+ Act mode (Cline) or the mapped Claude permission mode |

This table is the summary; **`docs/host-primitive-matrix.md`** is the full reference (five primitives × three hosts: location, required fields, discovery, limits, precedence, and every declared delta with its disposition), and **`docs/skill-intake.md`** is the procedure for bringing a new (including third-party) skill into the catalog compliant with every active host's limits (Plan 026).

---

## 7. Interface Contracts & Specifications

### 7.1 Agent Frontmatter Interface (`registry/agents/*.md`)
```yaml
---
name: orchestrator-engineering
version: 2.0.0
type: orchestrator # "orchestrator" | "subagent"
description: Autonomous dev lead coordinating vertical slices, TDD, and code review.
model: inherit # "inherit" | "pro" | "flash"
permissionMode: acceptEdits # "acceptEdits" | "requestReview" | "strict" | "readOnly"
commandExecutionPolicy: auto # "auto" | "ask" | "never"
mainAgent: true
subagent: true
tools:
  - run_command
  - view_file
  - replace_file_content
  - write_to_file
  - grep_search
  - list_dir
  - invoke_subagent
hooks:
  PreInvocation:
    - matcher: ".*"
      action: audit_workspace
  PostInvocation:
    - matcher: ".*"
      action: signal_completion
---
```

### 7.1.1 Specialist Body Anatomy (Plan 025)

Every `subagent-*.md` body follows one section template, thin roles and heavy roles alike:

1. `## Role Definition` — who the specialist is and its boundaries.
2. `## Skill Consultation Map` — a table, `Situation → Skill → Load when → Provided by`,
   naming every skill the role should consult and the bundle that installs it. **No code in
   the map.** When a row's skill is not shipped by any bundle this role file itself ships in,
   `Provided by` says so explicitly ("**not installed here; report to orchestrator**"), which
   routes the gap through the existing Cross-Bundle Recommendation Protocol instead of the
   specialist improvising the platform's specifics from memory. Every skill named in the
   frontmatter `skills:` array must have a row here.
3. A `## Step-by-Step … Protocol` section (Phase 1 → N).
4. `## Safety Guardrails` (or an equivalently named boundary/guardrail section).
5. `## Output Format Requirements` — the report shape returned to the orchestrator.
6. The comms sections from Plans 022/024 (Explicit Lifecycle Hooks, Parallel Work & Handoff,
   Inbox Discipline & Handoff Report, etc.) — unchanged by this plan.

**No exemplars in role bodies.** A code or command exemplar belongs in the skill it
demonstrates, under `registry/skills/<skill>/references/<topic>.md`, with a one-line pointer
from that skill's `## Code & Config Exemplars` section (§7.2) — never inline in the agent
body. The body-lint seam (`src/core/residue-patterns.ts`,
`AGENT_BODY_FENCE_LINE_THRESHOLD` = 15 content lines) fails a `registry/agents/*.md` body on:
a fenced code block over the threshold (the Output Format Requirements report-shape template
is exempt — it is a skeleton, not runnable code), a Skill Consultation Map row naming a skill
that does not exist under `registry/skills/`, or a frontmatter `skills:` entry with no
matching map row. `tests/specialist-anatomy.test.ts` runs this lint plus the anatomy and
vendor-neutrality checks below.

**Vendor-neutral Essentials roles.** A role shipped in an Essentials bundle (e.g.
`software-engineering`) never names a specific vendor/platform (Supabase, Turso, Vercel,
Azure, Lovable, v0, Bolt, …) in its frontmatter `description`. Vendor expertise is expressed
only through Skill Consultation Map rows pointing at the addon skill that actually carries it,
so a user running Essentials-only sees an honest description and the specialist reports the
addon gap instead of quietly improvising vendor-specific code from pretraining.

**Before/after (`subagent-backend-architect`, abridged):**

```
# BEFORE — vendor-named description, 6 inline code exemplars (~200 lines) in the body
description: >
  ... Supabase PostgreSQL (RLS & Edge Functions), Turso distributed LibSQL/SQLite,
  Vercel Edge Functions, and Azure Container Apps (Azure OpenAI) services ...
## Concrete Code & Command Exemplars
### 1. Supabase CLI & Row Level Security (RLS) Policies
​```bash
npx supabase init
...
​```
(five more full code blocks)

# AFTER — vendor-neutral description, exemplars moved to skill references/, a map in their place
description: >
  ... REST, GraphQL, and gRPC services, relational/edge database schemas, and managed
  cloud-native backend infrastructure ... Vendor-specific platforms ... are reached
  through the Skill Consultation Map below, not baked into this description.
## Skill Consultation Map
| Situation | Skill | Load when | Provided by |
|---|---|---|---|
| Postgres schema, RLS, Auth, Realtime, Edge Functions on a managed BaaS platform |
  `supabase-backend-architecture` | Task names that platform explicitly |
  `backend-distributed-systems` addon — **not installed here; report to orchestrator** |
(the same six exemplars now live in `registry/skills/supabase-backend-architecture/references/`,
`turso-distributed-sqlite/references/`, `vercel-deploy-best-practices/references/`,
`azure-infrastructure-bicep/references/` and `ai-prototype-refactoring/references/`)
```

### 7.2 Skill Runbook Interface (`registry/skills/<name>/SKILL.md`)
Every skill requires frontmatter and 7 mandatory sections:
1. `Overview & Purpose`
2. `Execution Triggers`
3. `Input/Output Requirements`
4. `Step-by-Step Runbook`
5. `Code & Config Exemplars`
6. `Edge Cases & Error Recovery`
7. `Verification Checklist`

### 7.3 Team Manifest Schema (`.agents/plugins/<bundle>/agents-universe/teams/<bundle>.yaml`)
Written by the Cline projection, code of a retired harness that is still present.

```yaml
schema_version: 1
bundle: software-engineering
version: 1.0.0
coordinator:
  role_file: .agents/agents/orchestrator-engineering.md
  role_name: orchestrator-engineering
specialists:
  - role_file: .agents/agents/subagent-backend-architect.md
    role_name: subagent-backend-architect
    purpose: API routes, DB schemas, server-side data models.
skills:
  - name: test-driven-development
    path: .agents/plugins/software-engineering/skills/test-driven-development
integrity_mode: development # "strict" | "balanced" | "development"
recommended_addons:
  - mobile-development
  - frontend-engineering
```

### 7.4 Planning Loop & Delegation Protocols (ADR 0014 / 0015)

To prevent orchestrator models from slipping into unassisted solo execution (bypassing specialist subagents) or unbounded inter-agent chatter, `registry/bundles.json` configures the declarative `planningLoop` contract. This protocol establishes two distinct delegation postures based on bundle discipline and scope:

#### 7.4.1 Schema Definition (`registry/bundles.json`)

```typescript
// src/core/types.ts
export type PlanningLoopMode = 'subagent-first' | 'planner-orchestrator';

export interface ConsultationBudget {
  maxPlanningRounds: number;        // Max orchestrator ↔ council dialogue iterations
  maxPeerExchangesPerPair: number;  // Max directed questions between any two specialists
  summaryWordCap: number;           // Word ceiling per Scope-of-Work Statement
  maxIterations: number;            // Projected hard cap in .cline/agents/*.yml
}

export interface PlanningLoopConfig {
  enabled: boolean;
  mode?: PlanningLoopMode;          // Defaults to 'subagent-first' if absent
  budget?: ConsultationBudget;      // Only valid for 'subagent-first'
  sidekicks?: { max: number };      // Only valid for 'subagent-first'
}
```

#### 7.4.2 Operational Modes & Phase Lifecycle

| Phase | `subagent-first` Mode (Organization Bundles) | `planner-orchestrator` Mode (Tier-1 Domain Bundles) |
| :--- | :--- | :--- |
| **Applicability** | Cross-functional bundles (`digital-agency`) with multi-disciplinary agents and MCP prerequisites. | 30 single-discipline domain bundles (`software-engineering`, `system-architecture`, `product-design`, etc.). |
| **Phase 0: User Alignment** | Socratic grilling via `/grill-me` (strategy) or `/grill-with-docs` (code/ADRs). | Socratic grilling handled solo by the orchestrator. May directly consult bundle skills. |
| **Phase 0.5: Sidekick Clarification** | Spawns $\le \text{sidekicks.max}$ (default 2) specialists into planning conversation to clarify ambiguity. | **Skipped** — No specialists are spawned during planning. |
| **Phase 1: Specialist Council** | Every relevant specialist returns a bounded Scope-of-Work Statement ($\le \text{summaryWordCap}$ words). | **Skipped** — Orchestrator shares the exact same skill pool as its specialists. |
| **Planning Aid Boundary** | Inter-specialist dialogue bounded by `ConsultationBudget`. | **Enforced**: Orchestrator may consult skills for *provisional estimates/designs*; concrete deliverables are deferred. |
| **Phase 2: Delegation Map** | Synthesizes council statements into a Task $\to$ Specialist matrix presented to the user before execution. | Composed solo by the orchestrator from domain skills and presented to the user before execution. |
| **Execution Delegation** | Mandatory execution delegation to `subagent_*` tools. | Mandatory execution delegation to `subagent_*` tools. Main-session fallback only if tools absent or task trivial. |

#### 7.4.3 Fail-Fast Registry Validation (`src/core/registry.ts`)
`RegistryResolver.validateBundles` asserts structural invariants across the catalog:
- Validates `mode` against `['subagent-first', 'planner-orchestrator']`.
- Enforces that `planner-orchestrator` bundles must **never** declare `budget` or `sidekicks` (throws validation errors during catalog load if violated).

#### 7.4.4 Host Projection & Deterministic Evaluation
- **Projection Rendering (`ClineProjector`, retired harness, code still present)**: Automatically compiles the mode-specific rules into `.cline/rules/agents-universe-<bundle>.md`, updates the Team Manifest (`.agents/plugins/<bundle>/agents-universe/teams/<bundle>.yaml`), and maps `budget.maxIterations` into configured-agent frontmatter (`.cline/agents/*.yml`). Non-planning bundles remain byte-identical.
- **Stage-1 Deterministic Gatekeepers (`tests/e2e-evals/judge.ts`)**:
  - `PlanningLoopGatekeeper`: Asserts `delegation_first`, `sidekick_used_when_ambiguous`, `council_scope_statements_present`, `budget_respected`, and `delegation_map_before_execution`.
  - `PlannerOrchestratorGatekeeper`: Asserts `solo_planning` (no pre-map spawns), `planning_aid_boundary_respected` (no pre-map write/edit tools), `delegation_map_before_execution`, and `execution_delegation_first`.

---

### 7.5 Agency media contracts (ADR 0056)

The `digital-agency` and `full` Bundles declare nine original media Skills; the optional 3D Bundle also ships shared `audiovisual-review`. This approved placement keeps commonly coordinated direction, local production, audio finishing and review together while every optional runtime/provider remains scoped and separately authorized. The registry holds 62 canonical agents and 243 Skills; `full` lists 59 agents and 226 end-user Skills, excluding the thirteen contributor Skills and the four optional 3D Skills. Native Claude source has 78 agents: one universal-orchestration role (the universal orchestrator), two ai-ml-engineering roles (the AI model architect and the ML platform engineer), three mobile-development roles (the iOS architect, the Android architect and the cross-platform specialist), two backend-distributed-systems roles (the data engineer and the distributed systems architect), two qa-automation roles (the e2e tester and the engineering QA automation lead), one cloud-security-architect role, one appsec-penetration-tester role, one compliance-grc-specialist role, two business-operations-legal roles (the legal contract analyst and the operations strategist), one market-intelligence-analyst role, one financial-analyst role, two deep-research-analytics roles, one lifecycle-email-specialist role, one plg-strategist role, one paid-acquisition-specialist role, one seo-content-marketing role (the SEO specialist), one finops-cost-engineer role, one database-administrator role, one cloud-infrastructure-architect role, one sysops-sre-lead role, three design-research-testing roles, two design-systems-ops roles, nine engineering and architecture roles, two business roles, the research lead and two research specialists, six growth-marketing agents (the lead and five roles), two security roles, four product-design roles (the design lead joins the three specialists), Chris, eleven agency specialists, optional Arda and a contributor main plus six workers. These are physical source counts, not evidence of live loading.

The standalone optional `agency-3d-production` Bundle provides Arda and four 3D Skills with `audiovisual-review`, `handoff`, `system-specs`, `creative-tech-triage`, `external-skill-catalog` and `product-label-wrap`, independently of `digital-agency`; Chris routes relevant accepted work to Arda when present. It also adds route C (`img2threejs`, Blockout), the Poly Haven helper (`fetch-polyhaven.mjs`) and route A (TRELLIS.2 on `trellis.cpp`, offered only for a realistic model from a photo where its per-stage fit allows, converted locally by `convert-stack.mjs`, never run on a real machine), all **unverified** until a maintainer pilot. Its initial supported surface is Claude-native workspace installation. A **3D Request** records scope, destination, rights, budgets, route and acceptance; `media/3d.json` holds the selected project route and output paths. The **Asset Provenance Ledger** binds each source to hashes, provenance and a named reviewer’s usage attestation; attestation and hash checks are not legal proof. Unresolved personal-private rights remain unverified, with known restrictions respected. A **3D Shot Handoff** binds the canonical timeline fingerprint, scene and frame range, source and output hashes, and runtime versions; changes invalidate dependent evidence. Human visual and sound acceptance remain separate.

A **Media Request** records placement, audience, purpose, required/optional priority, approved assets/copy/brand references, duration/ratio/format, accessibility, dependencies, proposed renderer/audio/footage routes, cost ceiling, acceptance and include/defer/decline. Chris consolidates decisions within the existing consultation budget. Included motion follows accepted inputs → storyboard/scratch audio → timing approval → parallel animation/audio → final Sound handoff → integration/render → review. Sound-only WAV work uses Sound-owned cue/timing needs and applicable post-production/review directly to Chris, without a Motion assignment or video export.

Use Native for simple, short films. For longer or complex films, ask once before timing about HyperFrames, Remotion or Native. Recommend by licence and keep any user choice. HyperFrames is external and uses `creative-tech-triage` option C. Runtime dependencies stay in the selected project. Audio supports supplied/recorded, local/API/hybrid choices; generated footage is a separate opt-in. The complete nonsecret `media/project.json` persists renderer, audio route, footage opt-in, provider/model/modality/route, output and per-job USD ceiling. Its strict helper preserves existing files. Defaults are 1920×1080/60fps H264/AAC, stereo48k, -16 LUFS +/-1 and true peak <=-1 dBTP. Sound-only work retains schema-required video defaults as unused preferences; no installation or video work follows from them. Choices and ceilings never authorize uploads, setup or spend.

The **Shared Media Timeline** uses integer fps and half-open frame ranges. Its computed canonical fingerprint covers revision, fps, canvas, scenes, cue identity/bounds and speech. A change invalidates dependent audio even when the revision label is unchanged. The **Final Sound Handoff** has the exact revision/fingerprint, stereo48k WAV master, full-duration aligned pre-master cue stems, cue sheet/manifest, applicable captions/transcript, source/provenance and actual measurement/listening evidence. Preserve gain and zero alignment; nonlinear master processing need not equal the stem sum. Sound owns audio; Motion owns coordinated timing/integration; Brand/Copy retain assets/exact words; QA measures and reviews playback/accessibility; Compliance reviews claims/rights; Chris resolves decisions.

**2026-11-05 refinement (Plan 047 / ADR 0063):** Chris proactively recommends VO/SFX/music/captions and relevant Elements, preserves scoped user acceptance, and distinguishes delegated decisions from human review. Picture-dependent final SFX consumes a versioned Motion event handoff bound to the current full timeline fingerprint and picture-source hashes; independent sound preparation remains parallel. Personal-private rights review is bounded, with unresolved assets recorded in Markdown, while public/commercial release keeps applicable clearance and known restrictions. Remotion's offline diagnostic and preview modes do not establish production readiness or final-export acceptance.

Helpers import the installed sibling `audiovisual-review` resources and require the source-relative layout. Maintainer `evals/` is excluded from installation. A nonagency frontend audit consults media only for included assets when that capability is available, through its own Lead. Structural acceptance, file confinement/presence, reported numbers, actual decoded/master/mux measurements, full viewing/listening and rights approval remain distinct. Authored/static and bounded local technical proofs do not establish live Host behavior, provider capability/auth/billing or creative approval; those checks are **unverified** until actually performed. See [the media workflow](registry/skills/workflow-agency-motion-production/SKILL.md) for resources and [Plan 037](plans/037-agency-motion-sound.md) for dated evidence.

## 8. CLI Commands & Lifecycle Guide

### 8.1 Core Commands
```bash
# 1. Interactive wizard (shows the line-up, goes on with Claude Code)
agents add

# 2. Direct bundle installation for Claude Code, native package by default
agents add software-engineering -y

# 3. Whole department installation
agents add domain:engineering -y

# 4. View visual folder tree of all domains and bundles
agents list

# 5. Search by keyword or type
agents find playwright -i

# 6. Scope-aware uninstallation (shows only active packages)
agents remove software-engineering -y

# 7. Interactive update engine with upstream drift detection
agents update --all -y

# 8. Start an installed team in Claude Code
agents start software-engineering "Implement Vitest test coverage"

# 9. What is installed, the harness line-up, the checks and the next step
agents doctor
```

---

## 9. Codebase Layout & Component Map

```
c:/github/agents-universe/
├── .agents/                      # Local Canonical Store (main library)
│   └── plugins/                  # Per-bundle plugin folders (Claude --plugin package; retired Cline projections)
├── registry/                     # Canonical Ecosystem Catalog
│   ├── agents/                   # 58 Antigravity 2.0 agent definitions
│   ├── skills/                   # 91 modular skill runbooks with SKILL.md
│   ├── workflows/                # 69 guided workflows with Mermaid flowcharts
│   ├── rules/                    # Cross-cutting ecosystem rules
│   └── bundles.json              # Authoritative bundle index & inheritance
├── src/                          # TypeScript CLI Engine Source
│   ├── cli.ts                    # CLI presentation, CAC command router, Clack TUI
│   └── core/                     # Core Business Logic & Engines
│       ├── types.ts              # TypeScript interfaces and schemas
│       ├── registry.ts           # RegistryResolver (find, list, resolve)
│       ├── installer.ts          # InstallEngine (copy, symlink, fanout)
│       ├── uninstaller.ts        # UninstallEngine (refcounting, safe prune)
│       ├── inventory.ts          # InventoryScanner (installed packages)
│       ├── updater.ts            # UpdateEngine (version drift & sync)
│       ├── doctor.ts             # DoctorEngine (health & host audits)
│       ├── hosts.ts              # Harness line-up (ADR 0141), HOST_REGISTRY & target definitions
│       ├── doctor-view.ts        # Renders the doctor screen (report in, lines out)
│       ├── mcp-locations.ts      # McpLocationRegistry (dynamic cross-platform host config catalog)
│       ├── prerequisites.ts      # PrerequisiteChecker (MCP auto-provisioning & config generator)
│       ├── projector.ts          # HostProjector (dialects & AGENTS.md)
│       ├── cline-projector.ts    # Retired harness, code still present: ClineProjector (agent-plugins.org plugin.json, configured-agent .yml, rules, workflows & team manifests)
│       ├── cline-capabilities.ts # Retired harness: ClineCapabilityProbe (read-only probe)
│       └── cline-launcher.ts     # Retired harness: ClineLauncher (safe process launcher)
├── docs/                         # Documentation
│   ├── adr/                      # Architectural Decision Records (ADRs 0001–0017)
│   └── workflow-guide.md         # Developer workflow guide (branching, protected dev, PRs, releases)
├── plans/                        # Implementation Plan Specifications (001–013)
├── tests/                        # 4-Tier Vitest Test Suite (28 test suites, 430 passing tests)
│   ├── e2e-evals/                # Stream-JSON Continuous Evaluation Harness (schemas, judge, runner)
│   └── helpers/                  # Test helpers and mock fixtures
├── CONTEXT.md                    # Ubiquitous Domain Dictionary
├── README.md                     # Public Project Documentation
└── PROJECT.md                    # Master Project Guideline & Architecture Blueprint
```

---

## 10. Verification Matrix & Project Health

The codebase adheres to zero technical debt, strict typing, and 100% test pass rates. The listing below is an older snapshot, not current counts. Its Antigravity and Cline tests cover code that is still present; they do not mean that those harnesses are offered:

```text
> tsc --noEmit
> tsup (ESM + DTS generation)
> vitest run

 ✓ tests/cline-compatibility.test.ts
 ✓ tests/m3-worker1-validation.test.ts
 ✓ tests/registry.test.ts
 ✓ tests/m1-challenger-stress.test.ts
 ✓ tests/cline-projector.test.ts
 ✓ tests/projector.test.ts
 ✓ tests/e2e-agents-prompts.test.ts
 ✓ tests/e2e-workflows-gates.test.ts
 ✓ tests/hosts.test.ts
 ✓ tests/e2e-agents-schema.test.ts
 ✓ tests/adapter.test.ts
 ✓ tests/cline-capabilities.test.ts
 ✓ tests/e2e-skills-depth.test.ts
 ✓ tests/inventory.test.ts
 ✓ tests/cline-launcher.test.ts
 ✓ tests/doctor.test.ts
 ✓ tests/installer.test.ts
 ✓ tests/uninstaller.test.ts
 ✓ tests/updater.test.ts
 ✓ tests/fanout.test.ts
 ✓ tests/projection-lifecycle.test.ts
 ✓ tests/cli-e2e.test.ts
 ✓ tests/prerequisites.test.ts
 ✓ tests/domain-atlas-contract.test.ts
 ✓ tests/recommendation-contract.test.ts
 ✓ tests/e2e-sed-bundle-lifecycle.test.ts
 ✓ tests/e2e-domain-conformance.test.ts
  ✓ tests/e2e-evals/e2e-stream-evals.test.ts
  ✓ tests/workflows-to-skills-migration.test.ts

 Test Files  32 passed (32)
      Tests  471 passed | 208 skipped (679)
```

---

## 11. Branching Model, Protected `dev` & Release Automation

The repository follows a two-line branch model with a protected integration branch and automated releases. The full developer walkthrough (feature flow, small changes, hotfix path, troubleshooting) lives in [`docs/workflow-guide.md`](./docs/workflow-guide.md).

| Branch | Purpose |
| :--- | :--- |
| `main` | **The release line.** Only merges from `dev` via PR. `semantic-release` publishes the Git tag and `CHANGELOG.md` from here and stages the npm package, which the maintainer approves on npm (ADR 0005, ADR 0134). |
| `dev` | **The integration line.** Protected by a GitHub branch ruleset: PR-only merges with the required **`test`** status check (CI: typecheck + build + Vitest on `ubuntu-latest`), admin bypass as emergency escape hatch. The `Sync main to dev` workflow auto-merges `main` back into `dev` after every release, keeping the lines in lockstep. |
| `feat/…` `fix/…` `docs/…` `ci/…` | Short-lived work branches, always cut from a fresh `origin/dev`. |

Key rules:

- **Never commit directly to `dev` or `main`** — all changes arrive via PR; GitHub rejects direct pushes to `dev`.
- **Conventional Commits drive releases**: `feat:` → minor bump, `fix:` → patch bump; `docs:` / `ci:` / `chore:` / `refactor:` / `test:` / `perf:` accumulate without releasing.
- **Two-step release flow**: PR #1 into `dev` (CI gate) → PR #2 `dev` → `main` (release + auto-sync back to `dev`).
- **Emergency hotfix**: branch from `main`, PR → base `main`; release + sync automation updates `dev` automatically.
