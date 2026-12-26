# ADR 0128: Compare results with and without a Skill

- **Status**: Proposed, 2026-12-26. The maintainer asked for the Skill; this record is reviewed with its pull request.
- **Builds on**: [ADR 0048](0048-agent-factory-quality-and-contributor-tooling.md) (quality evidence beside deterministic gates).

## Context

Skills carry `evals/`, and nothing showed whether a Skill changes the results. Claude Code has `claude plugin eval`, which runs cases with and without a plugin.

## Decision

1. A contributor-only Skill, `skill-host-eval`, in the `agent-factory` Bundle. The lead reads it on request; it is Claude Code only.
2. **A claim** needs at least 3 runs per arm in every case and an exact one-sided test, stratified by case, at p 0.05 or less. A script gives the verdict: better with, better without, no difference shown, too few runs or cannot tell.
3. A use check names the Skill. A comparison in which the Skill was not used says nothing about it.
4. **A blind reader** judges the shuffled, unlabeled answers before any grade is opened.
5. Work a Skill hands to another Skill is tested with that Skill brought along, or named as missing.

## What the first use showed

One comparison of `slo-error-budget-setup` (Claude Code 2.1.358, Windows, 3 tasks, 3 runs per arm, Sonnet): no difference shown, 9 of 9 with the Skill and 8 of 9 without. A blind reader ranked the three setup answers without the Skill above the three with it: the Skill hands its queries to a catalog that was not in the run, and the criteria did not ask for queries. Points 4 and 5 come from this.

## Consequences and open points

- Each comparison spends sessions on the person's own account.
- The method was not followed from start to end in its present form, and bringing a second Skill along was not tried.
- Known small points: one sentence in the reference says "the script" where it means the verdict step; `aggregate-result.json` also holds grades and is not named among the files to leave closed; a refused blind packet has no named next step.
