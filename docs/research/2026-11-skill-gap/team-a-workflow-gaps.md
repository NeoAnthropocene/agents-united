# Team A: workflow gaps by Bundle (research only)

Repo: /home/user/au (dev). Line refs are to files in that clone.
Tags: [V] verified in repo, [J] my domain judgment (not externally checked; no web search used).

## Method and headline findings

- bundles.json: 37 Bundles; 35 user-facing. All skill names listed in bundles resolve to registry/skills/ [V] (script check, 219 dirs).
- Every `skills:` entry in agents' frontmatter resolves [V]. There are no truly dangling skill names in agent frontmatter.
- The real gap signal is **duties with no backing skill**. The 12 business, compliance and SRE agents list competencies (OKRs, DSAR, SOC 2, SLOs, patching, RTO/RPO, TAM, license audit, patents) while their only skills are generic `technical-documentation`, `domain-modeling` or `workflow-*` panels.
- Keyword counts across SKILL.md [V]: zero skills mention OKR, DSAR/DPIA, SBOM, IAM/least privilege, CSPM, battlecard; "FinOps/rightsizing" 0; "unit economics/LTV" only in the 3 skills ad-attribution-modeling, workflow-agency-full-campaign, workflow-business-panel; "post-mortem" only inside workflow-incident-triage and systematic-debugging; "prior art/patent" only in author-skill (unrelated).
- Plans/ROADMAP check [V]: no plan or roadmap item proposes any of the skills below. Plan 010 (L31, L69-71, L117) created the *agents* for finance/FinOps/SRE and promised "SaaS financial modeling, unit economics, TAM/SAM/SOM", but no skills were added. ROADMAP "Future Ideas" lists only CLI/org-bundle items. Plan 041 (remotion-official-skills-addon) covers the remotion dangling refs.
- Thin Bundles, skill count vs. agent scope: business-financial-modeling (10 skills, of which 6 are generic meta/universal; 0 domain skills), business-operations-legal (12, 0 domain), business-market-intelligence (12, 0 domain), deep-research-analytics (12, 0 domain), sysops-sre (17, 4 domain), secops-compliance-grc (19, 0 compliance skills; all are generic security tooling), system-architecture-finops (16, 0 FinOps skills), secops-cloud-security (20, 1 cloud-specific: edge-security-audit).
- Some Bundles' skill lists are mostly cross-installed meta skills (grill-me, handoff, git-guardrails, host-agent-router, design-artifact-publishing), which inflates counts.

## Recurring jobs by Bundle (weekly practitioner jobs; covered / not covered)

Covered column names the existing Skill. "GAP" means no skill covers it well; candidate id in brackets refers to the list below.

