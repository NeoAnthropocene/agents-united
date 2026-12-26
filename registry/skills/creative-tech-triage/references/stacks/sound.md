<!-- creative-tech-triage generated: do not edit; run node scripts/triage.mjs page references/stacks/sound.json -->
# sound stack

Read on 2026-12-12. Every route is unverified until a pilot on a machine class is recorded.

## Runtimes

### 0xShug0/audio.cpp (audio-cpp)

Tag v0.9.6, commit 04a37f2e80ff..., licence Apache-2.0, about 3 minutes of setup.

| OS | Arch | Backend | Asset | Bytes | Companion |
|---|---|---|---|---|---|
| windows | x64 | cpu | audio-v0.9.6-bin-windows-x64-cpu.zip | 35341052 | none |
| windows | x64 | cuda (driver >= 580) | audio-v0.9.6-bin-windows-x64-cuda13.3.zip | 282519671 | audio-v0.9.6-cudart-windows-x64-cuda13.3.zip (575457454 bytes) |
| windows | x64 | cuda | audio-v0.9.6-bin-windows-x64-cuda12.4.zip | 471249296 | audio-v0.9.6-cudart-windows-x64-cuda12.4.zip (607273675 bytes) |
| windows | x64 | vulkan | audio-v0.9.6-bin-windows-x64-vulkan.zip | 87148788 | none |
| linux | x64 | cpu | audio-v0.9.6-bin-ubuntu-x64-cpu.tar.gz | 70024372 | none |
| linux | x64 | vulkan | audio-v0.9.6-bin-ubuntu-x64-vulkan.tar.gz | 122264103 | none |
| macos | arm64 | metal | audio-v0.9.6-bin-macos-arm64-metal.tar.gz | 40423741 | none |
| macos | x64 | metal | audio-v0.9.6-bin-macos-x64-metal.tar.gz | 43083262 | none |

### Comfy-Org/ComfyUI (comfyui)

