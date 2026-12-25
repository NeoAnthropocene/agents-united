# Which shot needs what (Remotion 4.0.551)

Read this before you write a scene. Start with React, SVG and `interpolate()`. Take a package only for a shot in this list. Read the [film lessons](../../motion-design-direction/references/film-lessons.md) too.

| The shot | Use | Licence | Rule |
| --- | --- | --- | --- |
| a real 3D object, light and camera | `@remotion/three` with `three` and `@react-three/fiber` | MIT | `<ThreeCanvas>` needs `width`, `height` and lights. Turn things from `useCurrentFrame()`, never with `useFrame()`. |
| one scene gives way to the next | `@remotion/transitions` | Remotion | The overlap shortens the film: check the total against `media/timeline.json`. |
| captions that follow the voice | `@remotion/captions` | MIT | Feed it the approved caption file. Transcribing is a separate job with a model download. |
| a texture, glow, print or grain over a layer | `@remotion/effects` | Remotion | Works on `<Solid>`, `<Img>`, `<CanvasImage>` and `<HtmlInCanvas>`, not on a plain `div`. |
| a fast object that smears | `@remotion/motion-blur` (`<CameraMotionBlur>`) | MIT | Draws the scene once per sample, so the render takes longer. |
| a line that draws itself, a simple shape change | `@remotion/paths` (`evolvePath`, `interpolatePath`) | MIT | For a shape change with few points. For others see GSAP below. |
| drift, tremble, wind | `@remotion/noise` | MIT | Same name and time give the same value. Never `Math.random()`. |
| stars, pies, arrows, callouts | `@remotion/shapes` | MIT | Plain SVG is as good for one shape. |
| a hand-drawn ring, underline or highlight on words | `@remotion/rough-notation` | MIT | For marks on text. For drawn objects see roughjs below. |
| things fall, collide or pile up | `matter-js@0.20.0` | MIT | Bake once outside the component, then look up the pose. |
| drawn by hand: objects, charts, fills | `roughjs@4.6.6` | MIT | A seed in every call. Never the `dots` fill. |
| one shape becomes another | `gsap@3.15.0` with `MorphSVGPlugin` | GSAP standard licence | One paused timeline, moved by time. Look at the middle frames. |

"Remotion" means the [Remotion licence](preflight.md): the same terms as the renderer, no extra one. The [film libraries](../../external-skill-catalog/references/film-libraries.md) page holds the GSAP licence line and the rules for the last three rows.

## Get a package

- Show the licence line and wait for the user's yes, unless the setup scope already covers it.
- Install in `media/remotion/`: `npm install --save-exact --ignore-scripts @remotion/three@4.0.551`. Every `@remotion/*` package has the exact version of the project's `remotion`. Never `npx remotion add`: it runs install scripts.
- For the last three rows copy `assets/film-drivers.js` of `external-skill-catalog` to `media/remotion/lib/`.

## The three libraries in a component

```jsx
import Matter from 'matter-js';
import rough from 'roughjs';
import gsap from 'gsap';
import {MorphSVGPlugin} from 'gsap/MorphSVGPlugin';
import './lib/film-drivers.js'; // defines globalThis.FilmDrivers
gsap.registerPlugin(MorphSVGPlugin);
const {bakeBodies, seededRough, wobbleSeed} = globalThis.FilmDrivers;
const sim = bakeBodies({Matter, seconds: 4, build: (M, engine) => { // once, outside the component
  const ball = M.Bodies.circle(200, 0, 30);
  M.Composite.add(engine.world, [ball, M.Bodies.rectangle(200, 300, 400, 20, {isStatic: true})]);
  return [ball];
}});
export const Shot = ({from, to}) => {
  const t = useCurrentFrame() / useVideoConfig().fps;
  const layer = useRef(null), shape = useRef(null), morph = useRef(null);
  useLayoutEffect(() => { // before the picture is taken, on every frame
    const rc = seededRough(rough.svg(layer.current.ownerSVGElement));
    const [{x, y}] = sim.at(t);
    layer.current.replaceChildren(rc.circle(x, y, 60, {seed: wobbleSeed(t, {rate: 6}), fill: 'tomato'}));
    morph.current ??= gsap.timeline({paused: true}).to(shape.current, {duration: 3, immediateRender: true, morphSVG: to});
    morph.current.time(t);
  }, [t]);
  return <svg width={640} height={360}><g ref={layer}/><path ref={shape} d={from} fill="#fc6"/></svg>;
};
```

## Measured on 2026-12-18 (Windows, 640x360)

- matter-js, roughjs and MorphSVG: 120 frames each, the same pixels with 1 and 4 browser tabs, in fresh single pictures, and in 4.0.541 and 4.0.550.
- Paths, noise, shapes, motion blur, 3D, two effects and captions: 90 frames each, the same with 1 and 4 tabs.
- `slide()` with large text: 3 of 90 frames differed at letter edges between 1 and 4 tabs, 105 pixels at most. Two runs with the same number of tabs were equal.
- 3D and effects rendered with the helper's own browser settings. Their pixels depend on the graphics driver: render proofs and the final on one machine.
- Not rendered here: `@remotion/rough-notation`, `@remotion/lottie`, `@remotion/light-leaks`, `@remotion/luts`, video matting and maps. Test one frame first.
