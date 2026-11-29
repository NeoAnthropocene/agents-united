# Local image-to-3D / text-to-3D: what actually runs where

Research date: 2026-11-28. Reading only; nothing installed or run.
Tags: VERIFIED = read in the official README or repo page. CLAIMED = third party, issue comment, blog, or a page-extraction summary I could not read in full.
Caveat: several "VERIFIED" repo facts below came from Firecrawl's query-extraction of a page (marked [ext]); treat numbers there as near-verified but re-check before quoting.

## Summary matrix

Legend: works = documented and plausible; slow = works but minutes; fork = only via a community port; no = nothing found.
VRAM columns are for the official PyTorch/CUDA route unless noted. "shape" = untextured mesh, "tex" = shape + texture.

| Model | NVIDIA 6 GB | 8 GB | 12 GB | 16 GB | 24 GB | Apple silicon | CPU only |
|---|---|---|---|---|---|---|---|
| TripoSR | works (README "~6 GB") | works | works | works | works | unofficial (no official MPS in README); ONNX app exists for Windows | works slowly; ONNX CPU ~20 s CLAIMED |
| SF3D | works ("~6 GB") | works | works | works | works | works, "experimental", official; CLAIMED 7-9 min on M1 Pro | works (official, auto-fallback) |
| SPAR3D | marginal (low-VRAM mode ~7 GB) | works with `SPAR3D_LOW_VRAM=1` | works (default 10.5 GB) | works | works | works, "experimental", macOS 15.2+, wants 32 GB | works, "really slow" (official) |
| TRELLIS (v1) | no (16 GB stated) | fork only (TRELLIS-BOX claims 8 GB) | fork only | works | works | fork only (trellis-mac-mps; not read) | no |
| TRELLIS.2 | no | fork only (ComfyUI nodes, 512 low-VRAM, CLAIMED) | fork only (trellis.cpp / LocalAI ~10 GB for 1024 cascade, CLAIMED) | fork only | works (24 GB stated) | fork only (trellis-mac, trellis.cpp Metal) ~5-9 min | no (trellis.cpp CPU mode "debugging" only) |
| Hunyuan3D 2.0 / 2mini | shape works (6 GB); tex via 2GP | works (2GP profile 4/5 or `--low_vram_mode`) | works | works (16 GB shape+tex stated) | works | shape works via ports (~10-60 s CLAIMED); tex via ports | shape: very slow; tex: no |
| Hunyuan3D 2.1 | no (10 GB shape) | no | shape works; tex tight | tex needs offload | works (29 GB shape+tex stated) | fork only: MLX and MPS ports, shape ~21-344 s, tex 4-9 min | very slow (mac-rocm fork) |
| TripoSG | no/marginal | works (8 GB stated) | works | works | works | no port found | no (CUDA GPU required per README) |
| Step1X-3D | no | no | no | no | marginal (27-29 GB tex stated; shape-only figure not stated) | no port found | no |
| InstantMesh | unknown (no figure in README) | unknown | unknown | works (typical, CLAIMED by community, unverified here) | works | no official; not researched deeper | no (CUDA/xformers pinned) |
| Direct3D-S2 | no | no | 512 res (10 GB) | 512 res | 1024 res (~24 GB) | no | no |
| Shap-E | README silent on hardware; code is old (last commit 2023-11-08) | - | - | - | - | not verified | not verified |

Short reading: for an ordinary machine the dependable choices are SF3D (any NVIDIA 6 GB+, Apple silicon, CPU) and TripoSR (anything, including CPU via ONNX). Best quality that still fits a gaming GPU: Hunyuan3D 2.0/2mini shape on 6-8 GB, textured via the 2GP fork. Best Apple-silicon quality: Hunyuan3D 2.1 MLX/Swift ports or trellis.cpp / trellis-mac, with 24 GB+ unified memory.

## Three most useful findings

