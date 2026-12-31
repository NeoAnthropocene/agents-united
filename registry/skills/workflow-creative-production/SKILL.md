---
name: workflow-creative-production
description: 'Use when one piece needs two or more creative crafts (words, picture, film, music, sound, voice, 3D) and they must agree before anybody produces; trigger phrases: a film with music, an explainer with sound, a poster and a clip for one campaign, a series of posts, plan the shots, who makes what. Skip one picture, one clip or one sound alone, and strategy or web work without media.'
metadata:
  author: agents-universe
  version: "1.2.0"
  license: MIT
---

## Overview & Purpose
Several creatives make one piece. They write one short file together, the **crew sheet** (`media/crew.json`): what the piece says, its screens, who orders what from whom, and which tools all of them use. A script checks it before anybody produces and again at the end. It replaces long consultations; it adds none.

## Execution Triggers
Load it when a request needs two or more crafts: a film with music, a poster and a clip that belong together, a series of posts with words and pictures. The lead loads it before the first brief. **Skip it** for one picture, one clip or one sound: its owner works alone. Skip it for a site, a strategy or copy without media.

## Input/Output Requirements
Inputs: the user's request, supplied pictures and their rights, the length or the number of pictures, and where it will be shown.
Outputs: the crew sheet, the parts that were ordered, and one finished film with sound (or the finished pictures), with a line on what was checked and by whom. The script needs Node 20 or newer. It writes the sheet and, from it, the timeline, the captions and the sound manifest.

## Step-by-Step Runbook
```mermaid
graph TD
    R[Request] --> S{Two or more crafts?}
    S -->|No| One[Its owner works alone]
    S -->|Yes| T[Phase 1: theme and screens]
    T --> O[Phase 2: orders and tools]
    O --> C{crew check passes?}
    C -->|No| O
    C -->|Yes| P[Phase 3: production]
    P --> J[Phase 4: one finished piece]
    J --> D{crew check --done passes?}
    D -->|No: the owner repairs| P
    D -->|Yes| U[The lead shows it to the user]
```
1. **Phase 1: theme and screens.** The lead runs `crew.mjs new`. The copy owner writes the meaning of the piece in one sentence, the feeling, and the exact words that are spoken or shown. The motion creative writes the screens: what we see, what moves, what we hear. A screen is a part of the story, not a clip: five seconds is only the starting length, and several screens can be one take. For pictures without a film, the picture creative writes one screen for each picture.
   - **Several versions?** Ask how many films there will be: messages x languages x formats. The sheet describes one of them. For about ten or more, drawn in code, the lead asks the question in `references/film-series.md` of `creative-tech-triage` first.
   - **People are written down once.** The owner of the pictures fills `cast`, one row for each person: `{ "id": "p1", "who": "", "wears": "", "from": "" }`. `who` is age, build, face, skin, eyes, hair and one mark that is easy to see; `wears` is every piece from top to shoes with colour and material; another outfit is another row. Each screen gets its `place` and, for each person, `{ "who": "p1", "side": "left", "spot": "", "turned": "", "looks": "", "does": "", "holds": "" }` in `stage` (`left`, `centre` or `right`; `spot` by a fixed thing of the place; `looks` at whom or at what). Every shot repeats the same full words: clothes that a text did not name changed between our shots. Only a close shot leaves out the clothes below the frame: with jeans and boots in the words, a knee or a boot lay on the table.
   - **So are places and things that return after a cut.** `places` and `things` take one row each: `{ "id": "shop", "what": "", "from": "" }`. `what` is the one full description, `from` the picture order that shows it alone; the place is made first, empty. A screen names them in `place` and `things`, and `camera` says where the camera stands. In our test the pictures cut the clips with a wrong place or thing from 11 of 12 to 3; full words alone did not. **The camera stays where the picture of the place was taken**, so a close shot or another angle needs a picture of its own, made from the first: `"views": [ { "id": "close", "what": "", "from": "" } ]` in the row of the place, and `"view": "close"` in the screen. A film in one take needs no rows: open the video order with "One take". How to write a spot, a glance and the prompt of each shot: [one page](references/film-consistency.md).
2. **Phase 2: orders and tools.** The motion creative orders what the screens need. An order says what its maker must know: for music the style, the mood, the cue points in seconds, the **one** screen where it is strongest and the quiet ones. The tempo is the choice of the sound creative. Then one run of `crew.mjs lanes --write` shows what is ready on this computer for all crafts and proposes tools. Each owner answers once, in the row of its craft: its name in `agreed`, or the reason against the tool in `objection`. After an objection the lead writes the `decision` and who agreed. A proposal that nobody answered does not pass. Run `crew.mjs check`.
   - **What nobody in this team can make is said before production, not at the end.** The user chooses: a film without it, their own file, or another Bundle that has the role. Write the choice into `told` of that order. The check asks for it.
   - **One shared model runtime.** What is installed and ready comes first. A second one needs a written reason: the shared one cannot do the job, its licence does not fit, or its result was clearly worse.
   - **Code is not a second runtime** and needs no reason: coded music, drawn titles, SVG, shaders, Three.js. Code and models mix freely on one screen.
   - **The user is asked once**, by the lead, about a download, a cost, a licence or a service.
   - In `yes`, write the user's clear yes, what it covers and the date, such as `yes, 4.8 GB, 2026-12-19`.
