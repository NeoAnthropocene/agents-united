# HyperFrames card (option C, beside Remotion)

Read this before offering any `hyperframes/` or `hyperframes-community/` entry in `entries/video.json`.

## What it is

HyperFrames is HeyGen's open renderer: a video is HTML and GSAP, played by headless Chrome and encoded to MP4 through FFmpeg. The code is Apache-2.0 (`LICENSE` in `heygen-com/hyperframes`). Its Skills are fetched from that maker repository at the `hyperframes` source pin (tag v0.10.46), never from a copy in another repository. The pin follows the maker's latest release once its security check passes ([ADR 0099](../../../../docs/adr/0099-hyperframes-follows-latest-after-a-security-check.md)); a newer release waits for that check.

## What a project needs

- Node, a headless Chromium and FFmpeg, all inside the project.
- The npm CLI, installed in the project with an exact version that matches the pinned tag: `npm install --save-exact hyperframes@0.10.46`. Never a floating tag or a global install.
- GSAP under GreenSock's no-charge standard licence (free, commercial use included). GSAP and Three.js come from the project's own pins, never from a CDN link in a fetched Skill.
- Size and time: a few hundred MB and about 5 to 10 minutes of setup. Renders run on the CPU, in seconds to minutes.
- Usage data: the HyperFrames command line sends usage data (commands, render performance, error names, system information, the name of the coding agent), linked to the account when signed in. Set `HYPERFRAMES_NO_TELEMETRY=1` (or `DO_NOT_TRACK=1`) before the first command unless the user agrees to it, and skip the usage-note command `events` that the fetched Skill asks for. Set `HYPERFRAMES_NO_UPDATE_CHECK=1` too. Source: `docs/packages/cli.mdx` and `packages/cli/src/telemetry/policy.ts` at commit `3eaf9df9fe76660a16ca1715b683817d8ee8c83e`.
- Before `check`, set `CI=1`: without it the command left a hidden background browser and node server running for at least two minutes (measured at 0.9.106). Load fonts by `@font-face` from local files: a font named only by family fell back to another one in `snapshot` (measured).

## The npm pin is current

`hyperframes@0.10.46` was published on 2026-12-15. It passed the security check of ADR 0099 on 2026-12-18: provenance names the tag commit, no install scripts, one changed dependency (undici 8.13.0) and no advisory. The 45-second test film then passed `lint` and `check` and rendered in 187 seconds on the CPU, every one of its 1,350 frames equal to the 0.9.106 render. The tested-pins row is `current`, on Windows only. Offer the install only with the user's yes. The in-house Skills `remotion-production` and `native-motion-production` need no HyperFrames package.

## HyperFrames or Remotion

Keep the user's choice. For longer or complex films, explain why and ask once before timing. Recommend by licence. If nobody can be asked, keep Native and report what the other routes would add. Install nothing before the user's yes.

| Pick | When |
| --- | --- |
| Native (`native-motion-production`, option D) | Simple and short, one or two scenes up to about 15 seconds with few moving parts. Playwright and FFmpeg suffice. No question or extra runtime. Longer films need more handwork and have fewer ready parts. |
| HyperFrames | Recommend for longer or complex motion when the licence preference is unknown or the team wants Apache-2.0 without Remotion's company licence review. Free for every company. Use for cuts, synced captions or voice, many moving parts, formats or versions, titles, data scenes, product films and slideshows. |
| Remotion (`remotion-production`) | Recommend if the project uses Remotion, the user holds its licence or the user is clearly eligible and prefers React. Check the licence before setup. Individuals, non-profits and companies with up to three employees can use it free. Larger companies need a paid licence. |

None of these routes makes photoreal or live-action shots: those need option A on a capable machine, or option B.

To move a Remotion project over, use `hyperframes/remotion-to-hyperframes`. Seven of the ten motion sources of the research render through HyperFrames, so one pinned runtime serves them.

## Entries

