# Video edit with VACE (`video-edit-vace`)

Use when: editing, restyling, outpainting or structurally controlling an existing video sequence with a VACE model.
Cards that support it: none of the first eight cards; later cards (PRM-2) add models (Wan VACE models).

## How to phrase it
- Describe the finished output video, not the edit command; the VACE guide states: `"Use descriptive prompt instead of instructions"` [S2].
- Once a PRM-2 card is available, expand the prompt in that model's family and show the expanded prompt to the user before every video run (D44).

## stable-diffusion.cpp flags
- `-M vid_gen --video-frames <N> --fps <F>`: base video flags; `--control-video` `--fps` defaults to `16` (`24` global default in `common.cpp`) `[S3][S4]`.
- `--control-video <dir/>`: directory of sequential control frames or video input (VACE needs `--vae-tiling` on about 12 GB cards) `[S3]`.
- `--vace-strength <S>`: conditioning strength for VACE control (flag read at fb226da, not re-checked at master-1117-0d71f96) `[S1]`.
- Masked VACE workflows require a DGL script via `-M dgl --script <file.dgl>` (flag read at fb226da, not re-checked at master-1117-0d71f96) `[S1]`.
- Model-specific frame counts, frame rates and sizes belong to the PRM-2 cards.

## Pitfalls
- Writing imperative edit instructions instead of a full description of the target video `[S2]`.
- Leaving `--fps` unset causes `--control-video` to decode at the default `16` fps `[S3]`.
- Passing CLI mask flags instead of running a DGL script for masked VACE edits `[S1]`.

## Sources
- [S1] https://github.com/leejet/stable-diffusion.cpp/blob/fb226da/examples/common/common.cpp, MIT, read 2026-11-29 (research thread, not re-read)
- [S2] https://github.com/ali-vilab/VACE, Apache-2.0, read 2026-11-29 (research thread, not re-read)
- [S3] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/docs/models/wan.md, MIT, read 2026-11-30
- [S4] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/examples/common/common.cpp, MIT, read 2026-11-30
