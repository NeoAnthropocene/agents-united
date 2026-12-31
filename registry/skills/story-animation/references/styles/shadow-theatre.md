# Shadow theatre
Flat jointed puppets cut from thin translucent hide, richly painted and pierced, pressed against a lit paper-cloth screen and moved by thin rods from below.
- **Good for:** a fairy tale, a legend, an evening story, a fable, a quiet campaign story.
- **Not for:** bright daytime, product detail, fine facial acting, anything with depth.
- **Nearest look card:** `Shadow theatre` of the Skill `creative-direction`; here the hide is coloured and glows
- **A living tradition.** Karagöz in Turkey, wayang kulit in Java and Chinese shadow puppetry belong to people who still practise them. Learn what their signs mean, name the tradition when you use it, and ask someone from it before a public piece. Any script comes from a person who reads it, never from a picture model. Make your own characters: never a tradition's stock characters, never a caricature of any people.
## The look, to paste into every prompt
Traditional shadow theatre seen from the audience. Flat jointed puppets cut from thin translucent hide are pressed against a stretched screen of warm cream paper-like cloth with fine fibres, lit warmly from behind. The light passes through the hide, so the puppets glow honey brown and amber, with parts dyed deep red, green and indigo, all outlined with fine dark painted lines and covered in dense ornament: flower scrolls, zigzags, rows of tiny punched dots, and small cut-out holes where bright light shines through. Joints are small round pivots. Thin dark wooden rods meet the puppets at the neck and hands and run down at an angle out of the bottom of the screen, with soft grey shadows on the cloth. The screen glows brightest in the middle and darkens to warm brown at the edges, and a dark ledge runs along the bottom. Parts touching the screen are sharp; anything held away from it is soft, grey and doubled. Everything is flat and in strict side view, with no shading and no depth.
## Figures
- Face: one side-view profile, one almond eye cut as a hole, the mouth one fine painted line; an animal gets a long snout.
- Colours that suit it: honey brown, amber, deep red, leaf green, indigo, light shining through the holes. Name each one on its thing, never as a list.
- People are about six heads tall, always in side view, with long arms jointed at shoulder, elbow and wrist; animals are side-on shapes with jointed legs.
- Clothes are big flat pieces covered in pattern, and they carry the character more than the face.
- A tree or a house: one tall flat set piece, painted and pierced, standing at the side of the screen.
- Feeling: the head tilts on its pivot, an arm swings up on its rod, the whole puppet leans forward or back, or presses to the cloth and draws away.
## Light and camera
- Put the light **behind** the screen, never in front: the hide glows, the holes shine, and the puppets grow sharp when they touch the screen.
- The rods are part of the look: they cross the screen at an angle from below and move with the hands.
- A puppet that moves away from the screen turns soft, grey and large. Use it for a ghost, a dream or an entrance.
- Camera straight to the screen. Move sideways along it, not round it.
## Keep the same in every shot
- The same pieces: head and body, two arms, two legs, two rods, and the same pivots.
- The same colour and the same pattern on each piece.
- Always side view, facing the same way for the same figure.
- Drifts: the puppet turns to face the camera, shading and depth creep in, the rods vanish, the screen turns plain black.
## Character prompt
One wide picture on the lit screen showing the same hide puppet three times along one height line: the whole figure in side view walking, the whole figure in side view standing still with the staff planted, and the head and shoulders large. It is a young traveller facing right, in a knee-long coat dyed deep red with a flower scroll pattern, loose indigo trousers, soft pointed amber shoes, a round green cap with one feather, and a long walking staff. The face is flat honey-coloured hide in a stylised profile drawn with one dark painted outline and one large almond eye, with no shading; the hair is one flat painted piece, no strands. Each arm is a separate cut piece. Round pivots show at the neck, shoulder, elbow, waist and knee. Two thin dark rods meet the neck and the free hand and run down at an angle out of the bottom. No text.
## Place prompt
Wide 16:9 empty shadow theatre screen lit from behind, with no puppet figures. On the right stands one tall hide set piece: a two-storey house with a pointed roof, a balcony and many small cut windows, dyed red, green and amber with dark painted ornament, glowing where the light passes through. On the left stands a flat hide tree with curling branches and pierced leaves. The middle and the lower part of the screen are bare glowing cloth with fine fibres, free for figures. A dark ledge runs along the bottom, and a dark red fringed curtain hangs along the top edge. No text.
## It goes wrong as
How sure: MOSS-Image, seed 11, two tries for the figure, one for the place. The first two lines were seen; the others are expected, not seen.
- Without the word "traditional", rods, a ledge and dense ornament, the model makes a glowing toy on a plain cloth, not a puppet on a screen. Keep all four in the look.
- A face asked only for "a profile" comes back shaded like a portrait, with strands of hair. Write "a stylised profile with one dark painted outline, no shading, the hair one flat piece".
- A four-legged animal whose words name its arms stands upright like a person. Write "on four legs like a real animal, never upright" (seen with an earlier fox).
- The puppets turn into plain black shapes on an orange sky. Write "translucent hide glowing in colour, holes shining".
- A puppet turns to face the camera, with two eyes. Write "strictly side view, one profile, one eye".
- A lamp or a candle gets drawn. Write "lit from behind the screen" and nothing else.
- Letters or script appear on the screen. Leave signs out, and look at the corners.
## In code
SVG draws this well: one path per piece, small circles as holes, a pattern fill for the ornament, rods as thin lines, a glow made by a blurred circle behind, rotation around each pivot. Canvas can move many pieces, but the soft glow of the screen is easier in SVG with a blur.
## Pictures
![A young traveller as a painted hide puppet in a red patterned coat and green cap, in side view: walking, standing with a staff, head](shadow-theatre-figure.webp)
![An empty lit shadow screen with a painted hide house, a pierced tree, rods and a fringed curtain](shadow-theatre-place.webp)

Both were made with the two prompts above, each after the look, and only made smaller; the look then said "lit from behind by a warm lamp", and the last word was taken out afterwards, as a lamp word can draw a lamp. Model: MOSS-Image SFT, workflow image_moss_image_t2i, prompt enhancer off, seed 11. Licence: Apache-2.0, huggingface.co/OpenMOSS-Team/MOSS-Image-SFT, read 2026-12-20.
