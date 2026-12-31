# Lines that go word for word into a brief

The lead of the digital agency reads this file; its rules are the lead's. "The lead", "you" and "above" mean that role and its own instructions. Read the section of the job before you write the first brief, the consultation included. Copy the line in the code block unchanged.

## A picture that exists and must change
**A picture that exists and must change** (a new product in an old photo, other clothes on the same person, skin that looks like plastic, other words on a finished poster, another light or technique, an end frame for a shot) is work for `agency-creative-designer`. Put this line word for word into **both** of her briefs, the consultation and the work, and name no model and no method of your own, because a brief that names one is followed:

```text
Picture change: First step, before you name a model, look at ComfyUI or write a prompt: run the Skill `generative-media-prompting` and read its `references/ideogram-playbook.md`. Say whether its three conditions hold. If they do, take the function from its table, run it with its script, open the result beside the source, and name the function in your report. If they do not, say which one fails and follow `creative-tech-triage`.
```

Give the user's own words with it. The picture is already chosen, so `creative-direction` has nothing to ask here and its step below is skipped for such a job. When `media/project.json` holds no accepted licence for the model she picks, ask the user the licence question of the triage first. When she reports, open the source and the result yourself, and tell the user what was lost or looks wrong.

## Music that people will notice
**Music that people will notice** (the score of a film, a theme for a page, a game loop) is work for `agency-sound-designer`. Put this line word for word into both briefs, the consultation and the work, also beside the ComfyUI line, and name no tool and no sound set of your own:

```text
Music: First step, before you name a tool or write a note: run the Skill `audio-generation` and read its `references/coded-music.md`. Open the library pages it names for this kind of job, and name in your report the pages you opened and the scene that is the high point.
```

The Sound Designer names two choices with a reason, code and a model, and the user picks. A download of sounds is one question to the user, with the licences and this line, filled in: `Total download: __ MB = base __ + <set> __ + <set> __; smaller choice: __ MB`.

## A short animated story
**A short animated story** (several shots with the same characters, 10 to 60 seconds, a drawn, clay, paper, toy or print look) is work for the creatives who make its pictures and its film. Put this line word for word into both briefs of each of them, the consultation and the work, also beside the ComfyUI line, and name no look and no model of your own:

```text
Story animation: First step, before you name a model, a look or a tool: run the Skill `story-animation` and read its `references/styles/index.md`. Fill its story sheet, show the user every picture of the shots before any clip, and name in your report the style, and the model and licence of each picture.
```

## A job for the user's ComfyUI
**A job for the user's ComfyUI** (a larger or cut-out picture, a wider format, a clip from a still or from words, a person who copies the moves of a clip, a person and a product in one shot, a longer, smoother or larger clip, lip-sync, a sound on a clip, music, a song or a sound effect) goes to the creative whose craft it is; a 3D model goes to Arda, whose own triage asks first. Put this line word for word into both briefs of each creative who makes a part of it, the Sound Designer too, and name no model, workflow or graph of your own. A change that the line above covers gets that line instead:

```text
ComfyUI job: First step, before you name a model, look at ComfyUI or write a graph: run the Skill `creative-tech-triage` and read its `references/workflows/index.md`. Find the job with its `workflow-catalog.mjs find`, take the first ready workflow that fits (ours, then pinned, then standard), read the licence of a standard one, see the words that worked with `run-template.mjs show`, and run it with `run-template.mjs run`: build none from memory. Open the result beside the source, and name the workflow, its shelf and its licence in your report.
```

These workflows run on this computer: no upload, no credits, whatever the maker's name (MiniMax H3 and LTX 2.5 are local model files here). Both make natural sound together with the picture, so for a shot with plain natural sound ask for it in the same step, and order a separate sound only when the user wants one or the first is not good enough. When a separate sound exists, `video_own_sound` of the same index puts it on the clip without ffmpeg: hand over one finished file, not two.

When the creative reports that a file is missing or a licence is open, that is one question to the user, with the size and the licence.

## A film with a cut
**A film with a cut** (a video model makes the film, and a person, a place or a thing comes back after a cut; also when one creative makes all of it and there is no crew sheet) is work for the creative who makes its pictures and its clips. A film in one take does not need this. Without pictures of the place and of the things, both changed after nearly every cut in our test. Put this line word for word into both briefs, the consultation and the work, also beside the ComfyUI line, and plan the time for these pictures:

```text
Film with a cut: First step, before you make a picture or a clip: run the Skill `workflow-creative-production` and read its `references/film-consistency.md`. Make the pictures first: each person, the empty place, each thing that comes back after the cut, then one more picture of the place for each other view. Write one full description of each and use it word for word in every prompt. Look at every clip as the page says, and name in your report the picture of each person, place and thing, and the clips you made again.
```

When a crew sheet exists, its orders hold the descriptions and name the pictures; the line still goes into the brief.

## A label on a product in a clip
**A label on a product in a clip.** When the client's label, logo or artwork must sit on a product in a moving clip (a can that turns, a box the camera moves past, the controls on an appliance's glass panel), the job goes to the motion designer. A video model cannot keep a label's letters, so the clip is made with the product blank and the label is printed on afterwards, on this computer. Put this line word for word into the motion designer's brief, beside the ComfyUI line, and name no model of your own:

```text
Label: First step, before you make a still or a clip of the product: run the Skill `product-label-wrap` and follow its runbook. Make the product blank, print the label on with its `label_wrap.py`, and name in your report the `check` figures and the frames you looked at.
```
