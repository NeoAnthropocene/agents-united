# 3D texture: UltraTex in ComfyUI

The `3d-texture` need paints colour and material textures onto a 3D mesh that already exists. The route is UltraTex in ComfyUI, in the [3D stack](stacks/3d.json) as one option A entry: `3d.a.ultratex.comfy`. Nothing else covers this need: option C and option D cannot texture a mesh from pictures, and no service is listed.

## What it is, and what it is not

UltraTex is a pair of LoRAs on FLUX.2 Klein 9B. It renders the mesh's normals from six sides, paints an albedo (base colour) view and a metallic and roughness view for each side, and bakes them into texture maps on the mesh's UVs. Its inputs are:
- a **mesh** that stands on Y and faces +Z, as Pixal3D and Direct3D-V3 leave it;
- a **front picture** of that object: the same object, the same pose, seen from the front;
- optionally, **pictures of the back and both sides** that the user already has.

It returns the mesh as a GLB with a 4096-pixel albedo map and metallic and roughness maps.

It does **not**:
- change the shape: a wrong pose or a missing part stays as it is (use `3d-from-views` and `3d-refine` for the shape first);
- make pictures of the other sides: the one-picture workflow paints the sides it cannot see to match the front, and the result is an invention;
- make a game-ready asset: the mesh is decimated to 700,000 faces before the bake, so plan retopology before real-time use;
- make normal or height maps: only albedo, metallic and roughness.

## When the 3D designer asks for `3d-texture`

