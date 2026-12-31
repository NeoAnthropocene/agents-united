# Qwen-Image 2.1

Modes: [t2i](../modes/t2i.md), [edit-single](../modes/edit-single.md), [edit-multi-ref](../modes/edit-multi-ref.md), [transparent-rgba](../modes/transparent-rgba.md)
Runtime: checked against stable-diffusion.cpp master-1117-0d71f96 (docs/models/qwen_image_2.1.md; recipes qwen-image-21.json, qwen-image-21-turbo.json).
Stack entry: creative-tech-triage stack entry `image.a.qwen-image-21` holds the stable-diffusion.cpp files and revisions; `image.a.qwen-image-21.comfy` (ComfyUI, candidate, non-commercial alternative for text to image and image editing, with its own files and revisions) names this card for its prompt rules. The CLI flags and recipe rows below are stable-diffusion.cpp's: a ComfyUI run keeps the sampler, scheduler, steps and CFG of its pinned workflow templates.
Prompt family: natural language with optional negative at guided CFG

## Prompt

Expand short requests into natural-language descriptions before passing them to `-p`. Describe the subject, setting, composition and lighting. For a layout, specify each block's position and put exact words to render in quotation marks with their lettering style. For edits, name the target, the requested change and any details to preserve. [S1] [S4] [S5]

The runtime guide points to maker-provided prompt rewriters. For the documented CLI workflow, expand the prompt yourself. Use English by default under the Skill's language rule. [S1]

## Negative prompt

- Base: omit `-n` at the recipe's unit CFG default. If you need a negative prompt, use the guided CFG from the pinned CLI examples and describe specific unwanted details. [S1] [S2]
- Turbo: omit `-n` with the documented unit CFG and describe the wanted result in the positive prompt. [S1] [S3] [S5]

## Modes and phrasing

- [t2i](../modes/t2i.md) uses `--diffusion-model`, `--llm` and the matching `--vae`. The server recipes require the diffusion model, the text encoder and either the matching full VAE or its matching tiny autoencoder. Set width, height and sampling controls for the selected checkpoint from Numbers. [S1] [S2] [S3]
- [edit-single](../modes/edit-single.md) uses `-r reference.png` and the edit instruction in `-p`. Editing needs vision weights. With a GGUF text encoder, pass its matching vision projector with `--llm_vision`. The edit guide says the runtime derives vision inputs from the VAE reference pixels. [S1] [S6]
- [edit-multi-ref](../modes/edit-multi-ref.md) repeats `-r` in the order the prompt uses the images. Identify each reference by its position and describe what to take from it. The maker's base-model reference limit in Numbers is a maker claim. The pinned runtime documents repeated references without specifying a limit. [S1] [S4] [S6]
- [transparent-rgba](../modes/transparent-rgba.md) works through prompt wording for generation and editing. Open by requesting RGBA with transparency, describe the asset or edit, and end by explicitly asking for an alpha channel and a transparent background. The prompt controls transparency even when a reference is opaque. Save to PNG or WebP to retain alpha. [S1] [S4] [S5]
- ComfyUI note (`image.a.qwen-image-21.comfy`): both pinned templates keep their optional PE prompt rewriters off by default (`refine_prompt` false, thinking off). For image editing, wire the target photo to `image_1` and extra references to `image_2` onward, refer to them in the prompt as `<image1>`, `<image2>`, and so on, keep `resolution` at zero to preserve `image_1`'s aspect (aligned to the size multiple up to the cap in Numbers) with `custom_size` off by default (turning `custom_size` on sets the fixed square canvas in Numbers), and raise guidance above unit CFG only when using a negative prompt. [S9] [S10]

## Turbo

Use the standalone Turbo diffusion weights and the Turbo rows in Numbers. The maker says its Diffusers checkpoint loads the saved schedule automatically. In the pinned CLI, select the named sigma preset explicitly and set guidance and the sampler separately. The sigma list determines the actual step count. The Turbo recipe supports generation and reference editing, and the maker shows a transparent asset. [S1] [S3] [S5]

## Styles

- The maker highlights typography, portrait lighting and texture detail for base. The Turbo maker page shows portrait photography, posters, and interface and information layouts. [S4] [S5]
- The maker pages give no list of weak styles. [S4] [S5]
- Licence note: the Qwen Research License allows non-commercial use only, and it defines non-commercial as research or evaluation only; any commercial use needs a separate licence from the maker. [S8] By this repository's policy (maintainer, 2026-12-04), offer it as an alternative, never as the default pick, and let the user decide.

## Failures and fixes

- Use the runtime's guided CFG in Numbers when a base run needs `-n`. At the Turbo recipe default, phrase the wanted state positively. [S1] [S2] [S3]
- A Turbo step flag alone leaves the fixed schedule unspecified in the CLI. Use the sigma preset in Numbers. [S1]
- For a GGUF edit, check the matching vision projector and pass the input through `-r`. [S1]
- "Remove the person" left her in the picture in two of two edits. Take FLUX 3 for that. [P]
- A cut-out came back on a purple ground. Use the pinned background remover. [P]
- If alpha is missing, check the prompt's transparency wording and save to PNG or WebP to retain alpha. [S1]
- `scripts/check-params.mjs` blocks off-multiple dimensions and warns on aligned sizes outside the maker's buckets, with an exception for the pinned recipe default. Use checker ID `qwen-image-21` for base and `qwen-image-21-turbo` for Turbo. Both block a missing diffusion model, a missing `--llm` text encoder, a missing VAE (`--tae` also counts) and a missing reference in the edit modes; Turbo also blocks a missing `--sigmas`. Both warn on nonblank negative prompts at explicit unit CFG. [S1] [S2] [S3] [S4] [S5]

