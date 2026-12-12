# Plan 053, Stream SND addendum: a ComfyUI lane for music and sound

**Status: planned, not started (2026-12-12).** Written by Team SCOUT (Claude Opus 5.5) at the maintainer's request: "Plan right now only. Save the plan, I will run it another time with the main Orchestration session." Nothing below is built. Every size, licence and template fact is a read from the dates given; no sound model has run in ComfyUI here.

## Why

The maintainer asked for music and sound in the ComfyUI lane (2026-12-12), naming four models: ACE Music V1 Flash, YuE2, Stable Audio 3 and MiniMax Music 3. Today every option A sound entry runs on audio.cpp (D31): Stable Audio 3 Small (music, effects), ACE-Step 1.5 Turbo, Kokoro 82M, the Voice Isolator and four recognition models. There is no ComfyUI sound runtime, no sound route and no staged sound fit.

This is a second lane next to audio.cpp, the way D33 gives video both lanes. It amends D31 by the maintainer's request; audio.cpp stays the default where ComfyUI is not found.

## What was read (2026-12-12)

ComfyUI templates installed with `comfyui-workflow-templates` 0.11.132 (listed through `comfy-mcp` `search_templates` on the ComfyUI 0.48.2 test machine):

| Model | Local templates | Files (Comfy-Org repackage, revision) | Licence read | Class |
|---|---|---|---|---|
| MiniMax Music 3 | `audio_minimax_music_3` | `Comfy-Org/MiniMax-Music-3` at `9e364ccd`: DiT int8 2,502,161,682 B; pruned text encoder int8 9,196,611,886 B; VAE 216,696,128 B | MiniMax-Music3 Community License: free use; a commercial product shows "MiniMax-Music3" in its interface; written authorisation above US$20M a year with affiliates; a safeguards duty for hosted services | conditional |
| ACE Music V1 Flash | `audio_ace_music_flash` | `Comfy-Org/ACE-Music-V1-Flash` at `2af5ac78`: one checkpoint int8 6,916,029,163 B | ACE Music v1 Flash Community License (TimeDomain): commercial under US$500,000 a year with affiliates, a visible "ACE Music" link in a product shown to others, a separate licence for music-generation services. Maker card: songs up to 10 min, 30 languages | conditional |
| Stable Audio 3 Medium | `audio_stable_audio_3_medium`, `audio_stable_audio_3_medium_base` | `Comfy-Org/stable-audio-3` at `75aad883`: checkpoint 9,222,116,660 B (precision to read), T5Gemma encoder 1,187,264,003 B | Stability AI Community License, as the stack's Small entries: commercial under US$1M; the maker repository is gated (automatic approval). Comfy's docs page says "licensed for commercial use", which is not the whole licence | conditional, gated |
| YuE2 3B | `audio_yue2_text2music`, `audio_yue2_music_cover` | `Comfy-Org/YuE2` at `2f76ca75`: model int8 3,960,938,800 B; SheetSage2 1,386,868,122 B (cover mode) | maker `m-a-p/YuE2-3B` tagged CC-BY-NC-4.0; the docs page says only "open-source" | personal-only |

Also installed and not asked for: five ACE-Step 1.5 templates, including `audio_ace_step1_5_xl_turbo`, `_sft` and `_base`. They are watch items: the stack already has ACE-Step 1.5 Turbo on audio.cpp.

The full revisions, hashes and licence texts are not in this plan. Slices 4b to 4e read them first-hand at the pinned revision and record them in the entry, as the image slices did. The saved reads are in the scratch follow-up notes of 2026-12-12; they are not evidence for the repository.

## Slices

Each slice is one PR to `dev`, gated like the image slices:
- the triage case files;
- the four page checks;
- `tested-pins --check`;
- the focused vitest files, run serially;
- 0 CR bytes.

The maintainer merges. A slice that pilots downloads with `hf download` (pinned revision, hash checked before the file is moved into the ComfyUI models folder) and stops if free disk would fall below 40 GB.

### 4a. Format: ComfyUI sound entries (no model)

- **Schema:** allow `runtime: "comfyui"` in the sound stack, with `route`, `alternative`, `offerAlone`, `minComfyui` and `workflow` (repo, revision, templates, sha256, configuration), as image entries have.
- **Fit:** choose between extending `comfy-stage` to sound and a sound-only staged fit. Image's `validateComfyImage` and `fit-image.mjs` are image-only today, and `lib.mjs` refuses `comfy-stage` outside image. Sound needs new slots:
  - `checkpoint` (one file holding model, encoder and VAE: ACE Flash);
  - the DiT / text-encoder / VAE split (MiniMax, Stable Audio 3 Medium);
  - a helper slot for YuE2's SheetSage2, used only in cover mode.
  - Recommendation: one shared staged fit with modality-specific slot lists, so the per-stage memory rule stays in one place.
