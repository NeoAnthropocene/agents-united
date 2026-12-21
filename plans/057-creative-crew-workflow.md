# Plan 057: The creatives work as one film crew

Status: built and tried live on 2026-12-19 and 2026-12-20, after the maintainer's go-ahead; waits for review. Decision record: [ADR 0106](../docs/adr/0106-the-creatives-share-one-crew-sheet.md).

## Goal

The maintainer asked for a better way of working between the creative roles, and confirmed this summary:

1. The motion creative gets the main theme from the copy owner first.
2. It writes a storyboard in short parts, for example one screen for every 5 seconds.
3. The style and the computer decide the method: code, a diffusion model, 3D, or a mix.
4. The creatives order assets from each other: storyboard pictures, music with style, mood and cue points, 3D props.
5. Before anybody produces, they agree on one tech stack. Two crafts do not set up two model runtimes for jobs that one can do.
6. It works the same in team mode (they ask each other) and in relay mode (the lead carries questions and answers).
7. Every Bundle with a creative gets it, in the size that fits its roles.

Two rules were added and not objected to: the lead decides when they do not agree, and the user is asked only about downloads, costs and licences. A small job skips all of this.

## Is a Workflow the right form?

Yes, as a **workflow Skill**, with two additions. A document alone will not do it:

- `workflow-agency-motion-production` is already installed with the agency and covers storyboard, timing and sound hand-over. In the three live team runs of Plan 056 the lead opened it **zero** times.
- In ADR 0092 the creatives skipped the peer map in their own role file, and opened it when the lead's brief told them to.

So the plan has three parts that depend on each other:

| Part | What it does | Why a text is not enough |
|---|---|---|
| **The Workflow** `workflow-creative-production` | The order of work and who does what, on one page | It explains, but nobody has to follow it |
| **The crew sheet**, one JSON file in the project, with a script | Holds the theme, screens, orders and agreed tools. `check` refuses production when two crafts use different **model** runtimes without a reason. Work in code is never refused for this | A rule that a script checks does not depend on memory |
| **The trigger**, in the role text of each lead and in the brief line | Opens the Workflow when a job needs two or more crafts | Live runs show that this is what makes an agent open a page |

**Not a scripted Workflow of Claude Code** (`.claude/workflows/*.js`). Its documentation says that it takes no user input while it runs, and a script decides what runs next, while this job is a discussion between roles with questions to the user. Its strength is many agents at once, and one graphics card does one job at a time. It also runs on Claude only, while a workflow Skill also reaches Cline and Antigravity.

## The flow

```mermaid
graph TD
    R[Request] --> S{Two or more crafts?}
    S -->|No| One[The owner works alone, from the workflow index]
    S -->|Yes| T[1 Theme: copy owner]
    T --> B[2 Screens: motion creative]
    B --> O[3 Orders: each screen names what it needs and from whom]
    O --> L[4 Tools: each owner proposes, one stack is agreed]
    L --> C{crew check passes?}
    C -->|No| L
    C -->|Yes| U{Download, cost or licence open?}
    U -->|Yes| Q[The lead asks the user once]
    U -->|No| P[5 Production in the order of the inputs]
    Q --> P
    P --> J[6 One finished film, reviewed with its sound]
```

1. **Theme.** The copy owner gives one sentence that the piece must say, the feeling, and the exact words that are spoken or shown.
2. **Screens.** The motion creative cuts the length into screens. 5 seconds is the starting value, because the local video models make clips of that length well; a screen ends where the story needs it. Each screen has: from and to, what we see, what moves, what we hear, the words, and the method.
3. **Orders.** Each order has one owner, the screens it serves, and the facts the owner needs:
   - picture: subject, frame, style, size, which person or product must stay the same;
   - music: style, mood, tempo, length, **cue points** in seconds ("2.5 s: the door opens, the music stops"), where the music is **strongest** and where it is **quiet**. Its sections change with the scenes. "Gentle music bed" is not an order: Team SOUND found it to be one cause of a flat track, and in that track the sections changed at other moments than the scenes. The fields are those of the `Music` line of Team SOUND, see step 5;
   - effects: the moment and the action on screen;
   - 3D: the object, camera angle, light, and whether it is seen or only guides the video.
