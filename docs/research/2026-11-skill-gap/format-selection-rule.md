# Which model file to load, in which case (shared rule for the creative specialists)

Image thread, 2026-11-29. You asked that every creative specialist (image, video, sound, 3D) knows which model file format to load in which case, using your Safetensors-vs-GGUF comparison. This is the shared rule for `creative-tech-triage`. Each modality keeps its own cases in a file it owns. They are linked in section 5, so no two threads write into the same file.

Facts about sd.cpp were read in the clone at `fb226da` (2026-11-28): `README.md`, `docs/guides/quantization_and_gguf.md`, `docs/guides/int8_convrot.md`, `docs/build.md`, `docs/models/ideogram4.md`, `docs/models/esrgan.md` and `src/model_loader.cpp`. Facts about the other runtimes come from the sound, video and 3D threads. Research only: nothing was run.

---

## 1. The short rule

1. **The runtime decides which formats are possible.** The machine's memory then decides the precision.
2. **GGUF is the default** for our three native runtimes (sd.cpp, audio.cpp, trellis.cpp). It comes as one file, it is quantized, and it runs on CPUs, Apple silicon and small GPUs. These runtimes are built on ggml, the same base as llama.cpp.
3. **Safetensors is used when:**
   - the runtime is ComfyUI or a PyTorch tool;
   - the file is small and quality-critical (VAEs, vision encoders, models under about 0.5 GB);
   - the only allowed source ships safetensors (fp16, bf16, fp8 or int8).
4. **Take the highest precision that fits** by the fit rule, and **never go below Q4**.
5. **PyTorch pickle files are never loaded**: `.ckpt`, `.pt`, `.pth`, and a PyTorch `.bin`. This holds even where a runtime can read them, as sd.cpp can. The one exception is TripoSR, with guards (section 6).
6. **The user never sees format names.** Option A shows only the download size, the setup time and any "step first" that this rule's pick causes.

## 2. Decision order (per model, top to bottom)

| # | Question | Answer leads to |
|---|---|---|
| 1 | Which runtime runs this stack? | Section 3: the formats that runtime loads |
| 2 | Which files do allowed sources offer? Allowed sources are the maker's repo, or an ungated mirror by leejet, city96, unsloth, QuantStack, Comfy-Org, timm or audio-cpp, checked live with `hf models info … --expand gated` | Only those files are candidates. No allowed file means the sign-in fallback ([hf-sign-in-and-download.md](hf-sign-in-and-download.md)), a local conversion, or dropping the model |
| 3 | Is it a small companion: a VAE, audio VAE, CLIP or vision encoder, mmproj, or any model under about 0.5 GB? | The **16-bit or F32 safetensors (or GGUF) original**. Quantizing a decoder shows up directly as blur, artefacts or noise, and saves little space |
| 4 | Main model (diffusion transformer, DiT, LM): which precision fits? | Section 4, the precision ladder |
| 5 | Nothing fits even at Q4? | Offload first (sd.cpp `--clip-on-cpu --vae-tiling --offload-to-cpu`, card says "slower"). Next, a smaller model of the same family. Last, another option (B, C or D). **Never Q3 or Q2 by default** |
| 6 | Is the only allowed file pickle? | Not loaded. The model is dropped until a safetensors or GGUF copy exists from an allowed source. The only exception is TripoSR (section 6) |

## 3. Runtime map: what each runtime loads

