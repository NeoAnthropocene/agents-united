# Plan 056: Scenarios for the local image and video models

Status: in progress. Started 2026-12-18.

## Goal

The maintainer asked for the same treatment that Ideogram 4.6 got (ADR 0100): for each listed model, ready scenarios with fixed, tried settings, so that a creative agent picks one from the request and does not build its own graph. They are stored in the workflow index of `creative-tech-triage` (ADR 0103) and found with `workflow-catalog.mjs find`.

Source: `Thefrizzy1/The_frizzy1-Workflows`, commit `07d55733752773fb479435ecc7569674f171553d`. The workflow files are MIT. The models keep their own licences.

## Rules

- Use the quantized models that are already in the library. Download nothing. A scenario that needs a missing file is written down as "not tried, needs X".
- Install no node pack.
- One job on the graphics card at a time, and only when its queue is empty.
- A graph taken from the source keeps its credit and its MIT notice. Check each model's licence at its own page.
- Say "tried" only for a setting that ran here, with the date, the time and the peak of graphics memory.
- A tuned scenario must beat or add to what the index offers today. Compare with the official template where there is one. Drop it when it does not.

## What was found on 2026-12-18 (names only, nothing has run yet)

ComfyUI here knows every node of the source files, except in the "max" H3 file.

| Source | Scenarios | Ours in place of the source's file | Missing here |
|---|---|---|---|
| Qwen Image 2.1 | 2K picture, quality | all present | - |
| Qwen Image 2.1 ultimate | edit; pose, depth and edge control; Turbo | - | Turbo model, control model, Lotus depth, the six-step LoRA |
| FLUX 3 Klein | picture; edit with up to 4 pictures; light one-photo edit | all core files present | the prompt upsampler (the agent can write the longer prompt itself) |
| MOSS-Image | picture; layout with boxes; edit; new picture in the shape of a photo | `qwen3.5_9b_int8_convrot` for `qwen3.5_9b_w4a8_gptq` | the four-step LoRA, MoGe 3 (look for another depth model that is here) |
| SeedVR2 | picture; video with its sound | `seedvr2_7b_int8_convrot` for the 3B in the video file | - |
| MiniMax H3 ultimate | text, picture, references, several frames, longer clip | `qwen3vl_32b_minimax_h3_int8_convrot`, `minimax_h3_video_vae_fp16`, `minimax_h3_latent_upscaler_3d_fp16`, `minimax_h3_fl2v_turbo_4step_v0.1`, RIFE 4.26 | the control model (pose), RelayVSR, the 2K LoRA, the Turbo LoRA for references |
| MiniMax H3 ultimate max | the same, in 4 steps, and Ripple | - | three node packs and the pi-H3, Steppe and Ripple files: **documented only** |
| Pika H3 Flex | picture to video | - | all four Pika LoRAs: **documented only** |
| LTX 2.5 ultimate | text, picture, first and last frame, longer clip, sound | `ltx-2.5-22b-distilled-transformer-comfy-int8-convrot` for the nvfp4 file | RelayVSR and the 2.5 control LoRAs (union control, clean plate, slow motion, cinemagraph, layout, ingredients) |
| Story creator | a script to a film of several shots with music | Qwen Image 2.1 without Turbo, the H3 files above, `yue2_3b_int8_convrot` | Turbo files |

Two links in the request were the same. The line "fastest: pi-H3" pointed to the normal H3 folder. Its text matches `minimax/h3-ultimate-max-12gb`, so that folder was read for it.

## Steps

1. **Read** (three workers at the same time, read-only): images (Qwen, FLUX 3, MOSS), video (H3, Pika, LTX), SeedVR2 with the story creator. Each returns one table: scenario, when to use it, the settings that matter and why, the files, the licence, and how it differs from the official template and from our index.
2. **Choose** (lead): the final list of scenarios, at most one or two for each job. Not a copy of every mode.
3. **Build**: each scenario as a tuned setting of an official template where that is enough, otherwise as a small workflow file of its own. The large source files hold many switches and are not copied.
4. **Try** (lead, one at a time on the card): the same prompt and source for the template and for our scenario. Look at each picture and at frames of each clip. Order: SeedVR2, FLUX 3, Qwen, MOSS, LTX, H3, story.
5. **Write**: `jobs.json`, then `workflow-catalog.mjs page`; a short choosing page for the models in `generative-media-prompting` where the choice needs more than one line; the model cards; the prompt advice for each model.
6. **Agents**: check that the picture and motion designers and the lead reach the new scenarios with what ADR 0103 put in place. Change their text only if a live run shows a gap.
7. **Check**: tests first for each new rule; focused tests, type check, the repository check; one live run of a designer for a picture job and one for a video job.
8. **Draft pull request** to `dev`.

## Open questions for the maintainer

None block the work. At the end he gets a list of the missing files with what each would add, so that he can decide about downloads.

## Log

- 2026-12-18: plan written; models and nodes compared by name.
