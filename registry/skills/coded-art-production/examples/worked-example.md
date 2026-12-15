# Worked example: a wool brand's autumn banner in three sizes

This job was run with the helper on Windows with Chrome. The brand is invented; the commands, warnings and faults are real.

**Brief.** A knitwear shop wants an autumn banner for a square feed post, a story and a link preview: "Knitted to last", deep green and cream, a warm feeling. No product photographs were supplied.

**1. Route.** The picture is a surface with light on it, so the background is a shader; the copy is HTML above it. It shows knitting in general, not the shop's products, and the report says so.

**2. Source.** The user agrees to the outside library after seeing its licence line. From GLSL Studies only `textiles/lib/02_cable_knit_crossings.glsl` is fetched, with the collection README, `LICENSE` and `THIRD_PARTY_NOTICES.md`.

**3. Background, unchanged, at all three sizes.**

```text
node "<skill-root>/scripts/render-coded-art.mjs" render --project "<project>" --source media/coded-art/src/cable.glsl --sizes 1080x1080,1080x1920,1200x628 --times 1.2 --out-dir media/coded-art/out/cable-r1
```

She opens the PNGs: the yarn reads well at each ratio, but it is too busy to carry copy, so the copy needs a calm panel. The three PNGs are copied beside the layout, because a page may only load files from its own folder or `media/assets/`.

**4. Layout, first render.** `banner.html` picks the PNG for each ratio with a media query and puts the copy on a green panel.

```text
node "<skill-root>/scripts/render-coded-art.mjs" render --project "<project>" --source media/coded-art/src/banner.html --sizes 1080x1080,1080x1920,1200x628 --out-dir media/coded-art/out/banner-r1
```

Exit code 3: `banner-1200x628.png: the text "Knitted to last" is partly or fully outside the picture`. The square and the story were right; the wide picture had lost half of its headline. A second media query makes the panel smaller on wide pictures. The next render ends with 0.

**5. Looking finds what the check cannot.** On the story, the panel sits in the bottom strip that the apps cover with their own buttons. The helper does not know about that. The panel moves up, and the last render is looked at again in all three sizes.

**6. Hand-over.** Three PNGs, the HTML, the shader, two receipts, the two notice files, and the report: "I looked at all three at full size. The copy is clear of the app's buttons on the story. The cloth is a rendered picture, not a photograph of your products."
