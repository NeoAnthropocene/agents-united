<!-- creative-tech-triage generated: do not edit; run node scripts/triage.mjs page references/stacks/sound.json -->
# sound stack

Read on 2026-11-30. Every route is unverified until a pilot on a machine class is recorded.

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

## Option A: free models on this computer

### Stable Audio 3 Small (music) (`sound.a.stable-audio-3-small-music`)

Tasks: music. Languages: en. Maker: stabilityai/stable-audio-3-small-music (gated).
Licence: Stability AI Community License (LicenseRef-Stability-AI-Community), commercial use conditional, Free while the yearly revenue of you and your affiliates stays under USD 1M; above that an enterprise licence is needed. Register commercial use with Stability AI (stated by audio.cpp docs/model_licenses.md; the licence text sits behind the gate and was not read). Show "Powered by Stability AI". The Gemma text encoder inside the files falls under the Gemma Terms of Use., revenue limit USD 1000000, credit "Powered by Stability AI".
Evidence: verified-listing. Pilots: none (unverified).

| Package | Precision | Repo | Revision | Path | Bytes | SHA-256 |
|---|---|---|---|---|---|---|
| stable_audio_3_small_music_f16 | f16 | audio-cpp/audio.cpp-gguf | 260c7cdefe0c... | Stable-Audio-3-Small-Music-GGUF/stable-audio-3-small-music-f16.gguf | 2358473088 | 560ea1505deadf6c... |
| stable_audio_3_small_music_q8_0 | q8_0 | audio-cpp/audio.cpp-gguf | 260c7cdefe0c... | Stable-Audio-3-Small-Music-GGUF/stable-audio-3-small-music-q8_0.gguf | 1683576608 | a6d9176e11b85740... |

### Stable Audio 3 Small (sound effects) (`sound.a.stable-audio-3-small-sfx`)

Tasks: sfx. Languages: en. Maker: stabilityai/stable-audio-3-small-sfx (gated).
Licence: Stability AI Community License (LicenseRef-Stability-AI-Community), commercial use conditional, Free while the yearly revenue of you and your affiliates stays under USD 1M; above that an enterprise licence is needed. Register commercial use with Stability AI (stated by audio.cpp docs/model_licenses.md; the licence text sits behind the gate and was not read). Show "Powered by Stability AI". The Gemma text encoder inside the files falls under the Gemma Terms of Use., revenue limit USD 1000000, credit "Powered by Stability AI".
Evidence: verified-listing. Pilots: none (unverified).

| Package | Precision | Repo | Revision | Path | Bytes | SHA-256 |
|---|---|---|---|---|---|---|
| stable_audio_3_small_sfx_f16 | f16 | audio-cpp/audio.cpp-gguf | 260c7cdefe0c... | Stable-Audio-3-Small-SFX-GGUF/stable-audio-3-small-sfx-f16.gguf | 2358472992 | 0ecda5dbf3b4107e... |
| stable_audio_3_small_sfx_q8_0 | q8_0 | audio-cpp/audio.cpp-gguf | 260c7cdefe0c... | Stable-Audio-3-Small-SFX-GGUF/stable-audio-3-small-sfx-q8_0.gguf | 1683576512 | bfe435d2c5841868... |

### ACE-Step 1.5 Turbo (music with vocals) (`sound.a.ace-step-1-5-turbo`)

Tasks: music-vocals. Languages: any. Maker: ACE-Music/Ace-Step1.5. Mode: dit-only.
Licence: MIT (MIT), commercial use yes.
Evidence: verified-listing. Pilots: none (unverified).

| Package | Precision | Repo | Revision | Path | Bytes | SHA-256 |
|---|---|---|---|---|---|---|
| ace_step_turbo_q8_0 | q8_0 | audio-cpp/audio.cpp-gguf | 260c7cdefe0c... | ACE-Step1.5-GGUF/turbo/ace-step-1.5-turbo-q8_0.gguf | 6185468096 | 1f0015f81c10a118... |

### Kokoro 82M (speech) (`sound.a.kokoro-82m`)

Tasks: speech. Languages: en, es, fr, hi, it, ja, pt, zh. Maker: hexgrad/Kokoro-82M.
Licence: Apache License 2.0 (Apache-2.0), commercial use yes.
Evidence: verified-listing. Pilots: none (unverified).

| Package | Precision | Repo | Revision | Path | Bytes | SHA-256 |
|---|---|---|---|---|---|---|
| kokoro_82m_bf16 | bf16 | audio-cpp/audio.cpp-gguf | 260c7cdefe0c... | Kokoro-82M-GGUF/kokoro-82m-bf16.gguf | 211956384 | 0d2c2afac39b0ff0... |
| kokoro_82m_q8_0 | q8_0 | audio-cpp/audio.cpp-gguf | 260c7cdefe0c... | Kokoro-82M-GGUF/kokoro-82m-q8_0.gguf | 189550976 | 9a4ca6176460cdc8... |

### Voice Isolator v1 (offline) (`sound.a.voice-isolator`)

Tasks: isolation. Languages: any. Maker: inworld/voice-isolator.
Licence: Apache License 2.0 (Apache-2.0), commercial use yes.
Evidence: verified-listing. Pilots: none (unverified).

| Package | Precision | Repo | Revision | Path | Bytes | SHA-256 |
|---|---|---|---|---|---|---|
| voice_isolator_safetensors | f32 | inworld/voice-isolator | 9b0285b3fe84... | denoiser.safetensors | 256260128 | 647335a6aeb4dc70... |
| voice_isolator_safetensors | f32 | inworld/voice-isolator | 9b0285b3fe84... | denoiser_realtime.safetensors | 232780800 | 76598f05523c0669... |

