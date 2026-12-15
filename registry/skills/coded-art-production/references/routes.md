# Which way to draw it in code

Read this before writing a source. Pick by what the picture must show, not by the tool you know best.

| The picture is | Draw it with | Why | Owner |
| --- | --- | --- | --- |
| An icon, diagram, badge, pattern of shapes, or flat illustration | SVG, by hand | Sharp at every size, small, editable by anyone | Creative designer |
| A spot illustration in a named style (empty state, blog header, feature card) | An illustration style Skill from `external-skill-catalog` (`entries/image.json`) | The style rules are written down already | Creative designer |
| An ad, banner, card or poster with copy | HTML and CSS, or SVG | Real text layout, brand fonts, one source for each ratio | Creative designer |
| A pattern with many repeated or seeded parts (dots, flow lines, particles) | Canvas in an HTML page, with a fixed seed | Easier to count and tune than thousands of SVG nodes | Creative designer |
| A material or surface (cloth, metal, paper, stone), a landscape, sky, water, smoke, glass or light | A fragment shader ([shaders](shaders.md)) | Depth, light and fine detail that SVG cannot draw; nothing to download but text | Creative designer |
| A background that moves behind copy | The same shader, for a film or a page ([handoffs](handoffs.md)) | One source gives the still, the film and the page | Creative designer draws it; Motion or Frontend ships it |
| A product, prop or character with a shape that turns | Three.js (`threejs-scene-production`), or img2threejs from a reference picture | It needs real geometry, a camera and an export | 3D designer, when the 3D Bundle is installed; otherwise ask the lead |
| A film: titles, captions, product motion | `native-motion-production`, `remotion-production`, or HyperFrames from the catalog | They own the timeline, the sound and the export | Motion designer |
| Interactive web code | The page itself | Production code has its own tests and budgets | Frontend architect |
| A photograph, a real person, the client's real product or place | Not code: `image-creation` or supplied photographs | A drawing that passes as a photograph misleads | Creative designer |
| A logo | Not this Skill: `brand-identity` | It is brand work, with its own review | Creative designer |

## When two fit

- **SVG or shader?** If a person could cut it out of coloured paper, use SVG. If it needs light falling on a surface, use a shader.
- **Shader or a generated picture?** A shader when the subject is a material, a pattern or scenery, when it must move or repeat exactly, or when the sizes are many. A generated or licensed picture when the subject is a person, an animal, a meal or a place that a viewer will judge as real.
- **Shader or Three.js?** A shader for a fixed view or a surface. Three.js when the object must turn, be exported or be handled.
- **Layer them.** A common strong result is a shader or canvas background, SVG shapes above it and HTML text on top. Render the background to PNG first, then place it in the layout.
