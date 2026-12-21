# Miniature diorama
A tiny handmade world with small sculpted, painted figures, seen close with a soft blurred front and back.
- **Good for:** places, city brands, explaining a system, small journeys.
- **Not for:** big crowds, fast action, harsh or scary stories, flat graphic work.
- **Nearest look card:** none; closest is `Clay` of the Skill `creative-direction`.
## The look, to paste into every prompt
Close photograph of a tiny handmade miniature world. Everything is made by hand at small scale and painted with matt paint, with small visible brush marks. In a scene, wood and card make the buildings, fine green flock the grass, clear glossy resin the water, and model foam and tiny stones the ground. Everything is slightly imperfect, with glue marks and soft paint edges. Shallow focus blurs the near and far edges, and only a narrow middle band is sharp. Warm small glowing lights sit inside the model, and soft daylight comes from one side.
## Figures
- Face: a tiny painted figurine face, a dot for each eye, a small dab for the mouth, a skin-coloured oval, no detail. Simple, never a caricature.
- Colours that suit it: navy, blue, red, cream, brick brown, grass green. Name each one on its thing, never as a list.
- People on two legs are five heads tall, a few centimetres high, sculpted and hand-painted, standing straight on the ground with no base.
- A thing: a small painted piece of wood, card or wire, with visible brush marks.
- Feeling: the figure moves in small steps, the head turns a little. The paint never changes.
## Light and camera
- Soft daylight from the left window, warm small glowing windows inside the houses.
- Keep the camera low and close, down in the street, with strong shallow focus.
- Move slowly along the street or a little closer. Never fly high above.
- Even bright light and full focus make it look like a real street.
## Keep the same in every shot
- The same paint colours and the same sculpted figure.
- The same scale of figure against the same houses and street.
- Drifts: it turns into a real city photo, the blur disappears, the figures grow to normal size, the paint turns smooth plastic, a base or a stand appears under the feet.
## Character prompt
One wide picture on a plain smooth pale grey ground showing the same miniature character exactly three times along one height line: the whole figure from the front, the whole figure from the side, and the head and shoulders large. It is photographed like a figurine for a catalogue: all three stand alone on the same seamless grey paper, the front view too, with nothing around their feet but a soft shadow. It is a small hand-sculpted and hand-painted postwoman, five heads tall, with a blue cap, a navy jacket, grey trousers, black shoes and a red shoulder bag. She stands with her feet straight on the plain grey ground, with a soft small shadow under her shoes, and nothing else is in the picture: no stand, no props, no scenery. Matt paint with visible brush marks, soft daylight from the left, the whole character sharp. No text.
## Place prompt
Wide 16:9 empty miniature harbour town that fills the whole frame, seen from low down in the street. The lower part is a cobbled street of tiny painted stones with two thin tram tracks, part of the model and free for figures. Along it stand little shop fronts in cream, brick brown and pale blue with striped awnings, flower boxes and warm glowing windows; behind them a stone quay, clear resin water with small boats, and flock trees. The near cobbles and the far roofs blur softly. Soft daylight from the left. Nobody is in the street: not a single tiny person or figurine. No text.
## It goes wrong as
How sure: the place was made with MOSS-Image, seed 11, on the second try after the words were changed. The figure was made with Ideogram 4.6, seed 11, after three word changes and three more seeds with MOSS-Image and two seeds with FLUX 3 klein all failed. The first four lines were seen; the others are expected, not seen.
- A round base under the feet and a bicycle beside the figure came from the words: an earlier version asked for both. Leave props out of the figure sheet, and write "standing straight on the ground with no base".
- MOSS-Image puts a small model scene with houses, grass, water and lights round the front view whatever the words say, at seeds 11, 23, 37 and 51. FLUX 3 klein drops the base but puts the scene behind all three views. Ideogram 4.6 with a JSON caption whose background is "plain seamless pale grey paper, no scenery, no model" gives a clean sheet.
- The place filled with tiny figurines. Write "Nobody is in the street: not a single tiny person or figurine".
- Ideogram left a thin dark thread at one figure's foot. Check the edges before using a sheet.
- It looks like a real street seen from far away. Write "tiny handmade miniature, shallow focus, tilt-shift blur".
- The whole picture is sharp. Write "only a narrow middle band sharp, the front and back strongly blurred".
- The figures grow large and lifelike. Write "a few centimetres high, sculpted and hand-painted".
- The surfaces turn into smooth plastic or a game render. Write "painted wood and card with brush marks, flock grass, matt".
- The glowing windows are missing. Write "small warm light inside each house".
## In code
Fair. Three.js with depth-of-field, a tilt-shift blur, warm small point lights and a soft window light gets close for simple blocky houses. The hand-made paint marks, flock and resin need a picture model or textures from one.
## Pictures
![A small sculpted, painted postwoman figurine with a blue cap, a navy jacket and a red bag on plain grey paper: front, side, head and shoulders](miniature-diorama-figure.webp)
![An empty miniature harbour town with cobbles, tram tracks, shop fronts with awnings, a quay and resin water, filling the frame](miniature-diorama-place.webp)

The place was made with the place prompt above, after the look, and only made smaller. Model: MOSS-Image SFT, workflow image_moss_image_t2i, prompt enhancer off, seed 11. Licence: Apache-2.0, huggingface.co/OpenMOSS-Team/MOSS-Image-SFT, read 2026-12-20.

The figure is made with Ideogram 4.6, as a second route: it is the one local model tried that keeps the sheet free of a model scene. Model: Ideogram 4.6 dev, run-ideogram.mjs picture from the Skill generative-media-prompting, the look and the character prompt laid out as a JSON caption with no text element, Magic Prompt off, seed 11, 1344x768, only made smaller. Licence: Ideogram 4.6 Non-Commercial Model Agreement, huggingface.co/ideogram-ai/Ideogram-4.6-dev, terms as summarised 2026-12-21: commercial use only below US$1,000,000 yearly revenue, no hosted service, and generated images may not be used to train a competing model. This picture is not under the Skill's Apache-2.0 licence: it shows the look, and the same terms go with it.
