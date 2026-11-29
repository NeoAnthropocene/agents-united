# Local open 3D model weights: verified catalogue (research date 2026-11-28)

Method: Hugging Face API through Firecrawl (`/api/models/<repo>/tree/main?recursive=true`, `/api/models/<repo>?expand[]=sha...`, `raw/main/LICENSE`). Nothing was downloaded or run.
Legend: **V** = VERIFIED (read in HF API listing, licence file or repo file). **C** = CLAIMED (README, third party, or my own derivation/memory, not read from an authoritative file).
GB are decimal (bytes / 1e9). "Revision" = HF repo `sha` read on the research date; pin it in any download command.

## 1. Summary table

| Model | What it does | Min inference download | Licence | Commercial use | Gated | Claimed VRAM (C) |
|---|---|---|---|---|---|---|
| TripoSR | image to shape (vertex colour mesh) | 1.68 GB | MIT | yes | no (card has an extra_gated_fields stub but `gated:false`) | ~6 GB |
| Stable Fast 3D | image to textured mesh (UV, PBR-ish) | 4.02 GB | Stability AI Community | conditional (revenue threshold, see 3) | yes (auto) | ~6 GB |
| SPAR3D | image to mesh via point cloud, editable | 7.33 GB | Stability AI Community | conditional | yes (auto) | 10.5 GB default, ~7 GB low-VRAM mode |
| TRELLIS-image-large | image to 3D Gaussians / radiance field / mesh (GLB) | 3.01 GB (+DINOv2 ~1.2 GB, C) | MIT | yes | no | 16 GB |
| TRELLIS-text-base / large / xlarge | text to 3D | 1.37 / 2.96 / 4.80 GB (+CLIP-L ~1.7 GB, C) | MIT | yes | no | 16 GB (C, inherited from TRELLIS README) |
| TRELLIS.2-4B | image to shape+PBR texture, GLB | 9.80 GB (512 only) / 14.97 GB (1024 cascade) + DINOv3 1.21 GB + RMBG-2.0 ~0.88 GB | MIT (but dependencies differ, see 5) | yes for TRELLIS.2 weights; RMBG-2.0 is non-commercial | TRELLIS.2 no; DINOv3 gated (manual); RMBG-2.0 gated (auto) | not found in README excerpt; speed table only (C) |
| Hunyuan3D-2 shape (DiT v2-0, fp16) | image to untextured mesh | 5.36 GB | Tencent Hunyuan 3D 2.0 Community | conditional + territory exclusion | no | 6 GB shape (mini), 16 GB shape+texture (C) |
| Hunyuan3D-2 shape+texture | image to textured mesh | 14.86 GB | same | same | no | 16 GB (C) |
| Hunyuan3D-2mini | smaller shape model (0.6B) | 4.25 GB shape / 13.75 GB with texture | same | same | no | 6 GB shape, 16 GB with texture (C) |
| Hunyuan3D-2mv | multi-view images to shape | 5.36 GB | same | same | no | not stated (C) |
| Hunyuan3D-2.1 | image to shape + PBR texture | 8.02 GB shape / 14.91 GB shape+PBR | Tencent Hunyuan 3D 2.1 Community | conditional + territory exclusion | no | 10 GB shape, 21 GB texture, 29 GB both (C) |
| TripoSG | image to high-res shape | 7.95 GB | MIT | yes | no | 8 GB (C) |
| TripoSG-scribble | sketch/scribble+text to shape | 4.71 GB | MIT | yes | no | not stated |
| TripoSF (VAE only) | high-res mesh VAE, not a generator | 0.72 GB | MIT | yes | no | not stated |
| Step1X-3D | image to shape (+ texture) | 7.25 GB shape / 10.85 GB with texture | Apache-2.0 | yes | no | 27 GB geo+tex, 29 GB label variant (C) |
| InstantMesh | image to mesh via Zero123++ multiview + LRM | 1.51 GB (large) / 1.25 GB (base) + Zero123++ | Apache-2.0 (code/weights; Zero123++ base is separate) | yes (check Zero123++ licence) | no | not stated; runs on 2 GPUs automatically (C) |
| Direct3D-S2 v1.1 | image to high-res sparse-volume shape | 2.87 GB (one resolution path) / 4.23 GB all | MIT | yes | no | 10 GB at 512, ~24 GB at 1024 (C) |
| PartCrafter | image to part-decomposed mesh | 3.97 GB | MIT | yes | no | not stated |
| UniRig | auto-rig (skeleton + skinning) of an existing mesh | 5.82 GB | MIT | yes | no | 8 GB generation (C) |
| Shap-E (HF diffusers repo) | text to 3D (implicit), image variant | 1.33 GB fp16 text / 1.69 GB img2img | MIT | yes | no | not stated |
| Point-E | text/image to point cloud | not verified | MIT (C) | yes (C) | n/a | not verified |
| Hi3DGen | image to high-fidelity shape via normal maps | 2.65 GB (trellis-normal) + 2.63 GB (yoso-normal) | MIT (trellis-normal); yoso-normal licence not read | likely yes (C) | no | not stated |
| Sparc3D | n/a | no HF repo found | n/a | n/a | n/a | n/a |
| Hunyuan3D-2.5 / 3.0 | n/a | no open weights found (see 4.5) | n/a | n/a | n/a | n/a |

Quantised / repackaged options are in section 9 (GGUF TRELLIS.2 about 5.7 GB q4 up to 9.1 GB q8; Stable-Fast-3D GGUF nvfp4 0.69 GB; Comfy-Org TRELLIS.2 int8 8.5 GB).

