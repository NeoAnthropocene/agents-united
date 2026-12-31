# Sound tech stack triage for `agency-sound-designer`

Research only. Repository `NeoAnthropocene/agents-united`, fresh clone of `dev` at `652cdea` (2026-11-27 15:12 +0100). Outside repos cloned read-only on 2026-11-27: `owoevan-dev/music-skill` at `3182a26` (v0.10.0) and `owoevan-dev/sfx-skill` at `56d2136` (v0.3.0). Nothing was installed, committed or pushed.

**Verified** means I read it in the repository or the cloned source. **Claimed** means a README, a third-party page or a search snippet says it and I did not check it myself.

---

## 1. What already exists (task 1)

### The Bundle, the role and its Skills

| Item | Where | What it holds |
|---|---|---|
| Bundle | `registry/bundles.json` → `digital-agency` (tier `organization`, alias `agency`) | Orchestrator `orchestrator-digital-agency.md` (Chris). Persona alias `sound-designer` → `subagent-sound-designer`. Native Claude role name `agency-sound-designer`. Optional media MCPs: `elevenlabs`, `fish-audio`, `higgsfield`, `klingai`, `image-gen`. |
| Canonical role | `registry/agents/subagent-sound-designer.md` | Skills: `sound-design-direction`, `audio-generation`, `audio-post-production`, `audiovisual-review`, `workflow-agency-motion-production`. MCPs: `elevenlabs`, `fish-audio`. |
| Claude native role | `registry/hosts/claude/agents/agency-sound-designer.md` | Same Skills plus `mcp-setup` in its consultation map. Tools include `ToolSearch`, `mcp__elevenlabs`, `mcp__fish-audio`. Questions for the user go to the lead as `ask-user` entries under "Requests for the lead". |

### The machine specs sheet you were thinking of

It is the **System Specs sheet**, made by the Skill **`system-specs`** (v1.2.0, MIT, in-house):

- Files: `.agents-united/system-specs.md` plus a JSON twin, `.agents-united/system-specs.json`, in the project folder. The folder ignores itself in git.
- Who makes it: the Claude-native lead, at **Preflight step 5, "Machine facts, once"** (`registry/hosts/claude/agents/orchestrator-digital-agency.md:75`). It runs `specs.mjs collect` once and puts the sheet's path in every brief on a `Specs:` line (line 203). Specialists only run `check`. They never run `collect`.
- What it holds: OS, CPU, memory, GPU name and VRAM (only where no elevated rights are needed), free disk, and a fixed list of tools with versions (node, python, pip, uv, git, docker, ffmpeg and others).

There is also a **second, separate machine probe**, and you may have half-remembered this one instead:

- `audio-generation/scripts/probe-system.mjs` writes `media/specs/system-capability.json` (Plan 042). It measures CPU, RAM (total and free), disk, GPU (it flags integrated GPUs and does not trust Windows `AdapterRAM`), and a few audio tools.
- It then gives a verdict for each route against planning floors in `audio-generation/references/system-capability.md`: `local-bundled`, `local-tts-small`, `local-tts-large`, `local-music`, `local-asr-large` and `external-provider`. The verdicts are `recommended`, `viable-with-caveats`, `not-recommended` and `available-with-consent`.
- Both sound-designer roles and both orchestrators tell the Sound Designer to run **this** probe. Neither tells it to read the System Specs sheet.

### What the sound triage already does, and the gaps

Already in place (verified):

- **A three-route rule.** Every proposal offers the bundled local synth (always), a local model only where the probe says at least `viable-with-caveats`, and an external provider as an opt-in.
- **Local model catalogue.** `audio-generation/references/local-models.md` (read 2026-10-27) covers TTS, SFX, music, vocals and ASR, with licences kept apart (code vs weights vs commercial terms vs datasets).
- **Route table.** `sound-design-direction/references/routes.md` has the local / API / hybrid table.
- **Lead rule.** At line 164 the lead "presents the measured CPU/memory/disk/GPU facts with two or three concrete routes before asking the user to choose".
- **Question plumbing.** `src/core/native-requests.ts` defines the `ask-user` request type. A specialist writes the question and options. The lead asks them **word for word** with `AskUserQuestion`, recommended option first. When the tool is missing, the lead falls back to numbered prose.
- **A precedent for exactly this ask.** For images, ADR 0049 records your decision: "the lead should give the user options how to proceed … and inform the user about possible calculated estimated cost". The lead's **Photographs** section (line 192) does this with a dated price table (`image-generation/references/providers.md`) and a cost preflight (`image-generation/scripts/call-check.mjs`).

