# Gouache storybook
Opaque matte paint on a picture book page, with soft brush edges, flat fields of colour and a little dry brush in the corners.
- **Good for:** a children's story, a bedtime clip, a campaign story with a kind animal, a calm place.
- **Not for:** technical detail, fast comedy, exact shapes.
- **Nearest look card:** `Storybook paint` of the Skill `creative-direction`
## The look, to paste into every prompt
A page of a children's picture book painted by hand in opaque gouache on cream paper. Flat matt areas of paint with soft brush edges, a little dry brush where the paint runs out, and a slightly darker line only where two shapes meet. Soft even light from the upper left without cast shadows. The paper shows through at the edges. Calm, simple and flat, with much quiet space.
## Figures
- Face: two dark oval eyes, a tiny nose dot, a short curved mouth; small on the head.
- Colours that suit it: forest green, plum, ochre, powder blue, cream; one accent of rust orange. Name each one on its thing, never as a list.
- People and animals on two legs are three heads tall, rounded, with paw or mitten hands and small feet.
- A person: a round head, a simple coat as one shape, thin legs.
- An animal: a full rounded body, a big tail, a face with a short muzzle.
- A thing with a face: a big shape with a small face placed low.
- Feeling: ears, tail and head angle first; the face stays small.
## Light and camera
- Paint the light as a shape: a warm patch with a clear edge, cool dark paint round it.
- Keep the edges sharp where the light is, and lose them in the dark.
- Put one large dark shape in the front, a trunk or a roof, and look past it.
- Equal brightness everywhere makes it a wall picture for a nursery.
## Keep the same in every shot
- One signature colour patch, such as a white tail tip.
- The same body shape drawn as one big form, not many parts.
- The same two or three paints for the figure in every scene.
- Drifts: the figure gets fur detail, a hard outline, or a glossy painted look.
## Character prompt
One wide picture on a plain light grey ground showing the same painted animal three times along one height line: whole figure from the front, whole figure from the side, and the face large. She is a young red fox, rust orange body, cream chest, with a thick tail that ends in a bright white tip. Plum scarf, dark oval eyes, small black nose, ears with dark backs. Round body, short legs, matte opaque gouache with soft edges, light from the upper left, no cast shadow, dry brush at the edges. No text.
## Place prompt
Wide 16:9 empty forest clearing in gouache, painted to the edges of the picture: big layered shapes of forest green and powder blue hills, tall plum tree trunks at the far left and right, an ochre path curving through the middle, a few round cream flowers. The centre ground is open for figures. Light from the upper left, soft and flat, with dry brush texture in the corners. Nobody in the picture. No text.
## It goes wrong as
How sure: seen with MOSS-Image and Z-Image Turbo, one seed each.
- "The background is a few large shapes" puts hills behind the character sheet. Use such words only for a place.
- "A page of a book" can draw a photographed open book.
- A rough cream edge stays round the place, even with "painted to the edges". Enlarge the picture a little and cut the edge off.
- Plum tree trunks turn brown, and a faint ground shadow stays under the figure.
## In code
SVG can draw the flat shapes and a rough edge with a filter. The dry brush and paper tooth need a texture picture laid over it.
## Pictures
![A painted fox with a plum scarf and a white tail tip: front, side, face](gouache-storybook-figure.webp)
![An empty painted meadow between two trees, an ochre path, blue hills](gouache-storybook-place.webp)

Both were made with the two prompts above, each after the look, and only made smaller. Model: MOSS-Image SFT, workflow image_moss_image_t2i, prompt enhancer off, seed 11. Licence: Apache-2.0, huggingface.co/OpenMOSS-Team/MOSS-Image-SFT, read 2026-12-20.
