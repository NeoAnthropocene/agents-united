# ADR 0121: Places and things that return in a film have one picture and one description

- **Status**: Accepted, 2026-12-24. Follow-up to work package 5 of [Plan 059](../../plans/059-creative-follow-ups.md).
- **Asked for by**: the maintainer, 2026-12-24, after watching the story film of [ADR 0118](0118-film-method-from-mumpitz-studio.md): "they should also give the reference of the places (background) if you want to keep the scenes consistent. Characters should be defined carefully where they will be placed. The prompting should also have a guide to keep the consistency."
- **Builds on**: [ADR 0106](0106-the-creatives-share-one-crew-sheet.md) (the crew sheet) and ADR 0118 (people in the crew sheet).

## Context

In the story film only the two people had a picture. The workshop and the radio had words, and the radio in three wordings. It was another radio from shot to shot, a second case appeared in the last shot, both people looked into the camera once, and the woman waved past the man.

## Decision

1. **`places` and `things` are rows of the crew sheet**, beside the people: one description, one picture. The check refuses a place or thing that returns after a cut and has no description, or no picture when a video model makes the film. The picture must reach the maker of the clips.
2. **A place has one picture per view.** The first shows it whole. A close shot or another angle takes a row of `views` (`id`, `what`, `from`), and the screen names it in `view`. The check refuses a view that is not made from the first picture, and gives a note when a close shot points to the wide one. The orders give each shot the picture of its view and ask for more than one take of a close shot with a person.
3. **Each person has a spot, a direction and a glance** (`spot`, `turned`, `looks`), and each screen says where the camera stands (`camera`). The glance is required. A missing spot or camera is only a note, because the test did not show that they help. A spot that jumps from the left end to the right end between two neighbouring shots in one place needs a reason in `crosses`.
4. **The orders print the same full words for every shot**, and tell the maker of a picture whether it is a reference, shown alone, or the start picture of the film.
5. **One page for the makers**: [film-consistency.md](../../registry/skills/workflow-creative-production/references/film-consistency.md). It is written for any video model and marks what was measured on H3 only. It lies with the crew Skill, because two marketing Bundles have that Skill and not `generative-media-prompting`.
6. **A film by one creative gets the same rule.** Without a second craft the lead writes no crew sheet. So both digital-agency leads have a line for the brief, "Film with a cut", that sends the maker to the page and asks for the pictures first. The passage on films with several shots in `local-scenarios.md` says it too, also for a model that takes only a start picture.
7. **Nobody is asked for more than the piece needs.** One shot, a film in one take ("One take" opens the video order), a film drawn in code and a piece where nothing returns need no rows. An older sheet without these fields gets a note, not a refusal.

## What was tested

2026-12-24, one 16 GB card, ComfyUI 0.49.0, MiniMax H3 with references, 8 steps, 1344 x 768, 124 frames. Four shots of the story (three in the workshop, one in the street), three seeds each. The rule was written before the first clip.

- **Old:** the words of the story film, and the portraits.
- **Words:** new words with one full description of place and radio, spots, glances and the camera; the portraits only.
- **New:** the same new words, with one picture of the empty place and one of the radio beside the portraits.

Two workers counted all 36 clips under shuffled names, each alone, and were not told that there were three sets. A fault counts when both name it. Each set was compared with its own first clip.

| Clips of 12 with a fault | Old | Words | New |
|---|---|---|---|
| Another place | 10 | 10 | 2 |
| Another radio, or a second one | 11 | 9 | 1 |
| Place or radio | 12 | 11 | 3 |
| Wrong spot for the story | 0 | 0 | 1 |
| Wrong glance | 6 | 1 | 1 |
| People: clothes, hair, body, a double | 1 | 1 | 0 |
| **No fault in place, radio, spot and glance** | **0** | **1** | **8** |

- The rule for the whole asked for 4 more clips without a fault and no more faults in the people. It is met: 8 more.
- The rule for the pictures as a fixed step asked for 4 fewer faulty clips than words alone. It is met: 8 fewer.
- **What helps where:** the pictures keep the place and the thing. The words keep the glance. Nothing shows that the new spots help: the old words had the people at the right place already.
- The workers differed in 4 of 180 answers. With either count alone, both rules are met.

**What the count did not ask: the size of the shot.** Found afterwards by the session that leads the plan. With the place picture, the camera stays where that picture was taken. Shot 2 was ordered as a medium close-up; in two of three new clips she is small, in the frame down to the floor under the bench. Shot 4 has the same view as shot 2. The old close shots were real ones. So a part of the good result for the place comes from one repeated view.

