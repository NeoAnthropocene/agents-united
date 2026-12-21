# product-label-wrap: reference films

Proof-of-concept films of the `panel` route of the Skill [`product-label-wrap`](../../../registry/skills/product-label-wrap/SKILL.md), as the maintainer judged them on 2026-12-21 ("Both pass"). The files are unchanged from the films shown for that verdict. They sit outside the Skill so that they do not ship with every install.

| File | Shot | `panel` and `check` figures |
|---|---|---|
| [`panel-push-in.mp4`](panel-push-in.mp4) (film G) | a short push-in with a slight rise | held-out corner error median 1.37 px of 1280; all 20 printed areas 0.64 or better against a front view (median 0.84 to 0.94) |
| [`panel-orbit.mp4`](panel-orbit.mp4) (film H) | an orbit of about 20 degrees at the same distance | held-out corner error median 1.19 px; dial index lowest at 0.55, every other area 0.70 or more |

Both are 1280x720, 120 frames, 5 seconds at 24 fps, with no sound.

## How they were made

Everything ran on one computer with installed local models, following the runbook:

1. **Blank still:** Z-Image Turbo (`image_z_image_turbo_int8`), a white front-loading washer with a dark glass strip; the strip was evened into one plain surface by hand.
2. **Clips:** LTX 2.5 (`video_ltx2_5_i2v`, 16:9, 121 frames), seed 3 for the push-in, seed 4 for the orbit.
3. **Masks:** SAM 3.1 from three clicks on the glass of frame 0 (`card_steps.py clicks`).
4. **Print:** `label_wrap.py panel` with imprint-panels' code at `66e8d70` and its example layout (`panel.json`), the lettering set in Arial; then `label_wrap.py check`.

## Licences

- The still: Z-Image Turbo, Apache 2.0.
- The clips: LTX 2.5, LTX-2.x Community License Agreement (commercial use at or above 10 million USD yearly revenue needs a paid licence from Lightricks).
- The printed panel: imprint-panels, MIT, Copyright (c) 2026 Gökay Aydoğan, with its example washer layout; see the Skill's `NOTICE.md`.
- The masks: SAM 3.1.
- Arial is a font installed with Windows; it appears here only as rendered letters.
