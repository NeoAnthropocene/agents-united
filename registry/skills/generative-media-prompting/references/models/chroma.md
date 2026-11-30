# Chroma

Modes: [t2i](../modes/t2i.md)
Runtime: checked against stable-diffusion.cpp master-1117-0d71f96 (docs/models/chroma.md; recipe chroma.json).
Stack entry: no stack entry yet; the files are named when the stack adds one.
Prompt family: natural language with negative

This card covers Chroma1-HD, the maker's base model, which the maker says is built on the FLUX.1 architecture and is meant as a neutral starting point for finetuning.

## Prompt

Write plain, descriptive natural-language sentences in priority order: subject, setting, lighting, colour, camera or framing, and style. Because stable-diffusion.cpp sends the prompt as typed and the runtime doc's workflow shows no prompt rewriter, expand short requests into concrete visible detail yourself (D44). The maker's own example is one full descriptive paragraph that names the subject, the colour scheme, the background and the intended look, so a short tag list is not the shape to aim for. The maker gives no prompt rules, no text-rendering advice and no language advice, so use English (D47) and keep quoted on-image text short. The runtime doc encodes the prompt with T5-XXL.

## Negative prompt

Active: Chroma1-HD runs with real classifier-free guidance (see Numbers), and the maker's example passes a comma-separated list of unwanted qualities as the negative prompt. Name specific defects in `-n` (for example blur, deformed anatomy, flat colours, a restricted palette). Do not describe wanted content there.

## Modes and phrasing

- [t2i](../modes/t2i.md): write the expanded description, pass `--diffusion-model`, `--t5xxl` and `--vae` as listed in the runtime doc, plus the step count, cfg value and sampler from Numbers.
- Image-to-image, inpainting and editing: neither the runtime doc nor the maker page states them for this model, so this card lists text-to-image only.
- The runtime doc's example runs the Chroma Unlocked v40 checkpoint, not Chroma1-HD, and passes `--model-args chroma_use_dit_mask=false`; the runtime's help text lists `chroma_use_dit_mask`, `chroma_use_t5_mask` and `chroma_t5_mask_pad` as the Chroma model args [S4]. No source states a mask setting for Chroma1-HD, so treat that setting as unverified for this model and leave the runtime default unless a run shows a problem.

## Styles

- Training coverage (maker's statement): the maker says its training data covers artistic, photographic and niche styles; no source rates how well the model renders them.
- Weak: the maker lists no weak styles; it states only that the model reflects biases of its internet training data and has no safety filter.

## Failures and fixes

- Using the cfg value of a distilled model: the maker's fast "baked guidance" variant is a separate model (Chroma1-Flash); this card is for the guided base model, so keep cfg in the guided range in Numbers.
- Leaving out `-n`: the maker's own example passes a negative prompt; supply specific defects.
- Short unexpanded prompts: expand with subject, setting, lighting and style before running.
- Wrong or missing components: the runtime doc lists the T5-XXL encoder and a VAE (or the tiny autoencoder `tae`) as required beside the diffusion model; pass `--t5xxl` and `--vae`.
- `scripts/check-params.mjs` covers this model (card id `chroma`) with its general checks only (sizes and frame counts given as positive whole numbers, flags with their values): it enforces no size multiple or bucket, because none is stated, and does not warn on a negative prompt, which this model uses, unless the run sets a guidance scale of one.

## Numbers

| Setting | Value | Source |
|---|---|---|
| Steps | `40` (maker's diffusers example `num_inference_steps=40`); `20` in `chroma.json` and as the `common.cpp` default; `docs/models/chroma.md` sets none | [S1] [S2] [S3] [S4] |
| CFG scale | `3.0` (maker's diffusers example `guidance_scale=3.0`); `--cfg-scale 4.0` in `docs/models/chroma.md` (its example runs Chroma Unlocked v40, not Chroma1-HD); `cfg_scale: 3` in `chroma.json`; `common.cpp` default `7.0` | [S1] [S2] [S3] [S4] |
| Sampler | `--sampling-method euler` (`docs/models/chroma.md`; `sampling_method: euler` in `chroma.json`) | [S1] [S3] |
| Default size in recipe | `1024x1024` (default `width` and `height` in `chroma.json`); the maker page and `docs/models/chroma.md` give no size | [S2] [S3] |
| Size multiple | not stated by the maker, the runtime doc or the recipe (the recipe has no `size_multiple`) | [S1] [S2] [S3] |
| Required model flags | `--diffusion-model`, `--t5xxl`, `--vae` (`docs/models/chroma.md`); recipe slots `diffusion_model` and `t5xxl` required, with one of `vae` or `tae` | [S1] [S3] |

## Sources

- [S1] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/docs/models/chroma.md, MIT, read 2026-11-30
- [S2] https://huggingface.co/lodestones/Chroma1-HD/raw/0e0c60ece1e82b17cb7f77342d765ba5024c40c0/README.md, Apache-2.0, read 2026-11-30
- [S3] tests/fixtures/sdcpp-recipes/master-1117-0d71f96/chroma.json (copied from https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/examples/server/recipes/chroma.json), MIT, read 2026-11-30
- [S4] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/examples/common/common.cpp, MIT, read 2026-11-30
- Left out: a native pixel size, size multiple, aspect-ratio buckets and prompt length limit, because neither the maker page nor the runtime doc states them.
