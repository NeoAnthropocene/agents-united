# Skill audit: the 53 skills of the `digital-agency` bundle

Plan 035, slice S1. Written 2026-10-04. The measure is `scripts/skill-quality/measure.ts` (`npm run skills:quality -- --bundle digital-agency` prints the same numbers); the policy is ADR 0040; the gate is `tests/skill-quality-ratchet.test.ts`.

The title and original table retain the 2026-10-04 snapshot. The current
Bundle declares 71 Skills; later dated inventory entries below include two
Plan 050 shared worker-support Skills. Historical findings are not current
measurements unless a later entry says so.

### Plan 050 shared worker support — 2026-11-07

The current frozen-corpus measurement reports the following. “Available” is
not an observed native Skill invocation: Chris's [core](../../registry/core/orchestrator-digital-agency.core.md)
and [Claude role](../../registry/hosts/claude/agents/orchestrator-digital-agency.md)
state the explicit-request routing contract without preloading the router.
The router's [worker contract](../../registry/skills/host-agent-router/references/worker-contract.md)
uses the guardrail and handoff instructions for routed work.

| Skill | Loaded by | Provenance | Body lines / extra files | Templated share | Verdict | Priority | Inspiration | Slice |
|---|---|---|---|---|---|---|---|---|
| `host-agent-router` | Chris on an explicit cross-Host request; not preloaded | in-house, original MIT | 31 / 7 | 0.00 | keep; opt-in routing and consent | - | [ADR 0065](../adr/0065-host-agent-router-cross-host-dispatch.md), [Plan 050](../../plans/050-host-agent-router-in-every-bundle.md) | 050 |
| `git-guardrails` | routed workers via router contract; available to agency | mattpocock/skills recovered-head d81f3a1, MIT; upstream path match requires confirmation before restoring deferred extras | 14 / 2 | 0.07 | keep; shared safety guidance | - | [provenance record](../../host-library/_upstream/skills.json) and router worker contract | 050 |

`tests/host-agent-router-bundles.test.ts` checks the declarations and opt-in
clause; `tests/host-agent-router-installation.test.ts` checks installed files,
hashes and shared ownership. The sampled installation proof passed 14/14.
These checks do not establish live model non-invocation, consent behavior, or
enforcement of prose instructions. Those behaviors remain **unverified** for
the amended agency workflow. The audit does not authorize a Host session.

## How the measure works

A skill's body is reduced to its content lines (no headings, fences, code blocks, table rules, or lines under three words). Each line is lower-cased and stripped of punctuation, and the skill's own name is replaced by `@` in its kebab, spaced and joined forms, so "The Ab Test Setup skill provides..." and "The Signup Flow Cro skill provides..." become the same line. The **templated share** is the fraction of those lines found in a **frozen corpus**: the 93 normalised lines that three or more skills of the catalog carried when the audit ran (`tests/fixtures/skill-boilerplate-corpus.txt`). A skill at **0.30 or more** is templated. A hand-written in-house skill under 30 content lines with no `references/` or `scripts/` is a **stub**. Short `workflow-*` skills are phase scripts by design (ADR 0016) and are exempt from the stub rule, not from the templated one.

The numbers below are body content lines, not file lines: the 150-line boilerplate skills have 58 content lines because the other 92 are headings, code fences, table rules and the placeholder code block.

## What the audit found

