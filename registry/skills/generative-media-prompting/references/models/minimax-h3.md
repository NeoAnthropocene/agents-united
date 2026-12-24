# MiniMax H3

Modes: [t2v](../modes/t2v.md), [i2v](../modes/i2v.md), [first-last-frame](../modes/first-last-frame.md), [reference-to-video](../modes/reference-to-video.md), [video-with-audio](../modes/video-with-audio.md), [multi-shot](../modes/multi-shot.md)
Runtime: ComfyUI >=0.47.0 (ComfyUI only, comfy-core nodes, no custom node pack; no stable-diffusion.cpp entry). Templates read at the commit in Numbers; one pilot on ComfyUI 0.49.0 (Numbers).
Stack entry: `video.a.minimax-h3.comfy` in creative-tech-triage holds the files, pinned revisions and licence facts. Use the prompt guidance below with its native templates.
Prompt family: one block of English text with a look line, timed parts and an Audio line, which makes the picture and the sound together

## Prompt

Write one block in this order. [S3] [S4]

1. A look line: the style of the footage, in plain words. Our pilot used "Natural live-action documentary footage."
2. With a start picture or references, open the scene on the picture by its tag: `The scene opens exactly on <Picture 1>:`, then say what is in it. Tags are `<Picture 1>`, `<Picture 2>` and so on for images, `<Audio 1>` for sound files, `<Video 1>` for a source video. Each kind is numbered on its own. [S2] [S3]
3. Timed parts, each in its own line: `[0s-1s] ...`, `[1s-4s] ...`. The Comfy text-to-video template uses this form. Keep the times in order, and end at the length of the clip. [S4] [P]
4. A line for the camera, for example `Camera: static, eye level.` The makers define no camera syntax. Their guide says to write the move in natural English: a type, then a size and a speed if they matter. [S2] [S3]
5. An `Audio:` line for the sound of the scene and for the music. Say what you want, and say "No music" if you want none. [S4] [P]
6. Last, what must not appear, written as a plain sentence, for example `No music, no subtitles, no text.` There is no negative prompt (see below).

Put text that must appear on screen in double quotes, spelled as it should show. The Comfy page says H3 handles clean, spelled-out text well. [S2] [S4]

Speech: say who speaks, how the voice sounds, and the exact words in double quotes, inside the part where it happens: `She says in a warm, calm voice: "..."`. Write the words in the language they are spoken. The maker names these languages as stable: Arabic, Chinese, English, French, German, Italian, Japanese, Korean, Portuguese, Russian, Spanish; others vary. [S2] [P]

The two sources differ on the form. The maker's guide (written for its hosted prompt rewriter, H3-Context-IR) uses labelled sections (`integrated_multimodal_description:`, `overall_soundscape:`, `non_diegetic_music:`), `[Shot 1]` parts with cut times as `At 00:03.500`, and speech inside `<d>[English] ...</d>`. [S2] [S3] The Comfy templates use `[0s-1s]` parts and an `Audio:` line. Our pilot used the Comfy form and the parts were followed in time order. On 2026-12-24 we also ran the labelled form in ComfyUI. In a first set of 18 reference clips with one or more pictures, with the sections `subject_definitions`, `summary`, `detailed_description`, `overall_soundscape` and `non_diegetic_music`, the line `<Subject 1> is the woman in <Picture 1>` and speech as `<d>[English] ...</d>`, all followed the text. The speech recogniser of Windows found the ordered line in five of the six speaking clips and was unsure on one. [S3] [S4] [P]

## Negative prompt

Do not write one. The templates use a BasicGuider (no CFG), and the makers' page does not mention a negative prompt. State wanted traits and exclusions in the positive text. [S2] [S4]

## Rules for a shot with people

Ours where marked [P]; the rest is one studio's experience with H3, not tested by us one by one. [S9] [P]

