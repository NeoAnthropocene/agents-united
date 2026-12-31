# Team C: public Agent Skills that fit existing Bundles (not yet adapted)

Observed 2026-11-27. Method and limits:
- `gh` / GitHub API was blocked in this session. Repo metadata (stars, pushed_at, SPDX licence) came from the Firecrawl `github-com` provider (`repositories/repo`). LICENSE files, SKILL.md paths and frontmatter were read from raw.githubusercontent.com (HTTP 200 = path verified).
- "Licence verified" = I read the LICENSE file text or its header. "Claimed" = only SKILL.md frontmatter or README says so, with no licence file.
- No commit SHA was captured per skill. The pin step must record the HEAD SHA at adoption time. `pushed_at` below is the repo's last push, not the skill's last commit.
- Existing `host-library/_upstream/skills.json` shows several pinned skills as `provenance: not-found` (expo-cicd-workflows, hf-managed-jobs, sentry-incident-triage). Upstream layouts changed and those pins are stale. Candidates 13 and 22 are re-pin opportunities.
- Not done: awesome-list and skills.sh/skillsmp crawling, full per-repo directory listings (only READMEs and spot checks). Treat "not in registry" as checked against `registry/skills/` names only.

## Licence flags (not MIT / Apache / BSD / CC-BY)
- **CC-BY-SA-4.0 (share-alike, copyleft for content):** all `trailofbits/skills` candidates (1-5). The repo already pins several from it (codeql-scanning, sarif-triage, etc. are marked CC-BY-SA-4.0). Adapted copies must carry the same licence and attribution.
- **MPL-2.0 (file-level copyleft):** `hashicorp/agent-skills` (candidate 16). Same precedent as the existing terraform-style-guide pin.
- **No licence file, claim only:** `vercel-labs/agent-skills` (10-12). Precedent: react-best-practices was accepted by owner on 2026-09-30 on a frontmatter/README claim (see its `resolvedLicence`). Needs the same owner acceptance.
- **Per-skill LICENSE.txt:** `anthropics/skills` has no top-level licence. mcp-builder has Apache-2.0 text in its own folder (verified). doc-coauthoring has no licence file at all (excluded).
- Sub-licence mismatch: `huggingface/skills` hf-mem frontmatter says `mit` inside an Apache-2.0 repo (flag for record-keeping).

## Candidates

Priority: P1 = adopt next, P2 = good value, P3 = nice to have. Effort S = about 1 hour of port work, M = about half a day, L = a day or more.

### Security (security-operations, secops-application-security, secops-compliance-grc)

**1. fp-check** (P1, S-M)
- Purpose: systematic false-positive check of a suspected security bug. Gives a TRUE/FALSE POSITIVE verdict with evidence and mandatory gate reviews.
- Source: https://github.com/trailofbits/skills/tree/main/plugins/fp-check/skills/fp-check (SKILL.md 200). Repo pushed 2026-11-25, 8,467 stars.
- Licence: CC-BY-SA-4.0, verified (LICENSE header). Flagged.
- Bundles: secops-application-security, security-operations. It is the missing "verify before reporting" step after scans.
- Overlap: sarif-triage, semgrep-scanning, security-diff-review (all ToB pins). sarif-triage parses output, while fp-check validates individual claims.
- Recommendation: pin (same repo, same provenance route). Effort is mainly dropping `allowed-tools` like TaskCreate to host-neutral wording.

**2. agentic-actions-auditor** (P1, S)
- Purpose: audits GitHub Actions workflows for AI-agent integration vulnerabilities (Claude Code Action, Gemini CLI, Codex).
- Source: https://github.com/trailofbits/skills/tree/main/plugins/agentic-actions-auditor/skills/agentic-actions-auditor (SKILL.md 200).
- Licence: CC-BY-SA-4.0 verified. Flagged.
- Bundles: secops-application-security, devops-engineering (CI/CD automation). Novel topic for an agent-heavy product.
- Overlap: supply-chain-risk-audit, ci-cd-pipeline-automation. None cover prompt-injection into CI agents.
- Recommendation: pin. Priority high because there is no equivalent in the registry.

**3. sharp-edges** (P2, S)
- Purpose: finds error-prone APIs, dangerous config defaults and footgun designs that enable security mistakes.
- Source: https://github.com/trailofbits/skills/tree/main/plugins/sharp-edges/skills/sharp-edges (200). Read-only tools only (`Read Grep Glob`).
- Licence: CC-BY-SA-4.0 verified. Flagged.
- Bundles: secops-application-security, backend-distributed-systems (API design review).
- Overlap: security-best-practices, backend-api-design. Different angle (design-level misuse resistance).
- Recommendation: pin.

