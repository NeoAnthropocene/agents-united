# Cross-model prompting principles

Eight rules shared across models. Point to `models/<id>.md` for per-model steps, cfg, sampler and shift numbers.

## 1. Know the encoder before writing

- **CLIP tag encoders** (`sdxl`): write comma-separated tags and weights. The SDXL token chunk limit is not sourced yet; check `models/sdxl.md`.
- **LLM, T5 or VL encoders** (`z-image-turbo`, `flux2-klein-4b`, `qwen-image`, `qwen-image-edit`, `wan22-a14b`, `wan21-1-3b`, `ltx25`): write full natural-language sentences.
- Keep within each model's sourced length range:
  - `z-image-turbo`: truncates at 512 tokens by default `[S1]`.
  - `flux2-klein-4b` (FLUX.2 docs): 30 to 80 words `[S2]`.
  - `qwen-image`: under 200 words `[S3]`.
  - `wan21-1-3b`: 80 to 100 words `[S4]`.
  - `wan22-a14b`: 60 to 200 words for text-to-video; at most 100 words for image-to-video `[S5]`.
  - `ltx25` (LTX-2 docs and enhancer): 4 to 8 sentences, or 150 to 220 words with the enhancer `[S6][S7]`.

## 2. Put the most important things first

- Order: subject, action, setting, light, camera or lens, style, then secondary details.
- FLUX.2 docs front-load Subject + Action + Style + Context `[S2]`.
- Wan 2.2 puts the style first, then at most 4 keywords for light, shot or composition, then the prose `[S5]`.

## 3. Use negative prompts only when cfg is above 1

- Models run at `--cfg-scale 1` (`z-image-turbo`, `flux2-klein-4b`) ignore negative prompts `[S1][S2][S8][S10]`. State the wanted condition in positive words ("an empty street", not "no cars").
- Base models with cfg above 1 (`qwen-image`, `sdxl`, `wan22-a14b`, `wan21-1-3b`) use a negative prompt; take the maker's default from `models/<id>.md`. Wan's default negative prompt is in Chinese and applies to English prompts too `[S4][S5]`.

## 4. Describe visible things only

- Do not add abstract quality tags such as "masterpiece" or "beautiful" to natural-language models; Wan 2.2's maker prompt warns against literary mood phrases `[S5]`.
- Turn emotions into observable physical cues (posture, brow, gaze) as LTX docs advise `[S7]`.

## 5. Put text in images in quotes, and overlay brand text

- Put exact rendered words in English double quotes, followed by placement, font style and colour (`qwen-image` and `qwen-image-edit` keep the original language of the quoted text) `[S3]`.
- `sdxl` states on its card that it cannot render legible text `[S9]`.
- **Brand and client rule:** never rely on raster text for real brand copy, logos or claims; add real text as an SVG or HTML overlay (`image-creation`, `image-generation`).

## 6. Edits name target, change and what stays

- Name one unambiguous target, state what changes into what, and list what must remain unchanged `[S2][S3]`.
- Refer to reference images by `-r` order ("image 1", "image 2"), placing the base image first and assigning one clear role per image `[S2][S3][S11]`.

## 7. Video states the camera and one main move

- Name the camera move in every prompt, or write `"the camera remains static"` `[S6][S7]`.
- Use one main move per clip with speed and end framing `[S7]`. Keep dolly, zoom and pan distinct (`references/vocabulary.md`).
- **Image-to-video:** describe only what moves and how the camera moves; never re-describe the starting picture `[S5][S6]`.
- **First-last-frame:** describe the change between the two frames `[S4]`.

## 8. Iterate one change at a time with a fixed seed

- Keep `--seed` fixed while changing one prompt element at a time. On `z-image-turbo`, different seeds produce nearly the same image, so change the prompt wording instead `[S1]`.

## Sources

- [S1] https://github.com/Tongyi-MAI/Z-Image, Apache-2.0, read 2026-11-29 (research thread, not re-read)
- [S2] https://docs.bfl.ai, proprietary docs (paraphrased), read 2026-11-29 (research thread, not re-read)
- [S3] https://github.com/QwenLM/Qwen-Image, Apache-2.0, read 2026-11-29 (research thread, not re-read)
- [S4] https://github.com/Wan-Video/Wan2.1, Apache-2.0, read 2026-11-29 (research thread, not re-read)
- [S5] https://github.com/Wan-Video/Wan2.2, Apache-2.0, read 2026-11-29 (research thread, not re-read)
- [S6] https://github.com/Lightricks/LTX-2, Apache-2.0, read 2026-11-29 (research thread, not re-read)
- [S7] https://docs.ltx.io, proprietary docs (paraphrased), read 2026-11-29 (research thread, not re-read)
- [S8] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/docs/models/z_image.md, MIT, read 2026-11-30
- [S9] https://huggingface.co/stabilityai/stable-diffusion-xl-base-1.0, CreativeML Open RAIL++-M, read 2026-11-29 (research thread, not re-read)
- [S10] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/docs/models/flux2.md, MIT, read 2026-11-30
- [S11] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/docs/guides/edit.md, MIT, read 2026-11-30