| Bundle | Recurring job | Coverage |
|---|---|---|
| business-financial-modeling | Build/refresh SaaS metrics + 3-scenario pro-forma | GAP [C1] (agent only: subagent-financial-analyst.md L50-55) |
| | Unit economics (CAC/LTV/payback) check | GAP [C1] |
| | Pricing/tier change sensitivity | GAP [C2] |
| | Burn, runway, cash-zero date | GAP [C1] |
| | AI/cloud COGS and gross margin per query | GAP [C3] |
| business-market-intelligence | TAM/SAM/SOM sizing | GAP [C4] |
| | Competitor teardown + pricing grid refresh | GAP [C5] (only workflow-ux-strategy-benchmark, UX-only) |
| | Battlecard / positioning update | GAP [C5] |
| business-operations-legal | Contract/MSA/SLA clause review with redlines | GAP [C6] |
| | OSS license compatibility audit of a repo | GAP [C7] |
| | Quarterly OKR drafting and check-in | GAP [C8] |
| | Vendor RFP scorecard / TCO | GAP [C9] |
| | Weekly/monthly operating cadence docs | GAP (folded into C8) |
| secops-compliance-grc | Control-to-evidence mapping (SOC 2/ISO) | GAP [C10] |
| | DSAR / deletion request handling, RoPA, DPIA | GAP [C11] |
| | Policy authoring and access reviews | GAP (C10) |
| | Vendor security questionnaire | GAP [C12] |
| sysops-sre | Incident response | covered: workflow-incident-triage, sentry-incident-triage |
| | Post-mortem | partly: workflow-incident-triage Phase 3 only |
| | SLO/error-budget definition and burn alerts | partly: telemetry-monitoring (40 lines); GAP [C13] |
| | DR/backup restore drill and RTO/RPO verification | GAP [C14] (chaos-engineering is fault injection, not restore verification) |
| | Capacity planning and OS/kernel patch cycle | GAP [C15] |
| system-architecture-finops | Monthly cost review/anomaly triage | GAP [C16] |
| | Rightsizing / commitment (savings plans) modeling | GAP [C16] |
| | Tag/cost allocation governance | GAP [C16] |
| deep-research-analytics | A/B test analysis, power, FDR | partly: ab-test-setup |
| | Stat analysis of a dataset with assumption checks | GAP [C17] |
| | Systematic literature review, citation matrix | partly: workflow-research |
| | Patent prior-art and claim chart | GAP [C18] |
| deep-research | Source triage, claim verification / provenance | GAP [C19] |
| secops-cloud-security | IAM least-privilege review and policy diffing | GAP [C20] |
| | IaC posture scan triage | partly: terraform-*, sarif-triage |
| secops-application-security | Scan triage, diff review, variant analysis | covered: sarif-triage, security-diff-review, variant-analysis |
| | API fuzz / authz (BOLA) test cases with PoC | GAP [C21] |
| ai-ml-engineering | Eval and RAG deploy | covered: workflow-ml-eval, hf-model-evaluation, workflow-rag-pipeline-deploy |
| | LLM safety guardrail / red-team checks (bundle description promises "scoped AI safety guardrails") | GAP [C22] |
| mobile-development | Build and store submit | covered: workflow-mobile-build, workflow-app-store-release, expo-cicd-workflows |
| | Crash triage, staged rollout and release health | GAP (partly sentry-incident-triage) [C23] |
| system-architecture-data | Expand/contract migration planning | partly: database-design, postgres-best-practices, clickhouse-architecture-advisor (no dedicated migration runbook skill) [C24] |
| devops-engineering | CI/CD, IaC, preview deploy | covered. Release/rollback/changelog: GAP [C25] |
| qa-automation | E2E, property, mutation tests | covered. Test-plan/regression triage and flaky-test quarantine: GAP [C26] |
| growth/seo/plg/email/paid/product-design/design-* bundles | Mostly well covered by many playbooks and workflows | Not mined further (outside the thin set). Minor: weekly reporting/dashboards for paid and SEO (see C27, optional) |

## Candidate Skills (ranked by my priority within the list)

Format: name | purpose | target Bundle(s) | evidence | overlap | effort | priority

### C1. `saas-financial-model`
- Purpose: Build and refresh a three-scenario (base/downside/upside) SaaS pro-forma: MRR/ARR bridge, NRR, gross margin, CAC/LTV/payback, burn, runway and cash-zero date, with input checklist and sanity checks.
- Bundles: business-financial-modeling (primary), business-strategy, business-market-intelligence. Why: the bundle's whole stated scope is this.
- Evidence [V]: subagent-financial-analyst.md L50-54 (competencies), L60-62 (three scenarios, COGS), exemplar L88-105; its only skills are technical-documentation, domain-modeling (frontmatter L34-36). Bundle contains no domain skill (bundles.json L1857+). Plan 010 L69 promises "SaaS financial modeling, unit economics" with no skill follow-up. Weekly frequency [J].
- Overlap: workflow-business-panel (opinion panel, not a model); ad-attribution-modeling (ad-side CAC only).
- Effort M. Priority High.

### C2. `pricing-and-packaging-analysis`
- Purpose: Tier design, value metric choice, price-change sensitivity and elasticity, grandfathering and migration plan, with a decision memo.
- Bundles: business-financial-modeling, product-led-growth (paywall), business-strategy.
- Evidence [V]: financial-analyst L52 (pricing strategy and tier sensitivity); product-led-growth description says "paywall upgrades" but its skills (onboarding-cro, signup-flow-cro, churn-prevention-playbook, viral-referral-loops) have no pricing/paywall skill. Grep "paywall|pricing" finds only incidental mentions. [J] pricing review is a recurring monthly/quarterly job.
- Overlap: conversion-funnel-optimization, growth-experiment-design (testing, not pricing design).
- Effort M. Priority High.

