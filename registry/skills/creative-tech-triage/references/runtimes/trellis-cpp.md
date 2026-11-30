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
- the `cuda12` builds, for Pascal and Volta cards;
- the Trellis Studio app packages.

The release has no processor-only build and no macOS build. The README's Apple M5 run was built from source, and building needs a compiler, which is a machine-wide install. So a computer without a supported graphics card, and every Mac, gets no option A.

## The model files, and the conversion

The runtime loads GGUF files only. The stack pins the maker's original files: safetensors weights with their `.json` configs, at a 40-character revision, with size and SHA-256 each.

| Files | Repository | Licence |
|---|---|---|
| Sparse-structure flow, shape and texture flows (512), shape and texture decoders | `microsoft/TRELLIS.2-4B` | MIT |
| Sparse-structure decoder (`ss_dec_conv3d_16l8_fp16`) | `microsoft/TRELLIS-image-large` | MIT |
| DINOv3 image encoder (`model.safetensors`) | `timm/vit_large_patch16_dinov3.lvd1689m` | DINOv3 License (Meta) |
| BiRefNet cut-out (`model.safetensors`) | `ZhengPeng7/BiRefNet` | MIT |

No pickle file is pinned. The timm repository also holds a `pytorch_model.bin`, which is a pickle; it is never fetched. The upstream Meta DINOv3 repository is gated, and the timm copy is not. Microsoft's own pipeline uses RMBG-2.0 for the cut-out. That model is gated, under a non-MIT licence, and ships a pickle, so the runtime uses BiRefNet instead.

The DINOv3 License (last updated 2025-08-19) has no commercial or revenue limit and names no excluded region. Anyone passing the weights on must include a copy of the licence. Trade-control and sanctions terms apply, and research publications acknowledge DINOv3. The licence places no limit on what the model outputs.

The conversion uses the runtime's own `tools/convert.py`, which writes F16, and `tools/quantize_gguf.py`, which writes Q8_0 or Q4_0. Both are pinned by SHA-256 at the pinned commit.
- They need only `numpy` and `gguf`, and run in a project-local `uv` environment. Nothing is installed machine-wide, and no `sudo` is used.
- `convert.py` reads a fixed folder layout: `ckpts/`, `tilarge/ckpts/`, `dinov3/` and `birefnet/`. Its paths come from the `TRELLIS_MODELS` and `TRELLIS_GGUF_OUT` environment variables.
- On the TRELLIS.2 path it parses safetensors by hand and never calls `torch.load`.
- A local conversion is not pinned by hash. The converted files are recorded when they are made.

**Not built yet:** `fetch-stack.mjs` has no conversion step. It also accepts one maker repository per entry, so it refuses the TRELLIS-image-large and BiRefNet files today. Until both are added, option A for 3D can be offered and chosen, but not fetched. Nothing is half-fetched.

## Memory: the 3D fit rule

The stages run one after another, so the fit rule in `scripts/fit-3d.mjs` reads the largest stage, not the sum of every file. Each stage needs the converted files it loads × 1.25, plus its working memory. The run needs the largest stage plus 1 GiB.

| Precision | Peak stage | Peak need |
|---|---|---|
| f16 | sparse structure | 6.18 GiB |
| q8_0 | sparse structure | 4.77 GiB |
| q4_0 | sparse structure | 4.02 GiB |

Where the figures come from:
- **Stage file sizes:** the converter output published at `ilintar/trellis2-gguf@a57397bd`, which used the same converter.
- **Working memory: a heuristic.** No per-stage figure is published anywhere. Sparse structure gets 2 GiB, because the runtime README names it as the stage that once needed one large attention allocation. The other stages get 1 GiB each.
- **One measurement to check against:** the README reports a 512 run on an Apple M5 with 24 GB that peaked at 5.6 GB of process memory. That is below the f16 heuristic.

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