1. **There is a ggml model-gallery runtime for 3D, but only for TRELLIS.2 family.** `pwilkin/trellis.cpp` (MIT, v0.8.1, last commit 2026-11-24, 417 stars [ext]) runs TRELLIS.2 (and Pixal3D) in C++/GGML on CUDA, Vulkan, Metal and CPU, no Python. LocalAI ships it as the `trellis2cpp` backend with gallery entries `trellis2-4b` (~18 GB download) and `trellis2-4b-geometry` (~7 GB). Nothing equivalent covers TripoSR/SF3D/Hunyuan3D natively in C++.
2. **Apple silicon is now realistic for Hunyuan3D 2.1 and TRELLIS.2, but with 24 GB+ and minutes per model.** Measured: TRELLIS.2 5m13s on M4 Pro 24 GB (trellis-mac), 9:21 on M5 24 GB (trellis.cpp Metal); Hunyuan3D 2.1 shape 344 s + PBR texture 512 s on M4 Pro 24 GB (mac-rocm fork), MLX/Swift shape ~21 s but texture peaks ~38 GB.
3. **TripoSR runs on a plain CPU in ~20 s via ONNX (Windows app "Modelado"), no CUDA at all, and the official SF3D/SPAR3D have supported CPU and MPS paths in their own READMEs.** The "CUDA required" assumption only holds for TRELLIS, TRELLIS.2, Hunyuan3D texturing, Step1X-3D, Direct3D-S2 and InstantMesh.

---

## TripoSR (VAST-AI-Research/TripoSR, MIT)
- VRAM: "default options takes about 6GB VRAM for a single image input". VERIFIED https://raw.githubusercontent.com/VAST-AI-Research/TripoSR/main/README.md
- Deps: Python >= 3.8, PyTorch, `torchmcubes` (built from source; CUDA build needs matching CUDA toolkit, else "torchmcubes was not compiled with CUDA support, use CPU version instead"). No nvdiffrast/spconv. VERIFIED (same README).
- CPU: possible in principle (torchmcubes has a CPU path per the troubleshooting text). README says "Install CUDA if available", i.e. optional. VERIFIED.
- Apple MPS: not mentioned in README. Pinokio wiki lists TripoSR as MPS-supported but marks its table "not verified". CLAIMED https://github.com/6Morpheus6/pinokio-wiki
- Timings: A100 <0.5 s (README, VERIFIED). CPU ~20 s for 512 px photo, grid 256, on Intel i7-14700 8 cores (ONNX Runtime, app "Modelado"); RTX 4060 via DirectML ~4 s; Intel UHD 770 iGPU ~65 s; INT8 "Light" CPU 12-16 s. CLAIMED, vendor page: https://alegauss.com/modelado/ (repo https://github.com/alegauss/modelado, licence not read).
- ONNX also: an Arm developer blog describes splitting TripoSR into ONNX graphs for mobile/Unity. CLAIMED https://developer.arm.com/community/arm-community-blogs/b/mobile-graphics-and-gaming-blog/posts/can-mobile-phones-generate-a-3d-object-at-game-runtime-in-unity-here-is-what-actually-happens (not read beyond the search excerpt).
- Install: easy; setup minutes; Windows works with a compiler for torchmcubes (no explicit statement; not verified).
- Output is vertex colours by default; `--bake-texture` for texture map. VERIFIED.

## Stable Fast 3D, SF3D (Stability-AI/stable-fast-3d, Stability AI Community Licence per issue #89)
- VRAM: "default options takes about 6GB VRAM". No separate low-VRAM flag. VERIFIED https://raw.githubusercontent.com/Stability-AI/stable-fast-3d/main/README.md
- Backends: "Optional: CUDA or MPS has to be available". CPU used automatically if no GPU; force with `SF3D_USE_CPU=1`. VERIFIED.
- MPS: official but "experimental", texture baker uses custom Metal kernels; needs OpenMP for clang `-fopenmp`; run with `PYTORCH_ENABLE_MPS_FALLBACK=1`; tested on M1 Max 64 GB; "MPS currently consumes more memory ... We recommend running the CPU version if your system has less than 32GB of unified memory." VERIFIED.
- Windows: "experimental", needs Visual Studio 2022. VERIFIED.
- Setup pins: `setuptools==69.5.1`, wheel. Model is gated on Hugging Face (login + token). VERIFIED.
- Timing: CLAIMED "~7-9 min per generation on M1 Pro (MPS), mostly model reload and finishing" with a community native-MLX port (bahaehmimdi/stable-fast-3d-mlx, Stability Community Licence). https://github.com/Stability-AI/stable-fast-3d/issues/89
- ComfyUI nodes are bundled in the repo itself (clone into `custom_nodes`). VERIFIED.

