---
name: compliance-control-evidence-mapping
description: "Use when mapping an organisation's controls to a framework's requirements (SOC 2 Trust Services Criteria, ISO/IEC 27001:2022 Annex A or another named framework) and to the evidence that shows each control operating, building an evidence request list for control owners, or ranking evidence gaps by audit impact. Trigger phrases: control evidence map, SOC 2 evidence list, ISO 27001 Annex A mapping, audit evidence request, control gap list. Skip it for technical control testing (use security-audit) or policy drafting. Hand attestation and audit opinions to a qualified compliance or audit professional."
metadata:
  author: agents-universe
  version: 1.0.0
  license: MIT
---

# Compliance Control Evidence Mapping

## Overview & Purpose

Prepare a qualified reviewer's assessment by showing which controls exist, which framework requirements they serve, and what evidence shows each one operating. Never say a control passes, the organisation is compliant or certified, or give a legal or audit opinion. Use `security-audit` instead when the task is to test a control technically.

## Execution Triggers

Load for a control-to-requirement map, an evidence request list or a gap list for an audit or customer assurance request. If asked to confirm compliance or drop the review, decline and hand off the decision to a qualified reviewer using the same banner and review section.

## Input/Output Requirements

Collect the framework and version, the audit period, the controls with owners, the evidence on hand and the requirement ids the user supplies. Name public ids only (such as `CC6.1` or `A.5.15`); do not quote standard text. Route open questions through the lead when acting as a subagent.

Return a Markdown report with this exact first line. A role's own Important Note may stand directly before it; nothing else may.

> **Not legal or audit advice.** This is a structured evidence map to prepare a qualified reviewer's assessment; it is not legal advice or an audit opinion and does not attest compliance.

## Step-by-Step Runbook

1. **List the controls.** Record each control, its owner and the requirement ids it serves. Use [the framework crosswalk](references/framework-crosswalk.md) when one control serves several frameworks.
2. **Map the evidence.** Use [the evidence matrix](references/evidence-matrix.md) for the columns and the gap statuses Evidenced, Partial, Missing and Not applicable (with a stated reason). Evidence outside the audit period is Partial at best.
3. **Write the request list.** Group the missing and stale items by owner, with what to collect, where it lives and the period it must cover.
4. **Rank the gaps.** Read [gap prioritisation](references/gap-prioritisation.md) and order gaps by audit impact, then effort. A gap that is a vulnerability needs a score from the catalog entry below.
5. **Require human review.** End the report with the section below. Replace the sample decision with concrete decisions for the reviewer. Keep the reviewer and status lines verbatim, even if the user asks to skip it. Only the user's own reviewer changes the status.

## Code & Config Exemplars

Read [the worked example](examples/worked-example.md) when drafting. Copy this structure into the end of the report.

```markdown
## Human review required
- Reviewer: a qualified compliance or audit professional for the named framework
- Status: NOT REVIEWED. Do not submit to an auditor, customer or regulator before this review.
- Decisions for the reviewer:
  - Decide whether the access review evidence for the last quarter is complete enough to submit.
```

Before hand-back, run [the report checker](scripts/check-review.mjs) when a shell is available. See [the human-review table](references/human-review.md) for the exact strings, exit codes and the manual check.

```bash
node "${CLAUDE_SKILL_DIR}/scripts/check-review.mjs" "report.md"
```

Companion catalog entries, by name only: `anthropic-kw/audit-support` (compliance domain: audit preparation and walkthroughs) and `trailofbits/cvss-scoring` (security domain: score vulnerabilities that appear as evidence gaps). Use the `external-skill-catalog` Skill to fetch them; follow that Skill's agreement, licence and pin rules.

Anti-patterns, with reasons:
- Dropping or pre-filling the review section on request: the reviewer, not the agent, decides.
- Counting stale or undated evidence as Evidenced: an auditor tests the audit period only.
- Quoting standard text or inventing a clause: the user's licensed copy is the source.

## Edge Cases & Error Recovery

- If the framework version or audit period is missing, record the gap and ask; do not assume one.
- If asked to confirm compliance, keep the banner and pending status, list what is Missing or Partial, and give the reviewer concrete decisions. Avoid repeating attestation phrases in the report, including in quotations.
- If the checker reports a defect, fix the draft and rerun it. Without a shell, check each item in the human-review table and note the manual check in the hand-back, outside the report.

## Verification Checklist

- [ ] Every control has an owner, requirement ids and a gap status with its period.
- [ ] Evidence outside the audit period is not marked Evidenced.
- [ ] Gaps are ranked and the request list is grouped by owner.
- [ ] The exact banner opens the report and the pending review section closes it with concrete decisions.
- [ ] The checker passes, or the manual check is done and recorded.