Gaps against what you asked for:

1. **Two probes, two files.** The sheet the lead collects is ignored by the Sound Designer, which measures the machine again into `media/specs/`.
   - The sheet does not record free RAM or an "integrated GPU" flag.
   - Neither probe checks **FluidSynth**, which local composition tools need.
2. **No connected-MCP inventory in the triage.** Nothing turns "which media servers are callable right now" into a route option. The lead's mode line counts only the six required integrations.
3. **No costs for sound.** Images have a dated price table and an estimator. Sound providers (ElevenLabs, Fish Audio, Kie) have provider cards with no prices or credit rates.
4. **No download size or setup time for local models.** The floors give disk space, but nothing says "about 3.7 GB to download, about 5 minutes".
5. **A missing tier: "compose locally, no AI model".** The bundled tier is simple tones plus a music bed. Plan 042 records that your listening review did **not** accept the creative quality of the Pilot 041 soundtracks made that way. The two owoevan repos fill exactly this tier.
6. **No fixed question shape for sound.** Images have one question with four named options and a fixed consequence text. Sound only has "present routes, then ask".
7. **No generic version.** Image, video and (later) generative 3D have the same local / connected / API choice. Only sound has a machine probe.

---

## 2. The two outside repos (task 2)

### `owoevan-dev/music-skill` → Skill `music-production`

| | Finding | Status |
|---|---|---|
| What it does | The agent writes every note into a project file (`song.json` built by a `compose.py`). Scripts check the score (dissonances, parallels, the score against the plan), add a performance model, and render on sampled instruments with FluidSynth, built-in synths or Surge XT. It mixes through buses and reverbs, masters (−16 LUFS default, true peak ≤ −1 dBTP) and measures. Outputs: MP3/WAV, MIDI, a stem per part, game loops with loop points, and a piano-roll video. | Verified (SKILL.md, README) |
| What it does not do | No singing or lyrics, no speech, no own VST plugins. The agent cannot listen, and the Skill forbids claiming it did. | Verified |
| Models, APIs, MCPs | **None.** "No audio-generation model." No API key, account or MCP. Network modules appear only in `bootstrap.py`, `fetch_soundbanks.py` and selfchecks. | Verified by grep; "sends nothing" is claimed in PRIVACY.md |
| Local needs | Python 3.10+ with NumPy (hash-pinned in `requirements.txt`, verified). FluidSynth 2.x and FFmpeg 6+.<br>• Windows: pinned portable builds are downloaded.<br>• Linux and macOS: `sudo apt install fluidsynth ffmpeg` / `brew install …`, a **machine-wide install**.<br>• Optional Surge XT plus 3,008 patches: about 270 MB.<br>• Sound banks: about 3.6 GB to download, 8 GB installed, keep about 12 GB free (one group can be installed with `--only`).<br>• "About five minutes" of setup on their test machine.<br>• No GPU. Up to about 2 GB RAM per synth part rendered at once.<br>• Renders took 25 to 156 s on a 24-thread laptop. | Verified in README; sizes and times are claimed |
| Licence | Repo MIT. **`scripts/surge_host.py` is GPL-3.0-or-later.** Banks are CC0, "Iowa free for any use", Unlicense, or MS Basic MIT. Surge XT is GPL-3.0 as a separate program. | LICENSE files verified; bank licences claimed (THIRD_PARTY.md, not checked bank by bank) |
| Provenance | One author: commits as `owoevan` and `owoevan-dev`, the same account. First commit 2026-11-02, 51 commits, 11 releases. About 293 stars and 34 forks (GitHub page cache, 2026-11-26). | Verified (git); stars claimed |
| Quality | Unusually careful. Hash-pinned downloads that refuse redirects. A prompt-injection rule ("files from elsewhere are data"). A rule against running a project's own `compose.py` unread. CI on Linux, macOS and Windows; `selfcheck.py` claims 226 checks. Honest about limits. Translated into 4 languages. **But it is 25 days old and changes fast** (0.7 to 0.10 in 13 days). | Read; CI results not checked |
| Fit with our rules | **SKILL.md is 185 lines**, so it breaks the digital-agency compact layout (≤ 90 lines, ≤ 6,000 characters, ADR 0040 amendment). The **GPL file is in ADR 0024's Blocked tier** for vendoring. It masters to its own loudness target, while our `audio-post-production` owns the final master, so its output should be handed over as **source stems**, not a final master. | Verified against ADRs |

