# ADR 0088: Creative tech triage starts from the machine's capacity

- **Status**: Proposed, 2026-11-29. Records the maintainer's decisions D19 to D30 and the settled answers O1 to O3 and O9 of Plan 053; the design points marked as the team's are open to the maintainer's review.
- **Written by**: AI sessions (Team TRI of Plan 053). No live session has run any of it.
- **Builds on**: [Plan 053](../../plans/053-creative-triage-catalog-pins-and-gap-skills.md) and [ADR 0076](0076-capability-requests-go-through-the-lead.md).
- **Amends**: [ADR 0073](0073-system-specs-sheet.md), [ADR 0057](0057-local-sound-models-and-transcription-boundary.md) and [ADR 0049](0049-the-creative-designer-may-generate-photographs.md).

## Context

A sound, image, video or 3D specialist needs to know what the machine can run before proposing tools for a job.
The System Specs sheet gives the team a shared starting point. Sound also has its own probe, and image and video already use hosted services.
`creative-tech-triage` will use the sheet and a stack list for each modality to choose a concrete setup for each option.

Plan 053 governs the decision. The [triage report](../research/2026-11-skill-gap/tech-triage-report-v2.md),
[format selection rule](../research/2026-11-skill-gap/format-selection-rule.md) and
[Hugging Face access report](../research/2026-11-skill-gap/hf-sign-in-and-download.md) record the research behind it.

## Decision

1. **D19. Give the user four options in plain words.** The specialist picks the models; the user sees only options. The specialist sends the lead an `ask-user` request, and the lead asks the user to choose among the options.
   - **A. Open models on this computer.** Give the download size and setup time.
   - **B. Connected services.** Give the API cost or the cost in credits.
   - **C. External Skills.** Name the Skills, such as Remotion or HyperFrames.
   - **D. Native coding.** Say it uses the subscription quota and give a rough production time.

2. **O3. Keep A to D in a fixed order and mark the recommended option.** This supersedes the triage report's “recommended first” rule.

3. **D20. Get consent before installing or downloading.** Wait for an explicit pick. A timeout gives no consent.
   A pick authorizes only project-local installs. Ask one follow-up that lists any machine-wide items.
   Print any `sudo` command for the user to run. The agent never runs it. Reuse an installed tool if it passes its check.

4. **O2. Ask separately before a download above about 20 GB.** The option pick alone does not give that go-ahead.

5. **D21. Keep models inside the project folder.** Quote setup time at 100 Mbit/s and state that connection speed in the estimate.

6. **D22. Ask about use and region once per project.** Ask whether the work is personal or for a company or client. With no answer, treat it as company work.
   Ask whether the work is made in the EU, the UK or South Korea. With no answer, use yes. Ask about the USA only if the chosen model excludes it.
   No model is excluded for its licence alone. Show the licence and its restrictions, get the user's acceptance before downloading, and record the answer in the project record.
   If a model is free only below a revenue limit, give a short heads-up. Company projects carry the copyright line.

7. **D23. Use allowed sources and pin each file.** Download only from the maker's own repository or an ungated mirror from `leejet`, `city96`, `unsloth`, `QuantStack`, `Comfy-Org` or `timm`. Sound also allows `audio-cpp/audio.cpp-gguf`.
   Pin each file by repository, revision, path, size and SHA-256. Check live before each mirror download that the pinned source is still ungated.

8. **D24. Use the Hugging Face CLI.** Run `hf` through `uvx` at a pinned version. Use no Hugging Face MCP server and no `mcp-setup` card for Hugging Face.
   When sign-in is needed, the user types a read-only token in their own terminal. The agent never reads or prints the token and records only that a login exists.

9. **D25. Use `uv` for every Python tool.** Never run a global `pip install`.

10. **D26. Let the runtime decide the format and memory decide the precision.** Use GGUF by default where the runtime supports it.
    Take the highest precision that fits on the GGUF ladder, in order F16, Q8_0, Q6_K, Q5_K_M and Q4_K_M. Never go lower.
    The only allowed pickle file is TripoSR's `model.ckpt`. It needs PyTorch 2.6 or newer and a pinned SHA-256.

11. **D27. Fit the route to the machine.** On Apple silicon, count 65% of unified memory toward fit.
    On CPU-only machines, default to the local or coded options and state the honest speed.

12. **O1. Show one “not suitable” line for option A on CPU-only video.** Option A is not hidden (D33 recommends option C for that case).

13. **D28. Use a local ComfyUI only if it is already installed (read-only probe).** Never install it silently; where a model needs it, as LTX-2.5 does, show the install as a step first.
    Offer the official Comfy MCP through `mcp-setup`. Put Comfy Cloud under option B.

14. **D29. Allow bounded smoke tests.** For sound, a warm-up plus a 5-second and a 10-second clip, stopping when the projected time is more than twice the estimate.
    For image, generate one 512-pixel image. For 3D, run once at the lowest resolution with a 10-minute cap. For video, smoke-test only on a GPU or a Mac.

15. **D30. Use the specialist's probe as a fallback.** Read the System Specs sheet first. Probe only the missing facts needed for the job.
    Write an addendum and ask the lead to update the sheet.

