---
name: product-label-wrap
description: "Use when a client's label, logo or artwork must sit on a product in a moving clip: a can that turns, a carton the camera moves past, a pack shot in motion, all made and printed with models on this computer. Trigger phrases: our label on the can in the video, wrap the design around the can, a product clip with our packaging, the box with our label in a moving shot, the controls on the appliance's glass panel in the clip. Skip it for a still picture (a picture edit does that), for a product the client filmed with its label already printed, and for bottles, tubes and drives, which this route does not cover yet."
metadata:
  author: agents-universe
  version: 1.2.0
  license: MIT
---

# Product Label Wrap

## Overview & Purpose
Print the client's own artwork onto a product in a clip so that it turns, tilts and catches light with the product, instead of floating over it. A video model cannot keep a label's letters intact, so the clip is made with a blank product and the label is printed afterwards. Three routes do that:

- **A can that turns (`model`, `turn`, ours).** The can is built in 3D first and the label is mapped on its straight wall. The clip is made from the model's depth with MiniMax H3 and its Fun ControlNet, and the label is printed from the same 3D camera (`scripts/turn_3d.py`). The label's place comes from the model, not from tracking, so it fills the wall rim to rim and keeps its shape.
- **A clip you already have, or one face of a box (`can`, `flat`).** The label is printed with imprint-glsl's code (`scripts/imprint`, MIT, see [NOTICE.md](NOTICE.md)). Our driver reads from the clip the values that their code had set by hand for its five shots.
- **The controls of an appliance behind flat glass (`panel`).** A dial, programs, keys, a display and their lettering are printed on a blank glass panel with imprint-panels' code (`scripts/panels`, MIT, see [NOTICE.md](NOTICE.md)). Our driver finds the glass corners in the first frame and picks the camera's focal length from the clip.

Everything runs on this computer: Z-Image Turbo, MiniMax H3 or LTX 2.5, SAM 3.1 and Depth Anything 3 in the user's ComfyUI, then Python and the graphics card. No upload, no credits.

## Execution Triggers
Load it before you make the still or the clip of a product that must carry a given label. Load it also when a lead's brief has the line that starts `Label: First step`. Products covered: a straight can, one flat face of a box or carton, and a flat glass control panel of an appliance. For a bottle, a tube, a drive or a round face, say that this route does not cover it yet and ask the lead. Which route:

- A can that turns, made here from nothing: `model` and `turn`, unless the client is in the EU, the UK, South Korea or the USA, which the MiniMax H3 licence leaves out. There the clip comes from LTX 2.5 and goes through `can`.
- A clip of a blank can that already exists: `can`.
- One face of a box or carton: `flat`.
- The controls and lettering of a washer, oven or other appliance, on a flat glass panel: `panel`.

## Input & Output Requirements
Input: the artwork as an 8-bit RGBA PNG; the product and its movement in words; the user's ComfyUI with the models in [references/route.md](references/route.md); Python 3.12 with `scripts/imprint/requirements.txt`, installed only after the user's yes; `ffmpeg` on the PATH. Output: `film.mp4` and `film-frames.png`, with the `check` figures in the report. The turning route gives 896x672, 124 frames; `can` and `flat` give 1920x1440, 120 frames; `panel` gives 1280x720, 120 frames; all run 5 seconds at 24 fps. For `panel` the artwork is a layout in imprint-panels' `panel.json` form (dial, programs, keys, display, words) and a font file whose licence allows the use, not a picture.

## Step-by-Step Execution Runbook
1. **Ask once, before anything is made.** Product type, its colour, the movement, the artwork file, where the client works (for the H3 licence), and the Python to use: one the user names that has the packages of `scripts/imprint/requirements.txt`, or a project-local `python -m venv .venv-label` with `pip install -r` of that file, only after the yes. One question from the lead.
2. **Blank still.** Find `new-picture` with `workflow-catalog.mjs find` of `creative-tech-triage` and run Z-Image Turbo with `run-template.mjs run`. The words describe the product with **no** print on it: a plain coloured can, a carton with a blank label panel. At 4:3. For the turning route, ask for a **dry** can on a turntable. Look at it before going on.

**A can that turns:**

