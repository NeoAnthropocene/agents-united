# Multi-shot video (`multi-shot`)

Use when: generating a sequence of two to four connected shots with explicit cuts inside a single clip.
Cards that support it: [ltx25](../models/ltx25.md) (only one of the first eight cards applies; later PRM-2 cards add MiniMax-H3).

## How to phrase it
- For `ltx25`, write one continuous chronological paragraph of `2` to `4` shots with no section labels [S2][S3].
- Name each transition explicitly in prose (such as hard cut, match cut, dissolve or fade) and re-establish the new shot size, camera and lighting after every cut [S2][S3].
- Show the expanded prompt to the user before every video run (D44; `"use my prompt as written"` is always possible).

## stable-diffusion.cpp flags
- `-M vid_gen`: required video generation mode, passing one prompt `[S1][S4]`.
- `--video-frames <N>`: `8n+1` for `ltx25` (`121` in `docs/models/ltx2.md`; `--auto-duration` is not implemented, so pass `--video-frames` explicitly) `[S1][S2]`.
- `--fps 24`: native frame rate for `ltx25` (`common.cpp` default `24`) `[S1][S2][S4]`.
- `--audio-vae <file>`: add when synchronized audio is wanted; no separate multi-shot flag is needed on `ltx25` `[S1][S4]`.

## Pitfalls
- Skipping shot size or lighting after a cut produces morphing instead of a clean edit `[S2][S3]`.
- Packing more than `4` shots into one clip leaves too few frames per shot `[S2][S3]`.
- Using bracketed shot headers on `ltx25` breaks its single-paragraph format `[S2]`.

## Sources
- [S1] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/docs/models/ltx2.md, MIT, read 2026-11-30
- [S2] https://github.com/Lightricks/LTX-2, Apache-2.0, read 2026-11-29 (research thread, not re-read)
- [S3] https://docs.ltx.io/, proprietary, read 2026-11-29 (research thread, not re-read)
- [S4] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/examples/common/common.cpp, MIT, read 2026-11-30
