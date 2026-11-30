# Text-to-video (`t2v`)

Use when: generating a video clip solely from a text prompt with no input frames.
Cards that support it: [wan22-a14b](../models/wan22-a14b.md), [wan21-1-3b](../models/wan21-1-3b.md), [ltx25](../models/ltx25.md).

## How to phrase it
- State the camera in every prompt or write `"the camera remains static"`, naming one main move, a speed and the end framing (distinguish dolly, zoom and pan) [S3][S4].
- `wan22-a14b`: style first, up to `4` keywords (light, shot size, angle, composition), then `60` to `200` words with visible action and idle motion, and no literary mood phrases [S2].
- `wan21-1-3b`: `80` to `100` words of motion and camera in direct verbs, with documentary photo style by default [S5].
- `ltx25`: one chronological paragraph (`150` to `220` words expanded, `4` to `8` sentences), start with action, pick one shot type, and turn emotions into visible physical cues [S3][S4].
- Show the expanded prompt to the user before every video run (D44; `"use my prompt as written"` is always possible).

## stable-diffusion.cpp flags
- `-M vid_gen`: required video generation mode `[S1][S7]`.
- `--video-frames <N>`: `4n+1` for Wan (`33` in `docs/models/wan.md` and recipes, `49`, `81`) `[S1][S2][S5]` and `8n+1` for `ltx25` (`33` in `ltx25-dev.json`, `121` in `docs/models/ltx2.md`, plus `97`, `193`, `241`) `[S3][S7]`; unset uses the library default in `common.cpp` (and `--auto-duration` is not implemented on LTX), so pass `--video-frames` explicitly `[S6][S7]`.
- `--fps <F>`: `16` for `wan22-a14b` and `wan21-1-3b` `[S2][S5]`, `24` for `ltx25` `[S3][S7]`; `common.cpp` defaults to `24` (`docs/models/wan.md` V2V `--control-video` defaults to `16`) `[S1][S6]`.
- `wan22-a14b` pair: `--diffusion-model <low-noise> --high-noise-diffusion-model <high-noise>` with optional `--high-noise-steps <N>` (`-1` splits `--steps` at `--moe-boundary`, default `0.875`) `[S1][S6]`.

## Pitfalls
- Omitting `-M vid_gen`, leaving `--video-frames` unset, or choosing a frame count off `4n+1` / `8n+1` `[S1][S2][S3][S6]`.
- Swapping `wan22-a14b` low-noise and high-noise files between `--diffusion-model` and `--high-noise-diffusion-model` `[S1]`.
- Leaving the camera unstated or running without showing the expanded prompt first (D44) `[S4]`.

## Sources
- [S1] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/docs/models/wan.md, MIT, read 2026-11-30
- [S2] https://github.com/Wan-Video/Wan2.2, Apache-2.0, read 2026-11-29 (research thread, not re-read)
- [S3] https://github.com/Lightricks/LTX-2, Apache-2.0, read 2026-11-29 (research thread, not re-read)
- [S4] https://docs.ltx.io/, proprietary, read 2026-11-29 (research thread, not re-read)
- [S5] https://github.com/Wan-Video/Wan2.1, Apache-2.0, read 2026-11-29 (research thread, not re-read)
- [S6] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/examples/common/common.cpp, MIT, read 2026-11-30
- [S7] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/docs/models/ltx2.md, MIT, read 2026-11-30
