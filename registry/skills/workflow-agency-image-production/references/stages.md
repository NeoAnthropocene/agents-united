# Image production: the five stage cards

Read with `SKILL.md`. Every line here comes from `creative-tech-triage` (the image stack `references/stacks/image.json`, its page, `references/image.md` and `references/helpers.md`) and from `image-creation` and `image-generation`. The triage decides which route a machine gets: the lead runs it, asks the user word for word, and records the pick. A card names the need to ask for; it does not pick for the user.

**Reading a card.** "First choice" is what the triage offers first for that need. "Verified on" means one pilot passed on one machine class, with its date. Today every pilot is on one 16 GB NVIDIA card on Windows (`nvidia-16gb`). Anything else says **unverified**. **Owner** is who decides the look and whether the stage passes; **Runner** is who presses the button. The creative designer holds no shell, so the lead runs every local job, and she opens each output with `Read`.

**Every stage.** Write a new file. Never overwrite. Write `<file>.provenance.json` beside it before the file moves on (`image-creation`, local template; `server` is `local (ComfyUI <version>)` for a ComfyUI route; keep paths project-relative). Generate at 1024 pixels or less on the long side: the triage fit figures hold up to 1024 x 1024, and other generation sizes are unverified; only stage 5 goes above it. Depth Anything 3 is not a stage: the stage 3 template makes its own depth map, and feeding it another is untested.

## Stage 1: Hero still (`image`)

- **Need:** `image`, a still from text.
- **First choice:** Z-Image Turbo in ComfyUI, entry `image.a.z-image-turbo.comfy`, runtime ComfyUI (offered first when the sheet finds ComfyUI). Without ComfyUI: Z-Image Turbo on stable-diffusion.cpp, entry `image.a.z-image-turbo`, runtime stable-diffusion-cpp.
- **Other routes:** MOSS Image (`image.a.moss-image.comfy` in ComfyUI; `image.a.moss-image` on stable-diffusion.cpp). Qwen-Image 2.1 is non-commercial: research or evaluation only, and the triage shows that line for company work too; the user decides. Ideogram 4.6 (`image.a.ideogram-46.comfy`) and FLUX 3 klein (`image.a.flux3-klein.comfy`) carry licence conditions; the triage prints each line and asks for the acceptance. mflux Z-Image Turbo (`image.a.mflux-z-image-turbo`) on Apple silicon with 64 GB and up, never on 16 GB. Option B: the image-gen server (`image-creation`, hosted rung). Option C: illustration Skills. Option D: SVG or CSS, never a photograph.
- **Template or command:** ComfyUI template `image_z_image_turbo_int8.json`, package `z_image_turbo_int8_convrot`, with its CLIPLoader set to `qwen_3_4b.safetensors`; 8 steps, CFG 1; ComfyUI 0.48.0 or newer. Without ComfyUI: `sd-cli --diffusion-model <diffusion file> --llm <text encoder file> --vae <vae file> -W <width> -H <height> --steps 8 --seed <integer> -p "<prompt>" -o media/assets/<asset>-hero-a<attempt>.png`.
- **Inputs:** the prompt (English, under 4,000 characters, a scene in sentences, the positive form, no text, logo or real person, a copy zone left clear), an integer seed, the placement ratio and size.
- **Output:** `media/assets/<asset>-hero-a<attempt>.png` and `<asset>-hero-a<attempt>.provenance.json`.
- **Check:** open the file with `Read`: anatomy, objects, stray lettering, the copy zone, the palette; say what a downscaled copy hid. Then the file check of `image-creation`. At most two regenerations, each changing one instruction.
- **Owner:** the creative designer (prompt, look, keep or regenerate); the user gives the go.
- **Runner:** the lead.
- **Verified on:** ComfyUI route: one pilot on `nvidia-16gb`, 2026-12-12 (ComfyUI 0.48.2, Windows, two runs). stable-diffusion.cpp and mflux routes: unverified.

## Stage 2: Instruction edit (`image-edit`)

