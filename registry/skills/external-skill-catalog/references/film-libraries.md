# Film libraries: three helpers for hard shots

For HyperFrames, the native route and Remotion (code for a component: [shots](../../remotion-production/references/shots.md)). Use one only for a shot that is hard to write by hand. A line or two of GSAP or your own code is the first choice.

| The shot | Use | Rule |
| --- | --- | --- |
| things fall, collide or pile up | matter-js 0.20.0 | Bake once at setup with a fixed step, then look up the pose. `build` adds the bodies itself and returns them, always in the same order. |
| drawn by hand: sketched shapes, charts, fills | roughjs 4.6.6 | A seed in every call. Never the `dots` fill. |
| one shape becomes another | GSAP 3.15.0 with MorphSVGPlugin | Closed, filled shapes. Seek one paused timeline by time. Use one morph tween per target. Set `immediateRender: true` on the tween or render the timeline to its end and back to 0 at setup. Leave `shapeIndex` at its default. Look at the middle frames. If a hole twists, use a cut or another transition. |

No library for text by letters or words, a line that draws itself, staggers and grids, bursts and confetti. Use GSAP (in HyperFrames) or a few lines of your own code from `t`.

## Get a library
- Licences: matter-js and roughjs are MIT. GSAP is under its "Standard 'No Charge' GSAP License" (https://gsap.com/standard-license, read 2026-12-17): "Yes, really! Commercial usage is covered under the standard license." It is not for a no-code animation builder that competes with Webflow. Show the licence line and wait for the user's yes.
- Install, in the project: `npm install --save-exact --ignore-scripts matter-js@0.20.0` (or `roughjs@4.6.6`, or `gsap@3.15.0`).
- Copy `node_modules/matter-js/build/matter.min.js` (or `node_modules/roughjs/bundled/rough.js`, or `node_modules/gsap/dist/gsap.min.js` and `node_modules/gsap/dist/MorphSVGPlugin.min.js`; call `gsap.registerPlugin(MorphSVGPlugin)` once) in both routes, its licence file (GSAP: keep the header comment) and `assets/film-drivers.js` of this Skill next to the composition's other local files: `assets/lib/` in HyperFrames, `media/assets/` in the native route. Never a CDN link.

## One example
```js
// Use an <svg> with width and height. Load matter, rough, film-drivers, then this block. In native, run after window.motion.seek is set, or set it here. In HyperFrames, keep the paused timeline registered.
const stage = document.querySelector('svg'), rc = FilmDrivers.seededRough(rough.svg(stage));
const layer = stage.appendChild(document.createElementNS(stage.namespaceURI, 'g'));
const sim = FilmDrivers.bakeBodies({ Matter, seconds: 4,
  build: (M, engine) => { const b = M.Bodies.circle(200, 0, 30); M.Composite.add(engine.world, [b, M.Bodies.rectangle(200, 300, 400, 20, { isStatic: true })]); return [b]; } });
function renderAt(t) { const [{ x, y }] = sim.at(t);
  layer.replaceChildren(rc.circle(x, y, 60, { seed: FilmDrivers.wobbleSeed(t, { rate: 6, base: 1 }), fill: 'tomato' }));
}
renderAt(0); window.addEventListener('hf-seek', e => renderAt(e.detail.time)); // HyperFrames
const seek = window.motion?.seek?.bind(window.motion);
if (window.motion) window.motion.seek = async t => {
  await seek?.(t); renderAt(t); const display = stage.style.display;
  stage.style.display = 'none'; void stage.getBoundingClientRect(); stage.style.display = display;
};
```

## Checks
- In the native route, Chrome sometimes repaints only a part when many SVG parts move by transform. Edge pixels then depend on the order of the seeks. After drawing, hide the SVG, call `getBoundingClientRect()` to force layout, then restore its earlier `display`. Reading `offsetHeight` on an `<svg>` does nothing.
- The HyperFrames linter skips files named `*.min.js` and reports Math.random in others. `check` (run it with `CI=1`) reports rough.js under its own name and passes the identical file named `rough.min.js` (measured at 0.9.106). Name the copy `rough.min.js`: the driver guards the seed.
- Repeat test: the same second twice with another between must give the same picture: `node_modules/.bin/hyperframes snapshot --at 4,0,4 --no-end`.
- Proof: each helper, 24 frames, forward against shuffled order in fresh browsers: 0 different pixels in HyperFrames 0.9.106 and in the native route. In Remotion 4.0.550, 120 frames each with 1 and 4 browser tabs: also 0. Unseeded rough.js and the seeded `dots` fill differed between two page loads.
