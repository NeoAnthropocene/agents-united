# Keep a film the same from shot to shot

For whoever writes the prompt of a picture or a clip, with any video model. One shot, or one long take, needs none of this. **[H3]** marks what we measured, on MiniMax H3 only. The rest is craft and not measured.

## The order of work

1. **People.** One portrait each, and one description: age, build, face, hair, one mark, every piece of clothing.
2. **Places.** One picture of the empty place, before any clip. Name three or four fixed things and where they stand: bench, lamp, window, door. **One picture per view:** a close shot and every other angle get their own, made from the first.
3. **Things that return.** One picture on a plain ground, and one description: shape, colour, parts, which part is on which side, and its size against a hand or the table. The picture shows no size: once a teapot came back twice as large.
4. **Shots.** Only now write what happens.
5. **Look** at every clip before the next step.

Give the model the pictures of the people, the place and the thing in every shot that shows them. **[H3]** Pictures of place and thing cut the clips with a wrong place or a wrong radio from 11 of 12 to 3 of 12. Good words alone did not (12 to 11). Four or five pictures per shot did no harm in four clips; with nine, one of two clips had a fault. When not everything fits, leave out small things first, then what is hardly seen.

A model that takes only a start picture gets one per shot: put the person and the thing into the picture of the place for this view with a picture editor, look at it, and make the clip from it.

**One picture per view.** **[H3]** The camera stays where the picture of the place was taken. With one wide picture 0 of 3 close shots had the ordered size; with a picture of their own 9 of 9, and another angle worked in 9 of 9. For a closer view, enlarge a crop of the first picture. For another angle, give the first picture to the model as the reference, make a few and compare: the same fixed things at the same places? One of our four only repeated the old view.

## Copied word for word

The description of each person, place and thing, and the line for light and style. The crew sheet holds them, and `crew.mjs orders` prints them the same every time. Never shorten them to "the radio" or "the same room", and never say a thing in other words. New in each shot are only the camera, the spots, the glances and the action.

Two exceptions:

- **A close shot names only the clothes that the frame shows.** **[H3]** With jeans and boots in the text, a knee or a boot lay on the bench in 4 of 6 close shots; without them in 0 of 6.
- **The description of a place names no camera.** "Seen from the front" fights with every other angle. And write "the camera stays still", not "on a tripod": in 2 of 6 clips a small tripod stood on the bench. **[H3]**

## The camera, a spot and a glance

- **How many people:** "One person is in the frame: the woman." Say who is there, not who is missing.
- **Camera:** where it stands and what it faces. "In front of the workbench, facing the shelves, so the window is on the left." Left and right are always those of the picture. The camera stays on this side of the people in the next shot.
- **Spot:** by a fixed thing of the place, and by the other person. "Behind the left end of the workbench, beside the green lamp, an arm's length from the man." The same for a thing: which part points to which edge of the frame. In a film of ours the prompts of the clips did not say it, and the spout of a teapot changed sides.
- **Body:** which way it is turned. "Her body turned to the man."
- **Glance:** at whom or at what, as something to do. "Keeps her lowered eyes on the dial." Do not write "not into the camera": say where the eyes are. For somebody who leaves the picture, name the edge. **[H3]** With glances written this way 1 of 12 clips had a wrong one, before 6 of 12. The pictures made no difference here.
- **Over the cut:** the start of a shot takes over how the last one ended, for each person (standing or seated, on which side) and each thing (where it stands, in whose hand). Or the cut leaves out time on purpose, and the order says so. In two films of ours a teapot was set down to the right of the cup and stood to the left of it after the cut.

## One bad and one good example

From our story of a woman who repairs a radio. The bad one is what we wrote first.

> **Bad:** She stands in the open door and lifts one hand. He walks away with the radio under his arm.

She waved past him, he carried a second case, and the shop had another front in every clip. The text does not say to whom she waves, which radio it is or what the shop looks like.

> **Good:** The camera is fixed across the street and faces the shop front, so the door is on the left and the wide window on the right. The woman stands on the stone step in the open door, her body and her face turned to the right edge of the frame; she looks at the man who walks away and waves to him with her raised right hand. The man walks along the window toward the right edge, his back to her, his eyes on the street ahead, the radio under his left arm, his right hand empty.

Before it stand the full descriptions of the woman, the man, the radio and the street, each with the number of its picture.

## What to look at in the finished clips

Put a frame from the start, the middle and the end of each clip beside the first shot.

- **Place:** the same fixed things on the same side, and no second lamp? **Thing:** the same shape and parts, and only one of it?
- **Over the cut:** put the last frame of each shot beside the first frame of the next. Does everybody and everything go on from there?
- **Spot and glance:** where the sheet says? Does anybody look at us?
- **People:** count them. Clothes, hair, the mark; hands and legs; a stranger, a loose arm or leg. **[H3]** The woman stood there twice in 2 of 6 close shots, although the text said "One person is in the frame". So plan more than one take of each close shot.
- **The end:** **[H3]** three of 36 clips cut to a portrait after about three and a half of five seconds. `clip-check.mjs` of the Skill `audiovisual-review` finds most of them. Shorten such a clip or make it again with another seed.

A clip with a fault is made again. Do not mend it by changing the description: then all other shots are wrong.
