# ADR 0106: The creatives of one piece share one crew sheet, and a script checks it

- **Status**: Proposed, 2026-12-19. It becomes Accepted when the maintainer merges it.
- **Written by**: an AI session (Team RETOUCH, for [Plan 057](../../plans/057-creative-crew-workflow.md)).
- **Extends**: the peer map of [ADR 0092](0092-creative-peers-share-one-capability-map.md) and the workflow index of [ADR 0103](0103-the-workflow-index-starts-from-the-job.md).

## Context

The maintainer asked for a better way of working between the creative roles: one theme, a storyboard in short parts, orders from one craft to another with the facts its maker needs, and one tech stack that all agree on before anybody produces. They asked for it as a well-defined Workflow.

The agency already had a film Workflow that covers much of this. In the three live team runs of Plan 056 the lead opened it zero times. In ADR 0092 creatives skipped a page named in their own role file, and opened it when the lead's brief told them to. So a page alone changes little.

## Decision

1. **A workflow Skill, `workflow-creative-production`**, on one page, with one worked example. It is for a piece made by two or more crafts. One picture, one clip or one sound alone skips it.
2. **One file, `media/crew.json`**: theme, screens, orders, tools, the finished film and who listened to it. `crew.mjs` lays it out, shows what is ready on this computer for all crafts in one table, checks it, and prints each order ready for a brief. It writes only this file.
3. **`check` is the gate before production, `check --done` the gate at the end.** The first refuses an order without the facts its maker needs, such as music without cue points and one strongest screen, and a spoken line that nobody or two people speak. The second wants one film with sound and the agreed length, and the name of who listened.
4. **One shared model runtime.** A second one needs a written reason about the job, the licence or the result. Work in code (coded music and effects, drawn titles, SVG, shaders, Three.js) loads no model, is no second runtime, and needs no reason.
5. **The lead decides when owners do not agree.** The user is asked once, and only about a download, a cost or a licence.
6. **The trigger is in the role text of the leads**, before the step that consults anybody, and one fixed line goes into the brief of each creative.
7. **The older Workflows stay for production.** The film Workflow takes the approved sheet as its storyboard and does not ask again. The image Workflow takes an order as its brief.
8. **It goes into the four Bundles that have a picture, motion or sound creative.** The marketing Bundles have no motion or sound: such an order stays in the sheet as open work, and the lead names the Bundle that has the craft. A 3D designer from its own Bundle answers an order through the peer map.

Not chosen: a scripted Workflow of Claude Code (`.claude/workflows/*.js`). It takes no user input while it runs and works on one host only, and this job is a discussion between roles that also has to work on Cline and Antigravity.

## Consequences

- The tools are compared once for all crafts, not by each craft for itself.
- The check reads what the sheet says, not what is good. Whether the film is worth watching is for eyes and ears.
- `check --done` reads picture, sound and length from the header of an mp4 or mov file. For another format it says that it could not look.
- `lanes` reads what the user's ComfyUI has ready. It does not read the System Specs sheet: the triage does that for its own options. Where the triage is not installed, it says so, and each owner uses its own route.
- Music composed in code has its own guide, which belongs to the Skill `audio-generation`. This Workflow links to it and does not repeat it.

### Checked live

On 2026-12-19 and 2026-12-20, on one Windows computer with a 16 GB card and a running ComfyUI. The lead and its helpers were Claude Code sessions (Sonnet 5.5) with the installed `digital-agency` Bundle, one run for each row. "Old" is `dev` at 250d07c3, or a little older for the poster and clip.

| Request | Old | New | Sound, old | Sound, new |
|---|---|---|---|---|
| 15-second teapot film | 66 min | 44 min | 5 | 8 |
| The same in team mode | 23 min | 22 min | 4 | 7 |
| Poster and 6-second clip | 17 min | 26 min | 6 | 8 |
| 15-second explainer drawn in code | 39 min | 46 min | 7 | 3 |
| One single picture | - | 6 min | - | - |

The sound marks (1 to 10) are from one Antigravity model that heard each file once and did not know the version. The pictures were looked at in frame sheets by the session that wrote this.

