---
name: generative-media-prompting
description: "Use when a local model for images, video, music and sound has been chosen and you need a prompt, mode, settings and checked stable-diffusion.cpp command or ComfyUI template record. Trigger phrases: write the prompt for Wan, Z-Image prompt, which flags for Qwen-Image-Edit, LTX frame count, image-to-video prompt, prompt this model, swap the product, natural skin, write the lyrics prompt, song prompt for MiniMax, sound effect prompt. Skip it for model choice or downloads (creative-tech-triage), hosted image recipes (image-generation), video governance and QA (video-generation), and hosted sound and sound governance (audio-generation)."
metadata:
  author: agents-united
  version: 1.0.0
  license: MIT
---

# Generative Media Prompting

## Overview & Purpose

After `creative-tech-triage` picks the model, read one card and one mode file. It states the makers' rules and the runtime's settings, and claims no better output; a card's Pilot line says what was run and heard.

## Execution Triggers

Load for local image, video, music or sound prompting. Skip model choice and downloads (`creative-tech-triage`), [hosted image recipes](references/hosted.md) (`image-generation`), video governance (`video-generation`), and hosted sound and sound governance (`audio-generation`).

## Input/Output Requirements

Read the model card (or the stack entry's `promptGuide`), the request, reference media and placement. Output, as evidence: the original and expanded prompts, any negative prompt used, and the checked command or ComfyUI template record.

## Step-by-Step Runbook

1. **Card.** A picture that exists and must change, or a poster with exact words: read [the Ideogram playbook](references/ideogram-playbook.md) first; when its conditions hold, it replaces steps 2 to 6. Otherwise find the model's card in [the model index](references/models/index.md) and open it. No card yet: say so, follow [references/principles.md](references/principles.md) and take no number from memory.
2. **Mode.** Pick the mode file from [the mode index](references/modes/index.md) and follow its phrasing rule.
3. **Size, frames or length.** For image and video, take the bucket, multiple, frame rule and fps from the card and [references/sizes.md](references/sizes.md). Map the placement to the nearest bucket and crop. Sound has no frames. Take length in seconds and tempo from the card where supported.
4. **Expand.** Expand natural-language prompts with [the maker's rules](references/expand-prompt.md) and [vocabulary](references/vocabulary.md). The user can say "use my prompt as written". English by default for prompts. Retry in Chinese only if the maker recommends it, and show the English translation. Use the requested language for lyrics.
5. **Show.** Show the expanded prompt and the lyrics before every song run. Show the expanded prompt before every video run and before image batches of more than four. A single image goes ahead.
6. **Assemble and check.** A card whose `Runtime:` is ComfyUI only has no flags or checker. Load the template from its pinned link (the stack entry's `workflow`) and verify `workflow.sha256`. A mismatch stops the run. A copy from ComfyUI's own template list may be newer and is used only if its SHA-256 matches. Keep the pinned template's sampler, scheduler, steps and guidance. For images and video, put the prompt and size into its nodes. For sound, use the card's fields and the mode's phrasing. In both cases record the template path, revision and each changed widget value. Otherwise build flags from [references/sdcpp-flags.md](references/sdcpp-flags.md) and run `node ${CLAUDE_SKILL_DIR}/scripts/check-params.mjs --model <card id> [--mode <mode>] -- <flags>`. Fix any block before running and show warnings to the user.
7. **Record.** Save the original prompt, the expanded prompt and the checked command line or the ComfyUI template record in the project record. Then hand off to the Skill that owns the run, under its go-ahead.

## Code & Config Exemplars

```bash
node ${CLAUDE_SKILL_DIR}/scripts/check-params.mjs --model z-image-turbo -- -p "<expanded prompt>" -W 1024 -H 1024 --steps 8 --cfg-scale 1 --sampling-method euler
node ${CLAUDE_SKILL_DIR}/scripts/run-ideogram.mjs list
node ${CLAUDE_SKILL_DIR}/scripts/refit-ideogram-lora.mjs <lora> --out <new file>
```

[Worked example](examples/worked-example.md): an expansion, a blocked command.

Cards: [Model index](references/models/index.md). Modes: [Mode index](references/modes/index.md).

Anti-patterns, with reasons:
- A negative prompt on a model run at cfg 1 does nothing; describe the wanted state in positive words.
- Re-describing the picture in an image-to-video prompt fights the first frame; describe only what moves and the camera.
- A frame count off the model's rule, a size off its multiple, swapped Wan files or a missing required flag fail quietly: the checker blocks them.
- A number from memory breaks the source rule; cards hold only sourced numbers.

## Edge Cases & Error Recovery

- **Block:** fix the named parameter and check again; never run around a block.
- **No card:** principles only, no numbers; say so.
- **Flags changed:** each card names its runtime tag; a newer runtime means checking the cards again.
- **Brand or client text:** add real text as an overlay rather than trusting rendered text.

## Verification Checklist

- [ ] The card and mode file were read; every number used came from them.
- [ ] Followed step 5 for prompt and lyrics review and honoured any request to use the prompt as written.
- [ ] `check-params.mjs` reported no block and its warnings were shown (stable-diffusion.cpp cards).
- [ ] Ideogram: the playbook gave the function; the result was opened beside the source.
- [ ] The ComfyUI template's SHA-256 matched the stack entry's `workflow.sha256` (ComfyUI-only cards).
- [ ] The original prompt, the expanded prompt and the command line or ComfyUI template record are in the project record.
