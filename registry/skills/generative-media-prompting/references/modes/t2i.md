# Text-to-image (`t2i`)

Use when: generating a new image from a text prompt with no input image.
Cards that support it: [z-image-turbo](../models/z-image-turbo.md), [flux2-klein-4b](../models/flux2-klein-4b.md), [qwen-image](../models/qwen-image.md), [sdxl](../models/sdxl.md).

## How to phrase it
- Match the text encoder: tag lists for CLIP on `sdxl`; full natural-language sentences for LLM or VL encoders on `z-image-turbo`, `flux2-klein-4b` and `qwen-image` [S2][S3][S4].
- Front-load the prompt: subject, action, setting, light, camera or lens, style and then details (paraphrasing Black Forest Labs: subject, action, style and context) [S2].
- Describe visible details only and omit quality buzzwords on natural-language models [S2][S3].
- Put rendered text in double quotes with its placement, font style and colour; for brand or client work, add real text as an overlay instead [S3].
- Use a negative prompt only when `--cfg-scale` is above `1` [S1]; for `--cfg-scale 1` models, state the wanted state in positive words [S2].
- Always expand short prompts for natural-language models because stable-diffusion.cpp runs no maker rewriter; show the expanded prompt before batches of more than four images (under D44, `"use my prompt as written"` is always possible) [S3][S4].

## stable-diffusion.cpp flags
- `-W <width> -H <height>`: output size on the model's bucket and multiple `[S5]`.
- `--steps <N> --cfg-scale <C> --sampling-method <M>`: sampling controls from the model card (`common.cpp` defaults: `20`, `7.0`, `euler` for Flux/SD3/Wan and `euler_a` otherwise) `[S1]`.
- `-p "<prompt>"`, `-n "<negative>"` (omit when `--cfg-scale` is `1`), and `--seed <S>` (flag read at fb226da, not re-checked at master-1117-0d71f96) `[S6]`.

## Pitfalls
- Sending `-n` to a `--cfg-scale 1` model does nothing silently `[S5]`.
- Picking an off-multiple size such as `1920x1080` fails or breaks on a multiple-of-`16` model like `flux2-klein-4b` (`1080` is not divisible by `16`) `[S2]`.
- Keeping `--seed` fixed helps iteration on most models, whereas `z-image-turbo` produces nearly the same image across seeds, so vary the prompt instead `[S4]`.

## Sources
- [S1] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/examples/common/common.cpp, MIT, read 2026-11-30
- [S2] https://docs.bfl.ai/, proprietary, read 2026-11-29 (research thread, not re-read)
- [S3] https://github.com/QwenLM/Qwen-Image, Apache-2.0, read 2026-11-29 (research thread, not re-read)
- [S4] https://github.com/Tongyi-MAI/Z-Image, Apache-2.0, read 2026-11-29 (research thread, not re-read)
- [S5] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/docs/models/z_image.md, MIT, read 2026-11-30
- [S6] https://github.com/leejet/stable-diffusion.cpp/blob/fb226da/examples/common/common.cpp, MIT, read 2026-11-29 (research thread, not re-read)
