# Ideogram 4.6 playbook: from the request to the function

For a picture that exists and must change, or a poster with exact words. The user does not name a function: you pick it here, run it, look at the result and name the function in your report. Facts about the model and its sources: [the card](models/ideogram-46.md).

## Is Ideogram the pick?

Take it when all three are true:
1. ComfyUI runs on this computer and has the model files (`--dry-run` below tells you, it renders nothing).
2. `media/project.json` holds the user's accepted licence for `image.a.ideogram-46.comfy`. Without it, ask the lead for the triage's licence question. Commercial use is free only below the revenue limit in the card.
3. The job is in the table.

Do not take it for these:
- **Cut-out, upscale, a colour-and-depth variant**: the other stages of `workflow-agency-image-production`.
- **A new photograph without words**: the triage's first choice, Z-Image Turbo.
- **A logo, a chart, small or legal text, a brand's exact typeface**: draw it with code and lay it over.
- **Moving or removing an object that a hand holds**: none of five tries was clean. Take a new photo or say so.
- **A real person** made to look as if they did, wore or said something they did not, without their consent.
- **No licence, no ComfyUI or a busy card**: the route the triage gives, or wait.

## The table

| The user says something like | Function | Prompt | Steps and LoRA | Snapback | Look for |
|---|---|---|---|---|---|
| "put our new jar in the hand", "swap the dress in the window" | `replace` | Plain words. With a photo of the new product: give it as `--ref`, call it image 2, and do not describe it. Run three seeds and choose | 12, none | on | Shape, label and colour against the product photo; every letter of a small label, enlarged; reflections and shadows of the old object; anything that lay over it |
| "try some outfits", "a few quick variations" | `outfit` | One outfit per run, garment by garment | `--draft`: 2, speed LoRA. Final: 12, none | on | Face, hands, buttons, the edge between clothes and background |
| "change the date", "make the ground wine red" | `words` | The old line and the new line in double quotes; a longer line needs the sentence below. Colours as `#RRGGBB` | 12, none | on | Every letter; the same margins and weight as the old line; the colour with a picker: it comes near, not exact |
| "she looks plastic", "too smooth" | `skin` | Ask for pores, fine lines and a soft matte finish. Never write smooth, flawless or softbox | 12, skin LoRA if it is there | **off** | Same face at 100 percent: eyes, nose, mouth; grain that looks crunchy |
| "make it night", "a rainy evening" | `light` | What the light is now and where it comes from | 12, none, Magic Prompt on | **off** | Objects kept; small text may have changed |
| "as a linocut", "as a watercolour" | `restyle` | The technique and its marks; the words and places that stay | 12, none (`--draft` to choose) | **off** | Words, layout |
| "the last frame of the shot" | `frame` | "The same scene as image 1 a moment later: ..." | 12, none | on | Only a person's own movement worked; doubled hands or objects |
| "it looks pasted on" | `blend` | Light and shadow to add | 12, FUSION LoRA | on | Colour and material of the pasted object |
| "a poster that says ..." | `picture` | A JSON caption when words or places must be exact; plain words go through Magic Prompt, which adds words of its own | 12, none (`--draft` to choose) | none | Every word; nothing that was not asked for |

## Write the prompt

Four parts, in this order: **the target**, named so that only one thing fits it; **the change**, as "replace X with Y" and what Y looks like; **what stays**, as a list ("Keep the hand, the fingers, the bowl and the counter exactly the same"); **"image 1"** for the picture you change and "image 2" for the next. One change per run; feed the result into the next run. Do not describe the rest of the picture.

> Replace the amber glass bottle in the hand in image 1 with the jar from image 2. The jar has exactly the shape, the colours and the label of image 2. Keep the hand, the fingers, the window, the lemons, the bowl, the counter and the light of image 1 exactly the same.

Your own words for a product pull it away from its photo: "wide, low, frosted sea-green" gave a cyan jar, and a correction of the colour gave a grey one. The sentence above gave the right jar in six of six runs; the letters of its tiny label were wrong in most of them.

A new line that is **longer** than the old one keeps the old letter size and runs to the edge of the picture. "Slightly smaller" and "wide margins" did not help in three tries. Name the weight and the two things it must end under:

> Replace the line "Friday 9 pm, Cellar Bar" at the bottom of image 1 with the line "Saturday 8 pm, Dock House". It keeps the semi-bold weight, the cream colour and the typeface of the old line, in smaller letters: it starts under the left edge of the B of BLUE and ends under the right edge of the R of HOUR. Keep the headline, the trumpet, the navy ground and the paper grain exactly the same.

A poster with exact words, as JSON (save it and use `--prompt-file`). `bbox` is `[top, left, bottom, right]` from 0 to 1000; in our test the words landed within 5 of these numbers. Keep the key order:

