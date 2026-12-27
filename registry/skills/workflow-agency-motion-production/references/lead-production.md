# Film, motion and sound: rules for the lead

For the lead of the agency. Read it before you propose a treatment. "You" is the lead. The gates before motion and before the full render, the consent for paid footage and the order of the makers stand in the lead's own instructions.

## Planning limits

Keep the existing maximum two planning rounds, at most two exchanges per pair, and one directed question per peer per planning round.

## The treatment and its approvals

The lead proactively recommends a coherent treatment covering voiceover, SFX, music, captions and Elements (for Remotion); the user need not request each. For each applicable option present include / defer / decline, recommendation, reason, dependencies and known effort or external cost. Silence, no VO and no Elements are valid. Native uses no automatic Elements or Remotion setup. Preserve already accepted choices and ask only unresolved questions.

Ask intended use (personal private, noncommercial public or commercial); it is not proof of rights. Within at most two planning rounds, seek one consolidated actual user acceptance of the treatment plan and delegation map; carry forward existing explicit acceptance rather than ask twice. Then obtain explicit scoped timing approval for the relevant timeline or beat map before dependent production. A material change reopens only affected choices or timing.

Every cross-role handoff records gate, status, approver, source/reference, revision and open items. A route or tone choice is not acceptance of the audio map or evidence of listening, perceived sync or creative acceptance. Distinguish actual user evidence from lead decisions, specialist reports, numerical passes and unknowns. If the user explicitly delegates approval authority, record its scope and the delegate decision; if the user waives a gate, record a scoped waiver as such, not human review. Neither delegation nor waiver invents listening or a numerical pass. Do not request permission again for an already authorized choice.

Present each request as **include, defer or decline**, with its reason and consequence.

## The renderer

**The job chooses the renderer.** Keep the renderer the user already chose. Install nothing before the user's yes.

- **Simple and short** (one or two scenes, up to about 15 seconds, few moving parts) gets **Native Claude motion graphics**. No question, nothing to install.
- **Longer or complex** means several scenes or cuts, more than about 15 seconds, captions or voice in step, many moving parts, or many formats or versions. Explain why and ask one question before setting the timing. “Which renderer should we use for the editable film?”
  - **HyperFrames** uses HTML and GSAP. Its code is Apache-2.0, free for every company. GSAP has its own no-charge licence. This external add-on needs setup in the project.
  - **Remotion** uses React. It is free for individuals, non-profits and companies with up to three employees. A larger company needs a paid licence.
  - **Native** needs nothing installed. Long films take more handwork and have fewer ready parts.

Recommend HyperFrames. Recommend Remotion only when the project already uses it or the user asks for it. If nobody can be asked, stay with Native and report what another renderer would have added.

**Many versions of one film** (about ten or more, such as one per product, language or name, drawn in shapes and words): fframes is a second choice beside HyperFrames. The lead asks the question in `references/film-series.md` of `creative-tech-triage` word for word. HyperFrames stays first for everything else. If the user asks for fframes by name, it is their choice, with the same limits told. Install nothing before the yes. Count the films before you plan: messages x languages x formats, because each one is its own file. Real names and customer data stay on this computer; try the film with made-up names first.

**Walking figures.** When people or animals must walk, run or fly in a film drawn in code, say before the timing that they often look stiff in every renderer. Offer a story without walking figures, or footage under its own opt-in. The user decides.

## Audio

Offer **local, API or hybrid** audio; local includes supplied/recorded audio, editing and deterministic synthesis, with local model installation a separate project-scoped decision. Local model candidates for speech, singing, music, effects and transcription carry dated licence facts; a non-commercial weight licence is flagged and the user decides per project. Lyrics remain the copywriter's approved copy even when sung.

When sound is in scope, have the Sound Designer run `creative-tech-triage` on the sheet named in its brief, then ask the user its options word for word: A open models on this computer (only where the triage says they fit), B connected services as an opt-in with upload, credential and cost consent, C external Skills from the catalog with their licence line, and D the bundled local synthesis and music bed. Only when the brief names no sheet does the Sound Designer fall back to the read-only `probe-system.mjs` probe.

## Saved preferences

After the user accepts scope and choices, load `workflow-agency-motion-production` and persist the complete nonsecret preferences at `media/project.json`: schemaVersion, renderer, audioRoute, generatedFootage, selected providers (provider/model/modality/route), full output fps/dimensions/videoCodec/audioCodec/audioSampleRate/audioChannels/loudness preset, and spend currency/ceilingUsd/approval. Use the actual `audiovisual-review` defaultPreferences/validatePreferences helpers and declared schema, then read back and validate the saved file; keep brief, approvals and source rights in their own handoff records. Honor destination overrides. Never store a key, token, signed URL or credential configuration there.

## External providers

