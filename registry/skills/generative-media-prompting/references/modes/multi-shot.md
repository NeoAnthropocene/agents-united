# Multi-shot video (`multi-shot`)

Use when: generating a sequence of connected shots with explicit cuts inside a single clip.
Cards that support it: [ltx25](../models/ltx25.md) (only one of the first eight cards applies; later PRM-2 cards add MiniMax-H3).

## How to phrase it
- For `ltx25`, write one continuous chronological paragraph with no section labels, keeping the shot count within the range in the Numbers table of `models/ltx25.md`.
- Name each transition explicitly in prose (such as hard cut, match cut, dissolve or fade), re-establish the new shot size, camera and lighting after every cut, and state audio continuity across cuts (see `models/ltx25.md`).
- What returns after a cut (person, place, thing) keeps its full description, word for word. Read `references/film-consistency.md` of the Skill `workflow-creative-production`.
- Show the expanded prompt to the user before every video run (plan decision D44; `"use my prompt as written"` is always possible).

## stable-diffusion.cpp flags
- `-M vid_gen`: required video generation mode, passing one prompt `[S1][S2]`.
- `--video-frames <N>`: `8n+1` for `ltx25` (`121` in `docs/models/ltx2.md` `[S1]`; see the Numbers table of `models/ltx25.md` for clip lengths; `--auto-duration` is not implemented, so pass `--video-frames` explicitly `[S1]`).
- `--fps <F>`: take the fps from the Numbers table of `models/ltx25.md` (`docs/models/ltx2.md` uses `24` `[S1]` and `common.cpp` defaults to `24` `[S2]`; pass `--fps` explicitly).
- `--audio-vae <file>`: add when synchronized audio is wanted; no separate multi-shot flag is needed on `ltx25` `[S1][S2]`.

## Pitfalls
- Skipping shot size or lighting after a cut produces morphing instead of a clean edit (see `models/ltx25.md`).
- Packing more shots than the range in the Numbers table of `models/ltx25.md` leaves too few frames per shot.
- Using bracketed shot headers on `ltx25` breaks its single-paragraph format (see `models/ltx25.md`).

## Sources
- [S1] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/docs/models/ltx2.md, MIT, read 2026-11-30
- [S2] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/examples/common/common.cpp, MIT, read 2026-11-30
