# Can outside libraries make the agency's creatives less generic?

Research note, 2026-12-15 (read between 15:20 and 15:35 UTC). Base: `origin/dev` `91fbd62d`. No Skill, agent, catalog entry or test was changed. No outside script was run, nothing was installed, and no model was downloaded.

## The answer

**Yes, but a library alone will not do it.** Our creatives are never asked to choose a look before they make something, and no check asks whether the result could belong to anyone. A library that nobody is told to open changes nothing.

Do these three things, in this order:

1. **Put a direction step in the lead's brief.** It is the one place our agents reliably read. Several different directions are written, one is picked partly by chance, and the pick is recorded before any making starts.
2. **Write our own short direction index**, with a small script that deals from it and remembers what was dealt. It covers all four creatives.
3. **Add three style sources to the catalog**, fetched only after a pick: `lemo-opuscar` at its last MIT commit, `graphic-base` without its hooks and pictures, and `huashu-design`, which we already pin but list only under video.

The strongest finding is a method, not a style pack. Five design Skills by different authors (`impeccable`, `taste-skill`, `hallmark`, `graphic-base`, `huashu-design`) all stop the model from choosing its look by taste alone: a script or a clock deals the options. Four of the five also keep a record of earlier looks. That agreement is a good sign. It is not proof, because such projects read each other.

## Verdicts

"Files" means tracked files at the commit read. Licences were read in the files, not taken from a badge.

### The maintainer's seven sources

| Source, commit read | What is there, counted | Licence | Verdict and reason |
| --- | --- | --- | --- |
| `lemomo-ai/lemo-opuscar` `439b98af` (2026-11-26, 151 commits since 2026-09-26) | 99 styles, not 66: the catalogue has grown. Each has a style text of about 2,000 words: essence, materials, colour, type, motion, camera, sound, pitfalls | **Changed on 2026-11-12.** Now: code MIT, **every Markdown file CC BY-NC 4.0**, films and stills CC BY 4.0, fonts OFL, some third-party data. An extra permission covers commercial *films*; it does not mention still work. At `8814b84c` (2026-11-12, the commit before the change) `LICENSE` is MIT and the README says "Code and docs: MIT", with 67 styles | **Adopt in part**, pinned to `8814b84c`. The best style texts found, and most work for stills as well as film. Never move the pin past the change |
| `JohnHeibel/ClaudeAnimationBase` `0ac8bf2b` (2026-09-24, 15 commits in two days) | 18 files. 31 emotions and 11 movements, as claimed; one 6,000-word guide | Code and guide MIT. The character is Anthropic's mascot, and no permission for it is given. No font licence | **Reference only.** Poses and faces are drawn for that one character. The timing advice is good, but our motion Skills cover most of it |
| `Vincentwei1021/mg-styles-15` `d3b1e16f` (2026-12-14, 41 commits) | 15 styles, each with prompt, source and soundtrack code; 102 instrument samples (the README says 103); a jury rubric | MIT for code, prompts and films. Samples CC0. Fonts not included, each with its own licence. Some prompts name studios as benchmarks | **Adopt in part.** Take the rubric's method: an independent reviewer who must flag anything that reads as a template. Several styles (synthwave, glass, HUD) are clichés themselves |
| `athemeroy/awesome-claude-5-5-videos` `cf970396` (2026-11-16, 19 commits) | An index of 597 posts with notes and tables, 168 of them reviewed in detail. No film source is included; about four cases link to matching source code | Its own text CC BY 4.0. Stills, films, prompts and linked code belong to their makers | **Reference only.** Useful for a person looking for ideas; nothing an agent may reuse |
| `sirioberati/ai-filmmaking-camera-control-seedance-2-5` `602aa234` (2026-11-07, 5 commits) | 137 small 3D templates for camera moves, angles and scenes, and 24 written light moods | MIT, with exclusions in `NOTICE.md`: the Remotion licence, faces and brands in the examples | **Already adopted, at this same commit**, as `seedance-camera-control/cinematic-previs`. The clips it renders could guide a local model only where the workflow takes a guide video beside the first picture. It exports no depth pass and no full camera pose, and our catalog says such a lane waits for a Wan VACE-Fun stack |
| `hyz317/HairDeck` `2f954d5c` (2026-11-13, 11 commits) | Hair cards and spring bones from one picture; 123 Python files, 5 own checkpoints | Code and own checkpoints Apache-2.0. It also needs SAM 3 and DINOv3, which are gated and have their own licences | **Reject for this goal.** It solves hair on a stylised character, not generic work. Reconsider it as a 3D helper if a character job asks for it |
| VGPU, `vercel-labs/vgpu` `3141def2` (2026-12-15) | A TypeScript library for WebGPU shaders, with an example gallery | MIT | **Reject for now.** It is a drawing engine, not a source of looks, and our shader host already runs two shader libraries. The maintainer's link could not be opened. `vgpu.sh` is this project's site, so the match is very likely but not confirmed |