- **The same person.** Use the same full words in every shot: age and build, face, skin, eyes, hair, one mark, then every piece of clothing with colour and material. With one portrait as the reference and six shots, two came back with wrong clothes: a shirt that the text did not name was gone, and once jeans that the text did name became a leather skirt. The face stayed the same in all. With every piece named, one of 24 later clips had a wrong piece (high boots for ankle boots). So look at the clothes in each clip. In a close shot leave out what is below the frame: with jeans and boots in the text a knee or a boot lay on the bench in 4 of 6 clips, without them in 0 of 6. [P]
- **One portrait is enough.** We compared one portrait with a front and side pair plus a character sheet, twelve clips each. Wrong clothes, hair or scar: one clip against none, too little to tell them apart. With the pair and the sheet, in one clip the reference pictures shone through for almost the first second, and one put a second copy of the woman beside her. In the twelve with one portrait neither happened; one of those had thin light lines over the hair. [P]
- **The same place and the same thing.** Give each one picture and one full description, and the same words in every shot. Twelve clips of four shots each: with the portraits only, 11 had a wrong place or a wrong radio; with a picture of the empty place and one of the radio beside them, 3 had. The words were the same, and the people did not suffer. [P]
- **One picture of the place per view.** The camera stays where the picture of the place was taken: with one wide picture 0 of 3 close shots had the ordered size. With an enlarged crop of it 9 of 9 had, and with a picture from the other end of the room 9 of 9 had that angle. In the last twelve of these no clip had another place or thing; in the first six, with older words, two had. In 2 of the last 6 close shots the woman was there twice, although the text said "One person is in the frame": make more than one take. H3 made the other angle from the first picture as a still, `30` s; one of four seeds only repeated the old view. [P]
- **Where they look.** Say it as something to do: "keeps her lowered eyes on the dial", "her face turned to the right edge of the frame, she waves to the man who walks away". Clips with a wrong glance went from 6 of 12 to 1 of 12. More on this in `references/film-consistency.md` of the Skill `workflow-creative-production`. [P]
- **What to write.** Say what is there. The studio's tool refuses "no", "not" and "without" in the description of the picture. Keep the one closing line that says no music, subtitles or text: our clips with it were fine. [S9] [P]
- **Only what a camera sees or a microphone hears.** Feelings are visible movements of the face. No praise words (beautiful, 8k, masterpiece): name real detail. Add grain and lens effects after the render. [S9]
- **Action.** Write its start, its way and its end, up to the last frame. A walk says its direction to the camera. [S9]
- **No tripod in the words.** "The camera is fixed on a tripod" put a small tripod into the picture in 2 of 6 close shots. Write that the camera stays still. [P]
- **Camera and frame.** One angle per shot, and one named camera move, or say that framing and background stay the same. Name only who and what is in the frame. [S9]
- **Faces and lines.** Medium close or closer. Use quotes only for spoken words or words on screen. [S9]

## Modes and phrasing

- [t2v](../modes/t2v.md): look line, timed parts, Camera, Audio. No pictures are connected to the image-to-video node. [S4]
- [i2v](../modes/i2v.md) and [first-last-frame](../modes/first-last-frame.md): the same node takes a first and, if you want, a last frame. Open on `<Picture 1>` and make the first sentence match the picture. With two frames, describe the motion between them, not two stills. The maker's guide says to keep to one shot for first and last frame unless asked. [S2] [S3] [S4]
- [reference-to-video](../modes/reference-to-video.md): use the reference node, not the image-to-video node; reference inputs on the other templates are ignored silently. Name each reference by its tag and say what to take from it (the person, the object, the voice). Describe how the references relate to the shot in natural language. The maker allows nine images, three videos and three audio files, twelve files in all. [S1] [S2] [S4]
- Continuing a shot (the continuation template, a start picture taken from the last frame of the clip before): describe only the next part, and open on `<Picture 1>` as the last moment of the clip before. Keep the same look line, person and sound as the clip before so the join holds. The Comfy page says to describe the next segment; it gives no wording beyond that. [S4]
- Going on with the same people (`video_h3_next_shot_same_people`, the reference node and the guide node together): the last `22` frames and their sound lead in, so describe the join as one shot that goes on and start the new action at `[1s-...]`. Say what each picture gives and what it does not: "Take only the woman from <Picture 1>, not her room. The place is the kitchen of <Picture 3>." Picture 3 is a frame of the film. [P]
- [video-with-audio](../modes/video-with-audio.md) is the normal case: picture and sound come from one pass. [S2] [S3]
- [multi-shot](../modes/multi-shot.md): one timed part per shot. The maker's guide says a cut should add new information, and a change of distance alone is a camera move; it uses cut words such as "the camera cuts to" and uses dissolves or fades only when asked. Our pilot did not test multiple shots. [S2] [P]

