# Video with audio (`video-with-audio`)

Use when: generating synchronized video and audio together in one pass.
Cards that support it: [ltx25](../models/ltx25.md) (later PRM-2 cards add MiniMax-H3).

## How to phrase it
- Write visual action, camera and the full soundscape (ambient sound, music, and dialogue in double quotes with language, tone or accent) in one continuous chronological paragraph with no section labels; see the Numbers table of `models/ltx25.md` for the sentence range.
- Pick one shot type, state the camera (`"the camera remains static"` if static) and keep one coherent light logic (see `models/ltx25.md`).
- Show the expanded prompt to the user before every video run (plan decision D44; `"use my prompt as written"` is always possible).

## stable-diffusion.cpp flags
- `-M vid_gen`: required video generation mode `[S1][S2]`.
- `--audio-vae <file>`: required to generate the audio track; without it the output is silent `[S1][S2]`.
- `--video-frames <N>`: `8n+1` for `ltx25` (`121` in `docs/models/ltx2.md` `[S1]`; see the Numbers table of `models/ltx25.md` for clip lengths; `--auto-duration` is not implemented, so pass `--video-frames` explicitly `[S1]`).
- `--fps <F>`: take the fps from the Numbers table of `models/ltx25.md` (`docs/models/ltx2.md` uses `24` `[S1]` and `common.cpp` defaults to `24` `[S2]`; pass `--fps` explicitly).

## Pitfalls
- Omitting `--audio-vae` silently outputs a video with no sound track `[S1]`.
- Adding section headers (`"Visual:"`, `"Audio:"`) conflicts with the single-paragraph `ltx25` format (see `models/ltx25.md`).
- Picking a frame count off `8n+1` (see `models/ltx25.md`) or running without showing the expanded prompt first (plan decision D44).

## Sources
- [S1] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/docs/models/ltx2.md, MIT, read 2026-11-30
- [S2] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/examples/common/common.cpp, MIT, read 2026-11-30
