# SDXL base 1.0

Modes: [t2i](../modes/t2i.md), [i2i](../modes/i2i.md), [inpaint-outpaint](../modes/inpaint-outpaint.md), [control](../modes/control.md)
Runtime: checked against stable-diffusion.cpp master-1117-0d71f96 (docs/models/sd.md, examples/common/common.cpp; flags not confirmed there are marked).
Stack entry: no stack entry yet; the files are named when the stack adds one.
Prompt family: tag prompts

## Prompt

Write concise comma-separated tags and short descriptive phrases, front-loaded by subject and style for SDXL's dual fixed pretrained text encoders (`OpenCLIP-ViT/G` and `CLIP-ViT/L`). Weight emphasis in stable-diffusion.cpp uses `(word:1.2)` syntax. Do not ask SDXL base 1.0 to render typography: the maker's model card states that the model cannot render legible text. Use English only (no Chinese retry).

## Negative prompt

Active: SDXL base 1.0 uses classifier-free guidance (`-n`), unlike distilled SDXL-Turbo checkpoints. Keep `-n` as short concrete exclusion tags for unwanted defects rather than long prose.

## Modes and phrasing

- [t2i](../modes/t2i.md): concise tag prompt with `-p`, `-n`, and one of the trained multi-aspect buckets in Numbers.
- [i2i](../modes/i2i.md): pass `-i in.png` and `--strength`; describe the whole target image.
- [inpaint-outpaint](../modes/inpaint-outpaint.md): pass `-i in.png --mask m.png` (and `--strength`); describe only the new content inside the masked region; which part of the mask is repainted is not stated at the pinned tag, so check it on a test image first.
- [control](../modes/control.md): pass `--control-net`, `--control-image`, and `--control-strength`; ControlNet Union checkpoints also require `--control-type`.
- High-res fix (`--hires`) with `--hires-scale`, `--hires-steps`, `--hires-denoising-strength`, and `--hires-upscaler` scales beyond the native bucket area.

## Styles

- Strong: general artistic and photographic scenes at native megapixel buckets, plus community fine-tunes for anime and illustration.
- Weak (maker model card, paraphrased): does not achieve perfect photorealism, cannot render legible text, struggles with complex spatial compositionality (such as placing a red cube on top of a blue sphere), may render faces and people improperly, and uses a lossy autoencoder.

## Failures and fixes

- Requesting legible text or logos: the model card states SDXL base cannot render legible text; switch models or add text as a post-production overlay.
- Generating outside the trained megapixel buckets risks duplicate subjects or warped layouts; stick to the buckets in Numbers and use `--hires` for larger outputs.
- Dimensions not on the grid multiple in Numbers: keep width and height aligned to the trained multiple.
- Mixing SDXL base and SDXL-Turbo settings: SDXL-Turbo is a separate distilled checkpoint with its own small square size, minimal step count, and unit cfg.

## Numbers

| Setting | Value | Source |
|---|---|---|
| Native and bucket sizes | `1024x1024` (also `docs/models/sd.md` `-H 1024 -W 1024` and `sdxl-checkpoint.json` default), `1152x896`, `896x1152`, `1216x832`, `832x1216`, `1344x768`, `768x1344`, `1536x640`, `640x1536` (Appendix I multi-aspect buckets) | [S2] [S3] [S4] |
| Size multiple | `64` (paper text: buckets vary height and width in multiples of 64; confirmed by `size_multiple: 64` in `sdxl-checkpoint.json`) | [S2] [S4] |
| Text encoders | `OpenCLIP-ViT/G` and `CLIP-ViT/L` (per-chunk token limit not sourced from first-party card or paper yet) | [S1] |
| Steps / CFG / sampler | the Stability AI card gives a diffusers ensemble example with `40` steps and no guidance scale or sampler; `sdxl-checkpoint.json` recipe defaults are `steps: 20`, `cfg_scale: 5`; `common.cpp` defaults are `--steps 20`, `--cfg-scale 7.0`, `--sampling-method euler_a` (non-Flux/SD3/Wan) | [S1] [S3] [S4] [S5] |
| i2i and mask flags | `-i <image>`, `--mask <m.png>`, `--strength 0.75` default in `common.cpp` (`docs/models/sd.md` img2img example uses `--strength 0.4`; optional `--vae <sdxl vae>`) | [S3] [S5] |
| ControlNet / hires flags | `--control-net`, `--control-image`, `--control-strength` (default 0.9), `[--control-type]`, `--hires-scale` (default 2.0); `--hires`, `--hires-steps`, `--hires-denoising-strength` (`0.7` default), `--hires-upscaler` confirmed in `docs/models/ltx2.md` | [S6] [S7] |

## Sources

- Left out: a sampler and a guidance scale, which the maker's card does not state.
- [S1] https://huggingface.co/stabilityai/stable-diffusion-xl-base-1.0/raw/462165984030d82259a11f4367a4eed129e94a7b/README.md, CreativeML Open RAIL++-M (licence named in the card), read 2026-11-30
- [S2] https://arxiv.org/pdf/2307.01952, arXiv paper (licence of the paper text not checked), read 2026-11-30
- [S3] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/docs/models/sd.md, MIT, read 2026-11-30
- [S4] tests/fixtures/sdcpp-recipes/master-1117-0d71f96/sdxl-checkpoint.json (copied from https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/examples/server/recipes/sdxl-checkpoint.json), MIT, read 2026-11-30
- [S5] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/examples/common/common.cpp, MIT, read 2026-11-30
- [S6] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/examples/common/common.cpp, MIT, read 2026-11-30
- [S7] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/docs/models/ltx2.md, MIT, read 2026-11-30
