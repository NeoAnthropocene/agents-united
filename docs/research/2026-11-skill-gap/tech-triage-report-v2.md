# Creative tech triage: version 2 (sound, image, video, 3D)

This version follows your answers of 2026-11-27. Version 1, [sound-stack-triage-report.md](sound-stack-triage-report.md), still holds the inventory of what already exists and the evaluation of the two owoevan repos. This file only repeats what has changed.

Research only. Repository `NeoAnthropocene/agents-united` `dev` at `652cdea`; re-checked 2026-11-27 and unchanged. Outside sources read on 2026-11-27:

- `0xShug0/audio.cpp`, cloned at `f4e28c7` (v0.9.6).
- The Hugging Face repo `audio-cpp/audio.cpp-gguf`, its full file list.
- `inworld/voice-isolator`, `Etherll/voice-isolator-GGUF`, the Hugging Face Hub "Hardware" docs and `heygen-com/hyperframes`.

Nothing was installed, committed or pushed.

**Verified** means I read it in source or in a file listing. **Claimed** means a README, a model card or a third-party page says it.

> **How the Hugging Face data was read.** This research container cannot reach `huggingface.co`, because its network proxy refuses the host. I read the pages and the public file-list API through Firecrawl instead. An agent running on your own computer would normally reach Hugging Face directly.

## What you decided, and what changes

| Your answer | What it changes in the design |
|---|---|
| One triage Skill for sound, image, video and 3D, with a detailed list of stacks and capacity needs in `references/` to compare with the System Specs sheet | The Skill is generic from day one. Each modality gets a stack file with machine-readable capacity needs. The sound file is filled first; image, video and 3D start with what the repo already has, plus marked research gaps. |
| Keep the sound designer's own machine check as a **fallback**: when the sheet lacks something, the specialist measures it and asks the lead to update the sheet | The probe moves into the shared Skill as `probe-extra.mjs`. It measures only the fields the sheet lacks, writes an **addendum**, and raises a `specs-update` request to the lead. The lead owns the merge. |
| CPU-only machines: local creation is normally the default, with honest consequences about speed | Machines with no dedicated GPU get a local recommendation when one fits. Every local option states a speed class. Where nobody has measured it, the option says so and offers a 5-second test after setup. |
| audio.cpp plus the audio.cpp-gguf models, with Hugging Face hardware fit and quantization, so the subagent picks the model itself | audio.cpp becomes the runtime for "open-source models" on sound. The Skill reproduces Hugging Face's fit check **locally**, from public file sizes and the sheet, without a Hugging Face login. The subagent chooses the model and its quantization. You see only the option. |
| Your four user-facing options | The question always uses your A to D shape. The model choice stays inside the subagent's working notes and its route record. |
| Voice isolator knowledge | A reference card for the Sound Designer: when to use it, its limits, its two runtimes, and its memory and speed. |
| *(second round)* music-skill and sfx-skill belong under Option C | They are listed as external Skills in the sound stack file. |
| *(second round)* Setup times assume **100 Mbit/s**, and say so | Every setup figure carries the assumption in its own text, for example "about 8 minutes on a 100 Mbit/s connection". |
| *(second round)* Offer models that are free only under a revenue limit, with a short heads-up | Conditional-licence models stay in the selection. The option text adds a few words naming the condition and its consequence. |
| *(second round)* Downloaded models live **inside the project folder** | audio.cpp's `--models-root` points to the project's own models folder, which is kept out of git. |
| *(second round)* The specialist may run the 5-second test | Step 7 of the procedure is allowed, with no extra question. |

---

## 1. The Skill: `creative-tech-triage`

**Purpose:**
1. Read the System Specs sheet, and fill gaps with a fallback probe.
2. Match each creative need against a catalogue of stacks with stated capacity needs.
3. Pick the best concrete setup per option (models, quantization, external Skills, connected servers).
4. Return your four plain-language options, ready for the lead to ask.

