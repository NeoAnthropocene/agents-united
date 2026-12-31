# ControlNet (`control`)

Use when: steering image composition with a structural conditioning image (such as edges, depth or pose).
Cards that support it: [sdxl](../models/sdxl.md) (few of the first eight cards apply; `z-image-turbo` ControlNet loads the control checkpoint with `--control-net` or DGL `controlnet::load` plus a DGL script `[S2]`, and later PRM-2 cards add SD1.5 and SD3.5).

## How to phrase it
- Write the prompt the same way as [t2i](t2i.md) for the chosen model's prompt family (tag prompts for `sdxl`).
- Describe the final rendered image rather than the conditioning map itself.

## stable-diffusion.cpp flags
- `--control-net <model>`: path to the ControlNet model file `[S1]`.
- `--control-image <path>`: path to the control image `[S1]`.
- `--control-strength 0.9`: conditioning weight (default `0.9`), adjust as needed `[S1]`.
- `--control-type <type>`: one of `openpose`, `depth`, `scribble`, `canny`, `normal`, `segment`, `tile`, `repaint` `[S1]`.
- `--image-preprocess` is not present at the pinned tag `master-1117-0d71f96` `[S1]`.
- For `z-image-turbo`, `docs/models/z_image.md` loads the control checkpoint with `--control-net` or DGL `controlnet::load`, plus a DGL script `[S2]`.

## Pitfalls
- Omitting `--control-type` on an SDXL Union ControlNet fails or misroutes conditioning `[S1]`.
- Passing `--image-preprocess` fails because it is not present at the pinned tag `master-1117-0d71f96` `[S1]`.
- Supplying an unpreprocessed photo when the ControlNet expects a Canny, depth or pose map produces weak or distorted structure.

## Sources
- [S1] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/examples/common/common.cpp, MIT, read 2026-11-30
- [S2] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/docs/models/z_image.md, MIT, read 2026-11-30
