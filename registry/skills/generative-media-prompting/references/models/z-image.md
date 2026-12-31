# Z-Image

Modes: [t2i](../modes/t2i.md)
Runtime: checked against stable-diffusion.cpp master-1117-0d71f96 (docs/models/z_image.md; recipe z-image.json).
Stack entry: no stack entry yet; the files are named when the stack adds one.
Prompt family: natural language with negative

Z-Image is the full-capacity, undistilled base model of the Z-Image family (single-stream diffusion transformer using Qwen3 and the FLUX VAE), built for generative diversity, broad stylistic coverage and precise prompt adherence. For the distilled few-step variant, see [Z-Image Turbo](z-image-turbo.md). [S1] [S2]

## Prompt

Write detailed natural-language sentences covering the subjects, clothing, pose and positions, lighting, colour palette, camera focus, background and any quoted on-image text (as in the maker's and runtime doc's examples). Because `stable-diffusion.cpp` runs no prompt rewriter, expand brief requests into concrete visual details before running (see `../expand-prompt.md`). Wrap exact words to render in quotation marks. Use English by default under the Skill's language rule. [S1] [S2]

## Negative prompt

Active on the base model: as an undistilled foundation model, Z-Image supports full Classifier-Free Guidance and responds with high fidelity to negative prompting to suppress artifacts and adjust compositions. The maker's Diffusers example passes an optional empty `negative_prompt` and notes it is powerful when removing unwanted content; pass `-n` at the guided CFG in Numbers when needed. [S2] [S3]

## Modes and phrasing

- [t2i](../modes/t2i.md): pass `--diffusion-model` (the base Z-Image weights, not Turbo), `--llm` (Qwen3 text encoder), `--vae` (FLUX VAE; `--tae` also satisfies the recipe's `vae`/`tae` requirement), `-p`, optional `-n`, and the step count, guided CFG, sampler and size from Numbers. Unlike [Z-Image Turbo](z-image-turbo.md), which runs at unit CFG with Turbo's step flag, the runtime doc's base CLI example passes a guided `--cfg-scale`, omits `--steps`, and adds `--offload-to-cpu`. [S1] [S3]
- ControlNet and fine-tuning: the maker highlights Z-Image as a base for LoRA training, ControlNet and semantic conditioning, and `docs/models/z_image.md` notes optional `--control-net` or DGL `controlnet::load` matching the DiT architecture (adding that control conditions and reference latents require separate predictions in the current model). Because the runtime doc's ControlNet script is for Turbo and gives no separate base control workflow, this card lists text-to-image only. [S1] [S2]

## Styles

- Strong (maker claim): broad stylistic coverage from hyper-realistic photography and cinematic digital art to intricate anime and stylized illustrations, precise prompt adherence, and higher output diversity across seeds (composition, facial identity and lighting) than Z-Image-Turbo (the maker comparison table marks Visual Quality "High" vs "Very High" on Turbo, and Diversity "High" vs "Low" on Turbo). [S2]
- Weak: not listed by the maker. [S2]

## Failures and fixes

- Mixing base and Turbo settings: passing Turbo's unit CFG disables negative prompting and under-guides the base model, while using base settings on Turbo wastes steps; keep base flags separate from [Z-Image Turbo](z-image-turbo.md). [S1] [S2]
- Leaving `--steps` at the recipe default: `z-image.json` defaults below the maker's recommended step range in Numbers, and the runtime doc's base CLI example omits `--steps`; set `--steps` within the maker's recommended range in Numbers when quality matters. [S1] [S2] [S3]
- Sending `-n` at unit CFG: negative prompts are ignored when `--cfg-scale` is explicitly set to unit CFG; keep guidance in the maker's recommended range in Numbers when using `-n`. [S2] [S3]
- `scripts/check-params.mjs` (card id `z-image`): blocks a missing diffusion model (`diffusion-model-missing`), a missing Qwen3 `--llm` text encoder (`llm-missing`), and a missing VAE or TAE (`vae-missing`); warns on a non-blank negative prompt at explicit unit CFG (`negative-ignored`); enforces no size multiple or size bucket because neither the recipe nor the maker README states one. [S1] [S2] [S3]

## Numbers

| Setting | Value | Source |
|---|---|---|
| Steps | `20` (`steps` in `z-image.json`, recipe default); maker recommends `28` to `50` inference steps (`28~50` in the comparison table; `num_inference_steps=50` in the Diffusers example); runtime doc base CLI example omits `--steps` | [S1] [S2] [S3] |
| CFG scale | `4` (`cfg_scale` in `z-image.json`, recipe default); maker recommends `3.0` to `5.0` (`guidance_scale=4` in the Diffusers example); runtime doc base CLI example uses `--cfg-scale 5.0` | [S1] [S2] [S3] |
| Sampler | `euler` (`sampling_method` in `z-image.json`, recipe default) | [S3] |
| Flow shift | no numeric default; `z-image.json` lists `flow_shift` in `features` without a numeric value | [S3] |
| Default size in recipe | `720x1280` (`width` and `height` in `z-image.json`, recipe default; matches `width=720`, `height=1280` in the maker's Diffusers example); runtime doc base CLI example uses `-W 512 -H 1024` | [S1] [S2] [S3] |
| Resolution range | total pixel area from `512x512` to `2048x2048` at any aspect ratio (maker Recommended Parameters) | [S2] |
| Size multiple | not stated in `z-image.json`, `docs/models/z_image.md`, or the maker README | [S1] [S2] [S3] |
| Required model flags and slots | `--diffusion-model`, `--llm` (Qwen3), `--vae` (FLUX VAE; `--tae` also fills the recipe's `vae`/`tae` requirement); optional `--offload-to-cpu` and `--control-net` | [S1] [S3] |

## Sources

- [S1] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/docs/models/z_image.md, MIT, read 2026-12-04
- [S2] https://huggingface.co/Tongyi-MAI/Z-Image/raw/04cc4abb7c5069926f75c9bfde9ef43d49423021/README.md, Apache-2.0, read 2026-12-04
- [S3] tests/fixtures/sdcpp-recipes/master-1117-0d71f96/z-image.json (copied from https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/examples/server/recipes/z-image.json), MIT, read 2026-12-04
- Left out: a size multiple, a fixed size bucket list, a prompt token limit, a scheduler name, a numeric flow shift default, a maker negative-prompt template, and weak styles, because none of the pinned sources states them.