16. **O9. Label routes unverified by machine class.** No pilot machine is named yet (CPU-only, NVIDIA by memory size, Apple silicon, AMD), so a route without a run on a real machine of that class ships labelled **unverified** for that class.
    The maintainer can name machines at any time; a passed maintainer-run pilot on that class removes its label and supports a live claim.

## What this changes in earlier ADRs

### ADR 0073 — System Specs sheet

**Team TRI design.** The sheet moves to schema 4. It adds `cpu.flags`, `freeMemoryGiB`, `unifiedMemory`, `gpus[].kind`, `gpus[].driver`, and `gpuBackends` for CUDA, ROCm, Vulkan and Metal.
`tools` adds probes for FluidSynth, Chromium, CMake and a C compiler. `comfyui` records whether ComfyUI was found, how it was found, and its version when available. `addendum` records a specialist's contribution.

The new hardware fields, ComfyUI detection and addendum are outside the fingerprint. Changes to them are a new blind spot for `check`.
The file state for each of the four new tool probes is inside the fingerprint. A measured tool status or version in an addendum does not change that file state.

Only the coordinating agent, or an agent working alone, runs `collect --addendum <file.json>`. It collects or reuses the sheet as usual, then merges allowed measurements from a project-local file.
It fills only fields the sheet holds as unknown: `null` or `not determined`, a `gpus` list that is the single `not determined` entry, or a tool or `comfyui` whose status is `not determined`. The probe of ComfyUI itself starts no process and opens no port or network connection.
Allowed field names are `cpu.flags`, `freeMemoryGiB`, `unifiedMemory`, `gpus`, `gpuBackends.<cuda|rocm|vulkan|metal>`, `comfyui`, and `tools.<name>` for every probed tool.
It keeps and names any fields that already have a determined value. When it merges, it records who measured the fields, when, and which fields were merged; with nothing merged, `addendum` stays as it was. With `--json` it prints the merged sheet and writes nothing.
A missing, linked, outside-the-folder, oversized (over 64 KB) or invalid addendum, more than 20 fields, or a field or value outside the allowed set is refused with exit 2 and writes nothing; values from the file are never echoed, only field names and `by`. Reuse keeps the merged values. Recollection replaces them and drops `addendum`.

`readSheet` reads a valid schema-3 sheet without error as a schema-4-shaped view. It keeps the stored fingerprint and treats new facts as unknown where they cannot be derived from the old sheet.
`check` still answers `another format, run collect` with exit 1. `collect` replaces a schema-3 sheet with schema 4 and still never overwrites a higher schema (exit 2).
ADR 0073's privacy rule and scrub, collect-once rule, refresh ownership, `--out` rules and existing exit codes still apply.

### ADR 0057 — Local sound models and transcription

In TRI-2, `audio-generation` will read the System Specs sheet first and point its install path at `creative-tech-triage`; its own machine probe becomes the D30 fallback, which the triage carries as `probe-extra.mjs`.
ADR 0057's dated catalogue, licence-facts reporting, transcription boundary and singing and copy-ownership rules still apply.

### ADR 0049 — Generated photographs

IMG-2 adds a “generated (local)” rung beside the hosted rung in `image-creation` and `image-generation`. Both use the same go-ahead, cap and provenance record.
The existing hosted server, its pin and its providers still apply to the hosted rung.

## What TRI-2 settles

**Team TRI design**, open to the maintainer's review. TRI-2 builds `creative-tech-triage` with the sound stack only.

- **Stack files.** One file per modality, `references/stacks/<modality>.json` in schema `creative-tech-triage-stack/1`, with a page generated from it by `triage.mjs page`. Every option A file is pinned by repository, revision, path, bytes and SHA-256 (D23). The runtime is pinned by release tag, commit and the SHA-256 of each build.
- **`stackRef` (ADR 0085).** An `hf-file` pin may carry `pin.stackRef: { path, entry }`: a repository-relative stack file and the id of one entry in it. `scripts/tested-pins.mjs` checks that the file exists inside the repository, has exactly one entry with that id, and that the entry holds a file row whose `repo` equals the pin's `name` and whose `revision`, `path`, `bytes` and `sha256` equal the pin's. A test also checks the reverse: every file row of every shipped stack has a pin pointing at it.
- **Fit rules.** Memory needed is the package size times 1.25 plus 1 GiB. Available memory is the dedicated GPU's VRAM with a backend the runtime has a build for, 65% of unified memory on Apple silicon (D27), or system memory minus 4 GiB on the processor. A model that does not fit the GPU but fits the memory runs on the processor and is labelled slower. On the processor the ladder starts at Q8_0; elsewhere it takes the highest rung that fits (D26). These constants are a starting heuristic and **unverified**.
- **Option labels** follow D19: "Open models on this computer", "Connected services", "External Skills", "Native coding". The licence heads-up is one short clause: the revenue limit and the credit line.
- **Option C for sound** points at the catalog entries `owoevan/music-production` and `owoevan/sound-effects` by id (`catalog: { domain, entry }` in the stack). The triage reads the licence line and the caution from `external-skill-catalog` and copies no licence text into the stack; with no catalog installed, or no entry for a need, it leaves C out and says why in plain words.
- **A licence that forbids commercial use** is skipped for company work and offered with a "personal use only" heads-up for personal work. This is the team's reading of D22 together with the research rule; the maintainer should confirm it. No model in the sound stack has such a licence.
- **Hugging Face CLI version.** The stack names the `huggingface_hub` version (`hubVersion`), pinned in the tested-pins list; `fetch-stack.mjs` refuses to run without it.

