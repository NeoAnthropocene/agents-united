# Creative peers: who makes which asset, and how to ask for one

The digital-agency creatives are four roles: the creative designer (the designer, images), the motion designer (video and animation), the sound designer (speech, music and effects) and the 3D designer (the 3D designer, meshes and renders; installed with the `agency-3d-production` Bundle). Each one reads this page to know what the others can make, from which inputs, and how to ask for it. Read it when a brief arrives, in planning and in production, before you settle for less: a peer may already have a better answer. The frontend architect and the lead read it before they specify media. The lead (the lead) reads it to route a request to its owner. Your own role text keeps your ownership, safety and report rules; this page adds no permission.

**A piece made by two or more of these crafts starts from a crew sheet**, `media/crew.json`, where the Skill `workflow-creative-production` is installed. An order in it is a request under this page: it names the owner, the screens and the facts the owner needs. A 3D designer from another team answers an order of such a sheet in the same way and changes nothing else in it.

## Capability map

| Owner | Makes | From which inputs | Local routes (option A in `creative-tech-triage`) | Other routes |
|---|---|---|---|---|
| Creative designer | Stills, ad creatives and layouts in every aspect ratio, brand tokens, SVG, HTML and CSS specifications, coded art rendered to PNG, image edits, control images, licensed stock pictures and B-roll (`commercial-stock-sourcer`) | The approved brief and copy, brand assets and tokens, a source image for an edit, a colour-region or depth image for a controlled image | `image`, `image-edit`, `image-control`, on stable-diffusion.cpp, ComfyUI or mflux (`image-control` on ComfyUI only); the designer runs the picked entry with her guarded shell | B: the image server; C: illustration style Skills; D: art drawn in code (SVG, HTML, shaders) with `coded-art-production`, which can hand the motion designer a shader that draws the same frames in a film; in stages: edit, variant, cut-out and upscale with `workflow-agency-image-production` |
| Motion designer | Storyboards, the shared timeline and its fingerprint, editable animation, video clips, generated footage, the Motion event sidecar, the final mux and export | The approved storyboard, copy and timing, stills from the creative designer, meshes and renders from the 3D designer, the sound master, stems and cues | `text-to-video`, `image-to-video` (from a still), `video-with-audio` (its sound is source audio for the sound designer, not the mix), on stable-diffusion.cpp or ComfyUI | B: video services; C: composed motion Skills, such as HyperFrames, and shader backgrounds; D: native motion graphics. Remotion is a renderer the user picks in the plan, not a triage option |
| Sound designer | Narration and speech, music with or without vocals, covers, sound effects, voice isolation, transcription, word times, the mix, master, aligned stems, cue sheet and audio manifest | Approved words and lyrics from the copy owner, the timeline fingerprint and the Motion event sidecar for picture-bound effects, a recording to isolate or transcribe, an own or public-domain recording for a cover | `music`, `music-vocals`, `music-cover`, `sfx`, `speech`, `isolation`, `transcription`, `word-times`, on ComfyUI or audio.cpp (`music-cover` on ComfyUI only; `speech`, `isolation`, `transcription` and `word-times` on audio.cpp only) | B: speech and music services; C: music and effects Skills, some of them editable (MIDI, loops, layers) and without a model; D: the bundled helpers |
| 3D designer | GLB meshes, refined meshes and textures, a Three.js viewer, PNG renders on white or with a transparent background, proofs, a blockout for a motion shot | A text brief, a reference photo for a realistic shape, several pictures of one object for a mesh from views, an existing mesh and pictures of it for refining or texturing, the destination's budgets and the renderer | `3d-realistic` (one photo to a mesh), on trellis.cpp or the Python tier; on ComfyUI, `3d-from-views` (several pictures of one object to a coarse mesh, Pixal3D), `3d-refine` (detail added to an existing mesh, Direct3D-V3) and `3d-texture` (colour and material textures for an existing mesh from pictures of it, UltraTex: its weights are under a non-commercial licence, so a client job does not use them) | C: an editable object coded from a picture (img2threejs), ready-made licensed assets, a camera blockout, procedural surfaces; D: a coded Three.js scene |

A local route is offered only after `creative-tech-triage` has run for it (by its owner) and the lead has asked the user; it needs the consents in that Skill's asking journey. Asking a peer for an asset never picks its route: the owner picks the models, the user picks the option.

## Easy to miss

**Ask before you imitate.** When a part of your piece is another creative's craft in the map above, file the request first, also when you could make a stand-in yourself. Work on with the stand-in while you wait, mark it as one, and swap it when the asset lands. Your own version is the final one only when the owner is not available, the request was declined, or the brief asks for that look; say which in your report. "Not needed" without such a reason is a missed request.

