# Local image generation (rung 3, local)

The generated (local) rung sits beside the hosted rung on rung 3 of [the sourcing ladder](ladder.md). It shares the same go-ahead, the same cap of two regenerations per asset, the same prompt rules and the same provenance requirement.

## Availability

Offer the local rung **only when `creative-tech-triage` is installed** in this install. Never assume it is present, and never offer local generation when it is absent.

## Roles and the shell

Local generation goes only through `creative-tech-triage` and its consents. Its option A covers three needs, each only where its fit rule allows: `image` (Z-Image Turbo, MOSS Image and Qwen-Image 2.1 on stable-diffusion.cpp; in ComfyUI the same three plus Ideogram 4.6 and FLUX 3 klein), `image-edit` (FLUX.2 klein 4B on stable-diffusion.cpp; MOSS-Image, Qwen-Image 2.1, Ideogram 4.6 and FLUX 3 klein in ComfyUI) and `image-control` (MOSS-Image colour and depth control in ComfyUI, personal use only). On Apple silicon, mflux is a second way to run Z-Image Turbo and FLUX.2 klein 4B. Qwen-Image 2.1 is non-commercial; Ideogram 4.6 and FLUX 3 klein carry licence conditions that the triage prints:

1. **The creative designer runs the local job.** She holds a guarded shell. She runs `creative-tech-triage` for need `image` with `--realism yes` (adding `image-edit` or `image-control` when the job has those steps) and writes the prompt (English, under 4,000 characters, scene in sentences, positive form, no text, logos or real people), an integer `seed`, and the placement size (`aspectRatio`, `imageSize: "1K"`, `width`, `height` — at most 1024 pixels on the long side, for example 816 x 1024 for 4:5 as a placeholder value; other sizes unverified). `image-edit` and `image-control` also need the input image: a project-relative path, which for `image-control` is the colour or depth picture. Nothing is fetched or run before the pick, the licence acceptance and the go-ahead. Then she runs the download (`fetch-stack.mjs`) and the job on the runtime of the entry the user picked, following its runtime card: the pinned `stable-diffusion.cpp` (`sd-cli`) or mflux build. ComfyUI entries run the template the triage names, in the user's ComfyUI, once the project's model folder is registered with it. The output is saved inside the project.
2. **The lead asks the user.** The lead puts the triage's `ask-user` question to the user word for word, records the pick, shows and records the licence acceptance and any large-download or machine-wide consent, and gives the go-ahead.
3. **Inspection and provenance.** Once the file is saved inside the project, the creative designer opens it with `Read`, names any defects and what a downscaled copy could not show, and writes the local provenance record beside it.

## ComfyUI templates

Which workflow does which job is in `creative-tech-triage/references/workflows/index.md`; its `run-template.mjs` runs one as it is.

A ComfyUI entry runs one of Comfy-Org's own templates, from `Comfy-Org/workflow_templates` at revision `9c8a4c61` (pinned in the stack with its SHA-256). Before the first run, apply the entry's `Workflow` line on the stack page `creative-tech-triage/references/stacks/image.md`: some templates name a loader file that this lane replaces. The fit rule, the licence card and the smoke test are in `creative-tech-triage/references/image.md`. Name the template that matches the need in the provenance record.

| Entry | `image` | `image-edit` or `image-control` |
|---|---|---|
| Z-Image Turbo | `image_z_image_turbo_int8.json` or `image_z_image_turbo.json` (one per package) | none |
| MOSS-Image | `image_moss_image_t2i.json` | `image_moss_image_edit.json` |
| MOSS-Image colour and depth control (personal use only) | none | `image_moss_image_color_depth_control.json` (as shipped, the depth map only; a colour map needs one link added by hand) |
| Qwen-Image 2.1 (non-commercial) | `image_qwen_image_2_1_t2i.json` | `image_qwen_image_2_1_image_edit.json` |
| Ideogram 4.6 dev (licence conditions) | `image_ideogram_4_6_text_to_image.json` | `image_ideogram_4_6_image_edit.json` |
| FLUX 3 klein (licence conditions) | `image_flux3_klein_distilled_t2i.json` | `image_flux3_klein_distilled_image_edit.json` |

**Ideogram 4.6 edits** have a script and a table from the request to the function (product, clothes, words, skin, light, style, end frame): `generative-media-prompting`, `references/ideogram-playbook.md`. The script runs the graph of the two pinned templates, so nothing is set by hand.

## Go-ahead, cap and unverified figures

- **Before the first run**, present the local go-ahead (using the local variant of `image-generation`'s `assets/go-ahead-card.md`): number of images, size and ratio, model from the triage stack, that the prompt stays on this computer, the download size and setup time that `creative-tech-triage` prints, and the licence line the triage prints.
- **Cost and cap:** local images have no money charge (`estimatedCostUsd: 0`), while download size and setup time still apply. The cap of at most **two regenerations per asset** (three calls in all) still applies, each changing one instruction with a new file name and recorded integer `seed`.
- **Unverified status and sizes:** no local model or runtime build is claimed as working or tested; every speed, memory and setup-time figure from the triage is **unverified** until the maintainer's pilot on that machine class. The triage's memory estimate holds only up to 1024 x 1024 (with a 512 x 512 smoke test), so local images stay at most 1024 pixels on the long side (for example 816 x 1024 for 4:5); other sizes unverified.

## Provenance and lead check

Write `<image>.provenance.json` beside every local image using [../assets/provenance-template-local.json](../assets/provenance-template-local.json) (`route: "local"`, `server`, `model`, 40-hex `modelRevision`, `runtime`, integer `seed`, `parameters` with `aspectRatio`, `imageSize`, `width`, `height`, `steps`, `approvedBy`, `estimatedCostUsd: 0`, `disclosure` with `"no provider mark"`, `inputImages`, `usedIn`, `notes`). Keep every path project-relative: never write an absolute path, a user-name field or a token-like string. Ask the lead to run `image-check.mjs <folder> --stamp` as on the hosted rung.
