# Video with audio (`video-with-audio`)

Use when: generating synchronized video and audio together in one pass.
Cards that support it: [ltx25](../models/ltx25.md) (later PRM-2 cards add MiniMax-H3).

## How to phrase it
- Write visual action, camera and the full soundscape (ambient sound, music, and dialogue in double quotes with language or accent) in one continuous chronological paragraph (`150` to `220` words expanded, `4` to `8` sentences) with no section labels [S2][S3].
- Pick one shot type, state the camera (`"the camera remains static"` if static) and keep one coherent light logic [S2][S3].
- Show the expanded prompt to the user before every video run (D44; `"use my prompt as written"` is always possible).

## stable-diffusion.cpp flags
- `-M vid_gen`: required video generation mode `[S1][S4]`.
- `--audio-vae <file>`: required to generate the audio track; without it the output is silent `[S1][S4]`.
- `--video-frames <N>`: `8n+1` for `ltx25` (`121` in `docs/models/ltx2.md`, plus `97`, `193`, `241` `[S1][S2]`; `--auto-duration` is not implemented, so pass `--video-frames` explicitly `[S1]`).
- `--fps 24`: native frame rate for `ltx25` (`common.cpp` default `24`) `[S1][S2][S4]`.

## Pitfalls
- Omitting `--audio-vae` silently outputs a video with no sound track `[S1]`.
- Adding section headers (`"Visual:"`, `"Audio:"`) conflicts with the single-paragraph `ltx25` format `[S2]`.
- Picking a frame count off `8n+1` or running without showing the expanded prompt first (D44) `[S2]`.

## Sources
- [S1] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/docs/models/ltx2.md, MIT, read 2026-11-30
- [S2] https://github.com/Lightricks/LTX-2, Apache-2.0, read 2026-11-29 (research thread, not re-read)
- [S3] https://docs.ltx.io/, proprietary, read 2026-11-29 (research thread, not re-read)
- [S4] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/examples/common/common.cpp, MIT, read 2026-11-30
