# LLaDA-Image

Modes: [t2i](../modes/t2i.md), [edit-single](../modes/edit-single.md)
Runtime: checked against stable-diffusion.cpp master-1117-0d71f96 (docs/models/llada_image.md; recipes llada-image.json, llada-image-turbo.json).
Stack entry: no stack entry yet; the files are named when the stack adds one.
Prompt family: natural language with optional negative on Base; distilled unit CFG without negative on Turbo

LLaDA-Image is a unified text-to-image and instruction-guided editing family using a LLaDA2 text encoder, an external `tokenizer.json`, a merged connectors file and the FLUX.2 VAE. Base and Turbo weights are **not** interchangeable: they ship different transformers, text encoders, QueryFormers and text projections (only the VAE, the SigVQ encoder and `tokenizer.json` are shared). Mixing Base and Turbo components degrades output silently instead of raising a clean error, so keep each checkpoint's files together. [S1] [S4] [S5]

## Prompt

Pass a plain natural-language scene description or edit instruction in `-p`: `docs/models/llada_image.md` notes that prompt templating is handled automatically by the runtime. Expand brief requests into concrete scene details or clear edit targets before running (see `../expand-prompt.md`), and put exact words to render in quotes. The maker documents Chinese and English text rendering; use English by default under the Skill's language rule. [S1] [S4] [S5]

## Negative prompt

