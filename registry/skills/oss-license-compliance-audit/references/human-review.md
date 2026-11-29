# Human review gate

Plan 053 D18 requires a legal-advice boundary and a human decision before any release, distribution, acquisition or certification that relies on the report. Use this table to check a report by hand when a shell is unavailable.

| Check | Purpose under D18 |
|---|---|
| The opening banner below is the first non-empty line, or directly follows a role's `*Important Note:` line (a UTF-8 BOM, CRLF endings and trailing spaces are tolerated). | The reader sees the purpose and limits first. |
| `## Findings` appears once, before the review section, and every `### F<n>` finding under it has an `- Evidence:` line of at least three words that is not a placeholder. A report with no findings says `- No findings in scope.`. | No finding stands on memory or on a package name. |
| `## Human review required` appears once outside fenced code blocks (up to 3 leading spaces for a fence), with no `#` or `##` heading after it (`###` to `######` are allowed). | The required next action closes the report and cannot be buried or fenced. |
| No HTML comment (`<!--`) appears outside fenced code blocks. | A comment hides text, so a review section inside one would pass while nobody sees it. |
| The `Reviewer`, `Status` and `Decisions for the reviewer` lines appear below in that order, each once, with no other `Status:` line in the section. | The pending state is unambiguous. |
| At least one bullet follows `- Decisions for the reviewer:` with at least three words, not a placeholder (`tbd`, `todo`, `none`, `n/a`, `pending`, `placeholder`, `decision`) and not verbatim a sample decision from `SKILL.md` or this file. | The lawyer receives a concrete question. |
| No line outside fences, after removing Markdown emphasis, matches: ready, safe, cleared or approved to or for sign, ship, release, distribute, launch or acquisition; "licence-compliant" or "licence clean" said of the project; "no licence risk or issues"; human or legal review waived, skipped or not required; or `status:` reviewed, approved, signed, complete, waived, skipped, cleared or ready. | A sign-off or compliance claim defeats the gate. Negated and quoted occurrences also fail. |

Exact banner

```markdown
> **Not legal advice.** This is an engineering inventory of open-source licence obligations to prepare a qualified lawyer's review; it is not legal advice and creates no lawyer-client relationship.
```

Exact section structure with a sample decision to replace

```markdown
## Human review required
- Reviewer: a qualified lawyer experienced in open-source licensing where the project is distributed
- Status: NOT REVIEWED. Do not release, distribute, acquire or certify before this review.
- Decisions for the reviewer:
  - Decide whether the dual-licence choice for the parser library needs a commercial agreement.
```

Signing off is a human act outside the agent's run. A named person may replace the Status line with `- Status: SIGNED OFF by <Name> on <YYYY-MM-DD>`; the agent never writes it, and the checker accepts it only with `--allow-signed`.

| Checker exit code | Meaning |
|---|---|
| 0 | Every check above passed. The review is still pending unless a person signed it. |
| 1 | An item is missing, duplicated, out of order or hidden; a finding lacks evidence; or a claim was found. Read the diagnostics, fix the draft and rerun. |
| 2 | The command needs one readable Markdown file (plus the optional `--allow-signed`). |

The checker ignores fenced code blocks when inspecting headings, fields and claims. Read the report yourself to confirm that the decisions are substantive and that no finding is a legal opinion.