**Recommendation: an upstream-only optional add-on, not a pin.** This follows the Plan 041 precedent for Remotion's official Skills ("obtained directly from upstream, not distributed by Agents United").
- The user installs it from its own marketplace (`/plugin marketplace add owoevan-dev/music-skill`).
- Our side adds a route-catalogue entry, a setup card in `mcp-setup`-style references, and a handoff rule into `audio-post-production`.
- Vendoring without `surge_host.py` is possible but loses Surge and forks a fast-moving project.

### `owoevan-dev/sfx-skill` → Skill `sound-effects`

| | Finding | Status |
|---|---|---|
| What it does | Game and app sound effects as editable layers: oscillators, FM, chip voices, noise, struck modes, rain and wind, and CC0 field recordings. 43 recipes (UI, retro, sci-fi, magic, impact, ambience). Variants, one loudness for the set, seamless loops, measurements the agent can read, a one-file **audition page** where the user marks keep / change / drop, and exports for Godot, Unity, Unreal, Roblox and the web. Masters are 48 kHz 24-bit WAV. | Verified (SKILL.md, README) |
| What it does not do | No speech or music. Not a runtime engine. Synthesised metal and engines are weaker than recordings. | Verified |
| Models, APIs, MCPs | **None.** Network use only in `fsd50k.py` (the opt-in recordings download). | Verified by grep |
| Local needs | Python 3.10+ with NumPy (the same pins as music-skill, so they can share one environment). Optional FFmpeg. Optional FSD50K CC0 selection: **2.9 GB download, about 7.2 GB on disk**, only after the user agrees. Optional music-production for Surge layers. No GPU. | Verified in README; sizes claimed |
| Licence | MIT throughout. Recordings are the 6,718 CC0 items screened from FSD50K, with credits listed per render. A CC0 mark is the uploader's own statement, with no warranty. | LICENSE verified; recording screening claimed |
| Provenance | Same author. First commit 2026-11-22, 12 commits, 6 releases. About 52 stars and 7 forks. Pull requests from outsiders are closed for now. | Verified (git); stars claimed |
| Quality | Same care as music-skill. Tests run on Linux, macOS and Windows with Python 3.10 to 3.14, the audition page is browser-tested, and a Godot import is checked in CI (claimed). **5 days old.** | Read; CI not checked |
| Fit with our rules | MIT, so **vendoring is allowed** under ADR 0024. SKILL.md is 193 lines, so a rewrite or an exemption would be needed for the bundle layout. 48 kHz matches our master contract. Strong overlap with `audio-generation/scripts/synthesize.mjs`, and it is much richer. | Verified |

**Recommendation: also an upstream-only add-on for now.** If you want it in the catalog, pin it to a SHA under ADR 0024's permissive tier once it is older than about a month. It is a natural pair with music-skill: the same environment, and it can quote the music's theme.

---

## 3. The design (task 3)

### The flow

1. **Lead (Preflight step 5).** Runs `system-specs collect` → `.agents-united/system-specs.json`.
2. **Lead (mode line).** Runs ToolSearch, which also lists the callable media servers.
3. **Lead → Sound Designer brief.** The brief carries: `Specs: .agents-united/system-specs.md`, `Media servers callable: elevenlabs`, the need (for example "2 min music, 12 SFX, no speech"), commercial use yes or no, and a privacy constraint if any.
4. **Sound Designer.**
   - `system-specs check`. On a change, it asks the lead for a refresh. It never re-measures.
   - Loads `media-route-triage` with the sound catalogue: `triage.mjs --specs … --catalogue audio-generation/references/route-catalogue.json --connected elevenlabs --need music:120s,sfx:12 --commercial yes`
   - Writes `media/specs/route-options.json`.
   - Returns one `ask-user` request (2 to 4 options, recommended first) under "Requests for the lead".
5. **Lead.** Asks it with `AskUserQuestion`, word for word, in the planning step.
6. **Lead.** Records the answer in `media/project.json` (`audioRoute`, providers, spend ceiling). A go-ahead names the quantity and the ceiling.
7. **Sound Designer.** Produces on the chosen route only.

### Candidate A: `media-route-triage` (new, generic, shared)