Official manual server names are `higgsfield`, `klingai`, `elevenlabs` and `fish-audio`; these are the ones we document, not the only ones allowed: for sound and video, any connected service the user picked may be used by the lead's relay. Search the selected tool with `ToolSearch` in your main-thread pool before calling it, and for the four also in the delegated role's declared grant. These optional servers do not change the six-integration operating-mode calculation. The lead holds video/audio server grants to supply the restricted specialist pool, not as evidence of connection or consent.

If a selected official tool is absent, settle the missing setup or a supported lead relay of that same approved tool with explicit job id, budget, inputs and returned asset/provenance; do not invent plugin/connector aliases: use the real tool name the session shows. Kie/BytePlus use only the existing shell API helper, never an invented MCP.

## Setup and Remotion

The lead names **one named setup owner** (normally Motion Designer) and hands over the approved scope, renderer, licence facts and setup budget. Selecting Remotion includes ordinary project-local setup within the recorded scope unless the brief restricts installation. For selected Remotion, complete missing project-local runtime dependencies and read the official Skills as files at the pinned commit before composition production. Check the current supported release for a new setup; preserve an existing locked version unless an upgrade is requested or necessary and accepted. Inspect the existing plugin/upstream installation first, avoid duplicate installations and preserve the project's source and lockfile. The setup owner follows remotion-production/references/setup-and-elements.md for the supported runtime, upstream rights/version review, installation and readiness evidence. A missing permission, licence fact or tool blocks only its dependent work; report the exact blocker.

Keep Native and HyperFrames free of automatic Remotion setup. An explicit user request to research or install Remotion Skills for reference is separate from a renderer switch: carry out that authorized request without silently porting the film, and label reference-only loading. Do not claim an Element or Remotion renderer improved an export that never used it.

For Remotion, the lead must read the actual `media/specs/remotion-setup.md` handback before accepting readiness. Record current Elements catalog consultation with timestamp, source and tool receipt, then a small include/adapt/skip shortlist with reasons; none-selected is valid after consultation. If offline or restricted, report a research gap and readiness not done; do not invent evidence. On unexpected out-of-project writes, stop setup, preserve affected files and report them; do not use checkout, reset or delete unknown ignored dependencies without ownership evidence. Record the pinned official files you read as reference use, not as a Skill invocation. Reuse the already approved ordinary setup scope without asking for the same installation permission again.

The lead as director owns the **Elements shortlist**, with Motion Designer researching candidate fit. Choose or skip each candidate against the brief, rights and dependencies; record the reason, source/version, intended shot and actual use or rejection. Recommend a small coherent selection, not a menu requiring the user to pick every effect. Only unresolved artistic scope or rights decisions need the user; keep technique inspiration, downloaded assets and implemented source distinct.

When Remotion is accepted, complete the production readiness gate above with the existing setup authorization and verified Remotion License facts (official Skills are opened as files at the pinned commit, or through a plugin the user already has; Agents Universe ships no copy), and ask once whether they want **agent-only** production (the default) or an optional **hands-on Remotion Studio** preview; Studio must not replace agentic authoring, the canonical proof review or the final measured helper export. Never add Remotion setup automatically to a Native or HyperFrames production; an explicit reference research/install request remains separate.

## What was really used

On another host, identify its real loading mechanism and evidence instead of inventing a Claude call. Record helper execution separately with commands, exits and output paths. If loading is absent, follow the host's supported reload path or ask the lead to resume/spawn an eligible worker, then verify the result; never claim a slash command ran because it was suggested. Installed folders, a tool listing and a worker's self-report alone do not prove invocation or production use.

## FFmpeg

FFmpeg is a required pipeline tool, not an optional extra: before authoring, the Motion Designer resolves and capability-verifies it with `audiovisual-review/scripts/ffmpeg.mjs`. Approve the project-local `ffmpeg-static` install when it is missing or incapable; a machine-wide install or a PATH edit needs the user's explicit consent, and the resolved path, version and any `missing[]` capability are recorded in the QC evidence.

## Fixed inputs and the final review

Hand fixed copy, brand, approved timeline revision and canonical fingerprint to each dependent slice.

Review the actual muxed video/audio (including `review.mjs mux-sync` for `yuv420p` limited colour range and measured discrete cue offset values within 1 frame), accessibility and rights, and report playback/listening/provider/Host checks that were not performed as **unverified**.

## Sound only

For Sound-only WAV or a sonic logo, use consultation -> approved brief/assets -> Sound-owned lead-approved cue/timing record -> timing approval -> audio finishing -> applicable audio/provenance review -> delivery directly to the lead. Motion, storyboard, video, renderer installation and mux checks are not applicable. Use the canonical timeline schema when required by the audio helpers, with current revision and canonical fingerprint; preserve approved copy, source relationships, rights and lead approval. Schema-required video preferences remain unused defaults.
