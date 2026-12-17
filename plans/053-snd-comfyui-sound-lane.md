# Plan 053, Stream SND addendum: a ComfyUI lane for music and sound

**Status (2026-12-17): MiniMax Music 3, YuE2 3B, Stable Audio 3 Medium and ACE Music V1 Flash have entries and prompt cards. ACE is an alternative, never the default; its v0.49.0 pilot ran on 2026-12-17 on a 16 GB card (two songs, one with a Spanish chorus), and the maintainer passed the listen on both songs on 2026-12-17.** Team SCOUT (Claude Opus 5.5) wrote the original plan on 2026-12-12, before the pilots. The Log records the implemented slices and the models still on hold.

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
- **Prompt card:** once the pilot passes, as in "Prompt cards" below.

### 4c. ACE Music V1 Flash

- **Entry:** one checkpoint, conditional (the US$500,000 limit, the visible link, no music-generation service).
- **Pilot:** a 2 min song, and one non-English lyric line to check the 30-language claim on one language.
- **Next to ACE-Step 1.5 Turbo on audio.cpp:** say which one the triage recommends when both fit (expected: Turbo for company use, being MIT).
- **Prompt card:** once the pilot passes, including the non-English line.

### 4d. Stable Audio 3 Medium

- **Gate:** the user accepts the maker gate on their own account first (D23 maker rule; the Comfy-Org repackage is the mirror). Read the checkpoint precision before pinning: the stack refuses fp8, and the staged rule needs int8 or fp16/bf16.
- **Licence:** conditional (US$1M). Name the docs page's wording as wrong in the evidence.
- **Pilot:**
  - one music clip and one effect;
  - the `base` template only if the main one fails.
- **Against Small on audio.cpp:** say what Medium adds (length, quality) from the pilot, not from the docs alone.
- **Prompt card:** once the pilot passes, with both the music and the effect phrasing.

### 4e. YuE2 3B (personal-only)

- **Entry:** like the MOSS depth entry. Personal-only by the maker's CC-BY-NC-4.0, never the default, and company projects refused.
- **Cover mode:** pin SheetSage2 only if the cover template ships, and read SheetSage2's own licence separately.
- **Pilot:**
  - a 60 s song;
  - the cover mode on a short public-domain or self-made input, never a copyrighted song.
- **Prompt card:** once the pilot passes, opening with the personal-only line. The cover section is written only if the cover template ships.

### 4f. Watch list (no entry)

The five installed ACE-Step 1.5 templates (XL turbo, SFT, base, split, AIO), Stable Audio 1.0, and every `api_*` audio template (Seed Audio, Sonilo, Pika Music, VEED): the API ones are option B services, not this lane. No prompt cards.

## Prompt cards (maintainer's go-ahead, 2026-12-12)

The maintainer lifted D43's hold for this lane: "Work on sound guides for models that pass their test run." So:

- **Which models:** every model of 4b to 4e whose pilot passes. A model whose pilot fails, or is not run, gets no card until a rerun passes. The watch list gets none.
- **What "passes" means:** the slice's pilot ran on the lead's machine, the run finished, and the listen check held: the lyrics are sung, the length is right, and, for 4c, the non-English line is sung in that language. The lead records the result in the card's pilot line, as the FUSION note did.
- **Where:** `generative-media-prompting/references/models/<model>.md`, with the image cards' headings (Prompt, Negative prompt, Modes and phrasing, Styles, Failures and fixes, Numbers, Sources); a line in `models/index.md`; and a `promptGuide` field on the sound entry, as image entries have.
- **Modes (in 4a, before any card):**
  - mode files for a song with lyrics, instrumental music, a sound effect, and, only if 4e ships it, a cover;
  - the Skill's `description`, trigger phrases and router learn sound;
  - its skip line keeps hosted sound and sound governance with `audio-generation`.