### Phonon-2 (`sound.a.phonon-2`)

Tasks: transcription. Languages: en. Maker: FermionResearch/Phonon-2.
Licence: Creative Commons Attribution 4.0 International (CC-BY-4.0), commercial use yes, credit "Phonon-2 by Fermion Research, derived from NVIDIA Parakeet-TDT 0.6B v3 (CC-BY-4.0); keep the NOTICE file". Fermion's NOTICE file (FermionResearch/Phonon-2 at revision 3e6ab3a81d73b4d424ff34cc72535deb606378ef, read 2026-11-30) says the training audio includes SPGISpeech, "used under Kensho's public terms". The kensho/spgispeech dataset card (read 2026-11-30) says "The Content is provided for academic research purposes and internal use only" and forbids derivative works without Kensho's consent. This is a doubt about the upstream data terms. Nobody here has asked Fermion or Kensho. This is not legal advice.
Evidence: verified-listing. Pilots: none (unverified).

| Package | Precision | Repo | Revision | Path | Bytes | SHA-256 |
|---|---|---|---|---|---|---|
| phonon_2_f16 | f16 | audio-cpp/audio.cpp-gguf | 260c7cdefe0c... | Phonon-2-GGUF/phonon-2-mixed-f16.gguf | 1301737856 | de6e2e26ce1e924f... |
| phonon_2_q8_0 | q8_0 | audio-cpp/audio.cpp-gguf | 260c7cdefe0c... | Phonon-2-GGUF/phonon-2-mixed-q8.gguf | 1183640960 | 8245772967def6ed... |

### Parakeet-TDT 0.6B v3 (`sound.a.parakeet-tdt-0-6b-v3`)

Tasks: transcription. Languages: bg, cs, da, de, el, en, es, et, fi, fr, hr, hu, it, lt, lv, mt, nl, pl, pt, ro, ru, sk, sl, sv, uk. Maker: nvidia/parakeet-tdt-0.6b-v3.
Licence: Creative Commons Attribution 4.0 International (CC-BY-4.0), commercial use yes, credit "NVIDIA Parakeet-TDT 0.6B v3 (CC-BY-4.0)".
Evidence: verified-listing. Pilots: none (unverified).

| Package | Precision | Repo | Revision | Path | Bytes | SHA-256 |
|---|---|---|---|---|---|---|
| parakeet_tdt_0_6b_v3_f16 | f16 | audio-cpp/audio.cpp-gguf | 260c7cdefe0c... | Parakeet-TDT-0.6B-v3-GGUF/parakeet-tdt-0.6b-v3-f16.gguf | 1255386336 | 1720770887bbb6ae... |
| parakeet_tdt_0_6b_v3_q8_0 | q8_0 | audio-cpp/audio.cpp-gguf | 260c7cdefe0c... | Parakeet-TDT-0.6B-v3-GGUF/parakeet-tdt-0.6b-v3-q8_0.gguf | 915735760 | 6fa498f10f8cb606... |

### Qwen3-ASR 1.7B (`sound.a.qwen3-asr-1-7b`)

Tasks: transcription. Languages: zh, en, yue, ar, de, fr, es, pt, id, it, ko, ru, th, vi, ja, tr, hi, ms, nl, sv, da, fi, pl, cs, fil, fa, el, hu, mk, ro. Maker: Qwen/Qwen3-ASR-1.7B.
Licence: Apache License 2.0 (Apache-2.0), commercial use yes.
Evidence: verified-listing. Pilots: none (unverified).

| Package | Precision | Repo | Revision | Path | Bytes | SHA-256 |
|---|---|---|---|---|---|---|
| qwen3_asr_1_7b_f16 | f16 | audio-cpp/audio.cpp-gguf | 260c7cdefe0c... | Qwen3-ASR-1.7B-GGUF/qwen3-asr-1.7b-f16.gguf | 4087660800 | 59baf62f2454a1b4... |
| qwen3_asr_1_7b_q8_0 | q8_0 | audio-cpp/audio.cpp-gguf | 260c7cdefe0c... | Qwen3-ASR-1.7B-GGUF/qwen3-asr-1.7b-q8_0.gguf | 2473017600 | 3bc2462eca3a3a8f... |

### Qwen3-ASR 0.6B (`sound.a.qwen3-asr-0-6b`)

Tasks: transcription. Languages: zh, en, yue, ar, de, fr, es, pt, id, it, ko, ru, th, vi, ja, tr, hi, ms, nl, sv, da, fi, pl, cs, fil, fa, el, hu, mk, ro. Maker: Qwen/Qwen3-ASR-0.6B.
Licence: Apache License 2.0 (Apache-2.0), commercial use yes.
Evidence: verified-listing. Pilots: none (unverified).

| Package | Precision | Repo | Revision | Path | Bytes | SHA-256 |
|---|---|---|---|---|---|---|
| qwen3_asr_0_6b_f16 | f16 | audio-cpp/audio.cpp-gguf | 260c7cdefe0c... | Qwen3-ASR-0.6B-GGUF/qwen3-asr-0.6b-f16.gguf | 1880649568 | 490fefbe91b33e1a... |
| qwen3_asr_0_6b_q8_0 | q8_0 | audio-cpp/audio.cpp-gguf | 260c7cdefe0c... | Qwen3-ASR-0.6B-GGUF/qwen3-asr-0.6b-q8_0.gguf | 1151279968 | 5c53bbb9a6b2ade8... |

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
- Commercial status of Stable Audio 3 follows audio.cpp docs/model_licenses.md; the Stability licence text sits behind the Hugging Face gate and was not read.
- Every route is unverified on every machine class: no pilots yet (O9).
