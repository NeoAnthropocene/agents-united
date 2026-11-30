# Inpaint and outpaint (`inpaint-outpaint`)

Use when: replacing a masked region inside an image (inpaint) or extending an image beyond its borders (outpaint).
Cards that support it: [sdxl](../models/sdxl.md) (masked inpaint; dedicated inpaint checkpoints work best), [qwen-image-edit](../models/qwen-image-edit.md) (maskless instruction inpaint and outpaint).

## How to phrase it
- For masked inpaint, describe only the new content that should appear inside the masked area [S1].
- For outpainting on `qwen-image-edit`, use the maker's template: `"Extend the image beyond its boundaries using outpainting. The original caption is: ..."` [S2].
- For maskless inpaint on `qwen-image-edit`, follow [edit-single](edit-single.md): name the target, the change and what stays [S2].

## stable-diffusion.cpp flags
- `-i <in.png> --mask <m.png>`: input image and inpaint mask `[S1][S4]`.
- `--strength <S>`: denoising strength, default `0.75` in `common.cpp` (`0.4` in `docs/models/sd.md` img2img example) `[S1][S4]`.
- `inpainting_mask_invert`: server parameter to flip mask polarity (flag read at fb226da, not re-checked at master-1117-0d71f96) `[S5]`.
- For `qwen-image-edit` outpainting: `-r <in.png>` and `--model-args qwen_image_zero_cond_t=true` `[S3]`.

## Pitfalls
- Inpaint mask polarity in stable-diffusion.cpp is not sourced yet (not re-checked at master-1117-0d71f96); verify on a quick test and use `inpainting_mask_invert` on the server if inverted `[S5]`.
- Describing the whole image during masked inpaint can duplicate the surrounding scene inside the masked region.
- Omitting `--model-args qwen_image_zero_cond_t=true` on `qwen-image-edit` degrades output significantly `[S3]`.

## Sources
- [S1] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/examples/common/common.cpp, MIT, read 2026-11-30
- [S2] https://github.com/QwenLM/Qwen-Image, Apache-2.0, read 2026-11-29 (research thread, not re-read)
- [S3] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/docs/models/qwen_image_edit.md, MIT, read 2026-11-30
- [S4] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/docs/models/sd.md, MIT, read 2026-11-30
- [S5] https://github.com/leejet/stable-diffusion.cpp/blob/fb226da/examples/common/common.cpp, MIT, read 2026-11-29 (research thread, not re-read)
