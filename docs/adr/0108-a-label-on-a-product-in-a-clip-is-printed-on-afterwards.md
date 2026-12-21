# ADR 0108: A label on a product in a clip is printed on afterwards: a turning can from a 3D model, other clips with imprint-glsl's code, panel controls with imprint-panels' code

- **Status**: Proposed, 2026-12-21.
- **Written by**: an AI session (Team 3D, under Team SCOUT, Plan 053).
- **Extends**: the triage of [ADR 0088](0088-creative-tech-triage.md) and the workflow index of [ADR 0103](0103-the-workflow-index-starts-from-the-job.md).

## Context

A client often wants their own label on a product in a moving clip: a can that turns, a box that the camera passes. A video model cannot keep a label's letters and shapes from frame to frame. The maintainer pointed us to `gokayfem/imprint-glsl`, which solves it in another way: the clip is made with the product blank, and the label is printed on afterwards with a shader, from the product's outline, depth, normals and motion.

We first wrote our own version. The maintainer judged its films a failure: the logo bent the wrong way, the top and bottom of the label did not move together, and it flickered. Then we ran the author's code itself on our own blank clips and changed nothing but the inputs. Those films passed: the green can was "Excellent", the real carton "excellent" once its edges were softened, and the turning can "It passes". The difference was the author's tracking and fitting, which we had replaced with something simpler.

The author's code sets its numbers by hand for each of their own shots. A new clip from a user needs those numbers read from the clip itself.

The pilot in digital-agency then made a can from nothing and printed the label with that code. The maintainer judged four films in turn. The label changed shape and wobbled, because a generated can's outline breathes. Fixed to one shape, the label still ran over the shoulder and the bevel. Limited to the straight wall, the art still sat small in the middle: their shader lays the art over the whole outline. With the art filling the wall, the maintainer said: "NO. please approach differently", and proposed building the can in 3D first, mapping the label there and making the video from the 3D reference. That film passed ("F passes").

The same author's `gokayfem/imprint-panels` prints the controls and lettering of an appliance on a flat glass panel in a clip. The maintainer approved it as a third route. Our copy gave the same pixels as theirs on their two clips, and the maintainer passed two films from our own clips: a push-in and an orbit.

The imprint-glsl repository has no licence file of its own. Its `licenses/` folder holds the MIT licences of two related projects by the same author. The maintainer decided: "Treat it as MIT".

## Decision

1. **The code at the core is the author's.** `product-label-wrap/scripts/imprint/` is commit `6e0b883`, copied whole. Four files carry small changes, each one marked and listed in `NOTICE.md`: the user's own artwork, a soft label edge, a light gloss, the output path, and a wrap that goes once around the whole can. Their shader lays a label over 2 radians of the wall; in the pilot, a client's full wrap squeezed into that arc became unreadable. With the soft edge off, our copy gives the same pixels as theirs, 120 of 120 frames.
2. **Our own driver reads the numbers from the user's clip.** `label_wrap.py shot / can / flat / check` takes the outline, the rims, the turn of the can and the four corners of a box face from the clip. It fits them with the author's own fitting functions, then calls their renderer. `check` reports how far the label slips against the surface, how much the turn shakes, and how much the outline jitters. It also writes a sheet of frames to look at.
3. **The routes run on this computer and have fixed steps.** A blank still (Z-Image Turbo), a clip from it (LTX 2.5), SAM 3.1 masks and Depth Anything 3 through the user's ComfyUI, then the driver.
4. **The lead hands the job over with one fixed line.** The digital-agency lead copies the `Label:` line word for word into the motion designer's brief, as it does with the ComfyUI line. A role file alone does not make a role open a Skill. The `image-to-video` job in the workflow index lists the route, so a search from the user's own words finds it.
5. **A can and one flat face only.** The driver refuses a mask that spans two faces of a box. Bottles, tubes, drives and clips longer than 5 seconds are not covered yet.
6. **A can that turns, made from nothing, is built in 3D first** (`label_wrap.py model` and `turn`, `scripts/turn_3d.py`, ours). The label is mapped on the model's straight wall, MiniMax H3 with its Fun ControlNet makes the clip from the model's depth and looks like the blank still, and the label is printed from the same 3D camera. The clip's can followed the model's outline within about 10 px of 896. A round can's depth is the same at every angle, so nothing in the clip may show the turn by itself: the video model's own droplets stood still, and it ignored droplet edges given as its control. So the can is dry and plain. `turn` measures both things and says when to make the clip again. MiniMax H3's licence leaves out the EU, the UK, South Korea and the USA; there a turning can goes through an LTX 2.5 clip and `can`.
7. **The controls on a flat glass panel use imprint-panels' code** (`scripts/panels/`, commit `66e8d70`, MIT). Five files carry small, marked changes listed in `NOTICE.md`; their clips and films are not copied. `label_wrap.py panel` finds the glass corners on the first frame, picks the focal length that best predicts the corners the solve did not see, and renders the film. `check` compares each printed area with a front view, as their own check does. The layout is their `panel.json` form; the font is the user's. The panel films the maintainer passed, with the turning-can film F, are kept as reference in [`docs/assets/product-label-wrap/`](../assets/product-label-wrap/README.md).

## Consequences

- A label stays sharp and stuck to the product, and the user can swap the artwork without making the clip again.
- Making the clip first and the label second costs one clip per take and a Python environment with OpenGL. The Python packages are installed only with the user's yes.
- The numbers that the driver reads from a clip have been compared with films the maintainer accepted, on three cans and one carton. One headless pilot in digital-agency started from an ordinary request. More shapes need their own tests before the Skill claims them.
- The licence rests on the maintainer's decision, not on a licence file in the source repository. If the author adds a different licence later, this ADR and `NOTICE.md` must be read again.
- SAM 3.1's model licence has not yet been read and recorded here.
- The panel route takes a flat glass panel with all four corners in view and a given tilt; a curved panel and a clip where the glass leaves the picture are not covered. Two films of one washer were judged; other appliances need their own trials.
- The turning route covers a dry can only, at 896x672. Droplets that turn with the can, a larger size and other turns than the one judged need their own trials. The 3D route and the `can` route now both print a can: the 3D route is the default for a clip made here, `can` for a clip that already exists.
