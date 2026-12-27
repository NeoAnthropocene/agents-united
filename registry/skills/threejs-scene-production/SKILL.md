---
name: threejs-scene-production
description: Own local Three.js viewer and still work after scope acceptance.
metadata:
  author: agents-universe
  version: 1.2.1
  license: MIT
---

# threejs-scene-production

## Overview & Purpose
Own local Three.js viewer and still work after scope acceptance.

## Execution Triggers
Use only for the relevant accepted stage; ordinary static work does not trigger 3D setup.

## Input/Output Requirements
Inputs: Approved request, project root, rights-reviewed GLB or original scene, runtime and output constraints.
Output: scoped deliverables, actual evidence and unresolved items.

## Step-by-Step Runbook
1. Check required inputs, rights, authorization and existing project state.
2. Check existing locks and runtime; preserve files and use local assets. Use the installed setup and render helpers for the selected project and inspect actual results. A missing helper or runtime is a prerequisite, not evidence of a viewer or render.
3. For Poly Haven HDRIs, textures or glTF models after the user picks the route, run `node <skill-root>/scripts/fetch-polyhaven.mjs --help` (no MCP, no key): keep the "from Poly Haven" label on every listed option, fetch only after selection, and record CC0, page URL, authors and hashes in `media/assets/polyhaven/manifest.json`.
4. For an object from Claude 3D Builds, or a client's own CAD file opened with its build command, make the GLB with `node <skill-root>/scripts/built-to-glb.mjs convert --project <absolute-project-root> --input <export>.json --out <new>.glb` from the `--built` export of its build command. It keeps the sizes and the exact colours, in metres with Y up; only colours come over, and curves are flat facets. It stops when it does not know the format: report that. Never convert a weapon or a weapon part, also not as a prop, a replica or a scale model.
5. Return outputs and actual checks, or precise blockers and unverified items.

## Code & Config Exemplars
Run `node <skill-root>/scripts/setup-three.mjs --help` and `node <skill-root>/scripts/render-three.mjs --help` for the supported project-local invocation. Setup accepts an absolute project and npm CLI path. Render records actual source, parameters, runtime and frame hashes in a receipt. For an accepted Motion handoff run `node <skill-root>/scripts/shot-handoff.mjs --help`, then capture and validate against the canonical timeline and the actual receipt. A receipt is not visual or sound acceptance. Use `--background transparent` when a peer places the render on their own picture or film; the default white output is for a still that stands alone. Do not write your own renderer for it: the same helper and receipt cover both modes.

## Edge Cases & Error Recovery
Missing runtime, unsupported assets, unsafe paths, rights restrictions and existing outputs stop the dependent step. Preserve user edits.

## Verification Checklist
- Separate consultation from production approval.
- Record actual commands, exits, provenance and hashes.
- Mark viewing and approval unverified until evidenced.

## References
- [Contract reference](references/contract.md)