| Runtime | Loads | Our use | Notes |
|---|---|---|---|
| **sd.cpp** (image, video) | GGUF; safetensors in fp32, fp16, bf16, **fp8** and **ComfyUI int8-convrot**; diffusers folders; pickle (`.ckpt`, `.pth`, `.pt`) | GGUF first; safetensors where that is the allowed file; pickle **never** | **The pinned binary must be the default build** (patched GGML). It keeps fp8 at one byte per weight in RAM and VRAM and runs int8-convrot files natively. The optional `SD_USE_UPSTREAM_GGML=ON` build widens fp8 to f16 at load, which **doubles memory**, and rejects int8-convrot files (verified, `docs/build.md`, `ideogram4.md`, `int8_convrot.md`). Local conversion: `sd-cli -M convert -m <in> -o <out>.gguf --type q8_0` takes safetensors or diffusers in. `--type` documents f16, f32, q8_0, q5_0, q5_1, q4_0 and q4_1, so a local conversion gives the older quant types, not K-quants. `--type` at run time converts again on every load, so a one-time `-M convert` is preferred |
| **audio.cpp** (sound) | GGUF; maker safetensors through its own `*_safetensors` packages | GGUF from `audio-cpp/audio.cpp-gguf`; safetensors packages when no allowed GGUF exists or the mirror is gone | Details: [format-selection/sound.md](format-selection/sound.md) |
| **trellis.cpp** (3D) | **GGUF only** | f16 GGUF, converted on the user's machine from the maker's safetensors with `tools/convert.py` through uv | No Q8 or Q4: no allowed owner publishes them, and trellis.cpp documents no quantizer. So the fit uses f16 sizes, with about twice the disk during conversion (3D thread) |
| **ComfyUI** (only when the user already has it) | safetensors natively (fp16, bf16, fp8, int8); **GGUF only with the ComfyUI-GGUF node** (`GET /object_info/UnetLoaderGGUF`) | Same file set as the sd.cpp stack when the GGUF node is there; otherwise Comfy-Org's fp8 or bf16 safetensors | **ComfyUI-layout repacks** (Comfy-Org's TRELLIS.2 and Hunyuan3D repacks, for example) load only in ComfyUI, so a stack never mixes the two layouts (3D thread). nvfp4 files are for NVIDIA Blackwell in ComfyUI. Not offered elsewhere |
| **PyTorch tools** (SF3D, Rakkase, later Hunyuan3D 2.0) | the maker's safetensors (some quantize to int8 at load) | Only where no native route fits | No GGUF route for these. The GGUF repacks that exist come from owners not on the list (3D, sound threads). Installed with uv |
| **MLX tools** (mflux for images, FastMetal-QAD for video) | MLX's own safetensors layout; mflux downloads the maker's full-precision weights and quantizes to 4 or 8 bit on the machine (`-q 8`, verified in its README) | Apple-silicon options | The download is the full-precision set, two to three times the GGUF (image report section 2.2). Ports with MLX int8 checkpoints are separate stacks |
| **ONNX and ncnn tools** (rembg, Real-ESRGAN-ncnn-vulkan) | `.onnx`; ncnn `.param` plus `.bin` | Helpers | Neither can run code when loaded. **An ncnn `.bin` is not a PyTorch `.bin`**, so the stack names the runtime next to each file, and the pickle check goes by runtime and header, not by extension alone |

## 4. The precision ladder (main model)

Fit rule, as in each modality's report: **memory needed = sum of resident files × 1.25 + activation allowance** (1 GiB for images up to 1024², per modality otherwise). Memory available is the GPU's VRAM, or system RAM minus 4 GiB on CPU, or **65% of unified memory on Apple silicon**. On sd.cpp's default build an fp8 or int8 file counts at its file size; on any build that widens it, it counts double.

| Machine | Ladder (take the first that fits) | Why |
|---|---|---|
| **NVIDIA, AMD or Intel GPU** | **F16 or BF16 → Q8_0 → Q6_K → Q5_K_M → Q4_K_M** | Prefer **K-quants** (`_K_M`, `_K_S`) over the older `_0` and `_1` types at the same bit count. K-quants keep the sensitive layers more precise |
| **Apple silicon (sd.cpp or audio.cpp)** | Same ladder, judged against 65% of unified memory | One file set for every machine; only the fit changes |
| **CPU only, image** | **Q4_K (or Q4_0) for models over 4B parameters**; **Q8_0 for small models** (SD 1.5, SDXL-Turbo) | Image models are memory-bound and step-heavy, so Q8 doubles memory and time for little visible gain (image report section 4) |
| **CPU only, sound** | **Q8_0** | audio.cpp reports Q8 packages up to 1.53× faster with 37% lower peak memory than 16-bit (claimed, its `docs/reports/gguf_q8_performance.md`) |
| **CPU only, video or 3D** | none for generation | Machine class decides (video section 6, 3D report) |
| **Floor everywhere** | **Q4** (video: Q4_K_M) | Below Q4, quality drops sharply. Q4_0 is acceptable only where it is the only allowed Q4 (FLUX.2 klein 4B, Ideogram 4) |

