---
name: skill-host-eval
description: "Use when somebody asks whether a Skill helps, asks to test or compare a Skill on Claude Code, or before a Skill is called useful. Trigger phrases: does this skill help, test this skill, compare with and without the skill, is this skill worth keeping. Skip reviewing a draft by reading (evaluate-artifact), writing a Skill, and hosts other than Claude Code."
metadata:
  author: agents-united
  version: "1.0.0"
  license: MIT
---

# Skill Host Eval

## Overview & Purpose
Find out on Claude Code whether one Skill changes the results. Run the same small tasks with and without it, let a separate model call grade them, and report what the runs show, including "worse" and "no difference shown".

## Execution Triggers
A contributor or the agent-factory lead wants evidence that a Skill helps, or wants to compare it, before calling it useful. To judge a draft by reading it, use evaluate-artifact.

## Input/Output Requirements
Needed: the Skill folder, the tasks or its `evals/evals.json`, the runs per arm, the model and the judge model, and a yes from the person before any run.

Output: the verdict line first, then the whole verdict output unchanged, number of runs, model, judge model, Claude Code version, the folder of the result file, the tool limit, any eval left out, any handed-off work that was missing, every Skill brought along, with the statement that the verdict is about both together against neither, the blind reader's opinion beside the verdict with every disagreement, every earlier comparison of this Skill with its verdict (unchanged repeats too), what was not checked, and one reading per arm of at least one failed and one passed answer from the traces (say so if an arm has none).

The verdict is one of: BETTER WITH THE SKILL, BETTER WITHOUT THE SKILL, NO DIFFERENCE SHOWN, TOO FEW RUNS, CANNOT TELL.

## Step-by-Step Runbook
1. Read [the command facts](references/claude-code.md) and [the run-count rule](references/run-count.md).
2. Read the Skill under test. If it holds hooks, scripts or commands nobody has read, read them now. `--trust-plugin` is only for a Skill the person running it trusts.
3. Before writing tasks, check the tool limit and handed-off work (command facts). Say before the run what cannot be tested or is missing. Pick only tasks answerable with Read, Glob, Grep and Skill, or report CANNOT TELL.
4. Write the tasks and criteria before the first run, and fix the number of runs. A claim needs at least 3 runs per arm in every case; recommend at least 3 cases of 3 runs. From existing evals, take only requests where the Skill is meant to be used (no skip or near-miss cases), and rewrite each `expected_output` as PASS and FAIL conditions about what the user needs, including work the Skill hands elsewhere, without the Skill's format or wording.
5. Build a new throwaway folder outside the repository with a copy of the Skill (without its `evals/`). Never edit the Skill under test. Give every case a use check that names the Skill with `input_match`.
6. Say how many sessions will run (2 x cases x runs, plus one if the blind reader is a session) and judge calls (3 x llm graders per case x 2 x cases x runs, by the official page), that they use the person's own Claude account, and wait for a yes.
7. Run the command with `--no-publish` and `--keep-temp`, giving no shell to the tasks.
8. Get a blind reader (command facts). Build its packet:

   ```
   node "${CLAUDE_SKILL_DIR}/scripts/blind-pack.mjs" <result.json> <new-output-folder>
   ```

   Until the reader has answered, do not open `label-key.json`, the result file or `report.html`, run `verdict.mjs` or read grades. If no reader can be had, say why in the report, state that no blind reading was done, and then continue with step 9.
9. Get the verdict from the result file, not the exit code:

   ```
   node "${CLAUDE_SKILL_DIR}/scripts/verdict.mjs" <result.json>
   ```

   Without a shell, apply the rule in the reference by hand to a result file somebody else produced, and say you did.
10. Read the traces and copy the quoted answers into the report. Then remove only this result file's kept folders (command facts).
11. Report, and hand off the decision about the Skill to the person who asked.

## Code & Config Exemplars
The [command facts](references/claude-code.md) hold a worked example of the folder, one case and the command. The [run-count rule](references/run-count.md) works the numbers: with one case and 3 runs per arm, only 3 of 3 against 0 of 3 counts.

## Edge Cases & Error Recovery
- No with-arm run of a case passed the use check, or a case has none that names the Skill: CANNOT TELL. A tie with an unused Skill says nothing about the Skill.
- Partial result, a run with an error or aborted, or skipped graders: CANNOT TELL. Name the reason; do not drop the run.
- Every run passed, or every run failed, in both arms: the tasks cannot separate the arms. Say so. Harder tasks make a new comparison.
- The Skill was used but did worse: suspect the judge first and read the answers.
- If you disagree with a grade, report your reading beside it; never change a grade.

Anti-patterns:
- Repeating a comparison and reporting only one.
- Changing a case, a criterion or the run count after seeing results, or adding runs until the test passes.
- Reading "no difference shown" as "the same", or hiding a result that is worse with the Skill.
- Claiming a blind judge: it was not checked whether the judge can tell the arms apart.
- Extending a result to other tasks, models, judges or Claude Code versions.

## Verification Checklist
- Tasks and criteria are unchanged since the first run.
- The evidence is kept: the result file and its folder, and the verdict output.
- Run counts come from the entries of each arm, not from `runsPerCase`.
- A worse or no-difference result is stated as plainly as a good one.
- No price or cost figure appears, and nothing was downloaded, installed, published or committed.
