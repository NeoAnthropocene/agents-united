# Local scenarios: from the request to the workflow and the words

For pictures and film on the user's own ComfyUI with FLUX 3, Qwen-Image 2.1, MOSS-Image, MiniMax H3, LTX 2.5 and SeedVR2. The user describes a result, not a model. Find the row, run it, look at the result, and name the workflow in your report. Exact words on a poster, a swapped product, skin and light: [the Ideogram playbook](ideogram-playbook.md) is the first stop.

## Run a row

The names in the second column are on the first shelf of the workflow index (`creative-tech-triage`, `references/workflows/index.md`). From the project folder, with the scripts of that Skill:

```bash
node <creative-tech-triage>/scripts/workflow-catalog.mjs find new-angle
node <creative-tech-triage>/scripts/run-template.mjs show turn-the-object
node <creative-tech-triage>/scripts/run-template.mjs run turn-the-object --file media/assets/teapot.png --set "459:484.on_false=<your words>" --seed 41 --out media/assets/teapot-side-a1
```

`find` says what is ready on this computer and what is missing. `show` names the field for your words, and the files and sizes. One job at a time; when ComfyUI is busy, come back later.

**Licence first.** It decides between two rows that both fit; the triage asks the user.

| Model | A sale or a client job |
|---|---|
| FLUX 3 Klein | Results yes, below US$5 million revenue a year; look at every result before it goes out |
| Qwen-Image 2.1 | No: research and evaluation only |
| MOSS-Image, SeedVR2, FILM | Yes (Apache 2.0) |
| Kandinsky ImageSR 2.0 | Yes (MIT) |
| MiniMax H3 | Yes below US$20 million revenue a year, with "MiniMax H3" shown on the product. Not licensed in the EU, the UK, South Korea and the USA, not even for a private clip: take LTX 2.5 there. A user there can request a licence with the "MiniMax H3 License Request Form" (https://platform.minimax.io/h3-license); a request is not a granted licence, so the exclusion stands until MiniMax has said yes in writing, and the user fills the form in, never an agent. |
| LTX 2.5 | Yes below US$10 million revenue a year |

## Pictures

| The user says something like | Take | Words that worked | Look for |
|---|---|---|---|
| "a photo of ..." | `quick-photo` | The whole scene: who or what, where, light, lens, framing. End with "No text" | Hands; letters that nobody asked for |
| "a photo for a large print" | `large-photo`; for a sale `quick-photo`, then `image_kandinsky_sharp_large` | The same | Fine detail at 100 percent |
| "make it larger", "sharper for print" | `image_kandinsky_sharp_large`; `image_seedvr2_keep_grain` when it is not ready or the grain must stay | None: it takes no words. Creativity 4 for a painting or a product, 1 for a face, a logo or words | Eyes, glasses and small letters beside the source |
| "take her out of the picture" | `photo-edit` | "Remove the woman and the wrench in her hand completely. Show the empty workshop behind her: continue the pegboard with tools, the workbench and the wall. Keep everything else exactly as it is." | What was made up behind her. Qwen left her standing in two of two tries |
| "the same woman, on a park bench" | `photo-edit` | "The same woman with the same face, short silver hair, round glasses and mustard cardigan now sits on ..." Say "full figure" when you need it, and "no text on the book" | Her face beside the source |
| "put our teapot in her hands", "her in his place" | `image_flux3_two_pictures` | "Replace the man in `<ref_image_0>` with the woman of `<ref_image_1>`. She sits in the same place and pose. Keep her face, ... Keep the cafe, the light and the framing of `<ref_image_0>` exactly." | Face, hands, the size of the object. A real person only with consent |
| "we need it as a banner", "for a story" | `image_flux3_new_frame` | Wide: "Keep the woman exactly as she is and at the same scale, on the left third. Continue the workshop to the right: ..." Tall: "The carton fills only the middle half of the width and stands in the lower third" | Without a size in the words, the subject grew to fill the tall frame |
| "from the other side" | `turn-the-object` | "Turn the camera 45 degrees to the left around the carton, so that its front and its left side are both visible. Keep the carton, the red paper and the words EMBER No. 4 exactly. Same background, same light." | The side that you asked for; made-up parts of a side that the source does not show |
| "make a photo of my sketch" | `photo-edit` | "Turn this pencil sketch into a photograph of the finished room. Keep the position, size and outline of every object: ... No pencil lines, no text." and the materials | Each object against the sketch |
| "the title on top, the cook on the left, ..." | `layout-boxes` | One box for each part, with its own words; the overall style in the prompt. Pixels of the canvas | Spelling, counts |

The boxes of `layout-boxes` are a list, given twice (`25.editor_state` and `25.last_incoming`). `type` is `text` or `obj`:

```json
[{"x":60,"y":60,"width":904,"height":170,"metadata":{"type":"text","text":"NIGHT MARKET","desc":"Large bold condensed cream capitals, on one line.","palette":[]}},
 {"x":80,"y":280,"width":400,"height":560,"metadata":{"type":"obj","text":"","desc":"A young cook tosses noodles in a steaming wok.","palette":[]}}]
```

## Film

The words for H3, with examples: [its card](models/minimax-h3.md). For LTX 2.5: [its card](models/ltx25.md), one paragraph of 4 to 8 sentences. Both make the sound with the picture.

| The user says something like | Take | Words that worked | Look for |
|---|---|---|---|
| "let her say this line" from a picture | `talking-clip`; the final with `video_minimax_h3_i2v` | "The scene opens exactly on `<Picture 1>`: ... [1s-4s] She says in a warm, calm voice: \"...\" ... Camera: static. Audio: ... No music, no text." | Mouth; the tool or cup in the hand, which can change shape; the line itself is for the user to hear |
| The same, where H3 is not licensed, or larger and faster | `video_ltx2_5_i2v` | "Use the provided start image as the first frame." then who is there, the movement, the line in quotes, the camera, the sound | The thing in the hand: a wrench dissolved when she moved it fast, so keep the hand quiet |
| "the dog runs and catches the ball", "more energy" from a picture | `video_h3_strong_movement` | "real-time speed, no slow motion", then the action by seconds: "[0s-2s] The dog sprints to the ball, sand and water spray from its paws ..." and "Camera: follows the dog with a fast pan, low." | Legs and paws; whether it turned round when the words said so: only `video_minimax_h3_i2v` did that |
| "let her dance like in this clip" (real people only with consent) | `video_h3_move_like_this`; for an invented figure `moves-for-a-figure` | Who is in `<Picture 1>`, what she wears below the picture's edge, the place, and the same moves in words by seconds: "[1s-3s] She raises both arms sideways and up over her head." | Her face: small in the frame it turns soft. Parts that the clip does not show, such as hands above the edge |
| "a film of a cyclist at dawn", no picture | `quick-film`; the final with `video_minimax_h3_t2v` | Each shot by seconds: "[0s-2s] Wide shot: ... [2s-5s] Closer: ..." then the camera and the sound | The cut between the shots, wheels and hands. `video_ltx2_5_t2v` made a fine first shot and then blurred over in place of a cut: give it one shot |
| "this woman with this teapot" | `person-and-product`; with more life `video_pika_h3_flex_ref2va` and `--set 115.megapixels=0.4` | Say who is in `<Picture 1>` and what is in `<Picture 2>`, then the action by seconds | How many cups there are; the product's shape and the number of its parts: a teapot poured from a second spout; the top of her head; things from the background of her picture, such as the tools of her workshop in the new kitchen |
| "turn the box", "from here to there" | `video_h3_start_and_end`, or `square-product-turn` (LTX 2.5) | "opens exactly on `<Picture 1>` and ends exactly on `<Picture 2>`", and what happens between. Make the second picture with `turn-the-object`, or for a sale with `photo-edit` | Label and edges in the middle frames |
| "the same voice in another scene" | `video_h3_same_person_and_voice` | "Her voice is the voice in `<Audio 1>`." | Whether it is her voice: the user hears it. A real voice only with consent |
| "make the shot longer" | `video_h3_continue_with_sound` | "The same shot goes on without a cut. [0s-2s] She is silent, her mouth closed. She turns to the window. [2s-4s] She says ... [4s-6s] She smiles, silent." Give every second a part | The join, at the old end of the clip. Nonsense words before the line: listen, or ask the user to |
| "she lifts the teapot, pours, and drinks", one action that flows on | One start picture (`quick-photo` for the empty room with a chair, then `image_flux3_two_pictures` for her, then for the pot), then `one-long-take` from it | "one single unbroken shot without any cut, the camera is locked", who she is, then second by second without a pause: "From 0 to 2 seconds she reaches with her right hand for the handle, her eyes follow her hand. From 2 to 4 seconds she lifts ..." Also what the other hand does, and "The movements flow into each other and never stop." | Her hands and the shape of the things in them, every second. Her face, small in the picture. The sound: pouring was nearly silent |
| "then she sips, puts the cup down and says one more line", the same action past 15 seconds | `one-long-take` as above, then `video_h3_long_take_chain` from the same start picture: clip 1 with load 0 and save 1, clip 2 with load 1 and save 2 and `23.last_clip=true`. For a sharp film, then `video_h3_long_take_chain_upscale`: once per clip, then once with `5.make_movie=true` | For clip 2: "the same single unbroken shot continues without any cut", "The shot opens on exactly the framing it already has", what she holds, then about two seconds of small movement (a smile, a breath) before the next action, and the new line once | The join, with eyes and ears; that the last word of the last clip is there. Put the clips end to end as they come, unless they are made sharp |
| "a film of three shots with the same woman and our teapot", "she comes back in" | Where the story has a cut: one start picture as in the row above, and each shot from it or from a close crop with `one-long-take`. An exact end: `picture-to-picture`. Past 15 seconds, or where a movement must go on: `video_h3_next_shot_same_people`, with the words of the next column | "The same kitchen, the same shot goes on without a cut. Keep her face, glasses, grey hair and mustard cardigan from `<Picture 1>`, and the teapot's shape, glaze and bamboo handle from `<Picture 2>`. Take only the woman from `<Picture 1>` and only the teapot from `<Picture 2>`, not their rooms. The place is the kitchen of `<Picture 3>`: the same window, curtain and white walls." Then the action by seconds, from [1s-...]. `37.value` is the frame of the film that shows the place | Each join, with eyes and ears: the sound can jump there. Things from picture 3 that should be gone, such as a cup. Count the product's parts before you go on: each next shot copies a fault |
| "larger, sharper" | `video_twice_as_large`, each frame by itself; or `clip-twice-as-large` | None | Faces and grain at 100 percent; halos around edges |
| "slow motion" | `half-speed` | None | Limbs in fast movement; the sound is too short afterwards |
| "more fluid" | `utility_video_frame_interpolation` | None | The same |

**One action is one take.** From one picture, up to about 15 seconds, with the whole story in its words. Do not cut an action into clips and do not give it last pictures: she stops at every one of them. Cut where the story cuts.

**A film of several shots.** Write one line per shot first: what happens, who is in it, the words spoken, the seconds. Describe each person in full in every line, with the same words each time. Keep a spoken line short: about two and a half words a second. With the same person or product in several shots, make one start picture with everything in its place and take each shot from it or from a close crop, the camera still. Let a shot go on from the last one (`video_h3_next_shot_same_people`) only for one movement that must not be cut. For separate scenes make one picture per shot, let the user choose, then make the clips from the pictures. Music and a narrator go over the finished cut, not into each clip.

## What we know, and what went wrong

Run on 2026-12-18 and 19 by Team RETOUCH on one 16 GB NVIDIA card with 96 GB of memory, ComfyUI 0.49.0 and int8 files, mostly one seed each. It shows that these work here, not how often they fail.

- **The fast LoRAs of H3 come in two kinds.** `fl2v` is for a start picture and for words alone, `ref2v` for reference pictures and for copied moves. The `fl2v` file with references gave ghosts. Take 8 steps: an older file with 4 gave dark spots after second 6, and a garish drawing from words alone.
- **Pika H3 Flex** also comes in these two kinds and runs in six steps with the sampler `lcm`. With references it was as true to the person and the teapot as the fast LoRA, with a warmer smile. Its 4-step files saved 8 to 11 seconds a clip. For a spoken line the fast LoRA was cleaner: Pika began to speak before its second.
- **A clip with copied moves always gets its own sound.** A voice spoke nonsense in six of six clips, with three wordings against it. `video_own_sound` replaces the track; the raw clip is not for delivery.
- **The product bends to the action.** In two of four teapot films of 2026-12-19 the cup stood on the side away from the spout. In one the teapot grew a second spout and kept it in every later shot; in the other the spout changed sides for the pour. The agents had looked and reported "the same teapot". With the cup at the spout it was right in two of two. So place the cup there in the first still, and count the parts. In a fifth film the cup was right, but the shots went on without a cut: the pot turned around to pour and back again, and the maker reported "spout on the left in every second". The film that the maintainer liked best by far had one start picture and three shots cut from it.
- **First and last picture.** Added to the film above on 2026-12-20, after the maintainer asked for it. With `picture-to-picture` the pot was lifted and poured the right way round in four of four takes. The last picture decides: in four of four first tries the picture model had turned the pot, and the film would have followed. What helped: the whole pose in one instruction, "on the right side of the cup, the spout on the left, the spout does not change sides". Three edits one after the other made a cardigan look embroidered; one edit of the clean picture kept it. The maintainer still refused this film: the words "keep her face exactly the same" had frozen face and body. Say who she stays, and what moves: eyes, head, shoulders, the free hand. And the cup stood on the wrong side for her right hand: the picture models turned the pot in seven of seven free tries. With the pot beside that hand and the cup in front of her it was right in 14 of 14. Four new clips between such pictures were refused as well: not one flowing movement, because she came to rest at each picture.
- **One long take.** The same story in one take of 14.4 seconds from the first picture alone was the film that the maintainer approved, on 2026-12-20 ("This is the method"). With a last picture added the cup changed its shape. One seed each. What was still weak: small puffs of steam beside the arm, fingers blurred for about a second, and the face. The face was tested on 2026-12-20 with the same seed and words: rendered at 1344 x 768 (544 seconds, 15.5 GB of the card) it had clear eyes, lenses and teeth; at 1152 x 640 (310 seconds) nearly as clear; a second pass of H3 over the small take (319 seconds more) left it smoother and softer; a face a quarter larger in the first picture was clearer at the same 150 seconds. The steam stayed in every take, also without a word about it.
- **A person in a close-up of the product** sits wrong: the table of that picture has no edge and no chair, and her body grew out of it. Make the room first.
- **Say the age for a voice.** "A woman with grey hair" spoke like a woman of 20 to 40 in two of two takes; "an old woman of about seventy, in the low, warm, slightly husky voice of a grandmother" like one of 65 to 75 in two of two (one listening model, blind).
- **Copied moves** were followed in every frame we looked at, by the woman and by a tin robot, in six clips from one source clip. Larger (1344 x 768) her face was better and took four minutes. Leaving the dancer's face lines out did not help a small face.
- **Several shots with the same person.** Three joined shots (16.5 seconds) held a woman, a teapot and a kitchen, and the joins showed no jump in the frames we looked at. The old way, without pictures, was as good while she stayed in view. When she left the view and came back, it brought another woman with another teapot; with the pictures she was the same, in two of two tries with a frame of the film as picture 3. Without that frame the workshop of her portrait replaced the kitchen once. A model that can hear found every word complete, and a sudden change of the sound at a join in two of three films. Not tried: more than three shots, two people.
- **Time** once loaded: a picture 4 to 18 seconds, 45 at 2048 pixels; 5 seconds of H3 film about 105 seconds, or 60 with the fast LoRA, or 50 with Pika; 10 seconds 240, or 120 with the fast LoRA; copied moves 130 to 140; 5 seconds made twice as large 150 to 180. So for one take the full size is faster (137 with Pika at 1344 x 768, against 57 and 150), and from the second take on small takes and one enlarging are faster; the enlarged ones were also a little sharper. LTX 2.5 at 0.9 megapixels: 5 seconds in 45 to 55, 10 seconds in 81.
- **Turning a teapot**: FLUX 3 changed the light and left it as it stood; Qwen turned it.
- **FLUX 3 writes**: books and signs fill with letters that mean nothing.
- **Splitting a long clip** for SeedVR2 saves memory and leaves it a little softer, with a faint halo on some edges.
- **H3 fills a time without words with nonsense speech.** "She turns her head and says ..." gave two seconds of babble before the line, with 4, 8 and 20 steps. With timed parts and "silent, her mouth closed" it was gone in two of two tries. No picture and no loudness shows it: somebody must listen.
- **Voice:** the user heard the same voice in the first clip, in the new scene and in the longer clip. The clearest was `talking-clip` with 8 steps and 10 seconds; LTX 2.5 was clearer than clips with 4 steps, but the hand with the wrench moved oddly. That was the older fast file; with the newer one, and in the longer clip with timed parts, the voice sounded right to the user too.
- **Sound effects of H3 can be very quiet** (pouring tea at -46 dB, speech at -11). Raise them in the mix. LTX 2.5 is fully silent between two spoken lines: lay a quiet room sound under it.

**Tried with an agent, same day:** a picture designer and a motion designer (Sonnet) got one ordinary request each and no workflow name. The first took the two FLUX rows, because the shop sells the tea, and was done in under a minute. The second took `talking-clip` with 8 steps for 10 seconds, saw that the wrench changed its shape, and said so.

**Tried again on 2026-12-19** with five ordinary requests, again without a workflow name: two for the motion designer, one for the picture designer, two for the lead with the whole team. What the first round showed, and what we changed:

- **The team took the long way.** For "the same woman pours from the same teapot" it made three stills, three clips from them and a computed sound, in eight minutes, and handed over picture and sound as two files. `find` had shown only "image to video". It now names the neighbouring jobs. In the second round the team took `person-and-product` at once; its first clip, with sound, took 69 seconds. It made three takes: a second cup in the first, her head cut off in the second, tools of her workshop on the kitchen wall in the third.
- **The moves stayed vague** ("the same moves as the reference video"), because nobody could look into the source clip. With `run-template.mjs look` the second designer wrote them by seconds. Both clips followed the dancer; the second also kept her white top, which had turned blue.
- **A poster with exact words** was drawn in code and not with `layout-boxes`. That is a fair choice: the words were right and stay editable.

Ideas and settings were read in the workflows of The_frizzy1 (MIT, https://github.com/Thefrizzy1/The_frizzy1-Workflows) and built new with ComfyUI's own nodes. Not used, because their files or third-party nodes are not here: the 2K LoRA of H3, pi-H3, the fast versions of Qwen and MOSS, the control model of Qwen, the control LoRAs of LTX 2.5.
