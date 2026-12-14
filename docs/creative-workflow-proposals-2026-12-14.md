# Creative workflows for the digital agency: a proposal

Status: the maintainer chose workflows 1 and 2 on 2026-12-14. Workflow 1 is built as the `workflow-agency-image-production` Skill and workflow 2 as the stage cards of `workflow-agency-3d-production` (branch `plan-053/workflow-3d-stages`). Workflows 3 to 5 are not built.
Date: 2026-12-14. Read against `dev` at `48db267f` plus the two open pull requests NeoAnthropocene/agents-united#390 (3D lane) and NeoAnthropocene/agents-united#391 (designer route texts).

## What this proposes, in one paragraph

Five workflows, one per real job, each built from small **stages**. A stage is one triage need run on one tool, with fixed inputs, a fixed output file and one check. The image, video, sound and 3D designers then stop searching: the stage card names the tool, the template or command, and what goes to the next role. My recommendation is to build them in this order: **(1) the image chain, (2) the 3D chain, (3) the sound package, (4) the still-to-clip shot, (5) the footage clean-up**. The first two rest on the most pilot evidence and feed the others.

## Ground rules this proposal keeps

- **Every tool-to-need line comes from `creative-tech-triage`**: the four stacks, their generated pages, the guides `image.md`, `video.md`, `3d.md`, `3d-refine.md`, `3d-texture.md`, `helpers.md`, the runtime cards and the shipped 3D workflows, and `NEEDS_BY_MODALITY` in `scripts/lib.mjs`.
- **The triage still decides.** A stage card says which need to ask for; the triage fits it to the machine and prints options A to D; the lead asks the user word for word. No stage installs or downloads before the pick and the consents.
- **Verified** below means one pilot passed on one machine class. Today every pilot is on **one 16 GB NVIDIA card on Windows** (`nvidia-16gb`). Everything else is **unverified**, and the stage card must say so.
- **Licences travel with the stage.** Several routes are personal use only. The proposal names them; the triage prints the exact line.
- **Hand-offs between roles** use the shared capability map and asset-request protocol that the session [Creative agents know each other and trade assets](#local_736ea098-4b6a-4610-ad2e-89910f548aa4) is adding. That work had nothing on its branch when I read it (2026-12-14, 16:30 UTC), so this proposal only names where a hand-off happens and does not define its format.

## Which tool for which need

Option letters are the triage's: **A** open models on this computer, **B** connected services, **C** external Skills, **D** native coding.
"Pilot" means a recorded pilot on `nvidia-16gb`; "none" means unverified everywhere.

### Image (`image`, `image-edit`, `image-control`)

| Need | First choice (A) | Other A routes | Pilot | Licence notes | B / C / D |
|---|---|---|---|---|---|
| `image` (a still from text) | Z-Image Turbo in ComfyUI (`image_z_image_turbo_int8.json`) | Z-Image Turbo on stable-diffusion.cpp; MOSS Image, Qwen-Image 2.1, Ideogram 4.6, FLUX 3 klein in ComfyUI; mflux Z-Image Turbo on Apple silicon (64 GB and up) | ComfyUI entries: pilot 2026-12-12. stable-diffusion.cpp and mflux: none | Qwen-Image 2.1 non-commercial; Ideogram 4.6 and FLUX 3 klein conditional | B image-gen server or Comfy Cloud; C illustration Skills; D SVG and CSS art |
| `image-edit` (an edit of a supplied picture) | FLUX.2 klein 4B on stable-diffusion.cpp (`-r`), the default editor the triage prints first | MOSS-Image edit in ComfyUI (`image_moss_image_edit.json`); Qwen-Image 2.1, Ideogram 4.6, FLUX 3 klein edits in ComfyUI; mflux FLUX.2 klein 4B (32 GB and up) | ComfyUI: pilot 2026-12-12. Others: none | as above | B image-gen server |
| `image-control` (from a photo's colour regions and depth) | MOSS-Image colour and depth control in ComfyUI (`image_moss_image_color_depth_control.json`); the template makes the depth itself with MoGe 3 | none | pilot 2026-12-12, depth only (the colour map input was not tried) | **personal use only** (MoGe 3 is CC BY-NC-SA) | none |
| Helper: cut-out | BiRefNet v2 in ComfyUI (core nodes) | BiRefNet v1; WeVisOne-VL (cut out what you name); RMBG-3.0 (personal only) | BiRefNet v2, v2-lite, v1 and WeVisOne-VL 2B: pilot 2026-12-11 | v2 and v2-lite under the DINOv3 License (accepted once); v1 MIT; WeVisOne-VL Apache-2.0 | |
| Helper: upscale | SeedVR2 in ComfyUI; Kandinsky ImageSR 2.0 (12 GB and up, custom node) | SeedVR2 on stable-diffusion.cpp when ComfyUI is not found (experimental) | Kandinsky: pilot 2026-12-07 to 12-10. SeedVR2: none | SeedVR2 Apache-2.0; Kandinsky MIT | |
| Helper: depth | Depth Anything 3 in ComfyUI | MoGe 2 and 3 (depth and normals, personal only) | none | Apache-2.0; MoGe CC BY-NC-SA | |

The order follows the stack's route order: ComfyUI first when the user prefers it, then stable-diffusion.cpp, then mflux. Which of them the triage actually offers depends on the machine.

### Video (`text-to-video`, `image-to-video`, `video-with-audio`)

| Need | First choice (A) | Other A routes | Pilot | Licence notes | B / C / D |
|---|---|---|---|---|---|
| `image-to-video` | Wan 2.2 TI2V-5B in ComfyUI (`video_wan2_2_5B_ti2v.json`, tiled decode) | Wan 2.2 A14B I2V on stable-diffusion.cpp (24 GB cards); MiniMax H3 I2V in ComfyUI (alternative only) | Wan 5B: capped runs on a 16 GB card held to 8 GB, not a real 8 GB card. H3: pilot 2026-12-10 for **text** to video only | Wan Apache-2.0. H3 conditional, and hidden for projects made in the EU, UK, Korea or USA | B Higgsfield, Kling, Comfy Cloud; C composed video Skills; D native motion |
| `text-to-video` | same Wan 5B entry | Wan 2.2 A14B, Wan 2.1 1.3B on stable-diffusion.cpp; MiniMax H3 T2V | as above | as above | as above |
| `video-with-audio` | LTX-2.5 in ComfyUI (`video_ltx2_5_i2v.json` or `_t2v.json`) | LTX-2.5 dev on stable-diffusion.cpp (experimental) | none | conditional; Hugging Face sign-in to the maker's page | B Comfy Cloud |

FastMetal (Wan on Apple silicon) is held and not offered.

### Sound (`speech`, `music`, `music-vocals`, `sfx`, `isolation`, `transcription`, `music-cover`)

| Need | First choice (A) | Other A routes | Pilot | Licence notes | B / C / D |
|---|---|---|---|---|---|
| `speech` (narration) | Kokoro 82M on audio.cpp | none | none | Apache-2.0 | B ElevenLabs, Fish Audio |
| `music` (a bed) | Stable Audio 3 Medium in ComfyUI (`audio_stable_audio_3_medium.json`) when ComfyUI is found | MiniMax Music 3 or YuE2 3B in ComfyUI; Stable Audio 3 Small on audio.cpp | Stable Audio 3 Medium 2026-12-13, MiniMax Music 3 and YuE2 2026-12-12. audio.cpp: none | Stable Audio and MiniMax conditional; YuE2 personal only | B ElevenLabs; C music-production; D the Bundle's `compose-bed.mjs` |
| `music-vocals` | MiniMax Music 3 in ComfyUI | YuE2 3B in ComfyUI; ACE-Step 1.5 Turbo on audio.cpp | ComfyUI: pilot. ACE-Step: none | ACE-Step MIT | |
| `sfx` | Stable Audio 3 Medium in ComfyUI | Stable Audio 3 Small on audio.cpp | Medium: pilot 2026-12-13 | conditional | B ElevenLabs; C sound-effects; D the Bundle's `synthesize.mjs` |
| `isolation` (clean a recorded voice) | Voice Isolator v1 on audio.cpp | none | none | Apache-2.0 | B ElevenLabs |
| `transcription` (marks and captions) | Parakeet-TDT 0.6B v3, Qwen3-ASR or Phonon-2 on audio.cpp, by language | | none | CC BY 4.0 or Apache-2.0 | |
| `music-cover` | YuE2 3B cover in ComfyUI | none | pilot 2026-12-12 | personal only | |

Mixing and mastering are not a triage need: they stay with `audio-post-production` and its helpers.

### 3D (`3d-scene`, `3d-from-image`, `3d-realistic`, `3d-from-views`, `3d-refine`, `3d-texture`)

| Need | Route | Pilot | Licence notes |
|---|---|---|---|
| `3d-scene` (from a written brief) | D only: Three.js (`threejs-scene-production`) | n/a | |
| `3d-from-image` (a coded model from a reference) | C `img2threejs` and D | n/a | |
| `3d-realistic` (a mesh from one photo) | A: TRELLIS.2 on trellis.cpp (`fetch-stack` then `convert-stack`; no Mac build), or TripoSG in the Python tier | TripoSG: pilot 2026-12-11. TRELLIS.2: none | TRELLIS.2 MIT. TripoSG: MIT code, but `3d.md` limits it: never in the EU, UK or South Korea; the compile way personal only; a licence above 1 million monthly users |
| `3d-from-views` (a coarse mesh from two to four pictures) | A: Pixal3D in ComfyUI, shipped `workflows/3d_pixal3d_front_back.json` | pilot 2026-12-14 | MIT (image encoder under the DINOv3 licence) |
| `3d-refine` (more detail on a mesh) | A: Direct3D-V3 in ComfyUI, shipped `3d_direct3d_v3_refine_front_back.json` or `_four_views.json`; version 1.1 waits for its ComfyUI release | pilot 2026-12-14 (1.1 on a development build) | MIT |
| `3d-texture` (colour and material maps) | A: UltraTex in ComfyUI, shipped `3d_ultratex_views.json` or `3d_ultratex_one_image.json` | pilot 2026-12-14 | **personal use only**; company work gets no option A |

Blender and option B services stay out of the 3D stack. The 3D designer is in the optional `agency-3d-production` Bundle, not in `digital-agency` itself; Chris consults Arda when that Bundle is installed.

## How a ComfyUI stage runs in practice

The same five steps for every ComfyUI entry, from the guides:

1. The specialist runs `node "<triage>/scripts/triage.mjs" options --sheet <sheet> --stack <triage>/references/stacks/<modality>.json --need <need> --use personal|company ...` and returns the `ask-user` block. The lead asks it word for word.
2. After the pick and each consent: `node "<triage>/scripts/fetch-stack.mjs" --stack <stack> --project <project> --entry <entry id> --package <package id>`. Files land in `media/models/<modality>/` in ComfyUI's own folder names.
3. The user registers that folder as an extra model path of their ComfyUI (once per project).
4. The job runs the named template or shipped workflow: by hand in ComfyUI, or through `comfy-mcp` when the user opted into it (`mcp-setup/references/comfy-local.md`; its download and install tools stay denied).
5. The output is copied into the project, looked at, and recorded in the provenance file or shot sheet with the ComfyUI version.

A stable-diffusion.cpp, audio.cpp, trellis.cpp or mflux stage differs only at step 4: it runs the runtime's command from its runtime card (for example `sd-cli --diffusion-model ... --llm ... --vae ...`), with no model-path registration.

**Who presses the button.** The creative designer runs no local jobs: her native Claude role has no shell, and `image-creation/references/local-rung.md` gives the shell to the lead (her older registry agent file still lists `run_command`, a mismatch to tidy). So the lead runs her image stages. The motion, sound and 3D designers hold a shell and run their own.

## The five workflows

Each one follows the shape of the existing workflow Skills (`workflow-agency-motion-production`, `workflow-agency-3d-production`): Phase 0 consult, Phase 1 accept and save, production phases, then review and hand-off, with a gate table and an `evals/evals.json` of prepared-not-run cases.

### 1. Product hero still, then an edit, then a control-guided variant

- **Owner:** the creative designer (Jamileh). The lead runs the local stages.
- **Peers:** Kaan (copy zone and claims), Compliance (labels and rights), Motion or Arda when the still is their input.
- **Job:** one hero still for a placement, one instruction edit of it (another colourway, a background swap), a variant that keeps its layout through colour and depth, then a cut-out and an upscale for delivery.

| Stage | Need | Tool (first choice) | Input | Output |
|---|---|---|---|---|
| 1 Hero | `image` | Z-Image Turbo in ComfyUI, or on stable-diffusion.cpp | prompt, integer seed, placement size (1K) | `media/assets/<name>.png` and `.provenance.json` |
| 2 Edit | `image-edit` | FLUX.2 klein 4B on stable-diffusion.cpp (the triage's first), or MOSS-Image edit in ComfyUI (the only piloted edit route) | stage 1 file plus the edit instruction | a new file, never an overwrite |
| 3 Variant | `image-control` | MOSS-Image colour and depth control in ComfyUI, the template as shipped (it makes the depth map itself) | stage 1 or 2 file, region prompts | variant file |
| 4 Cut-out | helper | BiRefNet v2 in ComfyUI | any stage file | transparent PNG |
| 5 Upscale | helper | SeedVR2 or Kandinsky ImageSR in ComfyUI | the chosen file | the delivery file at 2K or above |

- **Gates:** the go-ahead card before stage 1 names how many images; the two-regeneration cap per asset holds across stages; stage 3 needs the personal-use answer; every file gets its provenance record before it moves on.
- **Verified:** the ComfyUI image entries, BiRefNet and Kandinsky have one pilot each on `nvidia-16gb`. **Unverified:** a colour map as a control input, SeedVR2, every stable-diffusion.cpp and mflux route, and the whole chain as one job. Depth Anything 3 is not a stage: the control template makes its own depth, and feeding it another depth map is untested.
- **What is new:** each single step exists somewhere: the local rung and provenance in `image-creation`, the edit and upscale prompt modes in `generative-media-prompting`, the cut-out and upscale helpers in `creative-tech-triage/references/helpers.md`, and `image-creation/scripts/image-check.mjs` for the saved files. Nothing chains them into one job with one go-ahead, the image Skills do not route the helpers, and no workflow Skill covers image production.
- **Size:** medium. A new `workflow-agency-image-production` Skill with five stage cards, the gate table and about five evals; no new script.
- **Gap to decide:** stage 3 is personal use only. For company work the chain is hero, edit, cut-out and upscale.

### 2. 3D: a mesh from pictures, refined, textured and rendered for motion

- **Owner:** the 3D designer (Arda).
- **Peers:** the creative designer (front, back and side pictures), Motion (timeline and composition).
- **Job:** pictures of one object from several sides become a coarse mesh, a refined mesh, a textured GLB, then a turntable frame sequence on Motion's timeline.

| Stage | Need | Tool | Input | Output |
|---|---|---|---|---|
| 0 Views | `image-edit` (asked of Creative) | the creative designer's `image-edit` route, picked by her triage | the front picture | back and side pictures, same pose, plain background |
| 1 Coarse mesh | `3d-from-views` | Pixal3D, `3d_pixal3d_front_back.json` | front and back pictures | GLB, about 700,000 triangles |
| 2 Refine | `3d-refine` | Direct3D-V3, `3d_direct3d_v3_refine_front_back.json` | stage 1 mesh, front and back **normal maps** | denser untextured GLB |
| 3 Texture | `3d-texture` | UltraTex, `3d_ultratex_views.json` | stage 2 mesh, front, back and side pictures | GLB with albedo, metallic and roughness maps |
| 4 Check | | `3d-asset-review` (inspect-glb) | stage 3 GLB | report |
| 5 Render | | `threejs-scene-production/scripts/render-three.mjs --asset <glb> --fps <fps> --frame-count <n> --rotation <rad/s>` | stage 3 GLB, Motion's frame range | frame sequence and receipt |
| 6 Hand-off | | `shot-handoff.mjs capture --timeline ... --render ... --scene <id>` | receipt and timeline | shot record bound to the timeline fingerprint |

- **Gates:** one option A card for stages 1 to 3 (the triage already shows them together); the company answer before stage 3; the timeline fingerprint before stage 5; a changed timeline reopens stages 5 and 6 only.
- **Verified:** stages 1 to 3 ran in order on `nvidia-16gb` on 2026-12-14 (Pixal3D 42 to 44 s, refine 448 s with Direct3D-V3 1.1 on a ComfyUI development build, texture about 1 minute). The maintainer has not yet judged those meshes, and the run was the lead's, so "ran" is not "accepted". **Unverified:** stage 0 as a reliable way to make matching side pictures, the render and hand-off helpers on a ComfyUI mesh, any other card, Linux.
- **What is new:** `workflow-agency-3d-production` (after #390) already names the four needs, the guides and the order from-views, refine, texture on one option A card, and its Phase 3 binds Motion's timeline fingerprint. Its Phase 2 is two short sentences: it says nothing about how each stage runs, the side pictures from Creative, or the turntable through `render-three.mjs` and `shot-handoff.mjs`. The proposal fills Phase 2 with these stage cards.
- **Size:** medium. A rewrite of Phase 2 and Phase 3 of the existing Skill, two stage references, about four evals.
- **Two gaps to decide:**
  - **The normal maps for stage 2.** The guide says they are a separate image step; the maker's own tool (Qwen-Image 2.1) is non-commercial and MoGe is personal only. For company work no local route makes them today; the colour picture as the front image was not tried.
  - **Texture for company work.** UltraTex is personal only, so a company job ends untextured at stage 2, or goes back to route C or D.

### 3. Narration plus a music bed plus effects, mastered

- **Owner:** the sound designer.
- **Peers:** Kaan (exact words, pronunciation), Motion (frames and picture events), Chris (voice consent, route).
- **Job:** a narrated piece with a bed and effects, finished to the saved loudness preset (default -16 LUFS, at most -1 dBTP), with aligned stems and captions.

| Stage | Need | Tool | Input | Output |
|---|---|---|---|---|
| 1 Narration | `speech` | Kokoro 82M on audio.cpp; or a recorded take | approved exact words | WAV per line |
| 1b Clean take | `isolation` | Voice Isolator on audio.cpp | a recorded take | cleaned WAV, original kept |
| 2 Bed | `music` | Stable Audio 3 Medium in ComfyUI (`audio_stable_audio_3_medium.json`) | prompt, length from the timeline | WAV |
| 3 Effects | `sfx` | Stable Audio 3 Medium in ComfyUI | one prompt per cue, picture events from Motion | one WAV per cue |
| 4 Captions | `transcription` | Parakeet-TDT, Qwen3-ASR or Phonon-2 on audio.cpp | stage 1 WAVs | proposed marks and captions, checked against the approved words |
| 5 Mix and master | | `audio-post-production` helpers | the approved cues | master WAV, aligned stems, manifest |

- **Gates:** voice consent and approved words before stage 1; the timing gate of `workflow-agency-motion-production` before stage 3; a person listens before stage 5 closes (numbers do not close it).
- **Verified:** Stable Audio 3 Medium (2026-12-13) and MiniMax Music 3 (2026-12-12, listened to by the maintainer) on `nvidia-16gb`. **Unverified:** every audio.cpp route, which means narration, isolation and transcription.
- **What is new:** every single step exists: `audio-generation` names all seven needs (after #391) and keeps `compose-bed.mjs` and `synthesize.mjs`; the Voice Isolator card covers recorded takes; `audio-post-production/scripts/mix.mjs` mixes and runs the two-pass loudness. What is missing is one stage order for the whole package, the caption stage tied to transcription and to `audiovisual-review`'s caption check, and the stage cards.
- **Size:** small to medium. Stage cards as a reference inside `workflow-agency-motion-production` (its sound-only path) rather than a new Skill, plus about three evals.
- **Note:** the narration stage rests entirely on an unpiloted runtime. A pilot of Kokoro and one transcriber on `nvidia-16gb` would move this workflow up the order.

### 4. A still to a short clip with synced sound

- **Owner:** Motion.
- **Peers:** the creative designer (the approved still), Sound (replaces or finishes the draft soundtrack), Chris (the generated-footage opt-in).
- **Job:** an approved still becomes a five-second shot, optionally with a draft soundtrack, integrated into the editable composition.

| Stage | Need | Tool | Input | Output |
|---|---|---|---|---|
| 1 Still | from workflow 1 | | the approved still and its provenance | |
| 2 Shot | `image-to-video` | Wan 2.2 TI2V-5B in ComfyUI (`video_wan2_2_5B_ti2v.json`, tiled decode) | the still, a motion prompt, a seed | clip in `media/assets/` |
| 2 alt | `video-with-audio` | LTX-2.5 in ComfyUI (`video_ltx2_5_i2v.json`) | the same | clip with a draft soundtrack |
| 3 Split | | the Bundle's media tools | the clip | picture and draft sound kept apart |
| 4 Sound | workflow 3, stage 3 or 5 | | the draft sound and picture events | the finished cue |
| 5 Integrate | | Native or Remotion | the trimmed clip and the cue | the export, reviewed in `audiovisual-review` |

- **Gates:** the footage opt-in (no spend ceiling for local); the shot sheet record per take (seed, entry, runtime or ComfyUI version, licence line); Sound decides whether the draft sound is used at all.
- **Verified:** only the Wan 5B capped runs (a 16 GB card held to 8 GB, about 4 minutes 15 seconds per clip). **Unverified:** Wan image to video in practice, LTX-2.5 on any machine, MiniMax H3 image to video.
- **What is new:** most of it exists: `local-footage.md` (#391) accepts an approved still from Creative and keeps a draft soundtrack apart for Sound, and `workflow-agency-motion-production` calls optional video generation. Missing: one stage card per engine (template, inputs, frames, seed), the still's provenance carried into the shot sheet, and an eval for the local route.
- **Size:** small. A stage reference in `workflow-agency-motion-production` and two evals.
- **Why fourth:** it is the least piloted chain and depends on workflows 1 and 3.

### 5. Clean up and caption supplied footage

- **Owner:** the sound designer, with Motion for the re-mux.
- **Peers:** Compliance (consent of the speakers).
- **Job:** a client's own recorded clip gets a cleaner voice, a transcript and burned-in or side-car captions.

| Stage | Need | Tool | Output |
|---|---|---|---|
| 0 Extract | | the Bundle's media tools | the clip's audio as WAV |
| 1 Isolate | `isolation` | Voice Isolator on audio.cpp | cleaned voice, original kept |
| 2 Transcribe | `transcription` | Parakeet-TDT, Qwen3-ASR or Phonon-2 on audio.cpp | proposed transcript and timings |
| 3 Approve | | Kaan approves the words | approved transcript |
| 4 Finish | | `audio-post-production` | mastered audio |
| 5 Captions and mux | | Native or Remotion captions, `audiovisual-review` | the delivered clip |

- **Verified:** nothing; both models are unpiloted.
- **What is new:** transcription and SRT captions exist (`audio-generation/references/local-models.md`, `native-motion-production/references/handoffs.md`). None of the agency workflows starts from supplied footage, and nothing extracts its audio or re-muxes the cleaned audio and captions.
- **Size:** small, but only worth it after an audio.cpp pilot.

## Recommended order, and why

1. **Image chain.** The best-piloted lane (six ComfyUI entries and the cut-out and upscale helpers), and it feeds workflows 2 and 4.
2. **3D chain.** Its three model stages passed in order on 2026-12-14 and the render and hand-off helpers already exist; the work is mostly joining them. Settle the two licence gaps first.
3. **Sound package.** Mostly glue around existing Skills; the bed and effects are piloted; narration waits for an audio.cpp pilot.
4. **Still to clip.** Least verified; build it after 1 and 3, so it can reuse their stage cards.
5. **Footage clean-up.** Only after an audio.cpp pilot.

**Shared groundwork, before any of them:** one stage-card format (need, entry id, runtime, template or command, inputs, output path, check, owner, verified on) used by all five, kept in each workflow's `references/`. The hand-offs between roles go through the capability map and asset-request protocol from the other session, once it lands.

## What I did not check

- I did not run any tool or template; every figure above is copied from the triage files.
- The overlap check (what already exists) was done by a routed Codex worker and checked by me; the tool facts were checked by a second worker against the stacks and guides, and its seven corrections are in. A new Skill could still overlap something outside the files read.
- The other session's capability map was not on its branch when I read it, so how the hand-offs plug into it is open.
