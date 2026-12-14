---
name: creative-tech-triage
description: 'Use when a sound, image, video or 3D specialist must choose tools for a media job from the machine''s real capacity and put four plain options to the user. Trigger phrases: "which tools for this", "can this machine run it", "local model or service", "pick a route for the music", "local image model". Skip it when the route is already chosen, when no media tool is needed, or for the lead''s own planning; the 3D stack arrives in a later step.'
metadata:
  author: agents-united
  version: "1.0.0"
  license: MIT
---

# Creative Tech Triage

## Overview & Purpose
Read the machine's System Specs sheet, fit each stack entry to it, and give the user four options: **A** open models on this computer, **B** connected services, **C** external Skills, **D** native coding. The specialist picks the models; the user sees only options. Every speed, memory and setup figure is a starting heuristic, **unverified** on real machines.

## Execution Triggers
Use it during planning, before any tool for a media job is installed, downloaded or proposed. Skip it when the user already named the route.

## Input/Output Requirements
Input: the System Specs sheet (see the `system-specs` Skill), the stack (references/stacks/sound.json, references/stacks/image.json, references/stacks/video.json or references/stacks/3d.json, with generated pin pages references/stacks/sound.md, references/stacks/image.md, references/stacks/video.md or references/stacks/3d.md), the needs (sound: `music`, `music-vocals`, `sfx`, `speech` (text to speech), `transcription` (speech to text), `isolation`, `music-cover` (ComfyUI; own or public-domain recording); image: `image`, `image-edit`, `image-control` (from a photo's colour regions and depth), see [image](references/image.md); video: `text-to-video`, `image-to-video`, see [video](references/video.md); 3D: `3d-scene`, `3d-from-image`, `3d-realistic`, `3d-from-views` (ComfyUI; a coarse mesh from two to four pictures of one object), `3d-refine` (ComfyUI; more detail on an existing mesh, see [3d-refine](references/3d-refine.md)), `3d-texture` (ComfyUI; textures for an existing mesh, see [3d-texture](references/3d-texture.md)), see [3d](references/3d.md)), the answers on use and region, and the connected servers. Output: option cards and the lead's `ask-user` request. **Evidence to attach**: the sheet's collected-at time, the machine class, and the label "unverified on <class>" for every option A route.

## Step-by-Step Runbook
1. Run `system-specs check`. Never run `collect`; the lead owns the sheet.
2. If a field the stack needs is unknown, run `node "${CLAUDE_SKILL_DIR}/scripts/probe-extra.mjs"` for those fields only. It writes an addendum; ask the lead to run `collect --addendum <file>`, and pass `--addendum <file>` to `triage.mjs options` so overlaid values are noted "measured by specialist, pending sheet update".
3. Run `node "${CLAUDE_SKILL_DIR}/scripts/triage.mjs" options` with the sheet, the stack, the needs and the answers. The fit rules are in [fit-rules](references/fit-rules.md); the steps are in [method](references/method.md); Hugging Face sizes are in [hf-hardware-fit](references/hf-hardware-fit.md).
4. Hand over the printed `ask-user` request to the lead, word for word. The lead asks the user; the specialist never asks. The order stays A, B, C, D and the recommended option is marked, not moved ([asking](references/asking.md)).
5. After the pick, and only after each consent in the journey in [asking](references/asking.md), run `node "${CLAUDE_SKILL_DIR}/scripts/fetch-stack.mjs"` for option A (for 3D on trellis.cpp, then `node "${CLAUDE_SKILL_DIR}/scripts/convert-stack.mjs"`). Each refuses without them.
6. Run the bounded smoke test: for sound a warm-up and a 5-second and 10-second clip, stopped when the projection passes twice the estimate ([method](references/method.md)); for image one 512-pixel image ([image](references/image.md)); for video, on a GPU or a Mac only, one short clip; for 3D one 512-resolution run (for `3d-from-views` one two-view run, for `3d-refine` one two-stage refine), 10-minute cap. Report the real figures.

## Code & Config Exemplars
Worked examples: [asking](references/asking.md). Runtime cards: [runtimes](references/runtimes/index.md). Cut-outs: references/helpers.md. Before a voice clean-up, read the isolator's limits in [voice-isolator](references/models/voice-isolator.md). Fit per model, precision: `node "${CLAUDE_SKILL_DIR}/scripts/hf-fit.mjs" --sheet <sheet> --stack <stack>`; the scripts share the fit code in `${CLAUDE_SKILL_DIR}/scripts/lib.mjs`, `${CLAUDE_SKILL_DIR}/scripts/fit-video.mjs`, `${CLAUDE_SKILL_DIR}/scripts/fit-3d.mjs`, `${CLAUDE_SKILL_DIR}/scripts/fit-image.mjs`, `${CLAUDE_SKILL_DIR}/scripts/fit-comfy-stage.mjs` and `${CLAUDE_SKILL_DIR}/scripts/fit-registry.mjs` (imported, never run alone). Re-read a repo with `node "${CLAUDE_SKILL_DIR}/scripts/hf-fit.mjs" --refresh <repo>` only when the snapshot is broken.

## Edge Cases & Error Recovery
- **No sheet**: ask the lead to collect; use `audio-generation`'s probe only when no sheet can exist.
- **Option A does not fit**: one "not suitable on this computer" line with the reason; never hide it.
- **ComfyUI "not found", but the task could use it**: ask for its folder once, through the lead ([asking](references/asking.md)).
- **A timed-out answer is not consent**: install nothing.
- **A maker repo is gated and no allowed mirror serves it**: the user signs in themselves; follow [hf-access](references/hf-access.md).
- **`fetch-stack` exit 3 or 4**: a file did not verify or an archive was unsafe (3), or the run stopped after writing (4, which lists what it kept); report it to the lead.
- **Anti-patterns**: running `collect`; installing before the pick; a `sudo` command run by the agent; reading, printing or passing a Hugging Face token; a download from a repo outside the allowed list; calling a figure measured.

## Verification Checklist
- [ ] The sheet's collected-at time and the machine class are stated.
- [ ] The question had options in the order A, B, C, D, one marked recommended, and the lead asked it.
- [ ] Nothing was installed before the pick, the licence acceptance and the machine-wide go-ahead.
- [ ] Every figure says "assuming a 100 Mbit/s connection" or "unverified".
- [ ] No token, user name or absolute path entered a brief, log or record.
