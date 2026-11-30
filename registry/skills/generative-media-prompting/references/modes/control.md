# ControlNet (`control`)

Use when: steering image composition with a structural conditioning image (such as edges, depth or pose).
Cards that support it: [sdxl](../models/sdxl.md) (few of the first eight cards apply; `z-image-turbo` ControlNet is DGL-only, and later PRM-2 cards add SD1.5 and SD3.5).

## How to phrase it
- Write the prompt the same way as [t2i](t2i.md) for the chosen model's prompt family (tag prompts for `sdxl`) [S1].
- Describe the final rendered image rather than the conditioning map itself.

## stable-diffusion.cpp flags
- `--control-net <model>`: path to the ControlNet model file (flag read at fb226da, not re-checked at master-1117-0d71f96) [S1].
- `--control-image <path>`: conditioning image input (flag read at fb226da, not re-checked at master-1117-0d71f96) [S1].
- `--control-strength 0.9`: conditioning weight, adjust as needed (flag read at fb226da, not re-checked at master-1117-0d71f96) [S1].
- `--control-type <type>`: required for SDXL Union ControlNet (flag read at fb226da, not re-checked at master-1117-0d71f96) [S1].
- `--image-preprocess` is removed, and `z-image-turbo` ControlNet runs only via `-M dgl --script <file.dgl>` (flag read at fb226da, not re-checked at master-1117-0d71f96) [S1].

## Pitfalls
- Omitting `--control-type` on an SDXL Union ControlNet fails or misroutes conditioning [S1].
- Passing the removed `--image-preprocess` flag or CLI ControlNet flags on `z-image-turbo` fails [S1].
- Supplying an unpreprocessed photo when the ControlNet expects a Canny, depth or pose map produces weak or distorted structure.

## Sources
- [S1] https://github.com/leejet/stable-diffusion.cpp/blob/fb226da/examples/common/common.cpp, MIT, read 2026-11-29 (research thread, not re-read)