**4. vulnerability-triage-brocards + cvss-scoring** (P2, S)
- Purpose: accept/dismiss/ask-more triage of vulnerability reports using 7 brocards; CVSS v4.0 vector scoring with justifications.
- Source: https://github.com/trailofbits/skills/tree/main/plugins/vulnerability-triage-brocards/skills/vulnerability-triage-brocards and .../plugins/cvss-scoring/skills/cvss-scoring (both 200).
- Licence: CC-BY-SA-4.0 verified. Flagged.
- Bundles: security-operations, secops-compliance-grc (severity evidence for reports), secops-application-security.
- Overlap: sarif-triage, security-audit. No CVSS scoring in registry.
- Recommendation: pin both (two small skills).

**5. audit-context-building** (P3, M)
- Purpose: builds per-function understanding (assumptions, guarantees, dependencies) before bug hunting. Uses the Workflow tool in its allowed-tools.
- Source: https://github.com/trailofbits/skills/tree/main/plugins/audit-context-building/skills/audit-context-building (200).
- Licence: CC-BY-SA-4.0 verified. Flagged.
- Bundles: security-operations, software-engineering (onboarding to unfamiliar code), system-architecture.
- Overlap: security-diff-review, threat-modeling, repo-doctor. Workflow dependence makes host-neutral porting harder.
- Recommendation: inspire (adapt the method, do not pin as-is). Uses Claude-specific `Workflow` tool.

### Software engineering and agent factory (software-engineering, agent-factory, universal-skills, universal-orchestration)

All from https://github.com/mattpocock/skills. LICENSE verified MIT (Copyright 2026). Repo 334,067 stars, pushed 2026-11-25. Paths are `skills/engineering/<name>/SKILL.md` and `skills/productivity/<name>/SKILL.md` (all 200). Already pinned: diagnosing-bugs, domain-modeling, git-guardrails, grill-me, grill-with-docs, handoff, to-spec, to-tickets.

**6. triage** (P2, S)
- Purpose: moves issues and external PRs through a state machine of triage roles, categorises, verifies, writes agent-ready briefs. `disable-model-invocation: true`.
- Bundles: software-engineering, agent-factory (reviewable proposals).
- Overlap: to-tickets, workflow-incident-triage, requesting-code-review. Different stage (inbound issue handling).
- Recommendation: pin. Needs issue-tracker config like its sibling skills already pinned.

**7. improve-codebase-architecture + codebase-design** (P2, M)
- Purpose: scans a codebase for "deepening" opportunities (deep modules behind small interfaces), outputs a visual HTML report, then grills. codebase-design is the shared vocabulary.
- Bundles: system-architecture, software-engineering.
- Overlap: architecture-design, domain-modeling, code-refactoring. domain-modeling pairs naturally.
- Recommendation: pin both together (improve-codebase-architecture references codebase-design).

**8. writing-for-agents** (P1, S)
- Purpose: how to write skills, AGENTS.md and CLAUDE.md so agents reach docs by pointer.
- Bundles: agent-factory, universal-skills.
- Overlap: author-skill, author-rule, author-contract. Complements as an authoring-style reference.
- Recommendation: pin, or fold key rules into author-skill (inspire). Small.

**9. wayfinder** (P3, M)
- Purpose: plans work too large for one agent session as a map of decision tickets on the issue tracker and resolves them one by one.
- Bundles: universal-orchestration, software-engineering.
- Overlap: workflow-plan, workflow-spec, to-tickets, handoff.
- Recommendation: pin or inspire. Depends on an issue tracker setup.

(Also seen, not listed: prototype, tdd, retro, research, code-review, teach, to-questionnaire from the same repo. tdd overlaps test-driven-development; code-review overlaps requesting-code-review.)

### Frontend and mobile (frontend-engineering, product-design, mobile-development, design-systems-ops)

**10. web-design-guidelines** (P2, S)
- Purpose: reviews UI code against Web Interface Guidelines (a11y, focus, forms, animation, typography, i18n).
- Source: https://github.com/vercel-labs/agent-skills/tree/main/skills/web-design-guidelines (200). 35,014 stars, pushed 2026-11-20.
- Licence: no LICENSE file (404); frontmatter has no licence field. Claimed only via the repo precedent for react-best-practices. Flagged.
- Bundles: frontend-engineering, product-design.
- Overlap: accessibility-audit, responsive-design-audit, workflow-frontend-audit. It fetches live guideline text at run time (check network assumptions).
- Recommendation: pin, with owner licence acceptance as for react-best-practices.

