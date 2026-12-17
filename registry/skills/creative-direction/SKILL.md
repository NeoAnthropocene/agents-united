---
name: creative-direction
description: "Use before a poster, ad, illustration or film is made, to let the user choose what the picture shows: three different picture ideas for the subject, each with an example style from a gallery of 30; trigger phrases: creative direction, art direction, give me ideas, choose a style, show me styles, what could it look like, it looks generic, all our posters look alike. Skip it when the user cannot be asked, for product interface work (frontend-design), and for resizing or exporting a finished design."
metadata:
  author: agents-united
  version: "1.0.0"
  license: MIT
---

# Creative Direction

## Overview & Purpose
Let the user choose the picture before anyone makes it. You think of three different picture ideas for this subject, give each the style that serves it, and the user makes one choice. The idea comes first and the style serves it. In our comparisons on posters, briefs that named only a style gave weak pictures, and rich pictures with a weak headline lost to simple ones.

## Execution Triggers
Use it once for a piece that someone will see, when the brief is clear and before the first drawing, and only when the user can be asked. The lead of a team uses it; a creative that talks to the user directly may use it too.

## Input/Output Requirements
Inputs: the brief (subject, message, audience, placement), the approved words, colours, fonts, picture idea and rights, and what the job may use (only code, a picture model, 3D, photos).

Output: the choice in `media/direction/ledger.json`, and the lines for the brief of everyone who works on the piece: `Picture:` and `Layout:` always, `Direction:` only when there is a style or a wish.

## Step-by-Step Runbook
1. **Think of the picture first, without the list.** Write three ideas, one or two sentences each, that say what people see: things, places, an action. "A spilled coffee has soaked a page; a clean copy stands beside it" is an idea. "Bold and modern" and "something is about to happen" are not. The three differ in what they show, not only in how. When the brief has an approved picture idea, all three stay inside it.
2. **Test each idea**, and replace one that fails:
   - A stranger gets the message within three seconds, and it does not say the opposite or make the audience look foolish.
   - One main subject, large, with room for the headline. Everything else could go.
   - The team can make it **well** with what the job allows. Drawn in code, hands, faces, crowds and heaps of single things go wrong first.
   - A number in the words stays true and easy to count in the picture.
   - It is not the first joke or symbol that everyone thinks of.
3. **Give each idea a style.** Run `list` and take the one style that makes this idea simpler or clearer, or `none`, which is just as good. A style that only adds things to the picture (scenery, a heap, effects) is the wrong one. Its `Less fit for` must not name this subject. The three styles come from different families.
4. **Run `offer`** with the three, your recommendation first. It checks them and prints each with its example picture.
5. **Ask one question.** Show the example pictures when the host can; otherwise give their paths. For each idea, the sentence and the name of its style. Say which one you recommend and why, and that the user may change one, take another style from the gallery, or leave it to you. Do not offer looks, 3D looks or movements: they are pages to browse, and a second choice made our work worse.
6. **Record the answer** with `pick --choice`. What the user adds in their own words (a material, a reference, "like our winter banner") goes into `--wish`; when it changes what people see, write the new sentence with `--picture` and repeat step 2. A user who named the picture or the style before you asked needs no offer: `pick` with `--picture`. When the user leaves it to you, add `--by lead`.
7. **Put the printed lines into every brief of the piece, word for word**, the 3D designer's and the film's included. Nothing else from this Skill goes into a brief.
8. **Look at the first proof, the 270 px copy first.** Ask in this order: is the headline read at once, and do the smaller lines have clear space and the same margin on every side? Is there one main subject, made with care, and does a stranger get the message? Is every colour approved, in small details too? Send it back once with the most serious fault; a layout fault comes before a detail. What is still weak goes into your report.

When nobody can be asked, do steps 1 and 2 and record your best idea with `pick --picture "<it>" --by lead`.

## Code & Config Exemplars
```text
node "${CLAUDE_SKILL_DIR}/scripts/offer-directions.mjs" list
node "${CLAUDE_SKILL_DIR}/scripts/offer-directions.mjs" offer --project "<absolute project folder>" --piece library-poster --idea "paper-layers | One desk lamp burns in a window of a dark street cut from stacked paper" --idea "unequal-halves | A thin strip of day above, a deep night below, and one reader awake in it" --idea "none | The moon is a reading lamp over a roof of open books"
node "${CLAUDE_SKILL_DIR}/scripts/offer-directions.mjs" pick --project "<absolute project folder>" --piece library-poster --choice 1
node "${CLAUDE_SKILL_DIR}/scripts/offer-directions.mjs" pick --project "<absolute project folder>" --piece library-poster --choice 1 --by lead
node "${CLAUDE_SKILL_DIR}/scripts/offer-directions.mjs" pick --project "<absolute project folder>" --piece spring-banner --picture "The winter banner with tulips in place of the snow" --wish "like our winter banner"
```
On other hosts replace `${CLAUDE_SKILL_DIR}` with the installed Skill root. `show --card <name>` prints one card, also a look or a movement that the user named; `list` and `show` write nothing. [The worked example](examples/worked-example.md) goes from a brief to the finished lines.

Anti-patterns, each with its reason:
- **Starting from the list of styles.** Then the style takes the place of the idea, and the designer has to guess what to draw.
- **Three versions of one idea.** The user then chooses a colour, not a picture.
- **The same trick each time.** One word of the headline in another colour, everything centred: four of five trial posters had it. Let the idea decide the layout.
- **A style as an answer.** "Cross-section" is not a picture; "a cut through garden soil with the saved seeds below" is.
- **Copying the example picture.** It shows the style, not the layout. The watering can, its words and its colours stay in the gallery.

## Edge Cases & Error Recovery
- **The user names a look** such as clay or neon: `show` tells how it is best made. When the team cannot make it that way, or it says the opposite of the message (mended pottery for "nothing breaks"), say so in one sentence before you record it.
- **Strict brand rules**: they win. Nothing here changes the approved words, colours, fonts, picture idea or rights.
- **Sound and 3D objects** for a piece follow its lines and need no choice of their own.
- **The user changes the choice**: run `pick` again and tell everyone who works on the piece.
- **No shell**: take the styles from `references/directions.json`, write the lines yourself in the form of the worked example, and say that nothing was recorded.
- **The ledger is refused** (a link, damaged, another format): report the message and do not delete the file. A busy ledger only needs a second try; a lock that a stopped command left is named in the message.

## Verification Checklist
- [ ] Each idea says what people see, and the three differ.
- [ ] The record says who chose: the user, or `lead`.
- [ ] The headline and the subject read at once in the 270 px copy.
- [ ] Every brief of the piece has the same printed lines, and nothing else from this Skill.
- [ ] Approved words, colours, fonts, picture idea and rights are unchanged.

## References
- [The gallery](references/gallery.md): all 30 styles with an example picture each. Every text and picture in it was made for this Skill.
- To browse, not to offer: [looks](references/looks.md), [3D looks](references/spaces.md) and [movements](references/movements.md).
- The same as data: [styles](references/directions.json), [the other three pages](references/shelves.json).
- [Worked example](examples/worked-example.md).