- Base: active at the guided CFG in Numbers (the maker's Diffusers example passes `negative_prompt=""`; during editing, CFG keeps the source latent in both branches and uses SigVQ features only in the positive branch). Add specific exclusions to `-n` only when needed. [S1] [S2] [S4]
- Turbo: unused at the unit CFG in Numbers because guidance is distilled away; higher CFG degrades output and doubles the text-encoder cost. Omit `-n` and describe the wanted state positively. [S1] [S3] [S5]

## Modes and phrasing

- [t2i](../modes/t2i.md): pass `--diffusion-model`, `--llm` (the matching Base or Turbo LLaDA2 text encoder), `--tokenizer` (the external `tokenizer.json`, which is not embedded in `stable-diffusion.cpp`), `--embeddings-connectors` (the matching Base or Turbo connectors file), `--vae` (FLUX.2 VAE; `--tae` also satisfies the recipe's `vae`/`tae` requirement), `-p`, and the sampling values and text-to-image size multiple from Numbers. [S1] [S2] [S3]
- [edit-single](../modes/edit-single.md): pass `-r` / `--ref-image`, a plain edit instruction in `-p`, and the `-edit` connectors file carrying the SigVQ encoder (`*-connectors-edit.safetensors`). Editing requires width and height divisible by the stricter edit multiple in Numbers. The runtime resizes the reference image to the output dimensions before VAE encoding and uses those target-sized pixels for the text encoder's image components. Edit the Base checkpoint at the full Base edit square in Numbers; at the smaller square noted in Numbers, Base returns the reference image almost unchanged. [S1] [S2] [S4]
- VQ-conditioned generation (`generation_mode="vq"` in the maker's Diffusers pipeline, where the LLaDA2 text encoder decodes image tokens before diffusion): explicitly **not implemented** in `stable-diffusion.cpp`. [S1] [S4]

## Turbo

LLaDA-Image-Turbo is the Twin-DMD distilled variant for fast generation and editing at the Turbo step count and unit CFG in Numbers. Keep the Turbo transformer, Turbo text encoder and Turbo connectors together (do not mix with Base). Unlike Base, Turbo edits correctly at both the full and smaller squares in Numbers. Note that the maker mentions trying `stochastic_sampling` set to `false` in `scheduler_config.json` for sharper details in some Diffusers runs; `docs/models/llada_image.md` documents no equivalent CLI flag. [S1] [S3] [S5]

## Styles

- Strong (maker claim): photorealistic scenes with natural lighting, lifelike details and coherent compositions; Chinese and English text rendering and creative poster generation across diverse visual styles; instruction-guided editing with content preservation. [S4] [S5]
- Weak: not listed by the maker. [S4] [S5]

## Failures and fixes

- Mixing Base and Turbo files: produces silent output degradation rather than a clean error; keep transformer, `--llm` and `--embeddings-connectors` from the same checkpoint. [S1]
- Editing without SigVQ connectors or without `-r`: `--embeddings-connectors` must point to `*-connectors-edit.safetensors` for editing, and `-r` / `--ref-image` must be supplied. [S1]
- Editing Base at the smaller square in Numbers: Base returns the reference nearly unchanged; edit Base at its full edit square in Numbers or switch to Turbo. [S1]
- Higher CFG or extra steps on Turbo: guidance is distilled away on Turbo, so raising CFG degrades output and doubles text-encoder cost; keep the Turbo step count and unit CFG in Numbers. [S1] [S3]
- Off-multiple edit dimensions: text-to-image uses the smaller multiple in Numbers, whereas editing requires the stricter edit multiple on both axes. [S1] [S4]
- VRAM pressure during editing: editing runs reference and target in one sequence (roughly twice the tokens of text-to-image), so flash attention is needed at the full square on tighter VRAM budgets; `--max-vram` streams segmented execution. [S1]
- `scripts/check-params.mjs`: use checker ID `llada-image` for Base and `llada-image-turbo` for Turbo. Both block a missing diffusion model (`diffusion-model-missing`), a missing matching LLaDA2 `--llm` text encoder (`llm-missing`), a missing `--tokenizer` (`tokenizer-missing`), a missing `--embeddings-connectors` (`connectors-missing`), a missing VAE or TAE (`vae-missing`), a missing `-r` / `--ref-image` in edit modes (`reference-missing`), dimensions off the text-to-image multiple in `t2i` (`size-multiple`), and dimensions off the stricter edit multiple in edit modes (`size-multiple`). `llada-image` warns on a Base edit at any aligned size other than the Base edit square in Numbers (`size-unusual`). `llada-image-turbo` warns when `--steps` is omitted or above its Turbo step count (`steps-unusual`), when `--cfg-scale` is omitted or not unit CFG (`cfg-unusual`), and on a non-blank `-n` at unit CFG (`negative-ignored`). [S1] [S2] [S3] [S4] [S5]

## Numbers

| Setting | Value | Source |
|---|---|---|
| Steps, base | `20` (`steps` in `llada-image.json`, recipe default); runtime doc and maker specify `50` steps (`--steps 50` in `docs/models/llada_image.md`, `num_inference_steps=50` in the maker README) | [S1] [S2] [S4] |
| Steps, Turbo | `4` (`steps` in `llada-image-turbo.json`, recipe default); runtime doc uses `--steps 4`; maker states `4` steps (`2`–`4` sampling steps with Twin-DMD; `num_inference_steps=4` in the Diffusers example) | [S1] [S3] [S5] |
| CFG scale, base | `5` (`cfg_scale` in `llada-image.json`, recipe default); runtime doc specifies `--cfg-scale 5`; maker Diffusers examples use `guidance_scale=5.0` | [S1] [S2] [S4] |
| CFG scale, Turbo | `1` (`cfg_scale` in `llada-image-turbo.json`, recipe default); runtime doc specifies `--cfg-scale 1.0` (guidance distilled away; higher CFG degrades output); maker Diffusers examples use `guidance_scale=1.0` | [S1] [S3] [S5] |
| Sampler and scheduler | `euler` (`sampling_method` in `llada-image.json`, recipe default) and `euler` (`sampling_method` in `llada-image-turbo.json`, recipe default); scheduler `llada_image` (`scheduler` in `llada-image.json`, recipe default; runtime doc notes `--scheduler` defaults to `llada_image` for the Kumaraswamy sigma grid and `--extra-sample-args uniform=1` selects a uniform grid) | [S1] [S2] [S3] |
| Size multiple | `16` (`size_multiple` in `llada-image.json`, recipe constraint) and `16` (`size_multiple` in `llada-image-turbo.json`, recipe constraint) for text-to-image (runtime doc: rounded up to a multiple of `16`; maker: divisible by `16`); `32` required on both axes for image editing (runtime doc and maker) | [S1] [S2] [S3] [S4] [S5] |
| Default size in recipe | `1024x1024` (`width` and `height` in `llada-image.json`, recipe default) and `1024x1024` (`width` and `height` in `llada-image-turbo.json`, recipe default); runtime doc and maker examples use `1024x1024` | [S1] [S2] [S3] [S4] [S5] |
| Edit size constraint (Base vs Turbo) | edit Base at `1024x1024` (at `512x512` Base returns the reference almost unchanged); Turbo edits correctly at both `1024x1024` and `512x512`; on `12` GB VRAM, editing at `1024x1024` needs flash attention; segmented execution notes `--max-vram 6` and `--max-vram 3` at `512x512` (weights total about `16` GB; omitting SigVQ skips `2.6` GB) | [S1] |
| Required model flags and slots | `--diffusion-model`, `--llm` (matching Base or Turbo LLaDA2 text encoder), `--tokenizer` (`tokenizer.json`), `--embeddings-connectors` (matching Base or Turbo connectors; `*-connectors-edit.safetensors` with SigVQ for editing), `--vae` (FLUX.2 VAE; `--tae` also fills the recipe's `vae`/`tae` requirement), plus `-r` / `--ref-image` for editing | [S1] [S2] [S3] |

## Sources

- [S1] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/docs/models/llada_image.md, MIT, read 2026-12-04
- [S2] tests/fixtures/sdcpp-recipes/master-1117-0d71f96/llada-image.json (copied from https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/examples/server/recipes/llada-image.json), MIT, read 2026-12-04
- [S3] tests/fixtures/sdcpp-recipes/master-1117-0d71f96/llada-image-turbo.json (copied from https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/examples/server/recipes/llada-image-turbo.json), MIT, read 2026-12-04
- [S4] https://huggingface.co/inclusionAI/LLaDA-Image/raw/e4e2703f410f7ddb6ee8d6b09dac6a8ec5093039/README.md, Apache-2.0, read 2026-12-04
- [S5] https://huggingface.co/inclusionAI/LLaDA-Image-Turbo/raw/f4afc52d925bbac4e22a1c947111fc1f127e37e5/README.md, Apache-2.0, read 2026-12-04
- Left out: a fixed size bucket list, a resolution range, a prompt token limit, a flow shift value, a negative-prompt template, multi-reference editing support, and weak styles, because none of the pinned sources states them.
