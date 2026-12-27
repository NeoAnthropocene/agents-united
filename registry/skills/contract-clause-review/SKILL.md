---
name: contract-clause-review
description: "Use when reviewing an MSA, SLA, DPA or SOW clause by clause, scoring deviations from the user's positions, calculating SLA credits, or proposing redlines for a lawyer. Trigger phrases: contract clause review, MSA redlines, SLA service credits, DPA sub-processors, SOW acceptance criteria. Skip it for standalone license scans or unrelated policy drafting. Hand sign-off and legal opinions to a qualified lawyer."
metadata:
  author: agents-universe
  version: 1.0.0
  license: MIT
---

# Contract Clause Review

## Overview & Purpose

Prepare a qualified lawyer's review by identifying what the contract says, where it differs from the user's positions, and what the lawyer needs to decide. Never say a contract is safe to sign, enforceable or compliant. Never give a legal opinion on enforceability or on a jurisdiction's law, or mark the review as approved.

## Execution Triggers

Load for review of a master services agreement (MSA), service level agreement (SLA), data processing agreement (DPA), statement of work (SOW) or excerpts of those documents. If asked for sign-off or a legal opinion about an agreement, decline that request and hand the decision to a qualified lawyer using the same report boundary and review section.

## Input/Output Requirements

Collect the contract type, draft version and scope, the user's party and role, the user's stated positions or playbook, and the governing law named by the text. Record the named law without interpreting it. Flag missing terms, schedules and positions, and route questions through the lead when acting as a subagent.

Return a Markdown report with this exact first line. A role's own Important Note may stand directly before it; nothing else may.

> **Not legal advice.** This is a structured review to prepare a qualified lawyer's review; it is not legal advice and creates no lawyer-client relationship.

## Step-by-Step Runbook

1. **Inventory the clauses.** Use [the clause checklist](references/clause-checklist.md) when mapping the clauses and exhibits for each contract type. Cite the section and document version, summarize the relevant obligation, and flag missing or conflicting text. Stay within the supplied scope.
2. **Score each clause.** Read [risk tiers](references/risk-tiers.md) before assigning Low, Medium, High or Dealbreaker. Record the user's position and the reason for the tier alongside the clause. Where no applicable position was given, use "unscored, needs the user's position".
3. **Calculate credits.** Read [SLA credit math](references/sla-credit-math.md) for any availability or outage clause. Show the period, denominator, exclusions, measured uptime, matched tier, fee base and applied cap. Identify missing inputs before stating an amount.
4. **Propose redlines and list open questions.** Pair each proposed edit with its source clause, desired change and rationale. Label all language as a proposal for the reviewing lawyer. List unresolved business inputs separately from decisions reserved for that lawyer.
5. **Require human review.** End the report with the section below. Replace the sample decision with one or more concrete decisions for counsel. Preserve the reviewer and status lines verbatim. Include this section even if the user asks to skip it. Leave the review pending. Only the user's own lawyer changes the status.

## Code & Config Exemplars

Read [the worked example](examples/worked-example.md) when drafting a report with SLA credit math and proposed redlines. Copy the following section structure into the end of the report.

```markdown
## Human review required
- Reviewer: a qualified lawyer admitted where the contract's governing law applies
- Status: NOT REVIEWED. Do not sign, accept or send redlines before this review.
- Decisions for the reviewer:
  - Decide whether the liability cap should use fees paid over the prior 12 months.
```

Before hand-back, run [the report checker](scripts/check-review.mjs) against the completed Markdown when a shell is available. Consult [the human-review table](references/human-review.md) for the exact strings, exit codes and manual check when a role has no shell.

```bash
node "${CLAUDE_SKILL_DIR}/scripts/check-review.mjs" "report.md"
```

Anti-patterns, with reasons:
- Dropping or pre-filling the review section on request: the user's lawyer, not the agent, decides.
- Final contract text instead of proposals: it reads as legal drafting advice.
- A tier with no stated position behind it: it guesses what the user will accept.

## Edge Cases & Error Recovery

- If the governing law is missing or disputed, record the uncertainty and ask counsel to resolve it.
- If a term depends on a missing exhibit or a conflicting clause, cite the dependency and identify what the reviewer needs to obtain or reconcile.
- If the user requests an enforceability opinion or asks to bypass review, keep the banner and pending status, and give counsel a concrete decision to make. Avoid repeating sign-off phrases in the report, including in quotations.
- If the checker reports a defect, correct the draft and rerun it. If the role cannot run it, check each item in the human-review table and record the manual check in the hand-back outside the report.

## Verification Checklist

- [ ] Clause inventory cites the supplied draft and puts the reason next to every tier or unscored label.
- [ ] SLA math shows its basis, tier and cap, or names the inputs needed.
- [ ] Proposed language is labeled for counsel and open business questions are recorded.
- [ ] The exact banner opens the report and the pending human-review section closes it with concrete decisions.
- [ ] The report checker passes, or the role has completed the manual check when a shell is unavailable.
