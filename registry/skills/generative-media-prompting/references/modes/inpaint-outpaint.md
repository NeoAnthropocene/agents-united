# Inpaint and outpaint (`inpaint-outpaint`)

Use when: replacing a masked region inside an image (inpaint) or extending an image beyond its borders (outpaint).
Cards that support it: [sdxl](../models/sdxl.md) (masked inpaint; dedicated inpaint checkpoints work best), [qwen-image-edit](../models/qwen-image-edit.md) (maskless instruction inpaint and outpaint).

## How to phrase it
- For masked inpaint, describe only the new content that should appear inside the masked area (see `models/sdxl.md`).
- For outpainting on `qwen-image-edit`, state that the image extends beyond its boundaries and carry the original scene description along (see `models/qwen-image-edit.md`).
- For maskless inpaint on `qwen-image-edit`, follow [edit-single](edit-single.md): name the target, the change and what stays (see `models/qwen-image-edit.md`).

## stable-diffusion.cpp flags
- `-i <in.png> --mask <m.png>`: input image and path to the mask image `[S1][S3]`.
- `--strength <S>`: denoising strength, default `0.75` in `common.cpp` (`0.4` in `docs/models/sd.md` img2img example) `[S1][S3]`.
- `inpainting_mask_invert` is not available at the pinned tag `master-1117-0d71f96`.
- For `qwen-image-edit` outpainting: `-r <in.png>` and `--model-args qwen_image_zero_cond_t=true` `[S2]`.

## Pitfalls
- Describing the whole image during masked inpaint can duplicate the surrounding scene inside the masked region.
- Omitting `--model-args qwen_image_zero_cond_t=true` on `qwen-image-edit` degrades output significantly `[S2]`.

## Sources
- [S1] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/examples/common/common.cpp, MIT, read 2026-11-30
- [S2] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/docs/models/qwen_image_edit.md, MIT, read 2026-11-30
- [S3] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/docs/models/sd.md, MIT, read 2026-11-30