### ComfyUI notes

- Length is set in seconds; the template turns it into the next valid frame count (see Numbers). Size comes from a resolution selector in steps of the multiple in Numbers. [S4]
- The turbo files are made for one mode each. The Comfy page says to test at a fixed seed before stacking style LoRAs. [S1]
- Turbo rules: an `fl2v` file is for a start picture, first and last frame, and text to video. A `ref2v` file is for references and for the pose mode. Do not swap them: an `fl2v` file on references gave a broken picture. Take the newer 8-step files in Numbers with `8` steps. The Comfy page says to keep turbo off when references need a tight match; in our pilot the person and the teapot held. [S1] [S4] [S6] [P]
- Strong movement: the Pika H3 Flex LoRAs, one for each of the two models, six fixed steps, sampler `lcm`. Write "real-time speed, no slow motion", as the maker's own examples do. Do not stack them on a turbo file. [S7] [P]
- Moves from a clip: the Fun ControlNet Union file reads a control video. A pose finder draws the moves as lines, so the person, place and sound of that clip are not copied. Say the same moves in words, by seconds. It also takes depth and edges, which we did not try. [S8] [P]

## Styles

Strong (maker claim, paraphrased): live-action look with voice, effects and music made together; clean on-screen text. Our pilot used the documentary look for a person speaking. Weak (our pilot): hand and tool were slightly softer in fast movement with turbo. We have no test of animation or other styles. [S2] [S4] [P]

## Failures and fixes

