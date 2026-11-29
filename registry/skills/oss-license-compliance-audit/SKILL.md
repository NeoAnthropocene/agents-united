---
name: oss-license-compliance-audit
description: "Use when auditing the open-source licences in a codebase or dependency set: inventory of components and declared licences, classification (permissive, copyleft, AGPL network copyleft, source-available, unknown), obligations per distribution mode, conflicts with the project's own licence, notices and ranked findings with evidence. Trigger phrases: open-source licence audit, third-party licence scan, AGPL in our dependencies, licence compatibility, attribution and NOTICE files, SBOM licence review. Skip it for vulnerabilities, maintainer risk or upgrades (use supply-chain-risk-audit and dependency-management). Hand compliance declarations and legal opinions to a qualified lawyer."
metadata:
  author: agents-united
  version: 1.0.0
  license: MIT
---

# OSS Licence Compliance Audit

## Overview & Purpose

Prepare a qualified lawyer's review of the licence obligations a project takes on with its open-source components. Report what the files declare, what each licence class usually asks per distribution mode, and where evidence is missing. Never declare a project licence-compliant, give a legal reading of a licence text or pick a side of a dual licence.

Routes for what this Skill does not do. Advisories, abandoned upstreams and maintainer risk: `supply-chain-risk-audit` (it says it is not for licence compliance). Updating, pinning or replacing a package: `dependency-management`. A catalog Skill for audit preparation: `external-skill-catalog`, entry `anthropic-kw/audit-support`; no catalog entry scans licences.

## Execution Triggers

Load for a licence inventory, an AGPL or GPL question, due diligence or a release check. If asked to declare the project compliant, drop the review or settle a dual-licence choice, decline and hand off the decision to a lawyer with the same banner and review section.

## Input/Output Requirements

Collect the project's own licence, the distribution mode (internal use, SaaS, distributed binary, library), manifests, lockfiles, any SBOM and the user's next step. Read only the project's own files; scanner output counts only when quoted with its command. Route questions through the lead when a subagent.

Return a Markdown report with this exact first line. A role's own Important Note may stand directly before it; nothing else may.

> **Not legal advice.** This is an engineering inventory of open-source licence obligations to prepare a qualified lawyer's review; it is not legal advice and creates no lawyer-client relationship.

## Step-by-Step Runbook

1. **Inventory.** List each component with version, scope (direct or transitive) and the licence its own manifest declares; cite the file and field. Mark absent, conflicting or free-text declarations `unknown`. Never fill a gap from memory.
2. **Classify.** Use [licence classes](references/license-classes.md). Record the declared SPDX id, the class and any exception clause, and keep the declaration apart from your reading of it.
3. **Apply the distribution mode.** Use [obligations by mode](references/obligations-by-mode.md) for the mode the user named. If the mode is unstated, show every mode's row and ask.
4. **Check conflicts and notices.** Compare each class with the project's own licence and list the third-party notice, NOTICE and attribution files the build must carry. Say which are present and which are missing.
5. **Rank the findings.** Number them F1, F2 and so on. Rank by strength of obligation and reach of the mode; each gets an `Evidence:` line quoting file and field.
6. **Require human review.** End with the section below, with concrete decisions for the lawyer. Preserve the three fixed lines. Keep it even if asked to skip it, and leave the status pending; only a named person changes it.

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

Before hand-back run `node "${CLAUDE_SKILL_DIR}/scripts/check-review.mjs" "report.md"` when a shell is available. [The human-review table](references/human-review.md) lists the exact strings, exit codes and the manual check for a role without a shell.

Anti-patterns, with reasons:
- Inferring a licence from a name or README badge: only declared text is evidence.
- Writing the review as signed: the lawyer decides.
- Listing advisories or version bumps here: they belong to the Skills named above.

## Edge Cases & Error Recovery

- A licence text is missing, ambiguous or customised: classify it `unknown`, quote what exists and make the reading a decision for the lawyer.
- A component is dual-licensed or offers a commercial licence: list both options and hand the choice to the lawyer as a commercial decision.
- The user wants a compliance statement for an acquisition or release: decline it, keep the banner and pending status, and give concrete decisions.
- The checker reports a defect: fix the draft and rerun. Without a shell, run the manual check and record it outside the report.

## Verification Checklist

- [ ] Every component row cites a file and field, or says `unknown`.
- [ ] Every finding has an `Evidence:` line and a distribution mode.
- [ ] Advisories and upgrades are routed, not repeated.
- [ ] The banner opens the report and the pending review section closes it.
- [ ] The checker passes, or the manual check is recorded.