- **Need:** `image-edit`, an edit of a supplied picture: here the stage 1 file.
- **First choice:** FLUX.2 klein 4B on stable-diffusion.cpp, entry `image.a.flux2-klein-4b`, runtime stable-diffusion-cpp: the triage's default editor, offered first even when ComfyUI is found. The piloted route is MOSS-Image in ComfyUI, entry `image.a.moss-image.comfy`, which the triage prints as "another model in ComfyUI". The lead tells the user that only the ComfyUI route has run, then asks.
- **Other routes:** Qwen-Image 2.1 edit (`image.a.qwen-image-21.comfy`, template `image_qwen_image_2_1_image_edit.json`): non-commercial, research or evaluation only. Ideogram 4.6 (`image_ideogram_4_6_image_edit.json`) and FLUX 3 klein (`image_flux3_klein_distilled_image_edit.json`): licence conditions, shown before use. mflux FLUX.2 klein 4B (`image.a.mflux-flux2-klein-4b`) on Apple silicon with 32 GB and up. Option B: the image-gen server edits (the picture then leaves this computer: rule 5 of `image-generation`).
- **Template or command:** ComfyUI template `image_moss_image_edit.json` with its CLIPLoader (type `moss_image`) set to `qwen3.5_9b_int8_convrot.safetensors`; 30 steps, euler, CFG 4; it scales the input to one megapixel and loads the edit LoRA. stable-diffusion.cpp: `sd-cli --diffusion-model <diffusion file> --llm <text encoder file> --vae <vae file> -r <stage 1 file> --steps 4 -p "<edit instruction>" -o media/assets/<asset>-edit-a<attempt>.png` (`-r`, not `-i`: `-i` is image-to-image, not a reference edit). mflux: `mflux-generate-flux2-edit --image-paths <stage 1 file>`, unverified.
- **Inputs:** the stage 1 file; the edit instruction in the shape of `generative-media-prompting` mode `edit-single`: name the target uniquely, say what changes into what, list what must stay unchanged; an integer seed.
- **Output:** `media/assets/<asset>-edit-a<attempt>.png` and its provenance file, `inputImages` listing the stage 1 file. The stage 1 file stays untouched.
- **Check:** open both files side by side: the asked change is there, the rest did not drift (background, subject, light), no stray text. The file check. The two-regeneration cap applies to this asset.
- **Owner:** the creative designer. **Runner:** the lead.
- **Verified on:** MOSS-Image in ComfyUI: one pilot on `nvidia-16gb`, 2026-12-12 (two runs of the edit template). FLUX.2 klein 4B on stable-diffusion.cpp and on mflux: unverified.

## Stage 3: Colour-and-depth variant (`image-control`, personal use only)

- **Need:** `image-control`, a new image that follows a photo's colour regions and depth.
- **First choice:** MOSS-Image Color & Depth Control in ComfyUI, entry `image.a.moss-image-control.comfy`, runtime ComfyUI. It is the only route: this stage needs ComfyUI, and the triage offers nothing else for the need. **Personal use only.** The template makes its own depth map with MoGe 3 (`moge_3_vitg_fp16.safetensors`), whose weights are CC BY-NC-SA 4.0: no commercial use, and company projects are refused. This stage is not offered for company work: the triage skips it, and the chain is hero, edit, cut-out, upscale. The control adapter is an unofficial community one whose maker repository was removed; the stack records it as Apache-2.0.
- **Other routes:** none.
- **Template or command:** ComfyUI template `image_moss_image_color_depth_control.json`, as shipped, ComfyUI 0.48.0 or newer. The reference photo is scaled to one megapixel; the control runs at strength 1 from 0 to 0.6 of the steps; 25 steps, CFG 3. The shipped template wires depth only: its `color_map` input is unconnected. Painting flat colour regions into that input is the way to use a colour map, and the colour map input was never tried.
- **Inputs:** the stage 1 or stage 2 file as the reference photo; region prompts (what each region holds, in sentences); an integer seed.
- **Output:** `media/assets/<asset>-variant-a<attempt>.png` and its provenance file, with "personal use only (MoGe 3, CC BY-NC-SA 4.0)" in `notes`. The file does not go into a company deliverable.
- **Check:** the layout of the reference holds (the regions sit where they did); no stray text; the file check. Say that depth, not colour, steered it.
- **Owner:** the creative designer; the user confirms personal use. **Runner:** the lead.
- **Verified on:** one pilot on `nvidia-16gb`, 2026-12-12, two runs with the template's own sample photo, depth only. The colour map and a project photo: unverified.