4. **Tools.** See the next section.
5. **Production.** Words, then pictures and 3D, then video, then final sound. One job on the graphics card at a time. Music can start early, because it needs the cue points and not the film.
6. **Finish.** One file with picture and sound. The motion creative joins, the sound creative checks the sound, the lead looks at both.

## How they agree on the tools

The crew sheet lists what is needed, not who likes what. `crew.mjs lanes` reads the System Specs sheet, the workflow index (what is ready in the user's ComfyUI now) and the triage stacks. It prints one table for all crafts:

| Need | First ways | Another model runtime | Reason to use that other one |
|---|---|---|---|
| storyboard picture | ComfyUI, `quick-photo` | stable-diffusion.cpp | |
| clip from a picture | ComfyUI, `video_h3_strong_movement` | | |
| music | **coded score** (`owoevan/music-production`: notes, sampled instruments, stems), or a model in ComfyUI, such as Stable Audio 3 | audio.cpp | chosen by the job, see below; a coded score needs no reason |
| effects | **coded score** (`owoevan/sound-effects`: layers and variants), or a model in ComfyUI | audio.cpp | the same |
| narration | a standard template, untested here | audio.cpp | the checked voice entry runs there only |

There are two kinds of tools. A **model runtime** loads a model: ComfyUI, stable-diffusion.cpp, audio.cpp. A **code lane** does not: coded music and effects, HyperFrames, drawn titles, SVG, shaders, Three.js. A code lane is not a second model runtime. It needs no written reason for not being ComfyUI, and `crew check` never refuses it. Rules 1 to 3 are about model runtimes only.

The rules, in this order:

1. A model runtime that is already installed and ready wins over one that must be set up.
2. The runtime that covers the most needs is the shared one.
3. Another model runtime needs a written reason: the shared one cannot do the job, the licence does not fit, or its result was clearly worse.
4. Code and models are methods per screen or per sound, not rivals: a drawn title over a generated clip is fine, and so is a coded score under it. 3D keeps its own libraries, such as Three.js; its ComfyUI steps follow the shared runtime.
5. Each owner answers once: agree, or object with a reason and another tool. The lead then decides and writes it down.

**Music and effects: the job chooses.** Exact hits on cue points, notes that can still change, or separate stems speak for code. Singing, or the sound of a real recording, speaks for a model. This wording is provisional until the maintainer's listening test.

The music and effects Skills are outside add-ons (option C of the triage): they are fetched once, with the user's yes, and their licence line is shown. The catalog offers them to `digital-agency` only.

**Team mode:** the motion creative sends the table to the peers; they answer it and each other. **Relay mode:** the lead puts the table in each brief and collects the answers. The sheet is the same, so a job can change mode without losing anything. One writer per part: the motion creative writes screens and orders, the lead writes the tools and decisions.

## Bundles

| Bundle | Creatives | What it gets |
|---|---|---|
| `digital-agency` | picture, motion, sound, copy; 3D when installed | Everything |
| `full` | the same, led by the lead of the running team | Everything |
| `growth-marketing`, `performance-paid-acquisition` | picture, copy | Theme, screens as a series of pictures, orders to the picture creative. Motion and sound are written down as open orders, and the lead tells the user which Bundle has those roles |
| `agency-3d-production` | 3D alone | Reads and answers a crew sheet that another team made. Nothing else |

The new Workflow must work without `creative-tech-triage`, because the marketing Bundles do not have it. `lanes` then says that it cannot compare tools, and the picture creative uses its own route.

The existing Workflows stay for production. `workflow-agency-motion-production` starts from the crew sheet instead of asking again, and its timeline keeps the exact frames once the timing is approved. The image and 3D Workflows take an order from the sheet as their brief.

## Steps

0. **Two custom node packs, studied on paper before anything is built.** The maintainer named both on 2026-12-19. Neither was in our library. The plan does not depend on them: the tools table above works with what is in `dev` now, and a pack that gets its ruling becomes one more row later.

   | Pack | Why | What must be answered | Team |
   |---|---|---|---|
   | [TTS-Audio-Suite](https://github.com/diodiogod/TTS-Audio-Suite) (MIT code, each voice model has its own licence) | Voice in the ComfyUI lane. It also has an optional engine that uses audio.cpp from inside ComfyUI | Does it install cleanly in a separate ComfyUI copy, with its long list of packages? Does its audio.cpp engine run our pinned models (its list is for v0.9.7, we pin v0.9.6)? Can a saved workflow run without the page? | Team SOUND |
   | [MiniMax H3 Director](https://github.com/AIMixer/ComfyUI_MiniMaxH3_Director) (Apache-2.0; it lists `ultralytics`, which is AGPL-3.0) | Long films from several shots, with shared reference pictures and the last frames and sound carried into the next shot | Is it better than our own chain of shots with the same pictures? Can the orders of the crew sheet fill its groups? Do the problems its users report show here: later shots get worse, long lines are cut short, lips out of step, out of memory at the join? | Team RETOUCH |

   The rule exists already (Plan 053, Log 2026-12-04, "Custom nodes"): none in the ComfyUI lanes, and an exception needs the maintainer's ruling for that one pack, after a security and maintenance check. The pack is then pinned at its commit (ADR 0085). The bar is "clearly better than what we have", not "also works". Each study ends with one ruling question for the maintainer.

   Reading comes first and both can be read at the same time. A live test needs the maintainer's yes for the install, runs in a separate ComfyUI copy, and takes turns on the graphics card. The verdict for voice is one of three: the ComfyUI lane, ComfyUI with audio.cpp under it, or audio.cpp alone.
1. **Before picture.** Run three requests with the merged version and keep the results: a 15-second product film with music and one spoken line; a 15-second animated explainer in code with music; a poster and a short clip for one campaign. Team mode once, relay mode three times.
2. **Sound of clips without words.** H3 put speech into the dance clip although the prompt said "no speech". Try two or three ways on that clip and have each heard. Until one is proven: a clip without words gets its own sound through `video_own_sound`, and the raw clip is marked as not for delivery.
3. **The sheet and its script**, tests first: `crew.mjs new`, `lanes`, `check`, and `orders --for <role>`, which prints an order ready to paste in a brief.
4. **The Workflow** on one page with one worked example. The peer map (`creative-peers.md`) links to it and is not copied.
5. **The trigger** in the leads: digital agency and marketing, for Claude and the shared versions, and one line in the creative roles. **The `Music` line belongs to Team SOUND**, which also writes a one-page guide for the sound creative. The order uses the same fields and links to that guide; there is no second version. Both teams change the same lead files, so whoever lands second starts from the merged text of the first. If the guide is not ready by then, the music fields stay a marked gap and Team SCOUT is told.
6. **The existing Workflows** read the sheet. Remove what is now said twice.
7. **After picture.** The same three requests again. Fix what they show and repeat the request that failed.
8. **Other programs.** One run each on Cline and Antigravity, if an account there has room.
9. ADR, focused tests, type check, draft pull request to `dev`.

## It is done when

- The lead opens the Workflow by itself in all runs with two or more crafts, and in no run with a single picture or clip.
- All model jobs of a run use one runtime, or the sheet holds a reason. Work in code does not count as one.
- The pictures and the music were ordered by the motion creative, with cue points and the strongest and quiet parts, and the film uses the delivered files. The music changes where the scenes change.
- The result is one film with sound, not separate parts.
- It is not slower than before by more than a quarter, and the maintainer finds the film better than the one from step 1.

## Risks

- **Too much ceremony.** The agency has many gates already. The Workflow replaces steps and adds none; step 6 removes text. If the after picture is slower without being better, the sheet gets smaller.
- **Agents fill the sheet to pass the check.** The live runs compare the sheet with the files that were really made.
- **Nobody hears the sound.** Only an Antigravity model can listen among our workers; the maintainer has the last word.

## Log

- 2026-12-19: plan written. Read: the peer map and ADR 0092, the film, image and 3D Workflows, the triage stacks and the workflow index. Counted from the records of the three team runs of Plan 056: production Workflows opened, none.
- 2026-12-19: corrected after a review by Team SCOUT: coded music and effects stand next to the models, a code lane is not a second runtime, and Team SOUND owns the `Music` line.
- 2026-12-19: step 0 added on the maintainer's word: two custom node packs. Read so far: their READMEs, licences, requirements and issue titles. Nothing was installed or run. Team SCOUT agreed to the split between the teams and pointed to the existing rule for custom nodes.
- 2026-12-19: H3 Director read at `6aad6daa`, together with ComfyUI's own H3 code at `v0.49.0`; nothing installed or run. Proposed verdict: leave it out for now. By reading, the built-in nodes `MiniMaxH3ReferenceToVideo` and `MiniMaxH3AddGuide` can be joined, which gives shared reference pictures plus the last 22 frames and sound of the shot before. The Director replaces two functions of ComfyUI while it runs, has no releases, and users report lost ends of spoken lines. Next: a test of our own chain of three shots. The maintainer's ruling is open.
- 2026-12-19: the maintainer chose to test our own chain first. Three joined shots (16.5 seconds) and a harder case, where the person leaves the view and comes back, ran with built-in nodes and installed models. Without reference pictures another person came back; with the two pictures and one frame of the film as the picture of the place, the same person, teapot and kitchen came back with two seeds. The sound at a join can change suddenly (heard in two of the three films made this way). The new workflow `video_h3_next_shot_same_people` is ready but not in the library yet. Not tested: more than three shots, two people, a separate voice sample.
- 2026-12-19: Team SOUND's reading of TTS-Audio-Suite is done: they advise against the suite and for audio.cpp alone, with one stronger voice model. ComfyUI loads its sound file with a built-in node. The maintainer's ruling is open.
- 2026-12-19: Team SOUND's `Music` line and guide are final, by their report approved by Team SCOUT. The guide is `registry/skills/audio-generation/references/coded-music.md` on their branch `creative/coded-music-guide`, not in `dev` yet. Step 5 links to it and takes the line as it lands in the lead files. Their suggestions for the music order, taken over: name exactly one scene as the strongest part; the tempo is optional, because the sound creative fits it to the scene changes. Their known limit: an earlier, longer guide lost the maintainer's blind listening against no guide, and this shorter one has not been tested.
- 2026-12-19: the maintainer gave the go-ahead to build, with the film workflow first. `video_h3_next_shot_same_people` is in the library, with an input of its own for the frame that shows the place; one real fourth shot with that input kept the woman, the teapot and the kitchen (looked at six frames, not listened to).
- 2026-12-19: the first "before" runs of the film and the explainer were cut off by a limit of `claude -p`, which stops helpers 10 minutes after the last message of the lead. They are repeated without that limit. The poster and clip run finished in 1032 s with both files.
- 2026-12-19: step 2 is answered for clips that copy moves. Three wordings with two seeds each on the dance clip, heard blind by an Antigravity model: a voice in all six. So no wording is the cure, and such a clip gets its own sound through `video_own_sound`. Not tested: other wordings, other H3 workflows in this series. The maintainer has not listened to these six.
- 2026-12-19: an independent review (Sonnet, read only) of the script found 12 faults, for example a length written as a text that switched off all film checks, and a proposal that counted as an agreement. Each got a test that failed first, and a fix.
- 2026-12-19: `dev` with Team SOUND's guide (PR 422) merged here. The comparison runs use that `dev` as "before", so the guide is on both sides. The first poster and clip run was made before it.
- 2026-12-19: finding in the old version: the explainer run wrote its own render script, which started Edge 33 times and never closed it. 297 processes held 19.7 GB of memory and about 11 GB of disk until they were stopped by hand. `native-motion-production` now says to close the browser and remove its profile.
- 2026-12-19: built otherwise than planned: `lanes` does not read the System Specs sheet, because the workflow index already says what is ready in ComfyUI.
- 2026-12-19: step 1 and step 7 compared: eight runs with ordinary requests, old and new version. The lead opened the Workflow in all four team requests and not for the single picture. Times, sound marks and faults are in [ADR 0106](../docs/adr/0106-the-creatives-share-one-crew-sheet.md). Faults found and corrected: a second spout on the teapot, hissing water and steam made in code, and three answers of the check that crews could not use.
- 2026-12-19: asked for a plan only, Antigravity opened the Workflow by itself and wrote a sheet that passes the check except for the tools, which need a look at the running ComfyUI. Not tested on Cline: its test folder is not trusted there, and the maintainer chose to skip it.
- Found beside the plan, not changed here: the sheet of `system-specs` says "ComfyUI: not found" while ComfyUI runs, because it looks for a folder and does not ask the program.
- 2026-12-20: the film, the explainer and the poster with clip repeated with the corrections. The film took 20 minutes in place of 44, the explainer 23 in place of 46, and both lost the hiss. The first repeat of the poster and clip stopped halfway, because work went out before the sheet was agreed and its brief allowed an install; the second was complete but still half as long again as the old version, and its music was one dark tone. New in the page and the check: nobody produces from a sheet that is not agreed, a film ends and is not cut, one held tone is not music. Details: ADR 0106.
- Not met or not known: the time limit for the poster and clip; the maintainer's verdict on the poster and clip; step 6 (removing repeated text from the older Workflows) was not done.
- 2026-12-20: the maintainer liked the team-mode film best by far. It had one start picture and three shots cut from it; in the repeat the shots ran on and the pot turned around. The page, the example, the workflow index and the scenarios page now teach the start picture. A last teapot film made this way took 44 minutes, kept the pot right in every frame looked at, and got the best sound mark of all (9 of 10, one model, one pass).
- 2026-12-20, later: the maintainer refused the last teapot film, because the woman sat on top of the table, and proposed first and last pictures and the Pika H3 Flex LoRA. Both work: the film was made again by the session itself, and the page, the example, the orders and the index now say how. A run by a crew with these rules is still to do.
- 2026-12-20, after that: the maintainer refused the film with first and last pictures as well: the face and the body stand still while she pours. The edits had frozen the face, and the cup stood on the wrong side for the pouring hand. New pictures wait for the maintainer's judgement, before any clip is made. The maintainer confirmed the cause: the frozen pose and the hidden hand. The order for last pictures, the page, the example and the scenarios page now say it. No crew has worked with that yet. Read, not installed: the node pack H3 Motion Context. It helps the join of two clips, not the movement inside one.
- 2026-12-20, 16:00 local: the maintainer refused four clips between new pictures, because the movement was not continuous, and approved the same story as one unbroken take of 14.4 seconds. The page, the example, the orders, the index (`one-long-take`, `video_twice_as_large_fast`) and the scenarios page now have this as the rule. A crew has not worked with it yet.
- 2026-12-21: the maintainer chose H3 Chain Upscale to make such a chain sharp (`video_h3_long_take_chain_upscale`, 2016 x 1152, 24 minutes for 23 seconds, clean join); the TensorRT enlargers were faster but only with models for personal use.
- 2026-12-21: the maintainer saw a fault in the first two frames of the Chain Upscale film. Save Latent had recorded the words together with the first picture, and the refine drew that picture again. The chain now records the words without it, and the film made again through our runner is clean from frame 0. The maintainer watched it and found it fit to use. Tests now check that wiring and the types of every wire in our workflow files.
- 2026-12-21: the maintainer chose H3 Motion Context for actions longer than one take (`video_h3_long_take_chain`, tried with two clips, 23 seconds, a clean join); Open-H3-Regenerate-2K-IC was sharper but too slow on this card and is left out.
- 2026-12-21: the maintainer approved the same take made again at 1344 x 768: the faces are fine. The page and the index say to judge the movement on small takes and to make the chosen take again at that size when a face matters. That film needed no enlarger, so the Siax enlarger has no verdict of the maintainer yet. One seed, one film; small steam puffs and a short finger blur remain.
