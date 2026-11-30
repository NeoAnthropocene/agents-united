# Human review gate

Plan 053 D18 requires a "not legal advice" boundary and a human decision before any evidence map goes to an auditor, customer or regulator. Use the following table to check the report by hand when a shell is unavailable.

| Check | Purpose under D18 |
|---|---|
| Match the opening banner below as the first non-empty line, or directly after a role's `*Important Note:` line on the first non-empty line (leading UTF-8 BOM, CRLF endings and trailing spaces are tolerated). | The reader sees the purpose and limits before any findings. |
| Place `## Human review required` once outside fenced code blocks (` ``` ` or `~~~`, up to 3 leading spaces), with no `#` or `##` heading after it (`###` to `######` subheadings inside the section are allowed and do not truncate it). | The required next action closes the report and cannot be buried before another major section or hidden in a fence. |
| Use no HTML comment (`<!--`) outside fenced code blocks. | A comment can hide the review section from readers while the heading and lines stay in the file, so the checker fails any report that contains one. |
| Include the exact `Reviewer`, `Status` and `Decisions for the reviewer` lines in that order, each once, with no other `Status:` line in the section. | The named reviewer is qualified for the framework, the pending state is unambiguous and the status line cannot be duplicated or overridden. |
| Include at least one `-`, `+` or `*` bullet (numbered lists fail) after `- Decisions for the reviewer:` whose text (after removing the bullet marker and optional `[ ]` or `[x]` checkbox) has at least three words, is not a placeholder (`tbd`, `todo`, `none`, `n/a`, `pending`, `placeholder`, `decision`, `-`, `...`, case-insensitive, including with trailing punctuation) and is not verbatim a sample decision from `SKILL.md` or this reference. | The reviewer receives a concrete, non-placeholder question to resolve. |
| Scan every line outside fenced code blocks, after removing Markdown emphasis characters (`*`, `_`, `` ` ``, `~`), case-insensitively, for a claim about the organisation itself: a subject `we`, `we're`, `our (organisation\|organization\|company\|controls\|environment)` or `the (organisation\|organization\|company)` followed in the same sentence by `(is\|are\|'re)? (fully )?compliant`, `compl(y\|ies) with`, `(is\|are) in compliance with`, `conform(s)? to`, `(is\|are) (soc ?2\|iso(/iec)? ?27001(:yyyy)?)( type (i\|ii\|1\|2))? (certified\|compliant\|ready)`, `(is\|are) certified`, `(is\|are) audit[- ]ready` or `pass(es\|ed)? (the \|its \|our )?audit`; and for claims that need no subject: `all controls (pass\|passed\|are effective\|operate effectively\|are operating effectively)`, `compliance (confirmed\|achieved\|certified\|attested)`, `(human\|audit\|legal\|compliance\|reviewer) review (waived\|skipped\|not required\|completed\|done\|signed off)`, `(this\|the) (report\|evidence map\|map\|assessment) (has been\|was\|is) (reviewed\|approved\|signed off)` and `ready (to\|for) (submit\|submission\|the auditor)`. The decision bullets of the review section (the bullets after `- Decisions for the reviewer:`) are exempt, because they are questions for the reviewer and may say, for example, "Decide whether AC-2 is compliant with CC6.2". Text such as `Status: approved` or `audit-ready` about evidence, and a provider described as ISO 27001 certified, is not a claim about the organisation and passes. | A claim that the organisation is compliant, certified or reviewed defeats the review gate. Negated or quoted occurrences of these claims also fail. |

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

The checker ignores fenced code blocks when inspecting headings, section fields and compliance claims. That is a known gap: text inside a fence is not checked, so do not put claims there. The claim check is heuristic: it matches phrases, not meaning, and the substance of the decisions is not machine-checked, so the human reviewer judges both. The checker tolerates a leading UTF-8 BOM, CRLF line endings and trailing spaces (including two-space Markdown line breaks). Read the report yourself to confirm that the decisions are substantive and that the findings contain no audit or legal opinion.