### Other sources

None of these is in the catalog today, except `huashu-design`.

| Source, commit read | Helps | Licence | Verdict and reason |
| --- | --- | --- | --- |
| `omerkavuk/graphic-base` `6d8d01e1` (2026-11-17) | Still pictures | MIT. Ten of its 33 style recipes are adapted from `lemo-opuscar` under its earlier MIT licence, with the notice kept. Twelve of its 33 style pictures are other people's websites | **Adopt in part.** The only one made for posters and social posts. Take the style recipes, `ideas.md`, `craft.md` and `sources.md`. Leave out the pictures, the scripts and `SKILL.md`, which **declares hooks on every tool call**. One author, one star |
| `alchaincyf/huashu-design`, our pin `59065698` | Still pictures, decks | MIT. Pictures and sounds not included in our entry | **Adopt further.** We pin it under video only. Its direction method and style library (92 styles by its own headings, in Chinese) belong under image too |
| `Vincentwei1021/video-shotcraft` `16e66b02` (2026-12-14) | Motion | Apache-2.0. Needs Remotion, which large companies must pay for | **Adopt later.** 124 shot recipes (its number), with the rule that a device leads only once per film. It leans towards software launch films, so it may bring its own sameness |
| `dannyjpwilliams/ui-sound-design-skill` `6cb4be41` (2026-04-08) | Sound | MIT | **Reference only.** Its table from adjectives to sound settings is a good model for our own index. Its nine recipes are polite interface sounds |
| `pbakaus/impeccable` `a5e85183` and `Nutlope/hallmark` `04977e15` | Method | Apache-2.0; MIT | **Reference only.** Made for web pages. Take the ideas in our own words: name the expected design and its obvious opposite, rule out both, then deal |
| `mattdesl/dictionary-of-colour-combinations` `c142bd0b` (2024) | Still pictures, motion | MIT on the data file; the palettes come from a published book | **Reference only until the maintainer agrees.** 348 palettes by its README. The file's licence cannot settle the book's rights |
| Google Fonts tags, `google/fonts` `99c71a05` | Still pictures, motion | Fonts: mostly OFL, each in its own folder. No licence seen for the tag table | **Reference only.** It scores families for tones such as "Rugged" or "Awkward", a good way past the usual three typefaces |

Looked at and left out:

- `canvas-design` in `anthropics/skills` (Apache-2.0) writes one manifesto, so it commits to the first idea.
- `taste-skill` (MIT) is tied to company websites.
- The VCSL samples (CC0, 4,231 recordings, 6.1 GB) add little, because our pinned `music-production` Skill brings its own sound banks.

**Sound and 3D.** No outside library was found that is better than what we have. `music-production` already has guides for moods, film music, noise, jazz and baroque. For sound the gap is choosing, not material. The search for 3D was short, and the 3D styles in `lemo-opuscar` are the best lead.

## Why the output is generic

**Seen** means that it stands in our files. **Guess** means that we infer the effect.

