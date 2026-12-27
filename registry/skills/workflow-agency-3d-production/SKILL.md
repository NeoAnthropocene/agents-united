---
name: workflow-agency-3d-production
description: Coordinate consultation, accepted production, review and handback.
metadata:
  author: agents-universe
  version: 1.2.2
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
- [Stage cards](references/stages.md)






## Phase 1: Consultation

Identify the request, rights, budgets and destination. Transition only when the brief and route are accepted; otherwise return include/defer/decline without writing deliverables.

Follow D34's coding-first route order: route C (`img2threejs` via `external-skill-catalog`, fetched only after user pick; Blockout for camera moves or video hand-off) for a reference image, route D (Three.js) for a text brief, and route A only for realistic/organic shapes from a photo, photo-matched textures, batches or a rejected coded draft, and for work on a mesh that already exists (more detail, or textures from pictures of it).

An object somebody will print, cut or build (`3d-buildable`) is not a Three.js job: its one route is Claude 3D Builds, which `creative-tech-triage` offers only in a Claude session whose account lists the 3D Builds page type. It makes STL, 3MF and STEP, and DXF, SVG or PDF templates for sheet work. It also changes a client's own 3D file, turns a client's CAD file into a GLB, and runs a strength test; the steps are in `design-artifact-publishing` (`references/3d-builds.md`). The page itself makes no GLB; our converter makes one from the exported object, to show it on a web page or in a film. The chain below does not apply to it; the GLB goes to `3d-asset-review` and then to the still or the film like any other.

`creative-tech-triage` reads `system-specs` and offers option A for four 3D needs, each only where its fit rule allows and each unverified until a pilot passes on the machine class:
- `3d-realistic`: a mesh from one photo, TRELLIS.2 on trellis.cpp (set up by `fetch-stack` then `convert-stack`, each after its own go-ahead), or TripoSG in the Python tier;
- `3d-from-views`: a coarse mesh from two pictures of one object, the front and the back, Pixal3D in ComfyUI, when the back or sides matter (guide: `creative-tech-triage/references/3d-refine.md`);
- `3d-refine`: more surface detail on an existing mesh from a front image aligned with it, Direct3D-V3 in ComfyUI (guide: `creative-tech-triage/references/3d-refine.md`); the result is untextured;
- `3d-texture`: colour and material textures for an existing mesh, UltraTex in ComfyUI (guide: `creative-tech-triage/references/3d-texture.md`), from the front picture alone or, better, from the front and ready pictures of the other sides that the user already has.

The ComfyUI routes are set up by `fetch-stack` alone (no conversion step), after the user registers the project's model folder with ComfyUI, and run the shipped workflows that the guides name. A brief that goes from pictures to a finished asset asks for `3d-from-views`, then `3d-refine`, then `3d-texture`, on one option A card. UltraTex is non-commercial: personal projects only; company work gets no option A for textures. Routes C and D need no model download. A route counts as verified on a machine class only after a pilot passes there. So far, TripoSR, TripoSG, Pixal3D, Direct3D-V3 and UltraTex have each been piloted on one machine with a 16 GB NVIDIA card on Windows 11, and the 3D stack records each pilot; every entry is still a candidate. TRELLIS.2 on trellis.cpp and routes C and D have no pilot, and no route has been piloted on any other machine class.

## Phase 2: Production

Run the chain only after the brief, route and rights are accepted. Use the installed project and scene Skills to preserve source and build the approved local viewer and still. Missing runtime or unsupported assets stop the dependent step.

The chain goes from pictures to a textured GLB. Each stage has a card in the [stage cards](references/stages.md): its need, entry, workflow file or command, input, output, check, owner and what has been seen.
- Stage 0, side pictures: asked of the creative designer as an `image-edit` job. Arda does not make them. Unverified as a reliable way to make matching views.
- Stage 1, coarse mesh (`3d-from-views`): Pixal3D, `3d_pixal3d_front_back.json`.
- Stage 2, refine (`3d-refine`): Direct3D-V3, `3d_direct3d_v3_refine_front_back.json` or `3d_direct3d_v3_refine_four_views.json`. Its front image is a normal map or clay image aligned with the mesh. For company work no local route makes that normal map today (Qwen-Image 2.1 is non-commercial, MoGe is personal only); a colour picture as the front image was not tried. Version 1.1 needs ComfyUI 0.49.0 or newer.
- Stage 3, texture (`3d-texture`): UltraTex, `3d_ultratex_views.json` when side pictures exist, else `3d_ultratex_one_image.json`. Personal use only: a company job ends untextured at stage 2, or goes back to route C or D.

Stages 1 to 3 ran in order on `nvidia-16gb` on 2026-12-14. The maintainer has not judged those meshes yet: they ran, they are not accepted.

## Phase 3: Verification and handoff

Validate the GLB and provenance, inspect actual output and report unverified viewing or rights. The verification gate requires actual results, not helper availability. Three stages follow the texture stage:
- Stage 4, check: `3d-asset-review/scripts/inspect-glb.mjs` on the final GLB.
- Stage 5, render: `threejs-scene-production/scripts/render-three.mjs`, a turntable with `--rotation`, and `--fps`, `--start-frame` and `--frame-count` set to Motion's frame range. The render helper states no mesh size limit; whether a mesh of about 1 million vertices renders in time is unverified.
- Stage 6, hand-off: `threejs-scene-production/scripts/shot-handoff.mjs capture`, then `validate`. For Motion this binds the current timeline fingerprint and the scene and output hashes; changed inputs require reproof.

Use the hand-over record of the creative-peers protocol when `audiovisual-review` carries it; otherwise the shot record of `shot-handoff.mjs`. Stages 4 to 6 are unverified on a ComfyUI mesh.

| Phase | Gate evidence and success criteria |
|---|---|
| Phase 1 -> 2 | Brief, route and rights accepted; option A card shown once for stages 1 to 3; the personal or company answer recorded before stage 3 |
| Phase 2, between stages | The stage output is looked at and recorded with its ComfyUI version; a wrong back, a turned limb or a missing part goes back to the stage that made it |
| Phase 2 -> 3, before render | inspect-glb returns ok: true on the GLB that will be delivered (the stage 3 output, or the stage 2 or stage 1 output when later stages are skipped); when the job is for Motion, the approved timeline fingerprint and Motion's frame range are known before stage 5 (a standalone viewer or PNG job has no timeline gate) |
| Phase 3, before hand-off | When the job is for Motion: the render receipt matches the frame range (at most 2,000 frames) and the frames were looked at; `validate` passes on the shot record; viewing and approval stay unverified until evidenced |

Rollback protocol: when the job is for Motion, a changed timeline reopens stages 5 and 6 only; a changed picture reopens every stage after it. Stop dependents, keep the earlier outputs, and return the change to its owner (the creative designer for pictures, Motion for the timeline) before the stages run again.

Recovery: preserve original and user-edited files and report the exact blocker; do not overwrite or fabricate proof. See [the worked example](examples/worked-example.md) using the installed Skill root.
