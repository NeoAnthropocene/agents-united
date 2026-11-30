# ERNIE-Image

Modes: [t2i](../modes/t2i.md)
Runtime: checked against stable-diffusion.cpp master-1117-0d71f96 (docs/models/ernie_image.md; recipe ernie-image.json).
Stack entry: no stack entry yet; the files are named when the stack adds one.
Prompt family: natural language with negative

This card covers the base model ERNIE-Image (the maker's SFT model) and, in separate Numbers rows, the distilled ERNIE-Image-Turbo variant. Rows say which numbers belong to which. The runtime doc names both variants under one page; the recipe copy for Turbo is `ernie-image-turbo.json`.

## Prompt

Write long, concrete natural-language descriptions: the maker's own example is a multi-sentence paragraph that states the shot type and camera height, where each subject sits in the frame, the ground and materials, the direction and quality of light, and the overall colour palette. The maker describes ERNIE-Image as strong on dense and layout-sensitive text, posters, comics, storyboards and multi-panel layouts, so describe each panel or text block and its position, and wrap exact words to render in quotation marks. Because stable-diffusion.cpp sends the prompt as typed, expand short requests yourself in that style before running (see `../expand-prompt.md`). Use English by default (D47); the maker's card does not recommend Chinese prompts, so do not retry in Chinese.

## Negative prompt

Active on the base model: the recipe's guidance default sits above unit scale (see Numbers), so `-n` is applied by the runtime. The maker card read here does not document a negative prompt, so put specific unwanted defects in `-n` only when a first run shows them, and keep the positive prompt the main control.

Ignored on Turbo: the maker's Turbo guidance value and the recipe default are unit cfg, where a negative prompt has no effect. Express exclusions positively.

## Modes and phrasing

- [t2i](../modes/t2i.md): pass `--diffusion-model`, `--llm` (the Ministral text encoder) and `--vae` (the FLUX.2 VAE), plus the size, step count and cfg value for the variant from Numbers. The runtime doc's examples also pass `--offload-to-cpu`, which the runtime's help describes as keeping the weights in RAM to save VRAM [S6].
- Maker prompt enhancer (`use_pe` in the maker's Diffusers and SGLang examples): the maker says it pairs the model with a lightweight Prompt Enhancer that expands brief inputs into richer structured descriptions. The pinned runtime doc does not mention it and the recipe has no slot for it, so do not expect it in the stable-diffusion.cpp workflow. Do the expansion yourself and show it before batches as the Skill's rules say.

## Styles

- Strong (maker claim): complex instruction following, dense and long-form text rendering, posters, infographics, comics, storyboards and multi-panel layouts.
- Also claimed by the maker: realistic photography, design-oriented imagery and more stylised, soft or cinematic tones. The maker README gives no list of styles it handles weakly.

## Failures and fixes

- Terse prompt, no enhancer: the runtime doc's workflow shows no `use_pe`; expand with shot, placement, light and palette before running.
- Unquoted text to render: put exact words in quotation marks with placement.
- Turbo with a negative prompt: ignored at unit cfg; rewrite exclusions in positive terms.
- Base settings on Turbo, or the reverse: the two variants have different step and cfg values (see Numbers); take both from the row for the variant in use.
- Size outside the maker's list: the runtime recipe wants a size multiple (see Numbers); prefer one of the maker's listed sizes and crop afterward.
- `scripts/check-params.mjs` covers the base model (card id `ernie-image`): it blocks a size off the recipe's multiple and warns on a size outside the maker's list (see Numbers). It does not cover ERNIE-Image-Turbo, which runs at a guidance of one where a negative prompt does nothing; check a Turbo command line by hand against Numbers.

## Numbers

| Setting | Value | Source |
|---|---|---|
| Steps, base ERNIE-Image | `50` (maker: "Inference steps: 50" and `num_inference_steps=50` in the Diffusers example); `20` in `ernie-image.json`; the runtime doc's base example passes no step flag, so the `common.cpp` default `20` applies | [S1] [S2] [S4] [S6] |
| Steps, ERNIE-Image-Turbo | `8` (maker: "Inference steps: 8"; `--steps 8` in the runtime doc; `steps: 8` in `ernie-image-turbo.json`) | [S1] [S3] [S5] |
| CFG scale, base ERNIE-Image | `4.0` (maker "Guidance scale: 4.0"); `cfg_scale: 4` in `ernie-image.json`; `--cfg-scale 5.0` in the runtime doc example (the runtime doc and the maker differ; the recipe matches the maker) | [S1] [S2] [S4] |
| CFG scale, ERNIE-Image-Turbo | `1.0` (maker "Guidance scale: 1.0"; `--cfg-scale 1.0` in the runtime doc; `cfg_scale: 1` in `ernie-image-turbo.json`) | [S1] [S3] [S5] |
| Maker-listed sizes (both variants) | `1024x1024`, `848x1264`, `1264x848`, `768x1376`, `896x1200`, `1376x768`, `1200x896` | [S2] [S3] |
| Default size in recipes | `1024x1024` (`width` and `height` in `ernie-image.json` and `ernie-image-turbo.json`); `common.cpp` default width is `512` | [S4] [S5] [S6] |
| Size multiple | `16` (`size_multiple` in `ernie-image.json` and `ernie-image-turbo.json`) | [S4] [S5] |
| Sampler | `euler` (`sampling_method` in both recipes); `common.cpp` default is `euler_a` for models other than Flux, SD3 and Wan, so pass `--sampling-method euler` | [S4] [S5] [S6] |
| Flow shift | no value given; both recipes list the `flow_shift` feature and `common.cpp` states `--flow-shift` default `auto` | [S4] [S5] [S6] |
| Required model flags | `--diffusion-model`, `--llm`, `--vae` (recipe slots `diffusion_model` and `llm` required; one of `vae` or `tae` required) | [S1] [S4] [S5] |

## Sources

- [S1] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/docs/models/ernie_image.md, MIT, read 2026-11-30
- [S2] https://huggingface.co/baidu/ERNIE-Image/raw/5346b31d68c9c23758ba56ef8be5e9dc174c7f99/README.md, Apache-2.0, read 2026-11-30
- [S3] https://huggingface.co/baidu/ERNIE-Image-Turbo/raw/bc68c81e2a1730a394d5fc9fae70713dee940140/README.md, Apache-2.0, read 2026-11-30
- [S4] tests/fixtures/sdcpp-recipes/master-1117-0d71f96/ernie-image.json (copied from https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/examples/server/recipes/ernie-image.json), MIT, read 2026-11-30
- [S5] tests/fixtures/sdcpp-recipes/master-1117-0d71f96/ernie-image-turbo.json (copied from https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/examples/server/recipes/ernie-image-turbo.json), MIT, read 2026-11-30
- [S6] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/examples/common/common.cpp, MIT, read 2026-11-30
- Left out: a prompt word or token limit, because neither maker page states one for the model.
