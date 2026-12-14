# 3D refine: Direct3D-V3 in ComfyUI

The `3d-refine` need adds surface detail to a 3D mesh that already exists. The route is Direct3D-V3 in ComfyUI, in the [3D stack](stacks/3d.json) as two option A entries: `3d.a.direct3d-v3-1.comfy` (version 1.1) and `3d.a.direct3d-v3.comfy` (version 1.0). Nothing else covers this need: option C and option D cannot refine a mesh, and no service is listed.

## What it is, and what it is not

Direct3D-V3 is a **refiner**, not an image-to-3D model. It takes two inputs:
- a **coarse mesh** (OBJ or GLB) that already has the right overall shape;
- a **front image of that same mesh, aligned with it**: the same object, the same pose, seen from the front.

It returns a denser mesh with more surface detail, such as panel lines, folds and engravings. The overall shape and size stay the same: in the pilot, every result kept the bounding box of its input mesh.

It does **not**:
- make a mesh from a photo alone or from a written brief (use `3d-realistic` or `3d-from-image` for that, then refine);
- make texture, colour or UV maps: the result is untextured geometry;
- make a game-ready asset: the result has about 1 million vertices and 2 million triangles, so plan decimation or retopology before real-time use;
- repair a wrong shape: a coarse mesh with the wrong pose or proportions stays wrong, only in more detail.

## When the 3D designer asks for `3d-refine`

Ask for it only when all of these hold:
- there is a coarse mesh to start from: the user's own, a blockout, or a mesh made by option A for `3d-realistic` (TRELLIS.2) from a picture;
- the brief wants finer surface detail than that mesh has (a close-up, a hero asset, a print);
- a front image aligned with the mesh exists or can be made: for a mesh made from a picture, a normal map or clay version of that same picture (see the next section);
- the user accepts an untextured, heavy mesh as the result, with texture and clean-up as later steps.

Do not ask for it for a scene, for a quick concept, or when the coded Three.js route (option D) already meets the brief. The coding-first order of [3D](3d.md) still applies to the rest of the brief.

A brief can ask for `3d-realistic` and `3d-refine` together: the triage then shows option A with TRELLIS.2 for the first mesh and Direct3D-V3 for the refinement.

## The front image

The quality of the result depends on this image. In the maker's own pipeline, one picture of the object makes both inputs: a coarse-mesh model builds the mesh from the picture, and a normal map or white clay version of the **same picture** guides Direct3D-V3. "Aligned" means that version keeps the picture's viewpoint, silhouette and proportions.
- **Recommended by the maker:** a surface normal map or a white clay image made from the picture, keeping its viewpoint, silhouette and proportions and as much fine geometry (grooves, sharp edges, thin parts) as possible. Detailed cues in this image give finer detail in the result. The pilot used the maker's example normal maps.
- **Also accepted:** the original colour picture. The maker's demo can run without the normal or clay step; this was not tried here.
- **Making it is a separate image step.** The maker's scripts make it with Qwen-Image-2.1-Turbo, which is under the Qwen research licence and needs separate permission for commercial use (the maker's README), or with a hosted image service; the maker also names Lotus-2 for normal maps. None of these is part of this route or was tried here. Plan the step with the Image specialist, under its own triage.
- **A mesh of your own or a blockout:** render it from the front as a clay or normal image in the pose the mesh is loaded in. This was not tried here.
- The node also takes optional left, back and right views and masks. The pilot used the front image only; whether extra views help was not tested. In the pilot the back of each result came out smoother than the front.

The template cuts the object out of the image with BiRefNet, so a plain background is fine.

## Version 1.1 or 1.0

