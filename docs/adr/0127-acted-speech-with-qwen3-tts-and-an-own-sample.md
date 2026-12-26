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

Heard, by one listener, one English ad of four lines (2026-12-26): two takes made from the guide with VoiceDesign and Base alone, next to an earlier take that also used dots.tts. The listener accepted guide take 2 as usable for an ad. It uses the soft sample with seed 25 and Base with seed 10. It is livelier than guide take 1 in lines 1 and 2: 10 and 8 semitones of pitch movement against 7 and 5.

Not judged: other languages, other voices, long texts, and this take next to ElevenLabs.

Not run: the pinned audio.cpp 0.9.6 (the runs used 0.9.4), the q8_0 files and the processor.

## Consequences

- The recipe in the guide is the one that was heard. dots.tts and the breath script are not needed.
- Between samples that pass the checks, the guide prefers the livelier one over the calmest. This is drawn from one choice.
- Quiet lines take more steps: a quiet sample first, then the copy.

## Widened on 2026-12-26

Any connected sound service is offered, not only the ones the stack lists: `triage.mjs options --service` names it, with cost and terms not checked. The mark for acted speech stays with a service that somebody has heard. For a connected service that nobody here has heard, the card says so and asks for one short line before the whole job. ADR 0129 extends the offer to images, video and 3D.
