# Sound: which model file format to load, and when

Sound thread, 2026-11-29. This is the sound section for the shared rule `skill-gap-research/format-selection-rule.md`, which the image thread is drafting. Facts come from audio.cpp v0.9.6 (`model_specs/*.json`, `docs/gguf.md`, `docs/models/ace_step.md`), the `audio-cpp/audio.cpp-gguf` file list, and Rakkase `97c3a9c`. Research only: nothing was run.

## The short rule

GGUF is the default for sound, because audio.cpp, our Option A engine, is a ggml runtime like llama.cpp. Safetensors is used in only three cases: no allowed GGUF exists, the mirror is gone, or the low-VRAM Rakkase route applies. Pickle files (`.bin`, `.pt`, `.ckpt`) are never loaded.

## Decision order (the subagent applies it per model, top to bottom)

| # | Case | Load | Engine | Why |
|---|---|---|---|---|
| 1 | Normal case: an allowed GGUF exists in `audio-cpp/audio.cpp-gguf` | **GGUF**, at the highest precision that fits (step 2) | audio.cpp | One file, smaller, runs on CPU, Apple silicon and small GPUs; it is what audio.cpp tests |
| 2 | Pick the precision | GPU or Apple memory fits the 16-bit file (fit rule: file × 1.25 + 1 GiB) → **BF16/F16 GGUF**. Otherwise **Q8_0**. Tiny models (under about 0.5 GB, such as the Voice Isolator and Kokoro) → **F32/BF16**, since saving space gains nothing. Never below Q4. The sound repo mostly offers Q8_0, F16, BF16 and F32, so Q8_0 is the usual floor | audio.cpp | 16-bit is audio.cpp's reference quality ("Pass (drift)" in `docs/gguf.md`); Q8_0 is the practical size for CPU and limited memory |
| 3 | **Exception: ACE-Step at Q8_0** | Q8_0 GGUF **only in DiT-only mode** (`enable_thinking=false`, all `use_cot_*` false; the subagent sets BPM, key, time signature and duration itself). If the planner is wanted, the **BF16 GGUF** (10.09 GB) must fit, otherwise the planner is skipped | audio.cpp | audio.cpp grades ACE-Step q8_0 "No (planner sampling can fail)": a fully quantised planner can return an unrelated song |
| 4 | No allowed GGUF: the only GGUF is from an uploader not on the list | the **maker's safetensors**, through audio.cpp's own safetensors package | audio.cpp | Voice Isolator: the Etherll GGUF is not allowed, so `voice_isolator_safetensors` loads `inworld/voice-isolator` @ `9b0285b` (ungated) |
| 5 | The allowed mirror disappeared, became gated or changed its files | the **maker's safetensors** (gated), after the Hugging Face sign-in flow | audio.cpp | Stable Audio 3 Small: `stable_audio_3_small_music_safetensors` / `_sfx_safetensors` from `stabilityai/…` (gated `auto`). Larger download; the user sees new figures |
| 6 | Windows + NVIDIA GPU with 4 to 7 GB, vocal music needed | the **maker's safetensors**, quantised to int8 at load time | Rakkase (PyTorch) | audio.cpp always loads ACE-Step's planner onto the GPU (about 7 GiB estimated), so it does not fit. Rakkase skips the planner and runs the decoder in int8 (2.65 GB VRAM peak, measured by its author) |
| 7 | Any file only offered as pickle (`.bin`, `.pt`, `.ckpt`) | **not loaded** | — | Pickle can run code when loaded. audio.cpp's own converter turns such files into GGUF or safetensors; that is a maintainer step, not a user download |

## Not model files

music-skill and sfx-skill (Option C) use sound banks (SF2/SF3, WAV) and no AI model, so this rule does not apply to them.

## What the user sees

Never the format name. Option A shows the download size and setup time of whatever this rule picked. If case 5 or 6 changes the size, the option text shows the new figure, plus the "needs a step first" line for a sign-in.
