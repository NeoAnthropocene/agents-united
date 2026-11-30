# Prompt expansion rules

`stable-diffusion.cpp` sends `-p` to the model as typed and runs none of the makers' LLM prompt rewriters. This file tells the agent how to expand a user brief per model family for the eight first-cut models.

## Procedure and showing rule

1. Always expand the prompt for natural-language models (`z-image-turbo`, `flux2-klein-4b`, `qwen-image`, `qwen-image-edit`, `wan22-a14b`, `wan21-1-3b`, `ltx25`).
2. Show the expanded prompt to the user before **every video run** and before **image batches of more than four**. Single images (and image batches of four or fewer) go ahead without pausing for prompt confirmation.
3. `"Use my prompt as written"` is always possible if the user asks to skip expansion.
4. Save both the original prompt and the expanded prompt in the project record.

## Language rule

- Write English prompts by default.
- A Chinese prompt is only a retry on a model whose maker recommends it (for example Wan 2.1 first-last-frame or Chinese typography in Qwen-Image). Always show the English translation beside it; the retry counts as a normal run under the same go-ahead and regeneration limit.

## Per-family expansion rules

### CLIP tags (`sdxl`)

- Do not expand into long prose sentences. Keep concise comma-separated tags, visual attributes and `(term:weight)` emphasis. See `models/sdxl.md` for limits (token chunk limit not sourced yet).

### Natural language, cfg 1 (`z-image-turbo`, `flux2-klein-4b`)

- **`z-image-turbo`** (`Tongyi-MAI/Z-Image` README, Apache-2.0 `[S1]`): expand into a detailed, concrete scene description that resolves world knowledge into visible objects, materials, light and framing, up to 512 tokens. The maker's `pe.py` rewriter script was not readable (404), so rely on the README rules.
- **`flux2-klein-4b`** (paraphrased from `docs.bfl.ai` `[S2]`): expand to 30 to 80 words in positive phrasing only (Subject + Action + Style + Context), stating spatial positions, lighting, colours and background with no abstract quality words.

### Natural language with cfg (`qwen-image`)

- **`qwen-image`** (`QwenLM/Qwen-Image` `prompt_utils.rewrite`, Apache-2.0 `[S3]`): expand under 200 words covering subject, style, spatial relations and shot framing. Put any rendered text in English double quotes with placement and style, keeping the text's original language. The maker's rewriter appends `", Ultra HD, 4K, cinematic composition."` (omit when brand/client text will be overlaid rather than generated).

### Instruction edit (`qwen-image-edit`, `flux2-klein-4b` edit)

- **`qwen-image-edit`** (`QwenLM/Qwen-Image` `polish_edit_prompt`, Apache-2.0 `[S3]`): state task type, target, position, quantity and attributes; preserve identity in person edits; place style description last.
  - Multi-reference pattern (Apache-2.0 `[S3]`): `"Replace the girl of picture 1 with the boy of picture 2, keeping picture 2's background unchanged"`.
  - Outpaint pattern (Apache-2.0 `[S3]`): `"Extend the image beyond its boundaries using outpainting. The original caption is: ..."`.
- **`flux2-klein-4b` edit** (paraphrased from `docs.bfl.ai` `[S2]`): name one target, the exact change, and what must remain unchanged.

### Wan video (`wan22-a14b`, `wan21-1-3b`)

- **`wan22-a14b`** (`Wan-Video/Wan2.2` `T2V_A14B_EN_SYS_PROMPT` and `I2V_A14B_EN_SYS_PROMPT`, Apache-2.0 `[S5]`):
  - **Text-to-video (60 to 200 words):** put style first, then at most 4 keywords from the maker's lists (time, light source, intensity, tone, light angle, shot size, camera angle, composition), then concrete prose with idle motion and camera action; avoid literary mood phrases.
  - **Image-to-video (at most 100 words):** describe **only motion and camera**, never re-describe the picture.
- **`wan21-1-3b`** (`Wan-Video/Wan2.1` `LM_EN_SYS_PROMPT` and `VL_EN_SYS_PROMPT`, Apache-2.0 `[S4]`): 80 to 100 words, simple direct verbs, documentary photo style by default, stating motion and camera.
- **First-last-frame** (Wan rewriter, Apache-2.0 `[S4]`): describe the change between the two frames, e.g. `"walks in, appears, turns into, camera moves left"`.

### LTX video with audio (`ltx25`)

- **`ltx25`** (`Lightricks/LTX-2` Gemma enhancer prompts, Apache-2.0 `[S6]`, and paraphrased `docs.ltx.io` `[S7]`):
  - **Text-to-video:** one chronological paragraph of 150 to 220 words (4 to 8 sentences), with no section labels. Start with the action in objective visual observation, pick exactly one shot size, always state the camera, link beats chronologically (`"Initially... A moment later..."`), and write ambient sound, music and quoted dialogue (with language/accent) in the same paragraph.
  - **Image-to-video:** the first sentence matches the starting image, followed only by motion, camera and sound.
  - **First-last-frame:** describe the continuous transition connecting the start and end frames.
  - **Multi-shot:** keep 2 to 4 shots in one chronological paragraph, name each cut (`"A hard cut transitions to..."`), and re-establish the shot size and lighting after each cut `[S7]`.

## Sources

- [S1] https://github.com/Tongyi-MAI/Z-Image, Apache-2.0, read 2026-11-29 (research thread, not re-read)
- [S2] https://docs.bfl.ai, proprietary docs (paraphrased), read 2026-11-29 (research thread, not re-read)
- [S3] https://github.com/QwenLM/Qwen-Image, Apache-2.0, read 2026-11-29 (research thread, not re-read)
- [S4] https://github.com/Wan-Video/Wan2.1, Apache-2.0, read 2026-11-29 (research thread, not re-read)
- [S5] https://github.com/Wan-Video/Wan2.2, Apache-2.0, read 2026-11-29 (research thread, not re-read)
- [S6] https://github.com/Lightricks/LTX-2, Apache-2.0, read 2026-11-29 (research thread, not re-read)
- [S7] https://docs.ltx.io, proprietary docs (paraphrased), read 2026-11-29 (research thread, not re-read)
