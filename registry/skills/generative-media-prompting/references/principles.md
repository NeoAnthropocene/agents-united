# Cross-model prompting principles

Eight rules shared across models. Point to the Numbers table of each model's card (`models/<id>.md`) for per-model steps, cfg, sampler, shift, size, frame and prompt-length numbers.

## 1. Know the encoder before writing

- **CLIP tag encoders** (`sdxl`): write comma-separated tags and weights. See the Numbers table of `models/sdxl.md` for encoder details.
- **LLM, T5 or VL encoders** (`z-image-turbo`, `flux2-klein-4b`, `qwen-image`, `qwen-image-edit`, `wan22-a14b`, `wan21-1-3b`, `ltx25`): write full natural-language sentences.
- Keep within each model's sourced prompt-length range: see the Numbers table of the model's card (`models/<id>.md`).

## 2. Put the most important things first

- Order: subject, action, setting, light, camera or lens, style, then secondary details.
- On `flux2-klein-4b`, front-load subject, action, style and context (see `models/flux2-klein-4b.md`).
- On `wan22-a14b`, put style first, then aesthetic keywords for light, shot or composition, then concrete prose (see `models/wan22-a14b.md` and its Numbers table for the keyword cap).

## 3. Use negative prompts only when cfg is above 1

- Models run at `--cfg-scale 1` (`z-image-turbo`, `flux2-klein-4b`; see `models/z-image-turbo.md` and `models/flux2-klein-4b.md`) ignore negative prompts `[S1][S2]`. State the wanted condition in positive words ("an empty street", not "no cars").
- Base models with cfg above 1 (`qwen-image`, `sdxl`, `wan22-a14b`, `wan21-1-3b`) use a negative prompt; take the default from `models/<id>.md` (for Wan's Chinese default negative prompt, see `models/wan22-a14b.md` and `models/wan21-1-3b.md`).

## 4. Describe visible things only

- Do not add abstract quality tags such as "masterpiece" or "beautiful" to natural-language models, and avoid literary mood phrases (see `models/wan22-a14b.md`).
- Turn emotions into observable physical cues (posture, brow, gaze; see `models/ltx25.md`).

## 5. Put text in images in quotes, and overlay brand text

- Put exact rendered words in English double quotes, followed by placement, font style and colour (for keeping the original language of quoted text, see `models/qwen-image.md` and `models/qwen-image-edit.md`).
- `sdxl` cannot render legible text (see `models/sdxl.md`).
- **Brand and client rule:** never rely on raster text for real brand copy, logos or claims; add real text as an SVG or HTML overlay (`image-creation`, `image-generation`).

## 6. Edits name target, change and what stays

- Name one unambiguous target, state what changes into what, and list what must remain unchanged (see `models/flux2-klein-4b.md` and `models/qwen-image-edit.md`).
- Refer to reference images by `-r` order ("image 1", "image 2") `[S3]`, placing the base image first and assigning one clear role per image (see `models/flux2-klein-4b.md` and `models/qwen-image-edit.md`).

## 7. Video states the camera and one main move

- Name the camera move in every prompt, or write `"the camera remains static"` (see `models/wan22-a14b.md`, `models/wan21-1-3b.md` and `models/ltx25.md`).
- Use one main move per clip with speed and end framing (see `models/ltx25.md`). Keep dolly, zoom and pan distinct (`references/vocabulary.md`).
- **Image-to-video:** describe only what moves and how the camera moves rather than re-describing the starting picture (see `models/wan22-a14b.md` and `models/ltx25.md`).
- **First-last-frame:** describe the change between the two frames (see `models/wan22-a14b.md`).

## 8. Iterate one change at a time with a fixed seed

- Keep `--seed` fixed while changing one prompt element at a time. On `z-image-turbo`, different seeds produce nearly the same image, so change the prompt wording instead (see `models/z-image-turbo.md`).

## Sources

- [S1] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/docs/models/z_image.md, MIT, read 2026-11-30
- [S2] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/docs/models/flux2.md, MIT, read 2026-11-30
- [S3] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/docs/guides/edit.md, MIT, read 2026-11-30