3. **Phase 3: production.** The words are in the sheet already. The check prints the order of work: pictures and 3D, voice, clips, then the sound; an order that needs the file of another names that order in `from`, and a supplied picture by its path. One job on the graphics card at a time. Music can start at once, because it needs the cue points and not the film. No work brief leaves before the check exits 0, for a poster no more than for a film. Put `crew.mjs orders --for <owner>` into each brief, word for word; its first line says AGREED or NOT AGREED YET, and on the second nobody makes anything. The motion creative then uses the delivered files, not its own stand-ins.
   - **The voice comes first.** In a film with a voice, the user hears one or two short takes before the picture is timed, or declines to listen. Write the answer into `chosen` of the voice order. Nobody says that they listened who did not. The script writes no timeline before that, and all lines together must fit the film. The same speaker stays for later lines, films and languages (`speaker`).
   - **Hand every file over with `crew.mjs deliver`.** The sheet then knows for which length, words and cues it was made. After a change, `check` prints AGAIN with what is old and why, and `check --done` refuses it. Times stand in the sheet only; the script writes `media/timeline.json` and `media/captions.srt` from it. [How it works](references/sound-and-times.md).
   - **One action, one long take.** For a film with a person or a product from a video model, first make one still with all of them in their place, and let the lead look at it. What happens without a break is then **one take from this still alone**, up to about 15 seconds, the camera still. The words say second by second what happens and how each movement flows into the next. The user refused the same story as four clips between first and last pictures, because she stopped at every picture, and approved it as one take. An action longer than one take goes on with `video_h3_long_take_chain`: each next clip carries on from the clip before, picture and sound, from the same still, and its words open on the framing the clip before ended on. Such a chain is made sharp with `video_h3_long_take_chain_upscale`, one run per clip and one to join them; an enlarger per frame would treat each clip apart.
   - **Cut only where the story cuts**: another place, another time, another view. The shot after the cut starts from the still or a close crop of it, and is one take again. When the still does not show the new view, make the shot from the pictures of its people, place and things as references. A clip that only goes on from the last one has to invent the way: there a pot turned around to pour and back again.
   - **Build the still from the place.** First the place, empty, its furniture whole in the frame; then the person in it; then the product. One crew added the woman to a close-up of the pot: her body grew out of the table, nobody in the crew saw it, and the film could not go to a client. Look at it at full size: where the body meets the table and the chair, what stands in front of what.
   - **A last picture only for an exact end**, such as a box that stops with its label to us. Make it in one edit of the still and say who the person stays, and what moves: eyes, head, shoulders, the free hand. "Keep her face exactly the same" froze a whole film. Check it like the still: a last picture with the spout on the wrong side forces the pot to turn. Show the user these pictures before any clip is made.
   - **Small takes, then enlarge.** Judge the movement on takes of 864 x 480. After two takes the lead decides, not the maker. A program that writes down speech is no judge of a spoken line: somebody listens. Then make the chosen take again at its final size, 1344 x 768 with the same seed and words, when a face matters: an enlarger sharpens the face of a small take but does not draw it again. Show the face large in the still: a quarter larger made a clearer face at no cost.
   - **The still makes the action possible.** A video model bends the product to reach the goal: with the cup on the wrong side the teapot grew a second spout. Place things so that the action works as they are: the cup on the side of the spout, the free hand at the handle.
   - **Count the parts of the product** in every shot, once a second, against its own picture, before the next shot starts from it. The next shot copies the fault, and "the same teapot" is easily believed.
4. **Phase 4: one finished piece.** The motion creative joins picture and sound into one file. It ends, it is not cut: the last word is over a second before the end, and the music has come to rest. The sound of an action starts and stops with it: compare the first and the last frame of the stream, the step, the touch with the sound, and cut the rest. The sound creative checks the sound, the lead opens the file and looks. Hand over the mix and the finished film with `crew.mjs deliver`, measure the film with `film-sync.mjs` of the Skill `audiovisual-review`, write who listened into the sheet, then run `crew.mjs check --done`.

| Transition | Gate evidence and success criteria |
|---|---|
| Phase 1 -> 2 | The theme is one sentence; the screens follow each other without a gap and end with the film |
| Phase 2 -> 3 | `crew.mjs check` exits 0: every order is complete, one model runtime or a reason, the user's yes where one is needed |
| Phase 3 -> 4 | Every ordered file is there and its maker has looked at it or listened to it |
| Phase 4 -> the user | `crew.mjs check --done` exits 0: one film, with sound, of the agreed length |