**Target Bundles:** `digital-agency` and `full`.
- **Loaded by:** the Sound Designer (first), the Creative Designer (images), the Motion Designer (video) and the 3D Designer.
- **The lead loads it for:** its "asking" reference.
- **Why one Skill:** all four roles face the same choice, between local open models, a connected service, external Skills, or the model writing code itself. The image role already carries a one-off version (the lead's Photographs question plus `image-generation/scripts/call-check.mjs`). One shared method avoids four diverging copies.

### Layout

```
creative-tech-triage/
  SKILL.md                      ≤ 90 lines (bundle layout rule, ADR 0040 amendment)
  references/
    method.md                   the procedure below, step by step
    fit-rules.md                how a stack is judged against the sheet (memory, disk, CPU, GPU, tools)
    hf-hardware-fit.md          reading Hugging Face file sizes and quantization; reproducing the
                                "Hardware compatibility" panel locally
    asking.md                   the A–D options, the five consequence fields, the host tools
    stacks/
      sound.json  + sound.md    filled: audio.cpp models, external Skills, MCPs, native helpers
      image.json  + image.md    from the repo: image-gen MCP prices, Jamileh's own route; local open models = gap
      video.json  + video.md    from the repo: Higgsfield, Kling, Remotion, native motion; HyperFrames added
      3d.json     + 3d.md       from the repo: Three.js scene production; generative 3D = gap
    runtimes/
      audio-cpp.md              backends, prebuilt binaries, model manager, pinned revisions, licences
      hyperframes.md            Option C card (video)
      remotion.md               pointer to remotion-production (licence facts stay there)
    models/
      voice-isolator.md         section 4 of this report
  scripts/
    triage.mjs                  sheet + stack catalogue + connected servers + need → option cards + ask-user block
    hf-fit.mjs                  the snapshotted file list in stacks/*.json + sheet → per-quantization fit;
                                --refresh <repo> re-reads one repo live only when the snapshot is broken
    probe-extra.mjs             fallback probe: only fields missing from the sheet → specs addendum
```

All three scripts are read-only. They install nothing and render nothing. Only `hf-fit.mjs --refresh` goes online, and it sends only model ids to Hugging Face's public API, never anything about the machine.

### The procedure (runs inside the specialist, during planning)

1. **Read the sheet.** Run `system-specs check`. On "changed", ask the lead for a refresh, as today.
2. **Fill gaps with the fallback probe.** If a field the stack catalogue needs is missing from the sheet, run `probe-extra.mjs` for just those fields. Typical gaps:
   - free memory;
   - CPU features (AVX2, AVX512-BF16, NEON);
   - integrated or dedicated GPU, and Apple unified memory;
   - which GPU backends exist (CUDA, Vulkan, Metal, ROCm);
   - FluidSynth, and a Chromium for headless rendering.

   The probe writes `media/specs/specs-addendum.json` and raises a `specs-update` request to the lead under "Requests for the lead". The specialist goes on using its own measured values, marked *measured by specialist, pending sheet update*. It never edits the sheet.
3. **Filter the catalogue.** Keep stacks that do the task (music, SFX, speech, isolation; image; video; 3D) in the needed language, then drop licences that do not fit the job's commercial use. Commercial use is either taken from the brief, or asked.
4. **Fit each remaining stack** (the rules in section 2). Each gets a verdict: fits, fits but slow, or does not fit, plus the numbers it rests on.
5. **Choose inside each option.** Pick one model and quantization per need for A, one Skill set for C, the connected server for B, and the native route for D.
6. **Write the four option cards** and an `ask-user` block (section 3).
7. **After the user chooses and approves setup,** for Option A, run a short smoke test (allowed by your decision, no extra question). One cold 5-second clip is not a reliable speed reading, so the test runs in one audio.cpp session with `--request-sequence <json> --metrics`:
   - a 5-second warm-up clip, whose time is recorded as the one-off load and start-up cost and left out of the speed figure (audio.cpp's own docs say model loading sits outside the timed inference and to "use a warm request when comparing inference speed");
   - then a 5-second and a 10-second clip, timed. audio.cpp reports the real-time factor (RTF: generation time divided by audio length) for each.
   - If the 10-second RTF is clearly higher than the 5-second one, the model slows down with length (common for diffusion and attention models), and the projection uses the higher figure plus that growth.
   - Projection: job audio length × RTF, given as a range (×1 to ×1.5) to allow for a laptop slowing down as it heats up over minutes. The test costs about 20 seconds of audio in total, so one to a few minutes on a slow CPU.
   - Record the measured RTF and projection. If it is much slower than the card said, return to the lead before full production.

### Fallback probe and the lead's merge

You said the specialist should measure what the sheet lacks and ask the lead to update the sheet. This needs a small change in `system-specs`: today it **rejects a hand-edited sheet** (`sheet-format.md`: "a hand-edited sheet is rejected and collected again"). Two ways to make the merge legal:

- **(a) Grow the sheet** so it collects these fields itself: free memory, CPU flags, integrated GPU and unified memory, GPU backends, and FluidSynth and Chromium in its tool list. The fallback then fires rarely.
- **(b) Let `collect` accept an addendum** (`collect --refresh --addendum media/specs/specs-addendum.json`) and record each field's source as *specialist probe*. The fingerprint and validity rules then cover the merged sheet.

I recommend both. (a) covers the common fields, and (b) keeps the door open for the next role's needs. This replaces Candidate B of version 1: the sound probe is not retired, it becomes the shared fallback.

---

## 2. How the subagent picks models by itself

### What Hugging Face's "Hardware compatibility" panel is

From the Hub docs, read 2026-11-27 (verified):
- The panel appears on model pages with GGUF or MLX files. It "estimates whether each quantization will run on your saved hardware".
- It needs a **logged-in user who has saved their hardware** (type, model, memory in GB, number of units).
- **Saved hardware is public by default.** The API returns it as `hardwareItems` from `/api/users/{username}/overview`.
- Without a login, the panel only offers "Log In to add your hardware" (seen on `Etherll/voice-isolator-GGUF`).

So the Skill should **not** use the panel: that would mean signing in to Hugging Face as you and publishing your machine's details. It should **reproduce the same estimate locally**:

1. Get each file's size and quantization from the public file-list API. This needs no login. Example: `https://huggingface.co/api/models/audio-cpp/audio.cpp-gguf/tree/main?recursive=true`. It returns each file's `path`, `size` and `lfs.oid`, a SHA-256 the install can verify. Verified, read through Firecrawl.
   - **Snapshot first, live only on breakage** (your decision, 2026-11-28). The specialist works from the sizes, revisions and SHA-256 values the maintainer snapshotted into `stacks/*.json`. It re-reads a repo live only when the snapshot is broken:
     - a download link answers 404 or similar;
     - the pinned revision is gone;
     - a downloaded file's size or SHA-256 does not match;
     - the model manager names a package the snapshot lacks.

     A live refresh changes only that repo's entries in the specialist's own record, never the shipped catalogue. It is reported to the lead, so the maintainer can update the snapshot.
2. Compare with the sheet. The rule goes in `fit-rules.md`. The constants are a starting heuristic to tune after the first smoke tests:
   - **Memory needed** = model file size × 1.25, plus 1 GiB for the runtime.
   - **Memory available:**
     - with a dedicated GPU and a backend audio.cpp supports: that GPU's VRAM;
     - with no dedicated GPU (CPU only): system RAM minus 4 GiB for the OS and the agent;
     - on Apple silicon: 65% of unified memory for the Metal backend (your decision, 2026-11-28). This is the common working figure, not measured here; the smoke test confirms it.
   - **Disk needed** = sum of the downloaded files × 1.2.
   - **Precision choice:** take the highest precision that fits. On CPU prefer Q8_0. audio.cpp's own report says Q8 packages run up to 1.53× faster with 37% lower peak VRAM than 16-bit (claimed, `docs/reports/gguf_q8_performance.md`). Never pick below Q4.
3. Pin the choice: repository, **revision**, file and SHA-256. audio.cpp's own `model_specs/*.json` already pins a Hugging Face repository and revision per package. For example, `voice_isolator` pins `Etherll/voice-isolator-GGUF@488f02f8…` (verified).

### What the audio.cpp catalogue gives the Skill

`model_specs/` holds **154 JSON files**, one per model family (verified). Each declares:
- the family's tasks (music, SFX, TTS, s2s and others), languages and modes (offline or streaming);
- its packages, with precision, file names and download source.

File sizes are not in these files; they come from the Hugging Face file list. Together they are a machine-readable catalogue the triage can read without scraping READMEs.

The Hugging Face repo `audio-cpp/audio.cpp-gguf` holds **282 GGUF files in 120 folders, 869 GB in total** (verified from the file list):
- Quantization mix: Q8_0 101, F16 50, F32 46, BF16 39, Q4_K 11, others 35.
- Sizes: median 1.36 GB. 116 files are under 1 GB, 90 are 1 to 4 GB, 55 are 4 to 10 GB, and 21 are over 10 GB.

### A worked selection for sound, on the example machine from `system-capability.md`

The machine: 16 threads, 15.7 GiB RAM, no dedicated GPU, 461 GiB free. The need: music, sound effects and voice clean-up, for commercial use. Sizes are verified from the file list; licences are from audio.cpp's `docs/model_licenses.md` (verified as written there, and claimed upstream).

| Need | Candidate (audio.cpp family, package) | File | Licence, commercial use | Fit on this machine | Pick |
|---|---|---|---|---|---|
| Music | Stable Audio 3 Small Music, Q8_0 | 1.68 GB | Stability AI Community: **conditional** (under USD 1M yearly revenue, register, show "Powered by Stability AI") | fits; CPU speed **not measured** | yes, if the condition is acceptable |
| Music, with lyrics | ACE-Step 1.5 Turbo, Q8_0 | 6.19 GB | MIT: yes | fits (about 8.2 GiB needed against about 11.7 available); slow on CPU expected | alternative when vocals are needed |
| Music | YuE2-3B | n/a | CC-BY-NC-4.0: **no** | n/a | excluded |
| Sound effects | Stable Audio 3 Small SFX, Q8_0 | 1.68 GB | conditional, as above | fits; CPU speed not measured | yes, if the condition is acceptable |
| Sound effects | MOSS-SoundEffect v2, Q8_0 | 4.00 GB | **not in the licence table**: check upstream | fits | only after a licence check |
| Sound effects | ControlFoley large, Q8_0 | 12.56 GB | CC-BY-NC-4.0: no | does not fit well | excluded |
| Voice clean-up | Voice Isolator v1 (offline or realtime), F32 | about 0.23 to 0.26 GB | Apache-2.0: yes | fits; measured below real time on a 16-thread desktop CPU | yes |
| Narration, if needed | Kokoro 82M, Q8_0 | 0.19 GB | Apache-2.0: yes | fits | when speech is in scope |

What the user would see for Option A: **about 3.6 GB to download** (Stable Audio Small Music and SFX plus the isolator) **and about 8 minutes of setup on a 100 Mbit/s connection**.

The setup rule, in `fit-rules.md`, always states its assumption:
- **Download minutes** = GB × 8 ÷ 100 Mbit/s ÷ 60, which is about 1.3 minutes per GB.
- **Fixed setup:** about 3 minutes for a prebuilt audio.cpp binary and its model manager.
- 3.6 GB therefore gives about 5 + 3 = 8 minutes. A slower connection takes proportionally longer, and the text says so. It runs on the CPU: expect a few minutes per clip, and the first 5-second test will show the real speed.

**Honest about speed.** audio.cpp publishes CPU timings for only a few families. The voice isolator is measured: real-time factor 0.6 to 0.83 on a 16-thread Ryzen 9 9950X3D (claimed, marked "historical"). For most music and SFX models nobody has measured CPU speed. So the card says "not measured, likely slow", and the smoke test is the evidence.

---

### Low-VRAM GPU machines (4 to 7 GB): the Rakkase check (2026-11-28)

You asked whether [alexturkey/rakkase](https://github.com/alexturkey/rakkase) (MIT, commit `97c3a9c`, 27 Nov 2026) can serve low-VRAM GPUs through audio.cpp.

**Same model, different engine.** Rakkase runs **ACE-Step 1.5 Turbo** (MIT, commercial use allowed per the model card) with the Qwen3-Embedding-0.6B text encoder (Apache-2.0). That is the model already in the table above, and audio.cpp supports it (`model_specs/ace_step.json`). Rakkase fits it onto a 4 GB GTX 1050 Ti with PyTorch-specific tricks, not with a different model:
- the 1.7B planner language model is **left out entirely** (not even downloaded);
- the DiT decoder runs in int8 with fp32 compute, with streaming loading.

Measured by its author on one machine (Windows 10, GTX 1050 Ti 4 GB, 16 GB RAM): VRAM peak 2.65 GB, RAM peak 7.7 GB, about 2 minutes of model loading, then 0.6 to 0.8 × the track length. A 360-second track spilled past 4 GB into shared memory and ran about 4 times slower. Claimed, one machine (`docs/OLCUMLER.md`).

**What audio.cpp does with the same model** (verified by reading the code and docs; not run here):
- audio.cpp has the same "DiT only" mode: `enable_thinking=false` with all `use_cot_*` switches off skips the planner when generating (`src/models/ace_step/session.cpp`, lines 337 to 341). Its own memory report measures Turbo Q8 this way: **0.85 GiB extra VRAM** for a warm 5-second clip, on top of the loaded weights (`docs/reports/ace_step_graph_memory.md`, RTX 3090).
- But `prepare()` **always loads the planner LM** into the session (`session.cpp` line 275), and only the Metal backend frees it afterwards. There is no per-component CPU offload for ACE-Step. So the loaded weights are about the whole GGUF file: **about 5.8 GiB** for Turbo Q8_0.
- Estimate: 5.8 + 0.85 + about 0.3 GiB of CUDA context, so **about 7 GiB**. That needs an 8 GB card for short clips (our conservative fit rule asks for 8.2 GiB). **It does not fit a 4 or 6 GB card.** An estimate from the code, not a measurement.
- Older cards are reachable: the Windows CUDA 12.4 prebuilt includes Pascal (`61-virtual`), Linux prebuilts start at Turing (sm_75), and the Windows Vulkan portable build runs on any Vulkan GPU. Memory is the blocker, not the card.

**Side finding that affects our current pick.** audio.cpp grades ACE-Step at q8_0 **"No (planner sampling can fail)"** (`docs/gguf.md`): the fully quantised planner can return an unrelated song at a fixed seed. Our table picks Turbo Q8_0. So the design's `fit-rules.md` should always run ACE-Step Q8_0 in DiT-only mode, with the subagent setting BPM, key, time signature and duration itself (as Rakkase does). It should use the BF16 file (10.09 GB) only when the planner is wanted.

**What this means for a low-VRAM GPU machine (4 to 7 GB):**

| Route | Works? | Consequences |
|---|---|---|
| audio.cpp ACE-Step on the GPU | No, does not fit (estimate) | dropped, reason in the notes |
| audio.cpp ACE-Step on the CPU (about 8.2 GiB free RAM) | Yes | slow, not measured; the smoke test decides |
| audio.cpp Stable Audio 3 Small, Voice Isolator, Kokoro on the GPU | Likely yes (1.68 GB or less each) | as in the main table |
| **Rakkase as a separate runtime** (Windows + NVIDIA 4 GB or more only) | Yes, measured on one GTX 1050 Ti | about 23 GB of disk (models 6.4 GB, the rest is PyTorch); about 32 minutes of setup measured with models copied locally, so a real download takes longer; git, uv and Python must be installed first (machine-wide, so the follow-up rule applies); everything else stays in one project folder; no macOS or Linux; one author, one machine, docs mostly in Turkish |

**Your decision (2026-11-29): Rakkase is added** as an Option A route for **Windows + NVIDIA cards with 4 to 7 GB** when vocal music is needed. The design gets:
- a runtime card `references/runtimes/rakkase.md`: what it installs, the 23 GB disk need, its `kur.cmd -Kuru` dry run (prints the plan, writes nothing), `python rakkase.py test` as the smoke test, and the plan-file fields the specialist writes;
- an entry in `stacks/sound.json` with `requires: {os: windows, gpuVendor: nvidia, vramGiB: [4, 7.9]}`, so the triage offers it only on those machines;
- the user sees it as Option A with its own figures, for example "About 6.4 GB of models and about 17 GB of Python tools to download; roughly 35 to 45 minutes of setup (assuming 100 Mbit/s). Needs git, uv and Python installed first."
- git, uv and Python go through the machine-wide follow-up rule (winget commands, no password needed);
- Rakkase's commit and its model revision `19671f4` join the tested-pins list.

**Upstream route.** A small audio.cpp change would close the gap: skip `ensure_planner()` in `prepare()` when no request will use the planner. Worth suggesting to the audio.cpp maintainers; this project does not open issues.

### Speech recognition (2026-11-29)

You asked whether we have a local speech recognition model, and whether Phonon-2 and Parakeet Redux work with audio.cpp. The sound list had none until now. audio.cpp supports about 45 speech recognition families (v0.9.6, and still true on the latest `dev` commit `4dd866b`, 29 Nov).

**Why the Sound Designer needs it:**
- captions and subtitles with word timings for video;
- timing music and effects to narration;
- checking that generated narration (Kokoro) says the script, by transcribing it back.

| Model | Works with audio.cpp? | Languages | File (from `audio-cpp/audio.cpp-gguf`, ungated) | Licence | Pick |
|---|---|---|---|---|---|
| **Phonon-2** (`FermionResearch/Phonon-2`) | **Yes**, family `phonon2_asr` (status "community"); offline and streaming, word timestamps, hotwords | English only | Q8 1.18 GB, F16 1.30 GB | CC-BY-4.0: yes; keep the upstream NOTICE and credit | **English default** |
| **Parakeet-TDT 0.6B v3** (`nvidia/parakeet-tdt-0.6b-v3`), the model Parakeet Redux is built from | **Yes**, family `parakeet_tdt` (community); offline, long-form and streaming, automatic language detection | 25 European languages | Q8_0 0.92 GB, F16 1.26 GB | CC-BY-4.0: yes | **Multilingual default** |
| **Parakeet Redux** (`moondream/parakeet-redux`) | **No.** Its encoder is stored as packed ternary weights (`model.safetensors` 178 MB plus `ternary.json`), which only Moondream's Photon engine (Python package) and community WebGPU/WASM demos read. audio.cpp has no reader for it, and no GGUF exists | 25, same as above | 178 MB | CC-BY-4.0 | not added; watch item |
| Qwen3-ASR 0.6B (`Qwen/Qwen3-ASR-0.6B`) | Yes, family `qwen3_asr` ("supported") | 30 languages plus Chinese dialects (includes Turkish, Arabic, Hindi, Japanese, Korean) | Q8_0 1.15 GB | Apache-2.0: yes | fallback for languages Parakeet lacks |

Notes:
- **Phonon-2's GGUF is larger than its original.** Fermion ships a compact five-value format for Apple's MLX. audio.cpp rebuilds it exactly into dense weights, so the download is 1.18 GB, and the audio.cpp docs warn that download size is not a memory estimate. Accuracy is kept; Fermion's small size is not.
- **The same would happen to Parakeet Redux** if audio.cpp ever adds a converter. Redux's speed comes from Photon's kernels that compute directly on ternary weights (claimed 38 s of audio per second on an M2 CPU). A dense conversion would lose that and become about the size of the base Parakeet above. Moondream itself reports Redux makes more mistakes in background noise (9.04% versus 6.72% word error rate for the original).
- **Precision follows the format rule:** Q8_0 on CPU (audio.cpp measured Q8 matmuls 1.79× faster with no change in aggregate word error rate); F16 when it fits a GPU.
- **Fit:** all three picks need under 3 GiB, so they fit every machine class, including CPU-only laptops. Speech recognition runs much faster than real time on most hardware, but nobody has measured these three on CPU in audio.cpp; the smoke test applies.
- **Getting Redux anyway** would mean adding Moondream's Photon as a separate Option A runtime, the way Rakkase was added. I don't recommend it now, because audio.cpp's base Parakeet covers the same 25 languages with better accuracy in noise.

### Downloads: licence first, trusted sources, tested pins (your decisions, 2026-11-29)

These come from your answers to the image report and apply to sound too.

**1. Licence first, then the download.** For a model whose maker gates it behind a licence agreement, the specialist first shows the licence in short (with its link) and gets your yes. Only then does it download, from an ungated mirror. Allowed mirrors: **leejet, city96, unsloth, QuantStack, Comfy-Org**, or the model maker's own repo. A licence yes is recorded in `media/project.json` with the date.

What that means for the sound picks, from audio.cpp's `model_specs/*.json` (verified):

| Pick | Maker's repo | Where audio.cpp downloads it | Gated upstream? | Fits the rule? |
|---|---|---|---|---|
| Stable Audio 3 Small Music and SFX, Q8_0 | `stabilityai/stable-audio-3-small-music`, `-sfx` | `audio-cpp/audio.cpp-gguf`, revision `main` | **yes** (audio.cpp marks them `gated: true`) | licence-first: yes. Mirror: `audio-cpp/audio.cpp-gguf`, allowed by your decision (2026-11-29), pinned to a commit |
| ACE-Step 1.5 Turbo | `ACE-Step/Ace-Step1.5` | `audio-cpp/audio.cpp-gguf`, `main` | no | yes: `audio-cpp` allowed, pinned |
| Kokoro 82M | `hexgrad/Kokoro-82M` | `audio-cpp/audio.cpp-gguf`, `main` | no | yes: `audio-cpp` allowed, pinned |
| Voice Isolator | `inworld/voice-isolator` @ `9b0285b` | GGUF from `Etherll/voice-isolator-GGUF` @ `488f02f`, a one-person conversion | no | **No.** Use audio.cpp's `voice_isolator_safetensors` package, which loads the maker's own files at the pinned revision |
| ACE-Step XL packages | `ACE-Step` | `CaptainArni/audio.cpp-gguf` | no | No. Not among our picks; excluded |
| Rakkase | `ACE-Step/Ace-Step1.5`, `Qwen/Qwen3-Embedding-0.6B` @ `19671f4`, SHA-256 checked | the makers' own repos | no | yes |

`audio-cpp/audio.cpp-gguf` is the audio.cpp project's own GGUF repo, published by the runtime's maintainer. It is not a model maker's repo. Its specs point at `main`, so the stack files must pin a commit themselves.

**2. Tested pins.** audio.cpp joins the shared tested-pins list (`registry/tested-pins.json`, plan in [tested-pins-plan.md](tested-pins-plan.md)), along with:
- the audio.cpp release (v0.9.6, `f4e28c7`) and its asset SHA-256 values;
- every sound model file (repo, **commit revision instead of `main`**, path, bytes, SHA-256). The list points at `stacks/sound.json` instead of copying it;
- music-skill and sfx-skill (Option C) by commit SHA;
- `ffmpeg-static` (npm), and Rakkase by commit.

The agent-factory routine `follow-pins` then follows audio.cpp releases. It collects regression evidence from upstream (CI result, changelog, removed CLI or request options we use such as `enable_thinking`, `use_cot_*` and `--metrics`, and issues naming our families), runs the security controls, and opens a pin-bump pull request for a person to merge. A sound smoke test that fails on the current pin tells the user and suggests reporting it, so a maintainer can hold that pin.

**3. Hugging Face access (shared approach settled 2026-11-29: [hf-sign-in-and-download.md](hf-sign-in-and-download.md)).** All creative roles use one guide, `creative-tech-triage/references/hf-access.md`. The `hf` CLI, run through `uvx --from huggingface_hub==<pin>`, does every step: checks, sign-in, download and checksums. There is no Hugging Face MCP and no `mcp-setup` card. What it means for sound:
- **Mirror first, checked live.** Right before downloading, the specialist runs `hf models info <repo> --revision <sha> --expand gated` and uses the source only if it returns `"gated": false`. Live check on 2026-11-29: `audio-cpp/audio.cpp-gguf`, `ACE-Step/Ace-Step1.5`, `hexgrad/Kokoro-82M` and `inworld/voice-isolator` are ungated; `stabilityai/stable-audio-3-small-music` and `-sfx` are gated (`auto`).
- **The default sound set needs no sign-in.** Stable Audio comes from the ungated `audio-cpp` mirror after you accept its licence in chat (rule 1).
- **Sign-in is only the fallback** if that mirror disappears, becomes gated or changes its files. Then:
  1. you press "Agree and access" on Stability's page;
  2. you create a fine-grained read-only token;
  3. you type `hf auth login` in your own terminal;
  4. the specialist checks with `hf auth whoami` and downloads the maker's safetensors with `hf download --revision <sha> --local-dir <project>/media/models/sound`, then `hf cache verify`.
- **Your token** stays in Hugging Face's own folder. It is never shown in chat, written to the project or passed on a command line.
- **Records.** `media/project.json` records `licenceAccepted` and `hfLogin`.
- **Pins.** `huggingface_hub` joins the tested-pins list as one shared pin.

**4. Which file format to load (your rule, 2026-11-29).** All creative roles follow one shared rule on GGUF versus safetensors, [format-selection-rule.md](format-selection-rule.md), which links sound's cases. Sound's cases are in [format-selection/sound.md](format-selection/sound.md):
- GGUF through audio.cpp by default, at the highest precision that fits (16-bit when memory allows, else Q8_0);
- ACE-Step Q8_0 only in DiT-only mode;
- the maker's safetensors through audio.cpp when no allowed GGUF exists (Voice Isolator) or the mirror is gone (Stable Audio, after sign-in);
- PyTorch safetensors only on the Rakkase route;
- pickle files never.

## 3. What the user sees: your four options

The lead asks one question per modality that is in scope, with the options in your fixed order. Each option's description carries the five consequence fields from version 1 in one or two plain sentences: setup, money, quality and control, privacy, and licence.

| | Option (label the user sees) | What the subagent puts behind it | Main consequences shown |
|---|---|---|---|
| **A** | Use open-source models on this computer | Sound: audio.cpp plus the chosen GGUF models (section 2). Image, video, 3D: local open models from their stack files (research gap today). | Download size, setup minutes, speed class on this machine, free, nothing leaves the computer, licence condition if any |
| **B** | Use a connected service (ElevenLabs, Fish Audio, Higgsfield, Kling, image-gen …) | The servers ToolSearch shows as callable, with a dated price table | Credit or API cost (likely and maximum), which account pays, what is uploaded, commercial licence of the plan |
| **C** | Use external Skills run by your agent | Video: Remotion or HyperFrames. Sound: music-skill and sfx-skill (owoevan). | What gets installed (Skills, Node or Python, FFmpeg, sound banks of about 1 to 12 GB), setup minutes, licence facts (Remotion needs its licence check), free or not |
| **D** | Native coding: everything done by the model | Sound: bundled `synthesize.mjs` and `compose-bed.mjs`. Image: Jamileh's SVG/HTML/CSS route with placeholder briefs. Video: native HTML/SVG/canvas motion. 3D: Three.js scenes. | No download; uses your Claude subscription quota (no token estimate); a rough production time; honest quality limit (sound: tones and simple beds only) |

Rules for the question (in `asking.md`):

- **Which options to show.** Show every option that can work now, **and every option that needs a step first, with that step in brief** (your decision, 2026-11-28). For example, B when no service is connected: "Needs a step first: connect ElevenLabs or Fish Audio with your own key (about 5 minutes, a restart of the session)." Drop only an option that cannot work on this machine at all, for example a local model that does not fit even at Q4, and give the reason in the specialist's notes. `AskUserQuestion` takes 2 to 4 options, which fits A to D exactly.
- **Recommended option (first and marked).** Recommend a local option on a CPU-only machine when one fits, as you asked:
  - A or C for sound, whichever covers the needs. C is usually better for music and SFX that must be editable. A covers speech and clean-up.
  - D when nothing local fits.
  - Recommend B only when you have connected a service and the need is something local cannot do well (for example, a premium voice).
- **Option D shows quota and time, not tokens** (your decision, 2026-11-28). The text says the work uses the subscription quota, without a token or turn estimate, which cannot be made accurately. It adds a rough production time from the size of the job (number of assets and their length), labelled as an estimate.
- **State the speed assumption.** Every setup time is computed at 100 Mbit/s and says so in the option text.
- **Licence heads-up.** When the chosen model's licence is conditional (a revenue limit, a required credit, registration), the option text adds one short sentence naming the condition and what happens above it. A model with a no-commercial-use licence is never offered for commercial work.
- **Mixed needs.** When one option cannot cover every need, its description says which part falls back to D. For example: "Narration with Kokoro; the sound effects are written by the model."
- **No consent by timeout.** An answer that came from a timed-out question (the `askUserQuestionTimeout` setting) is not consent to download or spend.
- **Approval is separate from the answer.** The user's pick is recorded in `media/project.json`. Option A's download and Option B's spending ceiling are approved by that same answer only when the description states the figures. Otherwise the lead asks for the go-ahead with the figures.
- **Live credit balance** (your decision, 2026-11-28). When the connected service's MCP offers a read-only balance or subscription tool, the lead reads it while it prepares the question. Option B's text then shows the balance next to the estimate, for example "About 4,200 credits; you have 18,000 left this month." If the estimate is more than the balance, the option says so and names the top-up step. The balance is shown only in the question and is not written to the sheet or `media/project.json`. If no such tool exists or the call fails, the option shows the plan price table and says the balance could not be read.
- **Machine-wide installs** (your decisions, 2026-11-28). Tools such as FFmpeg and FluidSynth follow five rules:
  1. **Check what is already there first.** The specialist reads the System Specs sheet's `tools` entry for each tool: present, absent or not determined, plus its version. By design the sheet stores no absolute path (`sheet-format.md`: "Never in the sheet: ... any absolute path"), so it cannot hand over the FFmpeg path itself. The specialist finds the actual binary with `audiovisual-review/scripts/ffmpeg.mjs resolve`, which checks an explicit path, `FFMPEG_PATH`, the project's own `ffmpeg-static`, then PATH. When the sheet says "not determined", the fallback probe fills it in and asks the lead to update the sheet.
  2. **Reuse what passes.** An installed tool at a different version is used when its capability check passes (`ffmpeg.mjs verify` for the repo's mix; music-skill's own bootstrap and `studio.py doctor` for its needs, such as the Vorbis encoder for `.ogg` loops). Its version is recorded in `media/project.json`. Nothing is installed in that case.
  3. **Project-local first and recommended.** When a tool is missing or fails its check, the question offers the project-local version first, marked as recommended, with its download size and setup time at 100 Mbit/s. For FFmpeg that is `ffmpeg-static` inside the project (`ffmpeg.mjs plan` already marks it recommended). On Windows, music-skill downloads its pinned FluidSynth (2.7 MB) and FFmpeg (115 MB) into its own runtime folder, so nothing touches the machine. On Linux and macOS music-skill has no project-local FluidSynth, so that one item stays machine-wide.
  4. **Picking an option approves project-local installs only.** If machine-wide items remain, the lead asks one follow-up that lists each of them, with its command, size and setup time.
  5. **The agent never handles a sudo password.** It runs password-free commands itself after the follow-up yes (for example `brew install fluid-synth`). For a command that needs sudo (for example `sudo apt install fluidsynth`), it prints the exact command for the user to run in their own terminal, waits, and then re-runs the capability check.

Example, sound, CPU-only laptop, ElevenLabs connected:

> **Question:** How should the Sound Designer make the music and effects?
>
> **Option A: Use open-source models on this computer (Recommended)**
> - About 3.6 GB to download and about 8 minutes of setup (assuming a 100 Mbit/s connection).
> - Runs on your processor, so expect a few minutes per clip.
> - Free, and nothing leaves your computer.
> - Heads-up: these models are free only while your business earns under USD 1M a year, and need a "Powered by Stability AI" credit. Above that, a paid licence is needed.
>
> **Option B: Use connected ElevenLabs**
> - About 4,200 of your credits, at most about 12,600 with retries. The Starter plan is 30,000 credits a month for $6.
> - Your prompts go to ElevenLabs.
> - Each change means generating again.
>
> **Option C: Use external Skills run by your agent**
> - Installs music-skill and sfx-skill with their sound banks: about 4 GB to download and about 10 minutes of setup (assuming a 100 Mbit/s connection).
> - Every note and layer stays editable.
> - Free.
> - FFmpeg is already on your computer and passed the check, so it is reused. On Linux or macOS, FluidSynth still has to be installed for the whole computer; you'll be asked about that separately.
>
> **Option D: Native coding**
> - Nothing to install.
> - The model writes simple tones and a plain music bed, using your subscription quota.
> - About 10 to 20 minutes of production time for this job (rough estimate).
> - Fine for UI sounds, thin for a soundtrack.

**Hosts.** This is unchanged from version 1:
- **Claude Code:** `AskUserQuestion` is main-agent only, so the specialist returns an `ask-user` request to the lead.
- **Cline and Antigravity:** `ask_question`.
- **Codex:** `request_user_input`, at most 3 questions and experimental; no Codex host package yet.
- **Otherwise:** numbered prose, word for word.

---

## 4. Voice isolator knowledge for the Sound Designer

**What it is:** Inworld Voice Isolator v1, a 48 kHz speech isolation model. It keeps the foreground voice and removes everything else. Its model card is verified.
- **Two checkpoints with one architecture:** `voice-isolator-v1`, offline and best quality, 64M parameters; and `voice-isolator-v1-realtime`, streaming with 20 ms look-ahead, 58M parameters.
- **Licence:** code and weights are Apache-2.0; training datasets are credited in `NOTICE`.

**When the Sound Designer should reach for it**, from the card's own use cases mapped to our pipeline:

1. **Clean supplied or newly recorded narration** before editing. It removes room noise, music bleed, other quieter voices and the late room tail. It keeps the speaker's own breaths, laughs, level and timing. Fits `audio-post-production`; the original stays untouched as the source.
2. **Clean a phone-recorded scratch narration** used for timing approval.
3. **Pull out the background**, since input minus voice gives the residual. Uses: rescue an ambience bed from a location recording, or get a rough backing track from a song. The Inworld CLI writes the background file automatically.
4. **Clean speech before transcription**, so the ASR's proposed word marks are steadier. ASR still only proposes; see `local-models.md`.
5. **Prepare consented voice samples** for a cloning model. Voice consent rules still apply.
6. **Live use** (the realtime checkpoint: calls, streams). Mostly outside the agency's file-based work.

**Limits to state honestly:**
- It is **not a speaker selector.** When two people talk, the louder voice stays, and voices at similar levels are both kept.
- It is **not restoration.** It does not recover lost bandwidth or a clipped recording; restoration is planned for v2.
- Output is **mono 48 kHz**. The realtime checkpoint sees only the last 12 s.
- **Tested hardware:** large NVIDIA GPUs (A100 to B300) and CPU. Smaller GPUs are untested.

**Two ways to run it:**

| Runtime | Install | Hardware use | Notes |
|---|---|---|---|
| Inworld Python package `inworld-voice-isolation` | pip, PyTorch | CUDA, Apple `mps` (PyTorch 2.6+), else CPU | Weights download on first use with checksum check; a `voice-isolate-doctor` command checks the machine (claimed) |
| **audio.cpp**, family `voice_isolator`, GGUF from `Etherll/voice-isolator-GGUF` | prebuilt audio.cpp binary plus `audiocpp_model_manager install voice_isolator_offline_f32` | CPU, CUDA, Vulkan, Metal, WebGPU | No Python. F32 files of 256 MB (offline) and 233 MB (realtime). The package is pinned to revision `488f02f8…` in `model_specs/voice_isolator.json`. |

**Measured by audio.cpp** (historical, claimed, `docs/models/voice_isolator.md`):
- **CPU (Ryzen 9 9950X3D, 16 threads):**
  - offline real-time factor 0.6 to 0.83, so faster than real time;
  - peak RAM 1.0 to 1.1 GB for 300 s offline;
  - streaming 310 to 540 MB.
- **RTX 5090:** real-time factor about 0.02.
- **On a typical laptop CPU,** expect it to run near or slower than real time. The smoke test is the evidence.

**Lighter alternatives already in audio.cpp:** `builtin_audio_utils` covers RNNoise, DeepFilterNet2 and the GTCRN variants; MossFormer2 does enhancement. These are useful when the isolator is too slow on a small machine. Their quality has not been checked.

**Overlap:** `audio-post-production` (clean-up and finishing), `audio-generation` (`local-models.md`, the ASR usage contract), `sound-design-direction` (source rights). The card adds knowledge, not a new Skill.

---

## 5. audio.cpp as a runtime (inspection)

| | Finding | Status |
|---|---|---|
| What it is | A C++ audio inference framework on `ggml`. One CLI, a server and a built-in WebUI for TTS, cloning, ASR, music, SFX, separation, enhancement, VAD and diarisation. "154 model families and 250+ variants." | Read; the count is claimed |
| Licence | Apache-2.0, ShugoAI LLC. **Model weights keep their own licences.** `docs/model_licenses.md` lists each family with commercial use yes, conditional, no or unclear. | Verified |
| Backends | CPU, CUDA, HIP/ROCm, Vulkan, Metal, WebGPU, SYCL. "Backend and model coverage are model-dependent." | Read |
| Install | Prebuilt binaries per release: Windows (CPU, Vulkan, CUDA, HIP test), Ubuntu (CPU, Vulkan, HIP test), macOS (Metal). Also a Homebrew tap, Docker images, or a build from source. | Read |
| Models | A native model manager (`audiocpp_model_manager`, no Python) installs a package id into a chosen folder. `model_specs/*.json` declares each package's source, precision and files, with pinned Hugging Face revisions where given. | Verified |
| Activity | v0.9.6 released 2026-11-21. Releases since 2026-06-25, about weekly. Many community-ported families, marked "(C)", with lighter review. Used by Unsloth Studio (claimed). | Read |
| Risks | Changes weekly. Community ports vary in quality. CPU speed is unpublished for most generation models. A llama.cpp or whisper.cpp GGUF is not automatically compatible. MOSS-SoundEffect is missing from the licence table. | Read |
| Fit | **A runtime, not a Skill.** It belongs in `runtimes/audio-cpp.md` and `stacks/sound.json` as the engine behind Option A for sound. Install the binary into the project folder, not system-wide. Models go into the project's own models folder, by your decision. It is git-ignored, and its size is counted against the sheet's free disk. Each file is checked against the SHA-256 from the Hugging Face file list. | Design |

It overlaps with `audio-generation/references/local-models.md`. That file keeps its licence and ASR-usage notes; the install path moves to audio.cpp.

---

## 6. The stack files: what each modality starts with

| Modality | A: open models on this computer | B: connected services | C: external Skills | D: native coding |
|---|---|---|---|---|
| Sound | audio.cpp plus GGUF models (filled, section 2) | ElevenLabs, Fish Audio, Kie (prices: ElevenLabs dated; Fish Audio and Kie to read) | music-skill, sfx-skill (version 1, section 2) | `synthesize.mjs`, `compose-bed.mjs` |
| Image | **gap:** local image models and runtime still to research (stable-diffusion.cpp is an unverified lead) | `image-gen` (Gemini, OpenAI, Seedream; dated prices in `image-generation/references/providers.md`), Higgsfield, Kling | none in the repo yet | Jamileh's own route (SVG/HTML/CSS plus placeholder briefs) |
| Video | **gap:** local video models are heavy (audio.cpp's own MiniMax-H3 video files are about 32 GB with Q4_K and INT8). Research needed. | Higgsfield, Kling (Kling's card lists membership and credit queries) | Remotion (licence facts in `remotion-production`); **HyperFrames**: HeyGen, Apache-2.0, Node 22+, renders HTML to MP4 deterministically, agent Skills via `npx skills add heygen-com/hyperframes` (claimed, from the README and a curated listing) | native HTML/SVG/canvas motion (`native-motion-production`) plus FFmpeg |
| 3D | **gap:** generative 3D models not researched | none in the bundle | none | Three.js scenes (`threejs-scene-production`) with Playwright/Chromium |

Each stack entry carries these fields:

```json
{ "id": "sound.a.stable-audio-3-small-sfx.q8_0", "modality": "sound", "option": "A",
  "tasks": ["sfx"], "languages": ["en"], "runtime": "audio-cpp",
  "files": [{ "repo": "audio-cpp/audio.cpp-gguf", "revision": "<pin>", "path": "Stable-Audio-3-Small-SFX-GGUF/stable-audio-3-small-sfx-q8_0.gguf",
              "sizeBytes": 1684000000, "sha256": "<lfs.oid>", "precision": "q8_0" }],
  "needs": { "memoryGiB": "derived", "diskGiB": "derived", "cpuFeatures": [], "backends": ["cpu","cuda","vulkan","metal"], "tools": [] },
  "speed": { "cpu": "not measured", "gpu": "not measured", "evidence": "none" },
  "setup": { "downloadGiB": 1.57, "machineWideInstall": false },
  "cost": null, "privacy": "nothing leaves the computer",
  "licence": { "name": "Stability AI Community License", "commercial": "conditional", "condition": "< USD 1M revenue; register; show 'Powered by Stability AI'" },
  "evidence": { "status": "verified-listing", "source": "audio.cpp docs/model_licenses.md; HF tree", "readOn": "2026-11-27" } }
```

The `sizeBytes` figure is rounded from the 1.684 GB in the file list. `<pin>` and `<lfs.oid>` are filled when the catalogue is built.

---

## 7. Candidates, updated

| # | Candidate | Purpose | Target Bundles | Overlap (named) | Licence and provenance | Effort | Priority |
|---|---|---|---|---|---|---|---|
| 1 | **`creative-tech-triage`** (new, generic) | Sections 1 to 3: sheet plus fallback, stack catalogues, local Hugging Face fit, the A to D question | `digital-agency`, `full` | `system-specs`, `audio-generation` (`probe-system.mjs`, `system-capability.md`, `local-models.md`), `sound-design-direction` (`routes.md`), `image-generation` (`providers.md`, `call-check.mjs`), `video-generation`, `mcp-setup` (`media-providers.md`), `native-requests.ts` `ask-user` | in-house, MIT | **L** (M for the core plus a filled sound catalogue) | **P1** |
| 2 | **`system-specs` growth plus addendum merge** | New fields (free memory, CPU flags, integrated GPU and unified memory, GPU backends, FluidSynth, Chromium), and `collect --addendum` for the fallback probe | every Bundle that carries `system-specs` (`digital-agency`, `full`) | `system-specs` (sheet format, validity and fingerprint rules), `audio-generation` probe | in-house | **M** | **P1** |
| 3 | **audio.cpp runtime card plus sound stack catalogue** | Option A for sound: pinned packages, sizes, licences, fit | `digital-agency` | `audio-generation` (`local-models.md` install path) | audio.cpp Apache-2.0, a runtime used, not vendored; weights per family | **M** | **P1** |
| 4 | **Provider cost table** (sound, video, image) | Option B money figures with a `readOn` date. ElevenLabs dated figures are in version 1; Fish Audio, Kie, Higgsfield and Kling still to read. | `digital-agency` | `mcp-setup` (`media-providers.md`), `image-generation` (`providers.md`) | in-house facts | **M** | **P1** |
| 5 | **music-skill and sfx-skill as Option C for sound** | Upstream add-ons (details in version 1) | `digital-agency` | `audio-generation` (`compose-bed.mjs`, `synthesize.mjs`), `audio-post-production` | MIT (music-skill has one GPL-3.0 file), one author, days to weeks old | **M** | **P2** |
| 6 | **Voice isolator reference card** | Section 4 | `digital-agency` | `audio-post-production`, `audio-generation` | in-house text; model Apache-2.0 | **S** | **P2** |
| 7 | **HyperFrames as Option C for video** | Card plus stack entry; a second external-Skill route beside Remotion | `digital-agency` | `remotion-production`, `native-motion-production`, `workflow-agency-motion-production` | Apache-2.0 (claimed); upstream-only, like Remotion's official Skills | **S** to **M** | **P3** (outside sound) |

### Top five

1. `creative-tech-triage`: generic, sound filled first, your A to D question.
2. `system-specs` growth plus addendum merge, so the fallback probe can feed the sheet.
3. The audio.cpp runtime card and the sound stack catalogue with local Hugging Face fit.
4. The provider cost table for Option B.
5. music-skill and sfx-skill as Option C for sound, with the voice isolator card as a quick add-on.

---

## 8. Open questions

**Settled in the second round** (2026-11-27):
- music-skill and sfx-skill are Option C.
- Setup times assume 100 Mbit/s, and say so.
- Models that are free only under a revenue limit are offered, with a short heads-up.
- Models live inside the project folder.
- The 5-second test is allowed.
- *(2026-11-28)* Image, video and 3D Option A catalogues are researched in three separate threads, one per modality.
- *(2026-11-28)* An option that needs a step first is shown, with the required steps in brief.
- *(2026-11-28)* Apple silicon: 65% of unified memory counts toward the fit for Metal.
- *(2026-11-28)* Option D states "uses your subscription quota" plus a rough production time, with no token estimate.
- *(2026-11-28)* Hugging Face sizes come from the maintainer's snapshot first. A live refresh happens only when something in the snapshot is broken, such as a dead link.
- *(2026-11-28)* Machine-wide installs: check the sheet and reuse any tool that passes its check (record the version); offer the project-local version first and recommended; picking an option approves project-local installs only, with one follow-up for machine-wide items; sudo commands are printed for the user to run (section 3).
- *(2026-11-28)* The lead may read a live credit balance from a connected service's MCP and show it in Option B (section 3).
- *(2026-11-28)* The smoke test is a warm-up plus a 5-second and a 10-second timed clip (step 7). The specialist stops and returns through the lead when the projected time is more than twice the card's estimate.
- *(2026-11-29)* Gated models: show the licence first, then download from an ungated mirror (leejet, city96, unsloth, QuantStack, Comfy-Org) or the maker's own repo. The Voice Isolator therefore uses Inworld's own files, not the Etherll conversion.
- *(2026-11-29)* audio.cpp and every sound file join the shared tested-pins list, followed by the agent-factory `follow-pins` routine.
- *(2026-11-29)* Rakkase is an Option A route for Windows + NVIDIA cards with 4 to 7 GB (section 2, "Low-VRAM GPU machines").
- *(2026-11-29)* `audio-cpp/audio.cpp-gguf` (the audio.cpp project's own GGUF repo) is an allowed source for sound, pinned to a commit and checked by SHA-256. Other uploaders stay excluded.
- *(2026-11-29)* Hugging Face access: the `hf` CLI through `uvx` does everything (no MCP, no `mcp-setup` card); a read-only token, typed only into your own terminal; allowed mirrors first, checked live as ungated. For sound, sign-in is only the fallback for Stable Audio (section 2, "Downloads", point 3).
- *(2026-11-29)* File format: sound follows the shared GGUF-versus-safetensors rule; its cases are in `format-selection/sound.md` (section 2, "Downloads", point 4).
- *(2026-11-29)* Speech recognition added: Phonon-2 (English) and Parakeet-TDT 0.6B v3 (25 languages) through audio.cpp, with Qwen3-ASR 0.6B as the fallback for other languages. Parakeet Redux needs Moondream's Photon engine, so it is not added (section 2, "Speech recognition").

**Still open:** none. All questions are settled.
