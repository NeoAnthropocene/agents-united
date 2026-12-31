# Stage cards: pictures to a textured GLB to a turntable on Motion's timeline

Arda holds a shell and runs these stages himself. Each card says what the stage needs, how it runs, what it checks and what has been seen. The facts come from the triage guides `creative-tech-triage/references/3d.md`, `3d-refine.md` and `3d-texture.md`, the stack `stacks/3d.json` and the `--help` of each helper. Where a card says "unverified", no run has been seen.

## How a ComfyUI stage runs

Stages 1 to 3 follow the same five steps.
1. Run `node "<triage>/scripts/triage.mjs" options --sheet <sheet> --stack <triage>/references/stacks/3d.json --need <need> --use personal|company ...`. Ask the user the `ask-user` block word for word. One option A card covers stages 1 to 3. On a ComfyUI older than 0.49.0, the triage offers Direct3D-V3 1.1 for `3d-refine` behind an "update ComfyUI" step: ask the user before that machine-wide change.
2. After the pick and each consent, run `node "<triage>/scripts/fetch-stack.mjs" --stack <stack> --sheet <sheet> --project <project> --entry <entry id> --package <package id>`. fetch-stack refuses a ComfyUI entry without `--sheet`. The files land in `media/models/3d/`.
3. The user registers that folder as an extra model path of ComfyUI, once per project.
4. Run the shipped workflow with `run-template.mjs` of `creative-tech-triage` (`show` first, it names the pictures and the model that it takes), by hand in ComfyUI, or through `comfy-mcp` when the user opted into it (`mcp-setup/references/comfy-local.md`; its download and install tools stay denied).
5. Copy the output into the project, look at it, and record it in the project record `media/3d.json` with the ComfyUI version.

The shipped workflows are in `creative-tech-triage/references/workflows/`. Load one only after the user picked its entry.

## Stage 0: Side pictures

- **Need:** `image-edit`, asked of the creative designer. Arda does not make these pictures.
- **Entry:** the `image-edit` route is chosen by the creative designer's triage, under its own go-ahead. The creative designer runs it itself: it has a shell.
- **Run:** the creative designer's `image-edit` job, from the front picture. Ask for the back and the sides in the same pose, at the same scale, on a plain background.
- **Input:** the front picture.
- **Output:** a back picture and, for four views, a left and a right picture. Left and right are the object's own sides.
- **Check:** look at every picture by eye before it goes on. In the pilot, one edit copied the front belt buckle onto the back and turned a leg; another turned the side view three-quarters. Ask for a repaint; do not pass a wrong view on.
- **Owner:** the creative designer asks and delivers; Arda checks the pictures against the front.
- **Verified on:** unverified as a reliable way to make matching views.

## Stage 1: Coarse mesh

- **Need:** `3d-from-views`.
- **Entry:** `3d.a.pixal3d-multiview.comfy` (Pixal3D in ComfyUI; MIT, its image encoder under the DINOv3 licence).
- **Run:** the workflow `3d_pixal3d_front_back.json`. Load the front picture and the back picture.
- **Input:** the front and back pictures from stage 0 or from the user.
- **Output:** a GLB, about one unit tall, facing +Z, about 700,000 triangles, saved in the project.
- **Check:** look at it from the front and the back. A wrong back stays wrong in every later stage, so a bad back returns to stage 0 for new pictures.
- **Owner:** Arda.
- **Verified on:** pilot on `nvidia-16gb`, 2026-12-14: it ran in 42 to 44 s. The maintainer has not judged the mesh yet. Other cards and Linux: unverified.

## Stage 2: Refine

- **Need:** `3d-refine`.
- **Entry:** `3d.a.direct3d-v3-1.comfy` (version 1.1) or `3d.a.direct3d-v3.comfy` (version 1.0). Version 1.1 needs ComfyUI 0.49.0 or newer: read `creative-tech-triage/references/3d-refine.md`, "Version 1.1 or 1.0". On an older ComfyUI the triage offers it behind an update step; when the user would rather not update, the refine waits (no fallback to version 1.0).
- **Run:** the workflow `3d_direct3d_v3_refine_front_back.json`, or `3d_direct3d_v3_refine_four_views.json` when the sides carry detail that matters more than the last sharpness of the front. Load the stage 1 mesh as it is in Load 3D (Advanced). The shipped workflows keep the template's settings and already name the files that version 1.1 installs (`dino_v3_vit_h_bf16.safetensors` in the `CLIPVisionLoader` node and the `direct3d_v3_1.1_*` files in the three `UNETLoader` nodes, titled 512, 1024 and 1536), so nothing needs renaming; for version 1.0, pick the `direct3d_v3_*` files without `1.1` in those three nodes; for the `_1024` (two-stage) package, bypass the stage-3 group and set the `RemeshMesh` remesh resolution to 1024.
- **Input:** the stage 1 mesh and its front image, aligned with it, in the same pose: normal map or clay image recommended; colour picture accepted by the maker, untried here. The extra views take the same kind of image for the back (and the sides). Making the normal or clay image is a separate image job asked through the lead under its own triage, like stage 0.
- **Gap:** for company work no local route makes that normal map today. The maker's own tool, Qwen-Image 2.1, is non-commercial, and MoGe is personal only. A colour picture as the front image would avoid the gap, but the colour picture as the front image was not tried here. Say so before the stage; do not guess a substitute.
- **Output:** a denser GLB, about 1 million vertices and 2 million triangles, without texture. It keeps the shape and size of its input.
- **Check:** look at clay renders from the front and the back. The refine cannot repair a wrong shape.
- **Owner:** Arda.
- **Verified on:** pilot on `nvidia-16gb`, 2026-12-14: the front-and-back refine of the Pixal3D mesh took 448 s with Direct3D-V3 1.1 on a ComfyUI development build, with the maker's front normal map and a normal map made from a colour back picture. The maintainer has not judged the mesh yet. Version 1.1 on a released ComfyUI: no release has it. A colour picture as the front image: not tried.

