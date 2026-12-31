# Text-to-image (`t2i`)

Use when: generating a new image from a text prompt with no input image.
Cards that support it: [z-image-turbo](../models/z-image-turbo.md), [z-image](../models/z-image.md), [flux2-klein-4b](../models/flux2-klein-4b.md), [qwen-image](../models/qwen-image.md), [sdxl](../models/sdxl.md), [chroma](../models/chroma.md), [ernie-image](../models/ernie-image.md), [longcat-image](../models/longcat-image.md), [qwen-image-21](../models/qwen-image-21.md), [ovis-image](../models/ovis-image.md), [llada-image](../models/llada-image.md), [moss-image](../models/moss-image.md), [sd-turbo](../models/sd-turbo.md), [sdxl-turbo](../models/sdxl-turbo.md), [sdxs](../models/sdxs.md).

## How to phrase it
- Match the text encoder: tag lists for CLIP on `sdxl`; on `sd-turbo`, `sdxl-turbo` and `sdxs` the makers give only short example prompts, not a rule; full natural-language sentences for LLM or VL encoders on `z-image-turbo`, `z-image`, `flux2-klein-4b`, `qwen-image`, `chroma`, `ernie-image`, `longcat-image`, `ovis-image`, `llada-image` and `moss-image` (`moss-image` Base also accepts tag sequences and JSON layouts; see the model's card).
- Front-load the prompt: subject, action, setting, light, camera or lens, style and then details (for per-model ordering, see `models/flux2-klein-4b.md` and the other model cards).
- Describe visible details only and omit quality buzzwords on natural-language models.
- Put rendered text in double quotes with its placement, font style and colour (see `models/qwen-image.md` and `models/z-image-turbo.md`); for brand or client work, add real text as an overlay instead.
- Use a negative prompt only when `--cfg-scale` is above `1` `[S1]`; for `--cfg-scale 1` models, state the wanted state in positive words (see `models/z-image-turbo.md` and `models/flux2-klein-4b.md`).
- Always expand short prompts for natural-language models because stable-diffusion.cpp runs no maker rewriter; show the expanded prompt before batches of more than four images (under plan decision D44, `"use my prompt as written"` is always possible).

## stable-diffusion.cpp flags
- `-W <width> -H <height>`: output size on the model's bucket and multiple from the Numbers table of the model's card `[S2]`.
- `--steps <N> --cfg-scale <C> --sampling-method <M>`: sampling controls from the Numbers table of the model's card (`common.cpp` defaults: `20`, `7.0`, `euler` for Flux/SD3/Wan and `euler_a` otherwise) `[S1]`.
- `-p "<prompt>"`, `-n "<negative>"` (omit when `--cfg-scale` is `1`), and `--seed <S>` `[S1]`.

## Pitfalls
- Sending `-n` to a `--cfg-scale 1` model does nothing silently `[S2]`.
- Picking an off-multiple size fails or breaks on models with a required size multiple (see the Numbers table of `models/flux2-klein-4b.md` and the other model cards).
- Keeping `--seed` fixed helps iteration on most models, whereas `z-image-turbo` produces nearly the same image across seeds, so vary the prompt wording instead (see `models/z-image-turbo.md`).

## Sources
- [S1] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/examples/common/common.cpp, MIT, read 2026-11-30
- [S2] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/docs/models/z_image.md, MIT, read 2026-11-30
