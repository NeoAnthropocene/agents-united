<!-- creative-tech-triage generated: do not edit; run node scripts/triage.mjs page references/stacks/image.json -->
# image stack

Read on 2026-12-01. Every route is unverified until a pilot on a machine class is recorded.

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

### filipstrand/mflux (mflux)

Tag v.0.24.0, commit unknown, licence MIT, about 2 minutes of setup.

| OS | Arch | Backend | Asset | Bytes | Companion |
|---|---|---|---|---|---|
| macos | arm64 | metal | mflux-0.24.0-py3-none-any.whl | 1735010 | none |

### Comfy-Org/ComfyUI (comfyui)

User-managed runtime: current ComfyUI release (no version pin), licence GPL-3.0. Desktop install size and time unverified. [Download page](https://comfy.org/download), read 2026-12-01.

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

### Z-Image Turbo in ComfyUI (text to image) (`image.a.z-image-turbo.comfy`)

Tasks: image. Languages: any. Maker: Tongyi-MAI/Z-Image-Turbo.
Licence: Apache License 2.0 (Apache-2.0), commercial use yes.
Workflow: Package z_image_turbo_int8_convrot uses the int8 template with its CLIPLoader set to qwen_3_4b.safetensors, because the template names the fp8_mixed encoder and this lane's precision order has no fp8 or mixed; package z_image_turbo_bf16 uses the plain template as it is. Both: 8 steps, CFG 1, res_multistep, shift 3, 1024 x 1024; core nodes and a MarkdownNote only. [Pinned templates](https://github.com/Comfy-Org/workflow_templates/tree/9c8a4c6118b70478780197f17be9685503c6d5c5/templates). Floor: ComfyUI version 0.48.0 or newer (the lane's 0.48 core is the floor; the int8_convrot merges #15035 and #15334 are first in v0.31.0 (comfy-kitchen 0.2.28), but no release is shown to load this file until the pilot at 0.48.2 runs). Model sizes are heuristic budgets from [the listing](https://huggingface.co/Comfy-Org/Z-Image-Turbo/tree/6fc90a3b1b653e935a0d175e260736de25b84df5), read 2026-12-11. [Licence](https://huggingface.co/Tongyi-MAI/Z-Image-Turbo).
Evidence: sizes and SHA-256 from the Hub API listing of Comfy-Org/Z-Image-Turbo at 6fc90a3b..., read 2026-12-11; not downloaded, not verified against the bytes; the text encoder (bf16) and VAE (fp32) precisions are inferred from their sizes, not read from the files. Pilots: none (unverified).

| Package | Precision | Slot | Repo | Revision | Path | Bytes | SHA-256 |
|---|---|---|---|---|---|---|---|
| z_image_turbo_int8_convrot | int8_convrot | diffusion_model | Comfy-Org/Z-Image-Turbo | 6fc90a3b1b65... | split_files/diffusion_models/z_image_turbo_int8_convrot.safetensors | 6201001296 | be517ebd47c912a5... |
| z_image_turbo_int8_convrot | int8_convrot | text_encoder | Comfy-Org/Z-Image-Turbo | 6fc90a3b1b65... | split_files/text_encoders/qwen_3_4b.safetensors | 8044982048 | 6c671498573ac2f7... |
| z_image_turbo_int8_convrot | int8_convrot | vae | Comfy-Org/Z-Image-Turbo | 6fc90a3b1b65... | split_files/vae/ae.safetensors | 335304388 | afc8e28272cd15db... |
| z_image_turbo_bf16 | bf16 | diffusion_model | Comfy-Org/Z-Image-Turbo | 6fc90a3b1b65... | split_files/diffusion_models/z_image_turbo_bf16.safetensors | 12309866400 | 2407613050b809ff... |
| z_image_turbo_bf16 | bf16 | text_encoder | Comfy-Org/Z-Image-Turbo | 6fc90a3b1b65... | split_files/text_encoders/qwen_3_4b.safetensors | 8044982048 | 6c671498573ac2f7... |
| z_image_turbo_bf16 | bf16 | vae | Comfy-Org/Z-Image-Turbo | 6fc90a3b1b65... | split_files/vae/ae.safetensors | 335304388 | afc8e28272cd15db... |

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

### MOSS Image SFT (text to image, untested) (`image.a.moss-image`)

Tasks: image. Languages: en, zh. Maker: OpenMOSS-Team/MOSS-Image-SFT.
Licence: Apache License 2.0 (Apache-2.0), commercial use yes.
Another model for images: MOSS Image, untested.
Evidence: verified-listing. Pilots: none (unverified).

| Package | Precision | Slot | Repo | Revision | Path | Bytes | SHA-256 |
|---|---|---|---|---|---|---|---|
| moss_image_sft_q8_0 | q8_0 | diffusion_model | leejet/MOSS-Image-SFT-GGUF | 2df0cb525ccf... | MOSS-Image-SFT-Q8_0.gguf | 5705571168 | 740040af6492ae5f... |
| moss_image_sft_q8_0 | q8_0 | llm | unsloth/Qwen3.5-9B-GGUF | 3885219b6810... | Qwen3.5-9B-Q8_0.gguf | 9527502048 | 809626574d0cb43d... |
| moss_image_sft_q8_0 | q8_0 | tokenizer | OpenMOSS-Team/MOSS-Image-SFT | f972bd4b4b9e... | tokenizer/tokenizer.json | 19989325 | 06b9509352d2af50... |
| moss_image_sft_q8_0 | q8_0 | vae | Comfy-Org/MOSS-Image | 2929efe3cdd5... | vae/flux2-vae.safetensors | 336211292 | 868fe7b343cc8f3a... |
| moss_image_sft_q6_k | q6_k | diffusion_model | leejet/MOSS-Image-SFT-GGUF | 2df0cb525ccf... | MOSS-Image-SFT-Q6_K.gguf | 4553644896 | 122876a8bbb1a03f... |
| moss_image_sft_q6_k | q6_k | llm | unsloth/Qwen3.5-9B-GGUF | 3885219b6810... | Qwen3.5-9B-Q4_K_M.gguf | 5680522464 | 03b74727a860a563... |
| moss_image_sft_q6_k | q6_k | tokenizer | OpenMOSS-Team/MOSS-Image-SFT | f972bd4b4b9e... | tokenizer/tokenizer.json | 19989325 | 06b9509352d2af50... |
| moss_image_sft_q6_k | q6_k | vae | Comfy-Org/MOSS-Image | 2929efe3cdd5... | vae/flux2-vae.safetensors | 336211292 | 868fe7b343cc8f3a... |
| moss_image_sft_q4_k | q4_k | diffusion_model | leejet/MOSS-Image-SFT-GGUF | 2df0cb525ccf... | MOSS-Image-SFT-Q4_K.gguf | 3327400800 | 902dbb0364d8b313... |
| moss_image_sft_q4_k | q4_k | llm | unsloth/Qwen3.5-9B-GGUF | 3885219b6810... | Qwen3.5-9B-Q4_K_M.gguf | 5680522464 | 03b74727a860a563... |
| moss_image_sft_q4_k | q4_k | tokenizer | OpenMOSS-Team/MOSS-Image-SFT | f972bd4b4b9e... | tokenizer/tokenizer.json | 19989325 | 06b9509352d2af50... |
| moss_image_sft_q4_k | q4_k | vae | Comfy-Org/MOSS-Image | 2929efe3cdd5... | vae/flux2-vae.safetensors | 336211292 | 868fe7b343cc8f3a... |

### MOSS-Image in ComfyUI (text to image and editing) (`image.a.moss-image.comfy`)

Tasks: image, image-edit. Languages: en, zh. Maker: OpenMOSS-Team/MOSS-Image-SFT.
Licence: Apache License 2.0 (Apache-2.0), commercial use yes.
Another model in ComfyUI: MOSS-Image.
Workflow: In both templates set CLIPLoader (type moss_image) to qwen3.5_9b_int8_convrot.safetensors. The templates name qwen3.5_9b_w4a8_gptq.safetensors, outside the lane's precision order. Text to image uses 25 steps, er_sde, simple scheduler, CFG 2.5 and a 1024 x 1024 default canvas. Editing uses 30 steps, euler, normal scheduler and CFG 4. It scales the input to 1 megapixel at its aspect ratio, in multiples of 16, and loads moss_image_edit_lora_rank_64_bf16.safetensors with LoraLoaderModelOnly at strength 1. [Pinned templates](https://github.com/Comfy-Org/workflow_templates/tree/9c8a4c6118b70478780197f17be9685503c6d5c5/templates). Floor: ComfyUI version 0.48.0 or newer (MOSS-Image support in #17095 (e087d8f6cb7c6cdb11b59dc7c9bf17c79f8d877d) first shipped in v0.42.0 and edit LoRA support in #17296 in v0.43.0. The lane's 0.48 core is the floor until a pilot shows a lower release loads these files). Model sizes are heuristic budgets from [the listing](https://huggingface.co/Comfy-Org/MOSS-Image/tree/2929efe3cdd506c0a430bcfca70a9a8d805cc095), read 2026-12-12. [Licence](https://huggingface.co/OpenMOSS-Team/MOSS-Image-SFT).
Evidence: sizes and SHA-256 from the Hub listing of Comfy-Org/MOSS-Image at 2929efe3..., read 2026-12-11 and re-read 2026-12-12; all four files downloaded on 2026-12-12 and their sizes and SHA-256 equal the pins; the tensor types were read from the safetensors headers (VAE F32, edit LoRA BF16, model and encoder I8 with BF16 and F32 parts). Pilots: nvidia-16gb.

| Package | Precision | Slot | Repo | Revision | Path | Bytes | SHA-256 |
|---|---|---|---|---|---|---|---|
| moss_image_sft_int8_convrot | int8_convrot | diffusion_model | Comfy-Org/MOSS-Image | 2929efe3cdd5... | diffusion_models/moss_image_sft_int8_convrot.safetensors | 5413698958 | b4d1475bc7eeffd7... |
| moss_image_sft_int8_convrot | int8_convrot | text_encoder | Comfy-Org/MOSS-Image | 2929efe3cdd5... | text_encoders/qwen3.5_9b_int8_convrot.safetensors | 9748121532 | 32e3787472f708fa... |
| moss_image_sft_int8_convrot | int8_convrot | vae | Comfy-Org/MOSS-Image | 2929efe3cdd5... | vae/flux2-vae_small.safetensors | 249521340 | d8d52ba036475f5f... |
| moss_image_sft_int8_convrot | int8_convrot | lora | Comfy-Org/MOSS-Image | 2929efe3cdd5... | loras/moss_image_edit_lora_rank_64_bf16.safetensors | 297382216 | 17a48b8c605dcffd... |

### Qwen-Image 2.1 (text to image, non-commercial licence, untested) (`image.a.qwen-image-21`)

Tasks: image. Languages: any. Makers: Qwen/Qwen-Image-2.1, Qwen/Qwen3-VL-8B-Instruct-GGUF.
Licence: Qwen Research License Agreement (no SPDX id), commercial use no, shown for company work too as an alternative with that heads-up; the user decides, Release date September 20, 2026, read first-hand on 2026-12-04. Section 1(i) defines "Non-Commercial" as "for research or evaluation purposes only"; section 2a grants use "FOR NON-COMMERCIAL PURPOSES ONLY"; section 2b asks for a separate licence from the maker for any commercial use. No region is excluded; section 4a asks for compliance with export controls. The Hub card of the Comfy-Org repackage names the same licence (qwen-research)..
Licence of Qwen/Qwen3-VL-8B-Instruct-GGUF: Apache License 2.0 (Apache-2.0), commercial use yes, The Hub card licence is apache-2.0 at the pinned revision; the repository has no LICENSE file..
Non-commercial alternative for images: Qwen-Image 2.1, untested.
Evidence: verified-listing. Pilots: none (unverified).

| Package | Precision | Slot | Repo | Revision | Path | Bytes | SHA-256 |
|---|---|---|---|---|---|---|---|
| qwen_image_21_q8_0 | q8_0 | diffusion_model | leejet/Qwen-Image-2.1-GGUF | 0bca76da6edd... | qwen_image_2.1-Q8_0.gguf | 7687155744 | f8b244b00937f0e4... |
| qwen_image_21_q8_0 | q8_0 | llm | Qwen/Qwen3-VL-8B-Instruct-GGUF | f982a07559d4... | Qwen3VL-8B-Instruct-Q8_0.gguf | 8709519456 | 0d264b3941185d00... |
| qwen_image_21_q8_0 | q8_0 | vae | Comfy-Org/Qwen-Image-2.1 | aacf31a6d48e... | vae/qwen_image_2.1_vae_bf16.safetensors | 675509688 | bb21f7473051e1ac... |
| qwen_image_21_q6_k | q6_k | diffusion_model | leejet/Qwen-Image-2.1-GGUF | 0bca76da6edd... | qwen_image_2.1-Q6_K.gguf | 5996851232 | 1c51d1a8e6cf2b21... |
| qwen_image_21_q6_k | q6_k | llm | Qwen/Qwen3-VL-8B-Instruct-GGUF | f982a07559d4... | Qwen3VL-8B-Instruct-Q4_K_M.gguf | 5027784800 | 67d1659bfe71b89d... |
| qwen_image_21_q6_k | q6_k | vae | Comfy-Org/Qwen-Image-2.1 | aacf31a6d48e... | vae/qwen_image_2.1_vae_bf16.safetensors | 675509688 | bb21f7473051e1ac... |
| qwen_image_21_q4_k | q4_k | diffusion_model | leejet/Qwen-Image-2.1-GGUF | 0bca76da6edd... | qwen_image_2.1-Q4_K.gguf | 4197494816 | 29f9c83c249ff029... |
| qwen_image_21_q4_k | q4_k | llm | Qwen/Qwen3-VL-8B-Instruct-GGUF | f982a07559d4... | Qwen3VL-8B-Instruct-Q4_K_M.gguf | 5027784800 | 67d1659bfe71b89d... |
| qwen_image_21_q4_k | q4_k | vae | Comfy-Org/Qwen-Image-2.1 | aacf31a6d48e... | vae/qwen_image_2.1_vae_bf16.safetensors | 675509688 | bb21f7473051e1ac... |

### Qwen-Image 2.1 in ComfyUI (text to image and editing, non-commercial licence) (`image.a.qwen-image-21.comfy`)

Tasks: image, image-edit. Languages: any. Maker: Qwen/Qwen-Image-2.1.
Licence: Qwen Research License Agreement (no SPDX id), commercial use no, shown for company work too as an alternative with that heads-up; the user decides, Release date September 20, 2026, read first-hand on 2026-12-04. Section 1(i) defines "Non-Commercial" as "for research or evaluation purposes only"; section 2a grants use "FOR NON-COMMERCIAL PURPOSES ONLY"; section 2b asks for a separate licence from the maker for any commercial use. No region is excluded; section 4a asks for compliance with export controls. The Hub card of the Comfy-Org repackage names the same licence (qwen-research)..
Licence of `text_encoders/qwen3vl_8b_int8_convrot.safetensors`: Apache License 2.0 (Apache-2.0), commercial use yes, The Hub card licence of Qwen/Qwen3-VL-8B-Instruct is apache-2.0 at the pinned revision (read by the lead on 2026-12-12); the Comfy-Org repackage holds the same model weights as an int8_convrot file..
Non-commercial alternative in ComfyUI: Qwen-Image 2.1.
Workflow: Both templates load diffusion_models/qwen_image_2.1_int8_convrot.safetensors, text_encoders/qwen3vl_8b_int8_convrot.safetensors (CLIPLoader type qwen_image), and vae/qwen_image_2.1_vae_bf16.safetensors directly; no file named by either template falls outside the comfy-stage validator's accepted precisions (packages in order int8 / int8_convrot, fp16, bf16, with fp32 allowed on text_encoder or vae; nvfp4, w4a8, mixed and fp8 are refused). Both default to 25 steps (notes mention 40 to 50 for the official pipeline), euler sampler, simple scheduler, CFG 1 (negative prompt unused at CFG 1), QwenImage21Cache, TextEncodeQwenImage21, and core nodes plus one subgraph and MarkdownNote only. Text to image defaults to 1024 x 1024 (1:1 at 1 MP; supports native 2K at 4 MP / 2048 x 2048). Image edit takes up to 10 reference images (image_1 is the edit target, referred to as <image1>, <image2>, ...), defaults to resolution 0 (keep image_1 aspect at multiples of 32; up to 2048) and custom_size off (1024 x 1024 when enabled). Prompt enhancement (TextGenerateV2 with optional PE-T2I / PE-I2I int8_convrot models) is off by default in both templates (refine_prompt false, thinking off). [Pinned templates](https://github.com/Comfy-Org/workflow_templates/tree/9c8a4c6118b70478780197f17be9685503c6d5c5/templates). Floor: ComfyUI version 0.48.0 or newer (first supported by ComfyUI PR #16400 (merge 6bfaacc67c2103481e5f0c84d75257cd0581d86a, first tag v0.37.0); the lane's 0.48 core is the floor, and the 2026-12-12 pilot loaded the int8_convrot package on 0.48.2; no earlier release is tested). Model sizes are heuristic budgets from [the listing](https://huggingface.co/Comfy-Org/Qwen-Image-2.1/tree/aacf31a6d48e707f352ecba714cee0680da3479b), read 2026-12-12. [Licence](https://huggingface.co/Qwen/Qwen-Image-2.1/blob/d26bb61231c349cf6b7896fa83353113880e1ba3/LICENSE).
Evidence: sizes and SHA-256 from the Hub listing of Comfy-Org/Qwen-Image-2.1 at aacf31a6..., read by the lead (Team SCOUT) on 2026-12-12; templates read on 2026-12-12 at Comfy-Org/workflow_templates 9c8a4c61...; the int8_convrot package's three files downloaded on 2026-12-12, and their sizes and SHA-256 equal the pins; the safetensors headers give the VAE as BF16; the prompt-rewriter files are not downloaded. Pilots: nvidia-16gb.

| Package | Precision | Slot | Repo | Revision | Path | Bytes | SHA-256 |
|---|---|---|---|---|---|---|---|
| qwen_image_21_int8_convrot | int8_convrot | diffusion_model | Comfy-Org/Qwen-Image-2.1 | aacf31a6d48e... | diffusion_models/qwen_image_2.1_int8_convrot.safetensors | 7256783064 | cb74113cb03faecd... |
| qwen_image_21_int8_convrot | int8_convrot | text_encoder | Comfy-Org/Qwen-Image-2.1 | aacf31a6d48e... | text_encoders/qwen3vl_8b_int8_convrot.safetensors | 9350798360 | 8bfd0f6e12abf2d2... |
| qwen_image_21_int8_convrot | int8_convrot | vae | Comfy-Org/Qwen-Image-2.1 | aacf31a6d48e... | vae/qwen_image_2.1_vae_bf16.safetensors | 675509688 | bb21f7473051e1ac... |

### Z-Image Turbo with mflux (`image.a.mflux-z-image-turbo`)

Tasks: image. Languages: any. Makers: Tongyi-MAI/Z-Image-Turbo.
Licence: Apache License 2.0 (Apache-2.0), commercial use yes, Owner listing at f332072aa78be7aecdf3ee76d5c247082da564a6 read 2026-12-01..
Faster option on Apple silicon (heuristic).
Evidence: verified-listing. Pilots: none (unverified).

| Package | Precision | Slot | Repo | Revision | Path | Bytes | SHA-256 |
|---|---|---|---|---|---|---|---|
| mflux_z_image_turbo | bf16 | - | Tongyi-MAI/Z-Image-Turbo | f332072aa78b... | text_encoder/model-00001-of-00003.safetensors | 3957900840 | 328a91d3122359d5... |
| mflux_z_image_turbo | bf16 | - | Tongyi-MAI/Z-Image-Turbo | f332072aa78b... | text_encoder/model-00002-of-00003.safetensors | 3987450520 | 6cd087b316306a68... |
| mflux_z_image_turbo | bf16 | - | Tongyi-MAI/Z-Image-Turbo | f332072aa78b... | text_encoder/model-00003-of-00003.safetensors | 99630640 | 7ca841ee75b9c612... |
| mflux_z_image_turbo | bf16 | - | Tongyi-MAI/Z-Image-Turbo | f332072aa78b... | tokenizer/tokenizer.json | 11422654 | aeb13307a71acd8f... |
| mflux_z_image_turbo | bf16 | - | Tongyi-MAI/Z-Image-Turbo | f332072aa78b... | tokenizer/tokenizer_config.json | 9732 | d5d09f07b48c3086... |
| mflux_z_image_turbo | bf16 | - | Tongyi-MAI/Z-Image-Turbo | f332072aa78b... | transformer/diffusion_pytorch_model-00001-of-00003.safetensors | 9973693184 | 95facd593e2549e8... |
| mflux_z_image_turbo | bf16 | - | Tongyi-MAI/Z-Image-Turbo | f332072aa78b... | transformer/diffusion_pytorch_model-00002-of-00003.safetensors | 9973714824 | a4bbe43ee184a1fb... |
| mflux_z_image_turbo | bf16 | - | Tongyi-MAI/Z-Image-Turbo | f332072aa78b... | transformer/diffusion_pytorch_model-00003-of-00003.safetensors | 4672282880 | aba4e37a590e6321... |
| mflux_z_image_turbo | bf16 | - | Tongyi-MAI/Z-Image-Turbo | f332072aa78b... | vae/diffusion_pytorch_model.safetensors | 167666902 | f5b59a26851551b6... |

### FLUX.2 klein 4B with mflux (`image.a.mflux-flux2-klein-4b`)

Tasks: image-edit, image. Languages: any. Makers: black-forest-labs/FLUX.2-klein-4B.
Licence: Apache License 2.0 (Apache-2.0), commercial use yes, Owner listing at e7b7dc27f91deacad38e78976d1f2b499d76a294 read 2026-12-01..
Faster option on Apple silicon (heuristic).
Evidence: verified-listing. Pilots: none (unverified).

| Package | Precision | Slot | Repo | Revision | Path | Bytes | SHA-256 |
|---|---|---|---|---|---|---|---|
| mflux_flux2_klein_4b | bf16 | - | black-forest-labs/FLUX.2-klein-4B | e7b7dc27f91d... | text_encoder/model-00001-of-00002.safetensors | 4967215360 | 8c0506e7f4936fa7... |
| mflux_flux2_klein_4b | bf16 | - | black-forest-labs/FLUX.2-klein-4B | e7b7dc27f91d... | text_encoder/model-00002-of-00002.safetensors | 3077766632 | 82f2bd839378541b... |
| mflux_flux2_klein_4b | bf16 | - | black-forest-labs/FLUX.2-klein-4B | e7b7dc27f91d... | tokenizer/tokenizer.json | 11422654 | aeb13307a71acd8f... |
| mflux_flux2_klein_4b | bf16 | - | black-forest-labs/FLUX.2-klein-4B | e7b7dc27f91d... | tokenizer/tokenizer_config.json | 5404 | 443bfa629eb16387... |
| mflux_flux2_klein_4b | bf16 | - | black-forest-labs/FLUX.2-klein-4B | e7b7dc27f91d... | tokenizer/chat_template.jinja | 4168 | a55ee1b1660128b7... |
| mflux_flux2_klein_4b | bf16 | - | black-forest-labs/FLUX.2-klein-4B | e7b7dc27f91d... | transformer/diffusion_pytorch_model.safetensors | 7751109744 | 9f29f9edcfdae452... |
| mflux_flux2_klein_4b | bf16 | - | black-forest-labs/FLUX.2-klein-4B | e7b7dc27f91d... | vae/diffusion_pytorch_model.safetensors | 168120878 | ca70d2202afe6415... |

## Option B: online services

- **The image-gen server (Gemini, OpenAI or Seedream)** (`image.b.image-gen`): image, image-edit; server image-gen; the lead adds the image-gen server with your own provider key, about 5 minutes and a restart of the session. Cost: See image-generation/references/providers.md for image prices (read 2026-11-29, Seedream last read 2026-10-09).

- **Comfy Cloud** (`image.b.comfy-cloud`): image, image-edit; server comfy-cloud; the lead adds the Comfy Cloud server (https://cloud.comfy.org/mcp) and you sign in with your Comfy account, then restart the session. Cost: Standard USD 20 a month; credits pay for active GPU time and Partner Nodes; 5 free runs for new users who sign up with Google or GitHub (read 2026-12-01, comfy.org/pricing).

## Option C: external Skills

- **Illustration style Skills (vector, no AI model)** (`image.c.illustration-styles`): image; catalog entries `mengto/illustration-flat`, `mengto/illustration-outlined-cartoon`, `mengto/illustration-bold-pop`, `mengto/illustration-line-interior`, `mengto/illustration-flat-with-black`, `mengto/illustration-framed-panel`, `mengto/illustration-grainy-gouache`, `mengto/illustration-ink-sketch`, `mengto/illustration-vintage-emblem`, `mengto/illustration-halftone-line`, `mengto/illustration-one-line`, `mengto/illustration-isometric-mono`, `mengto/illustration-teal-spot`, `mengto/illustration-two-colour-brush` in external-skill-catalog entries/image.json, which holds their licence lines and cautions.

## Option D: bundled helpers

- **Art drawn in code (SVG and CSS)** (`image.d.coded-art`): image; helpers .

## Image helpers

Background removal: BiRefNet. See the helper card for use.
A found ComfyUI is used first (with an update step when below a version floor or unreadable); stable-diffusion.cpp offers SeedVR2 only when ComfyUI is not found and the pinned build and memory fit. ComfyUI picks (upscaling, background removal and depth estimation) depend on the machine sheet; without ComfyUI the BiRefNet pick above stays. See the [helper card](../helpers.md) for fit details and smoke commands.

- **BiRefNet** (ZhengPeng7/BiRefNet, e2bf8e4460fc8fa32bba5ea4d94b3233d367b0e4, read 2026-11-30).
- **BiRefNet v2 general (dis5k)** (Comfy-Org/BiRefNet-v2, cdde562a53680d340ea4ce19dd645c9b4d5079ea, read 2026-12-11). ComfyUI lane. Floor: ComfyUI version 0.48.0 or newer. Licence: DINOv3 License, commercial use yes. Commercial use is allowed and the licence sets no revenue or user limit. It forbids use for military or warfare purposes, nuclear industries or applications, espionage, guns or illegal weapons, and ITAR activities, and use by sanctioned or trade-controlled parties. The model code is MIT; the weights also carry the DINOv3 License of their backbone. The licence text was read from Meta's own repository (facebookresearch/dinov3 LICENSE.md, last updated August 19, 2025) because Meta's licence page could not be read by a tool. [Licence text](https://ai.meta.com/resources/models-and-libraries/dinov3-license/). Needs the user's recorded acceptance (id `image.helper.birefnet-v2-dis5k`) before it is used. Pinned template: [templates/utility_birefnet_v2_remove_background.json](https://github.com/Comfy-Org/workflow_templates/blob/d005a1d19176a2eff9cd9d47a9dc954f262ccea9/templates/utility_birefnet_v2_remove_background.json), SHA-256 c1c7b5b662beacb4..., MIT, [docs](https://docs.comfy.org/tutorials/utility/remove-background-birefnet-v2), read 2026-12-11. Pilots: nvidia-16gb (2026-12-11). Files: `background_removal/birefnet_v2_dis5k_bf16.safetensors` (624812706 bytes, SHA-256 173c6334faa6e6622a08fbc7ecc69187ccf797323006be9cd51aae31d85a18e1).
- **BiRefNet v2 light (lite_dis5k)** (Comfy-Org/BiRefNet-v2, cdde562a53680d340ea4ce19dd645c9b4d5079ea, read 2026-12-11). ComfyUI lane. Floor: ComfyUI version 0.48.0 or newer. Licence: DINOv3 License, commercial use yes. Commercial use is allowed and the licence sets no revenue or user limit. It forbids use for military or warfare purposes, nuclear industries or applications, espionage, guns or illegal weapons, and ITAR activities, and use by sanctioned or trade-controlled parties. The model code is MIT; the weights also carry the DINOv3 License of their backbone. The licence text was read from Meta's own repository (facebookresearch/dinov3 LICENSE.md, last updated August 19, 2025) because Meta's licence page could not be read by a tool. [Licence text](https://ai.meta.com/resources/models-and-libraries/dinov3-license/). Needs the user's recorded acceptance (id `image.helper.birefnet-v2-lite-dis5k`) before it is used. Pinned template: [templates/utility_birefnet_v2_remove_background.json](https://github.com/Comfy-Org/workflow_templates/blob/d005a1d19176a2eff9cd9d47a9dc954f262ccea9/templates/utility_birefnet_v2_remove_background.json), SHA-256 c1c7b5b662beacb4..., MIT, [docs](https://docs.comfy.org/tutorials/utility/remove-background-birefnet-v2), read 2026-12-11. Pilots: nvidia-16gb (2026-12-11). Files: `background_removal/birefnet_v2_lite_dis5k_bf16.safetensors` (70840762 bytes, SHA-256 a48ac78f2032585406560961102e9a217d424c80649ebc737a42d5c09dbc212a).
- **BiRefNet v2 large photos (hrsod)** (Comfy-Org/BiRefNet-v2, cdde562a53680d340ea4ce19dd645c9b4d5079ea, read 2026-12-11). ComfyUI lane. Floor: ComfyUI version 0.48.0 or newer. Licence: DINOv3 License, commercial use yes. Commercial use is allowed and the licence sets no revenue or user limit. It forbids use for military or warfare purposes, nuclear industries or applications, espionage, guns or illegal weapons, and ITAR activities, and use by sanctioned or trade-controlled parties. The model code is MIT; the weights also carry the DINOv3 License of their backbone. The licence text was read from Meta's own repository (facebookresearch/dinov3 LICENSE.md, last updated August 19, 2025) because Meta's licence page could not be read by a tool. [Licence text](https://ai.meta.com/resources/models-and-libraries/dinov3-license/). Needs the user's recorded acceptance (id `image.helper.birefnet-v2-hrsod`) before it is used. Pinned template: [templates/utility_birefnet_v2_remove_background.json](https://github.com/Comfy-Org/workflow_templates/blob/d005a1d19176a2eff9cd9d47a9dc954f262ccea9/templates/utility_birefnet_v2_remove_background.json), SHA-256 c1c7b5b662beacb4..., MIT, [docs](https://docs.comfy.org/tutorials/utility/remove-background-birefnet-v2), read 2026-12-11. Files: `background_removal/birefnet_v2_hrsod_bf16.safetensors` (624812706 bytes, SHA-256 4381665909516655f8c9c12b0182e044f0f24824a6a2ef0ec70ce34c8c6e0ee0).
- **BiRefNet v2 camouflaged subjects (cod)** (Comfy-Org/BiRefNet-v2, cdde562a53680d340ea4ce19dd645c9b4d5079ea, read 2026-12-11). ComfyUI lane. Floor: ComfyUI version 0.48.0 or newer. Licence: DINOv3 License, commercial use yes. Commercial use is allowed and the licence sets no revenue or user limit. It forbids use for military or warfare purposes, nuclear industries or applications, espionage, guns or illegal weapons, and ITAR activities, and use by sanctioned or trade-controlled parties. The model code is MIT; the weights also carry the DINOv3 License of their backbone. The licence text was read from Meta's own repository (facebookresearch/dinov3 LICENSE.md, last updated August 19, 2025) because Meta's licence page could not be read by a tool. [Licence text](https://ai.meta.com/resources/models-and-libraries/dinov3-license/). Needs the user's recorded acceptance (id `image.helper.birefnet-v2-cod`) before it is used. Pinned template: [templates/utility_birefnet_v2_remove_background.json](https://github.com/Comfy-Org/workflow_templates/blob/d005a1d19176a2eff9cd9d47a9dc954f262ccea9/templates/utility_birefnet_v2_remove_background.json), SHA-256 c1c7b5b662beacb4..., MIT, [docs](https://docs.comfy.org/tutorials/utility/remove-background-birefnet-v2), read 2026-12-11. Files: `background_removal/birefnet_v2_cod_bf16.safetensors` (624812706 bytes, SHA-256 ed154cac39f6b67e54da65934902d79d15c414bdd056cb57e03cae8bbc256842).
- **BiRefNet v1** (Comfy-Org/BiRefNet, 884af709e9b795d89dafbf97f29c8d6a2386f5c6, read 2026-12-11). ComfyUI lane. Floor: ComfyUI version 0.48.0 or newer. Licence: MIT, commercial use yes. The Hub card licence is mit at the pinned revision; the file is byte-identical to the ZhengPeng7/BiRefNet pin. [Licence text](https://spdx.org/licenses/MIT.html). Pinned template: [templates/utility_birefnet_remove_background.json](https://github.com/Comfy-Org/workflow_templates/blob/eabca39e45ea28b45ebba760e0d39aad3433acfb/templates/utility_birefnet_remove_background.json), SHA-256 6ab1e7d2335a5625..., MIT, [docs](https://docs.comfy.org/tutorials/utility/remove-background-birefnet), read 2026-12-11. Pilots: nvidia-16gb (2026-12-11). Files: `background_removal/birefnet.safetensors` (444473596 bytes, SHA-256 9ab37426bf4de0567af6b5d21b16151357149139362e6e8992021b8ce356a154).
- **WeVisOne-VL 2B INT8** (Comfy-Org/WeVisOne-VL, 135355350443103e34089dd39264fe0651691929, read 2026-12-11). ComfyUI lane. Floor: ComfyUI version 0.45.0 or newer. Licence: Apache-2.0, commercial use yes. Apache-2.0 through the whole chain, read 2026-12-11: the Comfy-Org card tag is apache-2.0 at the pinned revision, the maker's cards are tagged apache-2.0 and its LICENSE says the model is licensed under Apache-2.0 apart from third-party components that keep their own terms, and the Qwen3-VL base models are Apache-2.0. Commercial use is allowed and the licence sets no regional limit. [Licence text](https://spdx.org/licenses/Apache-2.0.html). Pinned template: [templates/utility_image_segment_wevisone_vl.json](https://github.com/Comfy-Org/workflow_templates/blob/eabca39e45ea28b45ebba760e0d39aad3433acfb/templates/utility_image_segment_wevisone_vl.json), SHA-256 78b7825baabe3330..., MIT, [docs](https://docs.comfy.org/tutorials/utility/wevisone-vl), read 2026-12-11. Pilots: nvidia-16gb (2026-12-11). Files: `text_encoders/wevisone_vl_2b_int8_convrot.safetensors` (2890564784 bytes, SHA-256 88f3b1be21ff0828f20f0a711a14e00c55f401bceafad3c8943b7ce2c577a03e).
- **WeVisOne-VL 4B INT8** (Comfy-Org/WeVisOne-VL, 135355350443103e34089dd39264fe0651691929, read 2026-12-11). ComfyUI lane. Floor: ComfyUI version 0.45.0 or newer. Licence: Apache-2.0, commercial use yes. Apache-2.0 through the whole chain, read 2026-12-11: the Comfy-Org card tag is apache-2.0 at the pinned revision, the maker's cards are tagged apache-2.0 and its LICENSE says the model is licensed under Apache-2.0 apart from third-party components that keep their own terms, and the Qwen3-VL base models are Apache-2.0. Commercial use is allowed and the licence sets no regional limit. [Licence text](https://spdx.org/licenses/Apache-2.0.html). Pinned template: [templates/utility_image_segment_wevisone_vl.json](https://github.com/Comfy-Org/workflow_templates/blob/eabca39e45ea28b45ebba760e0d39aad3433acfb/templates/utility_image_segment_wevisone_vl.json), SHA-256 78b7825baabe3330..., MIT, [docs](https://docs.comfy.org/tutorials/utility/wevisone-vl), read 2026-12-11. Files: `text_encoders/wevisone_vl_4b_int8_convrot.safetensors` (5290417304 bytes, SHA-256 4acfe262119243f5cf1bf56e8f3035b2acd6857aef7c00053cc8c5146e8721d9).
- **RMBG-3.0 INT8 ConvRot (personal-only alternative, never the default pick)** (briaai/RMBG-3.0-Comfy, 63880aa074782b09e7ae17184960dfd6de70ab85, read 2026-12-11). ComfyUI lane. Floor: ComfyUI version 0.46.0 or newer. Licence: CC BY-NC 4.0, commercial use no. Hub card tag is cc-by-nc-4.0 at the pinned revision of briaai/RMBG-3.0-Comfy (ungated); the maker's gated briaai/RMBG-3.0 repository holds the full CC BY-NC 4.0 text. Personal projects only; company projects are refused. [Licence text](https://creativecommons.org/licenses/by-nc/4.0/). Needs the user's recorded acceptance (id `image.helper.rmbg-3-int8`) before it is used. Licence of `vae/flux2-vae.safetensors`: Apache-2.0, commercial use yes. The maintainer ruled on 2026-12-11 that this file is under Apache-2.0, replacing the ruling of the same morning (FLUX Non-Commercial License v2.1). The ruling rests on BFL's flux2 README at 50fe5162777813d869182b139e83b10743caef15, which says "The autoencoder is released under Apache 2.0" and links ae.safetensors of black-forest-labs/FLUX.2-dev; that linked file has SHA-256 868fe7b343cc8f3a19dbcfcafbc3d5f888802be3f89bd81b65b3621a066ce8f3 and 336,211,292 bytes, the same as this file, read through a signed-in listing of the gated repository at e8af80c9dd820ab07ee4171d024f03e5c4b3024b, which cannot be seen by an anonymous reader. Not established: whether BFL means the grant to hold for copies inside other packages. Commercial use of this file is allowed; the package as a whole stays under CC BY-NC 4.0. [Licence text](https://spdx.org/licenses/Apache-2.0.html). Pinned template: [templates/utility_rmbg3_remove_background.json](https://github.com/Comfy-Org/workflow_templates/blob/eabca39e45ea28b45ebba760e0d39aad3433acfb/templates/utility_rmbg3_remove_background.json), SHA-256 3b4cfc46e32398e2..., MIT, [docs](https://docs.comfy.org/tutorials/utility/rmbg-3-0), read 2026-12-11. Files: `diffusion_models/rmbg3_int8_convrot.safetensors` (8408562474 bytes, SHA-256 bc29b9a87ed378596c5ca5bc0c5bdfaa8aabc8415d33f3c767f9a3cbd9fd566d); `text_encoders/qwen3vl_4b_int8_convrot.safetensors` (4858559240 bytes, SHA-256 32de113cbf8282b02cbff0794b637b9d6676da09314a1db5a30bcea9bf4ee01c); `vae/flux2-vae.safetensors` (336211292 bytes, SHA-256 868fe7b343cc8f3a19dbcfcafbc3d5f888802be3f89bd81b65b3621a066ce8f3).
- **Real-ESRGAN-ncnn-vulkan** (xinntao/Real-ESRGAN-ncnn-vulkan, v0.2.0, read 2026-12-01). stable-diffusion.cpp lane. Held: GitHub lists no SHA-256 for the archives of the April 2022 release, so none can be recorded without a download.
- **SeedVR2 7B FP16** (Comfy-Org/SeedVR2, a31b4bb015e3c4c5e0f518cfbe071c808e3929ce, read 2026-12-01). ComfyUI lane. Floor: ComfyUI version 0.28.0 or newer.
- **SeedVR2 7B FP8** (Comfy-Org/SeedVR2, a31b4bb015e3c4c5e0f518cfbe071c808e3929ce, read 2026-12-01). ComfyUI lane. Floor: ComfyUI version 0.28.0 or newer.
- **SeedVR2 3B FP16** (Comfy-Org/SeedVR2, a31b4bb015e3c4c5e0f518cfbe071c808e3929ce, read 2026-12-01). ComfyUI lane. Floor: ComfyUI version 0.28.0 or newer.
- **SeedVR2 3B INT8 ConvRot** (Comfy-Org/SeedVR2, a31b4bb015e3c4c5e0f518cfbe071c808e3929ce, read 2026-12-01). ComfyUI lane. Floor: ComfyUI version 0.28.0 or newer.
- **Kandinsky ImageSR 2.0 INT8 ConvRot** (kandinskylab/Kandinsky-ImageSR-2.0-INT8-ConvRot, 3d159c9842944eb509e954cc718c5ec83f88df15, read 2026-12-01). ComfyUI lane. Floor: ComfyUI version 0.47.0 or newer. Caution: it invents detail it cannot know (in the pilot a small face came back as a different face), so use it to make pictures look sharp, not to recover what was really there; photos were not tested. It runs only through the maker's custom node, and its install runs pip in ComfyUI's Python, which can change packages other nodes use; the Skill does not run that install (see the helper card).
- **SeedVR2 3B INT8 ConvRot** (Comfy-Org/SeedVR2, a31b4bb015e3c4c5e0f518cfbe071c808e3929ce, read 2026-12-01). stable-diffusion.cpp lane.
- **SeedVR2 7B Sharp INT8** (Comfy-Org/SeedVR2, a31b4bb015e3c4c5e0f518cfbe071c808e3929ce, read 2026-12-01). stable-diffusion.cpp lane.
- **Depth Anything 3 Mono-Large** (Comfy-Org/Depth-Anything-3, 8265be070134dc7459217308cdc03109bde199b0, read 2026-12-11). ComfyUI lane. Floor: ComfyUI version 0.25.0 or newer. Licence: Apache-2.0, commercial use yes. The Hub tag at the pinned revision is apache-2.0, and the maker's model-zoo table lists this variant as Apache 2.0. [Licence text](https://spdx.org/licenses/Apache-2.0.html). Pinned template: [templates/utility_depth_anything3_image_depth_estimation.json](https://github.com/Comfy-Org/workflow_templates/blob/eabca39e45ea28b45ebba760e0d39aad3433acfb/templates/utility_depth_anything3_image_depth_estimation.json), SHA-256 42666ae9745bffa7..., MIT, [docs](https://docs.comfy.org/tutorials/utility/depth-anything-3), read 2026-12-11. Files: `geometry_estimation/depth_anything_3_mono_large.safetensors` (1336748056 bytes, SHA-256 9b44eda5bedba5b4e125686fdb79d1db309c1b9785277576eb930f885b008f96).
- **Depth Anything 3 Base** (Comfy-Org/Depth-Anything-3, 8265be070134dc7459217308cdc03109bde199b0, read 2026-12-11). ComfyUI lane. Floor: ComfyUI version 0.25.0 or newer. Licence: Apache-2.0, commercial use yes. The Hub tag at the pinned revision is apache-2.0, and the maker's model-zoo table lists this variant as Apache 2.0. [Licence text](https://spdx.org/licenses/Apache-2.0.html). Files: `geometry_estimation/depth_anything_3_base.safetensors` (541524124 bytes, SHA-256 418c0d2ea857e2d1215fa51baa46833f499a62eb2400ec63d337aa20d326414f).
- **Depth Anything 3 Small** (Comfy-Org/Depth-Anything-3, 8265be070134dc7459217308cdc03109bde199b0, read 2026-12-11). ComfyUI lane. Floor: ComfyUI version 0.25.0 or newer. Licence: Apache-2.0, commercial use yes. The Hub tag at the pinned revision is apache-2.0, and the maker's model-zoo table lists this variant as Apache 2.0. [Licence text](https://spdx.org/licenses/Apache-2.0.html). Files: `geometry_estimation/depth_anything_3_small.safetensors` (137254980 bytes, SHA-256 9c0a53d157c5b315d4c82908a43d93eeaa3a9ac3de9d15c2b4242ef46b5508ad).
- **Depth Anything 3 Metric-Large (depth in metres)** (Comfy-Org/Depth-Anything-3, 8265be070134dc7459217308cdc03109bde199b0, read 2026-12-11). ComfyUI lane. Floor: ComfyUI version 0.25.0 or newer. Licence: Apache-2.0, commercial use yes. The Hub tag at the pinned revision is apache-2.0, and the maker's model-zoo table lists this variant as Apache 2.0. [Licence text](https://spdx.org/licenses/Apache-2.0.html). Files: `geometry_estimation/depth_anything_3_metric_large.safetensors` (1336748056 bytes, SHA-256 b6eac00c060931fb15a97c1ba77d2e49d866b83ff7da631289279b3c1c0c99c8).
- **MoGe 2 ViT-L normal (personal-only alternative, never the default pick)** (Comfy-Org/MoGe, 1484985258ba7ef45c314144fcf0e90924ffbf44, read 2026-12-11). ComfyUI lane. Floor: ComfyUI version 0.22.0 or newer. Licence: CC BY-NC-SA 4.0, commercial use no. The maker's licence for these weights. The microsoft/MoGe README at 085eb036a49278290eb3d00e8d0d7b53b0fce8dc says "Model Weights: Released under the CC BY-NC-SA 4.0 license for non-commercial use only", and the card of microsoft/moge-2-vitl-normal at 645fabb53d03bef4aba84af20855c47b5dc0fe50 (ungated) says the MIT license for the source code does not apply to the model weights. The package Comfy-Org/MoGe is tagged mit, and its LICENSE file is the maker's code licence (MIT, with Apache 2.0 for the DINOv2 code): both cover the code, not these weights, so the package tag does not match the licence of this file. The maker's card also names upstream training datasets with non-commercial or research-only terms. No identity between this fp16 file and the maker's own file is shown; the licence is the maker's statement for this model version. Personal projects only; company projects are refused. [Licence text](https://creativecommons.org/licenses/by-nc-sa/4.0/). Needs the user's recorded acceptance (id `image.helper.moge-2-vitl-normal`) before it is used. Pinned template: [templates/utility_moge_depth_estimation.json](https://github.com/Comfy-Org/workflow_templates/blob/eabca39e45ea28b45ebba760e0d39aad3433acfb/templates/utility_moge_depth_estimation.json), SHA-256 9b15656cc8a6ef9d..., MIT, [docs](https://docs.comfy.org/tutorials/utility/moge), read 2026-12-11. Files: `geometry_estimation/moge_2_vitl_normal_fp16.safetensors` (661859924 bytes, SHA-256 cb1a692d03235671e959e81360d7b4d9f44aefadb1f852d6ca6aa17799d5e31f).
- **MoGe 3 ViT-L (personal-only alternative, never the default pick)** (Comfy-Org/MoGe, 1484985258ba7ef45c314144fcf0e90924ffbf44, read 2026-12-11). ComfyUI lane. Floor: ComfyUI version 0.37.0 or newer. Licence: CC BY-NC-SA 4.0, commercial use no. The maker's licence for these weights. The microsoft/MoGe README at 085eb036a49278290eb3d00e8d0d7b53b0fce8dc says "Model Weights: Released under the CC BY-NC-SA 4.0 license for non-commercial use only", and the card of microsoft/moge-3-vitl at cad1078e31a8f138e2d36af43f456832294eb814 (ungated) says the MIT license for the source code does not apply to the model weights. The package Comfy-Org/MoGe is tagged mit, and its LICENSE file is the maker's code licence (MIT, with Apache 2.0 for the DINOv2 code): both cover the code, not these weights, so the package tag does not match the licence of this file. The maker's card also names upstream training datasets with non-commercial or research-only terms. No identity between this fp16 file and the maker's own file is shown; the licence is the maker's statement for this model version. Personal projects only; company projects are refused. [Licence text](https://creativecommons.org/licenses/by-nc-sa/4.0/). Needs the user's recorded acceptance (id `image.helper.moge-3-vitl`) before it is used. Pinned template: [templates/utility_moge3_geometry_estimation.json](https://github.com/Comfy-Org/workflow_templates/blob/eabca39e45ea28b45ebba760e0d39aad3433acfb/templates/utility_moge3_geometry_estimation.json), SHA-256 68d2257a61c4158a..., MIT, [docs](https://docs.comfy.org/tutorials/utility/moge), read 2026-12-11. Caution: the pinned template loads moge_3_vitg_fp16 by default, and its model download link fetches that 2.5 GB file: pick moge_3_vitl_fp16 in the Load MoGe Model node before running. Files: `geometry_estimation/moge_3_vitl_fp16.safetensors` (740652334 bytes, SHA-256 52ad9a13037a28fd65003cae7df056c8f903f5aed2c3a5c802be0f5c74a6a7b8).
- **MoGe 3 ViT-G (personal-only alternative, never the default pick)** (Comfy-Org/MoGe, 1484985258ba7ef45c314144fcf0e90924ffbf44, read 2026-12-11). ComfyUI lane. Floor: ComfyUI version 0.37.0 or newer. Licence: CC BY-NC-SA 4.0, commercial use no. The maker's licence for these weights. The microsoft/MoGe README at 085eb036a49278290eb3d00e8d0d7b53b0fce8dc says "Model Weights: Released under the CC BY-NC-SA 4.0 license for non-commercial use only", and the card of microsoft/moge-3-vitg at 338f3b634fe6f67af2481d74e923542ff994c57d (ungated) says the MIT license for the source code does not apply to the model weights. The package Comfy-Org/MoGe is tagged mit, and its LICENSE file is the maker's code licence (MIT, with Apache 2.0 for the DINOv2 code): both cover the code, not these weights, so the package tag does not match the licence of this file. The maker's card also names upstream training datasets with non-commercial or research-only terms. No identity between this fp16 file and the maker's own file is shown; the licence is the maker's statement for this model version. Personal projects only; company projects are refused. [Licence text](https://creativecommons.org/licenses/by-nc-sa/4.0/). Needs the user's recorded acceptance (id `image.helper.moge-3-vitg`) before it is used. Pinned template: [templates/utility_moge3_geometry_estimation.json](https://github.com/Comfy-Org/workflow_templates/blob/eabca39e45ea28b45ebba760e0d39aad3433acfb/templates/utility_moge3_geometry_estimation.json), SHA-256 68d2257a61c4158a..., MIT, [docs](https://docs.comfy.org/tutorials/utility/moge), read 2026-12-11. Files: `geometry_estimation/moge_3_vitg_fp16.safetensors` (2501605198 bytes, SHA-256 a587e42936ae7080b419df4c047b0f0b075d3492418f76ce81fb0779925a1fe6).

## Notes

- Every revision of the Z-Image Turbo, FLUX.2 klein 4B and mflux entries is a commit read on 2026-11-30 through the Hub API; every repository was ungated on that day and holds no pickle file.
- stable-diffusion.cpp cuts a release for every merged commit and warns that options may change; this stack pins master-1117-0d71f96 (2026-11-22), after the seven-day minimum.
- stable-diffusion.cpp has no model manager and checks no hashes: fetch-stack checks the size and SHA-256 of every file.
- Fit: the files of a package load together, so the memory need is their sum x 1.25 + 1 GiB at up to 1024 x 1024. When the set does not fit a graphics card, the text encoder stays in system memory (--clip-on-cpu --vae-on-cpu --vae-tiling) and the card needs only the diffusion model x 1.25 + 1 GiB.
- On a processor the Q4 rung is tried first: image models are memory-bound and Q8 doubles the memory for little visible gain.
- Z-Image Turbo and FLUX.2 klein 4B use different text encoders and VAEs, so a job that needs both downloads both sets.
- MOSS Image and Qwen-Image 2.1 (added 2026-12-04, revisions read that day through the Hub API, every repository ungated, no pickle file) are second ways to make images, never the default pick: each is an alternative the user chooses after picking option A. Qwen-Image 2.1 carries a non-commercial licence; it is shown for company work too, with that heads-up, and the user decides. Both are untested, so neither takes the recommendation mark.
- Every route is unverified on every machine class: no pilots yet.
