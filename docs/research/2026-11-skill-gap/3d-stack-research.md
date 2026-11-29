# 3D stack research: the Option A catalogue (plus B, C and D in brief)

Companion to [tech-triage-report-v2.md](tech-triage-report-v2.md). That report designed the shared Skill `creative-tech-triage` and filled the sound catalogue. This file fills the **3D** catalogue in the same shape: the stack entries behind Option A ("open-source models on this computer"), with sizes, memory, Apple-silicon fit, CPU-only honesty, licences and setup times, plus short notes on Options B, C and D.

Research only. Repository `NeoAnthropocene/agents-united`, fresh `dev` at `55bbb70` (2026-11-28, unchanged on a fresh fetch 2026-11-29). Outside sources were read on 2026-11-28; the download-source facts added on 2026-11-29 were read that day. Nothing was installed, run, committed or pushed. Hugging Face was read through Firecrawl, because this container's proxy refuses `huggingface.co`.

**Verified** means I read it in a Hugging Face file listing, a licence text, source code or the project's own README. **Claimed** means a model card, an issue, a blog or a third party says it. Speed figures are always claimed unless stated otherwise: none were measured here.

Settled decisions this file follows:
- sizes come from a maintainer snapshot first, with a live refresh only when the snapshot is broken;
- models live inside the project folder;
- an option that needs a setup step is shown, with the step in brief;
- the Apple-silicon fit counts 65% of unified memory;
- setup times assume 100 Mbit/s and say so;
- revenue-limited licences are offered with a short heads-up;
- *(2026-11-28)* region-locked models (Hunyuan3D) appear only when the user says they and their client are outside the EU, the UK and South Korea;
- *(2026-11-28, ruled in the image thread)* **no model is excluded for its licence.** The triage first asks what the content is for: a personal project, or company or client work where copyright and commercial rights matter. Models are then offered to match (section 5.1).
- *(2026-11-29, ruled in the image thread, applied here)* **licence first, then an allowed source.** The user sees and accepts each licence before anything downloads. Files come from the maker's own repo, or from an ungated mirror owned by **leejet, city96, unsloth, QuantStack, Comfy-Org or timm** only (`timm` added by you on 2026-11-29). Section 2.1 shows what that changes for trellis.cpp: its ready-made GGUF set (`ilintar/trellis2-gguf`) is not on the list.
- *(2026-11-29)* **every runtime and model file users download goes on the shared tested-pins list** ([tested-pins-plan.md](tested-pins-plan.md)), and the agent-factory routine `follow-pins` checks new releases and proposes re-pins. Section 2.3 lists the 3D entries.
- *(2026-11-29)* the region line stays "EU, UK or South Korea" for 3D.
- *(2026-11-29)* **uv manages every Python package.** Each Python step (the trellis.cpp conversion and the whole Python tier) uses uv: a project-local `.venv`, pinned versions, no global `pip install`. Section 2.4.
- *(2026-11-29, your answers to section 8, all settled)*:
  - **Coding first.** The triage recommends building the object with code on the user's computer: C (img2threejs) when there is a reference image, otherwise D (Three.js written by the host model). This keeps installs to a minimum. A is recommended only when the job needs more (section 5.2).
  - **ADR 0062 reopens route by route**, as Plan 045 asks. A and C are reopened. B comes later, one service first. Blender stays deferred for the 3D Designer.
  - The official **Blender Lab MCP** becomes an opt-in card in `mcp-setup`, separate from the 3D Designer.
  - **First A models:** trellis.cpp for graphics cards and Apple silicon, plus TripoSR and SF3D for computers without one, plus TripoSG for sharp untextured shapes on NVIDIA 8 GB or more (added 2026-11-29).
  - **External Skills:** one `external-skill-catalog` for route C, an index with pinned links ([external-skill-catalog.md](external-skill-catalog.md)).
  - **Hugging Face downloads** use the shared route in [hf-sign-in-and-download.md](hf-sign-in-and-download.md): the `hf` command only, through uv, with allowed mirrors first and checked live as ungated. A sign-in happens only when no allowed mirror exists (SF3D today).
  - **f16 only** for trellis.cpp. **Safetensors or GGUF only** in A.
  - **The 3D smoke test runs without asking.** It sends a progress note every 2 minutes and has a 10-minute cap.
  - **Nothing is installed or downloaded until the user has picked an option.** Then only what that option needs is installed.

---

## 0. The short version

1. **3D has no audio.cpp.** No single native runtime with a model manager covers several 3D models. The closest thing is **trellis.cpp** (MIT, C++/GGML, no Python). It runs one family, Microsoft **TRELLIS.2** and its fine-tune **Pixal3D**, on CUDA, ROCm, Vulkan and Metal. It ships prebuilt Linux and Windows binaries, a resident HTTP server and a conversion script. Verified from its README and the weight listing. Its ready-made GGUF weights (f16, Q8, Q4) come from a third party that is not on your allowed-source list, so under your rule the specialist downloads Microsoft's originals and converts them to f16 on the user's machine (section 2.1). Q8 and Q4 have no allowed source.
2. **So Option A for 3D has two tiers.**
   - **Native tier:** trellis.cpp plus TRELLIS.2 GGUF. This is the default whenever the machine has a usable GPU or Apple silicon with enough memory. It gives shape plus PBR textures and writes a GLB, which is exactly what `threejs-scene-production` consumes.
   - **Python tier:** the official PyTorch repos or their low-memory forks. They cover what the native tier cannot, mainly CPU-only machines (TripoSR, Stable Fast 3D) and 6 to 8 GB NVIDIA cards (Hunyuan3D 2mini through the 2GP fork). Setup is heavier: a uv-managed Python environment, PyTorch, and for some models a compile step.
3. **CPU-only machines get an honest, small Option A.** Only TripoSR (MIT) and Stable Fast 3D (conditional licence) have a supported CPU path. TRELLIS.2, Hunyuan3D texturing, TripoSG, Step1X-3D, Direct3D-S2 and InstantMesh need a CUDA GPU in their official form. trellis.cpp has a CPU path, but its own README calls it "very slow, RAM-hungry", and LocalAI calls it "mainly for debugging".
4. **Licences matter more than in sound.**
   - The Tencent **Hunyuan3D** licence does not apply in the EU, the UK or South Korea, outputs included (verified in the LICENSE).
   - The official TRELLIS.2 Python pipeline pulls **RMBG-2.0**, which is CC BY-NC (non-commercial). trellis.cpp swaps in BiRefNet (MIT).
   - **DINOv3**, used inside TRELLIS.2, needs a "Built with DINOv3" credit (verified).
   - **Stable Fast 3D** and SPAR3D are free only under USD 1M yearly revenue, with registration and a "Powered by Stability AI" credit (verified on stability.ai).
   - Under your rule, none of these is dropped. The use question decides: non-commercial parts stay available for personal projects and are filtered out for commercial work (section 5.1). **The Hunyuan3D region lock is different:** it forbids *any* use in those three regions, personal included, so the use question does not settle it. The separate region line settles it (section 5.1).
5. **The sound fit rule does not work for 3D.** Sound used "file size × 1.25 + 1 GiB". 3D pipelines load stages one after another, and peak memory depends on output resolution more than on file size. The 3D stack entries need a stated peak per resolution, taken from the source and confirmed by the smoke test (section 3).
6. **The 3D role's deferral is reopened, route by route (your answer, 2026-11-29).** ADR 0062 and Plan 045 deferred generation, Blender and providers for Arda, the 3D Designer. You reopened A (local models) and C (img2threejs). B (paid services) comes later, and Blender stays deferred. The `agency-3d-production` Bundle therefore gains `system-specs` and `creative-tech-triage`.
7. **Coding comes first in the recommendation (your answer, 2026-11-29).** The triage first offers to build the object with code on the user's computer: img2threejs (C) from a reference image, or Three.js by the host model (D) from a text brief. Neither needs a model download. A is recommended only for realistic or organic objects from a photo, textures that must match a photo, batches of many models, or after the user rejects a coded draft as not realistic enough.
8. **Your download rule costs the native tier some size and one setup step** (2026-11-29). Downloading Microsoft's originals and converting them locally gives an f16 set: about 11.5 GB to download for 512 with texture, against 7.2 GB for the third-party Q8. It also needs two small Python packages once, for the conversion, run through uv. DINOv3 comes from the `timm` mirror, which you added to the allowed owners. Every 3D runtime and model file gets a tested-pins entry (section 2.3).

---

## 1. What the repo has today for 3D (dev @ 55bbb70)

| Item | What it says | Consequence for the catalogue |
|---|---|---|
| Bundle `agency-3d-production` | Optional standalone Bundle: Arda (`subagent-3d-designer`), `3d-design-direction`, `threejs-scene-production`, `3d-asset-review`, `workflow-agency-3d-production`, `audiovisual-review`, `handoff`. **No `system-specs`.** | `creative-tech-triage` and `system-specs` would have to join this Bundle, or Arda could not read the sheet. |
| ADR 0062, Plan 045 | First release: supplied or locally procedural glTF/GLB, one Three.js viewer, PNG proof. "Blender, AR, provider adapters and paid generation remain deferred." Meshy, Tripo, Rodin and 3D AI Studio are "unverified integration candidates". The Blender Lab MCP needs "genuine environment isolation". | Option D (Three.js) exists today. Options A, B and C are new ground for this role. |
| Arda's agent file | "Do not upload assets, spend on providers, install globally or download assets without specific authorization and rights evidence." "Blender, AR and providers are deferred." | Option A's download must be approved explicitly, and that matches the triage design: the user's answer approves the figures it shows. |
| `threejs-scene-production` | Project-local Three.js setup and render helpers, with receipts and frame hashes. Inputs: "rights-reviewed GLB or original scene". | Every Option A output must be a GLB with a provenance and rights record, so it can enter this Skill unchanged. |
| `docs/research/2026-11-03-3d-designer-source-audit.md` | The Scenario 3D collection is CC BY 4.0, Hunyuan is a separate collection, and the Blender Lab page warns about unguarded Python. | Consistent with the licence findings below. |
| `replicate-model-inference`, `hf-managed-jobs` | Exist in `ai-ml-engineering` and `full`, not in the 3D Bundle. | Possible Option B routes (hosted open models, or a rented cloud GPU), section 7. |

