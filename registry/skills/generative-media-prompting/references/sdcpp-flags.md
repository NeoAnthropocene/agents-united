# stable-diffusion.cpp flag matrix

Pinned runtime: `stable-diffusion.cpp` tag `master-1117-0d71f96` (commit `0d71f963af9c94941f4a67e8ea145935651dd756`, MIT).

- **Verified at `master-1117-0d71f96`** in `docs/models/*.md`, `docs/guides/edit.md` and `examples/common/common.cpp` `[S1]`–`[S9]`.
- **Flags not read at `master-1117-0d71f96`:** marked `flag read at fb226da, not re-checked at master-1117-0d71f96` `[S10][S11]`.

## Image modes

| Mode | Flags (`master-1117-0d71f96` or `fb226da` as marked) | Notes | Source |
|---|---|---|---|
| `t2i` | `--diffusion-model --llm --vae -W -H --steps --cfg-scale --sampling-method --flow-shift` `[S1][S2][S3][S8]`; `-p -n --seed` (flag read at fb226da, not re-checked at master-1117-0d71f96) `[S10]` | Omit `-n` or expect warning when `--cfg-scale 1` | `[S1][S2][S3][S8][S10]` |
| `i2i` | `-i in.png --strength S` (default `0.75` in `common.cpp`; `0.4` in `docs/models/sd.md` example) | Strength bands not sourced yet | `[S5][S8]` |
| `inpaint-outpaint` (inpaint) | `-i in.png --mask m.png --strength` `[S5][S8]`; server `inpainting_mask_invert` (flag read at fb226da, not re-checked at master-1117-0d71f96) `[S10]` | Mask polarity not read at pinned tag / not sourced yet | `[S5][S8][S10]` |
| `inpaint-outpaint` (outpaint) | `-r in.png` `[S2][S4][S6]` + Qwen-Edit outpaint prompt template | Supported on `qwen-image-edit` | `[S2][S4][S6]` |
| `edit-single` | `-r in.png --img-cfg-scale` | See required model arg below for `qwen-image-edit`; `--ref-image-args` removed | `[S2][S4][S6]` |
| `edit-multi-ref` | Repeat `-r` in image 1, 2, ... order; `--llm_vision mmproj.gguf` | `--llm_vision` needed for Qwen 2509 / 2511 | `[S4][S6]` |
| Inline prompt refs | `<image:path>` inside `-p` + `--llm_vision` (max `32`; flag read at fb226da, not re-checked at master-1117-0d71f96) | Qwen-VL encoders only; not edit sources | `[S10]` |
| `control` | `--control-net --control-image --control-strength 0.9 [--control-type]` (flag read at fb226da, not re-checked at master-1117-0d71f96) | Z-Image ControlNet moved to DGL script (flag read at fb226da, not re-checked at master-1117-0d71f96) | `[S10]` |
| LoRA | `--lora-model-dir` + `<lora:name:w>` in `-p` (flag read at fb226da, not re-checked at master-1117-0d71f96) | Include trigger words from the LoRA card | `[S10]` |
| High-res fix | `--hires --hires-steps N --hires-denoising-strength D` (default `0.7`) `--hires-upscaler --hires-upscalers-dir` `[S9]`; `--hires-scale 2` (flag read at fb226da, not re-checked at master-1117-0d71f96) `[S10]` | Mostly SD family and LTX spatial upscale | `[S9][S10]` |
| `upscale` | `-M upscale --upscale-model X.pth --upscale-tile-size 128` (flag read at fb226da, not re-checked at master-1117-0d71f96) | No prompt; SeedVR2/RelayVSR are DGL only (flag read at fb226da, not re-checked at master-1117-0d71f96) | `[S10]` |
| `transparent-rgba` | Prompt template only (Qwen-Image 2.1, not in first-cut 8 models) | Save output as PNG/WebP (flag read at fb226da, not re-checked at master-1117-0d71f96) | `[S10]` |

## Model-specific required flags (first-cut models)

- **`qwen-image-edit` (2511 release):** always pass `--model-args qwen_image_zero_cond_t=true` `[S4][S8]`.
- **`wan22-a14b` MoE pair:** pass the **low-noise** file to `--diffusion-model` and the **high-noise** file to `--high-noise-diffusion-model` (plus optional `--high-noise-steps N`; `-1` splits `--steps` at `--moe-boundary`, default `0.875`) `[S7][S8]`. Never swap them `[S7]`.

