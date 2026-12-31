# First-last-frame video (`first-last-frame`)

Use when: generating a video clip that transitions from a given start image to a given end image.
Cards that support it: [wan22-a14b](../models/wan22-a14b.md) (via the I2V experts; `docs/models/ltx2.md` documents FLF2V with `--init-img --end-img` for LTX-2.3 dev `[S3]` and `ltx25-dev.json` enables `init_image` and `end_image` features `[S4]`, with no explicit LTX-2.5 FLF2V CLI example in `ltx2.md`; later PRM-2 cards add Wan 2.1 FLF2V and MiniMax-H3).

## How to phrase it
- Describe the change between the first frame and the last frame: what enters, transforms and how the camera moves (see `models/wan22-a14b.md`).
- Focus on transition verbs—entering, appearing, transforming, and the camera move connecting the two frames (see `models/wan22-a14b.md`).
- Write English prompts by default; use Chinese only as a retry with the English translation shown when the maker recommends it (plan decision D47).
- Show the expanded prompt to the user before every video run (plan decision D44; `"use my prompt as written"` is always possible).

## stable-diffusion.cpp flags
- `-M vid_gen`: required video generation mode `[S1]`.
- `--init-img <a.png> --end-img <b.png>`: start and end frames `[S1][S2][S3]`.
- `--video-frames <N>`: `4n+1` for Wan (`33` in `docs/models/wan.md` FLF2V examples `[S1]`; see the Numbers table of `models/wan22-a14b.md` for clip lengths); unset uses the library default in `common.cpp` `[S2]`.
- `--fps <F>`: take the frame rate from the Numbers table of `models/wan22-a14b.md` (`common.cpp` defaults to `24` `[S2]`, so pass `--fps` explicitly).
- `wan22-a14b` pair: `--diffusion-model <low-noise> --high-noise-diffusion-model <high-noise>` `[S1][S2]`.

## Pitfalls
- Passing `--end-img` without `--init-img` fails because no model supports an end frame alone `[S1][S2]`.
- Describing one static frame instead of the transition causes a sudden morph near the end.
- Using mismatched aspect ratios between `<a.png>` and `<b.png>`, swapping Wan 2.2 files, or skipping the D44 expanded-prompt preview `[S1]`.

## Sources
- [S1] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/docs/models/wan.md, MIT, read 2026-11-30
- [S2] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/examples/common/common.cpp, MIT, read 2026-11-30
- [S3] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/docs/models/ltx2.md, MIT, read 2026-11-30
- [S4] tests/fixtures/sdcpp-recipes/master-1117-0d71f96/ltx25-dev.json (copied from https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/examples/server/recipes/ltx25-dev.json), MIT, read 2026-11-30