## 2. TripoSR (VAST / Stability)

| Field | Value | Status |
|---|---|---|
| Repo | `stabilityai/TripoSR` | V |
| Revision | `5b521936b01fbe1890f6f9baed0254ab6351c04a`, lastModified 2024-08-09, created 2024-02-29 | V |
| Files for inference | `model.ckpt` 1,677,246,742 B; `config.yaml` (small) | V (size given by task; repo siblings listing confirms files) |
| Total | 1.68 GB | V |
| Precision | not stated (a 1.68 GB ckpt is consistent with fp32 of ~420M params) | C |
| Does | single image to untextured / vertex-colour mesh (OBJ/GLB via script, `--bake-texture` option) | C |
| Licence | MIT (`cardData.license: mit`), not gated (`gated:false`) | V |
| Commercial | yes | V (MIT) |
| VRAM | "about 6GB VRAM for a single image input" | C (github VAST-AI-Research/TripoSR README) |
| Runtime deps | background removal via `rembg` downloads u2net (~176 MB, from memory) | C, unverified |

Sources: https://huggingface.co/api/models/stabilityai/TripoSR ; https://raw.githubusercontent.com/VAST-AI-Research/TripoSR/main/README.md

## 3. Stable Fast 3D and SPAR3D (Stability AI)

| Field | SF3D | SPAR3D |
|---|---|---|
| Repo | `stabilityai/stable-fast-3d` | `stabilityai/stable-point-aware-3d` |
| Revision | `f0c9a8ffd62cb1bbc8a7a53c9f87a0be1b6be778` (lastModified 2025-04-08, created 2024-07-17) V | `5699918cb34f55cd7d828493d2725f3038313761` (lastModified 2025-04-08, created 2024-12-28) V |
| Files | `model.safetensors` 4,024,289,892 B; `config.yaml` 2,405 B; LICENSE.md 11,726 B; sf3d.gif 2.8 MB (not needed) V | `model.safetensors` 7,326,949,440 B; `config.yaml` 3,996 B; LICENSE.md 11,716 B; spar3d.gif 7.6 MB (not needed) V |
| Total | 4.02 GB V | 7.33 GB V |
| Precision | not stated in listing | not stated in listing |
| Does | image to textured, UV-unwrapped mesh (GLB) in under a second C | image to mesh with point-cloud intermediate, editable C |
| Gated | `gated:"auto"` (form: name, email, country, org, intended use, licence checkbox) V | same V |
| Licence | `license: other`, `license_name: stabilityai-ai-community` V | same V |
| Commercial | conditional. The licence text could NOT be read (401, gated). From general knowledge of the Stability AI Community Licence: free for individuals and organisations with under US$1M annual revenue; above that an Enterprise licence is needed. C, must be re-checked against LICENSE.md after accepting | same C |
| VRAM | "default options takes about 6GB VRAM for a single image input" C | "By default, SPAR3D consumes 10.5GB of VRAM ... SPAR3D_LOW_VRAM=1 ... roughly 7GB" C |
| Runtime deps | rembg u2net (assumed, C); DINOv2 appears to be inside the 4.0 GB safetensors but this is not verified | same, not verified |

Sources: https://huggingface.co/api/models/stabilityai/stable-fast-3d (+ tree) ; https://huggingface.co/api/models/stabilityai/stable-point-aware-3d (+ tree) ; github READMEs Stability-AI/stable-fast-3d and stable-point-aware-3d. The README of SF3D says "Our model is gated at Hugging Face" (C). A user needs a HF account, to accept the licence and an access token to download.

## 4. Microsoft TRELLIS and TRELLIS.2

### 4.1 TRELLIS-image-large
Repo `microsoft/TRELLIS-image-large`, revision `25e0d31ffbebe4b5a97464dd851910efc3002d96`, lastModified 2024-12-06, MIT, not gated (V). All fp16 safetensors (names say `_fp16`, V by filename).

| File | Bytes |
|---|---|
| ckpts/ss_flow_img_dit_L_16l8_fp16.safetensors | 1,130,770,840 |
| ckpts/ss_dec_conv3d_16l8_fp16.safetensors | 147,591,972 |
| ckpts/slat_flow_img_dit_L_64l8p2_fp16.safetensors | 1,203,755,136 |
| ckpts/slat_dec_gs_swin8_B_64l8gs32_fp16.safetensors | 171,450,952 |
| ckpts/slat_dec_mesh_swin8_B_64l8m256c_fp16.safetensors | 181,903,412 |
| ckpts/slat_dec_rf_swin8_B_64l8r16_fp16.safetensors | 171,450,488 |
| ckpts/ss_enc_conv3d_16l8_fp16.safetensors (encoders, not needed for generation, C) | 119,068,016 |
| ckpts/slat_enc_swin8_B_64l8_fp16.safetensors (same) | 173,242,816 |
| Inference total (6 files above the encoders) | 3,006,922,800 = 3.01 GB |
| Whole `ckpts/` | 3,299,233,632 = 3.30 GB |

Does: image to 3D; outputs Gaussians, radiance field and mesh; GLB export with texture baking (C, README). VRAM: "NVIDIA GPU with at least 16GB of memory is necessary" (C, github microsoft/TRELLIS). Runtime dependency: DINOv2 ViT-L/14 with registers, loaded via `torch.hub` (about 1.2 GB; facebook/dinov2-large is 304,368,640 F32 params = 1.22 GB, V as param count, but the exact hub file is C); rembg.

