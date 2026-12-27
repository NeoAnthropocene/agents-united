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
5. The lead works out what went wrong from the records and never asks the maintainer or the author of an issue, who will not remember it. For the same reason the GitHub Skill proposal form gets no question about it.
6. The answer has at most four rows, or is "none", and then the lead stops. The maintainer chooses.
7. A pull request text says when nobody but its author read the branch's wiring (role text, tests, ADR, counts, Bundle entry). In the trial the reviews of the drafting routes did not read it, and an outside reader found faults there.

## What the live test showed

Claude Code 2.1.358, headless, Sonnet, two small made-up repositories, three runs each with and without the new text, a written pass rule, a reader without labels. Three rounds of 12 runs; a text change always repeated all 12. Strict counts:

| Round | One recorded failure and one unproven promise: with / without | Nothing missing: with / without |
| --- | --- | --- |
| 1, first text | 3 of 3 / 0 of 3 | 3 of 3 / 0 of 3 (small edits to existing Skills counted as offers) |
| 2, corrected text | 3 of 3 / 0 of 3 | 3 of 3 / 3 of 3 |
| 3, with "Noticed", rule extended first | 1 of 3 / 0 of 3 | 0 of 3 / 0 of 3 |

- **What the text changes:** the unproven promise is "test first" in 9 of 9 runs. Without the text it was offered as another Skill to write in 8 of 9. The answer also says what was not read.
- **What it does not change:** all 18 answers to the first case put the recorded failure first, and all 18 to the second said that nothing is missing.
- **Round 3, strictly, shows no difference.** All five failures with the text have one cause: the rule asks each "Noticed" item for its file, and an item about a whole folder named only the folder. If a folder counts, all six pass. The text now asks for "its file or folder"; that wording came after round 3 and was not run again. The failures without the text are the promise, and in the second case conditional ideas for new Skills.
- The results depend on how strictly the rule is read. Read loosely, nearly all answers pass and no difference is left. The readers could tell the two kinds of answer apart by their form.
- **"Noticed" was added** because the readers of rounds 1 and 2 found the answers without the text more useful when nothing was missing: they named small gaps in existing Skills. In round 3 the line held one to three true observations in 6 of 6 runs and never a new Skill. The reader still ranked two of the three answers with the text last in that case.

**On this repository, 2026-12-27.** Two further headless Sonnet runs of the final text on a copy of this repository, with the plain question. Both used the filtered `gh` call, opened pull requests and records, asked nobody what went wrong and changed no file. Both put the same finding first: comparing the old and the new text of a role was done by hand several times, and `skill-host-eval` compares only with and without a Skill. One run offered a second Skill, the other did not. Both said what they had not read; one had skipped the roles' promises. There was no run without the text and no blind reader.

## Consequences and open points

- Records only show failures that somebody wrote down. "None" means none found in what was read, and the answer says so.
- The rule is prose. No script checks that the lead opened a cited place.
- Not tried: work that a Host command already does, and a repository with real issues from users.
- The two `gh` calls were run by hand on this repository on 2026-12-27. The bare issue call returned 366 KB for 50 entries, more than a session can read; the text now filters it to titles and matching lines, about 7 KB. The repository had no issue and no review comment then, so its pull request texts are the only such source.
- The search limits (30 opened hits, 50 issues and pull requests, 50 review comments, 200 commits) are a first guess.
