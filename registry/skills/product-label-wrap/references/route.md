# The routes, step by step

## A can that turns (`model`, `turn`): built in 3D first

| Step | What | Where | Model or code |
|---|---|---|---|
| Blank still | a dry, plain can on a turntable, 4:3 | `creative-tech-triage`, job `new-picture` | Z-Image Turbo (`image_z_image_turbo_int8`) |
| Model | the can, its turntable and its turn; the label mapped on the straight wall | `label_wrap.py model` (`scripts/turn_3d.py`) | ours, OpenGL through `moderngl` |
| Clip | 896x672, 124 frames, 24 fps, following the model's depth and looking like the still | `scripts/card_steps.py guided` | MiniMax H3 ref2va with its Fun ControlNet Union (the files of `video_minimax_h3_fun_controlnet_union`) |
| Print | the model's label layer, shaded by the clip's own light | `label_wrap.py turn` | ours |

Why so: the video model followed the model's outline within a few pixels, but a round can's depth is the same at every angle, so the clip itself does not show the turn. Droplets it painted stood still, and droplet edges given as its control were ignored; a dry, plain can shows only highlights, and they stay put on a real turning can too. The maintainer passed this film on 2026-12-21 after the `can` route's films on generated clips failed (the label changed shape, then stayed too small).

## A clip you already have, or one face of a box (`can`, `flat`)

| Step | What | Where | Model or code |
|---|---|---|---|
| Blank still | the product with no print, 4:3 | `creative-tech-triage`, job `new-picture` | Z-Image Turbo (`image_z_image_turbo_int8`) |
| Clip | 5 s, 121 frames, 24 fps | job `image-to-video` | LTX 2.5 (`video_ltx2_5_i2v`, `403.aspect_ratio=4:3 (Standard)`) |
| Masks | the product, or one face of it, in every frame | `scripts/card_steps.py words` or `clicks` | SAM 3.1 (`sam3.1_multiplex_fp16.safetensors`) |
| Depth | of frame 0, near = bright | `scripts/card_steps.py depth` | Depth Anything 3 (`depth_anything_3_mono_large.safetensors`) |
| Normals | worked out from the depth | `label_wrap.py shot` | ours |
| Outline, rims, spin | read from the clip and the masks | `label_wrap.py can` / `flat` | their tracker functions, our values |
| Print | GLSL, at 1920x1440 | `scripts/imprint/render.py` / `pin.py` | imprint-glsl |

## The controls on a glass panel (`panel`)

| Step | What | Where | Model or code |
|---|---|---|---|
| Blank still | the appliance with one plain dark glass panel, 16:9 | job `new-picture` | Z-Image Turbo (`image_z_image_turbo_int8`) |
| Clip | 5 s, 121 frames, 24 fps; a short push-in or an orbit with the glass whole | job `image-to-video` | LTX 2.5 (`video_ltx2_5_i2v`, `403.aspect_ratio=16:9 (Widescreen)`) |
| Masks | the glass in every frame, from three clicks on frame 0 | `scripts/card_steps.py clicks` | SAM 3.1 |
| Corners | the glass's four corners on frame 0, snapped to the sharpest edges | `label_wrap.py panel` | ours |
| Glass track, camera | the corners through the clip, the camera and its focal length | `scripts/panels/track.py`, `inclination.py` | imprint-panels; ours picks the seed focal length that best predicts the corners it did not see |
| Print | the layout of `panel.json` in the given font, raised parts at their height, at 2560x1440, then 1280x720 | `scripts/panels/art.py`, `render.py` | imprint-panels |

Why so: the maintainer passed two films from our own clips on 2026-12-21, a push-in and an orbit of about 20 degrees, after their code gave the same pixels as theirs on their own two clips.

## What their code set by hand, and where ours reads it

| Their value | Theirs | Ours |
|---|---|---|
| The product's outline per frame | `track.py`, fitted to their masks with windows set per shot | their `body()` on the hull of the user's mask; frames that jump (a splash, a petal, a hand) left out and smoothed over |
| The rims of the label wall | `surface_fit.py`, pixel windows and a colour signal per shot | the first clear change from the can's own colour, fitted by consensus, slope held at 0, smoothed over 60 frames |
| The turn of the can | droplet flow, smoothed over 30 frames | fitted frame by frame so that the whole visible wall moves with the droplets; light smoothing keeps a sudden start |
| Shear (top against bottom) | fitted | 0: a can is rigid, and a fitted shear twisted the label |
| Surface correction | per frame, six terms | off by default (`--register` adds their offsets only) |
| Flat face | their sticker tracks per shot | four sides of the face's mask, each snapped to the sharpest edge in the picture |

## Not covered yet

- **Bottle, tube, drive:** their code has a projection for each, but its values were set by hand for their shot. A generic version needs its own trial.
- **A box that turns to show two faces:** one face only.
- **Longer than 5 seconds, or another size:** the plate is 960x720 and 120 frames, as in their code.
- **A turning can in the EU, the UK, South Korea or the USA:** MiniMax H3's licence leaves those out, so the turning route cannot make the clip there; use an LTX 2.5 clip and `can`. A user there can request a licence with the "MiniMax H3 License Request Form" (https://platform.minimax.io/h3-license); a request is not a granted licence, so the exclusion stands until MiniMax has said yes in writing, and the user fills the form in, never an agent.
- **A curved or tilted panel, or one that leaves the picture:** `panel` takes a flat glass with all four corners in view; the tilt of the face is given (`--rake`, 0 by default), not measured.
- **Droplets on a turning can:** the video model paints its own, and they stand still while the label turns.

## Licence of the models
As recorded in this repository: Z-Image Turbo, Apache 2.0; Depth Anything 3 Mono-Large, Apache 2.0; LTX 2.5, LTX-2.x Community License Agreement (read it before a sale); MiniMax H3, MiniMax H3 Community License Agreement: it leaves out the EU, the UK, South Korea and the USA, a yearly revenue above 20 million USD needs MiniMax's written yes, outputs may not train other models, and machine-made content is said to be so when published. SAM 3.1: its licence is not yet read and recorded here; read it before a sale. MoGe 3 would give better normals, but its weights are non-commercial: not used here.