- References ignored: you used the image-to-video node. Use the reference node. [S1]
- The clip ends with a cut to a portrait picture (three of 36 reference clips, after about second 3.5): run the clip check of `audiovisual-review`, then shorten the clip or take another seed. [P]
- Ghosting and wrong colours with references at turbo: a first-and-last-frame (`fl2v`) turbo file was used. Take the `ref2v` file. [P]
- A soft or smeared face in a wide shot: the face has too few pixels. Film closer, or make the clip larger. [P]
- Dark spots late in a long clip, or a garish drawing from text alone, at `4` turbo steps: take `8`. [P]
- The room of a portrait replaces the place of the film: say "only the woman, not her room", and give one frame of the film as a third picture. A portrait cut out on plain grey also worked, with a dark outline around her hair. [P]
- A sudden change of the sound at a join: keep the new shot's `Audio:` line close to the one before, and lay one room sound under the whole film in the mix. The cure in the mix is our advice, not tried. [P]
- Nonsense speech before or between the lines: give every second a timed part, and write "silent, her mouth closed" where nobody speaks. Listen to the clip; the picture does not show it. [P]
- A clip that copies moves (`video_h3_move_like_this`) speaks nonsense whatever you write. Three wordings ("no speech", "silent, her mouth closed" in every second, only sounds and no word about speech), two seeds each: a voice in six of six clips, by the ear of a listening model. Which words came depended more on the seed than on the prompt. Do not try more wordings: give such a clip its own sound with `video_own_sound`. [P]
- Sound effects far quieter than speech (pouring tea, engine): raise them in the mix. [P]
- A wrong frame count is rounded up to the next valid one, so ask for a length, not a free frame number. [S1]
- Soft frames at native size point to the size, not the step count. [S1]
- Extra objects in the scene (our pilot: a second bowl with the `beta` scheduler, which was no better than the default): keep the template's scheduler and sampler. [P]
- Licence: the licence does not cover use in the European Union, the United Kingdom, the Republic of Korea or the United States of America. Use, copying and showing of the model or its output are outside the licence there. Above the revenue in Numbers, ask the maker in writing first. Show "MiniMax H3" prominently on the interface of a commercial product that uses it. Do not use outputs to train or improve another AI model. The licence encourages an AI-generation identifier on files and a "Powered by MiniMax H3" notice. Tell the user about this before a commercial use. A user there can request a licence with the "MiniMax H3 License Request Form" (https://platform.minimax.io/h3-license); a request is not a granted licence, so the exclusion stands until MiniMax has said yes in writing, and the user fills the form in, never an agent. [S5]

## Worked examples

Pilot form, one seed each, not a promise of the same result.

Start picture:

```
Natural live-action documentary footage. The scene opens exactly on <Picture 1>: a woman in a bright kitchen holds a blue teapot over a white bowl.
[0s-1s] She lifts the teapot slowly and looks at the bowl.
[1s-4s] She pours tea in a thin stream and says in a warm, calm voice: "Take your time. The tea is ready when it is ready."
[4s-5s] She sets the teapot down and smiles.
Camera: static, eye level.
Audio: soft pouring, a spoon touching china, quiet room tone. No music, no subtitles, no text.
```

Two references:

```
Natural live-action documentary footage. The woman from <Picture 1> and the blue teapot from <Picture 2> are in a bright kitchen. Keep her face, hair and clothes from <Picture 1> and the teapot's shape and colour from <Picture 2>.
[0s-2s] She walks to the table and picks up the teapot.
[2s-5s] She pours tea into a white bowl and says in a warm, calm voice: "Here is your tea."
Camera: static, eye level.
Audio: footsteps, pouring, quiet room tone. No music, no subtitles, no text.
```

A shot that goes on (continuation; the start picture is the last frame of the clip before):

```
Natural live-action documentary footage. The scene continues from <Picture 1>, the last moment of the shot before: the woman holds the bowl in both hands.
[0s-2s] She lifts the bowl, blows on it and takes a small sip.
[2s-5s] She lowers the bowl and says in the same warm, calm voice: "That is better."
Camera: static, eye level, the same framing as before.
Audio: the same quiet room tone, a small sip. No music, no subtitles, no text.
```

The labelled form, with one portrait as the reference (we ran the form, not this scene):

```
subject_definitions: <Subject 1> is the woman in <Picture 1>: about fifty, sturdy build, round face, freckled tan skin, green eyes, short grey curls, a small scar on her chin, a mustard wool sweater, dark blue denim jeans, brown leather boots.
summary: <Subject 1> waters a plant in a small workshop and says one line.
detailed_description: Natural live-action documentary footage, medium close shot at eye level, static framing. <Subject 1>, in her mustard wool sweater, lifts a tin watering can, tips it over a fern on the workbench, then sets the can down, looks up and smiles with raised cheeks. She says in a low, friendly voice: <d>[English] There you go, little one.</d>
overall_soundscape: water on soil, the can set down on wood, quiet room tone.
non_diegetic_music: none.
```

## Numbers

| Setting | Value | Source |
|---|---|---|
| Frame rule | `17k+5` frames at `24` fps; a requested length rounds up to the next valid count (`5` s becomes `124` frames, and `120` also becomes `124`); the template's math node is `max(5, round(a * 24)) + (5 - (max(5, round(a * 24)) % 17)) % 17` | [S1] [S4] |
| Common lengths | `5` s = `124` frames; `8` s = `192`; `10` s = `243`; `15` s = `362` (our arithmetic with the template formula; `17k+5` gives `124, 141, 158, 175, 192, 209, 226, 243, 260, 277, 294, 311, 328, 345, 362`) | [S1] [S4] |
| Duration | maker: `4` to `15` s; Comfy: trained about `124` to `362` frames (about `5` to `15` s); template default `5` s | [S1] [S2] |
| Size multiple | `32`; default `0.4` megapixels (`864x480` at 16:9); official 768p `1344x768` (`0.98` megapixels); short side `768` by default; `2K` only by a separate upscale | [S1] [S2] [S4] |
| Steps and sampler (base) | `20` steps, `res_multistep` with `simple`, BasicGuider (no CFG), turbo off; `shift` `12`, `audio_shift` `3` | [S1] [S4] |
| Steps (turbo) | text and image to video: `8` (the templates), or `4` with a 4-step file; reference, multiframe and ControlNet: `4`; the Comfy page says keep reference shots at full steps for a tight match | [S1] [S4] |
| Turbo files | first and last frame: 8-step `v1.0` in the templates; 4-step files exist; reference: 4-step `v0.1` in the reference template; the maker's turbo repository lists newer 8-step files (`v1.2`) and does not say which mode each is for | [S1] [S4] [S6] |
| Turbo schedule | turbo shortens the schedule, not the time per step; a 4-step file run at `20` steps takes about as long as the base | [S1] |
| References | up to `9` images, `3` videos (each `2` to `15` s, total at most `15` s), `3` audio files; at most `12` files in all | [S2] |
| Audio | `32` kHz stereo, made with the picture | [S2] |
| Pilot, image to video, with sound | `736x576`, `124` frames, `20` steps: `111` s; turbo 4-step LoRA `v0.1`, template's own sampler: `39` s, nearly the same clip, hand and tool slightly softer in fast movement; `euler` in place of `res_multistep` made no visible difference at `4` steps. One seed each. | [S4] [P] |
| Pilot, references (two pictures) | `864x480`, `124` frames, `20` steps: `112` s; same person, same teapot, right action; scheduler `beta` was no better (it added a second bowl). With the first-and-last-frame turbo LoRA at `4` steps the picture broke: ghosting, wrong colours. One seed each. | [S4] [P] |
| Pilot, references, labelled form | `1344x768`, `124` frames, a `16` GB card: `8` steps with the `ref2v` LoRA `150` to `164` s; `20` steps `344` to `398` s, no clear difference in the face by eye. | [S4] [P] |
| Pilot, how many reference pictures | `1344x768`, `124` frames, `8` steps, a `16` GB card, two seeds each: `2` pictures `163` s, `3` `175` to `180` s, `4` `188` s, `5` `202` s, `9` `264` s. The card stays at about `15.5` GB, because ComfyUI moves parts to main memory (up to `64` GB in use with `9`). No harm seen with `4` or `5`; one of two clips with `9` had threads of light in the room. | [S1] [P] |
| Pilot, longer and from text | `10` s at `736x576`: `20` steps `238` s; the 4-step file at `8` steps `114` s, clean; at `4` steps `73` s with dark spots after second `6`. Text to video, two shots, `864x480`, `5` s: `101` s; `8` steps `51` s, clean; `4` steps `36` s, a garish drawing. One seed each. | [S4] [P] |
| Files of our pilot on 2026-12-19 | fast, start picture or text: `minimax_h3_fl2v_turbo_8step_v1.2_768p_comfyui_bf16.safetensors`; fast, references and pose: `minimax_h3_ref2v_turbo_8step_v1.1_768p_comfyui_bf16.safetensors` (both [S6]); Pika: `pika_h3_flex_fl2va_v1_bf16.safetensors` and `pika_h3_flex_ref2va_v1_bf16.safetensors`; pose: `minimax_h3_fun_controlnet_union_pruned_int8_convrot.safetensors` (all three in `Comfy-Org/MiniMax-H3`, about `2` GB each) | [S6] [S7] [S8] |
| Pilot, newer fast files, `8` steps | from a picture `5` s: `60` s, `10` s: `119` s; from text `57` s; going on from a clip `87` to `92` s; two references `66` s in place of `112`, no ghosting. One or two seeds each. | [S6] [P] |
| Pilot, Pika H3 Flex | sigmas `1.0, 0.972973, 0.923077, 0.8, 0.571429, 0.333333, 0.0`, `lcm`: from a picture `48` to `52` s, two references `57` s; the 4-step files `44` to `45` s. A running dog, same seed: Pika kept it in full gallop in the frame, the base (`106` s) followed the order of the actions better. | [S7] [P] |
| Pilot, pose from a clip | `864x480`, `124` frames, `8` steps: `127` to `143` s; `1344x768`: `248` s. Strength `1`. Every move was followed in six clips from one source clip. | [S8] [P] |
| Pilot, start and end picture | `736x544`, `124` frames, `20` steps: `102` to `110` s; a carton turned `45` degrees and its label stayed sharp in every frame we looked at. | [S4] [P] |
| Pilot, going on from a clip | the last `22` frames and their sound as the guide, `4` steps: `64` s for `5` s more; no visible cut, no click. Without timed parts she spoke nonsense words for two seconds before her line, also with `8` and `20` steps; with `[0s-2s] ... silent, her mouth closed` not, in two tries with `8` steps. | [S4] [P] |
| Pilot, the next shot with three pictures | `864x480`, the last `22` frames and their sound as the guide, two pictures and one frame of the film, `8` steps: `97` to `112` s for about `5.7` new seconds. Person, teapot and kitchen came back after an empty view with two of two seeds. | [S4] [P] |
| Pilot, person and voice as references | `108` s; face and clothes right, the line spoken. Nobody has compared the voice by ear yet. | [S4] [P] |
| Licence revenue limit | commercial products above `20` million USD yearly revenue need the maker's written authorisation first | [S5] |
| Default negative prompt | none; no negative prompt in the templates | [S2] [S4] |

## Sources

- [S1] https://docs.comfy.org/tutorials/video/minimax/minimax-h3, Comfy documentation, read 2026-12-18
- [S2] https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/12253298adb81e36757eabebb81d2ba1c0cc70cc/README.md, maker model card, read 2026-12-18
- [S3] https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/12253298adb81e36757eabebb81d2ba1c0cc70cc/docs/VIDEO_PROMPT_WRITING_GUIDE_base_en.md and https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/12253298adb81e36757eabebb81d2ba1c0cc70cc/docs/VIDEO_PROMPT_WRITING_GUIDE_ref_en.md, maker prompt guides, read 2026-12-18
- [S4] https://github.com/Comfy-Org/workflow_templates/blob/e52633be89a8079ed74e1bfe9b5226accfa2e00f/templates/video_minimax_h3_t2v.json (and `video_minimax_h3_i2v.json`, `video_minimax_h3_r2v.json`, `video_minimax_h3_i2v_continuation.json`, `video_minimax_h3_multiframe_reference.json` in the same folder), MIT, read 2026-12-18
- [S5] https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/12253298adb81e36757eabebb81d2ba1c0cc70cc/LICENSE, MiniMax H3 Community License Agreement (sections III, IV, V; the excluded territories are in the definitions), read 2026-12-18; and the "MiniMax H3 License Request Form", https://platform.minimax.io/h3-license, for the excluded territories too (it asks for legal name, country, company, business e-mail, whether revenue is above 20 million US dollars, and confirmations; it names no price), read 2026-12-24
- [S6] https://huggingface.co/lightx2v/Minimax-h3-Turbo/blob/ff0edf44b7a96e1b1b4a0c84287dfe9f6a7d133e/README.md, turbo LoRAs, read 2026-12-18
- [S7] https://huggingface.co/Pika-Labs/Pika-H3-Flex/blob/ca45d99f9b1d1859ffb9dc1cd6bfaaa994257f56/README.md, and the templates `video_pika_h3_flex_fl2va.json` and `video_pika_h3_flex_ref2va.json` in the folder of [S4], read 2026-12-18
- [S8] https://github.com/Comfy-Org/workflow_templates/blob/e52633be89a8079ed74e1bfe9b5226accfa2e00f/templates/video_minimax_h3_fun_controlnet_union.json, with its notes, read 2026-12-18
- [S9] https://github.com/mickmumpitz/mickmumpitz-studio/blob/6868e4fae18ea4f1cd2e26aeb6ddf8d7cda92957/workflows/PROMPT_PRESETS_PHOTOREAL.md (and `skills/mumpitz-studio` at the same commit), Mickmumpitz Studio, MIT, Copyright (c) 2026 Mickmumpitz, read 2026-12-23; rules rewritten in our words, see `NOTICE.md` of this Skill
- [P] our own runs, 2026-12-18, 2026-12-19 and 2026-12-24: one 16 GB card, ComfyUI 0.49.0, int8 files, one seed each; not a source on the web and not a general result
- Left out: control by depth and edges, the FastH3 and latent-upscaler routes, the third-party notes of The_frizzy1 (the folder could not be read), the turbo repository's own prompt advice (it states none), and the maker's hosted prompt rewriter.
