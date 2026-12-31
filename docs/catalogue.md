# Catalogue

A **Bundle** is one team with everything it needs. A department has one Bundle to start with and more to add later; most of them build on the first. An added Bundle installs into the same place as the first one: the project or your home folder.

**In numbers:** 36 end-user bundles (including the `full` suite), plus the under-construction `agent-factory` contributor toolkit and `mock-organization-under-construction` placeholder · 62 canonical agents (9 orchestrators + 53 sub-agents) · 243 skills (169 domain skills + 74 workflow playbooks) · 9 departments. Inventory comes from `registry/bundles.json` and the current registry directories; the contributor team's own lead and workers are not in these counts.

```bash
agents add software-engineering        # one Bundle
agents add domain:marketing            # a whole department
agents add full                        # almost everything
agents list                            # all Bundles
agents find playwright                 # search
```

`software-engineering`, `product-design` and `universal-orchestration` are marked **stable**. The other Bundles are usable but still being hardened. A Bundle under construction needs `--allow-under-construction`.

## Bundles by department

| Department | Start with | More Bundles | Lead |
| :--- | :--- | :--- | :--- |
| Universal | `universal-skills` | `universal-orchestration`, `full` | `orchestrator-universal` (`universal-orchestration`), `orchestrator-engineering` (`full`) |
| Software engineering | `software-engineering` | `frontend-engineering`, `backend-distributed-systems`, `mobile-development`, `qa-automation`, `devops-engineering`, `ai-ml-engineering` | `orchestrator-engineering` |
| System architecture | `system-architecture` | `sysops-sre`, `system-architecture-cloud`, `system-architecture-data`, `system-architecture-finops` | `orchestrator-system-architecture` |
| Product design | `product-design` | `design-systems-ops`, `design-research-testing` | `orchestrator-design` |
| Marketing | `growth-marketing` | `seo-content-marketing`, `performance-paid-acquisition`, `product-led-growth`, `lifecycle-email-marketing`, `marketing-media-production` | `orchestrator-marketing` |
| Security | `security-operations` | `secops-cloud-security`, `secops-application-security`, `secops-compliance-grc` | `orchestrator-security` |
| Research | `deep-research` | `deep-research-analytics` | `orchestrator-research` |
| Business | `business-strategy` | `business-financial-modeling`, `business-market-intelligence`, `business-operations-legal` | `orchestrator-business` |
| Organization | `digital-agency` | `agency-3d-production` | `orchestrator-digital-agency` (`digital-agency` only) |

## Who is in each team

The names below are those of the registry. In a Claude Code install a role file has a shorter name, such as `code-reviewer`. The lead of each department is in the table above.

### Universal

- **`universal-skills`**: no agents, only Skills that help with any work: questions before you build, specifications, decision records, handoff and MCP setup.
- **`universal-orchestration`**: `orchestrator-universal`. It asks about an unclear request, finds the right department, installs it with your consent and hands over.
- **`full`**: the department leads and their specialists, without contributor-only content. It does not hold the universal lead, the agency lead or the 3D designer.

Every Bundle ships `host-agent-router`, `handoff` and `git-guardrails`. The router starts only when you ask to use another tool's command line (Antigravity, Codex, Copilot or Claude). The lead names it and whose account pays. How models behave without that request is **unverified**.

### Software engineering

- **`software-engineering`**: `subagent-backend-architect`, `subagent-frontend-architect`, `subagent-code-reviewer`, `subagent-repo-index`
- **`ai-ml-engineering`**: `subagent-ml-platform-engineer`, `subagent-ai-model-architect`
- **`mobile-development`**: `subagent-ios-architect`, `subagent-android-architect`, `subagent-cross-platform-specialist`
- **`frontend-engineering`**: `subagent-frontend-architect`, `subagent-accessibility-lead`
- **`backend-distributed-systems`**: `subagent-distributed-systems-architect`, `subagent-data-engineer`
- **`qa-automation`**: `subagent-qa-automation-lead`, `subagent-e2e-tester`
- **`devops-engineering`**: `subagent-devops-engineer`

### System architecture

- **`system-architecture`**: `subagent-system-architect`, `subagent-backend-architect`
- **`sysops-sre`**: `subagent-sysops-sre-lead`
- **`system-architecture-cloud`**: `subagent-cloud-infrastructure-architect`, `subagent-system-architect`
- **`system-architecture-data`**: `subagent-database-administrator`, `subagent-backend-architect`
- **`system-architecture-finops`**: `subagent-finops-cost-engineer`, `subagent-system-architect`

### Product design

- **`product-design`**: `subagent-ui-designer`, `subagent-ux-strategist`, `subagent-interaction-designer`
- **`design-systems-ops`**: `subagent-design-systems-architect`, `subagent-design-ops-lead`
- **`design-research-testing`**: `subagent-design-researcher`, `subagent-designer-toolkit-expert`, `subagent-prototype-tester`

### Marketing

