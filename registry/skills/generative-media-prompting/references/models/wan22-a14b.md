# Wan 2.2 A14B

This card also covers Wan 2.2 TI2V-5B, the single dense model for text-to-video and image-to-video on smaller cards: see the TI2V-5B section.

Modes: [t2v](../modes/t2v.md), [i2v](../modes/i2v.md), [first-last-frame](../modes/first-last-frame.md), [video-edit-vace](../modes/video-edit-vace.md)
Runtime: checked against stable-diffusion.cpp master-1117-0d71f96 (docs/models/wan.md, examples/common/common.cpp; flags not confirmed there are marked).
Stack entry: creative-tech-triage stack entries `video.a.wan22-t2v-a14b`, `video.a.wan22-i2v-a14b`, `video.a.wan22-ti2v-5b` and `video.a.wan22-ti2v-5b.comfy` (the same 5B in ComfyUI) hold the files and revisions.
Prompt family: Wan video

## Prompt

Because stable-diffusion.cpp sends the prompt as typed without running the maker's LLM rewriter, expand short prompts yourself using the maker's `T2V_A14B_EN_SYS_PROMPT` and `I2V_A14B_EN_SYS_PROMPT` rules (Apache-2.0). For text-to-video, place style first, then at most four aesthetic keywords from the maker's fixed lists (time, light source, intensity, tone, light angle, shot size, camera angle, composition), followed by concrete prose within the word range in Numbers. Add idle motion so scenes do not freeze, omit literary mood phrases and quality buzzwords, and always state the camera movement (or "the camera remains static") with one main move per clip. Skip cinema camera terms for 2D anime styles. Use English by default (D47); retry in Chinese only where the maker recommends it, and show the English translation.

## Negative prompt

Active: Wan 2.2 uses classifier-free guidance above unit scale (see Numbers). The maker's default Chinese negative prompt (`sample_neg_prompt`, Apache-2.0) is used with English prompts too: `"色调艳丽，过曝，静态，细节模糊不清，字幕，风格，作品，画作，画面，静止，整体发灰，最差质量，低质量，JPEG压缩残留，丑陋的，残缺的，多余的手指，画得不好的手部，画得不好的脸部，畸形的，毁容的，形态畸形的肢体，手指融合，静止不动的画面，杂乱的背景，三条腿，背景人很多，倒着走"`.

## Modes and phrasing

- [t2v](../modes/t2v.md): pass `-M vid_gen`, low-noise file in `--diffusion-model`, high-noise file in `--high-noise-diffusion-model`, `--t5xxl`, `--vae`, `--video-frames`, and `--fps` from Numbers; use style-first prose.
- [i2v](../modes/i2v.md): pass `-i first.png` with I2V-A14B (or TI2V-5B); describe only subject motion and camera movement within the shorter word cap in Numbers, without re-describing the picture.
- [first-last-frame](../modes/first-last-frame.md): pass `--init-img a.png --end-img b.png` via the I2V experts; describe the change between frames ("walks in, appears, turns into, camera moves left").
- [video-edit-vace](../modes/video-edit-vace.md): with Wan 2.2 VACE-Fun A14B, pass `--control-video dir/` (plus `--vae-tiling` on memory-constrained cards); `--vace-strength`; describe the output video rather than instructions.
- Note: TI2V-5B uses its own frame rate, clip length, sizes, and grid multiple (see the TI2V-5B section and Numbers); speech-to-video uses the separate S2V-14B checkpoint.

## Styles

- Strong (maker claim): cinematic live-action video trained on aesthetic labels, English and Chinese text inside video, and 2D or anime when cinema terms are omitted.
- Weak: freezes without explicit idle motion; abstract mood phrases weaken adherence.

## Failures and fixes

- `check-params.mjs` checks the A14B pair as `--model wan22-a14b` and TI2V-5B as `--model wan22-ti2v-5b` (see the TI2V-5B section).
- Swapped MoE files (`--diffusion-model` takes the low-noise checkpoint and `--high-noise-diffusion-model` takes the high-noise checkpoint) or missing high-noise file: silent failure, blocked by `check-params.mjs`.
- Frame count not matching the frame rule in Numbers or omitted `--video-frames` (in sd.cpp, unset `--video-frames` uses the library default): always set `--video-frames` and `--fps` explicitly from Numbers.
- Missing `-M vid_gen` or missing `-i` in image-to-video: blocked by `check-params.mjs`.
- Re-describing the static input image in image-to-video: prompting guidance, not a measured effect; state only motion and camera and leave the picture's contents to the image.
- Wrong pixel grid multiple: A14B and TI2V-5B use different multiples (see Numbers).

## TI2V-5B