---

## 2. Runtimes

### 2.1 trellis.cpp (the native tier)

| | Finding | Status |
|---|---|---|
| Repo | `pwilkin/trellis.cpp`, MIT (LICENSE added 2026-08-01). Latest release v0.8.1 (2026-09-25); last commit 2026-11-16 per the file list, 18 releases. | Verified |
| What it does | "A standalone, GGML-based C++ implementation of Microsoft's TRELLIS.2-4B image-to-3D pipeline: background removal, image conditioning, the three flow transformers, the VAE decoders, mesh extraction and UV-textured GLB export, all in native C++/GGML with no Python at runtime." Output is a UV-textured GLB with WebP PBR textures. Also multi-view input, mesh refinement, and Pixal3D via `--model pixal3d`. | Verified (README) |
| Text to 3D | "Optionally driven end-to-end from a text prompt with stable-diffusion.cpp producing the input image" (Z-Image). That ties into the sibling image thread's runtime choice. | Verified (README) |
| Backends | CUDA, ROCm/HIP, Vulkan, Metal (automatic on macOS), CPU, and Qualcomm HTP. `--require-gpu` fails instead of falling back to the "very slow, RAM-hungry" CPU path. | Verified (README) |
| Install | Prebuilt binaries for **Linux and Windows** (Vulkan, ROCm, CUDA) on the releases page. **macOS: build from source** with CMake (Metal is automatic). "Trellis Studio" is a one-command installer plus a desktop app that pipes `curl … \| bash` and downloads about 16.5 GB of weights. The Skill should use the plain binary and its own pinned download, not the piped installer. | Verified (README) |
| Weights: ready-made (not allowed) | The README points to `ilintar/trellis2-gguf`, revision `a57397bd…` (2026-07-27), folders f16 (root), `q8/`, `q4/`, with `dinov3.gguf` and `birefnet.gguf`. Licence field "other"; its README says "see the source model". Quality loss of Q8 and Q4 is **not documented**. `LocalAI-io/TRELLIS.2-4B-GGUF` (MIT tag, f16) is the other ready set. **Neither owner is on your allowed-source list**, so neither is offered (2026-11-29 rule). | Verified (listing) |
| Weights: allowed route | **Download the maker's originals and convert them with trellis.cpp's own `tools/convert.py`.** Sources, as the README's model table names them: `microsoft/TRELLIS.2-4B` (flows and decoders, MIT, ungated), `microsoft/TRELLIS-image-large` (the sparse-structure decoder, MIT), `ZhengPeng7/BiRefNet` (background removal, MIT, ungated, the maker's own repo, 0.44 GB), and DINOv3 from `timm/vit_large_patch16_dinov3.lvd1689m` (DINOv3 licence, ungated, 1.21 GB; `timm` allowed since 2026-11-29). The script writes **f16 only**: weight matrices to f16, 1-D parameters to f32. It needs `numpy` and `gguf`, run through uv (section 2.4); torch only for Pixal3D's NAF. Paths come from environment variables (`TRELLIS_MODELS`, `TRELLIS_GGUF_OUT`, `FORCE_F32`), so it can write straight into the project folder. **No Q8 or Q4 quantizer is documented**, so the allowed route has no small sets. | Verified (README, `tools/convert.py` at `main`, 2026-11-29) |
| DINOv3 from Comfy-Org? | Comfy-Org mirrors DINOv3 as one file, `clip_vision/dino_v3_vit_l.safetensors` (1.21 GB). But `convert.py` keeps tensor names verbatim and expects a `dinov3/model.safetensors` plus `config.json` in timm layout. The Comfy file ships no `config.json`, and its tensor names were not checked. So the Comfy-Org copy is **not a drop-in source**: it may need a name remap, which nobody has tested. | Verified (script, file list); compatibility unverified |
| Server | `trellis-server` stays resident: `POST /generate`, `/jobs`, `/refine`, returns `model/gltf-binary`. A 1024 job can take 20 minutes, so use the jobs API. | Verified (README) |
| Measured speed (claimed, by the author) | Image to GLB at res 1024, including model load: RTX 5060 Ti (CUDA, 16 GB) 3:16 light, 7:23 heavy. Strix Halo iGPU (Vulkan) 6:09 and 12:39. **Apple M5 24 GB (Metal): res-512 textured GLB in 9:21, peak RSS 5.6 GB.** "Runs 512 and the 1024 cascade on a 16 GB card." | Claimed |
| Also used by | Lemonade (backend `trellis`) and LocalAI (backend `trellis2cpp`, gallery entries `trellis2-4b` about 18 GB and `trellis2-4b-geometry` about 7 GB; "1024³ cascade … needs about 10 GB VRAM plus a temporary host-RAM spike"). | Claimed (LocalAI docs, read through an extraction) |
| Risks | One author, about one release a month. The allowed route adds a local conversion step whose script can change between releases, so a trellis.cpp re-pin may need a fresh conversion (section 2.3). macOS needs a compiler. | Read |

**Download sets on the allowed route**, computed from the verified file lists (decimal GB; each set includes DINOv3, BiRefNet and the decoders). The download is the maker's bf16 and fp16 originals; the converted f16 GGUF set is about the same size.

| Set | Download (originals) | Download at 100 Mbit/s | Converted f16 set on disk | Disk during conversion | What you get |
|---|---|---|---|---|---|
| Full: 512 plus the 1024 cascade, with texture | **16.62** | about 22 min | about 16.5 | about 33 | Best quality, PBR textures |
| 512 only, with texture | **11.46** | about 15 min | about 11.3 | about 23 | Textured GLB at the lower resolution |
| 512 only, geometry (no texture flow or decoder) | **7.92** | about 11 min | about 7.8 | about 16 | Untextured mesh, for hand texturing or Three.js materials |

The originals can be deleted after the conversion and a passing smoke test, which frees about half the disk. Largest single file: 2.58 GB. Each original carries an `lfs.oid` SHA-256 for the install check, and the converted files get their own SHA-256 recorded in the project after conversion.

For comparison only (not offered under the rule): the third-party Q8 sets are 10.00 / 7.24 / 4.99 GB and the Q4 sets 6.55 / 5.09 / 3.51 GB.

**Conversion cost (my estimates, not measured):** about 2 minutes for uv to fetch `numpy` and `gguf` (and a Python, if the machine has none); about 5 to 10 minutes to convert. The script loads one checkpoint at a time and widens bf16 to f32 before writing f16, so it may need up to about 8 GB of free RAM for the largest file.

### 2.2 The Python tier: official repos and forks

| Runtime | Covers | Hardware | Install | Status |
|---|---|---|---|---|
| Official **Stable Fast 3D** repo | SF3D | CUDA, **official CPU** (`SF3D_USE_CPU=1`), **official but experimental MPS** ("recommend the CPU version if your system has less than 32GB of unified memory") | Python, PyTorch, a texture baker build. Windows experimental (VS 2022). Weights gated on Hugging Face. | Verified (README) |
| Official **TripoSR** repo | TripoSR | CUDA optional. CPU possible (torchmcubes CPU path). No MPS statement. | Python, PyTorch, torchmcubes built from source | Verified (README) |
| **Modelado** (Windows app) | TripoSR through ONNX Runtime and DirectML | CPU about 20 s per model (i7-14700), RTX 4060 about 4 s, Intel iGPU about 65 s | Desktop app with a SHA-256-checked model downloader. Licence not read. | Claimed (vendor page) |
| **Hunyuan3D-2GP** (deepbeepmeep, mmgp offloading) | Hunyuan3D 2.0, 2mini, 2mv, turbo, text-to-3D | NVIDIA "with less than 6 GB of VRAM", five RAM/VRAM profiles | Python 3.10.9, torch 2.5.1 cu124, texture needs compiled rasterizers (VS 2022 on Windows) | Verified (README) |
| **Hunyuan3D-2.1-mlx** (dgrauet), **Hunyuan3D-Swift** (MIT), **hunyuan3d-2.1-mac-rocm** | Hunyuan3D 2.1 or 2mini on Apple silicon; the last one also on AMD ROCm | MLX: peak about 10 GB FP16, 6 GB INT8, 4 GB INT4 for shape. Texture is the memory hog (Swift: about 38 to 39 GB peak for paint). mac-rocm: M4 Pro 24 GB, shape 344 s plus PBR texture 512 s. | Small community projects (13 to 93 stars) | Verified (READMEs); timings claimed |
| **trellis-mac** (MIT) | TRELLIS.2 on PyTorch MPS | "24GB+ unified memory recommended", M4 Pro 24 GB: 5 min 13 s at 512 | Python 3.11+. Pulls gated DINOv3 and **RMBG-2.0 (non-commercial)**. | Verified (README); timing claimed |
| **ComfyUI** (GPL-3.0) plus ComfyUI-3D-Pack (MIT), kijai Hunyuan3D wrapper, ComfyUI-TRELLIS2 | Nearly every model here | CUDA-centric; ComfyUI natively supports Hunyuan3D-2mv shape | Heavy, node-graph setup, many custom nodes | Read; not recommended as the agent's runtime, because it is a GUI-first server with a large attack surface |