**11. composition-patterns** (P2, S)
- Purpose: React composition patterns (compound components, avoiding boolean prop sprawl, React 19 APIs).
- Source: https://github.com/vercel-labs/agent-skills/tree/main/skills/composition-patterns (200).
- Licence: `license: MIT` in frontmatter, claimed (no licence file). Flagged as unverified.
- Bundles: frontend-engineering.
- Overlap: react-best-practices (perf rules), frontend-component-design, component-library-management. Complementary.
- Recommendation: pin.

**12. react-view-transitions** (P2, S)
- Purpose: View Transition API guide: `<ViewTransition>`, addTransitionType, shared-element and directional transitions, Next.js.
- Source: https://github.com/vercel-labs/agent-skills/tree/main/skills/react-view-transitions (200).
- Licence: `license: MIT` frontmatter, claimed.
- Bundles: frontend-engineering, product-design (micro-interaction-design).
- Overlap: micro-interaction-design, state-driven-ui-animation, native-motion-production (motion, not React specifics).
- Recommendation: pin.

**13. eas-workflows (re-pin of stale expo-cicd-workflows)** (P1, S)
- Purpose: EAS workflow YAML, CI/CD for Expo builds and deploys.
- Source: https://github.com/expo/skills/tree/main/plugins/expo/skills/eas-workflows (200). 4,248 stars, pushed 2026-11-27.
- Licence: MIT verified (repo LICENSE via API, SKILL.md says `license: MIT License`).
- Bundles: mobile-development, devops-engineering.
- Overlap: expo-cicd-workflows is recorded as `not-found` upstream in skills.json, so eas-workflows is the live successor. Also workflow-mobile-build, workflow-app-store-release.
- Recommendation: re-pin to the new path (adapt content, update provenance).

**14. expo-design-system** (P2, S)
- Purpose: in-app theme, tokens, component conventions and hardcoded-style drift audits for Expo (NativeWind, Tamagui, Unistyles).
- Source: https://github.com/expo/skills/tree/main/plugins/expo/skills/expo-design-system (200).
- Licence: MIT verified.
- Bundles: mobile-development, design-systems-ops.
- Overlap: design-system-tokens, design-tokens-management, design-system-governance (web-generic, no RN).
- Recommendation: pin. (Same repo also has expo-router, expo-upgrade, eas-update at the same path pattern, all MIT.)

### DevOps, cloud and SRE (devops-engineering, system-architecture-cloud, sysops-sre)

**15. workers-best-practices (+ web-perf)** (P2, S)
- Purpose: production Cloudflare Workers guidance; web-perf audits Core Web Vitals and render-blocking resources.
- Source: https://github.com/cloudflare/skills/tree/main/skills/workers-best-practices and .../skills/web-perf (200). 3,474 stars, pushed 2026-11-25.
- Licence: Apache-2.0 verified (LICENSE text).
- Bundles: backend-distributed-systems, devops-engineering; web-perf to frontend-engineering.
- Overlap: edge-security-audit (cloudflare pin, security only), debug-optimize-lcp, performance-optimization.
- Recommendation: pin. Same vendor as existing edge-security-audit.

**16. hashicorp refactor-module + terraform-stacks (+ packer aws-ami-builder)** (P2, S each)
- Purpose: refactor monolithic Terraform into modules; Terraform Stacks authoring; Packer AMI builds.
- Source: https://github.com/hashicorp/agent-skills/tree/main/plugins/terraform/skills/refactor-module, .../terraform-stacks, .../plugins/packer/skills/aws-ami-builder (200). 942 stars, pushed 2026-11-04. Skills list in SKILLS.md (16 terraform, 4 packer). Registry has only 2 of the 20.
- Licence: MPL-2.0 verified via API (SPDX); SKILL.md metadata carries "Copyright IBM Corp. 2026". Flagged.
- Bundles: devops-engineering, system-architecture-cloud.
- Overlap: terraform-style-guide, terraform-test-patterns (pinned), azure-infrastructure-bicep. Also azure-verified-modules and terraform-policy exist upstream.
- Recommendation: pin (same precedent as existing HashiCorp pins).

