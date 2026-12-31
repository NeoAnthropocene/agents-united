# Pixel picture
Detailed hand-placed pixel art at a low resolution, shown larger with hard edges: a rich small palette, flat shading in steps, dark outlines on figures, skies in bands.
- **Good for:** a small adventure, a playful short, a game-like story, a loop for a screen, a cosy or eerie place.
- **Not for:** fine facial acting, photo realism, anything that must look soft.
- **Nearest look card:** `pixel-picture` of the Skill `creative-direction`
## The look, to paste into every prompt
Detailed modern pixel art, as if placed by hand pixel by pixel at a low resolution of about 320 by 180 and shown larger with hard square pixels: no blur, no smooth lines, no lines between pixels. A rich but limited palette of about twenty soft, harmonious colours. Every shape is shaded in two or three flat tones with a small bright highlight, and figures and near things carry a dark one-pixel outline in a deep colour, never pure black. Skies are horizontal bands of colour that step from one tone to the next, with small dither patterns where two tones meet. Far things are paler and cooler, near things darker and stronger. Leaves, grass, water and stone are drawn as clusters of pixels, never as photo texture.
## Figures
- Face: two dark eyes of one or two pixels with one white highlight pixel, a nose as one shade pixel, the mouth one short line.
- Colours that suit it: plum, teal, moss green, warm orange, butter yellow, soft cream. Name each one on its thing, never as a list.
- People and animals on two legs are about three heads tall, like a game sprite: a big head, a small body, short limbs, mittens for hands.
- A person: clear shapes of hair, clothes and one prop, each with its own colour and a darker shade.
- An animal: a round body, big eyes, short legs, one clear marking.
- Feeling: eyes squeeze or widen by one pixel, the body squashes or stretches by one pixel, a tiny heart or spark appears beside the head.
## Light and camera
- Light comes from one side: the lit side one tone lighter, the far side one tone darker, a one-pixel rim light where the sky is bright.
- Depth by layers: far hills pale and cool, the middle in mid tones, the front darker, each layer moving at its own speed.
- Camera is flat and straight and moves in whole pixels only.
## Keep the same in every shot
- The same pixel size in every picture, also for any word.
- The same palette, each colour on the same thing.
- The same figure shape, outline colour and height in pixels.
- Drifts: pixels of several sizes, soft blurred shading, a shrunk photo, lines between the pixels, too many colours.
## Character prompt
One wide picture on a plain soft teal ground showing the same pixel art figure three times along one height line: the whole figure from the front, the whole figure from the side standing, and the whole figure from the side in a walking step. It is a young explorer girl, about three heads tall, in a butter yellow raincoat with a darker yellow shade, a red scarf, brown boots and a small moss green backpack, with short dark hair. Her eyes are two dark pixels with one white highlight. Each figure has a dark plum one-pixel outline. No text.
## Place prompt
Wide 16:9 empty pixel art scene of a forest clearing at dusk. The sky steps in horizontal bands from deep plum through rose to warm orange, with a pale crescent moon. Layered hills of pines stand behind, paler and cooler with distance. An old arched stone bridge crosses a small stream in the middle; the water has bright single-pixel glints. Mossy rocks and tall grass frame the sides, and a few fireflies are single bright yellow pixels. The front is a grassy bank, bare and free for figures. No figures. No text.
## It goes wrong as
How sure: MOSS-Image, seed 11: both pictures came right on the first try with these words. The first line was seen in three tries with older words that asked for large squares in a grid; the snap lines were seen; the others are expected, not seen.
- Words about large squares and a grid draw thin lines between all pixels, like graph paper. Leave the words grid and squares out, and snap the picture in code as below.
- The pixels come out in several sizes and with soft edges. Snap in code.
- A snap at 320 by 180 with a palette taken from the picture keeps many near-alike tones and reads as a soft painting. Snap smaller, to a hand-chosen palette.
- A palette taken from the picture drops small accents such as a red scarf; mixed pixels at the edge of a face fall to the nearest wrong colour, such as green. Give each material two or three shades, and a middle tone where two meet.
- A lossy copy blurs the pixel edges again. Save the snapped picture without loss.
- Too many colours and photo texture creep into leaves and water. Write "clusters of pixels, about twenty colours".
- Letters appear in the sky or on signs. Leave signs out, and look at the corners.
## In code
Code is the last step for every picture, and the best way for sprites that move.
- Snap: scale the picture down with area averaging to a small base, about 160 by 90 for a place and 128 by 72 for a figure sheet, so a figure is 32 to 48 pixels tall.
- Map every pixel to a fixed palette of 16 to 24 colours chosen by hand before the snap, with clear steps between the shades of each colour; never a palette taken from the picture itself, and no dithering.
- Clean: a pixel whose four neighbours are all one other colour takes that colour, except chosen detail colours such as eye light or a spark. Figures get a one-pixel dark outline wherever they meet the ground colour.
- Enlarge by a whole number, 6 to 8 times, with nearest neighbour only, and save without loss: PNG or lossless WebP. No other resampling anywhere.
- The test of sharp: every block of that size is exactly one colour, and the whole picture has at most 24 colours.
- A sprite drawn in code as a small array stays exact and moves in whole pixels at 8 to 12 steps a second.
## Pictures
![A pixel art explorer girl in a yellow raincoat, red scarf and green backpack: front, side, side walking](pixel-picture-figure.webp)
![An empty pixel art forest clearing at dusk with a stone bridge over a stream, pines and fireflies](pixel-picture-place.webp)

Both were made with the two prompts above, each after the look, then snapped in code as above (figure 128 by 72 with 20 colours, seven times larger; place 160 by 90 with 22 colours, six times larger) and saved without loss; both pass the test of sharp. Model: MOSS-Image SFT, workflow image_moss_image_t2i, prompt enhancer off, seed 11. Licence: Apache-2.0, huggingface.co/OpenMOSS-Team/MOSS-Image-SFT, read 2026-12-20.
