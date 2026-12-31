# Runtime card: trellis.cpp

The runtime behind option A for 3D: a textured mesh made from one photo with Microsoft's TRELLIS.2. Its pinned build list is in the `runtimes` block of `references/stacks/3d.json` (id `trellis-cpp`). Option A covers only what the 3D designer's route A covers: realistic or organic shapes from a photo, photo-matched textures, batches, or a model after a coded draft was rejected. A written brief stays with Three.js (option D), and a reference image goes first to `img2threejs` (option C).

| Field | Value |
|---|---|
| Repository | `pwilkin/trellis.cpp` |
| Pinned tag | `v0.8.1`, published 2026-09-25 (an annotated tag) |
| Commit | `c0bed38c1578f7e36e3e50c8ff1e38fa0d47583f` |
| Licence | MIT, read from `LICENSE` at the pinned commit. The model files keep their own licences (see below). |
| Tested-pins row | `trellis-cpp-v0-8-1` (`candidate`) |
| Setup | about 2 minutes to unpack and check, plus the download and the conversion |

## Builds of the pinned tag

| OS | Arch | Backend | Asset | Notes |
|---|---|---|---|---|
| Windows | x64 | CUDA 13.1 | `trellis-cuda-windows-x64.zip` | Turing (RTX 20) and newer. Bundles the CUDA runtime DLLs. The release workflow marks the Windows CUDA build experimental. |
| Windows | x64 | Vulkan | `trellis-vulkan-windows-x64.zip` | |
| Windows | x64 | ROCm | `trellis-rocm-windows-x64.zip` | |
| Linux | x64 | CUDA 13.1 | `trellis-cuda-linux-x64.tar.gz` | Turing and newer. |
| Linux | x64 | Vulkan | `trellis-vulkan-linux-x64.tar.gz` | |
| Linux | x64 | ROCm | `trellis-rocm-linux-x64.tar.gz` | |

Sizes and SHA-256 values are in the stack and in `registry/tested-pins.json`. They come from the GitHub releases API digest fields. Nothing was downloaded.

Not pinned:
- the `cuda12` builds, for Pascal and Volta cards. The CUDA build is compiled for compute 7.5 and newer (`CMAKE_CUDA_ARCHITECTURES` "75;80;86;89;90;120" in `.github/workflows/release.yml` at the pinned commit, read first-hand). The System Specs sheet has no compute-capability field, only `gpus[].name`, so the fit rule sends a card to CUDA only when its name shows a covered generation (RTX, GTX 16, T4, A100 class, H100 class, L4 class). Any other card, older or unknown, goes to the Vulkan build with a note, and gets no option A when Vulkan is absent. The rule never guesses;
- the Trellis Studio app packages.

The release has no processor-only build and no macOS build. The README's Apple M5 run was built from source, and building needs a compiler, which is a machine-wide install. So a computer without a supported graphics card, and every Mac, gets no option A.

## The model files, and the conversion

The runtime loads GGUF files only. The stack pins the maker's original files: safetensors weights with their `.json` configs, at a 40-character revision, with size and SHA-256 each.

| Files | Repository | Why this repository (D23) | Licence |
|---|---|---|---|
| Sparse-structure flow, shape and texture flows (512), shape and texture decoders | `microsoft/TRELLIS.2-4B` | The maker's own | MIT |
| Sparse-structure decoder (`ss_dec_conv3d_16l8_fp16`) | `microsoft/TRELLIS-image-large` | The maker's own; TRELLIS.2 reuses this decoder | MIT |
| DINOv3 image encoder (`model.safetensors`) | `timm/vit_large_patch16_dinov3.lvd1689m` | An allowed owner (`timm`); Meta's own repository is gated | DINOv3 License (Meta) |
| BiRefNet cut-out (`model.safetensors`) | `ZhengPeng7/BiRefNet` | The component maker's own (see below) | MIT |

The entry lists all four in `makers`, each with its own licence in `licences`. The card shows one licence line per repository, the user accepts each licence name, and company use follows the strictest (all four allow it).

How BiRefNet's maker was established: its README at the pinned revision names Peng Zheng as first author of the paper (arXiv 2401.03407, "Bilateral Reference for High-Resolution Dichotomous Image Segmentation", CAAI AIR 2024) and links the code at `github.com/ZhengPeng7/BiRefNet`. The Hugging Face account and the GitHub owner are the same handle, `ZhengPeng7`. That is a handle match, not a verified legal name.

No pickle file is pinned. The timm repository also holds a `pytorch_model.bin`, which is a pickle; it is never fetched. The upstream Meta DINOv3 repository is gated, and the timm copy is not. Microsoft's own pipeline uses RMBG-2.0 for the cut-out. Its repository is gated, its licence is non-commercial (CC BY-NC 4.0), and it ships a pickle file, so the runtime uses BiRefNet instead.