| Cause | Status |
| --- | --- |
| The lead's brief template has fields for objective, scope, evidence, peers, assets, tools, specs and report. **It has no field for a look, a style or a reference** (`orchestrator-digital-agency.md:198-209`) | Seen |
| A still picture needs no named style and no reference. Only motion work does: reference frames and a checked specification come first (`agency-creative-designer.md:117`, `motion-design-direction/SKILL.md:24-26`) | Seen |
| The creative designer is told to design one master first, with a fixed order: hook, value, proof, call to action (`marketing-creative-design/SKILL.md:27`). The role file repeats the order (`:33`) | Seen |
| The three to five variations in that role file are formats for an ad test (type, screenshot, diagram, badge), not different looks (`:37`) | Seen |
| Motion picks one recipe and one technique card from eight. 3D direction is one line: object, camera, material, light. Sound compares two treatments, but its template makes the second one optional | Seen |
| The examples teach one calm taste: "soft window light from the left", "an even cream wall", "cream, warm sand and one muted terracotta cushion" (`image-creation/references/prompting.md:11-15`), "sparse soft plucked notes" (`sound-design-direction/references/direction.md`), a "calm panel" for copy (`coded-art-production/examples/worked-example.md:17`) | Seen |
| The checks cover contrast, size, rights, sync and blank frames. A search of the creative Skills and role files for "generic", "distinctive", "sameness" and "cliché" found no review question on the subject | Seen |
| The 14 illustration styles in the catalog are offered for spot illustrations, not for posters (`coded-art-production/references/routes.md:8`) | Seen |
| These gaps cause the centred, symmetrical posters | Guess. The evidence is one brief. The model's own habits and the low effort setting of those runs are other possible causes |
| The fixed depth layers and four polish passes make films look alike | Guess |

**What already works against it.** The motion role must look at real references. Its direction rejects "a colour plate with centered type". The sound direction rejects adjective lists and a whoosh on every transition. Peers supply real 3D or shaders instead of imitations.

**A warning from `huashu-design`.** Its notes say that banning familiar looks made the results more boring, and that its users preferred the version without the bans (`references/directions.md`). Add options and a memory; do not add a long list of forbidden styles.

## How to deliver it, in order of value

Our agents skip material that only a role file mentions. In live runs on 2026-12-15 they opened the must-read in 0 of 3 runs from the role file, and in 3 of 3 from the lead's brief. So every step below starts in the brief.

| Order | What | Form | Who reads it, and when |
| --- | --- | --- | --- |
| 1 | **A `Direction` line in the brief template**, copied word for word like `Peer assets`. First step: write the design anyone would expect and rule it out; deal three directions that differ in structure, not only in colour; choose one with a reason; record it. The lead may fill in a look that the user named | Our own words, one line in the lead's file | Every creative, before any making |
| 2 | **A direction index and dealer.** About 30 looks for pictures and film, 12 for sound and 12 for 3D, at 60 to 100 words each: essence, what it is not, composition, colour, type or timbre, route, catalog entry. A script deals three, skips looks used before in this project, and writes a small ledger. A client's brand rules always win | Our own new Skill, original text | The creative runs the dealer when the `Direction` line says so, and reads only the three dealt entries |
| 3 | **A distinctiveness check.** A fresh reader gets only the user's request and writes the five designs they would expect. The result is compared with that list. Then the swap test: would it still work with a competitor's name on it? | One row in the review record, one question in the lead's acceptance step | The lead, or a second agent, at the first proof and not at the end |
| 4 | **Fix our own examples.** Make the fixed ad order optional. Replace the cream-wall and soft-light examples with three that contrast | Small wording changes in four Skills | The creative, while working |
| 5 | **Three catalog entries**: `lemo-opuscar` at `8814b84c`, `graphic-base`, and `huashu-design` under image. The fetch list is one style text plus the licence, never the whole repository | Catalog, fetched on demand | After the pick, when the index entry names it. The user agrees to the fetch and sees the licence, as today |
| 6 | **Show the looks in option C and D** of the triage, so that the user picks a direction and not only a tool | Triage | The lead, when asking the user |
| 7 | Shot recipes for motion, and a guide-video lane for local video | Catalog; ComfyUI lane | Later, as work of their own |

