# Text-to-video (`t2v`)

Use when: generating a video clip solely from a text prompt with no input frames.
Cards that support it: [wan22-a14b](../models/wan22-a14b.md), [wan21-1-3b](../models/wan21-1-3b.md), [ltx25](../models/ltx25.md).

## How to phrase it
- State the camera in every prompt or write `"the camera remains static"`, naming one main move, a speed and the end framing (distinguish dolly, zoom and pan; see `references/vocabulary.md`).
- `wan22-a14b`: put style first, then aesthetic keywords (light, shot size, angle, composition), then concrete prose with visible action and idle motion and no literary mood phrases; see the Numbers table of `models/wan22-a14b.md` for the keyword cap and prompt-length guidance.
- `wan21-1-3b`: focus on motion and camera in direct verbs, with documentary photo style by default; see the Numbers table of `models/wan21-1-3b.md` for the word range.
- `ltx25`: write one chronological paragraph, open with the action, pick one shot type, and turn emotions into visible physical cues; see the Numbers table of `models/ltx25.md` for the sentence range.
- Show the expanded prompt to the user before every video run (plan decision D44; `"use my prompt as written"` is always possible).

## stable-diffusion.cpp flags
- `-M vid_gen`: required video generation mode `[S1][S3]`.
- `--video-frames <N>`: `4n+1` for Wan (`33` in `docs/models/wan.md` `[S1]`) and `8n+1` for `ltx25` (`121` in `docs/models/ltx2.md` `[S3]`); see the Numbers table of the model's card (`models/wan22-a14b.md`, `models/wan21-1-3b.md`, `models/ltx25.md`) for clip lengths. Unset uses the library default in `common.cpp` `[S2]` (and `--auto-duration` is not implemented on LTX `[S3]`), so pass `--video-frames` explicitly.
- `--fps <F>`: take the model's fps from the Numbers table of its card (`models/wan22-a14b.md`, `models/wan21-1-3b.md`, `models/ltx25.md`); `common.cpp` defaults to `24` `[S2]` (`docs/models/wan.md` V2V `--control-video` defaults to `16` `[S1]`), so pass `--fps` explicitly.
- `wan22-a14b` pair: `--diffusion-model <low-noise> --high-noise-diffusion-model <high-noise>` with optional `--high-noise-steps <N>` (`-1` splits `--steps` at `--moe-boundary`, default `0.875`) `[S1][S2]`.

## Pitfalls
- Omitting `-M vid_gen`, leaving `--video-frames` unset, or choosing a frame count off the model's frame rule (`4n+1` for Wan, `8n+1` for `ltx25`; see the model's card) `[S1][S2][S3]`.
- Swapping `wan22-a14b` low-noise and high-noise files between `--diffusion-model` and `--high-noise-diffusion-model` `[S1]`.
- Leaving the camera unstated or running without showing the expanded prompt first (plan decision D44).

## Sources
- [S1] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/docs/models/wan.md, MIT, read 2026-11-30
- [S2] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/examples/common/common.cpp, MIT, read 2026-11-30
- [S3] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/docs/models/ltx2.md, MIT, read 2026-11-30