### 4.2 TRELLIS text models
All MIT, not gated (V by tags). Each needs its own two flow models plus the three decoders and sparse-structure decoder borrowed from `TRELLIS-image-large` (pipeline.json of TRELLIS-text-xlarge points at `JeffreyXiang/TRELLIS-image-large/ckpts/...`, V; JeffreyXiang is the original upload name of the same weights, the Microsoft repo holds the same files, C). Text encoder: `openai/clip-vit-large-patch14` (V from pipeline.json; full model 427,616,846 params F32 = ~1.71 GB, derived C).

| Repo | Flow files (bytes) | + 4 decoders 672,396,824 | Total (excl. CLIP) |
|---|---|---|---|
| microsoft/TRELLIS-text-base | ss 327,736,456 + slat 372,419,896 | yes | 1,372,553,176 = 1.37 GB |
| microsoft/TRELLIS-text-large | ss 1,105,604,976 + slat 1,178,589,272 | yes | 2,956,591,072 = 2.96 GB |
| microsoft/TRELLIS-text-xlarge | ss 1,976,327,512 + slat 2,151,142,688 | yes | 4,799,867,024 = 4.80 GB |

Revisions of the text repos were not read (only trees); fetch `/api/models/<repo>` to pin. Output: Gaussians/mesh, GLB (C). The text variants are noticeably weaker than the image model (C, general knowledge); a user can alternatively chain a local text-to-image model into TRELLIS-image-large.

### 4.3 TRELLIS.2-4B
Repo `microsoft/TRELLIS.2-4B`, revision `af44b45f2e35a493886929c6d786e563ec68364d`, lastModified 2025-12-27, created 2025-12-01, MIT, not gated, 4B params (V card; params from README C). Output: shape + full PBR materials, GLB with WebP textures (C, README: "full PBR materials", `glb.export("sample.glb", extension_webp=True)`).

| File (from pipeline.json, V) | Bytes | Precision |
|---|---|---|
| ckpts/ss_flow_img_dit_1_3B_64_bf16.safetensors | 2,584,426,920 | bf16 (filename) |
| ckpts/slat_flow_img2shape_dit_1_3B_512_bf16 | 2,584,574,424 | bf16 |
| ckpts/slat_flow_img2shape_dit_1_3B_1024_bf16 | 2,584,574,424 | bf16 |
| ckpts/slat_flow_imgshape2tex_dit_1_3B_512_bf16 | 2,584,672,728 | bf16 |
| ckpts/slat_flow_imgshape2tex_dit_1_3B_1024_bf16 | 2,584,672,728 | bf16 |
| ckpts/shape_dec_next_dc_f16c32_fp16 | 948,490,494 | fp16 |
| ckpts/tex_dec_next_dc_f16c32_fp16 | 948,458,812 | fp16 |
| `microsoft/TRELLIS-image-large` ckpts/ss_dec_conv3d_16l8_fp16 (sparse-structure decoder, pulled from the older repo) | 147,591,972 | fp16 |
| Default `1024_cascade` total (all 8 above) | 14,967,462,502 = **14.97 GB** | |
| 512-only path (drop the two 1024 flows) | 9,798,215,350 = 9.80 GB | |
| Not needed for generation: shape_enc / tex_enc (708,797,208 each) | | |

Runtime dependencies (pipeline.json, V): `facebook/dinov3-vitl16-pretrain-lvd1689m` (gated "manual", licence "dinov3-license", 303,129,600 F32 params, about 1.21 GB; the Comfy-Org repack `dino_v3_vit_l.safetensors` is 1,212,559,776 B, V) and `briaai/RMBG-2.0` background removal (gated "auto", **licence CC BY-NC 4.0, non-commercial**, 220.7M F32 params = ~0.88 GB, derived; V for gating and licence). **Important:** the TRELLIS.2 weights are MIT, but the default pipeline pulls an NC-licensed background remover. A commercial user must swap in `ZhengPeng7/BiRefNet` (MIT, F16, ~0.44 GB derived; V licence) or remove backgrounds themselves. Also needs compiled CUDA extensions (flash-attn, nvdiffrast, cumesh, o-voxel, flexgemm; C from README setup line).
Claimed timings (C): 512 about 3 s, 1024 about 17 s, 1536 about 60 s on the benchmark GPU. VRAM requirement not found in the README excerpt (not verified).

## 5. Tencent Hunyuan3D

