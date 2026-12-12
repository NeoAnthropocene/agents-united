---
name: generative-media-prompting
description: "Use when a local image or video model has been chosen (usually by creative-tech-triage) and the agent must write the prompt, pick the mode, size, frames and settings, and assemble the checked stable-diffusion.cpp command or ComfyUI template record. Trigger phrases: write the prompt for Wan, Z-Image prompt, which flags for Qwen-Image-Edit, LTX frame count, image-to-video prompt, prompt this model. Skip it for choosing a model or downloading files (creative-tech-triage), for hosted image recipes (image-generation) and for video governance and QA (video-generation)."
metadata:
  author: agents-united
  version: 1.0.0
  license: MIT
---

# Generative Media Prompting

Prompt, mode, size and a checked stable-diffusion.cpp command line or ComfyUI template record for a chosen local model.

## Overview & Purpose

`creative-tech-triage` answers "which model and which files". This Skill answers "how to write the prompt, which mode and flags, which size, frames and settings". It reads one card and one mode file per job. No model has run a prompt from this Skill yet: it states the makers' rules and the runtime's flags, and claims no better output.

## Execution Triggers

Load after a local model is picked, or when the user asks how to prompt or set up one of the carded models. Skip it for model choice and downloads (`creative-tech-triage`), for hosted recipes ([references/hosted.md](references/hosted.md) points to `image-generation`), and for video governance (`video-generation`).

## Input/Output Requirements

Input: the model (a card under `references/models/`, or the stack entry's `promptGuide`), the user's request, any reference images, and the placement. Output, as evidence: the original and the expanded prompt, the negative prompt if the model uses one, and the checked command line or the ComfyUI template record, saved in the project record.

## Step-by-Step Runbook

1. **Card.** Find the model's card in [the model index](references/models/index.md) and open it. No card yet: say so, follow [references/principles.md](references/principles.md) and take no number from memory.
2. **Mode.** Pick the mode file in `references/modes/` and follow its phrasing rule.
3. **Size and frames.** Take the bucket, multiple, frame rule and fps from the card and [references/sizes.md](references/sizes.md); map the placement to the nearest bucket and crop.
4. **Expand.** For natural-language models always expand the prompt with the maker's rules in [references/expand-prompt.md](references/expand-prompt.md), using [references/vocabulary.md](references/vocabulary.md); "use my prompt as written" is always possible. English by default; a Chinese prompt is only a retry on a model whose maker recommends it, with the English translation shown.
5. **Show.** Show the expanded prompt before every video run and before image batches of more than four; a single image goes ahead.
6. **Assemble and check.** A card whose `Runtime:` is ComfyUI only has no flags or checker: keep the pinned template's sampler, scheduler, steps and guidance, put the prompt and size into its nodes, and record the template path, revision and each changed widget value. Otherwise build the flags from [references/sdcpp-flags.md](references/sdcpp-flags.md), then run `node ${CLAUDE_SKILL_DIR}/scripts/check-params.mjs --model <card id> [--mode <mode>] -- <flags>`. A block stops the run until it is fixed; a warning is shown to the user.
7. **Record.** Save the original prompt, the expanded prompt and the checked command line or the ComfyUI template record in the project record. Then hand off to the Skill that owns the run, under its go-ahead.

## Code & Config Exemplars

```bash
node ${CLAUDE_SKILL_DIR}/scripts/check-params.mjs --model z-image-turbo -- -p "<expanded prompt>" -W 1024 -H 1024 --steps 8 --cfg-scale 1 --sampling-method euler
```

Read [examples/worked-example.md](examples/worked-example.md) for one expansion and one blocked command line.

Cards: [Model index](references/models/index.md).
Modes: `references/modes/t2i.md`, `references/modes/i2i.md`, `references/modes/inpaint-outpaint.md`, `references/modes/edit-single.md`, `references/modes/edit-multi-ref.md`, `references/modes/control.md`, `references/modes/upscale.md`, `references/modes/transparent-rgba.md`, `references/modes/t2v.md`, `references/modes/i2v.md`, `references/modes/first-last-frame.md`, `references/modes/reference-to-video.md`, `references/modes/video-edit-vace.md`, `references/modes/speech-to-video.md`, `references/modes/video-with-audio.md`, `references/modes/multi-shot.md`.

Anti-patterns, with reasons:
- A negative prompt on a model run at cfg 1 does nothing; describe the wanted state in positive words.
- Re-describing the picture in an image-to-video prompt fights the first frame; describe only what moves and the camera.
- A frame count off the model's rule, a size off its multiple, swapped Wan files or a missing required flag fail quietly: the checker blocks them.
- A number from memory breaks the source rule; cards hold only sourced numbers.

## Edge Cases & Error Recovery

- **Block:** fix the named parameter and check again; never run around a block.
- **No card for the model:** principles only, no numbers, and say that the card is missing.
- **Flags changed:** each card names the runtime tag it was checked against; a newer runtime means checking the cards again.
- **Brand or client text:** add real text as an overlay rather than trusting rendered text.

## Verification Checklist

- [ ] The card and mode file were read; every number used came from them.
- [ ] The prompt was expanded, or the user asked for it as written; the expanded prompt was shown before any video run or image batch of more than four.
- [ ] `check-params.mjs` reported no block and its warnings were shown (stable-diffusion.cpp cards).
- [ ] The original prompt, the expanded prompt and the command line or ComfyUI template record are in the project record.
