---
name: workflow-agency-3d-production
description: Coordinate consultation, accepted production, review and handback.
metadata:
  author: agents-united
  version: 1.0.0
  license: MIT
---

# workflow-agency-3d-production

## Overview & Purpose
Coordinate consultation, accepted production, review and handback.

## Execution Triggers
Use only for the relevant accepted stage; ordinary static work does not trigger 3D setup.

## Input/Output Requirements
Inputs: Accepted brief, chosen route, rights and target evidence.
Output: scoped deliverables, actual evidence and unresolved items.

## Step-by-Step Runbook
1. Check required inputs, rights, authorization and existing project state.
2. Consult first; when motion is in scope proactively offer narration, sound effects and music (including silence); invoke direction, production, review and audiovisual Skills via the actual host. Keep specialist ownership and route questions through the lead when present.
3. Return outputs and actual checks, or precise blockers and unverified items.

## Code & Config Exemplars
See the [contract reference](references/contract.md) and the relevant production Skill for supported helper commands.

## Edge Cases & Error Recovery
Missing runtime, unsupported assets, unsafe paths, rights restrictions and existing outputs stop the dependent step. Preserve user edits.

## Verification Checklist
- Separate consultation from production approval.
- Record actual commands, exits, provenance and hashes.
- Mark viewing and approval unverified until evidenced.

## References
- [Contract reference](references/contract.md)






## Phase 1: Consultation

Identify the request, rights, budgets and destination. Transition only when the brief and route are accepted; otherwise return include/defer/decline without writing deliverables.

Follow D34's coding-first route order: route C (`img2threejs` via `external-skill-catalog`, fetched only after user pick; Blockout for camera moves or video hand-off) for a reference image, route D (Three.js) for a text brief, and route A only for realistic/organic shapes from a photo, photo-matched textures, batches or a rejected coded draft, and for work on a mesh that already exists (more detail, or textures from pictures of it).

`creative-tech-triage` reads `system-specs` and offers option A for four 3D needs, each only where its fit rule allows and each unverified until a pilot passes on the machine class:
- `3d-realistic`: a mesh from one photo, TRELLIS.2 on trellis.cpp (set up by `fetch-stack` then `convert-stack`, each after its own go-ahead), or TripoSG in the Python tier;
- `3d-from-views`: a coarse mesh from two to four pictures of one object, Pixal3D in ComfyUI, when the back or sides matter (guide: `creative-tech-triage/references/3d-refine.md`);
- `3d-refine`: more surface detail on an existing mesh from a front image aligned with it, Direct3D-V3 in ComfyUI (guide: `creative-tech-triage/references/3d-refine.md`); the result is untextured;
- `3d-texture`: colour and material textures for an existing mesh, UltraTex in ComfyUI (guide: `creative-tech-triage/references/3d-texture.md`), from the front picture alone or, better, from the front and ready pictures of the other sides that the user already has.

The ComfyUI routes are set up by `fetch-stack` alone (no conversion step), after the user registers the project's model folder with ComfyUI, and run the shipped workflows that the guides name. A brief that goes from pictures to a finished asset asks for `3d-from-views`, then `3d-refine`, then `3d-texture`, on one option A card. UltraTex is non-commercial: personal projects only; company work gets no option A for textures. Routes C and D need no model download. A route counts as verified on a machine class only after a pilot passes there. So far, TripoSR, TripoSG, Pixal3D, Direct3D-V3 and UltraTex have each been piloted on one machine with a 16 GB NVIDIA card on Windows 11, and the 3D stack records each pilot; every entry is still a candidate. TRELLIS.2 on trellis.cpp and routes C and D have no pilot, and no route has been piloted on any other machine class.

## Phase 2: Production

Use the installed project and scene Skills to preserve source and build the approved local viewer and still. Missing runtime or unsupported assets stop the dependent step.

## Phase 3: Verification and handoff

Validate the GLB and provenance, inspect actual output and report unverified viewing or rights. For Motion bind the current timeline fingerprint and scene/output hashes; changed inputs require reproof. The verification gate requires actual results, not helper availability.

Recovery: preserve original and user-edited files and report the exact blocker; do not overwrite or fabricate proof. See [the worked example](examples/worked-example.md) using the installed Skill root.
