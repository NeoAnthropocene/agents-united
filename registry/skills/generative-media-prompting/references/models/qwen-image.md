# Qwen-Image

Modes: [t2i](../modes/t2i.md), [i2i](../modes/i2i.md)
Runtime: checked against stable-diffusion.cpp master-1117-0d71f96 (docs/models/qwen_image.md, examples/common/common.cpp; flags not confirmed there are marked).
Stack entry: no stack entry yet; the files are named when the stack adds one.
Prompt family: natural language with negative

## Prompt

Write natural-language sentences under the word limit in Numbers. Because stable-diffusion.cpp sends the prompt as typed and does not run the maker's `prompt_utils.rewrite`, expand short requests yourself following its Apache-2.0 rules: state subject, style, spatial relations, and shot framing; keep the prompt's language; wrap rendered text in quotation marks with its position and style; and optionally append the maker's English magic suffix `", Ultra HD, 4K, cinematic composition."` (Qwen-Image, Apache-2.0). Use English by default (D47); retry in Chinese only where bilingual or Chinese text rendering benefits, and show the English translation.

## Negative prompt

Active: Qwen-Image runs with classifier-free guidance above unit scale (see Numbers). The maker's diffusers example passes a single space `" "` as the neutral default when enabling `true_cfg_scale`; supply specific unwanted defects in `-n` when needed.

## Modes and phrasing

- [t2i](../modes/t2i.md): expanded description with quoted text where required; pass `--diffusion-model`, `--vae`, `--llm`, and the bucket dimensions, step count, cfg value, flow shift, and sampler from Numbers.
- [i2i](../modes/i2i.md): pass `-i in.png` and `--strength`; describe the whole target image.
- Inline image references in the prompt are not available at the pinned tag master-1117-0d71f96; use [qwen-image-edit.md](qwen-image-edit.md) for image editing.

## Styles

- Strong (maker claim): English and Chinese typography and text rendering, photorealism (noted especially for Qwen-Image-2512), and structured visual layouts.
- Weak: not separately enumerated in the maker README read here.

## Failures and fixes

- Sending terse unexpanded prompts: stable-diffusion.cpp runs no rewriter; expand with subject, style, spatial relations, and framing before running.
- Unquoted text to render: always put exact words in quotation marks with placement and style.
- Requesting an aspect ratio without a native bucket (such as 4:5): pick the nearest bucket in Numbers (such as 3:4) and crop afterward.
- Lowering cfg to unit scale disables `-n`; keep cfg in the guided range in Numbers when using negative prompts.

## Numbers

| Setting | Value | Source |
|---|---|---|
| Steps | `50` (maker diffusers `num_inference_steps=50` in the Qwen-Image text-to-image example); `docs/models/qwen_image.md` states no steps; `qwen-image.json` and `common.cpp` default to `20` | [S1] [S2] [S3] [S4] [S7] |
| CFG scale | `true_cfg_scale=4.0` (maker diffusers); `--cfg-scale 2.5` in `docs/models/qwen_image.md`; `cfg_scale: 4` in `qwen-image.json` | [S1] [S2] [S3] [S7] |
| Sampler | `--sampling-method euler` (`docs/models/qwen_image.md`, `qwen-image.json`) | [S1] [S3] |
| Flow shift | `--flow-shift 3` (`docs/models/qwen_image.md`; `flow_shift: 3.0` in `qwen-image.json`) | [S1] [S3] |
| Required model flags | `--diffusion-model`, `--vae`, `--llm` (required slots `diffusion_model`, `llm`, `vae`/`tae` in `qwen-image.json`; CLI flag names confirmed in `docs/models/z_image.md`) | [S3] [S5] |
| Native buckets | `1328x1328` (1:1), `1664x928` (16:9), `928x1664` (9:16), `1472x1140` (4:3) and `1140x1472` (3:4) on the model card [S7], but `1472x1104` and `1104x1472` in the maker README's Qwen-Image section [S2] (the maker's two pages disagree; either is a valid choice), `1584x1056` (3:2), `1056x1584` (2:3); `1024x1024` in `docs/models/qwen_image.md` and `qwen-image.json` | [S1] [S2] [S3] [S7] |
| Prompt word guidance | under `200` words (`prompt_utils.rewrite`, English rewriter: "less than 200 words") | [S8] |

## Sources

- [S1] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/docs/models/qwen_image.md, MIT, read 2026-11-30
- [S2] https://raw.githubusercontent.com/QwenLM/Qwen-Image/6b5e1f5cec987d404be5ac6657db3b9aacb56a89/README.md, Apache-2.0, read 2026-11-30
- [S3] tests/fixtures/sdcpp-recipes/master-1117-0d71f96/qwen-image.json (copied from https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/examples/server/recipes/qwen-image.json), MIT, read 2026-11-30
- [S4] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/examples/common/common.cpp, MIT, read 2026-11-30
- [S5] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/docs/models/z_image.md, MIT, read 2026-11-30
- [S7] https://huggingface.co/Qwen/Qwen-Image/raw/75e0b4be04f60ec59a75f475837eced720f823b6/README.md, Apache-2.0, read 2026-11-30
- [S8] https://raw.githubusercontent.com/QwenLM/Qwen-Image/6b5e1f5cec987d404be5ac6657db3b9aacb56a89/src/examples/tools/prompt_utils.py, Apache-2.0 (repository licence; the file has no header), read 2026-11-30
- Left out: the size-multiple rule (neither the maker README nor the model card states one).