- What it is: one dense model, not an expert pair. Pass `-M vid_gen`, `--diffusion-model` (the TI2V-5B file), `--t5xxl` and `--vae` (the Wan 2.2 VAE, not the Wan 2.1 one); never `--high-noise-diffusion-model`. Add `-i first.png` for image-to-video; the same file does both.
- Prompt: the maker's prompt extender gives TI2V-5B the T2V-A14B rules when there is no image and the I2V-A14B rules when there is one [S14], so the Prompt and Negative prompt sections above apply unchanged: style first, idle motion, one camera move; with an image, motion and camera only.
- Size: the maker lists two sizes (landscape or portrait, in Numbers) and calls them its 720P; the recipe states a size multiple (Numbers). The runtime doc's own example uses a smaller portrait size than either, so a size off the maker's list is not shown to fail: the checker warns on it. The checker blocks a size off the recipe's multiple, as the recipe states it; the A14B multiple is finer, so an A14B size can be off this one.
- Clip length and rate: set `--video-frames` (four-n-plus-one) and `--fps` from Numbers. TI2V-5B has its own rate, not the A14B rate; the checker warns when `--fps` differs from the maker's inference default (`sample_fps`), because the clip then plays at a different speed and length than the maker's default.
- Guidance and shift: the maker, the recipe and the runtime doc's example differ (Numbers); start from the maker's values, which the recipe follows.
- `check-params.mjs --model wan22-ti2v-5b` blocks a size off the recipe's multiple, a frame count off the rule and a missing `-M vid_gen`; it warns on a size off the maker's list, a rate other than the maker's inference default, and a missing `--fps`. It blocks a missing model file (`--diffusion-model` or `-m`/`--model`), `--t5xxl` or `--vae` (or `--tae`), and any `--name=value` token: pass the value as the next argument.

## Numbers

