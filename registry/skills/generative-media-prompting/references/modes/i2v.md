# Image-to-video (`i2v`)

Use when: animating a starting image into a video clip while keeping its initial composition and subjects.
Cards that support it: [wan22-a14b](../models/wan22-a14b.md) (I2V-A14B pair; also TI2V-5B where sourced), [ltx25](../models/ltx25.md).

## How to phrase it
- Describe only what moves and the camera; never describe the static picture again [S2][S3].
- `wan22-a14b`: at most `100` words focused on subject motion, idle motion and camera move [S2].
- `ltx25`: the first sentence must match the input image, followed chronologically by motion and camera [S3].
- State the camera in every prompt or write `"the camera remains static"` [S3].
- Show the expanded prompt to the user before every video run (D44; `"use my prompt as written"` is always possible).

## stable-diffusion.cpp flags
- `-M vid_gen`: required video generation mode `[S1][S4]`.
- `-i <first.png>`: starting frame image `[S1][S4]`.
- `--video-frames <N>`: `4n+1` for Wan (`33` in `docs/models/wan.md`) `[S1][S2]` and `8n+1` for `ltx25` (`121` in `docs/models/ltx2.md`) `[S3][S4]`; unset uses the library default in `common.cpp` `[S5]`.
- `--fps <F>`: `16` for Wan 2.2 A14B `[S2]`, `24` for Wan 2.2 TI2V-5B `[S2]` and `ltx25` `[S3][S4]` (`common.cpp` defaults to `24`) `[S5]`.
- `wan22-a14b` pair: `--diffusion-model <low-noise> --high-noise-diffusion-model <high-noise>` `[S1][S5]`.

## Pitfalls
- Re-describing the starting picture fights the input frame `[S2]`.
- Omitting `-i <first.png>` runs text-to-video instead of image-to-video `[S1]`.
- Mismatching `-W` and `-H` against the input image aspect ratio (Wan I2V takes the aspect from the image at a target area) `[S2]`.
- Swapping Wan 2.2 high-noise and low-noise files or skipping the D44 expanded-prompt preview `[S1]`.

## Sources
- [S1] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/docs/models/wan.md, MIT, read 2026-11-30
- [S2] https://github.com/Wan-Video/Wan2.2, Apache-2.0, read 2026-11-29 (research thread, not re-read)
- [S3] https://github.com/Lightricks/LTX-2, Apache-2.0, read 2026-11-29 (research thread, not re-read)
- [S4] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/docs/models/ltx2.md, MIT, read 2026-11-30
- [S5] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/examples/common/common.cpp, MIT, read 2026-11-30
