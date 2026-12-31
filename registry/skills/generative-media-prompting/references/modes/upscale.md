# Upscale and high-res fix (`upscale`)

Use when: enlarging a generated image with a standalone upscaler, or running two-stage high-resolution refinement during image or video generation.
Cards that support it: standalone `-M upscale` applies to outputs from [z-image-turbo](../models/z-image-turbo.md), [flux2-klein-4b](../models/flux2-klein-4b.md), [qwen-image](../models/qwen-image.md), [qwen-image-edit](../models/qwen-image-edit.md) and [sdxl](../models/sdxl.md) via ESRGAN or MoSR; two-stage `--hires` applies to [sdxl](../models/sdxl.md) and [ltx25](../models/ltx25.md).

## How to phrase it
- Standalone `-M upscale` takes no prompt `[S1][S3]`.
- Two-stage `--hires` keeps the base `t2i` or `t2v` prompt `[S2]`.

## stable-diffusion.cpp flags
- `-M upscale --upscale-model <model.pth> --upscale-tile-size 128`: standalone ESRGAN image upscaling (`--upscale-tile-size` default `128`) `[S1][S3]`.
- `--hires --hires-upscalers-dir <dir> --hires-upscaler <name> --hires-steps <N> --hires-denoising-strength <D> --hires-scale 2.0`: high-res fix (`--hires-scale` default `2.0`, `--hires-steps` default `0` to reuse `--steps`, `--hires-denoising-strength` `0.7` default in LTX docs) `[S1][S2]`.
- `--hires --hires-upscaler <name> --hires-steps 4` (LTX-2.3) or `6` (LTX-2.5, with `-W 640 -H 360` pre-upscale example): two-stage spatial hires on `ltx25`, where `-W` and `-H` set the pre-upscale size `[S2]`; see the Numbers table of `models/ltx25.md` for size multiples.
- SeedVR2 and RelayVSR are documented with DGL scripts (`-M dgl --script <file.dgl>`) `[S4][S5]`.

## Pitfalls
- Setting `-W` and `-H` to the final target size instead of the pre-upscale size under `--hires` `[S2]`.
- Choosing an `ltx25` width or height that does not match the size multiple in the Numbers table of `models/ltx25.md`.
- Writing a prompt for `-M upscale` has no effect `[S1]`.

## Sources
- [S1] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/examples/common/common.cpp, MIT, read 2026-11-30
- [S2] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/docs/models/ltx2.md, MIT, read 2026-11-30
- [S3] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/docs/models/esrgan.md, MIT, read 2026-11-30
- [S4] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/docs/models/seedvr2.md, MIT, read 2026-11-30
- [S5] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/docs/models/relay_vsr.md, MIT, read 2026-11-30
