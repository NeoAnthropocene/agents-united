# Fit rules

Every constant on this page is a **starting heuristic, unverified** on real machines (O9). The source is the triage report of 2026-11-29 and Plan 053 (D21, D26, D27); no model has run. Tune the constants after the first smoke tests and the maintainer's pilots. `triage.mjs` and `hf-fit.mjs` share one implementation of these rules.

## Inputs from the sheet (schema 4)

`os.family`, `os.architecture`, `memoryGiB`, `freeMemoryGiB`, `unifiedMemory`, `gpus[]` (`name`, `vramGiB`, `kind`, `driver`), `gpuBackends` (`cuda`, `rocm`, `vulkan`, `metal`), `freeDiskGiB`, `tools.uv`, `tools.python`, `tools.ffmpeg`.

## Sizes and need

- Package size S is the sum of its files' bytes. GiB is bytes / 2^30.
- Memory needed = S in GiB x 1.25 + 1 (starting heuristic, unverified). The 1 GiB covers the runtime.
- Disk needed = sum of the picked files x 1.2 + the runtime build's bytes. Free disk below that gives `no-fit` with reason `disk`. Free disk unknown gives the note "free disk unknown".

## Device, the first that applies

1. **Apple silicon** (macOS, arm64, unified memory, Metal `present` or `not determined`): device `metal`, available = 0.65 x `memoryGiB` (D27; a common working figure, unverified).
2. **A dedicated GPU** with a known `vramGiB` and a backend that the runtime has a build for on this OS and that the sheet marks `present`. NVIDIA uses `cuda`, else `vulkan`. AMD uses `rocm`, else `vulkan`. Intel uses `vulkan`. The vendor comes from the GPU name. With several GPUs, take the largest VRAM that has a `present` backend and a matching runtime build. Available = `vramGiB`.
3. **Otherwise `cpu`**: available = `memoryGiB` - 4 (for the OS and the agent).

If `memoryGiB` is unknown, no fit can be judged: the verdict is `unknown` and the triage asks for the probe.

## Precision ladder (D26)

`f16` (`bf16` when the package has no `f16`), `q8_0`, `q6_k`, `q5_k_m`, `q4_k_m`. Never lower. `f32` only for a package that ships only `f32` (the voice isolator).

- On `cpu`, start at `q8_0`: audio.cpp's own report says Q8 runs faster than 16-bit on CPU (a claim, not run here).
- On `metal` or a GPU, take the highest rung whose memory need fits the available memory.

## Verdicts

- `fits`: on a GPU or Metal.
- `fits-slow`: on the CPU. A GPU that does not fit falls back to the CPU when RAM fits. Apple silicon never falls back, because its memory is shared.
- `no-fit`: no rung fits anywhere, or the disk is too small, or the runtime has no build for the machine (reason `no runtime build`).
- `unknown`: memory unknown.

Free memory below the need adds the note "close other programs first". It never changes the verdict.

## Entry flags and licence notes

- `goodFitOnly: true` on a stack entry: the entry is tried only where its fit verdict is a good fit, meaning `fits` or `fits-offload` (a graphics card or the Apple chip). On a machine that would run it only on the processor it is skipped with the note "it is offered only where it fits well, and here it would run slowly", and the next entry is used. The larger Qwen3-ASR model uses this, so a machine without a good graphics card keeps the smaller one.
- The optional `licence.note` is non-empty text printed after the licence terms on the option card and stack page for both company and personal use.

## Setup time and large downloads

- Setup minutes = ceil(downloadGB x 8 x 1000 / 100 / 60) + the runtime's setup minutes. downloadGB is bytes / 1e9. The text always says "assuming a 100 Mbit/s connection" (D21).
- A download above 20 GB is a large download (O2): it needs its own go-ahead after the pick ([asking](asking.md)). `fetch-stack.mjs` counts what the project already holds for the modality plus each run.

## Several needs and little disk

The picks never depend on the order the needs are given in. The need that the fewest option A entries cover is fitted first, then the others in the modality's own order (a modality without its own list uses alphabetical order) (sound: music, music with vocals, sound effects, speech, speech to text, voice isolation, music cover; image: images, image edits, images that follow a reference image's colour regions and depth (`image-control`); video: video from a text prompt, video from a still image). An entry already chosen for one need is reused for another at no extra disk. So when the disk holds only one set, one entry that covers both needs is picked rather than one need left uncovered. The picks are shown in the order the user gave.

## Machine class and the label (O9)

Classes: `apple-silicon`, `nvidia-<vram rounded>gb`, `amd`, `intel-gpu`, `cpu-only`. Every option A route is labelled `unverified on <class>` unless the stack entry's `pilots` names that class with a date and evidence.

## ComfyUI image entries: the staged rule

An image entry with `runtime: "comfyui"` and `fit: "comfy-stage"` pins one diffusion model, one or two text encoders, one VAE, at most one LoRA and at most one depth model in each package. Every staged file ends in `.safetensors`. A LoRA is optional unless the entry sets `loraRequired: true`; required LoRAs outside image-edit-only entries need `workflow.loraTemplates` naming every template that loads them, and that list may contain only `workflow.templates` paths. Every file names its precision and repository pin. `minComfyui` and `minComfyuiReason` record the core floor. The workflow has no custom nodes and carries its repository pin, one SHA-256 per template, licence, HTTPS source and read date; dated listing `evidence` supports the download budget. A `gated: true` file comes only from `entry.maker` or one of `entry.makers`, never an `ALLOWED_OWNERS` mirror. Gated files require sign-in and a pinned Hugging Face model card with a gate notice.

