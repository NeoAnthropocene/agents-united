# stable-diffusion.cpp flag matrix

Pinned runtime: `stable-diffusion.cpp` tag `master-1117-0d71f96` (commit `0d71f963af9c94941f4a67e8ea145935651dd756`, MIT).

- **Verified at `master-1117-0d71f96`** in `docs/models/*.md`, `docs/guides/edit.md` and `examples/common/common.cpp` `[S1]`–`[S18]`.

## Image modes

| Mode | Flags (`master-1117-0d71f96`) | Notes | Source |
|---|---|---|---|
| `t2i` | `--diffusion-model --llm --vae -W -H --steps --cfg-scale --sampling-method --flow-shift -p -n --seed` | Omit `-n` or expect warning when `--cfg-scale 1` | `[S1][S2][S3][S8]` |
| `i2i` | `-i in.png --strength S` (default `0.75` in `common.cpp`; `0.4` in `docs/models/sd.md` example) | Strength bands not sourced yet | `[S5][S8]` |
| `inpaint-outpaint` (inpaint) | `-i in.png --mask m.png --strength` | `--mask` takes a mask image; `inpainting_mask_invert` is not available at the pinned tag `master-1117-0d71f96` | `[S5][S8]` |
| `inpaint-outpaint` (outpaint) | `-r in.png` `[S2][S4][S6]` + outpaint prompt (see `models/qwen-image-edit.md`) | Supported on `qwen-image-edit` | `[S2][S4][S6]` |
| `edit-single` | `-r in.png --img-cfg-scale` | See required model arg below for `qwen-image-edit`; `--ref-image-args` is not present at the pinned tag (removed per `docs/guides/edit.md`) | `[S2][S4][S6][S8]` |
| `edit-multi-ref` | Repeat `-r` in image 1, 2, ... order; `--llm_vision mmproj.gguf` | `--llm_vision` needed for Qwen 2509 / 2511 | `[S4][S6][S8]` |
| Inline prompt refs | not available at the pinned tag `master-1117-0d71f96` | Use repeated `-r` for edit references instead | `[S6][S8]` |
| `control` | `--control-net --control-image --control-strength 0.9 [--control-type]` | `--control-strength` default `0.9`; `--control-type` is one of `openpose, depth, scribble, canny, normal, segment, tile, repaint`; Z-Image ControlNet loads with `--control-net` or DGL `controlnet::load` plus a DGL script | `[S1][S8]` |
| LoRA | `--lora-model-dir` + `<lora:name:weight>` in `-p` | Include trigger words from the LoRA card | `[S8][S10]` |
| High-res fix | `--hires --hires-scale 2.0 --hires-steps N --hires-denoising-strength D --hires-upscaler --hires-upscalers-dir` | `--hires-scale` default `2.0`; `--hires-steps` default `0` (reuses `--steps`); `--hires-denoising-strength` default `0.7` in LTX docs; mostly SD family and LTX spatial upscale | `[S8][S9]` |
| `upscale` | `-M upscale --upscale-model X.pth --upscale-tile-size 128` | `--upscale-tile-size` default `128`; ESRGAN uses `-M upscale`; SeedVR2 and RelayVSR are documented with DGL scripts | `[S8][S11][S16][S18]` |
| `transparent-rgba` | No special runtime flag in first-cut cards (Qwen-Image 2.1 belongs to PRM-2) | Save output in an alpha-capable format such as PNG or WebP | — |

## Model-specific required flags (first-cut models)

- **`qwen-image-edit` (2511 release):** always pass `--model-args qwen_image_zero_cond_t=true` `[S4][S8]`.
- **`wan22-a14b` MoE pair:** pass the **low-noise** file to `--diffusion-model` and the **high-noise** file to `--high-noise-diffusion-model` (plus optional `--high-noise-steps N`; `-1` splits `--steps` at `--moe-boundary`, default `0.875`) `[S7][S8]`. Never swap them `[S7]`.

## Video modes (all require `-M vid_gen`)

| Mode | Flags | Notes | Source |
|---|---|---|---|
| `t2v` | `-M vid_gen --video-frames N --fps F` | Unset `--video-frames` uses the library default (`--auto-duration` not implemented on LTX); `--fps` defaults to `24` in `common.cpp` (`16` for Wan V2V `--control-video`) | `[S7][S8][S9]` |
| `i2v` | `-M vid_gen -i first.png` (+ `--clip_vision` for Wan 2.1 I2V) | Motion and camera only in `-p`; `--clip_vision` sets the clip-vision encoder path | `[S7][S8][S9]` |
| `first-last-frame` | `-M vid_gen --init-img a.png --end-img b.png` (+ `--clip_vision` for Wan 2.1 FLF2V) | No model supports an end frame alone | `[S7][S8][S9]` |
| `reference-to-video` | `-M vid_gen -i ref.png` (Wan 2.1 VACE R2V) | Name the reference subject in `-p` | `[S7][S8]` |
| `video-edit-vace` | `-M vid_gen --control-video <file-or-dir> --vace-strength <S> --vae-tiling` | `--control-video` accepts AVI, WebP, independent-frame VP8 WebM or a frame directory in filename order; `--fps` defaults to `16`; VACE needs `--vae-tiling` on about 12 GB cards | `[S7][S8]` |
| `speech-to-video` | `-M vid_gen --audio speech.wav --audio-encoder <model> --vae-tiling` | `16` fps always; frames roughly `audio_seconds * 16` (example `81` frames); W/H multiple `16` | `[S7][S8]` |
| `video-with-audio` | `-M vid_gen --audio-vae --embeddings-connectors` | Without `--audio-vae`, output has no audio track | `[S8][S9]` |
| Two-stage hires | `--hires --hires-upscalers-dir <dir> --hires-upscaler <name> --hires-steps 4` (LTX-2.3) or `6` (LTX-2.5), `--hires-denoising-strength` (`0.7` default) | `-W`/`-H` is pre-upscale size (LTX `docs/models/ltx2.md`) | `[S9]` |

## Memory flags and features using DGL scripts

- **Memory and offload:** `--offload-to-cpu` `[S1][S8]`, `--vae-tiling` (default `256x256` image pixels) `[S7][S8]` and `--diffusion-fa` `[S8]`.
- **Not present at the pinned tag:** `--ref-image-args` (removed per `docs/guides/edit.md` `[S6]`) and `--image-preprocess` (not present at the pinned tag `master-1117-0d71f96` `[S8]`).
- **Documented with DGL scripts** (`-M dgl --script <file.dgl>`): IP-Adapter `[S12]`, PhotoMaker `[S13]`, PuLID `[S14]`, ADetailer `[S15]`, SeedVR2 `[S16]`, AnimateDiff `[S17]` and RelayVSR `[S18]`. Z-Image ControlNet loads its control checkpoint with `--control-net` or DGL `controlnet::load`, plus a DGL script `[S1]`.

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
- [S10] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/docs/models/lora.md, MIT, read 2026-11-30
- [S11] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/docs/models/esrgan.md, MIT, read 2026-11-30
- [S12] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/docs/models/ip_adapter.md, MIT, read 2026-11-30
- [S13] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/docs/models/photo_maker.md, MIT, read 2026-11-30
- [S14] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/docs/models/pulid.md, MIT, read 2026-11-30
- [S15] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/docs/models/adetailer.md, MIT, read 2026-11-30
- [S16] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/docs/models/seedvr2.md, MIT, read 2026-11-30
- [S17] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/docs/models/animatediff.md, MIT, read 2026-11-30
- [S18] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/docs/models/relay_vsr.md, MIT, read 2026-11-30