- **Purpose:** turn the machine facts, the connected servers and the job's need into 2 to 4 route options. Each option carries plain-language consequences, ready for the lead to ask word for word.
- **Target Bundles:** `digital-agency` and `full`. It is loaded by the Sound Designer first, then by the Creative Designer (images), the Motion Designer (generated footage) and the 3D Designer (when a generative 3D route arrives). The lead loads its "Asking" section.
  - **Why:** the same three-way choice (local open-source vs connected MCP vs API key) recurs in four roles.
  - It has to be generic: images already carry a bespoke version (the Photographs section plus `call-check.mjs`), and a second bespoke copy for sound would mean three or four diverging copies later.
- **What it contains:**
  - **Method in SKILL.md (≤ 90 lines).** Read the sheet, never re-measure. Inventory connected servers (registered ≠ authenticated ≠ funded). Filter the catalogue by need, then by hard floors. Rank. Cap at four options. Write the option cards.
  - **Option-card schema (`route-options.json`).** Per option: `id`, `kind` (bundled | local-library | local-model | connected-mcp | api-key), `fits` (the verdict plus the measured numbers it rests on), and five fixed consequence fields written for a layperson:
    1. **Setup:** download GB, disk GB, minutes, machine-wide install yes or no.
    2. **Money:** unit price × quantity = likely, with a maximum including two retries, and whose account pays.
    3. **Quality and control:** editable or regenerate-only, repeatable, listening still required.
    4. **Privacy:** what leaves the computer, and to whom.
    5. **Licence:** commercial use yes / no / check, and attribution.

    Each figure carries its own status (`measured`, `dated-official`, `claimed`, `unknown`) and a `readOn` date.
  - **`scripts/triage.mjs`.** Read-only, no network, no dependencies. Takes the sheet JSON, a catalogue and the connected list. Prints the cards and a ready `ask-user` block. This generalises `probe-system.mjs`'s verdict logic and `call-check.mjs`'s estimate.
  - **The "Asking" reference for the lead.** One question with a short header, 2 to 4 options (the lead already uses this range, orchestrator line 116), the option label in plain words with "(Recommended)" on the first, the description carrying the five consequences in two short sentences.
  - **Asking rules:**
    - An answer that came from an auto-continued (timed-out) question is **not** consent to spend or download. The `askUserQuestionTimeout` setting can close a question without the user (verified in `host-library/claude/pages/tools/tools-reference.md`).
    - "Other" or a free-text answer goes back to the specialist.
  - **Per-modality catalogues stay in their own Skills.** `audio-generation/references/route-catalogue.json` is built from `local-models.md`, the floors table, the bundled helpers, the music-production and sound-effects add-ons, and the ElevenLabs and Fish Audio cards with dated prices. Image migrates later from `providers.md`.
- **Evidence:**
  - The verified pieces it reuses: `system-specs`, `probe-system.mjs` verdict logic, `system-capability.md` floors, `native-requests.ts` `ask-user`, the ADR 0049 decision and the Photographs section.
  - Host behaviour: see the host table below.
  - Prices: see Candidate C.
- **Overlap:** `system-specs` (its input), `audio-generation` (`probe-system.mjs`, `system-capability.md`, `local-models.md`), `sound-design-direction` (`routes.md`), `image-generation` (`providers.md`, `call-check.mjs`), `video-generation` (route guidance), `mcp-setup` (`media-providers.md`), and `local-llm-inference` (VRAM sizing for LLMs, which stays separate). A, B and C together **replace** `probe-system.mjs`'s route-verdict role and absorb `system-capability.md`. Everything else stays where it is.
- **Licence and provenance:** in-house, MIT. No outside Skill adapted.
- **Effort:** **L** for the generic version with image migrated. **M** for phase 1: the generic core with only the sound catalogue, plus the wiring in both sound roles and the lead.
- **Priority:** **P1.**

### Example: the question the lead would ask

The machine is the one from `system-capability.md`'s own example: 16 threads, 15.7 GiB RAM, no dedicated GPU, 461 GiB free. ElevenLabs is connected. The job is 2 minutes of music and 12 effects, for commercial use. The figures are illustrative and come from the sources cited in Candidate C.

> **Question:** How should the Sound Designer make the music and sound effects?
>
> **Option 1: Compose on this computer (Recommended)**
> - Free, and nothing leaves your computer.
> - One-time download of about 4 GB, and about 10 minutes of setup.
> - On Linux or macOS it also needs FluidSynth and FFmpeg installed system-wide.
> - Every note and layer stays editable.
> - No singing or speech.
>
> **Option 2: ElevenLabs (already connected)**
> - About 4,200 of your ElevenLabs credits, at most about 12,600 with retries. The Starter plan gives 30,000 credits a month for $6.
> - Your prompts go to ElevenLabs.
> - The Free plan gives no commercial licence.
> - Each change means generating again.
>
> **Option 3: Built-in simple sounds**
> - Nothing to install or pay for.
> - Tones, sweeps and a plain music bed only. Fine for UI sounds and stings, but thin for a soundtrack.
>
> **Option 4: Local AI model (slow on this computer)**
> - Download size not yet confirmed, and it runs on the CPU only.
> - Several minutes per clip.
> - The licence of the model you pick must allow commercial use.

