# MengTo Skills for the image specialist

Image thread, 2026-11-29. You agreed in the 3D thread that [MengTo/Skills](https://github.com/MengTo/Skills) (MIT, Meng To) feeds an external-Skills catalog: an index with pinned links, one Skill fetched on demand, scripts read before running, Python through uv, and Three.js from the project's own pinned copy. Your scope answer passes the illustration folder to the image work (and the video folders to video). The UI folder was also passed to me to check. I reviewed both folders, plus five Skills elsewhere in the repo that touch images.

**How I read it:** a blob-less sparse clone at commit `93b6c196` (2026-11-29). I read every SKILL.md, the shared `references/craft.md`, and the scripts' imports, process calls and network calls. Research only: no script was run.

---

## 1. The short answer

- **The 14 illustration Skills are the find.** They draw original spot illustrations as **hand-written SVG**, one Skill per style, so no AI model is involved: no download, no GPU, no credits, no licence question beyond MIT. They run the same on a CPU-only laptop as on a workstation. This fills the gap the image report called "C is weak for images" (section 9).
- **Where they fit in the triage:** under **Option C (external Skills)**, offered when the ask is a vector illustration: empty states, onboarding screens, 404 pages, blog headers, feature spots, marketing cards or badges. On CPU-only machines it is often the better answer than minutes-per-image diffusion. The cost is agent time on the user's subscription, like Option D.
- **The UI folder is not image work.** Its seven Skills build glass buttons, docks and menus in HTML/CSS/WebGL, or audit UI for "AI slop". I recommend routing them to the frontend and design side of the catalog, not the image specialist (section 4).
- **Of the five other image-related Skills, two are worth an index line:**
  - `generate-reference-inspired-brand-worlds`: prompt craft for "inspired by this reference, not a copy". It fits the reference mode of the planned `generative-media-prompting` Skill.
  - `character-turnaround-sheet`: shared with 3D, under B only, because it uses paid image models.

  The rest overlap Skills we already have or are tied to one host (section 3).

## 2. The illustration Skills (recommended: index all 14)

**What each one holds** (from `agent-skills/illustration/README.md`, verified):
- `SKILL.md`: the look in one sentence, a measured palette with hex values, line and fill numbers, character construction, decor, composition, failure modes, a workflow and a verify checklist.
- `style.json`: the palette and rules as data, which `lint.mjs` checks each card against.
- `examples/`: three cards per style. These are the fidelity anchors the Skill compares every new card to.
- `references/craft.md`: rules shared by all 14 styles: the SVG file contract, originality, hands and handedness, pose, contact, composition, scoring.
- `scripts/`:
  - `render.mjs`: headless renders of a whole card at 2x, a zoomed region, or a side-by-side sheet;
  - `lint.mjs`: the file contract plus off-palette colours;
  - one dependency-free parts kit per style (for example `flat-kit.mjs`, `iso.mjs`, `brush.mjs`).
- `demo/`: a gallery page and the demo prompt. Not needed at run time.

**Evidence of quality (claimed by the author):** extracted from 42 original cards that blind judges scored against commercial illustration packs, with 8 out of 10 as the bar. After each Skill was written, a fresh card on a new subject was drawn from that folder alone, and the Skill was fixed where it fell short.

| Style (Skill id) | Use it for | Fetch without `demo/` |
|---|---|---|
| `illustration-flat` | Slim people, one hero prop, no outlines; corporate flat art | 107 KB |
| `illustration-outlined-cartoon` | Big-headed characters in a warm ink outline | 318 KB |
| `illustration-bold-pop` | Dense clusters of chunky props on navy extrusions | 240 KB |
| `illustration-line-interior` | Airy rooms in one thin indigo line | 146 KB |
| `illustration-flat-with-black` | Tall flat people held together by solid black shapes | 117 KB |
| `illustration-framed-panel` | A framed violet panel with UI cards breaking out | 143 KB |
| `illustration-grainy-gouache` | Cosy animals, soft gradient shading and grain | 184 KB |
| `illustration-ink-sketch` | Googly-eyed critters in brush-pen outlines | 934 KB |
| `illustration-vintage-emblem` | Screen-print badges with a condensed wordmark | 198 KB |
| `illustration-halftone-line` | Black line on warm paper, greys as halftone dots | 651 KB |
| `illustration-one-line` | Figures as one continuous line over off-register patches | 148 KB |
| `illustration-isometric-mono` | True-isometric developer workspaces, one green ramp | 584 KB |
| `illustration-teal-spot` | One hero object in 3/4 view, no people | 432 KB |
| `illustration-two-colour-brush` | Fat wobbly marker line with a slipped second ink | 989 KB |

**Limits to state on the card:**
- **The cards are 480 × 360, and the scenes are design-and-coding moments.** That is what the rules were measured on. Wide and mobile versions come from our responsive layer (section 7). Other subjects work, because every Skill's test was a new subject, but other sizes are not tested.
- **One style per page.** The styles don't mix (README).
- **Agent time:** a card is written by hand in SVG, so it costs subscription quota and minutes of agent work, not GPU time. Not measured.

**Scripts, read before running (your rule):**
- **Parts kits and `lint.mjs`:** plain Node, `node:fs` only. They write the SVG they generate and read nothing from the network (checked by grepping imports and calls in all 14 folders).
- **`render.mjs`:**
  - It needs `playwright` or `playwright-core` and a Chromium. It looks for Chromium in `$CHROME_PATH`, then Playwright's own download, then a system Chrome.
  - Its only process call is `npm root -g`, to find a global Playwright.
  - The project should point it at the **Playwright version already pinned** in the repo (`mcp-setup`: 1.57.0; `native-motion-production`: 1.62.1), not a global install.
  - Render is used only for the verify step. Without Playwright, the agent can still lint, but cannot check the picture.
- **Nothing in Python**, so uv is not needed for these Skills.

**Originality:** each Skill's `craft.md` forbids tracing or recomposing a reference and ends with a "would someone say this is that card redrawn?" check. That matches `image-creation`'s provenance rules. The provenance record should say "hand-written SVG, style Skill `<id>` @ `<commit>`" instead of a model name.

## 3. Other image-related Skills in the repo

| Skill | What it is | Recommendation |
|---|---|---|
| `codex/generate-reference-inspired-brand-worlds` | Prompt workflow for several original brand worlds from one visual reference, with controls for how close to go without copying signature elements, and an `example-prompts.md` | **Index line, as a reference for `generative-media-prompting`** (reference and i2i modes). Model-agnostic prompt craft; written for Codex's built-in image tool |
| `game-development/character-turnaround-sheet` | Brief, mood board in words, concepts, then a turnaround sheet (front, three-quarter, side, back in one A-pose) for image-to-3D. Its `model-notes.md` compares GPT Image 2.6, Seedream 5.0 Pro and Nano Banana 2.1 in one blind test | **Shared with 3D, under B.** It uses paid image models through a credit service, and one test on one character is the author's own caveat. The image specialist can point to it for "character sheet" asks; the 3D thread owns the entry |
| `codex/codex-gpt-image-2-5-flare` | Transparent-PNG asset workflow for Codex's built-in image generation, with an alpha check (`inspect_png.py`, standard library only) | **Not indexed.** It runs only on the Codex host. Its alpha-verification idea is worth one line in `image-generation`'s transparent-asset checks |
| `codex/audit-reference-originality` | Audits a website against its references for copying risk (git history, files, copy, assets) | **Not image work.** Route to brand or design review. Its Python script runs `git` read-only commands |
| `media/unsplash-asset-images`, `media/aura-asset-images` | Pick stock photos by hand-listed URLs (Unsplash, Aura Assets) | **Not indexed.** `commercial-stock-sourcer` already covers stock with licence checks. Aura Assets' licence was not read |

`media/create-ai-avatar` (HeyGen and ElevenLabs) is video and voice work, so it is not reviewed here.

## 4. The UI folder: route it elsewhere

| Skill | What it builds | Better home |
|---|---|---|
| `no-ai-design-slop`, `audit-ai-design-slop` | A quality gate and an audit for generic AI design defaults in UI | Frontend and design review, next to `frontend-design` and `stitch-design-taste` (overlap to check) |
| `design-first-ui-prompting` | Spec-style prompts for UI generation | Next to `stitch-design-taste` and `generative-ui` |
| `refract-liquid-glass`, `shade-glass-button-press`, `moss-glass-controls`, `segmented-field-menu` | HTML/CSS/WebGL glass controls and docks | Web-design part of the external catalog (with the 3D thread's Three.js entries). `segmented-field-menu`'s demo ships its own `three.min.js`, which your rule replaces with the project's pinned copy |

None of the UI Skills makes images, so the image specialist would never pick them.

## 5. How the index entry looks (same model as 3D)

One entry per Skill, in the schema of the 3D thread's catalog ([external-skill-catalog.md](external-skill-catalog.md), section 3; the image entries are its section 9). That catalog uses the same field names. The one difference: `commit` sits once per source in its top-level `sources` block, so MengTo/Skills has one commit and one tested-pins entry. You chose one shared catalog (2026-11-29), so the image entries live in its section 9. The draft shape:

```json
{
  "id": "illustration-flat",
  "source": "MengTo/Skills",
  "_note": "MengTo/Skills (commit in the catalog's sources block: 93b6c196)",
  "path": "agent-skills/illustration/illustration-flat",
  "fetch": ["SKILL.md", "style.json", "references/", "scripts/", "examples/"],
  "skip": ["demo/", "agents/"],
  "licence": "MIT",
  "modality": "image",
  "option": "C",
  "useWhen": "vector spot illustration: empty state, onboarding, 404, blog header, feature spot, marketing card",
  "output": "SVG master 480x360 plus responsive variants (section 7); PNG via render.mjs",
  "needs": ["node", "playwright (repo pin) for render.mjs only"],
  "scripts": { "readBeforeRun": ["scripts/render.mjs", "scripts/lint.mjs", "scripts/flat-kit.mjs"] }
}
```

- **Fetch on demand:** a blob-less sparse checkout of that one folder at the pinned commit (`git clone --filter=blob:none --sparse`, then `git sparse-checkout set <path>`), into the project's cache. Never the whole 315 MB repo.
- **Pins:** the commit goes on the tested-pins list as one `git-commit` entry for `MengTo/Skills`, shared with 3D. `workflow-follow-pins` diffs the indexed folders between commits, because Meng updates the repo daily.

## 6. Candidates and priority

| # | Candidate | Bundles | Overlap | Effort | Priority |
|---|---|---|---|---|---|
| 1 | Index the 14 illustration Skills as the image C route, with the triage line "vector spot illustration → C, any machine" | `digital-agency`, `full` | `image-creation` (provenance), `marketing-creative-design`, `banner-design` | **S** | **P1** |
| 2 | One index line for `generate-reference-inspired-brand-worlds` in `generative-media-prompting`'s reference mode | `digital-agency` | `image-generation`, the prompting Skill | **S** | **P3** |
| 3 | `character-turnaround-sheet` as a shared image and 3D B entry (owned by 3D) | `digital-agency`, `full` | 3D catalog | **S** | **P3** |
| 5 | **Responsive variants** for the illustration entries: `svg-illustration-variants.md` + `check-variant.mjs` + header and mobile evals (section 7) | `digital-agency`, `full` | `image-creation`, `responsive-design-audit`, `banner-design` | **M** | **P1** |
| 4 | Route the UI folder to the frontend and design catalog | design Bundles | `frontend-design`, `stitch-design-taste`, `generative-ui` | **S** | **P2** |

## 7. Responsive versions for banners and headers (your answer, 2026-11-29: yes)

You asked for the illustrations to be offered for wide banners and headers too, with a responsive design. The upstream Skills can't do this as they are. Their file contract fixes `viewBox="0 0 480 360"`, and `lint.mjs` fails any other size. They also forbid `<style>`, so an SVG can't switch layouts with CSS media queries inside itself (verified, `references/craft.md` and `scripts/lint.mjs` at `93b6c196`). We fetch them on demand and never edit them, so the responsive layer is ours, in a thin wrapper reference.

**The approach: one master and a few art-directed variants.**

1. **Master card:** 480 × 360, drawn exactly by the style Skill and passing its own `lint.mjs`. The judges' quality bar and every stroke number apply here.
2. **Variants, from the same drawing, not stretched:**
   - the hero group (characters and props) is reused at the **same scale**, as one `<g transform>`;
   - only the canvas grows, and the empty space is filled with that style's own decor (confetti, bushes, panels, a ground line where the style allows one);
   - stroke widths stay as specified, because the hero keeps its 480-wide units;
   - each variant re-applies the craft rules: nothing touches the edge, no dead quadrant, one focal point.

   | Variant | Size (SVG units) | Use | Layout |
   |---|---|---|---|
   | Wide header | 1440 × 480 (3:1) | Page or blog header, desktop | Hero on the left or right third. The other side is a clear, decor-light area for the headline |
   | Banner | 960 × 540 (16:9) | Social cards, hero banners | Hero centred or on a third |
   | Master | 480 × 360 (4:3) | Cards, empty states, tablets | As drawn |
   | Square | 480 × 480 (1:1) | Mobile, avatars, app stores | Hero larger, decor trimmed |
   | Portrait | 480 × 600 (4:5) | Mobile header, stories | Hero above; headline space below |

3. **Delivery on the page:** a `<picture>` element with one `<source media="…">` per breakpoint, for example the wide header from 1024 px, the banner from 640 px, and the square below that, with the master as the `<img>` fallback. Every file scales with `width: 100%; height: auto`. Where a fluid-height slot crops (`preserveAspectRatio="xMidYMid slice"`), the variant marks a **subject safe area** that must stay inside the crop at every breakpoint.
4. **Checks:**
   - the master passes the upstream `lint.mjs` unchanged;
   - the variants pass an in-house `check-variant.mjs`, which applies the same rules (prefixed ids, no `<style>`, class, script, image or external href; palette from `style.json`) but takes the variant's viewBox;
   - the verify step renders the `<picture>` page with the repo's pinned Playwright at 375, 768 and 1440 px wide, plus a side-by-side sheet against the style's three example cards (`render.mjs --sheet`).
5. **Quality caveat:** the upstream judges scored only 480 × 360 cards. Wide layouts follow the same rules but are untested until our own evals include them. The first eval set adds one header and one mobile variant per style family.

**Where it lives:** a new reference, `svg-illustration-variants.md`, plus `scripts/check-variant.mjs`, in the image Skill that loads the catalog entries (`image-creation`, or the creative wrapper the catalog uses). The catalog entries' `output` now lists the variants. **Effort: M** (the reference, one check script and evals).

## 8. Open point

None for now. Sizes beyond 480 × 360 are settled by section 7.
