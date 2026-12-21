# Pixel picture
Few large square pixels of one size, at most six colours, with hard edges, so a figure reads even when tiny.
- **Good for:** a small adventure, a playful short, a loop for a screen, a story with simple moves.
- **Not for:** fine faces, soft light, realistic places, any picture with small detail.
- **Nearest look card:** `pixel-picture` of the Skill `creative-direction`
## The look, to paste into every prompt
Picture built from large square pixels, all of exactly one size, in a grid that is easy to count. At most six flat colours in the whole picture: a dark ground, two mid tones, a light tone and two accents. Every edge is hard and stepped, with no blur, no smooth line and no gradient. No lines are drawn between the squares and there is no grid on the picture: squares of the same colour join into one solid flat area, as in an old screen picture made larger. Large shapes are filled with one colour and a few single pixels give detail. Nothing is smaller than one square. Shadows are one darker flat colour in whole squares.
## Figures
- Face: one pixel for each eye, one pixel for the mouth, nothing else.
- Colours that suit it: night blue, slate, sand, white, one orange, one mint. Name each one on its thing, never as a list.
- Figures are readable at 32 by 32 pixels and about 32 pixels tall in the figure sheet, with a head one third of the height, thick limbs and blocky hands; people and animals on two legs are about two and a half heads tall.
- A person: a square head, a body block, limbs two pixels wide, a hat as one colour.
- An animal: a side-on shape of few blocks, ears as single pixels, tail as a short line of pixels.
- A thing with a face: a block shape with the same two single-pixel eyes.
- Feeling: eye pixels move up or down, the body leans by one pixel, a single orange pixel can be a spark.
## Light and camera
- Light is a second flat colour: one tone in light, one darker tone in shade, a hard step between them.
- Depth by layers: far things in the dark tones, near things in the light tones, moving at different speeds.
- Camera is flat and straight, and moves in whole squares only.
- At most one dark and one light shape overlap, so every shape stays readable.
## Keep the same in every shot
- The same size of square in every picture, also for any word.
- The same six colours, each on the same thing.
- The same figure shape and the same number of pixels tall.
- Drifts: squares of several sizes, soft shading, a shrunk photo with a grid on top, more than six colours.
## Character prompt
One wide picture on a plain night blue ground showing the same pixel figure three times along one height line: whole figure from the front, whole figure from the side, and the face large. It is a small robot, thirty-two pixels tall in the whole views, with a square slate head, a body block in sand, two thick arms, short legs and one orange pixel on its chest. Its face is two single white pixels for eyes and one pixel for the mouth. One size of square pixel everywhere, six colours at most, hard edges, no shading. No text.
## Place prompt
Wide 16:9 empty pixel picture of a night field. The lower third is a flat bare strip of slate pixels with a few lighter pixels, free for figures. Behind it a row of mint pixel bushes, two far hills in a darker tone, and a night blue sky with a few white single-pixel stars and one large sand coloured moon made of squares. One size of square everywhere, six colours at most, hard stepped edges. No figures. No text.
## It goes wrong as
How sure: MOSS-Image, seed 11, three tries for the place, two for the figure. The first two lines were seen.
- The model draws thin lines between all squares, like graph paper, in all three tries, even when told not to. Draw it in code instead.
- Squares get a soft inner shade, so the colours are more than six. Code keeps them exact.
- The squares come in several sizes, like a shrunk photo. Words: "every square exactly the same size, one visible grid".
- Soft shading and blurred edges appear. Words: "flat colours, hard stepped edges, no gradient".
- More colours than six. Words: "only six flat colours".
- The figure is too detailed to read small. Words: "readable at thirty-two pixels, very few squares, thick shapes".
## In code
This style suits code best: exact, repeatable, and it moves in whole squares at 8 to 12 steps a second. A picture model is the second way, and it often breaks the grid.
## Pictures
![A pixel cat: front, side, and side in step](pixel-picture-figure.webp)
![An empty pixel rooftop at night with lit windows and a moon](pixel-picture-place.webp)

Both were drawn in code, not with a model: one grid of 80 by 45 squares, each 12 pixels, at most six colours, written straight to an image file. Model: none, drawn in code for this Skill. Licence: Apache-2.0, as the Skill, made 2026-12-21. A picture model drew thin lines between all squares in three tries.