**What blocks CPU and Mac use** (verified from the READMEs' install steps): flash-attn, spconv, kaolin, nvdiffrast, CuMesh, o-voxel and FlexGEMM for TRELLIS and TRELLIS.2; compiled `custom_rasterizer` and `differentiable_renderer` for Hunyuan3D and Step1X-3D texturing; torchsparse for Direct3D-S2; xformers pinned with CUDA 12.1 for InstantMesh. **Shape-only generation runs almost anywhere; texture generation is the hard part.**

### 2.3 Entries for the shared tested-pins list (2026-11-29 rule)

These follow the format in [tested-pins-plan.md](tested-pins-plan.md) (`registry/tested-pins.json`, schema `tested-pins/1`). The plan already lists trellis.cpp v0.8.1 as a proposed `github-release` pin. Model files stay in `stacks/3d.json` and the list refers to them, as the plan proposes.

| id (proposed) | kind | Pin today | Licence | Used by |
|---|---|---|---|---|
| `trellis-cpp` | github-release | `pwilkin/trellis.cpp` v0.8.1 (assets: CUDA, ROCm, Vulkan builds for Linux and Windows; macOS source tarball at the same tag) | MIT | runtime card `trellis-cpp.md`, `stacks/3d.json` |
| `trellis-cpp-convert` | git-commit | `tools/convert.py` at the same tag as `trellis-cpp`, plus pinned `numpy` and `gguf` versions (PyPI), run through uv | MIT; numpy BSD; gguf MIT | the conversion step |
| `uv` | github-release | `astral-sh/uv`, one tag, chosen when the list is written (standalone binary, SHA-256 from the release page) | MIT or Apache-2.0 | conversion step, Python-tier card |
| `trellis2-4b` | hf-file (stack reference) | `microsoft/TRELLIS.2-4B@af44b45` | MIT | `stacks/3d.json` |
| `trellis-image-large-ssdec` | hf-file | `microsoft/TRELLIS-image-large@25e0d31`, `ckpts/ss_dec_conv3d_16l8_fp16.safetensors` (147,591,972 B) | MIT | same |
| `birefnet` | hf-file | `ZhengPeng7/BiRefNet@e2bf8e4`, `model.safetensors` (444,473,596 B, SHA-256 `9ab37426…`) | MIT | same |
| `dinov3-vitl16` | hf-file | `timm/vit_large_patch16_dinov3.lvd1689m@30c1109`, `model.safetensors` (1,212,347,640 B, SHA-256 `45172f20…`), allowed since 2026-11-29 | DINOv3 licence | same |
| `triposr`, `sf3d`, `hunyuan3d-*`, `triposg` and the other 4.1 rows | hf-file | the revisions in section 4.1 | per row | same |
| `triposg`, `rmbg-1.4`, `triposg-code`, `diso` | hf-file, hf-file, git-commit, PyPI | section 4.6 | MIT; RMBG-1.4 non-commercial | Python-tier card (TripoSG is in the first slice) |
| Python-tier repos (SF3D, TripoSR, Hunyuan3D-2GP, trellis-mac) | git-commit | a commit SHA each, chosen when the Python-tier card is written | per repo | Python-tier runtime card |

**3D-specific checks for `follow-pins`**, added to the plan's general steps:
- **Conversion compatibility.** When trellis.cpp moves, diff `tools/convert.py` and the model table in the README between the two tags. A change to tensor names, GGUF arch tags or the source list means users must convert again, so the bump PR says so and the stack entry's converted SHA-256 values are cleared.
- **Removed or renamed flags** in the README's CLI section (`--require-gpu`, `--model`, `--models`, resolution and texture flags) and the server routes (`/generate`, `/jobs`, `/refine`).
- **Source changes.** A new revision of any model repo above, a changed file SHA-256, or a licence file change means hold until reviewed.
- **Smoke test.** The user-side check is one 512 generation (section 3.2), so a failure report from a user can put the pin on hold.

### 2.4 Python packages go through uv (your rule, 2026-11-29)

Every Python step in the 3D stacks uses uv, never a global `pip install`:
- **The trellis.cpp conversion** is one throwaway command: `uv run --no-project --python 3.12 --with numpy==<pin> --with gguf==<pin> tools/convert.py …`. uv fetches its own Python when the machine has none, keeps the packages in its cache, and leaves nothing installed system-wide.
- **The Python tier** (SF3D, TripoSR, Hunyuan3D-2GP, trellis-mac) gets a project-local `.venv` made with `uv venv --python <version>`, then `uv pip install -r requirements.txt` from the pinned repo commit, with the PyTorch build matched to the GPU (CUDA, ROCm, MPS or CPU). The environment lives inside the project folder, like the models.
- **Pins:** uv itself and each package version go on the tested-pins list (section 2.3), so `follow-pins` checks them like any other download.
- **If uv is missing,** the specialist offers it as a setup step: uv's standalone binary from its pinned GitHub release, SHA-256 checked. The System Specs sheet already records whether uv is present.

---

## 3. How a 3D stack is judged against the sheet

### 3.1 Why the sound rule does not carry over

The sound rule was memory needed = file size × 1.25 + 1 GiB. For 3D it is wrong in both directions:
- **Too high, sometimes.** trellis.cpp at res 512 peaked at 5.6 GB RSS on an M5, below its weight set of 7.2 to 11.3 GB, because stages load one after another.
- **Too low, other times.** The 1024 cascade needed "a single ~18 GB score-matrix alloc" before the author's FlashAttention fix. Hunyuan3D 2.1 texture paint peaks at 21 GB VRAM officially, and about 38 GB in the Swift port, far above its 6.9 GB of paint weights.

So each 3D stack entry states its **peak memory per resolution and per stage**, with the source and its status, and the fit compares that peak:
- **NVIDIA or AMD with a supported backend:** peak ≤ VRAM, and host RAM ≥ the stated host spike, or 16 GiB when nothing is stated.
- **Apple silicon:** peak ≤ 65% of unified memory (your rule). The 3D figures support it: trellis.cpp needed 5.6 GB on a 24 GB M5, and 65% of 24 GB is 15.6 GB.
- **CPU only:** peak ≤ RAM − 4 GiB, and the model must have a supported CPU path (section 4, last column). A "debug" CPU path does not count.
- **Disk:** sum of files × 1.2, plus the Python environment for the Python tier.

Where a source gives no peak, the entry says "not stated" and gets the verdict **fits, unconfirmed**. The smoke test then confirms it.

### 3.2 The smoke test for 3D

Five seconds of output makes sense for audio, not for meshes. The 3D equivalent is **one generation at the lowest resolution from a bundled sample image**, timed, with peak memory read from the OS. That takes about 1 to 10 minutes, depending on the machine.

**Your rule (2026-11-29):** the test runs **without asking**, after the user has picked A and the download is done. The specialist watches it and sends the user a short progress note **every 2 minutes** (stage reached, time so far). At **10 minutes** it stops the test and reports back to the lead with what it saw. It also stops early if the run projects more than twice the stated time for that machine (the rule v2 recommended).

### 3.3 Fields the System Specs sheet lacks for 3D

The sheet (schema 3) has `gpus[].name`, `gpus[].vramGiB`, `memoryGiB`, `freeDiskGiB`, `os.*`, and python, pip and uv in its tool table. For 3D the fallback probe would add:
- the GPU backend actually usable: CUDA driver version, Vulkan, ROCm, Metal family (M1 needs a different trellis.cpp flag);
- a C/C++ compiler and CMake (macOS trellis.cpp build, Python-tier compile steps);
- nothing new for the trellis.cpp conversion step: it needs Python and uv, which the sheet already lists;
- Blender, if Options C or D use it.

These are the same kind of fields as v2's "grow the sheet" list. The user's **region** matters for Hunyuan3D, but it is not a machine fact and must not go into the sheet under its privacy rule. The region line in section 5.1 asks it.

### 3.4 Which file format to load, and when (2026-11-29)

The shared rule for all creative specialists is [format-selection-rule.md](format-selection-rule.md), drafted in the image thread from your safetensors-versus-GGUF comparison. The full 3D cases are in [format-selection/3d.md](format-selection/3d.md); the short version:

| Runtime | Format it loads | Precision users get | Why |
|---|---|---|---|
| **trellis.cpp** (TRELLIS.2) | **GGUF only** | **f16**, converted on the user's machine from the maker's bf16/fp16 safetensors (section 2.1) | No allowed owner publishes Q8 or Q4, and trellis.cpp documents no quantizer. The fit check and the download figures therefore use f16 sizes. `FORCE_F32=1` exists for BiRefNet on RTX 50-series cards (claimed, from a code comment). |
| **Python tools** (SF3D, TripoSG; later Hunyuan3D 2.0 and 2mini) | **Safetensors** in PyTorch, from the maker's repo (TripoSG's RMBG-1.4: the safetensors file only, never its `.pth` or `.bin`) | As shipped (fp16 or fp32) | No supported runtime loads GGUF for these. The GGUF repacks that exist (`gguf-org` SF3D, `oxide-lab` TripoSR) come from owners not on the list. |
| **TripoSR** | Ships **only `model.ckpt`** (a pickle, 1.68 GB, checked 2026-11-29) | fp32 | **Allowed with guards (your decision, 2026-11-29):** only with PyTorch 2.6 or later (tensor-only loading) and a SHA-256 pinned from the maker's repo. The only pickle exception. |
| **ComfyUI-layout safetensors** (Comfy-Org TRELLIS.2, Hunyuan repacks) | ComfyUI only | — | trellis.cpp and the official code cannot read them, so a stack never mixes layouts. |
| Other pickle files (`.ckpt`, `.bin`, `.pth`) | **Not loaded** | — | Your rule: safetensors or GGUF only, with TripoSR as the one guarded exception. |
| Apple MLX ports | MLX | — | Not in the first version. |