## Video modes (all require `-M vid_gen`)

| Mode | Flags | Notes | Source |
|---|---|---|---|
| `t2v` | `-M vid_gen --video-frames N --fps F` | Unset `--video-frames` uses the library default (`--auto-duration` not implemented on LTX); `--fps` defaults to `24` in `common.cpp` (`16` for Wan V2V `--control-video`) | `[S7][S8][S9]` |
| `i2v` | `-M vid_gen -i first.png` (+ `--clip_vision` for Wan 2.1 I2V) | Motion and camera only in `-p`; `--clip_vision` beyond Wan 2.1 I2V/FLF2V not re-checked at `master-1117-0d71f96` | `[S7][S9]` |
| `first-last-frame` | `-M vid_gen --init-img a.png --end-img b.png` (+ `--clip_vision` for Wan 2.1 FLF2V) | No model supports an end frame alone | `[S7][S8][S9]` |
| `reference-to-video` | `-M vid_gen` `[S7]` + `-i ref.png` for Wan VACE (flag read at fb226da, not re-checked at master-1117-0d71f96) `[S10]` | Name the reference subject in `-p` | `[S7][S10]` |
| `video-edit-vace` | `-M vid_gen --control-video dir/ --vae-tiling` `[S7]`; `--vace-strength` and DGL masks (flag read at fb226da, not re-checked at master-1117-0d71f96) `[S10]` | `--control-video` `--fps` defaults to `16`; VACE needs `--vae-tiling` on about 12 GB cards | `[S7][S10]` |
| `speech-to-video` | `-M vid_gen --audio speech.wav --audio-encoder <model> --vae-tiling` | `16` fps always; frames roughly `audio_seconds * 16` (example `81` frames); W/H multiple `16` | `[S7][S8]` |
| `video-with-audio` | `-M vid_gen --audio-vae --embeddings-connectors` | Without `--audio-vae`, output has no audio track | `[S8][S9]` |
| Two-stage hires | `--hires --hires-upscalers-dir <dir> --hires-upscaler <name> --hires-steps 4` (LTX-2.3) or `6` (LTX-2.5), `--hires-denoising-strength` (`0.7` default) | `-W`/`-H` is pre-upscale size (LTX `docs/models/ltx2.md`) | `[S9]` |

## Memory flags and features moved to DGL scripts

- **Memory and offload:** `--offload-to-cpu` `[S1]` and `--vae-tiling` `[S7]` confirmed at `master-1117-0d71f96`; `--clip-on-cpu`, `--vae-on-cpu`, `--max-vram`, `--params-backend cpu|disk`, `--mmap`, `--flash-attn` (flag read at fb226da, not re-checked at master-1117-0d71f96) `[S11]`.
- **Removed flags:** `--ref-image-args` `[S6]` (`--image-preprocess` flag read at fb226da, not re-checked at master-1117-0d71f96 `[S10]`).
- **Moved to DGL scripts** (`-M dgl --script x.dgl`; flag read at fb226da, not re-checked at master-1117-0d71f96): IP-Adapter, PhotoMaker, PuLID, ADetailer, SeedVR2, RelayVSR, AnimateDiff, Z-Image ControlNet, VACE masks `[S10]`.

## Sources

- [S1] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/docs/models/z_image.md, MIT, read 2026-11-30
- [S2] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/docs/models/flux2.md, MIT, read 2026-11-30
- [S3] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/docs/models/qwen_image.md, MIT, read 2026-11-30
- [S4] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/docs/models/qwen_image_edit.md, MIT, read 2026-11-30
- [S5] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/docs/models/sd.md, MIT, read 2026-11-30
- [S6] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/docs/guides/edit.md, MIT, read 2026-11-30
- [S7] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/docs/models/wan.md, MIT, read 2026-11-30
- [S8] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/examples/common/common.cpp, MIT, read 2026-11-30
- [S9] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/docs/models/ltx2.md, MIT, read 2026-11-30
- [S10] https://github.com/leejet/stable-diffusion.cpp/blob/fb226da/examples/common/common.cpp, MIT, read 2026-11-29 (research thread, not re-read)
- [S11] https://github.com/leejet/stable-diffusion.cpp/blob/fb226da/docs/guides/performance.md, MIT, read 2026-11-29 (research thread, not re-read)