3. **Model.** `python ${CLAUDE_SKILL_DIR}/scripts/label_wrap.py model --art <art.png> --dir <shot>`. It builds the can (`--tall` is its height over its width: about 2.3 for a slim can, 1.85 for a standard one), maps the art on the straight wall between the shoulder under the lid and the bevel above the base, and turns it `--turn` degrees (136 by default). It prints the shape at which art fits exactly. Art wider than once around loses its two ends at the back (`--fit height`), and `model` says whether they come into view; `--fit pad` shows the whole art smaller.
4. **Clip.** `python ${CLAUDE_SKILL_DIR}/scripts/card_steps.py guided --control <shot>/model/depth.mp4 --ref <still> --words <words.txt> --seed 1 --out <shot>/clip`, about 4 minutes. The words name the still as `<Picture 1>`, describe a **dry, plain** can on a turntable that turns, a locked-off camera, and end with `Negative: no water droplets / no condensation / no text / no logo / no label / no print`. Droplets and other marks that the video model paints stand still while the label turns.
5. **Print and check.** `python ${CLAUDE_SKILL_DIR}/scripts/label_wrap.py turn --dir <shot>`. It prints the label, then measures how far the clip's can strays from the model's outline and whether marks on the wall stand still. Make the clip again with another seed when it says so.

**A clip you already have, or one face of a box:**

3. **Clip.** `image-to-video`, LTX 2.5, `403.aspect_ratio=4:3 (Standard)`, 121 frames. Say how far the movement goes and where it ends: "turns half a turn on a turntable", "the camera moves slowly to the right". Try three seeds and keep the one where the product stays whole and sharp.
4. **Masks.** `python ${CLAUDE_SKILL_DIR}/scripts/card_steps.py words --clip <clip> --words "a can" --out <dir>`. For a flat face, use `clicks` with two or three points on that face of frame 0: a mask of the whole box spans two faces, and `flat` refuses it.
5. **Depth.** Take frame 0 (`ffmpeg -i <clip> -frames:v 1 first.png`) and run `python ${CLAUDE_SKILL_DIR}/scripts/card_steps.py depth --picture first.png --out <dir>`.
6. **Shot folder.** `python ${CLAUDE_SKILL_DIR}/scripts/label_wrap.py shot --clip <clip> --masks <mask dir> --depth <dir>/0000.png --art <art.png> --dir <shot>`.
7. **Print.** `python ${CLAUDE_SKILL_DIR}/scripts/label_wrap.py can --dir <shot>`, or `flat --dir <shot> --gloss 0.25` for paper. The label sits on the can's straight wall, between the shoulder under the lid and the bevel above the base, read from the masks, and the art fills that band (`--fit height`; art wider than once around loses its two ends at the back, and `can` says whether that comes into view; `--fit pad` shows the whole art smaller). `can` prints the shape at which art fits exactly. The can keeps one shape through the clip. A wrap wider than a front label goes once around the can by itself (`--wrap full` or `front` to choose); its middle faces the camera mid-turn. Read every line it prints: the frames taken from neighbours are the splash, a hand or petals.

**The controls on a glass panel:**

3. **Clip.** The blank still at 16:9, the panel whole with machine around all its edges and the glass one plain dark surface. `image-to-video`, LTX 2.5, `403.aspect_ratio=16:9 (Widescreen)`, 121 frames. A short push-in, or an orbit at the same distance; the whole glass must stay in the picture. Keep the seed where the glass stays plain: a seed that grows panes or reflections on it, or cuts it at the edge, is made again.
4. **Masks.** `python ${CLAUDE_SKILL_DIR}/scripts/card_steps.py clicks --clip <clip> --points x,y x,y x,y --out <dir>`, three points along the glass of frame 0. Words alone lost half the glass part-way through.
5. **Print.** `python ${CLAUDE_SKILL_DIR}/scripts/label_wrap.py panel --clip <clip> --masks <dir> --dir <shot> --font <font.ttf>`, with `--panel <panel.json>` for the client's own layout (their example washer otherwise). It prints the glass corners it found, the corner error for each focal length it tried, and the one it kept.

**All routes:**

