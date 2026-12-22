# 3D refine: Direct3D-V3 in ComfyUI

The `3d-refine` need adds surface detail to a 3D mesh that already exists. The route is Direct3D-V3 in ComfyUI, in the [3D stack](stacks/3d.json) as two option A entries: `3d.a.direct3d-v3-1.comfy` (version 1.1) and `3d.a.direct3d-v3.comfy` (version 1.0). Nothing else covers this need: option C and option D cannot refine a mesh, and no service is listed.

## What it is, and what it is not

Direct3D-V3 is a **refiner**, not an image-to-3D model. It takes two inputs:
- a **coarse mesh** (OBJ or GLB) that already has the right overall shape;
- a **front image of that same mesh, aligned with it**: the same object, the same pose, seen from the front.

It returns a denser mesh with more surface detail, such as panel lines, folds and engravings. The overall shape and size stay the same: in the pilot, every result kept the bounding box of its input mesh.

It does **not**:
- make a mesh from a photo alone or from a written brief (use `3d-realistic`, `3d-from-views` or `3d-from-image` for that, then refine);
- make texture, colour or UV maps: the result is untextured geometry (use `3d-texture` next, see [3D texture](3d-texture.md));
- make a game-ready asset: the result has about 1 million vertices and 2 million triangles, so plan decimation or retopology before real-time use;
- repair a wrong shape: a coarse mesh with the wrong pose or proportions stays wrong, only in more detail.

## When the 3D designer asks for `3d-refine`

Ask for it only when all of these hold:
- there is a coarse mesh to start from: the user's own, a blockout, or a mesh made by option A for `3d-realistic` (TRELLIS.2) from a picture or for `3d-from-views` (Pixal3D) from two pictures, the front and the back;
- the brief wants finer surface detail than that mesh has (a close-up, a hero asset, a print);
- a front image aligned with the mesh exists or can be made: for a mesh made from a picture, a normal map or clay version of that same picture (see the next section);
- the user accepts an untextured, heavy mesh as the result, with texture and clean-up as later steps.

Do not ask for it for a scene, for a quick concept, or when the coded Three.js route (option D) already meets the brief. The coding-first order of [3D](3d.md) still applies to the rest of the brief.

