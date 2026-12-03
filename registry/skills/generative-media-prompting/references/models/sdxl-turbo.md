# SDXL-Turbo

Modes: [t2i](../modes/t2i.md), [i2i](../modes/i2i.md)
Runtime: checked against stable-diffusion.cpp master-1117-0d71f96 (docs/models/sd.md, examples/common/common.cpp, src/api/templates/image_helpers.dgl; recipe sdxl-turbo.json).
Stack entry: no stack entry yet; the files are named when the stack adds one.
Prompt family: guidance off, without negative

SDXL-Turbo is a distilled version of SDXL 1.0 trained with Adversarial Diffusion Distillation. The maker reports that using the top of its step range in Numbers further improves performance over the minimum step count in its preference study.

## Prompt

The maker gives no prompt rules, only two examples. Its text-to-image example is a single sentence describing a shot of a subject in a detailed costume; its image-to-image example is a comma-separated list of subject, theme and style words. Treat both as examples of what works, not as a required form. The maker lists unreadable text, and faces and people that may come out wrong, among the limits (see Styles), so leave on-image text out of the prompt. Keep the step count and CFG from Numbers.

## Negative prompt

Unused at the CFG in Numbers: the maker says SDXL-Turbo uses neither a negative prompt nor a guidance scale and turns guidance off in its Diffusers example; in `stable-diffusion.cpp` the recipe's unit CFG is guidance off, so `-n` has no effect there. Omit `-n` and describe the wanted scene in positive words.

## Modes and phrasing

- [t2i](../modes/t2i.md): pass a single-file checkpoint with `-m` or `--model` (the recipe defines `model` as required with optional `vae` and `tae` slots), the prompt in `-p`, and the step count, unit CFG and preferred square size from Numbers.
- [i2i](../modes/i2i.md): pass `-i` and `--strength` with a single-file checkpoint and keep the step count within the maker's range in Numbers. The maker's rule on `steps * strength` belongs to its Diffusers pipeline; the pinned runtime counts denoising steps its own way and always keeps at least one (see the image-to-image row of Numbers). No source says how the result looks at a given strength. Describe the whole target image; the maker's own image-to-image example is a comma-separated word list.
- Inpainting and control: not stated by the sources for this model, so this card lists text-to-image and image-to-image only.

## Styles

- Strong: not listed by the maker.
- Weak (from the maker's limits, in this repository's words): one output size (see Numbers); photographs that stop short of fully real; lettering that cannot be read; people and faces that may come out wrong.
- Licence note: proprietary `sai-nc-community` licence for non-commercial or research use; for commercial use the maker refers to its licence page.

## Failures and fixes

- Leaving out `--steps` or `--cfg-scale`: falls back to the runtime defaults in Numbers, which are wrong for this distilled model; pass both flags explicitly using the values in Numbers.
- Sending `-n`: unused at the unit CFG in Numbers; omit `-n` and phrase wanted elements positively.
- Applying the Diffusers floor to the runtime: the maker's `steps * strength` rule is for Diffusers; the pinned runtime always keeps at least one denoising step (see Numbers), so the checker states no rule for it.
- Asking for lettering, or a picture that depends on a face: the maker's limits include unreadable text and people that may come out wrong, so add lettering afterwards as an overlay, or pick another card.
- Sizing off the grid or outside the preferred square: keep width and height aligned to the size multiple in Numbers and prefer the maker's square size (higher sizes work according to the maker, though fixed resolution is listed among the limitations).
- `scripts/check-params.mjs` (card id `sdxl-turbo`): blocks off-multiple dimensions (`size-multiple`) and an invalid `--steps` or `--cfg-scale` value (`invalid-number`), warns on `-n` at unit CFG (`negative-ignored`), warns on aligned sizes outside the maker's preferred square (`size-unusual`), warns when `--steps` is omitted or above the maker's range (`steps-unusual`), and warns when `--cfg-scale` is omitted or not set to unit CFG (`cfg-unusual`).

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
