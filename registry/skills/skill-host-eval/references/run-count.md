# The run-count rule

Read this before fixing the number of runs, and to reach a verdict without a shell.

## What a claim needs

- One run per arm is a smoke test and supports no claim.
- A claim needs at least 3 runs per arm in every case, and the test below must pass. Recommend at least 3 cases of 3 runs.
- A claim holds only for those tasks, that model, that judge and that Claude Code version.
- "No difference shown" never means "the same".

## Verdict order

Take the first that applies. The words and the use check below are for a comparison with and without a Skill. For an old and a new text, "with" is the new text and "without" the old one, and [the old and new text reference](old-new-text.md) replaces the use check.

1. CANNOT TELL: the result is partial; a run has a non-null `error`, an `aborted` field or `skippedPaidGraders` true; a case has no use check; the use checks name different Skills; or in some case no with-arm run passed the use check.
2. TOO FEW RUNS: any arm of any case has under 3 runs.
3. BETTER WITH THE SKILL: p <= 0.05 towards the with arm.
4. BETTER WITHOUT THE SKILL: p <= 0.05 towards the without arm.
5. NO DIFFERENCE SHOWN.

A use check is a grader with `type` `tool_used`, `config.tool` `Skill`, `config.max` not 0, and `config.input_match` exactly this text, where NAME is one Skill name of letters, digits, `-` or `_`:

```
"skill"\s*:\s*"(?:[\w-]+:)?NAME"
```

A `tool_used` grader without `input_match` counts a call of any Skill, so it is not a use check. A run passed the use check when that grader has `passed` true.

Whatever the total says, list every case where one arm passed more often than the other.

## The test

An exact one-sided test, stratified by case, checked in each direction. Keep each case's total passes and runs per arm fixed, and count all ways to place those passes in the two arms. p is the share of placements whose with-arm pass total, summed over cases, is at least the observed one (for "without": at most). Exactly 0.05 passes. Because both directions are checked, chance alone can produce one of the two "better" verdicts more often than 1 in 20, up to about 1 in 10.

For one case with n runs per arm and K passes in both arms together, the number of placements with x passes in the with arm is C(K, x) x C(2n - K, n - x), out of C(2n, n).

## Worked numbers, one case

| Runs per arm | With against without | Passes the test |
| --- | --- | --- |
| 3 | 3 against 0 | yes (p = 0.05); no other split does |
| 5 | 5 against 1 | yes |
| 5 | 4 against 0 | yes |
| 5 | 5 against 2 | no |
| 10 | 9 against 4 | yes |
| 10 | 8 against 5 | no |

The same numbers with the arms swapped decide "better without".

## Worked numbers, two cases

Each case: 3 runs per arm, 3 passes with, 1 without (K = 4). Placements per case out of 20: x = 1 has 4, x = 2 has 12, x = 3 has 4. The observed total is 6, reached only by 3 and 3: 4 x 4 = 16 of 400, p = 0.04. It passes, although one such case alone (p = 0.2) does not.

For more cases, multiply the counts of every combination whose total is at least the observed one and add them; for "better without", add the combinations whose total is at most the observed one. Then divide the sum by the product of C(2n, n) over all cases. If you cannot finish the count, say the test was not computed and claim nothing.
