<!-- creative-tech-triage generated: do not edit; run node scripts/triage.mjs page references/stacks/image.json -->
# image stack

Read on 2026-11-30. Every route is unverified until a pilot on a machine class is recorded.

## Runtimes

### leejet/stable-diffusion.cpp (stable-diffusion-cpp)

Tag master-1117-0d71f96, commit 0d71f963af9c..., licence MIT, about 2 minutes of setup.

| OS | Arch | Backend | Asset | Bytes | Companion |
|---|---|---|---|---|---|
| windows | x64 | cpu | sd-master-0d71f96-bin-win-cpu-x64.zip | 19008855 | none |
| windows | x64 | cuda | sd-master-0d71f96-bin-win-cuda12-x64.zip | 413016565 | cudart-sd-bin-win-cu12-x64.zip (563452046 bytes) |
| windows | x64 | vulkan | sd-master-0d71f96-bin-win-vulkan-x64.zip | 30965090 | none |
| windows | x64 | rocm | sd-master-0d71f96-bin-win-rocm-10.1.0-x64.zip | 284834468 | none |
| linux | x64 | cpu | sd-master-0d71f96-bin-Linux-Ubuntu-26.04-x86_64.zip | 30827904 | none |
| linux | x64 | vulkan | sd-master-0d71f96-bin-Linux-Ubuntu-26.04-x86_64-vulkan.zip | 43914377 | none |
| linux | x64 | rocm | sd-master-0d71f96-bin-Linux-Ubuntu-24.04-x86_64-rocm-10.1.0.zip | 323476075 | none |
| macos | arm64 | metal | sd-master-0d71f96-bin-Darwin-macOS-26.7.2-arm64.zip | 39655803 | none |

## Option A: free models on this computer

### Z-Image Turbo (text to image) (`image.a.z-image-turbo`)

Tasks: image. Languages: any. Maker: Tongyi-MAI/Z-Image-Turbo.
Licence: Apache License 2.0 (Apache-2.0), commercial use yes.
Evidence: verified-listing. Pilots: none (unverified).

| Package | Precision | Slot | Repo | Revision | Path | Bytes | SHA-256 |
|---|---|---|---|---|---|---|---|
| z_image_turbo_q8_0 | q8_0 | diffusion_model | leejet/Z-Image-Turbo-GGUF | c61c0e422dc8... | z_image_turbo-Q8_0.gguf | 6577440704 | df1c5baa86d1398c... |
| z_image_turbo_q8_0 | q8_0 | llm | unsloth/Qwen3-4B-Instruct-2507-GGUF | a06e946bb6b6... | Qwen3-4B-Instruct-2507-Q8_0.gguf | 4280405600 | 391c1e410fd9f4cf... |
| z_image_turbo_q8_0 | q8_0 | vae | Comfy-Org/Z-Image-Turbo | 6fc90a3b1b65... | split_files/vae/ae.safetensors | 335304388 | afc8e28272cd15db... |
| z_image_turbo_q6_k | q6_k | diffusion_model | leejet/Z-Image-Turbo-GGUF | c61c0e422dc8... | z_image_turbo-Q6_K.gguf | 5263239104 | 319f627beac8059b... |
| z_image_turbo_q6_k | q6_k | llm | unsloth/Qwen3-4B-Instruct-2507-GGUF | a06e946bb6b6... | Qwen3-4B-Instruct-2507-Q4_K_M.gguf | 2497281120 | 3605803b982cb64a... |
| z_image_turbo_q6_k | q6_k | vae | Comfy-Org/Z-Image-Turbo | 6fc90a3b1b65... | split_files/vae/ae.safetensors | 335304388 | afc8e28272cd15db... |
| z_image_turbo_q4_k | q4_k | diffusion_model | leejet/Z-Image-Turbo-GGUF | c61c0e422dc8... | z_image_turbo-Q4_K.gguf | 3864250304 | 14b375ab4f226bc5... |
| z_image_turbo_q4_k | q4_k | llm | unsloth/Qwen3-4B-Instruct-2507-GGUF | a06e946bb6b6... | Qwen3-4B-Instruct-2507-Q4_K_M.gguf | 2497281120 | 3605803b982cb64a... |
| z_image_turbo_q4_k | q4_k | vae | Comfy-Org/Z-Image-Turbo | 6fc90a3b1b65... | split_files/vae/ae.safetensors | 335304388 | afc8e28272cd15db... |

### FLUX.2 klein 4B (image edits) (`image.a.flux2-klein-4b`)