Ask for it when a mesh exists (the user's own, or one option A made for `3d-realistic`, `3d-from-views` or `3d-refine`), a front picture of that object exists, and the brief needs the mesh in colour. A refined mesh from Direct3D-V3 is untextured geometry, so `3d-refine` is often followed by `3d-texture`.

A brief can ask for `3d-from-views`, `3d-refine` and `3d-texture` together: the triage then shows one option A card with Pixal3D, Direct3D-V3 and UltraTex, and counts the shared cut-out model once.

The licence is **non-commercial**. The triage asks whether the work is for a company. For company work UltraTex is not offered, and the card says that the licence does not allow company use.

## One picture or ready views

The stack ships two workflows. Both are the pinned template with the same three changes (see [How to run it](#how-to-run-it)).

- [workflows/3d_ultratex_one_image.json](workflows/3d_ultratex_one_image.json) takes the **front picture alone**. UltraTex paints the back, the sides, the top and the bottom to match the front. In the pilot the front was faithful, and the back and sides were plausible but invented: colours and parts that the user's own back picture did not have.
- [workflows/3d_ultratex_views.json](workflows/3d_ultratex_views.json) takes the **front, the back and both sides** that the user already has, for example pictures made earlier with another image program for a turnaround or for `3d-from-views`. UltraTex follows each picture on its side and paints only the top and the bottom. In the pilot the back and sides matched the user's pictures.

Pick the views workflow whenever pictures of the other sides exist: creators often have them already, and they are what the result should look like. Use the one-picture workflow only when the front is all there is.

The pictures for the views workflow:
- each shows the whole object in the same pose, on a plain background, at the same scale;
- they are loaded as **front view**, **back view**, **the object's own left side** and **the object's own right side**. UltraTex calls the camera at +X its "right" view, and that camera sees the object's own left side; the workflow's titles already say which picture goes where;
- the workflow cuts each picture out with BiRefNet and frames it with 1.1 padding, the way the mesh fills its renders, so it lines up with its view. A picture that does not match the mesh's outline paints its colours in the wrong places. In the pilot the silhouettes of the user's pictures overlapped the mesh renders by 0.74 to 0.79 (intersection over union), and the result was clean.

## The fit

The fit reads the working memory the pilot measured: 12.5 GiB, plus 1 GiB of headroom. A 16 GB NVIDIA card fits; a 12 GB card does not. The pilot did not try a smaller card, and AMD, Apple and CPU-only machines are not suitable. ComfyUI must be 0.48.2 or newer: the UltraTex nodes came with ComfyUI pull request 17636 (0.45.0 and newer), and 0.48.2 is the release the pilot used.

The package downloads about 11.2 GB:
- `flux-2-klein-9b-kv-int8-convrot.safetensors` (9.44 GB), the FLUX.2 Klein 9B KV model in int8, to `diffusion_models/`;
- the albedo LoRA and the metallic and roughness LoRA (0.48 GB each, in `loras/`). Their names end in `_bf16`, but the files hold float32 tensors;
- the empty-prompt embedding (`embeddings/`) and the UltraTex VAE (`vae/`);
- BiRefNet (`background_removal/birefnet.safetensors`), the cut-out model the 3D stack already uses. BiRefNet v2 (`birefnet_v2_dis5k_bf16.safetensors`, DINOv3 License) takes its place when only that is installed.

**Why the KV model.** The template loads the FLUX.2 Klein 9B base model in int8 with a distillation LoRA (11.4 GB together). The pilot ran the step-distilled KV model in its place, with no distillation LoRA, and the template's step counts, and both workflows worked. The KV file comes from `wraps/FLUX.2-klein-9B-KV-INT8-ConvRot-ComfyUI`, an owner outside the stack's allowed sources. The maintainer allowed that one file as an exception on 2026-12-14 ("KV file, as an exception"): only that path at its pinned revision, only for a `3d-texture` entry. The owner does not become an allowed source.

## The licences

- **FLUX Non-Commercial License v2.1** for the KV model, the UltraTex LoRAs, the embedding and the VAE. These may be used only for personal, research and evaluation work, never for revenue-generating work or in production. The textures themselves may be used for any purpose, commercial work included, but not to train a model that competes with FLUX. Review the results for unlawful or infringing content before sharing them, and say they were made with AI where the law asks for it. Passing the weights on needs a copy of the licence and its attribution notice. Show the licence to the user and record the acceptance before the download.
- **BiRefNet:** MIT. **The template** (Comfy-Org/workflow_templates): MIT.

## How to run it

1. After the pick and the acceptance, `fetch-stack.mjs --entry 3d.a.ultratex.comfy --package ultratex_flux2_klein_9b_kv_int8_convrot` writes the files to `media/models/3d/`, in ComfyUI's own folders: `diffusion_models/`, `loras/`, `embeddings/`, `vae/`, `background_removal/`. No conversion step runs.
2. Register the project's `media/models/3d` as an extra model path of ComfyUI, after approval.
3. Open one of the shipped workflows. Each one is the pinned template `templates/3d_ultratex_texture_3d_model.json` with three changes:
   - the KV model in place of the base model and its distillation LoRA;
   - a decimate (700,000 faces), smooth-normals and unwrap chain before anything is rendered or baked, because meshes from Pixal3D and Direct3D-V3 have no UVs;
   - a `Create Camera Info` first camera (orbit, yaw 0, pitch 0) framed on the mesh, in place of the Load 3D viewer's camera.
4. Load the mesh in Load 3D (Advanced) and the pictures in the Load Image nodes. Keep the template's sampling settings: albedo 4 steps, metallic and roughness 8 steps, cfg 1. The textured GLB goes to ComfyUI's `output/3d` folder.

**Framing.** `Create Camera Info` counts the camera distance in bounding-sphere diameters of the mesh. The shipped 1.376 frames a standing figure whose height is 0.8 of its bounding-box diagonal. For another mesh, set the distance to 1.72 × height ÷ bounding-box diagonal.

**Top and bottom pictures.** UltraTex also takes a top and a bottom picture as extra views, and the result follows them; the shipped workflows leave the two slots empty because few creators have such pictures. To add one, cut it out and frame it like the other views, but with the padding of the mesh's own render from that side, not the 1.1 of the side views: render the mesh from the top or the bottom (cameras five and six of `Create Camera Orbit` with its poles on) and set `pad_factor` to the render's width divided by the longest side of the silhouette in it. In the pilot the top and bottom silhouettes filled only 74% and 81% of the frame (padding 1.346 and 1.238); with 1.1 the picture would be about a fifth too large. A top picture also tints the upper edges that the side views see, so it must agree with them.

**Flux KV Cache.** The KV image-edit template puts a `Flux KV Cache` node after the model. In UltraTex it made the sampling about twice as slow (16 to 32 s for the metallic and roughness pass), raised the peak by about 1.3 GB to 15,739 MiB on the 16 GB card, and did not improve the textures, so the shipped workflows leave it out.

## The smoke test

Run the one-picture workflow once on the user's mesh and front picture. Report the real time and the peak card memory, and look at the textured mesh from the front, the back and both sides before running the views workflow.

## What the pilot measured

Team SCOUT, 2026-12-14, Windows 11, ComfyUI 0.48.2, one 16 GB NVIDIA card. The mesh was a character refined with Direct3D-V3 1.1 from a Pixal3D front-and-back mesh: about 1 million vertices, with no UVs and no normals. The pictures were the user's own front, back and side pictures of that character.

| Workflow | Time (s) | Peak card memory, desktop included (MiB) |
|---|---|---|
| one picture | 54 | 14,690 (2,400 before the run) |
| front and three views | 57 (models still loaded) | 14,579 |
| front and three views, ComfyUI restarted, models loaded in the run | 60 | 14,460 (2,097 before the run) |
| the same with `Flux KV Cache` after each LoRA, models loaded | 90 | 15,739 |
| front, three views, and tinted top and bottom pictures | 56 | 14,407 |

A first run of each with the same graph built by script took 53 and 60 s, with peaks of 14,651 and 14,615 MiB. The top and bottom test used renders of the textured result from straight above and below, with red and blue swapped inside the silhouette and placed smaller and off-centre on a white canvas; the new top and bottom took the swapped colours and lined up with the mesh.

Not verified:
- the template's own base model and distillation LoRA;
- top and bottom pictures painted by a person (the pilot used tinted renders of the mesh);
- a mesh from another tool;
- any card other than 16 GB;
- Linux;
- the judgement of a person other than the lead on the results.

## Sources

- Weights: [Comfy-Org/UltraTex](https://huggingface.co/Comfy-Org/UltraTex/tree/42368baa82740df7888146a94989eb9f566651bd) and [wraps/FLUX.2-klein-9B-KV-INT8-ConvRot-ComfyUI](https://huggingface.co/wraps/FLUX.2-klein-9B-KV-INT8-ConvRot-ComfyUI/tree/686016cf4a324e5c5a1a8855b11446533f0eef5f), a repack of [black-forest-labs/FLUX.2-klein-9b-kv](https://huggingface.co/black-forest-labs/FLUX.2-klein-9b-kv), read 2026-12-14.
- Licence: [FLUX Non-Commercial License v2.1](https://github.com/black-forest-labs/flux2/blob/50fe5162777813d869182b139e83b10743caef15/model_licenses/LICENSE-FLUX-NON-COMMERICAL), read 2026-12-14.
- ComfyUI support: [pull request 17636](https://github.com/Comfy-Org/ComfyUI/pull/17636) (in 0.45.0 and newer). Template: [templates/3d_ultratex_texture_3d_model.json](https://github.com/Comfy-Org/workflow_templates/blob/d2d7d6f6fb92e046538df0a8bef766a319dd7a3e/templates/3d_ultratex_texture_3d_model.json).