## SPAR3D (Stability-AI/stable-point-aware-3d)
- VRAM: "By default, SPAR3D consumes 10.5GB of VRAM. This mode [`SPAR3D_LOW_VRAM=1` or `--low-vram-mode`] will reduce the VRAM consumption to roughly 7GB but ... slower." The same README later says "The default options takes about 6GB VRAM" (copy-paste from SF3D; contradictory, trust 10.5 GB). VERIFIED https://raw.githubusercontent.com/Stability-AI/stable-point-aware-3d/main/README.md
- CPU: automatic if no GPU, "this will be really slow"; `SPAR3D_USE_CPU=1` or `--device=cpu`. VERIFIED.
- MPS: experimental, OSX 15.2+ only, tested on M4 Max 36 GB, `PYTORCH_ENABLE_MPS_FALLBACK=1`, "recommend running the CPU version if ... less than 32GB". VERIFIED.
- Windows experimental (VS 2022). Optional `requirements-remesh.txt`. Gated on HF. VERIFIED.

## Microsoft TRELLIS (v1) (microsoft/TRELLIS, MIT; some submodules differ)
- Need: "NVIDIA GPU with at least 16GB of memory"; tested A100/A6000. VERIFIED https://raw.githubusercontent.com/microsoft/TRELLIS/main/README.md
- Hard CUDA deps: flash-attn (or xformers), spconv, kaolin, nvdiffrast, diffoctreerast, mip-splatting; `setup.sh` flags `--xformers --flash-attn --diffoctreerast --spconv --mipgaussian --kaolin --nvdiffrast`. Default env PyTorch 2.4.0 + CUDA 11.8 (also tested 12.2). CUDA Toolkit needed to compile submodules. Python >= 3.8, conda recommended. VERIFIED.
- OS: "tested only on Linux"; Windows "not fully tested" (issue #3). VERIFIED.
- CPU: no path. Mac: not official. Ports: `vinayapathak/trellis-mac-mps` (v1 on MPS; found via search, not read) https://github.com/vinayapathak/trellis-mac-mps ; `off-by-some/TRELLIS-BOX` (Docker, FP16, "Half the VRAM", NVIDIA >= 8 GB, "Experimental macOS CPU mode ... dramatically slower and more memory hungry", MIT, last commit 2026-07-19) https://github.com/off-by-some/TRELLIS-BOX [ext].
- Other: Windows one-click installers from Furkan Gozukara (paid/Patreon-style; CLAIMED) https://github.com/FurkanGozukara/Stable-Diffusion/discussions/107.
- Setup time: "may take a while"; realistic 30-90 min with compile (CLAIMED/experience, not sourced).

## Microsoft TRELLIS.2 (microsoft/TRELLIS.2, 4B, MIT)
- Need: "NVIDIA GPU with at least 24GB of memory"; verified A100/H100. Timings on H100: 512^3 ~3 s, 1024^3 ~17 s, 1536^3 ~60 s. VERIFIED https://raw.githubusercontent.com/microsoft/TRELLIS.2/main/README.md
- Hard deps: flash-attn, nvdiffrast, nvdiffrec, CuMesh (CUDA), o-voxel, FlexGEMM (Triton). CUDA Toolkit 12.4 recommended, PyTorch 2.6.0 + cu124 by default, Linux only tested. Low-memory hint in code: `PYTORCH_CUDA_ALLOC_CONF=expandable_segments:True`. No official low-VRAM mode. VERIFIED.
- CPU: no. MPS official: no. PR #175 "[Apple Silicon] Add MPS and Metal inference support" is open/unmerged (as quoted in a third-party repo) https://github.com/microsoft/TRELLIS.2/pull/175 (CLAIMED status).
- **Mac ports**
  - `shivampkumar/trellis-mac` (MIT; 515 stars, last commit 2026-04-28): PyTorch MPS; replaces flash_attn with SDPA, flex_gemm with Metal `mtlgemm` or pure-PyTorch fallback, nvdiffrast with `mtldiffrast`. Needs macOS Apple silicon, Python 3.11+, "24GB+ unified memory recommended", ~15 GB weights, peak ~18 GB. Measured M4 Pro 24 GB, 512 pipeline: 5m13s cold (103 s load + ~3m20 generate+bake). Limitations: hole filling disabled, sparse attention not fused. Third-party report: MBP M5 32 GB 524.9 s (with a 2.8M-vertex mesh). Needs gated DINOv3 and RMBG-2.0 (CC BY-NC, non-commercial). VERIFIED (README) https://github.com/shivampkumar/trellis-mac ; timing report https://github.com/shivampkumar/trellis-mac/discussions/10 (CLAIMED).
  - `sanchez-kim/trellis-silicon`, `dmvvilela/ComfyUI-TrellisMac` (ComfyUI wrapper over trellis-mac) found via search, not read. https://github.com/sanchez-kim/trellis-silicon https://github.com/dmvvilela/ComfyUI-TrellisMac
- **trellis.cpp** (`pwilkin/trellis.cpp`, MIT, v0.8.1, last commit 2026-11-24): standalone C++/GGML, "CUDA + Vulkan" in title, README also states Metal and CPU [ext]. "Runs 512 and the 1024 cascade on a 16 GB card"; ~16.5 GB weights download; prebuilt Windows and Linux binaries; macOS verified on Apple M5 24 GB (res-512 -> textured GLB in 9:21, peak RSS 5.6 GB). Timings: RTX 5060 Ti CUDA light 3:16 / heavy 7:23 (reference Python same GPU 3:37 / 5:20); Strix Halo iGPU Vulkan 6:09 / 12:39. Resident HTTP server; `--model trellis|pixal3d`. VERIFIED/[ext] https://github.com/pwilkin/trellis.cpp
- **LocalAI** wraps it as backend `trellis2cpp`: gallery `trellis2-4b` (full, 1024^3 cascade + PBR, ~18 GB) and `trellis2-4b-geometry` (512^3 geometry only, ~7 GB); "512^3 pipeline takes roughly two minutes on a modern GPU; 1024^3 cascade ~five minutes and needs about 10 GB VRAM plus a temporary host-RAM spike"; `TRELLIS2_DEVICE=cpu` "slow; mainly for debugging". [ext] https://localai.io/docs/models/capabilities/vision/index.print.html
- **ComfyUI-TRELLIS2** (`PozzettiAndrea/ComfyUI-TRELLIS2`, MIT, 580 stars, last commit 2026-07-31; install via Manager/pip/`install.py`) [ext]. A user reports running it on an 8 GB card https://github.com/microsoft/TRELLIS.2/issues/125 (CLAIMED). `starsFriday/ComfyUI-SimpleTrellis2` has a `low_vram` default True. A blog claims RTX 3060 8 GB: 512^3 low-VRAM ~6.5 GB / ~60 s, 1024^3 ~7.8 GB / ~180 s (CLAIMED, SEO site, treat sceptically) https://trellis2.app/blog/trellis-2-comfyui . ComfyUI itself now has native TRELLIS.2 nodes per a Reddit post (CLAIMED).
- AMD: no official ROCm path; Strix Halo iGPU works via trellis.cpp Vulkan (above).

## Tencent Hunyuan3D 2.0 / 2mini / 2mv (Tencent-Hunyuan/Hunyuan3D-2)
- Need: "6 GB VRAM for shape generation and 16 GB for shape and texture generation in total". VERIFIED https://raw.githubusercontent.com/Tencent-Hunyuan/Hunyuan3D-2/main/README.md
- Lower-VRAM modes: gradio flags `--low_vram_mode`, `--enable_flashvdm`; Turbo/Fast distilled shape models (`hunyuan3d-dit-v2-0-turbo`, `-fast`, mini 0.6B) and Paint-v2-0-Turbo. VERIFIED.
- README claims "supports Macos, Windows, Linux". But texture install requires compiling `custom_rasterizer` and `differentiable_renderer` (CUDA/C++), so CUDA is needed for the stock texturing path. Shape-only is plain PyTorch. VERIFIED (README install block). Also needs setup: `pip install -r requirements.txt; pip install -e .` plus the two `setup.py install` builds. Python version not pinned in the README.
- Community runtimes:
  - **Hunyuan3D-2GP** (deepbeepmeep, mmgp offloading): "can now run smoothly with less than 6 GB of VRAM"; default profile 3 assumes 9 GB, `--profile 4` for >= 6 GB; 5 profiles (RAM/VRAM combos); supports turbo, 2mv, 2mini, text-to-3D (`--enable_t23d`); Windows with VS 2022; Python 3.10.9, torch 2.5.1 cu124; its own README still lists "24.5 GB for shape and texture" unoffloaded. VERIFIED https://github.com/deepbeepmeep/Hunyuan3D-2GP (licence not read; inherits Tencent licence).
  - **ComfyUI native**: "natively supports Hunyuan3D-2mv, but does not yet support texture and material generation"; page quotes mini 5 GB, standard 6 GB shape, 12 GB full process. [ext] https://docs.comfy.org/tutorials/3d/hunyuan3D-2
  - **kijai/ComfyUI-Hunyuan3DWrapper** (1.1k stars, last commit 2026-03-16): prebuilt `custom_rasterizer` wheels for Windows 11 Python 3.12 cu126 / torch 2.6.0, and torch 2.10+cu130; otherwise compile; mesh_processor falls back to slow CPU if not compiled. Also adds a "simple basic 2.1 meshgen". VERIFIED https://github.com/kijai/ComfyUI-Hunyuan3DWrapper
  - **ComfyUI-3D-Pack** (MrForExample, MIT, 3.9k stars, last commit 2025-11-17): wraps Hunyuan3D 2/2.1/V1, TRELLIS, TripoSG, TripoSR, SF3D, InstantMesh, Unique3D and more; Windows 10/11 and Linux, CUDA 12.4. No Mac/AMD notes found. [ext] https://github.com/MrForExample/ComfyUI-3D-Pack
  - **Windows bundles**: YanWenKun/Hunyuan3D-2-WinPortable, sdbds/Hunyuan3D-2-for-windows (listed in the official README community section). VERIFIED (list).
  - **Pinokio** has a Hunyuan3D-2 mini-turbo launcher on Mac (mentioned in issue #151) CLAIMED. I could not read a Pinokio script page.
- Mac: shape runs on MPS; issue #151 reports "Mac M2 24G: shape generation 60 s", "mini-turbo ~30 s on M1 Max 64G", one run "226.7 s, 50 steps at 3.83 s/it", turbo at 256 octree ~10 s and 512 octree ~27 s with torch 2.8, "H3d 2.1 ~170 s at 5.5 cfg / 512 octree". CLAIMED (forum comments) https://github.com/Tencent-Hunyuan/Hunyuan3D-2/issues/151

## Tencent Hunyuan3D 2.1 (Tencent-Hunyuan/Hunyuan3D-2.1)
- Need: "10 GB VRAM for shape generation, 21GB for texture generation and 29GB for shape and texture". Shape 3.3B, paint 2B. VERIFIED https://raw.githubusercontent.com/Tencent-Hunyuan/Hunyuan3D-2.1/main/README.md
- Install: Python 3.10, `torch==2.5.1+cu124`, compile `custom_rasterizer` (`pip install -e .`) and `DifferentiableRenderer/compile_mesh_painter.sh`, download RealESRGAN weights. `--low_vram_mode` flag in gradio command. README says "supports Macos, Windows, Linux" but the build steps are CUDA-oriented. VERIFIED.
- Newer open versions: Hunyuan3D 2.5 only a tech report (arXiv 2506.16504) in the 2.0 README news; I found no open 2.5 weights in the README. VERIFIED (absence in README).
- Ports:
  - **dgrauet/Hunyuan3D-2.1-mlx**: full shape + PBR texture in MLX; weights `dgrauet/hunyuan3d-2.1-mlx`; peak memory FP16 ~10 GB (rec. 32 GB Mac), INT8 ~6 GB (16 GB+), INT4 ~4 GB; texture 4096 px "~9 min for 6 views at 512px on an M2 Pro"; 29 stars, last commit 2026-07-18. VERIFIED (README) https://github.com/dgrauet/Hunyuan3D-2.1-mlx
  - **ZimengXiong/Hunyuan3D-Swift** (MIT, 93 stars, last commit 2026-07-12): Swift + Python MLX; supports shape small = 2mini, shape large = 2.0-turbo, paint small = Paint-v2-0, paint large = 2.1 PBR. Table (M4 Max per issue #151 summary): shape small 20.9 s / ~5.6 GB, shape large turbo 22.3 s / ~7.3 GB, paint RGB 231 s / ~38 GB, paint PBR 344 s / ~39 GB, chained small+RGB 240 s / ~25 GB, large+PBR 360 s / ~33 GB. VERIFIED (README) https://github.com/ZimengXiong/Hunyuan3D-Swift . Texturing is the memory hog.
  - **VladimirTalyzin/hunyuan3d-2.1-mac-rocm** (13 stars, wrappers MIT, last commit 2026-08-09): runs 2.1 on Apple MPS and AMD ROCm (Linux and Windows, incl. Strix Halo iGPU) with a pure-PyTorch rasterizer replacing `custom_rasterizer`. Verified end-to-end on M4 Pro 24 GB: mesh 344 s (30 steps, octree 192) then PBR texture 512 s ("Safe" preset: 6 views at 256 px; no flash attention means a resolution ceiling). CPU-only: shape "very slow", texture "very slow" (marked warning). ~30 GB downloads. AMD Windows needs raised TDR timeout; do not use pytorch.org ROCm wheels with ROCm 7.x. VERIFIED https://github.com/VladimirTalyzin/hunyuan3d-2.1-mac-rocm
  - ComfyUI: `visualbruno/ComfyUI-Hunyuan3d-2-1` ("on 12GB/16GB VRAM" per repo description; issues list) CLAIMED https://github.com/visualbruno/ComfyUI-Hunyuan3d-2-1 ; `niknah/ComfyUI-Hunyuan-3D-2` says "Don't use this one any more. Hunyuan-3D v2 is built into ComfyUI".
- Licence note (from the mac-rocm README, sibling worker owns licences): Tencent Hunyuan 3D 2.1 Community Licence does not apply in EU, UK and South Korea; 100M MAU threshold. CLAIMED/quoted.

## VAST TripoSG (VAST-AI-Research/TripoSG)
- Need: "CUDA-enabled GPU with at least 8GB VRAM". Shape only (no texture). VERIFIED https://raw.githubusercontent.com/VAST-AI-Research/TripoSG/main/README.md
- Install: Python 3.10, torch (pick CUDA index), `pip install -r requirements.txt`; no custom CUDA compile for inference; `torch-cluster` only if using the VAE encoder. Auto-downloads TripoSG, RMBG-1.4 weights. VERIFIED.
- CPU/MPS: README says CUDA GPU; no CPU/MPS statement; I found no Mac port (two searches returned nothing). Included in ComfyUI-3D-Pack [ext].
- Scribble variant `TripoSG-scribble` is CFG-distilled, 512 token. VERIFIED.

## StepFun Step1X-3D (stepfun-ai/Step1X-3D, Apache-2.0)
- Need: GPU memory "27G" (Geometry-1300m + Texture) and "29G" (Geometry-Label + Texture), 152 s for 50 steps. Geometry-only memory not stated. VERIFIED https://raw.githubusercontent.com/stepfun-ai/Step1X-3D/main/README.md
- Hard deps: Python 3.10, torch 2.5.1+cu124, torch-cluster, pytorch3d (built from git), kaolin 0.17.0 (NVIDIA wheel), plus `custom_rasterizer` and `differentiable_renderer` copied from Hunyuan3D 2.0 and compiled (`python setup.py install`). CUDA 12.4 toolkit. VERIFIED.
- CPU/MPS/low-VRAM: none in README; "ComfyUI" is an unchecked roadmap item. Included in ComfyUI-3D-Pack? Not listed in the extract. No port found in my searches.

## InstantMesh (TencentARC/InstantMesh)
- README gives no VRAM figure. It says the gradio demo auto-splits across two GPUs "to save memory" (`CUDA_VISIBLE_DEVICES=0` to force one). VERIFIED https://raw.githubusercontent.com/TencentARC/InstantMesh/main/README.md
- Deps: Python >= 3.10, PyTorch >= 2.1.0, CUDA >= 12.1, Ninja, `xformers==0.0.22.post7`, torch 2.1.0 cu121 pinned in the README example; uses FlexiCubes and Zero123++. Docker folder provided. VERIFIED.
- CPU/MPS: not supported in README. ComfyUI: `jtydhr88/ComfyUI-InstantMesh`; also in ComfyUI-3D-Pack. VERIFIED (links in README).
- Texture export "will cost longer time" (`--export_texmap`).

## Direct3D-S2 (DreamTechAI/Direct3D-S2, MIT)
- Need: "512 resolution requires at least 10GB of VRAM, and 1024 resolution needs around 24GB". VERIFIED https://raw.githubusercontent.com/DreamTechAI/Direct3D-S2/main/README.md
- Deps: Ubuntu 22.04, CUDA 12.1, torch 2.5.1+cu121, `torchsparse` built from source (CUDA-only), Triton-based sparse attention. Windows: community notes in issues #11 and #12. VERIFIED.
- CPU/MPS/low-VRAM: none. Shape only (mesh export), no texture.

## OpenAI Shap-E (openai/shap-e, MIT)
- Install `pip install -e .`; README (as extracted) states no hardware requirements. Last commit 2023-11-08, i.e. unmaintained. VERIFIED [ext] https://github.com/openai/shap-e
- CPU/MPS: I did not find a source. Working knowledge (unverified here): runs on CPU in minutes and small NeRF/STF outputs, low quality compared with 2025 models. Do not quote numbers.

---

## Audio.cpp-style single native runtime for 3D?

**No.** There is no single C++/ggml, Python-free runtime with one model manager that covers several 3D models (TripoSR + SF3D + Hunyuan3D + TRELLIS). Closest equivalents, in order of closeness:

1. **trellis.cpp** (https://github.com/pwilkin/trellis.cpp): native C++/GGML, GGUF weights, CUDA/Vulkan/Metal/CPU, Windows/Linux prebuilt binaries, HTTP server, supports TRELLIS.2 and its fine-tune Pixal3D (`--model trellis|pixal3d`). One model family only.
2. **LocalAI model gallery** (https://localai.io/docs/models/capabilities/vision/index.print.html): a general local-AI server with a gallery/manager; its 3D backend `trellis2cpp` has two entries (`trellis2-4b`, `trellis2-4b-geometry`). It is multi-modal but only one 3D model family. Licence not read.
3. **Hunyuan3D-Swift** (MLX-Swift, MIT): native Apple, no PyTorch, covers Hunyuan3D 2mini / 2.0-turbo / Paint 2.0 / Paint 2.1 PBR with a `hy3d` CLI; Mac/iOS only.
4. **Modelado** (Windows app, ONNX Runtime + DirectML): TripoSR plus Depth Anything V2 relief; model downloader with SHA-256 checks; CPU/AMD/Intel/NVIDIA. TripoSR only.
5. **ComfyUI** (GPL-3.0 per the brief; Python): the nearest multi-model "manager" (ComfyUI-3D-Pack wraps ~20 3D models, MIT, CUDA-centric), but Python/PyTorch, and Mac/AMD notes absent.
6. **Pinokio** launchers: scripted installers for TripoSR, Hunyuan3D-2 mini etc.; still Python underneath. Not verified.

## Cross-cutting facts for the Skill

- Texture generation is the hard part. Hunyuan3D 2.x/2.1 and Step1X-3D need compiled `custom_rasterizer` + differentiable renderer (CUDA). On Mac/AMD the ports replace them with a pure-PyTorch or Metal rasterizer. Shape-only works almost anywhere.
- flash-attn absent (Mac, AMD, older NVIDIA) forces SDPA; texturing then hits attention-memory ceilings (mac-rocm README: measured, driver-reset risk on ROCm).
- Gated weights: SF3D, SPAR3D (HF login), TRELLIS.2 on Mac needs DINOv3 and RMBG-2.0 (RMBG-2.0 is CC BY-NC).
- Thermal throttling on laptops can multiply times 6-10x (trellis-mac README).
- Disk: Hunyuan3D 2.1 ~30 GB download; TRELLIS.2 ~15-18 GB.
- Setup time estimates are mostly my own judgement; only measured install figures: none found in sources.

## Not found / unverified
- No official AMD/ROCm path for any model except the mac-rocm fork for Hunyuan3D 2.1 and Vulkan in trellis.cpp.
- TripoSR on MPS timings, InstantMesh VRAM, Step1X-3D geometry-only VRAM, Shap-E hardware: not found.
- TripoSG, Step1X-3D, Direct3D-S2: no Mac/CPU port found.
- Did not read: vinayapathak/trellis-mac-mps, sanchez-kim/trellis-silicon, ComfyUI-TrellisMac, bahaehmimdi/stable-fast-3d-mlx, TRELLIS.2 PR #175 body, Pinokio scripts, Arm ONNX blog.
