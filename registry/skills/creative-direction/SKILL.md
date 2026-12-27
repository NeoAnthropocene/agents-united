---
name: creative-direction
description: "Use before a poster, ad, illustration or film is made, to let the user choose what the picture shows: three different picture ideas. The lead may also use it when nobody can be asked. Trigger phrases: creative direction, art direction, give me ideas, choose a style, show me styles, what could it look like, it looks generic, all our posters look alike. Skip it for product interface work (frontend-design), and for resizing or exporting a finished design."
metadata:
  author: agents-universe
  version: "1.0.0"
  license: MIT
---

# Creative Direction

## Overview & Purpose
The user and the lead decide what people see. Each maker decides how.

## Execution Triggers
Once per piece that someone will see, before the first creative starts.

## Input/Output Requirements
Start from the brief, the audience and what the job can use. Keep the approved words, colours, fonts, picture idea and rights. The script records the choice in `media/direction/ledger.json` and prints lines for the briefs.

## Step-by-Step Runbook
1. **Think of the picture first, without the list.** Write three ideas, one or two sentences each, that say what people see: things, places, an action. "A spilled coffee has soaked a page; a clean copy stands beside it" is an idea. "Bold and modern" and "something is about to happen" are not. The three differ in what they show, not only in how. When the brief has an approved picture idea, all three stay inside it.
2. **Test each idea**, and replace one that fails:
   - A stranger gets the message within three seconds, and it does not say the opposite or make the audience look foolish.
   - One main subject, large, with room for the headline. Everything else could go.
   - The team can make it **well** with what the job allows. Drawn in code, hands, faces, crowds and heaps of single things go wrong first.
   - A number in the words stays true and easy to count in the picture.
   - It is not the first joke or symbol that everyone thinks of.
3. **Run `offer`** with the three sentences, your recommendation first. If nobody can be asked, go straight from step 2 to step 5.
4. **Ask one question.** Give the three sentences, which you recommend and why, and "You decide". The user may change one. Offer no style. If the user wants one, give the path of `references/gallery.md` and let them name it.
5. **Record** with `pick --choice` and say who chose: `--by user` when the user picked or changed an idea. "You decide" is not a choice. For a changed or given picture, test it as in step 2 and use `--picture`. Add `--card` only for a style the user named and `--wish` for their own words. When the user leaves it to you or nobody can be asked, record your best idea with `--by lead`. Without an offer, use `--picture`.
6. **Put each printed line word for word into the briefs it names**, and nothing else from this Skill. Every brief gets the picture. The maker checks the words at small size.
7. **Look at the first proof.** Does it show the picture? Does a stranger get the message? Is the one subject made with care? Is every colour approved? Send it back once with the most serious fault. Report what is still weak.

Two ideas alike? Run `list`, ask what the subject would be under two of its lines, and write a new sentence. Do not pass the style's name on.

## Code & Config Exemplars
```text
node "${CLAUDE_SKILL_DIR}/scripts/offer-directions.mjs" offer --project "<absolute project folder>" --piece library-poster --idea "One lamp burns in a window on a dark street" --idea "A reader wakes to the sunrise over an open book" --idea "The moon is a reading lamp over a roof of open books"
node "${CLAUDE_SKILL_DIR}/scripts/offer-directions.mjs" pick --project "<absolute project folder>" --piece library-poster --choice 1 --by user
node "${CLAUDE_SKILL_DIR}/scripts/offer-directions.mjs" pick --project "<absolute project folder>" --piece library-poster --picture "One lamp burns in a window on a dark street" --by lead
```
Use just one `pick` command. On other hosts replace `${CLAUDE_SKILL_DIR}` with the installed Skill root. See the [worked example](examples/worked-example.md).

## Edge Cases & Error Recovery
- The lead reads [the lines for the briefs](references/brief-lines.md) before the first brief of a picture change, music, a story, a ComfyUI job or a label, also when no direction is offered.
- A second offer needs `--again "<why>"`. After two, ask for the user's own words.
- If the choice changes, run `pick` again and tell the makers.
- Without a shell, use the worked example and say that nothing was recorded.
- If the ledger is busy, try again. Otherwise report the error and keep the file.

## Verification Checklist
- [ ] The record says who chose.
- [ ] Each brief has the lines meant for it, unchanged.

## References
- [Styles](references/gallery.md) for a user who asks for one.
- [Looks](references/looks.md) only for a user's wish. Most need a picture model. Say so in one sentence.
- [3D looks](references/spaces.md) and [movements](references/movements.md) only for a user's wish, and for people who browse.

Data for `list` and `show --card <id>` in [directions.json](references/directions.json) and [shelves.json](references/shelves.json).
