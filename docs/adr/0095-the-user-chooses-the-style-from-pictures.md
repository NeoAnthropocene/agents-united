# ADR 0095: The user chooses the style of a piece from pictures

- **Status**: Accepted, 2026-12-15. The maintainer asked why the creatives' work looks generic, judged two poster comparisons, and then told the AI session to rebuild the step in this form. Points 1, 2, 3 and 5 are changed by [ADR 0097](0097-the-picture-idea-comes-before-the-style.md): the user now chooses a picture idea, and the style serves it.
- **Written by**: an AI session (the team lead of Plan 054).
- **Builds on**: [ADR 0092](0092-creative-peers-share-one-capability-map.md) (the brief is the place that creatives reliably read) and the [research note](../research/2026-12-creative-libraries.md).

## Context

The research found no place in our files where anyone is asked to choose a look before a still picture is made. The first answer was a lead that drew three style cards by chance, chose one itself, and pasted the whole card into the brief. Two comparisons on posters tested it (Plan 054, CODE-9; three posters in each set, one brief each, one model):

| Comparison | Maintainer | Codex, without labels |
| --- | --- | --- |
| The lead chooses alone | Preferred the set **without** the step, without labels: less generic, better typography and positions | Set without the step: less generic. Set with it: better made. Pairs 4 to 5 |
| The maintainer chooses the style from six pictures | Preferred one poster **with** the chosen style, knowing the style | Set with the choice: less generic. Set without it: better made, better typography, 8 of 9 pairs |

The poster that the maintainer preferred came from the job in which the lead passed on only the name of the style and one sentence. The jobs that passed on the whole card gave the posters that nobody preferred.

## Decision

1. **The user chooses, never the lead.** The Skill `creative-direction` holds 30 styles for pictures and films, each with an example picture. The lead marks those that suit the brief, a script takes three from different families, and the user chooses from the pictures, takes another style from the gallery, or takes none.
2. **Without a choice nothing changes.** When the user said to ask nothing, cannot be asked or wants no style, the brief has no `Direction` line and the work goes on as before.
3. **One line goes into the brief**: the name of the style, one sentence on what it means for this subject, and that approved content stays. The rest of the card stays in the gallery.
4. **The gallery is a page in the repository** and ships with the Skill. Every picture shows the same watering can, words and colours, so that only the style differs. All are our own drawings. The page starts from what the user wants to say, shows every picture with its name, and folds the notes for the designer away. The page is generated from the index, and a test fails when the two differ.
5. **The project remembers** offers and choices in `media/direction/ledger.json`. A style that another piece has is not offered again while others are left.
6. **The lead orders an expected asset** from its owner instead of suggesting it, and sends a weakness that it can name back once.
7. **Outside style libraries stay out.** They were to come in only after a clear gain, and there is none yet.

Left out on purpose: the cards for sound and for 3D scenes of the first version. They had no examples and were never tested.

## Consequences

- One more question to the user for each visible piece, and none in jobs that run without the user.
- The Skill grows by 30 small pictures.
- The script writes one file inside the project, refuses links and a damaged ledger, opens no network and needs no package.
- The support is thin: one preferred poster, by a judge who knew the style. The other judge preferred the work without the step. Whether users are happier with work in a style that they chose is to be watched in real jobs.
