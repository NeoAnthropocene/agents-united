# ADR 0127: Acted speech uses Qwen3-TTS and a sample of our own

- **Status**: Proposed, 2026-12-26.
- **Builds on**: the acted speech route of `creative-tech-triage` (`--acted yes`) and [directing a voice](../../registry/skills/audio-generation/references/directed-speech.md).

## Context

An ad needs speech with feeling. The VoxCPM2 voice was rejected: the lines did not sound like one voice. A computed whisper sounded creepy to the listener. The noise step of the cleaning chain cut the ends of sentences.

## Decision

1. A connected service that a person has heard leads for acted speech.
2. On this computer, Qwen3-TTS VoiceDesign is tried first with `--acted yes`.
3. A model that only copies a sample is in the stack but is never picked by itself (`needsSample`).
4. The sample is always our own generated voice. It is never audio of a service, and never a real person without written consent.
5. No computed whisper. An intimate line is soft, quiet and fully voiced.
6. No DeepFilterNet3 on a generated voice.

## What was tested

Heard, by one listener, one English ad of four lines (2026-12-26): VoiceDesign, Base and dots.tts together gave the preferred version. The listener did not say that it is good enough for an ad.

Measured only: a quiet sample made with VoiceDesign alone. Nobody has heard it.

Unknown: other languages, the pinned audio.cpp 0.9.6 (the runs used 0.9.4), the q8_0 files and the processor.

## Consequences

- The recipe in the guide is not exactly what was heard: one line used a sample from a test script that is not in the library.
- Quiet lines take more steps: a quiet sample first, then the copy.
