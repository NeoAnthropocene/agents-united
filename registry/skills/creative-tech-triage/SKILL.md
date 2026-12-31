---
name: creative-tech-triage
description: 'Use when a sound, image, video or 3D specialist must choose tools for a media job from the machine''s real capacity and put four plain options to the user. Trigger phrases: "which tools for this", "can this machine run it", "local model or service", "pick a route for the music", "local image model", "which ComfyUI workflow". Skip it when the route is already chosen, when no media tool is needed, or for the lead''s own planning.'
metadata:
  author: agents-universe
  version: "1.1.2"
  license: MIT
---

# Creative Tech Triage

## Overview & Purpose
Read the System Specs sheet, fit each stack entry, and give the user four options: **A** open models on this computer, **B** connected services, **C** external Skills, **D** native coding. The specialist picks the models; the user sees only options. Every figure is a starting heuristic, **unverified** on real machines.

## Execution Triggers
Use it in planning, before a media tool is installed, downloaded or proposed. Skip it when the user already named the route. **A job for the user's ComfyUI** (enlarge, cut out, relight, smooth, lip-sync ...) starts at the [workflow index](references/workflows/index.md): `node "${CLAUDE_SKILL_DIR}/scripts/workflow-catalog.mjs" find <job>`, then `node "${CLAUDE_SKILL_DIR}/scripts/run-template.mjs"`. Build no own graph.

## Input/Output Requirements
Input: the System Specs sheet (the `system-specs` Skill), the stack (one JSON file per modality with its pin page, listed in [stacks](references/stacks/index.md)), the needs (sound: `music`, `music-vocals`, `sfx`, `speech`, `transcription`, `word-times`, `isolation`, `music-cover` (ComfyUI; own or public-domain recording); image: `image`, `image-edit`, `image-control` (from a photo's colour regions and depth), see [image](references/image.md); video: `text-to-video`, `image-to-video`, see [video](references/video.md), many versions: references/film-series.md; 3D: `3d-scene`, `3d-from-image`, `3d-realistic`, `3d-from-views`, `3d-refine`, `3d-texture` (ComfyUI, [templates](references/workflows/index.md), [3d-refine](references/3d-refine.md), [3d-texture](references/3d-texture.md)), `3d-buildable` (print, cut, build; [3d](references/3d.md))), the answers on use and region, and the connected servers. Output: option cards and the lead's `ask-user` request. **Evidence to attach**: the sheet's collected-at time, the machine class, and "unverified on <class>" for every option A route.

## Step-by-Step Runbook
1. Run `system-specs check`. Never run `collect`; the lead owns the sheet.
2. If a field the stack needs is unknown, run `node "${CLAUDE_SKILL_DIR}/scripts/probe-extra.mjs"` for those fields only. It writes an addendum; ask the lead to run `collect --addendum <file>`, and pass `--addendum <file>` to `triage.mjs options` so overlaid values are noted "measured by specialist, pending sheet update".
3. Run `node "${CLAUDE_SKILL_DIR}/scripts/triage.mjs" options` with the sheet, the stack, the needs and the answers. See [fit-rules](references/fit-rules.md), [method](references/method.md) and, for Hugging Face sizes, [hf-hardware-fit](references/hf-hardware-fit.md).
4. Hand over the printed `ask-user` request to the lead, word for word. The lead asks; the specialist never does. The order stays A, B, C, D; the recommended option is marked, not moved.
5. After the pick and each consent in the journey, run `node "${CLAUDE_SKILL_DIR}/scripts/fetch-stack.mjs"` for option A (3D on trellis.cpp: then `node "${CLAUDE_SKILL_DIR}/scripts/convert-stack.mjs"`). Each refuses without them.
6. Run the bounded smoke test: for sound a warm-up and a 5-second and 10-second clip, stopped at twice the estimate ([method](references/method.md)); for image one 512-pixel image; for video, on a GPU or a Mac only, one short clip; for 3D one 512-resolution or template run, 10-minute cap. Report the real figures.

## Code & Config Exemplars
Worked example: references/asking.md. Runtimes: [cards](references/runtimes/index.md). Cut-outs: references/helpers.md. Voice: references/models/voice-isolator.md, references/models/voxcpm2.md. Fit: `node "${CLAUDE_SKILL_DIR}/scripts/hf-fit.mjs" --sheet <sheet> --stack <stack>`; packs: `${CLAUDE_SKILL_DIR}/scripts/custom-node.mjs`, references/custom-nodes.md (references/custom-nodes.json); imports: `${CLAUDE_SKILL_DIR}/scripts/lib.mjs`, `${CLAUDE_SKILL_DIR}/scripts/fit-video.mjs`, `${CLAUDE_SKILL_DIR}/scripts/fit-3d.mjs`, `${CLAUDE_SKILL_DIR}/scripts/fit-image.mjs`, `${CLAUDE_SKILL_DIR}/scripts/fit-comfy-stage.mjs`, `${CLAUDE_SKILL_DIR}/scripts/fit-registry.mjs`, `${CLAUDE_SKILL_DIR}/scripts/workflow-job.mjs`, `${CLAUDE_SKILL_DIR}/scripts/licence-regions.mjs`.

## Edge Cases & Error Recovery
- **No sheet**: ask the lead to collect; `audio-generation`'s probe only when no sheet can exist.
- **Option A does not fit**: one "not suitable on this computer" line with the reason.
- **ComfyUI "not found", but the task could use it**: ask for its folder once, through the lead ([asking](references/asking.md)).
- **No answer is no consent**: install nothing.
- **A gated maker repo without an allowed mirror**: the user signs in; follow [hf-access](references/hf-access.md).
- **`fetch-stack` exit 3 or 4**: a file or archive was unsafe (3), or the run stopped after writing (4, with what it kept); report it.
- **Anti-patterns**: running `collect`; installing before the pick; running `sudo`; touching a Hugging Face token; a download from a repo outside the allowed list; calling a figure measured.

## Verification Checklist
- [ ] The sheet's collected-at time and the machine class are stated.
- [ ] The question had options in the order A, B, C, D, one marked recommended, and the lead asked it.
- [ ] Nothing was installed before the pick, the licence acceptance and the machine-wide go-ahead.
- [ ] Every figure says "assuming a 100 Mbit/s connection" or "unverified".
- [ ] No token, user name or absolute path entered a brief, log or record.