| You need | Ask | Send with the request |
|---|---|---|
| A moving background that matches the poster: a shader drawn inside the film | Creative designer | The timeline's size and frame rate, the seconds it covers, the renderer. One source can draw both the poster and the film, so ask before the poster is drawn |
| A logo, icon or diagram as SVG, so it stays sharp and can be animated | Creative designer | Where it sits, the parts that must move as separate groups |
| A cut-out, an upscale, or a depth or colour-region picture | Creative designer | The source picture and its rights |
| A photograph, an illustration or B-roll from licensed stock | Creative designer | Subject, length or size, where it will be published |
| A texture or pattern for a mesh or a page | Creative designer | Size, whether it must repeat, the base colours |
| A solid object that must look real, such as a product, a bottle or a button, also in a still picture | 3D designer | The brief of the object, the light of your picture, its place and size in pixels, a transparent background when it lies on your picture |
| A PNG render of the product from an exact angle, also as the reference for `image-control` | 3D designer | Camera, light, size, background |
| A turning object, a camera blockout or a mesh for a shot | 3D designer | The shot's frames, the picture or brief of the object |
| A clip from an approved still, or a short composed clip (HyperFrames is one route) | Motion designer | The still, the movement, the length |
| The timeline, or the event file that effects are placed against | Motion designer | The revision you work from |
| A transcript with times for captions, or the frame of a spoken word for a movement | Sound designer | The recording, the approved words and the frame rate |
| A sound logo, an effect or a short bed for a page or a clip | Sound designer | The length, the mood, the event it belongs to |

When the unseen sides of a product matter, give the 3D designer two to four pictures of the same object: refining adds detail to a shape and does not correct a guessed back.

## Order of dependencies

Ask for an asset only after its inputs exist, and pass them as fixed inputs:

1. Words first: approved copy and lyrics come from the copy owner before any speech, song, caption or text in a frame.
2. Still, then motion, then sound: an approved still goes to `image-to-video`; scratch narration from the sound designer may come before the timing approval; the timing approval fixes the timeline; final sound works against that timeline fingerprint and, for picture-bound effects, the Motion event sidecar.
3. Mesh, then render, then motion: a reference photo or brief gives the mesh, the mesh gives the renders, the renders or the scene go to the motion composition, and sound follows the timeline as above.
4. A render can feed an image: a PNG render from the 3D designer can be the reference image from which `image-control` takes its depth; colour regions are painted separately. That route is for personal use only.
5. Transcription feeds captions: the sound designer's transcript goes to the motion designer for captions, checked against the approved copy.

A change upstream invalidates what was made from it: a new still, mesh, render or timeline needs a fresh hand-over downstream, never a relabelled old one.

## Asking a peer for an asset

**The request carries**, in both modes: the asset and its use, the format with size, length or frame range, the paths of the inputs you supply, the target path inside the project, the timeline fingerprint when it is bound to the film, and the hand-over record below as the acceptance evidence.

**Relay mode is the default.** Put the request in your report and let the lead route it:

- When you need a peer to produce an asset, write a `delegate` entry under `Requests for the lead` where your role text defines that section, otherwise the same fields under `Open items`: the specialist type that owns the asset in the map, the objective (the asset, its use, and the paths of the inputs you supply), and the acceptance evidence (the hand-over record below).
- A question about an asset, not work (its path, its format, whether it exists), goes under `Open items`.
- The lead decides it as its own act, inside the accepted plan, and returns the peer's hand-over to you as the answer. Go on from your stated assumption while you wait, for example a placeholder at the right size and length.

**Team mode only when your brief names the peer.** Then, when that peer is actually reachable, ask it directly with your host's peer-messaging tool, inside the limits your peers section already sets: at most two exchanges per pair and one directed question per peer per planning round. One request and its reply is one exchange. The owner replies to the asker with the hand-over record, and repeats it in its report to the lead. A direct exchange coordinates the work and may pass a working file; the formal delivery of an asset still goes to the lead in the owner's report. Ask only for an asset inside the peer's accepted scope; a new asset outside the accepted plan goes to the lead as a `delegate` entry. Do not wait for the reply: go on from a placeholder, and name every unanswered request in your report so that the lead keeps the route open.

**An idea outside the plan is welcome.** When a peer's asset would clearly make the work better and nobody planned it, say so once: a non-blocking `delegate` entry whose `Why` starts with "Outside the plan", with what it adds and what it needs. The lead puts it to the user. In a planning consultation, put the idea in your scope-of-work statement instead. Finish your own piece without it.

Do not make a peer's asset type as a deliverable yourself unless your brief gives it to you; your own proof frames, contact sheets, scratch material and references stay yours. Brand approval, copy, rights review and QA stay with their owners.

## The hand-over record

Every asset handed to a peer or to the lead carries:

- **Path**: relative to the project folder, and the revision.
- **Format**: file type and the measured properties: pixel size and colour profile for an image; container, codec, size, frame rate, duration and frame range for video; sample rate, bit depth, channels and measured loudness for audio; units, up axis, triangle count and texture sizes for a mesh.
- **Rights and provenance**: the source (supplied, licensed, made here or generated), the model or provider and its version or pin, local or service, the licence actually read, the intended use, and **unverified** for anything not read. A hand-over never upgrades a rights record.
- **For coded art and captions**: a shader comes with its drawing helper, its start time and the result of a render on the browser's default graphics path; a transcript comes with its language, its time format and whether it was checked against the approved copy.
- **Fingerprints for motion**: for anything bound to the film, the canonical timeline fingerprint, the scene and frame range, and the source hashes; for picture-bound sound, the Motion event sidecar it was checked against.
- **What was checked**: viewed, listened to or measured, and what is still unverified.

Leave out a field that does not apply (standalone audio has no timeline fingerprint). A role with no shell hands over without a hash; the receiver or the lead computes and records it.