A brief can ask for `3d-realistic` and `3d-refine` together: the triage then shows option A with TRELLIS.2 for the first mesh and Direct3D-V3 for the refinement. When the back matters, ask for `3d-from-views` instead of `3d-realistic` (see [A coarse mesh from several views](#a-coarse-mesh-from-several-views)).

## A coarse mesh from several views

Direct3D-V3 keeps the shape of its coarse mesh, and a coarse mesh made from the front picture alone guesses the back. In the pilot, the maker's own example mesh 6 (made from one picture) had a lumpy back that did not match the character: the refine sharpened it, and a correct back view could not move it.

When the back or a side matters and pictures of it exist or can be painted, the 3D designer asks for `3d-from-views` before `3d-refine`. Option A then makes the coarse mesh with Pixal3D multi-view in ComfyUI (`3d.a.pixal3d-multiview.comfy`; MIT, its image encoder under the DINOv3 License) and refines it with Direct3D-V3. The triage shows both on one card and counts the shared cut-out model once.
- **Workflow:** [`workflows/3d_pixal3d_front_back.json`](workflows/3d_pixal3d_front_back.json), the ComfyUI template `3d_pixal3d_multi_views` cut to two views and the shape (no texture). Load the front picture and the back picture; it cuts each out, frames it as the conditioning node expects, saves the two framed views to check, and saves the mesh as GLB.
- **Pictures:** the whole object in one pose, on a plain background, at the same scale; the back seen from behind. Colour pictures are what Pixal3D reads, not normal maps. Check painted views by eye as for [extra views](#extra-views): front features copied onto the back, or a turned limb, become the shape.
- **The mesh** comes out about one unit tall and facing +Z, about 700,000 triangles. Load it as it is in Load 3D (Advanced) of the refine workflow; then refine with front and back, using normal maps of the same two pictures (see [Extra views](#extra-views)).
- **Four views:** the pinned template itself takes a turnaround sheet with front, left, back and right. It also bakes a texture and loads a texture decoder this package leaves out; the pilot did not run it.

In the pilot the coarse mesh took 42 to 44 s with a peak of 13,615 MiB on the 16 GB card, and the front-and-back refine on it 448 s. The back came out right, with strand-level hair, scale armour and the belt, where the one-picture coarse mesh gave a smooth lump.

## The front image

The quality of the result depends on this image. In the maker's own pipeline, one picture of the object makes both inputs: a coarse-mesh model builds the mesh from the picture, and a normal map or white clay version of the **same picture** guides Direct3D-V3. "Aligned" means that version keeps the picture's viewpoint, silhouette and proportions.
- **Recommended by the maker:** a surface normal map or a white clay image made from the picture, keeping its viewpoint, silhouette and proportions and as much fine geometry (grooves, sharp edges, thin parts) as possible. Detailed cues in this image give finer detail in the result. The pilot used the maker's example normal maps.
- **Also accepted:** the original colour picture. The maker's demo can run without the normal or clay step; this was not tried here.
- **Making it is a separate image step.** The maker's scripts make it with Qwen-Image-2.1-Turbo, which is under the Qwen research licence and needs separate permission for commercial use (the maker's README), or with a hosted image service; the maker also names Lotus-2 for normal maps. None of these is part of this route or was tried here. Plan the step with the Image specialist, under its own triage.
- **A mesh of your own or a blockout:** render it from the front as a clay or normal image in the pose the mesh is loaded in. This was not tried here.
- The node also takes optional left, back and right views and masks: see [Extra views](#extra-views). With the front image alone, the back of each result comes out smoother than the front.

The template cuts the object out of the image with BiRefNet, so a plain background is fine.

## Extra views

Three workflows ship with this guide (the first has the front view only), derived from the pinned template (MIT) with one `Load Image` and one `Remove Background` node per extra view, wired to the view's image and mask inputs of `Direct3DV3Conditioning`:
- [`workflows/3d_direct3d_v3_refine_front.json`](workflows/3d_direct3d_v3_refine_front.json): the front picture alone, as the pinned template has it;
- [`workflows/3d_direct3d_v3_refine_front_back.json`](workflows/3d_direct3d_v3_refine_front_back.json): front and back;
- [`workflows/3d_direct3d_v3_refine_four_views.json`](workflows/3d_direct3d_v3_refine_four_views.json): front, left, back and right.

Apart from the extra nodes they are the template. The shipped files already name what the stack installs for version 1.1 (`dino_v3_vit_h_bf16.safetensors` and the three `direct3d_v3_1.1_*` stage files), so only two things change by hand: for version 1.0, pick the `direct3d_v3_*` files without `1.1` in the three `UNETLoader` nodes; for the two-stage package, follow the bypass in the stack's configuration text. "Left" and "right" are the character's own sides: the left view is seen from the character's left, with the face towards the left edge of the image. Every stage also predicts the mesh from each extra view and blends it in where the surface faces that view, so each view adds about the same time again as the front (see the table below).

**Extra views help only when they are as sharp as the front.** In the pilot, smooth normal maps (from MoGe 3) on every view gave a soft result whatever the views; sharp normal maps (below) made the larger difference. With sharp maps:
- front and back kept the front as sharp as the front alone and added the armour scales, plate ornaments and fur strands the back view showed: the best trade in the pilot;
- four views added armour detail on the sides but softened the face and beard a little, where the side views are blended in near the diagonals, and took 3.4 times as long as the front alone.
Extra views do not change the overall shape: the coarse mesh sets it. Pick front and back by default; four views when the sides carry detail that matters more than the last sharpness of the front.

**Making the views** is a separate image step, planned with the Image specialist under its own triage, as for the front image:
1. Render the coarse mesh as plain clay from the front, the left, the back and the right, orthographic, at one scale, so the figure has the same height in every view. These renders fix the pose and outline of each view.
2. Paint one view at a time with an image-edit model: the clay render of that side as the first image, the front picture as the second, and a prompt that keeps the pose and outline of the first and the look of the second, on plain white.
3. Check every view by eye before going on. In the pilot, one run of the edit model put the front belt buckle on the back and turned a leg; another turned the side view three-quarters and lost the spear. Repaint such a view; do not pass it on.
4. Make the normal map of each view, square, at about 1536 by 1536 (the node crops each view to the subject and scales it to 1536 by 1536, so a smaller view is blurred). The maker makes its normal maps with Qwen-Image-2.1-Turbo and the prompt file `assets/prompt_normal.txt` of DreamTechAI/Direct3D-V3, at 1280 by 1280. In the pilot, the same prompt with the Qwen-Image 2.1 edit files at 25 steps gave sharp normals: at CFG 1 for the original front picture, but the painted side views stayed in colour until CFG 4 with a negative prompt naming the colours.
5. If the normal map comes back with a backdrop behind the figure, take the mask from the colour view (Remove Background) and put the normal map on white before loading it.

MoGe 3 is not a substitute here: its normals come from the predicted depth and are smooth. In the pilot no setting of `Run MoGe Inference` changed that (refine steps 0 to 8, a 10-degree field of view, no projection, the input enlarged two and three times).

Qwen-Image 2.1, base and Turbo, is under the Qwen Research License: no commercial use without its publisher's permission (`image.a.qwen-image-21.comfy`). For a company, use an image-edit model whose licence allows it, chosen by the Image specialist.

## Version 1.1 or 1.0

Both versions use the same workflow and the same nodes. Version 1.1 has retrained weights: the maker raised the transformer blocks from 17 to 22 and cut the decoder hidden size from 8 to 4. The maker reports finer geometric detail and clearer surface patterns on some character designs. In the pilot the two versions looked alike at full size (the lead's clay-render look; the maintainer has not judged them).

The new layer sizes need new ComfyUI code: [ComfyUI pull request 18397](https://github.com/Comfy-Org/ComfyUI/pull/18397), merged on 2026-12-12 and first released in **ComfyUI 0.49.0** (2026-12-15). On 0.48.2 the version 1.1 files stop in `UNETLoader` with a decoder size mismatch (checkpoint 4, model 8); the pilot saw this.

So the stack lists version 1.1 first, with `minComfyui: ">=0.49.0"`:
- once the ComfyUI found is 0.49.0 or newer, version 1.1 is picked;
- while the ComfyUI found is older than 0.49.0, the triage still offers version 1.1, behind the step "update ComfyUI". The update is a machine-wide change: ask the user first. When they would rather not update, the triage has no fallback to version 1.0, so say that the refine waits for the update and record it as an open item (the maintainer's choice of 2026-12-15). Version 1.0 stays in the stack as the version that was tested on 0.48.2.

Until 0.49.0 was released, the entry waited for a release (`minComfyuiUnreleased`), and `--comfyui-patch 18397` let a development build with the pull request run it early. The triage still offers that flag for any entry that waits for a release; no 3D entry waits now.

## The fit

The fit reads the card memory the pilot measured, not the file sizes. The 1.3 to 1.6 GB stage files are small; the voxel work at each stage fills the card.

| Package | Stages | Working memory (GiB) | Card needed (GiB) |
|---|---|---|---|
| `_1536` | 512, 1024, 1536 | 13.5 (1.0), 13 (1.1) | 14.5 (1.0), 14 (1.1) |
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
- **BiRefNet:** MIT. When only BiRefNet v2 (`birefnet_v2_dis5k_bf16.safetensors`) is installed, `run-template.mjs` takes it in its place; opened by hand, choose it in the background removal node. Its weights carry the DINOv3 License.

## How to run it

1. After the pick and each consent, `fetch-stack.mjs --entry <entry> --package <package>` writes the files to `media/models/3d/` in ComfyUI's own folders: `diffusion_models/`, `clip_vision/`, `background_removal/`. No conversion step runs (`convert-stack.mjs` is for trellis.cpp only).
2. Register the project's `media/models/3d` as an extra model path of ComfyUI, after approval.
3. For the front picture alone, open [`workflows/3d_direct3d_v3_refine_front.json`](workflows/3d_direct3d_v3_refine_front.json) (the front-and-back file without the back view; run once on 2026-12-21 on a 16 GB NVIDIA card with BiRefNet v2: 176 seconds, the front gained the fine armour, the back came out smoother than the picture of it). For the extra views, open the files under [Extra views](#extra-views). The pinned template `templates/3d_direct3d_v3_refine.json` (the configuration text in the stack says exactly what to set) is an unmerged draft in Comfy-Org/workflow_templates, so read it as the source graph, not as the file to run:
   - load the coarse mesh in Load 3D (Advanced) and the front image in Load Image;
   - set CLIPVisionLoader to `dino_v3_vit_h_bf16.safetensors` (the template names a file that is not published);
   - for version 1.1, pick the `direct3d_v3_1.1_*` files in the three UNETLoader nodes;
   - for the two-stage package, bypass the stage-3 group and set the remesh resolution to 1024.
4. Keep the template's sampling settings. The result is a GLB in ComfyUI's output folder.

## The smoke test

Run one two-stage refine of a small mesh and its front image, with a 10-minute cap, before the full three stages. Report the real time and the peak card memory, and look at the result as a clay render from the front and the back.

## What the pilot measured

Team SCOUT, 2026-12-14 and 2026-12-15 (the 0.49.0 rows), Windows 11, one 16 GB NVIDIA card. The inputs were the maker's example coarse meshes 6 (a character) and 44 (a vehicle) with their front normal maps, from DreamTechAI/Direct3D-V3 (MIT).

| Version | ComfyUI | Input, stages | Time (s) | Peak card memory, desktop included (MiB) |
|---|---|---|---|---|
| 1.0 | 0.48.2 | 6, three | 212 | 15,647 |
| 1.0 | 0.48.2 | 44, three | 362 | 15,715 |
| 1.0 | 0.48.2 | 6, two | 62 | 11,915 |
| 1.1 | development build | 6, three | 268 to 272 | 15,024 to 15,157 |
| 1.1 | development build | 44, three | 459 | 15,641 |
| 1.1 | development build | 6, two | 100 | 11,885 |
| 1.1 | 0.49.0 | 6, three | 271 | 15,473 |
| 1.1 | 0.49.0 | 44, three | 380 | 15,493 |
| 1.1 | 0.49.0 | 6, two | 98 | 11,201 |
| 1.1 | 0.48.2 | 6 | failed in `UNETLoader` (size mismatch) | |
| 1.1 | development build | 6, three, front only (Qwen normal) | 271 | 15,491 |
| 1.1 | development build | 6, three, front and back | 487 | 15,560 |
| 1.1 | development build | 6, three, four views | 924 | 15,555 |
| 1.1 | development build | Pixal3D mesh of 6, three, front and back | 448 | 14,523 |

The desktop used about 2,000 to 2,900 MiB before each run. The development-build runs used ComfyUI from its development branch at `e9046258e6b3b08f4b22e7b1cd6c99dca31b6d69`, which includes pull request 18397. On the 0.49.0 release the three-stage runs used up to 12.8 GiB above the idle desktop, about 0.4 GiB more than on the development build, which is why version 1.1's three-stage working memory is 13 GiB. Each 0.49.0 result kept its input's bounding box at about 2 million triangles, and its clay render looked like the development-build result (the lead's look; the maintainer has not judged them).

The last three rows are the extra-view test on the maker's coarse mesh 6, with views painted and turned into normal maps from a colour picture of the same character, as [Extra views](#extra-views) describes; the same three runs with MoGe 3 normal maps took 274, 507 and 981 s. The last row refines the Pixal3D coarse mesh made from the same front picture and a colour back picture ([A coarse mesh from several views](#a-coarse-mesh-from-several-views)), with the maker's front normal map and a normal map of that back picture.

Not verified: a colour image as the front image, extra views on version 1.0, the extra views and the Pixal3D mesh on the 0.49.0 release (they ran only on the development build, which used about 0.4 GiB less), a coarse mesh made by TRELLIS.2 or TripoSG, Pixal3D with four views or with its texture, any card other than 16 GB, Linux, and the judgement of a person other than the lead on the results.

## Sources

- Repackaged weights: [Comfy-Org/Direct3D-v3](https://huggingface.co/Comfy-Org/Direct3D-v3/tree/87eb28efa85057d6b2b4843b2641b22df8ede363), read 2026-12-14.
- Makers: [wushuang98/Direct3D-V3](https://huggingface.co/wushuang98/Direct3D-V3/tree/eb07ea6f671a7424d365b41ca0119cb981c158b3) and [wushuang98/Direct3D-V3-1.1](https://huggingface.co/wushuang98/Direct3D-V3-1.1/tree/3df0baaf29128ec512e878e4d630489aec72a85d) (version 1.1 notes in its README), read 2026-12-14.
- ComfyUI support: [pull request 18144](https://github.com/Comfy-Org/ComfyUI/pull/18144) (version 1.0, in 0.48.0 and newer) and [pull request 18397](https://github.com/Comfy-Org/ComfyUI/pull/18397) (version 1.1, first released in 0.49.0).
- Template: [Comfy-Org/workflow_templates pull request 1573](https://github.com/Comfy-Org/workflow_templates/pull/1573) at `8e1505fdea66a5850f11385c72b103f23607a39f`.
