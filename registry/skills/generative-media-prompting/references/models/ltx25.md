# LTX-2.5

Modes: [t2v](../modes/t2v.md), [i2v](../modes/i2v.md), [video-with-audio](../modes/video-with-audio.md), [multi-shot](../modes/multi-shot.md)
Runtime: checked against stable-diffusion.cpp master-1117-0d71f96 (docs/models/ltx2.md, examples/common/common.cpp; flags not confirmed there are marked).
Stack entry: creative-tech-triage stack entries `video.a.ltx25.int8-comfy` (the ComfyUI route) and `video.a.ltx25.sdcpp` (the experimental stable-diffusion.cpp route) hold the files and revisions. Use the prompt guidance below with its native workflow.
Prompt family: LTX video with audio

## Prompt

Write one flowing, present-tense, chronological paragraph (no bullets, tag lists, JSON, or screenplay sluglines), within the sentence range in Numbers (paraphrased from `docs.ltx.io` and informed by Lightricks' Apache-2.0 Gemma enhancer prompts). Because stable-diffusion.cpp does not run the Gemma enhancer, expand short prompts yourself: open with the action and establish one shot type, describe lighting and surface textures under one coherent lighting logic, convey emotions through physical cues rather than mood labels, state the camera move with speed and end framing, and write the full soundscape in the same paragraph. Use English by default (D47).

## Negative prompt

Whether `-n` has any effect depends on the checkpoint: the distilled runs use a guidance setting that the sources read here do not state, so state wanted visual and audio traits positively for them. Dev checkpoints run with classifier-free guidance (`--cfg-scale` in Numbers). No official default negative prompt was verified from the pipeline (not sourced yet); for distilled runs, state wanted visual and audio traits positively.

## Modes and phrasing

- [t2v](../modes/t2v.md): pass `-M vid_gen`, `--diffusion-model`, `--vae`, `--llm`, `--embeddings-connectors`, `--video-frames`, and `--fps` from Numbers; keep to one chronological paragraph.
- [i2v](../modes/i2v.md): pass `-i first.png`; make the opening sentence match the input image, then describe motion, camera, and audio chronologically.
- [video-with-audio](../modes/video-with-audio.md): add `--audio-vae` (without it the output has no sound track); include ambient sound, music, and quoted dialogue with language, tone, or accent in the same paragraph.
- [multi-shot](../modes/multi-shot.md): keep two to four shots in one chronological paragraph, name each cut in plain prose (such as a hard cut, match cut, or dissolve), re-establish shot scale, character, and lighting after each cut, and state audio continuity across cuts (paraphrased from `docs.ltx.io`).
- Two-stage high-resolution runs add `--hires`, `--hires-upscalers-dir`, `--hires-upscaler <name>`, `--hires-steps`, and `--hires-denoising-strength` with `-W`/`-H` set to the pre-upscale size; final dimensions must satisfy the two-stage multiple in Numbers.

## Styles

- Strong (maker claim, paraphrased): cinematic live-action video with synchronized audio, native multi-shot sequences, and stylised looks (stop-motion, claymation, pixel art, painterly); text inside video is improved in LTX-2.5 but not guaranteed.
- Weak (maker docs, paraphrased): chaotic physics, crowded frames, and mixed conflicting light sources.

## Failures and fixes

- Frame count not matching `8n+1`: blocked by `check-params.mjs`; `--auto-duration` is not implemented at the pinned tag, so always pass `--video-frames` and `--fps` explicitly from Numbers.
- Omitting `--audio-vae`: silently produces a silent video with no sound track.
- Size not matching the required multiple (single-stage vs two-stage final multiple in Numbers): `docs/models/ltx2.md` uses example dimensions whose height does not divide by the recipe's size multiple (see Numbers); use sizes aligned to the recipe multiple for `check-params.mjs` to avoid rejection or rounding mismatch.
- Overriding the fixed sigma schedule on distilled LTX checkpoints degrades output; keep the distilled stage counts in Numbers.
- Image-to-video opening sentence contradicting the input image causes jump-cuts or drift; match the image in sentence one.
- Licence note: `Lightricks/LTX-2` code is Apache-2.0, while LTX-2.x model weights use the LTX Community License (LICENSE-2_x for LTX-2.5; confirm terms before commercial use).

## Numbers

| Setting | Value | Source |
|---|---|---|
| Frame rule | `8n+1` (confirmed by `frame_step: 8`, `frame_offset: 1` in `ltx25-dev.json`; `33` frames in `ltx25-dev.json`, `121` frames in the README's DistilledPipeline example and `121` frames = `5.04` s in `docs/models/ltx2.md` LTX-2.5 examples, plus `97`, `193`, `241`; `--auto-duration` not implemented, pass `--video-frames` explicitly) | [S1] [S2] [S4] |
| FPS | `24` fps (confirmed in `docs/models/ltx2.md`, `ltx25-dev.json`, `common.cpp` default, and the README's default `1024x1536` at `24` fps in its DFR pipeline) | [S1] [S2] [S4] [S5] |
| Size and multiple | multiple `32` single-stage (confirmed by `size_multiple: 32` in `ltx25-dev.json`, default `768x512`); UHD `3840x2176` in the README's DFR example (the README states no resolution multiple). Note: `docs/models/ltx2.md` examples use `1280x720` (and `640x360` pre-upscale), where `720` and `360` are NOT multiples of `32` | [S1] [S2] [S4] |
| Steps (dev vs distilled) | dev: `40` steps, reducible to `20` to `30` with gradient estimation (Lightricks README; the README does not name the checkpoint); `ltx25-dev.json` and `common.cpp` default to `20`; distilled (README DistilledPipeline, LTX-2.5): `8` stage-1 + `4` stage-2 (8 predefined sigmas, 4 for stage 2) | [S2] [S4] [S5] |
| CFG / guidance scale and sampler | dev: `--cfg-scale 3.0` and `--sampling-method euler` for LTX-2.5 in `docs/models/ltx2.md` (matches `cfg_scale: 3`, `sampling_method: "euler"` in `ltx25-dev.json`; LTX-2.3 docs example uses `6.0`) | [S1] [S4] |
| Two-stage hires | `--hires`, `--hires-upscalers-dir`, `--hires-upscaler <name>`, `--hires-steps 6` (LTX-2.5 example with `-W 640 -H 360 --video-frames 121 --cfg-scale 3.0`) or `4` (LTX-2.3), `--hires-denoising-strength` `0.7` by default (`-W`/`-H` = pre-upscale size) | [S1] |
| Required model flags | `-M vid_gen`, `--diffusion-model`, `--vae`, `--llm`, `--embeddings-connectors`, `--video-frames`, `--fps`, plus `--audio-vae` for sound (`-i` for I2V; `--init-img`/`--end-img` documented for LTX-2.3 FLF2V and enabled in `ltx25-dev.json`) | [S1] [S4] [S5] |
| Pilot, ComfyUI templates | ComfyUI `0.49.0`, 16 GB card, int8, `2026-12-18`, one seed each, all with sound: a person speaking from a picture, `1088x832`, `5` s in `55` s and `10` s in `81` s; from text, `1280x704`, `5` s in `44` s; first to last picture, `1024x1024`, `5` s in `82` s. Face and label held; a wrench in a moving hand dissolved, and a cut inside one clip became a blur. Between two spoken lines the sound track was silent (`-90` dB). | [S6] [P] |
| Prompt length | `4` to `8` descriptive sentences in one paragraph (docs.ltx.io prompting guide); multi-shot `2` to `4` shots (same guide) | [S3] |
| Default negative prompt | not stated in the README (checked at c3a7efb); not verified in the official LTX pipeline | [S2] |

## Sources

- [S1] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/docs/models/ltx2.md, MIT, read 2026-11-30
- [S2] https://raw.githubusercontent.com/Lightricks/LTX-2/c3a7efb18256cba2d76cc32f5b47811d7c9ad642/README.md, Apache-2.0 for the code (the README states the LTX Community License for model weights), read 2026-11-30
- [S3] https://docs.ltx.io/api-documentation/implementation-guides/prompting-guide.md, proprietary (paraphrased), read 2026-11-30
- [S4] tests/fixtures/sdcpp-recipes/master-1117-0d71f96/ltx25-dev.json (copied from https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/examples/server/recipes/ltx25-dev.json), MIT, read 2026-11-30
- [S5] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/examples/common/common.cpp, MIT, read 2026-11-30
- Left out: the fps ceiling from the temporal upscaler, the two-stage size multiple, the distilled guidance value (the README states no guidance value), the enhancer word-count range (the enhancer system prompt and the maker docs state no word range), the newer-version frame example, and the revenue threshold on the weights licence (not in the README).
- [S6] https://github.com/Comfy-Org/workflow_templates/blob/e52633be89a8079ed74e1bfe9b5226accfa2e00f/templates/video_ltx2_5_i2v.json (and `video_ltx2_5_t2v.json`, `video_ltx2_5_flf2v.json` beside it), MIT, read 2026-12-18
- [P] our own runs, 2026-12-18: one 16 GB card, ComfyUI 0.49.0, one seed each; not a source on the web and not a general result
