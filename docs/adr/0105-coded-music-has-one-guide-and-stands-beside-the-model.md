# ADR 0105: Music composed in code has one short guide and always stands beside the music model

- **Status**: Proposed, 2026-12-19.
- **Written by**: an AI session (Team SOUND, reviewed by Team SCOUT).
- **Extends**: the triage of [ADR 0088](0088-creative-tech-triage.md).

## Context

The maintainer found the music of two finished films flat, although the agency had been given a strong library for music in code (`owoevan/music-production`). The sound designer had the library and used it, but no page of ours said when to compose in code, which sounds to fetch, or which pages of the library to open. The only music tool our Skill named was `compose-bed.mjs`, a simple bed made of tones.

We wrote a guide and tested it before shipping it. One 45-second film about a bakery got four pieces of music. They played at the same loudness (-18.1 LUFS), under neutral names, in an order drawn at random and kept sealed until the maintainer had answered.

| Place | File | What it was |
| --- | --- | --- |
| 1 | m1 | a local music model, ACE Music V1 Flash, one take |
| 2 | m4 | composed in code with five full sound sets, **without** our guide |
| 3 | m3 | composed in code with the same sets, **with** our guide |
| 4 | m2 | the music already in the film, also composed in code |

This is one listener, one film and one run of each. It is weak evidence, and it is the evidence we had agreed to use.

- **The better sounds helped.** Both new coded pieces came before the old one.
- **The guide that we tested lost to no guide.** It led to 12 parts and an ordinary film score. The piece without it used 8 parts and a limping metre. That this is the cause is our reading, not a finding.
- **An AI listener did not see it coming.** Antigravity heard each file three times, put the winner third and called it flat every time.

## Decision

1. **The guide is short.** `audio-generation/references/coded-music.md` says when code fits and when a model does, lets the subject set the size of the cast, asks for one named high point, orders the sound sets from the lightest to the heaviest, and names the library's pages. The form to fill in, the stage depth and the list of alarms from the tested guide are gone.
2. **Code and a model are both named to the user, with the reason.** Code: notes must stay changeable, hits must fall on exact moments, or stems are needed. A model: singing, the sound of a real recording, or a piece that is finished as it is. No page says that one sounds better.
3. **The mark for finished music stays with the model.** The option card for external Skills now says what code is better at. A new answer, `--editable yes`, gives it the mark when the request needs one of the three things above, also for finished music.
4. **The lightest sound set comes first**, and its size and licences are said before a download. The library's own synths need no extra set.
5. **The lead passes one fixed `Music` line** in the sound designer's brief, as ADR 0100 and ADR 0103 do for their jobs. A role file alone did not make a role open a page in earlier live runs.
6. **`compose-bed.mjs` is for scratch tracks only.**
7. **AI listening scores do not decide music.** They can point at a fault. A person decides.

## Consequences

- **The guide we ship is not the one we tested.** It is shorter. One live run and one verdict stand behind it, both written below; it was not compared with a piece made without it.
- A specialist has to recognise the three needs in a request and set `--editable yes`. Without it the mark stays where it was.
- The catalogue entry, the card and the guide each name sizes. They come from the library's own lists at v0.16.1 and have to be read again when the pin moves.

### Not checked

- Surge XT and the small, lossy copies of the sound sets were never run here. We rendered music with the built-in synths and with five full sets, on Windows only.
- Other agent programs. The universal roles and the universal lead carry the same text, but nobody ran them.
- Coded sound effects got no guide here.

### Live check (2026-12-19)

One fresh sound designer got a clean project with this branch, another subject (a 46-second film about a lifeboat rescue in a storm) and an ordinary brief with the `Music` line. Nothing said that the library was installed, and it was not.

- It read the guide first, found that the library was missing, and stopped after 81 seconds with its questions. It fetched nothing.
- It set `--editable yes` by itself, because the client wants stems and may ask for small changes, and named code and a model with the reason for each.
- It named the size of the base set (about 180 MB) and the size per sound set (60 to 340 MB), but **not the total**, which the guide asks for.
- It chose a large cast for the large subject and named one high point.
- It was then told yes, and that the library and the sounds were in the project. It opened all the pages that the guide names for a film, and several more, such as `orchestration.md`. It ran the review before the first render.
- It delivered 46.000 s of music, four stems that match it in length, and the score. We measured the file again: -16.0 LUFS, true peak -1.3 dBTP, loudness range 12.1 LU, nothing clipped. These figures do not say that the music is good. The maintainer's verdict is below.

After this run the guide and both leads got a line to fill in for the download, with the sum in it, and the guide names `orchestration.md` for a large cast. **These two changes were not run live.**

### The maintainer's verdicts (2026-12-19)

- **The piece of the live check** (an orchestral film score, 46 seconds, full banks): not flat. Good enough for basic music needs without singing. Not for genres with complex rhythms, such as hip hop, blues, pop and rock.
- **A 28-second piece with the built-in synths and a drum machine only:** a good option for some genres, such as 80s synth music, but limited. To be kept for special cases.

- **Two more pieces with the built-in synths only**, a hip hop beat of 30 seconds and a pop piece of 28 seconds, made to find out whether the genre is the limit. The maintainer corrected the verdict above: it is **not about the genre**. The quality is there, but whatever is written, it sounds like the 8-bit game music of the 80s home computers and consoles. Useful for that, and to be kept in the library for it.

So the guide sends singing and groove genres to a model, and names the built-in synths alone as the choice for 80s game music, with the pop piece as a worked score (`audio-generation/examples/eighties-game-music.py`). It names Surge XT for other electronic music, which nobody has run or heard here. This is still one listener and one to three pieces for each verdict.