### C3. `ai-cogs-and-gross-margin-model`
- Purpose: Cost-per-query/per-user model for LLM, vector DB, GPU and egress costs rolled into gross margin and price floors.
- Bundles: business-financial-modeling, system-architecture-finops, ai-ml-engineering.
- Evidence [V]: financial-analyst L54 and directive L62 (COGS transparency); finops-cost-engineer L59, L66 (cost per active user/1k tokens); runpod-gpu-orchestration is the only cost-adjacent skill. [J] common as AI features ship.
- Overlap: runpod-gpu-orchestration (provisioning), local-llm-inference. Could merge with C1 or C16 if the maintainers want fewer skills.
- Effort M. Priority Med.

### C4. `market-sizing-tam-sam-som`
- Purpose: Reproducible top-down and bottom-up sizing with source log, assumptions table and reconciliation of the two.
- Bundles: business-market-intelligence, business-strategy.
- Evidence [V]: market-intelligence-analyst.md L52 and directive L62-63 (bottom-up formula), Phase 2 L76; bundle has zero domain skills (bundles.json L1893+). Roadmap/plans do not mention a sizing skill.
- Overlap: workflow-recommend, workflow-business-panel (synthesis). None for sizing method.
- Effort S-M. Priority High.

### C5. `competitor-teardown-and-battlecard`
- Purpose: Recurring competitor refresh: feature parity matrix, pricing grid, change log since last run, 7 Powers/moat note, sales-ready battlecard with objection handling.
- Bundles: business-market-intelligence, growth-marketing, digital-agency.
- Evidence [V]: market-intelligence-analyst L53, L55 (teardowns, battlecards), exemplar L91-99, Phase 3-4 L79-83; grep "battlecard" in skills = 0 hits. The only teardown-like skill is workflow-ux-strategy-benchmark (UX scope, in design-research-testing). Firecrawl MCP listed in agent frontmatter, so live data is feasible.
- Overlap: workflow-ux-strategy-benchmark (UX only); brand-identity.
- Effort M. Priority High.

### C6. `contract-clause-review`
- Purpose: Clause-by-clause MSA/SLA/DPA/SOW review with Low/Med/High/Dealbreaker scoring, SLA credit math and redlines. Explicitly not legal advice.
- Bundles: business-operations-legal.
- Evidence [V]: subagent-legal-contract-analyst.md L53-56 (competencies), L66 (risk tiers), Protocol L70-88; skills there are technical-documentation, git-guardrails only (L35-37). Bundle skills list (bundles.json L1931+) has nothing contract-related. Recurring (each new vendor/customer deal) [J].
- Overlap: none.
- Effort M. Priority High.

### C7. `oss-license-compliance-audit`
- Purpose: Inventory dependency licenses, check compatibility with the project's distribution model, flag copyleft/AGPL and missing NOTICE/attribution, produce a remediation list.
- Bundles: business-operations-legal, secops-compliance-grc, software-engineering (optional).
- Evidence [V]: legal-contract-analyst.md L55, directive L63, Phase 1 L72-78; supply-chain-risk-audit (skills/supply-chain-risk-audit/SKILL.md) covers security risk of deps, not licenses; dependency-management has no license policy. Plans mention "license" only for third-party skill adaptation (plan 030), a different concern.
- Overlap: supply-chain-risk-audit, dependency-management (security/update focus).
- Effort S-M. Priority High.

### C8. `okr-and-operating-cadence`
- Purpose: Draft quantified OKRs, cascade and weekly/monthly check-in templates, scoring and retro; business-review agenda and risk register.
- Bundles: business-operations-legal, business-strategy.
- Evidence [V]: operations-strategist.md L51, L54-55, directive L61, report format L78-85; grep OKR in skills = 0 hits; the agent's skills are technical-documentation, to-tickets, to-spec (L34-37).
- Overlap: to-spec, to-tickets (engineering planning), workflow-estimate.
- Effort S-M. Priority Med.

### C9. `vendor-evaluation-scorecard`
- Purpose: RFI/RFP weighted scorecard, TCO and integration-risk scoring, reference-check checklist, decision record.
- Bundles: business-operations-legal, devops-engineering (tool selection).
- Evidence [V]: operations-strategist.md L53, directive L62, report section L86-94. No skill. [J] frequent for tooling decisions.
- Overlap: workflow-recommend (generic trade-off synthesis).
- Effort S. Priority Low-Med.

