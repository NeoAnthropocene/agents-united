# Shadow theatre
Flat jointed figures cut from thin coloured leather, pierced with small holes, pressed against a cloth screen with light from behind.
- **Good for:** a fairy tale, an evening story, a fable with animals, a quiet campaign story.
- **Not for:** bright daytime, product detail, fine facial acting, anything with depth.
- **Nearest look card:** `Shadow theatre` of the Skill `creative-direction`; here the leather is coloured and glows
- **A living tradition.** Karagöz in Turkey, wayang kulit in Java and Chinese shadow puppetry belong to people who still practise them. Learn what their signs mean, name the tradition when you use it, and ask someone from it before a public piece. Any script comes from a person who reads it, never from a picture model. Keep to animals, plants and made-up creatures, never types of any people.
## The look, to paste into every prompt
Flat cut-leather picture seen on a pale cloth screen, with light from behind. Every shape is one flat piece of thin leather, dyed in a clear glowing colour: amber, red and green seen through it, darker where two pieces overlap. Small round and leaf-shaped holes are pierced in rows and patterns, and bright light shines through them. The edges are crisp. The cloth shows a fine weave and a soft glow that is brightest in the middle and darker at the corners. All shapes are strictly flat, shown from the side, with no shading and no depth.
## Figures
- Face: one side-view profile with a long pointed snout, one small pierced hole as the eye, a line cut for the mouth.
- Colours that suit it: amber, deep red, leaf green, indigo, one small accent of bright white in the holes. Name each one on its thing, never as a list.
- Animals and people on two legs are five heads tall, always in side view, with thin jointed limbs and a long thin stick up the back.
- An animal: a flat side shape with a pierced pattern on its body, a tail cut as a leaf, and ears of two pieces.
- A tree or a house: one flat piece, pierced with small holes in rows.
- Feeling: the head piece tilts on its pin, an arm lifts on its joint, the whole shape leans forward or back.
## Light and camera
- Put the light **behind** the cloth, never in front: the colours glow, the holes shine, and the figures grow sharp when they touch the cloth.
- A figure that moves away from the cloth turns soft and large. Use it for a ghost or a dream.
- Camera straight to the cloth. Move sideways along it, not round it.
- Light from the front makes flat cardboard shapes.
## Keep the same in every shot
- The same count of pieces: head, body, two arms, two legs, tail, one stick.
- The same colour on each piece, the same pierced pattern on the body.
- Always side view, facing the same way for the same figure.
- Drifts: shading and depth creep in, the figure turns to face the camera, the holes close up, the cloth goes plain black.
## Character prompt
One wide picture on a plain pale cloth screen showing the same cut-leather figure three times along one height line: the whole figure in side view walking, the whole figure in side view standing still, and the head large. It is a fox that stands and walks on four legs like a real fox, never upright, with a long pointed snout, two tall ears, and a big leaf-shaped tail. The body is amber leather, the tail deep red with green leaf holes, the ears indigo. Rows of small round holes are pierced along the body and the tail. Thin pins join the head and the four legs to the body. One thin stick rises from the back. Light from behind, a soft glow in the cloth. No text.
## Place prompt
Wide 16:9 empty night garden cut from coloured leather and lit from behind on a pale cloth screen. The lower part is one long flat strip of dark green leather, the ground, free for figures. Behind it stand three flat trees pierced with small leaf holes, a low indigo wall, and a round amber moon in the upper corner. Light from behind, bright through the holes, a soft glow in the cloth that is darker at the corners. Only ground, trees, wall and moon. No text.
## It goes wrong as
How sure: MOSS-Image, seed 11, two tries for the figure, one for the place. The first line was seen; the others are expected, not seen.
- A fox whose words name its arms and legs stands upright like a person. Write "on four legs like a real fox, never upright" and join only the head and the four legs with pins.
- The figures turn into plain black shapes on an orange sky. Write "dyed glowing colours seen through thin leather, holes shining".
- A figure turns to face the camera, with two eyes. Write "strictly side view, one profile, one eye".
- A lamp or a candle gets drawn. Write "light from behind the cloth" and nothing else.
- Letters or script appear on the cloth. Leave signs out, and look at the corners.
## In code
SVG draws this well: one path per piece, small circles as holes in a darker colour, a glow made by a blurred circle behind, rotation around each pin. Canvas can move many pieces, but the soft glow of the cloth is easier in SVG with a blur.
## Pictures
![A fox of glowing amber leather with a red leaf tail, on four legs: walking, standing, head](shadow-theatre-figure.webp)
![An empty night garden of lit leather: three pierced trees, a low wall, a moon](shadow-theatre-place.webp)

Both were made with the two prompts above, each after the look, and only made smaller. Model: MOSS-Image SFT, workflow image_moss_image_t2i, prompt enhancer off, seed 11. Licence: Apache-2.0, huggingface.co/OpenMOSS-Team/MOSS-Image-SFT, read 2026-12-20.
