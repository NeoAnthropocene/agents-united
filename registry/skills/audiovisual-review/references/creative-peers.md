# Creative peers: who makes which asset, and how to ask for one

The digital-agency creatives are four roles: the creative designer (Jamileh, images), the motion designer (video and animation), the sound designer (speech, music and effects) and the 3D designer (Arda, meshes and renders; installed with the `agency-3d-production` Bundle). Each one reads this page to know what the others can make, from which inputs, and how to ask for it. The lead (Chris) reads it to route a request to its owner. Your own role text keeps your ownership, safety and report rules; this page adds no permission.

## Capability map

| Owner | Makes | From which inputs | Local routes (option A in `creative-tech-triage`) | Other routes |
|---|---|---|---|---|
| Creative designer | Stills, ad creatives and layouts in every aspect ratio, brand tokens, SVG, HTML and CSS specifications, image edits, control images | The approved brief and copy, brand assets and tokens, a source image for an edit, a colour-region or depth image for a controlled image | `image`, `image-edit`, `image-control`, on stable-diffusion.cpp, ComfyUI or mflux (`image-control` on ComfyUI only); the designer runs the picked entry with her guarded shell | B: the image server; C: illustration style Skills; D: art drawn in code (SVG, HTML, shaders) with `coded-art-production`, which can hand the motion designer a shader that draws the same frames in a film |
| Motion designer | Storyboards, the shared timeline and its fingerprint, editable animation, video clips, generated footage, the Motion event sidecar, the final mux and export | The approved storyboard, copy and timing, stills from the creative designer, meshes and renders from the 3D designer, the sound master, stems and cues | `text-to-video`, `image-to-video` (from a still), `video-with-audio` (its sound is source audio for the sound designer, not the mix), on stable-diffusion.cpp or ComfyUI | B: video services; C: composed motion; D: native motion graphics or Remotion |
| Sound designer | Narration and speech, music with or without vocals, covers, sound effects, voice isolation, transcription, the mix, master, aligned stems, cue sheet and audio manifest | Approved words and lyrics from the copy owner, the timeline fingerprint and the Motion event sidecar for picture-bound effects, a recording to isolate or transcribe, an own or public-domain recording for a cover | `music`, `music-vocals`, `music-cover`, `sfx`, `speech`, `isolation`, `transcription`, on ComfyUI or audio.cpp (`music-cover` on ComfyUI only; `speech`, `isolation` and `transcription` on audio.cpp only) | B: speech and music services; C: music and effects Skills; D: the bundled helpers |
| 3D designer | GLB meshes, refined meshes and textures, a Three.js viewer, PNG renders and proofs, a blockout for a motion shot | A text brief, a reference photo for a realistic shape, several pictures of one object for a mesh from views, an existing mesh and pictures of it for refining or texturing, the destination's budgets and the renderer | `3d-realistic` (one photo to a mesh), on trellis.cpp or the Python tier; on ComfyUI, `3d-from-views` (several pictures of one object to a coarse mesh, Pixal3D), `3d-refine` (detail added to an existing mesh, Direct3D-V3) and `3d-texture` (colour and material textures for an existing mesh from pictures of it, UltraTex: its weights are under a non-commercial licence, so personal use only) | C: image to Three.js; D: a coded Three.js scene |

A local route is offered only after `creative-tech-triage` has run for it (by its owner) and the lead has asked the user; it needs the consents in that Skill's asking journey. Asking a peer for an asset never picks its route: the owner picks the models, the user picks the option.

## Order of dependencies

Ask for an asset only after its inputs exist, and pass them as fixed inputs:

1. Words first: approved copy and lyrics come from the copy owner before any speech, song, caption or text in a frame.
2. Still, then motion, then sound: an approved still goes to `image-to-video`; scratch narration from the sound designer may come before the timing approval; the timing approval fixes the timeline; final sound works against that timeline fingerprint and, for picture-bound effects, the Motion event sidecar.
3. Mesh, then render, then motion: a reference photo or brief gives the mesh, the mesh gives the renders, the renders or the scene go to the motion composition, and sound follows the timeline as above.
4. A render can feed an image: a PNG render from the 3D designer can be the reference image from which `image-control` takes its colour regions and depth.
5. Transcription feeds captions: the sound designer's transcript goes to the motion designer for captions, checked against the approved copy.

A change upstream invalidates what was made from it: a new still, mesh, render or timeline needs a fresh hand-over downstream, never a relabelled old one.

## Asking a peer for an asset

**Relay mode is the default.** Put the request in your report and let the lead route it:

- When you need a peer to produce an asset, write a `delegate` entry under `Requests for the lead` where your role text defines that section, otherwise the same fields under `Open items`: the specialist type that owns the asset in the map, the objective (the asset, its use, and the paths of the inputs you supply), and the acceptance evidence (the hand-over record below).
- A question about an asset, not work (its path, its format, whether it exists), goes under `Open items`.
- The lead decides it as its own act, inside the accepted plan, and returns the peer's hand-over to you as the answer. Go on from your stated assumption while you wait, for example a placeholder at the right size and length.

**Team mode only when your brief names the peer.** Then, when that peer is actually reachable, ask it directly with your host's peer-messaging tool, inside the limits your peers section already sets: at most two exchanges per pair and one directed question per peer per planning round. One request and its reply is one exchange. A direct exchange coordinates the work and may pass a working file; the formal delivery of an asset still goes to the lead in the owner's report. Ask only for an asset inside the peer's accepted scope; a new asset outside the accepted plan goes to the lead as a `delegate` entry. Do not wait for the reply.

Do not make a peer's asset type as a deliverable yourself unless your brief gives it to you; your own proof frames, contact sheets, scratch material and references stay yours. Brand approval, copy, rights review and QA stay with their owners.

## The hand-over record

Every asset handed to a peer or to the lead carries:

- **Path**: relative to the project folder, and the revision.
- **Format**: file type and the measured properties: pixel size and colour profile for an image; container, codec, size, frame rate, duration and frame range for video; sample rate, bit depth, channels and measured loudness for audio; units, up axis, triangle count and texture sizes for a mesh.
- **Rights and provenance**: the source (supplied, licensed, made here or generated), the model or provider and its version or pin, local or service, the licence actually read, the intended use, and **unverified** for anything not read. A hand-over never upgrades a rights record.
- **Fingerprints for motion**: for anything bound to the film, the canonical timeline fingerprint, the scene and frame range, and the source hashes; for picture-bound sound, the Motion event sidecar it was checked against.
- **What was checked**: viewed, listened to or measured, and what is still unverified.

Leave out a field that does not apply (standalone audio has no timeline fingerprint). A role with no shell hands over without a hash; the receiver or the lead computes and records it.
