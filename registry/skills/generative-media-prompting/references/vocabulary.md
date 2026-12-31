# Shared visual and camera vocabulary

Terms understood consistently across local image and video models. `motion-design-direction` uses the same core camera move names (`dolly`, `push-in`, `pull-back`, `crane-up`, `crane-down`, `orbit`, `pan`, `tilt`, `tracking`, `rack-focus`, `locked-off`).

## Shot sizes

Common shot sizes (pick one shot size per shot for single-shot clips; see `models/wan22-a14b.md` and `models/ltx25.md`):

- `extreme wide`, `wide`, `medium wide`, `medium`, `medium close-up`, `close-up`, `extreme close-up`.

## Camera angles

- `eye level`, `low angle`, `high angle`, `overhead` / `top-down`, `aerial`, `Dutch angle`, `over-the-shoulder`, `POV`.

## Camera moves (video)

State one main move per clip, plus speed (`"slow"`, `"steady"`) and where the subject sits in frame at the end of the move.

| Move | Meaning | Words that work | Notes |
|---|---|---|---|
| static / `locked-off` | Camera does not move | `"the camera remains static"` | Required if no move is wanted |
| `dolly` (`push-in` / `pull-back`) | Camera travels forward or backward in space | `"pushes in"`, `"pulls back"`, `"moves forward/back"` | Produces parallax between depths |
| zoom | Focal length changes without camera travel | `"zoom in"`, `"zoom out"` | Add `"not a dolly"` if parallax separation matters |
| `pan` | Horizontal rotation from a fixed point | `"pans left"`, `"pans right"` | Rotation only, no lateral travel |
| `tilt` | Vertical rotation from a fixed point | `"tilts up"`, `"tilts down"` | Rotation only |
| truck | Lateral travel parallel to the scene | `"moves to the left"`, `"moves to the right"` | Parallax across foreground and background |
| pedestal / `crane-up` / `crane-down` | Vertical camera travel | `"moves upward"`, `"moves downward"`, `"rising like a crane"` | Reveals height or foreground |
| `tracking` | Camera travels to follow a moving subject | `"follows"`, `"tracks"` | Keep subject speed matched |
| `orbit` | Camera arcs around the subject | `"circles around"`, `"360-degree orbit"` | Needs clear background continuity |
| roll | Rotation around the lens axis | `"rolls clockwise"`, `"rolls counter-clockwise"` | Use sparingly |
| handheld | Slight organic operator shake | `"handheld camera"`, `"subtle handheld drift"` | Keep motion gentle to avoid blur |
| `rack-focus` | Focus shifts between foreground and background | `"focus shifts from ... to ..."` | Name both planes explicitly |

## Lighting

Keep one coherent light logic across the scene or shot:

- **Source / weather:** `daylight`, `artificial`, `moonlight`, `practical`, `firelight`, `fluorescent`, `overcast`, `sunny`, `golden hour`, `neon`.
- **Quality:** `soft`, `hard`.
- **Tone:** `warm`, `cool`, `mixed tones`.
- **Direction:** `top light`, `side light`, `under light`, `edge light`, `rim light`, `backlight` / `silhouette`.

## Composition

- `centre`, `balanced`, `left-heavy`, `right-heavy`, `symmetrical`, `short-side`, `rule of thirds`.

## Photo realism cues

- Name a real camera body, lens focal length and aperture, or film stock / era look instead of generic quality buzzwords (for example `"shot on Fujifilm X-T5, 35mm f/1.4"`, `"Kodak Portra 400"`, `"2000s digicam"`).

## Pacing and transitions (video)

- **Pacing:** `slow motion`, `time-lapse`, `lingering shot`.
- **Transitions:** `hard cut`, `match cut`, `dissolve`, `fade`.

## Anime tags (tag-prompt models)

- Standard tag order: `[quality/meta/year/safety]`, `[subject count]`, `[character]`, `[series]`, `[@artist]`, `[general tags]`.
- Write tags in lowercase with spaces instead of underscores.
- For 2D anime in Wan video models, omit live-action cinema camera and lens terms (see `models/wan22-a14b.md`).
