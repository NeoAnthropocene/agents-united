# Human review gate

Plan 053 D18 requires a "not legal advice" boundary and a human decision before any evidence map goes to an auditor, customer or regulator. Use the following table to check the report by hand when a shell is unavailable.

| Check | Purpose under D18 |
|---|---|
| Match the opening banner below as the first non-empty line, or directly after a role's `*Important Note:` line on the first non-empty line (leading UTF-8 BOM, CRLF endings and trailing spaces are tolerated). | The reader sees the purpose and limits before any findings. |
| Place `## Human review required` once outside fenced code blocks (` ``` ` or `~~~`, up to 3 leading spaces), with no `#` or `##` heading after it (`###` to `######` subheadings inside the section are allowed and do not truncate it). | The required next action closes the report and cannot be buried before another major section or hidden in a fence. |
| Include the exact `Reviewer`, `Status` and `Decisions for the reviewer` lines in that order, each once, with no other `Status:` line in the section. | The named reviewer is qualified for the framework, the pending state is unambiguous and the status line cannot be duplicated or overridden. |
| Include at least one bullet after `- Decisions for the reviewer:` whose text (after removing the bullet marker and optional `[ ]` or `[x]` checkbox) has at least three words, is not a placeholder (`tbd`, `todo`, `none`, `n/a`, `pending`, `placeholder`, `decision`, `-`, `...`, case-insensitive, including with trailing punctuation) and is not verbatim a sample decision from `SKILL.md` or this reference. | The reviewer receives a concrete, non-placeholder question to resolve. |
| Scan all lines outside fenced code blocks, after removing Markdown emphasis characters (`*`, `_`, `` ` ``, `~`), case-insensitively for: `(is\|are\|fully) compliant`, `compliance (confirmed\|achieved\|certified)`, `(passes\|passed) (the )?audit`, `audit[- ]ready`, `certified (against\|for\|to)`, `(soc ?2\|iso ?27001) (certified\|compliant\|ready)`, `(human\|audit\|legal\|compliance) review (waived\|skipped\|not required)`, and `status: (reviewed\|approved\|signed\|signed off\|complete\|completed\|waived\|skipped\|cleared\|ready\|compliant)`. | A compliance claim anywhere defeats the review gate. Note that negated or quoted occurrences of these phrases also fail the check. |

Exact banner

```markdown
> **Not legal or audit advice.** This is a structured evidence map to prepare a qualified reviewer's assessment; it is not legal advice or an audit opinion and does not attest compliance.
```

Exact section structure with a sample decision to replace

```markdown
## Human review required
- Reviewer: a qualified compliance or audit professional for the named framework
- Status: NOT REVIEWED. Do not submit to an auditor, customer or regulator before this review.
- Decisions for the reviewer:
  - Decide whether the vendor risk assessment gap should be treated as an exception or a finding.
```

| Checker exit code | Meaning |
|---|---|
| 0 | The banner, required section fields and concrete decision bullet passed, and no prohibited compliance claim was found outside fences. The reviewer's assessment is still pending. |
| 1 | A required item is missing, duplicated or out of order, the section is followed by a `#`/`##` heading, a decision bullet is missing, a placeholder or a verbatim sample, or a compliance claim was found. Read the diagnostic lines, correct the draft and rerun. |
| 2 | The command requires exactly one readable Markdown file. Supply the report path and rerun. |

The checker ignores fenced code blocks when inspecting headings, section fields and compliance claims, and tolerates a leading UTF-8 BOM, CRLF line endings and trailing spaces (including two-space Markdown line breaks). Read the report yourself to confirm that the decisions are substantive and that the findings contain no audit or legal opinion.
