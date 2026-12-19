# Plan 056: Scenarios for the local image and video models

Status: merged as pull request #419 on 2026-12-19. Started and built 2026-12-18.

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
- 2026-12-18, 20:04 to 21:20: three Sonnet workers read the source files; one more wrote the H3 card. The lead ran about 60 jobs on the card, one at a time, and looked at every picture and at six frames of every clip.
  - **First the index was repaired.** It said "files missing" for a file behind a switch that is off, and for a model that is here in another precision (nvfp4, gptq). It could not send a list of boxes or leave an optional picture out. `find` now also says whether our own workflows are ready.
  - **On the shelf now:** five workflow files (two pictures in one, new frame, start and end, same person and voice, go on with sound) and eleven tuned templates. The choosing page is `local-scenarios.md` in `generative-media-prompting`, with a test that keeps page and index the same.
  - **What the tests changed against the source:** the 4-step LoRA of H3 needs 8 steps from words alone and above 5 seconds, and breaks with reference pictures. Qwen did not take a person out of a picture; FLUX 3 did. FLUX 3 did not turn a teapot; Qwen did. 40 steps of Qwen at 2048 pixels showed no gain over 25. A cut-out with Qwen had a purple ground and was dropped.
  - **Licence:** H3 is not licensed in the EU, the UK, South Korea and the USA. Each H3 line says so and names the LTX 2.5 way where there is one.
  - **Live:** a picture designer and a motion designer (Sonnet, the Claude Bundle from this branch) got one ordinary request each. Both found the right workflow without a name in the request. The picture one kept away from Qwen because the shop sells the product. No role file had to change.
  - **The story creator** became a paragraph of advice on the page, not a workflow: its source joins models that are already on the shelf.
  - **Not done:** the lead of the agency and the other agent programs were not run. One seed each. The "longer clip" mode of LTX was not tried. Pose, depth and edge control for H3 and Qwen, and the control LoRAs of LTX 2.5, need files that are not here.

- 2026-12-18, evening: the maintainer listened to five clips. The voice is the same in the first clip, the new scene and the longer clip. The clearest is the clip of the live designer (H3, 8 steps, 10 seconds); LTX 2.5 comes next, with odd hand movements. The longer clip had a fault in the voice at second 6. An Antigravity worker that can hear found nonsense words there, with 4, 8 and 20 steps. The prompt left two seconds without a part. With timed parts and "silent, her mouth closed" the worker heard only the line, in two of two new clips.

- 2026-12-18, 23:16 to 2026-12-19, 00:20: the maintainer chose groups 1 and 2, and seven files were downloaded (10.9 GB, each SHA-256 equal to the pin): two newer fast LoRAs, the pose model, four Pika LoRAs. ComfyUI has official templates for all of them, so little was built new.
  - **Pose:** `video_h3_move_like_this` (a person from a picture) and `moves-for-a-figure` (a figure from words) followed every move of a test clip that H3 made itself. The index had nothing of ours for that job before.
  - **Fast files:** person and product now takes 66 seconds in place of 112. One file now serves a start picture, text and the longer clip, always with 8 steps. An Antigravity worker heard no nonsense words in the five new clips with speech.
  - **Pika:** `video_h3_strong_movement`. More free movement; speech was cleaner with the fast file.
  - **Not done:** one or two seeds each, one source clip for the moves, no depth or edge control, and no designer was run live on the two new workflows.
- 2026-12-19, 00:29: the maintainer listened to the repaired longer clip and to a 10-second clip with the newer fast file. Both voices sound right to him.

- 2026-12-19, 00:32 to 01:05: the maintainer asked whether the work is really complete for the motion and image agents. It was not. Seven live runs with Sonnet (headless, one 16 GB card) and a reading of every page that leads to the index:
  - **Found the right workflow at the first search:** both motion designers, the picture designer, and the team for a wide banner and a running dog.
  - **Did not:** the team for a person with a product. See the page `local-scenarios.md` for what happened and what changed.
  - **Gaps on paper, closed:** the page for local footage in `video-generation` and the shared versions of the lead, the picture designer and the motion designer (used by hosts other than Claude) did not name the index at all. They do now, and a test keeps it so.
  - **Scripts:** `find` names neighbouring jobs and says that nothing leaves the computer; `show` adds the words that worked and a command to copy; `look` shows six frames of a supplied clip.
  - **Not tested:** the agents on Cline and Antigravity, and what any of these clips sound like.

## Files that are not here, and what each would add

Not tried. What each adds is what its maker or the source says, and the times are our guess.

| File | Adds |
|---|---|
| H3 2K LoRA | a 2K clip without the separate enlarger |
| Qwen 2.1 Turbo model (7.3 GB) and its six-step LoRA; Qwen control model (3.8 GB) | Qwen pictures in a third of the time; pictures after a pose or depth map |
| MOSS four-step LoRA | a poster in a few seconds |
| LTX 2.5 control LoRAs | remove a thing from a clip, slow motion, a moving detail in a still picture, pose |
| RelayVSR | a second enlarger for clips, for longer clips |
| Three node packs with the pi-H3 (two of 2.2 GB), Steppe (0.5 GB) and Ripple (0.3 GB) files | H3 in 4 steps in all modes. Third-party code, so it needs its own check |
