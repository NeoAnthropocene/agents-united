# Agents United: new Skill candidates (first gap scan)

- Date: 2026-11-27
- Source: fresh clone of `dev` at `652cdead` (PR #301). Re-fetched before writing; no newer commits.
- Scope: research only. Nothing in the repo was edited, committed or installed.
- Team notes behind this report (same folder): `team-a-workflow-gaps.md`, `team-b-host-features.md`, `team-c-public-skills.md`, `skills-inventory.md`.

**How evidence is tagged**
- **[V]** I or a team read it in the repo or at the source URL.
- **[J]** Judgment: domain knowledge, not checked against an outside source.
- **[C]** Claimed by a source (a README or frontmatter), not confirmed.

## 1. Inventory in brief

- **Skills.** 219 portable Skills in `registry/skills/`, of which 71 are Workflow Skills (`workflow-*`). There are also 8 native Claude Skills in `registry/hosts/claude/skills/`.
- **Provenance** (`host-library/_upstream/skills.json`). 177 are in-house and 32 are third-party-pinned. 10 are `not-found`: banner-design, brand-identity, expo-cicd-workflows, generative-ui, hf-managed-jobs, hf-model-training, modern-web-guidance, sentry-incident-triage, stitch-design-taste and ux-writing.
- **Bundles.** 37 in total: 33 domain Bundles, 3 organization Bundles and `full`.
- **Thinnest Bundles.** These have no domain-specific Skill at all: business-financial-modeling (10), business-market-intelligence (12), business-operations-legal (12), deep-research-analytics (12), secops-compliance-grc (19) and system-architecture-finops (16). Their counts are made up of meta Skills (grill-me, handoff, technical-documentation and similar). [V]
- **Hosts.** Claude Code is the native lane. Antigravity and Cline are verified. Codex, Cursor and OpenCode are projection-only and unverified.

## 2. Three structural findings

These shape the candidates in section 3.

1. **Agent duties with no backing Skill.** No Skill name is dangling: every `skills:` entry and every Bundle list resolves. [V] The gap shows instead in agent bodies, which promise competencies that no Skill implements.
   - Examples: OKRs, DSAR/DPIA, SOC 2 evidence, SLOs, RTO/RPO drills, TAM sizing, licence audits, FinOps and IAM.
   - Grep of all SKILL.md bodies finds 0 hits for OKR, DSAR, DPIA, IAM/least privilege, CSPM, battlecard and FinOps/rightsizing. [V]
   - Plan 010 created the finance, FinOps and SRE agents and promised "SaaS financial modeling, unit economics, TAM/SAM/SOM". No Skill followed. [V]
2. **The portable lane strips most Claude Skill features.**
   - `src/core/claude-projector.ts` (about L783-830) keeps only `name`, `description`, `license` and five `metadata` keys. It maps `disable-slash-command` to `user-invocable: false`. [V]
   - So 0 of the 219 Skills use `allowed-tools`, `argument-hint`/`$ARGUMENTS`, `` !`cmd` `` context injection, `paths`, skill `hooks`, `model`/`effort` or `disable-model-invocation`. [V]
   - Only the 8 native factory Skills can carry these fields. Many host-feature candidates therefore need a **native Claude overlay** for an existing portable Skill. `skill-layout.ts` `KNOWN_KEYS` already accepts every Claude key. [V, per Team B]
3. **Runtime host tools no Skill uses.** Monitor, PushNotification, Workflow-tool scripts, SendMessage, plan mode, `/skill-doctor`, `claude plugin eval` and Codex `agents/openai.yaml` are used by 0 Skills. `/loop`/ScheduleWakeup by 2, worktrees by 1 and AskUserQuestion by 1. [V, from grep]
   - The source is the local host-library snapshot. Its changelog entries carry no dates. Treat "recent" as about Claude 2.1.286 to 2.1.319.

Corrections to team notes after my spot checks:
- **Translation ledger.** Team B thought the ledger entry `workflows/claude: unsupported` was stale. It is deliberate: the rationale says Claude JS workflows are not a projection target under ADR 0016. The 3 native JS workflows sit outside that path. Not a bug, but it does bear on candidate H6.
- **`not-found` pins.** Team C read "`not-found`" as "upstream moved". The field only means the provenance recovery found no source. Whether eas-workflows is the true successor of expo-cicd-workflows is plausible but not proven.
- **marketingskills provenance.** I could not find the test file Team C cited as evidence that in-house marketing Skills derive from coreyhaines31/marketingskills. Treat that link as unverified.

## 3. Candidates

There are three families:
- **W:** workflow gaps, mostly new in-house Skills.
- **H:** host-feature Skills or upgrades.
- **P:** public Skills to pin or adapt.

Duplicates found by more than one team are merged and marked "(A+C)" and similar.

### Master table

| ID | Skill | Target Bundle(s) | Type | Effort | Priority |
|---|---|---|---|---|---|
| W1 | `saas-financial-model` | business-financial-modeling | new | M | High |
| W2 | `pricing-and-packaging-analysis` (A+C) | business-financial-modeling, product-led-growth | new or adapt | M | High |
| W3 | `market-sizing-tam-sam-som` | business-market-intelligence | new | S-M | High |
| W4 | `competitor-teardown-and-battlecard` (A+C) | business-market-intelligence, growth-marketing | new or adapt | M | High |
| W5 | `contract-clause-review` | business-operations-legal | new | M | High |
| W6 | `oss-license-compliance-audit` | business-operations-legal, secops-compliance-grc | new | S-M | High |
| W7 | `compliance-control-evidence-mapping` (A+C) | secops-compliance-grc | new | M-L | High |
| W8 | `slo-error-budget-setup` (A+C) | sysops-sre | new + pin | S-M | High |
| W9 | `backup-restore-and-dr-drill` | sysops-sre, system-architecture-data | new | M | High |
| W10 | `cloud-cost-review` (A+C) | system-architecture-finops | new | M | High |
| W11 | `iam-least-privilege-review` | secops-cloud-security | new | M | High |
| W12 | `llm-safety-and-redteam-checks` | ai-ml-engineering | new | M | Med-High |
| W13 | `statistical-analysis-workflow` (A+C) | deep-research-analytics | new or adapt | M | Med-High |
| W14 | `privacy-dsar-and-dpia` | secops-compliance-grc, lifecycle-email-marketing | new | M | Med |
| W15 | `source-triage-and-claim-verification` | deep-research | new | S-M | Med |
| W16 | `zero-downtime-migration-runbook` | system-architecture-data | new | S-M | Med |
| W17 | `mobile-release-health-and-rollout` | mobile-development | new | S-M | Med |
| H1 | `release-preflight` (overlay) | devops-engineering, mobile-development | upgrade | S | High |
| H2 | `pr-context-review` (overlay) | software-engineering, secops-application-security | upgrade | S-M | High |
| H3 | path-scoped overlays (`paths:`) | devops, frontend, mobile, backend | upgrade | S | High |
| H4 | `recurring-health-sweep` | seo, appsec, devops, qa | new | M | High |
| H5 | `ci-and-deploy-watch` (Monitor) | devops-engineering, sysops-sre, ai-ml | upgrade/new | M | High |
| H6 | `skill-host-eval` | agent-factory | new | M | High |
| H7 | `agents-md-curator` | universal-skills, software-engineering | new | M | Med-High |
| P1 | `fp-check` | secops-application-security | pin | S-M | High |
| P2 | `agentic-actions-auditor` | secops-application-security, devops | pin | S | High |
| P3 | `stripe-best-practices` | backend-distributed-systems, product-led-growth | pin | S | High |
| P4 | `writing-for-agents` | agent-factory | pin or fold | S | High |
| P5 | `cvss-scoring` + `vulnerability-triage-brocards` | security-operations, secops-compliance-grc | pin | S | Med |
| P6 | `mcp-builder` | agent-factory, ai-ml-engineering | pin | S | Med |
| P7 | `deploy-on-aws` | devops-engineering, system-architecture-cloud | pin | M | Med |
| P8 | `workers-best-practices` + `web-perf` | backend-distributed-systems, frontend | pin | S | Med |
| P9 | hashicorp `refactor-module`, `terraform-stacks` | devops-engineering | pin | S | Med |
| P10 | `hf-mem` + `trl-training` (+ re-pin hf-managed-jobs) | ai-ml-engineering | pin | S | Med |
| P11 | Expo `eas-workflows` re-pin + `expo-design-system` | mobile-development, design-systems-ops | pin | S | Med |
| P12 | Vercel `web-design-guidelines`, `composition-patterns`, `react-view-transitions` | frontend-engineering | pin | S | Med (licence gated) |
| P13 | mattpocock `triage`, `improve-codebase-architecture` | software-engineering, system-architecture | pin | S-M | Med-Low |

### W: workflow gaps

Every W item cites agent duty lines in `registry/agents/` [V]. "Recurring weekly or monthly" is [J] unless a source is linked. Legal and compliance items must say they are not legal advice.

**W1. `saas-financial-model`.** Builds a three-scenario SaaS pro-forma: MRR/ARR bridge, NRR, gross margin, CAC/LTV/payback, burn and cash-zero date, with sanity checks.
- **Bundles.** business-financial-modeling is the primary target, since this is the Bundle's whole stated scope. Also business-strategy.
- **Evidence.**
  - [V] `subagent-financial-analyst.md` L50-62. The agent's only Skills are technical-documentation and domain-modeling. Plan 010 L69 promised this Skill.
  - Outside reference: anthropics/knowledge-work-plugins `finance/skills/variance-analysis` (Apache-2.0 [V]), https://github.com/anthropics/knowledge-work-plugins/tree/main/finance/skills/variance-analysis. Use it as the companion for actuals versus budget.
- **Overlap.** workflow-business-panel (an opinion panel, not a model). ad-attribution-modeling covers ad-side CAC only.
- **Provenance.** In-house. Optionally pin variance-analysis next to it.
- **Effort, priority.** M. High.

**W2. `pricing-and-packaging-analysis`.** Covers value metric, tier design, price-change sensitivity, grandfathering and a decision memo.
- **Bundles.** business-financial-modeling. product-led-growth, whose description promises "paywall upgrades" but which has no pricing Skill. [V]
- **Evidence.** [V] financial-analyst L52. Outside: coreyhaines31/marketingskills `skills/pricing`, MIT [V], about 63k stars [V via Firecrawl], https://github.com/coreyhaines31/marketingskills/tree/main/skills/pricing
- **Overlap.** conversion-funnel-optimization and growth-experiment-design cover testing, not pricing design.
- **Provenance.** Adapt from marketingskills (MIT), or write in-house. First run the provenance check in open question 6.
- **Effort, priority.** M. High.

**W3. `market-sizing-tam-sam-som`.** Top-down and bottom-up sizing with a source log and a reconciliation of the two.
- **Bundles.** business-market-intelligence (no domain Skill today [V]), business-strategy.
- **Evidence.** [V] `subagent-market-intelligence-analyst.md` L52, L62-63 and L76.
- **Overlap.** workflow-recommend and workflow-business-panel do synthesis only.
- **Provenance.** In-house.
- **Effort, priority.** S-M. High.

**W4. `competitor-teardown-and-battlecard`.** A recurring competitor refresh: parity matrix, pricing grid, change log since the last run, and a battlecard with objection handling.
- **Bundles.** business-market-intelligence, growth-marketing, digital-agency.
- **Evidence.**
  - [V] market-intelligence-analyst L53, L55 and L79-83. A grep for "battlecard" across Skills finds 0 hits.
  - The agent already lists Firecrawl MCP, so live data is feasible.
  - Outside: marketingskills `competitor-profiling` (MIT [V]).
- **Overlap.** workflow-ux-strategy-benchmark covers UX scope only.
- **Provenance.** In-house, or adapt competitor-profiling.
- **Effort, priority.** M. High.

**W5. `contract-clause-review`.** Clause-by-clause review of an MSA, SLA, DPA or SOW, with risk tiers, SLA credit math and redlines.
- **Bundles.** business-operations-legal.
- **Evidence.**
  - [V] `subagent-legal-contract-analyst.md` L53-66 and L70-88. The agent's Skills are only technical-documentation and git-guardrails.
  - anthropics/knowledge-work-plugins has a `legal` plugin, but its contract-review path did not resolve. [C] Check it before writing from scratch.
- **Overlap.** None.
- **Provenance.** In-house.
- **Effort, priority.** M. High.

**W6. `oss-license-compliance-audit`.** Inventories dependency licences, checks compatibility with how the project is distributed, flags copyleft and missing NOTICE files, and lists fixes.
- **Bundles.** business-operations-legal, secops-compliance-grc. Also useful to agent-factory, whose own pin work handles CC-BY-SA, MPL and no-licence sources (section 3P).
- **Evidence.** [V] legal-contract-analyst L55, L63 and L72-78.
- **Overlap.** supply-chain-risk-audit (security of dependencies, not licences), dependency-management.
- **Provenance.** In-house.
- **Effort, priority.** S-M. High.

**W7. `compliance-control-evidence-mapping`.** Maps SOC 2 TSC and ISO 27001 Annex A controls to automated evidence checks (branch protection, MFA, encryption), tracks gaps and produces a readiness roadmap.
- **Bundles.** secops-compliance-grc. Its description promises "automated evidence collection", but none of its 19 Skills is about frameworks. [V]
- **Evidence.**
  - [V] `subagent-compliance-grc-specialist.md` L61-73.
  - Outside: knowledge-work-plugins `finance/skills/audit-support` covers SOX 404 control testing and sampling (Apache-2.0 [V]). Use it as method inspiration.
- **Overlap.** security-audit (code vulnerabilities), technical-documentation.
- **Provenance.** In-house, optionally inspired by audit-support.
- **Effort, priority.** M-L. High.

**W8. `slo-error-budget-setup`, plus pin grafana `promql`.** Choose SLIs and SLOs, compute error budgets, write multi-window burn-rate alerts and a freeze policy.
- **Bundles.** sysops-sre, devops-engineering.
- **Evidence.**
  - [V] sre-lead L52. telemetry-monitoring is about 40 lines of Prometheus/Grafana configuration with no burn-rate method.
  - Outside: grafana/skills `skills/grafana-core/promql`, Apache-2.0 [V], pushed 2026-11-27 [V], https://github.com/grafana/skills/tree/main/skills/grafana-core/promql
  - `loki-label-analyzer` and `performance-rca` (needs `gcx`) are follow-ups.
- **Overlap.** telemetry-monitoring, sentry-incident-triage.
- **Provenance.** SLO method in-house, PromQL pinned.
- **Effort, priority.** S-M. High.

**W9. `backup-restore-and-dr-drill`.** Plan and run a restore drill, measure the real RTO and RPO, verify PITR and failover, and write a drill report.
- **Bundles.** sysops-sre, system-architecture-data, system-architecture-cloud.
- **Evidence.** [V] sre-lead L56 and L78 ("untested disaster recovery backups" anti-pattern). database-administrator L8-10.
- **Overlap.** chaos-engineering does fault injection, not restore verification.
- **Provenance.** In-house.
- **Effort, priority.** M. High.

**W10. `cloud-cost-review`.** A monthly FinOps loop: tag audit, anomaly triage, rightsizing, commitment coverage, spot and egress fixes, and a ranked savings backlog.
- **Bundles.** system-architecture-finops.
- **Evidence.**
  - [V] `subagent-finops-cost-engineer.md` L54-68. Its three Skills are unrelated. A grep for FinOps finds 0 hits.
  - Outside: awslabs `deploy-on-aws` carries cost estimation (P7) and could feed this.
- **Overlap.** runpod-gpu-orchestration (one vendor), telemetry-monitoring.
- **Provenance.** In-house.
- **Effort, priority.** M. High.

**W11. `iam-least-privilege-review`.** Review IAM roles and trust policies on AWS, GCP and Azure, diff over-broad grants, propose least-privilege replacements and check break-glass access.
- **Bundles.** secops-cloud-security.
- **Evidence.** [V] cloud-security-architect L6-7 and L55. Grep for IAM finds 0 hits.
- **Overlap.** edge-security-audit (Workers only), terraform-style-guide.
- **Provenance.** In-house.
- **Effort, priority.** M. High.

**W12. `llm-safety-and-redteam-checks`.** A prompt-injection, jailbreak, PII-leak and tool-abuse eval gate before an LLM or RAG feature ships.
- **Bundles.** ai-ml-engineering. Its description promises "scoped AI safety guardrails", but no Skill delivers them. [V]
- **Evidence.** [V] bundles.json ai-ml-engineering entry.
- **Overlap.** workflow-ml-eval and hf-model-evaluation cover model quality. P2 covers CI agents only.
- **Provenance.** In-house.
- **Effort, priority.** M. Med-High.

**W13. `statistical-analysis-workflow`.** Assumption checks, test selection, effect sizes and confidence intervals, multiple-testing correction and a reporting template.
- **Bundles.** deep-research-analytics, growth-marketing.
- **Evidence.**
  - [V] statistical-analyst L53-66. ab-test-setup covers sample sizing only.
  - Outside: knowledge-work-plugins `data/statistical-analysis` (Apache-2.0 [V]).
- **Overlap.** ab-test-setup, growth-experiment-design.
- **Provenance.** Adapt or pin.
- **Effort, priority.** M. Med-High.

**W14. `privacy-dsar-and-dpia`.** A DSAR and erasure runbook, RoPA, a DPIA template, consent-log design, and cookie and CAN-SPAM checks.
- **Bundles.** secops-compliance-grc, digital-agency, lifecycle-email-marketing.
- **Evidence.** [V] grc-specialist L57-60, L71 and L74. Grep for DSAR finds 0 hits.
- **Overlap.** email-marketing-automation (deliverability only).
- **Provenance.** In-house.
- **Effort, priority.** M. Med.

**W15. `source-triage-and-claim-verification`.** A claim ledger (claim, source, quote, confidence, contradicting source) and a re-verify pass before a brief ships.
- **Bundles.** deep-research, deep-research-analytics.
- **Evidence.** [V] workflow-research is 67 lines of phase scaffolding with no verification step. [J] for the practice itself.
- **Overlap.** workflow-research.
- **Provenance.** In-house.
- **Effort, priority.** S-M. Med.

**W16. `zero-downtime-migration-runbook`.** An expand/contract plan: lock analysis, concurrent indexes, batched backfill, dual-write window, rollback and verification queries.
- **Bundles.** system-architecture-data, backend-distributed-systems.
- **Evidence.** [V] database-administrator L69-72. Neon's `neon-postgres` (Apache-2.0 [V]) covers branching for rehearsal.
- **Overlap.** database-design, postgres-best-practices.
- **Provenance.** In-house.
- **Effort, priority.** S-M. Med.

**W17. `mobile-release-health-and-rollout`.** Staged rollout tracks, crash-free-rate gates, crash and ANR triage by build, and a hotfix-versus-rollback decision.
- **Bundles.** mobile-development.
- **Evidence.** [J] for frequency. [V] that workflow-app-store-release stops at submission.
- **Overlap.** workflow-app-store-release, sentry-incident-triage.
- **Provenance.** In-house.
- **Effort, priority.** S-M. Med.

Lower-priority W ideas are in the Team A notes: `okr-and-operating-cadence`, `vendor-evaluation-scorecard`, `security-questionnaire-response`, `capacity-and-patch-cycle`, `patent-prior-art-search`, `api-authz-fuzz-and-poc`, `release-notes-and-rollback-plan`, `test-triage-and-flaky-quarantine` and `ai-cogs-and-gross-margin-model`.

### H: host features

The evidence for every H item is the local snapshot `host-library/claude/guide/skill.md` and its pages. [V] That these features run live is [C] until probed on a host. H1-H3 need the native-overlay mechanism (finding 2), so they are blocked on open question 1.

**H1. `release-preflight`.** A user-only release gate built on existing Skills. Uses `disable-model-invocation: true`, `argument-hint: [env]`, injected `git status`/`git log`, and `allowed-tools` scoped to the release script.
- **Upgrades.** workflow-deploy-staging, workflow-app-store-release, finishing-a-development-branch, vercel-deploy-best-practices.
- **Why it matters.** The Claude guide recommends this field for side-effect Skills, and 0 Skills use it.
- **Related.** 113 Skills use `disable-slash-command`, which projects to the opposite polarity (model-only). See open question 8.
- **Overlap.** The managed guard hook blocks commands. This adds an intent gate on top.
- **Portability.** Claude-only. Other hosts keep the prose "ask the user first".
- **Effort, priority.** S. High.

**H2. `pr-context-review`.** A review Skill that takes a PR number. It pulls the diff with `` !`gh pr diff $ARGUMENTS` `` and runs in a read-only fork (`context: fork`, `agent: Explore`, `allowed-tools: Bash(gh pr *)`).
- **Upgrades.** requesting-code-review, security-diff-review.
- **Overlap.** `workflow-review.js` and the host's built-in `/code-review`. Position it as "our review dimensions", not a replacement.
- **Effort, priority.** S-M. High.

**H3. Path-scoped overlays.** Add `paths:` globs so stack-specific Skills are listed only when matching files exist. This cuts always-on listing cost under the guide's 1,536-character listing cap.
- **Targets.** terraform-*, azure-infrastructure-bicep, react-best-practices, expo-cicd-workflows, maestro-mobile-testing, graphql-schema-design, postgres-best-practices.
- **Effort, priority.** S. High.

**H4. `recurring-health-sweep`.** Turns a one-shot audit (seo-audit, supply-chain-risk-audit, accessibility-audit, dependency-management) into a scheduled one, using the right command on each host.
- **Host mapping.**
  - Claude: `/loop` for session scope, `/schedule` for cloud scope.
  - Codex: automations. [C]
  - Cline: `schedule` cron.
  - Antigravity: sidecar `schedule`.
- **Evidence.** [V] in all four host snapshots.
- **Overlap.** Single-line mentions in supply-chain-risk-audit and content-calendar-strategy only.
- **Effort, priority.** M. High. This is the strongest cross-host H item.

**H5. `ci-and-deploy-watch`.** Uses the Monitor tool to stream a build, deploy or log line by line instead of sleep-polling. Stops with TaskStop and alerts with PushNotification. Can absorb Team B's `gpu-job-babysitter` for long training jobs.
- **Evidence.** [V] tools.md. Changelog 2.1.310 and 2.1.319.
- **Upgrades.** workflow-deploy-staging, sentry-incident-triage, telemetry-monitoring, hf-managed-jobs, runpod-gpu-orchestration.
- **Portability.** Claude-only. Other hosts fall back to bounded polling.
- **Effort, priority.** M. High.

**H6. `skill-host-eval`.** For agent-factory. Runs the host's own checks on a Skill: `claude plugin validate`/`eval`, `/skill-doctor` and `/doctor prompt-audit`.
- **Why it matters.** 60 Skills ship `evals/` that no host tool runs today. [V]
- **Caveat.** Exact flags are [C]: read `--help` at run time.
- **Overlap.** evaluate-artifact (independent judgment), repo-doctor.
- **Effort, priority.** M. High.

**H7. `agents-md-curator`.** Audits and generates a user repo's always-on instruction layer: AGENTS.md, CLAUDE.md with an `@AGENTS.md` import, and path-scoped `.claude/rules`. Includes per-host size budgets (Antigravity allows 24 KB per rule).
- **Portability.** Fully cross-host.
- **Overlap.** author-rule (registry rules only), host `/init`, repo-doctor (this repo only). Pairs with P4.
- **Effort, priority.** M. Med-High.

Lower-priority H ideas are in the Team B notes: skill-scoped guard hooks on git-guardrails, a fan-out Workflow-tool audit (needs a decision on ADR 0016, see question 2), an adversarial debug panel using Agent Teams and `/teamwork`, structured-interview use of AskUserQuestion in the grill Skills, and Codex `openai.yaml` metadata (parked while Codex is unverified).

### P: public Skills to pin or adapt

How the data was gathered:
- Stars and push dates come from the Firecrawl GitHub provider, observed 2026-11-27. `gh` was blocked for Team C.
- Licences were read from the LICENSE file unless marked [C].
- No commit SHAs were captured, so record HEAD at adoption.

| ID | Source (link) | Licence | Activity | Overlap | Verdict |
|---|---|---|---|---|---|
| P1 | [trailofbits/skills fp-check](https://github.com/trailofbits/skills/tree/main/plugins/fp-check/skills/fp-check): true/false-positive verdict for a suspected bug | CC-BY-SA-4.0 [V] ⚠ | 8.5k★, pushed 2026-11-25 | sarif-triage, semgrep-scanning (parse output; fp-check validates each claim) | Pin. Same repo and route as existing ToB pins |
| P2 | [trailofbits/skills agentic-actions-auditor](https://github.com/trailofbits/skills/tree/main/plugins/agentic-actions-auditor/skills/agentic-actions-auditor): audits GitHub Actions that run AI agents (Claude Code Action, Codex, Gemini CLI) | CC-BY-SA-4.0 [V] ⚠ | same | supply-chain-risk-audit, ci-cd-pipeline-automation (neither covers prompt injection into CI agents) | Pin. A clear fit for an agent-centric product |
| P3 | [stripe/ai stripe-best-practices](https://github.com/stripe/ai/tree/main/skills/stripe-best-practices) | MIT [V] | 2.1k★, 2026-11-25 | none; no payments Skill exists | Pin |
| P4 | [mattpocock/skills writing-for-agents](https://github.com/mattpocock/skills) (`skills/…/writing-for-agents`) | MIT [V] | 334k★, 2026-11-25 | author-skill, author-rule | Pin, or fold rules into author-skill. The repo is already a trusted source (8 pins) |
| P5 | trailofbits `cvss-scoring` and `vulnerability-triage-brocards` | CC-BY-SA-4.0 [V] ⚠ | same | sarif-triage; no CVSS scoring exists | Pin both |
| P6 | [anthropics/skills mcp-builder](https://github.com/anthropics/skills/tree/main/skills/mcp-builder) | Apache-2.0, per-skill LICENSE.txt [V] | skill updated 2026-10-28 | mcp-setup (configures, does not build) | Pin |
| P7 | [awslabs/agent-plugins deploy-on-aws](https://github.com/awslabs/agent-plugins/tree/main/plugins/deploy-on-aws/skills/deploy) | Apache-2.0 [V] | 950★, 2026-11-26 | azure-infrastructure-bicep, docker-deployment; no AWS Skill exists | Pin; check its `aws-mcp` dependency |
| P8 | [cloudflare/skills workers-best-practices, web-perf](https://github.com/cloudflare/skills/tree/main/skills/workers-best-practices) | Apache-2.0 [V] | 3.5k★, 2026-11-25 | edge-security-audit, debug-optimize-lcp | Pin. Same vendor as an existing pin |
| P9 | [hashicorp/agent-skills refactor-module, terraform-stacks](https://github.com/hashicorp/agent-skills/tree/main/plugins/terraform/skills/refactor-module) | MPL-2.0 [V] ⚠ | 942★, 2026-11-04 | terraform-style-guide, terraform-test-patterns (only 2 of 20 upstream Skills adopted) | Pin. Same precedent as existing pins |
| P10 | [huggingface/skills hf-mem, trl-training](https://github.com/huggingface/skills/tree/main/skills/hf-mem) | Apache-2.0 repo [V]; hf-mem frontmatter says MIT ⚠ | 11.4k★, 2026-11-26 | hf-model-training (`not-found` provenance) | Pin; reconcile hf-managed-jobs and hf-model-training provenance at the same time |
| P11 | [expo/skills eas-workflows](https://github.com/expo/skills/tree/main/plugins/expo/skills/eas-workflows), `expo-design-system` | MIT [V] | 4.2k★, 2026-11-27 | expo-cicd-workflows (`not-found` provenance), design-system-tokens | Re-pin and pin |
| P12 | [vercel-labs/agent-skills](https://github.com/vercel-labs/agent-skills/tree/main/skills/web-design-guidelines): web-design-guidelines, composition-patterns, react-view-transitions | **No LICENSE file**; frontmatter claims MIT [C] ⚠ | 35k★, 2026-11-20 | accessibility-audit, react-best-practices, micro-interaction-design | Pin only with an owner licence acceptance, as recorded for react-best-practices on 2026-09-30 |
| P13 | mattpocock `triage`, `improve-codebase-architecture` + `codebase-design` | MIT [V] | as P4 | to-tickets, architecture-design, code-refactoring | Pin when needed |

Seen but not recommended now:
- anthropics `doc-coauthoring`: no licence file, so excluded.
- `webapp-testing`: overlaps playwright-best-practices.
- openai/skills: the repo has no top-level licence and per-skill licences were not verified.
- Datadog, Neon, Prisma, PostHog and Firebase vendor Skills: valid licences, but product-specific. Adopt on demand.

## 4. Top five

Picked for user value, gap size, low overlap and how easy the provenance is:

1. **P1 + P2: `fp-check` and `agentic-actions-auditor`** (secops-application-security, devops-engineering). Both are effort S and come from a repo the registry already pins under the same licence route. agentic-actions-auditor covers a risk no Skill touches, and it is the risk most specific to a product that installs agents into CI.
2. **W1: `saas-financial-model`**, with W2 pricing as its sibling. business-financial-modeling is a published Bundle with zero domain Skills. Plan 010 promised this Skill and it never shipped.
3. **W8: `slo-error-budget-setup`, plus the grafana `promql` pin** (sysops-sre). The Bundle sells "99.999% uptime" but has only a 40-line telemetry Skill. One in-house method plus one Apache-2.0 pin closes most of the gap.
4. **W7: `compliance-control-evidence-mapping`** (secops-compliance-grc). The Bundle's description promises automated evidence collection and none of its 19 Skills does it. It is the largest effort (M-L) in the five, but also the largest promise-versus-delivery gap.
5. **H4: `recurring-health-sweep`**. This is the one host-feature Skill that works on all four hosts without the overlay decision. It turns several existing one-shot audits into scheduled ones.

Runners-up:
- **H1 `release-preflight` and H2 `pr-context-review`** would rank first if you approve native overlays (question 1). They are cheap, verified in the docs, and make deploy Skills safer.
- **W10 `cloud-cost-review`** and **W11 `iam-least-privilege-review`** each fill a Bundle that has no domain Skill.

## 5. Open questions only you can settle

1. **Native Claude overlays.** May a portable Skill gain Claude-only frontmatter (`allowed-tools`, `paths`, `disable-model-invocation`, `context: fork`) through a native overlay? Most H candidates depend on this, and it touches the "one library, every assistant" principle.
2. **ADR 0016 and Claude JS workflows.** The ledger marks them `unsupported` on purpose. Should a Skill be allowed to tell the model when to launch a Workflow-tool script (H-family fan-out audit), or does that stay out of scope?
3. **Licence appetite.** CC-BY-SA-4.0 (all Trail of Bits Skills) and MPL-2.0 (HashiCorp) are already accepted precedents. Do you also accept a second "no licence file, claimed MIT" case for the three Vercel Skills (P12)?
4. **Pin versus rewrite.** For new outside sources, should we pin copies with provenance (as with Trail of Bits and HashiCorp), or follow the Plan 035 "ideas only, own words" route (as with superpowers and gstack)? This decides effort for W2, W4, W13 and P4.
5. **Vendor-specific Skills in domain Bundles.** Should Stripe, AWS, Cloudflare and Grafana Skills join domain Bundles, or ship as add-ons (like the Remotion add-on in Plan 041)?
6. **Marketing provenance.** Do you know whether ab-test-setup, churn-prevention-playbook, programmatic-seo or seo-audit drew on coreyhaines31/marketingskills? If so, credit is owed before pinning more from it.
7. **Thin business Bundles.** Should the four business and research Bundles with no domain Skills get Skills (W1-W6, W13), or be merged into fewer Bundles?
8. **`disable-slash-command` polarity.** Is it intended that 113 Skills project to "model-only, hidden from /"? The Claude guide uses `disable-model-invocation` for side-effect Skills, and the repo never emits it.
9. **Legal and compliance Skills.** Are you comfortable shipping W5, W6, W7 and W14 with a "not legal advice" boundary, or should they stay out of the catalogue?
10. **Codex.** Invest in Codex-specific metadata now, or keep it parked until a live probe verifies the projection?

---

## 6. Your decisions of 2026-11-29 and what they change

Checked against fresh `dev` at `55bbb700` (PR #304). The new commits (author-workflow, host-agent-router tiers) change nothing above.

### 6.1 Decision 1: core first, then a native overlay per host

You said portable Skills may use Claude-only settings, and that each setting must also be written in the core Skill so every host translation can use it.

Proposal: add a few **host-neutral core keys** to the canonical `SKILL.md`. Each host projector translates them, and where a host has nothing equivalent the Skill body carries a one-line prose fallback. There is precedent: `disable-slash-command` is already a repo-own core key (ADR 0011) that the Claude projector translates. The key names below are drafts.

| Core key (draft) | Meaning | Claude | Codex | Cline | Antigravity |
|---|---|---|---|---|---|
| `invocation: user-only` | Only the user may start it (deploys, releases) | `disable-model-invocation: true` [V guide] | `agents/openai.yaml` → `allow_implicit_invocation: false` [V docs, projection unverified] | No skill key; prose "ask first" | No skill key; prose "ask first". Note that `disable-slash-command` is the opposite control |
| `invocation: model-only` | Hidden from `/`, model may load it | `user-invocable: false` (what `disable-slash-command` maps to today) | (none found) | (none) | `disable-slash-command: true` |
| `activation.paths: [globs]` | Load only when matching files are in play | `paths:` [V guide] | (none found) | A companion rule with `paths:` that points to the Skill [V cline-rules.md L178-237] | A companion rule with `globs:` and the `glob` trigger [V antigravity rule page L55-90] |
| `tools.allow: [...]` | Tools the Skill may use without a prompt | `allowed-tools` [V guide] | `dependencies` (MCP and tools) in `openai.yaml` [V docs] | (none; prose) | Host tool policy (unverified) |
| `arguments: [names]` + `argumentHint` | The Skill takes input such as a PR number or environment | `argument-hint`, `$ARGUMENTS` [V guide] | (none found) | (none; prose) | (none; prose) |
| `run: isolated` | Run in a separate subagent and return a summary | `context: fork` + `agent:` [V guide] | (unverified) | (none) | (unverified) |
| `liveContext: [commands]` | Shell output injected before the model reads the body | `` !`cmd` `` [V guide] | (none) | (none; prose "run X first") | (none; prose) |

What this changes:
- **H1 `release-preflight`, H2 `pr-context-review` and H3 path scoping** are unblocked. They become the first three users of the core keys, which makes them a good pilot.
- **The work is no longer only Skills.** It needs an ADR for the core keys, schema additions to `skill-layout.ts` and the canonical frontmatter validator, and a translation entry for each host in the projectors and the translation ledger. Estimated effort is M for the mechanism, then S per Skill.
- **The `disable-slash-command` question** (section 5, Q8) folds into this: `invocation` replaces both polarities with one key.

### 6.2 Decision 2: licence risk is the user's, our duty is the citation

How this works in the catalog:
- Every entry and every source records its licence. The user sees it before anything is fetched, and the fetch always brings the source's LICENSE file along (step 2 of the catalog's usage rules).
- **CC-BY-SA-4.0 (Trail of Bits) and MPL-2.0 (HashiCorp)** need no extra gate. Attribution travels with the fetched files.
- **Vercel's three Skills** have no LICENSE file in the repo; only frontmatter or the README claims MIT. The entry should say exactly that (`licence: "MIT (claimed in frontmatter; no LICENSE file in repo)"`) so the user decides with the facts.
- **mcp-builder** carries its own `LICENSE.txt` (Apache-2.0) inside the Skill folder, so it must be in its `fetch` list.

### 6.3 Decision 3: pin outside Skills through a catalog

Every P candidate becomes a catalog entry, fetched at run time at a pinned commit, instead of a copy in `registry/skills/`. This cuts P effort to about S per source (one `sources` row plus entries) and moves upkeep to `workflow-follow-pins`.

Today I checked every source's HEAD with `git ls-remote` and every Skill path at that commit on raw.githubusercontent.com (all HTTP 200). I listed each Skill folder's files from a blob-less clone; nothing was checked out or run. **[V]**

**Sources** (one `git-commit` row each in the tested-pins list):

| id | Repo | Pin (2026-11-29) | Licence |
|---|---|---|---|
| `trailofbits-skills` | `trailofbits/skills` | `149d7b21f4067765b82e67029730b42d228ef4b4` | CC-BY-SA-4.0 |
| `stripe-ai` | `stripe/ai` | `d4b19a989bf12bdbd4d42de1f9bfd3aec56fd9da` | MIT |
| `mattpocock-skills` | `mattpocock/skills` | `255351f0a1d3a3a1b6fcf87200c1110f5e8c5777` | MIT (8 Skills already pinned as copies) |
| `anthropics-skills` | `anthropics/skills` | `e4bb5d960d87126ff3b3a8af1a104b7db67560ba` | per Skill (mcp-builder: Apache-2.0) |
| `awslabs-agent-plugins` | `awslabs/agent-plugins` | `75bc18083908882369791b98b2ae9a855cc5e4b0` | Apache-2.0 |
| `cloudflare-skills` | `cloudflare/skills` | `ff191de7d903788eceaf516a514ae7d3b56b924a` | Apache-2.0 |
| `hashicorp-agent-skills` | `hashicorp/agent-skills` | `5e30fa5c867ba6777c37e4206babfd08049c396f` | MPL-2.0 |
| `huggingface-skills` | `huggingface/skills` | `aafb3adfb80951cc90836cc6fd17bb345aa49eef` | Apache-2.0 (hf-mem frontmatter says MIT) |
| `expo-skills` | `expo/skills` | `8f2b6c0c65533e695243aa401eaa1cb6f1fe86c2` | MIT |
| `vercel-agent-skills` | `vercel-labs/agent-skills` | `5a37a6329fbad3666c3207392a6a7c0110e92efb` | MIT claimed, no LICENSE file |
| `grafana-skills` | `grafana/skills` | `8fb72a527961f05e708f53d2a0500709e12d7970` | Apache-2.0 |
| `marketingskills` | `coreyhaines31/marketingskills` | `2bf95edb4ebd37198ab7fd18b99ba95c2145ec64` | MIT |
| `anthropic-knowledge-work` | `anthropics/knowledge-work-plugins` | `5e504ae11498f2b8daa30d86b7dab97b2ecd8092` | Apache-2.0 |

**Entries** (same schema as `creative-skill-catalog` section 3; `domain` in place of `modality`, and no media `option` field):

| id | path at pin | Use when | Bundles | fetch / readBeforeRun | Neighbours (existing Skills) |
|---|---|---|---|---|---|
| `trailofbits/fp-check` | `plugins/fp-check/skills/fp-check` | A scanner or reviewer flagged a possible security bug; decide true or false positive with evidence before reporting | secops-application-security, security-operations | `SKILL.md`, `references/`; skip `agents/`, `assets/` | sarif-triage, semgrep-scanning, security-diff-review |
| `trailofbits/agentic-actions-auditor` | `plugins/agentic-actions-auditor/skills/agentic-actions-auditor` | GitHub Actions workflows that run an AI agent (Claude Code Action, Codex, Gemini CLI); check for prompt injection through issues, PRs and env vars | secops-application-security, devops-engineering | `SKILL.md`, `references/` | supply-chain-risk-audit, ci-cd-pipeline-automation |
| `trailofbits/cvss-scoring` | `plugins/cvss-scoring/skills/cvss-scoring` | Score a confirmed vulnerability as a CVSS v4.0 vector with reasons | security-operations, secops-compliance-grc | `SKILL.md`, `references/`; **readBeforeRun `.calcifier/recipe.py`** | sarif-triage, security-audit |
| `trailofbits/vulnerability-triage-brocards` | `plugins/vulnerability-triage-brocards/skills/vulnerability-triage-brocards` | Accept, dismiss or ask for more on an incoming vulnerability report | security-operations | `SKILL.md`, `references/` | sarif-triage |
| `stripe/stripe-best-practices` | `skills/stripe-best-practices` | Any Stripe integration choice: Checkout or PaymentIntents, Billing, Connect, Tax | backend-distributed-systems, product-led-growth | `SKILL.md`, `references/` | backend-api-design (no payments Skill exists) |
| `mattpocock/writing-for-agents` | `skills/productivity/writing-for-agents` | Writing or reviewing a Skill, AGENTS.md or CLAUDE.md | agent-factory, universal-skills | `SKILL.md`, `SKILL-MECHANICS.md` | author-skill, author-rule |
| `mattpocock/triage` | `skills/engineering/triage` | Inbound issues and outside PRs need sorting and agent-ready briefs | software-engineering | `SKILL.md`, `AGENT-BRIEF.md`, `OUT-OF-SCOPE.md` | to-tickets |
| `mattpocock/improve-codebase-architecture` (+ `codebase-design`) | `skills/engineering/improve-codebase-architecture`, `skills/engineering/codebase-design` | Find "deep module" refactors, with an HTML report | system-architecture, software-engineering | both folders' `.md` files | architecture-design, code-refactoring, domain-modeling |
| `anthropics/mcp-builder` | `skills/mcp-builder` | Build an MCP server (Python FastMCP, TypeScript SDK v1/v2) | agent-factory, ai-ml-engineering | `SKILL.md`, `reference/`, **`LICENSE.txt`**; **readBeforeRun `scripts/connections.py`, `scripts/evaluation.py`** (uv, `requirements.txt` pinned) | mcp-setup |
| `awslabs/deploy-on-aws` | `plugins/deploy-on-aws/skills/deploy` | Pick an AWS architecture for a codebase, estimate cost, generate IaC | devops-engineering, system-architecture-cloud, system-architecture-finops | `SKILL.md`, `references/` | azure-infrastructure-bicep, docker-deployment |
| `cloudflare/workers-best-practices` | `skills/workers-best-practices` | Production Cloudflare Workers code and config | backend-distributed-systems, devops-engineering | `SKILL.md`, `references/` | edge-security-audit |
| `cloudflare/web-perf` | `skills/web-perf` | Core Web Vitals and render-blocking audit | frontend-engineering | `SKILL.md` | debug-optimize-lcp, performance-optimization |
| `hashicorp/refactor-module` | `plugins/terraform/skills/refactor-module` | Split monolithic Terraform into modules | devops-engineering | `SKILL.md` | terraform-style-guide |
| `hashicorp/terraform-stacks` | `plugins/terraform/skills/terraform-stacks` | Author Terraform Stacks | devops-engineering, system-architecture-cloud | `SKILL.md`, `references/` | terraform-test-patterns |
| `huggingface/hf-mem` | `skills/hf-mem` | Will this model fit on this GPU, and at what context or quantisation | ai-ml-engineering | `SKILL.md` | local-llm-inference, runpod-gpu-orchestration |
| `huggingface/trl-training` | `skills/trl-training` | SFT, DPO, GRPO or reward-model training with TRL | ai-ml-engineering | `SKILL.md` | hf-model-training |
| `expo/eas-workflows` | `plugins/expo/skills/eas-workflows` | EAS workflow YAML for Expo builds and deploys | mobile-development, devops-engineering | `SKILL.md`; **readBeforeRun `scripts/fetch.js`** (`scripts/package.json`) | expo-cicd-workflows (provenance `not-found`) |
| `expo/expo-design-system` | `plugins/expo/skills/expo-design-system` | Theme, tokens and style-drift audit in an Expo app | mobile-development, design-systems-ops | `SKILL.md`, `references/` | design-system-tokens |
| `vercel/web-design-guidelines` | `skills/web-design-guidelines` | Review UI code against the Web Interface Guidelines (fetches guideline text live) | frontend-engineering, product-design | `SKILL.md`, `references/` | accessibility-audit, workflow-frontend-audit |
| `vercel/composition-patterns` | `skills/composition-patterns` | React composition: compound components, no boolean-prop sprawl, React 19 | frontend-engineering | `SKILL.md`, `rules/` | react-best-practices, frontend-component-design |
| `vercel/react-view-transitions` | `skills/react-view-transitions` | View Transition API in React and Next.js | frontend-engineering, product-design | `SKILL.md`, `references/` | micro-interaction-design, state-driven-ui-animation |
| `grafana/promql` | `skills/grafana-core/promql` | Write or speed up PromQL; SLO burn-rate queries | sysops-sre | `SKILL.md`, `references/` | telemetry-monitoring |
| `grafana/loki-label-analyzer` | `skills/grafana-cloud/loki-label-analyzer` | Loki label cardinality and cost audit | sysops-sre, system-architecture-finops | `SKILL.md`, `references/` | telemetry-monitoring |
| `marketingskills/pricing` | `skills/pricing` | Pricing model, tiers, pricing-page teardown | business-financial-modeling, product-led-growth | `SKILL.md`, `references/`, `evals/` | (W2 builds on it) |
| `marketingskills/competitor-profiling` | `skills/competitor-profiling` | Dated competitor profiles | business-market-intelligence | `SKILL.md`, `references/` | (W4 builds on it) |
| `anthropic-kw/variance-analysis` | `finance/skills/variance-analysis` | Budget versus actual, with a narrative | business-financial-modeling | `SKILL.md` | (W1 companion) |
| `anthropic-kw/audit-support` | `finance/skills/audit-support` | SOX 404 control testing and sample selection | secops-compliance-grc | `SKILL.md` | (W7 companion) |
| `anthropic-kw/statistical-analysis` | `data/skills/statistical-analysis` | Choose and run a statistical test, report effect sizes | deep-research-analytics | `SKILL.md` | ab-test-setup (W13 may become this entry) |

Effect on the W list:
- **W2, W4 and W13 shrink.** A catalog entry covers the method, so the in-house Skill only adds what the entry lacks. W13 may need no in-house Skill at all.
- **W1, W3, W5-W12 and W14-W17 stay in-house.** No outside Skill fits them well.
- **The four marketing entries** need the provenance check from Q6 first.

### 6.4 Revised top five

1. **Catalog rows for `fp-check` and `agentic-actions-auditor`**, with `stripe-best-practices` and `promql` in the same batch. Each is a source row plus entries, effort S.
2. **Core skill-feature keys, piloted by `release-preflight`** (H1). This is the mechanism your decision 1 asks for. H2 and H3 follow at effort S each.
3. **`saas-financial-model`** (W1), with the `variance-analysis` and `pricing` entries beside it.
4. **`slo-error-budget-setup`** (W8), using the `promql` entry.
5. **`compliance-control-evidence-mapping`** (W7), with `audit-support` and `cvss-scoring` as companions.

`recurring-health-sweep` (H4) moves to runner-up. It still works on all four hosts.

### 6.5 Open questions now

Q1 to Q4 are answered. Still open: Q5 (vendor Skills as add-ons, which the catalog mostly settles: they are entries, not Bundle Skills), Q6, Q7, Q9 and Q10. One new question is on the decision card: **one shared catalog or a sibling catalog for these domains**.

### 6.6 Round-1 answers (2026-11-29, 19:00 CET): all recommended options

1. **marketingskills provenance.** The repo has no reference to it, so our marketing Skills count as in-house. Both catalog entries are shown again (`visible: true`).
2. **Thin business Bundles.** Fill them with in-house W1, W3, W5, W6 and W13, plus catalog entries.
3. **Legal and compliance Skills** (W5, W6, W7, W14). Ship them with a "not legal advice" boundary and a required human-review step.
4. **Codex.** Parked. It stays in the core-keys table, with no projector work until a live probe.
5. **Core key names.** The ADR starts from the draft names: `invocation`, `activation.paths`, `tools.allow`, `arguments`, `run`, `liveContext`.
6. **Missing host feature.** The projector writes a one-line prose fallback into the body and logs it in the translation ledger.
7. **`disable-slash-command`.** Kept as an alias for `invocation: model-only`. No mass edit.
8. **Pilot order.** release-preflight, then pr-context-review, then path scoping.
9. **Top five.** Kept as in 6.4.
10. **Hand-off.** No plan is written here. The person will have the main project session start the build in another session.

Every report question is now settled. The Q5 vendor question is covered by the catalog.
