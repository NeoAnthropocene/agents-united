# Prompt expansion rules

`stable-diffusion.cpp` sends `-p` to the model as typed and runs none of the makers' LLM prompt rewriters. This file tells the agent how to expand a user brief per model family for the eight first-cut models.

## Procedure and showing rule

Plan decision D44:

1. Always expand the prompt for natural-language models (`z-image-turbo`, `flux2-klein-4b`, `qwen-image`, `qwen-image-edit`, `wan22-a14b`, `wan21-1-3b`, `ltx25`).
2. Show the expanded prompt to the user before **every video run** and before **image batches of more than four**. Single images (and image batches of four or fewer) go ahead without pausing for prompt confirmation.
3. `"Use my prompt as written"` is always possible if the user asks to skip expansion.
4. Save both the original prompt and the expanded prompt in the project record.

## Language rule

Plan decision D47:

- Write English prompts by default.
- A Chinese prompt is only a retry on a model whose maker recommends it (for example Chinese text rendering on `qwen-image` or `z-image-turbo`; see the model's card). Always show the English translation beside it; the retry counts as a normal run under the same go-ahead and regeneration limit.

## Per-family expansion rules

### CLIP tags (`sdxl`)

- Do not expand into long prose sentences. Keep concise comma-separated tags, visual attributes and `(term:weight)` emphasis. See the Numbers table of `models/sdxl.md` for encoder details.

### Natural language, cfg 1 (`z-image-turbo`, `flux2-klein-4b`)

- **`z-image-turbo`** (see `models/z-image-turbo.md`): expand into detailed, concrete natural-language sentences covering subject, action, setting, lighting, camera or lens, style and visible physical details, omitting quality buzzwords. See the Numbers table of `models/z-image-turbo.md` for settings.
- **`flux2-klein-4b`** (see `models/flux2-klein-4b.md`): expand into front-loaded natural-language prose in positive phrasing only (subject, action, style, context), stating spatial positions, lighting, colours and background with no quality buzzwords. Keep within the word range in the Numbers table of `models/flux2-klein-4b.md`.

### Natural language with cfg (`qwen-image`)

- **`qwen-image`** (see `models/qwen-image.md`): expand within the word limit in the Numbers table of `models/qwen-image.md`, covering subject, style, spatial relations and shot framing. Put any rendered text in English double quotes with placement and style, keeping the text's original language. The maker's English suffix `", Ultra HD, 4K, cinematic composition."` (Qwen-Image, Apache-2.0; see `models/qwen-image.md`) is optional and should be omitted when brand or client text will be overlaid.

### Instruction edit (`qwen-image-edit`, `flux2-klein-4b` edit)

- **`qwen-image-edit`** (see `models/qwen-image-edit.md`): state task type, target, position, quantity and visible attributes; preserve identity and unchanged areas in person or scene edits; place style description last.
  - Multi-reference edits: name each reference by its `-r` position and state what to take or keep from each one (see `models/qwen-image-edit.md`).
  - Outpainting: state that the image extends beyond its boundaries and carry the original scene description along (see `models/qwen-image-edit.md`).
- **`flux2-klein-4b` edit** (see `models/flux2-klein-4b.md`): name one unambiguous target, state what changes into what, and list what must remain unchanged.

### Wan video (`wan22-a14b`, `wan21-1-3b`)

- **`wan22-a14b`** (see `models/wan22-a14b.md`):
  - **Text-to-video:** put style first, then aesthetic keywords from the maker's lists (time, light source, intensity, tone, light angle, shot size, camera angle, composition), then concrete prose with idle motion and camera action; avoid literary mood phrases. See the Numbers table of `models/wan22-a14b.md` for the keyword cap and prompt-length guidance.
  - **Image-to-video:** describe **only motion and camera**, never re-describe the starting picture. See the Numbers table of `models/wan22-a14b.md` for the shorter word cap.
- **`wan21-1-3b`** (see `models/wan21-1-3b.md`): write a natural-language paragraph focused on motion and camera movement, using simple direct verbs and a documentary photo look by default. See the Numbers table of `models/wan21-1-3b.md` for the word range.
- **First-last-frame** (see `models/wan22-a14b.md`): describe the transition connecting the start and end frames—what enters, transforms and how the camera moves.

### LTX video with audio (`ltx25`)

- **`ltx25`** (see `models/ltx25.md`):
  - **Text-to-video:** write one flowing, present-tense, chronological paragraph with no section labels, within the sentence range in the Numbers table of `models/ltx25.md`. Open with the action in objective visual observation, establish one shot type, always state the camera, link beats chronologically, and write ambient sound, music and quoted dialogue (with language, tone or accent) in the same paragraph.
  - **Image-to-video:** make the opening sentence match the starting image, then describe motion, camera and audio chronologically.
  - **First-last-frame:** describe the continuous transition connecting the start and end frames (see `modes/first-last-frame.md`).
  - **Multi-shot:** keep the shot count within the range in the Numbers table of `models/ltx25.md` inside one chronological paragraph, name each cut in plain prose, re-establish shot scale, character and lighting after each cut, and state audio continuity across cuts.
