# Composing music in code

Read this before you write a note for music that a listener will notice: a film, a trailer, a page intro, a game. The external Skill `owoevan/music-production` holds the how. This page says what to choose first and where to look. `compose-bed.mjs` is for a scratch track only; its output is never the final music.

## Code or a model

| Choose | When |
| --- | --- |
| Code | notes must stay changeable, hits must fall on exact moments, or separate stems are needed |
| A music model | somebody sings, the sound of a real recording is wanted, the piece is finished as it is, or the genre lives from its groove: hip hop, blues, pop, rock |

Name both to the user, with the reason for the one you recommend. Neither sounds better by rule. What one listener, the maintainer, found on 2026-12-19: an instrumental film score written in code with full banks had depth and is good enough for basic needs; for singing and for genres with complex rhythms code is not the choice.

Is the library not in the project? Option C of `creative-tech-triage` offers it. Say the size and the licences and wait for the user's yes before anything is fetched.

## Decide, in the sound direction

- **The cast.** The subject sets its size: a small, funny film gets a few players, a big scene may need many. Add a part only when you can say what is missing without it.
- **One idea of the piece's own**, taken from the subject. Examples: a limping metre, a beat that is missing, a tune that breaks off. It does not have to be strange.
- **The high point:** name one scene. Sections change where the scenes change in `timeline.json`, not at the nearest round bar; choose tempo and metre to fit.
- **One held tone is not music and sounds like a threat.** Write a few notes or chords on an instrument, or say that the piece has no music.
- **It ends, it is not cut:** the last note has died away before the film ends. Plan that second, the ringing included.

Words such as "soft", "small" or "warm" describe the character. They are no reason for a narrow volume range.

## Music for a finished film

Use these steps when the picture is done and the music has to meet it. Read "Scoring to picture" in the library's `film-score.md` too.

1. **Get the cue points from the source of the film, not from the picture.** The motion designer gives the cue list with the film: what happens and its frame, read from the animation code, in the Motion event sidecar. Look at the film as well, so that you know what each event looks like. Without the source, step through the frames around each event, or run a scene-cut filter, and note the first frame where it shows. Say that these times are less exact.
2. **Mark each cue.** `hard`: a clear accent, for something that lands or opens. `change`: the music changes there, for a new scene. `optional`: a light touch or nothing. Keep the hard ones few; music that hits everything sounds like a list of hits.
3. **One high point**, at the strongest moment of the film.
4. **Write to the exact length of the film.** Choose tempo and metre so that the hard cues fall on beats. A bar may be shorter or longer. Never cut a longer piece to fit.
5. **The last chord starts with the end card and has faded before the film ends**, with no long silence after it.
6. **Measure the finished sound, not the score.** Write the list as `{"fps":30,"cues":[{"id":"door","frame":56,"mark":"hard"}]}` and run `node <this Skill>/scripts/measure-accents.mjs <music.wav> <cues.json>`. A hard accent may be at most one film frame away. `offsetMs` is the strongest start near the cue, `nearestMs` the nearest one; when they differ, a stronger note beside the cue may take the attention. Measure again in the finished video, decoded to WAV.

The script shows timing, not whether the music sounds good or whether a listener notices an accent. Send the film with the music and ask.

What stands behind this: one film and one piece of music, on 2026-12-24. The maintainer preferred the version fitted this way to the same piece cut to length, and called it "usable for coded music".

## Sound banks

Choose the banks from the cast, not the cast from the banks that happen to be there. Take the lightest set that fits:

| The main parts are | Use | Download on Windows |
| --- | --- | --- |
| 80s game music, chip sounds | the built-in synths | about 180 MB |
| other electronic music: synths, pads, pulses | Surge XT | about 240 MB |
| one to three real instruments, the rest synths | one of the two above, plus only the banks those parts need (`--only`, and `--tier lite` for small, lossy copies) | the size above plus 10 to 100 MB for each lite bank |
| mostly real instruments | full banks, named one by one | 60 to 340 MB for most full banks |

The sizes come from the library's own lists at v0.16.1. We rendered music with the built-in synths and with five full banks; Surge XT and the lite copies were not run.

- Before anything is downloaded, give the lead this line, filled in, and the licences. Ask once for the whole set:
  `Total download: __ MB = base __ + <set> __ + <set> __; smaller choice: __ MB`
- **The built-in synths alone sound like an 80s home computer or games console, whatever the genre.** The maintainer heard that in a hip hop beat and in a pop piece, and called the quality good. Use them when that sound is wanted: a retro game, pixel art, an 80s scene. Start from [this finished score](../examples/eighties-game-music.py). Choose them for that sound, not as the cheap way to any other sound.
- Never play a real instrument's part on a synth to save a download: change the style or fetch the bank.
- Most built-in synth sounds are mono. Give a pad two different halves, one on each side, and measure the width of the render.

## Open in the library

| When | Page |
| --- | --- |
| Always | `SKILL.md`, all of it, then the page for the kind of job: `film-score.md`, `game-music.md`, `scene-music.md`, `piano-and-chamber.md`, `electronic.md` or `beats.md` |
| Choosing instruments | `soundbank-presets.md` |
| A large cast | `orchestration.md` |
| Writing the score | `compose-helpers.md` and the `schema*.md` pages: look up, do not read through |

## Before you hand it over

- Run `studio.py review` before the first render and fix what it finds. Answer a question about the plan **in the music**. Never take a promise out of the plan to make the question go away.
- Give the lead the whole piece, alone, before effects are mixed on top. Say that nobody has listened to it yet. Measurements find faults; they do not show that the music is good.
- Write the music to a file, whatever makes the film. HyperFrames mixes audio files only, not sound made live in the page. Its own sound page advises against music in code; that advice is for a film without a sound designer.
