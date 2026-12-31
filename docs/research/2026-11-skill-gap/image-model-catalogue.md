# Image model catalogue for `creative-tech-triage` (Option A, local open models)

This is the proposed `references/stacks/image.md` of the Skill: **every image model family stable-diffusion.cpp documents**, in one list the specialist can choose from by itself. You asked for it on 2026-11-28 so that the agent's model decisions are easier. It complements [image-stack-research.md](image-stack-research.md), which explains the runtime, the fit rule, speed and licences.

- **Snapshot of:** `leejet/stable-diffusion.cpp` `docs/models/` at commit `fb226da` (2026-11-28): 34 image-generation guides, 11 editing entries, 3 super-resolution guides and 8 adapter guides. Video guides (Wan, LTX, HunyuanVideo, LingBot, MiniMax-H3, AnimateDiff, RelayVSR) belong to the video thread.
- **Companion files:**
  - [image-model-catalogue-details.md](image-model-catalogue-details.md): per-family components, repos, revision shas, byte sizes per quantization, SHA-256 for the likely picks, licence quotes and evidence. This is the material `stacks/image.json` is built from.
  - [image-model-index.json](image-model-index.json): this table as a draft machine-readable index (family level, `schema: image-model-index/draft-1`).
- **Status:** sizes are sums of Hugging Face listing sizes (verified, read through Firecrawl). Licence classes are verified where the licence text was read, and marked "tag only" or "claimed" otherwise. Speed is measured for only a few families (column "Speed evidence"). Research only: nothing installed or run.

## How the specialist uses it

Steps 3 to 5 of the Skill's procedure, made concrete for images:

1. **Task.** Keep the families whose `Tasks` cover the need: text to image, edit (reference image), inpaint, upscale. Text inside the picture favours Qwen-Image; RGBA design assets favour Ming-Image.
2. **Intended use** (asked once per project, in `media/project.json`; your decision of 2026-11-28):
   - *Personal or non-commercial:* every licence class is allowed; `non-commercial` and `research-only` models get a one-line "personal use only" note.
   - *Company or client:* only `yes` and `conditional` (with the heads-up naming the cap). `unclear` is left out until checked.
3. **Region** (same question; approved 2026-11-28): `region-locked` models are shown only on a clear "no". MiniMax-H3-Image and P-H3-Image exclude the **EU, UK, South Korea and the USA**, for the weights *and* the outputs. The shared question names only the EU, UK and South Korea; the USA is asked as a one-line follow-up only when one of these two would be the pick (your decision, 2026-11-29).
4. **Fit.** Needs (GiB) = set size × 1.25 + 1. Available = RAM − 4 GiB on CPU, 65% of unified memory on Apple silicon, VRAM on a GPU (or only the diffusion file with `--clip-on-cpu`). The column "Smallest machine" is the smallest memory size where both a CPU machine and a Mac pass the rule. The rule is conservative: Z-Image Turbo Q8_0 ran on 16 GB machines that the rule rejects (section 5a of the research report).
5. **Choose.** Inside what is left, prefer in this order: measured speed evidence, then fewer steps on a CPU, then the higher quality tier. Pick the highest quantization that fits, never below Q4.
6. **Licence and download source** (your decision, 2026-11-29). Show the licence and wait for the user to accept it in the chat (stored as `licenceAccepted` in `media/project.json`). Then download from the maker's own ungated repo or from an ungated mirror owned by **leejet, city96, unsloth, QuantStack, Comfy-Org or timm** (timm added 2026-11-29), never from another uploader. Only a family with no allowed source keeps a "step first" (Hugging Face login and accepting the terms on the original): today that is SeFi-Image. Details: section 3.6 of the research report.

### Default picks, by need and intended use

