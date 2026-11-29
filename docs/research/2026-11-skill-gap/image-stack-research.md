# Image tech stack for `creative-tech-triage`: Option A (local open models), plus B, C and D in brief

*Revised 2026-11-28 after your review: Z-Image Turbo is now the default generator, non-commercial models stay in with an intended-use question, the region rule is applied, and the full sd.cpp model list is in [image-model-catalogue.md](image-model-catalogue.md).*

This file fills the **image** gap in section 6 of [tech-triage-report-v2.md](tech-triage-report-v2.md). It uses the same shape as the sound catalogue there: one runtime, a model catalogue with sizes per quantization, the fit rule, a worked selection, speed honesty, licences and the stack-entry fields. Sibling threads cover video and 3D.

Research only. Repository `NeoAnthropocene/agents-united`, branch `dev` at `55bbb70` (2026-11-28, fresh clone). Outside sources read on 2026-11-28. Nothing was installed, committed or pushed, and no personal or project details went to any outside service.

**Verified** means I read it in source, a release page, a licence file or a Hugging Face file listing. **Claimed** means a README, model card, issue, blog or third-party page says it. **Estimated** means my own arithmetic or extrapolation.

> **How the Hugging Face data was read.** As before, this container cannot reach `huggingface.co` directly (proxy 403). File lists (`/api/models/<repo>/tree/main`), revision pins (`/api/models/<repo>`, field `sha`) and licence files were read through Firecrawl. Sizes below are the listed byte counts, shown in decimal GB. Full byte counts, SHA-256 values and revision shas are kept in the research notes; the ones the catalogue needs first are in the tables.

---

## 1. The short answer

- **Runtime: `stable-diffusion.cpp` (sd.cpp), by leejet.** It is the image twin of audio.cpp: C++ on `ggml`, MIT licence, prebuilt binaries for Windows, Linux and macOS, no Python, and it reads GGUF files. It covers nearly every current open image family, including editing. Verified.
- **On a Mac, sd.cpp is the default too** (your decision, 2026-11-29). **`mflux`** (MLX, MIT) stays as the faster option for users who accept Python 3.11 through `uv` and a full-precision download first.
- **Default picks for commercial work** (revised 2026-11-28 after your review, section 5a):
  - **Generation, every machine class: Z-Image Turbo** (Apache-2.0, 8 steps). It has the best evidence of any open model here: four measured machines, including a 16 GB MacBook Air M5 and a 4 GB laptop GPU, and a pinned, SHA-checked file set to copy. On a CPU-only 16 GB machine use Q4_K (about **6.7 GB** download); with 24 GB or more, or a GPU, use Q8_0 (about **11.2 GB**).
  - **Editing, and the fastest CPU option: FLUX.2 [klein] 4B** at Q4_0 (Apache-2.0, 4 steps, edits from a reference image). About **5.3 GB**.
  - **Fast drafts:** SDXL-Turbo or SD-Turbo. Both are conditional: free only under USD 1M yearly revenue, with registration and a credit line.
  - **Large machine or GPU:** Qwen-Image (Apache-2.0, 20B) and Qwen-Image-Edit-2511 (Apache-2.0).
- **Honest speed:** on a CPU, a 1024 x 1024 image from a modern model takes **minutes, not seconds**. Only one-step distilled models at 512 x 512 run in seconds. Nobody publishes official sd.cpp CPU timings, so the 5-second test (for images: one small image, section 7) is the evidence.
- **A ComfyUI the user already has is used, never installed** (agreed in the video thread, 2026-11-29). The probe finds a running or Desktop ComfyUI without network or installs, and Option A is then offered as "Use open-source models in your ComfyUI". On an NVIDIA or AMD GPU it beats sd.cpp. The official local **Comfy MCP** (`comfy-mcp`) is suggested as the way to drive it (section 2.5).
- **Python tools go through uv** (your rule, 2026-11-29): mflux, rembg, `comfy-cli` and `comfy-mcp` are installed with `uv tool install <name>==<pin>` (or a uv environment inside the project folder), never with pip.
- **Non-commercial models stay in the catalogue** (your decision, 2026-11-28). The lead first asks what the images are for: a personal or non-commercial project, or a company or client project that needs clear rights. The answer filters the list (section 3.5). The FLUX [dev] family and Qwen-Image 2.1 are then offered only for personal use.

---

## 2. Runtimes

### 2.1 stable-diffusion.cpp: the Option A engine