**One place picture per view.** The remedy, tested the same day with its own rule: for shot 2 an enlarged crop of the first picture, for shot 4 a picture from the right end of the bench that H3 made from the first one (one of four tries only repeated the old view). Six clips, shuffled with the six earlier ones; two workers, each alone, wrote down the size, the angle and the faults.

| Clips of 6 (shots 2 and 4) | One wide picture | One picture per view |
|---|---|---|
| Shot 2 as a medium close-up | 0 of 3 | 3 of 3 |
| Shot 4 from the right end | not ordered | 3 of 3 |
| Another place or radio | 2 | 2 |
| Fault in the people | 0 | 2 |

The rule asked for at least 5 with the right view and at most 1 with another place or radio. The first half is met, the second is not. The faults: a radio of another shape, a second lamp, a stranger behind the bench, the woman twice. In the first count, the same two shots with words alone had another place or radio in 6 of 6. So this first round missed its rule by one clip.

**The last round**, the same two shots with six new seeds each, one picture per view, and the words that the orders now ask for: only the clothes in the frame, "the camera stays still", a place text that names no camera, and one line on how many people are in the frame. The rule and what follows from each result were written before the first clip.

| Clips of 12 (shots 2 and 4) | Allowed | Counted |
|---|---|---|
| View as ordered | at least 10 | 12 |
| Another place or radio | at most 2 | 0 |
| Fault in the people | at most 2 | 2 |

All three hold, with either worker's count alone too. Both faults are the woman standing there twice, both in the close shot: 2 of 6. The line "One person is in the frame" did not prevent it.

**Pictures per shot.** The maker allows nine. Two seeds each: 2 pictures took 163 seconds, 4 took 188, 5 took 202, 9 took 264. With 4 and 5 no harm was seen; with 9, one of two clips had threads of light in the room.

**Seen by the lead afterwards, not part of the count.** The exact ordered spot was kept in 10 of 12 new clips: once the lamp stood on another bench, once the door was closed. Three of 36 clips (two new, one old) cut to a portrait near the end; the clip check stopped two and asked for a look at the third.

**Clothes in a close shot.** With the full clothes text, a knee or a boot lay on the bench in 4 of 6 close shots (3 of 3 in Old, 1 of 3 in New). The same six, made again without "jeans" and "boots" in the words, had none. Counted by the lead, not blind. The orders now say that a close shot names only the clothes in the frame. In two of these six, a small camera tripod stood on the bench, because the text said "fixed on a tripod".

## Live checks on Claude

2026-12-24, the installed digital-agency team, one prompt: a 10-second film, a woman in her kitchen, a red teapot, a wide shot, a cut, a closer shot. The prompt named no pictures and no references. Each run had a budget cap.

1. **Not passed.** One creative made all of it, so there was no crew sheet, and nobody opened the page. There was a start picture for each shot, but none of the empty kitchen or of the teapot alone. The spout changed sides twice; the prompts of the clips had not named its direction. This run is the reason for point 6 of the decision.
2. **Passed**, the same prompt in a fresh project after that change. The pictures of the woman, the empty kitchen, the teapot and a second view of the kitchen came first, then one start picture per shot, then the clips (LTX 2.5). In the frames we looked at, woman, clothes, kitchen, teapot and the direction of the spout stay the same over the cut. The first version of the second shot had the teapot at twice its size and was made again.

**A fault left in both films**, found by the session that leads the plan: the second shot does not go on from the end of the first. She sets the teapot down to the right of the cup, and after the cut it is to the left of it; in the second film she also stands before the cut and sits after it. The page and the passage in `local-scenarios.md` now say that a shot takes over how the last one ended, or that the order names the time left out. The script does not check it, and no new run was made for it.

One run each, no crew sheet in either, and nobody listened to the sound. The crew sheet itself with places, things and views is covered by tests, not by a live run.

## Limits

- Four shots, one story, one model, one card. A set was compared with itself: the count says that a place stays the same, not that it is a real place somebody has in a photo. For that, a picture is needed in any case.
- The last round changed the words and the seeds together. It does not say which of the words helped.
- The two shots of the last round are a medium close-up and one other angle. A tighter close-up, a moving camera and a view from behind were not tried.
- The order for leaving pictures out when not all fit is advice, not measured.
