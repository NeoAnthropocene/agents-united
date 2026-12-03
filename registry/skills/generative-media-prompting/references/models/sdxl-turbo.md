# SDXL-Turbo

Modes: [t2i](../modes/t2i.md), [i2i](../modes/i2i.md)
Runtime: checked against stable-diffusion.cpp master-1117-0d71f96 (docs/models/sd.md, examples/common/common.cpp, src/api/templates/image_helpers.dgl; recipe sdxl-turbo.json).
Stack entry: no stack entry yet; the files are named when the stack adds one.
Prompt family: short caption without negative

SDXL-Turbo is a distilled version of SDXL 1.0 trained with Adversarial Diffusion Distillation. The maker reports that using the top of its step range in Numbers further improves performance over the minimum step count in its preference study.

## Prompt

Write one short, concrete caption of visible content matching the shape of the maker's examples: for text-to-image, a brief cinematic sentence naming the subject and a distinctive visual detail (maker's example: a cinematic shot of a baby animal wearing an ornate robe); for image-to-image, a compact comma-separated tag list naming the subject, fantasy theme, mood and rendering style (maker's example). Do not request on-image text (the maker states the model cannot render legible text), avoid relying on faces or people, and do not expect perfect photorealism. Keep the step count and unit CFG from Numbers.

## Negative prompt

Ignored: the maker states that SDXL-Turbo does not use a negative prompt or guidance scale and disables guidance in Diffusers; in `stable-diffusion.cpp`, unit CFG disables classifier-free guidance, so `-n` has no effect. Omit `-n` and describe the wanted scene positively.

## Modes and phrasing

- [t2i](../modes/t2i.md): pass a single-file checkpoint with `-m` or `--model` (the recipe defines `model` as required with optional `vae` and `tae` slots), a short concrete caption in `-p`, and the step count, unit CFG and preferred square size from Numbers.
- [i2i](../modes/i2i.md): pass `-i` and `--strength` with a single-file checkpoint and set the step count and strength from the image-to-image row of Numbers. The maker's rule on `steps * strength` is for its Diffusers pipeline; the pinned runtime counts denoising steps its own way and always runs at least one, so a low product gives a faint change rather than an error. Describe the whole target image in the short caption or compact tag shape of the maker's labelled example.
- Inpainting and control: not stated by the sources for this model, so this card lists text-to-image and image-to-image only.

## Styles

- Strong: not listed by the maker.
- Weak (maker card, paraphrased): fixed square resolution; does not achieve perfect photorealism; cannot render legible text; faces and people may not be generated properly.
- Licence note: proprietary `sai-nc-community` licence for non-commercial or research use; for commercial use the maker refers to its licence page.

## Failures and fixes

- Leaving out `--steps` or `--cfg-scale`: falls back to the runtime defaults in Numbers, which are wrong for this distilled model; pass both flags explicitly using the values in Numbers.
- Sending `-n`: silently ignored because guidance is disabled; omit `-n` and phrase wanted elements positively.
- Image-to-image barely changing the input: a low `steps * strength` still runs a step in the pinned runtime but changes little; raise the strength, or the step count within the maker's range (see Numbers).
- Requesting legible text or relying on faces: the maker states the model cannot render legible text and may generate faces and people improperly; switch models or add text as an overlay.
- Sizing off the grid or outside the preferred square: keep width and height aligned to the size multiple in Numbers and prefer the maker's square size (higher sizes work according to the maker, though fixed resolution is listed among the limitations).
- `scripts/check-params.mjs` (card id `sdxl-turbo`): blocks off-multiple dimensions (`size-multiple`), warns on `-n` (`negative-ignored`), warns on aligned sizes outside the maker's preferred square (`size-unusual`), warns when `--steps` is omitted or above the maker's range (`steps-unusual`), and warns when `--cfg-scale` is omitted or not set to unit CFG (`cfg-unusual`).

## Numbers

| Setting | Value | Source |
|---|---|---|
| Steps | `1` (`steps` in `sdxl-turbo.json`, recipe default); maker: Adversarial Diffusion Distillation allows sampling in `1` to `4` steps, one step is enough, and `4` steps further improves performance over `1` step in the maker's preference study (maker's Diffusers t2i example uses `num_inference_steps=1`; i2i example uses `num_inference_steps=2` with `strength=0.5`); `common.cpp` default `20` when `--steps` is omitted | [S2] [S3] [S4] |
| CFG scale | `1` (`cfg_scale` in `sdxl-turbo.json`, recipe default; CFG disabled in `stable-diffusion.cpp`); maker disables guidance with `guidance_scale=0.0` in Diffusers; `common.cpp` default `7.0` when `--cfg-scale` is omitted | [S2] [S3] [S4] |
| Size multiple | `64` (`size_multiple` in `sdxl-turbo.json`, recipe constraint) | [S3] |
| Default size in recipe | `512x512` (`width` and `height` in `sdxl-turbo.json`, recipe default); maker prefers `512x512` (fixed resolution `512x512` in limitations, though the maker says higher sizes work as well) | [S2] [S3] |
| Image-to-image steps rule | Maker (Diffusers): `num_inference_steps * strength` at least `1`, because its pipeline runs `int(num_inference_steps * strength)` steps (maker's example uses `num_inference_steps=2`, `strength=0.5`, `guidance_scale=0.0`); pinned runtime: `slice_sigmas_by_strength` keeps `min(floor(steps * strength) + 1, steps)` denoising steps, so it never runs zero | [S2] [S5] |
| Model flags and slots | `-m` / `--model` for single-file checkpoints (`docs/models/sd.md`); recipe slots `model` (required), `vae` (optional), `tae` (optional) in `sdxl-turbo.json` | [S1] [S3] |

## Sources

- [S1] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/docs/models/sd.md, MIT, read 2026-12-03
- [S2] https://huggingface.co/stabilityai/sdxl-turbo/raw/71153311d3dbb46851df1931d3ca6e939de83304/README.md, sai-nc-community (proprietary; non-commercial or research use; commercial use: maker's licence page), read 2026-12-03
- [S3] tests/fixtures/sdcpp-recipes/master-1117-0d71f96/sdxl-turbo.json (copied from https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/examples/server/recipes/sdxl-turbo.json), MIT, read 2026-12-03
- [S4] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/examples/common/common.cpp, MIT, read 2026-12-03
- [S5] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/src/api/templates/image_helpers.dgl, MIT, read 2026-12-03
- Left out: a CLIP token or prompt length limit, a size bucket list, a maximum size, a sampler, inpainting or control support, and styles the model is strong at, because none of the sources states them.