Both versions use the same workflow and the same nodes. Version 1.1 has retrained weights: the maker raised the transformer blocks from 17 to 22 and cut the decoder hidden size from 8 to 4. The maker reports finer geometric detail and clearer surface patterns on some character designs. In the pilot the two versions looked alike at full size (the lead's clay-render look; the maintainer has not judged them).

The new layer sizes need new ComfyUI code: [ComfyUI pull request 18397](https://github.com/Comfy-Org/ComfyUI/pull/18397), merged on 2026-12-12. **No ComfyUI release has it yet.** The newest release is 0.48.2, and the 0.48.x patch releases are cut from 0.48.0, so 0.49.0 is the first release expected to have it. On 0.48.2 the version 1.1 files stop in `UNETLoader` with a decoder size mismatch (checkpoint 4, model 8); the pilot saw this.

So the stack lists version 1.1 first, with `minComfyui: ">=0.49.0"` and `minComfyuiUnreleased: true`:
- while the ComfyUI found is older than 0.49.0, or no ComfyUI is found, the fit passes version 1.1 over and picks version 1.0, which works on 0.48.2;
- once the ComfyUI found is 0.49.0 or newer, version 1.1 is picked;
- when 0.49.0 is released, check that it contains pull request 18397, run the pilot again, and remove `minComfyuiUnreleased` (or move the floor if the fix landed in another release).

Do not offer version 1.1 on a ComfyUI built from the development branch unless the user asks for it: the triage reads release numbers only.

## The fit

The fit reads the card memory the pilot measured, not the file sizes. The 1.3 to 1.6 GB stage files are small; the voxel work at each stage fills the card.

| Package | Stages | Working memory (GiB) | Card needed (GiB) |
|---|---|---|---|
| `_1536` | 512, 1024, 1536 | 13.5 (1.0), 12.5 (1.1) | 14.5 (1.0), 13.5 (1.1) |
| `_1024` | 512, 1024 | 9.5 | 10.5 |

Working memory is the measured peak minus what the desktop already used, rounded up. The card needed adds 1 GiB.

| Computer | Option A for `3d-refine` |
|---|---|
| NVIDIA card with 16 GB or more | three stages (`_1536`) |
| NVIDIA card with 12 GB | two stages (`_1024`) |
| NVIDIA card under 11 GB | not suitable |
| AMD or Intel card, no graphics card, or any Mac | not suitable: the route is offered on NVIDIA with CUDA only |

These figures come from one 16 GB card only. Other programs that hold card memory (a browser, a game, another model) can push a run over the limit; free the card first.

The download is 6.16 GB for version 1.0 and 6.87 GB for version 1.1 (three stage files, the DINOv3 image encoder, the BiRefNet cut-out model). The two-stage package leaves out the 1536 file.

## The licences

- **Direct3D-V3 weights:** MIT (both versions, read at the pinned revisions of the maker repositories).
- **DINOv3 image encoder** (`clip_vision/dino_v3_vit_h_bf16.safetensors`): the DINOv3 License, the same licence the 3D stack already uses for TRELLIS.2. Commercial use is allowed. It forbids military, nuclear, espionage, weapons and ITAR uses, and use by sanctioned parties. Show it to the user and record the acceptance before the download, as for TRELLIS.2.
- **BiRefNet:** MIT.

## How to run it

1. After the pick and each consent, `fetch-stack.mjs --entry <entry> --package <package>` writes the files to `media/models/3d/` in ComfyUI's own folders: `diffusion_models/`, `clip_vision/`, `background_removal/`. No conversion step runs (`convert-stack.mjs` is for trellis.cpp only).
2. Register the project's `media/models/3d` as an extra model path of ComfyUI, after approval.
3. Open the pinned template `templates/3d_direct3d_v3_refine.json` (the configuration text in the stack says exactly what to set). It is an unmerged draft in Comfy-Org/workflow_templates, so read it as a starting graph:
   - load the coarse mesh in Load 3D (Advanced) and the front image in Load Image;
   - set CLIPVisionLoader to `dino_v3_vit_h_bf16.safetensors` (the template names a file that is not published);
   - for version 1.1, pick the `direct3d_v3_1.1_*` files in the three UNETLoader nodes;
   - for the two-stage package, bypass the stage-3 group and set the remesh resolution to 1024.
4. Keep the template's sampling settings. The result is a GLB in ComfyUI's output folder.

## The smoke test

Run one two-stage refine of a small mesh and its front image, with a 10-minute cap, before the full three stages. Report the real time and the peak card memory, and look at the result as a clay render from the front and the back.

## What the pilot measured

Team SCOUT, 2026-12-14, Windows 11, one 16 GB NVIDIA card. The inputs were the maker's example coarse meshes 6 (a character) and 44 (a vehicle) with their front normal maps, from DreamTechAI/Direct3D-V3 (MIT).

| Version | ComfyUI | Input, stages | Time (s) | Peak card memory, desktop included (MiB) |
|---|---|---|---|---|
| 1.0 | 0.48.2 | 6, three | 212 | 15,647 |
| 1.0 | 0.48.2 | 44, three | 362 | 15,715 |
| 1.0 | 0.48.2 | 6, two | 62 | 11,915 |
| 1.1 | development build | 6, three | 268 to 272 | 15,024 to 15,157 |
| 1.1 | development build | 44, three | 459 | 15,641 |
| 1.1 | development build | 6, two | 100 | 11,885 |
| 1.1 | 0.48.2 | 6 | failed in `UNETLoader` (size mismatch) | |

The desktop used about 2,000 to 2,900 MiB before each run. The version 1.1 runs used ComfyUI from its development branch at `e9046258e6b3b08f4b22e7b1cd6c99dca31b6d69`, which includes pull request 18397.

Not verified: a colour image as the front image, extra views, a coarse mesh made by TRELLIS.2 or TripoSG, any card other than 16 GB, Linux, and the judgement of a person other than the lead on the results.

## Sources

- Repackaged weights: [Comfy-Org/Direct3D-v3](https://huggingface.co/Comfy-Org/Direct3D-v3/tree/87eb28efa85057d6b2b4843b2641b22df8ede363), read 2026-12-14.
- Makers: [wushuang98/Direct3D-V3](https://huggingface.co/wushuang98/Direct3D-V3/tree/eb07ea6f671a7424d365b41ca0119cb981c158b3) and [wushuang98/Direct3D-V3-1.1](https://huggingface.co/wushuang98/Direct3D-V3-1.1/tree/3df0baaf29128ec512e878e4d630489aec72a85d) (version 1.1 notes in its README), read 2026-12-14.
- ComfyUI support: [pull request 18144](https://github.com/Comfy-Org/ComfyUI/pull/18144) (version 1.0, in 0.48.0 and newer) and [pull request 18397](https://github.com/Comfy-Org/ComfyUI/pull/18397) (version 1.1, in no release yet).
- Template: [Comfy-Org/workflow_templates pull request 1573](https://github.com/Comfy-Org/workflow_templates/pull/1573) at `8e1505fdea66a5850f11385c72b103f23607a39f`.
