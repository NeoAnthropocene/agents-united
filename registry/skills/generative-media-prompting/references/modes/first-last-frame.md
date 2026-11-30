# First-last-frame video (`first-last-frame`)

Use when: generating a video clip that transitions from a given start image to a given end image.
Cards that support it: [wan22-a14b](../models/wan22-a14b.md) (via the I2V experts; `docs/models/ltx2.md` documents FLF2V with `--init-img --end-img` for LTX-2.3 dev `[S5]` and `ltx25-dev.json` enables `init_image` and `end_image` features `[S6]`, with no explicit LTX-2.5 FLF2V CLI example in `ltx2.md`; later PRM-2 cards add Wan 2.1 FLF2V and MiniMax-H3).

## How to phrase it
- Describe the change between the first frame and the last frame: what enters, transforms and how the camera moves [S2][S3].
- Wan's rewriter uses transition verbs such as `"walks in, appears, turns into, camera moves left"` [S2][S3].
- Write English prompts by default; use Chinese only as a retry with the English translation shown when the maker recommends it (D47) [S2].
- Show the expanded prompt to the user before every video run (D44; `"use my prompt as written"` is always possible).

## stable-diffusion.cpp flags
- `-M vid_gen`: required video generation mode `[S1]`.
- `--init-img <a.png> --end-img <b.png>`: start and end frames `[S1][S4][S5]`.
- `--video-frames <N>`: `4n+1` for Wan (`33` in `docs/models/wan.md` FLF2V examples) `[S1][S3]`; unset uses the library default in `common.cpp` `[S4]`.
- `--fps 16`: frame rate for Wan 2.2 A14B `[S3]` (`common.cpp` defaults to `24`) `[S4]`.
- `wan22-a14b` pair: `--diffusion-model <low-noise> --high-noise-diffusion-model <high-noise>` `[S1][S4]`.

## Pitfalls
- Passing `--end-img` without `--init-img` fails because no model supports an end frame alone `[S1][S4]`.
- Describing one static frame instead of the transition causes a sudden morph near the end `[S2]`.
- Using mismatched aspect ratios between `<a.png>` and `<b.png>`, swapping Wan 2.2 files, or skipping the D44 expanded-prompt preview `[S1]`.

## Sources
- [S1] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/docs/models/wan.md, MIT, read 2026-11-30
- [S2] https://github.com/Wan-Video/Wan2.1, Apache-2.0, read 2026-11-29 (research thread, not re-read)
- [S3] https://github.com/Wan-Video/Wan2.2, Apache-2.0, read 2026-11-29 (research thread, not re-read)
- [S4] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/examples/common/common.cpp, MIT, read 2026-11-30
- [S5] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/docs/models/ltx2.md, MIT, read 2026-11-30
- [S6] tests/fixtures/sdcpp-recipes/master-1117-0d71f96/ltx25-dev.json (copied from https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/examples/server/recipes/ltx25-dev.json), MIT, read 2026-11-30
