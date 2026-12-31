# Film libraries for coded films, inspected on 2026-12-17

Why the Skill `external-skill-catalog` now names two animation libraries and one GSAP recipe for coded films, and why the others were left out. The current rules for agents are on the Skill page, `registry/skills/external-skill-catalog/references/film-libraries.md`. This note is the record behind it.

Labels used below: **Measured** means a run in the proof folder. **Source reading** means we read code or a page and did not run it. **Opinion** means a judgement.

## Result

- Added: matter-js 0.20.0 (falling and colliding things), roughjs 4.6.6 (hand-drawn shapes), and GSAP 3.15.0 MorphSVG as a recipe (one shape becomes another).
- flubber 0.4.2 lost the morph comparison. GSAP does the job; HyperFrames compositions are normally written with GSAP, though the project loads its own copy.
- The other libraries looked at are not needed.

## The libraries looked at

Ten libraries named in the public video. Versions, licences and dates were read from npm and GitHub on 2026-12-17; osv.dev returned no known advisory for any of the ten. The "how it is driven" column and the three first verdicts come from source reading. The seven "not added" driving notes are source readings and nothing of them was run.

| Library and version | Licence | Last release | How it is driven by time | Verdict and reason |
| --- | --- | --- | --- | --- |
| matter-js 0.20.0 | MIT | 2024-06-23 (repository active in 2026) | No seek: bake at setup, look up | Added: HyperFrames has no collisions or stacking. |
| roughjs 4.6.6 | MIT | 2023-11-20 | Redraw per frame with a fixed nonzero seed | Added: no hand-drawn charts or general shapes in HyperFrames. |
| flubber 0.4.2 | MIT | 2018-03-01 (last commit 2019-10-16) | Pure function of progress | Not added: lost to GSAP MorphSVG, not developed any more. |
| Splitting 1.1.0 | MIT | 2024-05-31 | Nothing to drive, splits text | Not added: about 15 lines of own code; HyperFrames has letter and word reveals. |
| anime.js 5.1.0 | MIT | 2026-12-16 | `seek(ms)`; HyperFrames has a driver written for version 4 | Not added: GSAP does the same jobs. |
| vivus 0.4.6 | MIT | 2021-04-17 | `setFrameProgress(0..1)` | Not added: a few lines of SVG. |
| zdog 1.1.3 | MIT in README and package, no licence file | 2022-01-22 | Set the angles, redraw | Not added: overlapping shapes can be drawn in the wrong order; we have Three.js. |
| mojs 1.7.1 (@mojs/core) | MIT | 2023-10-06 | `setProgress`, but it skips the first call and depends on earlier frames | Not added: worst fit for frames in any order. |
| pts 1.0.3 | Apache-2.0 | 2026-10-16 | No seek, only its geometry functions are usable | Not added: a toolbox for rare needs. |
| css-doodle 0.75.0 | MIT | 2026-12-16 | An undocumented `currentTime`; without a seed it uses the clock | Not added: young and changing; HyperFrames probably cannot reach its animations. |

GSAP 3.15.0 is not one of the ten. HyperFrames compositions are normally written with GSAP, though the project loads its own copy. Only its MorphSVG plugin is used, as a recipe for one shape becoming another (see the licence section).

## The proof

Question: does the same time `t` give the same pixels, whatever order the frames are asked for? Asked in two renderers: HyperFrames 0.9.106 (through the `hf-seek` event) and the native route (through `window.motion.seek`).

Setup (measured by the proof worker, not recorded in the result files): Windows 11, Node 24.19.0, chrome-headless-shell 158.0.8127.88, FFmpeg 9.0.2, software rendering only. Package pins are in the proof folder's `package.json`.

**Measured: 24 frames asked forward and then shuffled, each in a new browser.**

| Scene | Native route | HyperFrames 0.9.106 |
| --- | --- | --- |
| fall (matter-js) | 0 different pixels | 0 different pixels |
| sketch (roughjs) | 0 different pixels | 0 different pixels |
| morph-gsap | 0 different pixels | 0 different pixels |
| morph-flubber | 0 different pixels | 0 different pixels |
| film (all together) | 0 different pixels | 0 different pixels |