| Setting | Value | Source |
|---|---|---|
| Frame rule (A14B / TI2V-5B) | `4n+1` (confirmed by `frame_step: 4`, `frame_offset: 1` in `wan22-t2v.json` and `wan22-i2v.json`; `81` frames = `5` s typical on A14B (maker `frame_num` in the shared config); `33` frames in `docs/models/wan.md` and recipes; `121` frames = about `5` s on TI2V-5B (maker `frame_num` in the TI2V-5B config); TI2V-5B frame rule from `frame_step: 4`, `frame_offset: 1` in `wan22-ti2v-5b.json`, `33` frames in `docs/models/wan.md` example) | [S1] [S3] [S4] [S9] [S10] [S13] |
| FPS | `16` fps (A14B; `sample_fps` in the maker shared config, confirmed in `wan22-t2v.json` and `wan22-i2v.json`; `common.cpp` global default is `24`, so pass `--fps` explicitly); `24` fps (TI2V-5B; the maker's inference default `sample_fps` in the TI2V-5B config, and the maker README) | [S2] [S3] [S4] [S5] [S9] [S10] |
| Native sizes (A14B) | `832x480`, `480x832` (`docs/models/wan.md` examples), `1280x720` (recipe defaults), `720x1280`; maker README names 480P and 720P for A14B; multiple `16` (confirmed by `vae_stride` `(4, 8, 8)` and `patch_size` `(1, 2, 2)` in the A14B configs, and by `size_multiple: 16` in `wan22-t2v.json` and `wan22-i2v.json`) | [S1] [S2] [S3] [S4] [S7] [S8] |
| Native sizes (TI2V-5B) | `1280x704`, `704x1280` (maker README; `SUPPORTED_SIZES` for `ti2v-5B` lists only these two; "720p" is `704`; `docs/models/wan.md` example uses `-W 480 -H 832`); multiple `32` (maker TI2V-5B config `vae_stride` `(4, 16, 16)` times `patch_size` `(1, 2, 2)`; `size_multiple: 32` in `wan22-ti2v-5b.json`) | [S1] [S2] [S9] [S12] [S13] |
| Steps | `40` (`sample_steps` in maker A14B configs); `docs/models/wan.md` examples use `--steps 10 --high-noise-steps 8`; `wan22-t2v.json` and `wan22-i2v.json` default to `steps: 20` with `high_noise_steps: -1` (splits `--steps` at `--moe-boundary`) | [S1] [S3] [S4] [S7] [S8] |
| CFG / guide scale | `(3.0, 4.0)` T2V-A14B and `(3.5, 3.5)` I2V-A14B in maker configs; `docs/models/wan.md` uses `--cfg-scale 3.5` (A14B T2V/I2V/FLF2V) and `--cfg-scale 6.0` (TI2V-5B); recipes default to `cfg_scale: 3` (T2V) and `3.5` (I2V) | [S1] [S3] [S4] [S7] [S8] |
| Sampler / flow shift / boundary | `--sampling-method euler` (`docs/models/wan.md`, recipes, `common.cpp`); `sample_shift`: `12.0` (T2V-A14B, maker config and `wan22-t2v.json`), `5.0` (I2V-A14B, maker config and `wan22-i2v.json`), `--flow-shift 3.0` in `docs/models/wan.md` examples; `--moe-boundary`: `0.875` (T2V, maker config, `common.cpp` default and `wan22-t2v.json`), `0.900` (I2V, maker config and `wan22-i2v.json`) | [S1] [S3] [S4] [S5] [S7] [S8] |
| Required model flags (A14B; TI2V-5B: see its section) | `-M vid_gen`, `--diffusion-model <low-noise>`, `--high-noise-diffusion-model <high-noise>`, `--vae`, `--video-frames`, `--fps` (I2V adds `-i`; FLF2V uses `--init-img`, `--end-img`; VACE adds `--control-video`, `--vae-tiling`); `--t5xxl` and `--vace-strength` | [S1] [S5] |
| TI2V-5B steps, guidance, shift | `sample_steps` `50`, `sample_guide_scale` `5.0`, `sample_shift` `5.0` (maker TI2V-5B config); `steps: 20`, `cfg_scale: 5`, `flow_shift: 5`, `video_frames: 33`, default `1280x704` in `wan22-ti2v-5b.json`; `--cfg-scale 6.0`, `--flow-shift 3.0`, `--video-frames 33` in the `docs/models/wan.md` TI2V-5B example | [S1] [S9] [S13] |
| TI2V-5B frames and fps | `121` frames (`frame_num`) at `24` fps (`sample_fps`) in the maker TI2V-5B config; `4n+1` (`frame_step: 4`, `frame_offset: 1` in `wan22-ti2v-5b.json`) | [S9] [S13] |
| Prompt word guidance | about `60` to `200` 字 (T2V, at most `4` aesthetic keywords; the maker's system prompt is in Chinese and uses the unit 字, which it does not define for English output); at most `100` words (I2V, motion only) | [S11] |

## Sources

- [S1] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/docs/models/wan.md, MIT, read 2026-11-30
- [S2] https://raw.githubusercontent.com/Wan-Video/Wan2.2/1ea34ff48f87168174e12956e200b1d908b1c5ff/README.md, Apache-2.0, read 2026-11-30
- [S3] tests/fixtures/sdcpp-recipes/master-1117-0d71f96/wan22-t2v.json (copied from https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/examples/server/recipes/wan22-t2v.json), MIT, read 2026-11-30
- [S4] tests/fixtures/sdcpp-recipes/master-1117-0d71f96/wan22-i2v.json (copied from https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/examples/server/recipes/wan22-i2v.json), MIT, read 2026-11-30
- [S5] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/examples/common/common.cpp, MIT, read 2026-11-30
- [S7] https://raw.githubusercontent.com/Wan-Video/Wan2.2/1ea34ff48f87168174e12956e200b1d908b1c5ff/wan/configs/wan_t2v_A14B.py, Apache-2.0, read 2026-11-30
- [S8] https://raw.githubusercontent.com/Wan-Video/Wan2.2/1ea34ff48f87168174e12956e200b1d908b1c5ff/wan/configs/wan_i2v_A14B.py, Apache-2.0, read 2026-11-30
- [S9] https://raw.githubusercontent.com/Wan-Video/Wan2.2/1ea34ff48f87168174e12956e200b1d908b1c5ff/wan/configs/wan_ti2v_5B.py, Apache-2.0, read 2026-11-30
- [S10] https://raw.githubusercontent.com/Wan-Video/Wan2.2/1ea34ff48f87168174e12956e200b1d908b1c5ff/wan/configs/shared_config.py, Apache-2.0, read 2026-11-30
- [S11] https://raw.githubusercontent.com/Wan-Video/Wan2.2/1ea34ff48f87168174e12956e200b1d908b1c5ff/wan/utils/system_prompt.py, Apache-2.0, read 2026-11-30
- [S12] https://raw.githubusercontent.com/Wan-Video/Wan2.2/1ea34ff48f87168174e12956e200b1d908b1c5ff/wan/configs/__init__.py, Apache-2.0, read 2026-11-30
- [S13] tests/fixtures/sdcpp-recipes/master-1117-0d71f96/wan22-ti2v-5b.json (copied from https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/examples/server/recipes/wan22-ti2v-5b.json), MIT, read 2026-11-30
- [S14] https://raw.githubusercontent.com/Wan-Video/Wan2.2/1ea34ff48f87168174e12956e200b1d908b1c5ff/wan/utils/prompt_extend.py, Apache-2.0, read 2026-11-30
- Left out: TI2V-5B memory needs and timings, which the maker gives only for its own Python pipeline, not for stable-diffusion.cpp.
- Left out: the earlier step-count note tied to an older stable-diffusion.cpp commit, which this work did not read.