| Need | Company or client project | Personal project adds |
|---|---|---|
| Text to image, CPU-only or 16 GB | **Z-Image Turbo** Q4_K (6.7 GB); **FLUX.2 klein 4B** Q4_0 (5.3 GB) when speed matters | Anima (2.1 GB, anime style), FLUX.1 dev |
| Text to image, 24 to 32 GB or an 8 GB GPU | Z-Image Turbo Q8_0 (11.2 GB); ERNIE-Image Turbo (7.5 GB, 8 steps); FLUX.1 schnell (10.4 GB) | FLUX.2 klein 9B, Qwen-Image 2.1 |
| Text to image, 48 GB+ or a 24 GB GPU | **Qwen-Image** (17.1 GB; best text in images) | FLUX.2 dev (34 GB) |
| Edit from a reference image, small machine | **FLUX.2 klein 4B** (same files as above) | FLUX.1 Kontext dev |
| Edit, mid machine | LongCat-Image-Edit / Edit-Turbo (8.7 GB + 1.35 GB mmproj); Mage-Flow Edit (7.0 GB) | Fibo 2.0 Edit Turbo |
| Edit, large machine | **Qwen-Image-Edit-2511** (17.4 GB) | |
| Drafts in seconds (512 px) | SD 1.5 (1.8 GB); SDXL-Turbo / SD-Turbo below | |
| Drafts, revenue-limited allowed | SDXL-Turbo, SD-Turbo (under USD 1M), FLUX.3 Klein (under USD 5M) | |
| Upscale | Real-ESRGAN via `-M upscale` (tiny); SeedVR2 3B (4.0 GB) for quality | PiD |

## The catalogue: generation and editing models (45 families)

Sizes are decimal GB. **CPU set** = a Q4-class diffusion model + the smallest sensible text encoder + the VAE. **GPU set** = Q8_0 (or the best published precision) + a Q8 or fp8 encoder + the VAE. "Gated" refers to the repo the set downloads from.

