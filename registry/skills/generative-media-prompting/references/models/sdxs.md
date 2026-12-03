# SDXS

Modes: [t2i](../modes/t2i.md)
Runtime: checked against stable-diffusion.cpp master-1117-0d71f96 (docs/models/distilled_sd.md, examples/common/common.cpp; recipe sdxs.json).
Stack entry: no stack entry yet; the files are named when the stack adds one.
Prompt family: guidance off, without negative

This card covers SDXS-512-DreamShaper, a real-time distilled latent diffusion model trained with score distillation and feature matching (teacher `dreamshaper-8-lcm`, using the TAESD tiny autoencoder as its VAE). The maker describes SDXS-512-DreamShaper as "the version we trained specifically for community", trained without focusing on FID, which "sacrifices diversity for better image generation quality".

## Prompt

The maker gives no prompt rules. Its example (`"a close-up picture of an old man standing in the rain"`) and the runtime doc's example (`"portrait of a lovely cat"`) are both one short phrase; treat them as examples, not a required form. Neither source says anything about rendering text. Keep the mandatory step count and CFG from Numbers.

## Negative prompt

Unused at the mandatory CFG: the maker turns guidance off in Diffusers and says nothing about negative prompts; `stable-diffusion.cpp` makes unit CFG mandatory (see Numbers), which is guidance off, so `-n` has no effect. Omit `-n` and describe wanted content in positive words.

## Modes and phrasing

- [t2i](../modes/t2i.md): pass the checkpoint with `-m`, the prompt in `-p`, and the mandatory step count and unit CFG from Numbers. The runtime doc notes that SDXS uses an adjusted tiny autoencoder instead of the default KL autoencoder and uses a configured `taesd_path` for final output because these models require the tiny autoencoder; the recipe defines slots `model` and `vae`.
- Image-to-image, inpainting and control: not stated by the sources for SDXS, so this card lists text-to-image only.

## SDXS-512-0.9

- An older version distilled from SD Turbo as teacher; the maker says to use SDXS-512-DreamShaper instead because it "has better quality and is faster".
- The maker notes TAESD may give low-quality images in float16.
- Maker's example prompt (labelled example): `"portrait photo of a girl, photograph, highly detailed face, depth of field, moody light, golden hour"`.
- In `stable-diffusion.cpp`, both the mandatory step count and unit CFG in Numbers are again absolutely necessary.

## Styles

- Strong: not listed by the maker.
- Weak and trade-offs: the maker states SDXS-512-DreamShaper "sacrifices diversity for better image generation quality"; no weak-style list or text-rendering capability is stated.

## Failures and fixes

- Leaving out `--steps` or `--cfg-scale`: the runtime then uses its defaults in Numbers; giving another value runs that value. Either breaks the runtime doc's rule that both settings are mandatory at the values in Numbers.
- Sending `-n`: unused at the mandatory CFG; omit `-n` and phrase wanted elements positively.
- The autoencoder: the runtime doc says SDXS uses an adjusted tiny autoencoder instead of the default KL one, and that a configured `taesd_path` is used for the final output because these models require the tiny autoencoder. Its example passes only `-m`; it gives no rule for other checkpoints.
- Low quality in float16 on SDXS-512-0.9: the maker warns TAESD may give low-quality images in float16, and recommends SDXS-512-DreamShaper instead.
- `scripts/check-params.mjs` (card id `sdxs`): blocks off-multiple dimensions (`size-multiple`), blocks missing or non-matching `--steps` (`steps-fixed`), blocks missing or non-unit `--cfg-scale` (`cfg-fixed`), blocks an invalid `--steps` or `--cfg-scale` value (`invalid-number`), warns on `-n` at unit CFG (`negative-ignored`), and enforces no size bucket because no maker size is stated.

## Numbers

| Setting | Value | Source |
|---|---|---|
| Steps | `1` (`steps` in `sdxs.json`, recipe default); `--steps 1` is mandatory in `docs/models/distilled_sd.md` ("Both options: `--cfg-scale 1` and `--steps 1` are mandatory here", and "again absolutely necessary" for SDXS-512-0.9); maker instructs "Ensure using 1 inference step" (`num_inference_steps=1` in Diffusers); `common.cpp` default `20` when `--steps` is omitted | [S1] [S2] [S3] [S4] [S5] |
| CFG scale | `1` (`cfg_scale` in `sdxs.json`, recipe default); `--cfg-scale 1` is mandatory in `docs/models/distilled_sd.md` (both SDXS-512-DreamShaper and SDXS-512-0.9); maker sets `guidance_scale=0` in Diffusers ("CFG set to 0"); `common.cpp` default `7.0` when `--cfg-scale` is omitted | [S1] [S2] [S3] [S4] [S5] |
| Size multiple | `64` (`size_multiple` in `sdxs.json`, recipe constraint) | [S4] |
| Default size in recipe | `512x512` (`width` and `height` in `sdxs.json`, recipe default); neither maker page states a pixel size | [S2] [S3] [S4] |
| Model flags and slots | `-m` for the checkpoint (`docs/models/distilled_sd.md`; a configured `taesd_path` is used for final output because the model requires the adjusted tiny autoencoder); recipe slots `model` (required) and `vae` (optional) in `sdxs.json` | [S1] [S4] |

## Sources

- [S1] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/docs/models/distilled_sd.md, MIT, read 2026-12-03
- [S2] https://huggingface.co/IDKiro/sdxs-512-dreamshaper/raw/76f720262bb051da75666b22c902a78c8e16c763/README.md, OpenRAIL++, read 2026-12-03
- [S3] https://huggingface.co/IDKiro/sdxs-512-0.9/raw/c332f05f60eb4b453de513be52c2a18c48d8cfe6/README.md, OpenRAIL++, read 2026-12-03
- [S4] tests/fixtures/sdcpp-recipes/master-1117-0d71f96/sdxs.json (copied from https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/examples/server/recipes/sdxs.json), MIT, read 2026-12-03
- [S5] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/examples/common/common.cpp, MIT, read 2026-12-03
- Left out: a CLIP token or prompt length limit, a maker pixel size, a size bucket list, a maximum size, a sampler, negative-prompt and text-rendering statements, image-to-image, inpainting or control support, and styles the model is strong at, because none of the sources states them.