### C10. `compliance-control-evidence-mapping`
- Purpose: Map controls (SOC 2 TSC / ISO 27001 Annex A) to automated technical evidence checks (branch protection, MFA, encryption), track gaps, produce an audit-readiness roadmap.
- Bundles: secops-compliance-grc (primary), digital-agency.
- Evidence [V]: subagent-compliance-grc-specialist.md L61-64 (SOC 2, ISO, policies), directive L70 and L72-73; bundles.json L1812 description "automated evidence collection"; its 19 skills are generic security tools plus meta (security-audit, threat-modeling, semgrep etc.), none about frameworks. grep "SOC 2|ISO 27001" in skill bodies is only incidental.
- Overlap: security-audit (code/vuln audit), technical-documentation.
- Effort M-L. Priority High.

### C11. `privacy-dsar-and-dpia`
- Purpose: DSAR/erasure runbook, RoPA, DPIA template, consent-log design, cookie-consent and CAN-SPAM checks for funnels and emails.
- Bundles: secops-compliance-grc, digital-agency, lifecycle-email-marketing.
- Evidence [V]: grc-specialist.md L57-60 (consent, CAN-SPAM, DSAR), directive L71, L74 (funnel compliance); grep DSAR/DPIA in skills = 0. Digital-agency bundle lists the GRC agent (bundles.json digital-agency agents) but no consent/compliance skill. Only mention is workflow-email-drip-sequence (email footer).
- Overlap: email-marketing-automation (deliverability), none for privacy.
- Effort M. Priority Med-High.

### C12. `security-questionnaire-response`
- Purpose: Answer customer security questionnaires (SIG/CAIQ style) from a maintained control answer bank, with evidence links.
- Bundles: secops-compliance-grc, business-operations-legal.
- Evidence: [J] recurring weekly for B2B SaaS; [V] only that no skill touches it. Depends on C10 answer bank.
- Overlap: none. Effort S. Priority Low.

### C13. `slo-error-budget-setup`
- Purpose: Choose SLIs, set SLOs, compute error budgets, write multi-window burn-rate alert rules and a budget policy (freeze rules).
- Bundles: sysops-sre, devops-engineering, system-architecture-cloud.
- Evidence [V]: subagent-sysops-sre-lead.md directive L52 ("Define SLOs, SLIs, and error budgets"); telemetry-monitoring is 40 lines (Prometheus/Grafana config) and grep finds no burn-rate or error-budget method. Bundle description "99.999% uptime" (bundles.json L736+).
- Overlap: telemetry-monitoring (instrumentation), sentry-incident-triage.
- Effort S-M. Priority High.

### C14. `backup-restore-and-dr-drill`
- Purpose: Plan and run a restore drill, measure real RTO/RPO, verify PITR and cross-region failover, write the drill report.
- Bundles: sysops-sre, system-architecture-data, system-architecture-cloud.
- Evidence [V]: sre-lead L56 (DR, RTO/RPO verification) and anti-pattern table L78 ("Untested disaster recovery backups"); database-administrator.md header L8-10 "executes backup/restore drills"; cloud-infrastructure-architect.md header L8 (multi-region DR). Only chaos-engineering/architecture-design mention DR (grep).
- Overlap: chaos-engineering (fault injection), database-design.
- Effort M. Priority High.

### C15. `capacity-and-patch-cycle`
- Purpose: Monthly capacity forecast (CPU/mem/disk/network saturation trend) and OS/kernel patch rollout plan with canary rings and rollback.
- Bundles: sysops-sre.
- Evidence [V]: sre-lead L55 ("Capacity Planning & OS Patching"). No skill; "capacity plan" appears only in workflow-design-ops-plan-sprint (design capacity). [J] weekly/monthly job.
- Overlap: none. Effort S-M. Priority Med.

### C16. `cloud-cost-review`
- Purpose: Monthly FinOps loop: spend attribution and tag audit, anomaly triage (>20% deltas), rightsizing, savings-plan/commitment coverage, spot/egress fixes, ranked savings backlog.
- Bundles: system-architecture-finops.
- Evidence [V]: finops-cost-engineer.md L54-59 (six competencies), directive L65-68; its three skills are telemetry-monitoring, architecture-design, runpod-gpu-orchestration (L37-40). grep FinOps/rightsiz in skills = 0. Plan 010 L117 created the agent only.
- Overlap: runpod-gpu-orchestration (one vendor), telemetry-monitoring.
- Effort M. Priority High.

