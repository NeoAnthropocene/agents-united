# Third-party code in this Skill

## imprint-glsl (`scripts/imprint/`)

- **Source:** https://github.com/gokayfem/imprint-glsl
- **Pinned commit:** `6e0b883` (the files in `scripts/imprint/` came from its `src/` folder and `requirements.txt` at that commit; the first commit of this Skill holds them unchanged).
- **Licence:** treated as **MIT by the maintainer's decision**. The repository has no licence file of its own. Its `licenses/` folder holds the MIT licences of two works it draws on, copied here unchanged in `scripts/imprint/licenses/`: `glsl-studies.txt` (Copyright (c) 2026 Gökay Aydoğan) and `shader-skills.txt` (Copyright (c) 2026 gokayfem).
- **What changed** (each change is marked `product-label-wrap:` in the file):
  - `media.py`: the shot folder can be set with the `IMPRINT_ROOT` environment variable, and the code folder is found beside the file.
  - `print.glsl`: `USER_ART` prints the user's artwork on any surface; `ART_GLOSS` scales the flash over it (matte paper); `EDGE_SOFT` fades the label's border over about one plate pixel; `FULL_WRAP` with `ART_U0` lays the art once around the whole can instead of over 2 radians. With `EDGE_SOFT 0` the output is the same as theirs, pixel for pixel (120 of 120 frames of their shot 1).
  - `render.py`: options `--art`, `--gloss`, `--edge-soft`, `--wrap-u0` and `--out`; the plate's sound track is optional.
  - `pin.py`: options `--gloss` and `--edge-soft`.
- **Not used from it:** their per-shot data (`maps/`, `plates/`, `dies/`, `designs/`) and their recipes. `scripts/label_wrap.py`, `scripts/card_steps.py` and `scripts/turn_3d.py` (the turning-can route) are ours.

## imprint-panels (`scripts/panels/`)

- **Source:** https://github.com/gokayfem/imprint-panels
- **Pinned commit:** `66e8d70` (`66e8d700e0076aeff3e92ad4e4f772f93f85be49`). The files in `scripts/panels/` came from its `src/` folder, with its example layout `panel.json` and `tr.json`.
- **Licence:** MIT, Copyright (c) 2026 Gökay Aydoğan; the licence text is copied unchanged in `scripts/panels/LICENSE`.
- **What changed** (each change is marked `product-label-wrap:` in the file):
  - `art.py`, `lock.py`, `render.py`, `track.py`, `inclination.py`: the shot folder can be set with the `PANELS_ROOT` environment variable, and the code is found beside the file.
  - `track.py`: a `shot.json` in the shot folder gives the glass corners of the first frame and the frame size of a new clip.
  - `inclination.py`: the same `shot.json` gives the shots and the seed focal length; with no lid or cabinet lines the glass corners alone carry the camera solve, and the seam figures are left empty.
  - `lock.py`: their `src/` files are hashed from the code folder, the rest from the shot folder.
  - With their own inputs, our copy gives the same pixels as theirs on their two clips.
- **Not used from it:** their clips, pictures, rendered films and film edit (`media/`, `assets/`, `output/`). Those stay in their repository. `label_wrap.py panel` (the corners, the focal length and the film) is ours.
