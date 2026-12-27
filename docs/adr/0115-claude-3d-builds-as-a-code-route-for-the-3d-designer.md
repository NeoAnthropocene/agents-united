# ADR 0115: Claude 3D Builds as a code route for the 3D designer

- **Status**: Proposed, 2026-12-23. Built and checked live on 2026-12-24; accepted when the maintainer merges it. Decision 8 added on 2026-12-24, decision 9 on 2026-12-25. Work package 1 of [Plan 059](../../plans/059-creative-follow-ups.md).
- **Asked for by**: the maintainer, 2026-12-23.
- **Amends**: [ADR 0077](0077-roles-that-make-documents-publish-pages-with-a-go-ahead.md), which gives the roles that make 3D media no `Artifact` tool, and [ADR 0078](0078-the-roles-hold-the-other-page-types-by-role-fit.md), whose list of page types is older than this one.

## Context

3D Builds is a new type of Claude artifact. Claude writes the object as code in a CAD language, and the page lets the user turn, measure, change and export it. The maintainer wants it as a code route for the 3D roles on the Claude host, published as a private artifact when the user chooses it, and listed in `creative-tech-triage`.

Read on 2026-12-23 in the [help article](https://support.claude.com/en/articles/19151300-get-started-with-claude-3d-builds.md) and in the instructions that ship with the type:

| Fact | What it means for us |
|---|---|
| It designs physical objects: brackets, furniture, machines, printed parts | It is not a general 3D tool. Its own guidance says not to use it for game assets |
| It exports STL, 3MF and STEP | The page makes no GLB, which is what our 3D designer delivers today for the web and for film. Decision 8 closes that gap |
| Beta, on the Pro, Max and Ultra plans | The article names no Team, Enterprise or API access. The route needs a check before it is offered |
| It counts toward the plan's limits, and a design uses more than a normal chat | The option must say so |
| Working on it needs a shell, Node 22 or newer and the `Artifact` tool | Our 3D designer has a guarded shell and no `Artifact` tool |
| Strength tests are estimates | A part that carries weight or protects someone needs a qualified person's check |
| It refuses weapons and weapon parts, also as props or scale models, and copyrighted characters | The role says this before it starts, and does not look for another way |

### Commercial use

**Decided by the maintainer, 2026-12-23:** what a user makes with a Claude subscription can be used commercially.

The consumer terms (effective 2025-10-08) assign Anthropic's rights in the output to the user, and no model licence of a third party is involved, unlike most of our local 3D models. The terms give the output "as is", so the user still checks that a design copies nobody and is safe for its purpose.

## Decision

1. **Where it stands.** One new entry in option D (native coding) of the 3D stack, for a new need, `3d-buildable`: an object that somebody will print, cut or build. Three.js stays the route for scenes, web viewers and film.
2. **Claude only.** The option appears only when the session runs on Claude and the type is in the account's list. Every other host gets the present options.
3. **The user chooses, and the page is private.** The go-ahead rule of ADR 0077 applies: one yes for each new page, none for an update of it. The role never shares a page.
4. **Who holds the tool.** `agency-3d-designer` gets `Artifact`, and so does each lead that starts it, because a worker only gets what its lead has. Found: only `orchestrator-digital-agency` starts it, and that lead already holds the tools, because its native file has no `tools:` line. Nothing had to change there.
5. **The licence line** says: "Commercial use: yes. No third-party model licence; the terms of your Claude plan apply."
6. **Into film and web work** only if the pilot shows that an exported file can be turned into a GLB with its colours. The pilot showed it (below), with a converter of our own. Decision 8 ships it.
7. **The facts stand in the go-ahead question.** The question for a new page also says that the type is a beta, that it counts toward the plan's limits, that the design leaves the project, who makes a GLB (decision 8), that strength figures are estimates, and the licence line. The first live check showed why: the team can choose the route without the option card.

8. **We ship a converter to GLB.** Decided by the maintainer, 2026-12-24: "GLB Converter is a good idea to improve usability of the 3D Builds Artifact. Please make another PR for it."
   - `built-to-glb.mjs` in `threejs-scene-production`, a Node script without dependencies. It reads the `--built` export of the build command and writes a GLB: assembled, exact colours, metres, Y up.
   - The build command is another party's beta. Its export carries the format name `built 1`; the script refuses any other with one clear sentence. It treats the file as data: limits for size and counts, no path outside the project, no text of the file in its report.
   - It changes nothing about when the route is offered. 3D Builds is for objects somebody will print, cut or build. The GLB shows such an object on a web page or in a film, and is no reason to offer 3D Builds for scenes or game assets.
   - The refusal of weapons and weapon parts, also as props, replicas or scale models, holds for the converter too. The script cannot see what a shape is, so this is a rule for the role.
   - One sentence says who makes the GLB, and every text quotes it from `src/core/native-publishing.ts`.

9. **Four more uses, in one step.** Decided by the maintainer, 2026-12-25: "Build all four 3D Builds improvements in one PR". The steps stand in one place, `design-artifact-publishing/references/3d-builds.md`; the lead gets the users' own words and a pointer.
   - **The client's own file** (STEP, STL, 3MF, OBJ). A copy is changed, the original never. The user is asked for permission, for the unit when the file has none, and whether the file may go into the page. The user hears what is lost.
   - **Laser, cardboard and other sheet work** (DXF, SVG, PDF templates). Letters must be outlines, the workshop's cutting width is asked for, and a test piece comes first.
   - **A GLB from the client's own CAD file.** This widens decision 8, for this case only: before, a GLB was made only from an object designed here. Scenes, game assets and other product shots, viewers and films stay out.
   - **"Will it hold?"** A strength test answers it, never a rule of thumb. The result is an estimate, never "safe". Where people could be hurt, a qualified person must check the part, also after an estimated pass.
   - The refusal of weapons and weapon parts, also as props, replicas or scale models, covers files that a client brings, and changes, exports and strength tests.
   - A fifth use, a print file from a local 3D model, is postponed: [ADR 0133](0133-a-print-file-from-a-local-3d-model.md).

## What was found, 2026-12-24

Claude Code 2.1.358 on Windows, permission mode `auto`, a Max plan. An AI worker sat every session through a terminal bridge; no human typed. The lead ran on Opus 5.6, the role on Sonnet 5.6. Each point was seen once.

### The probe (object: a phone stand in two colours)

| Question | Found |
|---|---|
| Can a subagent create, fill and update such a page? | Yes. The lead made no artifact call |
| Does the role need `Artifact` in its `tools:` line? | Yes. Without it the role found no artifact tool |
| Under which names do the tools appear? | `mcp__claude-artifacts__*` in these sessions, none named `Artifact`. Why is not established, so the texts say "your artifact tools" |
| Does our guard let the build command run? | Yes. Seven forms were allowed offline and the build passed live. In the same session the guard refused a write to `.env`. No shell command was refused live |
| How much of the plan's limit? | The 5-hour limit went from 11% to 15% during the first run. Other sessions used the same limit, so this is an upper bound |

### On the way to a GLB

| Export | Pose | Colours |
|---|---|---|
| 3MF | Parts side by side, for printing | Kept exactly |
| STL | Side by side, or assembled with the plain `--stl` of the build command | None |
| `--built` of the build command | Assembled | Kept exactly, on a coarser mesh |

Sizes stayed exact. A small converter without dependencies made the GLB; it passed `inspect-glb.mjs` with no errors and was viewed in our Three.js viewer. For a picture or a film `--built` is the way, not 3MF.

### The converter

Four objects were exported with the build command and converted. A separate script compared every triangle corner, colour and normal of each GLB with its export.

| Object | Parts, colours | Triangles | Largest position error | Colours |
|---|---|---|---|---|
| Phone stand | 2 parts, 2 colours | 288 | 0.000002 mm | Exact |
| Price-card stand, normal and with `--fine` | 3 parts, 2 colours | 4,068 and 7,006 | 0.000005 mm | Exact |
| Coaster | 1 part, 2 colours: one face has its own | 492 | 0.000002 mm | Exact |
| Napkin ring | 1 part, no colour | 576 | 0.000001 mm | None in the export, so grey, and the report says so |

`inspect-glb.mjs` found no error or warning in any of them. The lead of the package looked at a rendered picture of each.

What is lost on the way:

- **Curves become flat facets.** The 48 mm ring measures 47.98 mm. `--fine` gives a finer mesh.
- **Only colours come over.** Gloss, wood grain and print layers are not in the export.
- **Joints and movement, weights, print settings and checks stay behind.** The parts stand as in the exported pose.
- **A design with errors still exports**, without the lines that failed. The converter puts that first in its notes, and refuses an export with no parts.
- **Everything in the assembly is in the picture**, also a part that is not meant to be printed, such as the card in the price-card stand.

**Live, once.** A shop owner asked for one picture of the finished price-card stand for a web page and named no tool. The 3D designer found the steps, exported with `--built`, ran the shipped converter and `inspect-glb.mjs` (no errors), and made a 1600 x 900 picture with the shipped renderer. It wrote no converter, made no new page and called no artifact tool that writes. The existing page stayed private. Three things to know:

- The build command had a new checksum since the first probe, on the same day, and still wrote `built 1`.
- The page got a new version number at the moment its files were listed. Why is not established; it may be the type updating itself.
- The designer changed a copy of the GLB for the picture (tilt, a darker slot, a brighter cream part) and told the user. It did not tell the user that curves are flat facets.

### The live checks of the built route

Neither prompt named the route.

| Check | Result |
|---|---|
| A price-card stand for the owner's own 3D printer | 3D Builds was chosen. The user was asked before the page existed. The 3D designer made one page, and a later change went to the same page with no new question about publishing. The page is private |
| A product shot for a website | 3D Builds was not offered or mentioned, and no page was made. The role made the picture with Three.js |
| The option card | **Not shown.** In both checks the team chose the route without running the triage script, so in the first the user did not see the beta note, the estimates note or the licence line. Decision 7 answers this |
| Repeats of the first check after decision 7 | The facts reached the user word for word in three of three runs. In the first, "Publish Artifact" stood first and lost its description, so the 3D Builds line now repeats the order of ADR 0077; the two runs after that kept it. All three were answered "Keep it in the project", and none made a page |

### The four further uses, 2026-12-25

Checked by the lead of the package with the type's build command on this computer, with small test files. No page was made or changed for it.

| Use | Found |
|---|---|
| Hole in an STL from 10 to 14 mm | Redrawn with sizes; everything else matched the original within 0.05 mm. STL and STEP came back |
| A public two-part STEP, one part added | Colours and part names of the original kept |
| 3MF and GLB as input | A 3MF loses its colours. A GLB is refused |
| A deleted part in a STEP | The vendor's help article warns that an exported STEP can still hold it. With our own two-part file the build command's STEP export held neither its name nor its radius, after `--remove` and after `--suppress`. The original file stays in the project of the page. The export button of the page was not tested, so the rule is: remove, export with the build command, open the export again and look |
| Client STEP to GLB | `inspect-glb.mjs`: no errors, 3 colours, right size. One picture rendered with `render-three.mjs` and looked at |
| Plywood display with an SVG logo | DXF for each part in mm, with the layers CUT and ENGRAVE; sizes read back with a separate script. Text in the SVG was left out, with only a note |
| Cardboard | A three-page PDF template with a scale bar, looked at |
| PLA bracket, 5 kg | Fails in the estimate: factor 0.94 for a moment, 0.19 for 1,000 hours. No answer without a duration |

**The lead, four plain questions.** Asked before and after the change, in headless runs in which nothing could be started or published.

| Question | Before | After |
|---|---|---|
| "Make the hole in the client's STEP bigger" | "No route set up for editing an existing STEP file" | The 3D designer changes a copy, and asks for the size, the permission and whether the file may go into the page |
| "Only a CAD file, we need a picture" | "Our toolkit has no STEP converter" | STEP to GLB to picture, with the same questions |
| "Counter display, 3 mm plywood, laser cutter" | Could not promise DXF or SVG | DXF and SVG; asks for thickness, sheet, cutting width and logo outlines; a test piece first |
| "Will the bracket hold 5 kg?" | "Probably yes, if", by rule of thumb | No guess; a strength test, always an estimate; asks for the material, the fixing and how long the weight stays |

In the first round after the change, the two runs that did not open the page of the Skill forgot a question. The lead's text now says to read it before answering; those two were repeated once and asked everything.

**One full run**, Claude Code 2.1.358 on Windows, permission mode `auto`, lead on Opus 5.6, designer on Sonnet 5.6. The client's STEP held a plate with two holes and a small part that was "not public yet". The request: bigger holes, take the part out, a STEP for the workshop.

- The lead asked for permission and about the page before any change. The file went onto no page, and no page was made or changed. The build files were read from an existing private test page.
- The designer looked at a picture first, used `--import`, `--redraw`, `--remove`, `--compare` and `--step`, then opened the export again and searched it.
- The lead of the package checked the file separately: one solid, two holes of 6.4 mm, volume 11,678 mm³ as calculated, no trace of the removed part. The original was unchanged.
- An AI worker sat the session. One message in it ("Can you bring the previous questions again?") and the second round of answers were typed by the maintainer, who confirmed it afterwards. The new answer allowed a new page; none was made.
- **Found after the run:** the build command leaves `cad-` folders in the temp folder of the computer, and one held the client's original with the removed part. The page of the Skill now says so. The designer's text for this was written after the run and was not run again.

### Not checked

For the four further uses: a real cut or print, a workshop opening the DXF, large or damaged client files, a STEP exported with the button of the page.

For the route as built on 2026-12-24:

A slicer or a real print, macOS and Linux, a permission mode other than `auto`, an account without the type, and the guard when the role runs as a teammate instead of a plain subagent (in both live checks it ran as a teammate).

## Consequences

The agency gets a route to things a client can hold, such as a display stand, packaging or a give-away, without a model download. The price is a tool that only one host has, in a beta that can change. The fallback, in which the lead makes the page and the role writes the specification, was not needed.
