# ADR 0015: Planner-Orchestrator Mode for Tier-1 Domain Bundles

## Status

**Accepted** (2026-09-07). Implementation per [Plan 013](../../plans/013-planner-orchestrator-mode-for-domain-bundles.md) — 30 Tier-1 bundles adopted Planner-Orchestrator Mode via `planningLoop.mode: 'planner-orchestrator'`; 7 shared orchestrator prompts updated with mode-conditional prose; parallel `PlannerOrchestratorGatekeeper` eval suite deployed. Digital-agency migrated to explicit `mode: 'subagent-first'`. Extends — does not supersede — [ADR 0014](0014-subagent-first-planning-loop.md), which remains in force for Organization Bundles.

> Records the decision that Tier-1 Domain Bundles adopt a **Planner-Orchestrator Mode** — solo planning with the user (direct skill consultation, no specialist spawns), delegated execution — as the Tier-1 variant of the Subagent-First framework, replacing ADR 0014's deferred "rollout the digital-agency pattern to remaining bundles" intent.

## Context

ADR 0014 made Lead Orchestrators delegate to specialists *by default during planning* and landed the Planning Dialogue Loop (Phase 0 User Alignment → Phase 0.5 Sidekick Clarification → Phase 1 Specialist Council → Phase 2 Delegation Map) on `digital-agency`, explicitly deferring rollout to the remaining domain bundles pending eval and manual testing.

That deferral created a decision point: should the deferred rollout copy the digital-agency pattern verbatim, or should Tier-1 Domain Bundles get a different posture? Architectural analysis (grilling session, 2026-09-07) says the sidekick/council mechanism is **redundant by design** for Tier-1:

1. **Single discipline.** A Tier-1 bundle covers one domain (`software-engineering`, `growth-marketing`, `deep-research`, …). Its Lead Orchestrator *is* the domain expert; the sidekick mechanism exists to inject knowledge the coordinator lacks — cross-discipline knowledge — which a same-discipline specialist cannot add.
2. **Shared skill pool.** Skills in `bundles.json` are bundle-level, not agent-level. The orchestrator draws from exactly the same skill pool as its specialists, and Cline natively discovers the canonical `.agents/skills/` store in every session (ADR 0013) — so the orchestrator can consult any domain skill directly, at planning time, without a specialist spawn.
3. **Lean token footprint.** Tier-1's design goal (CONTEXT.md: Domain Bundle) is a lean, self-contained unit. Council rounds and sidekick spawns spend tokens on dialogue that, in a single-discipline bundle, reproduces what the orchestrator + skills already know.
4. **Small rosters.** Tier-1 bundles carry 2–5 same-discipline specialists whose workflows the orchestrator already coordinates in its own prompt (e.g. `orchestrator-engineering.md` Phase 4).

This is an *architectural judgment*, not a fix for an observed digital-agency failure — the digital-agency manual rounds (Plan 012, Step 8) passed, and that bundle keeps its pattern.

The risk to contain: ADR 0014's root cause analysis showed Flash-class orchestrators drift toward solo **execution** whenever policy language permits it. Allowing solo planning must not reopen solo execution.

## Decision

1. **Mode discriminator.** `BundleDefinition.planningLoop` gains a `mode: 'subagent-first' | 'planner-orchestrator'` field. `digital-agency` migrates to explicit `mode: 'subagent-first'` (no rendering change). All ~30 Tier-1 Domain Bundles adopt `mode: 'planner-orchestrator'`. Excluded bundles: `universal-orchestration`, `universal-skills`, `full`, `mock-organization-under-construction`, `digital-agency`.
2. **Planner-Orchestrator Policy** (rendered into the coordinator rule for planner-orchestrator bundles, replacing the soft self-execution escape hatch):
   - **Phase 0 — User Alignment, solo.** Socratic grilling (`/grill-me`, `/grill-with-docs`) run by the orchestrator alone, consulting bundle skills directly as needed.
   - **No Phase 0.5, no Phase 1.** No Planning Sidekicks, no Specialist Council. The orchestrator composes the delegation map solo from its own domain expertise and skill runbooks.
   - **Phase 2 — Delegation Map, solo-composed**, presented to the user before execution, exactly as in ADR 0014.
   - **Execution delegation is mandatory.** ADR 0014's self-execution rule applies unchanged at execution: the coordinator completes specialist work in the main session only if `subagent_*` tools are genuinely absent or the task is trivial.
3. **Planning Aid Boundary (estimate vs. deliverable).** During planning, the orchestrator may consult skills and reason to give **provisional answers and estimates**; any **concrete deliverable** — data analysis, code, assets, documents — is specialist work, deferred to the delegation map for subagent execution. This boundary is what prevents solo planning from regressing into solo execution.
4. **Schema semantics.** `budget` and `sidekicks` are subagent-first-mode fields: there is no inter-agent planning dialogue to bound in planner-orchestrator mode, so they are not declared and not rendered. Renderer branches on `mode`; `planner-orchestrator` must never emit sidekick, council, or consultation-budget sections.
5. **Renderer purity and regression guarantee.** `renderTeamManifest`, `renderCoordinatorRule`, and `renderConfiguredAgent` stay pure; all values flow from `BundleDefinition`. Bundles without a `planningLoop` block render byte-identical to today (regression tests required, same shape as Plan 012).
6. **Roster prompts unchanged.** Tier-1 roster subagents remain pure executors; their canonical markdown is untouched in this change.
7. **Cross-host honesty (inherited from ADR 0014).** The Planner-Orchestrator Policy is universal prose rendered on every host; the physical dispatch mechanism remains host-specific (`subagent_*` tools on Cline; UI agent switching / host workflows on Antigravity; inert `maxIterations` on hosts that ignore it — documented, not faked).

