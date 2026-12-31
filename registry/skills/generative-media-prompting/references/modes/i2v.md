# Image-to-video (`i2v`)

Use when: animating a starting image into a video clip while keeping its initial composition and subjects.
Cards that support it: [wan22-a14b](../models/wan22-a14b.md) (I2V-A14B pair; also TI2V-5B where sourced), [ltx25](../models/ltx25.md).

## How to phrase it
- Describe only what moves and the camera; never describe the static picture again (see `models/wan22-a14b.md`).
- `wan22-a14b`: focus on subject motion, idle motion and camera move within the shorter word cap in the Numbers table of `models/wan22-a14b.md`.
- `ltx25`: make the opening sentence match the input image, then describe motion, camera and audio chronologically (see `models/ltx25.md`).
- State the camera in every prompt or write `"the camera remains static"` (see `models/wan22-a14b.md` and `models/ltx25.md`).
- Show the expanded prompt to the user before every video run (plan decision D44; `"use my prompt as written"` is always possible).

## stable-diffusion.cpp flags
- `-M vid_gen`: required video generation mode `[S1][S2]`.
- `-i <first.png>`: starting frame image `[S1][S2]`.
- `--video-frames <N>`: `4n+1` for Wan (`33` in `docs/models/wan.md` `[S1]`) and `8n+1` for `ltx25` (`121` in `docs/models/ltx2.md` `[S2]`); see the Numbers table of `models/wan22-a14b.md` and `models/ltx25.md` for clip lengths. Unset uses the library default in `common.cpp` `[S3]`.
- `--fps <F>`: take the model's fps from the Numbers table of `models/wan22-a14b.md` or `models/ltx25.md` (`common.cpp` defaults to `24` `[S3]`, so pass `--fps` explicitly).
- `wan22-a14b` pair: `--diffusion-model <low-noise> --high-noise-diffusion-model <high-noise>` `[S1][S3]`.

## Pitfalls
- Re-describing the starting picture fights the input frame (see `models/wan22-a14b.md`).
- Omitting `-i <first.png>` runs text-to-video instead of image-to-video `[S1]`.
- Mismatching `-W` and `-H` against the input image aspect ratio distorts or crops the starting frame; pick a matching size from the Numbers table of the model's card.
- Swapping Wan 2.2 high-noise and low-noise files or skipping the D44 expanded-prompt preview `[S1]`.

## Sources
- [S1] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/docs/models/wan.md, MIT, read 2026-11-30
- [S2] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/docs/models/ltx2.md, MIT, read 2026-11-30
- [S3] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/examples/common/common.cpp, MIT, read 2026-11-30
