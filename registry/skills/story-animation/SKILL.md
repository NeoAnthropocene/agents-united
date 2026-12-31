---
name: story-animation
description: "Use when making a short animated story with characters: several shots, 10 to 60 seconds, drawn, clay, paper, toy or print look, made with local models or with code on the user's own computer. Trigger phrases: short animation, animated story, cartoon clip, character film, storyboard into film, picture book film, mascot story, animation style. Skip product films and UI motion (motion-design-direction), a single clip from one picture (generative-media-prompting), and any hosted or paid generator."
metadata:
  author: agents-universe
  version: "1.0.0"
  license: Apache-2.0
---

# Story Animation

## Overview & Purpose
Make a short animated story in which the same characters live through several shots and something changes for them. Everything runs on the user's computer: local models, code, or both. The order is fixed: story, characters, place, one picture for each shot, the user's yes, and only then clips. Pictures are quick to repair; clips are not. This Skill is our own work under [Apache-2.0](LICENSE).

## Execution Triggers
Use for a story with a character, for a mascot film, for a picture book that should move, or when the user asks for "an animation" and means figures that act. For one clip, a product film or moving type, hand over to the Skill named in the description.

## Input/Output Requirements
- **In:** what the film should say or sell, where it is shown (shape and length), who is in it, and an idea of the look. Ask only for what is missing, in one message.
- **Out:** the filled story sheet, character sheets, the empty place, one approved picture for each shot, the film, and a record of model, licence, seed and seconds for each picture and clip.

With a crew sheet (`media/crew.json`), the shots, times, sounds and words live there: fill that one, do not keep a second list, and let this Skill rule the pictures. Without a crew sheet, copy [the story sheet](assets/story-sheet.md) into the project.

## Step-by-Step Runbook
1. **Story.** Read [the story page](references/story.md). Write the story in three sentences, then one line for each shot on the sheet. The turn must be clear without words. A filled [worked example](examples/the-warm-light.md) shows one.
2. **Look.** Choose with the user from [the styles](references/styles/index.md), each with words for figures and places. For a look that is not there, take a card of `creative-direction` and write the figures part yourself.
3. **Models or code.** Read [the code page](references/code.md). It says which stories code can draw well. Walking people, hands that hold things and acting faces go to the models.
4. **Characters, then the empty place, then one picture for each shot**, by [the pictures page](references/pictures.md). Each shot is made from the same fixed words, or as one edit of the place and the sheets. Nothing is copied from the shot before.
5. **Show all the pictures together**, in order, each with its time and one line. Wait for the user's yes before any clip, and repair the named pictures only. The user may waive this stop ("do not ask me, make all of it"): show the pictures all the same, write the waiver on the sheet, and go on.
6. **A small test.** Make the hardest shot first, small. Look at it before you make the rest, by [the film page](references/film.md).
7. **All clips, then the cut.** One clip for each shot, and the best part of each. One unbroken action, such as a pour or a dance, goes into one take. Lay one piece of music and the sounds over the finished cut, not into each clip.
8. **Check** two frames of every second against the sheet, then watch it whole, at full speed.
9. **Hand over** the film, the pictures and the record. Say what nobody has checked.

## Code & Config Exemplars
One shot on the sheet:

| Shot | From to | In the shot | Not in the shot | Happens | What changes |
|---|---|---|---|---|---|
| 4 | 4.5 to 5.75 | Stub, Pip | Child | A gust from the left | The flame bends right; both look left |

The words for its picture have five parts, in this order: the look of the style page, who is there and how each one stands now, the place, camera and light, and what must not be in it.

## Edge Cases & Error Recovery
- **The figure is frozen while things move round it.** The end picture kept the face and body as they were. Make a new end picture in which the whole body has changed.
- **The character drifts.** Go back to the sheet, not to the last good clip. Repeat the two or three marks of the sheet in the words of every shot.
- **The user refuses a picture.** Repair that one. If they refuse the look, stop and choose another style with one test picture before you redo eight.
- **No graphics card or no models.** Offer the film in code, when the story suits it, or the story sheet and drawn pictures as the result. Never switch to a hosted service in silence.
- **Anti-patterns:** a story of several beats pressed into one take; clips made before the pictures are approved; every shot cut from one start picture; small words inside the clip; "in the style of" a person, studio or film.

## Verification Checklist
- [ ] The story reads without sound, and the turn was prepared in an earlier shot.
- [ ] Evidence for each character: the sheet beside the figure in every shot.
- [ ] The user said yes to the pictures or waived it; their words and the date are on the sheet.
- [ ] Two frames a second were compared with "in the shot", "not in the shot" and "what changes".
- [ ] Each model's licence covers this use and this country, and is written down.
- [ ] Watching, listening and technical checks are reported apart, with who did each.