### 5.1 Licence (VERIFIED by reading `LICENSE` of tencent/Hunyuan3D-2 and tencent/Hunyuan3D-2.1)
Name: "Tencent Hunyuan 3D 2.0 / 2.1 Community License Agreement" (HF metadata `license_name: tencent-hunyuan-community`, `extra_gated_eu_disallowed: true`).
- Headline: "THIS LICENSE AGREEMENT DOES NOT APPLY IN THE EUROPEAN UNION, UNITED KINGDOM AND SOUTH KOREA AND IS EXPRESSLY LIMITED TO THE TERRITORY". "Territory" = "the worldwide territory, excluding the territory of the European Union, United Kingdom and South Korea".
- Sec 5(c): "You must not use, reproduce, modify, distribute, or display the Tencent Hunyuan 3D 2.0 Works, Output or results of the Tencent Hunyuan 3D 2.0 Works outside the Territory." So use inside the EU/UK/South Korea is unlicensed, and this covers Outputs too (the AUP item 1 says the same). Practical meaning for a Skill: do not recommend this family to a user located in the EU, UK or South Korea.
- Sec 4 (additional commercial terms): "If, on the Tencent Hunyuan 3D 2.0 version release date, the monthly active users of all products or services made available by or for Licensee is greater than 1 million monthly active users in the preceding calendar month, You must request a license from Tencent" (grant is at Tencent's sole discretion; contact hunyuan3d@tencent.com). Threshold is 1 million MAU (not 100 million). Version release dates: 2.0 = January 21, 2025; 2.1 = June 13, 2025. Commercial use below that is permitted.
- Sec 5(b): must not use the Works or any Output "to improve any other AI model" (no distillation or synthetic-data training of other models).
- Sec 3(e): if you offer a service built on it you must disclose the actual provider and state Tencent is not affiliated. AUP also bans military use, use "to make high-stakes automated decisions", and requires labelling machine-generated content published publicly.
- Sec 6(d): Tencent claims no rights in Outputs.
- Governing law Hong Kong SAR. The 2.1 licence has the same terms (adds "plans to modify ... or create Model Derivatives" to the licence-request info).
Status of commercial use: **conditional** (territory exclusion + 1M MAU + no-model-improvement + AUP). Gated: no (`gated:false`), but the card sets the EU-disallowed flag.

### 5.2 Hunyuan3D-2 (`tencent/Hunyuan3D-2`)
Revision `9cd649ba6913f7a852e3286bad86bfa9a2d83dcf`, lastModified 2025-10-17, created 2025-01-20 (V). Weights are fp16 (`model.fp16.*` filenames, V). README (GitHub) sizes: DiT 1.1B, Delight 1.3B (C).

| Component | Files | Bytes |
|---|---|---|
| Shape DiT v2-0 (std) | hunyuan3d-dit-v2-0/model.fp16.safetensors (also model.safetensors identical 4,928,151,562; plus .ckpt 4,928,568,095 duplicates) | 4,928,151,562 |
| Shape DiT turbo | hunyuan3d-dit-v2-0-turbo/model.fp16.safetensors | 4,930,777,530 |
| Shape DiT fast (guidance-distilled) | hunyuan3d-dit-v2-0-fast/model.fp16.safetensors | 4,930,777,530 |
| Shape VAE | hunyuan3d-vae-v2-0/model.fp16.safetensors | 428,455,666 |
| Shape VAE turbo | hunyuan3d-vae-v2-0-turbo/model.fp16.safetensors | 407,410,402 |
| Shape VAE with encoder | hunyuan3d-vae-v2-0-withencoder/model.fp16.safetensors | 655,539,066 |
| Delight (relighting) | text_encoder/model.safetensors 680,820,392 + unet 3,463,772,592 + vae 167,335,342 | 4,311,928,326 |
| Paint v2-0 (texture) | unet safetensors 3,662,636,472 + vae safetensors 167,335,310 + text_encoder `pytorch_model.bin` 1,361,671,895 (only a .bin exists) | 5,191,643,677 |
| Paint turbo | image_encoder 1,264,217,240 + text_encoder bin 1,361,671,895 + unet safetensors 3,722,161,032 + vae bin 334,707,217 | 6,682,757,384 |

Totals (V arithmetic): shape only (DiT v2-0 + VAE) **5.36 GB**; turbo shape 5.34 GB; shape + delight + paint **14.86 GB**. Caveat (C): the official loader uses `snapshot_download` on a subfolder, which may also fetch the `.bin` duplicates; a real first download can therefore be bigger than the minimum above (paint-v2-0 unet exists as both .bin 3,663,114,747 and .safetensors). Pass allow-patterns for `*.safetensors` + the text-encoder `.bin` to keep to the minimum.
Does: image to shape, optional texturing (shape+texture), text-to-3D only through an auxiliary text-to-image model (C: README says text goes via "HunyuanDiT" text-to-image, which is another large download; not read here). Output GLB/OBJ (C). VRAM: "6 GB VRAM for shape generation and 16 GB for shape and texture generation in total" (C; this sentence sits next to the mini section of the README, so it is the mini figure; the 2.0 standard figure was not isolated).
Compile step for texturing: `custom_rasterizer` and `differentiable_renderer` CUDA/C++ extensions (C). RealESRGAN x4plus (~67 MB, from memory, C) for texture upscaling.

### 5.3 Hunyuan3D-2mini (`tencent/Hunyuan3D-2mini`)
Revision `f90a0f7df7d5e6f71109cf333f6a95a0ae3194a6`, lastModified 2025-10-17 (V). Shape only (0.6B, C). Files: hunyuan3d-dit-v2-mini/model.fp16.safetensors 3,819,958,234; hunyuan3d-vae-v2-mini/model.fp16.safetensors 428,455,666 (total **4.25 GB**); turbo DiT 3,822,584,202 + turbo VAE 407,410,402 (4.23 GB); fast DiT 3,822,584,202 (same size as turbo). Texture comes from the 2.0 delight + paint models in `tencent/Hunyuan3D-2` (13.75 GB for mini shape + 2.0 texture, derived V). VRAM claimed 6 GB shape / 16 GB shape+texture (C, GitHub README).

### 5.4 Hunyuan3D-2mv (`tencent/Hunyuan3D-2mv`)
Revision `3a761b539b29fe4ff64714813aa9560fd66f5de0`, lastModified 2025-10-17 (V). Multi-view (front/back/left/right) to shape (1.1B, C). Files: dit-v2-mv/model.fp16.safetensors 4,928,151,562; dit-v2-mv-turbo 4,930,777,530; dit-v2-mv-fast 4,930,777,530. **The repo has no VAE** (V from tree): it needs `hunyuan3d-vae-v2-0` (428,455,666) from `tencent/Hunyuan3D-2`. Total about 5.36 GB. Texture from 2.0 paint (as above).

### 5.5 Hunyuan3D-2.1 (`tencent/Hunyuan3D-2.1`)
Revision `0b94677654c57bb9a6b6845cd7b704ccf551d327`, lastModified 2025-10-17, created 2025-06-13 (V). Licence link on the card points at the GitHub LICENSE (V), same terms as 5.1.
| Component | File | Bytes | Precision |
|---|---|---|---|
| Shape DiT | hunyuan3d-dit-v2-1/model.fp16.ckpt (pickle, not safetensors) | 7,366,389,768 | fp16 |
| Shape VAE | hunyuan3d-vae-v2-1/model.fp16.ckpt | 655,648,152 | fp16 |
| PBR paint | paintpbr-v2-1: image_encoder/model.safetensors 1,264,217,240; text_encoder/pytorch_model.bin 1,361,671,895; unet/diffusion_pytorch_model.bin 3,925,293,863; vae/diffusion_pytorch_model.bin 334,707,217 | 6,885,890,215 | mixed |
Totals: shape **8.02 GB**; shape + PBR texture **14.91 GB** (V arithmetic). The `.ckpt` and `.bin` files are pickles: loading them executes arbitrary code risk, relevant for a security-minded Skill (C general knowledge; the repo has only these formats for 2.1). Safetensors repacks exist: Comfy-Org/Hunyuan-3D-2.1 `hunyuan_3d_v2.1.safetensors` 7,365,943,290 B (V, shape DiT; licence tag "other"; the repo is not the official one) and community repos (see 9). VRAM claimed: "10 GB VRAM for shape generation, 21GB for texture generation and 29GB for shape and texture generation in total" (C, GitHub README). Does: image to shape + PBR (albedo, metallic-roughness) textures, GLB/OBJ (C).

### 5.6 Other Tencent releases found
`tencent/Hunyuan3D-1` (2024; licence other), `tencent/Hunyuan3D-Omni` (control inputs: point cloud, voxel, bbox, skeleton; licence other), `tencent/Hunyuan3D-Part` (part segmentation/generation; no licence field on listing). Sizes not read. All Tencent-licensed; assume same territory restriction (C).

### 5.7 Hunyuan3D 2.5 and 3.0
No open-weights repo found: `https://huggingface.co/api/models/tencent/Hunyuan3D-2.5` returns 401/not found (V, the HF "not found" behaviour), `search=hunyuan3d` on HF lists no 2.5/3.0 under `tencent/` (V). The GitHub README only says "Release the system technical report of Hunyuan3D 2.5" (June 23, 2025) and 2.1 as the "fully open-sourced" release (C). A third-party page lists "Hunyuan 3D 3.0" as a hosted model (C). Conclusion: 2.5 and 3.0 are hosted/API only as of 2026-11-28; the newest local Tencent shape+PBR model is 2.1.

## 6. VAST-AI: TripoSG, TripoSF, scribble, UniRig

All MIT, not gated (V). 
| Repo | Revision (V) | lastModified | Files needed (bytes) | Total |
|---|---|---|---|---|
| VAST-AI/TripoSG | `2c1c516d22d58db486a058d98d31bb6177344e06` | 2025-03-28 | transformer/diffusion_pytorch_model.safetensors 5,758,280,104; vae/... 970,685,468; image_encoder_dinov2/model.safetensors 1,217,522,888 | 7,946,488,460 = **7.95 GB** |
| VAST-AI/TripoSG-scribble | `e70b06bad2dece5b6a359aa8cd12f538cabd7095` | 2025-04-17 | transformer 3,363,897,912; vae 485,361,378; image_encoder_dinov2 608,785,376; text_encoder 247,323,896 | 4,705,368,562 = **4.71 GB** |
| VAST-AI/TripoSF | `b2b9757572417d34767d88b36a81c43153f0b818` | 2025-04-01 | vae/pretrained_TripoSFVAE_256i1024o.safetensors 715,361,228 (plus sample .obj files 187 MB, not needed) | **0.72 GB**; this is a VAE (mesh reconstruction/super-res), not an image-to-3D generator (C from tags and lack of a DiT) |
| VAST-AI/UniRig | `36842e2b5947e9e60f89275b83208c8e74071c63` | 2025-08-01 | skeleton/articulation-xl_quantization_256/model.ckpt 1,439,617,174; skin/articulation-xl/model.ckpt 4,375,464,854 (skeleton/rignet/model.ckpt 621,660,032 is an alternate; data/ dirs are training data, 4.9 GB + 164 MB, not needed) | 5,815,082,028 = **5.82 GB** |
Precision of TripoSG: fp32 likely (5.76 GB transformer file; not stated, C). TripoSG VRAM: "CUDA-enabled GPU with at least 8GB VRAM" (C, README). TripoSG background removal uses `briaai/RMBG-1.4` into `pretrained_weights/RMBG-1.4` (C, README snippet); RMBG-1.4 is non-commercial (C, general knowledge, not read here; RMBG-2.0 NC is V). UniRig: inputs .obj/.fbx/.glb/.vrm (C); VRAM 8 GB for generation (C); training needs 60 GB (C); needs Blender for export (C, not read). Other VAST repos seen in listing: MIDI-3D (Apache-2.0, multi-object scene), HoloPart (MIT), DetailGen3D (MIT), TriplaneGaussian (Apache-2.0), SkinTokens, AniGen, TripoSplat, LegoACE; sizes not read.
TripoSG outputs: shape mesh (GLB/OBJ via scripts) (C).

## 7. StepFun Step1X-3D (`stepfun-ai/Step1X-3D`)
Revision `bf7084495b3a72222f36549b7942948aa4d9daa7`, lastModified 2025-05-13, created 2025-05-11; Apache-2.0; not gated (V). Files (V):
- Geometry-1300m: transformer 5,265,243,816; vae 766,401,652; visual_encoder 1,217,544,216 = 7,249,189,684.
- Geometry-Label-1300m (label-conditioned variant): transformer 5,086,980,952; vae 766,401,652; visual_encoder 2,928,089,212; label_encoder 33,104 = 8,781,504,920.
- Texture: `Step1X-3D-Texture/step1x-3d-ig2v.safetensors` 3,602,537,816.
Totals: geometry only **7.25 GB**; geometry + texture **10.85 GB** (V arithmetic; plus extra runtime models, e.g. a multi-view/ControlNet SDXL base the texture stage downloads; not verified and probably multi-GB). VRAM: "Geometry-1300m + Texture 27G; Geometry-Label-1300m + Texture 29G; 152 seconds for 50 steps" (C, README table). Output GLB (C, README snippet exports textured_mesh.glb). Precision not stated.

## 8. InstantMesh (`TencentARC/InstantMesh`) plus Zero123++
Revision `b785b4ecfb6636ef34a08c748f96f6a5686244d0`, lastModified 2024-04-11; Apache-2.0; not gated (V). Files (V): `instant_mesh_large.ckpt` 1,514,818,077; `instant_mesh_base.ckpt` 1,253,574,354; `instant_nerf_large.ckpt` 1,514,088,389; `instant_nerf_base.ckpt` 1,253,151,890; `diffusion_pytorch_model.bin` 1,732,056,502 (the fine-tuned Zero123++ UNet, C).
Needs the Zero123++ base pipeline `sudo-ai/zero123plus-v1.2` (V tree): unet 3,463,726,504; text_encoder 680,820,392; vae 167,335,342; vision_encoder 1,264,217,240 = 5.58 GB (the custom UNet above replaces the base UNet, so the real total is about 8.8 GB for large-mesh, upper bound; V arithmetic 8,822,974,057). Licence of sudo-ai/zero123plus-v1.2 not read (C: Apache-2.0 from memory). Output: `.obj` with vertex colours, optional texture map (`--export_texmap`) (C, README). Runs on 2 GPUs automatically if available (C). VRAM figure not stated in README (not verified).

## 9. Direct3D-S2, PartCrafter, Hi3DGen, Sparc3D
- `wushuang98/Direct3D-S2`: revision `5289882b0f22e7ba377ddd4e82bd378eb82deb89`, lastModified 2026-11-19; MIT; not gated (V). Folder `direct3d-s2-v-1-1/` (V): model_dense.ckpt 1,505,767,932; model_sparse_512.ckpt 1,094,546,234; model_sparse_1024.ckpt 1,094,546,938; model_refiner.ckpt 269,562,302; model_refiner_1024.ckpt 269,498,584 (total 4.23 GB; one resolution path about 2.87 GB). v-1-0 duplicates dense/refiner with slightly larger sparse files (1,116 MB). Claimed (C): "512 resolution requires at least 10GB of VRAM, and 1024 resolution needs around 24GB". Output mesh (C). The card is on HF; source repo `DreamTechAI/Direct3D-S2`.
- `wgsxm/PartCrafter`: revision `69a0ffc1dad5e48e7e5ed91c0609f2b1276eb31f`, lastModified 2025-07-12; MIT; not gated (V). transformer 2,879,298,752 + vae 485,361,378 + image_encoder_dinov2 608,785,376 = 3,973,445,506 (**3.97 GB**). Also `wgsxm/PartCrafter-Scene` (not sized). Does: image to several separate part meshes (C).
- Hi3DGen: no dedicated weights repo found (`search=hi3dgen` returns only an unrelated user repo). The Hi3DGen project builds on the Stable-X repos: `Stable-X/trellis-normal-v0-1` (MIT, V tags; ckpts total computed: ss_flow_normal 1,119,525,912 + slat_flow_normal 1,200,919,136 + slat_dec_mesh 181,903,412 + ss_dec 147,591,972 = 2,649,940,432 = 2.65 GB, V) and `Stable-X/yoso-normal-v1-8-1` (normal estimator: controlnet fp16 728,496,840 + unet fp16 1,731,904,736 + vae fp16 167,335,342 = 2,627,736,918 = 2.63 GB, V; licence not read). Which exact files the Hi3DGen pipeline loads is not verified (C).
- Sparc3D: not found on Hugging Face (`search=sparc3d` returns `[]`, V). Treat as no open weights.

## 10. OpenAI Shap-E and Point-E
- Shap-E on HF (diffusers): `openai/shap-e` revision `7bd337afdea1c17842e1c3cc45c4e268356dba40`, lastModified 2023-12-11, MIT, not gated, pipeline_tag text-to-3d (V). fp16 files: prior 631,435,880; renderer (renderer/ fp16) 452,597,858; text_encoder fp16 247,324,608 = 1,331,358,346 (**1.33 GB**); fp32 `.bin` alternative: prior 1,262,937,295 + renderer 905,200,536 + text_encoder bin 494,664,885 = 2.66 GB. `shap_e_renderer/` is a legacy duplicate 905,233,202 (V). Image variant `openai/shap-e-img2img`: image_encoder fp16 606,409,288 + prior fp16 631,964,448 + renderer fp16 452,597,858 = 1,690,971,594 (**1.69 GB**, V). Output: implicit NeRF/STF decodable to meshes (PLY/OBJ) (C). Quality is far below 2025-era models (C).
- Original (non-diffusers) Shap-E weights are downloaded from `openaipublic.azureedge.net` by the github code (C); sizes there not read. The GitHub README yielded no download-size or licence sentence in my extraction (empty answer), so the claimed size for the original checkpoints is unverified. Point-E: not researched beyond noting it uses openaipublic.azureedge.net checkpoints and MIT code (C, from memory; unverified here).

## 11. Quantised / repackaged versions (V listings; check licences)
| Repo | What | Files (bytes) | Total | Licence (V field) |
|---|---|---|---|---|
| `LocalAI-io/TRELLIS.2-4B-GGUF` rev `8d55d0a0fe41c6328c1e8d8c1b3efd235defdaa0`, lastModified 2026-07-16 | TRELLIS.2 f16 GGUF for `trellis2cpp` (CUDA-free C++ ggml port) | ss_flow 2,615,168,864; shape_dec 948,745,408; shape_enc 709,034,048; slat_flow(512) 2,615,319,424; slat_flow_1024 2,615,319,424; tex_dec 948,713,856; tex_slat_flow_512 2,615,421,184; tex_slat_flow_1024 2,615,421,184 | all 8 = 15.68 GB; without shape_enc = 14.97 GB; DINOv3 (`LocalAI-io/dinov3-vitl16-pretrain-lvd1689m-GGUF`) and ss decoder (`LocalAI-io/TRELLIS-image-large-GGUF`) are separate repos, sizes not read | MIT (V card, inherited from TRELLIS.2) |
| `ilintar/trellis2-gguf` rev `a57397bd3d351599d9729fc144b3f87c3f87d65b`, lastModified 2026-07-27 | TRELLIS.2 GGUF for `pwilkin/trellis.cpp` (C++/GGML, CUDA + Vulkan) and Lemonade; folders `q4/`, `q8/`, root f16-like | **q4** full pipeline incl. dinov3 172,662,976 and birefnet 882,749,024: 6,546,263,488 = **6.55 GB** (5.66 GB without birefnet). **q8** incl. dinov3 323,657,920: 9,997,159,776 = **10.00 GB** (9.11 GB without birefnet). Root files (shape_flow_512/1024 2,586,636,032 each etc.) = 14.98 GB (looks like f16) | `license: other`, README says "see the source model" (V); the README names the source as TRELLIS-image-large, which conflicts with the TRELLIS.2 file set. Quality loss of q4/q8 not documented (not verified). `birefnet.gguf` provenance (BiRefNet MIT vs RMBG-2.0 NC) not stated |
| `gguf-org/stable-fast-3d-gguf` | Stable Fast 3D | stable-fast-3d-f16.gguf 2,014,226,304 (**2.01 GB**); stable-fast-3d-nvfp4.gguf 687,464,032 (**0.69 GB**) | no licence declared on the listing; it is a derivative of a gated Stability-Community model so the Community licence presumably applies (C) |
| `Comfy-Org/TRELLIS.2` | ComfyUI-native TRELLIS.2 | diffusion_models/trellis_2_bf16.safetensors 10,338,297,616; trellis_2_int8_convrot.safetensors 5,253,048,192; vae/trellis_2_shape_vae_bf16 1,095,844,024; vae/trellis_2_texture_vae_bf16 948,461,364; clip_vision/dino_v3_vit_l 1,212,559,776 | bf16 full 13.60 GB; int8 full 8.51 GB (V arithmetic) | `license:mit` tag in search (V); card details not read |
| `Comfy-Org/Hunyuan-3D-2.0` | ComfyUI repack | split_files: hunyuan3d-dit-v2_fp16.safetensors 4,928,151,562; dit-v2-mv 4,928,151,562; dit-v2-mv-turbo 4,930,777,530 (shape only; has LICENSE, NOTICE) | 4.93 GB per model | Tencent community (tag `other`, V) |
| `Comfy-Org/Hunyuan-3D-2.1` | ComfyUI repack | hunyuan_3d_v2.1.safetensors 7,365,943,290 (shape DiT only) | 7.37 GB | Tencent community (tag `other`) |
| Others found by search (not sized or licence-read): `Kijai/Hunyuan3D-2_safetensors`, `niknah/Hunyuan3D-2.1-safetensors`, `moonbox-dev/Hunyuan3D-2.1-ONNX`, `xocialize/trellis2-mlx`, `dgrauet/hunyuan3d-2.1-mlx`, `AgenticVibes/hunyuan3d-2.1-mlx`, `ddalcu/Hunyuan3D-2.1-MLX-Serve-8bit`, `zimengxiong/hunyuan3d-mlx-*` (Apple MLX), `raven38/pixal3d-*` (GGUF of Pixal3D, TencentARC/Pixal3D), `Asher-1/SAM_3D_OBJECTS_GGUF`, `LocalAI-io/sam-3d-body-dinov3-GGUF`, `Qtn-Cls/LocalMeshEngine` | | | |

No GGUF found for Hunyuan3D, TripoSG, Step1X-3D (searches `hunyuan3d` and `gguf 3d` returned none, V on those queries; a different spelling might still exist). Popular repackage families therefore exist only for TRELLIS.2, Stable Fast 3D, Pixal3D and SAM-3D.

## 12. Dependency weights summary
| Dependency | Used by | Size | Licence | Status |
|---|---|---|---|---|
| DINOv3 ViT-L/16 (`facebook/dinov3-vitl16-pretrain-lvd1689m`) | TRELLIS.2 | ~1.21 GB (Comfy copy 1,212,559,776 B V) | Meta "dinov3-license", gated manual (V) | V |
| RMBG-2.0 (`briaai/RMBG-2.0`) | TRELLIS.2 default background removal | ~0.88 GB (220,700,242 params F32, derived) | CC BY-NC 4.0 non-commercial, gated auto (V) | V |
| BiRefNet (`ZhengPeng7/BiRefNet`) | alternative remover; also in GGUF set | ~0.44 GB (220.7M F16, derived) | MIT, not gated (V) | V |
| DINOv2 ViT-L/14 | TRELLIS image, TripoSG (inside its repo), PartCrafter (inside repo) | 1.22 GB (304,368,640 F32 params) | Apache-2.0 (C) | partial |
| CLIP ViT-L/14 text encoder (`openai/clip-vit-large-patch14`) | TRELLIS text | ~1.71 GB full model (427.6M F32 params; the text tower alone is smaller) | MIT (C) | partial |
| Zero123++ v1.2 (`sudo-ai/zero123plus-v1.2`) | InstantMesh | 5.58 GB (V) | not read | V sizes |
| rembg u2net | TripoSR, SF3D, InstantMesh | ~176 MB from github release (from memory) | Apache-2.0 | C |
| RealESRGAN x4plus | Hunyuan3D texture | ~67 MB | BSD-3 | C, from memory |
| HunyuanDiT or other text-to-image model | Hunyuan3D text-to-3D path | multi-GB | n/a | not verified |

## 13. Things not verified
1. Stability AI Community licence text (SF3D/SPAR3D): HF returns 401 for LICENSE.md. The US$1M revenue condition is C. Re-check after login or via stability.ai's public licence page.
2. VRAM figures are all C (READMEs). The Hunyuan3D-2 standard (non-mini) figure was not isolated; TRELLIS.2 README gave no VRAM sentence in the extraction.
3. Precision (fp32/bf16/fp16) is only certain where the filename says so (TRELLIS, TRELLIS.2, Hunyuan fp16 files). TripoSR, SF3D, SPAR3D, TripoSG, Step1X-3D, Direct3D-S2, PartCrafter, UniRig not stated.
4. Revisions of TRELLIS-text-* repos, Step1X etc. were fetched only where listed; text repos' sha not read. Revisions in this file are as of 2026-11-28 and move on every push.
5. Point-E and original Shap-E checkpoint sizes (openaipublic blob) not verified; Hi3DGen exact file set; Sparc3D has no HF weights; yoso-normal licence unread; Zero123++ licence unread; ilintar GGUF licence and birefnet provenance unclear.
6. Runtime-downloaded extras (rembg models, RealESRGAN, Step1X texture extras, Hunyuan text-to-image) sizes are from memory or unknown.
7. Hunyuan "first download may fetch both .bin and .safetensors duplicates" is an inference from how the loaders are typically written (C).
8. Licence text of Comfy-Org repacks and community forks not read; forks often drop the NOTICE file the Tencent licence requires.

## 14. Sources read
HF API (Firecrawl): /api/models/stabilityai/{TripoSR,stable-fast-3d,stable-point-aware-3d}; microsoft/{TRELLIS-image-large,TRELLIS-text-base,-large,-xlarge,TRELLIS.2-4B}; tencent/{Hunyuan3D-2,2mini,2mv,2.1}; VAST-AI/{TripoSG,TripoSG-scribble,TripoSF,UniRig}; stepfun-ai/Step1X-3D; TencentARC/InstantMesh; wushuang98/Direct3D-S2; wgsxm/PartCrafter; openai/{shap-e,shap-e-img2img}; sudo-ai/zero123plus-v1.2; Stable-X/{trellis-normal-v0-1,yoso-normal-v1-8-1}; LocalAI-io/TRELLIS.2-4B-GGUF; ilintar/trellis2-gguf; gguf-org/stable-fast-3d-gguf; Comfy-Org/{Hunyuan-3D-2.0,Hunyuan-3D-2.1,TRELLIS.2}; briaai/RMBG-2.0; facebook/dinov3-vitl16-pretrain-lvd1689m; ZhengPeng7/BiRefNet; openai/clip-vit-large-patch14; facebook/dinov2-large; search queries trellis, hunyuan3d, partcrafter, hi3dgen, sparc3d, shap-e, "gguf 3d", pipeline_tag=image-to-3d by downloads, author=VAST-AI. Licence files: tencent/Hunyuan3D-2 LICENSE, tencent/Hunyuan3D-2.1 LICENSE. Raw: microsoft/TRELLIS-text-xlarge pipeline.json, microsoft/TRELLIS.2-4B pipeline.json, ilintar and LocalAI GGUF READMEs. GitHub READMEs (query extraction): Tencent-Hunyuan/Hunyuan3D-2 and -2.1, microsoft/TRELLIS and TRELLIS.2, Stability-AI/stable-fast-3d and stable-point-aware-3d, VAST-AI-Research/TripoSG, TripoSR, UniRig, stepfun-ai/Step1X-3D, DreamTechAI/Direct3D-S2, TencentARC/InstantMesh.
