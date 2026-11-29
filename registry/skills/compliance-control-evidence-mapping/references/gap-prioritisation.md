# Gap prioritisation

Rank every Partial or Missing row. Order by audit impact first, then effort to close.

| Rank by | Guidance |
|---|---|
| Audit impact | High: the control covers a requirement the audit scope names and has no evidence in the period. Medium: partial or stale evidence for an in-scope requirement. Low: supporting evidence, or a requirement outside the stated scope. |
| Effort | Small: one export or screenshot from a named owner. Medium: a recurring record has to be reconstructed from source systems. Large: the control itself has to be built or operated for the period. |
| Time left | An item that cannot be produced inside the audit period needs a note for the reviewer, not a back-dated record. |

Rules:

- Within the same impact, list Small effort first, so quick wins on important requirements lead.
- State the reason for each rank next to it. An unranked gap says "unranked, needs audit scope".
- Never back-date or reconstruct evidence to close a gap; flag it for the reviewer.
- When a gap is a vulnerability (an unpatched system, an open finding), do not guess a severity. Use the `external-skill-catalog` Skill to fetch the `trailofbits/cvss-scoring` entry (security domain) and follow that Skill's agreement, licence and pin rules; until scored, write "severity not scored".
- Whether a gap is a deficiency or an exception is the reviewer's call; list it as a decision.
