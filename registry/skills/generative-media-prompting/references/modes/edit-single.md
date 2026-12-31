# Single-reference edit (`edit-single`)

Use when: editing one input image by instruction (changing an object, attribute, text, background or style) without a mask.
Cards that support it: [flux2-klein-4b](../models/flux2-klein-4b.md), [qwen-image-edit](../models/qwen-image-edit.md), [qwen-image-21](../models/qwen-image-21.md), [llada-image](../models/llada-image.md), [ideogram-46](../models/ideogram-46.md) (ComfyUI; start from its [playbook](../ideogram-playbook.md)).
Related: [qwen-image-layered](../models/qwen-image-layered.md) decomposes a given image into layers; it is not this mode's task.

## How to phrase it
- Name the target uniquely using position, quantity and attributes (see `models/flux2-klein-4b.md` and `models/qwen-image-edit.md`).
- State what changes into what (for example `"Replace Y with X"` with X's visible features), and list what must stay unchanged (see `models/flux2-klein-4b.md` and `models/qwen-image-edit.md`).
- For person edits on `qwen-image-edit`, state identity preservation explicitly and put style descriptions last (see `models/qwen-image-edit.md`).
- Put edited text in English double quotes and keep the original language (see `models/qwen-image-edit.md`).
- Always expand short edit instructions because stable-diffusion.cpp runs no maker rewriter (see `models/qwen-image-edit.md`).

## stable-diffusion.cpp flags
- `-r <in.png>`: reference image to edit (`docs/guides/edit.md`, `docs/models/flux2.md`, and `creative-tech-triage` stack `image.a.flux2-klein-4b`; `--ref-image-args` is not present at the pinned tag, removed per `docs/guides/edit.md`) `[S1][S3]`.
- `--img-cfg-scale <C>`: image conditioning guidance scale `[S1]`.
- `--model-args qwen_image_zero_cond_t=true`: required for `qwen-image-edit` `[S2]`.
- Output size on `qwen-image-edit` follows the reference image (see `models/qwen-image-edit.md`).

## Pitfalls
- Omitting `--model-args qwen_image_zero_cond_t=true` on `qwen-image-edit` degrades output significantly `[S2]`.
- Using `-i` instead of `-r` runs image-to-image denoising rather than reference editing `[S1]`.
- Leaving out what must stay unchanged causes unwanted background or subject drift (see `models/flux2-klein-4b.md` and `models/qwen-image-edit.md`).
- Sending `-n` to `flux2-klein-4b` at `--cfg-scale 1.0` does nothing `[S3]`.

## Sources
- [S1] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/docs/guides/edit.md, MIT, read 2026-11-30
- [S2] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/docs/models/qwen_image_edit.md, MIT, read 2026-11-30
- [S3] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/docs/models/flux2.md, MIT, read 2026-11-30
