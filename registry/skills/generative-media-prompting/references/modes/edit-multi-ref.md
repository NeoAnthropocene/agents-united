# Multi-reference edit (`edit-multi-ref`)

Use when: combining or transferring subjects, products, settings or styles across two or more reference images.
Cards that support it: [flux2-klein-4b](../models/flux2-klein-4b.md), [qwen-image-edit](../models/qwen-image-edit.md), [qwen-image-21](../models/qwen-image-21.md), [ideogram-46](../models/ideogram-46.md) (ComfyUI; start from its [playbook](../ideogram-playbook.md)).

## How to phrase it
- Put the base image first and assign each reference a clear role (subject, product, setting or style; see `models/flux2-klein-4b.md` and `models/qwen-image-edit.md`).
- Refer to references by position in the prompt (`"image 1"`, `"image 2"`) `[S1]` (see `models/flux2-klein-4b.md` and `models/qwen-image-edit.md`).
- State explicitly what to take from each reference and what to keep unchanged (for example keeping a given reference's background unchanged; see `models/qwen-image-edit.md`).
- For each model's multi-reference limit, see the Numbers table of `models/flux2-klein-4b.md` and `models/qwen-image-edit.md`.

## stable-diffusion.cpp flags
- Repeat `-r <path>` in order; the first `-r` is image `1`, the second is image `2` `[S1]`.
- `--llm_vision <mmproj.gguf>`: multimodal vision projector for `qwen-image-edit` `[S2]`.
- `--model-args qwen_image_zero_cond_t=true`: required for `qwen-image-edit` `[S2]`.
- `--img-cfg-scale <C>`: image conditioning guidance scale `[S1]`.
- Inline `<image:path>` references in `-p` are not available at the pinned tag `master-1117-0d71f96`; pass all reference images with repeated `-r`.

## Pitfalls
- Mismatching prompt position numbers against the `-r` flag order swaps subjects or backgrounds `[S1]`.
- Supplying reference paths inside `-p` instead of repeating `-r` does not pass edit references `[S1]`.
- Omitting `--llm_vision` or `--model-args qwen_image_zero_cond_t=true` breaks or degrades `qwen-image-edit` `[S2]`.
- Passing too many reference images lowers edit consistency; keep the set small and within any limit in the Numbers table of the model's card (`models/flux2-klein-4b.md`, `models/qwen-image-edit.md`).

## Sources
- [S1] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/docs/guides/edit.md, MIT, read 2026-11-30
- [S2] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/docs/models/qwen_image_edit.md, MIT, read 2026-11-30