| # | Family | Guide | Tasks | Params | CPU set GB | GPU set GB | Needs GiB (CPU set) | Smallest machine | Steps | Licence class | Licence / condition | Gated | Speed evidence | Notes |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | Z-Image Turbo | `z_image.md` | txt2img; ControlNet (DGL) | 6.15B | 6.70 | 11.19 | 8.8 | 16 GB | 8 | **yes** | Apache-2.0 | no | measured (4 machines) | default generator; set Q4_K + Qwen3-4B-Instruct-2507 Q4_K_M + FLUX.1 VAE (ungated Comfy-Org mirror) |
| 2 | FLUX.2 klein 4B (+ Base) | `flux2.md` | txt2img; reference edit | 3.9B | 5.29 | 8.92 | 7.2 | 16 GB | 4 (Base 20) | **yes** | Apache-2.0 | no | claimed (iGPU, RX 7800 XT) | default editor; fastest modern CPU option |
| 3 | Z-Image (base) | `z_image.md` | txt2img | 6.15B | 6.68 | 11.84 | 8.8 | 16 GB | 20 (cfg 5) | **yes** | Apache-2.0 | no | none |  |
| 4 | ERNIE-Image (+ Turbo) | `ernie_image.md` | txt2img | 8.0B | 7.50 | 12.68 | 9.7 | 16 GB | 20; Turbo 8 | **yes** | Apache-2.0 | no | none |  |
| 5 | HiDream-O1-Image (Dev / full) | `hidream_o1_image.md` | txt2img; reference edit | 8.8B | 6.98 | 16.37 | 9.1 | 16 GB | Dev 28 (cfg 1); full 50 | **yes** | MIT (tag only) | no | none | single Q5_0 file, no separate encoder |
| 6 | LongCat-Image (+ Edit, Edit-Turbo) | `longcat_image.md` | txt2img; edit | ~6B | 8.68 | 15.14 | 11.1 | 24 GB | not stated (cfg 5) | **yes** | Apache-2.0 | no | none | edit adds the 1.35 GB F16 mmproj (unsloth; no Q8 mmproj from an allowed owner) |
| 7 | Mage-Flow (Base / Turbo / Edit) | `mage_flow.md` | txt2img; edit | ~4.1B | 7.00 | 12.86 | 9.1 | 16 GB | 30; Turbo 4 | **yes** | MIT | no | none | INT8 ConvRot or BF16 only, no GGUF |
| 8 | Chroma1-HD | `chroma.md` | txt2img | 8.9B | 8.66 | 14.96 | 11.1 | 24 GB | 20 (cfg 3-4) | **yes** | Apache-2.0 | no | none |  |
| 9 | MOSS-Image (Base / SFT) | `moss_image.md` | txt2img; edit via LoRA | 5.1B | 9.34 | 15.57 | 11.9 | 24 GB | not stated (cfg 3) | **yes** | Apache-2.0 | no | none |  |
| 10 | Ovis-Image | `ovis_image.md` | txt2img | 7.4B | 9.68 | 13.34 | 12.3 | 24 GB | not stated (cfg 5) | **yes** | Apache-2.0 | no | none | GGUF Q4_0 and Q8_0 only |
| 11 | FLUX.1 schnell | `flux.md` | txt2img | 11.9B | 10.36 | 18.28 | 13.1 | 24 GB | 4 | **yes** | Apache-2.0 | GGUF no (BFL yes) | claimed (CPU int4 512 px: 4.5 min) |  |
| 12 | Chroma1-Radiance | `chroma_radiance.md` | txt2img (pixel space, no VAE) | ~9.5B | 13.28 | 15.28 | 16.5 | 32 GB | 20 (cfg 3.5) | **yes** | Apache-2.0 | no | none | GGUF BF16 and Q8_0 only |
| 13 | Z-Image L2P | `z_image_l2p.md` | txt2img (pixel space) | ~5.9B | 14.30 | 16.10 | 17.6 | 32 GB | 30 (cfg 2) | **yes** | Apache-2.0 | no | none | download 22 GB (F32); size shown is loaded at bf16 |
| 14 | Iris-3B | `iris.md` | txt2img | 3.0B | 14.45 | 16.23 | 17.8 | 32 GB | 20 (cfg 3) | **yes** | Apache-2.0 | no | claimed (FastSD CPU: 90 s at 1024 px, OpenVINO int8) | file is F32 (12 GB) |
| 15 | Boogu Image (+ Edit) | `boogu_image.md` | txt2img; edit | ~10.3B | 15.50 | 29.50 | 19.0 | 32 GB | 20 (cfg 4) | **yes** | Apache-2.0 (tag only) | no | none | fp8 loading not confirmed |
| 16 | Qwen-Image | `qwen_image.md` | txt2img; strong text in image | 20.4B | 17.08 | 30.11 | 20.9 | 48 GB | 20 (cfg 2.5) | **yes** | Apache-2.0 | no | none | encoder from `unsloth/Qwen2.5-VL-7B-Instruct-GGUF` |
| 17 | Qwen-Image-Edit (orig / 2509 / 2511) | `qwen_image_edit.md` | edit, multi-image | 20B | 17.90 | 31.20 | 21.8 | 48 GB | 20 | **yes** | Apache-2.0 | no | none | prefer 2511 (needs `--model-args qwen_image_zero_cond_t=true`); mmproj F16 1.35 GB from unsloth |
| 18 | LLaDA-Image (Turbo / base) | `llada_image.md` | txt2img; edit | 6.5B | 17.57 | 25.55 | 21.5 | 48 GB | Turbo 4; base 50 | **yes** | Apache-2.0 (tag only) | no | none | LLM encoder 9.7-17.7 GB |
| 19 | Ming-Image 0.1 Design | `ming_image.md` | txt2img, RGBA design | 6B | 19.24 | 32.07 | 23.4 | 48 GB | 12 (cfg 1) | **yes** | MIT (tag) | no | none | guide's own set is 43 GB; small encoder unverified |
| 20 | Lens (+ Turbo) | `lens.md` | txt2img | ~4.1B | 20.17 | 20.65 | 24.5 | 48 GB | 20; Turbo 4 | **unclear** | MIT (DiT, claimed) | unknown (401) | none | gpt-oss-20b encoder about 12 GB |
| 21 | SenseNova U1.5 | `sensenova_u1.md` | txt2img | 17.5B | 35.07 | 35.07 | 41.8 | 96 GB | 50 | **yes** | Apache-2.0 | no | none | bf16 only, no Web UI recipe |
| 22 | MiniT2I | `minit2i.md` | txt2img, 512 px | ~0.26B | 4.17 | 4.17 | 5.9 | 16 GB | 100 (cfg 6) | **yes** | MIT | no | none | tiny DiT; flan-t5-large encoder is most of it |
| 23 | SD 1.5 | `sd.md` | txt2img; img2img; inpaint; ControlNet | 0.86B | 1.75 | 2.13 | 3.0 | 8 GB | 20 | **yes** | CreativeML OpenRAIL-M (use restrictions) | no | none | inpaint checkpoint is .ckpt only |
| 24 | SDXS-512 | `distilled_sd.md` | txt2img, 512 px drafts | 0.3B | 0.88 | 0.88 | 2.0 | 8 GB | 1 | **yes** | OpenRAIL++ | no | measured first-party (0.82 s, i7-12700, OpenVINO) | **not offered by default:** ready-to-run files are community conversions (`akleine`, `concedo`); offer only with a conversion step from the maker's `IDKiro` diffusers repo |
| 25 | Segmind-Vega | `distilled_sd.md` | txt2img | 0.75B | 3.29 | 3.29 | 4.8 | 16 GB | 20 (LCM 4) | **yes** | Apache-2.0 | no | none |  |
| 26 | SSD-1B | `distilled_sd.md` | txt2img | 1.3B | 4.47 | 4.47 | 6.2 | 16 GB | 20 (LCM 4) | **yes** | Apache-2.0 | no | none |  |
| 27 | PixArt-Sigma | `pixart.md` | txt2img | 0.6B + T5 | 5.67 | 7.67 | 7.6 | 16 GB | 20 | **yes** | OpenRAIL++ | no | none | use a GGUF/fp8 T5, not the 19 GB fp32 |
| 28 | SDXL base 1.0 | `sd.md` | txt2img; inpaint; ControlNet | 3.5B | 6.94 | 6.94 | 9.1 | 16 GB | 20 | **yes** | OpenRAIL++ (use restrictions) | no | claimed (Apple M1 Max 46 s, Core ML) |  |
| 29 | SDXL-Turbo | `sd.md` | txt2img, 512 px | 3.5B | 3.94 | 5.04 | 5.6 | 16 GB | 1-4 | **conditional** | Stability Community: under USD 1M revenue, register, credit | no | measured first-party (2.5 s at 512 px, i7-12700, OpenVINO + tiny VAE) | card metadata is stale |
| 30 | SD-Turbo | `sd.md` | txt2img, 512 px | 0.87B | 2.58 | 5.20 | 4.0 | 16 GB | 1-4 | **conditional** | Stability Community: under USD 1M | no | measured first-party (1.7 s at 512 px) | 2.58 = fp16 pipeline; single file 5.2 (fp32) |
| 31 | SD 3.5 Medium | `sd3.md` | txt2img | 2.5B | 6.32 | 9.39 | 8.4 | 16 GB | 20 | **conditional** | Stability Community: under USD 1M | mirrors no (stabilityai yes) | none |  |
| 32 | SD 3.5 Large Turbo / Large | `sd3.md` | txt2img | 8.1B | 9.30 | 15.31 | 11.8 | 24 GB | Turbo 4; Large 28 | **conditional** | Stability Community: under USD 1M | mirrors no (stabilityai yes) | none |  |
| 33 | FLUX.3 Image Klein (+ Base) | `flux3.md` | txt2img; edit | 5.5B | 6.35 | 10.77 | 8.4 | 16 GB | 16 (Base 20) | **conditional** | FLUX Kommunity: under USD 5M (claimed) | no (leejet GGUF; BFL original yes) | claimed (FastSD CPU int4 512 px: 36 s) |  |
| 34 | Krea 2 (Raw / Turbo) | `krea2.md` | txt2img; edit via LoRA | 12.8B | 15.89 | 17.67 | 19.5 | 32 GB | Raw 20; Turbo 8 | **conditional** | Krea licence: under USD 1M trailing revenue | no (Comfy-Org) | none | no GGUF from an allowed owner: fp8 13.14 GB from `Comfy-Org/Krea-2` in both sets |
| 35 | FLUX.1 dev | `flux.md` | txt2img | 11.9B | 10.40 | 18.32 | 13.1 | 24 GB | 20 | **non-commercial** | FLUX.1 [dev] NC (outputs usable, model use for revenue is not) | GGUF no (BFL yes) | none |  |
| 36 | FLUX.1 Kontext dev | `kontext.md` | edit | 11.9B | 10.41 | 18.30 | 13.1 | 24 GB | 20 | **non-commercial** | FLUX.1 [dev] NC | no (QuantStack) | none |  |
| 37 | FLUX.2 klein 9B (+ Base) | `flux2.md` | txt2img; edit | 9.1B | 10.98 | 19.02 | 13.8 | 24 GB | 4 (Base 20) | **non-commercial** | FLUX non-commercial | GGUF no (BFL yes) | claimed (RX 7800 XT 23.7 s) |  |
| 38 | FLUX.2 dev | `flux2.md` | txt2img; multi-reference edit | 32B | 33.97 | 60.00 | 40.5 | 64 GB | 20 | **non-commercial** | FLUX [dev] NC v2.0 (+ content filter, AI disclosure) | GGUF no (BFL yes) | claimed (CPU about 255 s per step) |  |
| 39 | Qwen-Image 2.1 (+ Turbo) | `qwen_image_2.1.md` | txt2img; edit | 7.1B | 9.90 | 17.07 | 12.5 | 24 GB | 20; Turbo 8 | **research-only** | Qwen Research License | no | none |  |
| 40 | Anima | `anima.md` | txt2img (anime); edit via LoRA | ~2.1B | 2.07 | 3.17 | 3.4 | 8 GB | 20 (cfg 4) | **non-commercial** | circlestone NC | no | none | smallest modern set |
| 41 | SeFi-Image 1B / 2B / 5B | `sefi_image.md` | txt2img | 1.2-5B | 6.95 | 9.95 | 9.1 | 16 GB | Turbo 4; base 50 | **non-commercial** | CC BY-NC 4.0 | yes (no allowed mirror: Hugging Face login step) | none | needs authors' conversion scripts |
| 42 | Fibo 2.0 (Dev / Edit Turbo) | `fibo2.md` | txt2img; edit | 8.1B | 11.24 | 13.03 | 14.1 | 24 GB | 20; Edit Turbo 4 | **non-commercial** | CC BY-NC 4.0 (Bria) | no (Comfy-Org) | claimed (FastSD CPU edit 146 s) |  |
| 43 | Ideogram 4 | `ideogram4.md` | txt2img (two transformers) | ~9.3B x2 | 16.65 | 16.65 | 20.4 | 32 GB | 20 (cfg 7) | **non-commercial** | non-commercial (claimed) | no (leejet) | none | Q4_0 pair only: Q8 exists only from uploaders that are not allowed |
| 44 | MiniMax-H3-Image | `minimax_h3_image.md` | txt2img; edit (16 refs) | ~20B | 17.29 | 27.27 | 21.1 | 48 GB | 6 (cfg 1) | **region-locked** | MiniMax H3-Image: not in EU, UK, South Korea, USA (weights and outputs); authorisation above USD 1M revenue or for hosting | no | none |  |
| 45 | P-H3-Image | `p_h3_image.md` | txt2img; edit | ~20B | 20.08 | 31.89 | 24.4 | 48 GB | 8 (cfg 1) | **region-locked** | MiniMax H3 licence: not in EU, UK, South Korea, USA; authorisation above USD 20M | no (unverified) | none |  |