- **Showing rule:** as D44 for video. The expanded prompt and the lyrics are shown before every song run.
- **Lyrics:** the user's own, or written fresh by the agent. Never the lyrics of an existing song, and no "in the style of" a named living artist in a card example.
- **Sources (D50 and D51):**
  - every number comes from the maker, the template or the pilot, with its read date;
  - pilot numbers are labelled as one run on one machine;
  - each card names the ComfyUI version and the template revision it was checked against.
- **Bundles:** as D43, in `digital-agency` and `full` only.
- **Tests first:** the card test checks the headings, sources and read dates, and that no card exists for a model without a passing pilot line. One eval for each silent failure the pilots find.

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

D43's hold on sound prompt cards is already lifted for this lane (see "Prompt cards"). It is not asked again.

## Log

- 2026-12-12 — Slices 4b and 4c (entries and cards), following the sound format and modes in PR #383 and the prompt cards in PR #385. The maintainer passed the MiniMax Music 3 and YuE2 3B listens on 2026-12-12. Both now have pinned ComfyUI song routes. YuE2 also has a personal-only cover route with SheetSage2. ACE Music V1 Flash has a prompt card only, pending a ComfyUI release with its nodes. Stable Audio 3 Medium has no entry or card because its gated maker files remain unread.
- 2026-12-13 — Stable Audio 3 Medium (slice 4d): the maintainer opened the gated maker repository, so the lead read its card, licence and prompting guide, piloted the Medium template on ComfyUI 0.48.2 and added the prompt card and `sound.a.stable-audio-3-medium.comfy` (music and sound effects; Stability AI Community License, conditional). The only published Medium checkpoint is fp32, so the sound fit now accepts an fp32 checkpoint, ranked after bf16 and fetched only when no smaller package exists. The Medium Base template is left out: its checkpoint was not downloaded, and the Medium template with the reprompt off covers a prompt used as written. Codex and Cline were out of quota, so the lead wrote this slice.
- 2026-12-17 — ACE Music V1 Flash (slice 4c): `sound.a.ace-music-v1-flash.comfy`, music and music with vocals, ACE Music v1 Flash Community License Agreement (conditional, class unchanged). The Team ENCORE lead re-read the licence first-hand on 2026-12-17, and confirmed that both upstream pull requests (18379 and 18386) are in ComfyUI v0.49.0, so `minComfyui` is `>=0.49.0`. The entry is a recorded alternative, never the default. Of the two ACE models the triage recommends ACE-Step 1.5 Turbo (MIT, no revenue limit); ACE Music V1 Flash is an extra choice, offered when ComfyUI 0.49.0 or newer is found and the checkpoint fits. With ComfyUI found, English songs default to MiniMax Music 3, and a language MiniMax does not list defaults to Turbo. No new `routeOrder` rule. The card gains a failure line for songs cut at the duration cap. Pilot on released ComfyUI 0.49.0 (Team ENCORE, 2026-12-17, one 16 GB NVIDIA card, template settings): take 1 was kept but not passed (A, English, cap 150 s, 149.3 s long in 52.6 s, stopped mid-bridge; B, cap 90 s, 90.0 s long in 33.3 s, ended before its Spanish bridge). Take 2: C, English, cap 180 s, 179.4 s long in 56.1 s, peak 10,718 MiB; D, English verses with a Spanish chorus, cap 150 s, 145.5 s long in 49.3 s, peak 10,842 MiB (whole-card peaks; models cached, so no cold figure). Levels -14.6 and -15.1 dBFS RMS, short clipping. Judge hosts: Antigravity heard untagged files without lyrics and wrote down nearly every line of C and D, the four Spanish lines of each chorus included, with no glitches; D's outro line was sung three times. Codex and Copilot cannot hear audio and Cline did not start (folder not trusted), so there was one independent listener. The maintainer passed the listen on both songs on 2026-12-17. Unverified: 28 of the 30 languages, other cards, a cold run, 8 and 12 GB, an instrumental on v0.49.0, and Turbo itself, which was never run here.

## Not in scope

- hosted sound services (option B already has ElevenLabs and Fish Audio);
- speech, isolation and recognition in ComfyUI;
- training or fine-tuning;
- a Mac or AMD ComfyUI sound route before a pilot on that hardware.
