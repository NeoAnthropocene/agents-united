# audio.cpp runtime card (sound, Option A)

Read on 2026-11-29. Source for every figure is named in brackets. Anything not run by us is marked **unverified**.

## What it is

- audio.cpp is a native C++ runtime on ggml, like llama.cpp, for speech, music, sound effects and audio tools. It has one command-line tool and one server with a web page. [README at v0.9.6]
- It loads GGUF packages: one file that carries the weights and the config, tokenizer and voice files. So a package is usually a single download. [docs/gguf.md at v0.9.6]
- Repository: `0xShug0/audio.cpp`, a one-maintainer project with outside contributors (4,511 stars on 2026-11-29). [GitHub API]
- Licence of the runtime: Apache-2.0. The GitHub field reads "NOASSERTION", but the `LICENSE` file at the tag is the Apache License 2.0. [LICENSE at v0.9.6]
- The model weights keep their own licences. A GGUF keeps the licence of the model it came from. [docs/model_licenses.md at v0.9.6]

## Pinned release

| Item | Value | Source |
|---|---|---|
| Tag | `v0.9.6` | GitHub releases API, read 2026-11-29 |
| Published | 2026-11-21 | same |
| Commit | `04a37f2e80ff2dbcdd84cc67848a970bd02a73e0` | `git/ref/tags/v0.9.6` is an annotated tag (`cfcdc7af62b5`), unsigned; its object is this commit |
| Tested-pins row | `audio-cpp-0-9-6` (candidate) | `registry/tested-pins.json` |

The research notes name `f4e28c7` for v0.9.6. The tag points at the commit above instead. The reason for the difference was not checked. The pin uses the tag commit.

## Builds the stack lists

Sizes and SHA-256 are the `digest` field of each release asset (read 2026-11-29; nothing was downloaded). The full list with exact bytes is in `references/stacks/sound.json`.

| Machine | Backend | Asset | Size |
|---|---|---|---|
| Windows x64, no usable GPU | cpu | `audio-v0.9.6-bin-windows-x64-cpu.zip` | 35.3 MB |
| Windows x64, NVIDIA, driver 580 or newer, compute capability 7.5 or newer (RTX 20 series and up) | cuda 13.3 | `audio-v0.9.6-bin-windows-x64-cuda13.3.zip` + `audio-v0.9.6-cudart-windows-x64-cuda13.3.zip` | 282.5 MB + 575.5 MB |
| Windows x64, NVIDIA, older driver or card | cuda 12.4 | `audio-v0.9.6-bin-windows-x64-cuda12.4.zip` + `audio-v0.9.6-cudart-windows-x64-cuda12.4.zip` | 471.2 MB + 607.3 MB |
| Windows x64, AMD or Intel GPU, or NVIDIA without CUDA | vulkan | `audio-v0.9.6-bin-windows-x64-vulkan.zip` | 87.1 MB |
| Linux x64 (Ubuntu build) | cpu | `audio-v0.9.6-bin-ubuntu-x64-cpu.tar.gz` | 70.0 MB |
| Linux x64 | vulkan | `audio-v0.9.6-bin-ubuntu-x64-vulkan.tar.gz` | 122.3 MB |
| Mac, Apple silicon | metal | `audio-v0.9.6-bin-macos-arm64-metal.tar.gz` | 40.4 MB |
| Mac, Intel | metal | `audio-v0.9.6-bin-macos-x64-metal.tar.gz` | 43.1 MB |

- CUDA 13 limits (compute capability 7.5, driver 580) are from `docs/build/windows.md`. The same page says GTX 10 series cards are not covered by the CUDA 13 package. Limits of the CUDA 12.4 package are not in the docs read.
- Vulkan needs a GPU with a Vulkan 1.1 driver. [docs/build/windows.md]
- Not in the stack: the "portable" builds (broadest CPU compatibility, slower), the `rocm10.0.0-test` builds for AMD (the README calls them test builds), the Linux `cuda12.8-colab` build (made for Colab), the `lib` C-library archives and the server config examples.
- The release has no Linux CUDA build for ordinary machines. A Linux NVIDIA machine uses vulkan or cpu in this stack. **unverified** whether vulkan is fast enough there.

## Models folder and the model manager