Rollback protocol: a fault goes back to the craft that made the part, with its screen and second. A changed screen changes its orders: correct the sheet first, run the check again, then make again only what it prints as AGAIN. Keep the earlier files.

**Team mode and relay mode use the same sheet.** In team mode the motion creative sends the table of tools to the peers, and they answer it and each other. In relay mode the lead puts the order into each brief and carries the answers. One writer for each part: the copy owner the theme, the motion creative screens and orders, the lead tools and decisions. When nobody else can write the file, the lead writes what they said.

## Code & Config Exemplars
Run these from the project folder; `<skill>` is the folder of this Skill.

```text
node "<skill>/scripts/crew.mjs" new --job "15-second film for our teapot" --seconds 15 --crafts video,music --size 1080x1080 --where "Instagram" --language English
node "<skill>/scripts/crew.mjs" lanes --write
node "<skill>/scripts/crew.mjs" check
node "<skill>/scripts/crew.mjs" orders --for "sound designer"
node "<skill>/scripts/crew.mjs" deliver --order voice --file media/voice.wav --times w1=0.5-3.9,w2=5.3-9
node "<skill>/scripts/crew.mjs" deliver --mix media/mix.wav --stems vo=media/voice.wav,music=media/music.wav --lufs -16.1 --peak -1.4
node "<skill>/scripts/crew.mjs" deliver --final media/film.mp4
node "<skill>/scripts/crew.mjs" check --done
```

The crafts are `picture`, `video`, `music`, `effects`, `voice` and `3d`. `new` lays out every field, so fill the file in and change no names. The lead fills in `language`, `where` (where it is shown, and to whom), `format` and `loudness`: they hold for everybody. The check names a field that nobody reads. Several files of one order are a list in `file`. The sound creative may add `tempo`, and a screen `crosses`: why people changed sides. In "tools", `kind` is `model`, `code`, `service` or `supplied`. A filled sheet: [the worked example](examples/worked-example.md).

Where the page of a craft helps: the peer map `references/creative-peers.md` of the Skill `audiovisual-review` (who can make what), and `references/coded-music.md` of the Skill `audio-generation` (music composed in code). For a person, product or place that stays the same over several shots, the workflow `video_h3_next_shot_same_people` in the index of `creative-tech-triage`. For a short animated story with characters (several shots with the same figures, a drawn, clay, paper, toy or print look), the Skill `story-animation`: its look and its pictures for each screen come before any clip, and the screens of this sheet are its shots. When one of them is not installed, go on without it.

## Edge Cases & Error Recovery
- **A craft that this team does not have.** Keep its order and write in `left` who could make it (it then needs no other field), for example "no sound creative here; the digital-agency Bundle has one". The lead tells the user before production and writes the choice into `told`; the end then says "Finished without voice". Do not fake the part.
- **An older sheet** (`crew-sheet/1`) still opens and passes as before. The check says what it lacks.
- **`creative-tech-triage` is not installed.** `lanes` says so. Each owner takes the route of its own Skills and writes it into "tools".
- **ComfyUI does not answer.** The user starts it. Nothing counts as ready until it answers. The sheet of `system-specs` looks for a folder and can say "not found" while ComfyUI runs: believe `lanes`, which asks the program itself.
- **A piece without people.** Leave `cast` and every `stage` empty; the check then asks nothing about people. The same holds for `places` and `things` when nothing returns.
- **A clip without words.** Video models can put speech into it. Say for every second who is silent. A clip that copies moves talks whatever you write: give it its own sound. Somebody must listen.
- **Effects.** Order few, and quiet. Code makes good ticks, clinks and chimes. Water, steam, wind and bubbles made in code are noise and are heard as a hiss; the sound of the video clip itself has the real ones, at the right time. A drawn film does without them.
- **The detailed film workflow.** Where `workflow-agency-motion-production` is installed it takes the approved sheet as its storyboard and its sound hand-over; it does not ask the same questions again.
- **Nobody is there to answer.** The lead decides within what the request allows and writes the decisions down. It never answers for the user on a download, a cost or a licence, and no brief allows an install that the user ruled out, however small.

Anti-patterns: music ordered as "a gentle bed" or as one held tone; a clip handed over with the sound beside it; a sheet written after the work; a second model runtime because one creative knows it better.

## Verification Checklist
- [ ] The sheet was checked before the first file was produced, and the check exited 0.
- [ ] Every part of the finished piece comes from the order that asked for it.
- [ ] The product has the right number of parts, on the right side, in every shot.
- [ ] Each person has the same face, the same clothes and their side in every shot.
- [ ] The music changes where the picture changes, and its height is on the screen that was named.
- [ ] In a film with a voice, the user heard a take before the picture was timed, or declined to listen.
- [ ] Nothing is printed as AGAIN.
- [ ] The result is one file with sound, or the user chose a silent one, and `check --done` exited 0.
- [ ] The report says who looked, who listened, and what is unverified.
