# ADR 0091: Direct3D-V3 refine in the ComfyUI 3D lane

- **Status**: Proposed, 2026-12-14, by the lead (Team SCOUT) at the maintainer's request to add Direct3D-V3 1.1 to the 3D ComfyUI lane; accepted when the maintainer merges it.
- **Amends**: [ADR 0089](0089-reopen-the-deferred-3d-routes-one-by-one.md), decision 1: route A in 3D gains ComfyUI as a runtime, for one new need only.
- **Builds on**: [ADR 0088](0088-creative-tech-triage.md) (the staged ComfyUI fit) and [Plan 053](../../plans/053-creative-triage-catalog-pins-and-gap-skills.md).

## Context

Direct3D-V3 (MIT) adds surface detail to a coarse mesh, guided by a front image aligned with it. ComfyUI runs it with core nodes (pull request 18144, in 0.48.0 and newer), and Comfy-Org publishes INT8 ConvRot weights for its three stages (512, 1024, 1536) with a DINOv3 image encoder. The 3D stack had no route for this job: TRELLIS.2, TripoSG and TripoSR make a mesh from a photo, and C and D code a scene.

The maker then published version 1.1: the same three stages retrained, with 22 transformer blocks instead of 17 and a decoder hidden size of 4 instead of 8. The workflow is unchanged, but ComfyUI's model code must know the new layer sizes. That is pull request 18397, merged on 2026-12-12 and in no release yet. On ComfyUI 0.48.2 the 1.1 files stop in `UNETLoader` with a size mismatch; the pilot saw it.

The fit rule of the staged ComfyUI lane reads file sizes. For this model that rule is wrong by a factor of four: the files are 1.3 to 1.6 GB, but the voxel work fills 9 to 13.5 GiB of a card.

## Decision

1. **A new 3D need, `3d-refine`**: "more surface detail on an existing 3D mesh". Only option A covers it. The 3D designer asks for it only when a coarse mesh exists or option A makes one, an aligned front image can be made, and the brief needs finer detail than that mesh has.
2. **ComfyUI runs it.** The 3D stack gains the shared `comfyui` runtime and two `comfy-stage` entries, version 1.1 first, then version 1.0. The staged validation accepts 3D packages: two or three stage models in order (512, 1024, then 1536), one `clip_vision` and one `background_removal` file, all stage models at the package precision.
3. **The fit reads measured memory.** A 3D package must carry `workingGiB`, the card memory the pilot measured for the run, rounded up. The card needs `workingGiB + 1`. No other modality may carry it.
4. **A version whose ComfyUI support is in no release waits.** A new entry flag, `minComfyuiUnreleased: true`, goes with a `minComfyui` floor that no release meets yet. While the ComfyUI found is below that floor, or no ComfyUI is found, the fit passes the entry over, so the next entry for the same need is picked; a computer the entry would not fit anyway hears the memory reason. Version 1.1 carries the flag with `>=0.49.0`; version 1.0 carries `>=0.48.2` and works now.
5. **Version 1.1 is the preferred version.** It is listed first and is picked automatically once the ComfyUI found is 0.49.0 or newer. When 0.49.0 is released, the lead checks that it contains pull request 18397, runs the pilot again and removes the flag.
6. **A development build can run version 1.1 now, on the user's word.** At the maintainer's request ("offer it now; we have a patch right now"), the entry also names the pull request that brings its support, `minComfyuiPatch: { pr, commit, source }`. A development build reports the version of its last release, so the triage cannot see the patch; `triage.mjs options` and `fetch-stack.mjs` take `--comfyui-patch 18397` instead. The guide tells the agent to check a git checkout with `git merge-base --is-ancestor <commit> HEAD`, and to ask the user otherwise. The flag counts only for an entry that names that pull request, only while it waits for a release, and only when a ComfyUI is found. So the route is: version 1.0 below 0.49.0, version 1.1 on 0.49.0 and newer, and version 1.1 on a patched development build.

## Consequences

- An agent learns why, when and how from one guide, `references/3d-refine.md`; the needs table in `references/3d.md` and the Skill's needs list point to it.
- No user is offered weights that fail on every released ComfyUI. The cost is that version 1.1 reaches users only with the next ComfyUI release. A user who runs ComfyUI from its development branch with pull request 18397 gets version 1.1 now through `--comfyui-patch 18397` (decision 6); the flag is the user's or the agent's word, not something the System Specs sheet can show.
- The `minComfyuiUnreleased` flag is general: a later ComfyUI entry that needs unreleased support can use it.
- The working-memory figures come from one 16 GB NVIDIA card. Other cards, Linux, and a full chain from a photo through TRELLIS.2 to a refined mesh are not verified.
- The pinned template is the head of an unmerged, automated pull request in Comfy-Org/workflow_templates (1573). It is repinned when that pull request merges.
