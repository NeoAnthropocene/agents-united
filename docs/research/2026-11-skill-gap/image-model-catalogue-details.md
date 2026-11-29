# Image model catalogue, per-family details (snapshot of stable-diffusion.cpp `docs/models/` @ `fb226da`, 2026-11-28)

The working notes behind [image-model-catalogue.md](image-model-catalogue.md): components, repos, revision shas, file sizes in bytes per quantization, SHA-256 values for the likely picks, licence quotes and evidence status for every family. Written by three research workers from sd.cpp's guides and Hugging Face listings read through Firecrawl. **V** or **VERIFIED** = read in a listing, licence file or source; **C** or **CLAIMED** = model card, README, search excerpt or third party. Nothing was installed or run.

Part A: Anima, Boogu, Chroma, Chroma1-Radiance, ERNIE, Fibo 2.0, HiDream-O1, Ideogram 4, Iris-3B, Krea 2, Lens, LLaDA-Image, ADetailer, IP-Adapter.
Part B: LongCat, Mage-Flow, Ming-Image, MiniMax-H3-Image, P-H3-Image, MiniT2I, MOSS-Image, Ovis-Image, PiD, Z-Image L2P, SeFi-Image, SenseNova U1.5, PhotoMaker, PuLID-Flux.
Part C: SD 1.x/2.x/SDXL and Turbo, distilled SD, SD3/3.5, PixArt, FLUX.1, Kontext, FLUX.2, FLUX.3, Qwen-Image, Qwen-Image 2.1, Qwen-Image-Edit, Z-Image, ESRGAN/MoSR, SeedVR2, TAESD, LCM.

Correction applied by the lead: the sd.cpp Z-Image guide uses **8 steps** for Z-Image Turbo (Part C says 9).

---

# Part A
## Shared components used by several families (all V from listings unless noted)
- FLUX.2 VAE: Comfy-Org/ERNIE-Image vae/flux2-vae.safetensors 336,213,556 (d64f3a68e1cc4f9f4e29b6e0da38a0204fe9a49f2d4053f0ec1fa1ca02f9c4b5); Comfy-Org/Fibo-2.0 vae/flux2-vae.safetensors 336,211,292 (868fe7b343cc8f3a19dbcfcafbc3d5f888802be3f89bd81b65b3621a066ce8f3); same file as BFL ae (guide links black-forest-labs/FLUX.2-dev, gated). Use ~0.336 GB.
- FLUX.1 VAE ae.safetensors 335,304,388 (sha masked in earlier notes; guide links black-forest-labs/FLUX.1-dev).
- Qwen-Image VAE: circlestone-labs/Anima split_files/vae/qwen_image_vae.safetensors 253,806,246 (a70580f0213e67967ee9c95f05bb400e8fb08307e017a924bf3441223e023d1f).
- Wan2.1 VAE: Comfy-Org/Wan_2.1_ComfyUI_repackaged split_files/vae/wan_2.1_vae.safetensors 253,815,318 (2fc39d31359a4b0a64f55876d8ff7fa8d780956ae2cb13463b0223e15148976b).
- Qwen3-VL-8B-Instruct GGUF (Qwen/Qwen3-VL-8B-Instruct-GGUF, from models-large.md, V there): Q4_K_M 5,027,784,800 (67d1659b...e9e2) | Q8_0 8,709,519,456 (0d264b39...adb0) | F16 16,388,044,896 | mmproj-F16 1,159,029,824 (ca524100...9d38) | mmproj-Q8_0 752,289,728. Guide actually links unsloth/Qwen3-VL-8B-Instruct-GGUF (not fetched; sizes expected equal).
- Qwen3-VL-4B-Instruct GGUF (Qwen/Qwen3-VL-4B-Instruct-GGUF, V): F16 8,051,286,144 (4a6fb1ed053e162887bfc372bd7ffaaa9b8e4049ac6e9b9398ae7277162ec761) | Q4_K_M 2,497,281,664 (66358cb18bb6b3b1b6675aa412c7a88ef01d228f481184d13668e5201c730a0a) | Q8_0 4,280,406,144 (054721f478bc5fa6beffb7f38eae575d45298f88cbb8d2f83ef675a727863eb1) | mmproj-F16 836,180,256 (256f3a43...5331) | mmproj-Q8_0 453,974,304 (30ba2c7d...bd06d). Only these 3 LLM quants exist.
- T5-XXL (city96/t5-v1_1-xxl-encoder-gguf, from models-large.md): Q4_K_M 2,896,123,072 | Q8_0 5,061,584,064 | fp8_e4m3fn (comfyanonymous) 4,893,934,904 (7d330da4...514f09) | fp16 9,787,841,024 (6e480b09...167635).

---

### Anima (guide: docs/models/anima.md)
- Tasks: txt2img (recipe `anima`); edit via community editing LoRA + reference images (recipe `anima-edit`, LoRA not bundled, not auto-loaded). DGL: txt2img example only.
- Params: ~2.1B DiT (bf16 file 4,182,218,360 B / 2); hub name hints "2.9B" for whole stack (CLAIMED). Architecture: finetune of NVIDIA Cosmos-Predict2-2B-Text2Image (hub base_model tag, V), Qwen3-0.6B-Base text encoder, Qwen-Image VAE.
- sd.cpp recipe id(s): `anima`, `anima-edit`.
- Defaults: euler, cfg 4 (recipe) / 6.0 (guide CLI example), steps 20, 1024x1024, flow_shift feature; anima-edit adds scheduler `discrete`. Guide example uses `--offload-to-cpu`.
- Components:
  - diffusion_model: Bedovyy/Anima-GGUF (V): anima-preview3-base Q4_K_M 1,421,648,000 (31866c1b89984cf5c001866661639212da9e0dc576eb3ee3f758984ccf2806dc) | Q5_K_S 1,499,570,304 | Q5_K_M 1,592,877,184 | Q6_K 1,774,808,192 | Q8_0 2,276,712,576 (8ceef6a28e3fcf1bce5eff1d61858b69afcb709cc90f43c4d6d20bdf470d7546). Older checkpoints, same repo: anima-preview Q3_K_L 1,146,410,112 | Q4_0 1,272,635,520 | Q4_K_S 1,306,321,024 | Q4_K_M 1,421,648,000 (219ff28288177b526ec3197309045ab0c11ede88ed7d6f6a27d0148033a8de00) | Q8_0 2,276,712,576 (e6c1189ea99155c734ad505d14d8be4196d460d90c697ed39e0edb8b65d78d93); anima-preview2 Q4_K_M 1,421,648,000 (fe1bd4b0d2388ba5091e779c4105b5e6e3113c5136edc462414742d266ca0fb4) | Q8_0 2,276,712,576 (1168127781056183d12e753c3582feac181ffee8c9e3e6d97f9932542f1e6f3f). Repo has no bf16 GGUF; Q2 absent.
  - diffusion_model (safetensors): circlestone-labs/Anima @ 6e0b2da2112573380abfb6a1435a60a994b254f2 split_files/diffusion_models/: anima-preview3-base 4,182,218,360; anima-base-v1.0 4,182,218,328 (bd43b7cf...006e); anima-aesthetic-v1.1 4,182,230,656 (3c186838...c082); anima-turbo-v1.1 4,182,230,656 (fba11953...7eb) ; anima-turbo-v1.0 (a089844f? oid c0b90503...2174). Newer v1.x releases exist only as safetensors (GGUF covers up to preview3-base).
  - Anima2 GGUF: JusteLeo/Anima2-GGUF (V): anima-preview2 q3_K_M 927,878,144 | q4_0 1,203,099,008 (01fa891a...b0cb) | q4_K_M 1,203,118,464 (6874d807...ea6ef) | q5_0 1,462,148,864 | q5_K 1,462,168,320 | q6_K 1,737,409,248 | q8_0 2,239,306,368 (2d22b011...ade56). Smaller than Bedovyy quants.
  - llm: Qwen3-0.6B-Base: split_files/text_encoders/qwen_3_06b_base.safetensors 1,192,135,096 (cd2a5120...3eba); GGUF mradermacher/Qwen3-0.6B-Base-GGUF (V): Q2_K 296,238,272 | Q3_K_M 347,126,976 | Q4_K_S 383,270,080 | Q4_K_M 396,704,960 (1c728e4fe4abb28cde33b59cd66396e62b2ef755f53db44cdb54e9655b863782) | Q5_K_M 444,415,168 | Q6_K 495,107,264 | Q8_0 639,447,232 (4b088f1793f6cba9f0c2f77ab835ef6734f205c2159168698c6e1a51b7df168a) | f16 1,198,182,592.
  - vae: Qwen-Image VAE 253,806,246 (above). tae optional.
- CPU set: preview3-base Q4_K_M 1,421,648,000 + Qwen3-0.6B Q4_K_M 396,704,960 + VAE 253,806,246 = 2,072,159,206 B (2.07 GB; Anima2 q4_K_M 1,203,118,464 variant -> 1.85 GB). GPU set: Q8_0 2,276,712,576 + Q8_0 639,447,232 + 253,806,246 = 3,169,966,054 B (3.17 GB).
- Licence: circlestone-labs-non-commercial-license (hub licence "other", LICENSE.md in repo; gated: no). Class: NON-COMMERCIAL. V quote: "The CircleStone Models are freely available for your non-commercial and non-production use..."; "use (a) for revenue-generating activity, (b) in direct interactions with or that has impact on third-party end users, or (c) to train, fine tune, or distill other models for commercial use ... is not a Non-Commercial Purpose." Commercial needs a licence from the company (fee/revenue share possible). Base model Cosmos-Predict2 carries NVIDIA terms (not checked).
- Memory/speed: none stated in guide. Tiny model; very CPU-friendly.
- Evidence: VERIFIED listing/licence: https://huggingface.co/api/models/circlestone-labs/Anima, .../tree/main/split_files, https://huggingface.co/api/models/Bedovyy/Anima-GGUF/tree/main, https://huggingface.co/api/models/JusteLeo/Anima2-GGUF/tree/main, https://huggingface.co/circlestone-labs/Anima/raw/main/LICENSE.md. "Anima-2.9B" param claim is from space names only (CLAIMED).
- Notes/risks: GGUFs are community (Bedovyy, JusteLeo). Newest checkpoints (aesthetic v1.x, turbo v1.x) have no GGUF in listed repos; turbo steps not documented in sd.cpp (a "4step" demo space exists, CLAIMED). Anima2 = preview2 in JusteLeo repo.

### Boogu Image (guide: docs/models/boogu_image.md)
- Tasks: txt2img (Base), reference-image edit (Edit). Repo also lists Turbo and Edit-Turbo checkpoints (not in sd.cpp recipes).
- Params: 10,292,556,288 total (hub safetensors total of Boogu-Image-0.1-Base, includes the Qwen3-VL "mllm" folder; transformer alone ~10.3B by fp8 file size 10.3 GB, CLAIMED derivation). Architecture: Boogu DiT, FLUX.1 VAE, Qwen3-VL-8B text/vision encoder.
- Recipe ids: `boogu-image` (defaults euler, cfg 4, steps 20, 1024x1024, flow_shift), `boogu-image-edit` (cfg 5, steps 20, img_cfg 1, ref images, llm_vision).
- Components:
  - diffusion_model: Comfy-Org/Boogu-Image diffusion_models/ (V): boogu_image_base_bf16 20,585,228,872 (d7db0185063a1a7b1a26c01678fbb08c3484baf959a476707e08fe47a522b45d) | base_fp8_scaled 10,313,835,784 (8171b1b591e294ee2898572145e65789bb51d4fbda826ad75f9d1590b43900fe) | base_nvfp4 5,834,379,760 | edit_bf16 20,585,228,840 (6374c9d1...e3b1) | edit_fp8_scaled 10,313,835,784 (1b9da944...8575) | edit_int8_convrot 11,370,550,632 | edit_nvfp4 5,834,379,760 | turbo_bf16 / turbo_fp8_scaled / hotfix variants (same sizes). NO GGUF diffusion model is listed by the guide; fp8_scaled / int8_convrot / nvfp4 loading in sd.cpp is not documented for Boogu (only bf16 shown) = CLAIMED/unknown.
  - llm: Qwen3-VL-8B-Instruct GGUF (Q4_K_M 5,027,784,800 / Q8_0 8,709,519,456, see shared). Comfy copy text_encoders/qwen3vl_8b_fp8_scaled.safetensors 10,588,637,512 (4ba424cf...6bcd).
  - llm_vision (edit only): mmproj-Qwen3VL-8B-Instruct-F16.gguf (~1.16 GB, guide names unsloth file, not fetched).
  - vae: FLUX.1 ae.safetensors; Comfy copy vae/flux1_vae_bf16.safetensors 167,664,710 (0c0c8ac49850d6bd174107d4001685f4f6c876768a1c84dde751f2aed69f46ce). Guide example uses `ae.sft`.
- CPU set (smallest sensible): fp8_scaled 10,313,835,784 + Qwen3-VL-8B Q4_K_M 5,027,784,800 + VAE 167,664,710 = 15,509,285,294 B (15.5 GB) [loadability of fp8_scaled in sd.cpp CLAIMED; guaranteed-documented bf16 set = 20,585,228,872 + 5,027,784,800 + 167,664,710 = 25.78 GB]. GPU set: bf16 20,585,228,872 + Q8_0 8,709,519,456 + 167,664,710 = 29.46 GB.
- Licence: Apache-2.0 (hub tag license:apache-2.0 on Boogu/Boogu-Image-0.1-Base; no LICENSE file in listing; gated: no). Class: yes (commercial OK), CLAIMED from tag only. Qwen3-VL is Apache-2.0 (not read).
- Memory/speed: none stated; guide examples use `--offload-to-cpu`.
- Evidence: VERIFIED listing https://huggingface.co/api/models/Comfy-Org/Boogu-Image/tree/main?recursive=true ; hub card https://huggingface.co/api/models/Boogu/Boogu-Image-0.1-Base (sha 334ad7e5c6343d33308b306127e047b133e86926).
- Notes/risks: "0.1" version => early release. Biggest practical limitation: no quantised diffusion GGUF, so a 10B DiT only fits 16 GB class machines via fp8 (if supported) or needs `sd-cli -M convert --type q4_0/q8_0` locally (generic converter exists, same as Chroma guide; not verified for Boogu). Edit needs mmproj.

### Chroma (guide: docs/models/chroma.md)
- Tasks: txt2img only.
- Params: 8,899,983,424 (V, hub safetensors total of lodestones/Chroma1-HD). Architecture: Flux-schnell derivative (FLUX.1 VAE, T5-XXL only, no CLIP-L), uses `--model-args chroma_use_dit_mask=false` in guide example.
- Recipe id: `chroma` (model_url lodestones/Chroma1-HD). Defaults: euler, cfg 3 (recipe) / 4.0 (guide CLI), steps 20, 1024x1024, features flow_shift + slg. Guide: `--clip-on-cpu`.
- Components:
  - diffusion_model: silveroxides/Chroma1-HD-GGUF (V; guide links silveroxides/Chroma-GGUF, the older set): BF16 17,804,202,144 (f2b6c62f...ffd27) | Q2_K 3,414,855,840 (7cb8e4c3...4d74) | Q4_0 5,432,053,920 (1aa9f3c059a415320bb9b8b6231ea14e118df26653b5bb937c92e00cf0cc127e) | Q4_K_S 5,432,053,920 (4443db48850a45bb7f163a0582ea0e9f9d449db1aa56632c8572515e8e83acc8) | Q4_K_M 5,566,533,792 (086f561e371d442b82b2c3689149da75046754c62a35293932cda397fc2bf9d2) | Q8_0 9,735,409,824 (8c8d66177bfc584573dd21584399ebc1f00bde60acbbc48ac3cc8f58f10c6094). (models-large.md also lists Q3_K_S 4,288,975,008, Q5/Q6 sizes.) Safetensors: lodestones/Chroma1-HD @ 0e0c60ece1e82b17cb7f77342d765ba5024c40c0.
  - t5xxl: see shared (Q4_K_M 2,896,123,072; fp8 4,893,934,904; fp16 9,787,841,024 as in guide).
  - vae: FLUX.1 ae.safetensors 335,304,388.
- CPU set: Q4_K_S 5,432,053,920 + T5 Q4_K_M 2,896,123,072 + VAE 335,304,388 = 8,663,481,380 B (8.66 GB). GPU set: Q8_0 9,735,409,824 + T5 fp8 4,893,934,904 + 335,304,388 = 14,964,649,116 B (14.96 GB).
- Licence: Apache-2.0 (hub tag + card on lodestones/Chroma1-HD, gated: no). Class: yes. Evidence V (hub API), LICENSE text not opened.
- Memory/speed: guide quote: "You can run Chroma using stable-diffusion.cpp with a GPU that has 6GB or even 4GB of VRAM, without needing to offload to RAM." (no hardware/speed numbers).
- Evidence: V https://huggingface.co/api/models/silveroxides/Chroma1-HD-GGUF/tree/main ; https://huggingface.co/api/models/lodestones/Chroma1-HD.
- Notes/risks: GGUF is community (silveroxides), guide's linked repo is older "Chroma-GGUF" (tree not re-fetched; Chroma1-HD-GGUF is the current HD release). Prompts need T5 only.

### Chroma1-Radiance (guide: docs/models/chroma_radiance.md)
- Tasks: txt2img only (pixel-space, no VAE; also accepts x0 and experimental patch-32 variants per recipe).
- Params: ~9.5B (BF16 GGUF 19,021,625,312 B / 2; hub card search snippet says 10B, CLAIMED). Architecture: Chroma derivative generating pixels directly; T5-XXL encoder; no VAE.
- Recipe id: `chroma-radiance`: euler, cfg 3.5 (recipe), steps 20, 1024x1024; size_multiple 1; preview and vae_tiling disabled. Guide CLI: cfg 4.0 euler.
- Components:
  - diffusion_model: silveroxides/Chroma1-Radiance-GGUF (V, recursive listing; folders v0.2, v0.3, v0.4, x0): Chroma1-Radiance-v0.4/ BF16 19,021,625,312 (76f8f9c75092cf0efb7148ed39a45bed6463ddd38950330c8568439eb7ed3099) | Q8_0 10,386,601,952 (a92bb87e5241cbc876d8e40052cd78b5f7bc851c8a45a66c8fe06ab2082cb0b1). No Q4 in v0.4 (only these 2 files shown in latest folder). Alternative community repo stduhpf/Chroma1-Radiance-gguf exists (not listed here; may contain Q4). Safetensors lodestones/Chroma1-Radiance @ 82d788e482ddcd8b0498952f446307ad0c96c953: latest_x0.safetensors 19,012,346,342 (54840d54...8744), latest_x0_x32_proto 19,026,502,174.
  - t5xxl: shared list (fp8 4,893,934,904; Q4_K_M 2,896,123,072).
- CPU set: Q8_0 10,386,601,952 + T5 Q4_K_M 2,896,123,072 = 13,282,725,024 B (13.28 GB; no VAE). GPU set: Q8_0 10,386,601,952 + T5 fp8 4,893,934,904 = 15,280,536,856 B (15.28 GB).
- Licence: Apache-2.0 (hub tag on lodestones/Chroma1-Radiance and the GGUF README front-matter, gated: no). Class: yes (CLAIMED from tag; LICENSE file not in listing).
- Memory/speed: none. Pixel-space at 1024 is heavier at runtime than latent models (CLAIMED/inferred, no figure).
- Evidence: V https://huggingface.co/api/models/silveroxides/Chroma1-Radiance-GGUF/tree/main?recursive=true ; https://huggingface.co/api/models/lodestones/Chroma1-Radiance.
- Notes/risks: experimental (v0.4, "undercooked" hands/faces per a HF discussion snippet, CLAIMED). No small quant in the main GGUF repo => not for <16 GB RAM.

