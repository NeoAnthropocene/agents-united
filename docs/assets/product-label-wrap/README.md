# product-label-wrap: reference films

Proof-of-concept films of the Skill [`product-label-wrap`](../../../registry/skills/product-label-wrap/SKILL.md), as the maintainer judged them on 2026-12-21: film F ("F passes"), films G and H ("Both pass"). The files are unchanged from the films shown for those verdicts. They sit outside the Skill so that they do not ship with every install. Every picture and sound in them is machine-generated; the label is a made-up brand.

| File | Route and shot | `check` figures |
|---|---|---|
| [`turning-can.mp4`](turning-can.mp4) (film F) | `model`, `guided`, `turn`: a plain can on a turntable, turned once, the label printed from the 3D model's camera | the clip's can against the model's outline: middle 11 px, 95% 19 px of 896; no droplets (a dry can) |
| [`panel-push-in.mp4`](panel-push-in.mp4) (film G) | `panel`: a short push-in with a slight rise | held-out corner error median 1.37 px of 1280; all 20 printed areas 0.64 or better against a front view (median 0.84 to 0.94) |
| [`panel-orbit.mp4`](panel-orbit.mp4) (film H) | `panel`: an orbit of about 20 degrees at the same distance | held-out corner error median 1.19 px; dial index lowest at 0.55, every other area 0.70 or more |

Film F is 896x672, 124 frames, about 5 seconds at 24 fps, with the clip's own studio sound. Films G and H are 1280x720, 120 frames, 5 seconds at 24 fps, with no sound.

## How they were made

Everything ran on one computer with installed local models, following the runbook.

**Film F, the turning can:**

1. **Blank still:** Z-Image Turbo (`image_z_image_turbo_int8`), a plain red can on a dark turntable, 4:3.
2. **Model:** `label_wrap.py model` builds the can, its turntable and its turn in 3D (our `scripts/turn_3d.py`, OpenGL through `moderngl`), with the label mapped on the straight wall.
3. **Clip:** `card_steps.py guided`, MiniMax H3 ref2va with its Fun ControlNet Union, following the model's depth and looking like the still.
4. **Print:** `label_wrap.py turn` prints the model's label layer, shaded by the clip's own light; then `label_wrap.py check`.

**Films G and H, the panel:**

1. **Blank still:** Z-Image Turbo, a white front-loading washer with a dark glass strip; the strip was evened into one plain surface by hand.
2. **Clips:** LTX 2.5 (`video_ltx2_5_i2v`, 16:9, 121 frames), seed 3 for the push-in, seed 4 for the orbit.
3. **Masks:** SAM 3.1 from three clicks on the glass of frame 0 (`card_steps.py clicks`).
4. **Print:** `label_wrap.py panel` with imprint-panels' code at `66e8d70` and its example layout (`panel.json`), the lettering set in Arial; then `label_wrap.py check`.

## Licences

- The stills: Z-Image Turbo, Apache 2.0.
- Film F's clip: MiniMax H3, MiniMax H3 Community License Agreement. The repository's record of it notes yearly revenue above 20 million USD needs MiniMax's prior written authorisation, outputs must not train other AI models, machine-generated content must be disclosed when published (as above), and the licence leaves out the EU, the UK, South Korea and the USA. The maintainer judged that publishing this film is not a breach.
- The clips of films G and H: LTX 2.5, LTX-2.x Community License Agreement (commercial use at or above 10 million USD yearly revenue needs a paid licence from Lightricks).
- The printed panel: imprint-panels, MIT, Copyright (c) 2026 Gökay Aydoğan, with its example washer layout; see the Skill's `NOTICE.md`.
- The can's label: made for this test, with no real brand.
- The masks: SAM 3.1.
- Arial is a font installed with Windows; it appears here only as rendered letters.
