<!-- creative-tech-triage generated: do not edit; run node scripts/triage.mjs page references/stacks/video.json -->
# video stack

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

### Comfy-Org/ComfyUI (comfyui)

User-managed runtime: current ComfyUI release (no version pin), licence GPL-3.0. Desktop install size and time unverified. [Download page](https://comfy.org/download), read 2026-12-01.

### hao-ai-lab/FastVideo (fastmetal)

Tag v0.2.1-pypi, commit unknown, licence Apache-2.0, about 10 minutes of setup.

| OS | Arch | Backend | Asset | Bytes | Companion |
|---|---|---|---|---|---|
| macos | arm64 | metal | fastvideo-0.2.1-py3-none-any.whl | 3743484 | none |

## Option A: free models on this computer

### Wan 2.2 A14B (text to video) (`video.a.wan22-t2v-a14b`)

Tasks: text-to-video. Languages: any. Maker: Wan-AI/Wan2.2-T2V-A14B.
Licence: Apache License 2.0 (Apache-2.0), commercial use yes.
Evidence: verified-listing. Pilots: none (unverified).

| Package | Precision | Slot | Repo | Revision | Path | Bytes | SHA-256 |
|---|---|---|---|---|---|---|---|
| wan22_t2v_a14b_q8_0 | q8_0 | diffusion_model | QuantStack/Wan2.2-T2V-A14B-GGUF | 73eafba53a1a... | LowNoise/Wan2.2-T2V-A14B-LowNoise-Q8_0.gguf | 15404970496 | 71574f62260f3ba3... |
| wan22_t2v_a14b_q8_0 | q8_0 | high_noise_diffusion_model | QuantStack/Wan2.2-T2V-A14B-GGUF | 73eafba53a1a... | HighNoise/Wan2.2-T2V-A14B-HighNoise-Q8_0.gguf | 15404970496 | e15fecd4ce8f7eff... |
| wan22_t2v_a14b_q8_0 | q8_0 | t5xxl | city96/umt5-xxl-encoder-gguf | b535255bee98... | umt5-xxl-encoder-Q8_0.gguf | 6043068256 | 2521d4de0bf9e1cc... |
| wan22_t2v_a14b_q8_0 | q8_0 | vae | Comfy-Org/Wan-2.1 | d6258323e18f... | split_files/vae/wan_2.1_vae.safetensors | 253815318 | 2fc39d31359a4b0a... |
| wan22_t2v_a14b_q6_k | q6_k | diffusion_model | QuantStack/Wan2.2-T2V-A14B-GGUF | 73eafba53a1a... | LowNoise/Wan2.2-T2V-A14B-LowNoise-Q6_K.gguf | 12002013696 | db35061810049f77... |
| wan22_t2v_a14b_q6_k | q6_k | high_noise_diffusion_model | QuantStack/Wan2.2-T2V-A14B-GGUF | 73eafba53a1a... | HighNoise/Wan2.2-T2V-A14B-HighNoise-Q6_K.gguf | 12002013696 | 504340d1d4eb9c75... |
| wan22_t2v_a14b_q6_k | q6_k | t5xxl | city96/umt5-xxl-encoder-gguf | b535255bee98... | umt5-xxl-encoder-Q6_K.gguf | 4667283296 | 9209b4c77b34ad8c... |
| wan22_t2v_a14b_q6_k | q6_k | vae | Comfy-Org/Wan-2.1 | d6258323e18f... | split_files/vae/wan_2.1_vae.safetensors | 253815318 | 2fc39d31359a4b0a... |
| wan22_t2v_a14b_q5_k_m | q5_k_m | diffusion_model | QuantStack/Wan2.2-T2V-A14B-GGUF | 73eafba53a1a... | LowNoise/Wan2.2-T2V-A14B-LowNoise-Q5_K_M.gguf | 10790416896 | 67242c61f055eb40... |
| wan22_t2v_a14b_q5_k_m | q5_k_m | high_noise_diffusion_model | QuantStack/Wan2.2-T2V-A14B-GGUF | 73eafba53a1a... | HighNoise/Wan2.2-T2V-A14B-HighNoise-Q5_K_M.gguf | 10790416896 | fe704eb3541b09ed... |
| wan22_t2v_a14b_q5_k_m | q5_k_m | t5xxl | city96/umt5-xxl-encoder-gguf | b535255bee98... | umt5-xxl-encoder-Q5_K_M.gguf | 4145878880 | eaea358bb438c5d2... |
| wan22_t2v_a14b_q5_k_m | q5_k_m | vae | Comfy-Org/Wan-2.1 | d6258323e18f... | split_files/vae/wan_2.1_vae.safetensors | 253815318 | 2fc39d31359a4b0a... |
| wan22_t2v_a14b_q4_k_m | q4_k_m | diffusion_model | QuantStack/Wan2.2-T2V-A14B-GGUF | 73eafba53a1a... | LowNoise/Wan2.2-T2V-A14B-LowNoise-Q4_K_M.gguf | 9650090496 | 091a5bae02e14aa0... |
| wan22_t2v_a14b_q4_k_m | q4_k_m | high_noise_diffusion_model | QuantStack/Wan2.2-T2V-A14B-GGUF | 73eafba53a1a... | HighNoise/Wan2.2-T2V-A14B-HighNoise-Q4_K_M.gguf | 9650090496 | e0c490c6e316fd91... |
| wan22_t2v_a14b_q4_k_m | q4_k_m | t5xxl | city96/umt5-xxl-encoder-gguf | b535255bee98... | umt5-xxl-encoder-Q4_K_M.gguf | 3655145312 | 17cf97a5bbbc60a6... |
| wan22_t2v_a14b_q4_k_m | q4_k_m | vae | Comfy-Org/Wan-2.1 | d6258323e18f... | split_files/vae/wan_2.1_vae.safetensors | 253815318 | 2fc39d31359a4b0a... |

### Wan 2.2 A14B (image to video) (`video.a.wan22-i2v-a14b`)

Tasks: image-to-video. Languages: any. Maker: Wan-AI/Wan2.2-I2V-A14B.
Licence: Apache License 2.0 (Apache-2.0), commercial use yes.
Evidence: verified-listing. Pilots: none (unverified).

| Package | Precision | Slot | Repo | Revision | Path | Bytes | SHA-256 |
|---|---|---|---|---|---|---|---|
| wan22_i2v_a14b_q8_0 | q8_0 | diffusion_model | QuantStack/Wan2.2-I2V-A14B-GGUF | 6c6717459277... | LowNoise/Wan2.2-I2V-A14B-LowNoise-Q8_0.gguf | 15406608896 | 029c7adc74de4f78... |
| wan22_i2v_a14b_q8_0 | q8_0 | high_noise_diffusion_model | QuantStack/Wan2.2-I2V-A14B-GGUF | 6c6717459277... | HighNoise/Wan2.2-I2V-A14B-HighNoise-Q8_0.gguf | 15406608896 | 619a66032c28e1b2... |
| wan22_i2v_a14b_q8_0 | q8_0 | t5xxl | city96/umt5-xxl-encoder-gguf | b535255bee98... | umt5-xxl-encoder-Q8_0.gguf | 6043068256 | 2521d4de0bf9e1cc... |
| wan22_i2v_a14b_q8_0 | q8_0 | vae | Comfy-Org/Wan-2.1 | d6258323e18f... | split_files/vae/wan_2.1_vae.safetensors | 253815318 | 2fc39d31359a4b0a... |
| wan22_i2v_a14b_q6_k | q6_k | diffusion_model | QuantStack/Wan2.2-I2V-A14B-GGUF | 6c6717459277... | LowNoise/Wan2.2-I2V-A14B-LowNoise-Q6_K.gguf | 12003652096 | 962d9c937a6e8825... |
| wan22_i2v_a14b_q6_k | q6_k | high_noise_diffusion_model | QuantStack/Wan2.2-I2V-A14B-GGUF | 6c6717459277... | HighNoise/Wan2.2-I2V-A14B-HighNoise-Q6_K.gguf | 12003652096 | 33ab8d99b5be745d... |
| wan22_i2v_a14b_q6_k | q6_k | t5xxl | city96/umt5-xxl-encoder-gguf | b535255bee98... | umt5-xxl-encoder-Q6_K.gguf | 4667283296 | 9209b4c77b34ad8c... |
| wan22_i2v_a14b_q6_k | q6_k | vae | Comfy-Org/Wan-2.1 | d6258323e18f... | split_files/vae/wan_2.1_vae.safetensors | 253815318 | 2fc39d31359a4b0a... |
| wan22_i2v_a14b_q5_k_m | q5_k_m | diffusion_model | QuantStack/Wan2.2-I2V-A14B-GGUF | 6c6717459277... | LowNoise/Wan2.2-I2V-A14B-LowNoise-Q5_K_M.gguf | 10792055296 | c5affcba15576959... |
| wan22_i2v_a14b_q5_k_m | q5_k_m | high_noise_diffusion_model | QuantStack/Wan2.2-I2V-A14B-GGUF | 6c6717459277... | HighNoise/Wan2.2-I2V-A14B-HighNoise-Q5_K_M.gguf | 10792055296 | 163e9e5ae7ff83a4... |
| wan22_i2v_a14b_q5_k_m | q5_k_m | t5xxl | city96/umt5-xxl-encoder-gguf | b535255bee98... | umt5-xxl-encoder-Q5_K_M.gguf | 4145878880 | eaea358bb438c5d2... |
| wan22_i2v_a14b_q5_k_m | q5_k_m | vae | Comfy-Org/Wan-2.1 | d6258323e18f... | split_files/vae/wan_2.1_vae.safetensors | 253815318 | 2fc39d31359a4b0a... |
| wan22_i2v_a14b_q4_k_m | q4_k_m | diffusion_model | QuantStack/Wan2.2-I2V-A14B-GGUF | 6c6717459277... | LowNoise/Wan2.2-I2V-A14B-LowNoise-Q4_K_M.gguf | 9651728896 | e2f98d834af009d0... |
| wan22_i2v_a14b_q4_k_m | q4_k_m | high_noise_diffusion_model | QuantStack/Wan2.2-I2V-A14B-GGUF | 6c6717459277... | HighNoise/Wan2.2-I2V-A14B-HighNoise-Q4_K_M.gguf | 9651728896 | 836250abfaa34116... |
| wan22_i2v_a14b_q4_k_m | q4_k_m | t5xxl | city96/umt5-xxl-encoder-gguf | b535255bee98... | umt5-xxl-encoder-Q4_K_M.gguf | 3655145312 | 17cf97a5bbbc60a6... |
| wan22_i2v_a14b_q4_k_m | q4_k_m | vae | Comfy-Org/Wan-2.1 | d6258323e18f... | split_files/vae/wan_2.1_vae.safetensors | 253815318 | 2fc39d31359a4b0a... |

### Wan 2.2 TI2V-5B (text and image to video) (`video.a.wan22-ti2v-5b`)

Tasks: text-to-video, image-to-video. Languages: any. Maker: Wan-AI/Wan2.2-TI2V-5B.
Licence: Apache License 2.0 (Apache-2.0), commercial use yes.
Evidence: verified-listing. Pilots: none (unverified).

| Package | Precision | Slot | Repo | Revision | Path | Bytes | SHA-256 |
|---|---|---|---|---|---|---|---|
| wan22_ti2v_5b_f16 | f16 | diffusion_model | Comfy-Org/Wan-2.2 | 5df3a4a3ed06... | split_files/diffusion_models/wan2.2_ti2v_5B_fp16.safetensors | 9999658848 | 456f901338bd9ead... |
| wan22_ti2v_5b_f16 | f16 | t5xxl | city96/umt5-xxl-encoder-gguf | b535255bee98... | umt5-xxl-encoder-Q8_0.gguf | 6043068256 | 2521d4de0bf9e1cc... |
| wan22_ti2v_5b_f16 | f16 | vae | Comfy-Org/Wan-2.2 | 5df3a4a3ed06... | split_files/vae/wan2.2_vae.safetensors | 1409400960 | e40321bd36b97099... |
| wan22_ti2v_5b_q8_0 | q8_0 | diffusion_model | QuantStack/Wan2.2-TI2V-5B-GGUF | 57437632ddd0... | Wan2.2-TI2V-5B-Q8_0.gguf | 5400179040 | 57bece983817ab2f... |
| wan22_ti2v_5b_q8_0 | q8_0 | t5xxl | city96/umt5-xxl-encoder-gguf | b535255bee98... | umt5-xxl-encoder-Q8_0.gguf | 6043068256 | 2521d4de0bf9e1cc... |
| wan22_ti2v_5b_q8_0 | q8_0 | vae | Comfy-Org/Wan-2.2 | 5df3a4a3ed06... | split_files/vae/wan2.2_vae.safetensors | 1409400960 | e40321bd36b97099... |
| wan22_ti2v_5b_q6_k | q6_k | diffusion_model | QuantStack/Wan2.2-TI2V-5B-GGUF | 57437632ddd0... | Wan2.2-TI2V-5B-Q6_K.gguf | 4211683680 | 355f6bee35c4c6cb... |
| wan22_ti2v_5b_q6_k | q6_k | t5xxl | city96/umt5-xxl-encoder-gguf | b535255bee98... | umt5-xxl-encoder-Q6_K.gguf | 4667283296 | 9209b4c77b34ad8c... |
| wan22_ti2v_5b_q6_k | q6_k | vae | Comfy-Org/Wan-2.2 | 5df3a4a3ed06... | split_files/vae/wan2.2_vae.safetensors | 1409400960 | e40321bd36b97099... |
| wan22_ti2v_5b_q5_k_m | q5_k_m | diffusion_model | QuantStack/Wan2.2-TI2V-5B-GGUF | 57437632ddd0... | Wan2.2-TI2V-5B-Q5_K_M.gguf | 3810603360 | 4424633a876511b9... |
| wan22_ti2v_5b_q5_k_m | q5_k_m | t5xxl | city96/umt5-xxl-encoder-gguf | b535255bee98... | umt5-xxl-encoder-Q5_K_M.gguf | 4145878880 | eaea358bb438c5d2... |
| wan22_ti2v_5b_q5_k_m | q5_k_m | vae | Comfy-Org/Wan-2.2 | 5df3a4a3ed06... | split_files/vae/wan2.2_vae.safetensors | 1409400960 | e40321bd36b97099... |
| wan22_ti2v_5b_q4_k_m | q4_k_m | diffusion_model | QuantStack/Wan2.2-TI2V-5B-GGUF | 57437632ddd0... | Wan2.2-TI2V-5B-Q4_K_M.gguf | 3433116000 | 95b19697b7f98e65... |
| wan22_ti2v_5b_q4_k_m | q4_k_m | t5xxl | city96/umt5-xxl-encoder-gguf | b535255bee98... | umt5-xxl-encoder-Q4_K_M.gguf | 3655145312 | 17cf97a5bbbc60a6... |
| wan22_ti2v_5b_q4_k_m | q4_k_m | vae | Comfy-Org/Wan-2.2 | 5df3a4a3ed06... | split_files/vae/wan2.2_vae.safetensors | 1409400960 | e40321bd36b97099... |

### Wan 2.1 T2V 1.3B (text to video) (`video.a.wan21-t2v-1.3b`)

Tasks: text-to-video. Languages: any. Maker: Wan-AI/Wan2.1-T2V-1.3B.
Licence: Apache License 2.0 (Apache-2.0), commercial use yes.
Evidence: verified-listing. Pilots: none (unverified).

| Package | Precision | Slot | Repo | Revision | Path | Bytes | SHA-256 |
|---|---|---|---|---|---|---|---|
| wan21_t2v_1_3b_umt5_q8_0 | f16 | diffusion_model | Comfy-Org/Wan-2.1 | d6258323e18f... | split_files/diffusion_models/wan2.1_t2v_1.3B_fp16.safetensors | 2838303560 | be531024cd9018cb... |
| wan21_t2v_1_3b_umt5_q8_0 | f16 | t5xxl | city96/umt5-xxl-encoder-gguf | b535255bee98... | umt5-xxl-encoder-Q8_0.gguf | 6043068256 | 2521d4de0bf9e1cc... |
| wan21_t2v_1_3b_umt5_q8_0 | f16 | vae | Comfy-Org/Wan-2.1 | d6258323e18f... | split_files/vae/wan_2.1_vae.safetensors | 253815318 | 2fc39d31359a4b0a... |
| wan21_t2v_1_3b_umt5_q4_k_m | f16 | diffusion_model | Comfy-Org/Wan-2.1 | d6258323e18f... | split_files/diffusion_models/wan2.1_t2v_1.3B_fp16.safetensors | 2838303560 | be531024cd9018cb... |
| wan21_t2v_1_3b_umt5_q4_k_m | f16 | t5xxl | city96/umt5-xxl-encoder-gguf | b535255bee98... | umt5-xxl-encoder-Q4_K_M.gguf | 3655145312 | 17cf97a5bbbc60a6... |
| wan21_t2v_1_3b_umt5_q4_k_m | f16 | vae | Comfy-Org/Wan-2.1 | d6258323e18f... | split_files/vae/wan_2.1_vae.safetensors | 253815318 | 2fc39d31359a4b0a... |

### Wan 2.2 5B with FastMetal on Apple silicon (not yet tested by us) (`video.a.fastmetal-5b`)

Tasks: text-to-video. Languages: any. Makers: FastVideo/FastMetal-5B-QAD, mlx-community/RIFE-4.25.
Licence: Apache License 2.0 (Apache-2.0), commercial use yes, Owner listing at 5e4819ec9c8dd062443cf015bd9022c700eca458 read 2026-12-03..
Licence of mlx-community/RIFE-4.25: MIT License (MIT), commercial use yes, Owner listing of mlx-community/RIFE-4.25 at 6b650eaa5664aab280119511fe944861491aa15e read 2026-12-03; used only for the fast mode (frame interpolation)..
Held: Held until the maintainer answers the install question: the two example scripts and the FastVideo source have only a git id in the listings (a git id is not a pin), so there is no hash-locked install path yet (the FastVideo 0.2.1 wheel has a SHA-256, but whether it holds the MLX modules the scripts import is unverified).
Evidence: verified-listing. Pilots: none (unverified).

| Package | Precision | Slot | Repo | Revision | Path | Bytes | SHA-256 |
|---|---|---|---|---|---|---|---|
| fastmetal_5b_qad | mlx-qad | - | FastVideo/FastMetal-5B-QAD | 5e4819ec9c8d... | mlx_dit.safetensors | 5314678720 | 652c322e954046df... |
| fastmetal_5b_qad | mlx-qad | - | FastVideo/FastMetal-5B-QAD | 5e4819ec9c8d... | text_encoder/model-00001-of-00003.safetensors | 4935812536 | a8e861969c7433e7... |
| fastmetal_5b_qad | mlx-qad | - | FastVideo/FastMetal-5B-QAD | 5e4819ec9c8d... | text_encoder/model-00002-of-00003.safetensors | 4983103192 | d57d948ece4837d8... |
| fastmetal_5b_qad | mlx-qad | - | FastVideo/FastMetal-5B-QAD | 5e4819ec9c8d... | text_encoder/model-00003-of-00003.safetensors | 1442935480 | 0da9ee284e21d140... |
| fastmetal_5b_qad | mlx-qad | - | FastVideo/FastMetal-5B-QAD | 5e4819ec9c8d... | tokenizer/spiece.model | 4548313 | e3909a67b780650b... |
| fastmetal_5b_qad | mlx-qad | - | FastVideo/FastMetal-5B-QAD | 5e4819ec9c8d... | tokenizer/tokenizer.json | 16837459 | 20a46ac256746594... |
| fastmetal_5b_qad | mlx-qad | - | FastVideo/FastMetal-5B-QAD | 5e4819ec9c8d... | vae/diffusion_pytorch_model.safetensors | 2818777808 | 62cd18f19438e35b... |
| fastmetal_5b_qad | mlx-qad | - | FastVideo/FastMetal-5B-QAD | 5e4819ec9c8d... | mlx_dit.json | 31940 | 5a81c62200a949d9... |
| fastmetal_5b_qad | mlx-qad | - | FastVideo/FastMetal-5B-QAD | 5e4819ec9c8d... | model_index.json | 502 | a43fbeeb22389574... |
| fastmetal_5b_qad | mlx-qad | - | FastVideo/FastMetal-5B-QAD | 5e4819ec9c8d... | scheduler/scheduler_config.json | 820 | 571a3eed68bcd943... |
| fastmetal_5b_qad | mlx-qad | - | FastVideo/FastMetal-5B-QAD | 5e4819ec9c8d... | text_encoder/config.json | 855 | a2bcb24699f6c009... |
| fastmetal_5b_qad | mlx-qad | - | FastVideo/FastMetal-5B-QAD | 5e4819ec9c8d... | text_encoder/model.safetensors.index.json | 22476 | 31c4c7bcce679eaa... |
| fastmetal_5b_qad | mlx-qad | - | FastVideo/FastMetal-5B-QAD | 5e4819ec9c8d... | tokenizer/special_tokens_map.json | 7079 | 456b58fd240a06c7... |
| fastmetal_5b_qad | mlx-qad | - | FastVideo/FastMetal-5B-QAD | 5e4819ec9c8d... | tokenizer/tokenizer_config.json | 61758 | 1d8d2a216bf8e70a... |
| fastmetal_5b_qad | mlx-qad | - | FastVideo/FastMetal-5B-QAD | 5e4819ec9c8d... | vae/config.json | 1701 | d996c340fe9a7df5... |
| fastmetal_5b_qad | mlx-qad | - | mlx-community/RIFE-4.25 | 6b650eaa5664... | model.safetensors | 22674262 | 40bd5bdc9b41d22a... |
| fastmetal_5b_qad | mlx-qad | - | mlx-community/RIFE-4.25 | 6b650eaa5664... | config.json | 403 | ea2ed44511141528... |

### Wan 2.1 14B with FastMetal on Apple silicon (not yet tested by us) (`video.a.fastmetal-14b`)

Tasks: text-to-video. Languages: any. Makers: FastVideo/FastMetal-14B-QAD, mlx-community/RIFE-4.25.
Licence: Apache License 2.0 (Apache-2.0), commercial use yes, Owner listing at fbc50323c677ee29a62d94204a62c996e505ac89 read 2026-12-03..
Licence of mlx-community/RIFE-4.25: MIT License (MIT), commercial use yes, Owner listing of mlx-community/RIFE-4.25 at 6b650eaa5664aab280119511fe944861491aa15e read 2026-12-03; used only for the fast mode (frame interpolation)..
Best quality on Apple silicon (larger download, not yet tested by us).
Held: Held until the maintainer answers the install question: the two example scripts and the FastVideo source have only a git id in the listings (a git id is not a pin), so there is no hash-locked install path yet (the FastVideo 0.2.1 wheel has a SHA-256, but whether it holds the MLX modules the scripts import is unverified).
Evidence: verified-listing. Pilots: none (unverified).

| Package | Precision | Slot | Repo | Revision | Path | Bytes | SHA-256 |
|---|---|---|---|---|---|---|---|
| fastmetal_14b_qad | mlx-qad | - | FastVideo/FastMetal-14B-QAD | fbc50323c677... | mlx_dit.safetensors | 15184813176 | eee2c4c6912f6ffa... |
| fastmetal_14b_qad | mlx-qad | - | FastVideo/FastMetal-14B-QAD | fbc50323c677... | text_encoder/model-00001-of-00005.safetensors | 2486195496 | b85d3e6786eb336e... |
| fastmetal_14b_qad | mlx-qad | - | FastVideo/FastMetal-14B-QAD | fbc50323c677... | text_encoder/model-00002-of-00005.safetensors | 2449616904 | b15815443b2b0272... |
| fastmetal_14b_qad | mlx-qad | - | FastVideo/FastMetal-14B-QAD | fbc50323c677... | text_encoder/model-00003-of-00005.safetensors | 2483158592 | 6cf0ddc58a3abe02... |
| fastmetal_14b_qad | mlx-qad | - | FastVideo/FastMetal-14B-QAD | fbc50323c677... | text_encoder/model-00004-of-00005.safetensors | 2499944384 | 4878a4de8628a144... |
| fastmetal_14b_qad | mlx-qad | - | FastVideo/FastMetal-14B-QAD | fbc50323c677... | text_encoder/model-00005-of-00005.safetensors | 1442935408 | 9509bb91196dbc20... |
| fastmetal_14b_qad | mlx-qad | - | FastVideo/FastMetal-14B-QAD | fbc50323c677... | tokenizer/spiece.model | 4548313 | e3909a67b780650b... |
| fastmetal_14b_qad | mlx-qad | - | FastVideo/FastMetal-14B-QAD | fbc50323c677... | tokenizer/tokenizer.json | 16837459 | 20a46ac256746594... |
| fastmetal_14b_qad | mlx-qad | - | FastVideo/FastMetal-14B-QAD | fbc50323c677... | vae/diffusion_pytorch_model.safetensors | 507591892 | d6e524b3fffede17... |
| fastmetal_14b_qad | mlx-qad | - | FastVideo/FastMetal-14B-QAD | fbc50323c677... | mlx_dit.json | 42099 | 9cf5abf8dc953446... |
| fastmetal_14b_qad | mlx-qad | - | FastVideo/FastMetal-14B-QAD | fbc50323c677... | model_index.json | 403 | acd0efd1c9d9ba87... |
| fastmetal_14b_qad | mlx-qad | - | FastVideo/FastMetal-14B-QAD | fbc50323c677... | scheduler/scheduler_config.json | 751 | 3fed2abbd9bbc301... |
| fastmetal_14b_qad | mlx-qad | - | FastVideo/FastMetal-14B-QAD | fbc50323c677... | text_encoder/config.json | 854 | 4087b6192155a464... |
| fastmetal_14b_qad | mlx-qad | - | FastVideo/FastMetal-14B-QAD | fbc50323c677... | text_encoder/model.safetensors.index.json | 22475 | 40200aa11c724f0b... |
| fastmetal_14b_qad | mlx-qad | - | FastVideo/FastMetal-14B-QAD | fbc50323c677... | tokenizer/special_tokens_map.json | 7079 | 456b58fd240a06c7... |
| fastmetal_14b_qad | mlx-qad | - | FastVideo/FastMetal-14B-QAD | fbc50323c677... | tokenizer/tokenizer_config.json | 61758 | 1d8d2a216bf8e70a... |
| fastmetal_14b_qad | mlx-qad | - | FastVideo/FastMetal-14B-QAD | fbc50323c677... | vae/config.json | 724 | f0c1cc1d7decb5ba... |
| fastmetal_14b_qad | mlx-qad | - | mlx-community/RIFE-4.25 | 6b650eaa5664... | model.safetensors | 22674262 | 40bd5bdc9b41d22a... |
| fastmetal_14b_qad | mlx-qad | - | mlx-community/RIFE-4.25 | 6b650eaa5664... | config.json | 403 | ea2ed44511141528... |

### LTX-2.5 (synced audio) (`video.a.ltx25.int8-comfy`)

Tasks: video-with-audio. Languages: any. Maker: Lightricks/LTX-2.5 (gated).
Licence: LTX-2.x Community License Agreement (LicenseRef-LTX-2x-Community), commercial use conditional, For commercial use at or above the revenue limit, obtain a paid licence from Lightricks. Include entities under common control., revenue limit USD 10000000.
The [model card](https://huggingface.co/Lightricks/LTX-2.5/blob/69ecadd4932572caf956135d41cbcdbd697aa442/README.md), read 2026-12-02, links to the licence on main. [Pinned licence](https://raw.githubusercontent.com/Lightricks/LTX-2/c3a7efb18256cba2d76cc32f5b47811d7c9ad642/LICENSE-2_x). When you click “Agree and Access”, Hugging Face shares your contact details with Lightricks. Lightricks says it may “process and use them for marketing and targeted ads”. You can opt out at any time as described in section 4(i) of its privacy policy.
Workflow: Two-stage T2V or I2V with prompt enhancement off. Both pinned graphs use only comfy-core nodes and frontend MarkdownNote annotations. [Pinned templates](https://github.com/Comfy-Org/workflow_templates/tree/e7cd011d4ded3411c2f481200544f0be6fdc962e/templates). Model sizes are heuristic budgets from [the listing](https://huggingface.co/Lightricks/LTX-2.5/tree/69ecadd4932572caf956135d41cbcdbd697aa442), read 2026-12-01. [Licence](https://raw.githubusercontent.com/Lightricks/LTX-2/c3a7efb18256cba2d76cc32f5b47811d7c9ad642/LICENSE-2_x), read 2026-12-01.
Evidence: sizes and SHA-256 from the maintainer's signed-in listing of the gated repository, read 2026-12-01 at revision 69ecadd4...; not downloaded, not verified against the bytes. Pilots: none (unverified).

| Package | Precision | Slot | Repo | Revision | Path | Bytes | SHA-256 |
|---|---|---|---|---|---|---|---|
| ltx25_distilled_int8_comfy | int8-convrot | diffusion_model | Lightricks/LTX-2.5 | 69ecadd49325... | diffusion_models/ltx-2.5-22b-distilled-transformer-comfy-int8-convrot.safetensors | 21504034224 | c4279eeff115cbea... |
| ltx25_distilled_int8_comfy | int8-convrot | llm | Lightricks/LTX-2.5 | 69ecadd49325... | text_encoders/gemma4-12b-with-proj-ltx-2.5-comfy-int8-convrot.safetensors | 15372969374 | 6ce688a0aa98a5fa... |
| ltx25_distilled_int8_comfy | int8-convrot | vae | Lightricks/LTX-2.5 | 69ecadd49325... | vae/ltx-2.5-video-vae-bf16.safetensors | 1472223346 | 847e14ca7f3355de... |
| ltx25_distilled_int8_comfy | int8-convrot | audio_vae | Lightricks/LTX-2.5 | 69ecadd49325... | vae/ltx-2.5-audio-vae-bf16.safetensors | 364866540 | c52733d37f6a7fb7... |
| ltx25_distilled_int8_comfy | int8-convrot | upscaler | Lightricks/LTX-2.5 | 69ecadd49325... | latent_upscale_models/ltx-2.5-latent-spatial-upscaler-x2-bf16-1.0.safetensors | 995778752 | eb5a71fe4068ee87... |

### Wan 2.2 TI2V-5B in ComfyUI (text and image to video) (`video.a.wan22-ti2v-5b.comfy`)

Tasks: text-to-video, image-to-video. Languages: any. Maker: Wan-AI/Wan2.2-TI2V-5B.
Licence: Apache License 2.0 (Apache-2.0), commercial use yes.
Workflow: Wan 2.2 5B text-to-video and image-to-video at 1280x704, 121 frames, 24 fps (the template's Wan22ImageToVideoLatent defaults). Decode with the core VAEDecodeTiled node (tile_size 512, overlap 64, temporal_size 64, temporal_overlap 8, its defaults) in place of the template's VAEDecode; references/video.md gives the capped runs behind this. Every node used is comfy-core. [Pinned templates](https://github.com/Comfy-Org/workflow_templates/tree/e7cd011d4ded3411c2f481200544f0be6fdc962e/templates). Floor: ComfyUI version 0.3.45 or newer (the pinned template's core nodes are stamped with ComfyUI 0.3.45; no older core was checked). Model sizes are heuristic budgets from [the listing](https://huggingface.co/api/models/Comfy-Org/Wan-2.2/tree/5df3a4a3ed0628002308022198249dbbbd045d09?recursive=true), read 2026-12-03. [Licence](https://huggingface.co/Wan-AI/Wan2.2-TI2V-5B).
Evidence: sizes and SHA-256 from the owners' Hugging Face listings (API tree, lfs.oid), read 2026-12-03; not downloaded. Pilots: none (unverified).

| Package | Precision | Slot | Repo | Revision | Path | Bytes | SHA-256 |
|---|---|---|---|---|---|---|---|
| wan22_ti2v_5b_comfy_fp16 | f16 | diffusion_model | Comfy-Org/Wan-2.2 | 5df3a4a3ed06... | split_files/diffusion_models/wan2.2_ti2v_5B_fp16.safetensors | 9999658848 | 456f901338bd9ead... |
| wan22_ti2v_5b_comfy_fp16 | f16 | text_encoder | Comfy-Org/Wan-2.1 | d6258323e18f... | split_files/text_encoders/umt5_xxl_fp8_e4m3fn_scaled.safetensors | 6735906897 | c3355d30191f1f06... |
| wan22_ti2v_5b_comfy_fp16 | f16 | vae | Comfy-Org/Wan-2.2 | 5df3a4a3ed06... | split_files/vae/wan2.2_vae.safetensors | 1409400960 | e40321bd36b97099... |

### MiniMax H3 (base, INT8 ConvRot) in ComfyUI (text and image to video) (`video.a.minimax-h3.comfy`)

Tasks: text-to-video, image-to-video. Languages: any. Maker: MiniMaxAI/MiniMax-H3.
Licence: MiniMax H3 Community License Agreement (LicenseRef-MiniMax-H3-Community), commercial use conditional, Yearly revenue above 20 million USD needs a separate prior written authorisation from MiniMax (licence IV.1), not a paid licence; downstream users must be bound to terms at least as protective (V.2); outputs must not be used to train other AI models (V.3); machine-generated content must be disclosed when published (acceptable use policy 12), revenue limit USD 20000000, credit "MiniMax H3", not offered in eu, uk, kr, us.
Another model for video: MiniMax H3, one pilot on a 16 GB card.
Workflow: MiniMax H3 text-to-video and image-to-video as the pinned templates ship them: res_multistep sampler with the simple scheduler, BasicGuider, 20 steps, the "Enable Lightning LoRA" switch off, 124 frames at 24 fps, 864x480 by default (0.4 MP, the template's resolution selector). Every node used is comfy-core. [Pinned templates](https://github.com/Comfy-Org/workflow_templates/tree/e7cd011d4ded3411c2f481200544f0be6fdc962e/templates). Floor: ComfyUI version 0.36.0 or newer (the floor is ours: the Comfy docs give 0.30.0 or newer for the base templates and say the int8 video VAE decodes about 2x faster on 0.36.0 or newer; no stated floor for the int8 VAE was found). Model sizes are heuristic budgets from [the listing](https://huggingface.co/api/models/Comfy-Org/MiniMax-H3/tree/4b53a35191437de05370da548e59aeabe2a5a09a?recursive=true), read 2026-12-06. [Licence](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/12253298adb81e36757eabebb81d2ba1c0cc70cc/LICENSE), read 2026-12-06.
Evidence: sizes and SHA-256 from the owners' Hugging Face listings (API tree, lfs.oid), read 2026-12-06; not downloaded. The optional LoRA is pinned from the Comfy-Org copy; its SHA-256 equals lightx2v/Minimax-h3-Turbo at ff0edf44b7a96e1b1b4a0c84287dfe9f6a7d133e, the LoRA's maker; the five files were later downloaded for the runs of 2026-12-07 and 2026-12-10 and each hash-checked equal to these pins (Plan 053 Log, 2026-12-10). Pilots: nvidia-16gb.

| Package | Precision | Slot | Repo | Revision | Path | Bytes | SHA-256 |
|---|---|---|---|---|---|---|---|
| minimax_h3_int8_comfy | int8-convrot | diffusion_model | Comfy-Org/MiniMax-H3 | 4b53a3519143... | diffusion_models/minimax_h3_fl2va_pruned_int8_convrot.safetensors | 20970379616 | e889202c41dafb67... |
| minimax_h3_int8_comfy | int8-convrot | text_encoder | Comfy-Org/MiniMax-H3 | 4b53a3519143... | text_encoders/qwen3vl_32b_minimax_h3_nvfp4_awq.safetensors | 15687142551 | 35a88d51044231fe... |
| minimax_h3_int8_comfy | int8-convrot | vae | Comfy-Org/MiniMax-H3 | 4b53a3519143... | vae/minimax_h3_video_vae_int8_convrot.safetensors | 2811065184 | 52a2c8c73583c86e... |
| minimax_h3_int8_comfy | int8-convrot | audio_vae | Comfy-Org/MiniMax-H3 | 4b53a3519143... | vae/minimax_h3_audio_vae_fp32.safetensors | 605254808 | 8e505d95dd1561d4... |
| minimax_h3_int8_comfy | int8-convrot | lora | Comfy-Org/MiniMax-H3 | 4b53a3519143... | loras/minimax_h3_fl2v_turbo_8step_v1.0_comfyui_bf16.safetensors | 1956193000 | 2339acdf19bfe123... |

### LTX-2.5 dev in stable-diffusion.cpp (experimental) (`video.a.ltx25.sdcpp`)

Tasks: video-with-audio. Languages: any. Makers: Lightricks/LTX-2.5 (gated).
Licence: LTX-2.x Community License Agreement (LicenseRef-LTX-2x-Community), commercial use conditional, For commercial use at or above the revenue limit, obtain a paid licence from Lightricks. Include entities under common control., revenue limit USD 10000000.
The [model card](https://huggingface.co/Lightricks/LTX-2.5/blob/69ecadd4932572caf956135d41cbcdbd697aa442/README.md), read 2026-12-02, links to the licence on main. [Pinned licence](https://raw.githubusercontent.com/Lightricks/LTX-2/c3a7efb18256cba2d76cc32f5b47811d7c9ad642/LICENSE-2_x). When you click “Agree and Access”, Hugging Face shares your contact details with Lightricks. Lightricks says it may “process and use them for marketing and targeted ads”. You can opt out at any time as described in section 4(i) of its privacy policy.
The maintainer reports that 16 GB VRAM may work with small quantizations, offloading and a smaller frame size or shorter clip. They describe 24 GB as realistic and 32 GB as safer, with at least 32 GB system RAM and preferably 64 GB for offloading. A user reported quality limits on longer clips. These are reports, unverified here.
Evidence: Anonymous owner listing. File sizes and SHA-256 come from lfs.size and lfs.oid. Fit is a heuristic. No model was run.. Pilots: none (unverified).

| Package | Precision | Slot | Repo | Revision | Path | Bytes | SHA-256 |
|---|---|---|---|---|---|---|---|
| ltx25_dev_q8_0 | q8_0 | diffusion_model | unsloth/LTX-2.5-GGUF | ac3c540c6025... | ltx-2.5-22b-dev-Q8_0.gguf | 22779666816 | 1c07025aabed0f3e... |
| ltx25_dev_q8_0 | q8_0 | llm | unsloth/LTX-2.5-GGUF | ac3c540c6025... | text_encoders/gemma4-12b-with-proj-ltx-2.5-bf16.safetensors | 26263858182 | ef7243612fdae7a7... |
| ltx25_dev_q8_0 | q8_0 | vae | unsloth/LTX-2.5-GGUF | ac3c540c6025... | vae/ltx-2.5-video-vae-conv-bf16.safetensors | 1452269922 | 685b06ee3d9b2039... |
| ltx25_dev_q8_0 | q8_0 | audio_vae | unsloth/LTX-2.5-GGUF | ac3c540c6025... | vae/ltx-2.5-audio-vae-bf16.safetensors | 364866540 | c52733d37f6a7fb7... |
| ltx25_dev_q6_k | q6_k | diffusion_model | unsloth/LTX-2.5-GGUF | ac3c540c6025... | ltx-2.5-22b-dev-Q6_K.gguf | 17806270848 | f057f8b70a079fed... |
| ltx25_dev_q6_k | q6_k | llm | unsloth/LTX-2.5-GGUF | ac3c540c6025... | text_encoders/gemma4-12b-with-proj-ltx-2.5-bf16.safetensors | 26263858182 | ef7243612fdae7a7... |
| ltx25_dev_q6_k | q6_k | vae | unsloth/LTX-2.5-GGUF | ac3c540c6025... | vae/ltx-2.5-video-vae-conv-bf16.safetensors | 1452269922 | 685b06ee3d9b2039... |
| ltx25_dev_q6_k | q6_k | audio_vae | unsloth/LTX-2.5-GGUF | ac3c540c6025... | vae/ltx-2.5-audio-vae-bf16.safetensors | 364866540 | c52733d37f6a7fb7... |
| ltx25_dev_q5_k_m | q5_k_m | diffusion_model | unsloth/LTX-2.5-GGUF | ac3c540c6025... | ltx-2.5-22b-dev-Q5_K_M.gguf | 15631524224 | 6231bab954b150d7... |
| ltx25_dev_q5_k_m | q5_k_m | llm | unsloth/LTX-2.5-GGUF | ac3c540c6025... | text_encoders/gemma4-12b-with-proj-ltx-2.5-bf16.safetensors | 26263858182 | ef7243612fdae7a7... |
| ltx25_dev_q5_k_m | q5_k_m | vae | unsloth/LTX-2.5-GGUF | ac3c540c6025... | vae/ltx-2.5-video-vae-conv-bf16.safetensors | 1452269922 | 685b06ee3d9b2039... |
| ltx25_dev_q5_k_m | q5_k_m | audio_vae | unsloth/LTX-2.5-GGUF | ac3c540c6025... | vae/ltx-2.5-audio-vae-bf16.safetensors | 364866540 | c52733d37f6a7fb7... |
| ltx25_dev_ud_q4_k_xl | ud-q4_k_xl | diffusion_model | unsloth/LTX-2.5-GGUF | ac3c540c6025... | ltx-2.5-22b-dev-UD-Q4_K_XL.gguf | 14000234880 | 3a21f3e8172ac010... |
| ltx25_dev_ud_q4_k_xl | ud-q4_k_xl | llm | unsloth/LTX-2.5-GGUF | ac3c540c6025... | text_encoders/gemma4-12b-with-proj-ltx-2.5-bf16.safetensors | 26263858182 | ef7243612fdae7a7... |
| ltx25_dev_ud_q4_k_xl | ud-q4_k_xl | vae | unsloth/LTX-2.5-GGUF | ac3c540c6025... | vae/ltx-2.5-video-vae-conv-bf16.safetensors | 1452269922 | 685b06ee3d9b2039... |
| ltx25_dev_ud_q4_k_xl | ud-q4_k_xl | audio_vae | unsloth/LTX-2.5-GGUF | ac3c540c6025... | vae/ltx-2.5-audio-vae-bf16.safetensors | 364866540 | c52733d37f6a7fb7... |

## Option B: online services

- **Higgsfield (hosted video generation)** (`video.b.higgsfield`): text-to-video, image-to-video; server higgsfield; the lead adds the Higgsfield server (https://mcp.higgsfield.ai/mcp) and you sign in with your Higgsfield account, about 5 minutes and a restart of the session. Cost: Starter USD 19 a month for 270 credits; credits per video depend on the model (read 2026-12-01, higgsfield.ai/blog/higgsfield-pricing-explained).

- **Kling (hosted video generation)** (`video.b.kling`): text-to-video, image-to-video; server klingai; the lead adds the Kling server (https://kling.ai/mcp) and you sign in with your Kling account, about 5 minutes and a restart of the session. Cost: Kling 3.0 API at 720p without native audio USD 0.084 per second; consumer plan prices were not read (read 2026-12-01, kling.ai/document-api/pricing/base/video.md).

- **Comfy Cloud** (`video.b.comfy-cloud`): text-to-video, image-to-video, video-with-audio; server comfy-cloud; the lead adds the Comfy Cloud server (https://cloud.comfy.org/mcp) and you sign in with your Comfy account, then restart the session. Cost: Standard USD 20 a month; credits pay for active GPU time and Partner Nodes; 5 free runs for new users who sign up with Google or GitHub (read 2026-12-01, comfy.org/pricing).

## Option C: external Skills

- **Composed video Skills (HTML, titles and motion graphics, not photoreal footage)** (`video.c.composed-motion`): text-to-video, image-to-video; catalog entries `hyperframes/hyperframes`, `hyperframes/slideshow`, `reelforge/reelforge`, `hyperframes-student-kit/make-a-video`, `mengto/html-explainer-video`, `mengto/html-reel`, `saas-motion-kit/saas-motion-video`, `product-launch-motion/product-launch-motion`, `blockout/blockout` in external-skill-catalog entries/video.json, which holds their licence lines and cautions.

- **Shader source Skills (materials, landscapes and patterns computed by code, no AI model)** (`video.c.shader-art`): text-to-video; catalog entries `glsl-studies/study-video`, `shader-skills/shader-art-coding-video` in external-skill-catalog entries/video.json, which holds their licence lines and cautions.

## Option D: bundled helpers

- **Motion drawn in code (native motion production)** (`video.d.native-motion`): text-to-video, image-to-video; helpers native-motion-production/scripts/render-native.mjs.

## Notes

- Every Wan revision is a commit read on 2026-11-30 through the Hub API; every pinned Wan source was ungated on that day and holds no pickle file. The maker repositories (Wan-AI) hold .pth pickle files and are not a download source.
- stable-diffusion.cpp is the same runtime pin as the image stack (master-1117-0d71f96); Wan runs through its vid_gen mode with --offload-to-cpu always on, and --vae-tiling below 16 GB of card memory.
- Fit (a heuristic, to be tuned by smoke tests): a graphics card needs the largest single file x 1.25 + an allowance for the clip (one expert counts for the two-expert A14B) and system memory needs the files x 1.1 + 4 GiB; Apple silicon needs the same against 65% of its memory and runs slowly with this runtime. The allowances are estimates: 720p about 5 s 5 GiB, 480p about 5 s 3 GiB, 480p about 2 s 2 GiB. Each job is a clip size, largest first.
- A processor alone is never tried: it is too slow for generated video without a graphics card or Apple silicon, so option A is one not-suitable line and option C is the way there.
- Frame counts follow 4n+1 (81 frames about 5 s at 16 fps for A14B; 121 about 5 s at 24 fps for TI2V-5B; 33 about 2 s at 16 fps for 1.3B), as the prompt cards state; the sd.cpp page does not state the rule.
- Every job carries its frame rate (fps) next to its frame count. Each is the maker's sample_fps: 16 for Wan 2.2 A14B (wan/configs/shared_config.py in Wan-Video/Wan2.2 at commit 1ea34ff48f87168174e12956e200b1d908b1c5ff, read by Team KEY), 24 for TI2V-5B (wan/configs/wan_ti2v_5B.py, same commit, also frame_num 121), 16 for Wan 2.1 1.3B (wan/configs/shared_config.py in Wan-Video/Wan2.1 at commit 9737cba9c1c3c4d04b33fcad41c111989865d315). stable-diffusion.cpp takes them as --video-frames and --fps (examples/common/common.cpp at the pinned commit, whose --fps default of 24 is wrong for the 16 fps models, so the rate is always passed).
- The TI2V-5B job 832×480, about 2 s is marked makerSize false: the maker's SUPPORTED_SIZES for ti2v-5B (wan/configs/__init__.py at Wan2.2 commit 1ea34ff48f87168174e12956e200b1d908b1c5ff) lists only 1280×704 and 704×1280, and only the stable-diffusion.cpp example uses 480×832. Option A says so wherever that job is offered: the size is smaller than the maker supports, so quality may be lower (unverified).
- Every Wan set pairs the text encoder of the same quant name as the diffusion model. The TI2V-5B f16 set and the 1.3B sets use Comfy-Org safetensors, since no 1.3B GGUF exists in an allowed source and QuantStack has no F16 GGUF; a local conversion is a user step.
- The sets share files (the umt5 text encoder and the Wan 2.1 VAE), which the project holds once.
- Option C makes composed motion (HTML, titles and motion graphics), not photoreal footage. One entry records a pilot, MiniMax H3 in ComfyUI on one machine with a 16 GB NVIDIA card on Windows; every other route, and every other machine class, is unverified. The capped ComfyUI runs in references/video.md were on a 16 GB card held to an 8 GB budget, not on a real 8 GB card.
