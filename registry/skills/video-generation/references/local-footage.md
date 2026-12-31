# Local footage: open models on this computer

Generated footage can also come from open models on this computer, offered only when `creative-tech-triage` is installed in this install. Never assume it is present. A local clip still needs the generated-footage opt-in that the lead records for any generated shot, the approved shot need and the rights of every reference picture. It costs no money, so there is no spend ceiling, but the download size, setup time and run time count against the schedule.

## Who does what

1. **Motion runs the triage.** On the System Specs sheet the brief names, run `creative-tech-triage` for the shot's need. It reads the machine, fits the video stack to it and prints the options A to D.
2. **The lead asks the user.** the lead puts the printed options to the user word for word, with each option's licence line. Nothing is downloaded or installed before the pick. A large download, the licence acceptance and a ComfyUI install are each asked separately, as the triage prints them.
3. **Motion sets up and runs the pick.** After the go-ahead, `fetch-stack.mjs` downloads the picked entry's pinned files into the project. Then the clip is made by following the runtime card of that entry.
4. **Back to the footage runbook.** The clip is saved under `media/assets/` and goes through step 5 onwards of the Skill: inspection, the shot sheet and the hand-off.

## The needs and their engines

Option A covers three needs. Each engine is offered only where the triage's fit rule allows it on this machine.

| Need | What it makes | On stable-diffusion.cpp | In ComfyUI |
|---|---|---|---|
| `text-to-video` | a clip from a text prompt | Wan 2.2 A14B, Wan 2.2 TI2V-5B, Wan 2.1 1.3B | Wan 2.2 TI2V-5B, MiniMax H3 |
| `image-to-video` | a clip that starts from a still (a supplied picture or an approved still from Creative) | Wan 2.2 A14B (image to video), Wan 2.2 TI2V-5B | Wan 2.2 TI2V-5B, MiniMax H3 |
| `video-with-audio` | a clip with synced sound | LTX-2.5 dev (experimental) | LTX-2.5 |

- **stable-diffusion.cpp** is a pinned build that the triage sets up.
- **ComfyUI** is the user's own install. A found ComfyUI is used as it is. Otherwise, installing it is a separate question. The ComfyUI entries run the template that the triage names, after the user registers the project's model folder with ComfyUI.
- **Apple silicon:** the FastMetal entries are held and not offered.
- **Licences:** Wan is Apache-2.0. MiniMax H3 and LTX-2.5 have community licences with conditions, which the triage prints; the lead records the user's decision.
- **Synced sound:** the sound of a `video-with-audio` clip is a draft. Keep it apart from the picture for Sound's consent, listening and finishing decision, as step 6 says.

## When the user's ComfyUI is there

The triage answers "which model fits this computer". A shot often asks for more: a person who copies the moves of a clip, a person and a product together, a spoken line, fast action, the same shot made longer. For these, and for every clip once ComfyUI answers, start at `references/workflows/index.md` of `creative-tech-triage`, whose scripts do the work:

1. `workflow-catalog.mjs find "<the user's words>"` names the workflows that are ready here. Ours come first; they were tried, and their settings are set.
2. `run-template.mjs show <workflow>` says which files it takes and gives the words that worked. The whole page is `references/local-scenarios.md` of `generative-media-prompting`.
3. `run-template.mjs look <clip>` shows size, length and six frames of a clip that the user gave. Use them to write its movement in words, by seconds.
4. `run-template.mjs run <workflow> ...` makes the clip and puts six frames and a record beside it.

These models make natural sound together with the picture. A sound of your own goes onto the clip with the workflow `video_own_sound`, without ffmpeg.

Consent, licence, seed and shot sheet stay as on this page. A missing file is a question to the user, with size and licence.

## The guide and the ComfyUI templates

Read `creative-tech-triage/references/video.md` before proposing a route. It holds the fit rule, the licence card, the smoke test and the measured runs, including memory peaks and the tiled VAE decode that keeps Wan 2.2 TI2V-5B inside 8 GB.

A ComfyUI entry runs one of Comfy-Org's own templates, from `Comfy-Org/workflow_templates` at revision `e7cd011d` (pinned in the stack). Before the first run, apply the entry's `Workflow` line on the stack page `creative-tech-triage/references/stacks/video.md`: it lists the loader and decode changes that the lane makes to the template.

| Entry | `text-to-video` | `image-to-video` |
|---|---|---|
| Wan 2.2 TI2V-5B | `video_wan2_2_5B_ti2v.json` | the same template, with the still |
| MiniMax H3 | `video_minimax_h3_t2v.json` | `video_minimax_h3_i2v.json` |
| LTX-2.5 (`video-with-audio`) | `video_ltx2_5_t2v.json` | `video_ltx2_5_i2v.json` |

The stable-diffusion.cpp entries need no template: their runtime card in the triage gives the `sd-cli` command and each file's slot.

## Takes and the record

- **Takes:** each take is a new file with its own recorded integer seed. There is no hidden batch and no silent switch to another engine or to a hosted provider.
- **Shot sheet:** for every local clip, record:
  - the route (`local`);
  - the stack entry label and the pinned model revision;
  - the runtime and its pinned tag, or the ComfyUI version;
  - the seed and parameters (size, frames, frame rate, steps);
  - the input still, if any;
  - the licence line the user accepted.
- **Unverified figures:** every speed, memory and setup-time figure from the triage is unverified until a maintainer pilot passes on that machine class.