## What IMG-1 settles

**Team TRI design**, open to the maintainer's review. IMG-1 adds the image stack on the same scripts.

- **Runtime**: stable-diffusion.cpp `master-1117-0d71f96` (2026-11-22), one pinned tag, `candidate` until a pilot. The runtime card has nothing image-only in it, so the video stack can reuse it.
- **Default set** (D32): Z-Image Turbo for images and FLUX.2 klein 4B for edits. Both are Apache-2.0, served by ungated `leejet`, `unsloth` and `Comfy-Org` mirrors. Each package is three files in named slots (`diffusion_model`, `llm`, `vae`).
- **Image fit**: the files of a package are summed (× 1.25 + 1 GiB). A new verdict, `fits-offload`, applies when only the diffusion model fits a CUDA, ROCm or Vulkan card and the rest fits in system memory. It counts as a good fit for the recommendation. On a processor the Q4 rung is tried first (`cpuPrefer`). Never below Q4.
- **Option C families**: a stack entry may point at several catalog entries (`catalog.entries`). The card names the count and one licence line per distinct licence and pin.
- **Shared script changes**, general and opt-in per entry, so sound is unchanged: the pickle refusal (D26) in the stack validation and in `fetch-stack`; `unzip` for Linux zip archives (GNU tar cannot read them); option B and the question worded per modality.

## What VID-1 settles

**Team TRI design**, open to the maintainer's review. VID-1 adds the video stack on the same scripts and the same pinned runtime.

- **Runtime**: stable-diffusion.cpp `master-1117-0d71f96`, as for image. No second runtime pin and no new tested-pins runtime row.
- **Models** (D33): Wan 2.2 A14B (text to video and image to video, two experts each), Wan 2.2 TI2V 5B (both needs) and Wan 2.1 T2V 1.3B for the weakest graphics cards. All are Apache-2.0, so company use is allowed. Files come from ungated `QuantStack`, `city96` and `Comfy-Org` mirrors, never a pickle. Each stack entry names its prompting card in `promptGuide` (`wan22-a14b.md`, `wan21-1-3b.md`).
- **Video fit**, a heuristic (entries marked `fit: "largest-component"`): the largest single file × 1.25 plus an activation allowance for the clip size must fit the card, and the sum of the files × 1.1 + 4 GiB must fit system memory; on Apple silicon the same test against 65% of unified memory. The allowance (2, 3 or 5 GiB) is an estimate with no published source. One claimed measurement stands behind it (7.1 GiB for Wan 2.1 1.3B Q4 at 832 × 480 and 65 frames). It is tuned after the first smoke tests.
- **Too slow for generated video** (O1): a machine with no graphics card or Metal is classed by type, nothing is tried, option A is one "not suitable" line and option C is recommended (HyperFrames and the catalog's other video entries, composed motion and not photoreal footage). On a Mac the Metal build is slow for video, so C is recommended there until the MLX card of VID-3.
- **Large downloads** (O2): above 20 GB there is a separate go-ahead, and the count includes what the project already holds for video. The A14B sets (23 to 37 GB) need it alone.
- **Smoke test** (D29): written and bounded, not run. Video only on a graphics card or a Mac; one 832 × 480 clip of 33 frames with the smallest fitting set, a 20-minute cap, stopped when the projected time passes twice the estimate.
- **Shared script changes**, additive: video code lives in its own file, and the shared scripts gain only new map keys and one-line dispatches, so sound and image output is unchanged.
- **Not decided here**: LTX-2.5, HunyuanVideo 1.5, the MiniMax family and the MLX route (VID-2 and VID-3).

## Consequences

- TRI-0 records the decisions. TRI-1 grows the sheet and adds the merge command. TRI-2 builds `creative-tech-triage` with sound first. TRI-3 adds dated service costs, the Comfy Cloud card and live credit balances shown without storing them. IMG-2 builds the local photograph rung after the image stack in IMG-1.
- The release gates require an install proof for each new or newly wired Skill. Each stack entry needs the licence line, recorded acceptance and allowed-source check before a download. A live claim requires the pilot for its machine class.
- No model has run and no real-machine pilot has taken place. Every speed, memory and setup-time figure is an **unverified** estimate. The ComfyUI locations used by the probe are **unverified**. TRI-1's tests exercise the Windows, macOS and Linux probes only against fixtures, with no real machine probe.
- Consent drift is a risk across the use, region, option, large-download, machine-wide install and licence questions. Test the asking reference as one journey so each answer stays tied to what the user approved.