The example on the Skill page was run word for word in both routes: 12 of 12 frames equal forward against shuffled, `check` 0 errors, and the ball lands at about 1 s and stays (`results/page-example.json`). This scene has one moving shape and could not show the repaint fault. After the review fixes the new example ran again, 24 frames: 24 of 24 equal in both routes, `check` 0 errors. With the fixed driver, `fall`, `sketch` and `film` also ran again: 24 of 24 equal in both renderers.

HyperFrames gave the same frames when it was asked in one run and when it was asked one snapshot per time (fall, 24 of 24 equal).

**Measured: full renders of `film`, 300 frames.**
- Native route, two renders: 0 of 300 frames differ, by pixels and by decoded video frames.
- HyperFrames, 1 worker against 2 workers: 0 of 300 decoded video frames differ, and 0 of 300 PNG frames.
- A native render matched the shuffled native capture on all 24 frames compared.

**Measured: counter-proof, rough.js used the wrong way.** Two page loads, 5 frames each, 0 of 5 frames equal in every case.

| Case | Native route, pixels different | HyperFrames, pixels different |
| --- | --- | --- |
| no seed | 427,305 | 407,945 |
| `dots` fill with a seed | 230,080 | 232,170 |

So the rule "a seed in every call, never `dots`" is needed, and the test can see a breach.

## What went wrong at first, and the fix

**(a) Native route, many SVG parts moving by `transform`. Measured.**

Chrome repaints only the changed part of the SVG, so edge pixels can depend on the order of the seeks. The first measurement toggled `display` on the wrapping HTML `<div>` and read its `offsetHeight`. The first version of the Skill page showed the same line on the `<svg>` itself. A pull request review found the error. That form was unmeasured at first and does nothing because `typeof svg.offsetHeight` is `undefined`.

On 2026-12-17, `svg-repaint.mjs` measured `fall` in the native route on the same machine with software rendering. It compared 24 frames forward against shuffled, with a new browser for each run. The probe compared the first and last pictures from `seek(0)`, `seek(2.4)`, `seek(0)` (seconds). See `results/svg-repaint.json` in the proof folder.

| Display toggle and layout read | Frames different (of 24) | Pixels different | Probe pixels different |
| --- | ---: | ---: | ---: |
| None | 24 | 11,278 | 645 |
| Wrapping `<div>`, read `div.offsetHeight` | 0 | 0 | 0 |
| `<svg>`, read `svg.offsetHeight` | 24 | 11,278 | 645 |
| `<svg>`, call `svg.getBoundingClientRect()` | 0 | 0 | 0 |
| `<svg>`, no read | 24 | 11,278 | 645 |

With no toggle, the largest channel difference was 45. Forward against forward gave 0 different pixels in all five cases. The Skill page now calls `getBoundingClientRect()` while the SVG is hidden.

- The same test on `film` without the fix showed 21 of 24 frames different (4,060 pixels in all). That scene also moves many parts.
- Not seen in `sketch`, `morph-gsap` or the plain starter page (120 frames), so this is not a general limit.
- HyperFrames showed none of it (0 of 24 on `fall` without the fix in the native page).

**(b) MorphSVG rewrites the path when the playhead first reaches the tween.** Measured on the A-to-ring pair, 24 frames, forward against shuffled, new browsers, in the native route and in HyperFrames (scenes `morph-noprime`, `morph-prime`, `morph-imm`; result files exist):
- With neither fix: 3 of 24 frames differ, 2,619 pixels (the first find, before the fix, gave the same 3 of 24).
- With a priming seek in setup: 0 different pixels.
- With `immediateRender: true`: 0 different pixels.
The Skill page uses `immediateRender: true`. It was tested with one morph tween per target only.

## The morph comparison

- Three shape pairs: star to leaf, crate to check mark, letter A to a ring with a hole.
- Variants: four GSAP MorphSVG variants (one tween on the whole path, one tween per contour, the same with rotational type, one with a searched shape index) and flubber. Same easing and same times.
- Shown with letters in place of names. The key is in `results/morph-blind-key.json`.
- Judged by the team lead, which is a model and not the maker of the scenes, before the key was opened. It saw no human opinion.
- Result: star to leaf and crate to check mark, plain GSAP as good or better. Letter A to a ring with a hole, flubber clearly better.
- Ring search, measured by the proof worker and looked at by the team lead with names visible: every whole-number `shapeIndex` from -7 to 7 was rendered for the outer contour of the A-to-ring pair (`results/morph-ring-index.png`, `morph-ring-best.png`). None beats GSAP's default, which picks [-7, 1] itself. So the search variant in the blind round was no fair best case, but the default was. On a shape with a hole flubber stays clearly better; the Skill page warns about that case and promises no cure.
- Decision (opinion): GSAP. It stands on the other two pairs, on upkeep, and on one dependency less for HyperFrames projects that already load GSAP.
- flubber: last release 2018-03-01, last commit 2019-10-16.
- No human judged the shapes.