| | Finding | Status |
|---|---|---|
| What it is | C/C++ diffusion inference on `ggml`: `sd-cli` and `sd-server` (web UI plus HTTP API) | Verified, [repo](https://github.com/leejet/stable-diffusion.cpp) |
| Licence | MIT, (c) 2023 leejet. **Model weights keep their own licences.** | Verified, LICENSE |
| Latest release | `master-1151-d68f288`, 2026-11-28. A release is cut for **every merged commit** (about 10 in 20 hours). The README warns that "API and command-line option may change frequently." | Verified, [releases](https://github.com/leejet/stable-diffusion.cpp/releases) |
| Prebuilt binaries | Windows CPU 18 MB, Vulkan 30 MB, CUDA 12 401 MB (plus a 537 MB cudart zip), ROCm 275 MB; Linux (Ubuntu 26.04) CPU 30 MB, Vulkan 42 MB; Linux (Ubuntu 24.04) ROCm 312 MB; macOS arm64 38 MB. Each has a SHA-256 on the release page. | Verified |
| Missing prebuilts | Linux CUDA, arm64 Windows and Linux, Intel Mac, SYCL, OpenCL: these need a source build. On Linux with NVIDIA, use the Vulkan zip. The Linux zips are named for Ubuntu 24.04 and 26.04, so older distributions may fail (glibc, not tested). | Verified (assets); risk estimated |
| Backends | CPU (AVX, AVX2, AVX512), CUDA, Vulkan, Metal, OpenCL, SYCL, ROCm | Claimed, README |
| Metal | `docs/build.md`: Metal has "some issues ... on very large matrices, making it highly inefficient at the moment". | Verified |
| Image models | SD 1.x/2.x, SD-Turbo, SDXL, SDXL-Turbo, distilled SD (SSD-1B, Vega, Tiny SD, SDXS), SD3/3.5, PixArt, FLUX.1, FLUX.2 (dev, klein 4B/9B), FLUX.3 Image Klein, Chroma, Qwen-Image, Qwen-Image 2.1, Z-Image, Iris, HiDream-O1, Krea 2 and about twenty newer families (one page each in `docs/models/`) | Verified, docs folder |
| Not supported | Sana, Lumina-Image 2, HiDream-I1 (only HiDream-O1) | Verified (no docs page, grep) |
| Editing | img2img, inpainting (`--mask`), reference-image editing (`-r`) for FLUX.1 Kontext, Qwen-Image-Edit and FLUX.2/3 klein, ControlNet (SD 1.5; Z-Image via scripting), LoRA, PhotoMaker, IP-Adapter, ESRGAN upscaling (`-M upscale`) | Verified, docs |
| Memory flags | `--offload-to-cpu`, `--params-backend disk`, `--max-vram`, automatic segmented execution when a model does not fit, `--vae-tiling`, `--clip-on-cpu`, `--vae-on-cpu`, `--mmap`, `--flash-attn` | Verified, `docs/guides/performance.md` |
| Server | `sd-server --model-dir models/`: OpenAI-style `/v1/images/generations` and `/v1/images/edits`, an A1111-style `/sdapi/v1/*`, a native API, async jobs | Verified, `examples/server/api.md` |
| Model manager | **None.** The server scans `models/{diffusion_models,text_encoders,vae,loras,...}`; its recipes only show a Hugging Face link. Files must be fetched by hand, and multi-file models need a diffusion model, a text encoder and a VAE. sd.cpp checks no hashes. | Verified, `model_catalog.cpp` |
| Published numbers | Only SD 1.x at 512 x 512: RAM about 2.3 GB at f16, 2.0 GB at q4_0, 1.5 GB at q4_0 with flash attention (no hardware named). **No CPU timing table.** | Verified, `docs/guides/quantization_and_gguf.md` |
| Used by | Python, Go, C# and Rust bindings, LocalAI, KoboldCpp, FastSD CPU (for FLUX.2 GGUF) | Verified, `docs/ecosystem.md` |

**What this means for the Skill.** Unlike audio.cpp, sd.cpp has no model manager and no `model_specs/*.json`. The catalogue (`stacks/image.json`) must therefore carry what audio.cpp's specs carried: per package, the repo, **revision**, file path, size, SHA-256 and the slot it fills (`diffusion_model`, `llm`/text encoder, `vae`). A small download script fetches `https://huggingface.co/<repo>/resolve/<revision>/<file>` into the project's models folder and checks each SHA-256. The binary is pinned by release tag and SHA-256 and lives in the project folder too.

**Shared with video.** The video thread chose sd.cpp as its Option A runtime as well (Wan, LTX-2.x, HunyuanVideo 1.5; see [video-stack-research.md](video-stack-research.md), section 1). So one runtime card, `runtimes/stable-diffusion-cpp.md`, and one fetch script, `scripts/fetch-stack.mjs` (the video thread's name), should serve both modalities, with one pinned tag for both.

**Risks.** Flags change between releases, so the Skill pins one tested tag. Some quantizations give black images on some models (issue #1253, claimed). On GPUs sd.cpp is slower than ComfyUI: about 6.7 against 10.5 it/s on an RTX 4090 for FLUX.2 klein, and 1.6 to 3.7 times slower on AMD before a later optimisation (issue #1215, claimed).

### 2.2 mflux: the Apple-silicon alternative

- **What:** MLX image generation for Apple silicon. MIT, v0.24.0, commit on 2026-11-28 ([repo](https://github.com/filipstrand/mflux), verified).
- **Install:** `uv tool install mflux`, Python 3.11+ (verified, README). It can live in a `uv` environment inside the project folder.
- **Models:** Z-Image, FLUX.2 klein 4B/9B, FLUX.3 Image Klein, Krea 2, Qwen-Image (with Edit and 2.1), FIBO 2 editing with masks, SeedVR2 upscaling (verified, README).
- **Quantization:** 3, 4, 6 or 8-bit, applied **on load**. It downloads the full bf16 weights from Hugging Face first (for example about 15 GB for klein 4B and about 32 GB for klein 9B, claimed), unless a pre-quantized repo exists.
- **Memory, measured by the author on an M4 Pro with 64 GB:** FLUX.2 klein 4B weights 16.0 GB in bf16, 8.6 GB at 8-bit, 4.6 GB at 4-bit. Z-Image Turbo peaks at 7.5 GB for one image (verified, README).
- **Speed, community report:** FLUX.1 schnell, 1024 x 1024, 2 steps: about 19 to 21 s on an M4 Max and 33 to 35 s on an M4 Pro (claimed, [mflux issue #92](https://github.com/mflux-community/mflux/issues/92)).

**Trade-off against sd.cpp on a Mac:** mflux is much faster and covers editing well, but costs a Python install and roughly two to three times the download. sd.cpp needs no Python and downloads only the GGUF. Its own docs call Metal slow (and one user saw about 20 s per step for Z-Image Q3 on an M1 Air, issue #1145), but a community run of upstream sd.cpp on a 16 GB MacBook Air M5 made a 768 x 1344 Z-Image Turbo Q8_0 picture in 195 s (section 5a). **Decided 2026-11-29: sd.cpp is the Mac default; mflux is offered as the faster option with its Python and download cost stated.**

### 2.3 Other runtimes, and why they are not the default

| Runtime | Licence, activity | Why not the default | Where it still fits |
|---|---|---|---|
| **FastSD CPU** (rupeshs) | MIT, commit 2026-11-06 (verified) | Python, `uv` and CPU PyTorch; the speed claims are Intel-only (OpenVINO); converted weights come from the author's own Hugging Face repos, which is a trust question | The fastest published CPU numbers (section 7). An optional accelerator on Intel CPUs. It also ships a REST API and an MCP server. |
| **ComfyUI** (+ ComfyUI-GGUF) | GPL-3.0, v0.46.0 2026-11-18; ComfyUI-GGUF Apache-2.0, quiet since 2026-01 (verified) | Windows portable is 1.4 to 1.9 GB, elsewhere a Python venv with PyTorch; agents must write workflow JSON graphs; CPU mode is documented as "(slow)" | The fastest and broadest on NVIDIA or AMD GPUs. **Used when already installed** (section 2.5); never installed by the triage. |
| **diffusers** (Hugging Face) | Apache-2.0 | Largest footprint; SDXL at 10 steps took 26 minutes on a 12-core PC (verified, OnnxStream README) | Models sd.cpp lacks (Sana, Lumina 2). Not proposed. |
| **OnnxStream** | MIT (verified) | No prebuilt binaries; SDXL-Turbo 1 step takes 29 minutes on a Raspberry Pi Zero 2 | Tiny-memory devices only |
| **OpenVINO GenAI** | Apache-2.0, 2026.4.1 (verified) | A library that needs Python and model conversion | Through FastSD CPU |
| **DiffusionKit**, Apple **ml-stable-diffusion** | MIT | DiffusionKit stale since 2025-04; Apple's is legacy Core ML conversion | none |

### 2.4 Helpers an image role needs locally

| Need | Tool | Licence | Size | CPU | Status |
|---|---|---|---|---|---|
| Upscale x2 or x4 | sd.cpp `-M upscale` with a Real-ESRGAN `.pth` | sd.cpp MIT; the Real-ESRGAN weights' licence not read | about 64 MB per weight (from memory, not read) | yes | **Out under the pickle rule** (`.pth`), until a safetensors copy from an allowed owner is found ([format-selection-rule.md](format-selection-rule.md) section 6) |
| Upscale (GPU) | Real-ESRGAN-ncnn-vulkan | MIT, frozen since 2022 | small zips | needs Vulkan | Verified |
| Upscale (GUI) | Upscayl | **AGPL-3.0** | | | Avoid as a dependency |
| Background removal | `rembg` with `u2netp`, `isnet-general-use` or BiRefNet weights | code MIT (verified); weights differ per model | not sized | yes, through onnxruntime | Needs Python; installed with uv (`uv tool install`), never pip |
| Background removal | BRIA **RMBG-2.0** | **CC BY-NC 4.0**, commercial use needs a paid agreement; gated | 0.2B | yes | Verified. **Never a default.** rembg's `bria-rmbg` option uses it. |

### 2.5 Using a ComfyUI the user already has (agreed 2026-11-29, shared with video)

The video thread proposed this and you agreed; the same rule fits images, so the probe and the wording are shared with [video-stack-research.md](video-stack-research.md) section 1a.

**Detection (read-only, no network, no install, no disk-wide search):**
1. **Running?** `GET http://127.0.0.1:8188/system_stats` (also port 8000) returns the ComfyUI version, PyTorch version and each GPU with total and free VRAM. Keep only the version and device fields; the same answer carries the launch command line, which can hold private paths. `GET /object_info/UnetLoaderGGUF` shows whether the GGUF loader node is there.
2. **Comfy Desktop installed?** Check its documented folders (Windows `%APPDATA%\Comfy Desktop`, macOS `~/Library/Application Support/Comfy Desktop`, Linux `~/.config/comfyui-desktop-2`, installs under `ComfyUI-Installs`).
3. **`comfy` CLI on the PATH?** `comfy which` names its workspace.
4. Nothing found: the lead may ask once, "Do you already use ComfyUI? If so, start it once." Otherwise nothing changes.

**What a found ComfyUI changes for images:**
- Option A is offered as **"Use open-source models in your ComfyUI"**: nothing to install for the runtime, only model files to download (same stacks, same licence and mirror rules as section 3.6).
- **On an NVIDIA or AMD GPU it ranks first.** ComfyUI is faster there (about 10.5 against 6.7 it/s for FLUX.2 klein on an RTX 4090, section 2.1) and it runs families sd.cpp lacks, such as HiDream-I1. Comfy-Org's fp8 safetensors (Krea 2, Fibo 2.0, SD 3.5) load natively, so the GGUF node is needed only for GGUF stacks.
- **On a Mac it does not replace sd.cpp by default.** ComfyUI's own MCP page advises Mac users to use the cloud for large open models; for the small image defaults (Z-Image Turbo, FLUX.2 klein 4B) either runtime works, so the card shows both and keeps sd.cpp as the default.
- **On CPU-only machines it is not offered** for generation (ComfyUI's CPU mode is documented as slow); sd.cpp stays.
- **Models stay inside the project folder.** That needs one setting in the user's ComfyUI (an extra model folder through Desktop "Manage Storage" or `extra_model_paths.yaml`), so the lead asks once before changing it.

**How the agent drives it: suggest the official local Comfy MCP** (your comment of 2026-11-29). Comfy's first-party local server [`comfy-mcp`](https://github.com/Comfy-Org/comfy-mcp) drives the user's own ComfyUI over stdio (VERIFIED, [docs.comfy.org/agent-tools/mcp](https://docs.comfy.org/agent-tools/mcp.md), read 2026-11-29):
- **Tools:** `server_info` (call first), `run_workflow`, `job_status` / `wait_for_job`, `fetch_outputs(prompt_id, out_dir)`, `search_models` (model files on disk), `search_nodes` / `get_node` (the live install, custom nodes included), `validate_workflow` (pre-flight against `object_info`), `launch_comfyui` / `stop_comfyui`, `search_templates` / `fetch_template`.
- **Needs:** Python 3.10+, `comfy-cli` 1.14.0 or later on the PATH (it wraps every call), a ComfyUI workspace (an existing one is registered with `comfy set-default`), and a running ComfyUI for runs. Set `COMFY_BIN` when `comfy` lives in a virtualenv.
- **Setup is two installs the user approves, with uv** (your rule, 2026-11-29): `uv tool install "comfy-cli==<pin>"` and `uv tool install "comfy-mcp==<pin>"`, then `claude mcp add comfy-mcp -- comfy-mcp` (or a project `.mcp.json`). The triage only suggests it; `mcp-setup` does it after a yes.
- **Cost:** local runs are free; only partner-model nodes spend Comfy credits. It needs a client that starts local stdio servers (Claude Code or Desktop, Cursor; not claude.ai in a browser).
- **Licences and versions** (VERIFIED on PyPI, 2026-11-29): `comfy-mcp` 0.11.0 (2026-11-16), **AGPL-3.0-or-later or a Comfy commercial licence**; `comfy-cli` 1.29.0, GPL-3.0. We only run them as separate tools and never vendor or modify them, so the copyleft terms put no duty on the repo or the user's images. Both go on the tested-pins list (kind `pypi`).
- **Without the MCP** the agent can still post an API-format workflow to ComfyUI's `/prompt` and read `/history`, as the video report describes. The MCP is the suggested path because it adds pre-flight validation and output fetching.
- It sits next to the Comfy Cloud connection (Option B, section 9): the same Comfy account can have both, with separate sign-ins, and a too-heavy job can move to the cloud with the user's yes.

The tested-pins list gains: a ComfyUI version range, a ComfyUI-GGUF commit, `comfy-cli` and `comfy-mcp` versions, and one pinned API-format workflow per image stack.

---

## 3. The image model catalogue

> **Full list (added 2026-11-28 at your request):** every image family sd.cpp documents, 45 generation and editing families plus 10 upscalers and adapters, is in [image-model-catalogue.md](image-model-catalogue.md), with the per-family files, revisions and SHA-256s in [image-model-catalogue-details.md](image-model-catalogue-details.md) and a draft index in [image-model-index.json](image-model-index.json). The tables below keep the families that matter most for the defaults.

Sizes are the files you download. The **CPU set** is a Q4-class diffusion model plus a Q4_K_M text encoder plus the VAE. The **GPU set** is Q8_0 plus a larger encoder. Revision shas marked "pin at build" were not returned by the API read and must be pinned when the catalogue is built.

### 3.1 Light and mid models (the CPU and small-GPU tier)

| Family (params) | Task | GGUF repo @ revision | Diffusion file per quant (GB) | Companions (GB) | CPU set | GPU set | Steps | Licence, commercial use | sd.cpp / mflux |
|---|---|---|---|---|---|---|---|---|---|
| **FLUX.2 [klein] 4B** (3.9B) | text to image, reference edit | `leejet/FLUX.2-klein-4B-GGUF` @ `3b1f5a9d` | Q4_0 2.46, Q8_0 4.30 | Qwen3-4B Q4_K_M 2.50 / Q8_0 4.28; FLUX.2 VAE 0.34 | **5.29** | 8.92 | 4 (distilled); base 20 | **Apache-2.0: yes** (verified, BFL repo `e7b7dc27`) | yes / yes |
| **Z-Image Turbo** (6.15B) | text to image | `leejet/Z-Image-Turbo-GGUF` @ `c61c0e42` | Q2_K 2.59, Q3_K 3.14, Q4_0 3.68, **Q4_K 3.86**, Q5_0 4.54, Q6_K 5.26, Q8_0 6.58 | Qwen3-4B-Instruct-2507 Q4_K_M 2.50 / Q8_0 4.28; FLUX.1 VAE 0.34 | **6.70** | 11.19 | 8 | **Apache-2.0: yes** (verified, Tongyi-MAI repo `f332072a` and GGUF tag) | yes / yes |
| **FLUX.3 Image Klein** (5.5B) | text to image, edit | `leejet/flux-3-image-klein-GGUF` (pinned in notes) | Q2_K 2.28, Q3_K 2.81, Q4_K 3.51, Q5_K 4.17, Q6_K 4.87, Q8_0 6.15 | Qwen3-VL-4B (not sized, about 2.5 to 3 estimated); FLUX.2 VAE 0.34 | about 6.4 | about 10.8 | 16 in sd.cpp examples | **FLUX Kommunity License: conditional.** Outputs and production use only for "Qualifying Users" under **USD 5M** gross annual revenue (claimed: the original is gated; read via [flux3klein.org](https://flux3klein.org/license/) quoting §1.c and §2.a; card tag `flux-kommunity-license` verified). Gated download. | yes / yes |
| **SDXL-Turbo** (2.6B) | text to image, 512 px | `gpustack/stable-diffusion-xl-1.0-turbo-GGUF` | Q4_0 3.94, Q4_1 4.08, Q8_0 5.04, F16 6.94 (each includes CLIP and VAE, so quantizing barely shrinks it) | in file | 3.94 | 6.94 | 1 to 4 | **Stability AI Community: conditional** (under USD 1M yearly revenue including affiliates, register, "Powered by Stability AI"; outputs may not train foundation models). Verified, LICENSE.md dated 2024-07-05. The card metadata still says `sai-nc-community`, a stale label. | yes / no |
| **SD-Turbo** (0.87B) | text to image, 512 px | `stabilityai/sd-turbo` @ `b261bac6` | fp16 pipeline 2.58 | in set | 2.58 | 2.58 | 1 to 4 | Stability Community: conditional (same file, verified) | yes / no |
| **SDXS-512** | text to image, 512 px, drafts | `IDKiro/sdxs-512-0.9` | not sized | | small | | 1 | OpenRAIL++: yes, with use restrictions (card metadata) | yes / no |
| **SD 1.5** (0.86B) | text to image, inpaint, ControlNet | `gpustack/stable-diffusion-v1-5-GGUF`; base mirror `stable-diffusion-v1-5/stable-diffusion-v1-5` @ `451f4fe1` | Q4_0 1.75, Q8_0 1.88, F16 2.13 (all-in-one) | in file | 1.75 | 2.13 | 20 to 30 | CreativeML OpenRAIL-M: yes, with use restrictions passed on (verified) | yes / no |
| **SDXL base 1.0** (2.6B) | text to image, 1024 px | `stabilityai/stable-diffusion-xl-base-1.0` @ `46216598` | single file 6.94 (fp16, all-in-one); GGUF in gpustack and kostakoff, not sized | in file | 6.94 | 6.94 | 20 to 40 | OpenRAIL++: yes, with use restrictions (verified) | yes / no |
| **SSD-1B**, **Segmind-Vega** | text to image, SDXL-distilled | `segmind/*` | not sized | | | | with LCM-LoRA 4 to 8 | Apache-2.0 (card metadata) | yes / no |
| **FLUX.1 [schnell]** (12B) | text to image | `city96/FLUX.1-schnell-gguf` @ `f495746e` | Q2_K 4.01, Q3_K_S 5.21, Q4_0 6.77, **Q4_K_S 6.78**, Q5_K_S 8.26, Q6_K 9.83, Q8_0 12.69, F16 23.78 | T5-XXL Q4_K_M 2.90 / fp8 4.89; CLIP-L 0.25; FLUX.1 VAE 0.34 | 10.26 | 18.16 | 4 | **Apache-2.0: yes** (verified tag) | yes / yes |
| **Chroma1-HD** (8.9B) | text to image | `silveroxides/Chroma1-HD-GGUF` (pin at build) | sizes not read | T5-XXL; FLUX.1 VAE | about 8.7 | about 15 | 20 to 26, cfg 4 | Apache-2.0 (claimed, repo header) | yes / no |
| **SD 3.5 Large** (8.1B) | text to image | `city96/stable-diffusion-3.5-large-gguf` | Q4_0 4.77, Q5_0 5.77, Q8_0 8.78, F16 16.29 (no K-quants) | CLIP-L, CLIP-G, T5-XXL | about 9.3 | about 15.6 | 28 | Stability Community: conditional (card metadata) | original files only / no |

### 3.2 Heavy models (a GPU or 32 GB+ Apple machine)

| Family (params) | Task | GGUF repo | Diffusion file per quant (GB) | Companions (GB) | CPU set | GPU set | Licence, commercial use |
|---|---|---|---|---|---|---|---|
| **Qwen-Image** (20B) | text to image, strong text rendering | `QuantStack/Qwen-Image-GGUF` (pin at build); original `Qwen/Qwen-Image` @ `75e0b4be` | Q2_K 7.06, Q3_K_M 9.68, Q4_K_S 12.14, Q4_K_M 13.07, Q5_K_M 14.93, Q6_K 16.82, Q8_0 21.76 | Qwen2.5-VL-7B Q4_K_M 4.68 / Q8_0 8.10; VAE 0.25 | 17.08 | 30.12 | **Apache-2.0: yes** (verified) |
| **Qwen-Image-Edit-2511** (20B) | editing, multi-image | `unsloth/Qwen-Image-Edit-2511-GGUF` (pin at build) | Q3_K_M 9.92, Q4_K_M 12.84, Q5_K_M 15.40, Q6_K 17.95, Q8_0 22.35 | as Qwen-Image, plus an mmproj file (Q8 0.85) for image input | about 17.4 | about 30.7 | **Apache-2.0: yes** (verified, `Qwen/Qwen-Image-Edit-2511` @ `6f3ccc0b`) |
| Qwen-Image-Edit-2509 | editing | `QuantStack/Qwen-Image-Edit-2509-GGUF` | Q4_K_M 13.07, Q8_0 21.76 | as above | about 17.1 | about 30.1 | Apache-2.0 expected, not read; superseded by 2511 |
| HiDream-I1 Full (17B) | text to image | `city96/HiDream-I1-Full-gguf` | Q4_K_M 11.48, Q8_0 18.69 | T5-XXL, CLIP-L, CLIP-G, **Llama-3.1-8B** | about 20.7 | about 33 | MIT (claimed). **Not in sd.cpp**: ComfyUI only. 50 steps. |
| FLUX.2 [dev] (32B) | text to image, multi-reference edit | `city96/FLUX.2-dev-gguf` @ `ade5d688` | Q2_K 12.86, Q4_K_S 19.30, Q5_K_M 24.06, Q8_0 35.00 | Mistral-Small-3.2-24B Q4_K_M 14.33 | 33.97 | 41 to 60 | **Non-commercial weights** (see 3.3) |

### 3.3 Non-commercial or research-only weights (offered when the user says the work is personal or non-commercial)

| Family | Size class | What the licence says | Status |
|---|---|---|---|
| FLUX.1 [dev], FLUX.1 Kontext [dev] (12B; Kontext is the editing model) | CPU set about 10.3 to 10.4 GB | FLUX.1 [dev] Non-Commercial License. Weights: "Non-Commercial Purposes" only, and "use for revenue-generating activity or direct interactions with or impacts on end users ... is not a Non-Commercial purpose". Outputs: "You may use Output for any purpose (including for commercial purposes)", but not to train a competing model. | Verified, LICENSE.md in `city96/FLUX.1-dev-gguf` and `QuantStack/FLUX.1-Kontext-dev-GGUF` |
| FLUX.2 [dev] | see 3.2 | FLUX [dev] Non-Commercial License v2.0. Same outputs clause, plus: content filters **or** review of every output, and AI disclosure "to the extent required under applicable law". | Verified, LICENSE.txt |
| FLUX.2 [klein] 9B | CPU set 10.98 GB | Card tag `flux-non-commercial-license`; gated | Tag verified, text not read |
| Qwen-Image 2.1 (7.1B) | CPU set 9.90 GB | Qwen Research License: "FOR NON-COMMERCIAL PURPOSES ONLY". Wording on outputs not read. | Verified grant clause |

**Why they are not offered for client work.** The outputs clause sounds generous, but the same licence defines running the model for revenue-generating activity as not a non-commercial purpose. An agency making images for a paying client is that activity. So these models stay in the catalogue, marked `commercial: "no"`, and are offered only after the user says the project is personal or non-commercial (section 3.5). Repo note: plan 036 already records FLUX [dev] as "outputs commercial, weights non-commercial, a human confirms rights before client work".

### 3.5 Asking the intended use first (your decision, 2026-11-28)

Before it filters anything, the specialist needs one fact: what the images are for. The lead asks it once per project, in the same `ask-user` request as the A to D question or just before it, and records the answer in `media/project.json` as `usageIntent` (the field name the video thread uses, shared by all modalities):

> **Question:** What will these images be used for?
> - **Personal or non-commercial project** (hobby, study, a test, a pitch that will not be sold). Every model can be offered, including the non-commercial ones.
> - **Company or client project** (paid work, a product, marketing, anything that needs clear rights). Only models whose licence allows commercial use, plus revenue-limited ones with their heads-up.

> **And (approved in the 3D thread, 2026-11-28):** Are you or your client in the EU, the UK or South Korea?

The answer lives in `media/project.json` as `regionRestricted` (same name as the video thread), not in the System Specs sheet. A region-locked model is shown only on a clear "no"; an unanswered question counts as "yes".

**One image-specific wrinkle.** Two image families in sd.cpp, **MiniMax-H3-Image** and **P-H3-Image**, also exclude the **United States**, and their licence forbids using the weights *or their outputs* outside the permitted territory (cat-b read the MiniMax-H3-Image licence text in full; P-H3 ships the MiniMax H3 licence). **Decided 2026-11-29: the shared region line stays "EU, UK or South Korea". The USA is asked only when one of these models would be the pick**, as a one-line follow-up: "This model's licence also excludes the USA. Are you or your client in the USA?" The answer is added to `regionRestricted`; an unanswered follow-up counts as "yes", so the next model is picked instead. The video thread's MiniMax-H3 follows the same rule.

How the answer filters the catalogue:

| Licence class in the catalogue | Personal | Company or client |
|---|---|---|
| `yes` (Apache-2.0, MIT, OpenRAIL) | offered | offered |
| `conditional` (a revenue cap, registration or credit line) | offered | offered, with the heads-up naming the cap |
| `non-commercial` or `research-only` | offered, with a one-line note that it is for personal use only | not offered; the specialist says it left them out and why |
| `territory-excluded` (for example no licence in the EU, UK or South Korea) | offered only where the user is outside those territories | the same, and only if the licence also allows commercial use |
| `unclear` | offered with "licence not confirmed" | not offered until the licence is checked |

**A heads-up on copyright, separate from the licence.** A licence that allows commercial use says you may use the outputs. It does not make them copyrightable. In several places (the US Copyright Office's guidance, and the human-authorship rule in EU copyright law) a purely machine-generated image may have little or no copyright protection. A company project that needs to *own* the copyright should know that. This is general context, not legal advice, and I have not checked it for any one country. **Decided 2026-11-29: the company-project option carries this line:** "AI-generated images may not be protected by copyright; the licence only allows their use."

**Revenue-limit heads-ups (decided 2026-11-29: name each limit briefly).** A `conditional` model's card shows one short line with the limit and any step:

| Licence | Models | Heads-up line |
|---|---|---|
| Stability AI Community | SD-Turbo, SDXL-Turbo, SD 3.5 | "Free only while you and your client earn under USD 1M a year; register at stability.ai/community-license and credit 'Powered by Stability AI'." |
| FLUX Kommunity (claimed, licence text gated) | FLUX.3 Image Klein (+ Base) | "Free only while you and your client earn under USD 5M a year; above that, a paid licence from Black Forest Labs." |
| Krea Community | Krea 2 (Raw, Turbo) | "Free only while the company earns under USD 1M over the last 12 months." |


### 3.6 Downloads from mirrors (your decision, 2026-11-29)

**Rule.** The specialist shows the model's licence (name, link, the key sentence and any revenue limit). After the user accepts it in the chat, files may come from an **ungated mirror**, so no Hugging Face login is needed. Only these mirror owners are allowed: **leejet** (the sd.cpp maintainer), **city96**, **unsloth**, **QuantStack**, **Comfy-Org** and **timm** (Hugging Face's own model library; added 2026-11-29 for the 3D helper model, which mirrors Meta's gated original). A maker's own ungated repo (for example Tongyi-MAI, Qwen, Lightricks) is always allowed. Any other uploader is not used, even when an sd.cpp guide links it. The acceptance is stored in `media/project.json` as `licenceAccepted: [{ "model", "licence", "on" }]`. A mirror does not change the licence: the original terms still apply, and a mirror without a licence tag inherits the maker's licence.

Each sd.cpp guide links the maker's original and, for most models, an ungated mirror (as in `docs/models/flux3.md`: the gated `black-forest-labs/flux-3-image-klein` next to the ungated `leejet/flux-3-image-klein-GGUF`). Across `docs/models/*.md`, the five allowed owners account for about 140 of the Hugging Face links (Comfy-Org 85, unsloth 20, leejet 19, QuantStack 11, city96 6; counted in the clone @ fb226da).

| Gated original | Allowed ungated source | What changes | Evidence |
|---|---|---|---|
| FLUX.3 Image Klein (+ Base), BFL | `leejet/flux-3-image-klein-GGUF` (Q2_K to Q8_0) and `leejet/flux-3-image-klein-base-GGUF` | none; already the planned set | VERIFIED `gated: false` for the Klein repo (HF API, 2026-11-29); Base repo assumed the same |
| FLUX.2 klein 9B (+ Base), BFL | `leejet/FLUX.2-klein-9B-GGUF`, `leejet/FLUX.2-klein-base-9B-GGUF` | none | VERIFIED earlier (cat-c) |
| FLUX.2 dev, BFL | `city96/FLUX.2-dev-gguf` | none | VERIFIED earlier |
| FLUX.1 dev, Kontext dev, BFL | `leejet/FLUX.1-dev-gguf`, `city96`, `QuantStack/FLUX.1-Kontext-dev-GGUF` | none | VERIFIED earlier |
| SD 3.5 (Large, Turbo, Medium), stabilityai | `Comfy-Org/stable-diffusion-3.5` (fp8 and encoders), `city96/stable-diffusion-3.5-medium-gguf` | none | VERIFIED earlier |
| Krea 2 (Raw, Turbo), krea | `Comfy-Org/Krea-2`: diffusion models in fp8 (13.1 GB), int8 (13.5 GB), nvfp4 (7.7 GB), text encoder, VAE | **No GGUF from an allowed owner** (`realrebelai` is not allowed), so the CPU set grows from the Q4 GGUF to the fp8 file (about 13.1 GB plus encoder and VAE). Krea 2 moves to the 32 GB tier. | VERIFIED `gated: false`, file list (2026-11-29) |
| Fibo 2.0 (Dev, Edit Turbo), Bria | `Comfy-Org/Fibo-2.0`: int8 8.4 GB, bf16 16.5 GB, Qwen3-VL-4B encoder, FLUX.2 VAE | none | VERIFIED `gated: false` (2026-11-29) |
| Ideogram 4, ideogram-ai | `leejet/ideogram-4-GGUF`: Q4_0 pair only (2 × 5.64 GB) | **Q8 comes only from non-allowed uploaders**, so only Q4_0 is offered | VERIFIED `gated: false`, file list (2026-11-29) |
| SeFi-Image, SeFi-Image | none from an allowed owner (only `realrebelai`, made for ComfyUI) | **Shown only with a "step first": the user logs in to Hugging Face and accepts the terms on the original repo** | VERIFIED search (2026-11-29) |

**Ungated files from uploaders that are not allowed, swapped:**

| Was | Now | Change |
|---|---|---|
| `mradermacher/Qwen2.5-VL-7B-Instruct-GGUF` (Qwen-Image, Qwen-Image-Edit encoder) | `unsloth/Qwen2.5-VL-7B-Instruct-GGUF`: Q4_K_M 4,683,072,384 B (sha256 `d16776dc…c503`), Q8_0 8,098,524,032 B (`ee770c70…d4ad`); mmproj only as F16, 1,354,163,040 B | edit sets grow by about 0.5 GB, because the mmproj is F16 instead of Q8 |
| `comfyanonymous/flux_text_encoders` (CLIP-L, T5-XXL for FLUX.1, Chroma, SD3.5) | `Comfy-Org/stable-diffusion-3.5` copies (same byte sizes) or `city96` T5 GGUF | none |
| `Manojb/stable-diffusion-2-1-base`, `akleine/sdxs-*` (community re-uploads) | none allowed | SD 2.1 and SDXS are dropped from the offered list until an allowed source exists, or offered with a conversion step from the maker's diffusers files (stabilityai, IDKiro) |
| `mradermacher/Qwen3-0.6B-Base-GGUF` (Anima encoder) | the maker's own `circlestone-labs` safetensors (1.19 GB) | none |

Makers' own repos used as they are: speridlabs (Iris), Bingsu (ADetailer detectors), segmind, nota-ai, lodestones, latent-consistency, madebyollin (TAESD), h94 (IP-Adapter), alibaba-pai, ByteDance-Seed, Tongyi-MAI, Qwen, stable-diffusion-v1-5.

### 3.7 Signing in to Hugging Face, when a login is needed (your rule, 2026-11-29; shared approach by the 3D thread)

You asked for one simple way for users to sign in to Hugging Face and download gated models, shared by all creative specialists (image, video, sound, 3D). The shared approach is in [hf-sign-in-and-download.md](hf-sign-in-and-download.md) (3D thread, 2026-11-29). In short: the user creates a fine-grained read-only token and signs in from their own terminal (`uvx --from huggingface_hub==<pin> hf auth login`), so the token never passes through the chat. **Your answers (2026-11-29): the CLI only, no MCP and no Hugging Face card in `mcp-setup`.** Checks use `hf models info <repo> --revision <sha> --expand gated --format json`, downloads use `hf download` with a pinned revision, and verification uses `hf cache verify`. The token is read-only, typed by the user in their own terminal, and kept in Hugging Face's own store; the specialist never runs `hf auth token`. What it means for images:

- **Mirrors must really be ungated.** Right before each download, and on every `workflow-follow-pins` run, `hf models info … --expand gated` must return `gated: false` for every mirror file's repo in `stacks/image.json`. A mirror that is gated or gone falls back to the maker's gated original with the sign-in flow.
- **The mirror rule stays first.** A login is used only when a family has no source from an allowed owner (section 3.6). Signing in does not widen the owner list: it only opens the maker's own gated repo.
- **Accepting the terms is a separate step from signing in.** For a gated repo the user must also press "Agree" on that model's page (some makers approve by hand, as Meta does). The specialist shows the link and waits.
- **Image cases that need a login today:**

| Family | Why | With a login |
|---|---|---|
| **SeFi-Image** | Gated original; the only ungated copy is from an uploader not on the list (`realrebelai`) | Download from the maker repo after "Agree". Until then the card shows a "step first". |
| BRIA **RMBG-2.0** (background removal) | Gated and CC BY-NC 4.0 | Not offered either way: never a default (section 2.4) |

- **Gated but already covered by allowed mirrors, so no login:** the BFL originals (FLUX.1 dev, Kontext, FLUX.2 dev, klein 9B, FLUX.3 Klein), Stability's SD 3.5, Krea 2 and Fibo 2.0. A login is needed here only through the fallback above, when the live check finds a mirror gated or gone.
- **A login does not help with these:** SD 2.1 and SDXS (the makers' repos are not gated, but they ship diffusers files, so they need a conversion step). The same goes for Krea 2 GGUF and Ideogram 4 Q8, which exist only from uploaders not on the list.
- The token stays on the user's machine (the `hf` CLI's own token store). It is never written to `media/project.json` or to any project file. `media/project.json` records only `hfLogin: true` and the accepted terms.

### 3.4 Companion files (shared between families)

| File | Used by | Sizes (GB) |
|---|---|---|
| Qwen3-4B (unsloth GGUF) | FLUX.2 klein 4B | Q4_K_M 2.50, Q8_0 4.28, BF16 8.05 |
| Qwen3-4B-Instruct-2507 (unsloth GGUF) | Z-Image | Q4_K_M 2.50, Q8_0 4.28. **A different file from the klein encoder**, so klein and Z-Image together need both. |
| Qwen3-8B | FLUX.2 klein 9B | Q4_K_M 5.03, Q8_0 8.71 |
| Qwen2.5-VL-7B (unsloth GGUF, section 3.6) | Qwen-Image, Qwen-Image-Edit | Q4_K_M 4.68, Q8_0 8.10, mmproj F16 1.35 (edits only) |
| Qwen3-VL-8B (official GGUF) | Qwen-Image 2.1 | Q4_K_M 5.03, Q8_0 8.71 |
| T5-XXL v1.1 (city96 GGUF) | FLUX.1, Chroma, SD3.5, HiDream | Q4_K_M 2.90, Q8_0 5.06; safetensors fp8 4.89, fp16 9.79 |
| CLIP-L | FLUX.1, SD3.5 | 0.25 |
| FLUX.1 VAE `ae.safetensors` | FLUX.1, Z-Image, Chroma | 0.335 |
| FLUX.2 VAE | FLUX.2, FLUX.3 Klein | 0.336 |
| Qwen-Image VAE / Qwen-Image 2.1 VAE | Qwen-Image / 2.1 | 0.25 / 0.68 (not interchangeable) |

Black Forest Labs' own repos are **gated** (login and accepting terms): FLUX.1 dev, Kontext, FLUX.2 dev, klein 9B and FLUX.3 Klein. The GGUF mirrors by leejet, city96, QuantStack and unsloth are not gated (verified for those read). Both FLUX VAEs have ungated Comfy-Org copies (section 8). Downloads now follow the mirror rule in section 3.6.

---

## 4. The fit rule for images

The rule extends the sound rule in section 2 of version 2. The difference: an image model is **several files that are all loaded together** (diffusion model, text encoder, VAE), and the work memory grows with resolution.

- **Memory needed (default, everything resident)** = sum of all component files × 1.25, plus 1 GiB for the runtime and activations at up to 1024 x 1024.
- **Memory available:**
  - dedicated GPU with a backend sd.cpp supports: that GPU's VRAM;
  - CPU only: system RAM minus 4 GiB;
  - Apple silicon: 65% of unified memory (your decision, 2026-11-28).
- **GPU split (when the full set does not fit in VRAM):** with `--clip-on-cpu --vae-tiling` (and `--offload-to-cpu` if needed), VRAM needs only the diffusion file × 1.25 + 1 GiB, and system RAM holds the text encoder. The card then says "fits with offload, slower".
- **Precision choice.** Take the highest precision that fits, with these image-specific defaults:
  - On a CPU, prefer **Q4_K or Q4_0** for models over 4B parameters. Image models are memory-bound and step-heavy, so Q8 doubles memory for little visible gain. Q8_0 for small models (SD 1.5, SDXL-Turbo).
  - **Never below Q4** by default (the same floor as sound). leejet publishes a sample image per quantization (for example `z_image/q2_K.png` to `q8_0.png` in the Z-Image Turbo repo, verified listing), which the maintainer can use to check that the floor is right.
- **Which file format to load** (GGUF, safetensors, fp8 or int8; never pickle) follows the shared [format-selection-rule.md](format-selection-rule.md) (your rule, 2026-11-29). Image cases are in its section 7. The sd.cpp binary must be the default build, which keeps fp8 and int8 files at their file size in memory.
- **Disk needed** = sum of files × 1.2.
- **Resolution.** The fit is computed for 1024 x 1024. On a CPU, the card may propose 768 or 512 px plus a x2 ESRGAN upscale to keep time reasonable. This is a suggestion, not tested here.

All the constants are a starting heuristic, to be tuned after the first smoke tests. They are estimated, not measured.

**Fit at a glance** (GiB, by the rule above; estimated):

| Set | Files (GB) | Needs (GiB) | CPU 16 GB (11.7) | Apple 16 GB (10.4) | Apple 24 GB (15.6) | Apple 32 GB (20.8) | 8 GB GPU (with split) |
|---|---|---|---|---|---|---|---|
| SD 1.5 Q8_0 | 1.88 | 3.2 | fits | fits | fits | fits | fits |
| SD-Turbo fp16 | 2.58 | 4.0 | fits | fits | fits | fits | fits |
| SDXL-Turbo Q4_0 | 3.94 | 5.6 | fits | fits | fits | fits | fits |
| FLUX.2 klein 4B Q4_0 | 5.29 | 7.2 | fits | fits | fits | fits | fits (Q8 too: 6.0 VRAM) |
| FLUX.2 klein 4B Q8_0 | 8.92 | 11.4 | fits, tight | no | fits | fits | fits with split |
| Z-Image Turbo Q4_K | 6.70 | 8.8 | fits | fits | fits | fits | fits with split (Q6_K: 7.1 VRAM) |
| Z-Image Turbo Q8_0 | 11.19 | 14.0 | no | no | fits, tight | fits | no (8.7 VRAM) |
| FLUX.3 Klein Q4_K | about 6.4 | about 8.5 | fits | fits | fits | fits | fits with split |
| FLUX.1 schnell Q4_K_S | 10.26 | 12.9 | no | no | fits | fits | with offload only (8.9 VRAM) |
| Qwen-Image Q4_K_S | 17.08 | about 21 | no | no | no | no, just over | no |
| Qwen-Image-Edit-2511 Q4_K_M | about 18.6 | 22.7 | no | no | no | no | no |

The Qwen models need a 48 GB Apple machine, a 24 GB GPU with offload, or a big-RAM desktop.

---

## 5. A worked selection, on the example machine from `system-capability.md`

The machine: 16 threads, 15.7 GiB RAM, no dedicated GPU, 461 GiB free. The need: a hero image and two variations, plus one edit (swap the background of a supplied product shot), **for commercial use**.

| Need | Candidate | Files | Licence | Fit (needs / available) | Pick |
|---|---|---|---|---|---|
| Text to image | **Z-Image Turbo** Q4_K + Qwen3-4B-Instruct-2507 Q4_K_M + FLUX.1 VAE (ungated mirror) | 6.70 GB | Apache-2.0: yes | 8.8 / 11.7 GiB: fits; 8 steps; class L at 1024 px (estimated; the best-measured model, section 5a) | **yes** (revised default) |
| Text to image, faster | FLUX.2 klein 4B, Q4_0 + Qwen3-4B Q4_K_M + FLUX.2 VAE | 5.29 GB | Apache-2.0: yes | 7.2 / 11.7: fits; 4 steps, about half Z-Image's time | alternative; also does the edit |
| Text to image | FLUX.3 Image Klein Q4_K | about 6.4 GB | conditional, under USD 5M; gated | fits; 16 steps | if the condition is acceptable |
| Fast drafts | SDXL-Turbo Q4_0 | 3.94 GB | conditional, under USD 1M | fits; 1 to 4 steps at 512 px, class S to M | optional extra |
| Text to image | FLUX.1 schnell Q4_K_S set | 10.26 GB | Apache-2.0 | 12.9 / 11.7: **does not fit** by the rule; class XL even at 512 px | no |
| Text to image | FLUX.1 dev, klein 9B, Qwen-Image 2.1 | | non-commercial | | not offered, because this job is commercial (section 3.5) |
| Edit (background swap) | **FLUX.2 klein 4B** reference edit (`-r`) | 5.29 GB (no files shared with Z-Image: different encoder and VAE) | Apache-2.0 | fits | **yes** |
| Edit | Qwen-Image-Edit-2511 | about 18.6 GB | Apache-2.0 | 22.7 / 11.7: does not fit | no |
| Upscale | sd.cpp ESRGAN, Real-ESRGAN x4plus | about 0.06 GB | weights' licence not read | fits | yes, after a licence check |

What the user would see for Option A, with this job's generation and edit: **about 12.1 GB to download** (the Z-Image Turbo and klein 4B sets, the 30 MB sd.cpp binary and an upscaler weight) **and about 18 minutes of setup on a 100 Mbit/s connection**. Two lighter variants the specialist may pick instead:
- a generation-only job: Z-Image Turbo alone, **about 6.8 GB, about 11 minutes**;
- the smallest set that does both: klein 4B alone, **about 5.4 GB, about 9 minutes**, faster per image but with less evidence on quality.

The setup rule, as for sound, always states its assumption:
- **Download minutes** = GB × 8 ÷ 100 Mbit/s ÷ 60, about 1.33 minutes per GB. So 12.1 GB is about 16 minutes.
- **Fixed setup:** about 2 minutes to unzip the pinned sd.cpp binary and check the SHA-256 of each file (estimated; there is no installer and no model manager to run).
- For mflux on a Mac, add about 3 to 5 minutes for `uv`, Python and the package, and count the full bf16 download (estimated).

---

## 5a. `alexturkey/z-image-turbo-pascal-4gb` ("Sınırsız Foto"): can it be the CPU-only default?

You asked me to check it (2026-11-28). I cloned it at `96947c1` (2026-11-27) and read the README, `models.lock.json`, `docs/OTHER_GPUS.md` and the evidence folder.

**What it is.** A packaged, agent-installable setup of **Z-Image Turbo Q8_0** on **stable-diffusion.cpp**, for a **4 GB NVIDIA Pascal laptop GPU (GTX 1050 Ti) on Windows**. It adds three speed and VAE-quality patches to sd.cpp `master-1088-32d516c` and ships a prebuilt engine built for `sm_61` only. Scripts are Apache-2.0, patches MIT; standard-library Python only; everything stays inside the repo folder (`models/`, `bin/`, `outputs/`), downloads resume, and every file is SHA-256 checked. Verified.

**The short answer: not the package, but yes to its model stack.**
- **The package is not a CPU-only solution.** Its prebuilt engine needs an NVIDIA Pascal card and Windows, and it downloads the CUDA runtime (567 MB) and optionally cuDNN (NVIDIA licence). Its own table says: "No GPU: Upstream lists a CPU backend; speed with these 10 GB of model files unknown; not tested." Verified.
- **Its model stack is exactly what we want as the default.** Z-Image Turbo (Apache-2.0), the Qwen3-4B-Instruct-2507 encoder (Apache-2.0) and the FLUX.1 VAE from an **ungated** mirror (`Comfy-Org/Z-Image-Turbo`), all pinned by revision and SHA-256. On a CPU-only machine the upstream sd.cpp CPU binary runs the same three files. So I made **Z-Image Turbo the default generation model** for commercial work on every machine class, with FLUX.2 klein 4B kept for editing and as the fastest CPU option (section 1).
- **Its `models.lock.json` is the pattern for `stacks/image.json`:** name, role, repo, revision, a `resolve/<revision>/` URL, bytes, SHA-256, licence and base model per file. It also gave an ungated source for the FLUX.1 VAE: `Comfy-Org/Z-Image-Turbo` @ `6fc90a3b`, `split_files/vae/ae.safetensors`, 335,304,388 B, SHA-256 `afc8e282…9e38`, ungated (verified in the lock file; the gated-ness of that repo was not re-read live).

**The measurements it publishes** (Z-Image Turbo Q8_0, 8 steps, cfg 1.0, `--offload-to-cpu --mmap --flash-attn on`):

| Machine | Engine | Size | Time per image | Memory | Status |
|---|---|---|---|---|---|
| GTX 1050 Ti 4 GB laptop, i7-7700HQ, 16 GB RAM, Windows 10 | patched sd.cpp, CUDA | 768 x 1344 | 188 to 193 s | GPU peak 3.06 GB; process RAM 10.5 to 11.2 GB; free RAM fell to 0.3 to 0.5 GB | maintainer-measured |
| **MacBook Air M5, 16 GB unified memory** | **upstream sd.cpp Metal package**, no patches | 768 x 1344 | **195 s** (sampling 173 s, VAE 11 s) | not recorded | community test, one run |
| RTX 2060 laptop 6 GB, 32 GB RAM, Windows 11 | upstream CUDA 12 zip | 768 x 1344 | 52 s (25 prompts: 51 to 54 s each) | GPU peak 4.9 GB | community test |
| RX 6600 XT 8 GB, Ryzen 5 3600, 31 GiB RAM, Ubuntu (ROCm) | upstream, built with HIP | 512 / 768 / 1024 px | 15 / 27 / 54 s (VAE on GPU) | process RAM 10.4 GiB | community test |

All four are from the repo's own docs (verified as written there; the three community rows are claimed by their reporters).

**What these numbers change in this report:**
1. **Apple.** Upstream sd.cpp on a base 16 GB M5 made a 768 x 1344 Z-Image picture in about 3 minutes. That is class L, usable, and much better than sd.cpp's own "highly inefficient" warning suggests. So sd.cpp is a fair no-Python default on a Mac; mflux remains the faster choice (open question 4).
2. **The fit rule is conservative.** By the rule in section 4, the Q8_0 set needs about 14 GiB, more than a 16 GB machine allows (11.7 on CPU, 10.4 on Apple). Yet it ran on a 16 GB Windows laptop (with GPU offload, at 10.5 to 11.2 GB process RAM and almost no free RAM left) and on a 16 GB Mac. Memory-mapping (`--mmap`) and segmented execution let sd.cpp hold less than the files' full size. I keep the rule as the safe default and label "fits by measurement, tight" when a published run shows a set working above it. The first smoke tests should tune the 1.25 factor.
3. **CPU-only is still unmeasured.** None of the four runs is CPU-only. The Mac and GPU times are upper anchors; a CPU will be slower. On a 16 GB CPU-only machine I still recommend Q4_K, because a tight Q8_0 run leaves the agent and the OS a few hundred MB.

**Risks of adopting the package itself** (if a user has exactly that card): one maintainer; the engine is a patched, unofficial sd.cpp build pinned to an older commit; cuDNN comes under NVIDIA's licence. As an Option A *variant* for Pascal 4 GB cards on Windows it is attractive. As the general route it is not.

---

## 6. Other machines, in brief

| Machine | Recommended Option A set | Why | Speed class at 1024 px (estimated unless marked) |
|---|---|---|---|
| CPU laptop, 8 cores, 16 GB | FLUX.2 klein 4B Q4_0; drafts at 512 px | Smallest Apache set that does both generation and editing | L to XL; 512 px is about 4 to 5 times faster |
| CPU desktop, 16 threads, 32 GB | klein 4B Q8_0, or Z-Image Turbo Q4_K/Q6_K | More memory allows higher precision | L |
| Apple M-series, 16 GB | klein 4B Q4_0 (sd.cpp) or klein 4B 4-bit (mflux) | 10.4 GiB budget | M to L; sd.cpp Metal is slow |
| Apple M-series, 32 GB | Z-Image Turbo Q8_0, FLUX.1 schnell Q4_K_S (mflux preferred) | 20.8 GiB budget | M; schnell measured at about 34 s on an M4 Pro (claimed) |
| NVIDIA 8 GB | klein 4B Q8_0 or Z-Image Turbo Q6_K, Vulkan or CUDA zip, `--clip-on-cpu` | Fits in VRAM with the encoder in RAM | S to M; about 2 s per step for Z-Image Q3 on a 6 GB RTX 1000 Ada (claimed) |
| NVIDIA 24 GB or Apple 48 GB+ | Qwen-Image Q4_K_M and Qwen-Image-Edit-2511 | Best open text rendering and editing, Apache-2.0 | S to M (estimated) |

---

## 7. Honest about speed

Speed classes, per 1024 x 1024 image with the model loaded: **S** under 30 s, **M** 30 s to 3 minutes, **L** 3 to 15 minutes, **XL** over 15 minutes.

**What is actually measured:**

| Measurement | Hardware | Result | Source, status |
|---|---|---|---|
| SDXS-512, 1 step, 512 px, OpenVINO + tiny VAE | Intel i7-12700 | 0.82 s | FastSD CPU README, first party (verified table) |
| SD-Turbo / SDXL-Turbo, 1 step, 512 px, same setup | i7-12700 | 1.7 s / 2.5 s | same |
| Hyper-SD SDXL, 1 step, 768 px | i7-12700 | 19 s PyTorch, 13 s OpenVINO, 6.3 s with tiny VAE | same |
| FLUX.3 Klein int4, 4 steps, 512 px | i7-12700 | about 36 s (an edit about 72 s), 8 to 9 GB RAM | same |
| FLUX.1 schnell int4, 3 steps, 512 px | i7-12700 | 4 min 30 s, about 30 GB RAM | same |
| FLUX.2 klein 4B, 4 steps, 512 px, sd.cpp Vulkan | Intel Arc iGPU (Core Ultra X7 358H) | q4_0 23 s, q8_0 27 s, fp16 44 s; 768 px about 70 s | sd.cpp issue #1215, claimed |
| FLUX.2 klein 4B / 9B, 4 steps, sd.cpp Vulkan | AMD RX 7800 XT | 15.9 s / 23.7 s | issue #1215, claimed |
| FLUX.2 dev, sd.cpp on CPU | CPU not named | about 255 s per step, 25 GB RAM | issue #1044, claimed |
| Z-Image Q3, sd.cpp Metal | M1 Air 16 GB | about 20 s per step | issue #1145, claimed |
| Z-Image Turbo Q8_0, 8 steps, 768 x 1344, upstream sd.cpp Metal | MacBook Air M5 16 GB | 195 s | z-image-turbo-pascal-4gb `docs/OTHER_GPUS.md`, community test |
| Z-Image Turbo Q8_0, 8 steps, 768 x 1344, sd.cpp CUDA | GTX 1050 Ti 4 GB / RTX 2060 6 GB laptops | 188 to 193 s / 51 to 54 s | same repo, maintainer / community |
| Z-Image Turbo Q8_0, 8 steps, 1024 x 1024, sd.cpp ROCm | RX 6600 XT 8 GB | 54 s | same repo, community |
| SDXL, 1024 px, Core ML | M1 Max / M2 Max | 46 s / 37 s | Apple ml-stable-diffusion README (2023), verified table |
| FLUX.1 schnell, 2 steps, 1024 px, mflux | M4 Max / M4 Pro | about 20 s / 34 s | mflux issue #92, claimed |

**Not measured anywhere I could find:** sd.cpp on a plain x86 CPU for any modern model, integrated graphics on Intel Iris Xe or Radeon 780M, and base M-series chips for SDXL. So for a CPU-only machine, every card for a FLUX-class model says the speed is **estimated, likely several minutes per 1024 px image**, and the smoke test settles it.

**Estimated classes on CPU** (scaled from the anchors above; resolution scaled about 4 to 5 times from 512 to 1024):
- one-step SDXS or SD-Turbo at 512 px: **S**;
- FLUX.2 klein 4B, 4 steps: **M at 512 px, L at 1024 px** (about 3 to 8 minutes on a 16-thread desktop);
- Z-Image Turbo, 8 steps: **L to XL** at 1024 px;
- SDXL base, 20 steps: **L**;
- FLUX.1 schnell: **XL**.

**The image smoke test** (your 5-second test, adapted): after setup, generate **one 512 x 512 image** with the chosen model and step count. sd.cpp prints the time per step. Multiply by about 4.5 for 1024 px and by the job's image count, and compare with the card. Under your still-open question 3 of version 2, I would stop and return to the lead when the projection is more than twice the card's estimate.

---

## 8. The stack entry for images

Same fields as the sound example in version 2, section 6, with two additions: `slot` per file, because sd.cpp needs to know which file is the diffusion model, the text encoder and the VAE; and `defaults` (steps, cfg), because they drive the time.

```json
{ "id": "image.a.flux2-klein-4b.q4_0", "modality": "image", "option": "A",
  "tasks": ["txt2img", "edit-reference"], "runtime": "sd-cpp", "runtimeAlt": ["mflux"],
  "files": [
    { "slot": "diffusion_model", "repo": "leejet/FLUX.2-klein-4B-GGUF", "revision": "3b1f5a9dc3abb32238b053aeb3d823c30afdacbd",
      "path": "flux-2-klein-4b-Q4_0.gguf", "sizeBytes": 2460378560,
      "sha256": "d1023499ef3f2f82ff7c50e6778495195c1b6cc34835741778868428111f9ff4", "precision": "q4_0" },
    { "slot": "llm", "repo": "unsloth/Qwen3-4B-GGUF", "revision": "<pin>", "path": "Qwen3-4B-Q4_K_M.gguf",
      "sizeBytes": 2497281312, "sha256": "f6f851777709861056efcdad3af01da38b31223a3ba26e61a4f8bf3a2195813a", "precision": "q4_k_m" },
    { "slot": "vae", "repo": "Comfy-Org/Flux-2-Klein-4B (ungated mirror)", "revision": "<pin>", "path": "<vae path in that repo>",
      "sizeBytes": 336211292, "sha256": "<read at build>", "precision": "bf16" } ],
  "defaults": { "steps": 4, "cfg": 1.0, "width": 1024, "height": 1024 },
  "needs": { "memoryGiB": "derived", "diskGiB": "derived", "backends": ["cpu","vulkan","cuda","rocm","metal"], "tools": [] },
  "speed": { "cpu": "estimated L at 1024 px, M at 512 px", "gpu": "S-M (8 GB, claimed anchors)", "evidence": "sd.cpp #1215 (Arc iGPU, 512 px, q4_0 23 s)" },
  "setup": { "downloadGB": 5.29, "machineWideInstall": false },
  "cost": null, "privacy": "nothing leaves the computer",
  "licence": { "name": "Apache-2.0", "commercial": "yes", "condition": null, "gated": false },
  "evidence": { "status": "verified-listing", "source": "HF tree API via Firecrawl; BFL repo licence tag", "readOn": "2026-11-28" } }
```

The text-encoder `revision` and the VAE path are filled when the catalogue is built. Ungated VAE copies exist for both FLUX generations: FLUX.1 in `Comfy-Org/Z-Image-Turbo` (335,304,388 B, SHA-256 `afc8e282…9e38`) and FLUX.2 in `Comfy-Org/Flux-2-Klein-4B` (336,211,292 B). The Comfy FLUX.2 dev copy is a different file (336,213,556 B), so pin one.

---

## 9. Options B, C and D for images, briefly

| | What sits behind it | Main consequence fields |
|---|---|---|
| **B: connected services** | **`image-gen`** MCP (`mcp-image@0.18.0`): Gemini `fast` $0.0336 at 1K, $0.0504 at 2K, $0.113 at 4K; Gemini `quality` $0.134 at 1K/2K, $0.24 at 4K; Seedream $0.045 (1K) and $0.09 (2K); OpenAI has no published per-image price, so the first image is a probe (dated 2026-10-09, `image-generation/references/providers.md`). **Higgsfield** and **Kling** hosted MCPs (account credits, no dated prices in the repo: still to read). ElevenLabs and Fish Audio MCPs also list image generation (unverified). **Comfy Cloud** (decided 2026-11-29: a service option, like Higgsfield): the official **`comfy-cloud` plugin** from [`Comfy-Org/comfy-skills`](https://github.com/Comfy-Org/comfy-skills) (MIT, VERIFIED) bundles 12 Agent Skills (generate image, video, audio, 3D, remove background, upscale, consistent characters, search models, nodes and templates) and the hosted MCP `https://cloud.comfy.org/mcp` with OAuth sign-in. Running generations "requires an active Comfy Cloud subscription" (docs.comfy.org MCP page, VERIFIED 2026-11-29); the pricing page lists Free (5 runs), Standard USD 20 a month, Creator USD 35, Pro USD 100 (yearly billing a little lower) and says "All available models can be used for commercial purposes" (VERIFIED 2026-11-29). Standard-model runs are billed per active GPU second; partner models spend credits; the MCP has an `estimate_credits` tool for the likely cost. **Hugging Face MCP with a ZeroGPU Space** (free GPU time per day: 2 min anonymous, 5 min free account, 40 min PRO, verified in `docs/skill-quality/creative-designer-evaluation.md`); **Cloudflare Workers AI** (10,000 Neurons a day free, needs glue). | Cost per image (likely and with two regenerations), which account pays, what is uploaded (the prompt and every input image), the provider's marks (SynthID on Gemini) |
| **C: external Skills** | **Strongest entry (2026-11-29): MengTo's 14 illustration Skills** ([review](mengto-skills-image-review.md)). They draw original spot illustrations as hand-written SVG, so no model, download or GPU is involved and any machine works. MIT; indexed with pinned links and fetched on demand. Before that find, C was weak for images. Comfy Cloud moved to B (decided 2026-11-29). A ComfyUI the user already has is now an Option A variant driven by the local Comfy MCP (section 2.5), so it is no longer a C item. The best candidate is **NousResearch `hermes-agent` `skills/creative/comfyui`** (MIT, v5.1.0; drives ComfyUI through the official `comfy-cli` and its REST API, with `hardware_check.py`, workflow runners and SD 1.5, SDXL, FLUX and upscale workflows; claimed, [SKILL.md](https://github.com/NousResearch/hermes-agent/blob/main/optional-skills/creative/comfyui/SKILL.md)). Its hardware gate **sends CPU-only machines and Macs under 16 GB to the paid Comfy Cloud**, which conflicts with your CPU-local default. Others: `HuangYuChuh/ComfyUI_Skills_OpenClaw` (`comfyui-skill-cli`; the repo says MIT, its author says the CLI is Apache-2.0: a conflict), and a diffusers-based `stable-diffusion-image-generation` Skill (`davila7/claude-code-templates`). RunComfy's Skill is a cloud service, so B. | What gets installed (Python, PyTorch, ComfyUI 1.4 to 1.9 GB plus models), GPU needed, licence (ComfyUI GPL-3.0 matters only if redistributed) |
| **D: native coding** | Jamileh's SVG/HTML/CSS route, plus a placeholder frame and an image brief (`image-creation` ladder: supplied, licensed stock, generated, placeholder) | No download, uses your subscription quota, a rough production time. Honest limit: it cannot make a photograph, and `image-creation` forbids faking one in SVG. |

---

## 10. What this touches in the repo (overlap)

- **`image-creation`**: its "generated" rung and step 2 require `mcp__image-gen__generate_image`. A local route needs a second "generated (local)" path: same go-ahead (images, model, size), same two-regeneration cap, the same provenance file with `server: "sd-cpp <tag>"`, `model: "<repo>@<revision>/<file>"` and `estimatedCostUsd: 0`.
- **`image-generation`**: its nine rules mostly carry over (no go, no call; never a real person or product; provenance; paths). Rule 6 ("the prompt goes to the provider") becomes "nothing leaves the computer". `call-check.mjs` is MCP-specific; a local check would validate model files and the size instead.
- **`system-specs`**: the image fit needs GPU VRAM, the backend (CUDA, Vulkan, Metal, ROCm), Apple unified memory and free disk. This is Candidate 2 of version 2 (sheet growth plus addendum).
- **ADR 0049 / the lead's Photographs question**: it becomes the image instance of the A to D question.
- **Plan 036**: already records the FLUX [dev] weights-versus-outputs licence and the provenance commercial-rights field, consistent with section 3.3.
- **`replicate-model-inference`**: a hosted-API Skill, so B, not A.

---

## 11. Candidates

| # | Candidate | Purpose | Target Bundles | Overlap (named) | Licence and provenance | Effort | Priority |
|---|---|---|---|---|---|---|---|
| 1 | **`stacks/image.json` + `image.md`** (draft list: [image-model-catalogue.md](image-model-catalogue.md)), sharing `runtimes/stable-diffusion-cpp.md` and `scripts/fetch-stack.mjs` with video, in `creative-tech-triage` | Option A for images: the model catalogue of section 3 with slots, sizes, SHA-256s and licences; one pinned sd.cpp tag and one download-and-verify script for image and video, since sd.cpp has no model manager | `digital-agency`, `full` | `image-creation`, `image-generation`, `system-specs` | sd.cpp MIT, used not vendored; weights per family | **M** | **P1** |
| 2 | **Local route in `image-creation` and `image-generation`** | A "generated (local)" rung with the same go-ahead, cap and provenance | `digital-agency` | `image-creation` (ladder, provenance template), `image-generation` (rules, `call-check.mjs`) | in-house | **M** | **P1** |
| 3 | **`runtimes/mflux.md`** | The Apple-silicon alternative, with its bigger download and Python need stated | `digital-agency` | candidate 1 | mflux MIT | **S** | **P2** |
| 4 | **Image licence card** (`models/image-licences.md`) | The yes / conditional / non-commercial table of section 3, with the FLUX [dev] trap and the gated-repo steps | `digital-agency` | plan 036 provenance rules, `image-creation` `provenance-and-disclosure.md` | in-house facts | **S** | **P2** |
| 5 | **Upscale and background-removal helper card** | sd.cpp ESRGAN, and rembg with permissive weights; RMBG-2.0 excluded | `digital-agency` | `image-creation` | sd.cpp MIT, rembg MIT; weights to check | **S** | **P3** |
| 6 | **Comfy Cloud as an Option B service card** (`comfy-cloud` plugin: Skills plus hosted MCP) | Paid GPU route for CPU-only users who want fast images, video, audio or 3D | `digital-agency`, `full` | `mcp-setup` (`media-providers.md`), Higgsfield and Kling cards | plugin MIT (Comfy-Org); service is a subscription | **S** | **P2** |
| 8 | **ComfyUI detection and the local Comfy MCP** (shared with video candidate 6) | Use a ComfyUI the user already has: read-only probe (`/system_stats`, Desktop folders, `comfy` CLI), "Use open-source models in your ComfyUI" card, one pinned API-format workflow per image stack, and a suggestion to add `comfy-mcp` through `mcp-setup` | `digital-agency`, `full` | candidate 1, `system-specs` ("ComfyUI found" field), `mcp-setup`, candidate 6 | ComfyUI GPL-3.0, `comfy-mcp` AGPL-3.0 or commercial, `comfy-cli` GPL-3.0: all used, not vendored | **M** | **P2** |
| 9 | **MengTo illustration Skills as the image C route** ([review](mengto-skills-image-review.md)): 14 hand-written-SVG styles, indexed by pinned commit and fetched on demand; triage line "vector spot illustration → C, any machine"; responsive variants for headers, banners and mobile through `<picture>` (decided 2026-11-29) | Illustrations for empty states, onboarding, 404 pages, headers and marketing cards without a model | `digital-agency`, `full` | `image-creation` (provenance), `marketing-creative-design`, `banner-design`, 3D's external catalog | MIT (Meng To); scripts read before running | **S** | **P1** |
| 7 | **Tested-pins list and `workflow-follow-pins`** ([tested-pins-plan.md](tested-pins-plan.md)) | One shared checked list of every version users download, plus a workflow held by `orchestrator-agent-factory` that follows releases; the maintainer opens bump pull requests | `agent-factory` (routine); every Bundle (list) | `mcp-setup` pin paragraphs and tests, `sync-host`, `repo-doctor` | in-house | **M** | **P1** |

### Top five

1. The image stack catalogue and the sd.cpp runtime card shared with video (candidate 1). The full list of 45 families is drafted in [image-model-catalogue.md](image-model-catalogue.md). Z-Image Turbo is the default generator and FLUX.2 klein 4B the default editor for commercial work.
2. The local route in `image-creation` and `image-generation` (candidate 2), so a local image gets the same go-ahead, cap and provenance as a paid one.
3. The image licence card (candidate 4): the FLUX [dev] and Qwen-Image 2.1 exclusions and the USD 1M / USD 5M conditions.
4. The mflux card for Apple silicon (candidate 3).
5. The upscale and background-removal helper card (candidate 5).

---

## 12. Open questions: your answers (2026-11-29)

All seven are settled. Where each one is applied:

1. **Copyright line:** the company-project option carries the line in section 3.5.
2. **Two revenue limits:** each conditional card names its limit and step in one short line (table in section 3.5: Stability USD 1M with registration, FLUX Kommunity USD 5M, Krea USD 1M).
3. **Gated downloads:** show the licence; after the user accepts it, download from ungated mirrors owned by leejet, city96, unsloth, QuantStack, Comfy-Org or timm only (section 3.6; timm added 2026-11-29). Consequences:
   - Krea 2 grows to the fp8 file and moves to the 32 GB tier.
   - Ideogram 4 is Q4_0 only.
   - SeFi-Image keeps a Hugging Face login step.
   - SD 2.1 and SDXS are dropped until an allowed source exists, or offered with a local conversion step from the maker's files.
   - The Qwen-Image encoder moves to unsloth.
4. **Apple default:** sd.cpp; mflux is the faster option (sections 1 and 2.2).
5. **Option C for images:** Comfy Cloud becomes a service option under B, like Higgsfield, through the official `comfy-cloud` plugin (section 9, candidate 6). C stays thin for images.
6. **sd.cpp pin policy:** one tested-pins list for every library users download, plus `workflow-follow-pins`, held by `orchestrator-agent-factory`, which follows releases, collects upstream regression evidence and runs security controls; the maintainer opens the bump pull requests. Plan: [tested-pins-plan.md](tested-pins-plan.md) (candidate 7). Three small points are open there.
7. **Region line:** stays "EU, UK or South Korea"; the USA is asked only when MiniMax-H3-Image or P-H3-Image would be the pick (section 3.5).

**Still open (new, small):**
- Two of the three tested-pins points are settled (2026-11-29): one shared list; the maintainer opens bump pull requests through the `agent-factory` Bundle, whose orchestrator holds a new `workflow-follow-pins` that checks every repo we suggest. Still open: the minimum release age (proposed 7 days for sd.cpp, 14 for npm).

---

## Sources

Read on 2026-11-28 unless stated.

- Repository `dev` at `55bbb70`: `registry/skills/image-generation` (SKILL.md, `references/providers.md`), `registry/skills/image-creation`, `registry/skills/mcp-setup/references/media-providers.md`, `plans/036-claude-creative-designer-improvement.md`, `docs/skill-quality/creative-designer-evaluation.md`, `registry/bundles.json`.
- [leejet/stable-diffusion.cpp](https://github.com/leejet/stable-diffusion.cpp): cloned at commit `fb226da6`; README, `docs/` (models, guides, build, ecosystem), `examples/server/api.md`, releases page and feed; issues [#1044](https://github.com/leejet/stable-diffusion.cpp/issues/1044), [#1145](https://github.com/leejet/stable-diffusion.cpp/issues/1145), [#1215](https://github.com/leejet/stable-diffusion.cpp/issues/1215), [#1253](https://github.com/leejet/stable-diffusion.cpp/issues/1253).
- [mflux](https://github.com/filipstrand/mflux) README and [issue #92](https://github.com/mflux-community/mflux/issues/92); [FastSD CPU](https://github.com/rupeshs/fastsdcpu) README; [ComfyUI](https://github.com/comfyanonymous/ComfyUI) and [ComfyUI-GGUF](https://github.com/city96/ComfyUI-GGUF); [OnnxStream](https://github.com/vitoplantamura/OnnxStream); [apple/ml-stable-diffusion](https://github.com/apple/ml-stable-diffusion); [rembg](https://github.com/danielgatis/rembg); [Real-ESRGAN-ncnn-vulkan](https://github.com/xinntao/Real-ESRGAN-ncnn-vulkan); [Upscayl](https://github.com/upscayl/upscayl).
- Hugging Face (through Firecrawl), file lists, model API and licence files for: `leejet/FLUX.2-klein-4B-GGUF`, `leejet/FLUX.2-klein-9B-GGUF`, `leejet/Z-Image-Turbo-GGUF`, `leejet/flux-3-image-klein-GGUF`, `leejet/Qwen-Image-2.1-GGUF`, `leejet/FLUX.1-dev-gguf`, `city96/FLUX.1-schnell-gguf`, `city96/FLUX.1-dev-gguf`, `city96/FLUX.2-dev-gguf`, `city96/stable-diffusion-3.5-large-gguf`, `city96/HiDream-I1-Full-gguf`, `city96/t5-v1_1-xxl-encoder-gguf`, `QuantStack/FLUX.1-Kontext-dev-GGUF`, `QuantStack/Qwen-Image-GGUF`, `QuantStack/Qwen-Image-Edit-2509-GGUF`, `unsloth/Qwen-Image-Edit-2511-GGUF`, `unsloth/Z-Image-GGUF`, `unsloth/Qwen3-4B-GGUF`, `unsloth/Qwen3-4B-Instruct-2507-GGUF`, `unsloth/Qwen3-8B-GGUF`, `unsloth/Mistral-Small-3.2-24B-Instruct-2506-GGUF`, `mradermacher/Qwen2.5-VL-7B-Instruct-GGUF`, `Qwen/Qwen3-VL-8B-Instruct-GGUF`, `comfyanonymous/flux_text_encoders`, `Comfy-Org/Qwen-Image_ComfyUI`, `Comfy-Org/Qwen-Image-2.1`, `black-forest-labs/FLUX.2-klein-4B`, `black-forest-labs/FLUX.2-klein-9B`, `black-forest-labs/flux-3-image-klein`, `Tongyi-MAI/Z-Image-Turbo`, `Qwen/Qwen-Image`, `Qwen/Qwen-Image-2.1`, `Qwen/Qwen-Image-Edit-2511`, `stabilityai/sd-turbo`, `stabilityai/sdxl-turbo`, `stabilityai/stable-diffusion-xl-base-1.0`, `stable-diffusion-v1-5/stable-diffusion-v1-5`, `gpustack/stable-diffusion-v1-5-GGUF`, `gpustack/stable-diffusion-xl-1.0-turbo-GGUF`, `Efficient-Large-Model/Sana_*_diffusers`, `briaai/RMBG-2.0`.
- FLUX Kommunity License summary: [flux3klein.org/license](https://flux3klein.org/license/) (third party quoting the gated LICENSE.md; claimed).
- External Skills: [NousResearch hermes-agent comfyui SKILL.md](https://github.com/NousResearch/hermes-agent/blob/main/optional-skills/creative/comfyui/SKILL.md) and PR discussion [#13271](https://github.com/NousResearch/hermes-agent/issues/13271); [HuangYuChuh/ComfyUI_Skills_OpenClaw](https://github.com/HuangYuChuh/ComfyUI_Skills_OpenClaw).

**Not covered** (time budget): FLUX.1 Krea dev, Krea 2, Lumina-Image 2 sizes, OmniGen2, SD3.5 Medium and Large Turbo sizes, and the twenty-odd newest sd.cpp families (Ovis, LongCat, ERNIE, Iris, HiDream-O1 and others). Sana's current Hugging Face repos read Apache-2.0, but sd.cpp cannot run it, so it is left out.
