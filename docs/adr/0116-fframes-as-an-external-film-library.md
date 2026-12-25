# ADR 0116: fframes for many versions of one film

- **Status**: Accepted, 2026-12-25. Proposed 2026-12-23. Work package 2 of [Plan 059](../../plans/059-creative-follow-ups.md).
- **Asked for by**: the maintainer, 2026-12-23.
- **Builds on**: [ADR 0098](0098-the-job-chooses-the-film-renderer.md) (the job chooses the renderer; HyperFrames is recommended first), [ADR 0099](0099-hyperframes-follows-latest-after-a-security-check.md) (what a security check covers) and [ADR 0122](0122-minimum-age-lifted-for-named-versions.md) (the maintainer can lift the minimum age).

## Context

[fframes](https://github.com/dmtrKovalenko/fframes) renders video from Rust code. Each frame is an SVG picture. The proposal of 2026-12-23 named four cases where it might beat HyperFrames: many versions of one film, long pieces built from data or sound, shaders and vector drawing, and projects that are already in Rust. It asked for a security check, a build on Windows and a measured comparison before any entry.

## Decision

1. **fframes is offered for one case only: many versions of one film**, about ten or more, drawn in shapes and words. HyperFrames stays first for everything else.
2. **The other three cases are not measured, so no role proposes them.** If the user asks for fframes by name, it is their choice, and the role says what is untested.
3. **It has its own question**, in `film-series.md` of `creative-tech-triage`. It is not on the A to D card, because that card appears for every film. The question names what is installed, about 300 MB to download, 3 GB on disk, a few minutes, and the reason. The No is HyperFrames.
4. **We use our own steps**, not the maker's. `scripts/fframes.mjs` of `external-skill-catalog` sets everything up in one folder of the project. It changes neither PATH nor the registry. The maker's Skill is fetched at the pinned commit for how to write a film. Its two install sections are not followed: they run a script from a moving branch and install for the whole computer.
5. **Everything is pinned.** v1.5.0 at commit `7182563714adf1390bb7a23a34c714c3c6509b94`, seven files with their SHA-256, and our own lock file.
6. **The colour setting is BT.709**, for the conversion and the tag together.

## The minimum age

v1.5.0 came out on 2026-12-16 and would have passed 14 days on 2026-12-30. The maintainer lifted the wait on 2026-12-24: "Bypass minimum age for these libraries waits on your list." fframes was on that list. The lift is for v1.5.0 only; the next version waits 14 days again. It is recorded here and not as `policy.ageLifted`, because that field is for npm and PyPI rows (ADR 0122) and this row is a Git commit.

## Security check, 2026-12-24

- The 270 Rust packages of a Windows project were downloaded and matched the maker's lock file. Their build scripts and macros run code during a build, so they were read or searched: nothing hidden, no network but the downloads of Skia and FFmpeg.
- The maker's build does not check the Skia file it downloads. Our steps fetch that file first, compare its SHA-256 and point the build at it. FFmpeg comes as a checked file too.
- Four packages in the maker's lock file have advisories with a fix: `serde_json`, `anyhow`, `crossbeam-epoch` and `memmap2`. Our lock file holds the fixed versions. Our starter leaves out the maker's preview window, so it builds 239 packages. All of them stand in the lock file that the pilot was built with. Four more packages are no longer maintained and have no fix.
- Media is decoded by FFmpeg while the film is built, so only media the user trusts goes in.
- Not checked: the inside of the ready-made files, and the 270 packages line by line.

## Measured, 2026-12-25

One Windows PC with an RTX card. The film: silent, 15 seconds, 1920x1080, 30 fps, drawn shapes and words. Middle of three runs, in seconds.

| | HyperFrames 0.10.46 | fframes 1.5.0 |
| --- | --- | --- |
| One film, first time | 16.9 | 5.9 |
| One film again | 16.8 | 1.2 |
| Ten versions, first time | 149.2 | 16.4 |
| Ten versions again | 148.6 | 11.8 |

"First time" includes compiling the changed film, not the set-up. With four renders at once HyperFrames needed 102.4 seconds for the ten.

- **Faults:** no failed render, no black frame and no wrong word, letter or font in either tool, checked in stills.
- **Look:** the maintainer saw both films without their names: "Visually there is NO difference between video A and B."
- **Set-up:** the first build took 44.5 seconds and worked at once. LLVM was not needed: the small `libclang` package is enough. The proposal had expected LLVM and a first build of about 20 minutes. That long build happens only when the ready-made Skia file is not used.
- **Leftovers:** each render leaves a folder with the film's parts in the temporary folder. Our helper gives each render its own temporary folder inside the project and removes only that one.

### Colour

fframes converts to BT.601 and marks the film so, also in HD. Changing only the mark would make the colours wrong in good players. Its encoder has a setting that changes the conversion and the mark together, and our starter uses it: `color_matrix: YuvMatrix::Bt709`. Eight flat colours were rendered both ways and read back. The raw values matched the theory of BT.601 and BT.709 within 1 step.

| Largest error of a colour channel, of 255 | Player reads the mark | Player ignores the mark and assumes BT.709 |
| --- | --- | --- |
| Default (BT.601) | 2 | 18 |
| Our setting (BT.709) | 1 | 1 |

## Limits of the test

The rule for the comparison was written before the first render. One of its conditions was the time to write the film. There were two writers for each tool. The first pair misses the condition when it is read strictly: 1,361 seconds for fframes against 205 for HyperFrames, about 1,200 of them spent on a shell command that the writer had got wrong. The second pair meets it: 116 seconds against 235. Two writers are a small sample, and their brief left no design decision open.

Not tested in the comparison: sound, captions, footage, 3D, films longer than 15 seconds, work in an existing Rust project, a computer without a Vulkan graphics card, macOS and Linux. Sound under a finished film, three picture formats and one 60-second clip were tried later, see "Which bundles use it".

## Proof from the written steps, 2026-12-25

A Sonnet worker in an empty folder on the same PC had only the two Skills, a font and the job: an 8-second film in German and Turkish. It set fframes up, wrote the film and rendered both versions in about three minutes. Size, frame count, colour marks and all letters were right, no temporary folder was left, and nothing was left in the user's Temp folder. The team lead looked at stills of both films.

- Six of the eight files were copied from the earlier download, after the same check. Two were downloaded by the helper. So the time does not include most of the download.
- It found a false warning in the helper, a starter that kept a placeholder when a key was missing, and unclear sentences. All are fixed, and the fixed starter was built and rendered again. The whole proof was not repeated.

Three Sonnet workers also read the lead's text for one job each. For a silent film in fourteen languages the lead asked the fframes question. For one 10-second film it chose Native, and for a 25-minute podcast video it asked about HyperFrames, Remotion and Native, both without naming fframes. That is one run each, outside a full team session.

## Shaders, tested 2026-12-25

The maintainer asked whether fframes can use the two shader libraries that the catalogue already has, GLSL Studies and Shader Skills. The rule was written before the first run. Fifteen pinned files were tried, one from each of ten collections and five examples that come with Shader Skills.

- **As shaders inside fframes:** none ran unchanged. After mechanical changes 2 of 10 studies ran (`metals/01`, `vfx_animated/04`) and 0 of 5 bundled examples. Skia accepts only an older GLSL: no whole-number (`uint`) operations, no `dFdx` or `fwidth`, no loops with a changing step. The two that ran look the same as in our WebGL2 renderer, with an average brightness difference below 0.1 of 255. One frame took 0.9 and 1.6 ms, against 1.4 and 1.6 ms in WebGL2.
- **Our WebGL2 renderer** (`shader-host.js` of `coded-art-production`, run by a small script and not by the Skill's own command) draws all fifteen, fourteen of them in under 10 ms for each frame and the terrain study in 120 ms.
- **As a loop or a picture** in the fframes film: worked for the one study that was tried (`fluids`), with the right frame at each moment and average colours within 3 of 255. By the rule this is the normal way, because two or fewer studies ran.
- **A silent failure:** a shader that does not compile gives a black background, and the render still ends without an error. The written steps ask for a check before the render.

Ten versions of a 15-second film with a shader background, 1920x1080 at 30 frames a second, in seconds, average of two runs on the same PC:

| Background | HyperFrames 0.10.46, drawn live | fframes 1.5.0 |
| --- | --- | --- |
| Nebula sphere, as a shader in both | 181.2 | 22.8 |
| Fluids, as a 3-second loop in fframes | 178.2 | 68.5 |
| Fluids, as a still picture in fframes | (178.2, moving) | 17.2 |

The times are for finished films and do not include the build of a few seconds or drawing the loop once (about 17 seconds). A smaller loop file did not make it faster.

So the rule does not change: many versions of one film stay the only reason to offer fframes. A shader alone is no reason, because HyperFrames draws a study live with no rewriting. That was tried with two studies.

## Which bundles use it, 2026-12-25

The maintainer asked that the leads can use fframes where a real job needs it. The jobs were looked at bundle by bundle.

| Bundle | Real job | What a lead does |
| --- | --- | --- |
| `digital-agency` | One campaign film per language, shop, product or event | Counts the films, then asks the question |
| `marketing-media-production` | Silent ads: message x language x format | The same. The marketing lead now has the rule in its own text, also for a film that is the only piece |
| `performance-paid-acquisition`, `growth-marketing` | The same ads and campaign clips | The same lead. `ad-creative-design` reports the number of films, and the lead names `marketing-media-production` |
| `lifecycle-email-marketing` | One clip per customer group | The same lead. A list with real names stays on the computer |
| `seo-content-marketing`, `product-led-growth` | One drawn clip per category, feature or language | The same lead. Screen recordings are footage and not tested |
| `business-strategy`, `deep-research` | One report clip per region or quarter | They make no film: one rule names `marketing-media-production` and the commands that start its lead |
| `product-design`, `software-engineering` | Seldom: a launch or release clip | The same rule |
| `full` | Any of these | It starts with the engineering lead. The motion designer is installed, but the team guard stops that lead from starting it. The same rule leads to the marketing lead |
| `universal-orchestration` | Hand-over only | Its table has a row of its own for films. It names `marketing-media-production`, because `growth-marketing` holds no motion designer |

No real job was found for security, system architecture, system operations, the agent factory and the 3D production bundle, so nothing changed there. `creative-tech-triage` and the catalogue belong to both bundles that have the motion designer.

**A series is reached by multiplying**, so a lead can miss it: three messages in four languages and two formats are 24 films. Every lead that owns films now counts first, in the same words.

Tried with the installed tools on the same PC. The rule was written before the first run.

- **Three formats:** the starter makes 16:9, 9:16 and 1:1 from one build, chosen in the version file. Stills with long German words were right in all three. The starter breaks no line, so a whole sentence can leave a 9:16 picture.
- **A list:** the new command `rows` makes one version file for each row of a CSV table and refuses a faulty table before it writes anything. 24 rows, eight languages in three formats, gave 24 right films of 6 seconds in 20 seconds. One still of each was looked at.
- **Sound afterwards:** put under the 24 films without a new encode. The picture data stayed the same, and a click at 2 seconds stayed at 2 seconds in all of them. Measured only, nobody listened. Films cut to sound are still not tested.
- **A report clip of 60 seconds** with counting numbers, six bars and a line, four regions: all numbers at rest were right, and three renders of one version were the same. About 3 seconds for each version. It took 5 to 6 GB of memory, against about 1.3 GB for 6 seconds. Longer films stay not tested.
- **The same report clip in HyperFrames 0.10.46**, two runs each: one version 29.6 seconds against 2.9, all four versions 112.0 against 11.4. The fframes build of about 5 seconds is not included. The stills look the same. One writer for each tool; the HyperFrames page has 170 lines, the Rust film 558 with its checks of the data file. HyperFrames took less memory, about 2.7 GB.

**What that changes:** a series of report clips up to 60 seconds now belongs to the one case, because the gain is as clear as for the 15-second film. "About ten or more" stays: with four versions the gain is under two minutes, less than the set-up takes.

**Live check**, one headless Claude session each with the installed lead, in throwaway projects, with prompts that do not name fframes:

- **Marketing lead, ads:** three messages, four languages, two formats, no total named. It counted 24 films, read `film-series.md`, and asked the question word for word before any order or install.
- **Agency lead, greeting film for 14 shops:** the same, with 14.
- **Marketing lead, one 6-second clip:** no word about fframes to the user. The motion designer made the clip with Chrome and FFmpeg, and nothing was installed.
- **Engineering lead in `full`, one 6-second clip, two runs.** In the first run the pointer was a row in the table of missing bundles. The lead did not use it and gave the job to the motion designer, because that role is installed and a headless run has no team limit without the session guard. The row became a rule of its own that covers this case. In the second run, with the guard installed, the lead started nobody, named the two commands and gave a brief to paste. The commands were tried in `full`: they start `orchestrator-marketing`.

In the two series jobs both leads used only the helper's `plan`, which changes nothing. The agency lead then said that the computer has what fframes needs, although `plan` does not look at the graphics card. `plan` now says so itself; the run was not repeated after that. No run went on after a Yes.

## Consequences

- A series of versions renders in seconds, and so does each correction to it. For a few versions the set-up costs more time than it saves.
- A film written in Rust cannot use HyperFrames blocks, GSAP or our film drivers.
- The FFmpeg build is GPL. That does not affect a finished film. It matters to someone who passes the program on.
- The catalogue gets its first Rust source. A new version means a new check of the build scripts, the files, the lock file and a render.
