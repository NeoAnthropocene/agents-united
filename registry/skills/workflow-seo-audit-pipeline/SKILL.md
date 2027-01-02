---
name: workflow-seo-audit-pipeline
description: Comprehensive SEO audit, schema validation, sitemap generation, and
  programmatic page deployment. Use when executing technical seo audit &
  programmatic deployment workflow workflows, phase transitions, and
  verification gates.
metadata:
  author: Agents Universe
  version: 1.0.0
  source: https://github.com/NeoAnthropocene/agents-universe
  license: MIT
  icon: 🔄
---

# Workflow: Technical SEO Audit & Programmatic Deployment

## Overview & Scope
This workflow coordinates full-site technical SEO audits, Core Web Vitals checks, schema JSON-LD generation, and programmatic landing page deployments.

## Execution Flowchart
```mermaid
graph TD
    Start([Start SEO Pipeline]) --> P1[Phase 1: Crawl & Indexing Audit]
    P1 --> InputCheck{"Robots.txt & Canonical Directives Valid?"}
    InputCheck -->|No| Abort1[Abort & Fix Directive Errors]
    InputCheck -->|Yes| P2[Phase 2: Schema & Content Optimization]
    P2 --> Gate1{"Verification Gate: Schema.org Validation Pass?"}
    Gate1 -->|Fail| P2Fix[Remediate Missing Schema Fields]
    P2Fix --> P2
    Gate1 -->|Pass| P3[Phase 3: Sitemap Generation & Verification]
    P3 --> Gate2{"Indexability Gate: Zero Crawl Errors Reported?"}
    Gate2 -->|Fail| P3Retry[Inspect Broken Links and 404s]
    P3Retry --> P3
    Gate2 -->|Pass| Done([SEO Pipeline Verified & Live])
```

## Nothing goes out without a yes

Before a push, a public post, a mail send, a paid launch, or a change to live infrastructure or a shared database, name the exact action and its target and wait for the user's yes to that step. An accepted plan is not that yes, unless the user's own words name the action. A worker that cannot ask the user hands the step to its lead.

## Phase 1: Crawl & Indexing Audit
- Inspect `robots.txt`, meta robots tags, and canonical headers.
- Audit page load performance and Core Web Vitals scores.

## Phase 2: Schema & Content Optimization
- Inject structured JSON-LD schemas (`SoftwareApplication`, `FAQPage`, `BreadcrumbList`).
- Verify keyword placement in titles, H1/H2 tags, and meta descriptions.

## Phase 3: Sitemap Generation & Verification
- Compile and validate XML sitemaps.
- Submit the sitemap to the search engine consoles only after the user's yes to this step.

## Phase Transition Criteria & Deterministic Verification Gates
| Transition | Prerequisites | Verification Command / Gate | Success Criteria |
|---|---|---|---|
| Phase 1 -> Phase 2 | Crawl checks pass | Read `robots.txt`, the meta robots tags and the canonical headers | No page that should be indexed is blocked, and every canonical points to the right page |
| Phase 2 -> Phase 3 | Schema injected | `npm run test --if-present` | JSON-LD schema syntax validates cleanly |
| Phase 3 -> Completion | Sitemap verified | Open each sitemap with an XML parser, for example `xmllint --noout` | Every sitemap is valid XML and lists the pages that should be indexed |
