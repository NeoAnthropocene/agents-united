---
name: creative-direction
description: "Use before a poster, ad, illustration, film, sound or 3D scene is made, to choose a look that is not the first one anyone would expect; trigger phrases: creative direction, art direction, it looks generic, all our posters look alike, give me three directions, choose a style. Skip it when the user already fixed the look, for product interface work (frontend-design), and for resizing or exporting a finished design."
metadata:
  author: agents-united
  version: "1.0.0"
  license: MIT
---

# Creative Direction

## Overview & Purpose
Choose how a piece is built before anyone makes it. A model that picks a look by taste picks the same one each time: the subject in the middle, calm light, a headline above it. Here a script deals three directions that differ in structure, one is chosen for a reason, and the project remembers it.

## Execution Triggers
Use it once for each piece, after the brief is clear and before the first drawing, render or note. The lead of a team uses it before it briefs the creatives; a creative that works alone, or got no `Direction` line, uses it itself.

## Input/Output Requirements
Inputs: the brief (subject, message, audience, placement), the approved words, colours, fonts, picture idea and rights, and any look that the user named.

Output: one entry in `media/direction/ledger.json` (the three dealt cards, the pick, the expected design, the reason) and one `Direction:` text for the brief of everyone who works on the piece.

## Step-by-Step Runbook
1. **Look for a fixed look.** When the user chose one of our cards, run `pick --card <id> --by user` without a deal (with `--expected` and `--reason`), copy the printed text into the brief and go to step 6. When the user named another style, a reference or an earlier piece to match, record it with `fixed`, put the printed line into the brief and go to step 6. Never deal against the user's wish; step 7 then checks the proof against the named look only.
2. **Write the expected design in one sentence**: the layout, light and mood that most designers would deliver for this brief. It is ruled out.
3. **Deal once** with the medium of the piece: `picture`, `film`, `sound` or `3d`. Stills and film share their cards, so a poster and its film use one card. For the sound of a film, deal `sound` after the picture is chosen and pick what fits it. A 3D object that goes into a picture follows the picture's card; deal `3d` only when the 3D scene is the piece.
4. **Choose one of the three.** When you are asking the user about this piece anyway, describe the three in one plain sentence each and let the user choose. Otherwise choose yourself: the card that says the most about this subject, not the one that comes closest to the expected design. Read each card against the brief: the approved picture idea must still be there.
5. **Record the pick** with `pick`, the expected design and the reason. Copy the printed `Direction:` text into every brief for this piece, whole and word for word, and add one sentence on what it means for this subject.
6. **Make it.** Follow `Compose` (or `Shape`) first; it carries the idea. Colour and type come second. Read `It goes wrong as` before you start and again before you deliver.
7. **Check the first proof, not the last one.** Put it beside the expected design. If the layout is the same, go back to step 6 once. Then ask: would it still work with a competitor's name on it? Say the answer in the report.

## Code & Config Exemplars
```text
node "${CLAUDE_SKILL_DIR}/scripts/deal-directions.mjs" deal --project "<absolute project folder>" --piece autumn-poster --medium picture
node "${CLAUDE_SKILL_DIR}/scripts/deal-directions.mjs" pick --project "<absolute project folder>" --piece autumn-poster --medium picture --card just-before --expected "the button centred on the cloth, headline above it" --reason "a falling button tells of wear and repair"
node "${CLAUDE_SKILL_DIR}/scripts/deal-directions.mjs" fixed --project "<absolute project folder>" --piece autumn-poster --medium picture --look "like our winter poster"
```
On other hosts replace `${CLAUDE_SKILL_DIR}` with the installed Skill root. `--avoid <id,id>` leaves cards out that the brief or the brand forbids; `--redeal "<why none fits>"` deals three others, once. `show` and `list` only read. [The worked example](examples/worked-example.md) goes from a brief to a finished `Direction` text.

Anti-patterns, each with its reason:
- **Reading the whole index and choosing a favourite.** That is taste again, and it returns to the same few cards. Deal.
- **Choosing the mildest card, or softening a card until it is the expected design.** Then the step cost time and changed nothing.
- **Three versions of one layout in other colours.** Those are variants, not directions.
- **A card used as decoration around the old layout.** The card is the layout.
- **A card that pushes the approved picture idea into a corner.** Cloth that should fill the picture does not become a swatch between letters; let the card shape the cloth.

## Edge Cases & Error Recovery
- **Strict brand rules**: they win. A direction never changes the approved words, colours, fonts, picture idea or rights; it changes scale, crop, order, viewpoint, light and rhythm. Where a card's `Colour` or `Type` disagrees with the brand, keep the brand.
- **The approved picture idea leaves one layout only**: say so, record it with `fixed`, and spend the effort on execution.
- **A serious subject** (illness, death, danger, money trouble): leave out the cards that joke, with `--avoid`.
- **None of the three can be made** with the accepted route: `--redeal` with the reason. After the second deal choose, or ask the user.
- **No shell**: read `references/directions.json`, take one card each from three different families that do not come first to mind, and say in the report that nothing was dealt.
- **The piece has its direction already** (the brief names it, or the dealer says so): use it. Only the user changes it.
- **Small words on a card**: the card means a contrast in scale. The approved words stay readable at the size at which the piece is seen.
- **The ledger is refused** (a link, damaged, another format): report the message. Do not delete the file. A busy ledger only needs a second try.
- A named artist, studio or film in a brief is a hint about mood. Never copy a living maker's style or a recognisable work.

## Verification Checklist
- [ ] The expected design was written down before the deal.
- [ ] The pick is in `media/direction/ledger.json` with its reason, or the user's fixed look is.
- [ ] Every creative on the piece got the same `Direction` text.
- [ ] Approved words, colours, fonts, picture idea and rights are unchanged.
- [ ] The first proof was looked at beside the expected design, and the report says how they differ.

## References
- [The index](references/directions.json): 54 cards (30 for pictures and film, 12 for sound, 12 for 3D). Every text in it was written for this Skill.
- [Worked example](examples/worked-example.md).
