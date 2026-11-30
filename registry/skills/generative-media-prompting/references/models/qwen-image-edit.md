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
- [edit-multi-ref](../modes/edit-multi-ref.md): repeat `-r` in order (the base image first, then the others) and keep the set small; name each reference by its position and say what to keep from each one (for example, that the background of a given reference stays unchanged).
- [inpaint-outpaint](../modes/inpaint-outpaint.md): local edits need no mask; for outpainting, say that the image extends beyond its boundaries and carry the original caption along (the maker README does not state a template, so use own wording).

## Styles

- Strong (maker claim): single- and multi-reference instruction edits, identity preservation, text editing, and restore, inpaint, or outpaint tasks.
- Weak: degrades significantly without the 2511 timestep flag or without explicit preservation instructions.

## Failures and fixes

- Omitting `--model-args qwen_image_zero_cond_t=true` on the 2511 release: silent quality degradation and drift; blocked by `check-params.mjs`.
- Omitting `--llm_vision`: vision conditioning fails to load properly.
- Wrong reference order: output dimensions follow the first `-r` reference image; put the base image first.
- Adding many reference images lowers edit consistency; keep the set small.
- Ambiguous target wording causes the wrong region to change; disambiguate by position and visible attributes.

## Numbers

| Setting | Value | Source |
|---|---|---|
| Required 2511 flag | `--model-args qwen_image_zero_cond_t=true` (mandatory for 2511; `docs/models/qwen_image_edit.md` states it `"must be enabled; otherwise, image editing quality will degrade significantly"`; set in `qwen-image-edit-2511.json` and listed in `common.cpp`) | [S1] [S3] [S4] |
| Required model flags | `--diffusion-model`, `--vae`, `--llm` (required slots in `qwen-image-edit-2511.json`), `--llm_vision <mmproj gguf>` (2509+/2511), `-r <image>`; optional `--img-cfg-scale` (`--ref-image-args` removed) | [S1] [S3] [S5] |
| Steps | `40` (maker diffusers `num_inference_steps=40`); `qwen-image-edit-2511.json` defaults to `20` | [S2] [S3] |
| CFG scale | `true_cfg_scale=4.0`, `guidance_scale=1.0` (maker diffusers); `--cfg-scale 2.5` in `docs/models/qwen_image_edit.md`; `cfg_scale: 4` in `qwen-image-edit-2511.json` | [S1] [S2] [S3] |
| Sampler / flow shift | `--sampling-method euler` and `--flow-shift 3` (`docs/models/qwen_image_edit.md`; `euler` and `flow_shift: 3.0` in `qwen-image-edit-2511.json`) | [S1] [S3] |

## Sources

- [S1] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/docs/models/qwen_image_edit.md, MIT, read 2026-11-30
- [S2] https://huggingface.co/Qwen/Qwen-Image-Edit-2511/raw/6f3ccc0b56e431dc6a0c2b2039706d7d26f22cb9/README.md, Apache-2.0, read 2026-11-30
- [S3] tests/fixtures/sdcpp-recipes/master-1117-0d71f96/qwen-image-edit-2511.json (copied from https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/examples/server/recipes/qwen-image-edit-2511.json), MIT, read 2026-11-30
- [S4] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/examples/common/common.cpp, MIT, read 2026-11-30
- [S5] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/docs/guides/edit.md, MIT, read 2026-11-30
- Left out: the recommended reference-image count, which neither the maker model card nor the maker README states for editing.
- Left out: the edit output bucket table; the maker README gives buckets only for text-to-image, so the output-size rule is kept as prose only.
- Left out: the typical step range; only the maker's default step count is stated.
- Left out: the size-multiple rule (not stated by the maker).
- Left out: the outpainting and multi-reference wording previously attributed to the maker; the maker README does not contain it, so the wording is now our own.
