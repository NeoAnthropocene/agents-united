# Keep a film the same from shot to shot

For whoever writes the prompt of a picture or a clip, with any video model. One shot, or one long take, needs none of this. **[H3]** marks what we measured, on MiniMax H3 only. The rest is craft and not measured.

## The order of work

1. **People.** One portrait each, and one description: age, build, face, hair, one mark, every piece of clothing.
2. **Places.** One picture of the empty place, before any clip. Name three or four fixed things and where they stand: bench, lamp, window, door. Another angle gets a second picture, made from the first.
3. **Things that return.** One picture on a plain ground, and one description: shape, colour, parts, and which part is on which side.
4. **Shots.** Only now write what happens.
5. **Look** at every clip before the next step.

Give the model the pictures of the people, the place and the thing in every shot that shows them. **[H3]** Pictures of place and thing cut the clips with a wrong place or a wrong radio from 11 of 12 to 3 of 12. Good words alone did not (12 to 11). Four or five pictures cost about 15 to 25 percent more time and did no harm in four clips; with nine, one of two clips had threads of light in the room. When not everything fits, leave out small things first, then what is hardly seen in this shot. That order is our advice.

## Copied word for word

The description of each person, place and thing, and the line for light and style. The crew sheet holds them, and `crew.mjs orders` prints them the same every time. Never shorten them to "the radio" or "the same room", and never say a thing in other words. New in each shot are only the camera, the spots, the glances and the action.

Two exceptions:

- **A close shot names only the clothes that the frame shows.** **[H3]** With jeans and boots in the text, a knee or a boot lay on the bench in 4 of 6 close shots; without them in 0 of 6.
- **The description of a place names no camera.** "Seen from the front" fights with every other angle. And write "the camera stays still", not "on a tripod": in 2 of 6 clips a small tripod stood on the bench. **[H3]**

## The camera, a spot and a glance

- **Camera:** where it stands and what it faces. "In front of the workbench, facing the shelves, so the window is on the left." Left and right are always those of the picture. The camera stays on this side of the people in the next shot.
- **Spot:** by a fixed thing of the place, and by the other person. "Behind the left end of the workbench, beside the green lamp, an arm's length from the man."
- **Body:** which way it is turned. "Her body turned to the man."
- **Glance:** at whom or at what, as something to do. "Keeps her lowered eyes on the dial." Do not write "not into the camera": say where the eyes are. For somebody who leaves the picture, name the edge. **[H3]** With glances written this way 1 of 12 clips had a wrong one, before 6 of 12. The pictures made no difference here.

## One bad and one good example

From our story of a woman who repairs a radio. The bad one is what we wrote first.

> **Bad:** She stands in the open door and lifts one hand. He walks away with the radio under his arm.

She looked into the camera and waved past him, he carried a second case, and the shop had another front in every clip. The text does not say to whom she waves, which radio it is or what the shop looks like.

> **Good:** The camera is fixed across the street and faces the shop front, so the door is on the left and the wide window on the right. The woman stands on the stone step in the open door, her body and her face turned to the right edge of the frame; she looks at the man who walks away and waves to him with her raised right hand. The man walks along the window toward the right edge, his back to her, his eyes on the street ahead, the radio under his left arm, his right hand empty.

Before it stand the full descriptions of the woman, the man, the radio and the street, each with the number of its picture.

## What to look at in the finished clips

Put a frame from the start, the middle and the end of each clip beside the first shot.

- **Place:** the same fixed things on the same side? **Thing:** the same shape and parts, and only one of it?
- **Spot and glance:** where the sheet says? Does anybody look at us?
- **People:** clothes, hair, the mark; hands and legs; nobody twice.
- **The end:** **[H3]** three of 36 clips cut to a portrait after about three and a half of five seconds. `clip-check.mjs` of the Skill `audiovisual-review` stopped two and asked us to look at the third. Shorten such a clip or make it again with another seed.

A clip with a fault is made again. Do not mend it by changing the description: then all other shots are wrong.