- **The trigger works.** The lead opened the Workflow by itself in all four team requests and not for the single picture. In the old version no run opened a production Workflow. On Antigravity, asked for a plan only, the lead opened it right after its role file. Not tested on Cline: the maintainer chose to skip it.
- **The sheets were real.** Three of four passed the check before production. The poster and clip started while the tools were not yet agreed, and passed it only near the end. Each had one owner for each craft, cue points, one strongest screen, and ComfyUI as the one model runtime beside code.
- **Too slow once.** The poster and clip took half as long again, above the limit of a quarter. The new clip came from a video model in several takes; the old one moved a still picture.
- **What went wrong, and what we changed:** in one film the teapot grew a second spout, because the cup stood on the other side, and the agents reported the same teapot. Water and steam made in code were heard as a hiss in five of six films. Three of four crews wrote the words as plain texts, and three named a supplied picture as an input; the check answered both badly. Each of these is now in the page, in the check, or in both.

The requests were repeated with these changes:

| Request | Time | Sound | What it showed |
|---|---|---|---|
| Teapot film | 20 min | 7 | One spout in every frame looked at: she turns the pot to pour. The real pour of the clip, no hiss. The last word ends with the film |
| Teapot film, again, with the start-picture rule | 44 min | 9 | One spout on the side of the cup in every frame looked at. The pour is heard while it is seen, but softly. The line and the music end before the film does |
| Explainer drawn in code | 23 min | 6 | No hiss. The music is cut off in the middle of a phrase |
| Poster and clip | 6 min | - | Stopped with a poster and no clip |
| Poster and clip, again | 26 min | 3 | Complete, checked before any work went out, one spout in every frame looked at. The music was one dark tone |