Steps 1 and 2 belong together. Step 1 alone asks the model for variety from its own habits, which is what the five outside Skills avoid.

Limits for step 5:

- **`lemo-opuscar`:** leave out `memphis-diorama` and `crayon-world` (made by outside authors), `living-screencast` (Anthropic's mascot), all demos, and the setup script. The current setup script resets its own copy to the newest version, which would undo the pin.
- **`graphic-base`:** never install it as a Skill, because of its hooks. It also writes to a folder in the user's home.
- **All three:** an agent may use a style's rules. It must not copy the artists, films or studios that a text names.

## How to show that it works

Run this before building steps 5 to 7.

- **Briefs.** (1) The wooden button on knitted cloth, because we know its baseline. (2) A dull one: a poster for a company's data-backup service. (3) One with strict brand colours and fonts, to see that variety does not break a brand.
- **Arms.** A: `dev` as it is. B: the same, plus steps 1 and 2. Same model, effort, machine and code-only route.
- **Runs.** Three for each brief and arm: 3 × 2 × 3 = **18 posters**. Start with brief 1 only (6 runs), and stop if B does not open the index.
- **Later, if B wins.** One six-second sound logo and one 3D still, two runs per arm: 8 more.

| Question | How it is compared |
| --- | --- |
| Was the step used? | Transcript and ledger: the index was opened and a direction recorded **before** the first drawing. It must be 3 of 3 |
| Are the runs less alike? | The three pictures of one arm are shown together with the arm hidden: "how many different ideas do you see, 1 to 3?" Two judges, the maintainer and a model from another company |
| Is it better, not only different? | Blind pairs, A against B for the same brief: "which would you send to the client?" The maintainer decides |
| Does it still fit the brief? | The existing checks, plus the brand rules for brief 3 |
| Is the layout less centred? | A simple measure: how much the picture resembles its mirror image. Supporting evidence only |

**Suggested pass mark, fixed before the runs:** B shows at least two ideas in every set of three, wins at least 6 of the 9 pairs, and fails no more checks than A. Eighteen runs can show a large effect; they cannot prove a small one.

## Who checked what

| Work | By |
| --- | --- |
| `lemo-opuscar`, `mg-styles-15`, `ClaudeAnimationBase`, `HairDeck`, the camera repository and the video archive, read in depth | Codex (GPT-6.2 Sol) |
| Audit of our files; comparison of seven design, film and sound Skills | Antigravity (Gemini orchestrator) |
| Checked by the team lead: every commit in the tables; the style, sample, emotion, template and archive counts of the maintainer's sources; the licence files; the date of the `lemo-opuscar` change and the MIT text at `8814b84c`; the missing brief field and most quoted lines in our files; 23 sample pictures from `lemo-opuscar` and `graphic-base` | Claude (Opus 5.5) |

Cline was not used: its plan limit was reached, and its free model was refused by an account privacy setting, which was left alone. No Claude workers were started.

## Not checked

- No style was tried on one of our briefs. That the styles help **our** agents is an expectation until the test is run.
- No film was played and no sound was heard. Opinions on style come from still pictures and texts.
- No camera clip was rendered, and none was tried in a local video model. The "about four" source links of the archive are Codex's count.
- The style and shot numbers of `huashu-design` and `video-shotcraft` come from their own headings or README.
- The terms of SAM 3 and DINOv3, the rights in the colour book, and the licence of the Google Fonts tag table.
- The script files of `graphic-base` and of the other new sources. Only their texts were read.
- Whether using the older MIT version of `lemo-opuscar` is wise is the maintainer's decision. This note reads licences; it is not legal advice.
