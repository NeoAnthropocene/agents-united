# Local image generation (rung 3, local)

The generated (local) rung sits beside the hosted rung on rung 3 of [the sourcing ladder](ladder.md). It shares the same go-ahead, the same cap of two regenerations per asset, the same prompt rules and the same provenance requirement.

## Availability

Offer the local rung **only when `creative-tech-triage` is installed** in this install. Never assume it is present, and never offer local generation when it is absent.

## Roles and the no-shell split

Local generation goes only through `creative-tech-triage` (option A for need `image`, or `image-edit`) and its consents:

1. **The creative designer holds no shell.** She cannot run `creative-tech-triage`, check system specs, download weights or run `stable-diffusion.cpp`. When local generation is an option, she writes the prompt (English, under 4,000 characters, scene in sentences, positive form, no text, logos or real people), an integer `seed`, and the placement size (`aspectRatio`, `imageSize: "1K"`, `width`, `height` — at most 1024 pixels on the long side, for example 816 x 1024 for 4:5 as a placeholder value; other sizes unverified), and puts the generation request under **Open items** for the lead.
2. **The lead holds the shell.** The lead runs `creative-tech-triage` for need `image` with `--realism yes`, hands its `ask-user` question to the user word for word, records the pick, shows and records the licence acceptance and any large-download or machine-wide consent, and only after the go-ahead runs the download (`fetch-stack.mjs`) and the pinned `stable-diffusion.cpp` runtime (`sd-cli`), saving the output inside the project.
3. **Inspection and provenance.** Once the file is saved inside the project, the creative designer opens it with `Read`, names any defects and what a downscaled copy could not show, and writes the local provenance record beside it.

## Go-ahead, cap and unverified figures

- **Before the first run**, present the local go-ahead (using the local variant of `image-generation`'s `assets/go-ahead-card.md`): number of images, size and ratio, model from the triage stack, that the prompt stays on this computer, the download size and setup time that `creative-tech-triage` prints, and the licence line the triage prints.
- **Cost and cap:** local images have no money charge (`estimatedCostUsd: 0`), while download size and setup time still apply. The cap of at most **two regenerations per asset** (three calls in all) still applies, each changing one instruction with a new file name and recorded integer `seed`.
- **Unverified status and sizes:** no local model or runtime build is claimed as working or tested; every speed, memory and setup-time figure from the triage is **unverified** until the maintainer's pilot on that machine class. The triage's memory estimate holds only up to 1024 x 1024 (with a 512 x 512 smoke test), so local images stay at most 1024 pixels on the long side (for example 816 x 1024 for 4:5); other sizes unverified.

## Provenance and lead check

Write `<image>.provenance.json` beside every local image using [../assets/provenance-template-local.json](../assets/provenance-template-local.json) (`route: "local"`, `server`, `model`, 40-hex `modelRevision`, `runtime`, integer `seed`, `parameters` with `aspectRatio`, `imageSize`, `width`, `height`, `steps`, `approvedBy`, `estimatedCostUsd: 0`, `disclosure` with `"no provider mark"`, `inputImages`, `usedIn`, `notes`). Keep every path project-relative: never write an absolute path, a user-name field or a token-like string. Ask the lead to run `image-check.mjs <folder> --stamp` as on the hosted rung.
