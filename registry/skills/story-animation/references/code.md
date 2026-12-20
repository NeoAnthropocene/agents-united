# Models or code

A film in code is free of model terms, sharp at every size, and the same on each run. It fails at things that are alive in many small ways, and it looks flat by itself: correct shapes in even light are not yet a film picture. Decide before the storyboard, because the choice changes the story.

| The story needs | Code | Models |
|---|---|---|
| Flat shapes, a two-colour print, its misprint | Good: exact, the same in every shot | Good |
| Cut paper, shadow theatre | Clean but plain: light, grain and depth have to be built by hand | Better: light falls into the paper |
| Things with a face: a candle, a kettle, a letter | Good for simple charm, weak for feelings | Better |
| Smooth toys on a simple stage (Three.js) | Good | Good |
| Words, numbers, maps, a logo | The only right way | Wrong letters |
| Something that flies, floats, rolls or hops | Good | Good |
| A person or an animal that walks or runs | Poor: wrong knees and weight are seen at once | Better |
| A hand that holds or pours | Poor | Possible, look closely |
| A human face that acts | Poor beyond brows and mouth | Better |
| Clay with fingerprints, wet paint, fur | Poor | Good |
| A crowd | Poor | Poor |

**Write the story for the tool.** A moth instead of a dog, a hop instead of a walk, a puppet without knees.

## In code

- Use HyperFrames, or one HTML page that draws each frame from the time alone. Read `references/film-lessons.md` of `motion-design-direction` first: it holds the known faults of films in code.
- **Build each figure once**, as one part with settings: where it stands, how it leans, where the eyes look, the mouth, the state. All shots use that part, so it cannot drift.
- **Draw the sheet from the same part**: front, side and face. The user approves it as they would a painted one.
- **Give the body life in three layers**: the main act, a smaller one that follows it (a scarf, a drip, an ear), and breath when nothing happens. Never let a figure stand quite still.
- **Start before and stop after.** A jump begins with a crouch and ends with a give in the knees or the paper.
- One light, one shadow for each figure, on the side away from the light.
- Motion on every second frame suits paper and clay. Keep the camera smooth.
- Show a picture of each shot and get the yes before you animate, as with models.

## Both together

- A place from a model, figures in code: good for paper and print. Check that the light comes from the same side.
- Clips from a model, titles and labels in code: the normal case.
- Figures from a model cut out and moved in code: good for puppets that do not bend.