User-managed runtime: current ComfyUI release (no version pin), licence GPL-3.0. Desktop install size and time unverified. [Download page](https://comfy.org/download), read 2026-12-01.

## Option A: free models on this computer

### MiniMax Music 3 in ComfyUI (`sound.a.minimax-music-3.comfy`)

Tasks: music, music-vocals. Languages: en. Maker: MiniMaxAI/MiniMax-Music3.
Licence: MiniMax-Music3 Community License (no SPDX id), commercial use conditional, Display MiniMax-Music3 prominently in the interface of a commercial product or service. Obtain prior written permission when combined annual revenue from those products and services across you and your affiliates exceeds US$20 million. Maintain, test and review safeguards before and while providing generation to third parties. Keep the notices with copies and disclose machine generation when sharing publicly, revenue limit USD 20000000.
Workflow: Use the fp16 DiT, pruned int8_convrot text encoder (CLIPLoader type minimax) and DAV VAE. Enter caption and lyrics separately. The template caps duration at 60 s and uses Euler, simple scheduling, 30 steps and CFG 1.7. [Pinned templates](https://github.com/Comfy-Org/workflow_templates/tree/9c8a4c6118b70478780197f17be9685503c6d5c5/templates). Floor: ComfyUI version 0.48.2 or newer (All nodes in the pinned workflow are present in ComfyUI 0.48.2, the release used for the pilot). Model sizes are heuristic budgets from [the listing](https://huggingface.co/Comfy-Org/MiniMax-Music-3/tree/9e364ccd290a401561091fb441ed19cd7de92550), read 2026-12-12. [Licence](https://huggingface.co/MiniMaxAI/MiniMax-Music3/blob/1b525ccb685ae809f33027c51c351eeb5833cf72/LICENSE), read 2026-12-12.
[templates/audio_minimax_music_3.json](https://github.com/Comfy-Org/workflow_templates/blob/9c8a4c6118b70478780197f17be9685503c6d5c5/templates/audio_minimax_music_3.json), SHA-256 `1a6c00544453c019a4e6184df25197b40988ee31ef18ef370c3417a7fc7562cd`, workflow licence MIT.
Evidence: Sizes and SHA-256 from the pinned Comfy-Org listing, confirmed on download. The DAV VAE header has 121 F32 tensors. The repack incorrectly tags the files as apache-2.0. The pinned MiniMaxAI maker licence governs all three files. Pilots: nvidia-16gb.

| Package | Precision | Slot | Repo | Revision | Path | Bytes | SHA-256 |
|---|---|---|---|---|---|---|---|
| minimax_music3_fp16 | fp16 | diffusion_model | Comfy-Org/MiniMax-Music-3 | 9e364ccd290a... | diffusion_models/minimax_music3_dit_fp16.safetensors | 4914197682 | 45494a2b6b69af11... |
| minimax_music3_fp16 | fp16 | text_encoder | Comfy-Org/MiniMax-Music-3 | 9e364ccd290a... | text_encoders/minimax_music3_text_encoder_pruned_int8_convrot.safetensors | 9196611886 | 010b7416d2336a08... |
| minimax_music3_fp16 | fp16 | vae | Comfy-Org/MiniMax-Music-3 | 9e364ccd290a... | vae/minimax_music3_dav.safetensors | 216696128 | 2a32155b769be014... |

### ACE Music V1 Flash in ComfyUI (`sound.a.ace-music-v1-flash.comfy`)

Tasks: music, music-vocals. Languages: en, zh, ja, ko, es, pt, fr, de, ru, it, th, vi, id, sv, pl, ms, uk, ro, tl, hu, tr, da, cs, hi, nl, sr, af, bg, no, el. Maker: ACE-Music/ACE-Music-V1-Flash.
Licence: ACE Music v1 Flash Community License Agreement (no SPDX id), commercial use conditional, Commercial use is allowed. When the annual gross revenue of you and your affiliates from all sources over the preceding twelve months first exceeds US$500,000, tell the maker in writing within 30 days; uses already running may continue for 90 days from that date, and after that you need a separate written licence. If you host the model for another business or give it a copy, that business's revenue counts too. A product or service shown to others must display "ACE Music" linked to https://acemusic.ai; single audio files need no link. A service whose main purpose is generating music for others needs a separate written licence whatever the revenue. Handing on the model or a product that contains it needs a copy of the licence and the maker's NOTICE text (section 3). A hosted service must bind its users to the terms and keep a way to report infringing or abusive outputs (section 5). Outputs may not train other AI models., revenue limit USD 500000, credit "ACE Music". Unlike the MiniMax limit, the US$500,000 counts revenue from all sources. A service for generating music for others needs a separate licence at any revenue. Outputs may not train other AI models.
Use ACE Music V1 Flash in ComfyUI.
Workflow: Load the checkpoint. Enter Caption and Lyrics separately and set Maximum duration in seconds. The template uses ab3 sampling with simple scheduling, 15 steps and CFG 1. [Pinned templates](https://github.com/Comfy-Org/workflow_templates/tree/9c8a4c6118b70478780197f17be9685503c6d5c5/templates). Floor: ComfyUI version 0.49.0 or newer (The ACE Music nodes (pull requests 18379 and 18386) first shipped in ComfyUI 0.49.0). Model sizes are heuristic budgets from [the listing](https://huggingface.co/Comfy-Org/ACE-Music-V1-Flash/tree/2af5ac7828712fb1cffb6aece3b57726e5cb9e3d), read 2026-12-17. [Licence](https://huggingface.co/ACE-Music/ACE-Music-V1-Flash/blob/24af681c6be59f85cca8213a898de2e0b854ea04/LICENSE), read 2026-12-17.
[templates/audio_ace_music_flash.json](https://github.com/Comfy-Org/workflow_templates/blob/9c8a4c6118b70478780197f17be9685503c6d5c5/templates/audio_ace_music_flash.json), SHA-256 `ea7f3cf3e9ed19f9e3676805262d5edd6a0d5eb57a3ad961933f8536c979480a`, workflow licence MIT.
Evidence: Team SCOUT confirmed the size and SHA-256 against the pinned Comfy-Org listing when it downloaded the file for the first pilot (2026-12-12 and 2026-12-13). Team ENCORE read the Hub tree at the pinned revision on 2026-12-17 and the size and SHA-256 agreed; it checked its local copy by file name and size only. The checkpoint is not gated. The maker licence has no SPDX id; the Team ENCORE lead read it first-hand at the pinned revision on 2026-12-17. Pilots: nvidia-16gb, nvidia-16gb.

| Package | Precision | Slot | Repo | Revision | Path | Bytes | SHA-256 |
|---|---|---|---|---|---|---|---|
| ace_music_v1_flash_int8_convrot | int8_convrot | checkpoint | Comfy-Org/ACE-Music-V1-Flash | 2af5ac782871... | checkpoints/ace_music_v1_flash_int8_convrot.safetensors | 6916029163 | 488199ccb20e60b0... |

### YuE2 3B in ComfyUI (personal use only) (`sound.a.yue2-3b.comfy`)

Tasks: music, music-vocals. Languages: en, zh. Maker: m-a-p/YuE2-3B.
Licence: CC-BY-NC-4.0 (CC-BY-NC-4.0), commercial use no, Personal projects only. Credit the maker and identify the source when sharing, credit "m-a-p/YuE2-3B".
Use YuE2 3B in ComfyUI (personal use only).
Workflow: Load the YuE2 checkpoint. Enter Style and Lyrics separately. ABC Planning in full mode plans melody and chords before generating the song. The template caps duration at 120 s. The pilot set it to 60 s. [Pinned templates](https://github.com/Comfy-Org/workflow_templates/tree/9c8a4c6118b70478780197f17be9685503c6d5c5/templates). Floor: ComfyUI version 0.48.2 or newer (All nodes in the pinned workflow are present in ComfyUI 0.48.2, the release used for the pilot). Model sizes are heuristic budgets from [the listing](https://huggingface.co/Comfy-Org/YuE2/tree/2f76ca75e6ee094169de899cc7fc99d6887e2196), read 2026-12-12. [Licence](https://huggingface.co/m-a-p/YuE2-3B/blob/8f24312f187763b9854adeec87e437e2b03bbff1/LICENSE), read 2026-12-12.
[templates/audio_yue2_text2music.json](https://github.com/Comfy-Org/workflow_templates/blob/9c8a4c6118b70478780197f17be9685503c6d5c5/templates/audio_yue2_text2music.json), SHA-256 `4c3f94b35018951705ed4f99702ab73eb9c70ba5022468c00979006e6bef65af`, workflow licence MIT.
Evidence: Sizes and SHA-256 from the pinned Comfy-Org/YuE2 listing, confirmed on download. The maker licence covers the checkpoint including its VAE. Pilots: nvidia-16gb.

| Package | Precision | Slot | Repo | Revision | Path | Bytes | SHA-256 |
|---|---|---|---|---|---|---|---|
| yue2_3b_int8_convrot | int8_convrot | checkpoint | Comfy-Org/YuE2 | 2f76ca75e6ee... | checkpoints/yue2_3b_int8_convrot.safetensors | 3960938800 | 96fe199377309001... |

### YuE2 3B cover in ComfyUI (personal use only) (`sound.a.yue2-3b-cover.comfy`)

Tasks: music-cover. Languages: en, zh. Makers: m-a-p/YuE2-3B, m-a-p/SheetSage2.
Licence: CC-BY-NC-4.0 (CC-BY-NC-4.0), commercial use no, Personal projects only. Credit the maker and identify the source when sharing, credit "m-a-p/YuE2-3B".
Licence of m-a-p/SheetSage2: CC-BY-NC-4.0 (SheetSage2) (CC-BY-NC-4.0), commercial use no, Personal projects only. Credit the maker and identify the source when sharing, credit "m-a-p/SheetSage2".
Licence of `audio_encoders/sheetsage2_bf16.safetensors`: CC-BY-NC-4.0 (SheetSage2) (CC-BY-NC-4.0), commercial use no, Personal projects only. Credit the maker and identify the source when sharing, credit "m-a-p/SheetSage2".
Cover a recording with YuE2 3B in ComfyUI (personal use only).
Workflow: Load your own or a public-domain recording with LoadAudio. SheetSage2 transcribes the melody to ABC. Review the score and give YuE2 the new style and lyrics in melody mode. The template caps duration at 360 s. The pilot set it to 60 s. [Pinned templates](https://github.com/Comfy-Org/workflow_templates/tree/9c8a4c6118b70478780197f17be9685503c6d5c5/templates). Floor: ComfyUI version 0.48.2 or newer (All nodes in the pinned workflow are present in ComfyUI 0.48.2, the release used for the pilot). Model sizes are heuristic budgets from [the listing](https://huggingface.co/Comfy-Org/YuE2/tree/2f76ca75e6ee094169de899cc7fc99d6887e2196), read 2026-12-12. [Licence](https://huggingface.co/m-a-p/YuE2-3B/blob/8f24312f187763b9854adeec87e437e2b03bbff1/LICENSE), read 2026-12-12.
[templates/audio_yue2_music_cover.json](https://github.com/Comfy-Org/workflow_templates/blob/9c8a4c6118b70478780197f17be9685503c6d5c5/templates/audio_yue2_music_cover.json), SHA-256 `5f84a4af7a7c2df75e0371c423689508cc800a845e84a2b0deb7596472defe8a`, workflow licence MIT.
Evidence: Sizes and SHA-256 from the pinned Comfy-Org/YuE2 listing, confirmed on download. Both maker cards specify CC-BY-NC-4.0. The SheetSage2 licence preamble names MERT2 weights. The SheetSage2 maker card identifies the adapter licence at the same revision. Pilots: nvidia-16gb.

| Package | Precision | Slot | Repo | Revision | Path | Bytes | SHA-256 |
|---|---|---|---|---|---|---|---|
| yue2_3b_int8_convrot_cover | int8_convrot | checkpoint | Comfy-Org/YuE2 | 2f76ca75e6ee... | checkpoints/yue2_3b_int8_convrot.safetensors | 3960938800 | 96fe199377309001... |
| yue2_3b_int8_convrot_cover | int8_convrot | audio_encoder | Comfy-Org/YuE2 | 2f76ca75e6ee... | audio_encoders/sheetsage2_bf16.safetensors | 1386868122 | 5fd960ce3df281e3... |

### Stable Audio 3 Medium in ComfyUI (`sound.a.stable-audio-3-medium.comfy`)

Tasks: music, sfx. Languages: en. Maker: stabilityai/stable-audio-3-medium (gated).
Licence: Stability AI Community License (LicenseRef-Stability-AI-Community), commercial use conditional, Register commercial use with Stability AI. When you and your affiliates together exceed US$1,000,000 in annual revenue, the licence ends and an enterprise licence from Stability AI is needed. When distributing the model or a product that uses it, include the licence, keep the Notice text and prominently show "Powered by Stability AI". T5Gemma falls under the Gemma Terms of Use., revenue limit USD 1000000, credit "Powered by Stability AI".
Licence of `text_encoders/qwen3.5_2b_bf16.safetensors`: Apache License 2.0 (Apache-2.0), commercial use yes, The Hub card licence of Qwen/Qwen3.5-2B is apache-2.0 at the pinned revision (read by the lead on 2026-12-13); the Comfy-Org/Qwen3.5 repackage tags the same licence for the bf16 file used for the optional reprompt..
Workflow: Use the fp32 checkpoint, the T5Gemma text encoder (CLIPLoader type stable_audio) and Qwen 3.5 2B for the optional reprompt. Enter a short idea, a length in seconds, a seed and a category (Music, Instrument, SFX or One-shot); turn the reprompt off to use a full prompt as written. The template uses 8 steps, CFG 1, lcm and simple scheduling, and a 150 s default length. [Pinned templates](https://github.com/Comfy-Org/workflow_templates/tree/9c8a4c6118b70478780197f17be9685503c6d5c5/templates). Floor: ComfyUI version 0.48.2 or newer (All nodes in the pinned workflow are present in ComfyUI 0.48.2, the release used for the pilot). Model sizes are heuristic budgets from [the listing](https://huggingface.co/Comfy-Org/stable-audio-3/tree/75aad8836271cb5a5123fb58304fae5d3bb4b0f9), read 2026-12-13. [Licence](https://huggingface.co/stabilityai/stable-audio-3-medium/blob/d4d3579395a8ac0df4ab13b5b1d7138ce7290f81/LICENSE.md), read 2026-12-13.
[templates/audio_stable_audio_3_medium.json](https://github.com/Comfy-Org/workflow_templates/blob/9c8a4c6118b70478780197f17be9685503c6d5c5/templates/audio_stable_audio_3_medium.json), SHA-256 `630c7b396eeda82971c5c50e3e2414fcc112372c522635d1c346e9f7b505a1a9`, workflow licence MIT.
Evidence: Sizes and SHA-256 from the pinned Comfy-Org listings, confirmed on download. The checkpoint header has 997 F32 tensors; no smaller precision is published. The maker repository is gated (auto); its card and licence were read at the pinned revision after the maintainer accepted the terms. Pilots: nvidia-16gb.

| Package | Precision | Slot | Repo | Revision | Path | Bytes | SHA-256 |
|---|---|---|---|---|---|---|---|
| stable_audio_3_medium_fp32 | fp32 | checkpoint | Comfy-Org/stable-audio-3 | 75aad8836271... | checkpoints/stable_audio_3_medium.safetensors | 9222116660 | 48d9c65e290e7bcd... |
| stable_audio_3_medium_fp32 | fp32 | text_encoder | Comfy-Org/stable-audio-3 | 75aad8836271... | text_encoders/t5gemma_b_b_ul2.safetensors | 1187264003 | 1e1eba25be8872ed... |
| stable_audio_3_medium_fp32 | fp32 | text_encoder | Comfy-Org/Qwen3.5 | a3f61d217d07... | text_encoders/qwen3.5_2b_bf16.safetensors | 4548221488 | aa33250c4fc64891... |

### Stable Audio 3 Small (music) (`sound.a.stable-audio-3-small-music`)

Tasks: music. Languages: en. Maker: stabilityai/stable-audio-3-small-music (gated).
Licence: Stability AI Community License (LicenseRef-Stability-AI-Community), commercial use conditional, Register commercial use with Stability AI. When you and your affiliates together exceed US$1,000,000 in annual revenue, the licence ends and an enterprise licence from Stability AI is needed. When distributing the model or a product that uses it, include the licence, keep the Notice text and prominently show "Powered by Stability AI". The Gemma text encoder inside the files falls under the Gemma Terms of Use., revenue limit USD 1000000, credit "Powered by Stability AI".
Evidence: verified-listing. Pilots: none (unverified).

| Package | Precision | Slot | Repo | Revision | Path | Bytes | SHA-256 |
|---|---|---|---|---|---|---|---|
| stable_audio_3_small_music_f16 | f16 | - | audio-cpp/audio.cpp-gguf | 260c7cdefe0c... | Stable-Audio-3-Small-Music-GGUF/stable-audio-3-small-music-f16.gguf | 2358473088 | 560ea1505deadf6c... |
| stable_audio_3_small_music_q8_0 | q8_0 | - | audio-cpp/audio.cpp-gguf | 260c7cdefe0c... | Stable-Audio-3-Small-Music-GGUF/stable-audio-3-small-music-q8_0.gguf | 1683576608 | a6d9176e11b85740... |

### Stable Audio 3 Small (sound effects) (`sound.a.stable-audio-3-small-sfx`)

Tasks: sfx. Languages: en. Maker: stabilityai/stable-audio-3-small-sfx (gated).
Licence: Stability AI Community License (LicenseRef-Stability-AI-Community), commercial use conditional, Register commercial use with Stability AI. When you and your affiliates together exceed US$1,000,000 in annual revenue, the licence ends and an enterprise licence from Stability AI is needed. When distributing the model or a product that uses it, include the licence, keep the Notice text and prominently show "Powered by Stability AI". The Gemma text encoder inside the files falls under the Gemma Terms of Use., revenue limit USD 1000000, credit "Powered by Stability AI".
Evidence: verified-listing. Pilots: none (unverified).

| Package | Precision | Slot | Repo | Revision | Path | Bytes | SHA-256 |
|---|---|---|---|---|---|---|---|
| stable_audio_3_small_sfx_f16 | f16 | - | audio-cpp/audio.cpp-gguf | 260c7cdefe0c... | Stable-Audio-3-Small-SFX-GGUF/stable-audio-3-small-sfx-f16.gguf | 2358472992 | 0ecda5dbf3b4107e... |
| stable_audio_3_small_sfx_q8_0 | q8_0 | - | audio-cpp/audio.cpp-gguf | 260c7cdefe0c... | Stable-Audio-3-Small-SFX-GGUF/stable-audio-3-small-sfx-q8_0.gguf | 1683576512 | bfe435d2c5841868... |

### ACE-Step 1.5 Turbo (music with vocals) (`sound.a.ace-step-1-5-turbo`)

Tasks: music-vocals. Languages: any. Maker: ACE-Music/Ace-Step1.5. Mode: dit-only.
Licence: MIT (MIT), commercial use yes.
Evidence: verified-listing. Pilots: none (unverified).

| Package | Precision | Slot | Repo | Revision | Path | Bytes | SHA-256 |
|---|---|---|---|---|---|---|---|
| ace_step_turbo_q8_0 | q8_0 | - | audio-cpp/audio.cpp-gguf | 260c7cdefe0c... | ACE-Step1.5-GGUF/turbo/ace-step-1.5-turbo-q8_0.gguf | 6185468096 | 1f0015f81c10a118... |

### Kokoro 82M (speech) (`sound.a.kokoro-82m`)

Tasks: speech. Languages: en, es, fr, hi, it, ja, pt, zh. Maker: hexgrad/Kokoro-82M.
Licence: Apache License 2.0 (Apache-2.0), commercial use yes.
Evidence: verified-listing. Pilots: none (unverified).

| Package | Precision | Slot | Repo | Revision | Path | Bytes | SHA-256 |
|---|---|---|---|---|---|---|---|
| kokoro_82m_bf16 | bf16 | - | audio-cpp/audio.cpp-gguf | 260c7cdefe0c... | Kokoro-82M-GGUF/kokoro-82m-bf16.gguf | 211956384 | 0d2c2afac39b0ff0... |
| kokoro_82m_q8_0 | q8_0 | - | audio-cpp/audio.cpp-gguf | 260c7cdefe0c... | Kokoro-82M-GGUF/kokoro-82m-q8_0.gguf | 189550976 | 9a4ca6176460cdc8... |

### VoxCPM2 (speech) (`sound.a.voxcpm2`)

Tasks: speech. Languages: zh, en, ar, my, da, nl, fi, fr, de, el, he, hi, id, it, ja, km, ko, lo, ms, no, pl, pt, ru, es, sw, sv, tl, th, tr, vi. Maker: openbmb/VoxCPM2.
Licence: Apache License 2.0 (Apache-2.0), commercial use yes.
Run on 2026-12-25 with the pinned audio.cpp 0.9.6 on a 16 GB NVIDIA card: about 1 s for a short line and 10 s for a text of about 1 minute. Peak card memory above idle, long text included: 6.7 GiB (bf16) and 4.6 GiB (q8_0). One listener found q8_0 worse than bf16 in German (one man's voice, way B, four lines). For several lines by one speaker, use way B of the [model card](../models/voxcpm2.md).
Evidence: verified-listing. Pilots: nvidia-16gb.

| Package | Precision | Slot | Repo | Revision | Path | Bytes | SHA-256 |
|---|---|---|---|---|---|---|---|
| voxcpm2_bf16 | bf16 | - | audio-cpp/audio.cpp-gguf | 260c7cdefe0c... | VoxCPM2-GGUF/voxcpm2-bf16.gguf | 4772295296 | dc48028ebf08b9fd... |
| voxcpm2_q8_0 | q8_0 | - | audio-cpp/audio.cpp-gguf | 260c7cdefe0c... | VoxCPM2-GGUF/voxcpm2-q8_0.gguf | 2955007488 | 8df1faf274e1bdee... |

### Qwen3-TTS 1.7B VoiceDesign (acted speech) (`sound.a.qwen3-tts-1-7b-voicedesign`)

Tasks: speech. Languages: zh, en, ja, ko, de, fr, ru, pt, es, it. Maker: Qwen/Qwen3-TTS-12Hz-1.7B-VoiceDesign.
Licence: Apache License 2.0 (Apache-2.0), commercial use yes.
Run on 2026-12-26 with the bf16 file on audio.cpp 0.9.4 on a 16 GB NVIDIA card under Windows, not on the pinned 0.9.6: a 13.6 s take in 2.2 s, model already loaded. Peak card memory above idle: 4.9 GiB (bf16). It takes a written direction and no voice sample. The q8_0 file was not downloaded or run. Never run on the processor.
Evidence: verified-listing. Pilots: none (unverified).

| Package | Precision | Slot | Repo | Revision | Path | Bytes | SHA-256 |
|---|---|---|---|---|---|---|---|
| qwen3_tts_1_7b_voicedesign_bf16 | bf16 | - | audio-cpp/audio.cpp-gguf | 260c7cdefe0c... | Qwen3-TTS-12Hz-1.7B-VoiceDesign-GGUF/qwen3-tts-12hz-1.7b-voicedesign-bf16.gguf | 4179100352 | f12c79e8c492f006... |
| qwen3_tts_1_7b_voicedesign_q8_0 | q8_0 | - | audio-cpp/audio.cpp-gguf | 260c7cdefe0c... | Qwen3-TTS-12Hz-1.7B-VoiceDesign-GGUF/qwen3-tts-12hz-1.7b-voicedesign-q8_0.gguf | 2817000064 | b86e03d1d2077bba... |

### Qwen3-TTS 1.7B Base (speaks from a voice sample) (`sound.a.qwen3-tts-1-7b-base`)

Tasks: speech. Languages: zh, en, ja, ko, de, fr, ru, pt, es, it. Maker: Qwen/Qwen3-TTS-12Hz-1.7B-Base.
Licence: Apache License 2.0 (Apache-2.0), commercial use yes.
Run on 2026-12-26 with the bf16 file on audio.cpp 0.9.4 on a 16 GB NVIDIA card under Windows, not on the pinned 0.9.6: 5 to 6 s of speech in about 0.9 s, model already loaded. Peak card memory above idle: 4.4 GiB (bf16). It needs a voice sample and the exact words of the sample. It takes no written direction: the mood comes from the sample. The q8_0 file was not downloaded or run. Never run on the processor.
Evidence: verified-listing. Pilots: none (unverified).

| Package | Precision | Slot | Repo | Revision | Path | Bytes | SHA-256 |
|---|---|---|---|---|---|---|---|
| qwen3_tts_1_7b_base_bf16 | bf16 | - | audio-cpp/audio.cpp-gguf | 260c7cdefe0c... | Qwen3-TTS-12Hz-1.7B-Base-GGUF/qwen3-tts-12hz-1.7b-base-bf16.gguf | 4203169600 | db237375e0f04d10... |
| qwen3_tts_1_7b_base_q8_0 | q8_0 | - | audio-cpp/audio.cpp-gguf | 260c7cdefe0c... | Qwen3-TTS-12Hz-1.7B-Base-GGUF/qwen3-tts-12hz-1.7b-base-q8_0_v2.gguf | 2695186240 | 92641a8022d521ef... |

### dots.tts SOAR (speaks from a voice sample) (`sound.a.dots-tts-soar`)

Tasks: speech. Languages: any. Maker: dots-studio/dots.tts-soar.
Licence: Apache License 2.0 (Apache-2.0), commercial use yes.
Run on 2026-12-26 with the bf16 file on audio.cpp 0.9.4 on a 16 GB NVIDIA card under Windows, not on the pinned 0.9.6: with 20 steps, 5 s of speech in about 3.5 s, model already loaded. Peak card memory above idle: 6.9 GiB (bf16). It needs a voice sample and the exact words of the sample. The q8_0 file was not downloaded or run. Never run on the processor.
Evidence: verified-listing. Pilots: none (unverified).

| Package | Precision | Slot | Repo | Revision | Path | Bytes | SHA-256 |
|---|---|---|---|---|---|---|---|
| dots_tts_soar_bf16 | bf16 | - | audio-cpp/audio.cpp-gguf | 260c7cdefe0c... | DotTTS-SOAR-GGUF/dots-tts-soar-bf16.gguf | 4788732064 | b4e028cf4b536b6a... |
| dots_tts_soar_q8_0 | q8_0 | - | audio-cpp/audio.cpp-gguf | 260c7cdefe0c... | DotTTS-SOAR-GGUF/dots-tts-soar-q8_0.gguf | 2962751232 | 2ac144eacc02ff47... |

### Voice Isolator v1 (offline) (`sound.a.voice-isolator`)

Tasks: isolation. Languages: any. Maker: inworld/voice-isolator.
Licence: Apache License 2.0 (Apache-2.0), commercial use yes.
Evidence: verified-listing. Pilots: none (unverified).

| Package | Precision | Slot | Repo | Revision | Path | Bytes | SHA-256 |
|---|---|---|---|---|---|---|---|
| voice_isolator_safetensors | f32 | - | inworld/voice-isolator | 9b0285b3fe84... | denoiser.safetensors | 256260128 | 647335a6aeb4dc70... |
| voice_isolator_safetensors | f32 | - | inworld/voice-isolator | 9b0285b3fe84... | denoiser_realtime.safetensors | 232780800 | 76598f05523c0669... |

### Phonon-2 (`sound.a.phonon-2`)

Tasks: transcription. Languages: en. Maker: FermionResearch/Phonon-2.
Licence: Creative Commons Attribution 4.0 International (CC-BY-4.0), commercial use yes, credit "Phonon-2 by Fermion Research, derived from NVIDIA Parakeet-TDT 0.6B v3 (CC-BY-4.0); keep the NOTICE file". Fermion's NOTICE file (FermionResearch/Phonon-2 at revision 3e6ab3a81d73b4d424ff34cc72535deb606378ef, read 2026-11-30) says the training audio includes SPGISpeech, "used under Kensho's public terms". The kensho/spgispeech dataset card (read 2026-11-30) says "The Content is provided for academic research purposes and internal use only" and forbids derivative works without Kensho's consent. This is a doubt about the upstream data terms. Nobody here has asked Fermion or Kensho. This is not legal advice.
Evidence: verified-listing. Pilots: none (unverified).

| Package | Precision | Slot | Repo | Revision | Path | Bytes | SHA-256 |
|---|---|---|---|---|---|---|---|
| phonon_2_f16 | f16 | - | audio-cpp/audio.cpp-gguf | 260c7cdefe0c... | Phonon-2-GGUF/phonon-2-mixed-f16.gguf | 1301737856 | de6e2e26ce1e924f... |
| phonon_2_q8_0 | q8_0 | - | audio-cpp/audio.cpp-gguf | 260c7cdefe0c... | Phonon-2-GGUF/phonon-2-mixed-q8.gguf | 1183640960 | 8245772967def6ed... |

### Parakeet-TDT 0.6B v3 (`sound.a.parakeet-tdt-0-6b-v3`)

Tasks: transcription. Languages: bg, cs, da, de, el, en, es, et, fi, fr, hr, hu, it, lt, lv, mt, nl, pl, pt, ro, ru, sk, sl, sv, uk. Maker: nvidia/parakeet-tdt-0.6b-v3.
Licence: Creative Commons Attribution 4.0 International (CC-BY-4.0), commercial use yes, credit "NVIDIA Parakeet-TDT 0.6B v3 (CC-BY-4.0)".
Evidence: verified-listing. Pilots: none (unverified).

| Package | Precision | Slot | Repo | Revision | Path | Bytes | SHA-256 |
|---|---|---|---|---|---|---|---|
| parakeet_tdt_0_6b_v3_f16 | f16 | - | audio-cpp/audio.cpp-gguf | 260c7cdefe0c... | Parakeet-TDT-0.6B-v3-GGUF/parakeet-tdt-0.6b-v3-f16.gguf | 1255386336 | 1720770887bbb6ae... |
| parakeet_tdt_0_6b_v3_q8_0 | q8_0 | - | audio-cpp/audio.cpp-gguf | 260c7cdefe0c... | Parakeet-TDT-0.6B-v3-GGUF/parakeet-tdt-0.6b-v3-q8_0.gguf | 915735760 | 6fa498f10f8cb606... |

### Qwen3-ASR 1.7B (`sound.a.qwen3-asr-1-7b`)

Tasks: transcription. Languages: zh, en, yue, ar, de, fr, es, pt, id, it, ko, ru, th, vi, ja, tr, hi, ms, nl, sv, da, fi, pl, cs, fil, fa, el, hu, mk, ro. Maker: Qwen/Qwen3-ASR-1.7B.
Licence: Apache License 2.0 (Apache-2.0), commercial use yes.
Evidence: verified-listing. Pilots: none (unverified).

| Package | Precision | Slot | Repo | Revision | Path | Bytes | SHA-256 |
|---|---|---|---|---|---|---|---|
| qwen3_asr_1_7b_f16 | f16 | - | audio-cpp/audio.cpp-gguf | 260c7cdefe0c... | Qwen3-ASR-1.7B-GGUF/qwen3-asr-1.7b-f16.gguf | 4087660800 | 59baf62f2454a1b4... |
| qwen3_asr_1_7b_q8_0 | q8_0 | - | audio-cpp/audio.cpp-gguf | 260c7cdefe0c... | Qwen3-ASR-1.7B-GGUF/qwen3-asr-1.7b-q8_0.gguf | 2473017600 | 3bc2462eca3a3a8f... |

### Qwen3-ASR 0.6B (`sound.a.qwen3-asr-0-6b`)

Tasks: transcription. Languages: zh, en, yue, ar, de, fr, es, pt, id, it, ko, ru, th, vi, ja, tr, hi, ms, nl, sv, da, fi, pl, cs, fil, fa, el, hu, mk, ro. Maker: Qwen/Qwen3-ASR-0.6B.
Licence: Apache License 2.0 (Apache-2.0), commercial use yes.
Evidence: verified-listing. Pilots: none (unverified).

| Package | Precision | Slot | Repo | Revision | Path | Bytes | SHA-256 |
|---|---|---|---|---|---|---|---|
| qwen3_asr_0_6b_f16 | f16 | - | audio-cpp/audio.cpp-gguf | 260c7cdefe0c... | Qwen3-ASR-0.6B-GGUF/qwen3-asr-0.6b-f16.gguf | 1880649568 | 490fefbe91b33e1a... |
| qwen3_asr_0_6b_q8_0 | q8_0 | - | audio-cpp/audio.cpp-gguf | 260c7cdefe0c... | Qwen3-ASR-0.6B-GGUF/qwen3-asr-0.6b-q8_0.gguf | 1151279968 | 5c53bbb9a6b2ade8... |

### Qwen3 Forced Aligner 0.6B (`sound.a.qwen3-forced-aligner-0-6b`)

Tasks: word-times. Languages: zh, en, yue, fr, de, it, ja, ko, pt, ru, es, tr. Maker: Qwen/Qwen3-ForcedAligner-0.6B.
Licence: Apache License 2.0 (Apache-2.0), commercial use yes.
Evidence: verified-listing. Pilots: none (unverified).

| Package | Precision | Slot | Repo | Revision | Path | Bytes | SHA-256 |
|---|---|---|---|---|---|---|---|
| qwen3_forced_aligner_0_6b_f16 | f16 | - | audio-cpp/audio.cpp-gguf | 260c7cdefe0c... | Qwen3-ForcedAligner-0.6B-GGUF/qwen3-forced-aligner-0.6b-f16.gguf | 1852753568 | 87661aa54c8c323f... |
| qwen3_forced_aligner_0_6b_q8_0 | q8_0 | - | audio-cpp/audio.cpp-gguf | 260c7cdefe0c... | Qwen3-ForcedAligner-0.6B-GGUF/qwen3-forced-aligner-0.6b-q8_0.gguf | 1142622368 | d37d7be5f34ee71a... |

## Option B: online services

- **ElevenLabs (online service)** (`sound.b.elevenlabs`): speech, sfx, music, isolation; server elevenlabs; connect ElevenLabs with your own key, about 5 minutes and a restart of the session. Cost: Starter USD 6 a month for 30k credits (elevenlabs.io/pricing); API: text to speech USD 0.08 per 1,000 characters, music USD 0.15 per minute, sound effects USD 0.12 per minute (elevenlabs.io/pricing/api); read 2026-12-01.

- **Fish Audio (online service)** (`sound.b.fish-audio`): speech; server fish-audio; connect Fish Audio with your own key, about 5 minutes and a restart of the session. Cost: Plus USD 15 a month for 250,000 credits (fish.audio/plan); API s2.1-pro USD 15 per million UTF-8 bytes (docs.fish.audio pricing page); read 2026-12-01.

## Option C: external Skills

- **music-production (sound banks, no AI model)** (`sound.c.music-skill`): music; catalog entry `owoevan/music-production` in external-skill-catalog entries/sound.json, which holds its licence line and caution.

- **sound-effects (layered synthesis and samples, no AI model)** (`sound.c.sfx-skill`): sfx; catalog entry `owoevan/sound-effects` in external-skill-catalog entries/sound.json, which holds its licence line and caution.

## Option D: bundled helpers

- **The Bundle helpers (synthesised sound)** (`sound.d.bundled-helpers`): music, sfx; helpers audio-generation/scripts/synthesize.mjs, audio-generation/scripts/compose-bed.mjs.

## Notes

- Revisions are commits read on 2026-11-29 and 2026-11-30. audio.cpp's own model_specs point at "main"; this file pins the commit instead.
- hf runs as: uvx --from huggingface_hub==2.4.0 hf (uploaded to PyPI on 2026-10-29; picked over 2.5.0 of 2026-11-26 because it meets the 14-day minimum age).
- The GGUF packages are single files: audio.cpp embeds the config, tokenizer and voice sidecars in the GGUF (docs/gguf.md), so no sidecar file is pinned.
- Windows CUDA: the README says the cudart archive must be extracted next to the binaries; the Windows build guide says the package already carries the CUDA DLLs. The companion archive is pinned so that either reading works; which one is true is unverified.
- The Stable Audio 3 licence text (Stability AI Community License, Last Updated July 5, 2024) was read at the pinned Small and Medium revisions on 2026-12-13, after the maintainer accepted the gated terms; the three files are identical.
- The ComfyUI pilots cover a 16 GB NVIDIA card on Windows. The audio.cpp routes remain unverified on every machine class (O9).
- ACE Music V1 Flash needs ComfyUI 0.49.0 or newer (pull requests 18379 and 18386 are both in that release). It is a recorded alternative, never the default. Its licence counts revenue from all sources, unlike the MiniMax limit, and a service that generates music for others needs a separate licence at any revenue. ACE-Step 1.5 Turbo on audio.cpp is MIT with no revenue limit.
