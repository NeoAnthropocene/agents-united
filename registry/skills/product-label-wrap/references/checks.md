# Reading `check`

## The turning route (`turn`)

| Line | What it means | Film F, which the maintainer passed |
|---|---|---|
| the clip's can against the model's outline | how far the strongest edge near the model's outline lies from it, in px of the clip's width; the can's own dark rim counts too | middle 11, 95% 19 of 896 |
| marks on the wall travel at N% of the model's turn | small round marks (droplets) on the wall, against the label's own turn | none: a dry can |

Make the clip again when the 95% figure passes 3.5% of the width (31 px of 896) (the label overhangs or falls short) or when marks stand still (the label slides over them). The figures are a help; the user watches the film.

## The panel route (`panel`)

`panel` prints the corner error of the camera solve on frames it did not see. `check` rectifies each printed or raised area of the film, at its own height, and compares it with a front view of the layout (normalised correlation). Their own pass mark is 0.65.

| Line | Film G, push-in | Film H, orbit of about 20 degrees |
|---|---|---|
| held-out corner error, median | 1.37 px of 1280 | 1.19 px |
| lowest area, its median | Power label 0.64, 0.84 | Dial index 0.55, 0.65 |
| all 20 areas, lowest | 0.64 | 0.55; every other area 0.70 or more |

The maintainer passed both. The dial index sits on the raised dial, whose side covers more of it as the angle grows, so it scores lowest on an orbit. Make the clip again when the corner error passes about 3 px or the print slides against the glass's edge. The figures are a help; the user watches the film.

## The `can` and `flat` routes

`check` measures the film against the clip itself. The droplets, grain and highlights on the product are tracked from frame to frame, and the label should move with them.

| Line | What it means | Figures on the trial clips that the maintainer accepted |
|---|---|---|
| slip, per frame middle | how far the label moves against the surface in one frame, plate px | 0.02 to 0.14 |
| slip, over the clip worst, across / along | the same, added up over the clip: drift around the can / up and down | 0.6 / 0.7 (still can), 8.5 / 0.5 (turntable), 2.9 / 16 (swinging can with a splash) |
| frames left out of the sum | frames where the surface does not move as one: a splash, liquid running, a hand | judge these by eye |
| spin shake | the part of the turn that a 30-frame smoothing removes, at the can's middle, film px | under 2 |
| outline jitter | acceleration of the outline's corners, film px per frame | under 0.4 for a still or slow shot; a swinging product moves more |

When to make it again:
- **The label stands still while the can starts to turn,** then catches up: the turn was smoothed over its start. The first frames in `film-frames.png` show it. Make the clip again, or tell the lead.
- **The top and bottom of the label move apart:** shear must be 0 for a can; check that `maps/1-shear.json` holds zeros.
- **The label swims during a splash:** those frames are listed as left out; if they look wrong, a calmer clip is the cure.
- **The label runs over the edge of a box:** the mask held two faces; mask one face with `clicks`.
- **A pale line or flicker at the label's border:** raise `--edge-soft` to 1.5.
- **Glossy flash on paper:** `--gloss 0.25`.

The figures are a help, not the verdict: the user watches the film.
