# ADR 0096: Three shelves: how a piece is built, what it is made of, how it moves

- **Status**: Proposed (2026-12-17). It extends ADR 0095. The poster test came back: looks did not help, so points 1 and 5 are replaced by [ADR 0097](0097-the-picture-idea-comes-before-the-style.md). The pages stay for browsing.

## Context

The style gallery serves pictures and films with the same 30 entries. The maintainer asked whether that is a good idea, and asked for more styles after the model of four public libraries.

What we found, from two read-only studies by Antigravity and our own look at the files:

- `lemo-opuscar` (99 styles) and `mg-styles-15` (15) mostly describe a material or an era, such as woodcut or neon. Our 30 entries mostly describe composition. The two can be combined freely.
- `motion-design-skill` describes time only: speed, overshoot, order, weight. None of that can be seen in a still picture, and one line "In a film" does not teach it.
- `openmontage` uses one style file for pictures and films. That keeps a campaign together, and its own notes warn that reuse of the same file makes pieces alike. Camera and cut live in separate guides there.
- Visual Atlas sorts 29,440 looks by mood, technique and influence. Its terms give no rights to the pictures.

## Decision

1. There is one gallery with three shelves, and the user chooses in this order: **build** (one, as today), **look** (one or none, for pictures and films), **movement** (one, only for films). The looks stand on two pages: flat ones (`looks.md`) and things in real space (`spaces.md`). The maintainer asked for separate lists for movement and 3D.
2. Each look names its best production route: code, picture model or real photo; a 3D look is a 3D scene.
3. A movement is shown by a moving example, with a still picture for people who switch movement off, and it has a line for sound.
   In every look the same watering can is the main subject: whole, large and not covered. Other things may only support the style. So the styles can be compared with each other.
4. Everything is our own: own words, own drawings, and examples from picture models on our own computer (Ideogram 4.6 and Z-Image Turbo). A style belongs to nobody, so any style may go into the gallery; the words and pictures of others are not copied. `openmontage` is AGPL, and the texts of `lemo-opuscar` are CC BY-NC.
5. The script `offer-directions.mjs` records a look (`--material`, flat or 3D) and a movement (`--movement`), and both stand in the `Direction` line of the brief. The Claude digital-agency lead offers two looks or none in the same question, and two movements for a film. The script still offers only the first shelf by itself.

## Consequences

- 30 builds, 66 flat looks, 14 3D looks and 20 movements give many combinations without hundreds of pictures. More choice can also make choosing harder, so the look may stay empty and the lead offers only two.
- Five entries of the first shelf (the family "Printed and handmade") are looks in truth. They stay until the poster test is over, because it uses them.
- The pictures add about 5.0 MB to the package.
- Not shown yet: that a look from this shelf makes a piece better.
- The looks from named traditions were made with a picture model and judged by us. A person from the tradition should look at them; the page says that script never comes from a picture model.
