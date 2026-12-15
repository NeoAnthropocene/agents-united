# Shaders: where they come from and how to change them

A fragment shader is one text file that computes the colour of every pixel. Read this when the chosen route is a shader.

## Two libraries, both MIT, both fetched on demand

Both are in `external-skill-catalog`, `entries/image.json`. Follow its runbook: agreement first, licence line shown, files at the pinned commit only.

| Library | Use it for | What you fetch |
| --- | --- | --- |
| GLSL Studies (`glsl-studies/study`) | A subject that already exists as a finished study: textiles, terrain, optics, paper and print, metals, ceramics, food, plants, ice, liquids, effects | One study file, its collection's README, the `LICENSE` and `THIRD_PARTY_NOTICES.md`. Never the whole repository (about 380 MB) |
| Shader Skills (`shader-skills/shader-art-coding`) | Writing or repairing a shader: 275 named functions, a search, a bundler, a checker and review guides | The Skill's folder, without its galleries and worlds |

Most studies are complete in `<collection>/lib/`. For the collections `sculpt`, `materials`, `volumes` and `interfaces` take the file in `<collection>/animated/`: their `lib/` file is only a part and does not compile alone.

Start with a study when one matches the subject: changing a finished picture is faster and safer than starting from nothing. Use Shader Skills when none matches, or when the change goes beyond colours, light and framing. Its runbook points at GLSL Studies on a branch that moves: use the catalog's pinned entry instead.

Never paste a shader from Shadertoy or a blog. Without a stated licence it is not free to use, and Shadertoy's default forbids commercial work.

## Two source forms the renderer accepts

| Form | How to recognise it | Where it comes from |
| --- | --- | --- |
| Shadertoy | `void mainImage(out vec4 ..., in vec2 ...)`, no `#version` line | Shader Skills' templates, after bundling |
| Complete fragment | Starts with `#version 300 es` | GLSL Studies |

A Shader Skills source calls library functions by name, so it must be bundled first. Run its own tools with Python through `uv`, from its fetched folder, after reading them as the catalog asks:

```text
uv run --no-project python scripts/glsl_tools.py search knit wool
uv run --no-project python scripts/glsl_tools.py bundle <source.glsl> -o <project>/media/coded-art/src/<name>.glsl
```

Its checker needs `glslangValidator` to compile. You do not have to install that: the renderer compiles the shader in the browser that draws it, and prints the line of any error.

## Settings of a study

- `uTime` sets the moment. Studies are composed for `--times 1.2`; time 0 is complete but often not the best frame.
- `uLightMode` is usually 0 hero, 1 neutral, 2 grazing, 3 backlit. `uCamMode` 1 is the close view. `uOpen` shows the other state. Set them with `--set uLightMode=2`.
- Other uniforms stay 0 unless set; the receipt lists them under `uniformsLeftAtZero`. In the studies that were tried, 0 is the author's own view. Read the file's header and the collection's README before you set another one.
- Studies are composed for 4:3. Check a square or a tall crop by eye.

## Changing one without breaking it

1. Render it unchanged first, at the size you need. That is your reference.
2. Change one group at a time: palette, then light, then scale, then framing. Render the same size and time after each.
3. Bring brand colours in as linear light when the shader works in linear light (look for `pow(..., 2.2)` or `srgbToLinear`). A hex value pasted into linear code looks washed out.
4. Leave calm space for the copy: lower contrast and detail there, rather than laying a box over it.
5. Look for shimmer and stair-steps in fine detail at the delivered size. Thin repeating lines are the usual cause.

## Speed

Twelve shaders were drawn at 1080x1080 on one Windows computer with an NVIDIA card: each took under a second to draw and under two seconds to compile. Without a graphics card, the browser's software renderer took 0.2 seconds for a flat landscape and 17 seconds for a knitted cloth. Large drawings are split into squares, so a heavy shader does not hold the card for seconds. Other systems are unverified.

## Two graphics paths on Windows

A browser on Windows normally sends a shader through the Direct3D compiler. Some studies (an ice, a terrain and a sculpted landscape study) did not finish compiling there within one minute, and the ice study not within six. On OpenGL the same three took under two seconds. So:

- The renderer uses OpenGL first on Windows and the browser's default second. It stops each attempt after one minute. The receipt names the path under `shader.graphics`.
- **A web page or a film uses the visitor's or the film renderer's default path.** Before you hand a shader to Motion or Frontend, render it once with `--graphics default`. If that stops after a minute, hand over the PNG instead, or choose a simpler study.
- The two paths draw almost the same picture, not the same bytes: in the knitted cloth 0.006% of the values differed by more than 2 of 255. Use one path for all pictures of a set.

## Credits to keep

Put `LICENSE` and `THIRD_PARTY_NOTICES.md` beside the source, and name the study, the repository and the commit in your hand-over. Keep the credit lines at the top of the file. GLSL Studies uses helpers by other authors under MIT, CC0 or public domain; its notices must travel with every copy.