```json
{"high_level_description": "A jazz night concert poster with the headline BLUE HOUR over a trumpet silhouette.",
 "style_description": {"aesthetics": "bold, minimal, mid-century", "lighting": "flat graphic light", "medium": "graphic_design", "art_style": "screen-printed poster, flat shapes, visible paper grain", "color_palette": ["#0B1F3A", "#F2A541", "#F4EBDD"]},
 "compositional_deconstruction": {"background": "A flat deep navy #0B1F3A paper ground with subtle print grain.",
  "elements": [
   {"type": "text", "bbox": [60, 80, 330, 920], "text": "BLUE\nHOUR", "desc": "Huge heavy condensed sans-serif headline in cream, two lines, left aligned.", "color_palette": ["#F4EBDD"]},
   {"type": "obj", "bbox": [360, 120, 840, 880], "desc": "One trumpet drawn as a flat amber shape, bell to the right.", "color_palette": ["#F2A541"]},
   {"type": "text", "bbox": [880, 80, 930, 920], "text": "Friday 9 pm, Cellar Bar", "desc": "One line of small cream sans-serif text.", "color_palette": ["#F4EBDD"]}]}}
```

An edit can be JSON too: one key `instruction_caption` with `high_level_instruction`, `content_change_instructions`, `content_that_stay_the_same`, `style_change_instructions` and `style_that_stay_the_same`, each entry `{"type", "desc"}`, no `bbox`. It gave the truer colour when a ground was recoloured. Plain words were enough for everything else.

## Run it

From the project folder. The script builds the graph of the two pinned templates with the settings above, sends it to the user's running ComfyUI, refuses what the table forbids, and writes `<name>.run.json` beside the picture.

```bash
node ${CLAUDE_SKILL_DIR}/scripts/run-ideogram.mjs replace --image assets/kitchen.png --ref assets/jar.png --prompt "<the prompt>" --seed 41 --out media/assets/kitchen-edit-a1.png --dry-run
node ${CLAUDE_SKILL_DIR}/scripts/run-ideogram.mjs replace --image assets/kitchen.png --ref assets/jar.png --prompt "<the prompt>" --seed 41 --out media/assets/kitchen-edit-a1.png
node ${CLAUDE_SKILL_DIR}/scripts/run-ideogram.mjs list
```

Codes: 0 made; 1 made, but a check says look again; 2 refused, nothing ran; 3 ComfyUI failed or is not running (the user starts it); 4 ComfyUI is busy, so come back later. Without this script (no shell): the pinned edit template by hand, with the table's values.

**Check, every time.** Open the new picture and the source with `Read`, and answer the row's last column. Say what share came back unchanged (`unchangedPercent`) and what a small copy cannot show. At most two more tries per picture, each with one change: another seed, or one sentence. Keep every try until the end, and compare them side by side: a correction is often worse than what it corrects. Give the best one and name what is wrong with it. Small letters that came out wrong are laid over with code, from the product's own artwork.

## What we know, and what went wrong

Run on 2026-12-18 by Team RETOUCH on one 16 GB NVIDIA card with ComfyUI 0.49.0 and the int8 files, one or two seeds each. It shows that these work here, not how often they fail.

- **Snapback** keeps what did not change: 81 to 91 percent of the pixels came back exactly in product swaps. It compares blurred colour, so it also takes away small or soft changes: all 12 first skin edits came back as the source, and a soft warm light was undone by 99 percent. That is why it is off in three rows.
- **What is lost**: a reflection that lay over the replaced dress was gone in every run, also when we asked for it. Tell the user, or paint it back.
- **Broken JSON**: a Magic Prompt that was cut short stopped the run with an error. A hand-written caption that was cut short rendered without any warning. The script refuses JSON that does not parse.
- **Size**: off the grid of 32 the whole picture shifted (65 instead of 90 percent unchanged), without a warning. The script fits the size and gives the source's size back. A picture above 2 megapixels is edited, and comes back, at 2.
- **Time** once loaded: 5 to 10 seconds at 12 steps, 13 to 15 with Magic Prompt, 2 to 4 as a draft. A draft is for choosing: on the shop window it moved the whole picture.
- **Skin**: the base model alone already made plastic faces believable. With the LoRA, two AI judges who did not know which was which chose it as more natural in 7 of 8 pairs each; one of them found its grain slightly crunchy on the older face.

## The three optional LoRAs

The stack fetches none of them. The user brings a file into ComfyUI's `models/loras/` (a subfolder is fine); check its SHA-256. Downloads and licences are the user's decision, through the lead. Licences and trigger words: [the card](models/ideogram-46.md).

The speed LoRA is published in the layout of another library. ComfyUI loads none of its keys and says so only in its log: the picture is the same as without it. Re-lay it once; the numbers inside do not change:

```bash
node ${CLAUDE_SKILL_DIR}/scripts/refit-ideogram-lora.mjs <folder>/ideogram_4.6_dev_dmd2_2steps_linoyts.safetensors --out <folder>/ideogram_4.6_dev_dmd2_2steps_linoyts_comfyui.safetensors --sha256 be7ea57b8dbdf21ef669451fb28c0fa5a6d41babc2696f4c8c7a9537441da6f4
```

The result has SHA-256 `f5b52ce581d56e0564cd1769d24eca628bfa7e399c33002affff78e452982d5e`.
