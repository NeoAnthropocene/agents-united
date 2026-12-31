# Sizes, multiples, frames and fps

How to map placements to buckets, pick frame counts and fps, and look up sourced per-model numbers for every carded model.

## Placement-to-bucket rule

Map `image-creation`'s placement ratios (`feed` 4:5, `story` 9:16, `banner` 16:9, `link card` 1.91:1 via 16:9, `square` 1:1) to the nearest bucket listed in the Numbers table of the chosen model's card (`models/<id>.md`), then crop. When a model has no exact bucket for a ratio (for example a 4:5 feed placement), generate at the nearest bucket listed on its card (such as 3:4) and crop. Generate each ratio separately when subject placement must shift (for example a story that leaves the top third empty).

## Frame rules and explicit video flags

- **Frame-rule names:** Wan models (`wan22-a14b`, `wan21-1-3b`) use `4n+1` frames (`frame_step: 4`, `frame_offset: 1` in the pinned Wan recipes `[S4][S5][S6]`; see `models/wan22-a14b.md` and `models/wan21-1-3b.md`). LTX (`ltx25`) uses `8n+1` frames (`frame_step: 8`, `frame_offset: 1` in the pinned LTX recipe `[S7]`; see `models/ltx25.md`).
- **Always set `--video-frames` and `--fps` explicitly:** In `stable-diffusion.cpp` `master-1117-0d71f96`, leaving `--video-frames` unset uses the library default (`examples/common/common.cpp` `[S1]`), and LTX `--auto-duration` is not implemented (`docs/models/ltx2.md` `[S3]`). The global `--fps` default in `examples/common/common.cpp` is `24` `[S1]` (and `docs/models/wan.md` notes a default of `16` for V2V `--control-video` `[S2]`). Always pass both `--video-frames` and `--fps` explicitly on every video command line, using the values in the model card's Numbers table.
- Plan 053 (decision D33) runs `ltx25` only through ComfyUI, not `stable-diffusion.cpp`; keep the same `8n+1` frame rule and take sizes from the Numbers table of `models/ltx25.md`.

## Where to get per-model numbers

| Card id | Modality | Sizes, multiples, frames and fps |
|---|---|---|
| `z-image-turbo` | image | See the Numbers table of `models/z-image-turbo.md` |
| `flux2-klein-4b` | image | See the Numbers table of `models/flux2-klein-4b.md` |
| `qwen-image` | image | See the Numbers table of `models/qwen-image.md` |
| `qwen-image-edit` | image | See the Numbers table of `models/qwen-image-edit.md` (edit output follows the first reference) |
| `sdxl` | image | See the Numbers table of `models/sdxl.md` |
| `wan22-a14b` | video | See the Numbers table of `models/wan22-a14b.md` (also includes the TI2V-5B note) |
| `wan21-1-3b` | video | See the Numbers table of `models/wan21-1-3b.md` |
| `ltx25` | video | See the Numbers table of `models/ltx25.md` |
| `chroma` | image | See the Numbers table of `models/chroma.md` |
| `ernie-image` | image | See the Numbers table of `models/ernie-image.md` |
| `longcat-image` | image | See the Numbers table of `models/longcat-image.md` |
| `qwen-image-21` | image | See the Numbers table of `models/qwen-image-21.md` |
| `qwen-image-layered` | image | See the Numbers table of `models/qwen-image-layered.md` |
| `sd-turbo` | image | See the Numbers table of `models/sd-turbo.md` |
| `sdxl-turbo` | image | See the Numbers table of `models/sdxl-turbo.md` |
| `sdxs` | image | See the Numbers table of `models/sdxs.md` |
| `z-image` | image | See the Numbers table of `models/z-image.md` |
| `ovis-image` | image | See the Numbers table of `models/ovis-image.md` |
| `llada-image` | image | See the Numbers table of `models/llada-image.md` (editing, Base and Turbo, requires the stricter edit multiple listed there; the edit square there is Base-only guidance) |
| `moss-image` | image | See the Numbers table of `models/moss-image.md` |

## Sources

- [S1] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/examples/common/common.cpp, MIT, read 2026-11-30
- [S2] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/docs/models/wan.md, MIT, read 2026-11-30
- [S3] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/docs/models/ltx2.md, MIT, read 2026-11-30
- [S4] tests/fixtures/sdcpp-recipes/master-1117-0d71f96/wan22-t2v.json (copied from https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/examples/server/recipes/wan22-t2v.json), MIT, read 2026-11-30
- [S5] tests/fixtures/sdcpp-recipes/master-1117-0d71f96/wan22-i2v.json (copied from https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/examples/server/recipes/wan22-i2v.json), MIT, read 2026-11-30
- [S6] tests/fixtures/sdcpp-recipes/master-1117-0d71f96/wan21-t2v.json (copied from https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/examples/server/recipes/wan21-t2v.json), MIT, read 2026-11-30
- [S7] tests/fixtures/sdcpp-recipes/master-1117-0d71f96/ltx25-dev.json (copied from https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/examples/server/recipes/ltx25-dev.json), MIT, read 2026-11-30
