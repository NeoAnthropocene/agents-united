# Miniature diorama
A tiny handmade world on a table, with fingertip-size painted figures, seen close with a soft blurred front and back.
- **Good for:** places, city brands, explaining a system, small journeys.
- **Not for:** big crowds, fast action, harsh or scary stories, flat graphic work.
- **Nearest look card:** none; closest is `Clay` of the Skill `creative-direction`.
## The look, to paste into every prompt
Close photograph of a tiny handmade model world standing on a table. Houses are painted wood and card with small visible brush marks, the grass is fine green flock, the water is clear glossy resin, the ground is model foam and gravel. Everything is small and slightly imperfect, with glue marks and soft paint edges. Shallow focus makes the near and far edges blur, and only a narrow middle strip is sharp. Warm small glowing lights sit inside the houses, and soft daylight comes from a window at the side. The table edge and the room behind are out of focus.
## Figures
- Face: a tiny painted figurine face, a dot for each eye, a small dab for the mouth, a skin-coloured oval, no detail. Simple, never a caricature.
- Colours that suit it: navy, blue, red, cream, brick brown, grass green. Name each one on its thing, never as a list.
- People on two legs are five heads tall, fingertip-size, with stiff hand-painted clothes and a small round base under the feet.
- A thing: a small painted piece of wood, card or wire, with visible brush marks.
- Feeling: the figure slides along the ground on its base, the head turns a little. The paint never changes.
## Light and camera
- Soft daylight from the left window, warm small glowing windows inside the houses.
- Keep the camera low and close, with strong shallow focus and a blurred table edge.
- Move slowly along the street or a little closer. Never fly high above.
- Even bright light and full focus make it look like a real street.
## Keep the same in every shot
- The same paint colours, the same figurine, the same base.
- The same scale of figure against the same houses and street.
- Drifts: it turns into a real city photo, the blur disappears, the figures grow to normal size, the paint turns smooth plastic.
## Character prompt
One wide picture on a plain pale grey card ground, with no houses and no scenery, only the figurine on its round base, showing the same miniature figurine three times along one height line: the whole figure from the front, the whole figure from the side, and the head and shoulders large. It is a fingertip-size painted figurine of a postwoman, five heads tall, with a blue cap, a navy jacket, grey trousers, a red shoulder bag, and a small black bicycle beside her, on a round base. The figure on the left is the figurine seen from the front, the middle one from the side; there is no house, no model scene and no table edge anywhere in the picture. Visible brush marks, soft daylight from the left, shallow focus. No text.
## Place prompt
Wide 16:9 empty model harbour town street on a table. The lower part is a wide bare strip of grey foam road with two thin tram tracks, free for figures. Behind it stand small painted wood houses in cream and brick brown with tiny glowing windows, a stone quay and a strip of clear resin water with a few small boats. The table edge and the room beyond are soft and blurred. Shallow focus, soft daylight from the left. No figures. No text.
## It goes wrong as
How sure: MOSS-Image, seed 11: the place came right on the first try; the figure was kept from the third try. The first line was seen; the others are expected, not seen.
- The look's houses and model ground pull a small model scene into the figure sheet, in all three tries. The third try put the figurine into that scene as the front view, which is usable. Write "only the figurine on its round base, no house, no model scene and no table edge", and expect it anyway.
- It looks like a real street seen from far away. Write "tiny handmade model on a table, visible table edge, shallow focus, tilt-shift blur".
- The whole picture is sharp. Write "only a narrow middle strip sharp, the front and back strongly blurred".
- The figures grow large and lifelike. Write "fingertip-size painted figurines on small round bases".
- The surfaces turn into smooth plastic or a game render. Write "painted wood and card with brush marks, flock grass, matt".
- The glowing windows are missing. Write "small warm light inside each house".
## In code
Fair. Three.js with depth-of-field, a tilt-shift blur, warm small point lights and a soft window light gets close for simple blocky houses. The hand-made paint marks, flock and resin need a picture model or textures from one.
## Pictures
![A fingertip-size painted figurine of a postwoman with a blue cap, a red bag and a bicycle: in a small model scene, front and side on round bases, head and shoulders](miniature-diorama-figure.webp)
![An empty model harbour town street on a table with tram tracks, little houses and resin water](miniature-diorama-place.webp)

Both were made with the two prompts above, each after the look, and only made smaller. Model: MOSS-Image SFT, workflow image_moss_image_t2i, prompt enhancer off, seed 11. Licence: Apache-2.0, huggingface.co/OpenMOSS-Team/MOSS-Image-SFT, read 2026-12-20.