---

## 4. The Option A catalogue

**First version of A (your answers, 2026-11-29):** trellis.cpp (TRELLIS.2), TripoSR and SF3D, plus TripoSG for NVIDIA 8 GB or more (section 4.6). The other rows stay in the catalogue for later, one at a time. Hunyuan3D 2.1 is out until a safetensors or GGUF source that its code can load exists, and SPAR3D is dropped.

Sizes are the minimum inference download in decimal GB, verified from Hugging Face file listings; the revision pins sit in [3d-notes/team-models.md](3d-notes/team-models.md) and go into `stacks/3d.json` and the tested-pins list. VRAM and speed are claimed unless marked. "Comm." is commercial use. **Source** follows your 2026-11-29 rule: the maker's own repo, or a mirror owned by leejet, city96, unsloth, QuantStack, Comfy-Org or timm, always after the user has seen the licence. A gated maker repo with no allowed mirror stays a "needs a step first" option.

### 4.1 Image to 3D: the main catalogue

| Model (repo, revision) | Output | Download | Peak memory (claimed) | Apple silicon | CPU only | Licence, comm. |
|---|---|---|---|---|---|---|
| **TRELLIS.2-4B via trellis.cpp** (maker originals `microsoft/TRELLIS.2-4B@af44b45` and friends, converted locally to f16; section 2.1) | Shape plus PBR textures, GLB | 512 with texture: **11.46**; full: **16.62**; 512 geometry: 7.92 (originals). No allowed Q8 or Q4. | 512 at about 5.6 GB RSS (M5, measured by author, precision not stated); 1024 at about 10 GB VRAM (LocalAI); "16 GB card" for 1024 | **Yes**, Metal, built from source; 9 min 21 s at 512 on M5 24 GB | Not practical ("very slow, RAM-hungry"; debug only) | TRELLIS.2 MIT; BiRefNet MIT; **DINOv3: "Built with DINOv3" credit**, no ITAR or military use (verified). DINOv3 from `timm` (allowed). **Comm.: yes, with a credit.** |
| TRELLIS.2-4B official Python (`microsoft/TRELLIS.2-4B@af44b45`) | Same | 9.80 (512) / 14.97 (cascade), plus DINOv3 1.21 (gated, manual) and RMBG-2.0 0.88 | "at least 24GB" NVIDIA | Fork only (trellis-mac) | No | MIT, but the **default RMBG-2.0 is CC BY-NC**: fine as is for personal projects; for commercial work, swap in BiRefNet |
| **Stable Fast 3D** (`stabilityai/stable-fast-3d@f0c9a8f`) | Textured, UV-unwrapped GLB | **4.02** (one file), from the gated maker repo. No allowed mirror exists; the f16 GGUF of 2.01 (`gguf-org`, no licence declared) is not on the list. | about 6 GB VRAM | Official MPS, "experimental"; under 32 GB use the CPU path; about 7 to 9 min on M1 Pro (claimed) | **Yes, official**; speed not measured | **Stability Community: conditional.** Free under USD 1M yearly revenue; commercial users must register; show "Powered by Stability AI"; the licence ends above the threshold (verified on stability.ai). **Gated**: Hugging Face account and token. |
| ~~SPAR3D~~ (`stabilityai/stable-point-aware-3d@5699918`), **dropped 2026-11-29** | Mesh via an editable point cloud | 7.33 | 10.5 GB, about 7 GB in low-VRAM mode (README contradicts itself once) | Official experimental, macOS 15.2+, wants 32 GB | Official, "really slow" | Same as SF3D, gated |
| **TripoSR** (`stabilityai/TripoSR@5b52193`) | Mesh with vertex colours; `--bake-texture` for a texture map | **1.68**, a single `model.ckpt` pickle, allowed with guards (section 3.4) (plus rembg u2net about 0.18, claimed) | about 6 GB VRAM | No official MPS | **Yes**: about 20 s through ONNX (claimed); PyTorch CPU not measured | **MIT, comm. yes** |
| **Hunyuan3D-2mini** (`tencent/Hunyuan3D-2mini@f90a0f7`) | Shape; texture from the 2.0 paint models | 4.25 shape; 13.75 with texture | 6 GB shape, 16 GB with texture; under 6 GB through 2GP | Shape through MLX/Swift ports (about 21 s, 5.6 GB, claimed) | Shape very slow; texture no | **Tencent Community: conditional, and not licensed in the EU, UK or South Korea** (outputs included). Above 1M monthly active users, ask Tencent. Outputs may not train other models. (Verified, LICENSE.) |
| Hunyuan3D-2 (`tencent/Hunyuan3D-2@9cd649b`) | Shape plus texture | 5.36 shape; 14.86 with texture | 16 GB shape plus texture (figure sits next to mini; standard not isolated) | Ports | As above | As above |
| Hunyuan3D-2.1 (`tencent/Hunyuan3D-2.1@0b94677`) | Shape plus PBR | 8.02 shape; 14.91 with PBR | 10 GB shape, 21 GB texture, 29 GB both | Ports: MLX INT8 about 6 GB shape; mac-rocm 344 s plus 512 s on M4 Pro 24 GB | Very slow | As above. **Ships only pickle files (.ckpt, .bin)**, which can run code when loaded. Comfy-Org (an allowed owner) has a safetensors repack, `hunyuan_3d_v2.1.safetensors` (7.37 GB), but it is **shape only and in ComfyUI layout**, so the official code and 2GP cannot load it as is. By your safetensors-or-GGUF rule, 2.1 stays out of A for now. |
| Idol (`Comfy-Org/Idol`, mirror of `speridlabs/idol`) | **Gaussian splat** `.ply`, not a mesh | 3.7 to 4.4 | 7.2 GB VRAM peak | No | No | Apache-2.0, comm. yes. New since 2026-11-28; CUDA and PyTorch. A splat needs a viewer or a conversion before `threejs-scene-production`, which takes GLB, so it is an extra, not a default. |
| **TripoSG** (`VAST-AI/TripoSG@2c1c516`, code `VAST-AI-Research/TripoSG@fc5c409`), TripoSR's successor, **checked 2026-11-29** | **High-detail shape only** (no texture), GLB; `--faces N` reduces the mesh | **7.95**, all safetensors, ungated (transformer 5.76, DINOv2 encoder 1.22, VAE 0.97), plus RMBG-1.4 `model.safetensors` 0.18 | **NVIDIA CUDA, "at least 8GB VRAM"** (README), runs in fp16 | No (the code hard-codes `cuda`) | No | **MIT, comm. yes** for TripoSG itself. Its script also loads **RMBG-1.4** (`briaai`, licence "other", non-commercial, tagged "legal liability"). The script skips RMBG when the input already has a usable alpha channel (read in `image_process.py`, not run), so company work gets a transparent PNG cut with BiRefNet (MIT) first and a small wrapper that never loads RMBG. Setup is heavier than the other Python tools: the `diso` package ships **source only** (PyPI 0.1.4), so the user needs the CUDA toolkit and a C++ compiler; it also pins `numpy==1.22.3` and Python 3.10. Section 4.6 has the details. |
| Step1X-3D (`stepfun-ai/Step1X-3D@bf70844`) | Shape plus texture | 7.25 shape; 10.85 with texture, plus extra texture-stage models (not sized) | 27 to 29 GB with texture | No | No | Apache-2.0, comm. yes. **Does not fit consumer machines** except 32 GB cards. |
| Direct3D-S2 v1.1 (`wushuang98/Direct3D-S2@5289882`) | High-res shape, no texture | 2.87 per resolution path | 10 GB at 512, about 24 GB at 1024 | No | No | MIT |
| InstantMesh (`TencentARC/InstantMesh@b785b4e`) | Mesh via Zero123++ multi-view | 1.51 plus Zero123++ (up to about 8.8 total) | Not stated | No | No | Apache-2.0; Zero123++ licence not read |
| TRELLIS v1 image-large (`microsoft/TRELLIS-image-large@25e0d31`) | Gaussians, mesh, GLB | 3.01 plus DINOv2 about 1.2 | 16 GB | Fork only | No | MIT. Superseded by TRELLIS.2. |

**Not open, or not found:** Hunyuan3D 2.5 and 3.0 (hosted only), Sparc3D (no weights on Hugging Face).

### 4.2 Text to 3D