8. **Check.** `python ${CLAUDE_SKILL_DIR}/scripts/label_wrap.py check --dir <shot>`. Open `film-frames.png`, look at the first second, then watch the film at full speed. Compare with [references/checks.md](references/checks.md).
9. **Report.** The route, the workflows and seeds, the `check` figures, the frames you looked at, and anything that looked wrong. The lead shows the film to the user; the user's eye is the test.

## Code & Config Exemplars
```bash
# a can that turns
python ${CLAUDE_SKILL_DIR}/scripts/label_wrap.py model --art brand/label.png --dir work/shot
python ${CLAUDE_SKILL_DIR}/scripts/card_steps.py guided --control work/shot/model/depth.mp4 --ref work/still.png --words work/words.txt --seed 1 --out work/shot/clip
python ${CLAUDE_SKILL_DIR}/scripts/label_wrap.py turn --dir work/shot

# a clip you already have
python ${CLAUDE_SKILL_DIR}/scripts/card_steps.py words --clip work/clip.mp4 --words "a red can" --out work/masks
ffmpeg -i work/clip.mp4 -frames:v 1 work/first.png
python ${CLAUDE_SKILL_DIR}/scripts/card_steps.py depth --picture work/first.png --out work/depth
python ${CLAUDE_SKILL_DIR}/scripts/label_wrap.py shot --clip work/clip.mp4 --masks work/masks --depth work/depth/0000.png --art brand/label.png --dir work/shot
python ${CLAUDE_SKILL_DIR}/scripts/label_wrap.py can --dir work/shot
python ${CLAUDE_SKILL_DIR}/scripts/label_wrap.py check --dir work/shot

# the controls on a glass panel
python ${CLAUDE_SKILL_DIR}/scripts/card_steps.py clicks --clip work/panel.mp4 --points 500,120 645,120 800,120 --out work/glass
python ${CLAUDE_SKILL_DIR}/scripts/label_wrap.py panel --clip work/panel.mp4 --masks work/glass --dir work/panel --font brand/font.ttf
python ${CLAUDE_SKILL_DIR}/scripts/label_wrap.py check --dir work/panel
```

Anti-patterns, with reasons:
- Asking the video model to draw the label: letters melt within a second.
- Droplets on a can for the turning route: the video model paints its own, and they stand still while the label turns.
- A mask of a whole box for `flat`: the label runs over the box's edge.
- Judging by the figures alone: a splash counted as droplets hides slip; watch the film.

## Edge Cases & Error Recovery
- ComfyUI does not answer: ask the user to start it; never start or stop it yourself. Busy: wait until its queue is empty.
- The client works in the EU, the UK, South Korea or the USA: no MiniMax H3; make the clip with LTX 2.5 and use `can`.
- `turn` says the clip's can strays from the model: make the clip again with another seed; the still's can must have the model's shape (`--tall`).
- `turn` says marks on the wall stand still: make the clip again with a dry, plain can.
- The clip has fewer than 120 frames, or the product leaves the frame: make the clip again.
- `can` says the rims are not found: the whole can, top and bottom, must stay in the frame.
- No `ffmpeg` on the PATH: `node <skills>/audiovisual-review/scripts/ffmpeg.mjs resolve` finds one; never patch a copy of the scripts instead of saying what is missing.
- The label slides in the first second: read the frames listed in `check`; see [references/checks.md](references/checks.md).
- A missing model file or Python package: one question to the user with its name, source and size. Download nothing without the yes.
- `panel` says the clip and masks give fewer than 120 frames: make the clip again at 121 frames.
- `panel`: the glass leaves the picture, or the mask loses part of it: make the clip again with a shorter move; mask with `clicks`, not words.
- Bottle, tube, drive: not covered; say so ([references/route.md](references/route.md)).
- The lead picks the route and the owner, and sorts a film that came back wrong, with [references/lead.md](references/lead.md).

## Verification Checklist
- [ ] The still showed the product blank, and the clip kept it whole and sharp.
- [ ] `check` ran, and its figures are in the report next to the frames named there.
- [ ] The first second and the frames with a splash or petals were looked at.
- [ ] The H3 licence's territories were checked before a turning-route clip for a client.
- [ ] Nothing was uploaded, downloaded or installed without the user's yes.
- [ ] The report names the source of the printing code and its licence (NOTICE.md).