## Stage 3: Texture

- **Need:** `3d-texture`.
- **Entry:** `3d.a.ultratex.comfy` (UltraTex in ComfyUI).
- **Licence:** personal use only (FLUX Non-Commercial License). Ask the personal or company question before this stage. A company job ends untextured at stage 2, or goes back to route C or D. Do not offer this stage for company work.
- **Run:** the workflow `3d_ultratex_views.json` when pictures of the back and both sides exist; otherwise `3d_ultratex_one_image.json`, where the sides it cannot see are invented to match the front.
- **Input:** the stage 2 mesh (or the stage 1 mesh), the front picture, and for the views workflow the back, left and right pictures.
- **Output:** a GLB with a 4096-pixel albedo map and metallic and roughness maps. The mesh is decimated to 700,000 faces before the bake.
- **Check:** look at the textured mesh from the front, the back and both sides. Colours in the wrong places mean a picture that does not match the mesh outline.
- **Owner:** Arda.
- **Verified on:** pilot on `nvidia-16gb`, 2026-12-14: it took about 1 minute. The maintainer has not judged the result yet. Other cards: unverified.

## Stage 4: Check

- **Need:** none; this is a check of the stage 3 GLB, or of the stage 2 GLB for a company job.
- **Entry:** none. The helper is `3d-asset-review/scripts/inspect-glb.mjs`.
- **Run:** `node <skill-root>/scripts/inspect-glb.mjs inspect --project <absolute-project-root> --asset <relative-glb> --budgets <relative-json> --out <new-relative-report.json>`. The budgets file has exactly `maxBytes`, `maxTriangles`, `maxTextureDimension` and `maxTextureBytes`. The pinned validator must be present in the project's `media/3d-runtime` setup.
- **Input:** the GLB and the budgets.
- **Output:** a report file.
- **Check:** read the errors, metrics and validator result. The inspector rejects some glTF forms (extensions, sparse or interleaved accessors, deformation); a rejection is a finding to report, not something to hide. A zero exit is not a viewing.
- **Owner:** Arda; the rights record goes to the reviewer.
- **Verified on:** unverified on a ComfyUI mesh.

## Stage 5: Render

- **Need:** none; this is a turntable for Motion.
- **Entry:** none. The helper is `threejs-scene-production/scripts/render-three.mjs`.
- **Gate:** run it only after the timeline fingerprint is approved and the frame range is known.
- **Run:** `node <skill-root>/scripts/render-three.mjs --project <absolute-project> --asset <relative-glb> --output-dir <relative-directory> --out <relative-receipt> --width <px> --height <px> --fps <fps> --start-frame <frame> --frame-count <count> --rotation <rad/s>`. Set `--fps`, `--start-frame` and `--frame-count` to Motion's frame range. For one full turn over the range, set `--rotation` to 2 x pi x fps / frame-count.
- **Input:** the final GLB (the stage 3 output, or the stage 2 or stage 1 output when later stages are skipped) and Motion's frame range.
- **Output:** a frame sequence of opaque PNGs on white, and a receipt that records the source, parameters, runtime and frame hashes.
- **Limits the source states:** width and height up to 4096; fps up to 240; frame count from 1 to 10,000; a capture deadline of 30 s unless `--deadline-ms` says otherwise (from 1,000 to 600,000 ms); a project-local pinned Three.js and Playwright are required. The source states no mesh size limit. A refined mesh has about 1 million vertices, and whether the render finishes in time on it is unverified.
- **Preconditions for a hand-off:** the render's own limit is 10,000 frames, but `shot-handoff.mjs capture` rejects a receipt with more than 2,000 frames, so cap the frame count at 2,000. fps, width and height equal the timeline's, and the frames lie inside the scene's range. The project record `media/3d.json` must exist and pass its delivery check.
- **Check:** open some frames, and compare the frame count with the range.
- **Owner:** Arda.
- **Verified on:** unverified on a ComfyUI mesh.

## Stage 6: Hand-off

- **Need:** none; this binds the render to Motion's timeline.
- **Entry:** none. The helper is `threejs-scene-production/scripts/shot-handoff.mjs`.
- **Run:** `node <skill-root>/scripts/shot-handoff.mjs capture --project <absolute-project> --timeline <relative-timeline.json> --render <relative-receipt> --scene <id> --out <new-shot.json>`, then `node <skill-root>/scripts/shot-handoff.mjs validate --project <absolute-project> --shot <relative-shot.json>`. The default project record is `media/3d.json`; `--file` names another. Read `threejs-scene-production/references/contract.md` first.
- **Input:** the stage 5 receipt and Motion's timeline.
- **Output:** a shot record bound to the timeline fingerprint.
- **Preconditions:** the render runtime equals the project record's renderer; the viewer and the PNG proof equal the project record; the saved format report (stage 4) is an ok format report for the same GLB and budgets, and capture re-runs the validator on it.
- **Check:** `validate` passes on the shot record. A receipt is not a viewing or an approval.
- **Owner:** Arda hands the record back to the lead (relay mode, the default). Direct to Motion only in team mode, when the brief names Motion and the peer is reachable (`subagent-3d-designer.md`, "Parallel Work, Handoff"). Use the hand-over record of the creative-peers protocol when `audiovisual-review` carries it; otherwise the shot record of `shot-handoff.mjs`.
- **Verified on:** unverified on a ComfyUI mesh.