### ERNIE-Image and ERNIE-Image-Turbo (guide: docs/models/ernie_image.md)
- Tasks: txt2img only (Base, Turbo). Comfy repo also has a prompt-enhancer text encoder (not used in sd.cpp guide).
- Params: 8,033,490,048 (V, baidu/ERNIE-Image hub total; includes text encoder? repo is diffusers pipeline; DiT file 16,067,025,480 B bf16 => ~8.03B DiT). Architecture: DiT + Ministral-3-3B text encoder + FLUX.2 VAE.
- Recipe ids: `ernie-image` (cfg 4, steps 20, euler, 1024, size_multiple 16), `ernie-image-turbo` (cfg 1, steps 8, euler). Guide CLI: Turbo `--cfg-scale 1.0 --steps 8`; Base `--cfg-scale 5.0`; both `--offload-to-cpu`.
- Components:
  - diffusion_model GGUF (unsloth, V; identical sizes for Turbo and Base): Q2_K 3,178,545,856 | Q3_K_S 3,834,135,232 | Q3_K_M 3,909,632,704 | Q4_0 4,762,747,584 | Q4_1 5,254,267,584 | Q4_K_S 4,875,993,792 | Q4_K_M 5,019,124,416 | Q5_K_M 5,932,958,400 | Q6_K 6,790,267,584 | Q8_0 8,694,907,584 | UD-Q4_K_M 5,778,817,728 (Turbo) / 5,774,754,496 (Base) | F16/BF16 16,067,707,584. shas Turbo: Q4_K_M ed3e035b631da47b0469b314dcce0afc3618fc9386f1af3d3e28710181e21d93; Q8_0 c90af9c9a2cf6f7d0404c3fb17e84391c59b240362284f702168f8d71cfeba5d; Q4_0 b348c3727bc9f105d74026f42c9015d37bec3c9921b86015de853912dd34cd76. shas Base: Q4_K_M ed43d36ab45df0ef24e55d88e72bea241d0d54e4006ce0442386aba071b04c2a; Q8_0 dc6ed503a2b66e01a86edbda7c557141a95ad4c262a5ee6cad90c41559e0a499; Q4_0 21e6fe7afb846694c2f6d78d7c9f3c1b5023296ead30201bd8df548efdc61af0. Safetensors Comfy-Org/ERNIE-Image diffusion_models/ernie-image(-turbo).safetensors 16,067,025,480 (Base 94a35aba...91c7; Turbo 741a4cc0...8e52).
  - llm: Ministral-3-3B-Instruct-2512 GGUF (unsloth, V): Q2_K 1,458,959,648 | Q3_K_M 1,795,552,544 | Q4_0 2,046,375,200 (bd1eef40a7fdb1ba9728ec977bd4aab40fb76993d6ec37377fd6522703dc88a5) | Q4_K_M 2,146,497,824 (fd46fc371ff0509bfa8657ac956b7de8534d7d9baaa4947975c0648c3aa397f4) | Q5_K_M 2,473,653,536 | Q6_K 2,821,256,480 | Q8_0 3,651,679,520 (920163471715241a9d99367d507e2ad94d1ebc34d0d169d25e5d97a49ec72556) | BF16 6,866,220,032. Comfy safetensors text_encoders/ministral-3-3b.safetensors 7,717,637,511 (49a750a1...08ca). mmproj not needed.
  - vae: FLUX.2 VAE 336,213,556 (sha above).
- CPU set: Q4_K_M 5,019,124,416 + Ministral Q4_K_M 2,146,497,824 + VAE 336,213,556 = 7,501,835,796 B (7.50 GB) (Q4_0 + Q4_0: 7.145 GB; Q3_K_S/Q2_K diffusion go to 3.2 GB but quality unknown). GPU set: Q8_0 8,694,907,584 + Q8_0 3,651,679,520 + 336,213,556 = 12,682,800,660 B (12.68 GB).
- Licence: Apache-2.0 (hub tag on baidu/ERNIE-Image, LICENSE file present; gated: no). Class: yes. Evidence: tag V, file not opened. Ministral 3 is Apache-2.0 (not read).
- Memory/speed: guide quote: "You can run ERNIE-Image with stable-diffusion.cpp on GPUs with 4GB of VRAM — or even less." (no hardware/time figures).
- Evidence: V https://huggingface.co/api/models/unsloth/ERNIE-Image-Turbo-GGUF/tree/main, .../ERNIE-Image-GGUF/tree/main, .../Comfy-Org/ERNIE-Image/tree/main?recursive=true, https://huggingface.co/api/models/baidu/ERNIE-Image (sha 5346b31d68c9c23758ba56ef8be5e9dc174c7f99).
- Notes/risks: Good small, permissive pick; Turbo = 8 steps cfg 1.

### Fibo 2.0 (guide: docs/models/fibo2.md)
- Tasks: txt2img + reference-image edit (Dev); edit only (Edit Turbo, distilled 4 steps cfg 1). Supports up to multiple `-r` references, `<image_1>` syntax. INT8 convrot weights load directly (see docs/guides/int8_convrot.md).
- Params: 8,127,342,213 (V, briaai/Fibo-2.0-dev). Architecture: Fibo DiT (Bria, structured JSON-style prompts "vgl"), Qwen3-VL-4B encoder, FLUX.2 VAE.
- Recipe ids: `fibo2-dev` (euler, cfg 5, steps 20, size_multiple 16, ref images, llm_vision, VAE required), `fibo2-edit-turbo` (euler, cfg 1, steps 4).
- Components:
  - diffusion_model: Comfy-Org/Fibo-2.0 (V): fibo2_dev_bf16 16,452,934,194 (2a09866ff073cae9114f5fd93c0f530f84d41f74dc06e3d0c1372587bb3e9984) | fibo2_dev_int8_convrot 8,408,562,474 (063dd397395809fd22234c6bd32932cfcb22619f4d2282bdbf1dc58c406fe325) | fibo2_edit_turbo_bf16 16,452,934,194 (028f6cf1...f7d0) | fibo2_edit_turbo_int8_convrot 8,408,562,474 (1f6fa7c499191f405467123f655f11762661eaa5bd479d1da8f161398ef72c3b). NO GGUF diffusion model. Also loras/fibo_2.0_turbo_lora_avg_rank_270_bf16.safetensors 1,989,177,460. Original diffusers weights briaai/Fibo-2.0-dev and edit-turbo also supported (pass index.json).
  - llm: Qwen3-VL-4B GGUF (shared: Q4_K_M 2,497,281,664 / Q8_0 4,280,406,144) or Comfy text_encoders/qwen3vl_4b_int8_convrot.safetensors 4,858,559,240 / bf16 8,875,719,384. llm_vision (edit): mmproj BF16/F16 (836,180,256 F16; Q8_0 453,974,304).
  - vae: FLUX.2 VAE 336,211,292 (868fe7b3...e3f8).
- CPU set: int8_convrot 8,408,562,474 + Qwen3-VL-4B Q4_K_M 2,497,281,664 + VAE 336,211,292 = 11,242,055,430 B (11.24 GB; +0.454 GB mmproj Q8 for editing). GPU set: int8_convrot 8,408,562,474 + Q8_0 4,280,406,144 + 336,211,292 = 13,025,179,910 B (13.03 GB); bf16 alternative 16,452,934,194 + 4,280,406,144 + 336,211,292 = 21.07 GB. INT8 convrot needs backend support (CLAIMED from guide link, not read).
- Licence: "bria-fibo" -> CC BY-NC 4.0 (hub licence "other", license_link creativecommons deed; gated: AUTO, form). Class: NON-COMMERCIAL; commercial use needs a separate agreement with Bria. Quote (card via search snippet): "The model is released under a CC BY-NC 4.0 license for non-commercial use. Commercial use is subject to a commercial agreement with BRIA." CLAIMED (raw README 401 gated; two corroborating web sources).
- Memory/speed: none stated.
- Evidence: V https://huggingface.co/api/models/Comfy-Org/Fibo-2.0/tree/main?recursive=true ; https://huggingface.co/api/models/briaai/Fibo-2.0-dev (sha b01e5a34a0a9540c65f585c2c281535deabac16d).
- Notes/risks: Without GGUF the smallest runnable is int8 8.4 GB => ~12+ GB RAM machines. Gated download needs HF login for original; Comfy-Org repo copy is not gated per listing (licence still NC). Dev recommended dims divisible by 16.

### HiDream-O1-Image (guide: docs/models/hidream_o1_image.md)
- Tasks: txt2img; reference-image edit (recipe feature ref_images). Single bundled checkpoint (`-m`), no separate encoder/VAE.
- Params: 8,804,887,792 (V, HiDream-ai/HiDream-O1-Image-Dev safetensors total; Qwen3-VL architecture, pixel-space "O1"). 
- Recipe id: `hidream-o1-dev` (slot `model` only). Recipe defaults: euler, cfg 1, steps 20, 1024 (size_multiple 1). Guide settings differ: Dev 28 steps, cfg 1.0, 1024, `--sampling-method lcm --extra-sample-args noise_scale_start=7.5,noise_scale_end=7.5,noise_clip_std=2.5` (Web UI preselects euler, so LCM args need DGL/CLI); full model 50 steps, cfg 5.0, 2048 native (1024 works), euler. Initial noise scale default 8, `--eta` overrides. Dev settings "tested with Q5_0 GGUF at 768x768 and 1024x1024".
- Components:
  - model: Solictous/HiDream-O1-Image-GGUF (V): hidream_o1_image_dev_q5_0_akv.gguf 6,980,825,216 (9e91b24cd8727abee258d43ae256c2f374215e02ae73c2b066be07c813e86b77) | hidream_o1_image_q5_0_akv.gguf (full) 6,980,825,216 (e3f5123d7d24538e74723bcfc7b5788568c58d0fb8dd595a92c1802e96a1b0dd). Only Q5_0 exists. Comfy-Org/HiDream-O1-Image checkpoints/ (V): hidream_o1_image_dev_bf16 16,365,209,824 (cede9391...4051) | dev_fp8_scaled 8,067,535,296 (7cbf53a4...d0cc) | dev_mxfp8 8,923,300,207 | full bf16 16,365,209,824 (0520134a...f1aa) | full fp8_scaled 8,067,535,296 (05ad98bc...d206) | full mxfp8 8,923,300,207.
- CPU set: Dev Q5_0 6,980,825,216 B (6.98 GB, no other components). GPU set: same Q5_0 (6.98 GB) or bf16 16,365,209,824 B (16.37 GB) / fp8_scaled 8.07 GB (fp8 loadability CLAIMED).
- Licence: MIT (hub tag license:mit on HiDream-ai/HiDream-O1-Image-Dev; gated: no; no LICENSE file in listing). Class: yes (CLAIMED from tag).
- Memory/speed: none stated.
- Evidence: V https://huggingface.co/api/models/Solictous/HiDream-O1-Image-GGUF/tree/main, https://huggingface.co/api/models/Comfy-Org/HiDream-O1-Image/tree/main?recursive=true, https://huggingface.co/api/models/HiDream-ai/HiDream-O1-Image-Dev (sha c0bada0e15c54a9f96a6d1ecc35575b32bc21544).
- Notes/risks: single Q5_0 quant by one community converter ("akv"); Dev white-speckle artefacts with euler (guide). Distinct from HiDream-I1 (17B, not in sd.cpp docs).

### Ideogram 4 (guide: docs/models/ideogram4.md)
- Tasks: txt2img only. Uses structured JSON prompt (high_level_description, style_description, compositional_deconstruction) in guide example. Classifier-free guidance needs a SECOND, separate "unconditional" transformer of the same size.
- Params: ~9.3B per transformer (fp8 files 9,289,792,888 B each; hub total 9,281,557,760). Two transformers must both be loaded. Architecture: DiT + Qwen3-VL-8B text encoder + FLUX.2 VAE.
- Recipe id: `ideogram4` (slots diffusion_model, uncond_diffusion_model, llm, vae/tae). Defaults: euler, cfg 7, steps 20, 1024, size_multiple 16. Guide example: `--offload-to-cpu -H 1024 -W 1024` with Q8_0 pair.
- Components:
  - diffusion_model + uncond: original fp8 (V, gated auto): ideogram-ai/ideogram-4-fp8 @ ee79a7237b519f1402ceacf952f30c8a31ec5073: transformer/diffusion_pytorch_model.safetensors 9,289,792,888; unconditional_transformer/... 9,289,792,888; text_encoder/model.safetensors 8,779,278,400; vae 168,120,878 (shas masked). Guide: fp8 loaded directly, stays 1 B/element; with SD_USE_UPSTREAM_GGML=ON expands to F16.
  - GGUF (V for leejet; others only from search snippets): leejet/ideogram-4-GGUF (sd.cpp maintainer, not gated): ideogram4-Q4_0.gguf 5,643,820,832 (08431d93824e56513cccc84a4d10d327df992cff5b5a0dcfdc739f4d50c2cc9e) + ideogram4_uncond-Q4_0.gguf 5,643,820,832 (2ac9c57c32dead6953da2985656cadd801991a993bd3d5205d3ac1a96686b45a). Q8_0 pair not from leejet: community repos Abiray/ideogram-4-GGUF (Q4_K ~5.8 GB, Q8_0 ~10.1 GB), molbal/ideogram-4-gguf (Q8_0 10.14 GB/file; ComfyUI naming), rectangleworm/ideogram-4-gguf (cond Q4_0..Q8_0, uncond separate; advises uncond Q4_K/Q5_K) - sizes CLAIMED (snippets), shas not fetched. Self-convert path: guide's fp8 -> bf16 script then `-M convert --type q8_0`.
  - llm: Qwen3-VL-8B-Instruct GGUF (Q4_K_M 5,027,784,800 / Q8_0 8,709,519,456). Original text_encoder fp8 8.78 GB. vae FLUX.2 336,213,556.
- CPU set: Q4_0 + Q4_0 uncond (leejet) 11,287,641,664 + Qwen3-VL-8B Q4_K_M 5,027,784,800 + FLUX.2 VAE 336,213,556 = 16,651,640,020 B (16.65 GB). GPU set: Q8_0 cond ~10.14 GB + Q8_0 uncond ~10.14 GB (community, CLAIMED) + Q8_0 LLM 8,709,519,456 + VAE 336,213,556 ~ 29.3 GB (with uncond at Q4_0 5.64 GB: ~24.8 GB). Fp8 pair directly: 18,579,585,776 + 8.71 + .336 = 27.6 GB.
- Licence: "ideogram-4-non-commercial" (Ideogram Non-Commercial Model Agreement; hub licence "other"; gated: AUTO). Class: NON-COMMERCIAL (research/evaluation; commercial needs separate agreement). CLAIMED: LICENSE.md raw returned 401; sources: canirun.ai licence summary ("Non-commercial only"), evolink.ai ("do not self-host the weights for commercial production without a separate commercial agreement"), HF snippet pointing to github.com/ideogram-oss/ideogram-4 model_licenses/LICENSE-IDEOGRAM-4-NON-COMMERCIAL. No revenue cap or territory exclusion found.
- Memory/speed: none stated in guide.
- Evidence: V listing/licence tag https://huggingface.co/api/models/ideogram-ai/ideogram-4-fp8 (+ tree); V https://huggingface.co/api/models/leejet/ideogram-4-GGUF/tree/main; community GGUFs CLAIMED (search snippets).
- Notes/risks: two 5.6+ GB transformers even at Q4 => heaviest "9B" in this group (needs ~17 GB). Only Q4_0 from leejet; a Hub repo transformerlab/ideogram-4-gguf-q4_k says it is NOT compatible with sd.cpp (avoid). Large JSON prompts.

