# SVG illustration variants

Read this when a fetched MengTo illustration Skill (`mengto/illustration-<style>`) has to serve a wide header, a banner or a phone. The upstream Skills draw one card, 480 × 360, and their `lint.mjs` fails any other `viewBox`. They also forbid `<style>`, so an SVG cannot switch layouts with media queries inside itself. The fetched files are never edited. The responsive layer is ours: one card plus a few art-directed variants.

## The card and its variants

1. **Card.** 480 × 360, drawn by the style Skill exactly as it says, and linted by its own `scripts/lint.mjs` unchanged. Its quality bar and every stroke number apply here.
2. **Variants.** Built from the same drawing, never stretched:
   - Reuse the hero group (characters and props) at the same scale, as one `<g transform>`. Stroke widths stay as the style specifies, because the hero keeps its 480-wide units.
   - Grow only the canvas. Fill the new space with that style's own decor (confetti, bushes, panels, a ground line where the style allows one).
   - Apply the style's craft rules again: nothing touches the edge, no empty quadrant, one focal point.
   - Prefix every id with a short prefix of its own (`dk-`), so inline variants on one page never share an id.

| Size (SVG units) | Ratio | Use | Layout |
| --- | --- | --- | --- |
| 1440 × 480 | 3:1 | Page or blog header, desktop | Hero on the left or right third. The other side is a clear, decor-light area for the headline. |
| 960 × 540 | 16:9 | Social cards, hero banners | Hero centred or on a third. |
| 480 × 360 | 4:3 | Cards, empty states, tablets | The card as drawn. |
| 480 × 480 | 1:1 | Mobile, avatars, app stores | Hero larger, decor trimmed. |
| 480 × 600 | 4:5 | Mobile header, stories | Hero above, headline space below. |

These five sizes are the only ones `scripts/check-variant.mjs` accepts.

## Delivery on the page

Serve the files through a `<picture>` element, one `<source media="...">` per breakpoint, with the card as the `<img>` fallback. For example: the 1440 × 480 header from 1024 px, the 960 × 540 banner from 640 px, the 480 × 480 square below that. Every file scales with `width: 100%; height: auto`.

Where a slot of fluid height crops the picture (`preserveAspectRatio="xMidYMid slice"` or `object-fit: cover`), each variant marks a **subject safe area**: the box around the hero that must stay inside the crop at every breakpoint. Write that box in a comment beside the hero group, in SVG units.

## Checks

1. The card: run the style Skill's `node scripts/lint.mjs card.svg --prefix xx- --palette style.json` as it is.
2. Each variant: `node ${CLAUDE_SKILL_DIR}/scripts/check-variant.mjs variant.svg --prefix xx- --size 1440x480 --palette style.json`. It applies the same contract (xmlns; no `<style>`, `class`, `<script>`, `<image>`, `<foreignObject>`, external `href` or `url()`; every id prefixed and unique; every reference resolves) but takes the variant's own `viewBox` from the five sizes, and from `--size` when given. Off-palette colours are a warning, not a failure. Fix every ERROR and justify every WARN.
3. The page: render the `<picture>` page at 375, 768 and 1440 px wide with the project's pinned Playwright, never a global install, and put a side-by-side sheet beside the style's three example cards (`render.mjs --sheet`). Read the style Skill's `render.mjs` first, as the entry says.

## Caveat and provenance

The upstream judges scored only 480 × 360 cards. The wide, square and portrait layouts follow the same rules, but nobody has judged them. Say so when handing one over, and have a person look at each variant before it ships.

Record provenance as "hand-written SVG, style Skill `<id>` @ `<commit>`", with the full commit from `sources.json`, instead of a model name. Keep the style Skill's originality rule: never trace or recompose a reference image.