Tasks: image-edit, image. Languages: any. Maker: black-forest-labs/FLUX.2-klein-4B.
Licence: Apache License 2.0 (Apache-2.0), commercial use yes.
Evidence: verified-listing. Pilots: none (unverified).

| Package | Precision | Slot | Repo | Revision | Path | Bytes | SHA-256 |
|---|---|---|---|---|---|---|---|
| flux2_klein_4b_q8_0 | q8_0 | diffusion_model | leejet/FLUX.2-klein-4B-GGUF | 3b1f5a9dc3ab... | flux-2-klein-4b-Q8_0.gguf | 4300629440 | 0bba6951258ec8f9... |
| flux2_klein_4b_q8_0 | q8_0 | llm | unsloth/Qwen3-4B-GGUF | 22c9fc8a8c77... | Qwen3-4B-Q8_0.gguf | 4280405792 | eed555233267a33c... |
| flux2_klein_4b_q8_0 | q8_0 | vae | Comfy-Org/Flux-2-Klein-4B | 5b3abca5c0dc... | split_files/vae/flux2-vae.safetensors | 336211292 | 868fe7b343cc8f3a... |
| flux2_klein_4b_q4_0 | q4_0 | diffusion_model | leejet/FLUX.2-klein-4B-GGUF | 3b1f5a9dc3ab... | flux-2-klein-4b-Q4_0.gguf | 2460378560 | d1023499ef3f2f82... |
| flux2_klein_4b_q4_0 | q4_0 | llm | unsloth/Qwen3-4B-GGUF | 22c9fc8a8c77... | Qwen3-4B-Q4_K_M.gguf | 2497281312 | f6f8517777098610... |
| flux2_klein_4b_q4_0 | q4_0 | vae | Comfy-Org/Flux-2-Klein-4B | 5b3abca5c0dc... | split_files/vae/flux2-vae.safetensors | 336211292 | 868fe7b343cc8f3a... |

## Option B: online services

- **The image-gen server (Gemini, OpenAI or Seedream)** (`image.b.image-gen`): image, image-edit; server image-gen; the lead adds the image-gen server with your own provider key, about 5 minutes and a restart of the session. Cost: See image-generation/references/providers.md for image prices (read 2026-11-29, Seedream last read 2026-10-09).

- **Comfy Cloud** (`image.b.comfy-cloud`): image, image-edit; server comfy-cloud; the lead adds the Comfy Cloud server (https://cloud.comfy.org/mcp) and you sign in with your Comfy account, then restart the session. Cost: Standard USD 20 a month; credits pay for active GPU time and Partner Nodes; 5 free runs for new users who sign up with Google or GitHub (read 2026-12-01, comfy.org/pricing).

## Option C: external Skills

- **Illustration style Skills (vector, no AI model)** (`image.c.illustration-styles`): image; catalog entries `mengto/illustration-flat`, `mengto/illustration-outlined-cartoon`, `mengto/illustration-bold-pop`, `mengto/illustration-line-interior`, `mengto/illustration-flat-with-black`, `mengto/illustration-framed-panel`, `mengto/illustration-grainy-gouache`, `mengto/illustration-ink-sketch`, `mengto/illustration-vintage-emblem`, `mengto/illustration-halftone-line`, `mengto/illustration-one-line`, `mengto/illustration-isometric-mono`, `mengto/illustration-teal-spot`, `mengto/illustration-two-colour-brush` in external-skill-catalog entries/image.json, which holds their licence lines and cautions.

## Option D: bundled helpers

- **Art drawn in code (SVG and CSS)** (`image.d.coded-art`): image; helpers .

## Notes

- Every revision is a commit read on 2026-11-30 through the Hub API; every repository was ungated on that day and holds no pickle file.
- stable-diffusion.cpp cuts a release for every merged commit and warns that options may change; this stack pins master-1117-0d71f96 (2026-11-22), at least 7 days old as O7 asks.
- stable-diffusion.cpp has no model manager and checks no hashes: fetch-stack checks the size and SHA-256 of every file.
- Fit: the files of a package load together, so the memory need is their sum x 1.25 + 1 GiB at up to 1024 x 1024. When the set does not fit a graphics card, the text encoder stays in system memory (--clip-on-cpu --vae-on-cpu --vae-tiling) and the card needs only the diffusion model x 1.25 + 1 GiB.
- On a processor the Q4 rung is tried first: image models are memory-bound and Q8 doubles the memory for little visible gain.
- Z-Image Turbo and FLUX.2 klein 4B use different text encoders and VAEs, so a job that needs both downloads both sets.
- Every route is unverified on every machine class: no pilots yet (O9).