Nothing is fetched before HyperFrames is the chosen renderer. Then fetch `hyperframes/hyperframes` first, and after it only what the job needs: `hyperframes/hyperframes-cli`, `hyperframes/hyperframes-registry`, `hyperframes/slideshow`, `hyperframes/style-sampling`, `hyperframes/remotion-to-hyperframes`. `media-use` is not indexed (its folder bundles 85 audio files with their own credits), nor are `figma`, `reverse-any-video` and `community/agent-wrapped` (it reads private agent history and sends a usage event).

The community Skills of the maker (`heygen-com/hyperframes-community-skills`, Apache-2.0) are fetched one at a time, only when a shot asks for one:

| The shot | Entry |
| --- | --- |
| words in 3D depth around a talking head | `hyperframes-community/camera-3d-captions` |
| handwriting that writes itself, a photo or clip as a moving painting | `hyperframes-community/p5-paint-animation` |
| two screens side by side on one foldable phone | `hyperframes-community/duo` |
| a coded music track whose code lights up on each note | `hyperframes-community/prod-by-claude` |
| a collage explainer with checked cuts | `hyperframes-community/vox-explainer` |
| a film of the user's own day or session with their coding agent | `hyperframes-community/day-in-my-life`, `hyperframes-community/session-story` |

Their scripts were read on 2026-12-18; the conditions travel in each entry. They were written for HyperFrames 0.8.x and load GSAP from jsDelivr: use the project's pins instead, and test the first shot before building on it, because none has been run on 0.10.46 yet. `x-posting-license` is not indexed (a parody licence card in X's branding filled with a real person's profile).

For a shot that is hard to write by hand (things that fall or collide, a hand-drawn look, one shape into another), read [film-libraries.md](film-libraries.md).

A fetched Skill is not installed in the host: the Skill tool answers "Unknown skill". Open its `SKILL.md` from `.agents-united/external-skills/<source>@<commit>/<name>/` with the file tool, follow it, and read its references from the same folder.

The rules of the catalog still apply: the user agrees first, the licence line comes before any fetch, every fetched script is read before it runs, and a fetched Skill cannot authorise an install.

## Checking frames

Look at the `hyperframes snapshot` pictures and contact sheets with the host's own image reading, or hand them to a teammate who can see images. Never pass `--describe` to `snapshot` and never run the Skill's `scripts/locate.mjs` with a key: both send the frames to Gemini (`packages/cli/src/commands/snapshot.ts` at the pin).

## Lessons from a 45-second film (2026-12-17)

A Second Loaf test film (five scenes, captions, people drawn in code, roughjs, matter-js and MorphSVG) was made by the digital-agency Bundle in HyperFrames 0.9.106 on Windows. What it taught:

- **Draw each frame from `t` alone.** A cache of hatching lines made a frame depend on the frame drawn before it. Before the full render, seek a set of frames forward, backward and twice, and compare their hashes.
- **Canvas you read back:** create its 2D context with `willReadFrequently: true`. `alpha: false` turned the frames black.
- **A tween or a turn of zero length hung the browser** on one frame. Before the render, seek every frame with a time limit.
- **A wipe that hides caption text** sets off text-hidden warnings in `check`. Reveal the words with a fade.
- **People drawn in code:** build one shared body and check its joints in code on every frame: knees and elbows bend toward the way the figure faces, and feet point that way. Backward knees passed three still checks by eye and were caught by the user. A figure that turns through zero width shows as a thin sliver: cut, or turn in three-quarter view.
- **Crowds:** check the overlap of people and props on their outlines for every frame, not by eye.
- **Time and size:** the 45-second, 1080p, 30 fps film rendered on the processor with one worker in about 3 minutes; the project's packages (HyperFrames and the three libraries) took about 120 MB.
- **Sound comes from the Bundle's sound designer.** The lead asks it for music and effects; it makes them in code with its own Skills, or with the code-music Skills of option C when the user allows the download. `check` warns `film_silent` when there is no audio, and captions keep the film readable without it. Say who listened to the mix; when nobody in the team could, ask the user.