- Models go into the project folder, never a global one. The tools take `--models-root <folder>`; the default is `models` relative to the working directory for the command line and beside the executable for the server. Always pass it. [docs/model_manager.md]
- The stack's download route is `hf download` at a pinned commit (see `references/hf-access.md`), not the audio.cpp manager, because the manager reads `main`. The folder layout is the same: `<models-root>/<target_directory>/<file>`, for example `Stable-Audio-3-Small-Music-GGUF/stable-audio-3-small-music-q8_0.gguf`. [model_specs at v0.9.6; docs/model_manager.md]
- The manager also writes a `.audiocpp-package-<id>.json` file. Files placed by `hf download` have none, so a model page may show "Version unknown". **unverified** that audio.cpp then loads the files without complaint.
- `audiocpp_model_manager` is only built when the source is compiled with `-DAUDIOCPP_BUILD_NATIVE_MODEL_MANAGER=ON`. **unverified** whether the prebuilt archives contain it. We do not need it.
- Hugging Face credentials: the manager reads `HF_TOKEN`, then `HUGGING_FACE_HUB_TOKEN`, then the token file. Our flow never sets them. [docs/model_manager.md]

## Rules for the default set

- ACE-Step at Q8_0 runs only in DiT-only mode: `enable_thinking=false` and every `use_cot_*` option false, with BPM, key, time signature and duration set by the specialist. audio.cpp grades ACE-Step `q8_0` "No (planner sampling can fail)" and 16-bit "Pass (drift)". [docs/gguf.md table; docs/models/ace_step.md options]
- The Q8_0 package is `ace_step_turbo_q8_0` (6.19 GB). The BF16 package (10.09 GB) is the one for the planner. It is not in the stack. [Hugging Face tree at the pinned revision]
- Stable Audio 3 Small `q8_0` and 16-bit are both graded "Pass (drift)". [docs/gguf.md]
- Voice Isolator: audio.cpp's GGUF packages come from `Etherll/voice-isolator-GGUF`, which is not an allowed source. The stack uses the package `voice_isolator_safetensors`, which pins the maker's two checkpoint files (`denoiser.safetensors` and `denoiser_realtime.safetensors`, 489 MB together) at the repository root of `inworld/voice-isolator`, so `fetch-stack` places them directly in the models folder (`media/models/sound`). `LICENSE` and `NOTICE` are left out because the Hub gives no SHA-256 for them; whether audio.cpp needs a sub-folder is **unverified**.
- Parakeet-TDT 0.6B v3: the maker repository nvidia/parakeet-tdt-0.6b-v3 (revision 541d1f99c6b0c3cd0b11a95167540bb8edefd82b, read 2026-11-30) holds `model.safetensors` (2,508,311,120 bytes, F32), a `.nemo` file and a q8_0 GGUF made for another runtime (NeMo-Speech.cpp). The stack uses the mirror's converted files because the maker's GGUF is not shown to load in the pinned audio.cpp, the `.nemo` file is pickle-based (not pinned, because of the rule against pickle files), and audio.cpp's own docs at the v0.9.6 tag say it can load the safetensors file, but that has not been run here; it is 2.5 GB at F32 against the mirror's smaller converted files.
- Phonon-2.5: Phonon-2.5 (25 languages) and Phonon-2.5-English exist at FermionResearch/Phonon-2.5 (revision 2af4bb8ccceb66a8ce06c4081bb968f1802c1e58, read 2026-11-30), in the maker's own formats (`.fsq` and `.bps.tar.zst`) that the pinned runtime has no model spec for. They are held until the runtime or the mirror supports them. Adding 2.5 would change which model the language pick chooses. audio.cpp v0.9.6 (2026-11-21) is the newest of 27 releases (GitHub API, all pages, read 2026-11-30). Its main branch at head dbbf1c35e602426c2a6809e6c0d21ebfc1975410 (2026-11-30) has no Phonon-2.5 model spec; the "Phonon 40M" packages added there belong to a different model, Gradium Phonon, a text-to-speech model.
- Phonon-2 NOTICE file: at FermionResearch/Phonon-2 revision 3e6ab3a81d73b4d424ff34cc72535deb606378ef the NOTICE file says the training audio includes CHiME-6, "distributed under the Creative Commons Attribution-ShareAlike 4.0 International licence (CC-BY-SA-4.0)", and SPGISpeech, "used under Kensho's public terms". The same text is in Phonon-2.5 at revision 2af4bb8ccceb66a8ce06c4081bb968f1802c1e58. Both were read 2026-11-30.
- The [VoxCPM2 card](../models/voxcpm2.md) says when to pick it over Kokoro, what a person has heard, and how to keep one speaker over several lines.
- Speech that must be acted: see [How to direct a voice](../../../audio-generation/references/directed-speech.md). Qwen3-TTS 1.7B VoiceDesign, Qwen3-TTS 1.7B Base and dots.tts SOAR ran with their bf16 files on audio.cpp 0.9.4, not on the pinned v0.9.6. VoiceDesign takes a written direction. Base and dots.tts need a voice sample and its exact words, so `options` never picks them; fetch them by their entry id.
- Kartoffel-TinyVoca Small (`SebastianBodza/Kartoffel-TinyVoca-Small`, German speech, 25 MB, CC-BY-4.0, read 2026-12-25) is not offered: it runs only in its own Python code. The `tiny_voca` family in audio.cpp is a different, English-only model, at v0.9.6 and on `main`. Look again when audio.cpp supports it.
- Qwen3-ASR comes in two sizes; the section "Qwen3-ASR, the 0.6B and 1.7B sizes" below says how the triage chooses between them.
- The [Voice Isolator card](../models/voice-isolator.md) describes checkpoint modes, streaming latency and the listening hand-off.
- The ACE-Step XL packages come from `CaptainArni/audio.cpp-gguf`: not allowed, left out.
- The [Rakkase card](rakkase.md) documents a separate ACE-Step 1.5 Turbo runtime and why the triage does not offer it.

