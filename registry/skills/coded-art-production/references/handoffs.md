# Handing coded art to a film, a page or a 3D scene

Send every hand-over through the lead, or straight to the peer that your brief names in team mode (the lead still gets it in your report), with the source, one approved PNG as the reference, the receipt, the credits, and the size and time that were approved.

| To | Send | They do |
| --- | --- | --- |
| Motion, native film (`native-motion-production`) | The shader as `media/assets/shader.json`, `scripts/shader-host.js` as `media/assets/shader-host.js`, and `examples/shader-film.html` as the starting page | Draw it for each frame from `window.motion.seek`, under their timeline |
| Motion, Remotion (`remotion-production`) | The shader text and `shader-host.js` | Draw it in a canvas from the frame number. Not tried here |
| Motion, HyperFrames | The shader text and `shader-host.js`, or an approved PNG or a rendered clip | Draw the shader in a canvas from the time of the `hf-seek` event (tried with two studies), or place the picture as an asset (not tried here) |
| Motion, fframes series | An approved PNG, or the frames of a loop | Place it as a picture or a loop. Most studies do not run there as shaders |
| Frontend architect | The shader after a render with `--graphics default`, `shader-host.js`, the PNG as a static fallback | Pause it off screen, honour reduced motion, use the PNG without WebGL2, set a size limit |
| 3D designer | The shader and the PNG | Use the PNG as a texture, or port the colour function into a material. A whole-picture shader is not a material by itself |

## The film case, as proved

`shader.json` holds the shader as text, because the film's local server sends no `.glsl` file:

```json
{ "source": "#version 300 es ...", "uniforms": { "uLightMode": 0 }, "startSeconds": 1.2 }
```

**Check first that the shader compiles for a film:** render it with `--graphics default`, because the film renderer uses the browser's default path ([shaders](shaders.md), "Two graphics paths on Windows").

In the pilot, frame 0 of a 30-frame 1080x1080 film was identical to the still made with `--graphics default` from the same source at the same time, in every value that was compared, and the last frame differed, so the motion was real. The frames were captured by the native renderer; no MP4 was encoded and no sound was added in that pilot.

`startSeconds` moves the film to the approved moment. A loop must be asked for: most studies do not repeat exactly, so do not promise one before comparing the first and last frame.

## A layered picture

Render the background first, put the PNG in the source folder, then build the layout in HTML above it and render that. The receipt of the layout covers the HTML file only: keep both receipts.
