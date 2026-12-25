# ADR 0125: The crew sheet remembers what each file was made for, and holds the only times

- **Status**: Proposed, 2026-12-25.
- **Asked for by**: the maintainer, 2026-12-25, who chose improvements 1 to 4 of a study of how sound and picture work together ("From 1 to 4.").
- **Builds on**: [ADR 0106](0106-the-creatives-share-one-crew-sheet.md) (the crew sheet), ADR 0118 and [ADR 0121](0121-places-and-things-that-return-have-one-picture.md).

## Context

The study made a 15-second film with a voice and music and changed it to 18 seconds halfway. An 18-second sheet with the 15-second mix, and a voice without the fourth line, passed `check --done` as "Finished". Times stood in the sheet, a timeline, the captions and the sound manifest, each written by hand. The final measurement of picture against sound could not run, because one of them was usually missing. The user heard the voice early only because the request asked for it. In Bundles without a sound creative the missing voice came up at the end.

## Decision

1. **A file is handed over with `crew.mjs deliver`.** The sheet writes down the length, words, cues and screens it was made for, its hash, and the files it was made from. `check` prints `AGAIN` for what a change made old, with the reason; that does not block other work. `check --done` refuses it, and a file that changed after it was handed over.
2. **The sheet holds the only times.** It gets `language`, `where`, `format` and `loudness`, and the measured times of the spoken lines. The script writes `media/timeline.json`, `media/captions.srt` and `media/audio-manifest.json` from it. It never replaces such a file that somebody else wrote. No new file has to be kept in step by hand.
3. **The finished film is measured.** `film-sync.mjs` of `audiovisual-review` compares its sound with the mix, second by second, and finds the start of each line. `check --done` asks for this measurement of this very file.
4. **The voice comes first.** The user hears one or two short takes before the picture is timed, or declines to listen. Until the answer is in `chosen`, no timeline is written and the video order says to wait with the timing. All lines together must fit the film. The first speaker is the reference for later lines, films and languages.
5. **What the team cannot make is said before production.** An order that is left open needs the user's choice in `told`. The end says "Finished without voice", and a silent film passes only when the user chose it.
6. **Older sheets still open and pass as before.** New rules bind `crew-sheet/2`; for `crew-sheet/1` one note says what is missing.

## What was tested

2026-12-25, headless Claude Code sessions with the installed Bundles, Sonnet 5.6 leads, one run each.

- **The lamp film again** (`digital-agency`), this time without the request to hear the voice. The lead put "you hear one or two voice takes before the picture is timed" into its plan by itself, and gave two takes to the client before anything was timed. The client accepted one without listening; the sheet and the final check say so.
- **15 to 18 seconds halfway.** `check` named the voice (the new line), the music (length, screens, cues, strongest screen) and the mix. The three good lines were kept. The finished film is 18.00 seconds long at -16.1 LUFS, and its four lines start less than half a frame from the timeline. With a 15-second mix put in its place, `check --done` refuses it.
- **An ad with a voice in `growth-marketing`**, which has no sound role. The lead said so before production and offered text only, an own recording or no music, and named the other Bundle. The client's choice stood in `told`. Production was not started.
- A review that tried to break the sheet found nine faults, among them a crash and picture changes that went unnoticed. Each has a test now. The scripts in the lamp project were replaced by the repaired ones before the voice was handed over.

Not tested: whether the voice says the right words and sounds good (nobody listened), effects in a real film, a talking clip from a video model, other hosts than Claude, and a second run of either job.

## Consequences

- One more command for each file. In return nobody writes the timeline, the captions or the manifest.
- The script cannot hear. A voice that says other words than the sheet is found only by a listener, and "nobody listened" stays an allowed, visible answer.
- The rule "the user hears the voice first" costs one question. The user can decline it once.
- The limit for "the film holds this mix" was set on synthetic and on real sound. A film with a very small edit of its sound can still pass.
