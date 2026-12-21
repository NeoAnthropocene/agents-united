# ADR 0094: The creative designer renders coded art and looks at it

- **Status**: Proposed, 2026-12-15. The maintainer asked for a better code path and named three outside libraries to check. The design was decided by the coordinating AI session and is the maintainer's to overturn.
- **Builds on**: [ADR 0086](0086-an-on-demand-skill-catalog-beside-the-copy-route.md) (outside Skills are fetched on demand, at a pin), [ADR 0088](0088-creative-tech-triage.md) (options A to D) and [ADR 0093](0093-the-creative-designer-holds-a-guarded-shell.md) (the designer's guarded shell).

## Context

Code was already a full option in `creative-tech-triage`. Motion had a native renderer, Remotion and the HyperFrames entries of the catalog. 3D had `threejs-scene-production` and img2threejs. The creative designer had less: option C gave her vector illustration styles, and option D was a label with no helper behind it. She could write an SVG or an HTML banner, but nothing in the library turned it into a PNG, so she could not look at her own work. Nothing in the registry mentioned shaders.

The maintainer named three libraries:

| Library | Licence | What we found |
| --- | --- | --- |
| `gokayfem/shader-skills` | MIT | One Skill that writes and repairs GLSL shaders, with a function library, a search and a bundler. New to us |
| `gokayfem/glsl-studies` | MIT, with third-party notices | About 1,000 finished single-file studies. Not a Skill. The whole repository is about 380 MB. New to us |
| `img2threejs/img2threejs` | Apache-2.0 | Already in the catalog and the 3D stack. Later versions changed their default to a paid generator |

## Decision

1. **One new Skill, `coded-art-production`.** It holds the choice between ways to draw in code, a renderer, and the hand-overs. The renderer turns one SVG, HTML page or one-pass fragment shader into PNG files at exact sizes and times, in the project's own Playwright, with every network request refused. It writes a receipt and overwrites nothing.
2. **Looking is a step, not a hope.** The renderer reports likely faults with exit code 3: a blank or flat picture, text outside the picture, a missing outside file, a canvas of another shape. The receipt still says `visualReview: unverified`, because only a person or a model that opened the picture can say that it is good.
3. **The shader libraries stay outside.** They are catalog entries at a pinned commit. GLSL Studies is fetched one study at a time with its notices. Neither is copied into the registry.
4. **One source for a still, a film and a page.** The shader host is a separate browser file without dependencies. Motion can draw the same source in a native film through `window.motion.seek`.
5. **img2threejs keeps its pin.** The commits after `66ef4af` make a paid generator the default and code an option, which is the opposite of why we offer it. The mesh exporter that its runbook calls, and that the pin lacks, is a companion entry at a later commit.
6. **Hand-overs instead of a wider role.** Films stay with Motion, turning objects with the 3D designer, production web code with the frontend role.
7. **No canonical declaration.** The marketing Bundles install the same designer without the triage or media Skills, so the Skill is named in the agency projection only, as ADR 0092 did for `audiovisual-review`.
   - **Changed 2026-12-21 by the maintainer:** the base creative designer names the Skill too, so hosts other than Claude know the route. It loads the Skill only when it is installed. The frontmatter still does not declare it, because the marketing Bundles install the same role without it.

## Consequences

- The designer can deliver and check coded art without a model, a service or a graphics card. She still needs the user's go-ahead for one project-local install.
- A shader can look like a photograph. The Skill, the stack notes and the role all say that it is a rendered picture and never the client's real product or place.
- Shaders that need several passes or textures are refused. Those studies need another host.
- On Windows the renderer draws shaders on OpenGL first. The browser's default path compiled some studies for minutes, so a shader for a web page or a film must be checked on that path before it is handed over.
- The pilot ran on one Windows computer with Chrome, with an NVIDIA card and with the browser's software renderer. macOS, Linux and other cards are unverified. The Remotion and HyperFrames hand-overs were not tried. No live designer session has used the Skill yet; the scenario is in [the live run guide](../creative-designer-shell-live-run.md).
