# Single-reference edit (`edit-single`)

Use when: editing one input image by instruction (changing an object, attribute, text, background or style) without a mask.
Cards that support it: [flux2-klein-4b](../models/flux2-klein-4b.md), [qwen-image-edit](../models/qwen-image-edit.md).

## How to phrase it
- Name the target uniquely using position, quantity and attributes [S2][S3].
- State what changes into what (for example `"Replace Y with X"` with X's visible features), and list what must stay unchanged [S2][S3].
- For person edits on `qwen-image-edit`, state identity preservation explicitly and put style descriptions last [S2].
- Put edited text in English double quotes and keep the original language [S2].
- Always expand short edit instructions because stable-diffusion.cpp runs no maker rewriter; the maker notes unexpanded `qwen-image-edit` prompts may become unstable [S2].

## stable-diffusion.cpp flags
- `-r <in.png>`: reference image to edit (`docs/guides/edit.md`, `docs/models/flux2.md`, and `creative-tech-triage` stack `image.a.flux2-klein-4b`; `--ref-image-args` is removed) `[S1][S5]`.
- `--img-cfg-scale <C>`: image conditioning guidance scale `[S1]`.
- `--model-args qwen_image_zero_cond_t=true`: required for `qwen-image-edit` `[S4]`.
- Output size on `qwen-image-edit` follows the reference image `[S2]`.

## Pitfalls
- Omitting `--model-args qwen_image_zero_cond_t=true` on `qwen-image-edit` degrades output significantly `[S4]`.
- Using `-i` instead of `-r` runs image-to-image denoising rather than reference editing `[S1]`.
- Leaving out what must stay unchanged causes unwanted background or subject drift `[S2][S3]`.
- Sending `-n` to `flux2-klein-4b` at `--cfg-scale 1.0` does nothing `[S5]`.

## Sources
- [S1] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/docs/guides/edit.md, MIT, read 2026-11-30
- [S2] https://github.com/QwenLM/Qwen-Image, Apache-2.0, read 2026-11-29 (research thread, not re-read)
- [S3] https://github.com/black-forest-labs/skills, MIT, read 2026-11-29 (research thread, not re-read)
- [S4] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/docs/models/qwen_image_edit.md, MIT, read 2026-11-30
- [S5] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/docs/models/flux2.md, MIT, read 2026-11-30