**17. deploy-on-aws** (P2, M)
- Purpose: analyses a codebase, recommends AWS architecture, estimates cost and generates IaC deployment.
- Source: https://github.com/awslabs/agent-plugins/tree/main/plugins/deploy-on-aws/skills/deploy (200). 950 stars, pushed 2026-11-26.
- Licence: Apache-2.0 verified (LICENSE). Other plugins there: aws-serverless, databases-on-aws, migration-to-aws, sagemaker-ai.
- Bundles: devops-engineering, system-architecture-cloud, system-architecture-finops (cost estimates).
- Overlap: azure-infrastructure-bicep (Azure only), docker-deployment. No AWS skill exists.
- Recommendation: pin (check MCP tool dependency on `aws-mcp`).

**18. cloud-solution-architect** (P2, M)
- Purpose: Azure Architecture Center style design: architecture styles, 44 design patterns, Well-Architected reviews.
- Source: https://github.com/microsoft/skills/tree/main/.github/skills/cloud-solution-architect (200). 3,255 stars, pushed 2026-11-27.
- Licence: MIT verified (LICENSE header, Microsoft Corporation).
- Bundles: system-architecture-cloud, system-architecture.
- Overlap: architecture-design, microservices-architecture, azure-infrastructure-bicep. Azure-leaning but patterns are general.
- Recommendation: adapt (strip Azure-only parts into a cloud-neutral skill) or pin as-is.

**19. grafana promql (+ loki-label-analyzer, performance-rca)** (P1, S each)
- Purpose: PromQL writing/optimisation; Loki label strategy audit; Pyroscope CPU/memory root cause via gcx.
- Source: https://github.com/grafana/skills/tree/main/skills/grafana-core/promql, .../grafana-cloud/loki-label-analyzer, .../grafana-lgtm/performance-rca (200). 321 stars, pushed 2026-11-27.
- Licence: Apache-2.0 verified, and frontmatter repeats `license: Apache-2.0`.
- Bundles: sysops-sre.
- Overlap: telemetry-monitoring (generic), workflow-incident-triage, sentry-incident-triage. No query-language depth today. Also dd-monitors in datadog-labs/agent-skills (MIT verified, 186 stars) is the vendor alternative.
- Recommendation: pin promql first; others after (performance-rca needs `gcx`).

### Data, backend, AI (backend-distributed-systems, system-architecture-data, ai-ml-engineering)

**20. stripe-best-practices** (P1, S)
- Purpose: Stripe integration decisions: Checkout Sessions vs PaymentIntents, Connect, billing, tax, sandboxes.
- Source: https://github.com/stripe/ai/tree/main/skills/stripe-best-practices (200). 2,100 stars, pushed 2026-11-25.
- Licence: MIT verified (LICENSE, Stripe 2024-2025).
- Bundles: backend-distributed-systems, product-led-growth (paywall/billing), business-financial-modeling (SaaS billing).
- Overlap: none for payments; paywalls/pricing skills are strategy only.
- Recommendation: pin.

**21. neon-postgres** (P2, S)
- Purpose: Neon Postgres practices: pooled vs direct connections, branching workflows, autoscaling, restore.
- Source: https://github.com/neondatabase/agent-skills/tree/main/skills/neon-postgres (200). 120 stars, pushed 2026-11-27.
- Licence: Apache-2.0 verified.
- Bundles: system-architecture-data, backend-distributed-systems.
- Overlap: postgres-best-practices (Supabase pin), database-design, supabase-backend-architecture, turso-distributed-sqlite. Same vendor family as other managed-DB skills.
- Recommendation: inspire or pin. Low stars, vendor-specific. Prisma is the alternative (prisma/skills, MIT verified, 80 stars; prisma-cli path is at repo root `prisma-cli/SKILL.md`).

**22. hf-mem + trl-training + huggingface-trackio** (P2, S each)
- Purpose: GPU memory fit estimates without downloading; SFT/DPO/GRPO post-training with TRL; experiment tracking.
- Source: https://github.com/huggingface/skills/tree/main/skills/hf-mem, .../trl-training, .../huggingface-trackio (200). 11,412 stars, pushed 2026-11-26.
- Licence: repo Apache-2.0 verified. hf-mem frontmatter `mit`, trl-training `Apache-2.0` (mixed, flag).
- Bundles: ai-ml-engineering.
- Overlap: hf-model-training, hf-managed-jobs (the latter is `not-found` in skills.json, so re-pin), hf-model-evaluation, local-llm-inference. hf-mem is new capability.
- Recommendation: pin hf-mem and trl-training; re-pin hf-managed-jobs while there.

