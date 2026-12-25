# VoxCPM2 (speech)

VoxCPM2 speaks a text in a voice that you describe in words. It runs in audio.cpp
(family `voxcpm2`) and writes 48 kHz audio. The maker lists 30 languages.

## When to pick it

- Kokoro 82M stays the first choice for its own languages where small and quick
  counts (about 0.2 GB). The triage picks it for those languages.
- VoxCPM2 is the choice for German, Turkish and the other languages that Kokoro
  lacks. The triage picks it for those languages.
- In a language that both speak, offer VoxCPM2 by name where the better voice is
  worth a download of about 3 GB (q8_0) or 4.8 GB (bf16).

## What a person has heard

One listener, the maintainer of this project, on audio.cpp 0.9.4 with the bf16 package:

- English and Turkish (2026-12-19): placed before Kokoro (English only) and the
  Windows voices.
- German (2026-12-25): "German is good enough to use." No difference between the
  woman's and the man's voice.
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

No person has listened to the takes over 450 characters. Compare the length and every word before use.

## The speaker changes between requests

Separate requests do not keep the same speaker, even with the same seed and the same
description. The listener heard the voice change over eight separate German lines.

- One line, or one continuous text in one request, is fine.
- For a dialogue or a series of lines, do not promise one speaker. Make the text in
  one request where you can, or use another tool. In our measurements the pitch stayed
  closer together inside one request than over separate requests; no person has confirmed
  yet that it sounds like one speaker.
- A first sample of the same made-up voice, used as the reference for the later lines,
  sounded less natural to the listener. It is not shown to hold the voice. A reference
  of 24 to 26 s was refused by the engine; one of 5 s worked.

## Real voices

VoxCPM2 can also copy a voice from a recording. Copy a real person's voice only with
that person's consent for this use: see
[narration rights](../../../sound-design-direction/references/narration-rights.md).
A description must not name or imitate a real person. Copying a real voice was not
tested here.
