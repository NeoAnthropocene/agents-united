# Reading `check`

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
