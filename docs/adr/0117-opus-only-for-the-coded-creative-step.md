# ADR 0117: Opus for the poster drawn in code, not for the whole role

- **Status**: Accepted for the poster drawn in code, rejected for film, 3D and coded music, 2026-12-24, after the blind test below. Proposed 2026-12-23. Work package 3 of [Plan 059](../../plans/059-creative-follow-ups.md).
- **Asked for by**: the maintainer, 2026-12-23, with the request to challenge the idea.
- **Amends**: [ADR 0018](0018-claude-code-projection-architecture.md), which runs leads on Opus and specialists on Sonnet.

## Decision

1. The role files of the creatives stay on Sonnet at medium effort.
2. When an accepted job is a poster drawn in code, the lead starts the creative designer with `model: opus` and `effort: low` on that `Agent` call, and says so in one line. This holds for the two leads that have such a role: `orchestrator-digital-agency` and `orchestrator-marketing`.
3. Film, 3D scenes and coded music stay on Sonnet, and so does everything else that the creatives do.
4. The user can switch it off, or ask for Opus elsewhere.

This replaces the wider proposal further down, which is kept as it was written before the test.

## The idea

Run the four creatives (3D, motion, sound and image) on Opus 5.6, with the lead choosing low to high effort for each job.

## What speaks against doing it for the whole role

1. **Most of a creative's work is not creative.** It reads the brief, runs `creative-tech-triage`, starts downloads, waits for renders, checks files and reports. Opus would do all of that at a higher price, with no visible gain.
2. **The gain differs by craft.** Motion and 3D write much code by hand. The image designer does so for posters and vector work. The sound designer mostly runs models and mixers, and only coded music is written by hand.
3. **A stronger model has not fixed our known faults.** The first long HyperFrames film was made with Opus 5.5 at medium effort. It still took three rounds ([Plan 054](../../plans/054-creative-designer-code-path.md)). What helped was better guidance.
4. **It uses up the user's limit.** Several creatives often work at the same time.
5. **We have no comparison.** No past test put the same creative brief on both models.

## What speaks for it

Composition, timing and code for a picture that the model cannot see while it writes are hard. This is where a stronger model may show, and one bad round costs more than the better model does.

## What the host allows

- A lead can name a model for one call: `opus`, `sonnet`, `haiku` or `fable`. It cannot name an exact version, so "Opus 5.6" is whatever `opus` means that day.
- The `Agent` tool also has an `effort` setting since Claude Code 2.1.292. Both settings reach an ordinary subagent and a named teammate, read from the records of the host on 2026-12-24 with Claude Code 2.1.358.
- So no role file has to change. `src/core/native-repository-rules.ts` requires Sonnet at medium effort for every specialist, and that rule can stay.

## Proposed decision, before the test

1. The four role files stay on Sonnet at medium effort.
2. When a job has a **coded creative step** (a poster, a film, a 3D scene or music written as code), the lead starts that step with `model: opus`. Choosing tools, running models, rendering, checking and reporting stay on Sonnet.
3. Effort: low for one simple piece, medium for several scenes or parts, high only after a round has failed on quality. The lead names its choice in one line.
4. The user can switch it off, or ask for Opus everywhere.

This is adopted only for the crafts where the test below shows a gain.

## The test

| | |
|---|---|
| Pieces | A poster in code, a 15-second HyperFrames film, a 3D scene in Three.js, a 30-second piece of coded music |
| Versions of each | Sonnet at medium, Opus at low, Opus at medium |
| Kept equal | Brief, Skills, project folder and number of rounds (one) |
| Judge | The maintainer, blind, with the order mixed. No AI judge decides, because AI judges and the maintainer have disagreed on posters before |
| Measured beside it | Tokens used, time, and faults found by our own checks |

**Rule, fixed before the test:** a craft gets Opus when the maintainer prefers an Opus version over the Sonnet one and calls the difference worth it after seeing both usage figures. If low and medium effort look equal, low wins. A craft with "no difference" stays on Sonnet.

**Limit of the test:** one piece per craft and version. It shows a clear difference or none. It proves nothing about small ones.

## The result, 2026-12-24

Twelve pieces, one round each. Every run had the right model and effort on every line of its record. The maintainer put them in order without knowing the versions.

| Craft | First | Second | Third | By the rule |
|---|---|---|---|---|
| Poster | Opus low | Sonnet medium | Opus medium | **Opus low** ("Worth it", after seeing the usage) |
| 3D scene | Sonnet medium | Opus medium | Opus low | Sonnet |
| Film, 15 seconds | Sonnet medium | Opus low | Opus medium | Sonnet |
| Music, 30 seconds | Sonnet medium | the two Opus versions, equal | | Sonnet |

The poster was decided by "picture idea and style". The 3D scenes looked alike in quality to the maintainer; mood and lighting set the order. The maintainer would use the first poster, the first 3D scene and the first film as they are, but not the first piece of music: "The music option needs some more improvements." So Sonnet stays for music because no Opus version was preferred, not because the music was good enough. Later that day the same piece was fitted to the film, by Sonnet at medium effort, and the maintainer called it "usable for coded music".

| Craft | Sonnet medium | Opus low | Opus medium |
|---|---|---|---|
| Poster | 21,400 tokens, 2.7 min | 22,900 tokens, 3.6 min | 38,700 tokens, 8.4 min |
| 3D scene | 40,400 tokens, 5.2 min | 49,800 tokens, 9.6 min | 70,100 tokens, 10.9 min |
| Film | 45,800 tokens, 7.8 min | 62,600 tokens, 24.5 min | 60,800 tokens, 17.5 min |
| Music | 24,100 tokens, 14.9 min | 34,500 tokens, 8.2 min | 27,800 tokens, 6.2 min |

Tokens are those that the worker wrote. The worker also rendered and checked its own piece, so the figures cover the whole piece and not only the code. The share of the limit per version could not be measured, because the versions of a craft ran at the same time.

Our own checks found no fault that stopped a piece from being used. The Sonnet poster had a headline close to both edges and a stray spike on one hand, the poster of Opus at medium had a few bright spots behind one line, and the Sonnet music was almost silent for its last 2.6 seconds.

**What it does not show.** One piece per version is a hint, not proof. More effort never made Opus the first choice; only in the 3D scene did medium effort come before low. That too rests on one piece each. A poster of several formats, a second round, and other briefs were not tested.

## Consequences

The better model goes to the one craft where the maintainer saw a gain, for about 7% more written tokens in the test. An Opus token normally weighs more on the user's limit than a Sonnet token. The lead gets one more decision per poster. When the models change, the test can be repeated with the same rule.
