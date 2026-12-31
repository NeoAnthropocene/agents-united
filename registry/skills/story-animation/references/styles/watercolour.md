# Watercolour
Figures and places painted in thin transparent washes on rough paper, with the white of the paper left as the brightest light.
- **Good for:** gentle stories, children, travel, wellness.
- **Not for:** hard technology, strong night scenes, crisp small detail, fast action.
- **Nearest look card:** `Watercolour` of the Skill `creative-direction`.
## The look, to paste into every prompt
Painted in transparent watercolour on cold-pressed paper, with the grain of the paper showing through every wash. Colour is laid in thin layers, with soft blooms, pale backruns and small pools of pigment where the paint dried. The lightest places are bare white paper, with no white paint. Some edges are sharp, some soften into the wet paper, and some are lost altogether. A few loose pencil lines show under the paint. Colours are light and clear, with gentle shadows made by a second wash. Nothing is smooth, glossy or outlined in black.
## Figures
- Face: a few small dabs and short brush marks for the brows, eyes, nose and mouth, kept simple and kind. Never a sharp or comic drawing of the features.
- Colours that suit it: ultramarine, ochre, sea green, warm grey, brick red. Name each one on its thing, never as a list.
- People are six heads tall, drawn loosely, with a hat or clothes as a few big washes and hands as small simple shapes.
- A thing: one or two washes, a darker line of shadow at one side, white paper left for the lit edge.
- Feeling: the shoulders drop, the head tilts, the colour of the cheeks warms a little.
## Light and camera
- Soft morning light from one side, shown by bare paper on that side and a cool wash on the other.
- Keep shots wide and calm, with slow sideways moves. Let the far parts fade into pale wash.
- Strong contrast and deep black turn the paint to ink.
## Keep the same in every shot
- The same colour on each piece of clothing, the same hat, the same pale pencil line.
- The same size of figure, the same paper grain and the same amount of white left showing.
- Drifts: the paint turns smooth and digital, a black outline appears, the whites turn grey, the figure turns into a photograph.
## Character prompt
One wide picture on a plain warm white paper ground showing the same watercolour figure three times along one height line: the whole figure from the front, the whole figure from the side, and the head and shoulders large. It is an old fisherman, six heads tall, in a worn straw hat, a blue-and-white striped jumper, rolled ochre trousers and dark green rubber boots, carrying a small wooden crate in warm brown. Transparent washes, pale pencil lines under the paint, white paper left for the light. No text.
## Place prompt
Wide 16:9 empty small harbour at morning in watercolour. The lower part is a wide quiet strip of pale quay stone and calm water, free for figures. Behind it lie three small boats in red and blue, a low stone quay, and a row of tall narrow houses in ochre and soft pink under a pale sky with a faint blue wash. Transparent washes, soft blooms, paper grain, white paper left for the light. No figures. No text.
## It goes wrong as
How sure: MOSS-Image, seed 11: both pictures came right on the first try. The lines below are expected, not seen.
- The paint turns flat and digital. Write "thin transparent washes, blooms, backruns, visible paper grain".
- A black outline appears. Write "no outline, a few pale pencil lines only".
- The whites turn grey or are painted in. Write "bare white paper left as the lightest light".
- The colours turn muddy. Write "light clear colours, two washes at most on each shape".
- The figure gets a hard comic face. Write "face in a few soft dabs, simple, kind".
## In code
Code draws this fairly. A canvas or shader can lay noise-edged washes over a paper texture and darken the edges where the paint pools. The loose blooms and the lost edges still look better from a picture model.
## Pictures
![An old fisherman in a straw hat and a blue-and-white striped jumper with a wooden crate, in watercolour: front, side, head and shoulders](watercolour-figure.webp)
![An empty small harbour at morning with boats, a quay and pale houses, in watercolour](watercolour-place.webp)

Both were made with the two prompts above, each after the look, and only made smaller. Model: MOSS-Image SFT, workflow image_moss_image_t2i, prompt enhancer off, seed 11. Licence: Apache-2.0, huggingface.co/OpenMOSS-Team/MOSS-Image-SFT, read 2026-12-20.
