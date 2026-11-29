# Video tech stack research: Option A (open models on this computer)

This file fills the **video** gap in [tech-triage-report-v2.md](tech-triage-report-v2.md), sections 3 and 6. It is the video counterpart of the sound catalogue in sections 2 and 5 of that report, uses the same fields, and keeps your settled decisions. Image and 3D are covered in sibling threads.

Research only. The repository `NeoAnthropocene/agents-united` `dev` was freshly cloned at `55bbb70` (2026-11-28 15:22 +0100). Outside sources were read on 2026-11-28:

- `leejet/stable-diffusion.cpp`, cloned for reading at `fb226da` (latest release tag `master-1151-d68f288`, 2026-11-28).
- `0xShug0/audio.cpp`, cloned for reading at `604904a`.
- Hugging Face file lists and model APIs for the repos named below.
- The model licences, model cards, ComfyUI and diffusers docs, and third-party timing reports, as cited.

Nothing was installed, downloaded (apart from public file lists and pages), committed or pushed.

**Updated 2026-11-29** with your answers to the image report, which apply here too:
- licence first, then download only from ungated mirrors by leejet, city96, unsloth, QuantStack, Comfy-Org or timm (timm added 2026-11-29), or from the maker's own repo (section 4b);
- Python tools are installed with **uv** (your rule of 2026-11-29), never with plain pip;
- an index of MengTo/Skills' video Skills, pinned and fetched one at a time (section 8b);
- Blockout (from the 3D catalog) as a free previs and first/last-frame guide; a full guide-video mode waits for a Wan VACE-Fun stack (section 8c);
- a per-case file-format rule for video (GGUF quant by memory for sd.cpp, int8-convrot safetensors for LTX-2.5 in ComfyUI, MLX on Macs, never pickles), feeding the shared format rule (section 4d);
- one shared Hugging Face route: the `hf` CLI through uvx does checks, sign-in, download and verification; only LTX-2.5 needs a sign-in (section 4c);
- a tested-pins list plus an agents-factory routine for every runtime we tell users to download (section 8a);
- the USA question only when a MiniMax-H3 model would be the pick (section 2a);
- Comfy Cloud as an Option B service (section 8).

**Updated again 2026-11-29** after your comments on section 11:
- the WanGP licence is now read (section 1b);
- an existing ComfyUI can be detected cheaply and offered (section 1a);
- older models are dropped so the catalogue focuses on newer ones (section 2b).

**Updated a third time 2026-11-29** after your comments on section 12:
- CPU-only machines are judged by machine class alone; no smoke test there, and generated video is not offered (sections 6 and 7);
- Apple silicon gets a fixed order with sd.cpp's Metal build last and a warning (section 1c);
- real timings were searched for; what was found is cited, and every other speed is marked as an estimate (section 7);
- LTX-2.5 is now one stack: the int8-convrot files in ComfyUI, from ComfyUI's own guide. LTX-2.3 and the sd.cpp LTX GGUF stacks are dropped (sections 3 to 5);
- the HunyuanVideo licence you linked is read in full (section 2c);
- the FastMetal sizes are read (section 1c);
- when ComfyUI is found, the official local Comfy MCP is suggested as the way to drive it (section 1a, your reply of 2026-11-29).

**Verified** means I (or a researcher on this thread) read it in source, a file listing, a release listing or the licence text. **Claimed** means a README, a model card, a blog, an issue or a forum post says it. **Estimate** means our own arithmetic or judgement, to be calibrated by the 5-second smoke test.

> As before, this container cannot reach `huggingface.co`. File lists were read through Firecrawl from the public API (`/api/models/<repo>/tree/main?recursive=true`). An agent on your own computer would reach Hugging Face directly.

---

## Summary

1. **Video is a different weight class from sound.** A usable local video stack is 7 to 42 GB to download. That is about 10 minutes to 1 hour of setup at 100 Mbit/s. It needs a real GPU or an Apple silicon Mac to be practical.
2. **CPU-only video generation is not practical, and the machine class is enough to say so.** Diffusion video runs on a GPU; a CPU with shared memory is always far slower. Nobody publishes a measured CPU-only timing, and our estimate is 1 to 3 hours for a 2-second, low-resolution clip. So a CPU-only or integrated-graphics machine is classed "too slow for generated video" with no test, and **Option C (Remotion or HyperFrames, composed video) is the local route** there.
3. **One runtime covers almost everything: stable-diffusion.cpp** (MIT). It is the image and video sibling of audio.cpp: C++ on ggml, prebuilt binaries, no Python, GGUF files, and CPU, CUDA, Vulkan, Metal and ROCm. Its docs cover Wan 2.1/2.2, LTX-2.3/2.5, HunyuanVideo 1.5, LingBot-Video and MiniMax-H3 (verified). Unlike audio.cpp, it has **no model manager**, so our stack file must carry the pinned file list itself. **The one exception is LTX-2.5, which runs in ComfyUI** (point 4).
4. **Default model family: Wan 2.2 (Apache-2.0, no licence heads-up).**
   - TI2V-5B for 8 to 16 GB GPUs and 16 GB+ Macs.
   - A14B for 24 GB GPUs and 36 GB+ Macs.
   - Wan 2.1 1.3B for the smallest machines.

   **LTX-2.5** is the pick when the clip needs **synced audio**. Following your comment, it is offered only as the **int8-convrot build in ComfyUI** (about 38.7 GB, 24 GB GPU recommended). It is free only under USD 10M yearly revenue, which needs a heads-up.
6. **On Apple silicon, sd.cpp is never the first offer.** Its Metal build is "highly inefficient" by its own docs. Macs get the MLX port first, then a ComfyUI the user already has, and sd.cpp Metal last with a warning (section 1c).
5. **Usage intent comes first** (your ruling of 2026-11-28 in the image thread). The triage asks once whether the work is a personal project or commercial, client or copyright-sensitive work, and then offers models to match (section 2a). No model is dropped for its licence alone.
   - For video this mostly changes the heads-ups. None of the catalogued video models is non-commercial-only.
   - **Two models are limited by region, not by use**, so asking about intent does not settle them. HunyuanVideo 1.5's licence does not apply at all in the EU, UK or South Korea. MiniMax-H3 grants no rights in those regions or the USA. You approved the rule (2026-11-28, in the 3D thread): the same once-per-project question adds "Are you or your client in the EU, UK or South Korea?", and region-restricted models appear only on a "no". MiniMax-H3 also needs the user to be outside the USA (section 2a).

---

## 1. Runtimes