### Candidate B: revise `audio-generation`, so the Sound Designer reads the System Specs sheet instead of probing

- **Purpose:** one machine record per project. The Sound Designer uses `system-specs check` and the triage, and stops writing its own probe.
- **Target Bundles:** `digital-agency` and `full`, the Bundles that carry both Skills.
- **Changes:**
  - In both sound roles, the Mission and runbook step 3: "probe the machine" becomes "read the sheet, run `check`".
  - Line 164 of both orchestrators.
  - `system-specs` gains `gpus[].integrated` and `freeMemoryGiB`, and adds `fluidsynth` to its tool list. Small, but it touches the sheet format and its validity rules.
  - `probe-system.mjs` becomes a thin adapter, or retires.
- **Evidence:** the duplication is verified. The sheet fields come from `system-specs/references/sheet-format.md` (verified). Missing integrated-GPU handling is verified: the sheet has `gpus[]{name, vramGiB}` only. FluidSynth missing from the tool list is verified (`sheet-format.md:38`).
- **Overlap:** `system-specs`, `audio-generation`, and the `probe-system` tests from Plan 042.
- **Licence:** in-house.
- **Effort:** **S to M.**
- **Priority:** **P1**, a prerequisite for A.

### Candidate C: a sound provider cost table and estimate (a reference plus catalogue data)

- **Purpose:** give the "Money" consequence real figures for ElevenLabs, Fish Audio and Kie, as `image-generation/references/providers.md` does for images.
- **Target Bundles:** `digital-agency` and `full`. It lives inside `audio-generation`, or in `mcp-setup/references/media-providers.md`.
- **Evidence, ElevenLabs, from the official pricing page (search excerpt, 2026-11-27), claimed:**
  - Plans: Free 10,000 credits with **no commercial licence**; Starter $6 / 30,000; Creator $22 / 121,000; Pro $99 / 600,000.
  - Usage: TTS 1 credit per character; Music about 900 credits per minute; Sound Effects 200 per generation, or 40 per second with a manual duration.
  - The page showed a Black Friday sale, so the prices are dated.
- **Evidence, ElevenLabs API rates, from secondary pages (endless.app, read 2026-10-30), claimed:** music $0.15 per minute, SFX $0.12 per minute.
- **Not checked:** Fish Audio and Kie prices.
- **Overlap:** `mcp-setup` (`media-providers.md` carries no prices today), `image-generation` (`providers.md`, the pattern to copy), `audio-generation` (`examples/kie-api-narration.md`).
- **Licence:** in-house facts table.
- **Effort:** **M.** Prices move, so it needs a refresh owner and a `readOn` date, like images.
- **Priority:** **P1.**

### Candidate D: `music-production` (owoevan-dev/music-skill) as an upstream add-on

- **Purpose:** a "compose locally, no AI" music route. Editable notes, sampled instruments, stems, MIDI and game loops, CPU only.
- **Target Bundles:** `digital-agency`, an optional add-on recommended by the Sound Designer. Possibly also a games-oriented Bundle, if one exists or is planned.
- **Why:** it fills gap 5 (the soundtrack quality you rejected in Pilot 041). It fits the timeline-driven film workflow, because it writes to bar and frame numbers and revises only the bars that moved.
- **Evidence:** see section 2. Behaviour verified by reading. Quality claimed (example renders, CI). **Not run here.**
- **Overlap:** `audio-generation` (`compose-bed.mjs`, the bundled bed), `audio-post-production` (mix and master, so a handoff rule is needed), `audiovisual-review`, `sound-design-direction`.
- **Licence and provenance:** MIT plus one GPL-3.0-or-later file, so it is Blocked for vendoring under ADR 0024 unless that file is dropped. One author, 25 days old.
- **Effort:** **M.** Route-catalogue entry, setup card (sizes, machine-wide install consent on Linux and macOS), handoff into `audio-post-production`, and one live pilot.
- **Priority:** **P2.**

### Candidate E: `sound-effects` (owoevan-dev/sfx-skill) as an upstream add-on (a pin later)

