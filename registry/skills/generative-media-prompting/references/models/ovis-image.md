# Ovis-Image

Modes: [t2i](../modes/t2i.md)
Runtime: checked against stable-diffusion.cpp master-1117-0d71f96 (docs/models/ovis_image.md; recipe ovis-image.json).
Stack entry: no stack entry yet; the files are named when the stack adds one.
Prompt family: natural language with optional negative

Ovis-Image is a compact text-to-image model built upon Ovis-U1 and specifically optimized for text rendering, using the Ovis 2.5 text encoder and the FLUX VAE. Note that the maker README's code names `AIDC-AI/Ovis-Image-7B`, whereas the pinned recipe's `model_url` is `ATH-MaaS/Ovis-Image-7B` (cited in Sources). [S1] [S2] [S3]

## Prompt

Write natural-language descriptions of the full scene, lettering style, materials, lighting and background. Ovis-Image is built for text-heavy, layout-sensitive prompts such as posters, banners, logos, UI mockups and infographics: put the exact words to render in double quotes, as the maker's example prompt does, and describe the font, placement, texture and lighting around the text. Because `stable-diffusion.cpp` runs no prompt rewriter, expand short requests yourself before running (see `../expand-prompt.md`). The maker lists English and Chinese; use English by default under the Skill's language rule. [S1] [S2]

## Negative prompt

Active at the guided CFG in Numbers, though the maker's Diffusers example passes an empty `negative_prompt=""` and its PyTorch CLI example omits it. Start without `-n` and add specific exclusions only if a run needs them at the guided CFG in Numbers. [S1] [S2] [S3]

## Modes and phrasing

- [t2i](../modes/t2i.md): pass `--diffusion-model`, `--llm` (Ovis 2.5 text encoder), `--vae` (FLUX VAE; `--tae` also satisfies the recipe's `vae`/`tae` requirement), `-p`, and the size, sampler, step count and guided CFG from Numbers. The runtime doc's CLI example adds `--offload-to-cpu`. The recipe lists `flow_shift` and `slg` features without setting numeric defaults. [S1] [S3]
- Editing and control: not stated by the sources, so this card lists text-to-image only. [S1] [S2] [S3]

## Styles

- Strong (maker claim): legible, correctly spelled typography across fonts, sizes and aspect ratios — posters, banners, logos, UI mockups and infographics, in English and Chinese. [S2]
- Weak: not listed by the maker. [S2]

## Failures and fixes

- Unquoted words to render: put exact text in double quotes with its lettering style and placement, matching the maker's example. [S2]
- Recipe step default below the maker's examples: `ovis-image.json` defaults lower than the maker's Diffusers and PyTorch examples, and the runtime doc's CLI example omits `--steps`; pass the maker's step count from Numbers when full quality is needed. [S1] [S2] [S3]
- Sending `-n` at unit CFG: negative prompts do nothing when `--cfg-scale` is explicitly set to unit CFG; keep the guided CFG in Numbers if using `-n`. [S1] [S2] [S3]
- `scripts/check-params.mjs` (card id `ovis-image`): blocks a missing diffusion model (`diffusion-model-missing`), a missing Ovis 2.5 `--llm` text encoder (`llm-missing`), and a missing VAE or TAE (`vae-missing`); warns on a non-blank negative prompt at explicit unit CFG (`negative-ignored`); enforces no size multiple or size bucket because neither the recipe nor the maker README states one. [S1] [S2] [S3]

## Numbers

| Setting | Value | Source |
|---|---|---|
| Steps | `20` (`steps` in `ovis-image.json`, recipe default); maker examples use `50` (`num_inference_steps=50` in Diffusers and `--denoising_steps 50` in PyTorch); runtime doc CLI example omits `--steps` | [S1] [S2] [S3] |
| CFG scale | `5` (`cfg_scale` in `ovis-image.json`, recipe default); maker examples use `5.0` (`guidance_scale=5.0` with `negative_prompt=""` in Diffusers and `--cfg_scale 5.0` in PyTorch); runtime doc CLI example uses `--cfg-scale 5.0` | [S1] [S2] [S3] |
| Sampler | `euler` (`sampling_method` in `ovis-image.json`, recipe default) | [S3] |
| Default size in recipe | `1024x1024` (`width` and `height` in `ovis-image.json`, recipe default; maker PyTorch example uses `--image_size 1024`) | [S2] [S3] |
| Size multiple | not stated in `ovis-image.json`, `docs/models/ovis_image.md`, or the maker README | [S1] [S2] [S3] |
| Flow shift and SLG | no numeric defaults; `ovis-image.json` lists `flow_shift` and `slg` in `features` without numeric values | [S3] |
| Required model flags and slots | `--diffusion-model`, `--llm` (Ovis 2.5), `--vae` (FLUX VAE; `--tae` also fills the recipe's `vae`/`tae` requirement); optional `--offload-to-cpu` | [S1] [S3] |

## Sources

- [S1] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/docs/models/ovis_image.md, MIT, read 2026-12-04
- [S2] https://huggingface.co/ATH-MaaS/Ovis-Image-7B/raw/41be1c5821a92c970d63d7eb595a2fd3fe32b22e/README.md, Apache-2.0, read 2026-12-04
- [S3] tests/fixtures/sdcpp-recipes/master-1117-0d71f96/ovis-image.json (copied from https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/examples/server/recipes/ovis-image.json), MIT, read 2026-12-04
- Left out: a size multiple, a size bucket list, a resolution range, a prompt token limit, a scheduler name, numeric flow shift or SLG values, a negative-prompt recipe, and weak styles, because none of the pinned sources states them.