## Numbers

| Setting | Value | Source |
|---|---|---|
| Steps, base | `20` as the recipe default in `qwen-image-21.json` and the pinned CLI default. The maker's base Diffusers examples use `40`. | [S2] [S4] [S7] |
| Pilot, ComfyUI edit and 2K | ComfyUI `0.49.0`, 16 GB card, int8, `2026-12-18`, one seed each: an object turned to another side `13` s, glaze and label kept; a sketch into a photograph `18` s. `2048x2048` from text: `25` steps `44` s, `40` steps `61` s, no gain to see. At most `15.5` GB. | [S9] [S10] [P] |
| Steps, Turbo | `8` as the recipe default in `qwen-image-21-turbo.json`, the pinned CLI example and the maker's saved Diffusers schedule. | [S1] [S3] [S5] |
| CFG scale, base | `1` as the recipe default in `qwen-image-21.json`. The pinned CLI examples use `6.0` for both generation and editing. | [S1] [S2] |
| CFG scale, Turbo | `1` as the recipe default in `qwen-image-21-turbo.json` and the maker's generation default. The pinned CLI example uses `1.0`. | [S1] [S3] [S5] |
| Turbo sigma preset | The pinned CLI accepts `--sigmas qwen-image-2.1-turbo`. The preset matches the `qwen-image-21-turbo.json` recipe default for `custom_sigmas`: `1.0,0.978453,0.95418,0.926626,0.89508,0.845148,0.704534,0.414568,0.0`. | [S1] [S3] |
| Sampler, base and Turbo | `euler` as the recipe default in `qwen-image-21.json` and `qwen-image-21-turbo.json`, and the sampler in the pinned CLI examples. | [S1] [S2] [S3] |
| Flow schedule, base | The pinned runtime chooses the resolution-dependent schedule automatically. The base recipe exposes `flow_shift` without setting a numeric default. | [S1] [S2] |
| Size multiple, base and Turbo | `32` on both axes, the `size_multiple` recipe constraint in `qwen-image-21.json` and `qwen-image-21-turbo.json` and the multiple in the pinned CLI model guide. The documented base DGL edit also aligns reference inputs to that multiple. | [S1] [S2] [S3] |
| Default size, base and Turbo | `1024x1024` as the recipe default in `qwen-image-21.json` and `qwen-image-21-turbo.json`, outside the maker's listed sizes. | [S2] [S3] [S4] [S5] |
| Maker-listed buckets, base and Turbo | `2048x2048` (1:1), `2400x1792` (4:3), `1792x2400` (3:4), `2528x1696` (3:2), `1696x2528` (2:3), `2752x1536` (16:9), `1536x2752` (9:16). | [S4] [S5] |
| Reference count, base | The maker lists up to `10` references. The pinned CLI documents repeating `-r` without a stated maximum. | [S1] [S4] |
| ComfyUI edit size | `resolution` `0` keeps `image_1`'s aspect in multiples of `32` up to `2048`; `custom_size` (off by default) sets a fixed `1024 x 1024`. | [S9] |

## Sources

- [S1] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/docs/models/qwen_image_2.1.md, MIT, read 2026-11-30
- [S2] tests/fixtures/sdcpp-recipes/master-1117-0d71f96/qwen-image-21.json (copied from https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/examples/server/recipes/qwen-image-21.json), MIT, read 2026-11-30
- [S3] tests/fixtures/sdcpp-recipes/master-1117-0d71f96/qwen-image-21-turbo.json (copied from https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/examples/server/recipes/qwen-image-21-turbo.json), MIT, read 2026-11-30
- [S4] https://huggingface.co/Qwen/Qwen-Image-2.1/raw/d26bb61231c349cf6b7896fa83353113880e1ba3/README.md, Qwen Research License, read 2026-11-30
- [S5] https://huggingface.co/Qwen/Qwen-Image-2.1-Turbo/raw/fc13ba1986fcb905854dc8de2f52eee395f49b5b/README.md, Qwen Research License, read 2026-11-30
- [S6] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/docs/guides/edit.md, MIT, read 2026-11-30
- [S7] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/examples/common/common.cpp, MIT, read 2026-11-30
- [S8] https://huggingface.co/Qwen/Qwen-Image-2.1/raw/d26bb61231c349cf6b7896fa83353113880e1ba3/LICENSE, Qwen Research License, read 2026-12-04
- [S9] https://github.com/Comfy-Org/workflow_templates/blob/9c8a4c6118b70478780197f17be9685503c6d5c5/templates/image_qwen_image_2_1_image_edit.json, MIT, read 2026-12-12
- [S10] https://github.com/Comfy-Org/workflow_templates/blob/9c8a4c6118b70478780197f17be9685503c6d5c5/templates/image_qwen_image_2_1_t2i.json, MIT, read 2026-12-12
- Left out: a prompt length cap, a maker base guidance default, a Turbo reference limit and a maker default canvas size because the pinned sources give no values for them.
- [P] our own runs, 2026-12-18: one 16 GB card, ComfyUI 0.49.0, one seed each; not a source on the web and not a general result
