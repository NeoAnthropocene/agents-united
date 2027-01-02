---
name: to-tickets
description: Decompose technical specifications and PRDs into actionable,
  prioritized backlog issues and task tickets.
metadata:
  author: Matt Pocock (mattpocock/skills)
  version: 1.0.0
  source: https://github.com/mattpocock/skills
  icon: 🎫
  license: MIT
---

# Ticket & Work Breakdown Generator

## Overview & Purpose
`to-tickets` takes technical specs or PRDs and breaks them down into atomic, self-contained implementation tickets ready for development.

## Input & Output Requirements
### Inputs
| Parameter | Type | Required | Description |
|---|---|---|---|
| `spec_file` | Path | Yes | Path to specification or PRD markdown file |
| `target_format` | String | Optional | Format (`github`, `linear`, or `markdown`) |

### Outputs
| Artifact | Path / Format | Description |
|---|---|---|
| Ticket Breakdown | Inline / Issues | List of structured, actionable tickets |

## Step-by-Step Execution Runbook

### Phase 1 — Work Decomposition
1. Read the specification and decompose it into modular vertical slices. A slice delivers one result through every part of the system it needs, and it can be checked on its own. Do not make one ticket for each layer.
2. Order the slices by dependency. A contract that two or more slices share is a ticket of its own and comes before them.

### Phase 2 — Ticket Writing
For each task, define:
- Title: Clear, action-oriented verb phrase.
- Context & Motivation.
- Concrete Acceptance Criteria (checkable checkboxes).
- Dependencies: the tickets that must be done first, or "none".
- Verification command.

### Phase 3 — Export
1. Format for GitHub CLI (`gh issue create`), Linear, or append to `docs/tickets/`.

## Verification & Validation Checklist
- [ ] Frontmatter contains author attribution to Matt Pocock.
- [ ] Every ticket is a vertical slice or a shared contract, and has explicit acceptance criteria.
- [ ] Every ticket names its dependencies.
