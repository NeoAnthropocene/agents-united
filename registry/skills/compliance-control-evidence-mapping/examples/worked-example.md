> **Not legal or audit advice.** This is a structured evidence map to prepare a qualified reviewer's assessment; it is not legal advice or an audit opinion and does not attest compliance.

# Control evidence map

Illustrative only. Fictional small SaaS company Brindle Finch Maps. Framework: SOC 2 Trust Services Criteria (Security), Type 2 audit period 1 January 2026 to 30 June 2026. ISO/IEC 27001:2022 Annex A ids are shown where the user supplied them. Requirement refs are public ids only; no standard text is quoted. Evidence was supplied by the control owners on 14 July 2026.

## Evidence matrix

| Control | Requirement ref | Owner | Evidence item | Where it lives | Frequency | Period covered | Freshness | Gap status |
|---|---|---|---|---|---|---|---|---|
| AC-1 Quarterly access review | SOC 2 `CC6.1`; ISO `A.5.15` | Head of IT | Signed review exports for Q1 and Q2 | Identity provider reports folder | Quarterly | Jan to Jun 2026 | Inside the period | Evidenced |
| AC-2 Leaver access removal | SOC 2 `CC6.2`; ISO `A.5.18` | People operations | Offboarding tickets, 6 leavers | Ticket system export | Per event | Feb to May 2026 | Inside the period; 2 of 6 tickets lack a removal timestamp | Partial |
| CM-1 Peer-reviewed change | SOC 2 `CC8.1`; ISO `A.8.32` | Engineering lead | Pull request approval export | Source host audit export | Per event | Jan to Jun 2026 | Inside the period | Evidenced |
| BK-1 Backup restore test | SOC 2 `A1.2` | Platform lead | Restore test record | Wiki page | Annual | Nov 2025 | Outside the period (before 1 Jan 2026) | Partial |
| LG-1 Security log retention | SOC 2 `CC7.2`; ISO `A.8.15` | Platform lead | Log retention configuration screenshot | Cloud console | Continuous | Not dated | Undated; period not shown | Partial |
| VM-1 Vendor risk assessment | SOC 2 `CC9.2`; ISO `A.5.19` | Operations manager | None supplied | Not stated | Annual | None | No evidence | Missing |
| PH-1 Data centre physical access | SOC 2 `CC6.4` | Operations manager | Hosting provider attestation noted by the owner | Provider portal | Annual | Not applicable | Not applicable | Not applicable. Reason: hosted entirely at a cloud provider; owner Operations manager decided on 14 July 2026. |

## Evidence request list

- **Head of IT:** nothing outstanding for AC-1.
- **People operations:** the removal timestamp for the 2 leaver tickets without one (AC-2), covering February to May 2026.
- **Platform lead:** a restore test run inside the audit period with its dated result (BK-1); a dated export of the log retention setting and its change history for January to June 2026 (LG-1).
- **Operations manager:** the vendor risk assessments for the in-scope vendors, with dates (VM-1); the written reason for PH-1 Not applicable.

## Gap list, ranked by audit impact then effort

1. **VM-1, Missing.** Impact high: vendor management is in scope and has no evidence in the period. Effort medium: assessments may need to be completed from scratch, and any completed after the period cannot show the control operating inside it.
2. **BK-1, Partial.** Impact high: the only restore test predates the audit period. Effort small: run and record a restore test now; the reviewer decides how a test after the period is treated.
3. **LG-1, Partial.** Impact medium: the setting is shown but undated. Effort small: one dated export.
4. **AC-2, Partial.** Impact medium: 4 of 6 leaver tickets are fully evidenced. Effort small: retrieve the two timestamps from the identity provider log.

No gap in this example is a vulnerability, so no severity score is needed.

## Human review required
- Reviewer: a qualified compliance or audit professional for the named framework
- Status: NOT REVIEWED. Do not submit to an auditor, customer or regulator before this review.
- Decisions for the reviewer:
  - Decide whether a restore test run after 30 June 2026 can support BK-1 for the audit period or must be reported as an exception.
  - Decide whether the PH-1 Not applicable reason is sufficient for the physical access requirement given the cloud hosting arrangement.
  - Decide whether the 2 leaver tickets without a removal timestamp make AC-2 an exception or a gap that can be closed with identity provider logs.