The DINOv3 License was read at the pinned revision (`LICENSE.md`, 7503 bytes, last updated August 19, 2025).
- Section 1a grants a "non-exclusive, worldwide, non-transferable and royalty-free limited license" to use the materials.
- The text has no commercial-use clause, no revenue limit and no excluded region, so company use is allowed.
- It asks for a copy of the licence with any weights passed on (1b i) and an acknowledgement in research publications (1b ii).
- Trade controls apply, and ITAR and prohibited end uses are excluded (1b iii and v).
- Outputs are not restricted.

The conversion is `scripts/convert-stack.mjs`. It runs the runtime's own `tools/convert.py`, which writes F16, and `tools/quantize_gguf.py`, which writes Q8_0 or Q4_0.
- Both scripts are fetched at the pinned commit and checked by SHA-256. They are never fetched from a branch.
- The Python packages are `gguf` 0.19.0 and its dependencies: 10 packages, about 13.6 MB.
  - They are pinned by version and SHA-256 in the stack (`convert.requirements`), installed with `--require-hashes` into a project-local `uv` environment, and each has a `candidate` tested-pins row.
  - No lock is made on the user's machine. Nothing is installed machine-wide and no `sudo` is used.
  - uv must already be on the machine, and so must a Python it can use (`--no-python-downloads`).
- The conversion has its own recorded go-ahead after the licences.
- Free disk at the peak counts what the conversion writes, not the originals, which are already on disk and hard-linked: the F16 files (the quantizer reads them), the quantized files, the PyPI wheels, venv and uv cache (a heuristic of three times the wheel size), and the previous set kept during publish, all × 1.1. The 20 GB count adds what the project already holds once per file. The terms are listed in [3d](../3d.md).
- `convert.py` reads a fixed folder layout: `ckpts/`, `tilarge/ckpts/`, `dinov3/` and `birefnet/`. Its paths come from the `TRELLIS_MODELS` and `TRELLIS_GGUF_OUT` environment variables.
- On the TRELLIS.2 path it parses safetensors by hand and never calls `torch.load`.
- A local conversion is not pinned by hash. The first conversion records each converted file's size and SHA-256 as "recorded, not pinned", and later runs compare against that record. After a maintainer pilot in which two conversions agree, the hashes can go into the stack as expected values.
- The originals are deleted only on a recorded yes.

### A possible alternative: pre-converted files

`ilintar/trellis2-gguf` publishes GGUF files of the same models: f16 at the root, q8 and q4 folders. It is not a source of this stack: the account is not the maker and not on the allowed-owner list (D23). The maintainer could allow it.
- **What could be verified:** the files, their sizes and LFS SHA-256 at revision `a57397bd`. The repository is ungated. Its card names `microsoft/TRELLIS-image-large` as the source and defers to the source models for the licence. The runtime's own install script downloads from it.
- **What could not:**
  - which converter version or settings produced the files;
  - whether they match a local conversion byte for byte;
  - who controls the account beyond its name.

The stage sizes in the fit rule are read from these files.

## Memory: the 3D fit rule

The stages run one after another, so the fit rule in `scripts/fit-3d.mjs` reads the largest stage, not the sum of every file. Each stage needs the converted files it loads × 1.25, plus its working memory. The run needs the largest stage plus 1 GiB.

| Precision | Peak stage | Peak need |
|---|---|---|
| f16 | sparse structure | 6.18 GiB |
| q8_0 | sparse structure | 4.77 GiB |
| q4_0 | sparse structure | 4.02 GiB |

Where the figures come from:
- **Stage file sizes:** the GGUF files a third party published at `ilintar/trellis2-gguf@a57397bd`. Which converter made them is unverified.
- **Working memory: a heuristic.** No per-stage figure is published anywhere. Sparse structure gets 2 GiB, because the runtime README names it as the stage that once needed one large attention allocation. The other stages get 1 GiB each.
- **One measurement to check against:** the README reports a 512 run on an Apple M5 with 24 GB, on Metal, that peaked at 5.6 GB (about 5.2 GiB) of process memory. The f16 heuristic is only about 1 GiB above it, so the margin is thin.

The precision ladder steps down from F16 to Q8_0 to Q4_0 and stops there.

## Smoke test (written, bounded, not run)

One lowest-resolution run with a 10-minute cap:

```text
trellis-cli <photo.png> <out.glb> --models <gguf folder> --res 512 --steps 4 --require-gpu
```

- `--require-gpu` stops the run instead of falling back to the slow, memory-hungry processor path.
- The run stops at 10 minutes.
- It passes when a GLB, with a PLY beside it, exists and opens.
- The generated mesh then goes to `3d-asset-review` the same way a coded model does (see `threejs-scene-production`).
- A source comment says the 512 path may drop textures in one case, and the README shows a textured 512 run. Which one happens is checked by the first pilot.

## Unverified

- No build of this tag was started on any machine, and no file was converted. Every figure is unverified on every machine class until a maintainer pilot runs.
- The working-memory heuristics, the CUDA driver floor and the Vulkan path are unverified. One user reported a Vulkan segfault at shape decode on an 8 GB card.
- Whether the converter's `q8` and `q4` output matches the published sizes is also unverified.
