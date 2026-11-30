# LongCat-Image

Modes: [t2i](../modes/t2i.md)
Runtime: checked against stable-diffusion.cpp master-1117-0d71f96 (docs/models/longcat_image.md; recipe longcat-image.json).
Stack entry: no stack entry yet; the files are named when the stack adds one.
Prompt family: natural language with negative

## Prompt

Write natural-language sentences in priority order: subject, action, setting, lighting, camera framing, style, and visible details. Because stable-diffusion.cpp sends the prompt as typed, and the runtime doc's workflow shows neither the maker's `enable_prompt_rewrite` option nor its optional external rewriter script, expand short requests yourself into concrete visible detail (the maker says a stronger language model for prompt refinement can improve quality). The maker states bilingual English and Chinese support. Use English by default (D47): the maker does not recommend switching prompt language, so keep the prompt in English and put any requested Chinese words in quotes.

Rendered text must be in quotes. The maker says the target text must be enclosed in single or double quotation marks (English or Chinese style), because the model applies character-level encoding only to quoted content and without quotes text rendering is severely compromised. The runtime doc says the same ("LongCat uses quoted text for character-level text rendering"). Add placement and style around the quoted words, for example a sign held by a cat with the words in quotes.

## Negative prompt

Active: the runtime recipe and doc use classifier-free guidance above unit scale (see Numbers), so `-n` takes effect. The maker's text-to-image example passes no negative prompt; add `-n` only for specific unwanted defects, and describe wanted states positively first.

## Modes and phrasing

- [t2i](../modes/t2i.md): write the expanded description with any rendered text in quotes, and pass `--diffusion-model`, `--llm`, and `--vae` (or a tiny-autoencoder component), using the step count, cfg value, sampler, flow shift, and size in Numbers.
- LongCat-Image-Edit is a separate model and is not covered by this card; the runtime doc lists it separately.

## Styles

- Strong (maker claim): Chinese text rendering and photorealism, plus bilingual English and Chinese support.
- Weak: not listed by the maker.

## Failures and fixes

- Unquoted text to render: put every word to draw inside quotation marks, or text rendering degrades (maker caution).
- Terse unexpanded prompts: the runtime doc's workflow shows no rewriter; expand before running.
- Text-encoder mismatch: the doc says to use the matching text encoder and VAE for the chosen diffusion model variant; do not mix variants.
- Pixel multiple: the maker and the recipe state none; stay with the sizes shown in Numbers.
- `scripts/check-params.mjs` covers this model (card id `longcat-image`) with its general checks only (sizes given as positive whole numbers, flags with their values): it enforces no size multiple or bucket, because none is stated, and does not warn on a negative prompt, which this model uses, unless the run sets a guidance scale of one.

## Numbers

| Setting | Value | Source |
|---|---|---|
| Steps | `50` (maker diffusers `num_inference_steps=50`, [S2] [S4]); `20` in `longcat-image.json` [S5] and the `common.cpp` default [S6]; `docs/models/longcat_image.md` [S1] states no steps | [S1] [S2] [S4] [S5] [S6] |
| CFG scale | `--cfg-scale 5.0` in `docs/models/longcat_image.md` [S1]; `cfg_scale: 4` in `longcat-image.json` [S5]; maker diffusers `guidance_scale=4.0` [S2] [S4]. The recipe follows the maker; start from the maker's value | [S1] [S2] [S4] [S5] |
| Sampler | `--sampling-method euler` (`docs/models/longcat_image.md` and `longcat-image.json`) | [S1] [S5] |
| Flow shift | `--flow-shift 3` in `docs/models/longcat_image.md`; the recipe lists `flow_shift` as a feature without a value; `common.cpp` default `auto` | [S1] [S5] [S6] |
| Example size | `1344x768` (the maker's diffusers example and the `longcat-image.json` defaults, width by height; neither calls it native); the runtime doc example gives no size | [S1] [S2] [S4] [S5] |
| Size multiple | not stated by the maker; no `size_multiple` in `longcat-image.json` | [S2] [S3] [S5] |
| Required model flags | `--diffusion-model`, `--llm`, `--vae` (required slots `diffusion_model`, `llm`, and one of `vae` or `tae` in `longcat-image.json`; optional `--offload-to-cpu` in the doc example) | [S1] [S5] |
| Parameters | `6B` parameters (maker claim) | [S2] |

## Sources

- [S1] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/docs/models/longcat_image.md, MIT, read 2026-11-30
- [S2] https://huggingface.co/meituan-longcat/LongCat-Image/raw/d2ea50b79a930074c37b9b97ce45e3b2ea8cf4d8/README.md, Apache-2.0, read 2026-11-30
- [S3] https://raw.githubusercontent.com/meituan-longcat/LongCat-Image/f0e4c43c5ef74b011ff71570fbfc2bdffbc9ab06/README.md, Apache-2.0, read 2026-11-30
- [S4] https://raw.githubusercontent.com/meituan-longcat/LongCat-Image/f0e4c43c5ef74b011ff71570fbfc2bdffbc9ab06/scripts/inference_t2i.py, Apache-2.0 (repository licence; the file has no header), read 2026-11-30
- [S5] tests/fixtures/sdcpp-recipes/master-1117-0d71f96/longcat-image.json (copied from https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/examples/server/recipes/longcat-image.json), MIT, read 2026-11-30
- [S6] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/examples/common/common.cpp, MIT, read 2026-11-30
- Left out: the memory needed to run the model and the token limit for prompts, because the maker's pages state memory only for an offloaded run in their own pipeline and give no prompt limit.
