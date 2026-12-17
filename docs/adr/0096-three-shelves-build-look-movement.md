# ADR 0096: Three shelves: how a piece is built, what it is made of, how it moves

- **Status**: Proposed (2026-12-17). It extends ADR 0095 and waits for the maintainer's word and for the poster test of ADR 0095.

## Context

The style gallery serves pictures and films with the same 30 entries. The maintainer asked whether that is a good idea, and asked for more styles after the model of four public libraries.

What we found, from two read-only studies by Antigravity and our own look at the files:

- `lemo-opuscar` (99 styles) and `mg-styles-15` (15) mostly describe a material or an era, such as woodcut or neon. Our 30 entries mostly describe composition. The two can be combined freely.
- `motion-design-skill` describes time only: speed, overshoot, order, weight. None of that can be seen in a still picture, and one line "In a film" does not teach it.
- `openmontage` uses one style file for pictures and films. That keeps a campaign together, and its own notes warn that reuse of the same file makes pieces alike. Camera and cut live in separate guides there.
- Visual Atlas sorts 29,440 looks by mood, technique and influence. Its terms give no rights to the pictures.

## Decision

1. There is one gallery with three shelves, and the user chooses in this order: **build** (one, as today), **look** (one or none, for pictures and films), **movement** (one, only for films).
2. Each look names its best production route: code, picture model, 3D scene or real photo.
3. A movement is shown by a moving example, with a still picture for people who switch movement off, and it has a line for sound.
4. Everything is our own: own words, own drawings, and examples from a picture model on our own computer. Nothing is copied from the libraries. `openmontage` is AGPL, and the texts of `lemo-opuscar` are CC BY-NC.
5. Not wired yet: the script `offer-directions.mjs`, the `Direction` line of the brief and the agents know only the first shelf. That comes after the poster test.

## Consequences

- 30 builds, 23 looks and 12 movements give many combinations without hundreds of pictures. More choice can also make choosing harder, so the look may stay empty and the script will keep offering three.
- Five entries of the first shelf (the family "Printed and handmade") are looks in truth. They stay until the poster test is over, because it uses them.
- The pictures add about 1.3 MB to the package.
- Not shown yet: that a look from this shelf makes a piece better.