- **Purpose:** a layered, editable SFX route with an audition page and engine exports, CPU only.
- **Target Bundles:** `digital-agency`. Also any game or app Bundle.
- **Why:** a much richer replacement for `synthesize.mjs` effects. The audition page gives the user a real listening step, which our pipeline always marks **unverified**.
- **Evidence:** see section 2.
- **Overlap:** `audio-generation` (`synthesize.mjs`), `audio-post-production` (levelling), `sound-design-direction`.
- **Licence:** MIT throughout, so pinnable under ADR 0024. Recordings are CC0 by the uploaders' own statement.
- **Effort:** **S** as an add-on. **M** as a pinned and adapted Skill: SKILL.md would need trimming to 90 lines, or an exemption.
- **Priority:** **P2.**

### How each host would ask the question

| Host | Tool | Who may call it | Source |
|---|---|---|---|
| Claude Code | `AskUserQuestion` (multiple choice plus an "Other" row; open until answered unless `askUserQuestionTimeout` is set) | **Main agent only.** It never reaches a subagent, so the Sound Designer must return an `ask-user` request. | `host-library/claude/guide/agent.md:37`, `tools-reference.md:126` |
| Cline | `ask_question` (class `ask-user`) | Subagents conditional | `registry/hosts/cline/tool-policy.json`, `host-library/cline/guide/tools.md:35` |
| Antigravity | `ask_question` (class `ask-user`); `/plan` runs "interactive question prompts and structured options" | Subagents conditional | `registry/hosts/antigravity/tool-policy.json`, `host-library/antigravity/pages/orchestration/plan.md:27` |
| Codex | `request_user_input` via app-server `tool/requestUserInput`: 1 to 3 short questions, `isOther`, experimental. No Codex host package in `registry/hosts/` yet. | n/a | `host-library/codex/pages/orchestration/app-server.md:457` |
| Any host without the tool, or a lead running as a subagent | Numbered prose with the options word for word (already the rule in `native-requests.ts`) | n/a | `src/core/native-requests.ts:92` |

So the triage Skill should write **host-neutral** option cards. The lead's host package decides the tool. The `ask-user` request type already carries this split.

---

## 4. Top five

1. **A: `media-route-triage`.** Generic core, sound catalogue first, the lead's "Asking" section. P1, M for phase 1 (L in full).
2. **B: the Sound Designer reads the System Specs sheet**, and the sheet gains an integrated-GPU flag, free memory and FluidSynth. P1, S to M.
3. **C: a sound provider cost table** (ElevenLabs, Fish Audio, Kie) with dated figures and an estimate. P1, M.
4. **D: `music-production` (owoevan music-skill)** as an upstream-only add-on and the "compose locally" route. P2, M.
5. **E: `sound-effects` (owoevan sfx-skill)** as an upstream add-on, with a SHA pin later. P2, S.

## 5. Open questions only you can settle

1. **Generic now or sound first?** I recommend the generic `media-route-triage` core, shipped with only the sound catalogue. Image keeps its Photographs flow until a later migration.
2. **Retire `probe-system.mjs`?** Should the System Specs sheet become the only machine record, with the sound probe removed or reduced to an adapter? This changes Plan 042's tested files.
3. **How to take in the owoevan Skills?** Upstream-only add-ons (my recommendation, given the GPL file, the 185 and 193-line SKILL.md files, and their age of days), or vendor sfx-skill now as a pinned MIT Skill?
4. **Default route on a CPU-only machine.** Should "Compose on this computer" be the **recommended** default, ahead of the bundled synth? It costs about 4 GB and about 10 minutes, but answers the Pilot 041 quality rejection.
5. **Machine-wide installs.** On Linux and macOS, FluidSynth and FFmpeg come from `apt` or `brew`, which needs sudo. Does choosing "Compose on this computer" count as consent for that, or does the lead ask a second, separate question? Today's rule says machine-wide installs need explicit consent.
6. **Prices.** May the Skill keep a dated price table that someone refreshes by hand, as for images? May the lead read a live credit balance through a provider's MCP when one offers it (the Kling card mentions credit queries)?
7. **Apple silicon.** Today unified memory never counts toward a GPU floor, so a Mac can never be "recommended" for a local music model. Keep that cautious rule, or count part of unified memory for MPS-capable models?
8. **Four-option cap.** `AskUserQuestion` takes at most four options and Codex up to three questions. When more routes fit, which should drop? My proposal: always the best local option, the connected server, and the built-in route, plus one more.