## Qwen3-ASR, the 0.6B and 1.7B sizes

Qwen3-ASR turns speech into text in 30 languages. The sound stack offers two sizes, both through audio.cpp, both Apache-2.0. The language list and the note about Chinese dialects are the same for both.

### The two sizes

| Model | Maker repository | Files in the stack | Memory needed (GiB) |
|---|---|---|---|
| Qwen3-ASR 0.6B | Qwen/Qwen3-ASR-0.6B (revision 5eb144179a02acc5e5ba31e748d22b0cf3e303b0, unchanged on 2026-11-30) | 16-bit 1.88 GB, Q8_0 1.15 GB | 3.19 and 2.34 |
| Qwen3-ASR 1.7B | Qwen/Qwen3-ASR-1.7B (revision 7278e1e70fe206f11671096ffdd38061171dd6e5, read 2026-11-30, ungated, safetensors shards) | 16-bit 4.09 GB, Q8_0 2.47 GB | 5.76 and 3.88 |

Memory needed is the file size x 1.25 + 1 GiB (see [fit rules](../fit-rules.md)). The files come from the mirror `audio-cpp/audio.cpp-gguf` at revision 260c7cdefe0c7508190235869deae079782dd5e4 (read 2026-11-30).

### Which one the triage picks

- The language pick comes first, where it fits. Phonon-2 is the pick for English or when no language is given, for both company and personal requests, with an upstream training data note on the option card and stack page. Parakeet-TDT 0.6B v3 is picked for the 25 European languages it covers, and Qwen3-ASR for every other language in the list.
- Inside Qwen3-ASR the 1.7B model is tried first, but only where it fits on a graphics card or the Apple chip. On a machine that would run it only on the processor, the 0.6B model is picked as before. The stack marks this with the entry flag `goodFitOnly`.
- Worked on the fixture machines: a 4 GB NVIDIA card runs the 1.7B Q8_0 file (3.88 of 4 GiB); 8 GB and 24 GB NVIDIA cards, a 16 GB Apple silicon Mac (10.4 GiB available) and an 8 GB AMD card through Vulkan run the 1.7B 16-bit file; a 16 GB machine without a graphics card keeps the 0.6B Q8_0 file on the processor.
- The 1.7B Q8_0 file ran on 2026-12-26 on audio.cpp 0.9.4 (Windows, a 16 GB NVIDIA card) and 0.9.9 (processor), not on the pinned v0.9.6, so the route stays unverified. On the card it took about 3.7 GB there and 0.9 GB of memory; on the processor 4 GB of memory. The 0.6B size has not run.
- In 405 one-take transcriptions it found real dropped endings and heard whispers. It often wrote an invented product name differently ("Luma" for "Lumo"), and numbers in other signs. Such a difference needs an ear, not a new take.