| Runtime | What it is | Licence | Video models (docs) | Install shape | Fit for the Skill | Status |
|---|---|---|---|---|---|---|
| **stable-diffusion.cpp** ([repo](https://github.com/leejet/stable-diffusion.cpp)) | C/C++ diffusion inference on ggml; CLI `sd-cli` plus a server with a Web UI | MIT | Wan 2.1/2.2 (T2V 1.3B/14B, I2V, FLF2V, VACE, A14B, S2V, TI2V-5B), LTX-2.3 and LTX-2.5 (with audio), HunyuanVideo 1.5, LingBot-Video, MiniMax-H3. No CogVideoX. | Rolling release tags with prebuilt zips: Windows CPU (18 MB), CUDA 12 (401 MB plus a 537 MB cudart zip), Vulkan, ROCm; Ubuntu 24.04/26.04 CPU and Vulkan, ROCm; macOS arm64. **No Linux CUDA prebuilt** (use Vulkan or build from source). Unzip into the project folder. | **Primary runtime for Option A video.** It runs with no Python and no machine-wide install. It has the memory controls we need: `--offload-to-cpu` (idle parts wait in RAM), `--vae-tiling` (smaller VAE memory spike), `--max-vram`, `--params-backend cpu\|disk`. | Verified (clone, README, `docs/models/{wan,ltx2,hunyuan_video,lingbot_video,minimax_h3}.md`, `docs/guides/performance.md`, release page) |
| ComfyUI ([repo](https://github.com/Comfy-Org/ComfyUI)) + ComfyUI-GGUF ([repo](https://github.com/city96/ComfyUI-GGUF)) | Node-graph app (Python, PyTorch) with official video workflows | ComfyUI GPL-3.0; ComfyUI-GGUF Apache-2.0 | Widest model coverage; official Wan 2.2 workflow says "the Wan2.2 5B version should fit well on 8GB vram with the ComfyUI native offloading" ([doc](https://docs.comfy.org/tutorials/video/wan/wan2_2)) | Windows portable build, Desktop app, or manual Python install; GGUF node is a git clone plus `pip install gguf` | **Offered when already installed** (section 1a): detection is cheap and read-only. **Also the only runtime for LTX-2.5** (your ruling): when LTX-2.5 is the pick and no ComfyUI is found, installing it is shown as a step first. It is a much bigger install (Python, PyTorch, CUDA wheels) than sd.cpp. GPL only matters if we vendored it, and we would not. | Claimed (repo pages, docs); LTX-2.5 guide read 2026-11-29 |
| Apple MLX ports: **FastMetal-QAD** (Hao AI Lab / FastVideo, Apache-2.0) and **Phosphene** (Mac app, MIT) | Distilled Wan checkpoints (FastMetal) and LTX-2.5 / MiniMax-H3 (Phosphene) on Apple's MLX | Apache-2.0 / MIT (code) | Wan 1.3B/5B/14B; LTX-2.5; MiniMax-H3 | Python/MLX or a Mac app | **The first Mac path** (section 1c). Faster on Macs than sd.cpp's Metal path, according to their own figures. FastMetal sizes now read: 1.4, 4.9 and 14 GB. | Claimed (FastMetal [blog](https://haoailab.com/blogs/fastmetal/) and HF cards; [ml-explore/mlx discussion #4838](https://github.com/ml-explore/mlx/discussions/4838)) |
| WanGP / Wan2GP ([repo](https://github.com/deepbeepmeep/Wan2GP)) | "AI Video Generator for the GPU Poor": Wan, LTX, Hunyuan, MiniMax-H3 with heavy offloading; "8 GB of VRAM is enough to get started" | **WanGP Community License 2.0**: free for personal, company, agency and client work; a credit only when an output itself is sold (section 1b) | Many | One-click scripts, Pinokio, conda/pip (PyTorch 2.10, CUDA 13), Docker | **Allowed by its licence for our use**, but it **auto-downloads its own model files from `DeepBeepMeep/*` on Hugging Face**, which is not one of your allowed sources (open question 7). | Licence verified at `f1fcb1e`; rest claimed |
| diffusers (Hugging Face) | Python pipelines with CPU and group offload | Apache-2.0 | Wan, LTX, Hunyuan, CogVideoX | pip + PyTorch | Reference only. Wan 1.3B needs "8.19 GB" VRAM and the example "requires ~13GB" (claimed, diffusers Wan docs). | Claimed |
| audio.cpp, family `minimax_h3` | The audio runtime from the sound catalogue; H3 also outputs video | Runtime Apache-2.0; **weights: MiniMax H3 Community License** | MiniMax-H3 only, video off by default (`return_video=true`, default 1344×768, 124 frames, 24 fps) | Same as sound | **Do not use for video.** The model spec marks it experimental and audio-focused. Its only benchmarks are audio-only. The licence excludes four territories (section 2). | Verified (source, `docs/model_licenses.md` line 97, HF file list) |

### 1a. Using a ComfyUI the user already has (your comment of 2026-11-29)

**Yes, it is easy to check, without installing anything and without the internet.** The fallback probe (`probe-extra.mjs`) runs three read-only checks:

1. **Is it running?** Send `GET http://127.0.0.1:8188/system_stats` (the default port), and also port 8000. ComfyUI answers with its version, the Python and PyTorch versions, and each GPU with total and free VRAM (verified, [server routes doc](https://docs.comfy.org/development/comfyui-server/comms_routes)). `GET /object_info/UnetLoaderGGUF` then shows whether the GGUF loader node is installed.
   - Keep only the version and device fields. The same answer also returns the full launch command line (`argv`), which can contain private paths ([issue #15821](https://github.com/comfy-org/comfyui/issues/15821)).
2. **Is Comfy Desktop installed?** Look for its documented folders (verified, [Desktop settings doc](https://docs.comfy.org/installation/desktop/usage/settings)):

   | System | App data | Installs |
   |---|---|---|
   | Windows | `%APPDATA%\Comfy Desktop` | `%LOCALAPPDATA%\Comfy-Desktop\ComfyUI-Installs` |
   | macOS | `~/Library/Application Support/Comfy Desktop` | `~/ComfyUI-Installs` |
   | Linux | `~/.config/comfyui-desktop-2` | `~/ComfyUI-Installs` |

   Older Desktop versions kept a `basePath` in `%APPDATA%\ComfyUI\config.json` (claimed, forum answer by a Comfy developer).
3. **Is the `comfy` CLI on the PATH?** If so, `comfy which` names its workspace (claimed).

A **portable or hand-made install** that is not running has no fixed place, so it cannot be found without searching the disk. Then the lead can ask one short question: "Do you already use ComfyUI? If so, start it once." The probe never searches the whole disk.

**What the triage does with a found ComfyUI:**
- It offers Option A as **"Use open-source models in your ComfyUI"**. Nothing to install for the runtime; only model files are downloaded. PyTorch gives it CUDA, ROCm and Apple MPS, and it runs every model in this catalogue, including some sd.cpp lacks.
- The agent drives it through ComfyUI's own API: it posts a workflow in API format to `/prompt`, then reads `/history` and fetches the output. Each stack gets a pinned workflow template, written for a tested ComfyUI version range.
- **Models stay inside the project folder**, by your rule. Doing that needs one setting in the user's ComfyUI: add the project's models folder as an extra model folder (Desktop "Manage Storage" or `extra_model_paths.yaml`). That changes the user's own install, so the lead asks once before doing it.
- The tested-pins list gets two entries: a ComfyUI version range and a ComfyUI-GGUF commit (plus the Comfy MCP pins below).
- Speed: GPU timings from ComfyUI users apply directly (section 7). On Macs, MPS speed for video is not measured.

**Comfy MCP, suggested when ComfyUI is found (your reply of 2026-11-29).** Comfy-Org publishes an official local MCP server, [`comfy-mcp`](https://github.com/Comfy-Org/comfy-mcp), that drives the ComfyUI on the user's own machine ([docs](https://docs.comfy.org/agent-tools/mcp), read 2026-11-29):

| Topic | What the docs and PyPI say |
|---|---|
| What it does | `server_info` (is ComfyUI running, which workspace), `run_workflow`, `wait_for_job`, `fetch_outputs(prompt_id, out_dir)`, `validate_workflow` against the live install, `search_models` (model files on disk), `search_nodes` / `get_node` (custom nodes included), `search_templates` / `fetch_template`, `launch_comfyui` / `stop_comfyui` |
| Install | The docs say `pip install comfy-mcp` (0.11.0, 2026-11-16, Python 3.10+) plus `comfy-cli>=1.14.0` on the PATH. **By your uv rule we use** `uv tool install comfy-mcp==0.11.0` and `uv tool install "comfy-cli>=1.14.0"`, which put each in its own isolated environment with the command on the PATH (the uv form is our choice, not in Comfy's docs). An existing ComfyUI is pointed to with `comfy set-default <path>`. Registered in Claude Code with `claude mcp add comfy-mcp -- comfy-mcp` (a `COMFY_BIN` path if `comfy` is in a virtualenv). |
| Clients | Needs a client that starts a local stdio server: Claude Code, Claude Desktop, Cursor. Not claude.ai on the web. |
| Licence | AGPL-3.0-or-later, or a Comfy commercial licence (PyPI). We only tell users to install and run it; we do not change or host it, so the AGPL terms do not reach our repo. |
| Cost | Local runs are free; only partner-model nodes spend Comfy credits. |
| Comfy's own hardware advice | Mac: use the cloud for open-weight video ("will not run at a workable speed on the Apple GPU"). PC: 24 GB+ VRAM handles video; 8 to 24 GB "video will be slow or will not fit"; under 8 GB, cloud. This matches our tiers and the Mac warning (section 1c). |

**How the triage uses it.** When ComfyUI is found and the user's agent can run local MCP servers, the Option A text adds one step for the user to accept: "Add Comfy's official MCP so your agent can run your ComfyUI (a small Python install with uv, about 2 minutes)." With it, the agent checks a workflow with `validate_workflow` before a slow run, sees which models are already on disk, and copies results straight into the project folder with `fetch_outputs`. If the user declines, or the client cannot run local servers, the agent uses ComfyUI's `/prompt` API directly, as above. Both routes need the same one-time "extra model folder" question.

**Recommendation.** When ComfyUI is found with a usable GPU, its variant of Option A ranks equal to sd.cpp and wins when it already has the GGUF node. When it is not found, the triage never installs it on its own. **The one exception is LTX-2.5** (synced sound), which runs only in ComfyUI: then Option A's text names "install ComfyUI (Desktop app)" as a step first, with its size and time, and the user decides.

### 1b. WanGP's licence, read (2026-11-29)

The [WanGP Community License 2.0](https://github.com/deepbeepmeep/WanGP/blob/f1fcb1e169d86abfcefe6aeb72cd670c25090456/LICENSE.txt) at the commit you linked (verified, read in full):

| Question | Answer in the licence |
|---|---|
| Personal, company, studio, agency or client work? | **Allowed and free** ("Free Use", sections 1.8, 3 and 5.3), including scripted and headless use on your own machine (3.2, 7.1). |
| May outputs be sold? | **Yes** (6.1). A credit such as "Made with WanGP" is needed **only for a Direct Output Sale**: selling or licensing the output itself, for example stock clips (1.7, 6.2). Client work where the customer pays for production is **not** a Direct Output Sale and needs no credit (1.7c, 6.5c). |
| What is not allowed without a paid licence? | Selling WanGP, white-labelling it, embedding it in a paid product, or offering paid API, SaaS or hosted access to it (1.9, 5.2). |
| Models? | Model weights keep their own licences (2.2). WanGP's licence covers only its own code. |
| Abuse rules | An acceptable-use section (10) bans clearly abusive uses. |

**What it means for us.** Agents United only points users to WanGP and never sells or embeds it, and the user runs it locally for their own or client work. So the licence allows our use. The option text would carry one short heads-up for commercial intent: "If you sell the clips themselves, credit WanGP."

**The real blocker is downloads, not the licence.** WanGP fetches its own converted model files automatically from `DeepBeepMeep/*` repos on Hugging Face. Some are `.pth` pickles, and some are quanto int8 builds (verified on the [repo page](https://huggingface.co/DeepBeepMeep/Wan2.1/tree/main)). `DeepBeepMeep` is not among your allowed sources. It also installs a pinned PyTorch build (2.10 with CUDA 13, verified in its Getting Started doc), which is several GB. Open question 7 asks whether to allow it.

### 1c. Apple silicon: what is offered first (your comment of 2026-11-29)

**sd.cpp on Macs is weak today.** Its own `docs/build.md` says Metal has "some issues … on very large matrices, making it highly inefficient at the moment" (verified). The macOS release asset does not say whether Metal is enabled (image thread). Nobody has published an sd.cpp video timing on a Mac.

So on a Mac, Option A is built from this order, and the first path that fits is the one offered:

1. **FastMetal-QAD (MLX).** The only path with published Mac video timings. Sizes, read on the [Hugging Face cards](https://huggingface.co/FastVideo/FastMetal-5B-QAD) and the [blog](https://haoailab.com/blogs/fastmetal/) (claimed):

   | Checkpoint | MLX int8 DiT | Output | Mac it needs |
   |---|---|---|---|
   | [FastMetal-1.3B-QAD](https://huggingface.co/FastVideo/FastMetal-1.3B-QAD) | 1.4 GB | 480p, 77 frames | 16 GB+ |
   | [FastMetal-5B-QAD](https://huggingface.co/FastVideo/FastMetal-5B-QAD) | 4.9 GB | 720p, 121 frames | 16 GB+ |
   | [FastMetal-14B-QAD](https://huggingface.co/FastVideo/FastMetal-14B-QAD) | 14 GB | 480p | 36 GB+ |

   All three are 3-step distilled Wan models with a 22 MB preview decoder (TAEHV); the text encoder and VAE come on top. Two catches: it needs Python 3.11 with PyTorch, transformers and MLX plus a clone of the FastVideo code (set up with `uv` in a project-local environment, by your uv rule), and its files come from `FastVideo/*`, which is not one of your allowed sources (open question 8).
2. **A ComfyUI the user already has**, running on Apple's MPS (section 1a). Video speed on MPS is not measured.
3. **sd.cpp with Metal, last, with a warning.** The option text says: "Slow on Mac: this runtime's Mac support is still inefficient, so expect much longer waits than on a graphics card. A 5-second test after setup shows the real speed."

**When only path 3 fits, Option A is not the recommendation.** The lead marks C (composed video) or B as recommended, and A carries the warning above.

LTX-2.5 on a Mac: your ruling allows only the int8-convrot build in ComfyUI. Whether those int8 files run on MPS is not documented (the ComfyUI guide is written for NVIDIA). Phosphene, the Mac app with measured LTX-2.5 times, uses its own MLX conversion instead. Until one of these is checked, LTX-2.5 is not offered on Macs.

**The lead you asked me to check (audio.cpp's MiniMax-H3 video files, about 32 GB) holds up.** The verified HF folder `audio-cpp/audio.cpp-gguf/MiniMax-H3-Q4-GGUF` holds:
- `dit.gguf` 15.50 GB, or `dit_int8.gguf` 17.42 GB;
- `text_encoder_q4_k.gguf` 15.27 GB;
- `video_vae.gguf` 1.37 GB;
- audio VAEs of about 0.3 GB each.

A Q4 set is about 32.7 GB. On an RTX 5090, an audio-only run peaked at 16.5 GB (Q4 DiT) and 18.4 GB (INT8 DiT) (verified as published).

---

## 2. Models: licence and commercial use

| Model | Licence | Commercial use | User-facing heads-up (if offered) | Evidence |
|---|---|---|---|---|
| **Wan 2.1 / 2.2** (Wan-AI, Alibaba) | Apache-2.0 | Yes | none | HF licence tags verified; cards claimed |
| **LTX-2.5** (Lightricks) | LTX-2.x Community License | **Conditional:** "Entities with annual revenues of at least $10,000,000 … are required to obtain a paid license" (affiliates counted through Control). Cannot be used to train competing models. | "Free while your business earns under USD 10M a year; above that, a paid licence from Lightricks." | Clause verified in [LICENSE-2_x](https://github.com/Lightricks/LTX-2/blob/main/LICENSE-2_x) |
| **HunyuanVideo 1.5** (Tencent) | Tencent Hunyuan Community License | **Conditional:** territory excludes the **EU, UK and South Korea**. Above 100M monthly active users, ask Tencent. Outputs must not be used to improve other AI models, plus an Acceptable Use Policy (section 2c). | "Not licensed for use in the EU, UK or South Korea. Don't use the clips to train other AI models." | Verified: the HunyuanVideo licence you linked, read in full (section 2c); the 1.5 repo carries the same licence family ([1.5 licence](https://huggingface.co/tencent/HunyuanVideo-1.5/blob/main/LICENSE), extracted by a tool) |
| **MiniMax-H3** | MiniMax H3 Community License | **Conditional:** "Grants no rights in the EU, the UK, South Korea or the USA." Elsewhere, written authorization above USD 20M yearly revenue, and "MiniMax H3" must be shown in the product UI. | Offered only after the region check; commercial work above USD 20M also needs MiniMax's written authorization and the "MiniMax H3" credit | Verified as summarised in audio.cpp `docs/model_licenses.md` (2026-09-21); upstream text not read |
| Kandinsky 5.0 Video Lite (newer, late 2025) | MIT (HF tag) | Yes | Not catalogued yet: not in sd.cpp, and the official run is on an 80 GB H100. Kandinsky 6.0 also exists and is not researched. | Tag verified; specs claimed |
| LingBot-Video (1.3B dense, 30B-A3B MoE) | Apache-2.0 (dense 1.3B; the MoE not checked) | Yes | none; not sized or ranked yet. Not an older model (July 2026), so it stays listed, but it gets no stack until it is sized. | HF licence tag of `robbyant/lingbot-video-dense-1.3b` verified (rev `f9789a7d`); sd.cpp support verified |

**Newer Wan versions.** The Wan-AI organisation on Hugging Face has no 2.5, 2.6, 2.7 or 3.0 repository (verified, org listing sorted by date). Its newest open repos are Wan2.2-Animate-2-14B and Wan-Dancer-14B (July to August 2026). Third parties say Wan 2.5 and later are API-only. That is claimed, and those pages disagree with each other.

---

## 2a. Usage intent first, then the models (your ruling)

You ruled in the image thread: do not exclude licence-restricted models. Ask the user first whether the content is for a personal project or for a company or client where copyright and commercial rights matter, then offer models accordingly. For video this works as follows.

**One question, asked once per project by the lead**, before the A to D question, and recorded in `media/project.json` as `usageIntent`. Image, video, sound and 3D all reuse the answer. The brief's commercial-use field (v2 procedure step 3) already exists; this makes it an explicit question when the brief does not say.

> **Question:** What will the generated media be used for?
> - **Personal or non-commercial project.** All models that fit this computer can be used, including ones whose licences limit commercial use.
> - **Company, client or commercial work.** Only models whose licences allow commercial use are offered. A conditional licence, such as a revenue limit, comes with a short heads-up.
>
> **And:** Are you or your client in the EU, UK or South Korea? *(yes / no)*

**How the video catalogue answers each intent:**

| Licence class | Video models | Personal project | Commercial / client work |
|---|---|---|---|
| Permissive | Wan 2.1/2.2, LingBot-Video dense | offer | offer, no heads-up |
| Conditional on revenue | LTX-2.5 (USD 10M) | offer, no heads-up needed | offer **with the heads-up** |
| Non-commercial only | none among the catalogued video models today | offer | do not offer |
| **Limited by region** | HunyuanVideo 1.5 (EU, UK, South Korea), MiniMax-H3 (also the USA) | offer only on a "no" to the region line (H3: plus a "no" to the USA question, asked only when H3 would be the pick) | the same, plus any revenue condition |
| Runtime licence with a credit rule | WanGP (credit only when the output itself is sold) | offer if allowed by open question 7 | the same, with the credit heads-up |

**Why region is separate from intent.** A territory clause means the licence does not apply at all in those places, for personal use too. So "personal project" does not unlock these models in the EU, UK or South Korea.

**The region rule (you approved it on 2026-11-28, in the 3D thread).** The once-per-project question carries one extra line, "Are you or your client in the EU, UK or South Korea?", recorded as `regionRestricted: true | false` in `media/project.json`. HunyuanVideo 1.5 is offered only on a "no". The same line serves Hunyuan3D in the 3D catalogue.

**MiniMax-H3 needs one more fact, asked only when needed (your answer of 2026-11-29).** Its licence also excludes the **USA**. The once-per-project line stays "EU, UK or South Korea". Only when a MiniMax-H3-family model (H3 FL2VA, Ref2VA or HyperFlow H3 Flash) would be the subagent's pick does the lead ask one more question: "Are you or your client in the USA?" H3 is offered only on a "no". In practice this is rare, because Wan and LTX cover the same machine tiers and rank higher.

**What the user sees.** Nothing changes in the A to D question itself. The subagent only picks among models allowed for the recorded intent, and adds the licence heads-up when one applies. For example, LTX-2.5 for commercial work: "Free while your business earns under USD 10M a year; above that, a paid licence from Lightricks."

---

## 2c. HunyuanVideo licence, read in full (2026-11-29)

You linked the [Tencent Hunyuan Community License for HunyuanVideo](https://huggingface.co/tencent/HunyuanVideo/blob/main/LICENSE) (release date 2024-12-03; Acceptable Use Policy dated 2024-11-05). Read in full (verified). What matters for the triage:

| Topic | What it says | What the triage does |
|---|---|---|
| Territory | The licence "does not apply in the European Union, United Kingdom and South Korea". | The region line already covers it (section 2a). |
| Scale | Above 100 million monthly active users, a separate licence from Tencent is needed. | Not relevant to agency projects; no heads-up. |
| Outputs | Tencent claims no rights in outputs. But outputs, and the model, must not be used to improve any other AI model. | One line in the heads-up: "Don't use the clips to train other AI models." |
| Acceptable use | No military use, no harm to minors, no impersonation or deception, no unlawful surveillance; machine-generated content shown in public must be identifiable as such. | The heads-up for commercial use adds: "Label the clips as AI-generated where they are shown publicly." This matches `video-generation`'s existing disclosure fields. |
| Passing it on | Anyone who distributes the model must include a copy of the licence and a Notice file. | Not relevant: we point to the files, we never redistribute them. |
| Credit | "Powered by Tencent Hunyuan" is encouraged, not required. | No heads-up. |

The 1.5 repo's licence is the same Tencent Hunyuan family; the territory clause was confirmed there earlier with an extraction tool.

---

## 2b. Dropped as older (your decision of 2026-11-29)

You asked to drop the older models and focus on the newer ones first. These leave the catalogue: they get no stack, no licence row and no ranking. They can come back later if a need appears.

| Dropped | Released | Replaced by |
|---|---|---|
| Stable Video Diffusion | 2023 | Wan 2.2 TI2V-5B (image-to-video) |
| AnimateDiff | 2023 | Wan 2.2 |
| CogVideoX 2B / 5B / 1.5 | 2024 | Wan 2.2 TI2V-5B |
| Mochi 1 | 2024 | Wan 2.2 A14B |
| LTX-Video 2B / 13B (0.9.x) | 2024 to 2025 | LTX-2.5 |
| LTX-2.3 (and LTX-2.0) | 2025 to 2026 | LTX-2.5 (your comment of 2026-11-29) |
| FramePack | 2025, built on HunyuanVideo 1.0 | HunyuanVideo 1.5, Wan 2.2 |
| SkyReels V2 | 2025, built on Wan 2.1 | Wan 2.2 |
| Wan 2.1 14B variants (T2V, I2V, FLF2V, VACE) | early 2025 | Wan 2.2 A14B and Wan 2.2 VACE-Fun A14B |

**Kept for now, though not new:** Wan 2.1 T2V-1.3B. It is still the only very small model with a ready setup for the weakest machines. LingBot-Video dense 1.3B (July 2026, Apache-2.0, supported by sd.cpp) is the newer replacement to size and test next.

The full sd.cpp model list in section 4a keeps the dropped sd.cpp entries, marked "older, not picked", so the agent knows why it skips them.

---

## 3. Models: what they make and what their makers say they need

| Model | Size / tasks | Native output | Official VRAM and speed | Status |
|---|---|---|---|---|
| Wan 2.1 T2V-1.3B | 1.3B, text-to-video | 832×480, 16 fps, about 5 s | 8.19 GB; 5 s at 480p in about 4 min on an RTX 4090 | Claimed (card) |
| Wan 2.2 TI2V-5B | 5B, text- and image-to-video | 1280×704, 24 fps, 5 s (121 frames) | "5-second 720P video in under 9 minutes on a single consumer-grade GPU" (4090 class, no extra optimisation) | Quote verified ([Wan2.2 repo](https://github.com/Wan-Video/Wan2.2)) |
| Wan 2.2 T2V-A14B / I2V-A14B | MoE: two 14B experts (high-noise and low-noise), 14B active per step; T2V and I2V are **separate** model sets | 480p / 720p, 24 fps | The official command needs 80 GB without offload; flags `--offload_model True --convert_model_dtype --t5_cpu` for less | Quote verified (repo) |
| LTX-2.5 | 22B, **video and audio in one model**; text-to-video, image-to-video, first-and-last-frame, and a detail pass. **Gated download** (needs a Hugging Face account and accepting the licence there) | Up to 1280-class, 24 fps; 8 to 20 s clips reported | **16 GB VRAM minimum** (Lightricks' own [model page](https://ltx.io/model/ltx-2-5)). Third parties: 20 to 24 GB is comfortable ([oflight](https://www.oflight.co.jp/en/columns/ltx-2-5-requirements-vram-local-2026)), or "32 GB minimum" ([willitrunai](https://willitrunai.com/blog/ltx-2-5-vram-requirements), [vdf.ai](https://vdf.ai/blog/best-local-video-generation-models/)). We plan for 24 GB, with 16 GB "may be slow, uses offload". | Gate verified (401 without login); VRAM claimed and inconsistent |
| HunyuanVideo 1.5 | 8.3B, text- and image-to-video | 480p / 720p (1080p via super-resolution), 24 fps, 121 frames | 14 GB minimum with offloading; 480p image-to-video, step-distilled, about 75 s on an RTX 4090 | Claimed (card) |

---

## 4. Files and sizes per quantization

All sizes are GB (10⁹ bytes) from the Hugging Face file-list API, verified. The revision column is the repo's commit `sha` at reading time; `stacks/video.json` pins these with each file's `lfs.oid` (SHA-256).

| Model | GGUF repo | Revision |
|---|---|---|
| Wan 2.1 T2V-1.3B | `Comfy-Org/Wan-2.1`, formerly `Wan_2.1_ComfyUI_repackaged` (rev `d6258323`; `split_files/diffusion_models/wan2.1_t2v_1.3B_fp16.safetensors`, 2.84 GB; no GGUF from an allowed source) | read 2026-11-29 |
| Wan 2.1 T2V-14B | `city96/Wan2.1-T2V-14B-gguf` | `511cbce9…` |
| Wan 2.2 TI2V-5B | `QuantStack/Wan2.2-TI2V-5B-GGUF` | `57437632…` |
| Wan 2.2 T2V-A14B | `QuantStack/Wan2.2-T2V-A14B-GGUF` | `73eafba5…` |
| Wan 2.2 I2V-A14B | `QuantStack/Wan2.2-I2V-A14B-GGUF` | `6c671745…` |
| umt5-xxl text encoder (all Wan) | `city96/umt5-xxl-encoder-gguf` | `b535255b…` |
| LTX-2.5 (int8-convrot, ComfyUI) | `Lightricks/LTX-2.5` (gated maker repo; the int8 files are in no allowed mirror) | read 2026-11-29 via ComfyUI's guide |
| HunyuanVideo 1.5 | `Comfy-Org/Hunyuan-Video-1.5`, formerly `HunyuanVideo_1.5_repackaged` (rev `1405a2b7`; fp16 and fp8_scaled safetensors, text encoders, VAE; no GGUF from an allowed source) | read 2026-11-29 |

### The diffusion model (DiT)

| Quant | Wan 2.1 1.3B | Wan 2.2 TI2V-5B | Wan 2.2 A14B, one expert | A14B, both experts | Wan 2.1 14B | HunyuanVideo 1.5 720p |
|---|---|---|---|---|---|---|
| Q3_K_M | 0.73 | 2.55 | 7.17 | 14.35 | 7.65 | n/a |
| Q4_K_M | 0.98 | 3.43 | 9.65 | 19.30 | 10.12 | 5.09 |
| Q5_K_M | 1.09 | 3.81 | 10.79 | 21.58 | 11.26 | 6.12 |
| Q6_K | 1.20 | 4.21 | 12.00 | 24.00 | 12.48 | 7.02 |
| Q8_0 | 1.54 | 5.40 | 15.40 | 30.81 | 15.88 | 9.00 |
| F16/BF16 | 2.84 | n/a | n/a | n/a | 29.05 | n/a |

The LTX GGUF columns are gone: by your ruling LTX-2.5 runs only as the int8-convrot build in ComfyUI. Its files, from [ComfyUI's LTX-2.5 guide](https://docs.comfy.org/tutorials/video/ltx/ltx-2-5) (claimed sizes as listed there):

| File | Size | Needed |
|---|---|---|
| `ltx-2.5-22b-distilled-transformer-comfy-int8-convrot.safetensors` | 21.50 GB | yes |
| `gemma4-12b-with-proj-ltx-2.5-comfy-int8-convrot.safetensors` (text encoder) | 15.37 GB | yes |
| `ltx-2.5-video-vae-bf16.safetensors` | 1.47 GB | yes |
| `ltx-2.5-audio-vae-bf16.safetensors` | 0.36 GB | yes |
| spatial upscaler | 1.00 GB | optional |
| prompt enhancer `gemma4_e2b_it_int8_convrot` (`Comfy-Org/gemma-4`) | about 5 GB | optional; adds 1 to 2 min per clip |

The guide ships four workflows: text-to-video, image-to-video, first-and-last-frame, and a detail pass; templates live in `Comfy-Org/workflow_templates`.

The HunyuanVideo 1.5 GGUF column comes from a repo outside the allowed list (`jayn7`), so the stacks below use Comfy-Org's fp8_scaled files instead: 8.33 GB per variant (480p T2V and I2V, 720p I2V; the 720p T2V is fp16 only, 16.65 GB). The Wan 2.1 1.3B GGUF column is also outside the list; the stack uses Comfy-Org's fp16 file (2.84 GB). I re-read the TI2V-5B list myself: Q4_K_M 3.433 GB, Q8_0 5.400 GB, VAE 1.409 GB (verified). The I2V-A14B experts are within 0.002 GB of the T2V ones.

### The companion files every stack also needs

| Stack family | Text encoder | VAE and extras |
|---|---|---|
| Wan (all) | umt5-xxl GGUF: Q4_K_M 3.66, Q5_K_M 4.15, Q6_K 4.67, **Q8_0 6.04**, F16 11.37 | Wan 2.1 VAE 0.25 (1.3B, 14B, A14B); **Wan 2.2 VAE 1.41** (TI2V-5B only); Wan 2.1 image-to-video adds clip_vision_h 1.26 |
| LTX-2.5 (ComfyUI) | LTX-specific Gemma 4 12B with projection, int8-convrot 15.37 (stock Gemma 4 does not work) | video VAE 1.47; audio VAE 0.36 (table above) |
| HunyuanVideo 1.5 | Qwen2.5-VL-7B: bf16 16.58, **fp8_scaled 9.38** (both in `Comfy-Org/HunyuanVideo_1.5_repackaged`, verified) | byT5 glyph encoder 0.44; VAE 2.52; image-to-video adds sigclip_vision 0.86 |

---

## 4a. Every video model stable-diffusion.cpp supports (the local list for the Skill)

In the image thread you asked for the whole sd.cpp model list inside the Skill, so the agent can decide more easily. This is the video half, read from the sd.cpp clone at `fb226da` (`docs/models/*.md`, verified). The image thread holds the image half. `stacks/video.json` should carry every row, including the ones with no ready-made stack yet, so the subagent can see the full menu and why a row is not picked.

| Family | Variant | Task | sd.cpp recipe / slots | Licence class (section 2a) | Ready-made stack in section 5 |
|---|---|---|---|---|---|
| Wan 2.1 | T2V 1.3B | text-to-video | `wan21-t2v`: diffusion_model, t5xxl, vae | permissive | `wan21-1.3b.f16` |
| Wan 2.1 | T2V 14B | text-to-video | `wan21-t2v` | permissive | older, not picked (section 2b) |
| Wan 2.1 | I2V 14B 480P / 720P | image-to-video | `wan21-i2v`: + clip_vision | permissive | older, not picked (section 2b) |
| Wan 2.1 | FLF2V 14B 720P | first and last frame to video | `wan21-flf2v`: + clip_vision | permissive | older, not picked (section 2b) |
| Wan 2.1 | VACE 1.3B / 14B | video editing and control (reference, mask, pose) | `wan21-vace` | permissive | older, not picked (section 2b) |
| Wan 2.2 | TI2V 5B | text- and image-to-video | `wan22-ti2v-5b` | permissive | `wan22-5b.q4`, `wan22-5b.q8` |
| Wan 2.2 | T2V A14B | text-to-video (two experts) | `wan22-t2v`: diffusion_model + high_noise_diffusion_model | permissive | `wan22-a14b-t2v.q4` / `.q6` |
| Wan 2.2 | I2V A14B | image-to-video (two experts) | `wan22-i2v` | permissive | `wan22-a14b-i2v.q4` / `.q6` |
| Wan 2.2 | S2V 14B | speech-to-video (a talking speaker from an image plus audio) | `wan22-s2v`: + audio_encoder | permissive | no stack yet; relevant to narration with an on-screen presenter, with likeness and voice consent |
| Wan 2.2 | VACE-Fun A14B | video editing and control | `--diffusion-model` | permissive (Alibaba PAI; not re-checked) | no stack yet |
| LTX-2 | LTX-2.3 22B | text- and image-to-video **with audio** | diffusion_model, llm (Gemma 3 12B), embeddings_connectors, vae, audio_vae | conditional (USD 10M) | older, not picked (section 2b) |
| LTX-2 | LTX-2.5 22B | text- and image-to-video with audio | diffusion_model, llm (LTX Gemma 4 12B), conv vae, audio_vae | conditional (USD 10M) | **not run in sd.cpp** by your ruling; the stack is `ltx25.int8-comfy` in ComfyUI |
| HunyuanVideo | 1.5 T2V / I2V (480p, 720p) | text- and image-to-video | `hunyuan-video-15-t2v` / `-i2v`: diffusion_model, llm (Qwen2.5-VL 7B), t5xxl (byT5), vae | region-limited | `hunyuan15-480p.fp8` (only on a "no" to the region line) |
| LingBot-Video | dense 1.3B; MoE 30B-A3B | text-to-video | `lingbot-video-dense` / `-moe`: diffusion_model, llm (Qwen3-VL 4B), vae (Wan 2.1) | permissive (dense, verified tag) | no stack yet; sizes and quality not read |
| MiniMax-H3 | FL2VA, Ref2VA; HyperFlow H3 Flash | first/last-frame or reference to video **with audio** | diffusion_model, llm (Qwen3-VL 32B), llm_vision, embeddings_connectors, vae, audio_vae | region-limited, plus USD 20M | listed; offered only on a "no" to both region questions; files from `leejet/MiniMax-H3-GGUF`, sizes not read |
| AnimateDiff | SD 1.5 motion modules | short animated loops from an image model | `docs/models/animatediff.md` | depends on the base model | older, not picked (section 2b) |

Missing from sd.cpp: Kandinsky 5/6 (and the dropped CogVideoX, Mochi, SVD and SkyReels). Kandinsky runs through ComfyUI or diffusers, so it is reachable through a detected ComfyUI (section 1a).

---

## 4b. Where downloads come from (your rule of 2026-11-29)

1. **Licence first.** Before any download, the subagent shows the model's licence (name, link, and the heads-up from section 2a) through the lead, and the user accepts it. This applies to every model, gated or not. For a gated model such as LTX-2.5, accepting the licence on our side replaces signing in to Hugging Face.
2. **Then only these sources:** the maker's own repo, or an ungated mirror by **leejet, city96, unsloth, QuantStack, Comfy-Org or timm** (timm added 2026-11-29 in the 3D thread). Any other uploader is not used, however popular. No video stack uses timm today.
3. **Pinned and checked.** Each file is pinned by repo, revision, path, size and SHA-256 in `stacks/video.json`, and the fetch script refuses any other host or a hash mismatch. A broken pin triggers the live refresh you allowed, within the same allowed sources.
4. **Python tools go through uv** (your rule of 2026-11-29): `uv tool install` for command-line tools such as `comfy-mcp` and `comfy-cli`, and a project-local `uv venv` for libraries such as FastMetal's. Plain `pip` is not used.

What changed in the video catalogue to follow the rule (checked 2026-11-29):

| Stack | Before | Now | Effect |
|---|---|---|---|
| `wan21-1.3b` | community GGUF (`samuelchristlie`) | Comfy-Org fp16 safetensors, 2.84 GB. sd.cpp can convert it once to Q8_0 or Q4 locally (`sd-cli -M convert`, as in its LTX-2.5 doc) | download 4.9 → **6.8 GB**; the stack is renamed `wan21-1.3b.f16` |
| `hunyuan15` | `jayn7` GGUF, 720p T2V | Comfy-Org fp8_scaled 480p T2V (8.33 GB) plus Comfy-Org text encoders and VAE; the 720p upsampler (0.09 GB) is optional | download 17.4 → **20.8 GB**; renamed `hunyuan15-480p.fp8` |
| `ltx25` | everything from `unsloth/LTX-2.5-GGUF` for sd.cpp (41.7 GB) | **the int8-convrot files from the maker's gated repo `Lightricks/LTX-2.5`, run in ComfyUI** (your comment of 2026-11-29). No allowed mirror holds the int8 files. | **38.7 GB**; the user needs a Hugging Face account and must accept the licence on Hugging Face as well as ours; renamed `ltx25.int8-comfy` |
| LTX-2.3 | unsloth | dropped as older (section 2b) | none |
| Wan 2.2, Wan 2.1 14B, umt5 | QuantStack, city96 | unchanged | none |
| MiniMax-H3 | audio.cpp's own HF org | `leejet/MiniMax-H3-GGUF` (sd.cpp) | sizes still to read |

### 4c. Signing in to Hugging Face for gated files (shared rule, settled 2026-11-29)

The shared approach is in [hf-sign-in-and-download.md](hf-sign-in-and-download.md) (written in the 3D thread; your decisions in its section 7; video's cases in its section 6). In short: **the `hf` CLI, run through `uvx --from huggingface_hub==<pin> hf`, does every step**: the gate check, the sign-in, the download and the checksum check. No MCP connector, no plugin and no `mcp-setup` card. Allowed mirrors come first; a sign-in is needed only when no allowed mirror exists.

**What this means for video (gate status read live on 2026-11-29):**
- **Only `ltx25.int8-comfy` needs a sign-in.** `Lightricks/LTX-2.5` is gated with type `auto`, so the click on "Agree and access" approves at once, with no waiting for Lightricks. No allowed mirror holds the int8-convrot files.
- **Every other video stack needs no account.** The QuantStack, city96, Comfy-Org and leejet repos all return `gated: false`, and so does `FastVideo/FastMetal-5B-QAD`. Right before each download, the specialist re-checks this with `hf models info <repo> --revision <sha> --expand gated --format json`. A mirror that turns gated or disappears is not used.
- **Two Comfy-Org repos were renamed**, and the old names redirect: `Wan_2.1_ComfyUI_repackaged` is now `Comfy-Org/Wan-2.1`, and `HunyuanVideo_1.5_repackaged` is now `Comfy-Org/Hunyuan-Video-1.5`. Both are ungated. The stacks should pin the new names.

**The LTX-2.5 steps, as the shared guide sets them:**
1. Licence shown and accepted in chat, with the USD 10M heads-up.
2. The user, in the browser, presses "Agree and access" on `https://huggingface.co/Lightricks/LTX-2.5` and creates a fine-grained **read-only** token at `https://huggingface.co/settings/tokens`.
3. The user types `uvx --from huggingface_hub==<pin> hf auth login` in their own terminal (in Claude Code with the `!` prefix), so the token never enters the chat or the project. The specialist confirms with `hf auth whoami` and stores neither the token nor the username.
4. `hf download Lightricks/LTX-2.5 <the four files> --revision <sha> --local-dir <project>/media/models/ltx25-int8-comfy`, after a `--dry-run` that shows the 38.7 GB. Then `hf cache verify … --fail-on-missing-files` and the SHA-256 comparison with the stack entry.
5. The project's models folder is then registered once with ComfyUI as an extra model path (section 1a).

**What the user sees** in Option A when LTX-2.5 is the pick: "Steps first: a free Hugging Face account, one 'agree' click on the LTX-2.5 page, and a read-only key you paste into your own terminal once."

### 4d. Which file format to load, in which case (your rule of 2026-11-29)

The shared rule for all creative subagents is being written in the image thread as [format-selection-rule.md](format-selection-rule.md), built on your Safetensors-vs-GGUF comparison. These are video's cases. The runtime decides first, then the machine's memory decides the precision.

| Case | Load this | Why |
|---|---|---|
| **sd.cpp, NVIDIA / AMD / Intel GPU** (Wan 2.2, Wan 2.1 1.3B, MiniMax-H3) | **GGUF** for the DiT. Pick the highest of **Q8_0 → Q6_K → Q5_K_M → Q4_K_M** whose largest component × 1.25 + activation allowance fits the VRAM (section 6). Never below Q4_K_M. | GGUF is sd.cpp's native, memory-saving format; K-quants keep the sensitive layers more precise. |
| sd.cpp text encoder (umt5-xxl) | **GGUF Q8_0** when RAM allows, **Q4_K_M** on 8 GB GPUs with little RAM | It runs once per prompt, so higher precision costs little time and gives better prompt following. |
| sd.cpp VAE, clip_vision, audio VAE | Always the **safetensors original** (0.25 to 2.5 GB) | Small files; quantizing the decoder shows up directly as blur and artefacts. |
| sd.cpp when an allowed source has **only safetensors** (Wan 2.1 1.3B fp16; HunyuanVideo 1.5 fp8_scaled from Comfy-Org) | Load the **safetensors** directly; sd.cpp reads them (verified, its `wan.md` and `hunyuan_video.md` link exactly these files). If VRAM is short, convert once on the machine with `sd-cli -M convert` to Q8_0 or Q4_K_M. | Keeps to the allowed sources. Note: only sd.cpp's optional "upstream GGML" build converts FP8 to F16 at load, which doubles memory; the default build has its own FP8 handling (verified, `docs/build.md`). The prebuilt releases are very likely the default build, since that option is off by default (not checked per asset). |
| **ComfyUI, NVIDIA** (LTX-2.5, your ruling) | **int8-convrot safetensors** (transformer 21.50 + Gemma 4 encoder 15.37) with the bf16 VAEs | The official ComfyUI LTX-2.5 workflow uses these; int8 halves the bf16 size with little quality loss. |
| ComfyUI that the user already has, for Wan or Hunyuan | Same files as the sd.cpp stack: **GGUF** through the ComfyUI-GGUF node if it is installed (`/object_info/UnetLoaderGGUF`), otherwise the Comfy-Org **fp8 / fp16 safetensors** | One file set per stack, whichever runtime runs it. |
| **Mac, FastMetal-QAD (MLX)** | The maker's **MLX int8** checkpoints (1.4 / 4.9 / 14 GB) | MLX has its own format; GGUF on sd.cpp Metal is the slow fallback (section 1c). |
| **Mac, sd.cpp Metal (last)** | GGUF as on GPUs, but judged against **65% of unified memory** | Same files; only the fit check changes. |
| Never | `.pth`, `.bin` or `.ckpt` pickle files | They can run code when loaded; safetensors and GGUF cannot. This is why WanGP's pickle downloads stay out (open question 7). |
| CPU-only or integrated graphics | none (no generated video, section 6) | Machine class decides. |

**One finding while checking this:** sd.cpp's default build has its own kernels for ComfyUI's **int8 and convrot** files on CUDA, Vulkan and Metal (verified, `docs/development/ggml_extensions.md` and `docs/guides/int8_convrot.md`, at `fb226da`: "sd.cpp can load and execute ComfyUI `int8_tensorwise` safetensors with `convrot` metadata directly"), and its LTX docs list the LTX-2.5 safetensors from the Lightricks repo. So the same int8-convrot files may also run in sd.cpp, with the conv video VAE (1.45 GB, also in the Lightricks repo), which would give LTX-2.5 a route on AMD and Macs without ComfyUI. Not tested and not documented for LTX specifically, so the stack stays ComfyUI-only as you ruled; it is a candidate for a later smoke test.

---

## 5. The stacks the subagent picks from

Each stack is one complete, runnable set of files for sd.cpp, except `ltx25.int8-comfy`, which is for ComfyUI. The subagent picks one by itself from the sheet (section 6). The user sees only Option A with its download, setup time, speed and any heads-up.

Setup times follow the v2 rule. **Download minutes = GB × 1.33 at an assumed 100 Mbit/s.** Fixed setup is about **3 minutes** for an sd.cpp zip (CPU, Vulkan, Metal, ROCm), or about **5 minutes** for the Windows CUDA build, which adds about 0.94 GB of binaries. Disk needed = files × 1.2, plus space for outputs.

| Stack id | Use | Files (quant) | Download | Setup at 100 Mbit/s | Output it is set up for | Licence | Status of sizes |
|---|---|---|---|---|---|---|---|
| `video.a.wan21-1.3b.f16` | Smallest GPUs (6 GB) | Wan 2.1 1.3B fp16 2.84 (Comfy-Org; optional local conversion to Q8_0/Q4) + umt5 Q4_K_M 3.66 + Wan 2.1 VAE 0.25 | **6.8 GB** | about **12 min** | 832×480, 16 fps, 33 frames (about 2 s) | Apache-2.0 | verified |
| `video.a.wan22-5b.q4` | 8 GB GPUs; 16 GB Macs | TI2V-5B Q4_K_M 3.43 + umt5 Q4_K_M 3.66 + Wan 2.2 VAE 1.41 | **8.5 GB** | about **14 min** | 480p at 2 to 3 s on 8 GB; 720p at 5 s on 16 GB Macs | Apache-2.0 | verified |
| `video.a.wan22-5b.q8` | 12 to 16 GB GPUs; 24 GB+ Macs | TI2V-5B Q8_0 5.40 + umt5 Q8_0 6.04 + Wan 2.2 VAE 1.41 | **12.9 GB** | about **20 min** | 1280×704, 24 fps, 5 s | Apache-2.0 | verified |
| `video.a.wan22-a14b-t2v.q4` (or `-i2v`) | 16 to 24 GB GPUs; 36 GB+ Macs; best open quality | both A14B experts Q4_K_M 19.30 + umt5 Q8_0 6.04 + Wan 2.1 VAE 0.25 | **25.6 GB** per task (T2V and I2V are separate sets) | about **37 min** | 720p, 24 fps, 5 s | Apache-2.0 | verified |
| `video.a.wan22-a14b-t2v.q6` | 24 GB GPUs; 48 GB+ Macs | both experts Q6_K 24.00 + umt5 Q8_0 6.04 + VAE 0.25 | **30.3 GB** | about **43 min** | as above, higher precision | Apache-2.0 | verified |
| `video.a.ltx25.int8-comfy` | When the clip needs **synced sound**; NVIDIA 24 GB recommended (16 GB minimum with offload); **set up for ComfyUI** (tested route, your ruling); sd.cpp possible but untested (section 4d); not on Macs yet (section 1c) | from the gated `Lightricks/LTX-2.5`: int8-convrot transformer 21.50 + int8-convrot LTX Gemma 4 encoder 15.37 + video VAE 1.47 + audio VAE 0.36 (+ optional upscaler 1.00) | **38.7 GB** | about **52 min** if ComfyUI is already there. **Steps first:** a Hugging Face account, the 'agree' click and a read-only key typed into the user's own terminal (section 4c), and ComfyUI Desktop if not found (a few GB more and about 15 min, estimate) | up to 1280-class, 24 fps, 8 to 20 s, video plus audio | **Conditional** (USD 10M) | claimed (sizes from ComfyUI's guide) |
| `video.a.hunyuan15-480p.fp8` | 16 GB GPUs; **offered only on a "no" to the region line** (not licensed in the EU, UK or South Korea) | all from `Comfy-Org/HunyuanVideo_1.5_repackaged`: 480p T2V cfg-distilled fp8_scaled 8.33 + Qwen2.5-VL-7B fp8_scaled 9.38 + byT5 0.44 + VAE 2.52 (+ optional 720p upsampler 0.09) | **20.7 GB** | about **31 min** | 480p (720p with the upsampler), 24 fps, 5 s | **Conditional** (territory) | verified |
| *(only on a "no" to both region questions)* MiniMax-H3 | Video plus audio; Macs with 48 GB+ (65% rule), 24 GB+ GPUs | audio.cpp Q4 set about 32.7 GB; sd.cpp uses `leejet/MiniMax-H3-GGUF` with a Qwen3-VL-32B encoder (sizes not read) | about 33 GB (audio.cpp set) | about 47 min | 1344×768, 24 fps, about 5 s | No rights in EU, UK, South Korea or USA; above USD 20M needs authorization | audio.cpp set verified |

---

## 6. How a video stack is judged against the sheet (additions to `fit-rules.md`)

Video does not fit the sound rule ("file × 1.25 + 1 GiB") for two reasons:
- **Three stages run one after another**: the text encoder, then the DiT sampling, then the VAE decode. Each has its own peak. sd.cpp can park the idle parts in system RAM (`--offload-to-cpu`).
- **The working memory grows with width × height × frames.** For small models it is larger than the model file. One measured point (claimed, single run, [off-grid-ai benchmark](https://huggingface.co/off-grid-ai/Wan2.1-T2V-1.3B-GGUF)): Wan 2.1 1.3B Q4, 832×480, 65 frames, everything on the GPU, peaked at **7.1 GiB** with a DiT file of only 0.82 GB.

Proposed rule (an estimate, to be tuned after the first smoke tests):

- **Activation allowance A**, by job size:
  - 480p, up to 2 s: 2 GiB.
  - 480p, about 5 s: 3 GiB.
  - 720p, about 5 s: 5 GiB.
  - 720p, about 10 s (LTX): 6 GiB.
- **Dedicated GPU** (CUDA, ROCm or Vulkan): the stack fits when the **largest single component × 1.25 + A ≤ VRAM**. For A14B, count one expert, because the two experts run one after the other. Offload is on.
  - System RAM must hold the parked parts: **sum of all files × 1.1 + 4 GiB ≤ RAM**.
  - Always pass `--vae-tiling` below 16 GB VRAM. It trades a little time for a much smaller VAE spike.
- **Apple silicon** (Metal): unified memory means offload gains nothing. The stack fits when **largest component × 1.25 + A ≤ 65% of unified memory** (your decision), and the sum of files ≤ memory − 4 GiB.

  Checked against the published Mac measurements (claimed), the 65% rule agrees with Wan and is stricter than the LTX and H3 claims:

  | Measurement | Peak memory | What the 65% rule needs | Maker's claimed floor | Agreement |
  |---|---|---|---|---|
  | Wan 5B, 720p (FastMetal) | 9.3 GiB | 16 GB Mac | 16 GB | agrees |
  | Wan 14B, 480p (FastMetal) | 21.7 GiB | 36 GB Mac | 36 GB | agrees |
  | LTX-2.5 (Phosphene) | 13.7 to 15.8 GB | 24 GB Mac | 16 GB | rule is stricter |
  | MiniMax-H3 (Phosphene) | 22.6 to 26.3 GiB | 48 GB Mac | 36 GB | rule is stricter |

  So on Macs the rule errs on the safe side, and the smoke test can loosen it.
- **CPU only, or integrated graphics** (Intel or AMD graphics without their own memory): **classed by machine type, no fit sum and no smoke test** (your comment of 2026-11-29). The class is "too slow for generated video". Diffusion video depends on GPU compute and memory speed, and a CPU with shared memory is one to two orders of magnitude slower. One user log also shows a **19 GB** VAE buffer for 33 frames at 512×768 without tiling ([sd.cpp issue #872](https://github.com/leejet/stable-diffusion.cpp/issues/872), claimed), so RAM runs out too. Our estimate, for the record: 1 to 3 hours for a 2-second 480p clip with Wan 2.1 1.3B on an 8-core desktop.
- **Where the smoke test still helps:** on GPUs and Macs, after setup, to replace an estimated speed with a measured one. It is never needed to decide whether a CPU-only machine can do video.
- **Apple path order:** MLX first, then a detected ComfyUI, then sd.cpp Metal with the "slow on Mac" warning (section 1c).
- **LTX-2.5 in ComfyUI:** fits when the GPU has 24 GB, or 16 GB with ComfyUI's offloading and enough RAM for the parked parts (sum of files × 1.1 + 4 GiB ≤ RAM, so about 48 GB RAM). Below 16 GB it is not offered, although one video claims int8 on 8 GB (not checked).
- **Precision choice:** the highest that fits, never below Q4 for the DiT, as in sound. A Q4_K_M DiT with a Q8_0 text encoder is the usual sweet spot, because the encoder runs only once per prompt.
- **What the sheet must report for this to work:** the machine class (dedicated GPU, Apple silicon, CPU-only or integrated), GPU VRAM (reliably), the backend (CUDA, ROCm, Vulkan, Metal), Apple unified memory, and free RAM. These are the `system-specs` growth fields already proposed as candidate 2 in v2. Nothing new is needed except **the NVIDIA driver's CUDA version**, because the Windows CUDA 12 zip needs a matching driver.

---

## 7. What the subagent picks on typical machines

Speeds are per clip and rough. Each is labelled with its evidence. I searched again on 2026-11-29 for real timings; what turned up is cited as claimed, and everything else is an **estimate**. Where a cell is an estimate, the option text says "estimated" and the 5-second smoke test after setup replaces it.

| Machine (from the sheet) | Option A stack the subagent picks | Speed to state | Evidence | Recommended option for generated footage |
|---|---|---|---|---|
| **CPU only** (any RAM), or integrated graphics | none | n/a | Machine class (section 6). Estimate for the record: 1 to 3 hours per 2-second 480p clip. No measured CPU timing exists. | **C**, or D. Generated video is not offered; the specialist's notes say why in one line. |
| NVIDIA **6 to 8 GB** | `wan22-5b.q4` at 480p, 2 to 3 s (or `wan21-1.3b.f16` for speed) | "A few minutes per short clip." | Claimed and wide-ranging: an RTX 3070 8 GB made 121 frames at 720p in about 4 min with 8 steps and block swapping ([Reddit](https://www.reddit.com/r/StableDiffusion/comments/1ub2vxv/how_i_got_wan_22_ti2v_5b_running_on_8_gb_vram/)); "480p in 2 to 10 minutes per clip" on 8 GB ([willitrunai](https://willitrunai.com/blog/wan-2-2-vram-requirements)); TI2V-5B Q8 at 720p "works but slow with offloading" ([localaimaster](https://localaimaster.com/blog/wan-vram-requirements-by-gpu)); one RTX 3060 user reports about 2 hours (settings unknown). ComfyUI: 5B "should fit well on 8GB" with offload. | A or C, depending on the need. A only gives short clips here. |
| NVIDIA **12 GB** | `wan22-5b.q8` (720p, 5 s with offload) | "Roughly 10 to 20 minutes per 5-second clip." | Estimate (the 4090's official 9 minutes, scaled for a slower card with offload) | **A** |
| NVIDIA **16 GB** | `wan22-5b.q8`; `wan22-a14b.q4` with offload for quality; `hunyuan15-480p.fp8` outside EU/UK/KR; `ltx25.int8-comfy` when sound is needed (minimum, with offload) | Wan: "roughly 6 to 12 minutes per 5-second clip". LTX-2.5: "roughly 3 to 8 minutes per 8-second clip". | Estimates (scaled from the 4090 and 5090 figures below, plus offload) | **A** |
| NVIDIA **24 GB or more** (4090, 5090 class) | `wan22-a14b.q6` or `.q4`; `ltx25.int8-comfy` for sound | Wan 5B: "under 9 minutes per 5-second 720p clip". LTX-2.5: "about 1.5 to 3 minutes per 8-second 720p clip" on a 5090, more on a 4090. | Wan: official quote, verified. LTX-2.5 on an RTX 5090 in ComfyUI, claimed: 8 s image-to-video in about 80 s ([TrueNorthAI](https://note.com/truenorthai/n/nf600b6190507?hl=en)); 20 s at 1536×832 in 210 s (Reddit post title); int8-convrot named "best overall" in a 5090 precision comparison ([Reddit](https://www.reddit.com/r/comfyui/comments/1wvqb4h/ltx_25_precision_benchmark_on_rtx_5090_genuine/), snippet). 4090: estimate, about 1.5× the 5090 time. | **A** |
| Apple **16 GB** | FastMetal 5B (MLX) first; `wan22-5b.q4` on sd.cpp Metal last, with the "slow on Mac" warning | MLX: "about 2 to 4 minutes per 5-second 720p clip". sd.cpp Metal: estimate, several times slower. | Claimed (FastMetal: M5 MacBook Air 24 GB, 5B at 720p in 200 s, 91 s in fast mode). sd.cpp Metal: estimate. | **A** with MLX; **C** if only sd.cpp Metal is available |
| Apple **24 to 32 GB** | FastMetal 5B (MLX) | As above. | Claimed | as above |
| Apple **36 GB or more** | FastMetal 14B (MLX) for quality | Wan 14B at 480p: about 10 min. | Claimed (FastMetal M4 Max 36 GB, 602 s) | as above |
| AMD (ROCm or Vulkan), Intel Arc | Same Wan tiers by VRAM (no LTX-2.5: the int8 build targets NVIDIA) | Estimate: 1.5 to 3 times the NVIDIA time for the same VRAM. | sd.cpp ships ROCm and Vulkan builds (verified). Wan on Vulkan once failed on a missing operation (issue #822, 2025; current status not checked). | A with a smoke test, else C |

LTX-2.5 on Macs is held back until the int8 build is checked on MPS (section 1c). For the record, Phosphene's own MLX build claims about 1.5 min on an M5 Max, 3 min on an M4 Max and 6 min on an M4 Pro for a 576p, 5 s clip.

**When generated footage is not the need,** the triage does not offer A at all. Explainers, titles, charts, UI walk-throughs and motion graphics are composed, not generated, and belong to C or D. This follows `video-generation`'s own rule that generated footage is an optional, separate opt-in (verified, `registry/skills/video-generation/SKILL.md`).

**Generated sound in LTX clips.** LTX-2.x outputs audio with the picture. Under the existing rule, that audio is source material for the Sound Designer, not the approved master (verified, `video-generation/references/shot-production.md`). The stack entry carries `"audioOut": "source-only"`.

---

## 8. Options B, C and D for video, briefly

| Option | What is behind it (from `dev`) | Money and setup | Status |
|---|---|---|---|
| **B: connected service** | **Higgsfield** (hosted MCP `https://mcp.higgsfield.ai/mcp`), **Kling** (hosted MCP `https://kling.ai/mcp`; the MCP route uses **Personal paid credits only**), ElevenLabs (video through its MCP), plus the **Kie** and **BytePlus ModelArk** API helpers. Cards are in `mcp-setup/references/media-providers.md`; there are no prices in the repo. | **Kling 3.0:** 6 credits per second at 720p without audio, 12 at 1080p with audio. So a 5 s clip is 30 to 60 credits. The Standard plan is USD 6.99 a month; Pro is 3,000 credits for USD 25.99 in the first month, then USD 32.56. Through fal.ai: USD 0.084 to 0.168 per second. **Higgsfield:** annual-billing equivalents of USD 19 (270 credits), 47 (1,200) and 99 (3,000) a month. Per-model credit costs are not published in its docs. | Repo facts verified. Prices are claimed: Kling's own blog, plus third-party summaries ([wireflow](https://www.wireflow.ai/blog/kling-ai-pricing), [reelpulse, checked against the official page 2026-11-02](https://reelpulse.net/guides/higgsfield-ai-pricing-for-short-drama)). Read 2026-11-28. These feed v2 candidate 4, the provider cost table. |
| **B: Comfy Cloud** (your answer of 2026-11-29) | Comfy-Org's hosted ComfyUI, reached through its hosted MCP (`https://cloud.comfy.org/mcp`, OAuth; in Claude Code the `comfy-cloud@comfy-skills` plugin) and its own Agent Skills ([`Comfy-Org/comfy-skills`](https://github.com/Comfy-Org/comfy-skills), MIT per the image thread). It can run beside the local Comfy MCP, so a job too heavy for the machine can move to the cloud. It runs the same open video models (Wan, LTX, Hunyuan) on rented GPUs, so it suits machines that cannot run Option A. | An active subscription is needed to run anything (new users get 5 free runs); standard-model runs are billed per active GPU second, which its `estimate_credits` tool does not price (docs, read 2026-11-29). Video prices not read yet. The Skills are pinned by commit in the tested-pins list; the service itself is a remote service and cannot be pinned. | Claimed (image thread); video pricing to read with the v2 provider cost table |
| **C: external Skills run by the agent** | **Remotion** (`remotion-production`, with its licence review), **HyperFrames** (HeyGen, Apache-2.0, HTML to MP4, `npx skills add heygen-com/hyperframes`, claimed in v2) | Node, a headless Chromium and FFmpeg inside the project. A few hundred MB (estimate) and about 5 to 10 minutes. Renders run on the CPU in seconds to minutes. | Repo verified; HyperFrames claimed |
| **D: native coding** | `native-motion-production`: HTML/SVG/canvas scenes rendered with Playwright 1.62.1 and FFmpeg (project-local) | Uses your subscription quota, plus a rough production time | Verified |

**C is the realistic fallback for video Option A.** It runs well on any CPU and is fully editable. It also covers most agency video work, which is composed motion rather than photoreal footage. Its limit, stated honestly: it cannot make photoreal or live-action-looking shots. Those need A on a capable machine, or B.

---

## 8b. External video Skills: MengTo/Skills (your decision of 2026-11-29)

**The entries now live in the one shared catalog**, [external-skill-catalog.md](external-skill-catalog.md) section 10 (`modality: "video"`), next to the image and 3D entries. This section keeps the review behind them. Section 10.1 there adds the ten motion and HyperFrames repos you named on 2026-11-29 (reelforge, animated diagrams, the HyperFrames motion library, saas-motion-kit, product-launch-motion, Nate Herk's editing kit, huashu-design, design-engineering, tegaki, and HeyGen's own HyperFrames Skills from the maker repo).

You agreed in the 3D thread that [MengTo/Skills](https://github.com/MengTo/Skills) (MIT, verified `LICENSE`) feeds a catalog: **an index with pinned links, one Skill fetched on demand**, scripts read before running, Python through uv, and Three.js from the project's own pinned copy. Its video folders come here. Read at commit `93b6c196` (2026-11-29); only the text files were fetched, without media (sparse clone).

**What the folder holds.** `video-editing/` (7 Skills) and the video half of `media/` (5 Skills), plus three video-related Skills under `codex/`. Most are written down from Meng To's own November 2026 runs: real, detailed and honest about what failed, but often tied to his own setup (his HeyGen twin, his cloned voice, his Fil video editor, his DreamCut recorder, macOS Vision scripts in Swift).

**The index entries, by how useful they are to our video specialist:**

| Skill (path at `93b6c196`) | What it makes | Needs | Route | Overlap in our repo | Use |
|---|---|---|---|---|---|
| `media/html-explainer-video` | A one-minute explainer: script, voice, HTML scenes timed to each spoken word, rendered frame by frame at 2×, then edited | Playwright, ffmpeg, Python; a voice file. Fil's editor is optional: `scripts/preview.mjs` makes the MP4 locally ("Without Fil", verified) | **D / C** | `native-motion-production` (same HTML-scene idea) | **Index, high.** Its "the voice is the clock" timing (`words.py` word times → scene times) is the best technique here; offer it as a reference for `native-motion-production`. |
| `media/html-reel` | A 9:16 reel from a tweet, page or video, in the source's look, every cut on a word | ffmpeg, Playwright, yt-dlp, OpenCV, Python; DreamCut and Fil optional; ElevenLabs for a voice | **D / C**, voice via B | `native-motion-production`, `remotion-production` | **Index, high** for social cut-downs. Downloading someone else's video with yt-dlp needs the rights check from `video-generation`. |
| `codex/video-to-superprompt` | Turns a reference video into a detailed recreation or inspiration prompt | The agent's video reading | analysis, any route | none | **Index, medium.** Useful at brief time to describe a reference's motion and look. |
| `codex/browser-video-recording` | Polished 60 fps browser screen recordings with cursor choreography and zoom-follow | Codex's in-app browser, ffmpeg; macOS cursor styling | **D** | `native-motion-production` (Playwright capture) | **Index, medium.** Product walk-throughs; Codex-specific parts noted. |
| `media/create-ai-avatar` | A talking avatar of the user: HeyGen twin plus an ElevenLabs voice clone | HeyGen API, ElevenLabs (paid), ffmpeg, Node 20; a consent step | **B** | `video-generation` (likeness and consent rules) | **Index under B**, only with the user's own likeness and consent. |
| `media/digital-twin` | Photoreal stills, talking clips and voice of the user | Seedream, Seedance, Higgsfield, ElevenLabs; Swift scripts (macOS) | **B** | `video-generation` | **Index under B**, same consent rule; Mac-only scripts noted. |
| `video-editing/long-video-to-short` | A 60 s 9:16 short from a long video, with the creator as a HeyGen twin | Whisper, ffmpeg, Pillow, OpenCV, macOS Vision (Swift), HeyGen, Higgsfield | **B + local** | `native-motion-production` | **Index under B.** Its caption timing and crop rules are reusable without the avatar. |
| `video-editing/room-short-9x16` | A short set in the creator's 3D room: Blender renders on a rented RunPod GPU plus Seedance clips | Blender, RunPod, Seedance, Playwright | **B** | 3D catalog (Blender) | **Index under B**, low. |
| `video-editing/making-of-film` | Meng's 4 to 5 minute "how I made X" YouTube film | Fil, HeyGen, Playwright, Whisper | personal workflow | `native-motion-production` | **Reference only.** Its `references/script.md`, `structure.md` and `judging.md` are worth reading for long-form structure. |
| `video-editing/landing-page-to-tutorial` | A 15 to 25 minute tutorial run, from building pages to release | Codex, Playwright | personal workflow | none | **Reference only.** Its up-front setup questions are a good checklist. |
| `video-editing/genjutsu-scene` | Meng himself inside a game or 3D world, via his HeyGen twin and Higgsfield Genjutsu | HeyGen, Higgsfield, Seedream, Blender, Swift | personal | none | **Not indexed** (written for one person's likeness). |
| `media/url-to-motion-design` | Rebuilds shots from someone else's launch film as new scenes | Fil's own repo (`facet-studio`), yt-dlp | personal | none | **Not indexed**: tied to Fil's code, and copying another brand's film is a rights risk. |
| `video-editing/short-release`, `video-editing/tiktok-post` | Posting a finished short to Instagram, YouTube and TikTok | Fil, TikTok Studio in a browser | publishing | none | **Not indexed.** Publishing is outside the video specialist's job and is an outward-facing step. |
| `codex/elevenlabs-tts` | ElevenLabs text-to-speech | ElevenLabs | sound | sound catalogue | **Passed to the sound work.** |

**Rules for fetching one of these Skills (same as 3D):**
- The index pins the repo at a commit. The specialist fetches only that one folder at that commit (a sparse checkout or the raw files), never the 315 MB repo.
- It **reads every script before running it**. Python runs through `uv run`. Skip the committed `__pycache__/*.pyc` files (present in `making-of-film`, `url-to-motion-design`); never execute them.
- Swift scripts (`*.swift`, macOS Vision) run only on Macs; on other machines that step is skipped or replaced (for example Whisper for word times).
- Paid services the Skills call (HeyGen, ElevenLabs, Higgsfield, Seedance, RunPod) are Option B and follow B's cost line; a Skill under B is never offered as C.
- Any Skill that uses a real person's face or voice follows `video-generation`'s consent and likeness rules: the user's own likeness only, with consent recorded.
- The tested-pins list gets one entry: `MengTo/Skills` @ `93b6c196`, followed by `follow-pins` (Meng updates it daily).

### 8c. Blockout as a camera and layout guide (from the 3D catalog, 2026-11-29)

The 3D thread added [Blockout](https://github.com/shrimbly/blockout) (`shrimbly/blockout@e5e9f55`, MIT) to [external-skill-catalog.md](external-skill-catalog.md) (formerly `3d-skill-catalog`), section 2.1. It builds a simple set from shapes and mannequins, keys camera moves on a timeline and exports one MP4 and stills. It needs Node 20 and a browser, no GPU and no model download, and runs from a pinned copy in the project, not as a plugin. The video specialist uses the same shared entry; its video uses are listed in [external-skill-catalog.md](external-skill-catalog.md) section 10.

**How the video specialist uses it:**

| Use | Works with today's stacks? | How |
|---|---|---|
| **Previs before a long download or paid run.** The user approves framing and camera moves on a free animatic first. | Yes, any route | Blockout MP4 shown with the brief; nothing is generated until the user approves it. |
| **First and last frames.** Blockout stills (optionally restyled by the image specialist) become the start and end of a shot. | **Yes** | Wan 2.2 I2V-A14B or TI2V-5B (image-to-video) in sd.cpp; LTX-2.5's first-and-last-frame workflow in ComfyUI. |
| **Full guide video** (the model follows Blockout's motion, depth or pose frame by frame) | **Not yet** | Needs a control model: Wan 2.2 VACE-Fun A14B, which sd.cpp supports but has no stack here yet (section 4a). A later candidate stack, after its licence (Alibaba PAI) is re-checked. |
| Reference-to-video in a paid model (Blockout's own Seedance 2.5 recipe) | B only, hidden | Spends Comfy credits even on a local ComfyUI, so it follows B's cost line. |
| Animatic for composed video (C / D) | Yes | Camera timing and cuts carried into Remotion or `native-motion-production` scenes. |

Its `blockout-render` key file (`~/.blockout/secrets.json`) fits our token rule only if the user types any key into Blockout's own key box, never into the chat (3D catalog).

---

## 8a. Video's entries in the tested-pins list

The plan is in [tested-pins-plan.md](tested-pins-plan.md), written by the image thread. sd.cpp is already listed there as one shared entry for image and video. Video adds these entries:

| Kind | Item | Pin today | Used by | Status |
|---|---|---|---|---|
| github-release | `leejet/stable-diffusion.cpp` | one tag shared with image (research read `fb226da`, release `master-1151-d68f288`) | runtime card | already in the plan |
| hf-file (by reference) | every file in `stacks/video.json` (QuantStack, city96, unsloth, Comfy-Org, leejet) | repo @ revision + SHA-256 per file | video stacks | new; the list points at the stack file rather than copying it |
| npm | `remotion` | 4.0.539, 4.0.540 and 4.0.541 are all supported; new projects use the newest | `remotion-production` | already pinned in the repo (verified); needs a list entry |
| npm | `playwright` (scaffolded package) | 1.62.1 | `native-motion-production` | already pinned in the repo (verified); note `mcp-setup` pins 1.57.0, so the list will show two Playwright pins |
| npm | `@ffmpeg-installer/*`, `@ffprobe-installer/*` | 4.1.0 / 5.1.0 (recorded fixture tools, not a recommendation) | `native-motion-production` | recorded, not prescribed; list only if a Skill starts telling users to install them |
| git-commit (Skill catalog) | `MengTo/Skills` | `93b6c196` (2026-11-29) | external video Skills index (section 8b) | new; one shared entry for the `external-skill-catalog` |
| git-commit (Skill) | `heygen-com/hyperframes` | tag `v0.9.106` (`c740a504`, 2026-11-29); npm `hyperframes` at the matching version | Option C card; runtime for seven catalog sources | pinned (catalog section 10.1) |
| git-commit (Skill) | `Comfy-Org/comfy-skills` | commit SHA to choose | Option B card | proposed (shared with image) |
| pypi | `comfy-mcp` (local Comfy MCP) | 0.11.0 (2026-11-16) | ComfyUI variant of Option A (section 1a) | new; AGPL-3.0-or-later or commercial |
| pypi | `huggingface_hub` (run as `uvx --from huggingface_hub==<pin> hf`) | one pin shared by all creative specialists | every download and the LTX-2.5 sign-in (section 4c) | new; shared |
| pypi | `comfy-cli` | `>=1.14.0` as required by comfy-mcp; exact version to choose | same | new |
| pypi / app | FastMetal-QAD, Phosphene (Mac) | to choose | MLX runtime card (candidate 5) | proposed, after their licences and sizes are read |
| remote-service | Higgsfield, Kling, Comfy Cloud, ElevenLabs, Kie, BytePlus | none; track the changelog and the price-page date | Option B cards | proposed |

**For the `follow-pins` routine, video adds two checks:**
- for sd.cpp, diff `docs/models/{wan,ltx2,hunyuan_video,minimax_h3,lingbot_video}.md` between the old and new tag, because those pages name the slots and files our stacks depend on;
- for the model files, flag any revision change in the allowed sources, and any repo that becomes gated or disappears.

---

## 9. Example questions

**CPU-only laptop, 16 GB RAM, Kling connected, the brief asks for two short atmospheric background shots:**

> **Question:** How should the Motion Designer make the two background shots?
>
> **Option A: Use open-source models on this computer**
> - Not suitable here: this computer has no graphics card, so one 2-second clip would take hours.
>
> **Option B: Use connected Kling**
> - About 60 to 120 credits for two 5-second clips, at most about 360 with retries. Plans start at USD 6.99 a month.
> - Your prompts go to Kling. Each change means generating again.
>
> **Option C: Use external Skills run by your agent (Recommended)**
> - Installs Remotion or HyperFrames into the project: a few hundred MB and about 10 minutes (assuming a 100 Mbit/s connection).
> - Runs well on this computer. It animates shapes, gradients, particles and your images; it does not make photoreal footage.
> - Free, and nothing leaves your computer. Remotion needs its licence check for company use.
>
> **Option D: Native coding**
> - Nothing to install. The model writes animated HTML/canvas scenes, using your subscription quota.
> - About 15 to 30 minutes of production time (rough estimate).

This example follows my recommendation for open question 2: A stays in the list as one line saying why it does not fit, so the letters keep their meaning. It also keeps your A to D order and only marks the recommendation. The lead's current habit (and the v2 rule) is "recommended option first", which would move C to the top. Open question 6 asks which you prefer.

**Desktop with a 24 GB NVIDIA card, nothing connected:** Option A (recommended) would read:
- "About 26 GB to download and about 40 minutes of setup (assuming a 100 Mbit/s connection)."
- "Under 10 minutes per 5-second 720p clip on your graphics card."
- "Free, and nothing leaves your computer."

The subagent picks Wan 2.2 A14B. If the shots need synced sound, it picks LTX-2.5 in ComfyUI. The text then adds the USD 10M heads-up and the steps first: "Needs a free Hugging Face account with the LTX licence accepted, and ComfyUI (we found none: about 15 more minutes to install)."

---

## 10. A stack entry, in the v2 schema

```json
{ "id": "video.a.wan22-5b.q8", "modality": "video", "option": "A",
  "tasks": ["t2v", "i2v"], "runtime": "stable-diffusion-cpp",
  "files": [
    { "repo": "QuantStack/Wan2.2-TI2V-5B-GGUF", "revision": "57437632ddd08bdcbd1508c866aa22e126ed51d2",
      "path": "Wan2.2-TI2V-5B-Q8_0.gguf", "sizeBytes": 5400179040,
      "sha256": "57bece983817ab2f957546683bb670f13be7d99022d45674840cd999a050ea8f", "precision": "q8_0", "slot": "diffusion_model" },
    { "repo": "QuantStack/Wan2.2-TI2V-5B-GGUF", "revision": "57437632ddd08bdcbd1508c866aa22e126ed51d2",
      "path": "VAE/Wan2.2_VAE.safetensors", "sizeBytes": 1409400960,
      "sha256": "e40321bd36b9709991dae2530eb4ac303dd168276980d3e9bc4b6e2b75fed156", "slot": "vae" },
    { "repo": "city96/umt5-xxl-encoder-gguf", "revision": "b535255bee98c2b0a59ea7c0ae2dcd0c6657b3b7",
      "path": "umt5-xxl-encoder-Q8_0.gguf", "sizeBytes": 6040000000, "sha256": "<lfs.oid>", "precision": "q8_0", "slot": "t5xxl" } ],
  "args": ["-M", "vid_gen", "--offload-to-cpu", "--vae-tiling", "-W", "1280", "-H", "704", "--video-frames", "121"],
  "needs": { "largestComponentGiB": "derived", "activationGiB": 5, "ramGiB": "derived", "diskGiB": "derived",
             "backends": ["cuda", "vulkan", "rocm", "metal"], "metal": "last-with-warning", "cpuOnly": "not-offered" },
  "speed": { "gpu24": "under 9 min per 5 s 720p (official, unoptimised)", "apple": "151-200 s per 5 s 720p (MLX, claimed)",
             "cpu": "not measured", "evidence": "Wan2.2 README; FastMetal blog" },
  "audioOut": "none",
  "setup": { "downloadGiB": 11.97, "machineWideInstall": false, "steps": [] },
  "cost": null, "privacy": "nothing leaves the computer",
  "licence": { "name": "Apache-2.0", "commercial": "yes" },
  "evidence": { "status": "verified-listing", "source": "HF tree API via Firecrawl; sd.cpp docs/models/wan.md", "readOn": "2026-11-28" } }
```

The `slot` field names the sd.cpp component each file fills (`diffusion_model`, `high_noise_diffusion_model`, `t5xxl`, `llm`, `vae`, `audio_vae`, `clip_vision`, `embeddings_connectors`). The image thread uses the same field, so one runtime card and one fetch script serve both. The two QuantStack SHA-256 values are copied from the file list. The umt5 size is rounded and its hash left as a placeholder.

---

## 11. Candidates

| # | Candidate | Purpose | Target Bundles | Overlap (named) | Licence and provenance | Effort | Priority |
|---|---|---|---|---|---|---|---|
| 1 | **stable-diffusion.cpp runtime card + `stacks/video.json` / `video.md`** (part of `creative-tech-triage`) | Option A for video: the stacks above (6 for sd.cpp, plus H3 under the region rule), pinned files and hashes, sd.cpp arguments, fit rule, speed classes | `digital-agency`, `full` | `video-generation` (route and shot rules stay there), `mcp-setup` (`media-setup.md`), `native-motion-production`, `remotion-production`; **shared with the image thread**, which also picked sd.cpp: one `runtimes/stable-diffusion-cpp.md` and one pinned sd.cpp tag for both | sd.cpp MIT, used as a runtime, not vendored. Weights per family (section 2). | **M** | **P1** |
| 2 | **A small fetch script** (`fetch-stack.mjs`), because sd.cpp has no model manager | Downloads a stack's pinned files into the project's models folder, checks SHA-256, refuses redirects to other hosts; "live refresh only when broken", as decided | `digital-agency`, `full` | none (audio.cpp's own manager covers sound) | in-house | **S** to **M** | **P1** |
| 3 | **Video fit rule** in `fit-rules.md` | Section 6: stage-wise memory, activation allowance, Apple check, CPU-only rule | as above | `system-specs` (needs the v2 growth fields plus the CUDA version) | in-house | **S** | **P1** |
| 4 | **Usage-intent question plus a region field** | One `usageIntent` answer per project (personal or commercial), shared by all modalities, and a region field that lets the triage offer or drop HunyuanVideo and MiniMax-H3 (and any future territory-limited licence) | `digital-agency` | `video-generation` (permitted territories are already a shot-record field) | in-house | **S** | **P1** (your rulings on intent and region) |
| 5 | **Apple MLX runtime card** (FastMetal-QAD, Phosphene) | The first Mac path (section 1c), since sd.cpp's Metal backend is "highly inefficient" today. FastMetal sizes are read (1.4 / 4.9 / 14 GB); its download source needs your ruling (open question 8) | `digital-agency` | candidate 1; the image thread's mflux card | Apache-2.0 / MIT (claimed) | **S** to **M** | **P2** |
| 6 | **ComfyUI detection and workflow templates** | `probe-extra.mjs` checks `/system_stats`, the Desktop folders and the `comfy` CLI; one pinned API-format workflow per stack; asks once before adding the project's models folder to ComfyUI; suggests the official local Comfy MCP (`comfy-mcp`) to drive it, with the `/prompt` API as fallback. **Now also the only route to LTX-2.5** (the int8-convrot workflows from ComfyUI's guide) | `digital-agency`, `full` | candidate 1; `system-specs` (a "ComfyUI found" field); Comfy Cloud card (same workflow format) | ComfyUI GPL-3.0, used, not vendored | **M** | **P1** for the LTX-2.5 workflow (the only synced-sound option); P2 for the rest |

**Status of the other runtimes and models:**
- **WanGP:** its licence allows our use (section 1b). It is held back only because it downloads models from `DeepBeepMeep`, which is outside your allowed sources (open question 7).
- **ComfyUI:** offered when the user already has it, detected read-only (section 1a). The triage never installs it on its own; for LTX-2.5 it is shown as a step first for the user to accept.
- **audio.cpp's MiniMax-H3 for video:** its video path is experimental. Use sd.cpp's H3 support instead, under the region rule.
- **Older models** (SVD, AnimateDiff, CogVideoX, Mochi, LTX-Video 0.9.x, LTX-2.3, FramePack, SkyReels V2, Wan 2.1 14B): dropped (section 2b). LingBot-Video is newer (July 2026), so it stays listed without a stack.

---

## 12. Gaps and what is not verified

Your comments of 2026-11-29 settled most of the earlier list: CPU-only is now a machine class, Macs have a fixed order, timings were searched, LTX-2.5 is the int8 ComfyUI build, the Hunyuan licence is read, FastMetal is sized, and the older models are gone. What remains:

- **Most GPU speeds are still estimates.** Real reports exist only for 8 GB Wan cards (wide range), the 4090 (Wan, official) and the 5090 (LTX-2.5). The 12 and 16 GB rows and all AMD and Intel rows are estimates until a smoke test runs.
- **sd.cpp has no published video timing on any GPU.** The GPU figures come from ComfyUI, the official PyTorch code and MLX.
- **LTX-2.5 needs are inconsistent across sources:** 16 GB official minimum, 20 to 24 GB comfortable, and "32 GB minimum" in two third-party guides. We plan for 24 GB. The LTX-2.5 model card itself is gated and not read; the file sizes come from ComfyUI's guide.
- **LTX-2.5 int8-convrot on Apple MPS or AMD** is not documented, so it is not offered there.
- Not read: the LingBot-Video MoE licence (the dense 1.3B is Apache-2.0); the FastMetal and Phosphene code licences beyond their HF tags.
- All stack files come from the maker or the allowed sources (section 4b). A GGUF from QuantStack or city96 is still a conversion, not the maker's file; it is pinned and hash-checked.

---

## Top five

1. **stable-diffusion.cpp as the Option A runtime for video**, with a pinned `stacks/video.json`. It is shared with image. On Macs it comes last, after MLX and a detected ComfyUI.
2. **The video fit rule**: stage-wise memory, an activation allowance, the Apple 65% check (it agrees with the published Wan figures) and an honest CPU-only rule.
3. **Wan 2.2 as the default family** (Apache-2.0, no heads-up). **LTX-2.5 int8-convrot in ComfyUI** when sound is needed, with the USD 10M heads-up.
4. **On CPU-only machines, recommend Option C** (Remotion or HyperFrames) for video. The machine class decides, with no test.
5. **A small, hash-checking fetch script**, because sd.cpp has no model manager.

---

## Open questions only you can settle

1. ~~**Region-locked licences.**~~ **Settled 2026-11-28:** the once-per-project question adds "Are you or your client in the EU, UK or South Korea?", and HunyuanVideo 1.5 appears only on a "no". For MiniMax-H3, which also excludes the USA, I applied the narrow reading described in section 2a: H3 also needs the work to be known to be outside the USA. Tell me if you would rather add the USA to the question.
2. **CPU-only video, narrowed after your comment.** I agree the machine class is enough: CPU-only and integrated-graphics machines are never offered generated video, and no smoke test runs there. What is left: should Option A still appear there as one line saying why it does not fit, or be hidden? *I recommend the one line ("Not suitable here: no graphics card, one clip would take hours"), so the letters A to D keep their meaning, as in the example in section 9.*
3. **Large downloads.** Video stacks are 7 to 42 GB, up to about an hour at 100 Mbit/s. Should picking Option A also approve the download, or should the lead ask a separate go-ahead above a size, for example 20 GB? *I recommend a separate go-ahead above 20 GB.*
4. ~~**Gated models.**~~ **Settled 2026-11-29:** the user sees and accepts the licence first, then the files come from an ungated mirror by leejet, city96, unsloth, QuantStack or Comfy-Org. *Changed by your LTX ruling:* the int8-convrot files exist only in the maker's gated repo, so LTX-2.5 now needs a Hugging Face account with the licence accepted there. This is allowed by the rule (maker's own repo) and shown as a step first; the sign-in follows the shared hf CLI guide (section 4c).
5. ~~**Community conversions.**~~ **Settled 2026-11-29:** only the maker's repo or the named sources (timm added later). Two stacks moved to Comfy-Org files (section 4b).
6. **Option order.** When the recommended option is not A, should the lead reorder so the recommendation comes first (as in the example), or keep your A to D order and only mark the recommended one? *I recommend keeping A to D fixed and marking the recommended one, so the letters always mean the same thing, as in the example in section 9.*
7. **WanGP's model downloads.** WanGP's licence allows our use, but it downloads its own model builds from `DeepBeepMeep/*` on Hugging Face, which is not one of your allowed sources. Some of those files are `.pth` pickles, which can run code when loaded. Should `DeepBeepMeep` be allowed for WanGP only, or should WanGP stay out? *I recommend keeping it out for now. sd.cpp and a detected ComfyUI already cover the same low-VRAM cards with files from allowed sources. Revisit it if smoke tests show those two are too slow on 6 to 8 GB cards.*
8. **Mac MLX downloads (new).** The first Mac path, FastMetal-QAD, downloads its checkpoints from `FastVideo/*` on Hugging Face (the Hao AI Lab team that trained them, Apache-2.0) and needs Python with PyTorch and MLX. `FastVideo` is the model's maker, but it is not one of your named owners (leejet, city96, unsloth, QuantStack, Comfy-Org, timm). May the maker rule cover it? Its Python setup would use uv. *I recommend yes: they trained these checkpoints, so it is the maker's own repo. Without it, Macs fall back to sd.cpp Metal, which is slow, and C would be recommended on every Mac.*
