# Pen and ink
Figures and places drawn with a fine steel nib in black ink on white paper, shaded with crossing lines and tiny dots.
- **Good for:** cities, history, mystery, documentary, old-town stories.
- **Not for:** bright joy, products, crowds in colour, fast action.
- **Nearest look card:** `Copperplate engraving` of the Skill `creative-direction`; here the lines are loose and drawn, not engraved.
## The look, to paste into every prompt
Drawing made with a fine steel nib and black ink on smooth white paper. Every shape is built from lines that run from hair-thin to firm, with crossing lines for the dark parts and tiny dots for the soft parts. Edges are open, with small gaps and a few stray strokes. There is no fill, no grey and almost no colour, at most one pale warm wash behind a single area. The paper stays white where the light falls. Light is from one side, shown only by where the lines gather. Nothing is smooth, glossy or painted.
## Figures
- Face: a few thin lines for brow, nose and chin, two small dots for eyes, glasses drawn as plain circles. Light hatching on one cheek. No heavy outlines, no caricature.
- Colours that suit it: black ink on white, with one pale sepia wash at most. Name the wash on its thing, never as a list.
- People on two legs are seven heads tall, with long folds in the clothes drawn by a few hatched lines.
- A thing: an outline in firm line, with hatching on the shaded side only.
- Feeling: the head bends, the shoulders drop, the hands grip the books. The glasses never change.
## Light and camera
- One light from the left. Shade is cross-hatching on the right of every shape.
- Keep the camera still, eye level, like a drawing on a page.
- In motion the lines boil: redraw the hatching each frame, keep the outlines the same.
- Smooth grey shading turns it into a photograph.
## Keep the same in every shot
- The same line weight, the same hatching direction, the same glasses.
- The same size of figure against the same white page.
- Drifts: the lines turn grey and soft, colour spreads, the drawing becomes a cartoon.
## Character prompt
One wide picture on a plain white paper ground showing the same pen and ink figure three times along one height line: the whole figure from the front, the whole figure from the side, and the head and shoulders large. It is an elderly bookseller, seven heads tall, with thin white hair, round wire glasses, a long buttoned waistcoat over a collarless shirt, loose trousers, and a tall stack of books held against the chest. Fine nib lines, cross-hatching on the right side, stippling on the cheeks, no colour. No text.
## Place prompt
Wide 16:9 empty narrow old-town lane drawn in pen and ink. The lower part is a wide bare cobbled strip with a few stone steps, free for figures. On both sides stand tall crooked houses with shuttered windows and hanging shop signs that show only small drawn pictures, a boot and a loaf, no letters. Crossing lines for the shade, stippling on the stones, a thin strip of sky, one pale wash. No figures. No text.
## It goes wrong as
How sure: MOSS-Image, seed 11: both pictures came right on the first try, and the shop signs show only a boot and a loaf. The first line was seen; the others are expected, not seen.
- The figure's tone comes as soft grey shading, more pencil than ink. Write "tone only from crossing ink lines and dots, no grey shading" when it must read as pure ink.
- Made-up letters appear on the shop signs and book spines. Write "signs show only small drawn pictures and plain blank boards, no letters, no words, no numbers".
- The lines turn into soft grey shading. Write "only black nib lines, cross-hatching and dots, no grey fill".
- Colour spreads over the page. Write "black ink on white paper, one pale sepia wash at most".
- The drawing becomes a smooth cartoon. Write "thin uneven nib lines with small gaps, hatched shade".
- The page turns into an old yellow parchment. Write "clean white paper".
## In code
Fair. A hatching shader can turn dark areas into crossing lines, and an edge filter plus a small wobble each frame gives the boiling line. The result looks like a filter on a 3D shape, tidier than a real hand drawing. A picture model draws the figure and the lane better.
## Pictures
![An elderly bookseller with round glasses and a waistcoat carrying a stack of books, in pen and ink: front, side, head and shoulders](pen-and-ink-figure.webp)
![An empty narrow old-town lane with steps, cobbles and hanging picture signs, in pen and ink](pen-and-ink-place.webp)

Both were made with the two prompts above, each after the look, and only made smaller. Model: MOSS-Image SFT, workflow image_moss_image_t2i, prompt enhancer off, seed 11. Licence: Apache-2.0, huggingface.co/OpenMOSS-Team/MOSS-Image-SFT, read 2026-12-20.
