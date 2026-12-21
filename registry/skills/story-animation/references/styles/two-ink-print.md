# Two-ink print
Only two ink colours on cream paper, with paper grain, rough edges and a dark colour where the inks overlap. The misprint of real prints has to be added in code.
- **Good for:** a campaign story, a news explainer, a music or event clip, a folk tale.
- **Not for:** skin colour accuracy, fine facial acting, products that need true colour.
- **Nearest look card:** `Printed dots` of the Skill `creative-direction`
## The look, to paste into every prompt
Old two-colour print on rough cream paper, made with only two inks: deep blue and warm orange-red, with a dark tone where both inks lie on top of each other. Bold flat shapes with a rough inky edge, visible paper grain and small gaps in the ink. The orange-red layer is printed slightly beside the blue one, so that a thin strip of paper shows. No third colour and no grey shading. A few large blocks make the background.
## Figures
- Face: three or four marks for brows, eyes, nose and mouth, blue on a paper-white face or left paper-white on a blue face.
- Colours that suit it: only the two inks and the paper. Name each one on its thing, never as a list.
- People and animals on two legs are six heads tall, long and angular, with large hands and boots.
- A person: a tall blocky figure, face in a few marks, skin as paper white or full ink.
- An animal: a strong side shape with a rough fill and a few hatch lines.
- A thing with a face: the object as a bold block with the same notch and bar marks.
- Feeling: the brow mark, the mouth bar, the lean of the whole shape.
## Light and camera
- Make the second ink **the light**: orange only where the light falls, bare paper for the brightest place, dark blue for all the rest.
- Let the night be one large flat field of blue, and carve the figures out of it.
- Gouge marks run away from the light like rays.
- Use hard cuts of shape: a face half in the dark, a figure as a black form before the light.
## Keep the same in every shot
- Only the same two inks and the cream paper; no third colour.
- One large shape that is always the same ink, such as the beard in paper white.
- If you add a misprint: the same distance and direction.
- Drifts: a third colour arrives, the edge becomes clean, the grain disappears.
## Character prompt
One wide picture on plain cream paper showing the same printed figure three times along one height line: whole figure from the front, whole figure from the side, and the face large. He is a tall thin lighthouse keeper of fifty, very dark skin shown as solid blue ink, with a long wide beard left as white paper. Blue coat, orange-red scarf, long boots, large hands. Brows, eyes and mouth are left as paper-white marks in the blue face. Two-ink print, rough ink edge, orange layer slightly off the blue, visible paper grain, flat light. No text.
## Place prompt
Wide 16:9 empty coast printed in two inks on cream paper. The lower third is a bare beach, left as plain cream paper with a few blue hatch lines, free for figures. Behind it a flat band of blue sea with a few paper-white wave lines, a big orange-red sun low on the right, with a dark overlap where the sun meets the sea, and a tall blue lighthouse at the far left. Cream sky. Flat light, the orange layer slightly off the blue one, paper grain everywhere. Nobody in the picture. No text.
## It goes wrong as
How sure: seen with MOSS-Image and Z-Image Turbo, one seed each.
- The misprint does not come: both inks fit almost exactly, and stronger words only add orange blocks. Lay the orange layer 4 to 6 pixels beside the blue one in code if you want it.
- A hat may arrive that nobody asked for. Write "bare head".
- In the side view a paper-white beard melts into the paper. Ask for a blue outline round it.
- The sea takes more room than "a flat band", so the beach for the figures is a slope.
## In code
SVG draws this well: two flat layers with a small offset and a grain filter. Three.js can do it with a two-colour shader, but the misprint needs care.
## Pictures
![A lighthouse keeper in two inks with a paper-white beard: front, side, face](two-ink-print-figure.webp)
![An empty beach in two inks with a lighthouse and a low sun](two-ink-print-place.webp)

Both were made with the two prompts above, each after the look, and only made smaller. Model: MOSS-Image SFT, workflow image_moss_image_t2i, prompt enhancer off, seed 11. Licence: Apache-2.0, huggingface.co/OpenMOSS-Team/MOSS-Image-SFT, read 2026-12-20.
