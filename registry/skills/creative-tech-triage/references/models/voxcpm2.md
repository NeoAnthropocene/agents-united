# VoxCPM2 (speech)

VoxCPM2 speaks a text in a voice that you describe in words. It runs in audio.cpp
(family `voxcpm2`) and writes 48 kHz audio. The maker lists 30 languages.

## When to pick it

- Kokoro 82M stays the first choice for its own languages where small and quick
  counts (about 0.2 GB). The triage picks it for those languages.
- VoxCPM2 is the choice for German, Turkish and the other languages that Kokoro
  lacks. The triage picks it for those languages.
- For speech that must be acted, such as an ad, see [directing a voice](../../../audio-generation/references/directed-speech.md)
  first: VoxCPM2 is advised there only for a language that Qwen3-TTS does not speak.
- In a language that both speak, offer VoxCPM2 by name where the better voice is
  worth a download of about 4.8 GB (bf16) or 3 GB (q8_0).
- Take bf16 wherever it fits on the graphics card. Offer q8_0 only where bf16 does not
  fit, and say so before the download, with the listening result below. On the processor
  the triage tries q8_0 first; neither package has been run there.

## What a person has heard

One listener, the maintainer of this project, on audio.cpp 0.9.4 with the bf16 package
unless a line says otherwise:

- English and Turkish (2026-12-19): placed before Kokoro (English only) and the
  Windows voices.
- German (2026-12-25): "German is good enough to use." No difference between the
  woman's and the man's voice.
- bf16 against q8_0 (2026-12-25, audio.cpp 0.9.6): in a blind pair in German, one man's
  voice, way B, the same four lines and seeds, the listener found the q8_0 file worse.
  They did not say what was worse.
- The other languages are the maker's claim. A speaker of the language must listen first.

The listener reported no wrong words, but did not say that they checked every word,
and no speech recognition was run. Compare each take with the approved text.

## How to ask for a voice

Put the description in brackets before the text, in the same request:

`(A woman in her thirties, warm and clear voice, natural pace)Guten Morgen!`

- As a precaution, write numbers, times, prices and units as words.

## Long texts

For a text longer than about 450 characters, set `text_chunk_size` to 450 (on the
server: `"options": {"text_chunk_size": 450}`). The default of 2,048 is too long for one
piece. Measured in German on 2026-12-25 (audio.cpp 0.9.4, bf16, two voices, two takes
each), as the length of the speech against the same lines made one by one:

| Text and setting | Length of the speech |
|---|---|
| 450 characters, one piece | 100 to 114 % |
| 727 characters, one piece | 78 to 86 % |
| 1,208 characters, one piece | 58 to 75 %: rushed, words may be missing |
| 1,208 characters, pieces of 450 | 86 to 101 % |
| 1,208 characters, pieces of 200 | 96 to 106 %, but the pitch wandered more |
| 1,208 characters, pieces of 450, pinned 0.9.6, one take each | 98 and 102 % (bf16), 90 and 95 % (q8_0) |

Heard (2026-12-25): one woman, four lines in one request of 479 characters, about 21 s. The
listener found the take that the engine split into four pieces better and more natural
than the same lines in one piece. They did not say whether it is the same person all the
way through. No person has listened to a longer text. Compare the length and every word
before use.

## One text or several lines: way A or way B

Separate requests do not keep the same speaker, even with the same seed and the same
description. The listener heard the voice change over eight separate German lines.
So choose by the job, and do not ask the user about A or B:

- One line, or one continuous text: way A. Put the description in the request, as above.
  The listener found it more fluent and more natural.
- Several lines by the same speaker (dialogue, a series, a film with narration in parts,
  a line added later): way B. The listener found that it keeps the voice the same, and
  that the sound is acceptable for such jobs.

Way B:

1. Make the first line with way A and have it approved.
2. Keep with the project: its audio file, its exact text, the description and the seed.
   A later line needs the file and the text to get the same voice.
3. Make every other line with that file as the reference. Send no description:

```json
{ "model": "voxcpm2", "input": "<the next line>", "response_format": "wav",
  "voice_ref": { "type": "path", "path": "<first line>.wav" },
  "reference_text": "<exact text of the first line>",
  "options": { "ultimate_clone": true } }
```

- Without `ultimate_clone` the engine ignores the text of the reference and says nothing.
- Use a short first line: one of 5 s worked, one of 24 to 26 s was refused.
- The pinned audio.cpp 0.9.6 behaves the same way: both ways ran with bf16 and q8_0, the
  pitch stayed close together in B, and the long reference was refused.
- B was heard in German only, with one first line for each of two voices.
- Several lines in one request also kept the pitch close together. That is measured, not
  confirmed by ear, so way B stays the rule for separate requests.

## Real voices

VoxCPM2 can also copy a voice from a recording. Copy a real person's voice only with
that person's consent for this use: see
[narration rights](../../../sound-design-direction/references/narration-rights.md).
A description must not name or imitate a real person. Copying a real voice was not
tested here. The reference of way B is a voice that the model itself designed,
or a real voice with that consent; nothing else.
