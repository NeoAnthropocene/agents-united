---
name: workflow-incident-triage
description: Workflow for responding to production alerts, triaging telemetry
  metrics, executing runbooks, and publishing blameless post-mortems. Use when
  executing production incident response & triage workflows, phase transitions,
  and verification gates.
metadata:
  author: Agents Universe
  version: 1.0.0
  source: https://github.com/NeoAnthropocene/agents-universe
  license: MIT
  icon: 🔄
---

# Workflow: Production Incident Response & Triage

## Overview & Scope
The Incident Response workflow guides SRE and SysOps engineers through structured triage, root-cause investigation, emergency mitigation, and post-mortem reporting during production incidents.

## Execution Flowchart
```mermaid
graph TD
    Start([Alert Triggered]) --> P1[Phase 1: Severity Classification & Telemetry Triage]
    P1 --> TriageCheck{"Severity Level Determined?"}
    TriageCheck -->|P1 Critical| P2[Phase 2: Emergency Mitigation & Rerouting]
    TriageCheck -->|P2/P3 Degraded| P2
    P2 --> Gate1{"Verification Gate: Service Restored?"}
    Gate1 -->|No| Escalation[Prepare failover for approval]
    Escalation --> P2
    Gate1 -->|Yes| P3[Phase 3: Post-Mortem & Preventative Action]
    P3 --> Done([Incident Resolved & Documented])
```

## Required Tool Inputs & Context
- Triggering alert payload or error metric log trace
- System architecture diagram and service dependencies
- Prometheus / Grafana telemetry metrics and incident runbook

## Nothing goes out without a yes

Before a push, a public post, a mail send, a paid launch, or a change to live infrastructure or a shared database, name the exact action and its target and wait for the user's yes to that step. An accepted plan is not that yes, unless the user's own words name the action. A worker that cannot ask the user hands the step to its lead.

## Phase 1: Severity Classification & Telemetry Triage
- Correlate triggering alert with RED metrics (Rate, Errors, Duration).
- Classify incident severity (P1 Critical Outage, P2 High Impact, P3 Moderate Degraded State).

## Phase 2: Emergency Mitigation & Rerouting
- Name the affected service and target environment. Apply each mitigation (pod scaling, traffic drain, restart, cache flush or failover) only after the user's yes to this step.
- Without a yes, give the user the staged runbook, commands and exact steps to mitigate and verify. Keep monitoring and report what is still unresolved.
- Monitor p99 latency and error rates to confirm service stabilization.

## Phase 3: Post-Mortem & Preventative Action
- Draft Blameless Post-Mortem covering timeline, root cause, impact metrics, and action items.
- File preventative engineering tickets to prevent incident recurrence.

## Phase Transition Criteria & Deterministic Verification Gates
| Transition | Prerequisites | Verification Command / Gate | Success Criteria |
|---|---|---|---|
| Phase 1 -> Phase 2 | Incident severity classified | Log analysis & alert payload audit | Impacted microservices identified |
| Phase 2 -> Phase 3 | Mitigation steps applied | Telemetry HTTP 5xx error rate audit | Error rate drops below 0.1% SLO threshold |
| Phase 3 -> Completion | Service health verified | Post-mortem markdown audit | Post-mortem document includes action items and owner assignments |
