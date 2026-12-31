# Plan 058: Music composed in code

Status: **In progress.** Written 2026-12-19 by an AI session (Team SOUND). Decision: [ADR 0105](../docs/adr/0105-coded-music-has-one-guide-and-stands-beside-the-model.md). Number 057 is used by the creative crew plan.

Base: origin/dev `e7a7705d`. Branch: `creative/coded-music-guide`.

## Goal

The agency's sound designer makes coded music with depth, and reaches the right library and the right pages by itself. The maintainer's ears decide, not a measurement.

## Steps

| Step | State |
| --- | --- |
| Find out how the music of the two films was made and which guide the agent had | done |
| Move the two outside sound libraries to their latest checked releases | merged (#421) |
| Write a guide and compare four pieces blind | done; the guide lost, see the ADR |
| Cut the guide, put the lightest sounds first, add "code or a model" | done in this branch |
| Wire it: Skill, both role files, both leads, option card, catalog entry, tests | done in this branch |
| One live run: a fresh sound designer, another subject, an ordinary brief with the `Music` line, nothing that says the library is installed | passed with one gap: it named the base size and the size per sound set, not the total |
| The maintainer listens to that piece: flat, or with depth? | done: not flat, good for basic needs without singing or complex rhythms |

## The live run passes when

- the sound designer reaches the library and the pages for this kind of job by itself,
- names the size of the download, and
- asks before anything is fetched.

One run, no hidden second try. A fail is written into the pull request.

## Later, not in this plan

- Two or three tried scores as working code, with the audio kept outside the package, once the maintainer likes a coded piece.
- A guide for coded sound effects.
