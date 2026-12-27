# Plan 059: Five follow-ups for the creative roles

Status: planned on 2026-12-23. No work starts before the weekly limit resets on 2026-12-24 at 12:00 UTC.

## The packages

| # | Package | Decision record | Size | Starts |
|---|---|---|---|---|
| 1 | 3D Builds as a code route for the 3D designer | [ADR 0115](../docs/adr/0115-claude-3d-builds-as-a-code-route-for-the-3d-designer.md) | Medium | First, together with 3 |
| 2 | fframes as an external film library | [ADR 0116](../docs/adr/0116-fframes-as-an-external-film-library.md) | Medium | After 3, because both use the motion designer's test film |
| 3 | Opus for the coded creative step | [ADR 0117](../docs/adr/0117-opus-only-for-the-coded-creative-step.md) | Done: the poster drawn in code, yes; film, 3D and coded music, no | First, together with 1 |
| 4 | Why there is no `agency-creative-designer` base file | none needed | Closed, see below | Done |
| 5 | The film method of Mickmumpitz Studio in our ComfyUI route | [ADR 0118](../docs/adr/0118-film-method-from-mumpitz-studio.md) | Large | First, together with 1 and 3 |

Package 3 goes early because its result decides which model the later pilots use. Packages 1 and 3 need little of the graphics card, so package 5 can have it.

## How the teams work

- The maintainer, 2026-12-23: after the weekly reset, the packages may run in teams of their own, as many as make sense.
- One team lead per package, on Opus 5.6, with at most five Sonnet or Haiku workers.
- Codex, Antigravity and Cline may write code. All tests and live runs happen on Claude.
- One package uses the graphics card at a time.
- Each package ends as a draft pull request against `dev`. The maintainer merges.

## Package 1: 3D Builds

Status, 2026-12-24: built and checked live, waiting for the maintainer's merge. The findings are in ADR 0115. The maintainer also asked for a converter to GLB; it follows in a pull request of its own (decision 8).

Status, 2026-12-25: both are merged. Four further uses follow in one pull request (decision 9): the client's own file, laser and cardboard files, a GLB from the client's CAD file, and "will it hold?".

Status, 2026-12-27: the four uses are merged. The fifth, a print file from a local 3D model, is postponed and recorded in [ADR 0133](../docs/adr/0133-a-print-file-from-a-local-3d-model.md).

1. **Probe, before any code.** In a test project: can a subagent create a page of this type, fill it and update it? Does our guard let the build command run? One simple object, for example a phone stand. Record the usage before and after.
2. Export 3MF and STL, turn one into a GLB, and compare size and colours in our own viewer.
3. Then build: the need `3d-buildable` and the entry in the 3D stack, the tool for the role and its leads, the page type in the publishing Skill, the go-ahead text, tests.
4. Live check: one job where 3D Builds fits, and one (a product shot for a website) where the role must **not** offer it.

**Done when** both live jobs choose the right route, the page is private, and nothing was published without a yes.

## Package 2: fframes

1. Security check at a fixed commit, as listed in ADR 0116.
2. Build it on Windows with the maker's guide. Record the size, the time and each step a user would have to take. Installing Rust, LLVM or FFmpeg needs the maintainer's yes first.
3. The same 15-second film in HyperFrames and in fframes, then ten versions of it in both. Compare render time and faults. The maintainer compares the look.
4. Then build: catalog source, pinned row, entry in option C, the "when to use it" text for the motion designer, tests.
5. Live check: one job with many versions, and one short job where the role must stay with its present route.

**Done when** it is listed with measured figures, or recorded as looked at and not offered.

**Built, 2026-12-25.** Offered for one case, many versions of one film: ten versions took 16.4 seconds against 149.2 in HyperFrames, and the maintainer saw no difference in the picture. The other cases are not measured and not offered. The figures and the limits are in ADR 0116.

## Package 3: Opus for the coded step

1. Check that a lead's `effort` and `model` reach a normal subagent and a named teammate.
2. Write the four briefs, then make the twelve pieces. That uses a noticeable part of a week's limit, so run it in two parts and read the limit in between.
3. The maintainer judges blind.
4. Apply the rule of ADR 0117 to each craft. Only then change the leads' text.

**Done when** every craft has a yes or a no with its evidence.

**Done, 2026-12-24.** Poster drawn in code: yes, Opus at low effort. 3D scene, film and coded music: no, they stay on Sonnet. The order, the figures and the limits of the test are in ADR 0117.

## Package 4: the missing name, answered

It is on purpose, and nothing is lost.

- `registry/agents` holds one shared base file per role. The creative designer's is `subagent-marketing-creative-designer`, because the role was first made for the marketing Bundle.
- Several Bundles share that file. The digital agency installs it on Claude as `agency-creative-designer`, through the `nativeRoles` list in `registry/bundles.json`. The marketing Bundles install it as `marketing-creative-designer`.
- `registry/hosts/claude/agents` therefore holds both. The motion, sound and 3D designers look different only because their base names never had "marketing" in them.

A second base file would mean the same role kept in two places. Renaming it to `subagent-creative-designer` would be tidier, but it changes a name that installed projects already have, so it would need a migration. **Recommendation: leave it.**

## Package 5: the film method of Mickmumpitz Studio

**First, the rule for custom nodes** ([ADR 0119](../docs/adr/0119-custom-comfyui-nodes-are-checked-pinned-and-compared-with-upstream.md)), because the pilot needs it and every ComfyUI user gets it:

- Check the packs that the pilot needs, install each at one commit, and pin it in `registry/tested-pins.json`. The maintainer allowed this on 2026-12-23.
- Add rows for the two packs that our own workflows use already.
- Build the lookup that compares our commit with the newest one, tells the user, and offers both ways.
- Live check on Claude: one pack where our version is old, one that is not in our library.

This part is its own pull request (merged on 2026-12-24). Then the film method. **Result, 2026-12-24:** the pilot and a blind test did not support the workflows for a character sheet, so step 4 is built without them ([ADR 0118](../docs/adr/0118-film-method-from-mumpitz-studio.md)). The question about regions came in on the same day ([ADR 0120](../docs/adr/0120-ask-where-the-work-is-made-used-or-shown.md)). After the maintainer had watched the story film, places and things that return got a picture and a description of their own, and each person a glance ([ADR 0121](../docs/adr/0121-places-and-things-that-return-have-one-picture.md)). The plan was:

1. **Inspect** at a fixed commit: read the workflows, the agent's rules and its check scripts. For each part write down: take, rebuild or leave, with the reason. Read every script before any of it runs. Do not download the example cast.
2. **Compare with ours** what both have: enlarging a clip, a person with their own voice, a long take. Same input, same size, one run each.
3. **Pilot, with models that are already on the computer.** One invented person: portrait pair, character sheet, then three shots in different places. The same three shots with our present route. The maintainer compares the faces. A missing file is asked for first, with its size and licence.
4. **Then build:** the cast and staging fields of the crew sheet with their check, the first three workflows on our shelf, the writing rules, the clip checks, the notices, tests.
5. **Correct our own text:** the workflow index says that the H3 licence leaves out some countries. Read the licence and the page with the request form, and name the form. A request is not a granted licence, and the user fills it in.
6. **Live check:** a 30-second story with two people and one spoken line, from the user's request to the finished film, and a short product clip without people, where the cast step must **not** appear.

**Done when** the same person is recognised in every shot by the maintainer, the checks caught at least one planted broken take, and nothing of Hermes or the example cast is in our repository.
