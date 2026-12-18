# Film lessons for every route

Read this before you write scene code in Native, HyperFrames or Remotion. The lessons come from a 45-second test film of 2026-12-17 (five scenes, captions, people drawn in code) and from the faults the user found in it.

## Each frame stands alone

- **Draw each frame from the time alone.** A cache of hatching lines made a frame depend on the frame drawn before it. No state that grows, no wall clock, no unseeded random numbers.
- **Prove it before the full render.** Draw a set of frames forward, backward and twice, and compare their hashes.
- **No tween and no turn of zero length.** One hung the browser on a single frame. Visit every frame once with a time limit.
- **A canvas that you read back** needs `willReadFrequently: true` on its 2D context. `alpha: false` turned the frames black.

## People and crowds

- **Build one shared body and check its joints in code on every frame.** Knees and elbows bend toward the way the figure faces, and feet point that way. Backward knees passed three checks of stills by eye. The user saw them at once.
- **A figure that turns** through zero width shows as a thin sliver. Cut, or turn in three-quarter view.
- **Crowds:** check the overlap of people and props on their outlines, in code and on every frame.
- **A thing that moves by itself** (a bus, a door, a cup) needs its reason in the picture: a driver, a hand, a wind.

## Words and scenes

- **Keep wipes off the captions.** A wipe over a caption hides words that the viewer still reads. Bring the words in with a fade.
- **Look at the film as a viewer does**, at full speed and from start to end, not only at stills. Ask somebody who did not draw it.

## Sound

- **Sound comes from the sound designer of the team**, for music, effects and the mix. Ask before the timing is frozen, because effects need their frame numbers.
- Say who listened to the mix. If nobody in the team can hear, ask the user.
