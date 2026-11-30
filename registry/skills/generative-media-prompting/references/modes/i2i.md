# Image-to-image (`i2i`)

Use when: reworking an existing image by adding noise and denoising toward a new target description. For targeted instruction edits on `flux2-klein-4b` or `qwen-image-edit`, use [edit-single](edit-single.md) instead.
Cards that support it: [sdxl](../models/sdxl.md), [z-image-turbo](../models/z-image-turbo.md), [flux2-klein-4b](../models/flux2-klein-4b.md), [qwen-image](../models/qwen-image.md).

## How to phrase it
- Describe the whole target image as it should look after denoising, matching the model's prompt family [S1][S2].
- Do not write an edit command (`"change X to Y"`); restate elements from the input image that must remain [S2].

## stable-diffusion.cpp flags
- `-i <in.png>`: input image for image-to-image denoising `[S3]`.
- `--strength <S>`: denoising strength, default `0.75` in `common.cpp` (`0.4` in `docs/models/sd.md` example) `[S1][S3]`.
- Standard `t2i` flags apply: `-W`, `-H`, `--steps`, `--cfg-scale`, `--sampling-method` `[S1][S3]`; `-p`, `-n` (only when `--cfg-scale` is above `1`), and `--seed` (flag read at fb226da, not re-checked at master-1117-0d71f96) `[S4]`.
- Strength bands (retouch vs recompose vs near-new): not sourced yet.

## Pitfalls
- Writing an instruction edit instead of a full target scene causes `-i` denoising to drift or ignore the request [S2].
- Confusing `-i` (noise-and-denoise image-to-image) with `-r` (reference-conditioned instruction edit) changes the pipeline mode [S1].
- Changing `--strength` and the prompt at the same time makes results hard to compare; keep `--seed` fixed while tuning one change at a time.

## Sources
- [S1] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/examples/common/common.cpp, MIT, read 2026-11-30
- [S2] https://github.com/black-forest-labs/skills, MIT, read 2026-11-29 (research thread, not re-read)
- [S3] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/docs/models/sd.md, MIT, read 2026-11-30
- [S4] https://github.com/leejet/stable-diffusion.cpp/blob/fb226da/examples/common/common.cpp, MIT, read 2026-11-29 (research thread, not re-read)
