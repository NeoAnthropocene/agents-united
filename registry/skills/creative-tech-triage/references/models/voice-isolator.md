# Voice Isolator v1

Inworld's Voice Isolator keeps the foreground voice and removes background
sound. It accepts audio at any sample rate or channel count, mixes it to mono
and resamples it to 48 kHz. The output is always 48 kHz mono.

## Checkpoints

- **Realtime.** The causal checkpoint streams or processes a whole file. It
  supports 0, 2 or 4 frames of look-ahead, with 2 frames by default.
- **Offline.** The two-sided checkpoint renders recordings in overlapping
  windows and cannot stream. The sound stack selects this mode and pins both
  of the maker's safetensors checkpoint files.

The audio.cpp docs give these streaming latencies at 48 kHz.

| Look-ahead | Latency |
|---|---:|
| 0 frames | 42.7 ms |
| 2 frames (default) | 62.7 ms |
| 4 frames | 82.7 ms |

## Limits

What the docs read state, and what follows from them:

- The output is mono. A stereo recording loses its stereo image; keep the original for the mix.
- It keeps one foreground voice. The docs do not describe separating two speakers, so do not use it to split a dialogue into voices.
- Background sound is removed, not returned. It is not a stem splitter: there is no background track to keep.
- The offline checkpoint cannot stream. In streaming, 10 ms pushes did not keep up with real time on the CPU benchmarked in the audio.cpp docs; pushes of 40 ms or more did (claimed, not run by us).
- Clipping repair, recovery of missing bandwidth and cleaning a music recording are not stated in the docs read; unverified.

Treat the output as a dialogue clean-up pass and keep the original recording. Isolation never replaces listening. For a voice that also needs an even level and mastering, compare CrispVoice: [cleaning a voice](../../../audio-generation/references/voice-cleanup.md).

## Speed

The audio.cpp docs claim a real-time factor of 0.60 to 0.83 for offline 8 s and
30 s clips on one Ryzen 9 9950X3D with 16 threads (claimed, not run by us).
Offline audio is rendered in 12 s windows that overlap by 2 s, so a clip just
over one window costs two: the docs give about 1.0 for a 14 s clip. Real-time factor is processing time
divided by audio duration.

- unverified on cpu-only
- unverified on nvidia-4gb
- unverified on nvidia-8gb
- unverified on nvidia-24gb
- unverified on apple-silicon
- unverified on amd
- unverified on intel-gpu

## Hand-off to the sound designer

> Here are the original and the isolated 48 kHz mono dialogue. Listen to both
> in sync with picture. Check intelligibility, words or breaths lost in the
> cleanup, and any background sound still audible. Use the original where the
> isolated pass harms the performance.

Sources [audio.cpp Voice Isolator docs at v0.9.6](https://github.com/0xShug0/audio.cpp/blob/v0.9.6/docs/models/voice_isolator.md) and [sound stack](../stacks/sound.json).