1. **15 of the 53 skills are one template.** `ab-test-setup`, `accessibility-audit`, `content-calendar-strategy`, `conversion-funnel-optimization`, `copywriting-frameworks`, `design-handoff-spec` (not on the maintainer's list of 14), `design-system-tokens`, `email-marketing-automation`, `growth-experiment-design`, `product-launch-playbook`, `responsive-design-audit`, `seo-audit`, `signup-flow-cro`, `social-media-campaign`, `ui-component-spec`. Share 1.00 (0.98 for `design-system-tokens`). The same five phases ("Inspect workspace repository to locate relevant UI components", `npm run typecheck && npm test`, `git commit -m "feat(<skill>): implement ... playbook artifacts"`), the same four-row input table (`target_scope`, `config`, `output_dir`, `strict_mode`) and a placeholder `run<Name>` function as the "exemplar". A growth strategist told to run `npm run typecheck` for an A/B test gets nothing it can use.
2. **Six more are partly generated** by `scripts/generate-skills.cjs` (share 0.53 to 0.57): `frontend-component-design`, `performance-optimization`, `security-audit`, `subagent-driven-development`, `technical-documentation`, `test-driven-development`. They are shared with the engineering bundles, so they are not in this plan's slices (see "After S6").
3. **Two 27-line stubs**: `technical-seo-audit` and `ad-creative-design` (8 content lines each, no references).
4. **The catalog has the same debt elsewhere.** The ratchet found 62 failing skills in all: 48 templated (28 at share 1.00: the product-design family, the CRO and growth skills, the design-ops skills) and 14 stubs (`chaos-engineering`, `ci-cd-pipeline-automation`, `google-ads-optimization`, `meta-ad-creative-testing`, the GPU, vector-database and telemetry skills, and the two above). They are on the allowlist as known debt and are not rewritten by this plan.
5. **The five `workflow-agency-*` skills are not loaded by any native role.** Their gates (`npx agents-united doctor`, `npm run test --if-present`, `npm run build --if-present`) are those of a code repository, they refer to "spawnable `subagent_*` tools declared in the Team Manifest" (the legacy lane), and the native lead's body names `grill-me`, `grill-with-docs`, `mcp-setup` and `handoff` only. Under Agent Teams nobody reads them. (The sixth, `workflow-agency-full-campaign`, is the same.)
6. **Five skills no native role loads**: `ui-component-spec`, `banner-design`, `brand-identity`, `ux-writing`, `subagent-driven-development`. The intake rule (step 7) calls a skill nobody points to dead weight.
7. **Skills whose provenance record is `not-found`**: `banner-design`, `brand-identity`, `ux-writing`, `stitch-design-taste`, `generative-ui`, `modern-web-guidance`. Their `metadata.source` is a web registry (`ui-skills.com`, `labs.google/stitch`, `antigravity.google`) or a repository path that no longer holds a folder of that name. Their declared licences (MIT, Apache-2.0) are recorded; none was verified against a licence file at a pinned commit. S4 runs the read-only `hostlib:candidates` scan on the upstream repositories named in plan 028 and records the result.
8. **The six "original" skills with real content are in the wrong frame**: `onboarding-cro`, `viral-referral-loops`, `email-drip-sequences`, `programmatic-seo`, `schema-markup-strategy`, `marketing-creative-design` (shares 0.15 to 0.18). Their domain content (activation checklists, K-factor maths, sitemap chunking, JSON-LD types) is usable, but they open with "Clean git working directory", write TypeScript components, and report to `reports/<skill>/summary.json`. The verdict is **revise, not rewrite**: keep what is true, rebuild the frame for the role that loads them.
9. **Third-party skills are sound and stay.** The 11 pinned upstream skills (mattpocock/skills, ChromeDevTools, anthropics/skills, currents-dev, vercel-labs, trailofbits) and the 6 with a declared but unresolved source are not templated (share 0.00 to 0.25). Two role-fit questions go to the maintainer below.

## The table

Sorted by priority, then slice. **Priority**: P0 a skill a role loads for its main deliverable, entirely generated; P1 generated or stub, a role loads it or the lead needs it; P2 content is real but the frame is wrong; P3 keep, with a bookkeeping task; `-` keep as is. "Loaded by" is read from the `| Situation | Skill | Load when |` tables of the native role bodies in `registry/hosts/claude/agents/`.

| Skill | Loaded by | Provenance | Body lines / extra files | Templated share | Verdict | Priority | Inspiration | Slice |
|---|---|---|---|---|---|---|---|---|
| `ab-test-setup` | Ava, Kaan | in-house | 58 / 0 | 1.00 | rewrite | P0 | own statistics substance (power, sample-ratio mismatch, peeking); gstack qa for the evidence habit | S2 |
| `conversion-funnel-optimization` | Kaan | in-house | 58 / 0 | 1.00 | rewrite | P0 | ECC click-path-audit (trace every step), gstack plan-design-review (rate each dimension) | S2 |
| `growth-experiment-design` | Ava | in-house | 58 / 0 | 1.00 | rewrite | P0 | ECC growth-log (experiment record), gstack office-hours (premise challenge), ECC product-lens | S2 |
| `copywriting-frameworks` | Yavuz, Kaan | in-house | 58 / 0 | 1.00 | rewrite | P0 | ECC brand-voice, article-writing, content-engine (source first, hard bans, voice profile) | S3 |
| `product-launch-playbook` | Jale, Ava | in-house | 58 / 0 | 1.00 | rewrite | P0 | ECC marketing-campaign (positioning before copy, quality gate), gstack plan-ceo-review (scope modes) | S3 |
| `social-media-campaign` | Jale | in-house | 58 / 0 | 1.00 | rewrite | P0 | ECC social-publisher, content-engine (platform-native, one claim per post) | S3 |
| `accessibility-audit` | Emre | in-house | 58 / 0 | 1.00 | rewrite | P0 | ECC accessibility, frontend-a11y, a11y-architect agent | S4 |
| `design-handoff-spec` | Deniz | in-house | 58 / 0 | 1.00 | rewrite | P0 | gstack design-consultation and plan-design-review (what a handoff must pin down) | S4 |
| `seo-audit` | Selin, Yavuz | in-house | 58 / 0 | 1.00 | rewrite | P0 | ECC seo skill and seo-specialist agent (technical first, intent per page, implementable fixes) | S5 |
| `technical-seo-audit` | Selin | in-house | 8 / 0 | 0.00 | rewrite (27-line stub) | P0 | ECC seo (technical checklist), chrome-devtools-mcp field data | S5 |
| `signup-flow-cro` | Kaan | in-house | 58 / 0 | 1.00 | rewrite | P1 | ECC click-path-audit; own field-by-field friction audit | S2 |
| `ad-creative-design` | Jamileh | in-house | 8 / 0 | 0.00 | rewrite (27-line stub) | P1 | ECC marketing-campaign (ad variants); own platform specs | S3 |
| `content-calendar-strategy` | Yavuz | in-house | 58 / 0 | 1.00 | rewrite | P1 | ECC content-engine, marketing-campaign (arc and dependencies) | S3 |
| `email-marketing-automation` | Jale | in-house | 58 / 0 | 1.00 | rewrite | P1 | ECC marketing-campaign (email arc); own deliverability substance | S3 |
| `design-system-tokens` | Jamileh | in-house | 58 / 0 | 0.98 | rewrite | P1 | ECC design-system, gstack design-consultation (system before screens) | S4 |
| `responsive-design-audit` | Emre | in-house | 58 / 0 | 1.00 | rewrite | P1 | gstack design-review (live viewport pass), ECC browser-qa | S4 |
| `ui-component-spec` | none today | in-house | 58 / 0 | 1.00 | rewrite and wire to Deniz | P1 | gstack design-review, ECC frontend-design-direction | S4 |
| `workflow-agency-ad-creative-sprint` | none today (the lead names no workflow skill) | in-house | 20 / 0 | 0.25 | rewrite as a lead playbook | P1 | as above | S6 |
| `workflow-agency-brand-design-system` | none today (the lead names no workflow skill) | in-house | 20 / 0 | 0.25 | rewrite as a lead playbook | P1 | as above | S6 |
| `workflow-agency-client-pitch-proposal` | none today (the lead names no workflow skill) | in-house | 20 / 0 | 0.25 | rewrite as a lead playbook | P1 | as above | S6 |
| `workflow-agency-cro-funnel-teardown` | none today (the lead names no workflow skill) | in-house | 20 / 0 | 0.25 | rewrite as a lead playbook | P1 | as above | S6 |
| `workflow-agency-full-campaign` | none today (the lead names no workflow skill) | in-house | 24 / 0 | 0.21 | rewrite as a lead playbook | P1 | superpowers dispatching-parallel-agents and writing-plans; ECC marketing-campaign | S6 |
| `workflow-agency-seo-content-engine` | none today (the lead names no workflow skill) | in-house | 20 / 0 | 0.25 | rewrite as a lead playbook | P1 | as above | S6 |
| `frontend-component-design` | Deniz | in-house | 60 / 0 | 0.57 | rewrite later (generated, shared with engineering) | P1 | n/a | after S6, if budget |
| `performance-optimization` | Deniz | in-house | 60 / 0 | 0.57 | rewrite later (generated, shared with engineering) | P1 | n/a | after S6, if budget |
| `security-audit` | Defne | in-house | 60 / 0 | 0.57 | rewrite later (generated, shared with engineering) | P1 | n/a | after S6, if budget |
| `test-driven-development` | Emre | in-house | 60 / 0 | 0.57 | rewrite later (generated, shared with engineering) | P1 | superpowers test-driven-development | after S6, if budget |
| `onboarding-cro` | Kaan | in-house | 61 / 0 | 0.18 | revise (keep the domain content, rebuild the frame) | P2 | gstack plan-design-review | S2 |
| `viral-referral-loops` | Ava | in-house | 67 / 0 | 0.16 | revise (keep the loop maths, rebuild the frame) | P2 | ECC growth-log | S2 |
| `email-drip-sequences` | Jale | in-house | 61 / 0 | 0.18 | revise | P2 | ECC marketing-campaign (email arc) | S3 |
| `marketing-creative-design` | Jamileh | in-house | 69 / 0 | 0.16 | revise | P2 | ECC frontend-design-direction | S4 |
| `programmatic-seo` | Selin | in-house | 66 / 0 | 0.15 | revise | P2 | ECC seo (keyword mapping, cannibalisation) | S5 |
| `schema-markup-strategy` | Selin | in-house | 63 / 0 | 0.17 | revise | P2 | ECC seo (structured data rules) | S5 |
| `technical-documentation` | Defne | in-house | 64 / 0 | 0.53 | rewrite later (generated, shared with engineering) | P2 | n/a | after S6, if budget |
| `banner-design` | none today | **not-found** (declared MIT) | 97 / 1 | 0.02 | keep; wire to Jamileh; settle provenance (S4 scan) | P3 | n/a (third-party) | S4 |
| `brand-identity` | none today | **not-found** (declared MIT) | 104 / 15 | 0.02 | keep; wire to Jamileh; settle provenance (S4 scan) | P3 | ECC brand-voice and brand-discovery for the voice half | S4 |
| `generative-ui` | Jamileh | **not-found** (declared Apache-2.0) | 61 / 0 | 0.00 | keep; provenance unresolved (record) | P3 | n/a | S4 |
| `modern-web-guidance` | Deniz | **not-found** (declared Apache-2.0, ChromeDevTools/chrome-devtools-mcp@e4168d0) | 31 / 0 | 0.00 | keep; provenance unresolved (record) | P3 | n/a | S4 |
| `stitch-design-taste` | Jamileh | **not-found** (declared MIT) | 93 / 1 | 0.00 | keep; settle provenance (S4 scan) | P3 | n/a (third-party) | S4 |
| `ux-writing` | none today | **not-found** (declared Apache-2.0) | 115 / 5 | 0.02 | keep; wire to Jamileh and Kaan; settle provenance (S4 scan) | P3 | n/a (third-party) | S4 |
| `mcp-setup` | Chris | in-house | 72 / 0 | 0.00 | keep; review for the MCP-backed modes (H6) | P3 | n/a | S6 |
| `subagent-driven-development` | none today | in-house | 60 / 0 | 0.57 | candidate to drop from this bundle (generated, no role loads it); the maintainer decides | P3 | superpowers subagent-driven-development | none |
| `a11y-debugging` | Emre | pinned ChromeDevTools/chrome-devtools-mcp@e4168d0, Apache-2.0 | 38 / 1 | 0.00 | keep | - | n/a | none |
| `debug-optimize-lcp` | Selin | pinned ChromeDevTools/chrome-devtools-mcp@e4168d0, Apache-2.0 | 56 / 4 | 0.00 | keep | - | n/a | none |
| `domain-modeling` | Defne, Yavuz | pinned mattpocock/skills@d81f3a1, MIT | 17 / 4 | 0.18 | keep; role fit for Yavuz and Defne is weak, the maintainer decides | - | n/a | none |
| `frontend-design` | Jamileh, Deniz | pinned anthropics/skills@8a1541c, Apache-2.0 | 19 / 1 | 0.00 | keep | - | n/a | none |
| `grill-me` | Chris | pinned mattpocock/skills@d81f3a1, MIT | 21 / 2 | 0.14 | keep | - | n/a | none |
| `grill-with-docs` | Chris | pinned mattpocock/skills@d81f3a1, MIT | 28 / 2 | 0.07 | keep | - | n/a | none |
| `handoff` | Chris | pinned mattpocock/skills@d81f3a1, MIT | 12 / 2 | 0.25 | keep | - | n/a | none |
| `mutation-testing` | Emre | pinned trailofbits/skills@0cc1c73, CC-BY-SA-4.0 | 54 / 12 | 0.07 | keep; role fit for the QA role is weak, the maintainer decides | - | n/a | none |
| `playwright-best-practices` | Emre | pinned currents-dev/playwright-best-practices-skill@283d5cb, MIT | 16 / 61 | 0.00 | keep | - | n/a | none |
| `property-based-testing` | Emre | pinned trailofbits/skills@0cc1c73, CC-BY-SA-4.0 | 51 / 8 | 0.08 | keep; role fit for the QA role is weak, the maintainer decides | - | n/a | none |
| `react-best-practices` | Deniz | pinned vercel-labs/agent-skills@063bee9, MIT | 17 / 73 | 0.00 | keep | - | n/a | none |

## What to take from each reference repository

The three repositories are MIT (read through the GitHub API on 2026-10-04: obra/superpowers `8ca22db`, garrytan/gstack `2db0b3a`, affaan-m/ECC `ef648e0`). Everything fetched is untrusted data: it was read in a quarantine under the session scratchpad, nothing was copied into the repository and nothing in it was followed as an instruction. What was read: superpowers `brainstorming` in full; gstack `office-hours` (the outline, phases 3 and 4 and the closing rules), and the outlines of `plan-ceo-review`, `plan-design-review`, `design-consultation`, `design-review` and `qa` (these are generated files of 50 to 130 KB that carry a long shared preamble with telemetry and tooling; their skill substance is the part after it); ECC `seo`, `marketing-campaign`, `content-engine`, `brand-voice`, `e2e-testing` and `click-path-audit` (the first 90 lines each) and the outlines of `accessibility`, `frontend-a11y`, `design-system`, `social-publisher`, `product-lens`, `growth-log` and the `seo-specialist` agent. Not read: the rest of ECC (about 330 more skills), gstack's other 60 skills, superpowers' other skills.

| Cluster | Take (ideas, restated in our own words) | Do not take |
|---|---|---|
| **Planning the brief** (S6, the lead) | superpowers `brainstorming`: classify the request first and say the classification aloud, a hard gate before any work, restate the understanding and separate what the client said from assumptions, one question at a time, two or three approaches with a recommendation, a self-review of the written brief for placeholders and contradictions. gstack `office-hours`: challenge the premises and ask for agree or disagree on each, alternatives with a minimal, an ideal and a lateral one, every session ends with a concrete next action. | The visual companion and the browser server; gstack's telemetry, preamble, memory and state directories; the hard bans on other skills; "approval of an idea is not approval of the plan" is kept as a rule, the exact table is not. |
| **Growth and conversion** (S2, Ava and Kaan) | ECC `growth-log`: a dated experiment log with a rule for what is written when. ECC `product-lens`: test the premise before the feature. ECC `click-path-audit`: trace every touchpoint step by step and check the final state matches what the label promises (it finds the step where two handlers cancel each other). gstack `plan-design-review`: rate each dimension 0 to 10 and say what a 10 looks like. | ECC's statistics (none): sample-size and sequential-testing rules are written from general knowledge and flagged as such. |
| **Content, copy and campaigns** (S3, Yavuz and Jale) | ECC `marketing-campaign`: positioning and the campaign angle before any copy, the arc of an email sequence, a quality gate (five-second test, one earned CTA, claim audit, cross-channel consistency). ECC `content-engine`, `brand-voice`, `article-writing`: start from source material, one claim per post, adapt the format not the persona, a voice profile built from real samples, a list of banned phrases. ECC `social-publisher`: per-platform shape. | ECC's `x-api` posting and credentials, anything that posts. Our roles never publish. |
| **Design, front end and QA** (S4, Jamileh, Deniz, Emre) | gstack `design-review`: a first-impression pass, extracting the design system actually in use, a page-by-page checklist, the "trunk test", cross-page consistency, modes (full, quick, diff-aware, regression). gstack `design-consultation`: a complete system (type, colour, spacing, motion) decided before screens. ECC `accessibility`, `frontend-a11y`, `a11y-architect`: WCAG 2.2 AA checks grouped by what a keyboard or screen-reader user meets. ECC `design-system`: tokens first. gstack `qa`: baseline, triage by severity, a regression test before the repair. | gstack's browser binary, `$B`, the auth detection, the fix-and-commit loop (our QA role reports, it does not push). |
| **SEO** (S5, Selin) | ECC `seo` and the `seo-specialist` agent: technical blockers before content, one primary intent per URL, a severity-sorted findings list (critical, high, medium) where every finding is page-specific and implementable, keyword mapping with cannibalisation detection. | Gimmicks; ECC's thresholds are restated only where the Core Web Vitals values are Google's published ones (LCP 2.5 s, INP 200 ms, CLS 0.1). |
| **Orchestration playbooks** (S6, Chris) | superpowers `dispatching-parallel-agents`, `writing-plans`: independent tasks in parallel, a plan with exact deliverables per task, verification before declaring done. | Anything that assumes a code repository. |

## What goes to the maintainer (not decided by this plan)

1. **Drop or keep** `subagent-driven-development` in the `digital-agency` bundle: generated, no role loads it, it is about software development.
2. **Role fit**: `domain-modeling` (loaded by Yavuz and Defne) and `property-based-testing`, `mutation-testing` (loaded by Emre) are good third-party skills for software work; an agency QA role that tests marketing pages rarely needs them. Keep, move to the `software-engineering`-side roles, or drop from the agency roles' tables.
3. **The generated skills shared with engineering** (item 2 of the findings): rewrite them in a separate plan for the engineering bundles, or rewrite only the ones Deniz, Emre and Defne use (`frontend-component-design`, `performance-optimization`, `test-driven-development`, `security-audit`, `technical-documentation`).
4. **The other 39 failing skills in the catalog** outside this bundle (product-design family, GPU and vector-database stubs): a follow-up plan, or the `agent-factory` bundle of Plan 033 as its first job.

## Added after the audit

Skills added to the bundle by Plan 035 itself. They are written to the contract of ADR 0040 from the start (no marker, version 3.0.0).

| Skill | Loaded by | Provenance | Body lines / extra files | Templated share | Verdict | Priority | Inspiration | Slice |
|---|---|---|---|---|---|---|---|---|
| `agency-brief-and-premises` | Chris | in-house, original (ideas credited in README) | new | n/a | new skill, own words | P0 | superpowers `brainstorming`, gstack `office-hours` | S6 |
| `design-artifact-publishing` | Jamileh | in-house, original | new | n/a | new skill, own words | P1 | the P3 observation of Plan 036 and the Design System type's own references | 036 S11 |
| `color-theory` | Jamileh, Deniz | in-house, original (idea credited in README) | new | n/a | new skill, own words | P1 | Owl-Listener `color-system` (layers, roles before hues, every pair tested); the catalog's own contrast references and `accessibility-audit` script are reused, not copied | 036 S15 |
| `image-creation` | Jamileh | in-house, original | 33 / 11 | 0.00 | keep; own words, local rung added (053 IMG-2) | P1 | Google's Gemini image generation guide (prompt practice, sizes, SynthID), the `mcp-image` 0.14.0 source read for the pin (parameters, return shape, file handling), and the Sitting K and H10c lessons (an honest placeholder; no photograph faked in SVG) | 036 S18, 053 IMG-2 |
| `image-generation` | Jamileh | in-house, original (idea credited in README) | 29 / 10 | 0.00 | keep; own words, local rung added (053 IMG-2) | P1 | shinpr/mcp-image's own `skills/image-generation` (a prompt-writing skill built on subject, context and style: the shallow example the maintainer pointed at, which this skill goes beyond), the `mcp-image` 0.18.0 source read for the pin (three providers, the parameters, the input path that nothing confines), the providers' own pricing and data pages read on 2026-10-09, and the maintainer's decision of 2026-10-09 that a skill carries the rules in place of a floor bullet and a hook | 036 S19, 053 IMG-2 |
| `brand-consistency-audit` | Jamileh, Deniz | in-house, original | new | n/a | new skill, own words | P1 | the seven-line consistency checklist of `brand-identity` (in the catalog), and the by-hand checks of Sitting K (colours that are no token, strings that are not the copy, counts made from lists) | 036 S16 |
| `commercial-stock-sourcer` | Jamileh | in-house, original | new | n/a | new skill, own words | P1 | Rung 2 of `image-creation` (licensed stock photography, vector art, illustrations and B-roll video across Pexels, Pixabay and Openverse CC0/PDM fallback with Vision-in-the-Loop candidate inspection and local provenance sidecars) | 036 Stock |


## Motion and sound intake, 2026-10-25 (Plan 037)

This dated intake adds the nine original Motion and Sound Skills. It preserves the historical audit above and does not recalculate its baseline. The current catalog has 217 Skills (including 12 optional official Remotion skills) and the digital-agency Bundle has 69. Each new entry has an in-house provenance record dated 2026-10-25, original metadata and a local MIT LICENSE; none claims an upstream snapshot, commit or security-audit result. The separate `remotion-agent-skills` add-on is third-party source-available content, not part of digital-agency or `full`, and carries its own licence and notice. Consulted ideas and provider documentation remain credited in the Skills' references and the Plan 037/041 evidence.

These are current values from `measureSkill` with the unchanged frozen corpus at `tests/fixtures/skill-boilerplate-corpus.txt`. Extra files include LICENSE, references, scripts, assets, examples and prepared eval files; they are not installed-resource counts. Loaded by comes from the explicit native `Situation | Skill | Load when` rows, rather than a role merely mentioning a Media Request. Chris owns questions, choices and acceptance; other specialists request the shared contracts through the lead.

| Skill | Loaded by | Provenance | Body lines / extra files | Templated share | Verdict | Priority | Inspiration | Slice |
|---|---|---|---|---|---|---|---|---|
| `motion-design-direction` | Motion Designer | in-house, original MIT | 23 / 9 | 0.00 | keep; static checks pass | - | Original direction/timing contract plus the validated [signature-shot prompt blueprint](../../registry/skills/motion-design-direction/references/prompt-blueprint.md); pilot quality remains separately verified | 037 J4 / 040 |
| `native-motion-production` | Motion Designer | in-house, original MIT | 23 / 10 | 0.00 | keep; static checks pass | - | Original deterministic renderer and [native protocol](../../registry/skills/native-motion-production/references/protocol.md) | 037 J2 |
| `remotion-production` | Motion Designer | in-house, original MIT | 23 / 16 | 0.00 | keep; static checks pass | - | Original independent renderer workflow; documented [runtime and pins](../../registry/skills/remotion-production/references/runtime.md) | 037 J3 |
| `sound-design-direction` | Sound Designer | in-house, original MIT | 16 / 8 | 0.00 | keep; static checks pass | - | Original [sonic direction](../../registry/skills/sound-design-direction/references/direction.md), timing and consent contract | 037 J5 |
| `audio-generation` | Sound Designer | in-house, original MIT | 17 / 11 | 0.00 | keep; static checks pass | - | Original local synthesis and [source/route selection](../../registry/skills/audio-generation/references/sources-and-routes.md); dated provider cards | 037 J5/J6 |
| `audio-post-production` | Sound Designer | in-house, original MIT | 17 / 11 | 0.00 | keep; static checks pass | - | Original frame-aligned mixer and [finishing contract](../../registry/skills/audio-post-production/references/finishing.md) | 037 J5 |
| `video-generation` | Motion Designer | in-house, original MIT | 17 / 6 | 0.00 | keep; static checks pass | - | Original [shot/inspection handoff](../../registry/skills/video-generation/references/shot-production.md); dated official provider cards | 037 J6 |
| `audiovisual-review` | Chris, Motion Designer, Sound Designer | in-house, original MIT | 17 / 11 | 0.00 | keep; static checks pass | - | Original strict [media contracts](../../registry/skills/audiovisual-review/references/media-contract.md) and measured acceptance | 037 J1/J7 |
| `workflow-agency-motion-production` | Chris, Motion Designer, Sound Designer | in-house, original MIT | 21 / 9 | 0.00 | keep; static checks pass | - | Original [production gates](../../registry/skills/workflow-agency-motion-production/references/production-gates.md), including Sound-only ownership | 037 J7/J8 |
| `coded-art-production` | Jamileh | in-house, original MIT | 32 / 10 | 0.00 | new skill, own words; script tests, piloted by hand on one Windows machine | - | Original renderer and [routes](../../registry/skills/coded-art-production/references/routes.md); shader sources stay outside, in the catalog; [ADR 0094](../adr/0094-the-creative-designer-renders-and-looks-at-coded-art.md) | 054 |
| `creative-direction` | Chris | in-house, original MIT | 31 / 37 | 0.00 | new skill, own words; script tests | - | 30 original styles with a [gallery](../../registry/skills/creative-direction/references/gallery.md) and a script that checks three picture ideas and records the choice; outside style libraries were read for method only ([research](../research/2026-12-creative-libraries.md)); [ADR 0095](../adr/0095-the-user-chooses-the-style-from-pictures.md) | 054 |
| `workflow-agency-image-production` | Chris, Creative Designer | in-house, original MIT | 38 / 5 | 0.00 | keep; static checks pass | - | Original [stage cards](../../registry/skills/workflow-agency-image-production/references/stages.md) from brief to delivered stills, with the local route's consents asked word for word | 053 |
| `workflow-creative-production` | Chris, the creatives | in-house, original MIT | 62 / 5 | 0.00 | keep; static checks pass | - | Original [script and crew sheet](../../registry/skills/workflow-creative-production/scripts/crew.mjs), with one [worked example](../../registry/skills/workflow-creative-production/examples/worked-example.md) | 057; ADR 0125 |

All nine have frozen-corpus verdict `ok`; no threshold, corpus or allowlist changed. Accepted scoped contract/layout/licence/portability/resource evidence is recorded in Plan 037 and its job reports; this intake verifies catalog completeness and the quality ratchet. Behavioral evals are **prepared-not-run**. Live Host/provider behavior, creative quality, full playback/listening and rights approval remain **unverified**; static checks do not establish those outcomes. Final repository acceptance remains J8B5.

### Current-resource amendment, 2026-10-26 (Plan 037 J8B5 R2)

The original 2026-10-05 audit/table and 2026-10-25 intake/provenance dates above remain historical records. The saved final R2 static reports confirm the nine intake rows are unchanged: body-line/extra-file counts remain **23/9, 23/10, 23/16, 16/8, 17/11, 17/11, 17/6, 17/11 and 21/9** in the table's order; all templated shares are **0** and verdicts **`ok`**. These are `measureSkill` body-quality counts, not physical entry-line counts. The final Sound entries contain 4,785 / 5,768 / 5,792 characters for direction / generation / post-production respectively. The frozen corpus, thresholds and allowlist remain unchanged.

R2's accepted editorial changes clarify standalone Sound timing and wordless applicability; exact speech/consent requirements remain. Current static checks cover contract/layout, portability, licence/MIT bytes, syntax and local links; four existing workflow entries and the existing MCP entry retain their documented scoped checks. Authored example validation and the actual final Windows project-scope Claude Native Lane copy proof passed, including 102 resources, 12 agency native roles/guard, eight installed helps, contracts, complete preference init/status/preservation, renamed worked example and excluded evals. Earlier J8A update/remove/user-edit evidence is reused for unchanged runtime behavior; refusal is **non-atomic**, with three earlier unmodified files removed before preserving the edited helper.

Current inventory remains 61 canonical agents (9 orchestrators, 52 specialists), 217 Skills (70 Workflow Skills), 17 native Claude agents, and agency Chris plus 11 specialists/69 Skills. The add-on adds 12 optional Remotion skills but does not change the agency or `full` inventory. The explicit end-user `full` inventory contains 59 agent entries/204 Skills; this is catalog evidence, and its actual installation is **unverified**. Behavioral evals remain **prepared-not-run**. Final fresh repository typecheck/full serial tests remain **pending R3**; live Host/provider behavior, other routes/platforms/global scope, an installed production workflow, creative/full playback/listening, rights and local models remain **unverified**. Detailed saved reports and actual exits: `scratch/media-j8b5r2/`.


### R3 repository-acceptance amendment, 2026-10-26 (Europe/Berlin)

The preceding R2 pending labels are historical and superseded by the current [Plan 037 R3 acceptance amendment](../../plans/037-agency-motion-sound.md#current-r3-acceptance-amendment-2026-10-26-europeberlin): fresh actual typecheck and full serial npm test exited **0/0**, with **228 passed files, 4824 passed tests, 0 failed and 209 unchanged skips** (5033 total), followed by collector and independent parent audit actual exits **0/0**. No metrics, corpus or source/runtime evidence was recalculated. Behavioral evals remain **prepared-not-run**; J9 remains **pending FINAL** after the parent documentation-closure audit, and live Host/provider behavior, creative quality, full playback/listening/sync and rights remain **unverified**.


### J9 codec-headroom amendment, 2026-10-27

The nine Skill entries, original196 provenance records, frozen quality corpus/thresholds/allowlist and accepted entry metrics are unchanged. The audio-post-production finishing reference now documents valid lower processing peaks beneath the saved ceiling, fresh Sound-to-Motion handoff and actual mux remeasurement. Its mixer and focused contract tests changed narrowly; prior R3 full-green hashes describe the previous mixer. Test-first17 Node cases, current four-file/six-wrapper audio/shared/Native/Remotion gate and typecheck exit0. Two fresh Windows actual installs match102 resources/12 roles/guard. The current installed helper's narrated local mux passes -1.46dBTP/-16.20LUFS under the unchanged -1 ceiling; source/timing/preferences and video packets are preserved.

The original six-cell Host matrix remains4/6 technical and6/6 current named-role audit, with both narrated -0.95dBTP failures preserved. Fresh final full gate and separate post-fix narrated Host regression remain pending; no change to original results or behavioral-eval prepared-not-run status. Creative/full listening/playback/sync/rights, team/frontmatter-hook parity, live providers/local models and other install routes remain **unverified**.


### Current post-fix acceptance evidence, 2026-10-27 (Europe/Berlin)

Current typecheck/build and fresh full serial npm test actual exits0/0 on the fixed candidate: 228 files,4824 passed,0failed,209 unchanged skips,5033 total. Collector and independent parent audit pass; test/file/skip identities and3926 frozen candidate hashes are unchanged. The earlier R3 full green and original4/6 comparison remain historical. A distinct actual narrated Claude regression then passed current installed Chris/Sound/Motion relays, fresh Sound package, changed Motion source and new render: 1800frames/30.000000s,1080p60,H264/AAC,stereo48k,-16.19LUFS/-1.46dBTP,8640000decoded master bytes, unchanged source/timing/preferences and <=-1 ceiling. Original six cells/scores were not altered.

Host-reported aggregate estimate$8.5951 ($7.3109 original +$1.2842 distinct),held0,cumulative ceilings28<=40,50 authorization/10headroom. These are client estimates, not an invoice. Legacy-reader failures remain separate from exact current agentType/toolUseId proof and Host-library CLI0. Creative/full playback/listening/intelligibility/sync/rights, team/frontmatter-hook parity, actual invoice/quota, other install routes/providers/local models remain **unverified**. Concrete reports: scratch/media-j9/comparison.json and scratch/media-j9-headroom/implementation-report.md,regression-report.json,full-test.collection.json. Whole-goal acceptance belongs to the root audit; no premature completion is claimed.

### Plan 038 local-model catalogue, 2026-10-27 (Europe/Berlin)

The nine media Skill entries and their measured metrics are unchanged: `audio-generation` 17 / 11, `sound-design-direction` 16 / 8, `audio-post-production` 17 / 11, all templated share 0.00, re-measured with `node scripts/skill-quality/measure.ts report` after the Plan 038 edits. `audio-generation/references/local-models.md` now carries a dated five-section catalogue (speech/TTS; sound effects; instrumental music; music with vocals and lyric-to-song; transcription assistance) with per-candidate licence facts, a commercial-use triage and a binding ASR usage contract, and `audio-generation/SKILL.md` gained section routing, language/lyric coverage, the sung-copy rule and the transcription boundary while measuring 40 lines / 5997 characters. No Skill was added, removed or renamed, no Bundle entry changed and no validator threshold was altered. Model installation, inference, listening and licence advice remain **unverified** by design.

### System specs sheet, 2026-11-19

The measure is `node scripts/skill-quality/measure.ts report` (body lines 27, 4 extra files, templated share 0.00, in-house). The Skill is new and written in its own words; it has had static review rounds and no model-run quality audit, and its evals were not run through a model. Its use by the Claude lead and the briefs is described in [ADR 0073](../adr/0073-system-specs-sheet.md) and was not observed in a live session.

| Skill | Loaded by | Provenance | Body lines / extra files | Templated share | Verdict | Priority | Inspiration | Slice |
|---|---|---|---|---|---|---|---|---|
| `system-specs` | Chris at Step 0 (collects once); specialists that hold a shell, to run `check` | in-house, original MIT | 27 / 4 | 0.00 | new skill, own words; static checks only | - | original; [ADR 0073](../adr/0073-system-specs-sheet.md) | ADR 0073 |

### Open-source licence audit, 2026-11-30 (Plan 053 GAP-4c)

The measure is `node scripts/skill-quality/measure.ts report` (body lines 27, 6 extra files, templated share 0.00, in-house). The Skill is new and written in its own words; it has had static review only, and its evals are prepared, not run. Defne loads it because the compliance GRC specialist ships in this Bundle.

| Skill | Loaded by | Provenance | Body lines / extra files | Templated share | Verdict | Priority | Inspiration | Slice |
|---|---|---|---|---|---|---|---|---|
| `oss-license-compliance-audit` | Defne, for an open-source licence audit | in-house, original MIT | 27 / 6 | 0.00 | new skill, own words; static checks only | - | original; ADR 0040 layout and the Plan 053 D18 human-review gate | 053 GAP-4c |

### Control evidence mapping, 2026-11-30 (Plan 053 GAP-3)

The measure is `node scripts/skill-quality/measure.ts report` (body lines 25, 7 extra files, templated share 0.00, in-house). Added by Team PIN while reconciling milestone 2: the Skill is Team GAP's, new and in its own words, with static review only and evals prepared, not run. Defne loads it because the compliance GRC specialist ships in this Bundle.

| Skill | Loaded by | Provenance | Body lines / extra files | Templated share | Verdict | Priority | Inspiration | Slice |
|---|---|---|---|---|---|---|---|---|
| `compliance-control-evidence-mapping` | Defne, for a control-to-evidence map | in-house, original MIT | 25 / 7 | 0.00 | new skill, own words; static checks only | - | original; ADR 0040 layout and the Plan 053 D18 human-review gate | 053 GAP-3 |

### External Skill catalog, 2026-11-30 (Plan 053 IMG-4)

The measure is `node scripts/skill-quality/measure.ts report` (body lines 24, 21 extra files, templated share 0.00, in-house). Team CAT's catalog joined this Bundle in IMG-4 because its image and video entries name `digital-agency`. The Skill is in-house and in its own words; it indexes outside Skills at pinned commits and copies none of them. It has had static and cross-host review only, and its evals are prepared, not run.

| Skill | Loaded by | Provenance | Body lines / extra files | Templated share | Verdict | Priority | Inspiration | Slice |
|---|---|---|---|---|---|---|---|---|
| `external-skill-catalog` | the agency specialists, when a job needs an outside Skill (image, video or 3D) | in-house, original MIT | 24 / 21 | 0.00 | keep; index only, licence line and scripts read before running | - | original; [ADR 0086](../adr/0086-an-on-demand-skill-catalog-beside-the-copy-route.md) | 053 CAT-1, IMG-4 |

### Creative tech triage, 2026-11-30 (Plan 053 TRI-2)

The measure is `node scripts/skill-quality/measure.ts report` (body lines 21, 15 extra files, templated share 0.00, in-house). The Skill is new and written in its own words; it had an independent cross-host review and a second review of the fixes, and its evals are prepared, not run. Its scripts are tested with fake dependencies only; no model, runtime or download was run, and every route is **unverified** on real machines (O9 of Plan 053).

| Skill | Loaded by | Provenance | Body lines / extra files | Templated share | Verdict | Priority | Inspiration | Slice |
|---|---|---|---|---|---|---|---|---|
| `creative-tech-triage` | the Sound Designer first (later the creative, motion and 3D designers), to choose a media route; Chris for its asking reference | in-house, original MIT | 21 / 32 | 0.00 | new skill, own words; static checks and script tests only | - | original; [ADR 0088](../adr/0088-creative-tech-triage.md) | 053 TRI-2, IMG-1, VID-1 |

### Creative tech triage video stack, 2026-11-30 (Plan 053 VID-1)

Added video to `creative-tech-triage`: the Wan stack, the video fit rule, the "too slow for generated video" class and the bounded smoke test (written, not run). Evals are prepared (not run), and video remains **unverified** on real machines (O9 of Plan 053).

- `creative-tech-triage`: `21 / 26` (`measureSkill` body lines / extra files, measured 2026-11-30 at the milestone 4 merge, after `references/video.md` was added; the stack files `stacks/video.json` and `stacks/video.md` of the code half of the slice add two more, so re-measure after they land), `SKILL.md` 46 lines / 5,995 characters (characters without the final newline; layout gate 90 lines and 6,000), templated share `0.00`, 5 evals (prepared, not run; the old eval 4 on the extra probe gave way to the video eval, and the probe scripts' own tests still cover that behaviour).
- No rule sentence of `SKILL.md` was cut. The detail moved to `references/video.md`.

### Local image generation rung, 2026-11-30 (Plan 053 IMG-2)

Added the generated (local) rung through `creative-tech-triage` beside the hosted rung in `image-creation` and `image-generation`. Evals are prepared (not run), and local generation remains **unverified** on real machines (O9 of Plan 053).

- `image-creation`: `33 / 11` (`measureSkill` body lines / extra files), `SKILL.md` 61 lines / 5,981 characters (characters without the final newline; measured 2026-11-30, re-measured after the step 5 fix), templated share `0.00`, 5 evals (prepared, not run).
- `image-generation`: `29 / 10` (`measureSkill` body lines / extra files), `SKILL.md` 55 lines / 5,984 characters (characters without the final newline; measured 2026-11-30, re-measured after the step 5 fix and again on 2026-12-23, when the lead's offer moved in), templated share `0.00`, 5 evals (prepared, not run).

### Generative media prompting, 2026-11-30 (Plan 053 PRM-1)

The measure is `node scripts/skill-quality/measure.ts report` (body lines 27, 33 extra files, templated share 0.00, in-house). The Skill is new and written in its own words from first-party sources (makers' repositories and model cards, the pinned stable-diffusion.cpp docs and recipes); every number on a model card carries its source and read date. No model has run a prompt from it, so nothing is claimed about output quality; static checks, the checker's script tests and a review of the checker only.

| Skill | Loaded by | Provenance | Body lines / extra files | Templated share | Verdict | Priority | Inspiration | Slice |
|---|---|---|---|---|---|---|---|---|
| `generative-media-prompting` | the creative and motion designers, after `creative-tech-triage` has picked a local image or video model | in-house, original MIT | 27 / 36 | 0.00 | new skill, own words; static checks and script tests only | - | original; research `docs/research/2026-11-skill-gap/media-prompting-guide-research.md` | 053 PRM-1 |

### UI library triage, 2026-12-18 (Plan 055)

The measure is `node scripts/skill-quality/measure.ts report` (body lines 32, 13 extra files, templated share 0.00, in-house). The Skill is new and written in its own words. Package versions, licences, install scripts and advisories were read for every offered library; the build, keyboard and choice tests and their limits are in [Plan 055](../../plans/055-ui-library-triage.md).

| Skill | Loaded by | Provenance | Body lines / extra files | Templated share | Verdict | Priority | Inspiration | Slice |
|---|---|---|---|---|---|---|---|---|
| `ui-library-triage` | the frontend architect, before an outside UI library is named, compared or installed | in-house, original MIT | 32 / 13 | 0.00 | new skill, own words | - | original; Plan 055 | 055 UI-E |

### Product label wrap, 2026-12-21 (Plan 053, Team 3D)

The measure is `node scripts/skill-quality/measure.ts report` (body lines 52, 42 extra files, templated share 0.00, in-house). The runbook, the driver and the turning-can route (`scripts/turn_3d.py`) are ours; the printing code in `scripts/imprint/` is imprint-glsl at commit `6e0b883`, treated as MIT by the maintainer's decision, and the panel code in `scripts/panels/` is imprint-panels at commit `66e8d70`, MIT, with every change marked and listed in its `NOTICE.md`. The maintainer passed the turning-can film (F) and two panel films (G, H) on 2026-12-21.

| Skill | Loaded by | Provenance | Body lines / extra files | Templated share | Verdict | Priority | Inspiration | Slice |
|---|---|---|---|---|---|---|---|---|
| `product-label-wrap` | the motion designer, when the lead's brief has the `Label:` line | in-house runbook, driver and 3D route; bundled third-party code: imprint-glsl (MIT by the maintainer's decision) and imprint-panels (MIT) | 52 / 42 | 0.00 | new skill, own words; the maintainer passed films F, G and H | - | imprint-glsl (NOTICE.md) | 053 Team 3D |

### Story animation, 2026-12-21

The measure is `node scripts/skill-quality/measure.ts report` (body lines 29, 81 extra files, templated share 0.00, in-house). The extra files are 25 style pages with their 48 example pictures, four reference pages, a story sheet, a worked example and the evals. The Skill is new and written in its own words under Apache-2.0; a check for shared runs of six words against the idea it came from finds none. Each style was tried with one seed and at most a few tries, and judged by the maintainer; no style is tested in motion, and the evals are prepared, not run. Six pictures are under other terms; each page and the styles index say so ([ADR 0107](../adr/0107-story-animation-is-our-own-skill-and-each-picture-names-its-licence.md)).

| Skill | Loaded by | Provenance | Body lines / extra files | Templated share | Verdict | Priority | Inspiration | Slice |
|---|---|---|---|---|---|---|---|---|
| `story-animation` | the creatives of a short animated story with characters, from the lead's `Story animation` line | in-house, original Apache-2.0 | 29 / 81 | 0.00 | new skill, own words; static checks and layout tests only | - | original; ADR 0107 | Team ANIMATION |

### Role session, 2026-12-22

The measure is `node scripts/skill-quality/measure.ts report` (body lines 38, 1 extra file, templated share 0.00, in-house). The Skill is new and written in its own words. Its script has tests on real git repositories. No lead has used it in a live session yet, and it has no evals.

| Skill | Loaded by | Provenance | Body lines / extra files | Templated share | Verdict | Priority | Inspiration | Slice |
|---|---|---|---|---|---|---|---|---|
| `role-session` | the lead, when the user asks to steer one specialist in a session of its own, or the job outlasts the lead's session | in-house, original MIT | 38 / 1 | 0.00 | new skill, own words; static checks and script tests only | - | original; [ADR 0111](../adr/0111-a-specialist-can-work-in-its-own-session.md) | Team LEADER OPTIMIZER |

### 3D Skills, 2026-12-31

The 3D designer moved into this Bundle ([ADR 0149](../adr/0149-3d-production-belongs-to-the-agency.md)), so their four Skills belong to this audit; the Bundle declares 89 Skills now. The measure is `node scripts/skill-quality/measure.ts report`. The templated share is 0.00, because the frozen corpus does not hold this frame. But 8 sentences and lines are the same in all four Skills (triggers, edge cases, checklist), so the frame says little about the single Skill; the scripts, the contract pages and the stage cards carry the substance.

Evidence: in the live tries of 2026-11-07 the 3D designer opened all four Skills and used their helpers, alone ([web try](2026-11-07-3d-eval1-web-r4.md)) and with the lead ([hand-off try](2026-11-07-3d-eval2b-session-audit.md)). Later additions (the ComfyUI stages 1 to 3, the Poly Haven fetch and the 3D Builds converter) were not part of those tries, and nothing was tried live after the move. The evals in the Skill folders are prepared, not run.

| Skill | Loaded by | Provenance | Body lines / extra files | Templated share | Verdict | Priority | Inspiration | Slice |
|---|---|---|---|---|---|---|---|---|
| `3d-design-direction` | Arda, for the direction of an accepted 3D brief | in-house, original MIT | 13 / 11 | 0.00 | keep; later rewrite the shared frame into its own triggers and checks | P3 | original | ADR 0149 |
| `threejs-scene-production` | Arda, for a local Three.js viewer, still or turntable | in-house, original MIT | 15 / 11 | 0.00 | keep; later rewrite the shared frame into its own triggers and checks | P3 | original | ADR 0149 |
| `3d-asset-review` | Arda, before a GLB is delivered or rendered | in-house, original MIT | 14 / 5 | 0.00 | keep; later rewrite the shared frame into its own triggers and checks | P3 | original | ADR 0149 |
| `workflow-agency-3d-production` | Chris and Arda, for the stages of a 3D job | in-house, original MIT | 42 / 6 | 0.00 | keep; the phases and stage cards are its own, the frame above them is shared | P3 | original | ADR 0149 |
