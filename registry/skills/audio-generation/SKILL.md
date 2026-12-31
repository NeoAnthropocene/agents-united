---
name: audio-generation
description: 'Use when an approved sound brief needs narration, music, effects or deterministic local audio sources. Trigger phrases: "generate audio", "record narration", "local sound effects", "source music". Skip when only sonic direction is needed, sound is outside scope, or approved audio only needs finishing.'
metadata:
  author: agents-universe
  version: "1.1.0"
  license: MIT
---

## Overview & Purpose
Produce traceable source audio for an approved brief from supplied or recorded assets, local synthesis, an approved local model or an opted-in provider; a created file is not performance or rights quality.

## Execution Triggers
Use after the lead includes audio and approves the route. Sound direction and the copywriter's exact approved words (speech) come first; authorized scratch narration may inform film or standalone timing. Confirm prototype or final performance.

## Input/Output Requirements
Require the sonic brief, exact approved copy/pronunciation for speech, cue/timebase proposal or frozen timeline, route, source/voice permissions and budget. Route gaps through the lead. Return originals with hashes, take/model/parameter records, rights evidence and phrase marks. The sibling [media contract](../audiovisual-review/references/media-contract.md) governs final timing, master, stems and manifest.

## Step-by-Step Runbook
1. Read saved `media/project.json` and [source/route decisions](references/sources-and-routes.md). Before proposing a route, read the System Specs sheet first (`system-specs check`; never `collect`) and report its CPU, memory, disk and GPU. To pick and install a local route, load `creative-tech-triage`: it puts options to the user via the lead; nothing installs before the pick. [`probe-system.mjs`](references/system-capability.md) is the fallback only when no sheet exists. Offer the bundled local route, a local model only where the triage says it fits, and a provider as an opt-in alternative. Supplied or recorded audio is a local route. Never upload, connect accounts, spend or use cloud processing silently.
2. Confirm usage rights for every source. For speech, require voice consent, pronunciation and the copywriter-approved exact words ([narration guidance](../sound-design-direction/references/narration-rights.md)). For a wordless cue, mark speech, transcript, captions, pronunciation and voice consent not applicable with a reason; invent no narration or approval. Fill [the source ledger](assets/source-ledger.md); keep originals.
3. For local production, follow [recording and synthesis](references/local-production.md). The bundled `scripts/synthesize.mjs` makes only sine/triangle/noise and pitch sweeps, never speech, composed music or voice cloning. For music that a listener will notice, read [music composed in code](references/coded-music.md) first; `compose-bed.mjs` ([bed spec](references/music-bed.md)) makes a scratch track only. [The synthesis spec](assets/synthesis-spec.example.json) serves a prototype or effect. For an everyday sound (pencil, footsteps, door, bell), read [recorded effects](references/recorded-effects.md) first: use a real recording, not synthesis.
4. For an optional local model, load `creative-tech-triage`. Its option A covers eight needs, each only where its fit rule allows: `speech` (Kokoro 82M; VoxCPM2 for German, Turkish and more), `music` (Stable Audio 3 Small; MiniMax Music 3, ACE Music V1 Flash, Stable Audio 3 Medium or YuE2 3B in ComfyUI), `music-vocals` (ACE-Step 1.5 Turbo; MiniMax Music 3, ACE Music V1 Flash or YuE2 3B in ComfyUI), `music-cover` (YuE2 3B cover in ComfyUI), `sfx` (Stable Audio 3 Small; Stable Audio 3 Medium in ComfyUI), `isolation` (Voice Isolator), `transcription` (Phonon-2, Parakeet-TDT 0.6B v3, Qwen3-ASR) and `word-times` (Qwen3 Forced Aligner). The audio.cpp entries are pinned builds; the ComfyUI entries run the template the triage names, in the user's ComfyUI, once the project's model folder is registered with it. YuE2 is personal use only; Stable Audio, MiniMax Music and ACE Music carry licence conditions that the triage prints. Then read [the dated model preflight](references/local-models.md) for the catalogue, licence facts and transcription boundary; pick the section for the deliverable and resolve language and lyrics before any approved project-scoped install; flag a non-commercial weight licence via the lead. Documentation does not prove install or inference.
5. For API/hybrid, follow sibling [mcp-setup media setup](../mcp-setup/references/media-setup.md) and [provider cards](../mcp-setup/references/media-providers.md); confirm tools, model, permissions and acknowledged job ceiling. Use the [Kie narration example](examples/kie-api-narration.md). Reconcile a timeout before a new paid job. Apply the source ledger to returned assets.
6. Listen to selected takes against the exact copy and brief; mark pronunciation, artifacts, noise, pacing and edit boundaries. For noise, echo or uneven level, read [cleaning a voice](references/voice-cleanup.md). Keep rejected takes and identity. [`speech-words.mjs`](references/speech-words.md) proposes wrong words, line times and captions; it never owns copy or replaces listening. Use [selection and timing records](references/selection-handoff.md); unresolved timing returns through the lead to Motion (film) or Sound (standalone) before freeze.
7. Hand off originals, selected edits, hashes, provenance and cue map to audio-post-production. Motion receives film phrase/beat marks. A standalone WAV/sting goes through audio/provenance review to the lead; master and mux reviews stay separate.

## Code & Config Exemplars
Cue: `node "${CLAUDE_SKILL_DIR}/scripts/synthesize.mjs" <spec.json> <new.wav>`; scratch bed: `node "${CLAUDE_SKILL_DIR}/scripts/compose-bed.mjs" <spec.json> <new.wav>` ([bed spec](references/music-bed.md)). Read the sheet first; with none, probe: `node "${CLAUDE_SKILL_DIR}/scripts/probe-system.mjs" --out media/specs/system-capability.json` ([route floors](references/system-capability.md)). Other Hosts resolve the Skill root; Node >=24. Read [the worked example](examples/local-hybrid-selection.md).

## Edge Cases & Error Recovery
The synth refuses an existing output; choose a fresh revision and keep the old file. A seed repeats this helper's signal only. Unsupported language, missing consent, clipped source, unavailable hardware or failed provider output needs a route decision via the lead. Never replace approved words or call a track cleared from its prompt alone. Sung lyrics stay the copywriter's approved copy; never imitate a named performer. Anti-patterns: tone noise labeled narration, judging a waveform alone, retrying a paid timeout as a new job.

## Verification Checklist
- Selected take hashes, exact script, parameters, rights/consent and approval state are recorded.
- Actual duration, cue fit and listening findings are separate from file metadata.
- Model install/inference, provider setup and host loading say **unverified** unless evidenced.
- No credential or private consent document enters prompts, argv, logs or exports.
- Finishing receives the timeline dependency, originals, edits and provenance; final WAV, stems, manifest and captions are not inferred from a source.