### Repackaged copies are not newer versions

Qwen/Qwen3-ASR-0.6B-hf and Qwen/Qwen3-ASR-1.7B-hf are repackagings of the same models for the Transformers library, not newer versions (read 2026-11-30). The mirror's 0.6B file was built from Qwen/Qwen3-ASR-0.6B (revision 5eb144179a02acc5e5ba31e748d22b0cf3e303b0, unchanged on 2026-11-30). The mirror's own card names Qwen/Qwen3-ASR-1.7B-hf as the base of its 1.7B file (read 2026-11-30). The stack names Qwen/Qwen3-ASR-1.7B as the maker and takes the licence from that repository's card.

### Qwen3 Forced Aligner 0.6B, the time of each word

- It gets the recording and the exact words and gives the start and end of each word (task `align`, route `POST /v1/audio/alignments`; fields `file`, `model`, `text`, `language`). `language` is required.
- It times any text without a warning, also words that nobody said, and its `confidence` is always 0. Check the words first: `speech-words.mjs` of the Skill `audio-generation` does both steps.
- Times come in steps of 0.08 s. Against the sound of 120 English takes, a line start was 0.01 s early in the middle case, and 88 % were within 0.1 s.
- The maker lists 11 languages: Chinese, English, Cantonese, French, German, Italian, Japanese, Korean, Portuguese, Russian and Spanish. Turkish is not one of them, but 18 Turkish clips worked. German has not run here.
- It worked up to 115 s and refused 116 s, although the maker says five minutes.
- The Q8_0 file ran on 0.9.4 (card: about 1.7 GB, 4.6 GB for 115 s) and 0.9.9 (processor), not on the pinned v0.9.6.

## Release cadence

- Releases seen: v0.9.2 (2026-10-19, tag `v0.9.2-drama3-base-small`), v0.9.3 (2026-10-26), v0.9.4 (2026-11-05), v0.9.5 (2026-11-14), v0.9.6 (2026-11-21). That is about one release a week to ten days. [GitHub releases API]
- The `main` branch moved on after the tag (a commit on 2026-11-29T21:36Z). The project is pre-1.0. Review the pin monthly (tested-pins policy); each bump needs a check of the options we use (`enable_thinking`, `use_cot_*`, `--metrics`, `--models-root`).

## Risks

- Pre-1.0 and fast moving. Option names and package ids can change between tags.
- One maintainer. The tag is unsigned.
- Disk: the Windows CUDA builds with their runtime archive are about 0.86 to 1.08 GB before models.
- The Stable Audio models are gated at the maker. We use the ungated `audio-cpp/audio.cpp-gguf` copy, which is allowed for sound. If that copy disappears, `references/hf-access.md` has the sign-in route.
- Licence of Stable Audio 3: conditional (revenue limit, credit line, registration). The Stability AI Community License text was read at the pinned Small revisions on 2026-12-13, after the maintainer accepted the gated terms: the USD 1,000,000 limit, registration of commercial use and the "Powered by Stability AI" line.

## Unverified

- VoxCPM2 (bf16 and q8_0) is the only audio.cpp entry of this stack that has been run on the pinned v0.9.6: on one 16 GB NVIDIA card under Windows, 2026-12-25. Every other route is "unverified on <machine class>" until a pilot runs it (O9).
- Speed on CPU, CUDA and Vulkan is not measured for Stable Audio, ACE-Step, Kokoro, Phonon-2, Parakeet-TDT 0.6B v3 and Qwen3-ASR 0.6B. Voice Isolator: audio.cpp claims a real-time factor of 0.60 to 0.83 on offline clips on one 16-thread Ryzen 9 9950X3D (docs/models/voice_isolator.md, not run by us).
- Whether the Windows CUDA archive works without the separate `cudart` archive. The cuda13.3 archive does not hold the CUDA DLLs; the run of 2026-12-25 had both archives unpacked into one folder.
- Whether the prebuilt archives contain `audiocpp_model_manager`. The Windows cuda13.3 archive does not.
- Whether hand-placed files (from `hf download`) load as well as manager-installed ones. VoxCPM2 did.
- Whether the licence summary in `docs/model_licenses.md` for Stable Audio 3 matches the licence text (gated).
- Memory use per model. The fit rules are a heuristic.
