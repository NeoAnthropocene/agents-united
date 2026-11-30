# Reference-to-video (`reference-to-video`)

Use when: generating a new video that preserves a subject, object or style from reference inputs without pinning the exact first frame.
Cards that support it: none of the first eight cards; later cards (PRM-2) add models (Wan VACE and MiniMax-H3 Ref2VA).

## How to phrase it
- Describe the output video scene, motion and camera, naming the reference subject and stating which identity traits must stay consistent [S2].
- Once a PRM-2 card is available, expand the prompt in that model's family and show the expanded prompt to the user before every video run (D44).

## stable-diffusion.cpp flags
- `-M vid_gen --video-frames <N> --fps <F>`: required base video flags `[S3][S4]`.
- Wan VACE takes `-i <ref.png>` for reference conditioning (flag read at fb226da, not re-checked at master-1117-0d71f96) `[S1]`.
- MiniMax-H3 takes `--ref-image <path>`, `--ref-video <path>` or `--ref-audio <path>` and cannot combine them with `-i` or `--end-img` (flag read at fb226da, not re-checked at master-1117-0d71f96) `[S1]`.
- Model-specific frame counts, frame rates and syntax belong to the PRM-2 cards.

## Pitfalls
- Combining `--ref-image`, `--ref-video` or `--ref-audio` with `-i` or `--end-img` `[S1]`.
- Passing `-i <ref.png>` to `wan22-a14b` expecting subject preservation; on `wan22-a14b`, `-i` runs first-frame animation ([i2v](i2v.md)) `[S3]`.

## Sources
- [S1] https://github.com/leejet/stable-diffusion.cpp/blob/fb226da/examples/common/common.cpp, MIT, read 2026-11-29 (research thread, not re-read)
- [S2] https://github.com/ali-vilab/VACE, Apache-2.0, read 2026-11-29 (research thread, not re-read)
- [S3] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/docs/models/wan.md, MIT, read 2026-11-30
- [S4] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/examples/common/common.cpp, MIT, read 2026-11-30
