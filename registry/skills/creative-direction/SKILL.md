---
name: creative-direction
description: "Use before a poster, ad, illustration or film is made, to let the user choose its style from example pictures: three styles that suit the brief, a gallery of all 30, and looks and movements to add; trigger phrases: creative direction, art direction, choose a style, show me styles, what could it look like, it looks generic, all our posters look alike. Skip it when the user already named the style or cannot be asked, for product interface work (frontend-design), and for resizing or exporting a finished design."
metadata:
  author: agents-united
  version: "1.0.0"
  license: MIT
---

# Creative Direction

## Overview & Purpose
Let the user choose the style of a piece before anyone makes it. You find the styles that suit the brief, a script offers three of them from different families, and the user chooses from pictures. The user can add one look (what the piece is made of, such as clay or neon) and, for a film, one movement. The choice goes into the brief as one line. You never choose a style for the user: in our comparison on posters, a lead that chose alone made the work no better.

## Execution Triggers
Use it once for a piece that someone will see, when the brief is clear and before the first drawing, and only when the user can be asked. The lead of a team uses it; a creative that talks to the user directly may use it too.

## Input/Output Requirements
Inputs: the brief (subject, message, audience, placement) and the approved words, colours, fonts, picture idea and rights.

Output: the user's choice in `media/direction/ledger.json`, and one `Direction:` line for the brief of everyone who works on the piece. Without a choice there is no line, and the work goes on as usual.

## Step-by-Step Runbook
1. **Check that there is something to ask.** The user named a style or a reference: go to step 5 and record it, also when no questions are allowed. Otherwise, when the user cannot be asked or said to ask nothing, stop here and brief as usual.
2. **Mark what suits.** Run `list` and take six to ten styles whose `Suits` fits this brief and whose `Less fit for` does not. Leave out what the approved content rules out: a real-looking object does not go with cut paper, and a serious subject does not go with a joke.
3. **Run `offer`** with these names. It takes three from different families and prints each with its picture and the path of the gallery.
4. **Ask once.** Show the three pictures when the host can show a picture or send a file; otherwise give their paths. Give one plain sentence for each on what it would mean for this subject, say which one you recommend and why, and name two more answers: any other style from the gallery, and no style. When the user wants three others, run `offer` again with `--again`, once.
   In the same message, ask for the look: take two that suit the brief from `list --shelf looks`, or from `list --shelf spaces` when the thing should stand in real space (glass, metal, a small world), show their pictures, and put "no look" first when the approved content already says how the piece is made. For a film, offer two movements from `list --shelf movements` the same way. Do not offer a look for a style of the family `print`: it is one already.
5. **Record the choice** with `pick`: `--card` for a style of the gallery, also one that was not offered, or `--look` for the user's own words. Add `--material` with the chosen look and `--movement` with the chosen movement, when there is one. `--meaning` is one sentence that says what the style means for this subject. When the user wanted no style, run `none`, so that nobody asks again.
6. **Put the printed line into every brief** for this piece, so that the poster, its film and its 3D object share one style. Do not add the rest of the card: in our comparison the best poster had the name and one sentence only.
7. **Look at the first proof.** Would the user recognise the chosen style beside its example picture? If not, send it back once and say what is missing. What is still weak after that goes into your report.

## Code & Config Exemplars
```text
node "${CLAUDE_SKILL_DIR}/scripts/offer-directions.mjs" list
node "${CLAUDE_SKILL_DIR}/scripts/offer-directions.mjs" offer --project "<absolute project folder>" --piece library-poster --suits unequal-halves,one-low-light,paper-layers,two-inks,through-the-hole,dark-shape-bright-air
node "${CLAUDE_SKILL_DIR}/scripts/offer-directions.mjs" pick --project "<absolute project folder>" --piece library-poster --card paper-layers --meaning "The lamp stands in a night of stacked paper sheets, and its light is the brightest sheet."
node "${CLAUDE_SKILL_DIR}/scripts/offer-directions.mjs" pick --project "<absolute project folder>" --piece tea-film --card the-long-line --material watercolour --movement draws-itself --meaning "One line of tea runs through the whole day."
node "${CLAUDE_SKILL_DIR}/scripts/offer-directions.mjs" pick --project "<absolute project folder>" --piece spring-banner --look "like our winter banner" --meaning "Same layout and type, spring colours."
```
On other hosts replace `${CLAUDE_SKILL_DIR}` with the installed Skill root. `show --card <name>` prints one style, look or movement; `list` and `show` write nothing. [The worked example](examples/worked-example.md) goes from a brief to a finished line.

Anti-patterns, each with its reason:
- **Choosing for the user**, because the user was slow or the job is small. Then the step costs time and gains nothing.
- **Offering your three favourites.** Mark what suits and let the script take three; otherwise the same few come back each time.
- **Describing the styles without pictures** when the pictures can be shown. People choose differently when they see them.
- **Copying the example picture.** It shows the style, not the layout. The watering can, its words and its colours stay in the gallery.

## Edge Cases & Error Recovery
- **The look and the tools disagree**: `pick` prints how the look is best made. When nobody on the team can make it that way, say so and let the user take another look, or none.
- **The style and the brief disagree** (the user chose cut paper, the brief asks for a real-looking object): tell the user in one sentence and ask which one wins.
- **Strict brand rules**: they win. A style never changes the approved words, colours, fonts, picture idea or rights.
- **Sound and 3D scenes on their own** have no styles here. Sound for a film and a 3D object for a picture follow the style of that piece.
- **The user changes the choice**: run `pick` again and tell everyone who works on the piece.
- **No shell**: choose three from different families in `references/directions.json` and name them with their pictures; write the line yourself as in step 5, and say that nothing was recorded.
- **The ledger is refused** (a link, damaged, another format): report the message and do not delete the file. A busy ledger only needs a second try; a lock that a stopped command left is named in the message.

## Verification Checklist
- [ ] The user made the choice, or there is no `Direction` line.
- [ ] The three came from the script, out of styles that suit the brief.
- [ ] The user saw the pictures, or got their paths.
- [ ] Every creative on the piece got the same line.
- [ ] Approved words, colours, fonts, picture idea and rights are unchanged.

## References
- [The gallery](references/gallery.md): all 30 styles with an example picture each. Every text and picture in it was made for this Skill.
- [The looks](references/looks.md), [the 3D looks](references/spaces.md) and [the movements](references/movements.md): what a piece is made of, and how a film moves.
- The same as data: [styles](references/directions.json), [looks, 3D looks and movements](references/shelves.json).
- [Worked example](examples/worked-example.md).
