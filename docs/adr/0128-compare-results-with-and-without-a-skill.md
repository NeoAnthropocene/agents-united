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
- Bringing a second Skill along was not tried, and the latest additions to the reference were not followed in a run.
- An agent of the team that tried the bundle, which had not written the Skill, followed it with `market-sizing-tam-sam-som` and got CANNOT TELL, because no run of one task used the Skill.
- Known small points in the reference: the criteria check does not say that a criterion for something the user needs stays even where the Skill says otherwise; the reader command does not name its shell (it was run in Git Bash, and PowerShell does not take `<`).