## Stage 4: Cut-out (helper)

- **Need:** background removal; the triage lookup is `triage.mjs helpers`, not an option card.
- **First choice:** BiRefNet v2 general in ComfyUI, helper `image.helper.birefnet-v2-dis5k`, runtime ComfyUI 0.48.0 or newer, core nodes only. Its weights carry the DINOv3 License of their backbone: show it to the user, link first; it is accepted once and recorded in the project record (`licenceAccepted`) only on the user's own yes. Until then the lookup prints BiRefNet v1 (`image.helper.birefnet-v1`, MIT, no acceptance), which is cleaner on hair.
- **Other routes:** BiRefNet v2 light, large-photo and camouflage files. WeVisOne-VL 2B (Apache-2.0) cuts out only what the user names: ask in the user's own words before the run; with no answer, run nothing. RMBG-3.0 is personal use only and was not run. Without ComfyUI: the plain BiRefNet pick, whose runner is unverified.
- **Template or command:** `utility_birefnet_v2_remove_background.json` (v1: `utility_birefnet_remove_background.json`), unchanged, run by hand in ComfyUI. Resolution 1024; 2048 or more with the large-photo file.
- **Inputs:** one stage file (stage 1, 2 or 3).
- **Output:** `media/assets/<asset>-cutout-a<attempt>.png` with a transparent background, and its provenance file (`prompt`: none; `inputImages`: the source file).
- **Check:** open it over a dark and a light backdrop: edges, hair, glass and shadow; the pilot saw a faint halo on fine hair with v2. The file check.
- **Owner:** the creative designer. **Runner:** the lead.
- **Verified on:** BiRefNet v2 general, v2 light, v1 and WeVisOne-VL 2B: one pilot each on `nvidia-16gb`, 2026-12-11 (two pictures, not a clean ComfyUI install). The plain BiRefNet route, RMBG-3.0 and the 4B file: unverified.

## Stage 5: Upscale (helper)

- **Need:** an upscale of the chosen file for delivery.
- **First choice:** the line `triage.mjs helpers` prints for this machine. With ComfyUI found it names SeedVR2 (built in, ComfyUI 0.28.0 or newer, Apache-2.0, 3B or 7B by fit) and Kandinsky ImageSR 2.0 INT8 ConvRot (MIT). Kandinsky runs only through the maker's custom node, needs an NVIDIA card with 12 GB and up and ComfyUI 0.47.0 or newer, and its install runs pip in ComfyUI's Python: this Skill does not run it, and the user decides. It invents detail it cannot know (a small face came back as a different face), so use it to sharpen, never to recover; photos were not tested. Without ComfyUI: SeedVR2 on stable-diffusion.cpp, experimental, where the lookup offers it.
- **Other routes:** none in the stack. Real-ESRGAN-ncnn-vulkan is held.
- **Template or command:** SeedVR2: ComfyUI's built-in SeedVR2 workflow. Kandinsky: the node's `LoadKandinskyImageSR` and `KandinskyImageSRUpscale` nodes with the local model bundle. stable-diffusion.cpp: `sd-cli -M dgl --script <seedvr2 script>.dgl`, read the helper card first.
- **Inputs:** the file to deliver and a target of 2K or above on the long side. Upscale last: after the cut-out when one is wanted.
- **Output:** `media/assets/<asset>-2k-a<attempt>.png` and its provenance file. Sizes above 1024 pixels are outside the generation fit figures; say so.
- **Check:** compare with the input at 100 percent: sharpness without invented detail, faces and logos not changed, edges and alpha kept. The file check.
- **Owner:** the creative designer; the user for any custom-node install. **Runner:** the lead.
- **Verified on:** Kandinsky ImageSR: one pilot, 2026-12-07 to 2026-12-10, on one 16 GB NVIDIA card; no 12 GB card was run. SeedVR2 is unverified on every machine class, and so is the stable-diffusion.cpp route.
