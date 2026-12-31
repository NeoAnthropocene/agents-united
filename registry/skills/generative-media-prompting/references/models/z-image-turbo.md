# Z-Image Turbo

Modes: [t2i](../modes/t2i.md)
Runtime: checked against stable-diffusion.cpp master-1117-0d71f96 (docs/models/z_image.md, examples/common/common.cpp; flags not confirmed there are marked).
Stack entry: creative-tech-triage stack entry `image.a.z-image-turbo` holds the files and revisions; `image.a.mflux-z-image-turbo` (mflux on Apple silicon, held) and `image.a.z-image-turbo.comfy` (ComfyUI, candidate, with its own files and revisions) name this card for its prompt rules. The flags, the sampler row and the step note below are stable-diffusion.cpp's: a ComfyUI run keeps the sampler, shift, steps and CFG of its pinned workflow template.
Prompt family: natural language without negative

## Prompt

Write detailed, concrete natural-language sentences in priority order: subject, action, setting, lighting, camera or lens, style, and visible details. Because stable-diffusion.cpp sends the prompt as typed and runs no prompt rewriter (`pe.py` is not executed), expand short requests into visible physical details before running, and omit quality buzzwords. Wrap rendered text in quotation marks with placement, font style, and colour; the maker states bilingual English and Chinese text support. Use English by default (D47); retry in Chinese only when Chinese text rendering requires it, and show the English translation. Keep the prompt short enough that trailing details are not cut off by the runtime's token limit.

## Negative prompt

Ignored: Z-Image Turbo is distilled and runs with classifier-free guidance disabled (unit cfg in Numbers), so `-n` has no effect. Express exclusions positively by describing the wanted state (for example, "an empty street" rather than "no cars").

## Modes and phrasing

- [t2i](../modes/t2i.md): write a concrete visual paragraph and pass `--diffusion-model`, `--llm`, and `--vae` from `image.a.z-image-turbo`, using the step count and cfg value in Numbers.
- ControlNet: the runtime docs load a Z-Image control checkpoint with `--control-net` or through a DGL script (`docs/models/z_image.md` at the pinned tag).

## Styles

- Strong (maker claim): photorealism and bilingual English and Chinese text rendering.
- Weak: not separately listed by the maker (unverified community claims about style biases are omitted).

## Failures and fixes

- Sending `-n`: silently ignored at unit cfg; rewrite exclusions in positive terms.
- Step-count mismatch: the maker's diffusers example and the `z-image-turbo.json` recipe count one higher than the actual DiT forward passes in `docs/models/z_image.md` (see Numbers); use the forward-pass count from `image.a.z-image-turbo` in stable-diffusion.cpp.
- Low seed diversity: the research notes Z-Image Turbo produces nearly identical images across seeds; vary the prompt text rather than only changing `--seed`.
- Truncated prompts: prompts past the runtime's token limit may be cut off; place key subjects and quoted text early.
- Pixel multiple: the maker does not state one for Turbo; stick to the sizes shown in Numbers.

## Numbers

| Setting | Value | Source |
|---|---|---|
| Steps (sd.cpp / stack) | `8` real DiT forward passes (`docs/models/z_image.md` and `image.a.z-image-turbo`); `9` in `z-image-turbo.json` recipe (diffusers `num_inference_steps=9` executes `8` real forwards) | [S1] [S2] [S3] [S4] |
| CFG scale (sd.cpp) | `--cfg-scale 1.0` (`cfg_scale: 1` in `z-image-turbo.json`; diffusers `guidance_scale=0.0`; distilled, no negative prompt) | [S1] [S2] [S3] [S4] |
| Required model flags | `--diffusion-model`, `--llm`, `--vae` (from `docs/models/z_image.md` and `image.a.z-image-turbo`; optional `--offload-to-cpu`) | [S1] |
| Native and supported sizes | `1024x1024` (example size in the maker's Diffusers code; default in `z-image-turbo.json`); `docs/models/z_image.md` example `-H 1024 -W 512` | [S1] [S2] [S3] [S4] |
| Size multiple | not stated by the maker (the Z-Image README and the Turbo model card give no pixel multiple) | [S2] [S3] |
| Sampler / shift | `--sampling-method euler` in `z-image-turbo.json` (`common.cpp` default `euler_a` for non-Flux/SD3/Wan); `--flow-shift` default `auto` (`flow_shift` feature in `z-image-turbo.json`) | [S4] [S5] |

## Sources

- [S1] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/docs/models/z_image.md, MIT, read 2026-11-30
- [S2] https://raw.githubusercontent.com/Tongyi-MAI/Z-Image/26f23eda626ffadda020b04ff79488e1d72004cd/README.md, Apache-2.0 (repository LICENSE), read 2026-11-30
- [S3] https://huggingface.co/Tongyi-MAI/Z-Image-Turbo/raw/f332072aa78be7aecdf3ee76d5c247082da564a6/README.md, Apache-2.0, read 2026-11-30
- [S4] tests/fixtures/sdcpp-recipes/master-1117-0d71f96/z-image-turbo.json (copied from https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/examples/server/recipes/z-image-turbo.json), MIT, read 2026-11-30
- [S5] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/examples/common/common.cpp, MIT, read 2026-11-30
- Left out: the Turbo token limit and the pixel-area range with its example ratios, because the maker pages give no Turbo token limit and give the range only for the base model.
