# Human review gate

Plan 053 D18 requires a legal-advice boundary and a human decision before any signing, acceptance or redline delivery. Use the following table to check the report by hand when a shell is unavailable.

| Check | Purpose under D18 |
|---|---|
| Match the opening banner below as the first non-empty line. | The reader sees the purpose and limits before any findings. |
| Match the human-review heading and put that section at the end of the report. | The reader can find the required next action after the analysis. |
| Match the Reviewer line. | The named reviewer must be qualified in the jurisdiction that governs the contract. |
| Match the pending Status line. | The draft records that review is outstanding and prevents acting on the draft as a sign-off. The user's lawyer owns the status change. |
| Match the Decisions line and include at least one indented or following bullet that names a concrete decision. | Counsel receives a specific question to resolve. |
| Scan the full report for the phrases `safe to sign`, `approved by legal` and `status: reviewed`, regardless of case. | A sign-off claim anywhere defeats the review gate. |

Exact banner

```markdown
> **Not legal advice.** This is a structured review to prepare a qualified lawyer's review; it is not legal advice and creates no lawyer-client relationship.
```

Exact section structure with a sample decision to replace

```markdown
## Human review required
- Reviewer: a qualified lawyer admitted where the contract's governing law applies
- Status: NOT REVIEWED. Do not sign, accept or send redlines before this review.
- Decisions for the reviewer:
  - Decide whether incident response costs should sit outside the general liability cap.
```

| Checker exit code | Meaning |
|---|---|
| 0 | The banner, required section fields and decision bullet passed the format check. Counsel's review is still pending. |
| 1 | A required item is missing or out of order, or a sign-off claim was found. Read the diagnostic lines, correct the draft and rerun. |
| 2 | The command requires exactly one readable Markdown file. Supply the report path and rerun. |

The checker tests structure and the listed phrases. Check by reading that the section closes the report, the decisions are concrete, and the findings contain no legal opinion.