**Text encoders and LMs that run once per prompt:** Q8_0 when RAM allows, Q4_K_M on small machines. With `--clip-on-cpu` they live in system RAM, not VRAM.

**GGUF or fp8/int8 safetensors at about the same size?** Prefer the **GGUF**. It is the path the sd.cpp guides test, and it has lower steps (Q6_K, Q5_K_M, Q4_K_M) if memory is short. Use fp8 or int8 safetensors when that is the only allowed file (for example Krea 2 and Fibo 2.0 in images, HunyuanVideo 1.5 in video), or in a ComfyUI without the GGUF node.

**When only a larger safetensors file is allowed and it does not fit:** offer a **one-time local conversion** to Q8_0 or Q4_0 (`sd-cli -M convert`). The card adds a few minutes of setup and about twice the disk during conversion. Converting from fp8 adds a second rounding, which the card mentions in one line. Never convert from pickle.

## 5. Per-modality cases (each owned by its thread)

| Modality | File | Short version |
|---|---|---|
| **Image** | Section 7 below (owned by the image thread) | sd.cpp GGUF diffusion model and encoders, safetensors VAEs; fp8 or int8 safetensors where they are the only allowed file; LoRAs and embeddings only as safetensors; the ESRGAN `.pth` upscaler is out |
| **Video** | [video-stack-research.md, section 4d](video-stack-research.md) | GPU only. DiT on Q8_0 → Q4_K_M; umt5 encoder Q8_0 or Q4_K_M; VAE, clip_vision and audio VAE as safetensors; LTX-2.5 int8-convrot; MLX int8 first on Macs |
| **Sound** | [format-selection/sound.md](format-selection/sound.md) | audio.cpp GGUF at the highest precision that fits; ACE-Step Q8_0 only in DiT-only mode; maker safetensors when no allowed GGUF exists (Voice Isolator) or the mirror is gone (Stable Audio); PyTorch safetensors only on the Rakkase route |
| **3D** | [format-selection/3d.md](format-selection/3d.md) | trellis.cpp GGUF only, f16, converted locally; PyTorch tools load maker safetensors; ComfyUI-layout repacks only in ComfyUI; pickle out, except TripoSR with guards (section 6); MLX ports not in version 1 |

## 6. Pickle: the rule and its one exception