### C17. `statistical-analysis-workflow`
- Purpose: Assumption checks, test selection (parametric vs non-parametric), effect sizes and CIs, multiple-testing correction, bootstrap/permutation fallback, reporting template.
- Bundles: deep-research-analytics, growth-marketing (experiments), business-market-intelligence.
- Evidence [V]: statistical-analyst.md L53-57, directive L64-66; skills only technical-documentation, growth-experiment-design (L37-39). ab-test-setup covers A/B sizing only (56 lines); no general analysis skill.
- Overlap: ab-test-setup, growth-experiment-design, hf-model-evaluation (ML metrics).
- Effort M. Priority Med-High.

### C18. `patent-prior-art-search`
- Purpose: Prior-art search plan, claim decomposition (independent vs dependent), claim chart and novelty/non-obviousness notes with citation log.
- Bundles: deep-research-analytics.
- Evidence [V]: literature-patent-analyst.md L55, directive L64; bundles.json L1970 description names "academic patent prior art"; grep "prior art|patent" in skills = only author-skill (unrelated). Not legal advice. [J] niche, so lower frequency.
- Overlap: workflow-research. Effort M. Priority Low-Med.

### C19. `source-triage-and-claim-verification`
- Purpose: Rank sources by quality, keep a claim ledger (claim, source, quote, confidence, contradicting source), and re-verify before publishing a research brief.
- Bundles: deep-research, deep-research-analytics, business-market-intelligence.
- Evidence [V]: literature-patent-analyst L62 (exact citation standards), workflow-research is 67 lines of phase scaffolding; deep-research bundle has only generic skills (bundles.json deep-research). [J] strong practitioner pattern (ledger of claims) and recurring.
- Overlap: workflow-research, workflow-explain. Effort S-M. Priority Med.

### C20. `iam-least-privilege-review`
- Purpose: Review IAM policies/roles/trust relationships (AWS/GCP/Azure), diff over-permissive grants, generate least-privilege replacements and a break-glass check.
- Bundles: secops-cloud-security.
- Evidence [V]: cloud-security-architect.md header L6-7 (IAM least privilege) and L55; grep "IAM|least privilege|CSPM" in skills = 0 hits; the bundle's skills are code-scanning tools plus edge-security-audit (Workers).
- Overlap: edge-security-audit, azure-infrastructure-bicep, terraform-style-guide (style, not security). Effort M. Priority High.

### C21. `api-authz-fuzz-and-poc`
- Purpose: Generate BOLA/IDOR, JWT/OAuth and input-boundary test cases, safe non-destructive PoCs, and failing regression test plus patch.
- Bundles: secops-application-security.
- Evidence [V]: appsec-penetration-tester.md header L9, L65 (API fuzzing), directive L73 (failing test then patch). Only property-based-testing mentions fuzzing. Existing skills cover scanning and triage, not active authz testing.
- Overlap: security-audit, property-based-testing, variant-analysis.
- Effort M. Priority Med.

### C22. `llm-safety-and-redteam-checks`
- Purpose: Prompt-injection, jailbreak, PII-leak and tool-abuse eval suite with pass/fail gate before shipping an LLM/RAG feature.
- Bundles: ai-ml-engineering.
- Evidence [V]: bundle description (bundles.json ai-ml-engineering, L963+) claims "scoped AI safety guardrails" but no skill in its 21 covers it (workflow-ml-eval is model quality). Agents ai-model-architect/ml-platform-engineer have no safety duty text (grep). [J] recurring for any LLM app.
- Overlap: workflow-ml-eval, hf-model-evaluation, rag-vector-pipeline. Effort M. Priority Med-High.

### C23. `mobile-release-health-and-rollout`
- Purpose: Staged rollout (TestFlight/Play tracks), crash-free-rate gates, ANR/crash triage by build, hotfix vs rollback decision.
- Bundles: mobile-development.
- Evidence [V]: ios-architect.md L58 (App Store readiness); workflow-app-store-release covers submission/compliance; sentry-incident-triage is server-focused alerting. [J] weekly after each release.
- Overlap: workflow-app-store-release, sentry-incident-triage, expo-cicd-workflows. Effort S-M. Priority Med.