The good local route is **text → image → 3D**: a local image model (the sibling image thread's catalogue) makes a clean product shot, and an image-to-3D model from 4.1 lifts it. trellis.cpp already documents this chain with stable-diffusion.cpp. Direct text-to-3D models exist but are weaker:

| Model | Download | Notes | Licence |
|---|---|---|---|
| TRELLIS-text base / large / xlarge | 1.37 / 2.96 / 4.80, plus CLIP-L about 1.7 | CUDA, 16 GB; weaker than image-conditioned (claimed) | MIT |
| Hunyuan3D text path (2GP `--enable_t23d`) | plus a text-to-image model (multi-GB, not sized) | Goes through an image anyway | Tencent, as above |
| Shap-E (`openai/shap-e`) | 1.33 (fp16) | Unmaintained since 2023, low quality; CPU feasibility not verified | MIT |

### 4.3 Add-ons (not generators)

| Model | Use | Download | Licence |
|---|---|---|---|
| UniRig (`VAST-AI/UniRig@36842e2`) | Auto-rigging: skeleton plus skinning for a finished mesh (Motion handoff) | 5.82 | MIT; 8 GB VRAM claimed; needs Blender for export (claimed) |
| PartCrafter (`wgsxm/PartCrafter@69a0ffc`) | Image to a mesh split into parts | 3.97 | MIT; VRAM not stated |
| TripoSF VAE | Mesh super-resolution, not a generator | 0.72 | MIT |

### 4.4 What the subagent would pick, by machine

This table is the **A pick when A is the right route**. By your 2026-11-29 rule, the triage first recommends C or D (coding on the user's computer, no model download). A is recommended only when the job needs it (section 5.2).

The setup rule is the same as for sound: download minutes = GB × 8 ÷ 100 Mbit/s ÷ 60, about 1.33 minutes per GB. **The fixed setup figures here are my estimates, not measured:**
- about 3 minutes for a prebuilt trellis.cpp binary;
- about 7 to 12 minutes for the trellis.cpp conversion step (a small Python environment, then f16 conversion; section 2.1);
- about 10 to 15 minutes for a macOS source build, if Xcode command-line tools are already present;
- about 10 to 20 minutes for a uv-managed Python-tier environment with PyTorch, longer when a compile step is involved.

| Machine | Option A pick | Download | Setup at 100 Mbit/s | Speed class | Licence heads-up |
|---|---|---|---|---|---|
| **The v2 example**: 16 threads, 15.7 GiB RAM, **no GPU**, 461 GiB free | **TripoSR** (Python CPU, or the ONNX build) | about 1.9 GB | about 3 min download plus about 10 to 15 min environment, so **about 15 to 20 min** | Claimed about 20 s per model with ONNX; PyTorch on CPU not measured, so run the test | None (MIT). Quality: rough mesh with vertex colours. Alternative: **SF3D** on CPU (4.0 GB, textured, conditional licence, Hugging Face account needed). |
| Windows, **NVIDIA 8 GB**, 32 GB RAM | **trellis.cpp, TRELLIS.2 f16, 512 with texture** (CUDA binary, local conversion) | 11.46 GB | about 15 min plus 3 plus 7 to 12, so **about 25 to 30 min** | Minutes per model; 8 GB at 512 in f16 is **fits, unconfirmed** (no source gives a 512 VRAM peak; stages load one at a time and the largest file is 2.6 GB; 5.6 GB RSS on Metal suggests yes) | "Built with DINOv3" credit. Alternative: Hunyuan3D-2mini through 2GP, **not in the EU, UK or South Korea**. |
| **Apple silicon 24 GB** (15.6 GB counted) | **trellis.cpp f16, 512 with texture**, built from source with Metal | 11.46 GB | about 15 min plus 10 to 15 plus 7 to 12, so **about 35 to 40 min** (needs Xcode command-line tools and CMake) | About 9 to 10 min per model (author's M5 figure) | DINOv3 credit. Alternative: Hunyuan3D-2.1-mlx INT8 for shape (Tencent territory rule). |
| **NVIDIA 16 GB or more** | **trellis.cpp f16 full** (512 plus the 1024 cascade) | 16.62 GB | about 22 min plus 3 plus 7 to 12, so **about 32 to 37 min** | About 3 to 7 min per model at 1024 (RTX 5060 Ti, claimed) | DINOv3 credit. Disk: about 33 GB during conversion, about 16.5 GB after. |
| **NVIDIA 8 GB or more**, and the job needs **a sharp shape without texture** (3D print, sculpt base, or a mesh the coding route textures in Three.js) | **TripoSG** in a uv environment (section 4.6), only when the CUDA toolkit and a C++ compiler are already there; with 12 GB or more, also offered next to trellis.cpp | 8.13 GB | about 11 min download plus about 20 to 30 min environment (the `diso` compile), so **about 30 to 40 min**; longer on Windows if the CUDA toolkit and C++ build tools are missing | Not stated by the maker; the smoke test measures it | None for TripoSG (MIT). Personal projects may use the built-in RMBG-1.4; company projects cut the background with BiRefNet first. |
| Apple silicon 8 to 16 GB | **SF3D on the CPU path** (Stability's own advice under 32 GB), or TripoSR | 4.0 or 1.9 GB | about 5 or 3 min plus about 15 min environment | Slow (minutes); not measured | SF3D's revenue condition and Hugging Face account. trellis.cpp at 512 might fit 16 GB (65% is 10.4 GB against a 5.6 GB peak), **fits, unconfirmed**. |

**Dropped as "cannot work here"** on typical consumer machines (stated in the specialist's notes): Step1X-3D under 32 GB of VRAM, TRELLIS v1 and official TRELLIS.2 under 16 to 24 GB, every CUDA-only model on Mac or CPU.

### 4.5 One stack entry, as it would go into `stacks/3d.json`

Revised for the 2026-11-29 rule: files from the maker's repos, a local conversion step, and links to the tested-pins list by `id`.

```json
{ "id": "3d.a.trellis2-4b.trellis-cpp.f16.512-tex", "modality": "3d", "option": "A",
  "tasks": ["image-to-3d", "pbr-texture"], "output": "glb", "runtime": "trellis-cpp",
  "pins": ["trellis-cpp", "trellis-cpp-convert", "trellis2-4b", "trellis-image-large-ssdec", "birefnet", "dinov3-vitl16"],
  "machineWideInstall": false,
  "files": [
    { "repo": "microsoft/TRELLIS.2-4B", "revision": "af44b45f2e35a493886929c6d786e563ec68364d",
      "path": "ckpts/ss_flow_img_dit_1_3B_64_bf16.safetensors", "sizeBytes": 2584426920, "sha256": "<lfs.oid at pin>" },
    { "repo": "ZhengPeng7/BiRefNet", "revision": "e2bf8e4460fc8fa32bba5ea4d94b3233d367b0e4",
      "path": "model.safetensors", "sizeBytes": 444473596,
      "sha256": "9ab37426bf4de0567af6b5d21b16151357149139362e6e8992021b8ce356a154" },
    { "repo": "timm/vit_large_patch16_dinov3.lvd1689m", "revision": "30c1109559f65dea34316b0d4842d35c5771fe11",
      "path": "model.safetensors", "sizeBytes": 1212347640,
      "sha256": "45172f209c9583c40538afc26b60a07033e6fcc2e8c30228338e6b2e932e7941",
      "sourceStatus": "allowed owner (timm, 2026-11-29)" }
    /* … shape and tex 512 flows, shape_dec, tex_dec from TRELLIS.2-4B; ss_dec from TRELLIS-image-large @ 25e0d31 */ ],
  "convert": { "tool": "tools/convert.py", "pin": "trellis-cpp-convert",
               "run": "uv run --no-project --python 3.12 --with numpy==<pin> --with gguf==<pin> tools/convert.py <components>",
               "env": { "TRELLIS_MODELS": "<project>/media/models/trellis2-src", "TRELLIS_GGUF_OUT": "<project>/media/models/trellis2" },
               "components": ["ss_flow", "shape_flow_512", "tex_flow_512", "shape_dec", "tex_dec", "ss_dec", "dinov3", "birefnet"],
               "output": "f16", "recordSha256": true, "deleteSourcesAfterSmokeTest": true },
  "needs": {
    "peak": [ { "res": 512, "backend": "metal", "memoryGiB": 5.6, "status": "claimed", "source": "trellis.cpp README, M5 24 GB, precision not stated" },
              { "res": 512, "backend": "cuda",  "memoryGiB": null, "status": "not stated" } ],
    "convertRamGiB": { "value": 8, "status": "estimate" },
    "diskGB": { "duringConvert": 23, "after": 11.3 },
    "backends": ["cuda", "rocm", "vulkan", "metal"], "cpu": "debug only, excluded",
    "tools": { "all": ["python", "uv"], "macos": ["cmake", "xcode-clt"] } },
  "speed": { "metal-m5-24gb-512": "9:21", "cuda-rtx5060ti-1024": "3:16–7:23", "status": "claimed" },
  "setup": { "downloadGB": 11.46, "fixedMinutes": { "linux": 13, "windows": 13, "macos": 22 }, "minutesStatus": "estimate" },
  "smokeTest": "one 512 generation of assets/sample.png, time and peak RSS",
  "licence": { "showBeforeDownload": true, "parts": [
      { "name": "MIT", "covers": "TRELLIS.2 weights, TRELLIS-image-large decoder, trellis.cpp, BiRefNet" },
      { "name": "DINOv3 License", "commercial": "yes", "condition": "show 'Built with DINOv3'; include the licence; no ITAR or military use" } ],
    "commercial": "yes-with-credit" },
  "privacy": "nothing leaves the computer",
  "evidence": { "status": "verified-listing", "readOn": "2026-11-29" } }
```

---

### 4.6 TripoSG, TripoSR's successor, for NVIDIA cards (checked 2026-11-29)

You asked on 2026-11-29 whether TripoSG fits machines with an NVIDIA card of 8 GB or more. Read: the maker's README, `scripts/inference_triposg.py`, `requirements.txt` at `fc5c409`, the Hugging Face file lists, and PyPI for `diso`. Nothing was run.

**What it is.** VAST's rectified-flow model (1.44B parameters, MIT), image to shape. It makes noticeably finer geometry than TripoSR (claimed by the maker's paper and demos) but **no texture** and no vertex colours. That suits the coding-first rule well: the host LLM can texture or shade the GLB in Three.js, which is route C or D's strength.

**Files, all checked against our rules.**

| File | Size | Format | Rule |
|---|---|---|---|
| `VAST-AI/TripoSG` transformer, VAE, DINOv2 encoder and configs | 7.95 GB | safetensors | Maker's repo, ungated, MIT. Loaded as shipped in PyTorch (format case 4). |
| `briaai/RMBG-1.4` `model.safetensors` plus `config.json`, `briarmbg.py` | 0.18 GB | safetensors | Maker's repo, ungated, **non-commercial**. The repo also holds `model.pth` and `pytorch_model.bin` (pickle): they are **never downloaded**, so the `hf download` call lists only the safetensors and the config files. |
| `VAST-AI/TripoSG-scribble` (optional) | 4.71 GB | safetensors | MIT. A sketch plus a text prompt gives a fast rough shape. Useful later for a "from my drawing" request; not in the first version. |

**What the specialist changes from the maker's script.**
- The script calls `snapshot_download` for both repos at start, which would pull the whole RMBG repo, pickle files included, with no revision pin. The specialist instead downloads with the shared `hf` route at pinned revisions into `<project>/media/models/` and points the script at that folder.
- **Company projects:** the specialist first cuts the background with BiRefNet (MIT) and saves a transparent PNG. TripoSG's `prepare_image` keeps a usable alpha channel and skips RMBG. A short wrapper loads the pipeline without RMBG, so RMBG-1.4 is never downloaded for company work. Read in the code, not tested.
- **Personal projects:** RMBG-1.4 may be used as shipped, with the non-commercial line shown with the licence.

**Setup cost, the main catch.**
- Python 3.10, PyTorch for the user's CUDA version, and `numpy==1.22.3`, all through uv.
- **`diso` ships source only** (PyPI 0.1.4, no wheels), so it compiles a CUDA extension during install. That needs the CUDA toolkit (`nvcc`) and a C++ compiler; on Windows, the Visual Studio build tools too. The specialist checks for `nvcc` and the compiler before offering TripoSG and adds the missing pieces to the setup time.
- `pymeshlab` for face reduction has wheels.

**Where it sits in Option A (in the first slice, your decision 2026-11-29).**
- NVIDIA only (8 GB or more); no Apple, AMD or CPU path.
- **trellis.cpp stays the default** for A, because it gives PBR textures, runs on NVIDIA, AMD, Apple and Vulkan, and needs no compiler on Linux or Windows.
- TripoSG is the pick when the job wants a sharp untextured shape: a 3D print, a base to sculpt in Blender, or a mesh the coding route then textures. On 12 GB or more, the specialist can offer both, and the smoke test (one generation, 10-minute cap) settles the speed.
- It replaces nothing for computers without a graphics card: TripoSR stays the CPU pick.

**Tested-pins entries (proposed):** `triposg` (hf-file, `VAST-AI/TripoSG@2c1c516`), `rmbg-1.4` (hf-file, `briaai/RMBG-1.4`, safetensors only, revision pinned when the card is written; personal projects only), `triposg-code` (git-commit, `VAST-AI-Research/TripoSG@fc5c409`), `diso` (PyPI 0.1.4). `follow-pins` adds one check: a new `diso` release with wheels would remove the compile step.

## 5. What the user would see for 3D

### 5.1 First: what is the content for? (your rule, 2026-11-28)

Before the A to D question, the lead asks **once per project** what the content is for. It records the answer in `media/project.json`, so the image, video, sound and 3D roles all reuse it. I suggest one shared question rather than one per modality, because the image and video threads face the same rule. The answer is not a machine fact, so it never goes into the System Specs sheet.

| Licence class in the 3D catalogue | Personal project | Company or client work (copyright, commercial rights) |
|---|---|---|
| Permissive (MIT, Apache-2.0): TripoSR, TRELLIS.2 weights, trellis.cpp, BiRefNet, TripoSG weights, Step1X-3D, Direct3D-S2, UniRig | offered | offered |
| Needs a credit (DINOv3 "Built with DINOv3"; Meshy free tier CC BY 4.0) | offered, with the credit noted | offered, with a heads-up naming the credit |
| Revenue-limited (Stability Community: SF3D, SPAR3D) | offered | offered with the heads-up: free under USD 1M yearly revenue, registration, "Powered by Stability AI" |
| Usage-limited (Tencent Hunyuan3D: above 1M monthly active users ask Tencent; outputs may not train other models) | offered | offered with the heads-up |
| **Non-commercial**: RMBG-2.0 (official TRELLIS.2 pipeline and trellis-mac), RMBG-1.4 (TripoSG), Tripo free tier | **offered** | not offered; the commercial-safe variant is offered instead (BiRefNet swap, Tripo paid plan) |
| Unread licences (Zero123++ for InstantMesh) | offered with "licence not checked" | offered only after a licence check, or the checked alternative instead |
| **Region lock**: Tencent Hunyuan3D, not licensed at all in the EU, UK or South Korea, outputs included | offered only when the region line (below) is answered "no" | same |

**Region line (your decision, 2026-11-28).** The same question carries one more line: "Are you or your client in the EU, the UK or South Korea?" Hunyuan3D (and any other region-locked model, such as the video catalogue's Hunyuan models) is shown only on a "no". An unanswered line counts as "yes", so the model is hidden. Like the use answer, it is stored in `media/project.json`, never in the System Specs sheet.

What this changes in practice:
- **Personal projects on Apple silicon** can use trellis-mac (PyTorch MPS, about 5 minutes per model on an M4 Pro 24 GB, claimed) as well as trellis.cpp, despite its RMBG-2.0 default.
- **Personal projects with a Tripo free account** can use Option B at no cost, with the warning that free output is public.
- **Company or client work** gets the same catalogue minus the non-commercial parts, and every remaining heads-up is shown.

An unanswered use question counts as company or client work, which is the safe side. A timed-out answer is not consent, as in v2.

**Licence first, then the download (your rule, 2026-11-29).** After the user picks Option A, the specialist shows each licence part of the chosen stack (for trellis.cpp: MIT and the DINOv3 licence with its credit) and waits for acceptance. Only then does it download, from the maker's repo or an allowed mirror (leejet, city96, unsloth, QuantStack, Comfy-Org, timm), and check each file's SHA-256 against the pinned value. A gated maker repo with no allowed mirror, such as SF3D, is shown as "needs a step first: a free Hugging Face account and Stability's sign-up form".

### 5.2 The A to D question

Same four options as v2, section 3. **Nothing is installed or downloaded until the user picks one** (your rule, 2026-11-29). After the pick, the specialist installs only what that option needs.

**Recommendation rules for 3D (your answers, 2026-11-29):**
- **C first** when the user gives a reference image: img2threejs rebuilds it as editable Three.js code. No model download, no graphics card needed.
- **D** when there is only a text brief: the host model writes Three.js code through `threejs-scene-production`.
- **A only when the job needs more than code can give:**
  - a realistic or organic object made from a photo (a real product, a character, a creature, food);
  - textures that must match a real photo;
  - many separate models in one batch;
  - or the user rejected a coded draft as "not realistic enough".
- **On a computer without a graphics card,** A (TripoSR or SF3D) only for "turn this photo into a mesh" jobs. A mesh made there is rough, so C or D is the answer otherwise.
- **B** later, once a service route is reopened: only when a service is connected and the job needs quality that local cannot reach.

Example 1, the usual case: a Windows laptop with an NVIDIA 8 GB card, Meshy connected, the user answered "company or client work". The brief is a stylized 3D version of the brand mascot from a reference drawing.

> **Question:** How should the 3D Designer make the mascot model?
>
> **Option C: Rebuild it from your drawing with code (Recommended)**
> - Adds img2threejs, a small Skill that turns one picture into editable Three.js code. No model download.
> - Free (Apache-2.0); uses your subscription quota.
> - Good for stylized and geometric objects.
>
> **Option D: Code it from scratch**
> - Nothing to install. The model builds the object from Three.js shapes, using your subscription quota.
> - About 20 to 40 minutes of production time (rough estimate).
>
> **Option A: Use open-source models on this computer**
> - About 11.5 GB to download and about 25 to 30 minutes of setup, including a one-time model conversion (assuming a 100 Mbit/s connection).
> - Runs on your graphics card, a few minutes per model. More realistic shapes and textures.
> - Free, and your images never leave your computer. Heads-up: a "Built with DINOv3" credit is needed. You see the licences before anything downloads.
>
> **Option B: Use connected Meshy** *(shown only once paid services are reopened)*
> - About 30 credits per textured model, at most about 90 with retries; Pro is 1,000 credits a month for $20.
> - Your reference images go to Meshy. Free-plan models are CC BY 4.0 (credit required); paid plans are yours privately.

Example 2, when A is recommended: the same machine and a photo of a real ceramic vase that must look true to life. The order becomes **A (Recommended)**, then C, then D, with the same figures. If the user picks A, the licence step and the download follow (section 5.1, [hf-sign-in-and-download.md](hf-sign-in-and-download.md)), then the smoke test with its progress notes.

---

## 6. Option B, C and D in brief

### B. Connected services (read 2026-11-28; list prices, not Black Friday)

| Service | Official MCP | Per model | Free tier and output licence | Status |
|---|---|---|---|---|
| **Meshy** | **Yes**: hosted `https://mcp.meshy.ai/mcp` (OAuth or API key) and the local npm server `meshy-dev/meshy-mcp-server` (MIT). Retries reuse a `request_id`, so no double charge. | Text-to-3D 20 credits plus 10 to texture; image-to-3D textured 30 (35 at 8K); lite 5 to 15. Plans: Pro $20 for 1,000 credits, Premium $40, Ultra $100. | 100 credits a month, no API. **Free output is CC BY 4.0**; paid is private and customer-owned. `meshy-7` retires 2026-12-31. | Verified |
| **Tripo** | **Yes**: Tripo Studio MCP, OAuth browser sign-in, works with Claude Code and Codex | API: 1 credit = $0.01. Text-to-3D 10 to 20, image-to-3D 20 to 30, texture 10 to 30, auto-rig 25. Studio Pro about $0.16 a model. | 200 credits a month. **Free output is public and non-commercial.** | Verified (feature credit table partly garbled) |
| Hyper3D Rodin | Unclear (only a competitor's page and a third-party server) | 0.5 to 1 credit per generation at $1.50 per credit (about $0.75 base) | Free-plan licence not found | Partly verified |
| 3D AI Studio | Plans list an "MCP Connector"; no repo read | 20 credits (about $0.23 to $0.34) per model; texturing, remesh and LOD free | "Private and fully owned by you" | Verified prices |
| Tencent Hunyuan3D cloud | None found | About 25 credits at about $0.015 (claimed) | 200 free credits, valid 1 year (verified) | Mixed |
| fal.ai, Replicate | No 3D MCP | Hunyuan3D 3.1: $0.50 per run on both (verified); TRELLIS on fal "$0.02 per unit" (unit unclear) | Output licence follows the model; not read | Partly verified |

Two notes for the cost table (v2 candidate 4):
- **Free tiers carry licence conditions.** Tripo's free output is public and non-commercial, and Meshy's is CC BY. Under your rule, both stay available for personal projects, with the condition named on the B card. For company or client work, the card offers the paid plan instead.
- A rented cloud GPU running the open models through `hf-managed-jobs` is a fifth kind of B. It is cheap per hour but needs a Hugging Face account with billing. It is not in the 3D Bundle today.

### C. External Skills and tools

| Item | What it is | Licence, activity | Fit |
|---|---|---|---|
| **img2threejs** (`img2threejs/img2threejs`) | Agent Skill: rebuilds one reference image as procedural, animation-ready Three.js code. No model, no GPU. | Apache-2.0, last commit 2026-11-05. Star count conflicts (22.0k against 4.2k). | **The first recommendation whenever there is a reference image** (your rule, 2026-11-29). Its output is exactly what `threejs-scene-production` takes. Checked at an exact commit and listed in the tested-pins list (kind `git-commit`), as Plan 045 asks; added to the project only after the user picks C. |
| CloudAI-X/threejs-skills | 13 Three.js Skills (geometry, materials, loaders, gltf-transform, performance) | MIT, 4.5k stars, 2026-10-19 | Overlaps our own `threejs-scene-production`; a source of reference material more than an add-on |
| Community Blender MCP (`ahujasid/mcp-for-blender`, formerly `blender-mcp`) | Drives Blender: `execute_blender_code`; Poly Haven, Sketchfab and Poly Pizza import; Meshy, Tripo, Rodin, fal and World Labs generation | **Rechecked 2026-11-29 at v2.4.0 (`3b8cb5d`): GPL-3.0 from 2.4.0 in the repo (MIT up to 2.3.4; PyPI still says MIT).** Runs arbitrary Python. Content telemetry is now opt-in, but a minimal anonymous usage record is sent unless `DISABLE_TELEMETRY=true`. `curl \| sh` installer. | Strong but risky. Plan 045 requires real isolation first. **No `mcp-setup` card (your answer, 2026-11-29):** the official Blender Lab MCP is the only Blender card, and Poly Haven comes through our helper ([external-skill-catalog.md](external-skill-catalog.md) section 11.3). |
| **Poly Haven** (live API, CC0 assets) | About 2,400 HDRIs, textures and models | Assets CC0; API free for commercial use, no key; it asks for a named User-Agent and a light "from Poly Haven" label while browsing | **Route C and D now, without Blender or an MCP:** a small helper fetches HDRIs, texture maps and glTF models into the project for Three.js ([external-skill-catalog.md](external-skill-catalog.md) section 11.2). On the Blender route, the same helper hands `.blend` files to the official Blender Lab MCP. |
| Official Blender Lab MCP (`projects.blender.org/lab/blender_mcp`) | A Blender add-on plus an MCP server: the host model works on the open scene through Blender's Python API (explain, clean up, edit). Not a generator. Ships an `.mcpb` bundle; the Claude Desktop directory lists it as the "Blender" connector, built by the Blender developers. | GPL-3.0; add-on v1.0.3 (2026-09-11); Blender 5.1+ on Blender's page (Claude's tutorial says 4.2+). Blender warns that it "will execute LLM generated code in Blender without any guards" and recommends a VM. | **Opt-in card in `mcp-setup`** (your answer, 2026-11-29), kept separate from the 3D Designer: Desktop connector route plus the pinned `.mcpb` or source route for other hosts, Blender's warning quoted, never auto-approved, suggested only on a machine without sensitive data. Arda does not use it while Blender stays deferred. |
| Blender agent Skills (EL4CTEO/blender-skills, ozanzeng/blender-LPM-skill and others) | Low-poly assets through headless Blender, and similar | Claimed from search snippets only | Not evaluated |
| Other CC0 asset libraries | ambientCG, Kenney (CC0, claimed); Sketchfab licence per model | — | A sourcing route, not generation; fits `3d-asset-review` |

### D. Native coding

- **Today:** Three.js procedural scenes through `threejs-scene-production`, with Playwright/Chromium for stills. No download; uses the subscription quota. **The first recommendation for text-only briefs** (your rule, 2026-11-29).
- **Headless Blender** would widen D a lot: real modifiers, UVs, Cycles CPU renders, and GLB export.
  - Blender 5.3.0 (2026-11-10) downloads at 343 to 388 MB. It is GPL, and Blender states the user owns the output. `blender -b -P script.py` runs on CPU; EEVEE needs OpenGL (claimed), so use Cycles on GPU-less machines.
  - The `bpy` wheel (installed through uv, like every Python package) is 255 to 428 MB and is pinned to Python 3.13 exactly (verified).
  - Blender stays **deferred** for Arda (your answer, 2026-11-29).
- **Product and CAD shapes:** CadQuery or build123d (Apache-2.0, about 50 to 70 MB with OpenCASCADE). Mesh work: trimesh (MIT, under 1 MB) and manifold3d (Apache-2.0).
- **For every option's output:** glTF-Transform (MIT) to compress and fit budgets, and the Khronos glTF-Validator (Apache-2.0). These check the "under 5 MiB, 100k triangles, 2K textures" style budgets in Plan 045's proofs.

---

## 7. Candidates (3D slice of `creative-tech-triage`)

| # | Candidate | Purpose | Target Bundle(s), why | Overlap (named) | Licence and provenance | Effort | Priority |
|---|---|---|---|---|---|---|---|
| 1 | **`stacks/3d.json` plus `3d.md`** | The catalogue above, the coding-first recommendation rules (5.2), entries with pinned files, peak memory per resolution, backends, licence parts, smoke test | `agency-3d-production` (plus `full` if it carries the 3D role), because Arda is the only consumer; the Bundle also gains `system-specs` and `creative-tech-triage` | `threejs-scene-production` (GLB input), `3d-asset-review` (rights), `3d-design-direction` (route choice) | In-house facts; weights per model | **M** | **P1** |
| 2 | **`runtimes/trellis-cpp.md`** | Native runtime card: binaries, macOS build, `--require-gpu`, jobs API, model folder inside the project, SHA check, the maker-original download and the local f16 conversion step | Same | None in the repo | trellis.cpp MIT, used and not vendored | **S** | **P1** |
| 3 | **3D addendum to `fit-rules.md`** | The peak-per-stage rule (3.1), the 3D smoke test (3.2), sheet fields (3.3) | Same, plus `system-specs` growth (v2 candidate 2) | `system-specs`, the v2 fit rule | In-house | **S** | **P1** |
| 4 | **Python-tier runtime card** | First version: TripoSR and SF3D (CPU and MPS) with their uv environment steps and the SF3D sign-in step; TripoSG for NVIDIA 8 GB or more (added to the first slice, your decision 2026-11-29; section 4.6). Hunyuan3D-2GP later. | Same | `hf-model-evaluation` (loose) | Per repo | **M** | **P1** for TripoSR, SF3D and TripoSG; P3 for the rest |
| 5 | **img2threejs as Option C** | Card plus stack entry; the first recommendation when there is a reference image; checked at an exact SHA, as Plan 045 asks | `agency-3d-production` | `threejs-scene-production` | Apache-2.0, upstream-only | **S** | **P1, first** |
| 6 | **3D provider rows for the cost table** | Meshy (official MCP, verified), Tripo, 3D AI Studio, Rodin, with free-tier licence traps | `agency-3d-production` | `mcp-setup` (`media-providers.md`), `replicate-model-inference` | In-house facts | **S** | **P3**, when B is reopened (one service first) |
| 7a | **Blender Lab MCP card in `mcp-setup`** | Opt-in setup for the official Blender connector, separate from the 3D Designer: Desktop connector route, pinned `.mcpb` or source route for other hosts, Blender's security warning, never auto-approved | `mcp-setup`'s Bundles (not `agency-3d-production`) | `mcp-setup` `claude-code.md` | GPL-3.0, official Blender project | **S** | **P2** |
| 7b | **Blender route for Arda** (headless `bpy` for D; Blender MCP for C) | Wider native modelling | `agency-3d-production` | ADR 0062, Plan 045 | Blender GPL (output is the user's) | **M** | **Deferred** (your answer, 2026-11-29) |
| 8 | **UniRig auto-rig card** | Rig a generated mesh for the Motion handoff | Same | `threejs-scene-production` `shot-handoff.mjs` | MIT | **S** | **P3** |
| 10 | **Shared Hugging Face access guide** (`creative-tech-triage/references/hf-access.md`) | The `hf`-only route for every creative specialist: live ungated check, user-run sign-in, pinned download, checksum verify ([hf-sign-in-and-download.md](hf-sign-in-and-download.md)) | Every Bundle that carries `creative-tech-triage` | `mcp-setup` (no Hugging Face card, by your decision) | In-house; `huggingface_hub` Apache-2.0 | **S** | **P1** |
| 11 | **`external-skill-catalog`** ([external-skill-catalog.md](external-skill-catalog.md)) | Route C's single list of external 3D Skills: img2threejs, CloudAI-X threejs-skills, Meng's 3D, game-development, game-combat and Three.js web-design Skills, Blockout, and the Blender Skills (deferred) (194 entries, 95 shown: 4 credit-service Skills hidden under B, 94 Blender Skills deferred; Blockout added as a route C tool). Index with pinned links; one Skill fetched on demand into the project; scripts read first, Python through uv, Three.js from the project's pinned copy instead of a CDN | `agency-3d-production` | `threejs-scene-production` (local Three.js); candidate 5 becomes its first entry | MIT (Meng, CloudAI-X), Apache-2.0 (img2threejs); index only | **M** | **P1**, with candidate 5 |
| 12 | **Poly Haven helper** (`fetch-polyhaven.mjs` plus a catalog `asset-source` entry) | CC0 HDRIs, texture maps (the `arm` map drives AO, roughness and metalness in one file) and glTF models straight into Three.js on routes C and D; `.blend` files for the official Blender Lab MCP on the Blender route. No MCP and no key; a named User-Agent and a light "from Poly Haven" label while browsing ([external-skill-catalog.md](external-skill-catalog.md) section 11) | `agency-3d-production` (image Bundles may reuse the HDRIs and textures) | `threejs-scene-production`, `3d-asset-review` (rights: CC0) | Assets CC0; API terms free for commercial use | **S** | **P1** |
| 9 | **3D rows in the tested-pins list** | The section 2.3 entries plus the 3D checks for `follow-pins` (conversion compatibility, flags, sources) | Shared list (`registry/tested-pins.json`) and the `agent-factory` Bundle's `follow-pins` | [tested-pins-plan.md](tested-pins-plan.md) phase 5, `mcp-setup`'s "Why this version" pattern | In-house | **S** | **P1** with candidate 2 |

### Top five

1. img2threejs as Option C, the first recommendation when there is a reference image, as the first entry of the `external-skill-catalog` (route C's single list).
2. The 3D stack catalogue with the coding-first recommendation rules, and trellis.cpp as A's native default.
3. The trellis.cpp runtime card, with its tested-pins entries.
4. The shared Hugging Face access guide, plus the Python-tier card: TripoSR and SF3D for computers without a graphics card, TripoSG for sharp shapes on NVIDIA 8 GB or more.
5. The 3D fit-rule addendum (peak per stage, the 3D smoke test with its 2-minute notes and 10-minute cap, sheet fields).

---

## 8. Questions you settled (2026-11-28 and 2026-11-29)

All questions are settled. Nothing is open for 3D.

1. **The 3D deferral (ADR 0062):** reopened route by route. **A yes, C yes, B later, Blender stays deferred** for the 3D Designer. **Coding first:** C with a reference image, otherwise D; A only when the job needs more (section 5.2).
2. **Hunyuan3D's region lock:** the use question gains "Are you or your client in the EU, the UK or South Korea?". Region-locked models show only on a "no" (2026-11-28).
3. **Gated models:** SF3D stays, using the shared Hugging Face sign-in ([hf-sign-in-and-download.md](hf-sign-in-and-download.md)). SPAR3D is dropped.
4. **Smaller trellis.cpp files:** f16 only. Look again if trellis.cpp adds its own way to shrink files.
5. **Computers without a graphics card:** A only for photo-to-mesh jobs, otherwise C or D.
6. **The 3D smoke test:** runs without asking, sends a progress note every 2 minutes, and stops and reports at 10 minutes.
7. **Blender:** deferred for the 3D Designer. The official Blender Lab MCP becomes an opt-in card in `mcp-setup`, separate from the 3D Designer.
8. **Pickle checkpoints:** only safetensors or GGUF in A, so Hunyuan3D 2.1 is out for now. One exception: TripoSR's `model.ckpt`, allowed with PyTorch 2.6 or later and a pinned SHA-256.
9. **DINOv3 source:** `timm` joins the allowed owners, and uv manages all Python packages.
10. **Installing:** nothing is installed or downloaded until the user picks an option. Then only what that option needs is installed.
11. **TripoSG:** added to the first A slice as the NVIDIA (8 GB or more) option for sharp untextured shapes; trellis.cpp stays A's default. Company projects feed it a BiRefNet-cut transparent PNG, so the non-commercial RMBG-1.4 is never downloaded (section 4.6).
12. **The catalog Skill:** `external-skill-catalog` as an index with pinned links, one Skill fetched on demand; scope of Meng's 3D, game-development, game-combat and Three.js web-design Skills; one catalog for img2threejs, CloudAI-X and Meng; Tripo Skills under B, hidden; scripts read first, Python through uv, Three.js from the project's pinned copy ([external-skill-catalog.md](external-skill-catalog.md)).
13. **Poly Haven:** used directly from its free API on routes C and D (no MCP); on the Blender route only the official Blender Lab MCP, fed by the same helper. No card for the community `mcp-for-blender`.
14. **Round 1 on the catalog and 3D (19:04 CET):** TripoSG never installs the CUDA toolkit or a compiler (trellis.cpp is offered instead); the Poly Haven helper lives in `threejs-scene-production`; Blockout is offered when the brief has camera moves or a video handoff. Catalog layout, fetching and pin cadence: [external-skill-catalog.md](external-skill-catalog.md) section 14.

---

### Sources (read 2026-11-28; the download-source checks on 2026-11-29)

- trellis.cpp README: https://github.com/pwilkin/trellis.cpp ; conversion script: https://github.com/pwilkin/trellis.cpp/blob/main/tools/convert.py (read 2026-11-29)
- Allowed-route sources (2026-11-29): Hugging Face model APIs for `timm/vit_large_patch16_dinov3.lvd1689m` and `ZhengPeng7/BiRefNet`, `Comfy-Org/{TRELLIS.2,Idol}` file lists; the tested-pins plan: [tested-pins-plan.md](tested-pins-plan.md)
- Hugging Face file listings and model APIs, through Firecrawl: `ilintar/trellis2-gguf`, `LocalAI-io/TRELLIS.2-4B-GGUF`, `microsoft/TRELLIS.2-4B`, `microsoft/TRELLIS-image-large`, `microsoft/TRELLIS-text-*`, `stabilityai/{TripoSR,stable-fast-3d,stable-point-aware-3d}`, `tencent/Hunyuan3D-{2,2mini,2mv,2.1}`, `VAST-AI/{TripoSG,TripoSG-scribble,TripoSF,UniRig}`, `stepfun-ai/Step1X-3D`, `TencentARC/InstantMesh`, `wushuang98/Direct3D-S2`, `wgsxm/PartCrafter`, `openai/shap-e`, `briaai/RMBG-2.0`, `ZhengPeng7/BiRefNet`, `facebook/dinov3-vitl16-pretrain-lvd1689m`, `gguf-org/stable-fast-3d-gguf`, `Comfy-Org/{TRELLIS.2,Hunyuan-3D-2.0,Hunyuan-3D-2.1}`
- Licences: Tencent Hunyuan 3D 2.0 and 2.1 LICENSE files; https://stability.ai/community-license-agreement ; https://ai.meta.com/resources/models-and-libraries/dinov3-license/
- READMEs: microsoft/TRELLIS, microsoft/TRELLIS.2, Stability-AI/stable-fast-3d, Stability-AI/stable-point-aware-3d, VAST-AI-Research/TripoSR, VAST-AI-Research/TripoSG, Tencent-Hunyuan/Hunyuan3D-2 and -2.1, deepbeepmeep/Hunyuan3D-2GP, dgrauet/Hunyuan3D-2.1-mlx, ZimengXiong/Hunyuan3D-Swift, VladimirTalyzin/hunyuan3d-2.1-mac-rocm, shivampkumar/trellis-mac, kijai/ComfyUI-Hunyuan3DWrapper, stepfun-ai/Step1X-3D, DreamTechAI/Direct3D-S2, TencentARC/InstantMesh
- Claimed timings: https://alegauss.com/modelado/ ; Hunyuan3D-2 issue #151 ; Stable Fast 3D issue #89 ; LocalAI docs (vision capabilities page)
- Options B to D: meshy.ai pricing and MCP docs, github.com/meshy-dev/meshy-mcp-server, tripo3d.ai pricing and Studio MCP, hyper3d.ai, 3daistudio.com, tencentcloud.com billing page, fal.ai/hunyuan-3d, replicate.com/tencent/hunyuan-3d-3.1, blender.org/download, blender.org/about/license, pypi.org/project/bpy, blender.org/lab/mcp-server, github.com/ahujasid/mcp-for-blender, github.com/img2threejs/img2threejs, github.com/CloudAI-X/threejs-skills, polyhaven.com/license, PyPI pages for CadQuery, build123d, trimesh and manifold3d, KhronosGroup/glTF-Validator, donmccurdy/glTF-Transform
- Repo: `NeoAnthropocene/agents-united` dev @ `55bbb70`: `registry/bundles.json`, `registry/agents/subagent-3d-designer.md`, `registry/skills/{threejs-scene-production,3d-design-direction,system-specs}`, `docs/adr/0062-agency-3d-designer.md`, `plans/045-agency-3d-designer.md`, `docs/research/2026-11-03-3d-designer-source-audit.md`
- Detailed notes with revision shas and byte sizes: [3d-notes/team-models.md](3d-notes/team-models.md), [3d-notes/team-runtimes.md](3d-notes/team-runtimes.md), [3d-notes/team-bcd.md](3d-notes/team-bcd.md).
