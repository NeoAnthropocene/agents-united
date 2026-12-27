---
name: workflow-frontend-audit
description: Workflow for measuring Core Web Vitals (LCP, INP, CLS), client
  bundle sizes, WCAG accessibility, and responsive layout fidelity. Use when
  executing frontend performance & accessibility audit workflows, phase
  transitions, and verification gates.
metadata:
  author: Agents Universe
  version: 1.0.0
  source: https://github.com/NeoAnthropocene/agents-universe
  license: MIT
  icon: 🔄
---

# Workflow: Frontend Performance & Accessibility Audit

## Overview & Scope
The Frontend Audit workflow evaluates web applications against Core Web Vitals thresholds (Largest Contentful Paint, Interaction to Next Paint, Cumulative Layout Shift), accessibility standards, and JavaScript bundle sizes.

## Execution Flowchart
```mermaid
graph TD
    Start([Start Workflow]) --> P1[Phase 1: Bundle & Asset Size Analysis]
    P1 --> InputCheck{"Bundle Analysis Complete?"}
    InputCheck -->|No| Abort1[Generate Bundle Stats]
    InputCheck -->|Yes| P2[Phase 2: Core Web Vitals & Runtime Profiling]
    P2 --> Gate1{"Verification Gate: CWV Within Targets?"}
    Gate1 -->|Fail| P2Opt[Apply Code Splitting & Asset Optimizations]
    P2Opt --> P2
    Gate1 -->|Pass| P3[Phase 3: Accessibility & Screen Reader Audit]
    P3 --> Done([Frontend Audit Signed Off])
```

## Required Tool Inputs & Context
- Production build bundle stats or Lighthouse test runner
- Target performance budgets (e.g. initial JS < 150KB gzip)
- Web application URL or local preview server

## Phase 1: Bundle & Asset Size Analysis
- Analyze Webpack / Vite / Next.js bundle visualizer output.
- Identify duplicate dependencies or un-tree-shaken libraries.

## Phase 2: Core Web Vitals & Runtime Profiling
- Measure Largest Contentful Paint (LCP < 2.5s), Cumulative Layout Shift (CLS < 0.1), and Interaction to Next Paint (INP < 200ms).
- Apply lazy loading, dynamic imports, and font optimization.

## Phase 3: Accessibility & Screen Reader Audit
- Run automated axe-core / Lighthouse a11y audit to verify WCAG 2.1 AA compliance.
- Confirm keyboard tab navigation and modal focus trapping.

## Phase Transition Criteria & Deterministic Verification Gates
| Transition | Prerequisites | Verification Command / Gate | Success Criteria |
|---|---|---|---|
| Phase 1 -> Phase 2 | Bundle analysis complete | Bundle size measurement | Main bundle under 150KB gzipped |
| Phase 2 -> Phase 3 | Performance metrics gathered | Lighthouse / Web Vitals audit | Performance score >= 90 |
| Phase 3 -> Completion | Accessibility verified | A11y axe-core scan | 0 critical/serious accessibility violations |

## Included media, when present

Audit included motion/audio for playback, applicable captions/transcript, player controls, reduced motion, loading/performance and consent/provenance. With the agency capability installed and media included, route production or timing/copy changes through its Lead and load `workflow-agency-motion-production`; the lead owns agency decisions. Apply accepted inputs, approved timing, production, handoff and review to included assets; Sound-only needs no Motion/video. Other audits keep their Lead; absent capability is a prerequisite to report, never a mandatory load or automatic install. Static/deferred/declined media starts no production, install or provider setup.
