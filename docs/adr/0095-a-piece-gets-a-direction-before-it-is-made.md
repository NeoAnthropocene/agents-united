# ADR 0095: A piece gets a direction before it is made

- **Status**: Proposed, 2026-12-15. Built and tested, but the comparison did not support it (see Result). The maintainer asked why the creatives' work looks generic, read the research and said: build the direction step and the index, then test them.
- **Written by**: an AI session (the team lead of Plan 054).
- **Builds on**: [ADR 0092](0092-creative-peers-share-one-capability-map.md) (the brief is the place that creatives reliably read) and the [research note](../research/2026-12-creative-libraries.md).

## Context

The research found no place in our files where a creative is asked to choose a look before it makes a still picture: no field in the lead's brief, no review question, and examples that all teach one calm taste. In the live poster jobs of 2026-12-15 one brief gave much the same centred poster each time. That the gap causes the sameness is a guess; the evidence is one brief.

Five outside design Skills solve this the same way: a script or a clock deals the look, because a model that chooses by taste returns to the same few. Most of them also remember what was used.

## Decision

1. **A new Skill, `creative-direction`.** An index of 54 cards (30 for pictures and film, 12 for sound, 12 for 3D), each with an idea, a composition, a way to make it and the way it goes wrong. The text is our own. A dealer script offers three cards from three different families, so they differ in structure and not only in colour.
2. **The expected design is written down first** and ruled out. There is no long list of forbidden styles: the research found a warning that such lists make results duller.
3. **The lead chooses, once for each piece**, and writes it into a `Direction` line of every creative's brief. One choice in one place keeps a poster, its film and its 3D object together, and it is made where the user can be asked. A creative without such a line deals for itself. The Skill therefore also ships in the optional `agency-3d-production` Bundle, which works without the lead.
4. **The user's wish comes first.** A look that the user named is recorded and never dealt against. When the lead asks about the piece anyway, it offers the three directions.
5. **The project remembers.** `media/direction/ledger.json` holds deals, picks and reasons. A used card is not dealt again while others are left. The same piece gets the same three again, and one new deal with a reason, so nobody deals until the mildest card comes up.
6. **Approved content stays.** A direction never changes the approved words, colours, fonts, picture idea or rights.
7. **The first proof is compared with the expected design**, not only checked for size and contrast.
8. **Outside style libraries wait** until a comparison shows that this step helps.

## Consequences

- Every media job gets one more planning step: one Skill, two short script calls and a few lines of text.
- The script writes one file inside the project, refuses links and a damaged ledger, opens no network and needs no package.
- A card can be wrong for a subject. The lead may leave cards out, ask for one new deal, or record a fixed look.
- Different is not better. The comparison below confirms that.

## Result of the comparison

Six posters of one brief, three without the step and three with it, judged with the condition hidden (Plan 054, CODE-9). The maintainer and a model of another company both called the set **without** the step less generic. The maintainer also preferred its typography and object positions. The other model found the set with the step better made.

The lead picked the same quiet card in two of three jobs, so decision 1 did not prevent sameness: each project has its own ledger, and a new project starts with an empty one. The cards that were picked ask for small type. Three posters in each set and one brief are few, so this does not show that the idea cannot work. It does show no gain, and decision 8 therefore keeps the outside libraries out.

## Result of the second comparison

A new brief, and this time the maintainer chose the style from six example pictures. The maintainer then preferred one poster of the new set, knowing the style. Codex, without labels, preferred the old set in eight of nine pairs and called the new set less generic. The preferred poster came from the job that passed on only the name of the style and one sentence, not the card.

So there is some support for a user who chooses from pictures, and none so far for a lead that deals and chooses alone (decision 3) or for passing on the whole card word for word. The ADR stays proposed until those two parts are changed or tested again.
