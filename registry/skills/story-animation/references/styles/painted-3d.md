# Painted 3D
Rounded 3D figures whose surfaces look brushed with paint, with dry dark ink outlines drawn over them and halftone dots in the shadows.
- **Good for:** action, youth brands, launches.
- **Not for:** quiet gentle stories, realistic products, long calm dialogue.
- **Nearest look card:** none; closest is `Comic panel` of the Skill `creative-direction`.
## The look, to paste into every prompt
Rounded three-dimensional forms with a surface of visible brushed paint, where each stroke of the brush shows as a streak and a ridge. Bold flat-ish colour in a few strong hues. Dry dark ink outlines are drawn on top of the 3D shapes, thick at the edges in shadow and thin or broken in the light. Printed halftone dots fill the shadows in a regular grid. A hard cut between light and shadow, with a few hand-drawn streaks and sparks for speed. Matt, with no glossy shine and no soft gradients.
## Figures
- Face: a few bold ink marks for brows and eyes, a small nose line, an open or closed mouth in one line. Keep the features natural, never stretched.
- Colours that suit it: teal, orange, sun yellow, deep blue, hot pink. Name each one on its thing, never as a list.
- People are six heads tall, with big hands and big shoes, a rounded body and one clear shape for each piece of clothing.
- A thing: a chunky rounded shape with a painted surface, an ink outline and dots in the shadow.
- Feeling: the whole body leans, the arms swing wide, and the ink marks of speed follow the move.
## Light and camera
- One strong light from the side and above, with a hard shadow shape filled with dots.
- Use low angles, fast pushes and quick cuts. In motion it moves on twos, 12 drawings a second, with hand-drawn effects on top.
- Soft even light turns it to plain 3D plastic.
## Keep the same in every shot
- The same colour on each piece of clothing, the same ink line weight, the same dot size.
- The same brush texture on every surface, on the figure and on the ground.
- Drifts: the paint turns to smooth plastic, the outlines vanish, the dots grow into gradients, the figure turns photographic.
## Character prompt
One wide picture on a plain pale grey ground showing the same painted 3D figure three times along one height line: the whole figure from the front, the whole figure from the side, and the head and shoulders large. It is a sculpted 3D figure with round solid volumes like a painted toy, turning in space, a teen skateboarder, six heads tall, in a teal hoodie, orange trainers, black jeans and a yellow cap worn backwards, holding a board with a deep blue deck. Brushed paint surface, dark ink outlines, halftone dots in the shadows. No text.
## Place prompt
Wide 16:9 empty city rooftop at sunset in painted 3D. The lower part is a wide flat roof of grey concrete, free for figures. Behind it stand two round water tanks in orange and teal, a low brick edge, and a skyline of blocky towers under a sky of yellow and hot pink. Brushed paint surface, dark ink outlines, halftone dots in the shadows. No figures. No text.
## It goes wrong as
How sure: MOSS-Image, seed 11: the place came right on the first try, the figure on the second. The first line was seen; the others are expected, not seen.
- The figure comes out as a flat comic drawing with dots, not as 3D forms. Write "a sculpted 3D figure with round solid volumes like a painted toy".
- The surface turns to smooth plastic. Write "visible brush streaks and ridges on every surface, matt".
- The ink outline goes missing. Write "dry dark ink outline drawn on top of every shape".
- The dots turn into soft gradients. Write "halftone dots in a regular grid, hard edge, no gradient".
- The picture turns into a game render. Write "painted flat-ish colour, hard light and shadow".
- The figure gets a stretched comic face. Write "face in a few simple ink marks, natural".
## In code
Code draws this fairly well. Toon shading in three.js with an outline pass and a halftone shader gives the dots and the hard shadow. The brushed texture needs painted maps, and the hand-drawn effects on twos are easy to add by holding each frame for two ticks.
## Pictures
![A teen skateboarder in a teal hoodie and a backwards yellow cap as a painted 3D figure: front, side, head and shoulders](painted-3d-figure.webp)
![An empty city rooftop at sunset with an orange and a teal water tank, painted 3D](painted-3d-place.webp)

Both were made with the two prompts above, each after the look, and only made smaller. Model: MOSS-Image SFT, workflow image_moss_image_t2i, prompt enhancer off, seed 11. Licence: Apache-2.0, huggingface.co/OpenMOSS-Team/MOSS-Image-SFT, read 2026-12-20.