- **The marks are rough.** The second listening marked the old teapot film 4 and the old explainer 4; the first had given them 5 and 7. A third marked the old clip 4 and the first new one 7, after 6 and 8. A fourth marked the team-mode film 4 after 7. One mark can be off by three.
- **The stopped run.** The host's permission check refused the brief for the clip. It did not say which part. The brief allowed an install of ffmpeg although the request said to install nothing, so that is the likely cause, not a proven one. The lead had also sent the work out before the sheet was filled in. Now the printed orders begin with "AGREED" or "NOT AGREED YET", no work brief leaves before the check passes, and no brief allows an install that the user ruled out.
- **The endings.** The orders now ask for music that comes to rest and for a last word that is over a second before the end. The last teapot film kept to it.
- **The maintainer's verdict.** The maintainer watched the first films and the first repeats. The team-mode film was much better than the others. The repeated teapot film was better too, but the pot turned around to pour and back again, and the pour was still heard for a second after the stream had stopped. The explainer can be useful for some scenarios. The last teapot film was "not good to deliver to a client": half of the woman sat on top of the table. Speech and music were good, and 44 minutes were too long. There is no verdict yet on the poster and clip.
- **One start picture.** The film liked best had one start picture and three shots cut from it. The repeat had none, and its shots went on without a cut. Our worked example, the workflow index and the scenarios page had taught the second way. They now teach the first, and the check asks for the start picture. The last teapot film was made this way.
- **The start picture itself was wrong.** In the last film the crew added the woman to a close-up of the pot, where the table has no edge and no chair. The lead and the session that wrote this looked at the frames and did not see it; the maintainer did. Now the order says: first the place, then the person, then the product, and where to look.
- **First and last picture.** The maintainer proposed it. The session made the film again by itself, without a crew, from the start picture of the film liked best, with one picture for the end of each movement and the Pika H3 Flex LoRA. The pot stayed the right way round in all takes, and the sound got 9 against 7 in one blind listening. No crew has worked with this rule yet.
- **That film was refused too.** The maintainer: the motion is not right, face and body look motionless while she pours, and the grip is not realistic. The pictures were the cause, not the video model. Each edit had been told to keep her face exactly the same, so gaze and smile were identical in all five pictures and the clip had nowhere to move to. The second segment began as an enlarged copy of the first one's end. The gripping hand was hidden behind the pot at the start. And the cup stood on the wrong side of the pot for her right hand: in seven of seven free tries the picture models turned the pot around to pour. With the pot under the pouring hand and the cup in front of her, it stayed the right way round in 14 of 14. The maintainer looked at the pictures and confirmed the frozen pose and the hidden hand. Our own worked example had ordered "everything else in the still" to be kept; now an order for last pictures keeps who the person is and names what moves, and the user sees the pictures before any clip. New pictures in which eyes, head, shoulders and both hands take part are with the maintainer. No clip has been made from them, so it is not proven that they cure the motion.
- **Four clips between pictures were refused too, and one long take was approved.** With better pictures the maintainer still saw no continuous movement: in each clip she came to rest at the last picture. The same story in one take of 14.4 seconds, from the first picture alone, was approved on 2026-12-20 as the method to use. So one action is one take, up to about 15 seconds; the film has cuts only where the story has them; a last picture is for a thing that must end in an exact position. The take was made at 864 x 480 in 150 seconds and then enlarged.
- **The approved enlarger may not be the default.** The film was enlarged with 4x-UltraSharpV2_Lite. Its own page gives CC BY-NC-SA 4.0, so not for commercial use. The Workflow `video_twice_as_large_fast` (since 2026-12-24 `video_twice_as_large`, with nodes of ComfyUI itself only) has 4x NMKD Siax in its place (WTFPL), which looked the same on the face in three frames compared side by side, and names UltraSharp as a setting for personal work. The maintainer has not judged the film with Siax.
- **The face: the final take at its final size.** The same take, seed and words were made again at 1344 x 768 (544 seconds on the 16 GB card) and scaled to 1920 x 1080 without an enlarger. The maintainer approved this film on 2026-12-21: the faces are fine. So small takes are for judging the movement, and the chosen take is made again at 1344 x 768 when a face matters. A second pass of H3 over the small take was softer and is not used. Limits: one seed and one film; small puffs of steam beside her arm and a short blur of the fingers remain; the maintainer has not judged a film enlarged with Siax.
- **Longer than one take: H3 Motion Context.** On 2026-12-21, at the maintainer's word, the node pack ComfyUI-H3-Motion-Context (GPL-3.0, at commit a3dccea) was installed and tried. Clip 1 was the approved take again, the same in every frame; clip 2 carried on from its saved state for 10 more seconds: she sips, puts the cup down and speaks a second line. The film of 23 seconds showed no jump at the join, and one listening model heard no click there and the same voice in both lines. The maintainer chose it for the Workflow as `video_h3_long_take_chain`, one clip per run. The pack cut the last 17 frames of the last clip, and the end of its line with them, until its switch for the last clip was on. Limits: one join, one seed; the pack's own page says the sound grows duller with each further join; the node pack must be installed on each computer. A redraw of the take at 1920 x 1088 with Open-H3-Regenerate-2K-IC made a clearly sharper face but took 46 minutes for 5 seconds on the 16 GB card, and the maintainer left it out.
- **A chain made sharp: H3 Chain Upscale.** Also on 2026-12-21, the two clips were enlarged 1.5 times with detail drawn again by the Motion Context pack's Chain Upscale, which needs the node pack Comfyui-MMH3-UltimateUpscale (at commit c10e114, looked at before it was installed; MIT, but its tiled-diffusion part is GPL-3.0 and one copied file states no licence, corrected on 2026-12-24). The film became 2016 x 1152 in 24 minutes on the 16 GB card: the face clearly sharper and the same person, the join smooth to the eye, and one listening model heard the same words and voice and nothing at the join. The maintainer chose it for the Workflow as `video_h3_long_take_chain_upscale`. TensorRT enlargers were tried too: four times as fast for one model, but the two models with a ready engine are for personal use only and take at most 1280 pixels a side, so they are not in the Workflow. Limits: one chain, one seed.
- **What Save Latent records, without the first picture.** The maintainer saw a fault in the first frames of that film: its first two frames were soft and doubled. Chain Upscale refines each clip with the words and pictures Save Latent recorded, and the chain had recorded those of the node that also holds the first picture, so the refine drew that picture again over the clip's own first frames. The chain workflow now records the same words through a second Image to Video node without the first picture, the way the pack asks for the plain conditioning. Made again on 2026-12-21 through our runner, the film was clean from its first frame, the clips were the same as before, and a test checks the wiring. The maintainer watched that film and found it fit to use. Its first try was refused because whole-number inputs had been wired to decimal outputs; a second test now checks the types of every wire in our workflow files.
- **Where the 44 minutes went.** 21 minutes on the graphics card, 23 for the agents. Eight clips were made at full size, six of them for one short spoken line, because a program that writes down speech was not sure of it. With small takes and only the chosen ones enlarged, the jobs that the new film needs take about 12 minutes on the card. It is not known how long a crew needs.
- **The dark tone.** The sheet of the second poster and clip ordered "a single warm sustained tone, no melody" as music. The check now refuses one held tone. No run has tested this yet.
- **Still open.** The poster and clip took half as long again as before in both complete runs, so the limit of a quarter is not met for that request.