### C24. `zero-downtime-migration-runbook`
- Purpose: Expand/contract migration plan: lock analysis, concurrent index, backfill batching, dual-write window, rollback and verification queries.
- Bundles: system-architecture-data, backend-distributed-systems, software-engineering.
- Evidence [V]: database-administrator.md directive L69-72 (zero-locking DDL, expand/contract, migration testing) and data-engineer L54; existing skills (database-design, postgres-best-practices) are design/tuning references and no skill packages the migration procedure (grep "migration" hits are incidental).
- Overlap: database-design, postgres-best-practices, supabase-backend-architecture. Effort S-M. Priority Med.

### C25. `release-notes-and-rollback-plan`
- Purpose: Release readiness: changelog/release notes from merged PRs, go/no-go checklist, rollback and feature-flag plan, post-release watch.
- Bundles: devops-engineering, software-engineering.
- Evidence [V]: devops-engineer.md directive L75-77; finishing-a-development-branch ends at merge; ci-cd-pipeline-automation covers pipelines. [J] weekly cadence; moderate overlap risk.
- Overlap: finishing-a-development-branch, ci-cd-pipeline-automation, workflow-deploy-staging. Effort S. Priority Low-Med.

### C26. `test-triage-and-flaky-quarantine`
- Purpose: Weekly regression triage: classify failures, flaky detection and quarantine policy, coverage-gap list, test plan refresh.
- Bundles: qa-automation.
- Evidence [V]: qa-automation has Playwright, a11y, property and mutation skills; grep "flaky" appears only in playwright-best-practices and incidental. [J] top recurring QA job.
- Overlap: playwright-best-practices, workflow-e2e-testing, mutation-testing. Effort S. Priority Low-Med.

(C27 optional) `channel-performance-report` for paid/SEO weekly reporting. Evidence: judgment only, skipped from ranking because existing marketing bundles are dense (growth-marketing 37, performance-paid-acquisition 34).

## Dangling references

Frontmatter `skills:` of all 62 agent files and all bundle skill lists resolve [V]. Prose mentions of names not in registry/skills/:

| Reference | Where | Real gap? |
|---|---|---|
| remotion-best-practices, remotion-markup, remotion-create | agents/subagent-motion-designer.md L75, L85; orchestrator-digital-agency.md L367 | Upstream Remotion official skills; handled by plan 041-remotion-official-skills-addon. Not a gap for this list. |
| eas-workflows, eas-app-stores | skills/expo-cicd-workflows/SKILL.md L24 | Upstream sibling skills named in prose (J). Low. |
| differential-review, supply-chain-risk-auditor, openai-security-best-practices, openai-security-threat-model, supabase-postgres-best-practices, terraform-test, security-audit-skill | security-diff-review L26, supply-chain-risk-audit L28, security-best-practices L26, threat-modeling L27, postgres-best-practices L23, terraform-test-patterns L27, edge-security-audit L22 | Upstream source names in attribution (verified by line context). No action. |
| ffmpeg-static, timeline-arithmetic | audiovisual-review L31-32; sound-designer L72; digital-agency orchestrator L373 | Tool/technique names, not skills. |
| image-gen | mcp-setup L377 | MCP server, not a skill. |
| factory-sync, agents-united-original, private-owner | sync-host L18; author-skill L27 | Internal terms. |
| orchestrator-*/subagent-* names, bundle names | various | Agent/bundle ids, not skills. |
| universal-skills, product-design, growth-marketing, lifecycle-email-marketing | orchestrator-universal L153; orchestrator-design L92; orchestrator-marketing L92-93; orchestrator-business L91 | Bundle names (valid). Note: orchestrator-business L91 points to lifecycle-email-marketing, implying business tasks route out of the business bundles for what no skill covers. |

Conclusion: no skill-name dangling references that imply a missing registry skill. The gap evidence is the competency lists above (agent duty with no backing skill), not broken links.

## Suggested first batch (highest leverage, lowest overlap risk)

C1 saas-financial-model, C16 cloud-cost-review, C13 slo-error-budget-setup, C14 backup-restore-and-dr-drill, C10 compliance-control-evidence-mapping, C6 contract-clause-review, C20 iam-least-privilege-review, C4 market-sizing-tam-sam-som, C5 competitor-teardown-and-battlecard, C7 oss-license-compliance-audit.
