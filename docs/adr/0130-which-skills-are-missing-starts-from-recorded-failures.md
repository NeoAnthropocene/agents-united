# ADR 0130: "Which Skills are missing?" starts from recorded failures

- **Status**: Proposed, 2026-12-26. The maintainer asked for the step; this record is reviewed with its pull request.
- **Builds on**: [ADR 0080](0080-factory-maintainer-workbench.md) (the factory as a workbench) and [ADR 0128](0128-compare-results-with-and-without-a-skill.md) (comparison with and without a Skill).

## Context

In one trial of the `agent-factory` Bundle the lead was asked which Skills the repository misses. It named four, all from what the roles promise and from old backlog lines. Asked what goes wrong today, it found no recorded failure for any of the four, dropped two and named another one that rested on real cases.

## Decision

1. The lead answers from a new reference of `coordinate-artifact`, `references/skill-gaps.md`. No new Skill, worker, tool or tool grant.
2. It looks for recorded failures first, in a bounded list of places, and opens each cited place before it names it. What the roles promise comes second.
3. Each idea gets one evidence level. **A**: a recorded failure, or work done by hand more than once. **B**: a role or Bundle promises the work and no Skill holds a method. **C**: only an idea. A is offered as "build" or "repair", B as "test first", C is listed as left out.
4. It looks for what already does the job: our Skills, the external catalogue, the Host's own commands.
5. The answer has at most four rows, or is "none", and then the lead stops. The maintainer chooses.
6. A pull request text says when nobody but its author read the branch's wiring (role text, tests, ADR, counts, Bundle entry). In the trial the reviews of the drafting routes did not read it, and an outside reader found faults there.

## What the live test showed

Claude Code 2.1.358, headless, Sonnet, two small made-up repositories, three runs each with and without the new text, the pass rule written before the first run. The text was corrected once after a review, and all runs were repeated. Counts below are from the repeat; the first round gave the same picture, except that its reader also failed the three answers without the text in the second case, for offering small edits to existing Skills.

- **One recorded failure and one role promise without a method**: with the text 3 of 3 passed, without it 0 of 3. All six answers put the recorded failure first. The difference is the promise: with the text it was "test first", without it the promise was offered as another Skill to write, or the record's file was not named.
- **Nothing missing**: 3 of 3 and 3 of 3. All answers said "none".

This is just at the limit of a claim (p = 0.05) and depends on a strict reading of the rule: read loosely, the answers without the text pass too. A reader without labels could tell the two kinds of answer apart by their form, and found the answers without the text more useful where nothing was missing, because they named small gaps inside existing Skills. The step does not look for those.

## Consequences and open points

- Records only show failures that somebody wrote down. "None" means none found in what was read, and the answer says so.
- The rule is prose. No script checks that the lead opened a cited place.
- Not tried: a large repository, a real `gh` read, work that a Host command already does, and more than one recorded failure.
- The search limits (30 opened hits, 50 issues and pull requests, 50 review comments, 200 commits) are a first guess.
