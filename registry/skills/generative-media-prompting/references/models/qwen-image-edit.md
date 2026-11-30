# Qwen-Image-Edit

Modes: [edit-single](../modes/edit-single.md), [edit-multi-ref](../modes/edit-multi-ref.md), [inpaint-outpaint](../modes/inpaint-outpaint.md)
Runtime: checked against stable-diffusion.cpp master-1117-0d71f96 (docs/models/qwen_image_edit.md, docs/guides/edit.md, examples/common/common.cpp; flags not confirmed there are marked).
Stack entry: no stack entry yet; the files are named when the stack adds one.
Prompt family: instruction edit

## Prompt

Write clear edit instructions for the 2511 release following the maker's `polish_edit_prompt` rules (Apache-2.0): state the task type, exact target, position, quantity, and visible attributes. For replacements, use `"Replace Y with X"` with concrete traits of X, and explicitly preserve identity and unchanged areas in person or scene edits. Put any style instruction last. Because stable-diffusion.cpp does not run `polish_edit_prompt` (which calls Qwen-VL-Max), expand short edits yourself; the maker notes unexpanded edits may become unstable. Put rendered text edits in English double quotes and keep the original language. Use English by default (D47); retry in Chinese only when needed, showing the English translation.

## Negative prompt

Active: Qwen-Image-Edit runs with classifier-free guidance above unit scale (see Numbers). The maker's diffusers pipeline passes `" "` by default; supply specific unwanted defects in `-n` when needed.

## Modes and phrasing

- [edit-single](../modes/edit-single.md): pass `-r in.png`, `--llm_vision`, and the required 2511 `--model-args` flag from Numbers; specify target, change, and what stays fixed.
- [edit-multi-ref](../modes/edit-multi-ref.md): repeat `-r` in order (image 1, image 2, ...) within the recommended count in Numbers; follow the maker's pattern `"Replace the girl of picture 1 with the boy of picture 2, keeping picture 2's background unchanged"` (Qwen-Image, Apache-2.0).
- [inpaint-outpaint](../modes/inpaint-outpaint.md): local edits need no mask; for outpainting, use the maker's template `"Extend the image beyond its boundaries using outpainting. The original caption is: ..."` (Qwen-Image, Apache-2.0).

## Styles

- Strong (maker claim): single- and multi-reference instruction edits, identity preservation, text editing, and restore, inpaint, or outpaint tasks.
- Weak: degrades significantly without the 2511 timestep flag or without explicit preservation instructions.

## Failures and fixes

- Omitting `--model-args qwen_image_zero_cond_t=true` on the 2511 release: silent quality degradation and drift; blocked by `check-params.mjs`.
- Omitting `--llm_vision`: vision conditioning fails to load properly.
- Wrong reference order: output dimensions follow the first `-r` reference image; put the base image first.
- Exceeding the recommended reference count in Numbers reduces edit consistency.
- Ambiguous target wording causes the wrong region to change; disambiguate by position and visible attributes.

## Numbers

| Setting | Value | Source |
|---|---|---|
| Required 2511 flag | `--model-args qwen_image_zero_cond_t=true` (mandatory for 2511; `docs/models/qwen_image_edit.md` states it `"must be enabled; otherwise, image editing quality will degrade significantly"`; set in `qwen-image-edit-2511.json` and listed in `common.cpp`) | [S1] [S2] [S4] [S5] |
| Required model flags | `--diffusion-model`, `--vae`, `--llm` (required slots in `qwen-image-edit-2511.json`), `--llm_vision <mmproj gguf>` (2509+/2511), `-r <image>`; optional `--img-cfg-scale` (`--ref-image-args` removed) | [S1] [S4] [S6] |
| Steps | `40` (maker diffusers default `num_inference_steps=40`; typical range `25` to `50`); `qwen-image-edit-2511.json` defaults to `20` | [S2] [S4] |
| CFG scale | `true_cfg_scale=4.0`, `guidance_scale=1.0` (maker diffusers); `--cfg-scale 2.5` in `docs/models/qwen_image_edit.md`; `cfg_scale: 4` in `qwen-image-edit-2511.json` | [S1] [S2] [S4] |
| Reference image count | `1` to `3` recommended (Qwen-Image-Edit 2509+ / 2511) | [S3] |
| Native buckets and output size | `1328x1328`, `1664x928`, `928x1664`, `1472x1104`, `1104x1472`, `1584x1056`, `1056x1584`; edit output follows the first `-r` reference | [S3] |
| Size multiple | `16` (maker README; `qwen-image-edit-2511.json` has no `size_multiple` field) | [S3] [S4] |
| Sampler / flow shift | `--sampling-method euler` and `--flow-shift 3` (`docs/models/qwen_image_edit.md`; `euler` and `flow_shift: 3.0` in `qwen-image-edit-2511.json`) | [S1] [S4] |

## Sources

- [S1] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/docs/models/qwen_image_edit.md, MIT, read 2026-11-30
- [S2] https://huggingface.co/Qwen/Qwen-Image-Edit-2511, Apache-2.0, read 2026-11-30 (via web search)
- [S3] https://github.com/QwenLM/Qwen-Image, Apache-2.0, read 2026-11-29 (research thread, not re-read)
- [S4] tests/fixtures/sdcpp-recipes/master-1117-0d71f96/qwen-image-edit-2511.json (copied from https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/examples/server/recipes/qwen-image-edit-2511.json), MIT, read 2026-11-30
- [S5] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/examples/common/common.cpp, MIT, read 2026-11-30
- [S6] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/docs/guides/edit.md, MIT, read 2026-11-30
