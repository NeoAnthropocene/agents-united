# The route, step by step

| Step | What | Where | Model or code |
|---|---|---|---|
| Blank still | the product with no print, 4:3 | `creative-tech-triage`, job `new-picture` | Z-Image Turbo (`image_z_image_turbo_int8`) |
| Clip | 5 s, 121 frames, 24 fps | job `image-to-video` | LTX 2.5 (`video_ltx2_5_i2v`, `403.aspect_ratio=4:3 (Standard)`) |
| Masks | the product, or one face of it, in every frame | `scripts/card_steps.py words` or `clicks` | SAM 3.1 (`sam3.1_multiplex_fp16.safetensors`) |
| Depth | of frame 0, near = bright | `scripts/card_steps.py depth` | Depth Anything 3 (`depth_anything_3_mono_large.safetensors`) |
| Normals | worked out from the depth | `label_wrap.py shot` | ours |
| Outline, rims, spin | read from the clip and the masks | `label_wrap.py can` / `flat` | their tracker functions, our values |
| Print | GLSL, at 1920x1440 | `scripts/imprint/render.py` / `pin.py` | imprint-glsl |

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
- **A 3D model rendered and repainted by a video model** is a different route. It is never used without the user's yes.

## Licence of the models
As recorded in this repository: Z-Image Turbo, Apache 2.0; Depth Anything 3 Mono-Large, Apache 2.0; LTX 2.5, LTX-2.x Community License Agreement (read it before a sale). SAM 3.1: its licence is not yet read and recorded here; read it before a sale. MoGe 3 would give better normals, but its weights are non-commercial: not used here.
