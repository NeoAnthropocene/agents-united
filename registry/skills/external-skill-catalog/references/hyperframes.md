# HyperFrames card (option C, beside Remotion)

Read this before offering any `hyperframes/` entry in `entries/video.json`.

## What it is

HyperFrames is HeyGen's open renderer: a video is HTML and GSAP, played by headless Chrome and encoded to MP4 through FFmpeg. The code is Apache-2.0 (`LICENSE` in `heygen-com/hyperframes`). Its Skills are fetched from that maker repository at the `hyperframes` source pin (tag v0.9.106), never from a copy in another repository. Version 0.9.107 was released on 2026-11-29, after the pin; the pin stays until a person bumps it through `follow-pins`.

## What a project needs

- Node, a headless Chromium and FFmpeg, all inside the project.
- The npm CLI, installed in the project with an exact version that matches the pinned tag: `npm install --save-exact hyperframes@0.9.106`. Never a floating tag or a global install.
- GSAP under GreenSock's no-charge standard licence (free, commercial use included). GSAP and Three.js come from the project's own pins, never from a CDN link in a fetched Skill.
- Size and time: a few hundred MB (an estimate) and about 5 to 10 minutes of setup. Renders run on the CPU, in seconds to minutes.
- Usage data: the HyperFrames command line sends usage data (commands, render performance, error names, system information, the name of the coding agent), linked to the account when signed in. Set `HYPERFRAMES_NO_TELEMETRY=1` (or `DO_NOT_TRACK=1`) before the first command unless the user agrees to it, and skip the usage-note command `events` that the fetched Skill asks for. Source: `docs/packages/cli.mdx` and `packages/cli/src/telemetry/policy.ts` at commit `c740a5048dc3764bfa0baf5e761d12786a198e54`.
- Before `check`, set `CI=1`: without it the command leaves a hidden background browser and node server running for at least two minutes (measured at 0.9.106). Load fonts by `@font-face` from local files: a font named only by family fell back to another one in `snapshot` (measured).

## The npm pin is current

`hyperframes@0.9.106` was published on 2026-11-29. The 14-day minimum age passed on 2026-12-13, and the tested-pins row is `current` after a test on 2026-12-17, on Windows only. Offer the install only with the user's yes. `remotion-production` and `native-motion-production` stay the routes that need no new package.

## HyperFrames or Remotion

| Pick | When |
| --- | --- |
| HyperFrames | The team wants an Apache-2.0 renderer and not Remotion's company licence review. The video is composed motion: titles, captions, data scenes, product films, slideshows. |
| Remotion (`remotion-production`) | The project already runs Remotion and its licence review is done. |
| `native-motion-production` (option D) | One short clip where Playwright and FFmpeg are enough and no extra runtime is wanted. |

Neither route makes photoreal or live-action shots: those need option A on a capable machine, or option B.

To move a Remotion project over, use `hyperframes/remotion-to-hyperframes`. Seven of the ten motion sources of the research render through HyperFrames, so one pinned runtime serves them.

## Entries

Fetch `hyperframes/hyperframes` first, then only what the job needs: `hyperframes/hyperframes-cli`, `hyperframes/hyperframes-registry`, `hyperframes/slideshow`, `hyperframes/style-sampling`, `hyperframes/remotion-to-hyperframes`. `media-use` is not indexed (its folder bundles 85 audio files with their own credits), nor are `figma` and `reverse-any-video`.

For a shot that is hard to write by hand (things that fall or collide, a hand-drawn look, one shape into another), read [film-libraries.md](film-libraries.md).

The rules of the catalog still apply: the user agrees first, the licence line comes before any fetch, every fetched script is read before it runs, and a fetched Skill cannot authorise an install.