## Consequences

- ~30 Tier-1 domain bundles' always-active Cline coordinator rules change from the soft escape hatch ("delegate when available … otherwise complete the role in the main session") to the Planner-Orchestrator Policy; solo planning becomes sanctioned, solo execution does not.
- The eval harness gains planner-orchestrator criteria: no specialist spawn during the user planning phase, a delegation map presented before execution, deliverables dispatched to `subagent_*` agents, provisional-not-concrete answers during planning.
- `digital-agency` behavior is unchanged (explicit `subagent-first` mode); regression tests must prove byte-identical rendering for the migration.
- The Consultation Budget and its caps remain meaningful only for subagent-first bundles; planner-orchestrator bundles carry no planning-dialogue budget.
- Two canonical delegation postures now coexist, selected per bundle by mode: **Subagent-First** (Organization Bundles, cross-discipline) and **Planner-Orchestrator** (Tier-1 Domain Bundles, single-discipline). `CONTEXT.md` registers the new ubiquitous terms (Planner-Orchestrator Mode, Planning Aid Boundary) and scopes the Planning Dialogue Loop's Phase 0.5/1 to subagent-first mode.
- Future Organization Bundles (`venture-studio` and successors) default to `subagent-first`; future Tier-1 bundles default to `planner-orchestrator`.

## Amendment, 2026-12-22: the lead consults before it maps, and a short path for small jobs

**Status**: Accepted. The pass mark below is still open until the live runs. **Decided by**: the maintainer decided the short path (2026-12-22). The common start block, its limits, the start without a wait and the place of the line were decided by the orchestrator session that leads this work.

**What changed since 2026-09-07.** Decision 2 says that a Tier-1 lead plans alone, with no specialist. Plans 019, 022 and 024 later added a consultation of at least one specialist before the map, because leads that planned alone also took over the work or missed what a specialist sees. This ADR was not updated, so the rule and its record said different things.

**Decision.**

1. The lead still writes the plan and the map. Before the map it asks 1 to 3 installed specialists for advice, read-only. This is neither a Planning Sidekick nor a Specialist Council: there is no discussion between specialists and no Scope-of-Work Statement. It replaces the words "no specialist spawns" in Decision 2, and the word "solo" in the policy.
2. The limits are the same in every department lead: two questions for each specialist, two rounds, 1000 words for each answer. On Claude they stand in one generated block, "Before the first worker" (`src/core/native-start-block.ts`), and the Semantic Cores state the rule without the limits. The canonical leads, which serve the hosts without that block, state the rule with the limits.
3. A job with one result and one specialist takes the short path, which skips the consultation. Both conditions must hold. In doubt the normal path applies. There is no wait for a yes to a map: the user's own request is the acceptance, and the lead starts in the same turn. The first line of the report is "Short path: <the one result>, by <the one specialist>, checked by <the check>." A trivial thing that a lead's own rules let it do itself needs no such line. Everything else stays: the user's yes before outward steps, the checks and a short report.
4. On the normal path the lead starts when the user accepts the map. A user who has already said to go ahead without asking has accepted it; the lead shows the map and starts. That is not a yes to a push, a post, a mail or another step that goes out.
5. Decisions 3 (estimate or deliverable) to 7 stay as they are. `digital-agency` keeps ADR 0014.

**Pass mark.** On the engineering lead and one other lead, a one-line fix takes the short path and a normal feature still consults. If a normal feature takes the short path in a live run, the short path is taken out again.

**Consequences.** A small job costs one worker and not two. The risk is that a lead calls a larger job small. The list of jobs that are never on the short path limits this, and the first line of the report shows the user that the short path was taken.

**Why the line stands in the report.** The first wording asked for a one-line map before the start. In six live runs of small jobs, with three wordings, no lead wrote it: five started their specialist at once, and one made the trivial correction itself. One rule that is followed is better than one that is not.

## Second amendment of 2026-12-22: how workers are launched, briefed and reported

**Context.** No department lead said where its workers run or how a launch is named, and in a desktop run the maintainer could not tell that the lead was acting. Live records also show final reports that did not fit the record: fixed values "told to every teammate" when five of nine briefs lacked one, and a task reported open that was done.

**Decision.** Every Claude lead that starts a team, `digital-agency` included, carries one generated block, "Workers: launch, brief and report" (`src/core/native-workers-block.ts`). It says where the user sees the workers, names each launch by type and piece of work, keeps shared values in one block that every brief carries unchanged, and has the lead compare its claims with the task list, the briefs and the reports before the final report. The requests block gains one rule: a question that several specialists ask goes to the user once, when one answer settles it for all, and each asker gets the answer.

**Limits.** The universal lead starts no worker and the factory lead runs fixed jobs, so neither carries the block. A session of its own (the Skill `role-session`) keeps its own rule. Who plans is not touched.
