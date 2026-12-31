---
name: workflow-deploy-staging
description: Workflow for automating container builds, staging preview
  deployments, environment sanity checks, and deployment verification gates. Use
  when executing staging preview & deployment automation workflows, phase
  transitions, and verification gates.
metadata:
  author: Agents Universe
  version: 1.0.0
  source: https://github.com/NeoAnthropocene/agents-universe
  license: MIT
  icon: 🔄
---

# Workflow: Staging Preview & Deployment Automation

## Overview & Scope
The Staging Deployment workflow automates the creation of isolated staging environments, container image verification, and post-deployment health checks prior to production promotion.

## Execution Flowchart
```mermaid
graph TD
    Start([Start Workflow]) --> P1[Phase 1: Build & Image Verification]
    P1 --> InputCheck{"Image Built & Tagged?"}
    InputCheck -->|No| Abort1[Abort Deployment]
    InputCheck -->|Yes| P2[Phase 2: Staging Deployment Rollout]
    P2 --> Gate1{"Verification Gate: Health Checks Pass?"}
    Gate1 -->|Fail| Rollback[Prepare rollback for approval]
    Rollback --> P2
    Gate1 -->|Pass| P3[Phase 3: Integration Audit & Sign-off]
    P3 --> Done([Staging Deployment Verified])
```

## Required Tool Inputs & Context
- Target container registry and deployment environment credentials
- Health check HTTP endpoint (`/healthz` or `/api/health`)
- Staging environment configuration parameters

## Nothing goes out without a yes

Before a push, a public post, a mail send, a paid launch, or a change to live infrastructure or a shared database, name the exact action and its target and wait for the user's yes to that step. An accepted plan is not that yes, unless the user's own words name the action. A worker that cannot ask the user hands the step to its lead.

## Phase 1: Build & Image Verification
- Build production container image using Docker multi-stage workflow.
- Scan built container image for security vulnerabilities using vulnerability scanners.

## Phase 2: Staging Deployment Rollout
- Deploy the image to the named staging cluster or preview environment only after the user's yes to this step.
- Without a yes, give the user the staged image, its digest and exact steps to deploy, check and roll back. Stop before rollout checks.
- Verify environment variables and database migration status.

## Phase 3: Integration Audit & Sign-off
- Execute HTTP health check polling on staging URL.
- Log deployment status, image SHA, and deployment duration.
- If checks fail, roll back the named deployment only after the user's yes to this step. Otherwise give the user the rollback steps.

## Phase Transition Criteria & Deterministic Verification Gates
| Transition | Prerequisites | Verification Command / Gate | Success Criteria |
|---|---|---|---|
| Phase 1 -> Phase 2 | Container built cleanly | `docker inspect <image>` | Image exists with non-root user context |
| Phase 2 -> Phase 3 | Staging rollout completed | `curl -f https://staging.example.com/healthz` | Endpoint returns HTTP 200 OK |
| Phase 3 -> Completion | Health verification passed | `agents doctor` | Deployment lockfile updated successfully |
