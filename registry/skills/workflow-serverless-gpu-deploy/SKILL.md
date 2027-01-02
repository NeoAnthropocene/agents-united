---
name: workflow-serverless-gpu-deploy
description: Deploying and stress-testing serverless GPU workers on Modal,
  Replicate, and RunPod with cold-start benchmarks and cost safety limits. Use
  when executing serverless gpu deployment workflow workflows, phase
  transitions, and verification gates.
metadata:
  author: Agents Universe
  version: 1.0.0
  source: https://github.com/NeoAnthropocene/agents-universe
  license: MIT
  icon: 🔄
---

# Workflow: Serverless GPU Deployment

## Overview & Scope
This workflow coordinates packaging model weights, configuring GPU container environments, setting timeout and spend guardrails, and deploying serverless inference endpoints.

## Execution Flowchart
```mermaid
graph TD
    Start([Start Deployment]) --> P1[Phase 1: Environment & Spend Guardrails]
    P1 --> InputCheck{"GPU Quota & Budget Alerts Active?"}
    InputCheck -->|No| Abort1[Stop and prepare budget controls]
    InputCheck -->|Yes| P2[Phase 2: Container Build & Weight Hydration]
    P2 --> Gate1{"Verification Gate: Local/Staging GPU Smoke Test Pass?"}
    Gate1 -->|Fail| P2Debug[Debug CUDA / PyTorch Dependencies]
    P2Debug --> P2
    Gate1 -->|Pass| P3[Phase 3: Endpoint Deployment & Cold-Start Benchmarking]
    P3 --> Gate2{"Latency Gate: Cold-start < 10s & TTFT < 500ms?"}
    Gate2 -->|Fail| CacheOptimize[Optimize Layer Caching / Model Quantization]
    CacheOptimize --> P2
    Gate2 -->|Pass| Done([Serverless GPU Endpoint Live])
```

## Nothing goes out without a yes

Before a push, a public post, a mail send, a paid launch, or a change to live infrastructure or a shared database, name the exact action and its target and wait for the user's yes to that step. An accepted plan is not that yes, unless the user's own words name the action. A worker that cannot ask the user hands the step to its lead.

## Phase 1: Environment & Spend Guardrails
- Define maximum execution timeout (`timeout=300s`) and idle scaledown window (`scaledown_window=60s`).
- Verify API credentials and ensure no secrets are hard-coded in source files.

## Phase 2: Container Build & Weight Hydration
- Build container image with pinned CUDA/torch layers.
- Pre-bake model weights into the layer cache. If using a live volume instead, mount the named volume only after the user's yes to this step.

## Phase 3: Endpoint Deployment & Cold-Start Benchmarking
- Deploy the function to the named account and endpoint on Modal, RunPod or Replicate only after the user's yes to this step.
- Name the cost limit and request count. Run paid smoke tests against that endpoint only after the user's yes to this step. Measure cold-start latency, memory use and scaling.
- Without a yes, give the user the staged image, deployment manifest and exact steps for setup, deployment and testing. Skip checks that require the held step.

## Phase Transition Criteria & Deterministic Verification Gates
| Transition | Prerequisites | Verification Command / Gate | Success Criteria |
|---|---|---|---|
| Phase 1 -> Phase 2 | Guardrails verified | Look at the budget alert in the provider account and check the sign-in without printing a credential, or ask the user to do it | The budget alert is set, the credentials work, and no secret is in the source files |
| Phase 2 -> Phase 3 | Container built | `npm run test --if-present` | Smoke test inference returns 200 OK |
| Phase 3 -> Completion | Metrics validated | Read the results of the approved smoke tests | The endpoint scales from 0 to N and returns cleanly, and cold-start latency and memory use are recorded |

## Validation Checkpoints & Recovery
- **Validation Checkpoint 1**: Validate timeout parameters and scale-to-zero settings in deployment manifest.
- **Validation Checkpoint 2**: Check the results of the approved test with 10 concurrent requests.
- **Recovery**: If cold start exceeds 30s or errors exceed 1%, name the endpoint, standby route and prior image tag. Perform each teardown, reroute or rollback only after the user's yes to this step. Otherwise give the user the recovery steps.