### Iris-3B (guide: docs/models/iris.md)
- Tasks: txt2img in sd.cpp. The hub repo also ships `upscaler/` and `depth/` models (image restoration/super-resolution and depth estimation; "general vision learner") and a `turbo/` checkpoint; sd.cpp guide documents only the base text-to-image checkpoint.
- Params: 2,987,511,888 (V), all stored F32 (model.safetensors 11,950,112,680 B). Architecture: pixel-space flow-matching DiT, no VAE, Qwen3-VL-4B-Instruct text encoder; captions limited to 300 tokens; W/H multiples of 16; do not pass --vae.
- Recipe id: `iris-3b`: euler, cfg 3, steps 20, 1024 (guide CLI cfg 3, 1024x1024; no steps given); preview and vae_tiling disabled.
- Components:
  - diffusion_model: speridlabs/iris-3b @ adc05b909fb05d4276d26aae5a52b36406b2ef26 (V): model.safetensors 11,950,112,680 (a90e1f4c197bac8491f82078def68884b6a3527ea7fc97a693e3e367372aa80f); turbo/model.safetensors 5,975,089,200 (7148dbba3117567e34c86fadaae6e10325feb2c0ff3f43fe4938c15c75b356e1) (not in guide; sd.cpp support CLAIMED/unknown); upscaler/model.safetensors 11,950,112,680 (b4235e5f...eabc) + empty_prompt.safetensors 36,864,468; depth/model.safetensors 11,952,738,184. No GGUF listed.
  - llm: Qwen3-VL-4B-Instruct (shared; Q4_K_M 2,497,281,664 / Q8_0 4,280,406,144; the guide's safetensors link is Comfy-Org/Krea-2 text_encoders).
  - vae: none.
- CPU set: model.safetensors F32 11,950,112,680 + Qwen3-VL-4B Q4_K_M 2,497,281,664 = 14,447,394,344 B (14.45 GB) (turbo checkpoint 5.975 + 2.497 = 8.47 GB if sd.cpp accepts it, unverified; or local `-M convert --type q8_0` would cut ~3x, unverified). GPU set: 11,950,112,680 + Q8_0 4,280,406,144 = 16,230,518,824 B (16.23 GB).
- Licence: Apache-2.0 (hub tag, gated: no). Class: yes (CLAIMED from tag; no LICENSE file in listing; paper arXiv 2610.09450 not read).
- Memory/speed: none.
- Evidence: V https://huggingface.co/api/models/speridlabs/iris-3b and /tree/main?recursive=true.
- Notes/risks: small param count (3B) but F32 storage inflates file to 12 GB; community/independent lab model; upscaler/depth variants are interesting for "upscale" tasks but NOT wired in sd.cpp docs (CLAIMED unsupported).

### Krea 2 (guide: docs/models/krea2.md)
- Tasks: txt2img (Raw, Turbo); edit with community Ostris-compatible editing LoRA + reference images (recipes `krea2-raw-edit`, `krea2-turbo-edit`; each reference goes through vision encoder and VAE; LoRA not auto-loaded).
- Params: 12,820,073,036 (V, krea/Krea-2-Raw). Architecture: Krea2 DiT, Wan2.1 VAE, Qwen3-VL-4B encoder.
- Recipe ids: `krea2-raw` (euler, cfg 3.5, steps 20, 1024), `krea2-turbo` (cfg 1, steps 8), `krea2-raw-edit` (cfg 3.5, steps 20, scheduler discrete), `krea2-turbo-edit` (cfg 1, steps 8, discrete).
- Components:
  - diffusion_model GGUF (realrebelai/KREA-2_GGUFs, community, V): BASE/Krea-2-Base-: Q3_K_S 6,054,478,976 | Q3_K_M 5,547,018,464 | Q4_K_S 7,259,460,832 (44bde299b35dd0f5c5c4d1a8c2b1208db23d20dc985ee0b90c8ae738c38df34d) | Q4_K_M 7,259,460,832 (f52b99ec56380db4ea05614a2299b9420e04b1214fcfb5151059cc569bdf5b9e) | Q5_K_S/M 8,871,171,296 | Q6_K 10,583,613,664 | Q8_0 13,705,934,048 (7f016b0711da59485c686fbde8d04d9efc55ac15faf79f3e35a992a7cbc174e9). TURBO/Krea-2-Turbo-: Q3_K_M 5,514,578,016 | Q4_K_M 7,216,993,376 (273a98be1afe317bc7228403b6434647eaf866cebe6aff1980c401b950473807) | Q5_K_S 8,819,266,656 | Q6_K 10,521,682,016 | Q8_0 13,625,717,856 (b98b339068e1e26a9bd01f987d9dcae3f4a4913b8c0d571f5ddb068194e8e500). Note the "Base" GGUF is the Krea-2 Raw model's quant (name mismatch BASE vs Raw, CLAIMED same). Original: krea/Krea-2-Raw raw.safetensors 26,283,332,608 (fp32?); transformer shards 9,970,652,128 + 9,829,444,456 + 6,483,240,784.
  - llm: Qwen3-VL-4B GGUF (shared). Comfy text encoders linked in guide.
  - vae: wan_2.1_vae.safetensors 253,815,318 (shared).
- CPU set: Turbo Q4_K_M 7,216,993,376 + Qwen3-VL-4B Q4_K_M 2,497,281,664 + Wan VAE 253,815,318 = 9,968,090,358 B (9.97 GB) (Raw Q4_K_M: 10.01 GB). GPU set: Raw Q8_0 13,705,934,048 + Q8_0 4,280,406,144 + 253,815,318 = 18,240,155,510 B (18.24 GB; Turbo 18.16 GB).
- Licence: Krea Community License Agreement (hub "krea-2-community-license", LICENSE.pdf, gated: AUTO). Class: CONDITIONAL commercial. V (read PDF): commercial use permitted only if company-wide annual revenue < US$1,000,000 on a trailing-twelve-month basis (Section 2.3); "You own all Outputs you generate, subject to your compliance with this Agreement."; Krea claims no ownership of outputs. No territory exclusion found in the extract (summariser said "not mentioned"; full text not read word by word => territory CLAIMED none).
- Memory/speed: none stated.
- Evidence: V https://huggingface.co/api/models/krea/Krea-2-Raw (sha 6b0ece7fffb640c5e3bcbe0a7f10f66b8e60a603), https://huggingface.co/api/models/realrebelai/KREA-2_GGUFs/tree/main?recursive=true, licence PDF https://cdn.jsdelivr.net/gh/krea-ai/krea-2@db3984fbc6e13b34c0064990fc2d95ac64d00058/assets/hf_samples/LICENSE.pdf.
- Notes/risks: 12.8B is large; GGUFs community; the GGUF repo has no Q2 and K-quants only. Gated original. Turbo = 8 steps cfg 1.

### Lens (guide: docs/models/lens.md)
- Tasks: txt2img only (Lens, Lens Turbo).
- Params: ~4.1B DiT (bf16 file 8,208,595,784 B / 2; mlx mirror calls it "Lens-3.8B", CLAIMED). Architecture: Lens DiT + GPT-OSS-20B (MoE, natively 4-bit, frozen) text encoder + FLUX.2 VAE; needs external GPT-OSS tokenizer.json passed with `--tokenizer`.
- Recipe ids: `lens` (cfg 5, steps 20, euler, 1024), `lens-turbo` (cfg 1, steps 4).
- Components:
  - diffusion_model: Comfy-Org/Lens diffusion_models/ (V): lens_bf16 8,208,595,784 (b1a33d05a2da4aef4d7c0c5692d5a143cbc9360c49b21c0f1b740d696e495f60) | lens_mxfp8 5,558,630,002 (78bc421c...2055) | lens_turbo_bf16 8,208,595,784 (a9fc0e27...f7c9) | lens_turbo_mxfp8 5,558,630,002 (872891dd...1f9c). No GGUF. mxfp8 loadability in sd.cpp not documented (only bf16 in guide).
  - llm: unsloth/gpt-oss-20b-GGUF (V): Q2_K 11,468,317,888 | Q3_K_S 11,463,894,208 | Q3_K_M 11,506,103,488 | Q4_0 11,501,495,488 | Q4_K_M 11,624,759,488 (c27536640e410032865dc68781d80a08b98f8db5e93575919af8ccc0568aeb4f) | Q5_K_M 11,717,357,248 | Q6_K 12,041,000,128 | Q8_0 12,109,567,168 (bcd455d4034ec02f71a875b46cb17df44a97911d7258291973be4d21f98329f3) | UD-Q8_K_XL 13,195,442,368 (guide example) | F16 13,792,639,168. Quantisation barely shrinks it (MoE already 4-bit). Comfy: text_encoders/gpt_oss_20b_nvfp4.safetensors 13,236,981,318.
  - tokenizer: openai/gpt-oss-20b tokenizer.json (small, size not fetched), save as tokenizer_gpt_oss.json.
  - vae: FLUX.2 VAE 336,213,556.
- CPU set: bf16 8,208,595,784 + gpt-oss Q4_K_M 11,624,759,488 + VAE 336,213,556 = 20,169,568,828 B (20.17 GB; with mxfp8 5,558,630,002: 17.52 GB, unverified). GPU set: bf16 8,208,595,784 + Q8_0 12,109,567,168 + 336,213,556 = 20,654,376,508 B (20.65 GB).
- Licence: DiT MIT per mlx-community mirror text ("This repo contains the DiT only (MIT-licensed). The full pipeline also uses the GPT-OSS-20B text encoder (Apache-2.0) and the FLUX.2 semantic ..." search snippet). microsoft/Lens hub API returned 401 (restricted/gated or unreachable); FLUX.2 VAE is Apache-2.0 for the klein-era VAE but guide links gated FLUX.2-dev. Class: yes (CLAIMED).
- Memory/speed: none stated; text encoder dominates (reddit snippet: "gpt oss 20b is MOE and natively at 4bits, so it is around 12gb").
- Evidence: V https://huggingface.co/api/models/Comfy-Org/Lens/tree/main?recursive=true, https://huggingface.co/api/models/unsloth/gpt-oss-20b-GGUF/tree/main; licence CLAIMED (search results: huggingface.co/mlx-community/Lens-3.8B-bf16, SceneWorks/Lens-Turbo).
- Notes/risks: ~20 GB total even though DiT is only 4B => poor fit for 8-16 GB machines; the text encoder MoE can in practice stream (experts offloaded) but sd.cpp behaviour unverified. Microsoft model; availability was in flux ("seems to be back" reddit thread).

### LLaDA-Image (guide: docs/models/llada_image.md)
- Tasks: txt2img + instruction edit (needs connectors including SigVQ encoder; edit at 1024x1024 for base; both W/H divisible by 32 for edit; edit needs ~2x the tokens, 12 GB card needs flash attention at 1024).
- Params: 6,540,230,016 (V, inclusionAI/LLaDA-Image-Turbo) transformer ("6B"); plus a very large LLaDA2 text encoder (q8_0 17.7 GB). 
- Recipe ids: `llada-image-turbo` (euler, cfg 1, steps 4, 1024, size_multiple 16), `llada-image` (euler, scheduler llada_image, cfg 5, steps 20 in recipe vs guide `--steps 50 --cfg-scale 5`). Turbo and Base components are NOT interchangeable (mixing degrades silently). Default scheduler `llada_image` (Kumaraswamy sigma grid).
- Components (fszontagh converted, V): LLaDA-Image-Turbo-GGUF: llada-image-turbo-f16.gguf 13,080,491,424 (113ea859...a31d) | llada-image-turbo-q8_0.gguf 6,951,851,424 (101d85567805858b12583a1b9647568c163aa843140cee68c31c2d4d893a434f) | text_encoder q4_K 9,692,566,528 (3efd1f42856ab18f2e2d4a0ac277943801336e5641b21905c2131a04e96b8a40) | q5_K 11,688,476,512 | q6_K 13,809,131,488 | q8_0 17,676,202,624 (dc95123508eeb92593c2e63c5f0dbd7e678e3694766fcbbaa792da3e740ca6f0) | connectors 754,208,344 (c367d940...6660) | connectors-edit 3,348,225,976 (e0e88841...04ca). Base LLaDA-Image-GGUF: f16 13,080,491,424 (1fd7e04b...80d1) | q8_0 6,951,851,424 (6b96a160c6ecdc36d176660a75b3c0eea9837226a8526140cb47f3e4b7805503) | text_encoder q4_K 9,692,566,528 (7ec5f251...9374) | q8_0 17,676,202,624 (694979f6959e298c1eade599d1da04396d0ca06651ff0bf77e0e7c7a6fbfdf1a) | connectors 754,208,344 (bd793404...b65b4) | connectors-edit 3,348,225,976 (9e06899e...386d). The guide says "other quantizations of the transformer are in the same repository" but the listing today has only f16 and q8_0 transformers (guide stale).
  - tokenizer.json: from inclusionAI/LLaDA-Image(-Turbo) tokenizer/ (small, size not fetched). vae: inclusionAI/LLaDA-Image-Turbo vae/diffusion_pytorch_model.safetensors 168,120,872 (19874383f29bd4a716be716520647261e38aeaa50dcc29559e5f8d8186cf8f43), saved as llada_vae.safetensors.
- CPU set (Turbo, txt2img): transformer q8_0 6,951,851,424 + text enc q4_K 9,692,566,528 + connectors 754,208,344 + VAE 168,120,872 = 17,566,747,168 B (17.57 GB). GPU set: q8_0 6,951,851,424 + text enc q8_0 17,676,202,624 + connectors 754,208,344 + VAE 168,120,872 = 25,550,383,264 B (25.55 GB); +2.59 GB if edit connectors used.
- Licence: Apache-2.0 (hub tag + license_name on inclusionAI/LLaDA-Image-Turbo; gated: no; Turbo sha f4afc52d925bbac4e22a1c947111fc1f127e37e5). Class: yes (CLAIMED from tag; GGUF repos' licence not checked).
- Memory/speed (guide, V, quoted): "The weights total about 16 GB, but segmented execution streams them, so a much smaller budget works. At 512x512, `--max-vram 6` costs almost nothing over unconstrained execution, and `--max-vram 3` still produces byte-identical output at roughly 2.5x the time." "On 12 GB, editing at 1024x1024 needs flash attention". Hardware not named.
- Evidence: V https://huggingface.co/api/models/fszontagh/LLaDA-Image-Turbo-GGUF/tree/main, .../LLaDA-Image-GGUF/tree/main, inclusionAI repo API.
- Notes/risks: single-person conversion; text encoder is larger than the transformer; guide figure (~16 GB) disagrees with listings (sum >17.5 GB at lowest quant). Turbo needs only 4 steps. VQ mode not implemented. Likely best placed on 24 GB+ machines or with `--max-vram`.

---
## Auxiliary guides (components, sizes, licence, compatible bases)

### ADetailer (guide: docs/models/adetailer.md) - DGL only
- Task: detail repair: YOLOv8 detection -> masked crop inpaint per object; "Currently supported only through dgl" (no CLI/Web recipe; no recipe id). Examples: adetailer-existing-image.dgl, adetailer-generated-image.dgl.
- Components: (1) any compatible base image model with an inpainting pass (guide: "Compatible image-generation model", loaded with load_unet/load_text_encoder/load_vae; compatible set not enumerated; guide README for models list); (2) YOLOv8 detector converted to safetensors with `python scripts/convert_yolov8_to_safetensors.py face_yolov8n.pt face_yolov8n.safetensors` (needs Python pkgs ultralytics, torch, safetensors; only YOLOv8 detection checkpoints; YOLOv8 segmentation and MediaPipe NOT supported; .pt files are pickles -> convert only trusted files).
- Detector weights (not named by the guide; example name face_yolov8n): Bingsu/adetailer @ 53cc19de382014514d9d4038601d261a7faa9b7b (V, hub tag apache-2.0, not gated): face_yolov8n.pt 6,230,011 | face_yolov8n_v2.pt 6,239,036 | face_yolov8s.pt 22,507,707 | face_yolov8m.pt 52,026,019 | hand_yolov8n.pt 6,237,883 | hand_yolov8s.pt 22,507,643 | face_yolov9c / hand_yolov9c (YOLOv9, probably unsupported) ; person_*-seg and deepfashion2 seg (unsupported). Converted safetensors ~ similar size (~6 MB for n).
- Licence: hub tag Apache-2.0 for the Bingsu files; the Ultralytics YOLOv8 code/weights lineage is AGPL-3.0 upstream (CLAIMED from general knowledge, not read) -> treat as "unclear" for commercial. Class: unclear.
- Evidence: guide V; listing V https://huggingface.co/api/models/Bingsu/adetailer(/tree/main).
- Memory: only a few MB for the detector; cost is the base model's inpaint passes.

### IP-Adapter (guide: docs/models/ip_adapter.md) - DGL only (Web UI: DGL editor)
- Task: reference-image conditioning (adapter), SD 1.5 and SDXL only; Classic and Plus (16 image tokens) variants, combinable with ControlNet (`controlnet::apply` + `ip_adapter::apply`); strength 0.6-0.8 suggested. Scripts: ip-adapter-sd1-5, -sdxl, -plus-sd1-5, -sdxl-controlnet.
- Works with: SD 1.5 checkpoints (family sd1) and SDXL checkpoints (`family = "sdxl"`); base must match adapter family.
- Components (h94/IP-Adapter @ 018e402774aeeddd60609b4ecdb7e298259dc729, Apache-2.0, not gated; V): models/ip-adapter_sd15.safetensors 44,642,768 (289b45f16d043d0bf542e45831f971dcdaabe18b656f11e86d9dfba7e9ee3369) | models/ip-adapter-plus_sd15.safetensors 98,183,288 (a1c250be40455cc61a43da1201ec3f1edaea71214865fb47f57927e06cbe4996) | sdxl_models/ip-adapter_sdxl_vit-h.safetensors 698,391,064 (ebf05d918348aec7abb02a5e9ecef77e0aaea6914a5c4ea13f50d45eb1681831) | sdxl_models/ip-adapter-plus_sdxl_vit-h.safetensors 847,517,512 (3f5062b8400c94b7159665b21ba5c62acdcd7682262743d7f2aefedef00e6581). CLIP Vision ViT-H: guide says `clip_vision_h.safetensors`; in the repo the ViT-H encoder is models/image_encoder/model.safetensors 2,528,373,448 (6ca9667da1ca9e0b0f75e46bb030f7e011f44f86cbfb8d5a36590fcd7507b030) (sdxl_models/image_encoder is the larger bigG 3,689,912,664, not needed for the vit-h adapters, CLAIMED); a renamed copy is expected.
- Add-on size: SD1.5 classic 44.6 MB + 2.528 GB encoder = ~2.57 GB; SDXL classic 0.698 + 2.528 = ~3.23 GB; plus the SD1.5/SDXL base checkpoint.
- Licence: Apache-2.0 (hub tag). Class: yes. Note: the ViT-H CLIP encoder is OpenCLIP (MIT, CLAIMED).
- Evidence: V listing https://huggingface.co/api/models/h94/IP-Adapter/tree/main?recursive=true.

---
## Summary table (decimal GB; CPU = Q4-class model + small encoder + VAE; GPU = Q8_0 + Q8/fp8 encoder + VAE)

| family | tasks | params | CPU set GB | GPU set GB | steps (cfg) | licence class | gated |
|---|---|---|---|---|---|---|---|
| Anima | txt2img; edit via community LoRA | ~2.1B | 2.07 | 3.17 | 20 (cfg 4-6) | NON-COMMERCIAL (circlestone) | no |
| Boogu Image (Base/Edit) | txt2img; edit | ~10.3B | 15.5 (fp8, CLAIMED loadable) / 25.8 (bf16) | 29.5 | 20 (cfg 4; edit 5) | Apache-2.0 (tag, CLAIMED) | no |
| Chroma1-HD | txt2img | 8.9B | 8.66 | 14.96 | 20 (cfg 3-4) | Apache-2.0 | no |
| Chroma1-Radiance | txt2img (pixel space, no VAE) | ~9.5-10B | 13.28 | 15.28 | 20 (cfg 3.5-4) | Apache-2.0 | no |
| ERNIE-Image (+Turbo) | txt2img | 8.0B | 7.50 | 12.68 | 20 cfg 4-5; Turbo 8 cfg 1 | Apache-2.0 | no |
| Fibo 2.0 (Dev / Edit Turbo) | txt2img+edit; edit | 8.1B | 11.24 | 13.03 (int8) / 21.07 (bf16) | 20 cfg 5; edit-turbo 4 cfg 1 | NON-COMMERCIAL (CC BY-NC 4.0, Bria) | auto |
| HiDream-O1-Image (Dev/full) | txt2img; ref edit | 8.8B | 6.98 (Q5_0 only) | 6.98 / 16.37 bf16 | Dev 28 cfg 1 (lcm); full 50 cfg 5 | MIT (tag, CLAIMED) | no |
| Ideogram 4 | txt2img (2 transformers) | ~9.3B x2 | 16.65 | ~29.3 (24.8 w/ Q4 uncond) | 20 (cfg 7) | NON-COMMERCIAL (CLAIMED) | auto |
| Iris-3B | txt2img (repo also has upscaler/depth) | 3.0B (F32 file 11.95 GB) | 14.45 | 16.23 | 20 (cfg 3) | Apache-2.0 | no |
| Krea 2 (Raw/Turbo) | txt2img; edit via LoRA | 12.8B | 9.97 | 18.24 | Raw 20 cfg 3.5; Turbo 8 cfg 1 | CONDITIONAL (< $1M annual revenue) | auto |
| Lens (+Turbo) | txt2img | ~4.1B (+20B MoE encoder) | 20.17 | 20.65 | 20 cfg 5; Turbo 4 cfg 1 | MIT DiT (CLAIMED) | maybe (401) |
| LLaDA-Image (Turbo/base) | txt2img + edit | 6.5B (+huge LLM enc) | 17.57 | 25.55 | Turbo 4 cfg 1; base 50 cfg 5 | Apache-2.0 (tag) | no |
| ADetailer (aux) | detail inpaint, DGL only | detector ~6-52 MB | n/a | n/a | n/a | unclear (Apache tag; YOLOv8 AGPL upstream) | no |
| IP-Adapter (aux) | ref-image guidance SD1.5/SDXL, DGL only | 45-848 MB + 2.53 GB CLIP-H | 2.6-3.3 add-on | same | n/a | Apache-2.0 | no |

Surprises: Lens and LLaDA-Image have text encoders larger than the DiT (gpt-oss-20b ~11.6 GB; LLaDA2 encoder 9.7-17.7 GB). Ideogram 4 needs two ~5.6 GB (Q4_0) transformers. Anima is the only truly tiny model (2 GB set) but is non-commercial. Iris-3B ships F32 (12 GB file). Four of the 12 are non-commercial or conditional (Anima, Fibo, Ideogram, Krea 2).

---

# Part B

Shared companions (from models-large.md, V): FLUX.1 VAE ae.safetensors 335,304,388 (black-forest-labs/FLUX.1-schnell); FLUX.2 VAE ae.safetensors 336,211,292 (black-forest-labs/FLUX.2-dev, gated); Qwen2.5-VL-7B GGUF (mradermacher) Q4_K_M 4,683,072,512 sha 0f00a930ba3108b6861ddadf74d8ebbd82e257c63eba728e62c3e8970f5eed94, Q8_0 8,098,524,160 sha 577bfb3e41f93f00414e594c56a38bbe91207b3b636ab7faf343e34a20aa73ca, mmproj-Q8_0 853,119,712 / f16 1,354,162,912; Qwen3-4B GGUF (unsloth) Q4_K_M 2,497,281,312 Q8_0 4,280,405,792.

### LongCat-Image (guide: docs/models/longcat_image.md)
- Tasks: txt2img; edit (LongCat-Image-Edit, Edit-Turbo). Character-level text rendering with quoted text.
- Params: ~6B-class DiT (bf16 file 12.54 GB => ~6.27B) [derived]; LongCat DiT + FLUX VAE + Qwen2.5-VL-7B encoder.
- Recipes: `longcat-image` (diffusion_model, llm, vae, tae); `longcat-image-edit` (same slots).
- Defaults (CLI example): cfg 5.0, euler, --flow-shift 3, --offload-to-cpu; steps not in guide example (CLAIMED upstream ~50); edit with GGUF encoder needs mmproj via --llm_vision.
- Components:
  - diffusion_model: Comfy-Org/LongCat-Image split_files/diffusion_models: longcat_image_bf16 12,541,383,144; longcat_image_edit_bf16 12,541,383,144; longcat_image_edit_turbo_bf16 12,541,383,144 (V)
  - GGUF (vantagewithai/LongCat-Image-GGUF comfy/, community conversion, V): Q3_K_S 2,763,862,240; Q3_K_M 2,839,064,800; Q4_0 3,591,090,400 sha 8cd5837546d4c1640186363ff7a0486a9a342df15ccdf57ec175a61e4cb9856d; Q4_K_S 3,591,090,400; Q4_K_M 3,661,869,280 sha 8231f4f177bcb5422cd76028ce740183eda5541fc1b09f5aa6e95bd4fba6992c; Q5_0 4,369,658,080; Q5_K_M 4,444,860,640; Q6_K 5,196,886,240; Q8_0 6,705,361,120 sha e45928b01712af742ccec57ac515d54c97ba276e6f86b825022e866ae4f329a5; BF16 12,544,618,720
  - GGUF edit (vantagewithai/LongCat-Image-Edit-GGUF, V): Q2_K 2,778,485,088; Q3_K_M 3,276,960,096; Q4_0 3,824,685,408 sha 8036bac0437aa7cc0f7bbc1c448422ff718f3efec10edeca292a4778422a8336; Q4_K_M 3,867,152,736 sha 104cd11e357a43c5fab60e16e8c8517f8e6b7df596004042b507556145fd4f63; Q5_K_M 4,664,668,512; Q6_K 5,212,393,824; Q8_0 6,725,439,840 sha a998d17d51943ab15bf3ba3ca1a509be3792987395c3bcb8d6bcbfafa7030a42
  - llm: Qwen2.5-VL-7B-Instruct GGUF (see shared above); vae: FLUX.1 ae 335,304,388
- CPU set: Q4_K_M 3,661,869,280 + Qwen2.5-VL Q4_K_M 4,683,072,512 + VAE 335,304,388 = 8,680,246,180 (8.68 GB). GPU set: Q8_0 6,705,361,120 + Q8_0 8,098,524,160 + 335,304,388 = 15,139,189,668 (15.14 GB). (+mmproj-Q8_0 853 MB for edit)
- Licence: meituan-longcat/LongCat-Image card tag apache-2.0, gated false (V, hub API, sha d2ea50b79a930074c37b9b97ce45e3b2ea8cf4d8). Commercial: yes. Edit-Turbo repo licence not separately read (C: same Apache-2.0). Qwen2.5-VL-7B is Apache-2.0 (C).
- Memory figures in guide: none. Evidence: V listings https://huggingface.co/api/models/{Comfy-Org/LongCat-Image,vantagewithai/LongCat-Image-GGUF,vantagewithai/LongCat-Image-Edit-GGUF}.
- Notes: GGUFs are third-party (vantagewithai) in "comfy" layout; guide's example uses Q4_K_M + Qwen2.5-VL Q8_0 + --offload-to-cpu.

### Mage-Flow (guide: docs/models/mage_flow.md)
- Tasks: txt2img (Base, Turbo); edit (Edit, Edit-Turbo; multi reference images)
- Params: 4B native-res MM-DiT (bf16 8.23 GB => ~4.1B, V); Qwen3-VL-4B encoder; 128-ch Mage-VAE. Native 512-2048 px, dims multiple of 16.
- Recipes: `mage-flow`, `mage-flow-turbo` (diffusion_model, llm, vae); `mage-flow-edit` (+llm_vision).
- Defaults: Base 30 steps; Turbo 4 steps cfg 1.0; edit example cfg 4.0 euler; Edit-Turbo 4 steps cfg 1.
- Components (Comfy-Org/Mage-Flow, V): diffusion_models: mage_flow_bf16 / base_bf16 / turbo_bf16 / edit_bf16 / edit_base_bf16 / edit_turbo_bf16 = 8,231,536,784 (turbo 8,231,536,760); int8_convrot (mage_flow, turbo, edit, edit_turbo) = 4,159,146,848 / 4,159,146,840 (needs INT8 ConvRot support; sha mage_flow_int8_convrot e081068163d7793b7e0d54ae2a773d3ac1c0d5b099c09b69dcbff36448485ae8; turbo_int8 327c3967a5190ea52e453ec3dd81ba168e37a2a0ff2c763aa3e9260bbbe1913c; mage_flow_turbo_bf16 6df47df3d7efc9ebdad075b87b3e9e4f74d09dca672d592271788f0ee27ab97d). No GGUF. text_encoders/qwen3vl_4b_bf16.safetensors 8,875,719,384; vae/mage_flow_vae_bf16 345,053,056 sha 34e076dc1e8a15321e1e07be5111d59cf16dd10b804b7c7e20b4de29013427e0.
  - llm GGUF (Qwen/Qwen3-VL-4B-Instruct-GGUF, V): Q4_K_M 2,497,281,664 sha 66358cb18bb6b3b1b6675aa412c7a88ef01d228f481184d13668e5201c730a0a; Q8_0 4,280,406,144 sha 054721f478bc5fa6beffb7f38eae575d45298f88cbb8d2f83ef675a727863eb1; F16 8,051,286,144; mmproj-F16 836,180,256; mmproj-Q8_0 453,974,304 (edit)
- CPU set (Turbo): int8_convrot 4,159,146,840 + Q4_K_M 2,497,281,664 + VAE 345,053,056 = 7,001,481,560 (7.00 GB). GPU set: bf16 8,231,536,760 + Q8_0 4,280,406,144 + 345,053,056 = 12,856,995,960 (12.86 GB) [or int8 4.16 + Q8 -> 8.78 GB]. Edit adds mmproj 0.45-0.84 GB.
- Defaults continued: Mage-Flow licence: Comfy-Org/Mage-Flow card license mit, base_model microsoft/Mage-Flow, gated false, sha 6ff68fbf3c667325e961d551691b246791d5eec0 (V hub API). Commercial: yes (MIT). Guide says official checkpoints trained 512-2048 px.
- Evidence: V https://huggingface.co/api/models/Comfy-Org/Mage-Flow/tree/main?recursive=true and /Qwen/Qwen3-VL-4B-Instruct-GGUF/tree/main. Notes: no GGUF diffusion; smallest option is INT8 ConvRot (needs sd.cpp INT8 ConvRot support, docs/guides/int8_convrot.md). Turbo = recommended for CPU (4 steps).

### Ming-Image 0.1 Design (guide: docs/models/ming_image.md)
- Tasks: txt2img with RGBA (transparent) output, graphic design/text rendering; save as PNG. (0.1 design_layer and 0.2 design files also exist in repo; guide covers 0.1 Design)
- Params: 6B DiT (card safetensors total 6,154,901,056 V); text conditioning = Ling-mini-2.0 (MoE LLM, huge file); Ming-Image VAE. Dims multiple of 16.
- Recipe: `ming-image` (diffusion_model, llm, tokenizer, vae, tae).
- Defaults: steps 12, cfg 1, euler, 1024x1024, --offload-to-cpu; needs external Ling tokenizer.json (--tokenizer).
- Components (Comfy-Org/Ming-Image, V): diffusion_models: ming_image_0.1_design_bf16 12,309,858,664 (sha 8781c6fc679f1812ad318cc7fd84c4d05a23b3571b9a7efeff73a92054ef4659); ..._int8_convrot 6,175,239,953 (sha 0d3f5bcc6d2cb830578ea6d0925b30b9fb66058bcb651cc8633e60760dceb1d0); 0.2 design bf16 12,309,858,664 / int8 6,175,239,953; design_layer bf16 12,309,874,192 / int8 6,175,255,481. text_encoders: ming_image_0.1_ling_mini_2.0_bf16 36,677,768,245 (sha 09... see list: bf16 sha 09c1474738712b275fc0ed4e77f534196fe6ed676655428c865b552b48cf157a is the layer_bf16; plain bf16 oid not captured because identical size; treat as same blob); _int8_convrot 19,507,670,525 (sha 9d9f31cfce37c24ae1589287f5c33bd9dda80e14ddf773b5e17a0bb69c8cc4b1); _w4a8 12,813,574,339 (sha 91de4cd0718bec1452b74ff3b0df0dfde280493dab384f0eb4007c18bf932ccd); 0.2 TE int8 19,507,670,525 / w4a8 12,813,574,339. vae/ming_image_vae_bf16 253,816,696 (sha 7f5bed402dc8c77dc2e0ab1929a85d4df433b7cf7b599dfa8c353da98db0b90a). tokenizer.json from inclusionAI/Ming-Image-0.1-Design mllm/ (size not fetched). No GGUF anywhere.
  - Guide explicitly says "Use the BF16 text encoder" (36.7 GB). int8/w4a8 TEs exist in the repo but the guide does not endorse them (C that they work; sd.cpp has src/model/te/ming_image_te.hpp referencing w4a8, so w4a8 TE loading appears implemented - V in source grep only).
- CPU set: int8 DiT 6,175,239,953 + w4a8 TE 12,813,574,339 (unverified-for-quality) + VAE 253,816,696 = 19,242,631,000 (19.24 GB); guide-conformant: 6.18 + 36.68 + 0.25 = 43.11 GB. GPU set: bf16 DiT 12.31 + int8 TE 19.51 + 0.25 = 32.07 GB (guide-conformant bf16 TE: 49.24 GB). => Ming is NOT a light model; text encoder dominates.
- Licence: MIT (card tag license:mit, repo has LICENSE file, gated false, sha c57c49689d12ef7d4e24a170014f1dc43d3ce258 V on inclusionAI/Ming-Image-0.1-Design). LICENSE text not opened -> commercial yes (C from tag). Comfy-Org repo licence tag not fetched.
- Evidence: V listing https://huggingface.co/api/models/Comfy-Org/Ming-Image/tree/main?recursive=true ; V card https://huggingface.co/api/models/inclusionAI/Ming-Image-0.1-Design
- Notes/risks: very large text encoder; guide quotes no memory figures. 0.2 weights are in the Comfy repo but guide documents 0.1.

### MiniMax-H3-Image (guide: docs/models/minimax_h3_image.md)  *** TERRITORY-EXCLUDED ***
- Tasks: txt2img + reference-image editing (up to 16 refs, same checkpoint). No prompt expansion in sd.cpp.
- Params: ~20B class (pruned bf16 file 40.23 GB) [derived]; MiniMax-H3 DiT with six-step PDD output heads; dedicated image VAE; encoder Qwen3-VL-32B (MiniMax-H3 variant) or substitutes.
- Recipe: `minimax-h3-image` (diffusion_model, llm, llm_vision, embeddings_connectors, vae).
- Defaults: euler, cfg 1.0, steps 6, --sigmas minimax-h3-image, 1024x1024 start (dims aligned up to multiple of 32), --rng cpu, --diffusion-fa, --vae-tiling, --offload-to-cpu.
- Components (Comfy-Org/MiniMax-H3-Image sha a70325ac34ca5c0c83df578bb5e02237460c1d8d, V): diffusion_models: minimax_h3_image_pruned_bf16 40,234,657,162 (sha a767f5325db019588b3491a93d80288d336c826a7aeb87bec67675e554367222); _int8_convrot 20,979,314,802 (sha 83eb140f1ff95c068f8a6886e6d3f3d0d4ab2e07bb2fe6d2ef992a51146ee622); _w4a8 12,549,794,530 (sha 517cc19b85348386f4df7c806dce80d839d0899e7cdaa3e1dbb09de964381dbb). text_encoders: qwen3vl_32b_minimax_h3_int8_convrot 27,141,342,152; _nvfp4_awq 15,687,142,551; qwen3.5_9b_w4a8_gptq 7,343,591,088; qwen3.8_27b..._pe_w4a8_gptq 17,286,101,484 (prompt enhancer, not needed). vae/minimax_h3_image_vae_fp16 1,168,505,312 (sha d80e9c2e5cfc9844869961ff5a58c9a9e52182df6bfb30b26018dd7f348721af).
  - GGUF 32B encoder (leejet/MiniMax-H3-GGUF, V): qwen3vl_32b_minimax_h3-Q4_K_M 18,218,065,024 (sha 11e6efe70a57ce7f4838c47bdbd1a1c4b8ce10e2b7747f1b065990b70f4b05fc); -Q2_K_M 13,102,161,024. (repo also holds video pruned GGUFs, not for image.) No Q8_0 listed.
  - Small-encoder alternatives (guide): P-H3-Image text encoder (Qwen3-VL-4B + connector) from PrunaAI/P-H3-Image-Comfy: int8_convrot 5,120,870,504 (sha fb42c9ff0597e61729475d0b48b69b591ffe06d0b442a79dde22b14fadbe1c0f), w4a8 3,575,536,021, bf16 9,138,027,824; guide: "about 5 GB for the INT8 ConvRot file, versus 18 GB for the 32B encoder in Q4_K_M". ClipProj (NicoLab28/ClipProj-MiniMax-H3, community PoC) + plain Qwen3-VL-4B/8B: guide "about 4.5 GB with a 4B INT8 encoder"; matrix sizes not fetched.
- CPU set: w4a8 DiT 12,549,794,530 + P-H3 TE w4a8 3,575,536,021 + VAE 1,168,505,312 = 17,293,835,863 (17.29 GB). Using guide's own example (w4a8 DiT + 32B Q4_K_M 18.22 + VAE) = 31.94 GB. GPU set: int8 DiT 20,979,314,802 + P-H3 TE int8 5,120,870,504 + VAE 1,168,505,312 = 27,268,690,618 (27.27 GB); with bf16 DiT 46.5 GB.
- Licence: "MiniMax-H3-Image Community License Agreement" (card license:other; https://huggingface.co/MiniMaxAI/MiniMax-H3-Image/blob/main/LICENSE; read in full, V, 2026-11-28; gated false). Commercial class: TERRITORY-EXCLUDED + CONDITIONAL. Key sentences: "Excluded Territories means the European Union, the United Kingdom, the Republic of Korea and the United States of America." ; "You may not use, reproduce, modify, distribute, or display the MiniMax-H3-Image Works or any of their Outputs or results outside the Applicable Territory." (V.4) ; AUP item 1 "Use outside the Applicable Territory" ; IV.1 separate written authorization if "Annualized Revenue of you and/or your affiliates exceeds 1 Million USD, or, you provide Hosted Service(s) to any Third Parties" ; IV.2 must display "MiniMax-H3-Image" in UI of commercial product; V.3 may not use Outputs to improve any other AI model; AUP bans military use, unlabelled machine-generated public content. Governing law Hong Kong. Excluded-territory users must contact MiniMax for a licence. Even the outputs may not be used in EU/UK/KR/US => treat as NOT usable by an EU/UK/US/KR user by default.
- Evidence: V listing/licence/API URLs: https://huggingface.co/api/models/Comfy-Org/MiniMax-H3-Image/tree/main?recursive=true ; https://huggingface.co/api/models/leejet/MiniMax-H3-GGUF/tree/main ; https://huggingface.co/MiniMaxAI/MiniMax-H3-Image/raw/main/LICENSE
- Notes/risks: w4a8 / int8_convrot / nvfp4 safetensors need sd.cpp INT8-ConvRot/W4A8 loader (docs/guides/int8_convrot.md: "ComfyUI convrot_w4a4 and asym_w4a8_int8 safetensors load directly"); nvfp4_awq not documented as supported. Heavy; ClipProj is community PoC.

### P-H3-Image (guide: docs/models/p_h3_image.md)  *** TERRITORY-EXCLUDED (inherits MiniMax H3 licence) ***
- Tasks: txt2img + reference-image editing (auto-prepends "Edit <Picture 1>. " to plain edit prompts).
- Params: ~20B class (bf16 40.47 GB) [derived]; MiniMax-H3 DiT arch, single-frame VAE, Qwen3-VL-4B + text connector (or MiniMax-H3 32B encoder).
- Recipe: `p-h3-image` (diffusion_model, llm, llm_vision, embeddings_connectors, vae).
- Defaults: euler, cfg 1.0, steps 8, --sigmas p-h3-image, default 2912x2912 upstream (dims divisible by 32; smaller reduces memory), --rng cpu, --offload-to-cpu, VAE tiling default 256 px. 
- Components (PrunaAI/P-H3-Image-Comfy, V; repo is also named P-Image-OSS-Comfy): diffusion_models: p-h3-image_bf16 40,468,411,160 (sha 822f43d454a6139b16c976ad8854ece1914f38800f28fbd117759ca973739026); _int8_convrot 21,213,068,840 (sha b156fd4fe9d169e58cb2b07f9594ec740ff8f0e052d62b009e6dd034de5865e7); _w4a8 13,362,068,864 (sha 12ea30d6fde736dd69ef16658ce9438823a06e351ac3fa335cc4a3ce6bb17a43). text_encoders (Qwen3-VL-4B + connector): bf16 9,138,027,824; int8_convrot 5,120,870,504; w4a8 3,575,536,021 (prompt_upsampler files not needed: 19.3 / 9.75 / 6.72 GB). vae: p-h3-image_vae_bf16 5,559,036,680 (sha a1f2a7a98d0f2d1e761656fc5701dd43d7cf46d1bbdaa5d866a3e961e97487d7); _int8_convrot 3,146,996,440. loras/p-h3-image_lora_bf16 1,956,195,360 (not needed). Alternative encoder: MiniMax-H3 32B (leejet/MiniMax-H3-GGUF Q4_K_M 18.22 GB).
  - NOTE: the guide's example file `qwen3vl_4b_bf16.safetensors` + separate `p-h3-image_text_connector.safetensors` (from PrunaAI/P-H3-Image text_connector/, ~size not fetched) is an alternative to the combined text_encoder file.
- CPU set: w4a8 DiT 13,362,068,864 + w4a8 TE 3,575,536,021 + VAE int8 3,146,996,440 = 20,084,601,325 (20.08 GB; VAE bf16 instead -> 22.50 GB). GPU set: int8 DiT 21,213,068,840 + int8 TE 5,120,870,504 + VAE bf16 5,559,036,680 = 31,892,976,024 (31.89 GB).
- Licence: repo LICENSE = "MiniMax H3 COMMUNITY LICENSE AGREEMENT" (V, read: https://huggingface.co/PrunaAI/P-H3-Image-Comfy/raw/main/LICENSE; repo also ships LICENSE-APACHE and NOTICE). Same Excluded Territories sentence: "the European Union, the United Kingdom, the Republic of Korea and the United States of America"; V.4 same no-use-outside-territory incl. Outputs. Commercial threshold differs from H3-Image: separate authorization if "commercial products and services generate more than 20 million US dollars ... in yearly revenue" (IV.1); must display "MiniMax H3" in commercial UI. Class: TERRITORY-EXCLUDED + CONDITIONAL. Gated: not checked (API call was not made; listing was public => not gated, V by anonymous listing).
- Memory figure in guide: encoder "about 5 GB for the INT8 ConvRot file, versus 18 GB for the 32B encoder in Q4_K_M".
- Notes/risks: biggest VAE in the catalogue (5.6 GB bf16). Whether w4a8 DiT works acceptably in sd.cpp is CLAIMED (loader exists per int8_convrot.md).

### MiniT2I (guide: docs/models/minit2i.md)  -- TINY
- Tasks: txt2img only (512x512 in guide examples). Pixel/latent detail: guide lists only DiT + flan-t5-large, NO VAE slot.
- Params: B-16 transformer file 1,032,534,472 B (fp32 => ~258M params, derived); L-16 variant 3,647,124,768 B (~0.91B) exists in repo but guide example uses minit2i-b-16.
- Recipe: `minit2i` (diffusion_model, t5xxl).
- Defaults: steps 100, cfg 6, euler, 512x512; macOS Metal example adds --rng cpu --threads 8 --backend metal.
- Components: diffusion_model: MiniT2I/MiniT2I minit2i-b-16/transformer/diffusion_pytorch_model.safetensors 1,032,534,472 sha256 5114de36379acd45f810001d9da82d48f96559ce4428cde7a79b1e724983ced1 (V); minit2i-l-16 3,647,124,768 sha 290775640b27b7cc743c4f79a244aab2b5f460d285ea42f569144b38cbb03633. t5xxl slot: google/flan-t5-large model.safetensors 3,132,668,804 sha a9dd06ce490f139af36e9eb77dd3758b4fd07a08a73d5a1abe5ff2591e2d388e (V, fp32). No GGUF/quant offered; (C: a flan-t5 GGUF may exist, not checked).
- CPU set: 1,032,534,472 + 3,132,668,804 = 4,165,203,276 (4.17 GB). GPU set (same, or L-16): B-16 4.17 GB; L-16 3,647,124,768 + 3,132,668,804 = 6,779,793,572 (6.78 GB).
- Licence: card license:mit, gated false, sha 5b4da2870d1554992670d1005567e9d55b1b37bb (V hub API). flan-t5-large Apache-2.0 (C; not opened). Commercial: yes.
- Memory/speed: none in guide. 100 steps at 512 is slow-ish per image but model is small => very CPU-friendly.
- Evidence: V https://huggingface.co/api/models/MiniT2I/MiniT2I/tree/main?recursive=true ; https://huggingface.co/api/models/google/flan-t5-large/tree/main
- Notes: research-grade small model (project created 2026-06), quality likely far below SDXL-class (C/inference). The only family here under 5 GB total.

### MOSS-Image (guide: docs/models/moss_image.md)
- Tasks: txt2img (Base, SFT); edit via LoRA on SFT (HQ armV5 LoRA; chinoll LoRA for Base/SFT in DGL); inline prompt images (needs Qwen3.5 vision mmproj). Prompt enhancement not included.
- Params: 5.08B DiT (card safetensors total 5,082,308,624 V, OpenMOSS-Team/MOSS-Image-Base); FLUX.2 VAE; Qwen3.5-9B LLM encoder; external tokenizer.json required.
- Recipes: `moss-image-base`, `moss-image-sft` (diffusion_model, llm, tokenizer, vae, tae).
- Defaults (CLI): cfg 3.0, 1024x1024, --offload-to-cpu; steps not set in guide (default); discrete scheduler flow shift 5 (override --flow-shift); skip_layers=[22] on negative predictor (automatic); dims divisible by 16; edit: cfg 3.0, reference long edge <=1024.
- Components: diffusion GGUF leejet/MOSS-Image-SFT-GGUF (V): Q2_K 2,212,633,440; Q3_K 2,695,699,296; Q4_0 3,327,400,800 sha b59d2461fa431d670471f74ab54fd90a0bfb36799fd3ffbec1cf103568a883b8; Q4_K 3,327,400,800 sha 902dbb0364d8b313cd91792b3cfe7c87b987386f0c5414986f3f1027b82b2225; Q5_K 3,921,943,392; Q6_K 4,553,644,896; Q8_0 5,705,571,168 sha 740040af6492ae5f951d5b7a8cb56927c1a02e64696f4bd4bd124bb798ce5635. Base GGUF leejet/MOSS-Image-Base-GGUF (V): identical sizes; Q4_0 sha a169e66ce44abead7a8961e267d5a35ff823573cbac178b427844098afd5f312; Q4_K sha bf696d92122756ddcc6518d8ef9ffd648fa1de0931571432e0c43837d7f1371b; Q8_0 sha 6ba3482cac7377417c1bbcc8918f9beea4188a2a0609bdced308cd461a3439ce. Also Comfy-Org/MOSS-Image safetensors (incl. int8_convrot_attn used in guide; sizes not fetched).
  - llm: unsloth/Qwen3.5-9B-GGUF (V): Q4_K_M 5,680,522,464 sha 03b74727a860a56338e042c4420bb3f04b2fec5734175f4cb9fa853daf52b7e8; Q8_0 9,527,502,048 sha 809626574d0cb43d4becfa56169980da2bb448f2299270f7be443cb89d0a6ae4; Q3_K_S 4,316,865,760; UD-IQ2_M 3,649,365,216; BF16 17,920,697,312; mmproj-BF16 921,705,024 (needed for inline images/HQ edit).
  - vae: FLUX.2 ae.safetensors 336,211,292 (BFL FLUX.2-dev, gated repo; Comfy-Org/MOSS-Image vae/ copy is the ungated alternative, size not fetched). tokenizer.json from OpenMOSS-Team/MOSS-Image-Base tokenizer/ (size not fetched, ~10-20 MB, C).
- CPU set: SFT Q4_K 3,327,400,800 + Qwen3.5-9B Q4_K_M 5,680,522,464 + VAE 336,211,292 = 9,344,134,556 (9.34 GB). GPU set: Q8_0 5,705,571,168 + Q8_0 9,527,502,048 + 336,211,292 = 15,569,284,508 (15.57 GB). (+mmproj 0.92 GB, + LoRA for edit)
- Licence: OpenMOSS-Team/MOSS-Image-Base card license apache-2.0, LICENSE file present, gated false, sha 85975793d8b3d432f1b6e27f352abaa4c2a4c0d3 (V). Commercial: yes. Qwen3.5-9B Apache-2.0 (C). FLUX.2 VAE: from FLUX.2-dev repo (non-commercial dev licence applies to the dev model; VAE licence not read -> use Comfy-Org copy and check; mark unclear for VAE).
- Memory figures in guide: none. 
- Evidence: V listings https://huggingface.co/api/models/leejet/MOSS-Image-{SFT,Base}-GGUF/tree/main ; https://huggingface.co/api/models/unsloth/Qwen3.5-9B-GGUF/tree/main
- Notes: encoder (9B) is bigger than the DiT; Edit requires third-party LoRAs (akhaliq armV5; chinoll). 

### Ovis-Image (guide: docs/models/ovis_image.md)
- Tasks: txt2img (strong text rendering, C from card tags "image generation").
- Params: 7.37B DiT (safetensors total 7,370,449,728, V on ATH-MaaS/Ovis-Image-7B = AIDC-AI/Ovis-Image-7B mirror redirect); Ovis 2.5 (2B) encoder; FLUX.1 VAE.
- Recipe: `ovis-image` (diffusion_model, llm, vae, tae).
- Defaults: guide CLI example only cfg 5.0 + --offload-to-cpu; steps/sampler default (C upstream ~50 steps); 
- Components: diffusion GGUF leejet/Ovis-Image-7B-GGUF (V): only Q4_0 4,200,182,496 sha 59832ca60a34671579fdc95b48dd772c6014b793b497b4bdadf1f3017d1a0125 ; Q8_0 7,866,528,480 sha df9eb46ba49c392c6acd2b5762d11b508506a8f378ea8c231d3aec65a8b9c678. Comfy-Org/Ovis-Image split_files: diffusion_models/ovis_image_bf16 14,740,943,536; text_encoders/ovis_2.5.safetensors 5,140,950,080 (sha f453ee5e7a25cb23cf2adf7aae3e5b405f22097cb67f2cfcca029688cb3f740d) (no GGUF of the encoder); vae = FLUX.1 ae 335,304,388.
- CPU set: Q4_0 4,200,182,496 + ovis_2.5 5,140,950,080 + VAE 335,304,388 = 9,676,436,964 (9.68 GB). GPU set: Q8_0 7,866,528,480 + 5,140,950,080 + 335,304,388 = 13,342,782,948 (13.34 GB).
- Licence: apache-2.0 (card tag, LICENSE+NOTICE files, gated false, sha 41be1c5821a92c970d63d7eb595a2fd3fe32b22e) V. Commercial yes. FLUX.1-schnell VAE Apache-2.0 (C, from schnell repo tag; models-large.md V).
- Evidence: V https://huggingface.co/api/models/leejet/Ovis-Image-7B-GGUF/tree/main ; https://huggingface.co/api/models/Comfy-Org/Ovis-Image/tree/main?recursive=true
- Notes: no Q4_K/Q5/Q6 GGUF; only two quants. Encoder only safetensors (5.1 GB).

### PiD - NVIDIA Pixel Diffusion Decoder (guide: docs/models/pid.md)  *** NON-COMMERCIAL ***
- Tasks: image->image upscale/decode (4x; 512->2048 or 1024->4096), runs as an edit pipeline: -r reference image REQUIRED; it encodes with a matching VAE then PiD decodes directly to RGB. NOT txt2img (guide DGL names a "txt2img" example but CLI requires -r). Prompt-conditioned.
- Params: PiD checkpoint ~1.36B (bf16 2.72 GB => ~1.36B, derived); Gemma 2 2B text encoder.
- Recipes: `pid`, `pid-15`, `pid-sd3`, `pid-15-sd3`, `pid-flux2`, `pid-15-flux2`, `pid-qwen-image`, `pid-15-qwen-image` (diffusion_model, llm, tokenizer, vae). PiD 1.5 = v1.5 checkpoints.
- Defaults: 4 steps (distilled), cfg 1.0, -H/-W 2048 (512->2048 variant), --rng cpu, --vae-format flux|sd3|flux2|wan to match the VAE; needs external Gemma-2 tokenizer.json (google/gemma-2-2b, likely gated => C; save as tokenizer_gemma2.json).
- Components (Comfy-Org/PixelDiT, V): diffusion_models: pid_flux1_512_to_2048_4step_bf16 2,724,747,428 (sha 24522f755cf340adac0c3739a38fecebbcbb75af1e8e687b8a241e8b01ff02e0); pid_flux1_1024_to_4096_4step_bf16 2,724,747,428; _mxfp8 1,512,691,998; pid_1.5_flux1_1024_to_4096_4step_bf16 2,800,450,070 (sha dc6db44... is the int8 file: int8_convrot 1,584,813,952 sha dc6db44ceace9d70647ac5aa5c11f66af6e895fd73149dd3848bb46269db44e4); pid_flux2_512_to_2048_4step_bf16 2,725,779,636; pid_sd3_512_to_2048 2,724,747,428; pid_qwenimage_* 2,724,747,428 ; pid_sdxl_1024_to_4096 2,724,636,836; pixeldit_1300m_1024px_bf16 2,604,985,230 (base T2I PixelDiT, not in sd.cpp guide). text_encoders: gemma_2_2b_it_elm_bf16 5,232,958,571 (sha 94f81ae... xet; lfs sha not captured; oid b38ea9b8), gemma_2_2b_it_elm_fp8_scaled 2,618,902,308 (lfs sha 87692b2ab1714028e29910ea645d96db656505ca0805051048d2298b225c02d1). VAE: user supplies FLUX.1 ae.safetensors 335,304,388 (also in nvidia/PiD checkpoints/ae.safetensors) / flux2_ae 336,211,292 / sd3 vae / QwenImage_VAE_2d.
- CPU set: pid_flux1_512_to_2048 mxfp8 1,512,691,998 (if loader supports; else int8_convrot pid_1.5 1,584,813,952) + Gemma fp8_scaled 2,618,902,308 + FLUX VAE 335,304,388 = 4,466,908,694 (4.47 GB); safe (bf16 files): 2,724,747,428 + 2,618,902,308 + 335,304,388 = 5,678,954,124 (5.68 GB). GPU set: bf16 2,724,747,428 + Gemma bf16 5,232,958,571 + 335,304,388 = 8,293,010,387 (8.29 GB). Small, but 2048x2048 output decode in pixel space is compute-heavy (C).
- Licence: guide: "At the time of the initial PiD release, the official weights are under the NSCLv1 non-commercial license." Comfy-Org/PixelDiT repo has a LICENSE file (3,997 B; text read below if fetched). nvidia/PiD card carries NO license tag (V, hub API), gated false, sha 1b9b0872cef786e527ecc5f12b5ab2e6a02d55a4; base_model list includes FLUX.1-dev/FLUX.2-dev (non-commercial) and Z-Image. Class: NON-COMMERCIAL (guide, C until LICENSE text read).
- Evidence: V listing https://huggingface.co/api/models/Comfy-Org/PixelDiT/tree/main?recursive=true ; V card https://huggingface.co/api/models/nvidia/PiD
- Notes: not a generator, a post-processor/upscaler for latents of Flux/Flux2/SD3/Qwen-Image/Z-Image; useful as "upscale" tool. Must match VAE format to the checkpoint backbone.

### Z-Image L2P (guide: docs/models/z_image_l2p.md)
- Tasks: txt2img, pixel-space (no VAE).
- Params: Z-Image-Turbo-based S3-DiT, ~6B (bf16 11.8 GB per guide => ~5.9B); text encoder Qwen3-4B.
- Recipe: `z-image-l2p` (diffusion_model, llm).
- Defaults: 30 steps, cfg 2.0, euler, 1024x1024 (multiples of 16), do NOT pass --vae, pass `--type bf16`.
- Components: diffusion_model zhen-nan/L2P model-1k-merge.safetensors 19,569,401,798 B (F32 partially; sha e785acf53a336bb2c10640a640116fd0bb770ffc7e84d2440b8ad6e7b420c666) (V); guide: `--type bf16` "reduces the diffusion model from about 18.6 GB to 11.8 GB". No GGUF of L2P in guide (C: could self-convert with sd.cpp --type q8_0/q4_K, untested). llm: Qwen3-4B(-Instruct-2507) GGUF unsloth: Q4_K_M 2,497,281,120 sha 3605803b982cb64aead44f6c1b2ae36e3acdb41d8e46c8a94c6533bc4c67e597; Q8_0 4,280,405,600 sha 391c1e410fd9f4cf2de2b510273b56a84c19ce18f4fa3bfb3774031dac4ef068 (from models-large.md, V). 
- CPU set: download 19,569,401,798 (loaded as bf16 ~11.8 GB RAM) + Q4_K_M 2,497,281,120 => loaded footprint ~14.3 GB, download 22.07 GB. GPU set: bf16 ~11.8 GB + Q8_0 4,280,405,600 = ~16.1 GB (download 23.85 GB).
- Licence: apache-2.0 (card tag; gated false; sha df14648875b75b880a639ba715e9b3ea2aaf2b4f; V). Commercial yes (Z-Image-Turbo base is Apache-2.0, C).
- Memory: guide figures above (18.6 -> 11.8 GB).
- Evidence: V https://huggingface.co/api/models/zhen-nan/L2P/tree/main?recursive=true and /zhen-nan/L2P
- Notes: heavy compared to Z-Image Turbo GGUF Q4_K 3.86 GB; research model (arXiv 2605.12013); single-file F32.
- PiD licence text READ (V): https://huggingface.co/Comfy-Org/PixelDiT/raw/main/LICENSE = "NVIDIA License": "3.3 Use Limitation. The Work and any derivative works thereof only may be used or intended for use non-commercially. ... 'non-commercially' means for research or evaluation purposes only." => class RESEARCH-ONLY / non-commercial (outputs not addressed in text). Gated: no.

### SeFi-Image (guide: docs/models/sefi_image.md)  *** NON-COMMERCIAL, GATED ***
- Tasks: txt2img (semantic-first dual-stream diffusion; bilingual EN/ZH text rendering). Families Base / RL / turbo at 1B / 2B / 5B.
- Params: 1B ~1.18B (transformer 2,355,258,912 B bf16), 5B ~4.97B (9,945,277,304 B bf16) [derived]; Flux2-style dual-time transformer; Flux2 VAE; Qwen3-VL-2B (1B/2B) or Qwen3-VL-4B (5B) encoder.
- Recipe: `sefi-image` (= "SeFi Image 5B RL"; diffusion_model, llm, vae, tae). Others only via CLI/DGL.
- Defaults (guide table): Base and RL: 50 steps, cfg 4.0, `--extra-sample-args sefi_alpha=0.3`; turbo: 4 steps, cfg 1.0, alpha 1.0 (default). 1024x1024, --offload-to-cpu; 5B turbo "needs streaming on 12 GiB VRAM": `--max-vram 8`. RL needs the dual-stream sampler (DGL `sefi::sample`).
- Components: transformer + encoder must be PREPARED with repo conversion scripts (guide: "Prepare the transformer and text encoder from the source repository root, using the conversion scripts") -> no ready sd.cpp-format files from the authors. Official repos (SeFi-Image/SeFi-Image-{1B,2B,5B}-{Base,RL,turbo}; names seen: SeFi-Image-5B-turbo, SeFi-Image-5B-Base, SeFi-Image-1B-turbo), diffusers layout:
  - 5B-turbo transformer shards (V): 1,957,083,864 + 1,927,158,848 + 1,816,402,200 + 1,993,615,424 + 1,971,463,936 + 279,553,032 = 9,945,277,304 (bf16; sha masked by proxy). Qwen3-VL-4B-Instruct copy inside repo (2 shards, ~8 GB). repo usedStorage 19,003,212,938.
  - 1B-turbo (V): transformer 1,980,323,248 + 374,935,664 = 2,355,258,912; Qwen3-VL-2B-Instruct model.safetensors 4,255,140,312; its own VAE 168,120,878 (guide instead says use Flux2 ae.safetensors 336,211,292 from the gated FLUX.2-dev repo).
  - Community GGUF (realrebelai/SeFi-Image-5B-Base, V listing): Q5_K_S 3,769,002,912; Q5_K_M 3,777,828,768; Q6_K 4,144,101,792; Q8_0 5,335,073,184 sha 07796aabcfbd97f9335c89c5f4bb790f3809f66b8f47eb63001afc57e2733611; transformer bf16 9,945,277,336; SeFi_Qwen3-VL-4B_text_bf16 8,044,988,120; SeFi_VAE 168,120,878. Made for ComfyUI; sd.cpp compatibility NOT verified (C). No Q4 exists.
  - Q4_K_M/Q8_0 Qwen3-VL-4B GGUF from Qwen (see Mage-Flow section: 2,497,281,664 / 4,280,406,144) may substitute for --llm (C, guide says "convert").
- CPU set: 1B-turbo (official files): 2,355,258,912 + Qwen3-VL-2B bf16 4,255,140,312 + Flux2 VAE 336,211,292 = 6,946,610,516 (6.95 GB), 4 steps. 5B-turbo with community Q5_K_S + Qwen3-VL-4B Q4_K_M + VAE = 3,769,002,912 + 2,497,281,664 + 336,211,292 = 6,602,495,868 (6.60 GB, UNVERIFIED compat). GPU set: 5B community Q8_0 5,335,073,184 + Qwen3-VL-4B Q8_0 4,280,406,144 + 336,211,292 = 9,951,690,620 (9.95 GB, unverified); official-only (bf16 DiT + bf16 encoder + VAE) = 9,945,277,304 + 8,044,988,120 + 336,211,292 = 18,326,476,716 (18.33 GB).
- Licence: CC BY-NC 4.0 (card license:cc-by-nc-4.0 on SeFi-Image/SeFi-Image-5B-turbo, V hub API; gated "auto" with click-through "SeFi-Image Non-Commercial License Agreement ... You agree to use SeFi-Image checkpoints for non-commercial purposes only"). Class: NON-COMMERCIAL; gated YES (auto-approve, needs HF login + acceptance; 401 for org page). Other SeFi variants assumed same (C; search snippets show same text for 5B-Base).
- Memory: guide: 5B "needs streaming on 12 GiB VRAM" (--max-vram 8). 
- Evidence: V https://huggingface.co/api/models/SeFi-Image/SeFi-Image-5B-turbo (+ /tree/main/transformer) ; https://huggingface.co/api/models/SeFi-Image/SeFi-Image-1B-turbo/tree/main?recursive=true ; https://huggingface.co/api/models/realrebelai/SeFi-Image-5B-Base/tree/main?recursive=true
- Notes/risks: non-commercial + gated + needs conversion scripts => poor fit for an unattended agent install; the FLUX.2-dev VAE is also a gated BFL repo (use another copy such as Comfy-Org's or nvidia/PiD checkpoints/flux2_ae.safetensors). 

### SenseNova U1.5 (guide: docs/models/sensenova_u1.md)
- Tasks: txt2img only (non-thinking). Editing, visual understanding, interleaved generation, thinking-mode NOT implemented in sd.cpp. Pixel-space diffusion in RGB; no VAE, no separate text encoder.
- Params: card safetensors total 17,532,854,464 (BF16) (V) although named "8B MoT" (Mixture-of-Transformers; per-branch 8B) .
- Recipe: none in Web UI table; server must be started with `--model <full repo directory>` and browser uses "Command-line model (all features)".
- Defaults: 50 Euler steps, cfg 4, --flow-shift 3, seed 42, --rng cuda (official match), empty negative prompt, 2048x2048 trained (1:1; multiples of 32; lower res outside training buckets), 
- Components: sensenova/SenseNova-U1.5-8B-MoT (sha a2462cc1b549bace2c0896143bbbcbb3fa217c76; V), 8 shards: 4,966,078,840; 4,932,742,056; 4,983,075,328; 4,949,521,032; 4,932,725,616; 4,999,870,800; 4,932,725,608; 369,118,856 = 35,065,858,136 B total (bf16). Need whole directory incl. model.safetensors.index.json and tokenizer files (vocab.json 3,383,407; merges.txt 1,670,344; tokenizer_config.json 63,546; added_tokens.json 8,005; special_tokens_map.json 39,951). No GGUF/quantised variant listed in guide or repo (C: sd.cpp might quantise at load with --type, untested).
- CPU set = GPU set (bf16 only): 35,065,858,136 (35.07 GB). A 2048x2048 50-step run on CPU would be extremely slow (inference, C).
- Licence: apache-2.0 (card tag, gated false) (V). Commercial: yes.
- Evidence: V https://huggingface.co/api/models/sensenova/SenseNova-U1.5-8B-MoT and /tree/main
- Notes: largest RAM need among these families and only 1 supported task; no memory figures in guide.

## Auxiliary guides (adapters; DGL only)

### PhotoMaker (guide: docs/models/photo_maker.md)
- Tasks: identity-preserving personalisation (adapter) on an SDXL base model; "Currently supported only through dgl" (DGL editor in web UI); NOT in the recipe list.
- Works with: SDXL checkpoints ONLY (guide: "PhotoMaker is SDXL-only"). Needs SDXL VAE (guide places VAE on CPU), identity images dir.
- Components: PhotoMaker v1 bssrdf/PhotoMaker photomaker-v1.safetensors 933,571,072 sha256 21b907eed072fa9fdbe7418384b50f448856d497f702114f4a43bd7d7ac7ee19 (V; original .bin unsupported); PhotoMaker v2 bssrdf/PhotoMakerV2 photomaker-v2.safetensors 1,799,451,104 sha256 d8eb97bf67f248c458fd30b5acda51a37920a7cef898fed829d2c9e9c346b23d (V); v2 also needs `id_embeds.npy` made by scripts/face_detect.py using insightface + diffusers + NumPy (external Python).
- Defaults: prompt must have class word + trigger `img` ("a woman img"), CFG 5, 1024x1024, style_strength 0-100 -> switch step = floor(steps*strength/100).
- Added size on top of SDXL: +0.93 GB (v1) / +1.80 GB (v2). 
- Licence: Apache-2.0 (TencentARC/PhotoMaker-V2 card tag license:apache-2.0, gated false, V). The bssrdf conversion repos' own licence tags not read (C: inherit). v2 face-embedding path uses InsightFace models (antelopev2) which are widely stated as non-commercial research only (C, not verified here) => v2 effectively non-commercial unless checked.
- Evidence: V https://huggingface.co/api/models/bssrdf/PhotoMaker/tree/main ; /bssrdf/PhotoMakerV2/tree/main ; /TencentARC/PhotoMaker-V2

### PuLID-Flux (guide: docs/models/pulid.md)
- Tasks: identity-preserving generation (adapter) for FLUX.1 dev or schnell; DGL only; embedding pre-computed with external Python (scripts/pulid_extract_id.py needing insightface, facexlib, eva-clip, torchvision, opencv, PyTorch).
- Works with: FLUX.1 dev (steps 20, guidance 3.5) or FLUX.1 schnell (docs/models/flux.md components: DiT + clip_l + t5xxl + VAE). v0.9.x only (v0.9.1 tested; v1.1 unsupported).
- Components: guozinan/PuLID (sha 492b1451255dc9d9bc3c857259690b5f8b998d4a, V): pulid_flux_v0.9.1.safetensors 1,142,099,520 sha256 92c41c3af322b02e58e1b32842e4601e08c8f16ec1fe80089dbe957df510f51d ; pulid_flux_v0.9.0.safetensors 1,142,099,520 sha256 14e3c257ae88643412db0f6d239f55132cd5487107ed33944c54339284cbe1e6 ; (pulid_v1.1.safetensors 984,405,232 and pulid_v1.bin 1,582,858,505 are SDXL-era / unsupported).
- Defaults: strength 0.7-1.2 typical; start_sigma/end_sigma optional; VAE decode at 1024 may exceed GPU memory -> decode on CPU.
- Added size on top of FLUX.1: +1.14 GB.
- Licence: card license:apache-2.0, gated false (V). Caveats: FLUX.1 dev base is non-commercial (see models-large.md); schnell is Apache-2.0; embedding extraction depends on InsightFace/EVA-CLIP weights (InsightFace models commonly non-commercial, C).
- Evidence: V https://huggingface.co/api/models/guozinan/PuLID and /tree/main
- Notes: guide says contributor validated on Vulkan and CPU only.

## Summary table (sizes in GB = 1e9 bytes; "CPU set"/"GPU set" as defined in brief; ~ = partially unverified)
| family | tasks | params | CPU set GB | GPU set GB | steps | licence class | gated |
|---|---|---|---|---|---|---|---|
| LongCat-Image | txt2img, edit (Edit, Edit-Turbo) | ~6B | 8.68 (Q4_K_M + Qwen2.5-VL Q4_K_M + VAE) | 15.14 (Q8_0 + Q8_0 + VAE; +0.85 mmproj for edit) | n/s in guide (cfg 5, euler, shift 3) | yes (Apache-2.0) | no |
| Mage-Flow (Base/Turbo/Edit) | txt2img, edit | ~4.1B | 7.00 (int8_convrot Turbo + Q4_K_M + VAE) | 12.86 (bf16 + Q8_0 + VAE) | 30 base; 4 turbo | yes (MIT) | no |
| Ming-Image 0.1 Design | txt2img RGBA/design | 6B (+16B-class MoE TE) | ~19.24 (int8 + w4a8 TE, TE choice unverified; guide-conformant 43.11) | 32.07 (bf16 + int8 TE; guide-conformant 49.24) | 12 (cfg 1) | yes (MIT tag) | no |
| MiniMax-H3-Image | txt2img, edit (16 refs) | ~20B | 17.29 (w4a8 + P-H3 TE w4a8 + VAE) | 27.27 (int8 + P-H3 TE int8 + VAE) | 6 (cfg 1) | TERRITORY-EXCLUDED (EU, UK, South Korea, USA, incl. Outputs) + >1M USD revenue / hosting needs authorization | no |
| MiniT2I | txt2img (512) | ~0.26B (L: 0.9B) | 4.17 | 4.17 (L-16: 6.78) | 100 (cfg 6) | yes (MIT) | no |
| MOSS-Image Base/SFT | txt2img, edit via LoRA | 5.08B | 9.34 | 15.57 | n/s (cfg 3) | yes (Apache-2.0) | no |
| Ovis-Image 7B | txt2img | 7.37B | 9.68 | 13.34 | n/s (cfg 5) | yes (Apache-2.0) | no |
| P-H3-Image | txt2img, edit | ~20B | 20.08 (w4a8 + w4a8 TE + int8 VAE) | 31.89 | 8 (cfg 1) | TERRITORY-EXCLUDED (inherits MiniMax H3 licence: EU, UK, South Korea, USA) + >20M USD revenue authorization | no (unverified) |
| PiD / PiD 1.5 | image upscale/decode (needs -r) | ~1.36B | 4.47 (5.68 safe bf16) | 8.29 | 4 | NON-COMMERCIAL (NVIDIA License: research/evaluation only) | no |
| SeFi-Image 1B/2B/5B | txt2img | 1.2B / ~2B / 5.0B | 6.95 (1B turbo official) / 6.60 (5B, unverified GGUF) | 9.95 (unverified) / 18.33 (official bf16) | 4 turbo; 50 base/RL | NON-COMMERCIAL (CC BY-NC 4.0) | YES (auto click-through) |
| SenseNova U1.5 | txt2img only | 17.5B (total) | 35.07 | 35.07 | 50 (cfg 4, shift 3) | yes (Apache-2.0) | no |
| Z-Image L2P | txt2img (pixel space) | ~5.9B | ~14.3 loaded (22.07 download) | ~16.1 loaded (23.85 download) | 30 (cfg 2) | yes (Apache-2.0) | no |
| PhotoMaker (adapter) | SDXL identity adapter, DGL only | n/a | +0.93 (v1) / +1.80 (v2) on top of SDXL | same | n/a | yes (Apache-2.0; InsightFace dependency for v2 unverified) | no |
| PuLID-Flux (adapter) | FLUX.1 identity adapter, DGL only | n/a | +1.14 on top of FLUX.1 | same | 20 (dev) | yes (Apache-2.0 adapter; FLUX.1 dev base non-commercial) | no |

---

# Part C

## Shared components

- FLUX.1 VAE (ungated): Comfy-Org/Z-Image-Turbo @ 6fc90a3b1b653e935a0d175e260736de25b84df5, split_files/vae/ae.safetensors 335,304,388, sha256 afc8e28272cd15db3919bacdb6918ce9c1ed22e96cb12c4d5ed0fba823529e38. V
- FLUX.2 VAE (ungated): Comfy-Org/Flux-2-Klein-4B @ 5b3abca5c0dc1ecd4eaf3340868d09063fc1c965 (apache-2.0, ungated; HF redirect from Comfy-Org/flux2-klein-4B), split_files/vae/flux2-vae.safetensors 336,211,292, sha256 868fe7b343cc8f3a19dbcfcafbc3d5f888802be3f89bd81b65b3621a066ce8f3. V. A second copy in Comfy-Org/Flux-2-Dev is 336,213,556 B, sha256 d64f3a68e1cc4f9f4e29b6e0da38a0204fe9a49f2d4053f0ec1fa1ca02f9c4b5 (differs, so pin one). Small decoder alternative: black-forest-labs/FLUX.2-small-decoder @ a3efc24f613ef42d9428af62fdbd6f5fd8856c4a, apache-2.0, ungated, small_decoder.safetensors 111,801,980 (decoder only; whether sd.cpp accepts it is C).
- Qwen-Image VAE: Comfy-Org/Qwen-Image @ 1f12b17be14c89b026c51a91d67c32f84bb047bc (apache-2.0) / Qwen-Image_ComfyUI split_files/vae/qwen_image_vae.safetensors 253,806,246, sha256 a70580f0213e67967ee9c95f05bb400e8fb08307e017a924bf3441223e023d1f. V
- clip_l / t5xxl: comfyanonymous/flux_text_encoders @ 6af2a98e3f615bdfa612fbd85da93d1ed5f69ef5 (apache-2.0, ungated): clip_l 246,144,152 (660c6f5b1abae9dc498ac2d21e1347d2abdb0cf6c0c0c8576cd796491d9a6cdd); t5xxl_fp16 9,787,841,024; t5xxl_fp8_e4m3fn 4,893,934,904. V
- city96/t5-v1_1-xxl-encoder-gguf @ 005a6ea51a7d0b84d677b3e633bb52a8c85a83d9 (apache-2.0): Q3_K_S 2,099,467,456; Q4_K_S 2,738,574,528; Q4_K_M 2,896,123,072 (6be2b0b7e2de7cf2919340c88cb802a103a997ce46c53131cec91958c1db1af4); Q5_K_M 3,386,856,640; Q6_K 3,908,261,056; Q8_0 5,061,584,064 (9ec60f6028534b7fe5af439fcb535d75a68592a9ca3fcdeb175ef89e3ee99825); f16 9,526,060,224. V

---

### Stable Diffusion 1.x / 2.x / SDXL, Turbo variants, inpaint checkpoints (guide: docs/models/sd.md)
- Tasks: txt2img, img2img; inpaint (dedicated inpaint checkpoints, 9-channel UNet; V per recipes sd1-inpainting, sd2-inpainting, sdxl-inpainting); ControlNet (recipes sd1-controlnet = lllyasviel/control_v11p_sd15_canny, sdxl-controlnet = diffusers/controlnet-canny-sdxl-1.0). Turbo variants are 1-step distilled.
- Params: SD1.5 859,520,964 (UNet ~0.86B); SD2.1 / SD-Turbo 865,910,724; SDXL base UNet ~2.6B (single file 6.94 GB fp16). Latent-diffusion UNet + CLIP text encoder(s); the checkpoint is a single file containing UNet, CLIP and VAE.
- Recipe ids (V): sd1-checkpoint, sd2-512-checkpoint, sd2-768-checkpoint, sdxl-checkpoint, sd-turbo, sdxl-turbo, sd1-inpainting, sd2-inpainting, sdxl-inpainting, sd1-controlnet, sdxl-controlnet (sdxs is under distilled SD).
- Defaults (V recipes): sd1/sd2-512 euler cfg 7.5 steps 20 @512; sd2-768 cfg 7.5 @768; sdxl cfg 5 steps 20 @1024; sd-turbo cfg 1 steps 1 @512 scheduler discrete; sdxl-turbo cfg 1 steps 1 @512; sd1-inpainting cfg 7.5/20/512; sd2-inpainting euler_a cfg 7.5/20/512; sdxl-inpainting euler_a cfg 8/20/1024. Optional SDXL VAE fp16-fix to avoid NaN.
- Components (single-file `-m`):
  - model: stable-diffusion-v1-5/stable-diffusion-v1-5 @ 451f4fe16113bff5a5d2269ed5ad43b0592e9a14 (CreativeML OpenRAIL-M; runwayml original removed): v1-5-pruned-emaonly.safetensors 4,265,146,304 (fp32 incl. CLIP+VAE), sha256 6ce0161689b3853acaa03779ec93eafe75a02f4ced659bee03f50797806fa2fa. V
  - GGUF re-quants of SD1.5 (community, gpustack/stable-diffusion-v1-5-GGUF): FP16 2,132,584,864; Q8_0 1,881,241,504; Q4_1 1,763,946,592; Q4_0 1,747,190,784 (all include CLIP+VAE; quant saves little since CLIP/VAE stay fp16). V sizes
  - SD2.1 base 512: Manojb/stable-diffusion-2-1-base @ 0094d483a120f3f33dafbd187ea4aa60d10de75c (openrail++, community re-upload): v2-1_512-ema-pruned.safetensors 5,214,604,494, sha256 df955bdf6b682338ea9b55dfc0d8f3475aadf4836e204893d28b82355e0956d2. V. Official stabilityai/stable-diffusion-2-1 returns 401 (UNVERIFIED).
  - sd-turbo: stabilityai/sd-turbo @ b261bac6fd2cf515557d5d0707481eafa0485ec2: sd_turbo.safetensors 5,214,561,328 (fp32), sha256 3f067a1b943cf162f2b8f8588f6cf5824bd5b4c7d1d88d87164b9ca123616549. V
  - SDXL base: stabilityai/stable-diffusion-xl-base-1.0 @ 462165984030d82259a11f4367a4eed129e94a7b: sd_xl_base_1.0.safetensors 6,938,078,334, sha256 31e35c80fc4829d14f90153f4c74cd59c90b779f6afe05a74cd6120b893f7e5b. V
  - sdxl-turbo: stabilityai/sdxl-turbo @ 71153311d3dbb46851df1931d3ca6e939de83304: sd_xl_turbo_1.0_fp16.safetensors 6,938,081,905; fp32 13,875,761,366. gpustack GGUF: FP16 6,938,053,280; Q8_0 5,040,957,760; Q4_1 4,077,625,728; Q4_0 3,940,010,720. V
  - vae (optional): madebyollin/sdxl-vae-fp16-fix @ 207b116dae70ace3637169f1ddd2434b91b3a8cd (MIT): sdxl.vae.safetensors 334,641,162, sha256 235745af8d86bf4a4c1b5b4f529868b37019a10f7c0b2e79ad0abca3a22bc6e1. V
  - SD1.5 inpaint: stable-diffusion-v1-5/stable-diffusion-inpainting @ 8a4288a76071f7280aedbdb3253bdb9e9d5d84bb (openrail-m): only sd-v1-5-inpainting.ckpt 4,265,437,280 (sha256 c6bbc15e...6b19). V. The ckpt is pickle-based (sd.cpp loads it, but a safety risk to flag).
  - SDXL inpaint: diffusers/stable-diffusion-xl-1.0-inpainting-0.1 @ 115134f363124c53c7d878647567d04daf26e41e (openrail++): diffusers layout only (unet fp16 5,135,178,560), no single-file checkpoint. V. Not loadable with `-m` without a conversion (risk). SD2 inpainting official repo 401 (UNVERIFIED).
- CPU set: SD1.5 GGUF Q4_0 1,747,190,784 B (1.75 GB, single file) or SD1.5 safetensors 4.27 GB; SD-Turbo 5.21 GB fp32 file (sd.cpp can load and quantize on load; C). GPU set: SD1.5 fp16/Q8_0 1.88-2.13 GB; SDXL base 6,938,078,334 B (6.94 GB); SDXL-Turbo Q8_0 5.04 GB.
- Licence: SD1.x CreativeML OpenRAIL-M (commercial yes, with use restrictions; V tag); SD2.1 and SDXL base CreativeML OpenRAIL++-M (yes, use restrictions); SD-Turbo and SDXL-Turbo Stability AI Community Licence (conditional: free for research and for commercial use only if you and affiliates earn under USD 1M a year and register; the card metadata is stale and still shows non-commercial, but the repo LICENSE.md is the Community Licence, V https://huggingface.co/stabilityai/sd-turbo/raw/main/LICENSE.md). Gated: no for the repos above (SD1.5 mirror and Turbo repos are open; stabilityai SD2.1 returned 401).
- Memory/speed: no figures in guide. Estimates only (C): SD1.5 512 runs in about 2-4 GB; SDXL needs about 8 GB or more.
- Evidence: V for all sizes/shas above. URLs: https://huggingface.co/api/models/stable-diffusion-v1-5/stable-diffusion-v1-5/tree/main, .../stabilityai/sd-turbo/tree/main, .../stabilityai/stable-diffusion-xl-base-1.0.
- Notes: SD1.5 inpaint is ckpt-only; SDXL inpaint is diffusers-only; official SD2.x repos are unreadable, so use mirrors. Turbo variants are 512x512 and 1 step with cfg 1.

### Distilled SD: SSD-1B, Segmind-Vega, SDXS, BK-SDM / Tiny SD (guide: docs/models/distilled_sd.md)
- Tasks: txt2img (SDXS also img2img; SD-Turbo-class 1-step).
- Params: SSD-1B ~1.3B UNet; Segmind-Vega 745,225,604 total (V); SDXS-512 ~0.3B UNet (C); BK-SDM-v2-Tiny ~0.33B UNet (C). Pruned/distilled UNets of SD1.5, SD2 or SDXL.
- Recipe ids: sdxs (V; cfg 1, 1 step, 512, euler). Other models run through the generic sd1/sdxl recipes (C).
- Defaults: SDXS cfg 1.0, 1 step, 512x512. SSD-1B and Vega run like SDXL (cfg 5-7, 20-30 steps; C). VegaRT/LCM-LoRA: 4 steps cfg 1 (C).
- Components:
  - SSD-1B: segmind/SSD-1B @ 60987f37e94cd59c36b1cba832b9f97b57395a10 (apache-2.0): SSD-1B-A1111.safetensors 4,465,671,322, sha256 1895a00bfc769a00b0c0c43a95e433e79e9db8a85402b45a33e8448785bde94d. V
  - Segmind-Vega: segmind/Segmind-Vega @ 7714c4363e5856ff974a4f4b068e8691f26d0b40 (apache-2.0): segmind-vega.safetensors 3,293,395,670, sha256 94762e98...53ce. V. Segmind-VegaRT @ 3162e917016cef536fa040ceeeeadd9e09d93e7a is a LoRA (apache-2.0).
  - SDXS-512: akleine/sdxs-512 @ 17ef024d73ebee1db9b0643f9c90454dae6c5772 (openrail++): sdxs.safetensors 882,587,118, sha256 6cca5bfd...980f. V. akleine/sdxs-09 @ baed838f4d9dadf5ac369570d45ddc72c1cb1ad4: sdxs09.safetensors 1,342,124,230 (sha256 2618f142...89c). concedo/sdxs-512-tinySDdistilled-GGUF @ 3144d898d61492f8382ffcabec055733fc5b2a0e: Q8_0 only, 682,847,200 (sha256 409ab235...b6a). IDKiro/sdxs-512-dreamshaper @ 76f720262bb051da75666b22c902a78c8e16c763 (openrail++). V
  - BK-SDM / Tiny SD: nota-ai/bk-sdm-v2-tiny @ 68277af553777858cd47e133f92e4db47321bc74 (openrail-m, diffusers layout, unet fp16 653,694,536, needs sd.cpp convert); nota-ai/bk-sdm-tiny @ 0364108e53b7f7f4d2585e817a0b7a83dc261cfa; segmind/tiny-sd @ cad0bd7495fa6c4bcca01b19a723dc91627fe84f (openrail-m, unet .bin 646,923,637). V metadata; they need the guide's conversion step.
- CPU set: SDXS-512 sdxs.safetensors 882,587,118 B (0.88 GB), or the Q8_0 GGUF 0.68 GB. GPU set: SSD-1B 4.47 GB (or Vega 3.29 GB).
- Licence: SSD-1B and Vega apache-2.0 (yes); SDXS openrail++ (yes, use restrictions); BK-SDM and Tiny SD OpenRAIL-M (yes, use restrictions). Gated: no.
- Memory/speed: none in guide. SDXS 1-step at 512 is the lightest model in this catalogue (C: well under 2 GB RAM).
- Evidence: V for sizes/shas/licence tags (listings above); speed C.
- Notes: SDXS is the tiny, CPU-friendly pick. SSD-1B and Vega are file-only (no GGUF quants listed in the guide). BK-SDM and tiny-sd need conversion.

### SD3 / SD3.5 Medium, Large, Large Turbo (guide: docs/models/sd3.md)
- Tasks: txt2img (img2img via generic flags).
- Params: SD3 Medium 2B; SD3.5 Medium ~2.5B (MMDiT-X); SD3.5 Large 8.1B; Large Turbo 8.1B (distilled). MMDiT with clip_l + clip_g + t5xxl text encoders.
- Recipe ids (V): sd3-medium, sd35-medium, sd35-large (Large Turbo runs through a sd35-large style command, C).
- Defaults (V): sd3-medium cfg 7 steps 20 @1024; sd35-medium cfg 4.5 steps 20; sd35-large cfg 3.5 steps 20 (guide CLI example uses cfg 4.5); Large Turbo 4 steps cfg 1 (C, from the Stability card). Flags: --clip-on-cpu helps VRAM; t5xxl optional (can be omitted).
- Components:
  - diffusion model (single-file): stabilityai/stable-diffusion-3.5-large @ ceddf0a7fdf2064ea28e2213e3b84e4afa170a0f (gated auto): sd3.5_large.safetensors 16,460,379,262; sd3.5_medium.safetensors 5,107,104,286; sd3.5_large_turbo.safetensors 16,460,374,454; SD3 medium sd3_medium.safetensors 4,337,667,306 (incl_clips 5,973,224,240; incl_clips_t5xxlfp8 10,867,168,284; fp16 15,761,074,532) @ 19b7f516efea082d257947e057e6f419e26fd497 (gated). V sizes; sha256 masked in the gated listings.
  - Ungated Comfy-Org/stable-diffusion-3.5 @ 934251d1e6168bcb45a069abc5bd5cdd5f8fea00: sd3.5_large_fp8_scaled 14,934,922,866 (sha256 5ad94d6f951556b1ab6b75930fd4effbafaf3130fe9df440e7f2d05a220dd1be); sd3.5_medium_incl_clips_t5xxlfp8scaled 11,638,004,202 (sha256 1778e885...); clip_g 1,389,382,176 (ec310df2...); clip_l 246,144,152; t5xxl_fp16 9,787,841,024; t5xxl_fp8_e4m3fn 4,893,934,904 (7d330da4...). V
  - GGUF Medium (ungated): city96/stable-diffusion-3.5-medium-gguf @ 5aeb282c48bfe54f6557062640f65684811536c8: F16 4,939,379,136; Q3_K_S 1,449,427,392; Q3_K_M 1,494,548,928; Q4_0 1,744,597,440 (sha256 798f403be36ab47a7914652a73547ea7e1a2a484f9d85e5a96cc3ea75b4cc568); Q4_1 1,883,500,992; Q4_K_S 1,744,597,440 (cb625ce7...); Q4_K_M 1,787,064,768 (52583387a77ebb5d3bcadf06403e3d4fde117dbb6c6cea6a50a2c7dd3521020a); Q5_0 2,022,404,544; Q5_K_M 2,067,526,080; Q6_K 2,317,574,592; Q8_0 2,855,825,856 (04db7997cd49368171a02fa0643e4b71f8a22be4ed90b843fbfc0372b5a59f1d). V
  - GGUF Large Turbo: city96/stable-diffusion-3.5-large-turbo-gguf @ 527c5548afc123f309238ca6bce7dfe3349aa997: F16 16,292,633,312; Q4_0 4,772,054,752 (ac5e330d...6678); Q4_1 5,272,949,472; Q5_0 5,773,844,192; Q5_1 6,274,738,912; Q8_0 8,779,212,512 (9522fa5a77e5d87a5331749625660ab916f319284e74c6c67af71a9a9269a755). No K-quants. V
  - GGUF Large: city96/stable-diffusion-3.5-large-gguf @ a2f64f3850d78119dbdae7fb81466fb1e2d8e8bd: same quant ladder as Turbo (F16/Q4_0/Q4_1/Q5_0/Q5_1/Q8_0); sizes in models-large.md equal the Turbo ones (about); corrected oids: Q4_0 e3c28e4ebc2203f23ea1324db1d0dc841c047256c4541e420f8c92bfc606e726; Q8_0 11d24423a82716c7c677a6fa4315045b9b95aa37d5c75ee3bb75c25cd0c7fb7f (models-large.md had these mixed up). V oids
  - clip_l, clip_g, t5xxl: see shared components and the Comfy-Org SD3.5 repo above.
- CPU set: SD3.5 Medium Q4_K_M 1,787,064,768 + clip_l 246,144,152 + clip_g 1,389,382,176 + T5 Q4_K_M 2,896,123,072 = 6,318,714,168 B (6.32 GB; no separate VAE needed in the GGUF, C: verify the GGUF includes the VAE, otherwise add the SD3 16-channel VAE). Large Turbo Q4_0 CPU set 9.30 GB.
- GPU set: SD3.5 Medium Q8_0 2,855,825,856 + clip_l + clip_g + T5 fp8 4,893,934,904 = 9,385,287,088 B (9.39 GB). Large Turbo Q8_0 8,779,212,512 + encoders = 15.31 GB.
- Licence: Stability AI Community License (July 5, 2024), V read in city96's LICENSE.md. Class: conditional. Key sentences: "If at any time You or Your Affiliate(s), either individually or in aggregate, generate more than USD $1,000,000 in annual revenue ... any licenses granted to You under this Agreement shall terminate"; commercial use needs registration at stability.ai/community-license; "Powered by Stability AI" attribution; you own outputs but must not use them to improve foundational generative models. Gated: yes for the Stability repos (auto), no for the city96 and Comfy-Org mirrors.
- Memory/speed: the guide lists no figures (C). Estimate: Medium about 4-6 GB total at Q4 with t5.
- Evidence: V listings https://huggingface.co/api/models/city96/stable-diffusion-3.5-medium-gguf/tree/main, .../city96/stable-diffusion-3.5-large-turbo-gguf/tree/main, .../Comfy-Org/stable-diffusion-3.5/tree/main; licence https://huggingface.co/city96/stable-diffusion-3.5-medium-gguf/raw/main/LICENSE.md.
- Notes: T5 is the heaviest text part and is optional. SD3.5 Large has no K-quant GGUFs. The Large GGUF sizes in this note are those of the Turbo repo; confirm at install time.

### PixArt alpha / Sigma (guide: docs/models/pixart.md)
- Tasks: txt2img.
- Params: PixArt-Sigma transformer 2,443,492,488 B (about 0.6B params, DiT) + T5-XXL text encoder.
- Recipe ids (V): pixart-alpha-512, pixart-alpha-1024, pixart-sigma.
- Defaults (V): cfg 4.5, steps 20, scheduler discrete; 512 / 1024 native (Sigma 1024).
- Components: PixArt-Sigma-XL-2-1024-MS @ e102b3591cc82e97071b8b4cb90d834d0c487207 (openrail++): transformer 2,443,492,488 (sha256 2fa4dee9...f239); fp32 T5 text_encoder in 2 shards 9,989,150,328 + 9,060,119,392 = 19,049,269,720; VAE 334,643,238 (sha256 1b909373...). PixArt-XL-2-1024-MS @ b89adadeccd9ead2adcb9fa2825d3fabec48d404: transformer 2,447,431,856 (sha256 809a92d5...), VAE 334,643,268. PixArt-XL-2-512x512 @ 50f702106901db6d0f8b67eb88e814c56ded2692: transformer 2,445,458,680. V. Lighter T5 option: city96 t5 GGUF or Comfy t5xxl fp16/fp8 (C that sd.cpp accepts them for PixArt; verify).
- CPU set: transformer 2,443,492,488 + T5 Q4_K_M 2,896,123,072 + VAE 334,643,238 = 5,674,258,798 B (5.67 GB; C: the diffusers layout needs a conversion or sd.cpp diffusers loading per the guide).
- GPU set: transformer + T5 fp8 4,893,934,904 + VAE = 7.67 GB.
- Licence: OpenRAIL++ (commercial yes, with use restrictions), V tag. Gated: no.
- Memory/speed: none stated.
- Evidence: V https://huggingface.co/api/models/PixArt-alpha/PixArt-Sigma-XL-2-1024-MS/tree/main?recursive=true.
- Notes: the official T5 is 19 GB fp32, so it is a trap on small machines; swap in a GGUF/fp8 T5. Sizes are diffusers-format (not single file).

### FLUX.1 schnell / dev (guide: docs/models/flux.md)
- Tasks: txt2img; img2img. (flux.md lists only dev and schnell; Krea is not in these guides.)
- Params: 11,891,178,560 (schnell GGUF) / 11,901,408,320 (dev GGUF), about 12B rectified-flow transformer; T5-XXL + CLIP-L.
- Recipe ids (V): flux1-dev, flux1-schnell.
- Defaults (V): dev cfg 1, distilled_guidance 3.5, 20 steps, euler; schnell cfg 1, 4 steps. Native 1024. Flags: --clip-on-cpu, --offload-to-cpu, --diffusion-fa. VAE ae.safetensors.
- Components:
  - diffusion_model schnell: leejet/FLUX.1-schnell-gguf @ 6aed6e76e52ba97c0050cbb5b595bfb779a19545 (apache-2.0): q2_k 4,110,959,520; q3_k 5,312,873,376; q4_0 6,884,606,880 (sha256 4f30741d...fa6f); q4_k 6,884,606,880 (sha256 619697cc4c2bf587416aa1afa98d474a44c80eb4e3a3f64ea8f99ab0ed9adb7a); q8_0 12,801,721,248 (sha256 098c424cfa97526d9227da984563ad1509298f7573458ed210cd5ba0220ab635). V
  - diffusion_model dev: leejet/FLUX.1-dev-gguf @ f7bc04e43c9f7e1745af972618af6af5a39d0333 (no licence tag): q2_k 4,151,878,816; q3_k 5,353,792,672; q4_0 6,925,526,176; q4_k 6,925,526,176 (sha256 962d536a2a51342b4793e46cb2c491f3ea5fa62a66fbfc38684638fa7bff646b); q8_0 12,842,640,544 (sha256 f1a060bfcd0b5f57dbb0026ae123dc7ac3651972a9c3283e0e40026fb5fa6952). V. Full ladder alternative: city96/FLUX.1-dev-gguf @ 3c60ac65... (Q4_K_S 6,805,988,640; Q8_0 12.7 GB).
  - clip_l -> comfyanonymous/flux_text_encoders @ 6af2a98e... clip_l.safetensors 246,144,152 (660c6f5b...). V
  - t5xxl -> comfyanonymous/flux_text_encoders t5xxl_fp8_e4m3fn 4,893,934,904 / t5xxl_fp16 9,787,841,024, or city96 T5 GGUF Q4_K_M 2,896,123,072 / Q8_0 5,061,584,064. V
  - vae -> Comfy-Org/Z-Image-Turbo ae.safetensors 335,304,388 (ungated, see shared). BFL repos are gated: FLUX.1-schnell @ 169573f54945f633efbe126a40a5676b4228363c (gated auto, apache-2.0); FLUX.1-dev @ 45d95c497444bbaebe766e1528792fc9158c0c3a (gated auto). V
- CPU set (schnell): q4_k 6,884,606,880 + T5 Q4_K_M 2,896,123,072 + clip_l 246,144,152 + VAE 335,304,388 = 10,362,178,492 B (10.36 GB). Dev: 10,403,097,788 (10.40 GB).
- GPU set (schnell): q8_0 12,801,721,248 + t5 fp8 4,893,934,904 + clip_l + VAE = 18,277,104,692 B (18.28 GB). Dev: 18.32 GB.
- Licence: schnell Apache-2.0 (yes, V tag). Dev: FLUX.1 [dev] Non-Commercial License: weights non-commercial, but outputs may be used commercially (V text in models-large.md; do not train competing models). Class: schnell yes; dev non-commercial (weights). Gated: BFL repos yes; leejet and city96 GGUF repos no.
- Memory/speed: guide (flux.md, hardware not stated, C): q8_0 12068.09 MB, q4_0 6394.53 MB, q4_k 6395.17 MB, q3_k 4888.16 MB, q2_k 3735.73 MB (weights only).
- Evidence: V listing https://huggingface.co/api/models/leejet/FLUX.1-schnell-gguf/tree/main, .../leejet/FLUX.1-dev-gguf/tree/main.
- Notes: leejet GGUFs have only five quants. The leejet dev repo carries no licence tag; the licence follows the BFL dev licence (C).

### FLUX.1 Kontext dev (guide: docs/models/kontext.md)
- Tasks: edit (reference-image editing, -r), txt2img.
- Params: about 12B (same as FLUX.1 dev). Needs ref-image latent concatenation.
- Recipe ids (V): flux1-kontext; extras flux1-fill, flux1-canny, flux1-depth (guidance 30/30/10).
- Defaults (V): cfg 1, distilled_guidance 2.5, 20 steps.
- Components: QuantStack/FLUX.1-Kontext-dev-GGUF @ 2d083027732f81e5548620b57ac47da22d30aa5a: Q2_K 4,023,690,528; Q3_K_S 5,225,604,384; Q3_K_M 5,368,489,248; Q4_0 6,797,337,888; Q4_1 7,536,977,184; Q4_K_S 6,797,337,888; Q4_K_M 6,931,817,760 (sha256 ebd4e92c44c47f104ad64e4353692f37addf06eb99420c9b459334d871c8b750); Q5_0 8,276,616,480; Q5_K_M 8,419,501,344; Q8_0 about 12.7 GB (sha256 ff2ff71c3755c8ab394398a412252c23382a83138b65190b16e736d457b80f73). clip_l, t5xxl, VAE as FLUX.1. V
- CPU set: Q4_K_M 6,931,817,760 + T5 Q4_K_M + clip_l + VAE = 10,409,389,372 B (10.41 GB). GPU set about 18.3 GB (Q8_0 + fp8 T5 + clip_l + VAE).
- Licence: FLUX.1 [dev] Non-Commercial License (QuantStack LICENSE.md 18,620 B, V). Class non-commercial (weights; outputs usable). Gated: no (QuantStack); BFL original gated.
- Memory/speed: none beyond the FLUX.1 figures.
- Evidence: V https://huggingface.co/api/models/QuantStack/FLUX.1-Kontext-dev-GGUF/tree/main.
- Notes: the Kontext licence has extra output-filter conditions in the 18,620 B text (not re-read here).

### FLUX.2 dev, klein 4B / 9B, klein Base (guide: docs/models/flux2.md)
- Tasks: txt2img, multi-reference edit (-r).
- Params: dev 32,223,281,152 (32B); klein 4B 3,875,544,576; klein 9B 9,078,581,248. Qwen3-4B / Qwen3-8B (klein) or Mistral-Small-3.2-24B (dev) as the single LLM text encoder; FLUX.2 VAE.
- Recipe ids (V): flux2-dev, flux2-klein-4b, flux2-klein-9b, flux2-klein-base-4b, flux2-klein-base-9b.
- Defaults (V): dev cfg 1, distilled_guidance 4, 20 steps; klein distilled cfg 1, 4 steps; klein base cfg 4, 20 steps. Flags: --offload-to-cpu for dev; llm slot for the text encoder.
- Components:
  - diffusion_model dev: city96/FLUX.2-dev-gguf @ ade5d688ddab0d9cf4a5b01bf4321e01c115020d: BF16 64,446,616,544; Q2_K 12,858,250,208; Q3_K_S 15,779,648,480; Q4_0 19,299,128,288; Q4_K_S 19,299,128,288 (sha256 b9c1c8295ed044f54c3a9894a800e003b4ecc94bfb0f63192b68bafc232c2b27); Q4_K_M 20,082,414,560 (fca680c7b221a713b5cf7db6cf6b33474875320ee61f4c585bc33fe391dab9a6); Q5_K_M about 24.06 GB; Q8_0 35,003,000,000 about (0a662e0303d65b7da4741c7bc54bbccd4d7fc17b23e71ced36d177467f4a0ef1). Comfy-Org fp8mixed 35,455,599,592. V
  - diffusion_model klein: leejet/FLUX.2-klein-4B-GGUF @ 3b1f5a9dc3abb32238b053aeb3d823c30afdacbd (apache-2.0): Q4_0 2,460,378,560 (sha256 d1023499ef3f2f82ff7c50e6778495195c1b6cc34835741778868428111f9ff4); Q8_0 4,300,629,440 (0bba6951258ec8f92d51114a8fa13e66828297bfff58a738f52729b3ef66fa28). leejet/FLUX.2-klein-9B-GGUF @ cc588497a95ffc2937ebbd6b9b3916a11ada6e5b (no licence tag): Q4_0 5,616,208,032 (a7e77afa96871d16679ff7b949bd25f20c8179f219c4b662cac91e81ed99b944); Q8_0 9,978,284,192 (67ca777c7aa2d6a0d63d4a7564f823c63af88e9688643df727e1867789062982). V
  - klein base: leejet/FLUX.2-klein-base-4B-GGUF @ d12671125306ca6b5f6db1b33ed4c80c8511a53f (apache-2.0): Q4_0 2,460,378,560 (c3a28545...328b); Q8_0 4,300,629,440 (197fbc64147d4f0a0ddf4c9e667b05a3790a73ed12f92d391f0f4d286ee30fe8). leejet/FLUX.2-klein-base-9B-GGUF @ 4dde6cb0cffef6dc12adbd152d2b9ab6f01e6085 (no licence tag): Q4_0 5,616,208,032 (53aa0e4b...4807); Q8_0 9,978,284,192 (f8df4fbcbbf2e38ced1f23b85c61da652d641191fa7944c3e42aa9ce1bfb3aa8). V. The listed sizes match the distilled files, so the base files have the same shape.
  - llm klein 4B: unsloth/Qwen3-4B-GGUF @ 22c9fc8a8c7700b76a1789366280a6a5a1ad1120 (apache-2.0): Q4_K_M 2,497,281,312 (f6f85177...813a); Q8_0 4,280,405,600 (eed55523...fa5d); Q4_0 2,375,773,472. V
  - llm klein 9B: unsloth/Qwen3-8B-GGUF @ a6adef130ffb23ddaf1a62fec9dced968c9bc482 (apache-2.0): Q4_K_M 5,027,784,512 (120307ba...9bd4); Q8_0 8,709,519,456 (0cfbf745...fe86e). V
  - llm dev: unsloth/Mistral-Small-3.2-24B-Instruct-2506-GGUF @ b750ec2299225e492f1bd27cab88a0a595fa848f (apache-2.0): Q4_K_S 13,549,293,088; Q4_K_M 14,333,922,848 (a3cc5631...b3c); Q8_0 about 25.06 GB (b2a40e5e...6527); Comfy fp8 18.03 GB, fp4_mixed 12.28 GB. V
  - vae: Comfy-Org/Flux-2-Klein-4B flux2-vae.safetensors 336,211,292 (sha256 868fe7b3..., ungated; see shared). BFL official ae.safetensors is in the gated repos. V
  - BFL originals: FLUX.2-klein-4B @ e7b7dc27f91deacad38e78976d1f2b499d76a294 (apache-2.0, ungated); klein-base-4B @ a3b4f4849157f664bdbc776fd7453c2783562f4d (apache-2.0, ungated); klein-9B @ 1498bcb8aaebb230bae82c34b02ecc4087beebac and base-9B @ 8e4154e4c94c6eb08644d0761d404e1c28d325c2 (gated auto, flux-non-commercial-license); FLUX.2-dev @ e8af80c9dd820ab07ee4171d024f03e5c4b3024b (gated auto). V
- CPU set: klein 4B Q4_0 2,460,378,560 + Qwen3-4B Q4_K_M 2,497,281,312 + VAE 336,211,292 = 5,293,871,164 B (5.29 GB). klein 9B: 10,980,203,836 (10.98 GB). dev: Q4_K_S 19,299,128,288 + Mistral Q4_K_M 14,333,922,848 + VAE = 33,969,262,428 (33.97 GB).
- GPU set: klein 4B Q8_0 + Qwen3-4B Q8_0 + VAE = 8,917,246,332 B (8.92 GB). klein 9B = 19,024,014,940 (19.02 GB). dev: Q8_0 + Mistral Q8_0 + VAE about 60.4 GB (or Q5_K_M-class about 41 GB).
- Licence: klein 4B and klein-base-4B Apache-2.0 (V tag and repo LICENSE.md): commercial yes. klein 9B / base-9B and dev: FLUX Non-Commercial License (card tag V; klein-9B LICENSE.md returned 401, text not read; dev v2.0 text read in models-large.md, adds content-filter and AI-disclosure conditions for outputs): class non-commercial (weights). Gated: 9B and dev BFL repos yes; leejet and city96 GGUF repos no (the 9B GGUF repos have no licence tag, so inherit the BFL licence, C).
- Memory/speed: guide gives no figures; dev example uses Q4_K_S + Mistral Q4_K_M + --offload-to-cpu (C).
- Evidence: V https://huggingface.co/api/models/leejet/FLUX.2-klein-4B-GGUF/tree/main, .../city96/FLUX.2-dev-gguf/tree/main, .../Comfy-Org/Flux-2-Klein-4B.
- Notes: only klein 4B is commercial-safe. A 9B GGUF with no licence tag is a trap.

### FLUX.3 Image Klein and Klein Base (guide: docs/models/flux3.md)
- Tasks: txt2img, edit (T2I + editing per guide).
- Params: leejet GGUF total 5,548,681,984 (klein), 5,538,458,368 (base); about 5.5B. Qwen3-VL-4B-Instruct LLM text encoder (with optional mmproj for edit).
- Recipe ids (V): flux3-klein, flux3-klein-base.
- Defaults (V): klein cfg 1, 16 steps; base cfg 4, 20 steps. VAE ae.safetensors or the FLUX.2 VAE; the guide says to use the repo root model.safetensors.
- Components:
  - diffusion_model klein: leejet/flux-3-image-klein-GGUF @ 57dfa91df2284f4985a4107c399d05d12e0f9b63: Q2_K 2,277,604,544; Q3_K 2,813,385,920; Q4_0 3,514,023,104 (sha256 22d0b1fa...04b2); Q4_K 3,514,023,104 (19ddbfbed61da4bb16ebf169aaf48e9e5db43aba557be1ee537e9f00f586092e); Q5_K 4,173,446,336; Q6_K 4,874,083,520; Q8_0 6,151,716,032 (8b71ffd749bcacbd50cc0acca4f2d31a044c94412743e1e780db99bf13f89752). V
  - diffusion_model base: leejet/flux-3-image-klein-base-GGUF @ d4b505c40929b77695c1b629e6ae3689239d65b9 (no licence tag): Q2_K 2,257,157,152; Q3_K 2,792,938,528; Q4_0 3,493,575,712 (afc0392f2e4b7d1f3ee70c77eba9e93a0c771cc525d68b01cc560c382d1230a4); Q4_K 3,493,575,712 (924ec5cf4b02ce612cbcf6722a031ef0ef63a765b21b5012e7df8c675b1bd404); Q5_K 4,152,998,944; Q6_K 4,853,636,128; Q8_0 6,131,268,640 (ab3b8faa5391478c2d6c74321745fd009858a325ca9b4fb2776c6401da11c270). V
  - llm: Qwen/Qwen3-VL-4B-Instruct-GGUF @ 1cd86afb9a95c410a6038ab3b40d8b578c892266 (apache-2.0): Q4_K_M 2,497,281,664 (66358cb18bb6b3b1b6675aa412c7a88ef01d228f481184d13668e5201c730a0a); Q8_0 4,280,406,144 (054721f478bc5fa6beffb7f38eae575d45298f88cbb8d2f83ef675a727863eb1); F16 8,051,286,144. mmproj F16 836,180,256; mmproj Q8_0 453,974,304. V
  - vae: FLUX.2 VAE (ungated Comfy copy 336,211,292; the BFL repos ship ae.safetensors, gated). C that the FLUX.2 VAE is equivalent to the one shipped with FLUX.3 (the comfy repo also lists vae/flux2-vae.safetensors).
  - BFL originals: black-forest-labs/flux-3-image-klein @ 3b767ff9b5261d71645e2ec49d87d298d955238d; flux-3-image-klein-base @ 617a460237d514f6affc64684ca4e7fb2edecd5c; both gated auto, license_name flux-kommunity-license. V
- CPU set: Q4_K 3,514,023,104 + Qwen3-VL-4B Q4_K_M 2,497,281,664 + VAE 336,211,292 = 6,347,516,060 B (6.35 GB). GPU set: Q8_0 6,151,716,032 + Qwen3-VL Q8_0 4,280,406,144 + VAE = 10,768,333,468 B (10.77 GB).
- Licence: "FLUX Kommunity License" v1.0, class conditional (revenue cap). LICENSE text unreadable (401). CLAIMED from search excerpts and bfl.ai/blog/flux-3-image-klein ("free commercial use for individuals and companies with annual revenue under $5M"): a Qualifying User (licensee plus affiliates, gross annualized revenue under USD 5,000,000) may use outputs commercially and run the model in production, subject to content-filter/review and AI-disclosure conditions; larger firms need a paid licence or the API. Gated: yes (auto) for BFL repos and the comfy repo; the leejet GGUF repos are ungated with no licence tag.
- Memory/speed: none in guide beyond defaults (C).
- Evidence: V sizes, shas; licence CLAIMED.
- Notes: the GGUF repos carry no licence tag, so the BFL licence still applies. Newer than the Apache klein 4B but with a revenue cap.

### Qwen-Image (guide: docs/models/qwen_image.md)
- Tasks: txt2img.
- Params: 20,430,401,088 (V), MMDiT; Qwen2.5-VL-7B text encoder; Qwen-Image VAE.
- Recipe ids (V): qwen-image.
- Defaults (V): cfg 4, flow_shift 3, 20 steps (guide CLI example cfg 2.5). Flags: --offload-to-cpu, --diffusion-fa, --flow-shift 3.
- Components:
  - diffusion_model: QuantStack/Qwen-Image-GGUF @ 257f261fa92593bed760aa6fa3f7921a49fea00f (apache-2.0; has VAE/ dir): Q2_K 7,062,518,304; Q3_K_S 8,952,609,312; Q3_K_M 9,679,567,392; Q4_0 11,852,773,920; Q4_1 12,843,678,240; Q4_K_S 12,140,608,032 (sha256 100a0c34861afe78aac5bb432f89d792a40ae1eddbbe48d4d3dfaac69cd5bfca); Q4_K_M 13,065,746,976 (645473886d7dbb0103f84c563c798f7b0867293d919752d4d6be6a432b0bc988); Q5_K_M 14,934,899,232; Q6_K 16,824,990,240; Q8_0 21,761,817,120 (43142b32778dc0568c27395abc6f8291ac53f1de0b98eed919712cf161f248de). V
  - llm: mradermacher/Qwen2.5-VL-7B-Instruct-GGUF @ cfa2baa09946b211c107e6e104948987a64dd2c1 (no licence tag; Qwen2.5-VL-7B is Apache-2.0, C): Q2_K 3,015,939,072; Q4_K_M 4,683,072,512 (0f00a930ba3108b6861ddadf74d8ebbd82e257c63eba728e62c3e8970f5eed94); Q8_0 8,098,524,160 (577bfb3e41f93f00414e594c56a38bbe91207b3b636ab7faf343e34a20aa73ca); f16 15.2 GB. V
  - vae: Comfy-Org/Qwen-Image @ 1f12b17be14c89b026c51a91d67c32f84bb047bc: 253,806,246 (sha256 a70580f0...). V
  - Base: Qwen/Qwen-Image @ 75e0b4be04f60ec59a75f475837eced720f823b6 (apache-2.0, ungated). V
- CPU set: Q4_K_S 12,140,608,032 + Qwen2.5-VL Q4_K_M 4,683,072,512 + VAE 253,806,246 = 17,077,486,790 B (17.08 GB). Q2_K variant: 7.06 + 3.02 + 0.25 = 10.3 GB (quality loss).
- GPU set: Q8_0 21,761,817,120 + Q8_0 8,098,524,160 + VAE = 30,114,147,526 B (30.11 GB).
- Licence: Apache-2.0, class yes, gated no. V tag.
- Memory/speed: guide has no figures (C); weights alone are about 12-22 GB.
- Evidence: V https://huggingface.co/api/models/QuantStack/Qwen-Image-GGUF/tree/main.
- Notes: the largest common T2I model after FLUX.2 dev; needs 20+ GB at Q4 with the text encoder.

### Qwen-Image 2.1 and 2.1 Turbo (guide: docs/models/qwen_image_2.1.md)
- Tasks: txt2img, edit (with the GGUF text encoder it needs the mmproj, --llm_vision).
- Params: 7,115,124,736 (V GGUF total), about 7B; Qwen3-VL-8B text encoder; own VAE.
- Recipe ids (V): qwen-image-21, qwen-image-21-turbo.
- Defaults (V): qwen-image-21 cfg 1, 20 steps (guide CLI cfg 6); qwen-image-21-turbo cfg 1, 8 steps with custom sigmas.
- Components:
  - diffusion_model: leejet/Qwen-Image-2.1-GGUF @ 0bca76da6edd8a18211e9717454615c1bbaaf6ed (no licence tag): Q2_K 2,561,716,256; Q3_K 3,270,553,632; Q4_0 4,197,494,816; Q4_K 4,197,494,816 (sha256 29f9c83c249ff0292fb2943fceddfa2319b446601866c82a4f8be062abea72c2); Q5_0 5,069,910,048; Q6_K 5,996,851,232; Q8_0 7,687,155,744 (f8b244b00937f0e444a40dbf7866460871b89b30142594973b6012d1b471dc0a). V
  - llm: Qwen/Qwen3-VL-8B-Instruct-GGUF @ f982a07559d4a2f6c8744d840bf6fccab30eea96 (apache-2.0): Q4_K_M 5,027,784,800 (67d1659b...e9e2); Q8_0 8,709,519,456 (0d264b39...adb0); mmproj-F16 1,159,029,824; mmproj-Q8_0 752,289,728. V
  - vae: Comfy-Org/Qwen-Image-2.1 @ aacf31a6d48e707f352ecba714cee0680da3479b: vae/qwen_image_2.1_vae_bf16.safetensors 675,509,688 (sha256 bb21f747...b7c9). V
  - Base: Qwen/Qwen-Image-2.1 @ d26bb61231c349cf6b7896fa83353113880e1ba3; Qwen/Qwen-Image-2.1-Turbo @ fc13ba1986fcb905854dc8de2f52eee395f49b5b. V
- CPU set: Q4_K 4,197,494,816 + Qwen3-VL-8B Q4_K_M 5,027,784,800 + VAE 675,509,688 = 9,900,789,304 B (9.90 GB). GPU set: Q8_0 7,687,155,744 + Q8_0 8,709,519,456 + VAE = 17,072,184,888 B (17.07 GB).
- Licence: Qwen RESEARCH License Agreement (license_name qwen-research, V; grant clause read in models-large.md). Class: research-only / non-commercial. Gated: no.
- Memory/speed: Q8_0 file 7.7 GB (V); turbo uses 8 steps.
- Evidence: V https://huggingface.co/api/models/leejet/Qwen-Image-2.1-GGUF/tree/main; licence https://huggingface.co/Qwen/Qwen-Image-2.1/raw/main/LICENSE.
- Notes: unlike Qwen-Image 20B, this one is a 7B model with a research licence. The text encoder is larger than the diffusion model. Do not recommend for commercial work.

### Qwen-Image-Edit original / 2509 / 2511 (guide: docs/models/qwen_image_edit.md)
- Tasks: edit (multi-image reference, -r); 2509 and 2511 support several input images.
- Params: about 20B (same MMDiT as Qwen-Image); Qwen2.5-VL-7B text encoder with the vision tower (mmproj, --llm_vision) for image input.
- Recipe ids (V): qwen-image-edit, qwen-image-edit-2509, qwen-image-edit-2511.
- Defaults (V): cfg 4, flow_shift 3, 20 steps (guide CLI cfg 2.5).
- Components:
  - diffusion_model original: QuantStack/Qwen-Image-Edit-GGUF @ acab6f9f09973bc8a128a1e04e809acb65784e1c (apache-2.0): Q2_K 7,062,518,304; Q3_K_S 8,952,609,312; Q4_0 11,852,773,920 (sha256 bbcfeee4...a70b3); Q4_K_S 12,140,608,032 (78bf89a8d18b6a5fb10858ed98f9843c50eb89af6fd83140ff7b0d4aaa6a8c28); Q4_K_M 13,065,746,976 (52fde8590c26b361158bf40c573cc18805c65279cdd86fb38710863771c8eaf0); Q5_K_M 14,934,899,232; Q6_K 16,824,990,240; Q8_0 21,761,817,120 (d881a65010b10f9a6aff6e0ab6d00eda0382ab939c833f7e1507b6ab6d309ac9). Has VAE/ and mmproj/ dirs. V
  - 2509: QuantStack/Qwen-Image-Edit-2509-GGUF @ 84a3006979126011422eeeefe0c9485ddf431ef5 (apache-2.0): Q2_K 7,147,452,960; Q3_K_S 9,037,543,968; Q4_0 11,928,271,392; Q4_K_S 12,204,309,024; Q4_K_M 13,065,746,976 (08f27cdf3e760edef5136ab0afdb9d3ed7a2799bd730b8d5cd9ecb291d808425); Q8_0 about 21.8 GB (f8f0773e56f94f7f4508ca15a5bc9acf1d6ca2863bebaba7a1b80fbf76198e02). V
  - 2511: unsloth/Qwen-Image-Edit-2511-GGUF @ 52838251db242ddd8e8d0118de36c71006d7c397 (apache-2.0): BF16 40,872,114,784; Q2_K 7,736,355,424; Q3_K_M 9,920,805,472; Q4_0 11,852,773,984; Q4_K_S 12,466,227,808; Q4_K_M 12,842,830,432 (07951f61941a81e236cbd4a9b6f250d49626b3ba518f260135bf2e01a87cf1c8); Q8_0 about 22.36 GB (0bf71797bf27dac40e3d8c1dc344309cb53f2a08beed6a96120dd77164b3806f). V
  - llm: Qwen2.5-VL-7B-Instruct GGUF as in Qwen-Image; mmproj in the QuantStack mmproj/ dir (about 0.85 GB Q8; C size from models-large.md).
  - vae: Qwen-Image VAE 253,806,246.
  - Base repos: Qwen/Qwen-Image-Edit @ ac7f9318f633fc4b5778c59367c8128225f1e3de, -2509 @ d3968ef930e841f4c73640fb8afa3b306a78167e, -2511 @ 6f3ccc0b56e431dc6a0c2b2039706d7d26f22cb9 (all apache-2.0). V
- CPU set (2509): Q4_K_S 12,204,309,024 + Qwen2.5-VL Q4_K_M 4,683,072,512 + VAE 253,806,246 = 17,141,187,782 B (17.14 GB, +0.85 GB mmproj). 2511: 17.40 GB. Original: 17.08 GB.
- GPU set: Q8_0 + Q8_0 encoder + VAE about 30.1 GB (2511 30.7 GB), + mmproj about 1.35 GB.
- Licence: Apache-2.0, class yes, gated no. V tags.
- Memory/speed: none stated.
- Evidence: V listings https://huggingface.co/api/models/QuantStack/Qwen-Image-Edit-GGUF/tree/main etc.
- Notes: image input needs the mmproj file; the multi-image behaviour improves in 2509/2511.

### Z-Image Turbo, base and ControlNet (guide: docs/models/z_image.md)
- Tasks: txt2img; ControlNet (Fun-Controlnet-Union per guide).
- Params: 6,154,908,736 (Turbo, V), S3-DiT; Qwen3-4B text encoder; FLUX.1 VAE.
- Recipe ids (V): z-image-turbo, z-image.
- Defaults (V): z-image-turbo cfg 1, 9 steps, 1024 (guide CLI uses 8 steps); z-image cfg 4, 20 steps, 720x1280 (guide CLI uses cfg 5). Flags: --offload-to-cpu, --diffusion-fa.
- Components:
  - diffusion_model Turbo: leejet/Z-Image-Turbo-GGUF @ c61c0e422dc8b541b7548cf33a4ef8302b0f8085 (apache-2.0): Q2_K 2,592,442,304; Q3_K 3,143,559,104; Q4_0 3,683,370,944; Q4_K 3,864,250,304 (sha256 14b375ab4f226bc5378f68f37e899ef3c2242b8541e61e2bc1aff40976086fbd); Q5_0 4,542,547,904; Q6_K 5,263,239,104; Q8_0 6,577,440,704 (df1c5baa86d1398c979495a6072dbcee79444fdb884a2445582ba0769c44e9a1). V
  - diffusion_model base: unsloth/Z-Image-GGUF @ a84a5f4e7dcff6bc446c0a54a477a4a21aa800b0 (apache-2.0): BF16 12,311,939,136; Q2_K 2,311,657,536; Q3_K_M 3,334,564,416; Q4_0 4,585,244,736; Q4_K_S 4,789,148,736; Q4_K_M 3,850,115,136 (sha256 e7fe0cd70917d8f266df936672210b5397bca8092a22608cf2c1fdc266f78a8c); Q5_0 5,263,542,336; Q8_0 about 7.2 GB (a51d4e36f84caa972e0eff65e8bd2961add14374d8a7038a51eefea2fe45f2c9). V. Note: the Q4_K_M file is smaller than Q4_0, which comes from unsloth's dynamic quantization.
  - safetensors source (guide): Comfy-Org/Z-Image: z_image_bf16 12,309,866,400; int8_convrot 6,201,001,296; text encoder qwen_3_4b 8,044,982,048; fp8_mixed 5,631,994,051; fp4_mixed 3,479,416,193. V
  - llm: unsloth/Qwen3-4B-Instruct-2507-GGUF @ a06e946bb6b655725eafa393f4a9745d460374c9 (apache-2.0): Q4_K_M 2,497,281,120 (sha256 3605803b982cb64aead44f6c1b2ae36e3acdb41d8e46c8a94c6533bc4c67e597); Q8_0 4,280,405,600 (391c1e410fd9f4cf2de2b510273b56a84c19ce18f4fa3bfb3774031dac4ef068); Q4_0 2,375,773,280. V
  - vae: FLUX.1 ae.safetensors 335,304,388 from Comfy-Org/Z-Image-Turbo @ 6fc90a3b1b653e935a0d175e260736de25b84df5 (sha256 afc8e282...). V
  - ControlNet: alibaba-pai/Z-Image-Turbo-Fun-Controlnet-Union @ 01c794d57ff16844b24d0580471fa9d686e7a465 (apache-2.0, ungated): Z-Image-Turbo-Fun-Controlnet-Union.safetensors 3,101,572,408 (sha256 86c085c0d7853f12ce5183499934b54d08371c60f549c5a6b20615cd23989388). V file; that it is the exact file the guide names is C.
  - Base repos: Tongyi-MAI/Z-Image @ 04cc4abb7c5069926f75c9bfde9ef43d49423021 (apache-2.0); Tongyi-MAI/Z-Image-Turbo @ f332072aa78be7aecdf3ee76d5c247082da564a6 (apache-2.0). V
- CPU set (Turbo): Q4_K 3,864,250,304 + Qwen3-4B-Instruct Q4_K_M 2,497,281,120 + VAE 335,304,388 = 6,696,835,812 B (6.70 GB). Base with Q4_K_M: 6.68 GB.
- GPU set (Turbo): Q8_0 6,577,440,704 + Q8_0 4,280,405,600 + VAE = 11,193,150,692 B (11.19 GB). Base about 11.84 GB. ControlNet adds 3.10 GB.
- Licence: Apache-2.0, class yes, gated no. V tags.
- Memory/speed: none in the guide beyond defaults.
- Evidence: V https://huggingface.co/api/models/leejet/Z-Image-Turbo-GGUF/tree/main.
- Notes: Z-Image Turbo is a strong default: 8-9 steps, Apache-2.0, 6.7 GB CPU set.

### ESRGAN / Real-ESRGAN / MoSR upscalers (guide: docs/models/esrgan.md)
- Tasks: upscale (4x), run via `--upscale-model`; not a generator.
- Params: RealESRGAN_x4plus_anime_6B (RRDB with 6 blocks, about 18 MB file); 4xNomos2_hq_mosr (MoSR, about 17 MB).
- Recipe ids: none (upscale is a CLI/DGL feature; C).
- Defaults: 4x scale (guide); no steps.
- Components (other): RealESRGAN_x4plus_anime_6B.pth 17,938,799 B (GitHub xinntao/Real-ESRGAN release v0.2.2.4, 2021-08-31; no digest published, so record the download hash on install). 4xNomos2_hq_mosr.pth 17,213,494 B (Phhofm/models release 4xNomos2_hq_mosr, 2024-08-25; no digest). V sizes.
- CPU set = GPU set: about 0.018 GB.
- Licence: Real-ESRGAN repo BSD-3-Clause (LICENSE blob 552a1eea..., Copyright 2021 Xintao Wang); the weights' licence is CLAIMED the same (the release gives no separate terms). 4xNomos2_hq_mosr: release note says "License: CC-BY-0.4" (typo for CC BY 4.0, C); commercial yes with attribution. Gated no.
- Memory/speed: none stated.
- Evidence: V sizes from GitHub release assets (via Firecrawl).
- Notes: pickle .pth files; load via sd.cpp's own reader (C). Trivial in size.

### SeedVR2 restorer / upscaler (guide: docs/models/seedvr2.md)
- Tasks: upscale / restore (image and video-style diffusion SR).
- Params: 3B and 7B DiT (V names).
- Recipe ids: none (C).
- Defaults: guide uses seedvr2_3b_int8_convrot and seedvr2_7b_sharp_int8_convrot with the ema VAE fp16; one-step (C).
- Components: Comfy-Org/SeedVR2 @ df48879708206a403d2a61acd55578c2e80fd233 (apache-2.0, ungated): 3B int8_convrot 3,458,259,704 (sha256 c3dec8bc...a157); 3B fp16 6,784,268,336; 3B fp8 3,392,794,232; 7B sharp int8_convrot 8,334,897,976 (sha256 db48be2f1cc7e36b01a2aa529810f5d9c6a971edd29be225cf1b0eb18d51c366); 7B sharp fp16 16,480,583,960; 7B sharp fp8 8,240,979,248; vae seedvr2_ema_vae_fp16.safetensors 501,324,814 (sha256 20678548f420d98d26f11442d3528f8b8c94e57ee046ef93dbb7633da8612ca1). ByteDance-Seed/SeedVR2-3B @ 37255ff8cccfb01071b87f635a5948ca8d53117c (apache-2.0). V
- CPU set: 3B int8_convrot 3,458,259,704 + VAE 501,324,814 = 3,959,584,518 B (3.96 GB). GPU set: 7B sharp int8_convrot 8,334,897,976 + VAE = 8,836,222,790 B (8.84 GB).
- Licence: Apache-2.0, class yes, gated no (V tags).
- Memory/speed: none stated; SR on large images is memory-heavy (C).
- Evidence: V https://huggingface.co/api/models/Comfy-Org/SeedVR2/tree/main.
- Notes: the int8_convrot format is a ComfyUI-style quantization that sd.cpp supports per the guide.

### TAESD family (taesd, taesdxl, taew2_1, taew2_2, TAEQI2.1) (guide: docs/models/taesd.md)
- Tasks: tiny VAE decoder (`--taesd`): fast previews and low-memory decode; not a generator.
- Params: about 2.4M (taesd); not otherwise stated.
- Components: madebyollin/taesd @ 614f76814bbe30edbe2e627ace1c2234c81a2c0e (MIT): diffusion_pytorch_model.safetensors 9,793,292 (sha256 db169d69...3549). taesdxl @ b20258aaef75ef61e659c1e0f14f251cf0ad153e: 9,793,292 (sha256 ff4824ac...). taeqi2_1 @ 5d62f11fee0068b4df7bd699ddab685e32174010 (MIT): 30,591,264 (sha256 6578b31c...). TAEHV GitHub (MIT) taew2_1 22,642,902 and taew2_2 22,848,048 (no sha256). V
- CPU/GPU set: 0.01-0.03 GB each.
- Licence: MIT, yes, gated no (V tags).
- Notes: pick the TAE that matches the model's VAE (taesd for SD1.x, taesdxl for SDXL, taew2_1 for Wan 2.1, taew2_2 for Wan 2.2, TAEQI2.1 for Qwen-Image 2.1); the FLUX/Z-Image TAE files were not in the guide's list.

### LCM / LCM-LoRA (guide: docs/models/lcm.md)
- Tasks: adapter (speeds up SD1.5/SDXL to about 4 steps).
- Params: LoRA adapters (134,621,556 B for SD1.5).
- Recipe ids: none (LoRA applied via prompt tag or `--lora-model-dir`).
- Defaults (V guide): lcm-lora-sdv1-5, 4 steps, cfg 1, sampler lcm.
- Components: latent-consistency/lcm-lora-sdv1-5 @ cf2fced511dbe7e26c8d1d397e728fbab875db4b: 134,621,556 (sha256 8f90d840...). latent-consistency/lcm-lora-sdxl @ a18548dd4956b174ec5b0d78d340c8dae0a129cd: 393,855,224 (sha256 a764e685...). lcm-lora-ssd-1b: not fetched. V
- Sets: adapter on top of the base model (SD1.5 file); 0.13 GB (SD1.5) or 0.39 GB (SDXL) extra.
- Licence: OpenRAIL++, yes with use restrictions, gated no.
- Notes: not a standalone model.

---

## Summary table

| Family | Tasks | Params | CPU set GB | GPU set GB | Steps | Licence class | Gated |
|---|---|---|---|---|---|---|---|
| SD1.5 (GGUF Q4_0 / fp32) | txt2img, img2img, inpaint*, controlnet | 0.86B | 1.75 (4.27 file) | 2.13 (fp16 GGUF) | 20 | yes (OpenRAIL-M) | no |
| SD-Turbo / SDXL-Turbo | txt2img | 0.87B / 3.5B | 5.2 / 3.94 (Q4_0) | 5.2 / 5.04 (Q8_0) | 1 | conditional (<$1M) | no |
| SDXL base | txt2img, inpaint*, controlnet | 3.5B | 6.94 | 6.94 | 20 | yes (OpenRAIL++) | no |
| SDXS-512 / SSD-1B / Vega | txt2img | 0.3B / 1.3B / 0.75B | 0.88 / 4.47 / 3.29 | 0.88 / 4.47 / 3.29 | 1 / 20 / 20 | yes | no |
| SD3.5 Medium | txt2img | 2.5B | 6.32 | 9.39 | 20 | conditional (<$1M) | stabilityai yes, mirrors no |
| SD3.5 Large Turbo | txt2img | 8.1B | 9.30 | 15.31 | 4 | conditional (<$1M) | stabilityai yes, mirrors no |
| PixArt-Sigma | txt2img | 0.6B+T5 | 5.67 | 7.67 | 20 | yes (OpenRAIL++) | no |
| FLUX.1 schnell | txt2img | 11.9B | 10.36 | 18.28 | 4 | yes (Apache) | BFL yes, GGUF no |
| FLUX.1 dev | txt2img | 11.9B | 10.40 | 18.32 | 20 | non-commercial (outputs ok) | BFL yes, GGUF no |
| FLUX.1 Kontext dev | edit | 11.9B | 10.41 | 18.3 | 20 | non-commercial | no (QuantStack) |
| FLUX.2 klein 4B (+base) | txt2img, edit | 3.9B | 5.29 | 8.92 | 4 (base 20) | yes (Apache) | no |
| FLUX.2 klein 9B (+base) | txt2img, edit | 9.1B | 10.98 | 19.02 | 4 (base 20) | non-commercial | BFL yes, GGUF no |
| FLUX.2 dev | txt2img, edit | 32B | 33.97 | about 60 | 20 | non-commercial | BFL yes, GGUF no |
| FLUX.3 Image Klein (+base) | txt2img, edit | 5.5B | 6.35 | 10.77 | 16 (base 20) | conditional (<$5M, CLAIMED) | BFL yes, GGUF no |
| Qwen-Image | txt2img | 20.4B | 17.08 | 30.11 | 20 | yes (Apache) | no |
| Qwen-Image 2.1 (+Turbo) | txt2img, edit | 7.1B | 9.90 | 17.07 | 20 (turbo 8) | research-only | no |
| Qwen-Image-Edit / 2509 / 2511 | edit | 20B | 17.1 / 17.14 / 17.40 | 30.1 / 30.1 / 30.7 | 20 | yes (Apache) | no |
| Z-Image Turbo | txt2img, controlnet | 6.15B | 6.70 | 11.19 | 9 | yes (Apache) | no |
| Z-Image base | txt2img | 6.15B | 6.68 | 11.84 | 20 | yes (Apache) | no |
| ESRGAN anime6B / 4xNomos2 MoSR | upscale | 18 MB | 0.02 | 0.02 | n/a | yes (BSD-3 claimed / CC BY) | no |
| SeedVR2 3B / 7B | upscale | 3B / 7B | 3.96 | 8.84 | 1 (C) | yes (Apache) | no |
| TAESD family | tiny VAE | tiny | 0.01-0.03 | 0.01-0.03 | n/a | yes (MIT) | no |
| LCM-LoRA | adapter | LoRA | +0.13 | +0.39 | 4 | yes (OpenRAIL++) | no |

*inpaint: SD1.5 ckpt-only, SDXL diffusers-only, SD2 repo unreadable.