The card fit is a heuristic: the largest loading stage (all text encoders, the diffusion model with a required LoRA, the VAE, or the depth model) x 1.25 + 1 GiB must fit the largest NVIDIA CUDA card. System memory must hold the whole package x 1.1 + 4 GiB. Disk is new files x 1.2 plus earlier picks. Package precision is the diffusion file precision, in the maintainer's order: `int8` / `int8_convrot`, then `fp16`, then `bf16`; `fp32` is encoder/VAE-only. A `depth_model` file must be `fp16` or `bf16`. Paths suggesting `w4a8`, `mixed` or `fp8` are refused in favour of that order. `nvfp4` is refused because the sheet records no compute capability yet, so such a file cannot be checked; the int8 file is the pick anyway.

A card-only failure has reason `memory`; a package that fits the card but not system memory leaves reason `system memory`. The route is **not offered** on any Mac (reason `no ComfyUI image route on a Mac yet`), AMD or Intel, and requires an NVIDIA card with CUDA. If ComfyUI is absent and Desktop cannot be installed on the system, the reason is `ComfyUI Desktop unavailable for this system`. These are cautious readings of ComfyUI's code and delivery, not shown hardware limits. Required `bestAt` text is a one-line use case of at most 90 characters, without superlatives or a sentence break; interior dots such as `FLUX.2` and `1.5x` are allowed. A route choice lists only the picks it changes, in modality need order: one is `Best at: <bestAt>.`, several are `Best at: <need name>: <bestAt>; <need name>: <bestAt>.`, unless one entry's text covers them all, which is said once as `Best at: <bestAt>.`. The default choice uses the default picks for the changed needs, and the label `Default (Recommended)` appears only when at least one choice has `Best at:` text. An entry with `sameModelAs` may set `installWhen`: `"below-maker-size"` offers the ComfyUI install only when the stable-diffusion.cpp pick of the same model is below the maker's own sizes, and `"never"` means the card never asks to install ComfyUI for that entry; it is offered only where ComfyUI is found. A static ComfyUI `alternative` entry without `sameModelAs` may also set `installWhen: "never"`. Optional `extras` name pinned prompt rewriters; they are never fetched or fitted and each adds an explanatory card note.

The image stack offers Z-Image Turbo for generation and MOSS-Image as a recorded alternative for generation or edits when ComfyUI is found and each package fits. The MOSS-Image package includes the edit LoRA. Only the edit template loads it. For `image-control` alone, the personal-only Color & Depth Control alternative carries its Best at line on option A. After the user chooses A, record its sole route before the licence step. [Image stack](stacks/image.md)

Every licence of a staged ComfyUI image or sound entry states `commercial` (yes, no, conditional or unclear) and an https `url`. On these staged entries, `fileLicences` (`{ "<path>": <licence> }`) scopes a licence to a single pinned file path (unambiguous across the entry's repositories) and appears last in `entryLicences`; `needsAcceptance: true` (requiring non-empty `forbids` and an HTTPS `url`) and `forbids` may sit on the primary `licence`, a `licences` entry or a `fileLicences` entry. Any licence with `commercial: "no"` on a staged entry must set `needsAcceptance: true` unless it carries `offerForCompany: true` with an `alternative` label; `commercial: "conditional"` licences validate with or without `needsAcceptance`. Two licences of one entry sharing an effective name must have identical terms, and the option card and route choice put the `needsAcceptance` step first before any install, sign-in or fetch step.

## ComfyUI sound entries

A sound `comfy-stage` package uses one `checkpoint` or the `diffusion_model` / `text_encoder` / `vae` split. A checkpoint can run alone or with up to two external text encoders. A split can have a second text encoder. The shared image and sound fit counts both text encoders together. The checkpoint, diffusion model, VAE and cover helper (`audio_encoder`) each load as a separate stage. The largest stage sets the card budget, and the whole package counts toward system memory. Sound files use `int8`, `int8_convrot`, `fp16` or `bf16`. The VAE slot also accepts `fp32`, the precision of the MiniMax DAV decoder. A checkpoint accepts `fp32` too, ranked after `bf16`, because Stable Audio 3 Medium publishes no smaller file; the fetch takes an `fp32` package only when the entry has no smaller one.

A fitting ComfyUI sound route comes first on NVIDIA with CUDA when the sheet finds ComfyUI. The stack can name audio.cpp as an alternative in `routeOrder` using `comfyui-found`. When ComfyUI is absent, audio.cpp is the only local lane. Give a workflow with an `audio_encoder` its own `music-cover` entry so other tasks do not fetch or budget the helper.

## Video: the largest-component rule

An entry marked `fit: "largest-component"` (video) is fitted differently: the largest single file × 1.25 + an activation allowance for the clip size must fit the card (or 65% of Apple unified memory), and the sum of the files × 1.1 + 4 GiB must fit system memory. A machine with no graphics card or Metal is classed **too slow for generated video**: option A is one line and nothing is tried. The rule is a heuristic, the allowance table is an estimate, and the reasons are in [video](video.md).
