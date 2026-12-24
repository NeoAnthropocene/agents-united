# ADR 0116: fframes as an external film library

- **Status**: Proposed, 2026-12-23. Nothing is built or installed. Work package 2 of [Plan 059](../../plans/059-creative-follow-ups.md).
- **Asked for by**: the maintainer, 2026-12-23.
- **Builds on**: [ADR 0098](0098-the-job-chooses-the-film-renderer.md) (the job chooses the renderer; HyperFrames is recommended first) and [ADR 0099](0099-hyperframes-follows-latest-after-a-security-check.md) (what a security check covers).

## Context

[fframes](https://github.com/dmtrKovalenko/fframes) renders video from Rust code. Each frame is an SVG picture, with shaders, 3D, captions and sound around it. The maintainer wants it in `creative-tech-triage`, and wants the motion designer to use it where it fits.

Read on 2026-12-23 in the repository:

| Fact | What it means for us |
|---|---|
| MIT licence, active, latest release v1.5.0 of 2026-12-16 | No licence question for the library itself |
| It ships its own Skill, `skills/fframes-video` | We can fetch it on demand at a fixed commit, as we do for HyperFrames |
| The maker says it is over 30 times faster than Remotion | The maker's own figure. We have not measured it, and it says nothing about HyperFrames |
| It needs the Rust toolchain. On Windows also LLVM and a separate FFmpeg build. The first build can take about 20 minutes where no ready-made parts exist | A much heavier setup than HyperFrames |
| The Windows FFmpeg build that its guide names is a GPL build | No effect on a finished film. It matters to someone who ships the program itself |
| Films are Rust and SVG, not HTML and CSS | HyperFrames blocks, GSAP and our film drivers cannot be reused |

## Proposed decision

1. **List it** in option C (external Skills) of the video stack, beside HyperFrames. Fetch its Skill from the repository at a fixed commit, never from the maker's website, which can change under us.
2. **HyperFrames stays first.** The motion designer proposes fframes only when at least one of these is true:
   - many versions of one film are needed, such as one per product, language or speaker;
   - the piece is long and built from data or sound: an audio picture, a podcast, captions over a long recording;
   - the piece is mostly shaders or vector drawing;
   - the project is already in Rust, or the user asks for it.
3. **Not for** a short simple piece, a film that reuses a web page's HTML and CSS, or a computer where the user does not want the toolchain.
4. **The question to the user** names what gets installed, how large it is and how long the first build takes, before any yes.
5. **Security check** before the pin, with one addition to ADR 0099: Rust packages run code while they are built. So the build scripts, the macros and the source of each ready-made download are read too.
6. **Package age.** The 14-day minimum stays. v1.5.0 passes it on 2026-12-30; before that, v1.4.4 of 2026-12-07 is the candidate.

## Open until the pilot

- Whether it builds on Windows with its guide, and the real download size and time.
- Whether the same short film is faster and at least as good as in HyperFrames.

If it does not build cleanly, or shows no gain in any of the four cases, it goes into the catalog's list of libraries that we looked at and do not offer, with the reason.

## Consequences

The motion designer gets a route for large series and long films. The catalog gets its first Rust source, and with it one more kind of package to check at every review.
