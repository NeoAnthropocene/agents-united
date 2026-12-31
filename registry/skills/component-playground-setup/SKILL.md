---
name: component-playground-setup
description: Production-grade Component Playground Setup playbook for design
  operations, UX systems, and growth strategy.
metadata:
  author: agents-universe
  version: 2.0.0
  icon: 🎪
disable-slash-command: true
---

# Component Playground Setup

## Overview & Purpose
The Component Playground Setup skill provides a deterministic framework for executing component playground setup processes in modern software products.

Following this skill ensures high usability, visual consistency, rapid iteration, and complete cross-functional team alignment.

## Execution Triggers & Prerequisites
### Execution Triggers
- Direct request to execute Component Playground Setup tasks.
- Auditing existing product assets or workflows.
- Standardizing component-playground-setup procedures across team projects.
- Preparing design handoffs or growth campaign launches.

### Prerequisites
- Project workspace configured with design system tokens or component libraries.
- Target UI design specification or growth experiment hypothesis.
- Testing and linting tools operational.
- Clean git working directory.

## Input & Output Requirements
### Inputs
| Parameter | Type | Required | Description |
|---|---|---|---|
| `target_scope` | String | Yes | Target UI component, page, or campaign scope |
| `config` | Object | Optional | Specific parameters and threshold configurations |
| `output_dir` | Directory Path | Optional | Destination directory for generated artifacts |
| `strict_mode` | Boolean | Optional | Enforce strict zero-warning validation |

### Outputs
| Artifact | Path / Format | Description |
|---|---|---|
| Specification Document | `docs/component-playground-setup/spec.md` | Full specification and guidelines document |
| Component / Asset Files | `src/component-playground-setup/*` | Implemented design tokens, components, or campaign assets |
| Audit Report | `reports/component-playground-setup/summary.json` | Health check and audit metric results |

## Step-by-Step Execution Runbook

### Phase 1: Pre-Execution Discovery & Workspace Analysis
1. Inspect workspace repository to locate relevant UI components, tokens, or campaign assets.
   ```bash
   find src/ docs/ -maxdepth 3 -type f
   ```
2. Analyze domain requirements and classify core UI elements, interaction flows, or growth metrics.
3. Establish baseline quality metrics and target benchmarks.
4. Verify working tree status to ensure clean git workspace.
   ```bash
   git status --short
   ```
5. Formulate initial execution plan.

### Phase 2: Input Contract Validation & Strategy Selection
1. Validate input parameters against technical feasibility and design system guidelines.
2. Select implementation pattern matching component or campaign architecture.
3. Establish verification rules and accessibility / conversion thresholds.
4. Formulate atomic step-by-step execution sequence.
5. Create temporary working directory if needed.

### Phase 3: Core Step-by-Step Implementation Execution
1. Author primary specification document at `docs/component-playground-setup/spec.md`.
2. Generate code, token, or layout implementation files.
   ```bash
   npm run typecheck
   ```
3. Apply automated formatting and linting tools.
4. Execute unit or visual regression tests.
   ```bash
   npm test
   ```
5. Refactor asset structure for optimal performance and maintainability.

### Phase 4: Verification, Testing & Quality Gate Checking
1. Run full project verification suite.
   ```bash
   npm run typecheck && npm test && npm run build
   ```
2. Verify zero lint errors, type warnings, or broken references.
3. Execute CLI health doctor check.
   ```bash
   npx agents-universe doctor
   ```
4. Assert all acceptance criteria are satisfied.

### Phase 5: Post-Execution Cleanup & Artifact Generation
1. Generate execution summary report at `reports/component-playground-setup/summary.md`.
2. Clean up temporary build artifacts and scratch files.
3. Commit generated files to git repository.
   ```bash
   git add docs/component-playground-setup/ reports/component-playground-setup/
   git commit -m "feat(component-playground-setup): implement Component Playground Setup playbook artifacts"
   ```
4. Publish documentation for team review.

## Code & Configuration Exemplars

### Exemplar 1: Component Playground Setup Configuration Specification
```yaml
version: "2.0.0"
metadata:
  skill: "component-playground-setup"
  author: "agents-universe"
rules:
  strictValidation: true
  reporting:
    format: "json"
    output: "reports/component-playground-setup/summary.json"
```

### Exemplar 2: Component Playground Setup Helper Module
```typescript
export function runComponentPlaygroundSetup(scope: string): boolean {
  console.log('Running Component Playground Setup on:', scope);
  return true;
}
```

## Edge Cases & Error Recovery Procedures

### Scenario A: Validation Failure in Component Playground Setup
1. **Diagnosis**: Specification or code asset fails validation rules in component-playground-setup.
2. **Recovery Protocol**:
   - Step 1: Inspect error log at reports directory.
   - Step 2: Correct non-compliant syntax or structure.
   - Step 3: Re-run verification pipeline.

### Scenario B: Missing Resource for Component Playground Setup
1. **Diagnosis**: Target design token or configuration asset missing from workspace.
2. **Recovery Protocol**:
   - Step 1: Generate baseline resource file from standard template.
   - Step 2: Update configuration references.
   - Step 3: Resume runbook execution.

## Verification & Validation Checklist
- [ ] Frontmatter conforms strictly to `author: "agents-universe"` and `version: "2.0.0"`.
- [ ] All 7 mandatory sections present with explicit headers.
- [ ] Step-by-Step Execution Runbook body contains >= 50 lines.
- [ ] Code exemplars provided with valid syntax fencing.
- [ ] Zero dummy placeholder strings or unpopulated template markers present.
- [ ] Project build, test suite, and doctor check pass 100% cleanly.