### Business, research and marketing (business-financial-modeling, secops-compliance-grc, deep-research-analytics, growth-marketing, seo-content-marketing)

**23. variance-analysis + audit-support** (P2, S)
- Purpose: budget-vs-actual variance decomposition with narrative; SOX 404 control testing and sample selection.
- Source: https://github.com/anthropics/knowledge-work-plugins/tree/main/finance/skills/variance-analysis and .../finance/skills/audit-support (200). 37,169 stars, pushed 2026-11-26. Same repo has data/statistical-analysis (200), plus customer-support, product-management, legal (legal contract-review path did not resolve, check layout first).
- Licence: Apache-2.0 verified (repo LICENSE). Per-skill licence field absent.
- Bundles: business-financial-modeling (variance), secops-compliance-grc (SOX evidence); statistical-analysis to deep-research-analytics.
- Overlap: little. business-financial-modeling skills are SaaS metrics, not close/variance accounting.
- Recommendation: pin.

**24. marketingskills: ai-seo, pricing, competitor-profiling, conversion-tracking** (P2, S each)
- Purpose: AI-answer visibility (AEO/GEO); pricing and packaging; dated competitor profiles; GTM/CAPI conversion tracking audits.
- Source: https://github.com/coreyhaines31/marketingskills/tree/main/skills/<name> (all 200). 62,973 stars, pushed 2026-11-26.
- Licence: MIT verified (Copyright 2025 Corey Haines).
- Bundles: seo-content-marketing (ai-seo), business-financial-modeling and growth-marketing (pricing), business-market-intelligence (competitor-profiling), performance-paid-acquisition (conversion-tracking).
- Overlap: existing in-house ab-test-setup, churn-prevention-playbook, programmatic-seo, schema-markup-strategy, seo-audit have similar topics. Check whether they derive from this repo (a test file `tests/m1-challenger-stress.test.ts` mentions it) before pinning, to avoid double credit. The four named here have no registry match.
- Recommendation: pin or adapt after the provenance check.

### Agent authoring

**25. mcp-builder** (P2, S)
- Purpose: guide to building MCP servers (Python FastMCP, TS SDK v1 and v2, C#), tool design and self-check script.
- Source: https://github.com/anthropics/skills/tree/main/skills/mcp-builder (200). 201,329 stars, repo pushed 2026-11-16; skill updated 2026-10-28 (v2 SDK guide).
- Licence: Apache-2.0 verified (skill-level LICENSE.txt; repo has no top-level licence). Flagged mildly (per-skill).
- Bundles: agent-factory, software-engineering, ai-ml-engineering.
- Overlap: mcp-setup (installing/configuring MCP), not building. Microsoft also ships a variant (microsoft/skills .github/skills/mcp-builder, MIT).
- Recommendation: pin.

## Also seen, not recommended now
- anthropics/skills: webapp-testing (overlaps playwright-best-practices), theme-factory, brand-guidelines, canvas-design, web-artifacts-builder (Claude-artifact specific), discernment-nudge (Apache, tiny, universal-skills fit), doc-coauthoring (**no licence file, excluded**), skill-creator (overlaps author-skill). docx/pdf/pptx/xlsx updated 2026-11-14/16 but source-available terms are not verified here.
- openai/skills (29,178 stars, per-skill licences not verified; GitHub reports no repo licence): `.curated` has security-ownership-map, gh-fix-ci, gh-address-comments, linear, figma-*, jupyter-notebook, etc. Trail of Bits skills-curated already redistributes converted OpenAI skills under CC-BY-SA-4.0, and the registry pins two of them.
- datadog-labs/agent-skills (MIT verified): dd-monitors, dd-apm, dd-logs. Vendor-specific, pick only if Datadog is wanted.
- microsoft/skills: frontend-design-review, github-issue-creator (MIT).
- Sanity, Netlify, PostHog, Firebase repos have MIT/Apache licences (verified) but are product-specific with low stars. PostHog skill paths were not resolved.

## Suggested adoption order
1. agentic-actions-auditor, fp-check (security gap, pin from existing ToB repo)
2. stripe-best-practices, promql, eas-workflows re-pin, writing-for-agents
3. deploy-on-aws, workers-best-practices, hf-mem, mcp-builder
4. Vercel trio after owner licence acceptance
