# Sizes, multiples, frames and fps

Buckets, multiples, frame rules and frame rates for the eight first-cut models.

## Placement-to-size rule

Map `image-creation`'s placement ratios (`feed` 4:5, `story` 9:16, `banner` 16:9, `link card` 1.91:1 via 16:9, `square` 1:1) to the nearest bucket of the chosen model, then crop. Example on `qwen-image`: there is no 4:5 bucket, so generate at `1104x1472` (3:4) `[S3]` and crop. Generate each ratio separately when subject placement must shift (for example a story that leaves the top third empty).

## Image sizes (first-cut models)

| Model | Native and buckets (W x H) | Multiple | Notes | Source |
|---|---|---|---|---|
| `z-image-turbo` | `1024x1024` default (maker and `z-image-turbo.json`); any ratio from `512x512` to `2048x2048` area; examples `720x1280`, `1280x720`, and `-H 1024 -W 512` in `docs/models/z_image.md` | not sourced yet (no `size_multiple` field in `z-image-turbo.json`) | | `[S1][S9][S15]` |
| `flux2-klein-4b` | `1024x1024` (also default in `flux2-klein-4b.json`), `1536x1536`, `1536x864` (16:9), `864x1536`, `1536x1152` (4:3), `2048x864` (21:9) | `16` (confirmed by `size_multiple: 16` in `flux2-klein-4b.json`) | min `64`, max `4` MP, maker advises `2` MP or less; `1920x1080` must become `1920x1088` | `[S2][S16]` |
| `qwen-image` | `1328x1328`, `1664x928`, `928x1664`, `1472x1104`, `1104x1472`, `1584x1056`, `1056x1584`; `1024x1024` in `docs/models/qwen_image.md` and `qwen-image.json` | `16` (maker README; no `size_multiple` field in `qwen-image.json`) | | `[S3][S10][S17]` |
| `qwen-image-edit` | `1328x1328`, `1664x928`, `928x1664`, `1472x1104`, `1104x1472`, `1584x1056`, `1056x1584` | `16` (maker README; no `size_multiple` field in `qwen-image-edit-2511.json`) | edit output follows the first reference | `[S3][S18]` |
| `sdxl` | `1024x1024` (also `docs/models/sd.md` example and `sdxl-checkpoint.json` default), `1152x896`, `896x1152`, `1216x832`, `832x1216`, `1344x768`, `768x1344`, `1536x640`, `640x1536` | `64` (SDXL paper and `size_multiple: 64` in `sdxl-checkpoint.json`) | multi-aspect megapixel buckets | `[S11][S19][S24]` |

## Video frames, fps and sizes (first-cut models)

| Model | Frame rule | fps | Typical clip | Sizes (W x H) | Multiple | Source |
|---|---|---|---|---|---|---|
| `wan22-a14b` | `4n+1` (`frame_step: 4`, `frame_offset: 1` in recipes; `33` in `docs/models/wan.md` and recipes, `49`, `81`) | `16` (maker, `wan22-t2v.json`, `wan22-i2v.json`) | `81` (`5` s) | `832x480`, `480x832` (`docs/models/wan.md`), `1280x720` (recipe defaults), `720x1280` | `16` (confirmed by `size_multiple: 16` in recipes) | `[S5][S12][S20][S21]` |
| `wan22-a14b` (TI2V-5B note) | `4n+1` (`33` in `docs/models/wan.md` example) | `24` | `121` (`5` s) | `1280x704`, `704x1280` ("720p" is `704`; `docs/models/wan.md` example uses `-W 480 -H 832`) | `32` | `[S5][S12]` |
| `wan21-1-3b` | `4n+1` (`frame_step: 4`, `frame_offset: 1` in `wan21-t2v.json`; `33` in `docs/models/wan.md` and recipe, `49`, `81`) | `16` (maker, `wan21-t2v.json`) | `81` (`5` s) | `832x480` (`docs/models/wan.md` 1.3B example), `480x832` (1.3B is stable only at 480p; `wan21-t2v.json` targets 14B at `1280x720`) | `16` (confirmed by `size_multiple: 16` in `wan21-t2v.json`) | `[S4][S12][S22]` |
| `ltx25` | `8n+1` (`frame_step: 8`, `frame_offset: 1` in `ltx25-dev.json`; `33` in `ltx25-dev.json` and LTX-2.3 docs, `121` in `docs/models/ltx2.md` LTX-2.5 examples, plus `97`, `193`, `241`) | `24` (`docs/models/ltx2.md`, `ltx25-dev.json`) | `121` (`5.04` s) | `768x512` default in `ltx25-dev.json`; `docs/models/ltx2.md` examples use `1280x720` and `640x360` pre-upscale (`720` and `360` are NOT multiples of `32`); two-stage final divisible by `64`; UHD `3840x2176` | `32` in `ltx25-dev.json` (`64` final); note `docs/models/ltx2.md` examples `1280x720` and `640x360` are not multiples of `32` | `[S6][S13][S23]` |

