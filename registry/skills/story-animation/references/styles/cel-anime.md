# Cel anime
Flat colour figures with one hard shadow shape and a clean ink line, standing before a richly painted background.
- **Good for:** drama, youth stories, summer and journey scenes.
- **Not for:** rough texture, photographic products, very small detail.
- **Nearest look card:** none; closest is `Storybook paint` of the Skill `creative-direction`.
- **Invented characters only.** A picture that drifts toward a known character is dropped, and the prompt is changed.
## The look, to paste into every prompt
Hand-inked animation cels over a painted background. A cel is filled with flat colour, with exactly one hard-edged shadow shape for each colour and no gradients. A clean, even ink line of one thin weight runs round every cel shape, in a darker tone of the colour beside it. The background is a richly painted scene, soft and deep, with big summer clouds, fine light and many small details. Colours are clear and bright, with a light haze in the far distance. Nothing on a cel is blended, grainy or glossy.
## Figures
- Face: large simple eyes with one highlight each, a tiny nose mark, a small mouth in one line. Keep them natural, never a joke face.
- Colours that suit it: olive, red, deep blue, cream, warm brown. Name each one on its thing, never as a list.
- People are seven heads tall, with long legs, small hands and hair in a few sharp strands.
- A thing: a flat colour shape, one shadow shape, one thin ink line.
- Feeling: the eyes widen, the hair moves, the shoulders lift. The line weight never changes.
## Light and camera
- Warm low light from one side, shown by the one hard shadow shape on each figure and strong colour in the sky.
- Use slow pans over the painted background, and still, held shots of the figure. Clouds drift.
- Soft shading on a figure breaks the flat cel look.
## Keep the same in every shot
- The same flat colour on each part, the same shadow shape, the same thin ink line.
- The same painted background style, with the same sky and the same haze.
- Drifts: gradients on the figures, a thick or varied line, the background turns flat, the figure turns toward a known character.
## Character prompt
One wide picture on a plain flat pale grey ground, with no scenery, showing the same flat colour cel figure three times along one height line: the whole figure from the front, the whole figure from the side, and the head and shoulders large. It is a young bicycle mechanic, a girl seven heads tall, with a short dark brown ponytail, a mustard yellow work jacket with rolled sleeves, a grey T-shirt, rolled blue jeans and white canvas shoes, holding a small bicycle pump. One hard shadow shape on each colour, a clean thin ink line. No text.
## Place prompt
Wide 16:9 empty small-town railway crossing on a summer evening, richly painted. The lower part is a wide quiet road and crossing in warm grey, free for figures. Behind it run tall wooden power poles with sagging lines, a low striped barrier, small tiled roofs, and a sky of deep blue and huge white and orange summer clouds. Painted soft depth, fine light, haze in the distance. The crossing is deserted: an empty road and empty tracks, not a single person, silhouette or shadow of a person, and no signs with words. No text.
## It goes wrong as
How sure: the figure was made with MOSS-Image, seed 11, on the third try; the place with FLUX 3 klein, seed 11, after three MOSS tries and one FLUX try failed. The first three lines were seen; the others are expected, not seen.
- A figure word in the look ("each figure is filled with flat colour") puts people into the empty place, in every try with both models. Speak of cels in the look, never of figures, and write "deserted, not a single person, silhouette or shadow of a person".
- Goggles on the forehead, a red neck scarf and overalls on a young mechanic drifted toward a known film character. Change the outfit, and drop any picture that looks like someone known.
- A sign at the edge of the place carried part of a word. Write "no signs with words".
- Gradients appear on the figure. Write "flat colour, one hard shadow shape for each colour, no gradient".
- The ink line turns thick or rough. Write "clean even thin ink line, one weight".
- The background turns flat as well. Write "richly painted background with soft depth and big clouds".
- The figure looks like a known character. Write "an original invented character", and drop the picture if it still drifts.
- The face turns glossy and over-large. Write "simple eyes with one highlight, small mouth, natural".
## In code
Code draws the figures well. A toon shader with two tones and an outline pass gives flat colour with one hard shadow. The painted background is much harder, and a picture model does it better, with the code figures laid on top.
## Pictures
![A young bicycle mechanic with a dark ponytail, a mustard work jacket and rolled jeans, holding a bicycle pump, as flat cels: front, side, head and shoulders](cel-anime-figure.webp)
![An empty small-town railway crossing on a summer evening under big painted clouds](cel-anime-place.webp)

Both were made with the two prompts above, each after the look, and only made smaller. The figure: Model: MOSS-Image SFT, workflow image_moss_image_t2i, prompt enhancer off, seed 11. Licence: Apache-2.0, huggingface.co/OpenMOSS-Team/MOSS-Image-SFT, read 2026-12-20. The place, a second route: Model: FLUX 3 klein (distilled), workflow image_flux3_klein_distilled_t2i, prompt helper off, seed 11, 16:9 at one megapixel, only made smaller. Licence: FLUX Kommunity License v1.0, huggingface.co/black-forest-labs/flux-3-image-klein-comfy, pinned LICENSE.md read 2026-12-12: outputs may be sold or used commercially only by users under US$5,000,000 yearly revenue with affiliates; every output is filtered or reviewed before it is shared, and AI use is disclosed where the law asks; outputs may not be used to train or improve a model that does a similar job; the maker may end the licence on notice. This picture is not under the Skill's Apache-2.0 licence: it shows the look, and the same terms go with it.
