# Clear line
One even ink line around flat colour, with clean shapes and no shading, so every part reads at once.
- **Good for:** an explainer, a training clip, a product story, a calm campaign story with people.
- **Not for:** moody scenes, rough texture, anything that needs a handmade feel.
- **Nearest look card:** `Cartoon from 1955` of the Skill `creative-direction`
## The look, to paste into every prompt
Flat drawing with one clear ink line. Every shape is closed by the same even dark brown line of the same thickness, on the figures and on the background, and is filled with one flat colour that stays inside the line. No shading, no gradient, no shadow, no texture. Straight, tidy perspective and much open flat colour. Everything is as sharp as a printed page of a comic album, and every object can be named at first sight. All signs, walls and papers are blank.
## Figures
- Face: two small round dot eyes, a short line for the nose, a curved line for the mouth, two brow lines.
- Colours that suit it: navy, warm grey, teal, sand, white; one accent of lemon yellow. Name each one on its thing, never as a list.
- People and animals on two legs are six heads tall with a natural build, with five-finger hands drawn as simple shapes and plain shoes.
- A person: realistic proportion, a clear outfit in two colours, hands always drawn.
- An animal: a simple body made of two or three shapes, same line, same eyes.
- A thing with a face: the object drawn exactly, the same two eyes added on its front.
- Feeling: brow lines, mouth line and body posture; a small mark such as a sweat drop.
## Light and camera
- Light is a decision between two flat colours: one area in light, one in shadow, with a hard border and no gradient.
- A night in three blues and one yellow window says more than a blue sky.
- Depth comes from size and overlap: a large dark shape in the front, small shapes behind.
- Use clear camera heights: from above for a plan, from the ground for a threat.
## Keep the same in every shot
- The same line weight and colour on every figure and every object.
- One fixed hair shape and one fixed outfit colour pair.
- One marker, such as a white streak in the hair.
- Drifts: shading creeps in, the line gets thin or broken, faces turn realistic.
## Character prompt
One wide picture on a plain light grey ground showing the same drawn figure three times along one height line: whole figure from the front, whole figure from the side, and the face large. She is a young woman guide of thirty, medium brown skin, tall and slim, black hair in a short bob with one white streak at the front. Navy jacket, sand trousers, teal bag strap, lemon yellow scarf. Even dark brown line, flat colour, no shading. Each eye is one small round black dot, without white and without lashes, with a short brow line above; short nose line, calm smile, relaxed standing pose. No text.
## Place prompt
Wide 16:9 city square very early in the morning, deserted, drawn in clear line: a wide bare sand coloured paved floor in the front, free for figures, a teal fountain in the back centre, two navy buildings with straight windows on the sides, one lemon yellow bench on the right, and a plain white sky. Even light with no shadows. The same dark brown line on everything, few lines, large flat areas. Only floor, fountain, two buildings, bench and sky. No text.
## It goes wrong as
How sure: seen with MOSS-Image and Z-Image Turbo, one seed each.
- "Two round eyes" give a face lashes and eye whites. Write "one small round black dot, without white and without lashes".
- "Nobody in the picture" still gives a square full of small people. Write "deserted, very early in the morning" and a closed list of things.
- Signs come with invented letters. Leave signs out, and look at the far houses for a smudge of one.
- A very light gradient stays in the sky, and a shadow under a bench or a chin.
## In code
SVG draws this very well: paths with one stroke width and flat fills. Three.js can fake it with an outline shader but the line shifts as the figure turns.
## Pictures
![A woman in a navy jacket with a white streak in her hair: front, side, face](clear-line-figure.webp)
![An empty city square with a teal fountain and a yellow bench](clear-line-place.webp)

Both were made with the two prompts above, each after the look, and only made smaller. Model: MOSS-Image SFT, workflow image_moss_image_t2i, prompt enhancer off, seed 11. Licence: Apache-2.0, huggingface.co/OpenMOSS-Team/MOSS-Image-SFT, read 2026-12-20.
