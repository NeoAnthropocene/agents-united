# LTX-2.5

Modes: [t2v](../modes/t2v.md), [i2v](../modes/i2v.md), [video-with-audio](../modes/video-with-audio.md), [multi-shot](../modes/multi-shot.md)
Runtime: checked against stable-diffusion.cpp master-1117-0d71f96 (docs/models/ltx2.md, examples/common/common.cpp; flags not confirmed there are marked).
Stack entry: no stack entry yet; the files are named when the stack adds one.
Prompt family: LTX video with audio

## Prompt

Write one flowing, present-tense, chronological paragraph (no bullets, tag lists, JSON, or screenplay sluglines), within the sentence and word ranges in Numbers (paraphrased from `docs.ltx.io` and informed by Lightricks' Apache-2.0 Gemma enhancer prompts). Because stable-diffusion.cpp does not run the Gemma enhancer, expand short prompts yourself: open with the action and establish one shot type, describe lighting and surface textures under one coherent lighting logic, convey emotions through physical cues rather than mood labels, state the camera move with speed and end framing, and write the full soundscape in the same paragraph. Use English by default (D47).

## Negative prompt

Distilled LTX checkpoints run at unit cfg (see Numbers), where `-n` has no effect; dev checkpoints run with classifier-free guidance above unit scale. No official default negative prompt was verified from the pipeline (not sourced yet); for distilled runs, state wanted visual and audio traits positively.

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
- Licence note: `Lightricks/LTX-2` code is Apache-2.0, while LTX-2.x model weights use the LTX Community License (revenue threshold applies; confirm before commercial use).

## Numbers

| Setting | Value | Source |
|---|---|---|
| Frame rule | `8n+1` (confirmed by `frame_step: 8`, `frame_offset: 1` in `ltx25-dev.json`; `33` frames in `ltx25-dev.json` and LTX-2.3 docs, `121` frames = `5.04` s in `docs/models/ltx2.md` LTX-2.5 examples, plus `97`, `193`, `241`; `--auto-duration` not implemented, pass `--video-frames` explicitly) | [S1] [S2] [S4] |
| FPS | `24` fps (confirmed in `docs/models/ltx2.md`, `ltx25-dev.json`, and `common.cpp` default; up to `48`–`50` fps with temporal upscaler) | [S1] [S2] [S4] [S5] |
| Size and multiple | multiple `32` single-stage (confirmed by `size_multiple: 32` in `ltx25-dev.json`, default `768x512`), `64` final for two-stage (UHD `3840x2176`). Note: `docs/models/ltx2.md` examples use `1280x720` (and `640x360` pre-upscale), where `720` and `360` are NOT multiples of `32` | [S1] [S2] [S4] |
| Steps (dev vs distilled) | dev: `30` to `40` steps (`20`–`30` with gradient estimation) in maker LTX-2.x docs; `ltx25-dev.json` and `common.cpp` default to `20`; distilled (`ltx-2-19b-distilled`): `8` stage-1 + `4` stage-2 (LTX-2.5 distilled override not sourced yet) | [S2] [S4] [S5] |
| CFG / guidance scale and sampler | dev: `--cfg-scale 3.0` and `--sampling-method euler` for LTX-2.5 in `docs/models/ltx2.md` (matches `cfg_scale: 3`, `sampling_method: "euler"` in `ltx25-dev.json`; LTX-2.3 docs example uses `6.0`); distilled: `1.0` (maker LTX-2.x) | [S1] [S2] [S4] |
| Two-stage hires | `--hires`, `--hires-upscalers-dir`, `--hires-upscaler <name>`, `--hires-steps 6` (LTX-2.5 example with `-W 640 -H 360 --video-frames 121 --cfg-scale 3.0`) or `4` (LTX-2.3), `--hires-denoising-strength` `0.7` by default (`-W`/`-H` = pre-upscale size) | [S1] |
| Required model flags | `-M vid_gen`, `--diffusion-model`, `--vae`, `--llm`, `--embeddings-connectors`, `--video-frames`, `--fps`, plus `--audio-vae` for sound (`-i` for I2V; `--init-img`/`--end-img` documented for LTX-2.3 FLF2V and enabled in `ltx25-dev.json`) | [S1] [S4] [S5] |
| Prompt length | `4` to `8` sentences (`150` to `220` words with enhancer); multi-shot `2` to `4` shots | [S2] [S3] |
| Default negative prompt | not sourced yet (not verified in official LTX pipeline) | [S2] |

## Sources

- [S1] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/docs/models/ltx2.md, MIT, read 2026-11-30
- [S2] https://github.com/Lightricks/LTX-2, Apache-2.0 (code; weights under LTX Community License), read 2026-11-30 (via web search; LTX-2.3/2.5 frame/size/enhancer details also read 2026-11-29 in research thread)
- [S3] https://docs.ltx.io/, proprietary (paraphrased), read 2026-11-30 (via web search)
- [S4] tests/fixtures/sdcpp-recipes/master-1117-0d71f96/ltx25-dev.json (copied from https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/examples/server/recipes/ltx25-dev.json), MIT, read 2026-11-30
- [S5] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/examples/common/common.cpp, MIT, read 2026-11-30