Note: Plan 053 runs `ltx25` through ComfyUI rather than `stable-diffusion.cpp`; keep the same `8n+1` frame rule and `32`/`64` size multiples.

## Always set `--video-frames` and `--fps` explicitly

In `stable-diffusion.cpp` `master-1117-0d71f96`, `--video-frames` unset uses the library default (`examples/common/common.cpp` `[S7]`, and LTX `--auto-duration` is not implemented in `docs/models/ltx2.md` `[S13]`), while `--fps` defaults to `24` in `examples/common/common.cpp` `[S7]` (and `docs/models/wan.md` V2V notes default `16` for `--control-video` `[S12]`). Always pass both `--video-frames` and `--fps` explicitly on every video command line.

## Sources

- [S1] https://github.com/Tongyi-MAI/Z-Image, Apache-2.0, read 2026-11-29 (research thread, not re-read)
- [S2] https://docs.bfl.ai, proprietary docs (paraphrased), read 2026-11-29 (research thread, not re-read)
- [S3] https://github.com/QwenLM/Qwen-Image, Apache-2.0, read 2026-11-29 (research thread, not re-read)
- [S4] https://github.com/Wan-Video/Wan2.1, Apache-2.0, read 2026-11-29 (research thread, not re-read)
- [S5] https://github.com/Wan-Video/Wan2.2, Apache-2.0, read 2026-11-29 (research thread, not re-read)
- [S6] https://github.com/Lightricks/LTX-2, Apache-2.0, read 2026-11-29 (research thread, not re-read)
- [S7] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/examples/common/common.cpp, MIT, read 2026-11-30
- [S8] https://huggingface.co/stabilityai/stable-diffusion-xl-base-1.0, CreativeML Open RAIL++-M, read 2026-11-29 (research thread, not re-read)
- [S9] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/docs/models/z_image.md, MIT, read 2026-11-30
- [S10] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/docs/models/qwen_image.md, MIT, read 2026-11-30
- [S11] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/docs/models/sd.md, MIT, read 2026-11-30
- [S12] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/docs/models/wan.md, MIT, read 2026-11-30
- [S13] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/docs/models/ltx2.md, MIT, read 2026-11-30
- [S15] tests/fixtures/sdcpp-recipes/master-1117-0d71f96/z-image-turbo.json (copied from https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/examples/server/recipes/z-image-turbo.json), MIT, read 2026-11-30
- [S16] tests/fixtures/sdcpp-recipes/master-1117-0d71f96/flux2-klein-4b.json (copied from https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/examples/server/recipes/flux2-klein-4b.json), MIT, read 2026-11-30
- [S17] tests/fixtures/sdcpp-recipes/master-1117-0d71f96/qwen-image.json (copied from https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/examples/server/recipes/qwen-image.json), MIT, read 2026-11-30
- [S18] tests/fixtures/sdcpp-recipes/master-1117-0d71f96/qwen-image-edit-2511.json (copied from https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/examples/server/recipes/qwen-image-edit-2511.json), MIT, read 2026-11-30
- [S19] tests/fixtures/sdcpp-recipes/master-1117-0d71f96/sdxl-checkpoint.json (copied from https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/examples/server/recipes/sdxl-checkpoint.json), MIT, read 2026-11-30
- [S20] tests/fixtures/sdcpp-recipes/master-1117-0d71f96/wan22-t2v.json (copied from https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/examples/server/recipes/wan22-t2v.json), MIT, read 2026-11-30
- [S21] tests/fixtures/sdcpp-recipes/master-1117-0d71f96/wan22-i2v.json (copied from https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/examples/server/recipes/wan22-i2v.json), MIT, read 2026-11-30
- [S22] tests/fixtures/sdcpp-recipes/master-1117-0d71f96/wan21-t2v.json (copied from https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/examples/server/recipes/wan21-t2v.json), MIT, read 2026-11-30
- [S23] tests/fixtures/sdcpp-recipes/master-1117-0d71f96/ltx25-dev.json (copied from https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/examples/server/recipes/ltx25-dev.json), MIT, read 2026-11-30
- [S24] https://arxiv.org/abs/2307.01952, arXiv paper (paraphrased), read 2026-11-30
