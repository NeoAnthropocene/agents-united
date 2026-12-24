# ADR 0117: Opus for the coded creative step, not for the whole role

- **Status**: Proposed, 2026-12-23. A test decides. Work package 3 of [Plan 059](../../plans/059-creative-follow-ups.md).
- **Asked for by**: the maintainer, 2026-12-23, with the request to challenge the idea.
- **Would amend**: [ADR 0018](0018-claude-code-projection-architecture.md), which runs leads on Opus and specialists on Sonnet.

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
- The `Agent` tool also has an `effort` setting since Claude Code 2.1.292. Whether it works for a named teammate is not checked.
- So no role file has to change. `src/core/native-repository-rules.ts` requires Sonnet at medium effort for every specialist, and that rule can stay.

## Proposed decision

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

## Consequences

If it works, the better model goes where people see it, and the rest of the job costs what it does today. The lead gets one more decision per job. If no craft shows a gain, this record is closed as rejected, with the pictures and films as evidence.
