# Film lessons for every route

Read this before you write scene code in Native, HyperFrames or Remotion. The lessons come from two 45-second test films of the same story (five scenes, captions, people drawn in code): HyperFrames on 2026-12-17 and Remotion on 2026-12-18. The user judged both: the HyperFrames film is far better, and the people and the bird of the Remotion film are not believable. Its joint, frame and pixel checks had all passed. The lines marked **[lamp]** come from a woman who wakes up in a lamp ad: the first version stretched her body, the repaired one looked natural (one viewer, one 18-second film, 2026-12-25).

## Each frame stands alone

- **Draw each frame from the time alone.** A cache of hatching lines made a frame depend on the frame drawn before it. No state that grows, no wall clock, no unseeded random numbers.
- **Prove it before the full render.** Draw a set of frames forward, backward and twice, and compare their hashes. Then draw some of them first in a new process and compare again. In one process the first pass fills every cache, so the later passes agree even when the cache is wrong.
- **A cache key holds the exact values that the drawing uses.** A key with a rounded width, and lines drawn from the exact width, made 477 of 1350 frames depend on the frame drawn before them. The check in one process passed.
- **Compare real pixels too.** Render the moving and changing shapes once with 1 and with 4 browser tabs, and compare the pictures.
- **No tween and no turn of zero length.** One hung the browser on a single frame. Visit every frame once with a time limit.
- **A canvas that you read back** needs `willReadFrequently: true` on its 2D context. `alpha: false` turned the frames black.

## The story in the picture

- **Compare each story beat with its picture before the full render.** Write beside each beat the frame that shows it. A beat without a frame is not done, however clean the technical checks are.
- **Keep the thing that the camera follows inside the picture on every frame**, and check its box in code. In the second film the hero flew above the top edge for about one second, just when it changed shape.
- **Keep one size for the hero**, or show the reason for a change. A loaf as big as the baker's body on the peel and as small as his hand on the shelf reads as two loaves.
- **For each person, write from where they come and to where they go.** "From several streets" became four people in one row from the left.
- **Compare each finished scene with its approved drawing**, side by side. A lively map was approved, and the film still showed a plain grid.
- **Start with something to see, and end with the name large enough for a phone.**

## People and crowds

- **Walking people and animals are the weak point of a film drawn in code.** If the story needs them, tell the lead before timing. A story of objects, maps, words and simple shapes is safer.
- **Put each person beside a door in the same scene.** A person is lower than the door. In the second film some people were as large as the houses.
- **A figure faces the way it moves.** Check the sign of its speed against the side it looks to, on every frame. A bird flew backwards.
- **Draw one shadow for each figure**, from the one light of the scene. A fixed dark spot under the feet beside a cast shadow looks wrong. When the thing leaves, its shadow leaves too.
- **A run has frames with both feet off the ground.** Count them before you call it a run.
- **Build one shared body and check its joints in code on every frame.** Give each bone a fixed length and turn it only at its joint **[lamp]**: in the first version her neck shrank to half its length while she sat up. Knees and elbows bend toward the way the figure faces, and feet point that way. Backward knees passed three checks of stills by eye. The user saw them at once.
- **Move the weight in a real order.** **[lamp]** To sit up: the head lifts, the body rolls to the elbow, pushes up on a hand, sits, makes a short pause, then stretches. A hand or elbow that carries weight stays in its place until the weight has left it. A flat check cannot judge an elbow while the forearm passes in front of the upper arm: look at those frames yourself, then at the whole movement at full speed.
- **A figure that turns** through zero width shows as a thin sliver. Cut, or turn in three-quarter view.
- **Crowds:** check the overlap of people and props on their outlines, in code and on every frame.
- **A thing that moves by itself** (a bus, a door, a cup) needs its reason in the picture: a driver, a hand, a wind.

## Words and scenes

- **Keep wipes off the captions.** A wipe over a caption hides words that the viewer still reads. Bring the words in with a fade.
- **A caption ends just after the voice really ends** **[lamp]**, so measure the final recording again after each new take. When the background changes under a caption, check that every letter stays readable on each frame.
- **Technical checks do not say that a film is good.** Report them apart from how it looks, and let the user judge the look.
- **Look at the film as a viewer does**, at full speed and from start to end, not only at stills. Ask somebody who did not draw it.

## Sound

- **Sound comes from the sound designer of the team**, for music, effects and the mix. Ask before the timing is frozen, because effects need their frame numbers.
- Say who listened to the mix. If nobody in the team can hear, ask the user.