- **Needs:** keep `music`, `music-vocals` and `sfx`. Add `music-cover` only if 4e ships the cover template.
- **Acceptance:** the `fileLicences` and `acceptanceScope` rules of image entries apply unchanged, and the gated maker step (Stable Audio) reuses the Ideogram gate wording.
- **The lane rule:** a found ComfyUI offers the ComfyUI sound route first for the tasks it covers; audio.cpp stays the fallback and the only lane when ComfyUI is not found (as D33 for video).
- **The Comfy MCP:** the `mcp-setup` card (PR #377) is offered after a ComfyUI sound pick, as after an image pick.
- **Tests first:** the validator refusals, the fit on 8, 12 and 16 GB cards, the page rendering, and that a sound entry without `runtime: "comfyui"` is unchanged.
- **Done when:** a fixture ComfyUI sound entry validates, fits and renders, and the four real stacks are unchanged.

### 4b. MiniMax Music 3

- **Why first:** the most permissive for company use.
- **Pins:** the three files at the read revision, the template (`audio_minimax_music_3`) at the workflow_templates revision of the other entries, and `minComfyui` from the node's PR.
- **Licence:** conditional, with the interface-name duty in `condition`.
- **Pilot on the 16 GB card:**
  - a 60 s song with vocals;
  - one cold run and one warm run;
  - peak VRAM;
  - a listen (does it sing the lyrics, is the length right).
- **Prompt card:** in `generative-media-prompting`, if D43's "sound prompt cards are a later step" is lifted by the maintainer. Otherwise the entry's `bestAt` and the runbook carry the prompt shape.

### 4c. ACE Music V1 Flash

- **Entry:** one checkpoint, conditional (the US$500,000 limit, the visible link, no music-generation service).
- **Pilot:** a 2 min song, and one non-English lyric line to check the 30-language claim on one language.
- **Next to ACE-Step 1.5 Turbo on audio.cpp:** say which one the triage recommends when both fit (expected: Turbo for company use, being MIT).

### 4d. Stable Audio 3 Medium

- **Gate:** the user accepts the maker gate on their own account first (D23 maker rule; the Comfy-Org repackage is the mirror). Read the checkpoint precision before pinning: the stack refuses fp8, and the staged rule needs int8 or fp16/bf16.
- **Licence:** conditional (US$1M). Name the docs page's wording as wrong in the evidence.
- **Pilot:**
  - one music clip and one effect;
  - the `base` template only if the main one fails.
- **Against Small on audio.cpp:** say what Medium adds (length, quality) from the pilot, not from the docs alone.

### 4e. YuE2 3B (personal-only)

- **Entry:** like the MOSS depth entry. Personal-only by the maker's CC-BY-NC-4.0, never the default, and company projects refused.
- **Cover mode:** pin SheetSage2 only if the cover template ships, and read SheetSage2's own licence separately.
- **Pilot:**
  - a 60 s song;
  - the cover mode on a short public-domain or self-made input, never a copyrighted song.

### 4f. Watch list (no entry)

The five installed ACE-Step 1.5 templates (XL turbo, SFT, base, split, AIO), Stable Audio 1.0, and every `api_*` audio template (Seed Audio, Sonilo, Pika Music, VEED): the API ones are option B services, not this lane.

## Who does what (host-agent-router)

The orchestration session leads and judges. Edits happen in each worker's own worktree. Weekly limits can change before this plan runs, so the lead checks them first. As of 2026-12-12:

| Host | Use |
|---|---|
| Codex | drafts 4a and each entry from a brief (its weekly allowance was mostly free) |
| Cline (free models) | reads and first reviews |
| Copilot | small edit-only fixes, with no commands, so the lead runs the gate after it |
| Antigravity | only above its 10% weekly floor |
| The lead | the pilots (downloads, ComfyUI runs, listening), every gate, the figures in the evidence, and the PR text |

## Stops for the maintainer

- a licence class that differs from the table above once read first-hand;
- a pilot that contradicts the lane rule;
- free disk below 40 GB;
- a gate that does not pass.

Lifting D43's "sound prompt cards later" also needs the maintainer, and is asked once, at 4b.

## Not in scope

- hosted sound services (option B already has ElevenLabs and Fish Audio);
- speech, isolation and recognition in ComfyUI;
- training or fine-tuning;
- a Mac or AMD ComfyUI sound route before a pilot on that hardware.