- **`growth-marketing`**: `subagent-marketing-growth-strategist`, `subagent-marketing-content-strategist`, `subagent-marketing-conversion-specialist`, `subagent-marketing-campaign-specialist`, `subagent-marketing-creative-designer`
- **`seo-content-marketing`**: `subagent-seo-specialist`, `subagent-marketing-content-strategist`
- **`performance-paid-acquisition`**: `subagent-paid-acquisition-specialist`, `subagent-marketing-creative-designer`, `subagent-marketing-campaign-specialist`, `subagent-marketing-conversion-specialist`
- **`product-led-growth`**: `subagent-plg-strategist`, `subagent-marketing-growth-strategist`, `subagent-marketing-conversion-specialist`
- **`lifecycle-email-marketing`**: `subagent-lifecycle-email-specialist`, `subagent-marketing-campaign-specialist`
- **`marketing-media-production`**: `subagent-motion-designer`, `subagent-sound-designer`

### Security

- **`security-operations`**: `subagent-security-engineer`
- **`secops-cloud-security`**: `subagent-cloud-security-architect`, `subagent-security-engineer`
- **`secops-application-security`**: `subagent-appsec-penetration-tester`, `subagent-security-engineer`
- **`secops-compliance-grc`**: `subagent-compliance-grc-specialist`, `subagent-security-engineer`

### Research

- **`deep-research`**: `subagent-deep-research`, `subagent-socratic-mentor`, `subagent-repo-index`
- **`deep-research-analytics`**: `subagent-statistical-analyst`, `subagent-literature-patent-analyst`, `subagent-deep-research`

### Business

- **`business-strategy`**: `subagent-business-panel-experts`
- **`business-financial-modeling`**: `subagent-financial-analyst`, `subagent-business-panel-experts`
- **`business-market-intelligence`**: `subagent-market-intelligence-analyst`, `subagent-business-panel-experts`
- **`business-operations-legal`**: `subagent-legal-contract-analyst`, `subagent-operations-strategist`, `subagent-business-panel-experts`

### Organization

- **`digital-agency`**: `orchestrator-digital-agency` (Chris) with `subagent-marketing-growth-strategist`, `subagent-marketing-campaign-specialist`, `subagent-marketing-content-strategist`, `subagent-marketing-creative-designer`, `subagent-marketing-conversion-specialist`, `subagent-seo-specialist`, `subagent-frontend-architect`, `subagent-qa-automation-lead`, `subagent-compliance-grc-specialist`, `subagent-motion-designer`, `subagent-sound-designer`. See [Organization Bundles](organization-bundles.md).
- **`agency-3d-production`**: `subagent-3d-designer`, with no lead of its own.

## Skills

The 243 skills are open-standard [Agent Skills](https://agentskills.io) (`SKILL.md` folders). 169 are **domain skills** (best practices, runbooks, platform guides and the contributor authoring skills) and 74 are **workflow playbooks** (`workflow-*`) that guide a task with several steps, such as `/workflow-implement`.

Skills from other authors keep their own licence in their folder. See [Credits](../CREDITS.md) and [Skill intake](skill-intake.md).

The official Remotion Skills are not part of this package. Get them from Remotion or a compatible plugin, and check their terms. The guide is in the `remotion-production` Skill (`references/official-agent-skills.md`).

## Cloud and AI platforms

| Platform | Skill | Covers |
| :--- | :--- | :--- |
| Modal | `modal-serverless-python` | Serverless Python, GPU functions, cold starts, volumes |
| Replicate | `replicate-model-inference` | Hosted models, polling and webhooks, hardware |
| RunPod | `runpod-gpu-orchestration` | GPU orchestration, vLLM workers, network storage |
| Local models | `local-llm-inference` | Ollama and vLLM serving, quantization |
| RAG and vector search | `rag-vector-pipeline`, `vector-database-design` | LangChain, LlamaIndex, hybrid search, vector databases |
| Hugging Face | `hf-model-evaluation`, `hf-model-training`, `hf-managed-jobs` | Benchmarks, fine-tuning, managed jobs |
| Vercel | `vercel-deploy-best-practices` | Middleware, Server Actions, revalidation, previews |
| Lovable, v0, Bolt | `ai-prototype-refactoring` | Turning one-file prototypes into modular React |
| Supabase | `supabase-backend-architecture`, `postgres-best-practices` | Schemas, Row Level Security, Edge Functions, Auth, Realtime |
| Turso | `turso-distributed-sqlite` | LibSQL, embedded replicas, database branching |
| Microsoft Azure | `azure-infrastructure-bicep` | Bicep, Container Apps, AKS, private endpoints |
| Cloudflare, Sentry, ClickHouse, Expo | `edge-security-audit`, `sentry-incident-triage`, `clickhouse-architecture-advisor`, `expo-cicd-workflows` | Edge audits, incidents, table design, CI pipelines |
| Terraform | `terraform-test-patterns`, `terraform-style-guide` | `terraform test`, style rules |
| Security tools | `semgrep-scanning`, `codeql-scanning`, `sarif-triage`, `supply-chain-risk-audit`, `threat-modeling`, `security-best-practices` | Scans after your approval, triage, dependency risk, threat models |

The Semgrep and CodeQL helper scripts use only the Python standard library. They need `python`, `git`, and `semgrep` or `codeql` on your `PATH`, also on Windows.
