# ADR 0126: One script checks the words of a voice and finds their times

- **Status**: Proposed, 2026-12-26.
- **Builds on**: [ADR 0125](0125-the-crew-sheet-remembers-what-sound-was-made-for.md) (the crew sheet holds the only times).

## Context

The maintainer asked whether the 3D designer can use speech recognition by any route. The triage listed recognisers, but nobody had run one, no guide used one, and the 3D role did not know whom to ask. Line times for the crew sheet (ADR 0125) were measured by hand.

Tests on 2026-12-26 with Qwen3-ASR 1.7B and Qwen3 Forced Aligner 0.6B in audio.cpp showed:

- The recogniser finds real dropped endings, but it can also write a likely word that the voice left out.
- The aligner gives times to any text without a warning, and its confidence is always 0.
- Its times come in steps of 0.08 s, while the final film check allows one frame at the start of a line.

## Decision

1. `audio-generation/scripts/speech-words.mjs` has three commands: `hear`, `check` and `times`. The sound designer owns it. The 3D, motion and creative designers ask the sound designer, or run the same command when there is none.
2. `times` always checks the words first. It stops when other words were heard, and when a word has no sound of its own. Only a person who listened may go on, with `--heard`.
3. The start and end of a line come from the sound, by the same 5 % rule as `film-sync.mjs`. The times of single words stay proposals.
4. No new format: the script prints the `--times` of `crew.mjs deliver`, and writes the cues of the timeline and an SRT.
5. `word-times` is a need of its own in the triage, because the aligner cannot transcribe and a recogniser here gives no times.
6. The binding usage contract in `local-models.md` stays: the script proposes, it never approves, never changes the approved text and never replaces listening.

## Consequences

- Captions and movements can follow the voice without measuring by hand.
- The models ran on audio.cpp 0.9.4 and 0.9.9, not on the pinned 0.9.6. The entries have no pilot and the triage still says "unverified".
- German and the smaller recognisers have not run. Turkish works, although the maker of the aligner does not list it.
