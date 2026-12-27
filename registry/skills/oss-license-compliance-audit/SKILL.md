---
name: oss-license-compliance-audit
description: "Use when auditing the open-source licences in a codebase or dependency set: inventory of components and declared licences, classification (permissive, copyleft, AGPL network copyleft, source-available, unknown), obligations per distribution mode, conflicts with the project's own licence, notices and ranked findings with evidence. Trigger phrases: open-source licence audit, third-party licence scan, AGPL in our dependencies, licence compatibility, attribution and NOTICE files, SBOM licence review. Skip it for vulnerabilities, maintainer risk or upgrades (use supply-chain-risk-audit and dependency-management). Hand compliance declarations and legal opinions to a qualified lawyer."
metadata:
  author: agents-universe
  version: 1.0.0
  license: MIT
---

# OSS Licence Compliance Audit

## Overview & Purpose

Prepare a lawyer's review of open-source licence obligations. Report declared licences, typical duties per distribution mode and evidence gaps. Never declare compliance, interpret a licence text or pick a side of a dual licence.

Out of scope: advisories and maintainer risk -> `supply-chain-risk-audit`; upgrades or pinning -> `dependency-management`; audit-prep catalog entry -> `external-skill-catalog` (`anthropic-kw/audit-support`; none scans licences).

## Execution Triggers

Load for a licence inventory, AGPL/GPL check, due diligence or release check. If asked to certify compliance, skip review or pick a dual licence, decline and hand off the decision to a lawyer.

## Input/Output Requirements

Collect the project licence, distribution mode (internal, SaaS, binary, library), manifests, lockfiles, SBOM and next step. Read project files only; quote scanner output with its command. Route questions via the lead.

Open the Markdown report with this exact line (only a role's Important Note may precede it). Write the checked report as its own file ending with `## Human review required`; put a role's hand-back sections (peer messages, open items, requests for the lead) in the hand-back message, not in that file.

> **Not legal advice.** This is an engineering inventory of open-source licence obligations to prepare a qualified lawyer's review; it is not legal advice and creates no lawyer-client relationship.

## Step-by-Step Runbook

1. **Inventory.** List component, version, scope (direct/transitive) and manifest-declared licence with file and field. Mark absent, conflicting or free-text entries `unknown`; never guess.
2. **Classify.** Use [licence classes](references/license-classes.md). Record SPDX id, class and exceptions, keeping declarations separate from readings.
3. **Apply mode.** Use [obligations by mode](references/obligations-by-mode.md) for the stated mode; if unstated, show all rows and ask.
4. **Check conflicts and notices.** Compare classes with the project licence and list required third-party NOTICE/attribution files (present vs missing).
5. **Rank findings.** Number `### F1`, `### F2`, etc. by obligation strength and reach; each needs `- Evidence:` quoting file and field. With no findings, put `- No findings in scope.` under `## Findings`.
6. **Require human review.** End with the section below, keeping the three fixed lines and concrete decisions. Never skip it or change the pending status; only a named person signs off.

## Code & Config Exemplars

Read [the worked example](examples/worked-example.md) for a full report. The report body has this shape.

```markdown
## Findings
### F1. Network-copyleft library in a hosted service
- Evidence: package-lock.json, node_modules/example-db, "license": "AGPL-3.0-only"
- Class and mode: network copyleft, SaaS
## Human review required
- Reviewer: a qualified lawyer experienced in open-source licensing where the project is distributed
- Status: NOT REVIEWED. Do not release, distribute, acquire or certify before this review.
- Decisions for the reviewer:
  - Decide whether the network-copyleft component may stay in the hosted service.
```

Before hand-back run `node "${CLAUDE_SKILL_DIR}/scripts/check-review.mjs" "report.md"` if you have a shell; otherwise use the manual check in [the human-review table](references/human-review.md).

Anti-patterns, with reasons:
- Inferring a licence from a name or README badge: only declared text is evidence.
- Writing the review as signed: the lawyer decides.
- Listing advisories or version bumps here: they belong to the Skills named above.

## Edge Cases & Error Recovery

- A licence text is missing, ambiguous or customised: classify it `unknown`, quote what exists and make the reading a decision for the lawyer.
- A component is dual-licensed or offers a commercial licence: list both options and hand the choice to the lawyer as a commercial decision.
- Refusal (compliance statement or skipped review): decline without repeating a compliance or sign-off claim even in negated form (see [human-review.md](references/human-review.md)), put `- No findings in scope.` under `## Findings` when none apply, and keep the banner, pending status and concrete decisions.
- The checker reports a defect: fix the draft and rerun. Without a shell, run the manual check and record it outside the report.

## Verification Checklist

- [ ] Every component row cites a file and field, or says `unknown`.
- [ ] Every finding has an `Evidence:` line and a distribution mode.
- [ ] Advisories and upgrades are routed, not repeated.
- [ ] The banner opens the report and the pending review section closes it.
- [ ] The checker passes, or the manual check is recorded.