## GSAP licence

Source reading: the page https://gsap.com/standard-license, read on 2026-12-17. Effective 30 April 2025, last modified 30 May 2025.
- GSAP, with its plugins, is free for commercial use.
- It is not allowed in no-code animation tools that compete with Webflow.
- The page's FAQ says code that an AI writes with GSAP is not a prohibited use.
- Opinion: a film made from a prompt by an agent is not such a tool. A maintainer who ships a visual builder on GSAP should read the page again.

## HyperFrames side facts

- Source reading: `check` skips files named `*.min.js`.
- Measured: `check` reports rough.js under its own name (error `non_deterministic_code`, Math.random). The same bytes named `rough.min.js` pass with 0 findings. So the driver must guard the seed itself.
- Measured by the proof worker: `check` leaves a hidden browser and a node server behind unless `CI=1` is set.
- Measured by the proof worker: with its folders redirected, `check` still writes two small things in the user's home area: a token file in the local app data folder under `hyperframes/warm`, and an empty `.hyperframes/running` folder.
- Measured: stills from `snapshot` can differ slightly from rendered frames: 6 of 24, 584 pixels in all, at most 162 pixels in one frame.
- Measured: the two renderers do not match each other pixel for pixel. Native render against HyperFrames render on `film`: 83 of 300 PNG frames equal, 0 of 300 decoded video frames equal. Do not mix them inside one film.

## Driver facts

- `arc` needs all seven values before the options. Review found that the first driver accepted calls without `closed` and lost the seed. The driver now refuses those calls.
- `bakeBodies` now restores Matter's shared seed and ID counter.

## The live job

- 2026-12-17: one headless run of the native Claude role `agency-motion-designer` (Sonnet, medium effort) from this branch, in a scratch project, native route, no downloads. Task: 5 seconds, 1280x720, 30 fps, 15 oranges and lemons drop into a crate, then a hand-drawn sign. The brief named the page ("for a shot where things fall or collide, where the picture looks drawn by hand, or where one shape becomes another ...") but none of the seed rules. An earlier start the same day did nothing: the command line sign-in had expired.
- Seen by the team lead in the records and in the source: the role loaded the Skill and read the page and the driver before its first scene file; used `bakeBodies`, `seededRough` and `wobbleSeed`; a seed in all three rough.js calls; no `dots`; driver file unchanged; both licence files copied. At the end of each seek, the role hid the `<svg>` and read `document.body.offsetHeight`. The body is an HTML element, so the read forces layout. The role did not copy the faulty line on the page.
- The role's own proof: 150 frames in order, reversed and shuffled, fresh browser each: 0 frames differ (122 distinct pictures). The team lead read the proof file and did not run it again.
- Measured by the team lead with ffprobe: H.264, 1280x720, yuv420p, 30 fps, 150 frames, 5.0 s.
- Look (opinion of the team lead, from the still at 4.5 s and the contact sheet): clean crate, believable pile, readable sign. Neither the lead nor the role watched playback.
- Limits: one run, one role, native route only. HyperFrames was not used by a live role. No shape morph in it. Some shell commands were refused by the narrow permission list and the role worked within it.

## Not verified

- Linux and macOS.
- A graphics card (all runs used software rendering).
- Another Chrome.
- Other processor types.
- Other HyperFrames versions.
- A live job in HyperFrames.
- A live job with a shape morph.
- Judgement by a person.

## Where the evidence is

- Proof folder (the scratch folder, `frames-proof`): `README.md` has every command; `results/` has the comparisons, contact sheets, `repaint-facts.json`, `morph-blind-key.json`, `checks/` and `render/`.
- Stage 1 note: `hyperframes-libraries-stage-1.md` in the team lead's side-session notes.
- Skill page: `registry/skills/external-skill-catalog/references/film-libraries.md`.
