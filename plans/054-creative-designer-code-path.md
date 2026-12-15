# Plan 054: The creative designer's code path

Status: **In progress.** Written 2026-12-15 at the maintainer's word: improve the creative designer's generation with code, check three named libraries and integrate them as outside libraries, and document the live run of the designer's shell in detail.

Decisions: [ADR 0094](../docs/adr/0094-the-creative-designer-renders-and-looks-at-coded-art.md).
Base: origin/dev `b442b05e` (#396).

## What existed

| Output | By code, before this plan | Gap |
| --- | --- | --- |
| Picture | 14 vector illustration styles (option C); "Art drawn in code" without a helper (option D) | No way to turn SVG or HTML into a PNG and look at it. No shaders anywhere |
| Film | `native-motion-production`, `remotion-production`, and HyperFrames with eight more catalog entries (option C) | No computed backgrounds |
| 3D | `threejs-scene-production`, `img2threejs` (option C) | The exporter that the img2threejs runbook calls is missing at our pin |
| Web code | The frontend role's own Skills | None for this plan |

So Remotion, HyperFrames and Three.js were connected already, to the motion and the 3D designer. The creative designer was the one without a working code route.

## Steps

| Step | What | Accepted when | State |
| --- | --- | --- | --- |
| CODE-1 | Vet `img2threejs`, `shader-skills` and `glsl-studies`: licence, notices, what runs, what changed upstream | Each has a written result with its commit | Done 2026-12-15 |
| CODE-2 | Catalog entries for the two shader libraries (image, video, 3D), a hold on the img2threejs pin, and its exporter as a companion entry | Catalog tests pass; the fetch lists resolve at the pins | Done 2026-12-15 |
| CODE-3 | `coded-art-production`: the routes, the renderer, the shader host, the film starter | Tests pass; piloted on real sources; every PNG looked at | Done 2026-12-15 |
| CODE-4 | Triage options, the designer's role, the peer map, the Bundles, the counts | Guard tests pass | Done 2026-12-15 |
| CODE-5 | The live run guide for the designer's shell, with a scenario for a coded picture | The guide names every prompt and the answer to give | Done 2026-12-15 |
| CODE-6 | The live run itself | The maintainer sits it and the results are recorded | Open: needs the maintainer |
| CODE-7 | Try the Remotion and HyperFrames hand-overs, and an MP4 with a shader background | A rendered film that was watched | Open. A film by the native renderer, with a coded cloth and 3D frames, was made on 2026-12-15 (CODE-8) |

| CODE-8 | The creatives know what their peers can make and ask for it ([ADR 0092](../docs/adr/0092-creative-peers-share-one-capability-map.md), amendment) | Guard tests pass; seen live in direct messages, in relay mode and in an Agent Team | Done 2026-12-15: direct messages, relay mode and an Agent Team seen live, on paper jobs; then with real files, the 3D designer included, in an Agent Team and in relay mode |
| CODE-9 | A direction before making: the `creative-direction` Skill with its dealer, a `Direction` line in the lead's brief, and a look at the first proof ([ADR 0095](../docs/adr/0095-a-piece-gets-a-direction-before-it-is-made.md); [research](../docs/research/2026-12-creative-libraries.md)) | Guard tests pass; then six posters of one brief, three from `dev` without it and three with it, compared with the condition hidden | Built 2026-12-15. **The comparison showed no gain: the set without the step was judged less generic.** A second comparison, with a style that the maintainer chose from pictures, was mixed. Not to be merged in this form |
| CODE-10 | Outside style libraries as catalog entries (`lemo-opuscar` at its last MIT commit, `graphic-base` without its hooks, `huashu-design` for stills) | Only if CODE-9 shows a gain | Not started; CODE-9 showed no gain |
| CODE-11 | A gallery of all directions that can be browsed in the repository, and three suitable ones offered to the user (proposal below) | The maintainer accepts the proposal; then every card has an example that was looked at, a test finds a stale page, and one live job shows the choice | Proposed 2026-12-15, for after CODE-9 |

## Proposal: the direction gallery (CODE-11)

Asked for by the maintainer on 2026-12-15: a page in the repository that lists every style with a small example, used to show the user all options and to offer the three that suit the case.

**The page.** `registry/skills/creative-direction/references/gallery.md`, plain Markdown, because GitHub shows Markdown and pictures in the file view but not an HTML page. It starts with a table of small pictures, grouped by family, so that all 30 directions for pictures and film can be seen at once. Under it stands one short entry for each card: the picture, the idea, what it suits, what it does not suit, and how it goes wrong. Sound and 3D have their own parts. The page is generated from `directions.json`, and a test fails when the two differ.

**The examples.** Every picture shows the same subject with the same words and the same two colours, so that only the direction differs. A neutral subject that no client job uses, such as a watering can. All are drawn by us in code, so no outside rights are involved.

| Medium | Example | Form |
| --- | --- | --- |
| Picture, film | One small poster for each card | SVG, or WebP where a texture needs it, a size limit for each file |
| 3D | One still for each card, the same object | WebP |
| Sound | A drawn timeline of loud, quiet and silent parts, and a link to a short clip | SVG and an audio file. Whether the file view can play it is to be checked |

**How the user chooses.**

1. The lead reads the brief and marks the cards that suit it, eight to ten from at least five families. New fields `suits` and `avoid for` on each card support this.
2. The dealer takes three from that shortlist, from different families. This joins both aims: the three suit the case, and chance still keeps the lead from returning to its favourites.
3. The user sees three options: the small picture, one sentence on what it would mean for this subject, and which one the lead recommends. A fourth choice is "show me all", which gives the link to the gallery.
4. The user may name any card from the gallery. The dealer records that already (`pick --by user`).

In a session that cannot show pictures, the lead gives the three sentences and the links. Without a user to ask, the lead picks, as now.

**Order of work.** (a) Fields and shortlist in the dealer, with tests. (b) Six examples, two each from three families, looked at by the maintainer before the rest is drawn. (c) The other pictures, the page generator and its test. (d) 3D and sound. (e) One live job with a user who chooses.

**To decide by the maintainer:** the neutral subject, and whether the pictures ship with the installed Skill (works offline, larger install) or stay in the repository only. Suggested: they ship, in small sizes, because the choice happens in the user's session.

## Not planned

- Shaders with several passes or texture inputs. The renderer refuses them.
- Copying either shader library into `registry/skills/`.
- A newer img2threejs. Its default is now a paid generator.

## Log

- **2026-12-15. Pilot of the renderer** (by the team lead session, on one Windows computer with an NVIDIA RTX 5070 Ti and Chrome, Playwright 1.62.1). Six shaders, three from each library, at 1080x1080: each under 0.4 seconds, each looked at. With the browser's software renderer, two of them again: 0.2 and 17 seconds. SVG at two sizes and HTML at two times were right. A broken shader, a shader with a texture input, a path outside the project, an existing output, an outside link in an SVG and a network request from a page were each refused or reported.
- **2026-12-15. One source, two uses.** The knitted cloth as a film of 30 frames at 1080x1080, captured by `native-motion-production`: frame 0 equals the still of the same graphics path in every value that was compared, and the last frame differs. No MP4 was encoded.
- **2026-12-15. Independent review by another host** (Codex, GPT-6.3 Astra, read-only, static). Ten findings, all accepted. The serious ones: a link could lead a page to a hidden file, an output folder could be created behind a link that leaves the project, and a page could keep the renderer waiting forever. After the fixes a hostile page was run against a local canary server: fetch, image, WebSocket, worker, prefetch and beacon reached it zero times, the hidden file stayed closed, WebRTC was absent, the linked output folder stayed empty, and two endless pages were ended.
- **2026-12-15. Seven more collections, and a Windows trap.** Ice, terrain and sculpted landscape did not finish compiling on the browser's default Direct3D path; OpenGL compiled them in under two seconds. OpenGL then lost its context after the first picture until page compositing was taken off the graphics card. After that, 12 of 13 sources rendered at two sizes and two times without a warning, and all were looked at. The thirteenth (an interface study) needs a second pass and is refused, as intended.
- **2026-12-15. A fault that the first version missed.** In the worked example the wide banner lost the top of its headline and the renderer ended with code 0, because a browser does not count what lies above a page as overflow. The renderer now looks for cut text, and reports that banner with code 3. A panel in the strip that story apps cover was found only by looking.
- **2026-12-15. Do the creatives know each other's abilities?** Two headless runs on Claude Code 2.1.332 (Sonnet, low effort) with one prompt that gave three paper jobs and no hint who can make what. First run: no creative opened the shared map (0 of 3). The peers did exchange timing facts, but nobody asked for a moving version of the poster's art, and the lead declined a cloth plate that the film needed. Second run, after the lead's brief carried the map: 3 of 3 opened it, and the motion designer asked for a cloth layer or shader that matches the poster and for a mark as an SVG with separate strokes. One run each, so this shows that it happened, not that it always will.
- **2026-12-15. Review of that change by Codex** (GPT-6.3 Astra, read-only): seven findings, all taken over. Among them: a lead rule that let it decline every peer request, triage options named for 3D that do not exist there, and a planning rule that forbade the request the map asked for.
- **2026-12-15. Relay mode through the lead.** A third headless run with Agent Teams off. Only the motion designer was started, and its film needed a poster that nobody had made. It asked the lead for a moving cloth and a layered brand mark; the lead started the creative designer, and brought the answer back to the same motion designer, which updated its storyboard. Nobody made an assumption up for the missing mark artwork: it stayed an open item.
- **2026-12-15. A coordinated Agent Team, two interactive runs.** The maintainer answered the folder-trust question; the team lead session started the runs and read the records. Run one: peers asked and answered directly, but the lead had dropped the map line from two of three briefs, so 0 of 3 opened the map, and no file was written, because the test shell had no Node.js and the guard hook blocks when it cannot start. Run two, after the lead was told to copy the line word for word: 3 of 3 briefs carried it, 3 of 3 opened the map, three files were written and the peers settled a timing conflict themselves.
- **2026-12-15. Real files between the creatives.** One Agent Team job (poster, film and sound, with the 3D designer) and one poster job in relay mode, run three times. The team exchanged files at once. In relay mode the creative designer first imitated the 3D designer's work, then asked and was declined by the lead; after the second correction the render arrived and the poster uses it. Details and limits: ADR 0092, second amendment. The film was checked by its frames and levels, not by ear.
- **2026-12-15. CODE-9, two trial posters** (Claude Code 2.1.332, Sonnet, low effort, relay mode, the known button brief). These were trials while the text was still changing, not the comparison. Trial one: the lead dealt, picked "Wall of type" and wrote it into the brief, and the layout was new; but it had shortened the card, offered the creative a way out of the 3D button, declined the request for it, and accepted a cloth that had shrunk to a swatch. Trial two, after the corrections: the card arrived word for word, the 3D designer's button was asked for, made and used, and the cloth fills the picture in perspective. Still weak: the button sits near the middle and looks pasted on, and the knit reads as ribs. So the step changes the layout; whether the posters are better is not shown.
- **2026-12-15. Review of CODE-9 by Codex** (read-only): ten findings, all taken over. The serious ones: two commands at the same moment could lose an entry, and a later pick could replace a look that the user had fixed.
- **2026-12-15. CODE-9, the comparison: the direction step lost.** Six posters of one brief, three from `dev` and three with the step, made in turns with the same prompt (Claude Code, Sonnet, low effort, relay mode). The step was used in all three jobs that had it. Both judges saw two unnamed sets. The maintainer: the set **without** the step is less generic, with better typography and object positions. Codex: the set without the step is less generic (three ideas of composition against two), the set with it is better made, and the single pairs went 4 to 5. Two posters of the set without the step carry the words "Autumn knitwear", which were not approved; none of the set with it does. Limits: three posters in each set, one brief, one model.
  - What the records show: the lead picked "One small thing" in two of three jobs, so those two posters are nearly the same. That card asks for a tiny subject at the edge and type "as large as reading needs and no larger"; "Just before it happens" asks for type that is "calm and small". The headlines were set at 92, 84 and 46 pixels, against 128 in the two posters of the other set whose source gives a size. So the cards did what they say, and what they say was worse here.
  - What is a guess: that other cards, or a user who chooses, would do better.
- **2026-12-15. CODE-9, second comparison: mixed.** A new brief (a library poster, one lit reading lamp). Six hand-drawn style examples were shown to the maintainer, who chose "Paper layers"; three posters were made with that choice in the request and three from `dev` without it. The maintainer, asked which set to send to the client, named one poster: the third of the new set. That judgement was not blind, because the chosen style is easy to recognise. Codex, without labels: the new set is less generic, the old set is better made with better typography and positions, and the old set won eight of nine pairs; the chosen poster won the ninth and got the highest score for being distinctive (8 of 10).
  - The chosen poster came from the one job where the lead never opened the Skill. The lead passed on the name of the style and one sentence of its own; neither the lead nor the designer read the card. The two jobs that passed on the whole card gave the posters that nobody chose. One poster is not proof, but it speaks for the user's choice and not for the card text.
  - It also weakens an explanation given for the first comparison. The chosen poster has the smallest headline of the six (82 pixels, the others 84 to 150), so "the headlines were too small" is at most part of the reason. The cards were changed to ask for large headlines before this run.
  - A gap found and closed: neither the Skill nor the refusal message named the route for a card that the user chose (`pick --by user`). No live job has used the new wording.
  - The style and the brief disagreed: the brief asks for a real-looking lamp, and all three new posters have one of cut paper. The old posters were made first, not in turns.