### Licence classes at a glance

- **yes (27):** Apache-2.0, MIT and OpenRAIL. OpenRAIL models carry use restrictions that must be passed on.
- **conditional (6):** Stability AI Community, under USD 1M revenue with registration and a "Powered by Stability AI" credit (SD-Turbo, SDXL-Turbo, SD 3.5 Medium and Large). FLUX Kommunity, under USD 5M (FLUX.3 Klein, claimed). Krea licence, under USD 1M trailing revenue (Krea 2).
- **non-commercial (8):** FLUX.1 dev, Kontext dev, FLUX.2 klein 9B, FLUX.2 dev, Anima, SeFi-Image, Fibo 2.0, Ideogram 4.
- **research-only (1):** Qwen-Image 2.1.
- **region-locked (2):** MiniMax-H3-Image, P-H3-Image (EU, UK, South Korea, USA).
- **unclear (1):** Lens (the repo answered 401; DiT claimed MIT).

## Upscalers, tiny VAEs and adapters (10 entries)

| Tool | Guide | Does | Size | Download GB | Licence class | Licence | Notes |
|---|---|---|---|---|---|---|---|
| Real-ESRGAN (anime6B, x4plus) via -M upscale | `esrgan.md` | upscale x4 | ~17-64 MB | 0.02 | **yes** | BSD-3-Clause (claimed for weights) | tiny, CPU-friendly |
| 4xNomos2 (MoSR) | `esrgan.md` | upscale x4 | small | 0.02 | **yes (attribution)** | CC BY 4.0 | credit required |
| SeedVR2 3B / 7B | `seedvr2.md` | restore and upscale (image or video) | 3B / 7B | 3.96 / 8.84 | **yes** | Apache-2.0 | quality upscaler |
| PiD / PiD 1.5 | `pid.md` | pixel decode and upscale (needs input image) | ~1.4B | 4.47 | **non-commercial** | NVIDIA License, research and evaluation only |  |
| TAESD family | `taesd.md` | tiny VAE for fast previews | tiny | 0.01-0.03 | **yes** | MIT | lower quality decode |
| LCM-LoRA (SD 1.5 / SDXL / SSD-1B) | `lcm.md` | 4-step adapter | LoRA | +0.13 / +0.39 | **yes** | OpenRAIL++ |  |
| IP-Adapter (SD 1.5 / SDXL), DGL only | `ip_adapter.md` | reference-image guidance | adapter | +2.6 to 3.3 (incl. 2.53 GB CLIP-H) | **yes** | Apache-2.0 |  |
| PhotoMaker v1 / v2 (SDXL), DGL only | `photo_maker.md` | identity adapter | adapter | +0.93 / +1.80 | **unclear** | Apache-2.0 adapter; v2 InsightFace dependency not checked | identity of real people: image rules forbid real likeness |
| PuLID-Flux, DGL only | `pulid.md` | identity adapter | adapter | +1.14 on FLUX.1 dev | **non-commercial** | Apache-2.0 adapter on a non-commercial base | identity of real people: image rules forbid real likeness |
| ADetailer, DGL only | `adetailer.md` | detect and re-draw faces or hands | 6-52 MB | n/a | **unclear** | Apache-2.0 tag; YOLOv8 upstream is AGPL |  |

