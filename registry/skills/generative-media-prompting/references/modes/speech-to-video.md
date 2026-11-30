# Speech-to-video (`speech-to-video`)

Use when: driving a speaking or singing video clip directly from an input speech audio file.
Cards that support it: none of the first eight cards; later cards (PRM-2) add models (Wan S2V).

## How to phrase it
- Write a short scene description (such as a person talking or singing with a clear framing and setting) and let the audio file control timing [S2].
- Once a PRM-2 card is available, show the expanded prompt to the user before every video run (D44).

## stable-diffusion.cpp flags
- `-M vid_gen --video-frames <N> --fps <F> --vae-tiling`: base video flags; Wan 2.2 S2V always uses `16` fps, frames roughly `audio_seconds * 16` (`81` in the `docs/models/wan.md` example), and width/height multiples of `16` `[S1][S3]`.
- `--audio <speech.wav>`: driving speech audio track (can be used once) `[S1][S3]`.
- `--audio-encoder <wav2vec2-model>`: audio encoder weights required alongside `--audio` `[S1]`.
- Model-specific frame rate, chunk duration and frame-count limits belong to the PRM-2 card.

## Pitfalls
- Supplying an audio clip longer than the model's single-chunk limit truncates or fails `[S1][S2]`.
- Scripting dense multi-beat action fights speech timing and lip sync `[S2]`.
- Passing `--audio` to `wan22-a14b` or `wan21-1-3b` instead of a dedicated speech-to-video model `[S1]`.

## Sources
- [S1] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/docs/models/wan.md, MIT, read 2026-11-30
- [S2] https://github.com/Wan-Video/Wan2.2, Apache-2.0, read 2026-11-29 (research thread, not re-read)
- [S3] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/examples/common/common.cpp, MIT, read 2026-11-30
