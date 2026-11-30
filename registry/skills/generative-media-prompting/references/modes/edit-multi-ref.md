# Multi-reference edit (`edit-multi-ref`)

Use when: combining or transferring subjects, products, settings or styles across two or more reference images.
Cards that support it: [flux2-klein-4b](../models/flux2-klein-4b.md), [qwen-image-edit](../models/qwen-image-edit.md).

## How to phrase it
- Put the base image first and assign each reference a clear role (subject, product, setting or style) [S2][S3].
- Refer to references by position in the prompt (`"image 1"`, `"image 2"`, or `"picture 1"`, `"picture 2"`) [S1][S2].
- Qwen's rewriter template shows the pattern: `"Replace the girl of picture 1 with the boy of picture 2, keeping picture 2's background unchanged"` [S2].
- The maker states `qwen-image-edit` works best with `1` to `3` references [S2]; the multi-reference limit for `flux2-klein-4b` is not sourced yet.

## stable-diffusion.cpp flags
- Repeat `-r <path>` in order; the first `-r` is image `1`, the second is image `2` `[S1]`.
- `--llm_vision <mmproj.gguf>`: multimodal vision projector for `qwen-image-edit` `[S4]`.
- `--model-args qwen_image_zero_cond_t=true`: required for `qwen-image-edit` `[S4]`.
- `--img-cfg-scale <C>`: image conditioning guidance scale `[S1]`.
- Inline `<image:path>` tokens in `-p` require `--llm_vision` and do not act as edit sources (flag read at fb226da, not re-checked at master-1117-0d71f96) `[S5]`.

## Pitfalls
- Mismatching prompt position numbers against the `-r` flag order swaps subjects or backgrounds `[S1]`.
- Placing `<image:path>` inline in `-p` instead of repeating `-r` does not supply edit references `[S1][S5]`.
- Omitting `--llm_vision` or `--model-args qwen_image_zero_cond_t=true` breaks or degrades `qwen-image-edit` `[S4]`.
- Passing more than `3` references on `qwen-image-edit` exceeds the maker's recommended range `[S2]`.

## Sources
- [S1] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/docs/guides/edit.md, MIT, read 2026-11-30
- [S2] https://github.com/QwenLM/Qwen-Image, Apache-2.0, read 2026-11-29 (research thread, not re-read)
- [S3] https://github.com/black-forest-labs/skills, MIT, read 2026-11-29 (research thread, not re-read)
- [S4] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/docs/models/qwen_image_edit.md, MIT, read 2026-11-30
- [S5] https://github.com/leejet/stable-diffusion.cpp/blob/fb226da/docs/guides/edit.md, MIT, read 2026-11-29 (research thread, not re-read)