Identity adapters (PhotoMaker, PuLID) copy a real person's face. `image-generation` rule 2 forbids a real person's likeness, so the catalogue lists them for completeness but the specialist never picks them for agency work.

## Not in sd.cpp (outside this catalogue)

- **HiDream-I1** (MIT, claimed; 17B): ComfyUI only. sd.cpp has HiDream-O1 instead (row 5).
- **NVIDIA Sana** (current repos Apache-2.0) and **Lumina-Image 2.0** (Apache-2.0): diffusers only.
- **BK-SDM / Tiny SD**: sd.cpp supports them only after a diffusers-to-checkpoint conversion script, so they are left out of the default list (details, Part C).

## Caveats

- **sd.cpp moves daily.** This snapshot is commit `fb226da`. New guides appear often, so the maintainer refreshes the list together with the pinned sd.cpp tag (open question 6 of the research report).
- **Recipe defaults sometimes differ from guide examples** (HiDream-O1 Dev, LLaDA base). The catalogue uses the guide's example values; the build should check the recipe JSON.
- **Unverified loading paths:** fp8 for Boogu, the small encoder for Ming-Image, community GGUFs for SeFi-Image, MXFP8 for Lens. Rows that depend on them say so in Notes.
- **Speed is mostly unmeasured.** Only Z-Image Turbo has several independent measurements. Every other family relies on the 5-second (one small image) smoke test.