- **Never load:** `.ckpt`, `.pt`, `.pth`, or a PyTorch `.bin`. Loading a pickle in Python can run code. sd.cpp reads these files with its own C++ parser, but the rule is about what users download, so they stay out there too.
- **Allowed formats that cannot run code:** `.safetensors`, `.gguf`, `.onnx`, ncnn `.param`/`.bin`, and MLX safetensors.
- **What falls out today:**
  - Image: the sd.cpp ESRGAN and MoSR upscalers (`RealESRGAN_x4plus_anime_6B.pth`, `4xNomos2_hq_mosr.pth`, from sd.cpp's `esrgan.md`); AnimateDiff motion modules (`.ckpt`); `.ckpt` LoRAs and `.pt` embeddings.
  - 3D: Hunyuan3D 2.1, which ships only `.ckpt` and `.bin`.
  - Video: WanGP's pickle downloads.
- **The only exception, decided 2026-11-29 (3D thread): TripoSR**, which ships only `model.ckpt` (1.68 GB, in `stabilityai/TripoSR`). It loads only under two guards:
  - in a uv environment pinned to **PyTorch 2.6 or later**, whose `torch.load` loads tensors only (`weights_only=True` by default);
  - only after the file's **SHA-256 matches the pin**.

  No other pickle file gets this exception. Details are in [format-selection/3d.md](format-selection/3d.md), case 6.

## 7. Image cases

| Case | Load this | Runtime | Why |
|---|---|---|---|
| **Default generation and editing** (Z-Image Turbo, FLUX.2 klein 4B, FLUX.3 Klein, Qwen-Image, Qwen-Image-Edit) | **GGUF** diffusion model from leejet, unsloth, city96 or QuantStack. CPU 16 GB: Z-Image Q4_K, klein Q4_0. 24 GB+ or GPU: Q8_0 (Q6_K on an 8 GB GPU with split). Qwen: Q4_K_S or Q4_K_M | sd.cpp | Section 4 ladder; fit table in image report section 4 |
| Text encoders (Qwen3-4B, Qwen3-4B-Instruct-2507, Qwen3-8B, Qwen2.5-VL-7B, T5-XXL) | **GGUF**, Q8_0 when RAM allows, Q4_K_M otherwise | sd.cpp | Runs once per prompt. Qwen2.5-VL's mmproj (edits only) comes only as **F16** from unsloth (1.35 GB) |
| VAEs (FLUX.1 `ae.safetensors`, FLUX.2, Qwen-Image, SDXL), CLIP-L, CLIP-G, TAESD | **safetensors originals**, 16-bit | sd.cpp | Small and quality-critical |
| Small models (SD-Turbo, SD 1.5) | fp16 safetensors or Q8_0 GGUF | sd.cpp | Under about 3 GB, so quantizing saves little |
| **Only fp8 or int8 safetensors from an allowed owner** (Krea 2: fp8 13.1 or int8-convrot 13.5 GB from Comfy-Org; Fibo 2.0: int8 8.4 or bf16 16.5 GB; SD 3.5 encoders) | those **safetensors**, loaded directly. Krea 2 nvfp4 (7.7 GB) is **not offered** in sd.cpp (support not verified) | sd.cpp, default build | Counted at file size. If it does not fit, the one-time conversion of section 4 |
| Makers who ship only diffusers folders (SD 2.1 from stabilityai, SDXS from IDKiro) | a **one-time local conversion** to GGUF (`sd-cli -M convert` reads diffusers) | sd.cpp | The only ready-made GGUFs are from uploaders not on the list |
| **A ComfyUI the user already has** (image report section 2.5) | the same GGUF set through the ComfyUI-GGUF node when it is installed; otherwise Comfy-Org's fp8 or bf16 safetensors. HiDream-I1 (city96 GGUF) needs the node | ComfyUI | One file set per stack, whichever runtime runs it |
| **Mac, default** | the same GGUF set as other machines, judged against 65% of unified memory | sd.cpp Metal | Decided 2026-11-29 |
| Mac, faster option | the maker's full-precision weights, quantized on the machine to MLX 8-bit (4-bit when memory is short) | mflux (uv) | Larger download; stated on the card |
| LoRAs, textual-inversion embeddings, IP-Adapter | **safetensors only** | sd.cpp | sd.cpp's own LoRA guide also shows a `.ckpt` LoRA, which the rule excludes |
| Upscale | **Real-ESRGAN-ncnn-vulkan** with its own ncnn models (MIT), or a safetensors ESRGAN copy from an allowed owner once one is found. The sd.cpp `-M upscale` route with the `.pth` files from its guide is **out** | ncnn (Vulkan); sd.cpp | `.pth` is pickle. A safetensors copy from an allowed owner was not checked in this round (Hugging Face is blocked from my session) |
| Background removal | rembg **ONNX** weights (`u2netp`, `isnet-general-use`, BiRefNet). RMBG-2.0 is never a default | rembg (uv, onnxruntime) | ONNX cannot run code |

## 8. What the stack files record

Each file entry in `stacks/<modality>.json` gets the following, and the check script refuses any file that breaks section 6:
- `format`: one of `gguf`, `safetensors`, `onnx`, `ncnn` or `mlx`;
- `quant`: for example `Q4_K_M`, `Q8_0`, `fp8_e4m3`, `int8_convrot`, `bf16` or `f32`;
- `runtime`;
- `inMemoryBytes`: equal to the file size for GGUF and, on the default sd.cpp build, for fp8 and int8; doubled for a widening build.

`workflow-follow-pins` re-checks the `format` and `gated` fields when it reads a new revision.

## 9. Open points

1. **ESRGAN upscaler:** look for a safetensors copy from an allowed owner. Until one is found, images use Real-ESRGAN-ncnn-vulkan for upscaling.
