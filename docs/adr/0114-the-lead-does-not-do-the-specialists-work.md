# 0114: The lead does not do the specialist's work

- **Status**: Proposed
- **Date**: 2026-12-23
- **Related**: ADR 0014 (planning loop, self-execution rule), ADR 0110 (nothing goes out without a yes)

## Context

ADR 0014 says: "The coordinator completes specialist work in the main session only if (a) the `subagent_*` tools are genuinely absent from the runtime, or (b) the task is trivial (single-file read, one-line answer, formatting). Never as a convenience or speed choice."

The leads had drifted from it. When the user declined an installation, most of them did the missing slice themselves, in several wordings. The security lead scanned and then ordered the same scans, the architecture lead wrote contracts and schemas and then delegated them, and the marketing lead wrote the strategy that the growth strategist owns. No text gave a reason for it.

## Decision

1. A lead sets the scope, the order and the acceptance. A task stands with the lead or with a specialist, never with both.
2. The two cases of ADR 0014 stay, and so does the short path for a small job.
3. A declined installation is not a third case. The lead may write a specification of the missing slice, and the report names the slice as not done. If the user then asks the lead in their own words to do it, that is the user's choice. Every lead has this in one wording.
4. The security lead checks a report by opening the lines that its findings cite: all for High and above, and for every finding whose severity or truth the specialist left open. It does not read the project again.
5. A check that nobody made is a gap, and the report names it. The lead closes it only when the specialist's tools cannot do it, which is case (a) of ADR 0014, and says who checked. A refused permission is not worked round. The brief of the security lead asks the specialist for one numbered list `Not checked or open`, with a reason for each item. The lead copies that list into its report with the same numbers and may add a remark, so a dropped item shows as a missing number.
6. The deep research specialist writes to `docs/research/notes/`, the lead's report goes to `docs/research/`. The lead may open a cited source to check a quotation or a figure.
7. The security lead writes `SECURITY.md` only when the user asks for it or accepts it by name in the plan. A general go-ahead does not order the file. Otherwise the findings are in the answer.

## Consequences

- A user who declines an installation gets less: a specification and a named gap instead of a best effort by the lead.
- Point 4 rests on one recorded audit. All 16 findings came from the specialist. The lead's second reading of the whole service added none and changed one severity, from the one line that the finding cited.
- A second audit with these rules, same request and same service, found all four planted faults again, and the lead left a refused check open instead of trying another way. The lead opened eight files, as before, two of them cited by no finding. In a project this small the findings cite nearly every file, and comparing the report with the scope can need a file that no finding cites. So this project cannot show whether point 4 saves reading, and the saving is not shown. The specialist named the missing database schema only as not checked, and the lead left that out of its report; a rule that no item may be dropped came from that.
- A third audit, with that sentence, found all four planted faults and carried most of the open items over, the database schema among them. It still left some out: a remark on the README, the dependency source that nobody reviewed, whether the key is live, and a missing task number. So that rule did not hold, and the numbered list of point 5 takes its place. In this run the lead also read the whole service before it delegated, and it wrote `SECURITY.md`, which nobody had asked for. Point 7 comes from that. One run each is an example, not a proof.
- A fourth audit, before the numbered list and point 7, used a larger service: 53 source files, seven planted faults of different kinds. The specialist read all 53 and found all seven. The lead opened no source file before it delegated and 14 after the report (26%): 12 that the findings cite and two that they do not. 29 files were cited by no finding. So point 4 held in a project of this size, and no further rule on reading is needed. The lead carried over all the open items of the specialist, and wrote no file.
- A fifth audit of the larger service, with the numbered list and point 7, found all seven faults again. The report held all seven open items under the same numbers, and the lead wrote no `SECURITY.md`. The list can show that an item is missing; it cannot stop a lead from dropping one.
- The base files of the business, design, digital agency, engineering and research leads held tasks of this kind in their phases too. Each of these tasks now stands in the delegation phase with its owner. Two readers on different models looked for them independently. The lead keeps the final check with the project's own commands, and the digital agency lead keeps its film steps, which come from live runs (ADR 0113). These base files are checked by the test suite and not tried live on any host.
