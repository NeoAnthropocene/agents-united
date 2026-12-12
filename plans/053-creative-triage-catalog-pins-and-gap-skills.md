# Plan 053: Creative tech triage, the external Skill catalog, tested pins and the first gap Skills

Status: **In progress.** Written 2026-11-29 from the Skill-gap research of 2026-11-27 to 2026-11-29 and the maintainer's answers in it. Milestone 1 (PIN-0, PIN-1, CAT-0, CAT-1, KEY-0, KEY-1, TRI-0, TRI-1, 3D-0, GAP-1) and milestone 2 (PIN-2, IMG-5, 3D-4, PRM-3, GAP-2, GAP-3, GAP-4a to GAP-4c, GAP-4d as a catalog entry, UI-1 build only, IMG-4, VID-4, TRI-2, SND-2, KEY-2, KEY-3, KEY-4, CAT-2) and milestone 3 (SND-1, IMG-1, IMG-2, 3D-1, KEY-5 with one Skill, the hardening of the shared download script) and milestone 4 (VID-1, 3D-2, PRM-1, PRM-2 batch 1) are built; see the Log. Built since milestone 4: follow-ups including the sound refresh (Qwen3-ASR 1.7B), archive-listing and conversion-script fixes and PRM-2 batch 2 (#315); TRI-3 (#316); IMG-3 (the mflux and helper cards) and KEY-5 batch 2 (#317); VID-2 (LTX-2.5 in both lanes) and the helper card upscalers (#318); the prompting references index (#319); KEY-5 batch 3 (#320); PRM-2 batch 3 (#321); the IMG-3 mflux choice flow and VID-3 (FastMetal-QAD, held) (#322); pinned runtime-archive listings and their application across the four stacks (#323, #326); 3D-3 Python tier with TripoSG (#324) and TripoSR (#327); the 8 GB ComfyUI Wan 2.2 TI2V-5B entry (#325), which decodes tiled since the pilots on a 16 GB card held to an 8 GB budget (#329); PRM-2 batch 4 (#328); MOSS Image and Qwen-Image 2.1 as image alternatives (#330); the company-use rechecks in fetch (#332) and convert (#333); the MiniMax H3 base in ComfyUI (#334), its USA question (#336), and its run results and 8 GB records (#342, #343); the ImageSR hold (#335), its pilot result (#341) and its candidate offer to 12 GB cards (#345); the Python tier's own wheel downloads and setup fixes (#337 to #339); TripoSR at grid 256 with a 16 GB pilot record (#344); and, on 2026-12-07, the Wan 2.2 TI2V-5B sampling flags in the stable-diffusion.cpp smoke test, with the picture rule for pilots (#340; see the Log). Offered but untested on target hardware: the mflux image entries (second way to run option A on Apple silicon), LTX-2.5 and the SeedVR2 upscalers, TripoSG (personal projects outside the EU, the UK and South Korea), TripoSR (six stated environment deviations; its mesh grid is 256 since the pilot of 2026-12-06 to 2026-12-10, and the Skill's own path at grid 256 has run twice on one card, see the Log), `video.a.wan22-ti2v-5b.comfy` (keeps its recommendation mark while untested on a real 8 GB card), the MOSS Image and Qwen-Image 2.1 alternatives, and the MiniMax H3 video alternative in ComfyUI (outside the EU, the UK, South Korea and the USA; three single runs on one 16 GB card and simulations on that card held to an 8 GB budget, offered to 8 and 12 GB cards on simulation only, see the Log). Kandinsky ImageSR 2.0 was held until its pilot (2026-12-06); the pilot ran from 2026-12-07 to 2026-12-10 on a 16 GB NVIDIA card (P1 to P5 and P7 shown; the maintainer marked P6 quality "Good, with a warning" on 2026-12-10), and the hold is lifted on the maintainer's ruling of 2026-12-10 (candidate, offered to NVIDIA cards of 12 GB and more on ComfyUI 0.47.0 or newer; every fit, size and speed figure is a heuristic until a pilot runs on such a card), and Kandinsky 6.0 VSR 2.0 is kept out (the Registry flag, see the Log). Apart from that pilot, the only pilot runs in the Log are the low-VRAM video pilots of 2026-12-04, which ran on a 16 GB card held to an 8 GB budget, the stable-diffusion.cpp Wan 2.2 TI2V-5B runs of 2026-12-06 and 2026-12-07 on the same 16 GB card, three single MiniMax H3 runs of 2026-12-07 and 2026-12-10 on the same card, the MiniMax H3 simulations under an 8 GB budget of 2026-12-10 on the same card, and the nine TripoSR pilot runs of 2026-12-07 and 2026-12-10 on the same card (three Skill runs at grid 64, two Skill runs at grid 256, four hand runs outside the Skill, two of them with the card held to an 8 GB budget); none ran on a real 8 GB card. Held and not offered: Rakkase (card and candidate pins only), Phonon 2.5 (until the runtime can load it), Real-ESRGAN-ncnn-vulkan, VID-3 FastMetal-QAD (no hash-locked install path), SF3D and the TRELLIS.2 ONNX build. Still not built or open: UI-2 (release gate not before 2026-12-13), the optional PIN-3, further PRM-2 batches (the gated SD3.5 and FLUX rows under D50, and a separate LingBot-Video card), unblocking VID-3 once a hash-locked install path exists, any further KEY-5 batches if later Skills qualify (batch 3 found no other Skill that qualified), and the follow-up jobs recorded in the Log (the MiniMax H3 offer leaving `untested`, its 64 GB system-memory simulation, its disk-cold and image-to-video runs under the 8 GB budget and its 4-step turbo LoRA run; ComfyUI versions older than the tested build, for the Wan 2.2 5B ComfyUI entry as for H3; and a sampling test of Wan 2.2 A14B and the 1.3B model, which keep the Wan page's flags marked unverified). GAP-5, UI-3 and the sound prompt cards stay not scheduled. Pull requests #308 to #345 are merged into `dev`; see the Log.

Decisions: ADRs 0085 (tested pins), 0086 (external Skill catalog), 0087 (host-neutral Skill keys), 0088 (creative tech triage) and 0089 (the deferred 3D routes) record D1 to D30 and D34. The remaining answers are carried in "Decisions settled in the research" until their steps record them. On 2026-11-30 the maintainer decided that D26 stays as written: no pickle exception for Rakkase (see the Log).
Base: origin/dev `55bbb700` (#304). On 2026-12-05 `dev` stood at `0246f272` (#330), with #308 to #330 merged. On 2026-12-10 `dev` stood at `947e4751` (#345), with #308 to #345 merged.

## Why

The research looked for Skills the repository lacks and for better ways to hold the ones it has. It ended in eight pieces of work that depend on each other:

1. one shared list of everything a Skill tells a user to download, with a routine that follows new releases (**tested pins**);
2. one index of outside Skills, fetched one at a time at a pinned commit instead of copied into `registry/skills/` (**`external-skill-catalog`**);
3. host-neutral Skill settings that each Host translates (**core Skill keys**), with three pilot Skills;
4. the first in-house Skills for Bundles that promise more than they hold (**gap Skills**);
5. one triage Skill that lets a creative specialist pick the tools for a job from the machine's real capacity and show the user four plain options (**`creative-tech-triage`**), with stack lists for sound, image, video and 3D;
6. the reopening of the deferred 3D routes of [Plan 045](045-agency-3d-designer.md), route by route;
7. a prompting guide for generated media (**`generative-media-prompting`**);
8. an on-demand Skill for the Vercel UI SDK (**`ui-sdk-on-demand`**).

This plan puts them in one order, as separate reviewable pull requests, with what each depends on, who owns it, how it is accepted and which release gates apply. The questions that were open when the plan was written are listed with the maintainer's answers; since the interview of 2026-11-29 no step waits for an answer.

## Where the repository stands (2026-11-29, read from dev `55bbb700`)

220 Skills (71 `workflow-*`), 37 Bundles, ADRs up to 0084. None of the pieces above exists yet.

| Need | Today | Gap |
|---|---|---|
| Pinned downloads | Version pins sit in Skill text, for example the nine `mcp-setup` pins (`mcp-image@0.18.0` and others), checked by `tests/mcp-setup-claude-reference.test.ts`. | No shared list, no staleness check, no routine that follows upstream releases. No `registry/tested-pins.json`. |
| Outside Skills | Copied into `registry/skills/` with provenance ([ADR 0024](../docs/adr/0024-licence-tiered-skill-intake.md), `docs/skill-intake.md`). | Every copy is upkeep. No way to offer an outside Skill without copying it. No `registry/skills/external-skill-catalog`. |
| Host features in Skills | One repo-own key, `disable-slash-command` ([ADR 0011](../docs/adr/0011-antigravity-august-features-and-department-expansion.md)); a Host layer only where a Host feature needs it ([ADR 0069](../docs/adr/0069-skills-are-shared-with-a-host-layer-where-needed.md)). | No shared way to say "user-only", "only for these paths", "these tools", "takes an argument", "run isolated" or "inject this command output". |
| Thin Bundles | `business-financial-modeling`, `business-market-intelligence`, `business-operations-legal` and `deep-research-analytics` hold no domain Skill of their own; `sysops-sre` and `secops-compliance-grc` promise more than their Skills deliver. | The first in-house Skills are missing. |
| Picking media tools | `system-specs` writes the System Specs sheet ([ADR 0073](../docs/adr/0073-system-specs-sheet.md)); `audio-generation` has its own machine probe and local-model notes ([ADR 0057](../docs/adr/0057-local-sound-models-and-transcription-boundary.md)); `image-generation` and `video-generation` know hosted services. | No shared triage, no stack lists, no local route for image, video or 3D. No `registry/skills/creative-tech-triage`. |
| 3D routes | `agency-3d-production` ships Three.js coding only. [ADR 0062](../docs/adr/0062-agency-3d-designer.md) and Plan 045 defer generation, Blender and services. The Bundle does not carry `system-specs`. | The deferred routes are not reopened. |
| Prompting for generated media | Hosted recipes inside `image-generation`. | No guide per mode, model family or local runtime. |
| UI SDK | `frontend-engineering` has no Skill for it. | New. |
| Release follow-up | `agent-factory` is under construction ([Plan 052](052-factory-maintainer-workbench.md)); it has `author-workflow` and three native Claude workflows; the lead's contract lists no workflow yet. | No routine that checks pinned versions. |

## Evidence and its limits

- The research was read-only. **Nothing was installed, downloaded, built or run.** No model was generated with. Every speed, memory and setup-time figure in the reports is an estimate from upstream documentation, file sizes and the fit rules; all of them are **unverified** on real machines until the pilots in this plan run.
- "Verified" in the reports means: read from the upstream repository, its LICENSE file, its release page or the Hugging Face file listing on the stated date. "Claimed" means: stated by the upstream project and not checked further.
- The reports are in the repository under `docs/research/2026-11-skill-gap/`; [its README](../docs/research/2026-11-skill-gap/README.md) lists them by stream (open decision O8, settled). They are records of what was read, not instructions: where a report and this plan differ, the plan and its ADRs win.
- Every pin named here (commits, tags, package versions) was read on 2026-11-27 to 2026-11-29. Each build step re-reads its pins before use and records what it found.

## Decisions settled in the research (the maintainer's answers, 2026-11-27 to 2026-11-29)

These are inputs to the ADR steps. An ADR may refine the wording; it should not reverse a decision without asking.

**Tested pins**

- **D1.** One shared list, `registry/tested-pins.json`, for every modality and every Skill, with a generated `registry/tested-pins.md` and a test that fails when a pin in Skill text and its list entry differ.
- **D2.** The routine `workflow-follow-pins` belongs to `orchestrator-agent-factory`. It reads upstream evidence only, runs nothing locally and never merges. The maintainer opens the bump pull requests through the `agent-factory` Bundle.
- **D3.** Check rhythm: stable-diffusion.cpp monthly, npm packages weekly, model files monthly, Skill repositories monthly. A Skill-repository bump that changes scripts, CDN links, hooks or lockfiles always waits for a person's review.

**External Skill catalog**

- **D4.** Outside Skills are pinned through a catalog, not copied. One shared catalog, `external-skill-catalog`, for all domains; every Bundle carries it and a job opens only the entries file for its domain.
- **D5.** Layout: `SKILL.md`, `sources.json`, `entries/` with one file per domain or modality, `references/sources.md`, `references/picking.md`, `evals/`. Each source has one `git-commit` row in the tested-pins list.
- **D6.** One Skill is fetched on demand into `.agents-united/external-skills/` inside the user's project, in a folder named by source and short commit. Git is never required: text files come as plain downloads at the pinned commit, a Skill with assets from GitHub's archive of that exact commit. Never from a branch name. The source's LICENSE file always comes along. A fetched copy is deleted once no project record names its commit.
- **D7.** Licence risk is the user's; the repository's duty is the citation. Before a fetch the user sees one line with name, licence and pinned version for permissive licences, and a yes/no question only for share-alike or file-level copyleft (CC-BY-SA-4.0, MPL-2.0). A missing LICENSE file is said as it is ("MIT claimed in frontmatter; no LICENSE file in repo").
- **D8.** Scripts in a fetched Skill are read before they are run. Python runs through `uv`. Three.js and GSAP come from the project's own pins, never from a CDN link in the fetched Skill.
- **D9.** Paid-service entries are in version 1 with `visible: false`, so the routine keeps tracking them. The 94 Blender Skills stay out of version 1; five Blender-free reference files are in.
- **D10.** The repository's marketing Skills count as in-house (no reference to `coreyhaines31/marketingskills` was found), so its two catalog entries are shown.

**Core Skill keys**

- **D11.** A portable Skill may use Host-only features, but each one is written first as a host-neutral key in the shared `SKILL.md`; each Host's projector translates it. Draft key names: `invocation` (`user-only` or `model-only`), `activation.paths`, `tools.allow`, `arguments` with `argumentHint`, `run: isolated`, `liveContext`.
- **D12.** Where a Host has no matching feature, the projector writes a one-line prose fallback into the Skill body and logs it in `registry/translation-ledger.json`.
- **D13.** `disable-slash-command` stays as an alias for `invocation: model-only`. No mass edit of existing Skills.
- **D14.** Codex stays parked: it keeps its column in the ADR's table and gets no projector work until a live probe.
- **D15.** Pilot order: `release-preflight`, then `pr-context-review`, then path scoping.

**Gap Skills**

- **D16.** Order of the first work: (1) catalog rows for `fp-check`, `agentic-actions-auditor`, `stripe-best-practices` and `promql`; (2) core keys piloted by `release-preflight`; (3) `saas-financial-model`; (4) `slo-error-budget-setup`; (5) `compliance-control-evidence-mapping`.
- **D17.** The thin business Bundles are filled, not merged: in-house `saas-financial-model`, `market-sizing-tam-sam-som`, `contract-clause-review`, `oss-license-compliance-audit` and `statistical-analysis-workflow`, plus catalog entries.
- **D18.** Legal and compliance Skills ship with a "not legal advice" boundary and a required human-review step.

**Media rules for every modality**

- **D19.** Four options, always in the user's words: **A** open models on this computer (download size, setup time), **B** connected services (API or credit cost), **C** external Skills such as Remotion or HyperFrames, **D** native coding (uses the subscription quota, with a rough time). The specialist picks the models; the user sees only options. The lead asks, through an `ask-user` request from the specialist.
- **D20.** Nothing is installed or downloaded until the user picks an option. No consent by timeout. Picking an option approves project-local installs only; machine-wide items get one follow-up question; the agent never handles `sudo` and prints such commands for the user. A tool already on the machine that passes its check is reused.
- **D21.** Models live inside the project folder. Setup times assume 100 Mbit/s and say so.
- **D22.** The project is asked once what the work is for (personal, or company and client work; no answer counts as company) and whether it is made in the EU, the UK or South Korea (no answer counts as yes). The USA is asked only when a model that excludes it would be the pick. No model is excluded for its licence alone: the licence is shown and accepted first, and the answer is recorded in the project record. A model free only under a revenue limit is offered with a short heads-up. Company projects carry the copyright line.
- **D23.** Downloads come only from the maker's own repository or from ungated mirrors by `leejet`, `city96`, `unsloth`, `QuantStack`, `Comfy-Org` and `timm`, plus `audio-cpp/audio.cpp-gguf` for sound. Each file is pinned by repository, revision, path, size and SHA-256. A mirror is checked live as ungated before each download. One repository exception (the maintainer, 2026-12-03: "Add that one repository as an exception: fast mode is offered."): `mlx-community/RIFE-4.25` at `6b650eaa5664aab280119511fe944861491aa15e`, for the FastMetal fast mode only (D38). It does not make `mlx-community` an allowed owner, and the stack validator allows exactly that repository at that revision on a FastMetal entry.
- **D24.** Hugging Face access is the `hf` CLI through `uvx` at a pinned version. No Hugging Face MCP and no `mcp-setup` card. A read-only token is typed by the user in their own terminal; the agent never reads or prints it and records only that a login exists.
- **D25.** All Python tools run through `uv`; never a global `pip install`.
- **D26.** File format: the runtime decides the format, the memory decides the precision. GGUF by default, stepping down from F16 through Q8_0, Q6_K and Q5_K_M to Q4_K_M and never lower. No pickle files, with one exception: TripoSR's `model.ckpt`, with PyTorch 2.6 or newer and a pinned SHA-256.
- **D27.** Apple silicon: 65% of unified memory counts toward the fit. CPU-only machines default to the local or coded options and are told the honest speed.
- **D28.** A local ComfyUI is used only if it is already installed (read-only probe). It is never installed silently; where a model needs it (LTX-2.5) the install is shown as a step first. The official Comfy MCP is suggested through `mcp-setup`. Comfy Cloud is a service under option B.
- **D29.** Smoke tests are allowed and bounded: sound, a warm-up plus a 5-second and a 10-second clip, stopping when the projected time is more than twice the estimate; image, one 512-pixel image; 3D, one lowest-resolution run with a 10-minute cap (TripoSR: its mesh grid is 256, the maker's default, by the maintainer's ruling of 2026-12-10, see the Log); video, only on a GPU or a Mac.
- **D30.** The specialist's own machine probe is a fallback for fields the System Specs sheet lacks. It writes an addendum and asks the lead to update the sheet.

**Per modality**

- **D31. Sound.** Runtime audio.cpp. Default set: Stable Audio 3 Small (music and effects), ACE-Step 1.5 Turbo, Kokoro 82M, and the Voice Isolator from its maker's own files. Rakkase is the option A route for Windows with an NVIDIA card of 4 to 7 GB. Speech recognition: Phonon-2 (English), Parakeet-TDT 0.6B v3 (25 European languages), Qwen3-ASR 0.6B as the fallback. `music-skill` and `sfx-skill` are option C.
- **D32. Image.** Runtime stable-diffusion.cpp, shared with video. Z-Image Turbo is the default generator and FLUX.2 klein 4B the default editor. On Apple silicon the default is stable-diffusion.cpp, with mflux as the faster option. The fourteen MengTo illustration Skills are option C.
- **D33. Video.** Wan 2.2 is the default, Wan 2.1 1.3B for the weakest GPUs. LTX-2.5 uses both lanes (amended 2026-12-01): prefer ComfyUI where found, otherwise stable-diffusion.cpp. The ComfyUI install may be offered as a separate user-approved step under D28. Both lanes require the Hugging Face sign-in and revenue heads-up. HunyuanVideo 1.5 only when the region answer is "no"; the MiniMax-H3 family only outside the EU, UK, South Korea and USA. CPU-only machines are told generated video is too slow and get option C recommended. HyperFrames is option C beside Remotion.
- **D34. 3D.** ADR 0062's deferred routes reopen route by route: A yes, C yes, B later with one service first, Blender still deferred for the 3D designer. Coding comes first: route C (`img2threejs`) when there is a reference image, route D (Three.js) for text briefs; route A only for realistic or organic shapes from a photo, photo-matched textures, batches, or after a rejected coded draft. Native route A is trellis.cpp; the Python tier is TripoSR, SF3D and TripoSG. Poly Haven is an asset source through a small helper script, with no MCP and no key. Blockout is a route C tool when the brief has camera moves or a video hand-off. The official Blender Lab MCP is an opt-in `mcp-setup` card, separate from the 3D designer.
- **D34 amended 2026-12-03 (the maintainer's answers on the Python tier).** Under D23, `ZhengPeng7/BiRefNet` counts as the maker's own repository for the cut-out, and `facebook/dino-vitb16` (TripoSR) and `facebook/dinov2-large` (SF3D) count as component makers. TripoSG is for personal projects only and is hidden for projects made in the EU, the UK or South Korea. SF3D stays held: its open_clip weights come from `laion`, which is not a D23 owner, and its pinned `open_clip_torch` 2.24.0 loads them only as a pickle (D26). No shim and no second pickle exception.
- **D34 amended 2026-12-11 (TripoSG without a compile step; the maintainer's answers).** TripoSG gets a second, separate entry, `3d.a.triposg-nocompile`, that builds nothing: no setup.py, no CMake, no compiler. The compile entry `3d.a.triposg` stays as it was, for personal projects only, because its `diso` build is CC-BY-NC-4.0. The ruling on the licence is "diso alone: open company use": with `diso` out of the new entry, the only licence left that limits use is the Tencent Hunyuan FlashVDM Community License on the maker's code, so the new entry is open for company use outside the EU, the UK and South Korea, with the Tencent condition (above 1 million monthly active users a licence must be requested from Tencent) shown. The entry takes the maker's other mesh decoder (marching cubes on the processor, the maker's own public switch `use_flash_decoder=False`) and the maker's default depths. `diso` is replaced by an import-name stand-in that loads nothing. The entry points back to `3d.a.trellis2` when it does not fit. It is offered next to the compile entry in the route question, and alone when the default way does not fit. Its fit is the heuristic (the maker's 8 GiB claim plus 1 GiB), with no pilot figure from the compile route. A project that approved the compile setup is asked again, with a wheels-only question. The compile runner's stop on an empty mesh came with #353, before this slice, so the answer "No-compile only now" is already overtaken for the compile route.

**UI SDK**

- **D35.** `ui-sdk-on-demand` goes to `frontend-engineering` and `full`. Build now; release only after a real-install eval passes **and** the pin has aged 14 days, so no earlier than **2026-12-13**. The package is never made a required prerequisite.

**The Mac video card and the prompting guide (interview of 2026-11-29; the maintainer took every recommendation and confirmed the summary)**

- **D36. Mac video sources.** The maker rule (D23) covers the lab that trained FastMetal-QAD: its Hugging Face repositories under `FastVideo` for the model files, and its code repository `hao-ai-lab/FastVideo` (Apache-2.0), pinned to a commit. The clone link on the model card is dead; the code repository named here is the one the makers' own post links. Small files with only a git id in the listing (the configuration files of both models and the RIFE `config.json`) were read once on 2026-12-03 with the maintainer's go-ahead ("Allow one anonymous read of exactly those files to record checksums"): 17 files, 263,677 bytes in total, read anonymously, each matching the listing by size and git blob id. Their SHA-256 values are now pinned.
- **D37. Which model.** FastMetal 5B from 16 GB of unified memory; 14B only from 36 GB and only when the user asks for best quality; 1.3B is not offered, because 5B fits the same Macs. Under 16 GB there is no local video option.
- **D38. Fast mode** (every second frame generated, the rest interpolated) is for the speed test and for drafts. Final clips use normal mode. The option text and the project record say which one ran.
- **D39. Text-to-video only until checked.** The card says text-to-video only until the build confirms image-to-video in the script. For image-to-video a Mac falls back to a ComfyUI already installed, then stable-diffusion.cpp with its "slow on Mac" warning, and option C or B is the marked recommendation.
- **D40. Until a Mac pilot passes,** the MLX route is offered with the label "not yet tested by us", and composed video (option C) stays the marked recommendation on Macs. A passed pilot, recorded as evidence, moves the recommendation to the MLX route.
- **D41. Mac speed test:** one short fast-mode clip with the chosen model, capped at 10 minutes; the specialist stops and returns through the lead when the projected time is more than twice the estimate.
- **D42. Phosphene** (a Mac app with its own MLX conversions) stays out of the first Mac card and goes on the later list. The image card (mflux) and the video card (FastMetal) are separate cards that share one `uv` and MLX check.
- **D43. Prompting guide, shape.** One Skill, `generative-media-prompting`, for image and video, in `digital-agency` and `full` only. The marketing Bundles keep their hosted recipes in `image-generation` and get the guide only if they later get the local route. Sound prompt cards are a later step in the same Skill with its own go-ahead. 3D gets no prompt cards.
- **D44. Prompt expansion.** The agent always expands the prompt for natural-language models, because the local runtime sends the prompt as typed. The user sees the expanded prompt before every video run and before image batches of more than four; single images go ahead. "Use my prompt as written" is always possible. The original and the expanded prompt are both saved in the project record.
- **D45. Hosted recipes** stay in `image-generation`; the new Skill points to them.
- **D46. Black Forest Labs Skills: both routes.** The repository's own short FLUX cards carry the local flags, with the MIT notice for what they adapt; a catalog entry at a pinned commit serves work on the maker's hosted service.
- **D47. Language.** English prompts by default. A Chinese prompt is only a retry on a model whose maker recommends it, with the English translation shown; it counts as a normal run under the same go-ahead and limit.
- **D48. First cards.** Eight model cards in the first cut: Z-Image Turbo, FLUX.2 klein 4B, Qwen-Image, Qwen-Image-Edit, SDXL, Wan 2.2, Wan 2.1 1.3B and LTX-2.5, plus all sixteen mode files. The other cards follow in the second step.
- **D49. Parameter check.** `check-params.mjs` blocks what makes a run fail or quietly lose quality (wrong frame count, wrong size multiple, a missing required flag, swapped Wan files) and only warns on matters of taste (a negative prompt on a model that ignores it, an unusual size).
- **D50. Sources for cards.** No card ships with numbers that were not read from the maker or the runtime. The models whose maker pages sit behind a sign-in (SD3.5, Kontext dev, Krea 2) get no card until someone with access reads them. Maker texts under Apache-2.0 or MIT are quoted with credit; proprietary documentation is put in the repository's own words; AGPL sources are never used.
- **D51. Keeping cards current.** Each card names the runtime version it was checked against, and re-checking the cards is part of every runtime version bump.

## Open decisions

On 2026-11-29 the maintainer answered the first list with "go with your recommended" and asked for an interview on two of them; the interview ended the same day. Nothing is open now. The ids are kept so that steps and reviews can still name them.

| ID | Question | Answer | Affects |
|---|---|---|---|
| O1 | CPU-only machines and video: show option A as one "not suitable" line, or hide it? | **Settled:** one line. | VID-1 |
| O2 | Very large downloads: a separate go-ahead above about 20 GB? | **Settled:** yes, asked separately. | VID-1, VID-2, 3D-2 |
| O3 | Option order: keep A to D fixed and mark the recommended one, or show the recommended one first? | **Settled:** fixed order A to D, the recommended one marked. This replaces the "recommended first" rule in the triage report. | TRI-2 (the asking reference) |
| O4 | WanGP, which downloads from `DeepBeepMeep` repositories including pickle files: allow it? | **Settled:** kept out. | No WanGP card |
| O5 | The Mac video card: allow `FastVideo` as the maker repository for the FastMetal-QAD files, and how the card is built? | **Settled in the interview:** yes, see D36 to D42. | VID-3 |
| O6 | The prompting guide's six questions: one Skill or two; automatic prompt expansion; which Bundles; a pointer to the hosted recipes or moving them; the Black Forest Labs Skills; Chinese prompts | **Settled in the interview:** see D43 to D51. | PRM-1, PRM-2 |
| O7 | Minimum release age before a pin may become `current`? | **Settled:** 7 days for stable-diffusion.cpp, 14 days for npm packages (as D35 already says for the UI SDK). | PIN-1 (policy values) |
| O8 | Commit the research reports into the repository? | **Settled and done:** `docs/research/2026-11-skill-gap/`, in the pull request that adds this plan. | Every step |
| O9 | Which machine classes can the maintainer run pilots on (CPU-only, NVIDIA by memory size, Apple silicon, AMD)? | **Settled by its default:** no machine is named yet, so a route that nobody has run on a real machine ships labelled **unverified** for that class. The maintainer can name machines at any time; a passed pilot removes the label. | The pilot gate of each media step |
| O10 | Real-ESRGAN: no safetensors copy from an allowed owner was found. | **Settled:** Real-ESRGAN-ncnn-vulkan until one is found. | IMG-3 |
| O11 | The prompting research names a card for LTX-2.3, which the video research dropped. | **Settled:** the card is written for LTX-2.5. | PRM-2 |

## How every step runs

The conventions of [CONTRIBUTING.md](../CONTRIBUTING.md) and Plan 052 apply to every step:

- its own branch from a fresh `origin/dev` (other sessions push to `dev`; fetch first), one reviewable pull request to `dev`;
- tests first: the failing test is shown before the change;
- focused tests for a local change; the full gate for a cross-area change (`npm run typecheck`, `npm test`, the addon matrix with `AGENTS_CI_FULL=1`, `npm run hostlib:verify`);
- every new Skill passes the layout gate of [ADR 0040](../docs/adr/0040-skill-rewrite-policy-and-quality-gate.md) (`SKILL.md` at most 90 lines and 6,000 characters, a description that starts "Use when"), ships evals, and passes `tests/bundle-skill-refs.test.ts`; counts in `README.md`, `PROJECT.md` and `CONTEXT.md` are updated in the same pull request;
- one independent read-only review; push and pull request only at the maintainer's word; the maintainer merges; no force push;
- an ADR takes the next free number at build time, after checking `origin/dev` and open pull requests (0081 is reserved elsewhere);
- what was not shown is said plainly as **unverified**.

Two rules are specific to this plan:

- **Pin rule.** From PIN-1 on, a pull request that tells users to download or install anything adds its row to `registry/tested-pins.json` in the same pull request.
- **Entries rule.** From CAT-1 on, each stream adds its own entries file to the catalog; a source it introduces gets its `sources.json` row and its `git-commit` pin row in the same pull request.

Step ids are stable names, not an order. The order is in "Order of work".

## Steps

### Stream PIN: tested pins (owner: `agent-factory`)

- **PIN-0. ADR: one tested-pins list and the follow-pins routine.** Records D1 to D3 and the schema (`tested-pins/1`; kinds `github-release`, `npm`, `pypi`, `hf-file`, `git-commit`, `remote-service`; statuses `current`, `candidate`, `held`, `retired`). Docs only.
- **PIN-1. The list, the generated page and the test.** `registry/tested-pins.json` seeded with the pins already in the repository (the nine `mcp-setup` pins, Remotion, the Playwright pins), `registry/tested-pins.md` generated from it, and `tests/tested-pins.test.ts`: two-way match between Skill text and the list, schema, staleness over 30 days, and version strings with a pre-release suffix such as `-beta.20`. *Accept:* the test is red when a pin and its entry differ in either direction; no Skill text changes meaning. *Depends on:* PIN-0. Policy values as O7.
- **PIN-2. `workflow-follow-pins`.** A portable Skill plus the native Claude script `registry/hosts/claude/workflows/workflow-follow-pins.js` with the phases Detect, Evidence, Security and Decide; written through the `author-workflow` route of [ADR 0082](../docs/adr/0082-authoring-routes-for-rules-workflows-and-hooks.md); listed in the lead's contract and agent file and in the `agent-factory` Bundle. Output: an evidence report and prepared bump changes; it opens no pull request and merges nothing. *Accept:* workflow check passes; a dry run on two seeded entries (one with a newer release, one without) produces the expected report; refusal paths tested (no local run, no merge). *Depends on:* PIN-1. *Coordinate with:* Plan 052, which is changing the same Bundle; rebase on its latest merged step first.
- **PIN-3 (optional). A weekly "newer releases exist" check.** `scripts/pins-check.mjs` (detect only) and a `pins-watch.yml` workflow that uploads the result as an artifact. *Depends on:* PIN-1. The maintainer decides whether a scheduled workflow is wanted.

### Stream CAT: the external Skill catalog (owner: every Bundle; first wired where its entries point)

- **CAT-0. ADR: an on-demand catalog beside the copy route.** Records D4 to D10 and how the catalog relates to [ADR 0023](../docs/adr/0023-host-primitive-matrix-and-skill-intake.md), ADR 0024 and `docs/skill-intake.md`: a copy in `registry/skills/` stays the route for Skills the repository adapts; the catalog is the route for Skills it only points to. Docs only.
- **CAT-1. The Skill, the sources and the general entries.** `registry/skills/external-skill-catalog/` with the layout of D5, a schema test, and the first content: 13 sources and 29 general entries (Trail of Bits, Stripe, Matt Pocock, Anthropic, AWS Labs, Cloudflare, HashiCorp, Hugging Face, Expo, Vercel Labs, Grafana, marketingskills, Anthropic knowledge-work), each source pinned to the full commit read on 2026-11-29 and re-read at build time. Wired into the Bundles its entries name and into `full`. *Accept:* every entry's source exists; every source has a pin row; every Bundle an entry names exists in `registry/bundles.json`; every path is present at the pinned commit (checked once at build time and recorded, not in CI); evals cover picking, the licence line, the yes/no case, "read the script before running" and a refusal to fetch from a branch. *Depends on:* PIN-1, CAT-0. This step delivers item 1 of D16.
- **CAT-2. The catalog in every Bundle.** Declared in all 37 Bundles by the data-only method and drift test of [Plan 050](050-host-agent-router-in-every-bundle.md). *Accept:* the drift test; installed size per Bundle reported; the Skill stays dormant until a job asks for an outside Skill (model behaviour **unverified** until a pilot). *Depends on:* CAT-1.

Entries files for sound, image, video, 3D and frontend land in their own streams (SND-2, IMG-4, VID-4, 3D-1, UI-1).

### Stream KEY: core Skill keys and their pilots (owner: the projectors in `src/core/`; pilots in the Bundles named)

- **KEY-0. ADR: host-neutral Skill keys.** Records D11 to D15, the final key names, the translation table per Host with what is verified in each Host's documentation and what is not, and how it extends ADR 0069 and ADR 0011. Docs only.
- **KEY-1. Schema and the Claude projection.** The keys in the canonical frontmatter validator and `src/core/skill-layout.ts`; translation in `src/core/claude-projector.ts`; a ledger entry per key. *Accept:* projection tests per key; existing Skills project byte-for-byte as before; the alias of D13 is tested. *Depends on:* KEY-0.
- **KEY-2. Cline and Antigravity.** A companion path rule where the Host has one, the prose fallback of D12 elsewhere, each logged in the ledger. *Accept:* projection tests; live behaviour on those Hosts stays **unverified** until a probe. *Depends on:* KEY-1.
- **KEY-3. `release-preflight`** (`devops-engineering`, `mobile-development`): a user-only release gate built on existing Skills, with an environment argument, injected `git status` and `git log`, and tools limited to the release script. *Accept:* evals; projection on each Host; a live Claude probe by the maintainer that the model cannot start it by itself. *Depends on:* KEY-1. Item 2 of D16.
- **KEY-4. `pr-context-review`** (`software-engineering`, `secops-application-security`): takes a pull-request number and reviews in an isolated read-only run. *Depends on:* KEY-1.
- **KEY-5. Path scoping** for stack-specific Skills in the `devops-engineering`, `frontend-engineering`, `mobile-development` and `backend-distributed-systems` Bundles, a few Skills per pull request. *Accept:* the listing cost before and after is reported. *Depends on:* KEY-2.

### Stream GAP: the first in-house Skills (owner: the Bundle named)

Each is one pull request with the Skill, its references, evals and Bundle wiring. All are in-house text; where a catalog entry covers part of the method, the Skill points to the entry and does not repeat it.

- **GAP-1. `saas-financial-model`** (`business-financial-modeling`), beside the `variance-analysis` and `pricing` entries. Item 3 of D16.
- **GAP-2. `slo-error-budget-setup`** (`sysops-sre`), using the `promql` entry. Item 4 of D16. *Depends on:* CAT-1.
- **GAP-3. `compliance-control-evidence-mapping`** (`secops-compliance-grc`), with the `audit-support` and `cvss-scoring` entries as companions and the boundary of D18. Item 5 of D16. *Depends on:* CAT-1.
- **GAP-4. The thin business Bundles (D17),** one pull request each: `market-sizing-tam-sam-som` (`business-market-intelligence`); `contract-clause-review` (`business-operations-legal`, D18); `oss-license-compliance-audit` (`business-operations-legal`, `secops-compliance-grc`, D18); `statistical-analysis-workflow` (`deep-research-analytics`), which may shrink to the catalog entry alone if the entry covers it.
- **GAP-5. Backlog, not scheduled here:** `recurring-health-sweep` (the runner-up), `pricing-and-packaging-analysis`, `competitor-teardown-and-battlecard`, `backup-restore-and-dr-drill`, `cloud-cost-review`, `iam-least-privilege-review`, `llm-safety-and-redteam-checks`, `privacy-dsar-and-dpia` (D18), `source-triage-and-claim-verification`, `zero-downtime-migration-runbook`, `mobile-release-health-and-rollout`, `ci-and-deploy-watch`, `skill-host-eval`, `agents-md-curator`. Each needs its own go-ahead.

*Accept, for every GAP step:* evals with at least one case where the Skill must refuse or hand to a human; for D18 Skills an eval that fails when the human-review step is skipped.

### Stream TRI: triage core (owner: `digital-agency`, `full`)

- **TRI-0. ADR: creative tech triage.** Records D19 to D30 and what it changes in ADR 0073 (new sheet fields, the addendum), ADR 0057 (sound's own probe becomes the fallback) and [ADR 0049](../docs/adr/0049-the-creative-designer-may-generate-photographs.md) (a local rung for generated images). Docs only.
- **TRI-1. `system-specs` growth.** New fields: free memory, CPU flags, integrated GPU and unified memory, GPU backends and driver version, FluidSynth, Chromium, compiler and CMake, "ComfyUI found"; and `collect --addendum` to merge a specialist's addendum. *Accept:* the sheet's validity and fingerprint rules still hold; old sheets are read without error; fixtures for Linux, Windows and macOS output. *Depends on:* TRI-0.
- **TRI-2. `creative-tech-triage` core, with sound filled first.** `SKILL.md`; references for the method, the fit rules, the Hugging Face hardware fit, asking, and Hugging Face access; `stacks/sound.json` with its page; the audio.cpp runtime card; scripts `triage.mjs`, `hf-fit.mjs`, `probe-extra.mjs` and `fetch-stack.mjs`. The sound default set of D31 with pinned files. `audio-generation` points its install path at the triage. *Accept:* deterministic script tests on fixture sheets for at least five machine classes (CPU-only 16 GB, NVIDIA 8 GB, NVIDIA 24 GB, Apple silicon 16 GB, AMD) give the expected option list; no network call in tests; the refusal paths of D20 and D22 to D24 tested; evals for the four-option question; an install proof in a scratch workspace; then a maintainer-run pilot (as Plan 045 Phase E) on each machine class of O9 before any "live" claim. *Depends on:* TRI-1, PIN-1. Option order as O3.
- **TRI-3. Option B facts.** The provider cost table with a read-on date (ElevenLabs, Fish Audio, Kie and the image and video services), the Comfy Cloud card, and reading a live credit balance without storing it. *Depends on:* TRI-2.

### Stream SND: sound (owner: `digital-agency`, the sound designer)

- **SND-1. Rakkase, speech recognition and the voice-isolator card.** The low-memory NVIDIA route, the three recognition models of D31, and the reference card on what the isolator can and cannot do. *Depends on:* TRI-2.
- **SND-2. `entries/sound.json`:** `music-skill` and `sfx-skill` as option C, at their pinned commits, with the note that `music-skill` holds one GPL-3.0 file. *Depends on:* CAT-1, TRI-2. The research decided these two are option C; listing them through the catalog is this plan's reading of D4 and should be confirmed in review.

### Stream IMG: image (owner: `digital-agency`, the creative designer; shared with `growth-marketing` where [ADR 0079](../docs/adr/0079-media-servers-in-the-base-roles-and-the-image-tool-shared-with-marketing.md) shares the image tool)

- **IMG-1. The stable-diffusion.cpp runtime card and the image stack.** One pinned tag shared with video; `stacks/image.json` with its page, the image fit rule and the licence card; the download script handles the mirror check and SHA-256 of D23. *Accept:* as TRI-2, for image; the smoke test of D29. *Depends on:* TRI-2.
- **IMG-2. The local route in `image-creation` and `image-generation`:** a "generated (local)" rung with the same go-ahead, cap and provenance record as the hosted rung. *Depends on:* IMG-1, TRI-0.
- **IMG-3. mflux for Apple silicon and the helper card** (upscaling and background removal; RMBG-2.0 is never used). Upscaler as O10.
- **IMG-4. `entries/image.json`:** the fourteen MengTo illustration Skills as option C, plus the responsive-variants reference and its check script. It also lists the Black Forest Labs Skills at a pinned commit for work on the maker's hosted service (D46). *Depends on:* CAT-1.
- **IMG-5. ComfyUI detection and the Comfy MCP card in `mcp-setup`** (D28), shared with video. *Depends on:* TRI-1.

### Stream VID: video (owner: `digital-agency`, the motion designer)

- **VID-1. The Wan stacks, the video fit rule and the CPU-only class.** `stacks/video.json` with its page; the fit rule (largest component times 1.25 plus an activation allowance); the "too slow for generated video" class with option C recommended. *Depends on:* IMG-1 (the shared runtime card and download script). Wording and the large-download question as O1 and O2.
- **VID-2. LTX-2.5 through ComfyUI:** only where ComfyUI is found or the user accepts its install as a shown step; Hugging Face sign-in; the revenue heads-up; not on Mac or AMD. *Depends on:* IMG-5, TRI-2.
- **VID-3. The Apple MLX card (FastMetal-QAD),** as D36 to D42. A project-local Python environment through `uv` (the makers' own install line is `uv pip install -e '.[mlx]'`), the code at a pinned commit, the model files pinned by revision and SHA-256, the stack entries for 5B and 14B, the Mac order of the research (MLX, then a detected ComfyUI, then stable-diffusion.cpp with its warning), the "not yet tested by us" label and the speed test. Figures to re-read at build time, all **claimed** by the makers and none run here: 5B peaks at 9.3 GiB and makes a 5-second 720p clip in about 150 seconds on an M4 Max with 36 GB and about 200 seconds on a 24 GB MacBook Air; 14B peaks at 21.7 GiB and takes about 10 minutes at 480p; the 5B model file is 5.31 GB, with the text encoder and VAE in the same repository. *Accept:* as TRI-2, on Mac fixture sheets (8, 16, 24 and 36 GB); the build confirms or corrects D39 by reading the script's arguments; no pickle file in any pinned folder. *Depends on:* VID-1, TRI-2.
- **VID-4. `entries/video.json`, the HyperFrames card and Blockout's video uses:** HyperFrames pinned from its maker's repository as option C beside Remotion; the motion sources of the research; previs and first-and-last-frame use of Blockout. *Depends on:* CAT-1.

### Stream 3D: the deferred routes of Plan 045 (owner: `agency-3d-production`)

Plan 045 Phase F stands: never reopen all deferred integrations at once. Each step below is one route.

- **3D-0. ADR: amend ADR 0062.** Records D34: which routes reopen, in which order, and what stays deferred. Docs only.
- **3D-1. Route C and the Bundle wiring.** `agency-3d-production` gains `system-specs`, `creative-tech-triage` and `external-skill-catalog`; `entries/3d.json` with `img2threejs` first; the Poly Haven helper `scripts/fetch-polyhaven.mjs` in `threejs-scene-production` (a named User-Agent, a "from Poly Haven" label on every asset) and its `asset-source` entry; Blockout as a pinned checkout with no plugin and no hooks. *Accept:* Plan 045's test matrix still passes; the helper is tested against recorded responses, not the live service; the coding-first rule of D34 is in the evals. *Depends on:* CAT-1, TRI-2, 3D-0.
- **3D-2. Native route A: trellis.cpp.** The runtime card, the maker's original files converted locally through `uv`, the 3D fit rule by peak memory per stage, and the smoke test of D29. *Accept:* as TRI-2, for 3D; `3d-asset-review` receives a generated mesh the same way it receives a coded one. *Depends on:* 3D-1. Large downloads as O2.
- **3D-3. The Python tier:** TripoSR (the one pickle exception of D26), SF3D (Hugging Face sign-in) and TripoSG (NVIDIA with 8 GB or more; it never installs the CUDA toolkit or a compiler and offers trellis.cpp instead; company work uses the BiRefNet cut-out). *Depends on:* 3D-2.
- **3D-4. The Blender Lab MCP card in `mcp-setup`,** opt-in and separate from the 3D designer. No card for the community server. *Depends on:* nothing in this plan; it must not change the 3D designer's contract.
- **Deferred, not planned here:** route B (services), Blender for the 3D designer, the 94 Blender Skills, Hunyuan3D, rigging.

### Stream PRM: `generative-media-prompting` (owner: `digital-agency`, `full`)

- **PRM-1. First cut,** as D43 to D51. A router `SKILL.md`; the principles, prompt expansion, vocabulary, sizes and runtime-flag references; all sixteen mode files; the eight model cards of D48; `scripts/check-params.mjs` with the block and warn rules of D49; a pointer to the hosted recipes (D45); a `promptGuide` field in the image stack entries, and in the video stack entries in whichever of PRM-1 and VID-1 lands second. *Accept:* evals, one per silent failure the research names (a negative prompt sent to a model that ignores it, a wrong frame count for Wan and for LTX, Qwen-Image-Edit without its required flag, an image-to-video prompt that describes the picture again, swapped Wan files, an unsupported size); the checker's block rules tested against the pinned runtime recipes; every number on a card carries its source and read date; the showing rule of D44 is in the evals. *Depends on:* TRI-2, IMG-1.
- **PRM-2. The remaining cards** (about 30 in all, by family), each under the source rule of D50; the LTX card as O11; the catalog entry for the Black Forest Labs Skills (D46) if IMG-4 has not added it. *Depends on:* PRM-1.
- **PRM-3. Refresh the hosted versions named in `image-generation`.** A small docs-and-test pull request of its own.
- **Later, not scheduled:** sound prompt cards (D43), each batch with its own go-ahead.

### Stream UI: `ui-sdk-on-demand` (owner: `frontend-engineering`, `full`)

- **UI-1. Build.** The Skill, the Claude layer for the Artifact route, twelve evals, `entries/frontend.json`, and the pin rows as `candidate` (`@ui-sdk/*` at `0.1.0-beta.20`, source commit `308522b1`). *Accept:* layout gate; evals; no Bundle wiring yet. *Depends on:* PIN-1, CAT-1.
- **UI-2. Release. Not before 2026-12-13.** The eval in a scratch React 19 and Vite app outside the repository passes; the pin moves to `current` with that evidence; then the wiring: two Consultation Map rows (the frontend architect and the accessibility lead) and three library-neutral edits in `frontend-component-design`, `accessibility-audit` and `interactive-prototype-builder`. If a newer beta is out by then, the routine's evidence decides whether to move the candidate, and the 14 days start again.
- **UI-3 (later). A bridge for the `qa-automation` agents.** Not scheduled.

## Release gates

| Gate | Rule | Applies to |
|---|---|---|
| Pin evidence | A pin is `current` only with recorded evidence (what was read or run, by whom, when). A new pin starts as `candidate`. | Every step after PIN-1 |
| Pin age | No `current` before the minimum age (O7: 7 days for stable-diffusion.cpp, 14 days for npm packages). | Runtimes, npm packages |
| UI SDK date | Eval passed and pin aged: no earlier than 2026-12-13. | UI-2 |
| Install proof | The Bundle installs into a scratch workspace with the new Skill and its support files. | Every step that adds or wires a Skill |
| Pilot | A maintainer-run journey on a real machine of the class before any "live" or "works on" claim. Without it the route ships labelled **unverified** for that class (O9); on Macs the MLX video route is also not the marked recommendation until its pilot passes (D40). | TRI-2, SND, IMG, VID, 3D |
| Licence first | No download path without the licence line, the acceptance record and the allowed-source check. | Every stack entry |
| Catalog source | No entry without a source row, a full commit and a pin row. | Every entries file |
| Human review | The legal and compliance Skills fail their evals without the human-review step. | GAP-3, parts of GAP-4 |
| Host claims | A Host behaviour is claimed only after a live probe on that Host. | KEY-1 to KEY-5 |
| Route by route | One reopened 3D route per pull request, each with Plan 045's test matrix. | 3D-1 to 3D-4 |

## Order of work

At most three steps in flight at once. ADR steps are small and may share a wave with a build step of another stream.

| Wave | Steps | Why here |
|---|---|---|
| 1 | PIN-0, CAT-0, KEY-0 | The three decisions everything else names |
| 2 | PIN-1, CAT-1, KEY-1 | The list, the catalog and the keys; CAT-1 delivers item 1 of D16 |
| 3 | TRI-0 with TRI-1, KEY-3, UI-1 | Item 2 of D16; UI-1 early, so it is ready when its date gate opens |
| 4 | TRI-2, GAP-1, PIN-2 | The triage core; item 3 of D16; the routine once there is something to follow |
| 5 | IMG-1, SND-1 with SND-2, GAP-2 | The first stacks; item 4 of D16 |
| 6 | IMG-2, 3D-0 with 3D-1, GAP-3 | The local image route; the first 3D route; item 5 of D16 |
| 7 | VID-1, IMG-4 with IMG-5, PRM-1 | Video needs the shared runtime card; the prompting guide as soon as the first local routes exist |
| 8 | 3D-2, VID-2 with VID-4, KEY-2 with KEY-4 | Heavier local routes |
| 9 | 3D-3, VID-3, CAT-2 | The Python tier, the Mac video card, the catalog everywhere once it has entries worth carrying |
| 10 | TRI-3, KEY-5, PRM-2 | Option B facts, path scoping, the remaining prompt cards |
| 11 | 3D-4 with IMG-3, GAP-4, PRM-3 | The remaining pieces |
| Dated | UI-2, on or after 2026-12-13 | Its release gate (D35) |

Hard dependencies, in one place: PIN-1 before any step that introduces a pin; CAT-1 before any entries file; KEY-1 before KEY-3 to KEY-5; TRI-1 before TRI-2; TRI-2 before every stack; IMG-1 before VID-1; IMG-5 before VID-2; VID-1 before VID-3; PRM-1 before PRM-2; 3D-1 before 3D-2 before 3D-3.

## Risks, said plainly

- **Nothing here has run.** The fit rules and time estimates may be wrong by a wide margin on real machines. The pilots are the first real evidence; the plan should change after the first one.
- **Upstream moves fast.** Several runtimes and Skill repositories are days or weeks old, some with one author. A pin may be gone or superseded by build time. Each step re-reads its pins and says what changed.
- **Size.** About forty-five pull requests. The streams are independent enough to stop after any wave and still leave something whole: after wave 2 the repository has the pin list, the catalog and the keys even if no media work follows.
- **Shared ground with Plan 052.** PIN-2 changes the `agent-factory` Bundle while Plan 052 is in progress there; draft pull request #305 is open on git assumptions. Rebase on what has merged and keep PIN-2 small.
- **Listing cost.** CAT-2 adds one Skill to every Bundle. Plan 050 showed the method; the cost per Bundle must be measured, and model non-invocation stays unverified without a pilot.
- **Licences and regions.** D22 and D23 put the choice with the user. A wrong licence line or a wrong region rule in a stack entry is the repository's error, so each entry's licence is read from the source again at build time.
- **Consent drift.** The triage asks several things (use, region, option, large download, machine-wide install, licence). O2 adds one more for large downloads. The asking reference should be tested as one journey, not question by question.
- **The reports age.** They are in the repository now, but they are records of three days in November. A build step that reads a pin, a size or a licence from them must read it again upstream.

## Not in scope

- Building anything in this pull request. It adds this plan and the research reports; no Skill, no registry file and no test.
- Route B for 3D, Blender for the 3D designer, the Blender Skills, Hunyuan3D, rigging, WanGP, Phosphene (D42), LTX-2.5 on Macs, and the models the research dropped.
- Codex projection work (D14).
- New Hosts, and any change to the installer or the lockfile.
- Installing ComfyUI, CUDA toolkits or compilers for the user.
- A Hugging Face MCP or an `mcp-setup` card for Hugging Face (D24).
- The GAP-5 backlog.

## Start here (next session)

1. Read the Status paragraph and the Log from the 2026-12-04 entries onward; the Log is the record. Fetch `origin/dev` and check open pull requests before starting anything.
2. Pilots owed. Each run needs the maintainer's go-ahead for that exact run; one run at a time; 60 minutes at most per pilot run (downloads and setup do not count). The shorter caps that D29 and D41 set for the smoke tests and the Mac speed test stay as written.
   - `video.a.wan22-ti2v-5b.comfy` on a real 8 GB NVIDIA card. A pass lifts its `untested` mark. Every pilot figure so far was measured on a 16 GB card held to an 8 GB budget, on one ComfyUI build (commit `5f0c464`); older versions within the floor are untested.
   - The stable-diffusion.cpp lane keeps 832x480 on 8 GB; a segmented fit is a second pull request, only after a capped pilot passes. The cause of Pilot B's overshoot above its `--max-vram` budget is unverified, and so is the reason for the sampling level of ComfyUI run 3. The hand-over of 2026-12-05 suggests one optional run with `--disable-prefetch` (that suggestion is not in the Log).
   - The 3D pilots: TripoSR ran from 2026-12-06 to 2026-12-10 (Log). The Skill's own path at grid 256 has since run twice (runs 20 and 21, Log). Still owed for it: a real 8 GB card. Then TripoSG: a paper plan for its pilot exists outside the repository; the Skill needed the fix for Windows CUDA builds without cmake (Log 2026-12-10) and the maker's run settings with a working `prepare_image` call (Log 2026-12-11) first. The pilot's licences are accepted and its model files fetched; its first setup stopped on a gzip length check, fixed in Log 2026-12-11 ("A gzip answer's length no longer stops a pinned fetch"), its second in the diso build on another Visual Studio, fixed in Log 2026-12-11 ("A Windows setuptools build uses the compiler the Skill bound"), and its third at the link step without rc.exe, fixed in Log 2026-12-11 ("A Windows setuptools build gets the Windows SDK tool folder"). TripoSG with a compile step (`3d.a.triposg`): its pilot is done (Log 2026-12-11, "TripoSG pilot"): setup 6 passed, two runs through the Skill and two SIMULATED 8 GB hand runs; one `pilots` line for nvidia-16gb, the entry `untested` with a fit note and its "recommended" mark kept. Still owed for it: a real 8 GB card, Linux and the cu130 lock. TripoSG without a compile step (`3d.a.triposg-nocompile`): its pilot is done (Log 2026-12-11, "TripoSG without a compile step pilot"): setup passed (wheels only, no build, with a C compiler on PATH), two runs through the Skill and two SIMULATED 8 GB (a 16 GB card held to an 8 GB budget) hand runs, not run on a real 8 GB card and not shown to fit 8 GB; one `pilots` line for nvidia-16gb, the entry `untested` with a fit note and its "recommended" mark kept; the three open runtime questions settled by run 1 and run 2 exiting 0 with "mesh written". Still owed for it: a real 8 GB card, Linux, the cu130 lock and a setup on a machine with no compiler in reach. The order is now in the card: no-compile first on Windows, compile first on Linux; macOS has no TripoSG way (both need an NVIDIA CUDA card, and the locks are for Windows and Linux only).
   - Kandinsky ImageSR 2.0 is a candidate, offered to NVIDIA cards of 12 GB and more on ComfyUI 0.47.0 or newer, on the maintainer's ruling of 2026-12-10. Still owed: a pilot on a 12 GB card and a photo test with a picture whose rights are clear (Log 2026-12-07 to 2026-12-10, "Open").
   - BiRefNet v2 (four files) and v1 are candidates in the ComfyUI lane for background removal, on ComfyUI 0.48.0 or newer (Log 2026-12-11, "BiRefNet v1 and v2 helpers in the ComfyUI lane"). One pilot ran on 2026-12-11 (Log, "ComfyUI-lane background-removal pilot"): the general, light and v1 files on one machine with a 16 GB NVIDIA card, on the maintainer's running ComfyUI 0.48.2, which is not a clean install; the maintainer judged each output OK. Still owed: a clean install, the 0.48.0 floor itself, the large-photo and camouflage files, and another card.
   - WeVisOne-VL 2B INT8 and 4B INT8 are candidates in the ComfyUI lane, as a prompt-driven helper that cuts out only what the user names, on ComfyUI 0.45.0 or newer (Log 2026-12-11, "WeVisOne-VL as a prompt-driven background-removal helper in the ComfyUI lane"). BiRefNet stays the pick for plain background removal; the lookup prints WeVisOne on a line of its own. The 2B file ran in the same pilot (one machine, ComfyUI 0.48.2, not a clean install; judged OK); the user's words go in the outer node's query box. Still owed: a clean install, the 0.45.0 floor itself, the 4B file, and another card; ask the user what to cut out before the workflow runs.
   - RMBG-3.0 INT8 ConvRot (`image.helper.rmbg-3-int8`) is a candidate alternative in the ComfyUI lane for personal projects only on ComfyUI 0.46.0 or newer; by the fit heuristic (about 16.84 GiB) it shows among the test machines on `nvidia-24`, `apple-silicon-32` and `apple-silicon-64` (Log 2026-12-11, "RMBG-3.0 as a personal-only ComfyUI background-removal alternative"). Never the default pick; its one non-commercial licence, `CC BY-NC 4.0`, must be shown and accepted before use, and company projects are refused. Its VAE file is under Apache-2.0 and needs no acceptance (Log 2026-12-11, "RMBG-3.0's VAE under Apache-2.0"). Still owed: the pilot, with its own go-ahead. No machine at hand is admitted by the heuristic (the machines at hand have 16 GB class cards, below the helper's own figure of about 16.84 GiB), so the pilot is open without a place.
   - Depth Anything 3 (Mono-Large, Base, Small and Metric-Large) are candidates for a new helper task, depth estimation, in the ComfyUI lane on ComfyUI 0.25.0 or newer (Log 2026-12-11, "Depth estimation in the ComfyUI lane: Depth Anything 3"). Still owed: a pilot, with its own go-ahead. Marigold V2 is the next depth slice.
   - `image.a.moss-image` and `image.a.qwen-image-21` are `untested`. The hand-over of 2026-12-05 says no run has been asked for (not in the Log).
3. Build slices still open.
   - PRM-2, further batches. The next rows in the research's order (SD3.5 and the FLUX rows) are gated: read D50 and ask the maintainer how those listings are to be read. LingBot-Video is left for a video card of its own.
   - MiniMax H3 video: the base entry `video.a.minimax-h3.comfy` is built as an untested static alternative (Log 2026-12-06, "MiniMax H3 base in ComfyUI"). Three single runs on one 16 GB card: 864x480 and 1344x768 at 20 steps, and 1344x768 with the turbo LoRA (Log 2026-12-10), and simulations on that card held to an 8 GB budget (Log 2026-12-10, C4). The card floor (D-5) is ruled: 8 GiB on simulation (the maintainer's "Option B", 2026-12-10; Log 2026-12-10, C4). The offer status (D-6) stays as decided, an untested alternative with no mark; what stays open is when it leaves `untested`, which needs a run on a real card of each class. Still open: a real 8 GB card (none available to this project), the 64 GB system-memory simulation (the maintainer's own step), a first run with the files read from disk, any other card, older ComfyUI versions and image to video. pi-H3, its custom node pack and a second ComfyUI copy are not pursued (the maintainer's "Turbo only", 2026-12-10).
   - Company-use rechecks, done (Log 2026-12-06, "Fetch rechecks company use on every stack" and "Convert rechecks company use outside the Python tier"): #332 closed the gap in fetch, across stacks; #333 closed the same gap in conversion outside the Python tier (option A 3D entries). The shared gate (`companyUseProblem`, `lib.mjs`) keeps the `offerForCompany` exception for a static alternative such as Qwen-Image 2.1. The Python tier has its own check (`pythonConsentProblem`). A record edited while a conversion runs is not re-read; that stays declined (#333).
   - Follow-up tests recorded in the Log, not built: MiniMax H3 under the 8 GB budget with the files read from disk (disk-cold) and with image to video, and with the 4-step turbo LoRA; a sampling test of Wan 2.2 A14B and the 1.3B model, which keep the Wan page's flags marked unverified (Log 2026-12-07 and 2026-12-10).
   - Done (Log 2026-12-11, "TripoSG runs with the maker's settings"): the TripoSR runner's cut-out message now says where the cut-out has run, together with the TripoSG runner change, as the maintainer ruled on 2026-12-10. TripoSR's runner hash changed with it, so a recorded TripoSR setup is out of date and needs a new setup before its next run.
   - Follow-ups from the TripoSG runner read (Log 2026-12-11), not built: a guard or a clear message for a cut-out that fails the maker's 1% transparency check (the Skill passes no background-removal network); the same read against the makers' sources for the other Python runners that have never run (SF3D and the rest) before any pilot of theirs.
   - The SF3D runner read asked for above is done (Log 2026-12-11, "SF3D run script read"). The six differences of the SF3D run script from the maker's settings (crop, background removal, texture size, autocast, normals, config and weight loading) wait for the maintainer's choice before the entry can leave its hold (Log 2026-12-11).
   - FastMetal has no hash-locked install path yet; VID-3 is held on it. Two review points of VID-3 were declined and left open: the fetch fit check ignores the licence and disk filters (it refuses more, never less), and two stable-diffusion.cpp labels could share one route id, to fix before FastMetal is offered.
   - ComfyUI image entries: part 1 (validation, the staged fit, the option card) is merged (PR #364; Log 2026-12-11, "ComfyUI image entries, part 1"); part 2 (licence acceptance for entries, licences scoped to one file, one acceptance check for fetch and convert) is PR #368 (Log 2026-12-11, "ComfyUI image entries, part 2"). The first real entry, Z-Image Turbo, is built on a branch on top of it (Log 2026-12-11, "Z-Image Turbo as a ComfyUI image entry"); MOSS Image, Qwen-Image 2.1, Ideogram 4.6 and FLUX.3 klein follow, in that order.
   - KEY-5 may take further batches; batch 3 found no other Skill that qualified.
   - UI-2: release no earlier than 2026-12-13, and only after a real-install eval passes and the pin has aged 14 days (D35). PIN-3 is optional.
4. Held or kept out. Held: SF3D (the open_clip ruling of 2026-12-03; its second built package, uv_unwrapper, is a question with the maintainer), the TRELLIS.2 ONNX build and Real-ESRGAN-ncnn-vulkan (both by the maintainer's decision), plus Phonon 2.5 (held until the runtime can load it). Kept out by the maintainer's decision: MiniMax H3 Image, WanGP, and Kandinsky 6.0 VSR 2.0, the maker's video upscaler (the ruling of 2026-12-10, Log "The VSR skip": the Comfy Registry flagged two versions and the loaders at the pin still call `torch.load` without `weights_only=True`; it is looked at again when the maker fixes the loaders). FastMetal and mflux stay "not yet tested by us": nothing has run on a Mac. No Apple-silicon Mac is at hand to run them (this last sentence is from the hand-over of 2026-12-05, not in the Log).
5. Follow "How every step runs": new pins start as `candidate`, and every fit, size and speed figure is a heuristic until a pilot has measured it. The only measured figures so far are those of the low-VRAM video pilots, on a 16 GB card held to an 8 GB budget, the stable-diffusion.cpp Wan runs, the MiniMax H3 runs and simulations (the simulations held to an 8 GB budget), the TripoSR pilot runs (two held to an 8 GB budget), the TripoSG pilot runs with and without a compile step (two each held to an 8 GB budget) and the Kandinsky ImageSR pilot; each series used a 16 GB card.

## Log

- **2026-11-29.** Plan written from the research threads. Base `55bbb700` (#304). No file outside `plans/` changed; no test was run for this pull request beyond a hand check of its links and its index entry.
- **2026-11-29, later.** The maintainer answered the open decisions: O1 to O4, O7, O8, O10 and O11 settled as recommended; O5 and O6 go to an interview; O9 is owed before TRI-2. The research reports were added under `docs/research/2026-11-skill-gap/` in the same pull request (O8).
- **2026-11-29, evening.** The interview on the Mac video card and the prompting guide ended after two rounds; the maintainer took every recommendation and confirmed. Recorded as D36 to D51; O5 and O6 are settled, O9 by its default. VID-3, PRM-1 and PRM-2 are no longer gated and have their place in the order of work. The facts about FastMetal in VID-3 were read from the makers' pages that day and are **claimed**, not run.
- **2026-11-29, night. Milestone 1 built.** Base `c712e045` (#307). Ten steps on the branch `plan-053/m1-foundations`, one pull request to `dev` by the maintainer's instruction of that day (five teams in parallel, one pull request per milestone, in place of "at most three steps in flight" and one pull request per step): PIN-0 (ADR 0085), PIN-1, CAT-0 (ADR 0086), CAT-1, KEY-0 (ADR 0087), KEY-1, TRI-0 (ADR 0088), TRI-1, 3D-0 (ADR 0089) and GAP-1. TRI-0, TRI-1, 3D-0 and GAP-1 were pulled forward from later waves because nothing they depend on was missing. The registry has 222 Skills. Gate on the merged branch: typecheck, the addon matrix (317 tests) and `hostlib:verify` passed; the full suite ran twice with 15,690 passed and the same 7 failed, of which 2 came from this work and are fixed (no provenance record for the two new Skills; the pinned `agent-factory` list in `cli-e2e`), 4 are 30-second timeouts that pass when their files run alone, and 1 (`claude-launcher.test.ts:287`) fails in any checkout under `.claude/worktrees`. The suite was not run a third time after the two fixes; the seven affected files were (281 passed). The five unrelated failures were not compared with a run on an untouched `dev`. **Unverified:** every live Host behaviour of the new keys; every fetch, pick and eval of the catalog (no model ran them); the macOS and Linux probes of `system-specs` outside fixtures (the Windows probe returned sensible schema-4 fields on one NVIDIA machine); all 13 catalog pins are `current` on evidence recorded by the team that pinned them. The staleness rule of PIN-1 turns `tests/tested-pins.test.ts` red after 2027-01-05 unless the list is reviewed.
- **2026-11-30. Milestone 2 built.** Base: milestone 1 (`plan-053/m1-foundations`, #308). The branch `plan-053/m2-core` holds eighteen steps for one pull request stacked on #308, by the same instruction as milestone 1:
  - **The steps:** PIN-2 (`workflow-follow-pins`), IMG-5 (the Comfy MCP card), 3D-4 (the Blender Lab MCP card), PRM-3, GAP-2 (`slo-error-budget-setup`), GAP-3 (`compliance-control-evidence-mapping`), GAP-4a (`market-sizing-tam-sam-som`), GAP-4b (`contract-clause-review`), GAP-4c (`oss-license-compliance-audit`), UI-1 (`ui-sdk-on-demand`, build only, no Bundle until UI-2), IMG-4, VID-4, TRI-2 (`creative-tech-triage` with the sound stack), SND-2, KEY-2, KEY-3 (`release-preflight`), KEY-4 (`pr-context-review`) and CAT-2 (the catalog in all 37 Bundles).
  - **GAP-4d** was decided as a catalog entry only (`entries/research.json`), with no Skill.
  - **Counts:** the registry has 232 Skills (160 domain, 72 workflow); `full` lists 216; `registry/tested-pins.json` has 66 rows (46 `current`, 20 `candidate`).
  - **Gate,** on the branch with Team TRI's role-guard fix `9c1fbdfe` merged:
    - typecheck passed.
    - The full suite had 16,195 passed, 236 skipped and 9 failed in 8 files. Seven files failed on 30- and 60-second timeouts or on a temporary folder that would not delete: three `agent-factory` package tests, `agent-factory-coordinator-lifecycle`, `contract-check`, `session-guard-scope` and `session-report-package`. All seven passed when run alone with the suite's timeouts. The eighth, `claude-launcher.test.ts:287`, fails in any checkout under `.claude/worktrees`.
    - The addon matrix (`AGENTS_CI_FULL=1`, 317 tests), `hostlib:verify`, `tested-pins.mjs --check` and the repository check all passed.
  - **The maintainer's decision of 2026-11-30:** D26 stays, with no pickle exception for Rakkase. Rakkase becomes a card and candidate pins, not offered, and lands with SND-1.
  - **Correction to SND-2 (line 209):** at the pinned commit, `music-skill` holds two GPL-3.0-or-later files, not one. The catalog entry says so; line 209 is left as written.
  - **KEY-5:** a first batch (`terraform-test-patterns` and `react-best-practices`) was tried and reverted after the cross-host review found that both picks fail the selection rule. On 2026-11-30 the maintainer chose wider globs: a Skill's globs must cover every file family its own text names, and the Skill's meaning does not change. The gap that remains is written down: a model-only scoped Skill in a session with no matching file. The batch lands with milestone 3; no KEY-5 change is in this milestone.
  - **Unverified:**
    - Every live Host behaviour: the keys on Claude, Cline and Antigravity, the companion rules, and whether Claude's permission matcher accepts the `node` pre-approvals.
    - No model has run any new Skill or eval.
    - No model or runtime was downloaded or run, so every fit, speed and size figure is a heuristic, unverified per machine class.
    - The pilots are the maintainer's.
- **2026-11-30. Milestone 3 built.** Base: milestone 2 (`plan-053/m2-core`, #309). The branch `plan-053/m3-stacks` is for one pull request to `dev`; #309 was merged into `dev` the same morning, so it applies directly.
  - **The steps, and what each adds:**
    - **SND-1:** three speech-recognition entries in the sound stack (Phonon-2, Parakeet-TDT 0.6B v3, Qwen3-ASR 0.6B), the voice-isolator card and the Rakkase card, with eight `candidate` pin rows.
    - **IMG-1:** the stable-diffusion.cpp runtime card (`master-1117-0d71f96`) and the image stack, with Z-Image Turbo for images and FLUX.2 klein 4B for edits. It adds the image fit rule with the new verdict `fits-offload`, the Q4 floor on processors, and 12 `candidate` pin rows.
    - **IMG-2:** the "generated (local)" rung in `image-creation` and `image-generation`, with the same go-ahead, the same cap of two regenerations and the same provenance record as the hosted rung. `image-check.mjs` checks the local records.
    - **3D-1:** `agency-3d-production` gains `system-specs` and `creative-tech-triage`. It also adds `entries/3d.json` (`img2threejs` first, Blockout, Poly Haven as an asset source), the Poly Haven helper in `threejs-scene-production`, and two `candidate` pin rows.
    - **KEY-5:** one Skill, `terraform-test-patterns`, path-scoped.
    - **Download script hardening:** the shared `fetch-stack.mjs`, detailed below.
    - **Also merged:** the `transcription` need (speech to text) in the triage, and `release-preflight` setting `process.exitCode` instead of exiting after a write.
    - **Moved:** PRM-1 goes to milestone 4 with VID-1 and 3D-2.
  - **Counts:** still 232 Skills, and `full` lists 216. `registry/tested-pins.json` has 88 rows: 46 `current` and 42 `candidate`.
  - **Rakkase:** it is a card with candidate pins, not offered: its model set holds a pickle file, and the maintainer kept D26 on 2026-11-30. The gap this leaves: music with vocals on NVIDIA cards with 4 to 7.9 GB falls back to the processor.
  - **ACE-Step rename:** the ACE-Step model repository moved from `ACE-Step/Ace-Step1.5` to `ACE-Music/Ace-Step1.5`, and the sound stack's maker name follows it.
  - **KEY-5 closed** under the maintainer's wider-globs rule of 2026-11-30: a Skill's globs cover every file family its own text names.
    - `terraform-test-patterns` is scoped.
    - `react-best-practices` stays unscoped, because honest globs would match nearly every frontend file.
    - ADR 0087 records the rule, the accepted cost (the CI globs load the Skill on any CI workflow edit) and the gap: a model-only scoped Skill cannot be reached in a session with no matching file.
  - **The hardening of `fetch-stack.mjs`:**
    - Runtime archives are listed before unpacking. A link inside the build folder is allowed, and every other risky member refuses the whole archive.
    - Exit code 4 means a stop after writing; exit 2 still means nothing was written.
    - `--replace-mismatched` replaces a damaged cached file; without it the run stops.
    - The 20 GB go-ahead counts what the project already holds plus this run.
    - Needs are fitted most-constrained first.
    - The script also covers the five findings named in #309. Its 13 review fixes were not reviewed a second time.
  - **IMG-2 on the way:** its first version cut about 25 rule sentences to fit the layout limit, and two tests outside its own set failed. Both Skills were rebuilt from the milestone 2 text with the local rung added.
  - **Gate,** on `2e3a42e5`:
    - typecheck passed.
    - The full suite had 16,248 passed, 236 skipped and 11 failed in 10 files. Nine failed on timeouts or a busy temporary folder under load, and each passed alone (213 tests). The tenth, `claude-launcher.test.ts:287`, fails in any checkout under `.claude/worktrees`.
    - The addon matrix (317 tests), `hostlib:verify`, `tested-pins.mjs --check` and the repository check passed.
    - The triage printed options A to D for the sound and image stacks on a fixture sheet.
  - **Unverified:**
    - No model, runtime or archive was downloaded, listed or run, so every fit, size, speed and "works" figure is a heuristic, unverified per machine class.
    - The real runtime archives have not been through the new listing.
    - The live Poly Haven API was not called; the fixtures follow the documented shape.
    - No `img2threejs` run: its runbook calls a script that does not exist at the pin.
    - Every live Host behaviour of path scoping.
    - The pilots are the maintainer's.
- **2026-11-30. Milestone 4 built.** Base: milestone 3 (`plan-053/m3-stacks`, #310). The branch `plan-053/m4-video-3d-prompting` is for one pull request stacked on #310.
  - **The steps:**
    - **VID-1:** the Wan video stack, the video fit rule (`fit-video.mjs`) and the "too slow for generated video" class. Every video job carries its frame count and frame rate from the maker's configs.
    - **3D-2:** route A for 3D. It adds the trellis.cpp runtime card, `stacks/3d.json`, `fit-3d.mjs` and the local conversion step `convert-stack.mjs`. The conversion go-ahead is the sixth of the seven steps of the consent journey.
    - **PRM-1:** the Skill `generative-media-prompting`, with the parameter checker.
    - **PRM-2 batch 1:** the Chroma, ERNIE-Image and LongCat-Image cards.
    - **The parameter checker** now covers Wan 2.2 TI2V-5B.
  - **Shared script changes:**
    - several maker repositories per stack entry, each with its own licence;
    - the per-modality fit registry, `fit-registry.mjs`;
    - per-repository folders for multi-maker entries, with target collisions refused;
    - the coding-first rule for the recommendation, gated by `codingFirst` in the stack data.
  - **Counts:** 233 Skills (161 domain), and `full` lists 217. `registry/tested-pins.json` has 155 rows: 46 `current` and 109 `candidate`.
  - **The maintainer's decision of 2026-11-30:** the pause point for the weekly Claude limit moved to 90%.
  - **The archive listing's review history:**
    - Four rounds, with 5, 13, 10 and 10 findings, each fixed. The last fixes were not reviewed again, and no real archive has ever been listed.
    - Team TRI proposes pinning a digest of each archive's member list (and its link members) at pin time. That needs a one-time read of the 19 runtime archives, about 2.4 GB.
  - **The 8 GB video job:** on 8 GB cards, the marked video option uses Wan 2.2 TI2V-5B at 832×480, below the sizes the maker supports. The option card says so; at 1280×704 nothing fits 8 GB under the current rule.
  - **Gate,** on `8b035343`, the merge of 3D-2:
    - typecheck passed.
    - The full suite had 16,390 passed, 236 skipped and 10 failed in 9 files. Eight failed on timeouts or a busy temporary folder under load and passed alone, though `session-guard-scope` needed a second run. The ninth, `claude-launcher.test.ts:287`, fails in any checkout under `.claude/worktrees`.
    - The addon matrix (317 tests), `hostlib:verify`, `tested-pins.mjs --check` (155) and the repository check passed.
  - **On `0cb0642e`,** after Team GAP's consent-journey fix:
    - layout, skill-check and the ratchet passed, with all 454 script cases.
    - The four stack pages are current.
    - The triage printed its options for sound, image, video and 3D on a fixture sheet.
    - The parameter checker gave 9 video jobs with no block.
  - **Unverified:**
    - No model, runtime, archive, uv environment or conversion was downloaded or run, so every fit, size, time, memory and disk figure is a heuristic, unverified per machine class.
    - The 3D q8 and q4 sizes come from a third party's published files.
    - The Windows venv launcher under the tree kill.
    - Every live Host behaviour.
    - No model has run a prompt from the prompting guide.
    - The pilots are the maintainer's.
- **2026-12-01. Follow-ups after milestones 1 to 4** (#308 to #313 merged). The branch `plan-053/followup-reviews-sound-prm2` is cut from `dev` at `57453463`, for one pull request.
  - **The pieces:**
    - **Sound refresh:** Qwen3-ASR 1.7B with `goodFitOnly`. Phonon 2.5 is held until the runtime can load it, and the Parakeet source is unchanged.
    - **Archive-listing fixes:** after two Codex reviews (8 findings, 7 fixed; then 5 on the link resolver, all fixed), and a break-and-watch of 15 pieces.
    - **Conversion-script fixes:** 6 Codex findings declined in full, plus the PATH half of a seventh; the rest fixed.
    - **Checker and PRM-2 batch 2:** the TI2V-5B checker review fixes, and PRM-2 batch 2 (Qwen-Image 2.1 with Turbo, Qwen-Image-Layered).
    - **Dictated wording:** the `goodFitOnly` skip note reads "it is offered only where it fits well, and here it would run slowly".
  - **The maintainer's decisions:**
    - Phonon-2 keeps company use, with a printed licence note ("Keep with a note").
    - The stop point for Claude's weekly limit is now 95%.
  - **Counts:** 233 Skills, and `full` lists 217. `registry/tested-pins.json` has 157 rows.
  - **Integration:** batch 2 failed `npm run typecheck` (TS7053 in its test file), although it was reported clean. The integrator made a typing-only fix.
  - **Gate:**
    - The addon matrix, `hostlib:verify`, `tested-pins.mjs --check` (157), the repository check, 505 script cases and four current stack pages passed.
    - The full suite had 16,580 passed and 10 failed in 8 files: seven on load, each passing alone (374 tests), and the known `claude-launcher.test.ts:287`.
    - Typecheck passes after the fix.
  - **Unverified:**
    - No real archive was listed, and no uv, Python or conversion ran.
    - A backslash in an archive member name now refuses the archive.
    - The existing-folder scan refuses above 10,000 entries.
    - Every live Host behaviour.
    - The pilots are the maintainer's.
- **2026-12-01. TRI-3 done** (option B facts). The branch `plan-053/tri-3-option-b-facts` is cut from `dev` at `d7a6d58c` (#314 and #315 merged).
  - **What it adds:**
    - a dated provider cost table in `mcp-setup/references/media-providers.md`: ElevenLabs, Fish Audio, Kie, Higgsfield, Kling and Comfy Cloud, with the image services as a pointer;
    - the figures in the sound, image and video stacks;
    - option B showing a balance the lead supplies (`--balance`, stdout only, refused with `--out`);
    - one balance reader, for ElevenLabs only, with its request and key variable pinned in code.
  - **What it leaves out, because it was not read:**
    - Kling's consumer plans;
    - Higgsfield's credits per video;
    - balance endpoints for Fish and Kie.
  - **Prices:** every price was read on 2026-12-01 from the provider's own page.
  - **Review:** Codex (gpt-6.2-astra, read-only, high), 8 findings: 7 fixed, 1 declined. The last commit, which pins the key variable, had no separate review.
  - **Gate:** typecheck, the addon matrix, `hostlib:verify`, `tested-pins.mjs --check` (157) and the repository check passed. The triage cases passed on Windows and in WSL (516 each), and the four pages are current. The full suite had 16,591 passed and 7 failed, all known: six on load, each passing alone, and `claude-launcher.test.ts:287`.
  - **Unverified:** no live balance was read and no live call was made. Every live Host behaviour.
- **2026-12-01. IMG-3 and KEY-5 batch 2 done.** The branch `plan-053/img-3-mflux-helpers` is stacked on #316 (TRI-3).
  - **IMG-3:**
    - the mflux runtime card (0.24.0, wheel pinned by SHA-256) and two mflux image entries for Apple silicon, both held;
    - the helper card (`references/helpers.md`), and a held status for entries and helper records;
    - 17 new `candidate` pin rows, for 174 rows in all.
  - **Why the mflux entries are held:** they are fully pinned, but there is no way yet to choose mflux in the A-to-D flow, and no mflux smoke command; that is a follow-up slice. Real-ESRGAN-ncnn-vulkan and SeedVR2 are held too.
  - **KEY-5 batch 2:** `terraform-style-guide` and `maestro-mobile-testing` are path-scoped. `postgres-best-practices` was dropped after the review, and 19 others are left out.
  - **The maintainer's decisions of 2026-12-01:**
    - Real-ESRGAN: "Keep it held".
    - The tokenizer read: "Allow the read". The three files (19,304 bytes) were read anonymously, and nothing was run.
    - The prompting cards: "Allow an index file". It is not built yet; it is Team KEY's next job.
  - **At integration,** 4 prompting tests failed because the mflux entries had no `promptGuide`. Team PIN fixed it.
  - **Gate:** typecheck, the addon matrix, `hostlib:verify`, `tested-pins.mjs --check` (174) and the repository check passed. The triage cases passed on Windows and in WSL (523 each), and the four pages are current. The full suite had 16,595 passed and 9 failed, all known: seven on load, each passing alone, and `claude-launcher.test.ts:287`.
  - **Unverified:** nothing was installed or run, and no Mac ran anything. Whether any Host holds a scoped Skill back from its start-of-session listing.

- **2026-12-01. VID-2 lane A.** The ComfyUI route for synced audio uses five gated maker files and the native two-stage templates. Pins are candidates and the bounded smoke test is unverified. D33 now also calls for a stable-diffusion.cpp fallback in a separate slice.

- **2026-12-02. VID-2 and the upscalers, one PR.** Team PIN integrated Team TRI's LTX-2.5 work (`872d5f31` and `ae1ba0fa`, both lanes) with the helper card's upscalers.
  - **ComfyUI core has no version pin** by the maintainer's decision of 2026-12-02: "Remove the ComfyUI pin as an exception. This project is a highly active project and tested each commit." The tested-pins row `comfyui-core` is an unpinned exception (date, reason, accepted risk that a core update may break a custom node), allowed for that row only; ADR 0085 records the amendment. Custom nodes, workflow templates and model files stay pinned. Feature needs are floors: ComfyUI version 0.28.0 or newer for built-in SeedVR2, version 0.47.0 or newer (Comfy Kitchen 0.2.42) for Kandinsky; no source gives a floor for LTX-2.5.
  - **Upscalers:** SeedVR2 from `Comfy-Org/SeedVR2` in both lanes (ComfyUI first; stable-diffusion.cpp at `0d71f963` calls its support experimental, graphics builds only); Kandinsky ImageSR 2.0 INT8 ConvRot offered in the ComfyUI lane; Real-ESRGAN-ncnn-vulkan held (no listed archive hashes), by the maintainer's "Keep it held".
  - **What went wrong:** a worker read the bytes of three small Kandinsky config files to hash them, without permission; briefs now forbid it and the rows are kept. Codex ran out of its 5-hour window several times; Gemini on Antigravity took over builds and fixes.
  - **Gate:** the full suite, the addon matrix, `hostlib:verify` and repo-doctor ran on `4b6a3402`; after the `ae1ba0fa` merge and the review fixes, typecheck, every triage case file (562, Windows and WSL), the focused vitest files, `tested-pins --check` and the four page checks ran on the PR tip.
  - **Unverified:** nothing was downloaded, installed or run; no minimum ComfyUI core version is established for LTX-2.5; every fit and speed figure is a heuristic.

- **2026-12-03. The mflux choice flow (IMG-3 follow-up).** Team FLOW, stacked on #318.
  - **Mechanism:** the existing option A `alternative` loop now yields a recorded choice: card A lists `alternatives` (route id and picks), a follow-up question is asked after an A pick, the answer is recorded as `route` (a runtime id; "Default" records `route: null`), and `fetch-stack.mjs` refuses an entry marked `alternative` that the record does not name. VID-3 can use the same loop.
  - **mflux:** both entries are offered as the second way to run option A on Apple silicon where they fit by the heuristic: FLUX.2 klein 4B from 32 GB, Z-Image Turbo from 64 GB, never on 16 GB. A fetch of an Apple-only runtime needs `--sheet`. Smoke commands and the model folder follow mflux's documentation at `v.0.24.0` (commit `8a7fd0a4`). Pins stay candidates.
  - **Refusals:** fetch refusals no longer print internal ids (D20 to D26, O2) and name the model, not its entry id.
  - **Review:** Codex (gpt-6.2-sol, read-only, medium, cross-host from the Gemini builder), 8 findings: 4 fixed, 4 declined. The LTX-2.5 stable-diffusion.cpp entry is shown as an alternative when ComfyUI is found, but the fetch gate does not cover it yet (left for VID-3).
  - **Unverified:** nothing was installed or run, and no Mac ran anything; whether the pinned files alone load in mflux offline is unknown.

- **2026-12-03. VID-3, the Mac video card (FastMetal-QAD), held.** Team FLOW, in the same pull request as the mflux choice flow. #318 and #319 were merged first, and `dev` (`24bc1536`) was merged in, so the pull request applies to `dev` directly.
  - **Mac order as data:** the video stack's `routeOrder` puts FastMetal first on Apple silicon, then a detected ComfyUI, then stable-diffusion.cpp with its labels. One function in `lib.mjs` reads it; the ComfyUI alternatives and the fetch gate both use it. This closes the LTX-2.5 gap left by the mflux flow: fetch refuses the stable-diffusion.cpp entry when ComfyUI is found and the user did not choose it, and without `--sheet` it refuses an entry that could be a second way. An entry may name its own `route` (default: its runtime id), so old records stay valid.
  - **FastMetal:** the runtime card, and two entries (5B, and 14B as "Best quality on Apple silicon (larger download, not yet tested by us)"), both `untested: true`, so the recommendation stays on C (D40). The fit rule checks the makers' peak memory against the Apple share of memory. Every model root is passed, the run is offline (`HF_HUB_OFFLINE` and `TRANSFORMERS_OFFLINE`), the decoder is always `wan-vae` (the makers' figures were measured with TAEHV, a pickle file), the 14B uses the root DiT only, and the clip is 81 frames ("about 3 seconds"). The validator allows only listed run flags as plain pairs. Fast mode is offered through the one-repository RIFE exception (D23). Pins are candidates: 37 new `tested-pins` rows (the FastVideo wheel and the 36 FastMetal file rows), 238 in all. The 14B needs the large-download go-ahead.
  - **The install question (O5 read):** importing the two scripts loads all of FastVideo, about 62 PyPI packages for Python 3.12 on macOS arm64, all with wheels and SHA-256 values in PyPI's listing (about 272 MB). But the scripts and FastVideo's source have only git ids, and whether the hashed FastVideo 0.2.1 wheel holds the MLX modules is unverified. **Both entries stay held: no hash-locked install path.** Python 3.12 is used only if present; ffmpeg is never installed by us.
  - **Review:** Claude Sonnet 5.5, native worker, read-only, cross-vendor from the Gemini builder, not cross-host from the lead. 7 findings: 5 fixed, each with a red test first (run-argument bypasses, `record.needs` trusted as given, the RIFE exception keyed on the fit and not the runtime, two documentation points, weak test patterns); 2 declined and left open: the fetch fit check ignores the licence and disk filters (it refuses more, never less), and two stable-diffusion.cpp labels could share one route id (not reachable today; to fix before FastMetal is offered).
  - **Gate:** the full suite on `d90c354c`, run while other teams' builds and tests were running on the machine, had 16,554 passed and 78 failed in 18 files, with two vitest worker timeouts. One failure was a real miss: `tests/tested-pins.test.ts` found no pin rows for the FastMetal files, which `tested-pins.mjs --check` does not test. It is fixed by the 37 rows above. Each of the other files passed when run alone with the suite's timeouts (30 s), except the known `claude-launcher.test.ts:287` case. Typecheck, every triage case file (Windows and WSL), the triage, prompting and skill-layout vitest files, `hostlib:verify`, repo-doctor, `tested-pins --check` and the four page checks passed on the tip.
  - **Unverified:** nothing was downloaded, installed or run, and nothing ran on a Mac. Every fit, size and speed figure is the makers' claim or a heuristic.

- **2026-12-03. KEY-5 batch 3 done.** Base: `dev` at `5be99473`.
  - **One Skill path-scoped:** `ci-cd-pipeline-automation`. Its globs are the GitHub Actions workflow files and GitLab CI's default `.gitlab-ci.yml` at the root, plus Dockerfiles (`Dockerfile`, `Dockerfile.*`, `*.Dockerfile`) at the root or in any folder. Frontmatter only; the body is byte-identical. ADR 0087 gains the batch 3 line.
  - **No other Skill qualified.** `telemetry-monitoring`, `database-design`, `rag-vector-pipeline`, `vector-database-design`, `mobile-platform-offline-validate` and `vercel-deploy-best-practices` tell the reader to change application code, so honest globs would match application source. The Skills batch 2 left out stay out. The batch is not padded.
  - **Listing cost with no matching file** (description characters of the Skills a Host lists, without `user-only` Skills; the same method as batch 2):
    - `devops-engineering`: 3,012 to 2,900;
    - `sysops-sre`: 4,259 to 4,147, and `full`: 62,192 to 62,080, which also hold the Skill;
    - `mobile-development` (3,228), `frontend-engineering` (6,698) and `backend-distributed-systems` (3,518): unchanged.
  - **Projection:** every registry Skill (233) was rendered for Claude Code, for Cline and Antigravity, and as the Codex copy, before and after. 696 of the 699 outputs are byte-identical; the three that differ are this Skill's, by the new keys only.
  - **Review:** Codex (GPT-6.2 Sol, medium, read-only), cross-host from the Gemini builder. One should-fix was declined: `Dockerfile.*` also matches a file such as `Dockerfile.ts`, but no ordinary source file has that name, and dropping the glob would leave `Dockerfile.prod` uncovered. Two wording nits were fixed.
  - **Gate:**
    - typecheck, `hostlib:verify`, `tested-pins.mjs --check` (174) and the repository check passed, and the four pages are current.
    - The full suite had 16,591 passed and 16 failed in 12 files, while other teams ran test files on the same machine. Eleven files failed on load timeouts or a temporary folder that would not delete, and each passed when run alone, one after another (`system-specs`, the six `agent-factory` package, launcher and lifecycle files, `contract-check`, `host-sections`, `session-guard-scope`). The twelfth is `claude-launcher.test.ts:287`, which fails under `.claude/worktrees`.
    - The addon matrix (317) had one 5-second timeout on its second run (`qa-automation` B2), and that case passes alone.
  - **Unverified:** whether any Host holds a scoped Skill back from its start-of-session listing.

- **2026-12-03. PRM-2 batch 3 done: the one-step Stable Diffusion family.** The branch `claude/plan-053-prm2-batch3-acdebe` was cut at `00610340` (the #319 index gate) and has `dev` at `24bc1536` merged in.
  - **The cards:** SD-Turbo, SDXL-Turbo and SDXS (SDXS-512-DreamShaper, with a section on SDXS-512-0.9).
    - **What they share:** guidance off, so no negative prompt at the unit CFG; a fixed step count and CFG; and one silent failure. Leaving out `--steps` or `--cfg-scale` runs the runtime defaults of 20 steps and cfg 7.0.
    - **No stack entry gains a card:** every `promptGuide` in the image and video stacks already has one.
    - **The FLUX.2 klein siblings were passed over:** the 9B models are gated (D50).
  - **Sources (D50):**
    - the makers' Hugging Face READMEs at recorded shas;
    - from stable-diffusion.cpp at `0d71f963`: `docs/models/sd.md`, `docs/models/distilled_sd.md`, `common.cpp`, `src/api/templates/image_helpers.dgl`, and the recipes `sd-turbo.json`, `sdxl-turbo.json` and `sdxs.json` (copied unchanged as fixtures).
  - **Licences:**
    - The SD-Turbo and SDXL-Turbo pages are proprietary, so the cards put them in the repository's own words.
    - SDXL-Turbo is under `sai-nc-community`, for non-commercial or research use; the maker points commercial users to its licence page.
    - SDXS is OpenRAIL++.
  - **Checker (D49):**
    - **All three:** a size off the multiple of 64 is blocked. An invalid `--steps` or `--cfg-scale` value is blocked, on any occurrence. A negative prompt warns at unit CFG.
    - **Turbo models:**
      - a size other than the maker's preferred 512x512 warns;
      - a missing `--steps`, or more than 4, warns;
      - a missing `--cfg-scale`, or one other than 1, warns.
    - **SDXS:** blocked unless `--steps 1` and `--cfg-scale 1` are given (the runtime doc calls both mandatory).
  - **Workers:**
    - **Build:** Antigravity Gemini (Codex was then at 0%). It could not run vitest because PowerShell blocks `npx.ps1`, so the lead ran all tests and byte-checked every card number against the fetched source text.
    - **Gate:** a native Sonnet 5.5 worker, because neither router host could run it here.
  - **Reviews:**
    1. **Copilot Fusion Standard** (free tier, chose `mai-code-2-flash`), read-only, cross-host from the Gemini builder. 2 must-fix and 1 should-fix: 2 fixed, 1 declined. The declined finding asked to block Turbo image-to-image when steps times strength is below one. That floor belongs to the maker's Diffusers pipeline; the pinned runtime keeps `min(floor(steps * strength) + 1, steps)` steps.
    2. **Codex GPT-6.2 Sol**, read-only, cross-host from the Gemini builder. 2 must-fix, 6 should-fix and 1 nit, all fixed in `c3a5ba66`:
       - invalid or repeated numeric values;
       - a cfg such as `0b1`;
       - the negative warning tied to unit CFG;
       - the cards' wording kept to what the sources state, with the makers' prompts as examples;
       - the recipe-row test tightened.
       The fix commit had no further review.
  - **Gate on `8d28e99b`:**
    - typecheck passed, and the addon matrix passed 317 of 317;
    - `hostlib:verify`, `tested-pins.mjs --check` (201) and repo-doctor were clean;
    - the full suite had 16,663 passed and 14 failed in 10 files. Nine of those files pass alone (load), and the tenth is the known `claude-launcher.test.ts:287`.
  - **On the final tip:** after the Codex fixes, the Skill's two test files, skill-layout, skill-check and tested-pins (685 passed, 5 skipped) and typecheck passed.
  - **Unverified:** no model ran a prompt from these cards, and there was no WSL run.
- **2026-12-03. Pinned runtime-archive listings (Team ARCHIVE).** Base: `dev` at `dcc08ec0`.
  - **The count:** 25 pinned runtime archives (companions included; the mflux wheel is not an archive; the video stack repeats the image stack's nine stable-diffusion.cpp builds), 5,930,306,547 bytes. The earlier "19, about 2.4 GB" was wrong.
  - **What a listing pin is:** a build or companion may carry `listing: { schema, sha256, members, links }`. The digest is the SHA-256 of one JSON line `[type, name, size, link target]` per member, in archive order (the safety rules depend on order). The archive bytes are already pinned by size and SHA-256, so the pin does not protect the bytes again: it catches the listing code reading a pinned archive differently from the reading reviewed at pin time. A different listing stops `fetch-stack` before unpacking (exit 4); without the field nothing changes.
  - **The listers** now return each member's size and refuse a tar name, tar link target or zip link target that is not valid UTF-8.
  - **The maintainer's read:** `scripts/runtime-archive-listings.mjs` downloads each archive into a folder it owns, checks the pin, lists it, deletes it, and prints a JSON report and a summary that answers the two open risks (a backslash in a member name; the largest build against the 10,000-entry scan). It unpacks and runs nothing, resumes, and takes `--only`. `scripts/apply-archive-listings.mjs` writes clean results into the stacks. Both live in the repository's `scripts/`, because `SKILL.md` is at its limit. The maintainer allowed the read on 2026-12-03 and runs it on another PC.
  - **Reviews:** Copilot Fusion Standard (`mai-code-2-flash`, read-only): 4 findings, 2 fixed, 1 covered, 1 declined. Codex (GPT-6.2 Astra, high, read-only): 2 high, 6 medium, 6 low and 5 test gaps; all fixed except two declined: swapped listings between two genuine report rows (provenance; a wrong listing fails closed) and the window between listing and unpacking in `fetchRuntime` (it predates this change). Both reviews are cross-host from the Gemini builder. 39 break-and-watch pieces each turn a case red.
  - **Gate:** On `7c9f75da`: typecheck, the addon matrix (317), `hostlib:verify`, `tested-pins --check` (201) and repo-doctor passed; triage cases 745 on Windows and 588 in WSL. The full suite had 16,622 passed and 13 failed in 12 files; each passed alone with the 30-second timeouts except the known `claude-launcher.test.ts:287`.
  - **Unverified:** no real archive has been listed, so no stack carries a `listing` value yet; they are added when the maintainer's report is applied.

- **2026-12-03. 3D-3, the Python tier.** TripoSG is offered as a candidate, for personal projects outside the EU, the UK and South Korea. Its local build and its run have never been executed anywhere. TripoSR is held on the `omegaconf` question and SF3D on `open_clip`.
  - **Locks:** TripoSG carries four hash-pinned package locks (Linux and Windows, CUDA 12.6 and 13.0, Python 3.10). They were resolved by uv 0.11.32 with `pip compile --no-config --no-python-downloads --generate-hashes --only-binary :all:`. A second read checked all 3,773 hashes: 3,549 against PyPI and 224 against the PyTorch index, with 0 bad. The CUDA toolkit is picked by the lock's major version and identified by its real folder and nvcc hash. Fetch refuses before any download when the lock, toolkit or tools are missing, or when the sheet does not match the host.
  - **Reads:** two anonymous checksum reads, of 11 files (96,789 bytes) and 79 files (16,075,026 bytes). Every size and git blob id matched.
  - **Holds:** TripoSR's maker pins `omegaconf==2.3.0`, which needs an sdist-only antlr4 runtime. SF3D's open_clip loader uses a plain `torch.load`, held by the ruling of 2026-12-03: no shim and no second pickle exception. SF3D also needs a second built package, uv_unwrapper. Both questions are with the maintainer.
  - **Reviews:**
    - Antigravity Gemini: 3 high, 7 medium, 2 low.
    - Claude Sonnet 5.5, native, read-only: 0 high, 4 medium, 9 low.
    - Codex GPT-6.2, read-only: 4 high, 10 medium, 2 low.
    - Claude Sonnet 5.5, native, on fix batch 2: 0 high, 2 medium, 6 low.
    - All were fixed, except the limits that `references/3d.md` states.
  - **Break-and-watch** at the final tip undid 140 protections one at a time. 138 turn cases red. The 25 that did not at first now have cases. The 2 fetch-side D26 rows are unreachable because validation refuses first.
  - **Gate:** typecheck, the addon matrix (317), `hostlib:verify`, `tested-pins.mjs --check` (234) and repo-doctor passed. The full suite had 16,619 passed and 16 failed in 11 files. Each failing file passes alone with both timeout flags, except the known `claude-launcher.test.ts:287`.
  - **Unverified:** nothing was installed, built or run. The tests use stand-in builds and runners, so only a pilot can show that TripoSG's build and run work.

- **2026-12-04. Runtime-archive listings applied (Team ARCHIVE).** Base: `dev` at `af187e3a` (#324 merged). #324 added the `python-tier` runtime with no archive builds, so the list stayed at 25 archives.
  - **The read:** the maintainer allowed one read of the 25 pinned runtime archives. `scripts/runtime-archive-listings.mjs --keep-going` downloaded them one at a time into the system temporary folder, checked size and SHA-256, listed members without unpacking or running anything, and deleted each one. All 25 listed, with 0 mismatched, 0 unlistable, 0 refused and 0 in error. It read 5,930,306,547 bytes. Evidence: listed once from the pinned release archives on 2026-12-04, on a maintainer machine (Node 24.18).
  - **The two open risks:** no member name holds a backslash. The largest build (audio.cpp's Windows CUDA 13.3 zip) needs 340 folder entries against the 10,000-entry scan limit.
  - **Applied:** `apply-archive-listings.mjs` set 34 listing pins across the four stacks: the 25 archives, plus the nine stable-diffusion.cpp archives (eight builds and one companion) that both the image and video stacks carry. It skipped none. The pages render no listing, so they did not change.
  - **Tests:** fetch tests that put stand-in or fixture archives under a shipped build now drop that build's real listing pin (the new `withoutListings` helper). Without that, fetch fails closed on them, as designed. A new case checks that every shipped archive build and companion carries a valid pin (34) and that each stack validates; it turns red when one pin is removed.
  - **TRELLIS.2 ONNX held (maintainer, 2026-12-03):** `moonbox-dev/TRELLIS.2-4B-ONNX` at revision `0b6f4ff8` stays on hold. trellis.cpp cannot load it (it takes GGUF). It gives a raw, undecimated mesh with vertex colours only. Its owner is not on D23's list. The findings are in a read-only check kept with the maintainer's notes, outside the repository (Codex GPT-6.2, read-only, 2026-12-03).
  - **Review:** Codex (GPT-6.2 Astra, high, read-only, through the router): no high or medium findings, 3 low and 1 test gap, all fixed. The gap is closed by a fetch case on the unchanged shipped sound pin (exit 4, nothing unpacked); it turns red when the pin check is undone.
  - **Gate:** typecheck; triage cases 764/764 on Windows (Node 24.18) and in WSL (Node 22.14); vitest triage, skill-layout, prompting and system-specs files 363/363 with both 30-second timeouts; `tested-pins --check` (271); the four `page --check`s. No full `npm test` (CI runs it).

- **2026-12-04. Low-VRAM video: Wan 2.2 TI2V-5B in ComfyUI for 8 GB cards (Team LOWVRAM).** Base: `dev` at `af187e3a`.
  - **The entry:** `video.a.wan22-ti2v-5b.comfy` runs the pinned comfy-core template `video_wan2_2_5B_ti2v.json` (`Comfy-Org/workflow_templates@e7cd011d`) at the maker's size: 1280×704, 121 frames, 24 fps.
    - It uses three Comfy-Org files, each pinned as `candidate` from the owners' listings: the fp16 diffusion model, the fp8 UMT5-XXL encoder and the Wan 2.2 VAE. Together they are 16.90 GiB.
    - The 8 GiB minimum is Comfy-Org's own sentence. The 16 GiB recommendation is labelled ours.
    - System memory must hold files × 1.1 + 4 GiB (22.59 GiB) on every card, so 32 GB machines qualify.
    - The card says "not yet tested by us".
  - **The maintainer's rulings, 2026-12-04:**
    - On 8 GB the ComfyUI route is the marked one, even when ComfyUI is not found and must be installed first. stable-diffusion.cpp at 832×480 is shown as the "Route without an install".
    - 8 GB cards with 16 GB of system memory keep today's result.
    - Option A keeps its mark although the entry is untested; this is the new `markedWhileUntested` field.
    - The stable-diffusion.cpp lane stays as it is until a capped pilot passes; the segmented fit is a second pull request.
  - **Same-model rule:** with ComfyUI found, the entry is the default way only where stable-diffusion.cpp would pick the same 5B, a later entry or nothing, so 24 GB cards keep Wan 2.2 A14B. Without ComfyUI, it is the default only where stable-diffusion.cpp would run the 5B below the maker's size.
  - **Also fixed:** the below-maker sentence and shared pick notes are printed once, not once per need.
  - **Kept out, with reasons:**
    - **MiniMax H3:** the maker gives no consumer memory figure, and Comfy's smallest build is 16 GB. Its licence needs a paid commercial licence inside the excluded territories, which D33 already handles by region. (Later built as an untested alternative by the maintainer's rulings; see the Log entry of 2026-12-06, "MiniMax H3 base in ComfyUI".)
    - **The `Zironic/H3-Optimizations` node:** no licence for its node code, and it ships prebuilt native binaries.
    - **FreeVideo (VDN-H3):** breaks D23 (OpenVDN is neither the maker nor a listed mirror) and fetches models at run time.
    - **LingBot-Video Dense 1.3B:** no maker or runtime memory figure, and no quality figure against Wan.
  - **Builder and reviews:**
    - The builder was Antigravity Gemini, through the router, from a brief of cases A to K.
    - The lead's check found that the `untested` flag had moved the mark to option C on 8 GB. That was fixed with `markedWhileUntested`, under tests.
    - Codex (GPT-6.2 Sol, medium, read-only) found 0 high, 4 medium and 5 low. Fixed: the RAM rule now holds at or above 16 GiB; every ComfyUI pick's version floor is checked; the comparison pass counts only the needs the entry serves; a `text_encoder` slot is refused on stable-diffusion.cpp packages; the precision, workflow repo and template are validated; the text is corrected.
    - Kept: sheetless fetches of old records without a route now ask for `--sheet`. This fails closed, and a test now covers it.
    - Declined: with tight disk and a mixed audio request, fetch can ask for a route that triage did not offer. The route check sizes each entry alone, which was already true for LTX, and it fails closed.
  - **Tests bite:** with the code and stack set back, 11 of the 13 build cases fail; with only the scripts set back, 9 fail. The four that still pass are the unchanged-behaviour cases. Each review-fix case was red before its fix.
  - **Gate:** typecheck; triage cases 782 on Windows and 782 in WSL; `skill-layout`, `generative-media-prompting-*`, `system-specs*` and `native-claude-lead-system-specs` (6 files, 362 tests) with both 30-second timeouts; `tested-pins.mjs --check` (273); `page --check` for the four stacks. The full suite was not run.
  - **Pilots:** two capped pilots (ComfyUI and stable-diffusion.cpp f16, segmented with `--max-vram`) are prepared but not run.
    - The weight files are already local and hash-verified.
    - The pass mark, the 60-minute limit and the evidence label "measured on a 16 GB card held to an 8 GB budget, not run on a real 8 GB card" are approved.
    - The runs wait for the maintainer's time and go-ahead.
  - **Unverified:** nothing was downloaded, installed or run. The fit rests on Comfy-Org's statement until a pilot runs.

- **2026-12-04. TripoSR offered (untested).** Base: `dev` at `af187e3a` (#324 merged). TripoSR is a candidate whose environment differs from the makers' in six stated ways, each changed by us, untested. They sit in one `python.deviations` list and in one sentence of the option text.
  - **(1) omegaconf 2.3.0 to 2.4.0.** 2.3.1 still needs antlr4-python3-runtime 4.9.*, published only as a source distribution; 2.4.0 has the antlr runtime built in and needs Python 3.10 or newer. The maintainer approved the lift.
  - **(2) BiRefNet's huggingface-hub floor (above 0.25) not applied in TripoSR's locks only.** The maker's transformers 4.35.0 caps huggingface-hub below 0.18 through tokenizers 0.14. BiRefNet's code at `e2bf8e44` imports no huggingface_hub and uses only transformers classes 4.35.0 has (read, not run). The orchestrator's decision. TripoSG's locks are untouched.
  - **(3) gradio left out:** a demo-only requirement that only `gradio_app.py` imports.
  - **(4) accelerate left out:** 0.32 and later need a huggingface-hub newer than 0.17.3, and BiRefNet's code never imports it.
  - **(5) opencv-python left out:** rembg brings opencv-python-headless, and two cv2 providers overwrite each other.
  - **(6) onnxruntime added:** the processor package, so that rembg (imported by `tsr.utils`) imports. The runner never creates a rembg session; a case holds that.
  - **Locks:** six (Linux and Windows x86_64; CUDA 12.6, CUDA 13.0 and processor-only; Python 3.10), resolved by uv 0.11.32 with the TripoSG flags, then re-resolved after the review fixes. Packages and hashes per runtime lock: Linux cu126 80 / 1,192, cu130 80 / 1,189, cpu 61 / 1,085; Windows cu126 63 / 1,100, cu130 63 / 1,100, cpu 63 / 1,088; each build lock 7 / 76. A second read checked all 7,210 hashes in the 12 lock files: 6,914 against PyPI and 296 against the PyTorch index, 0 bad.
  - **torchmcubes `README.md`:** the build reads it and it was missing from the pinned source list. The one file was read once, by the orchestrator's go-ahead, hashed in memory: 3,084 bytes, git blob `5ea7e2b5` matched, SHA-256 `a7237dc1…`. It is now pinned with the other source files.
  - **CUDA toolkit rule:** CMake's `find_package(Torch)` on a CUDA build of PyTorch needs the CUDA toolkit even for CPU kernels, so an optional-CUDA build takes a CUDA lock only with a toolkit of its major. Without one it falls to the processor-only lock when the processor fits, with a line naming the toolkit that would enable the card; without a processor-only lock it is not offered. This also makes the cu130 lock reachable.
  - **Licence,** read first-hand: MIT for the code at `107cefdc` and for the weights at `5b521936` (Hub card `license: mit`, not gated). Both sources are in the entry. torchmcubes keeps its MPL-2.0 yes or no.
  - **Runner:** it resolves the config before building the model, as the maker's loader does (omegaconf 2.4.0 changes how a reference merged into a structured config resolves). Only the BiRefNet step is wrapped: a failed cut-out says that it is untested in this environment and that a PNG with usable transparency works without it; input errors keep their own message.
  - **Protections:** `deviations` is validated. A pin appears exactly once at our version in every runtime lock and nowhere else in a build lock; a left-out package is in no lock; an added package is in every runtime lock; the fit note names each package and each pinned version as a whole token and says how many stated ways; label and fit note say "changed by us" and "untested". The old `pinChanges` and `leftOut` fields are refused.
  - **Reviews:** Codex GPT-6.2, read-only, found 4 high, 3 medium and 3 low; all were fixed. Then Gemini 4 Neon on Antigravity, read-only, cross-host from the builder and Codex, reviewed the fix batch: 0 high, 3 medium, 2 low. Fixed: the fit-note check now needs whole package names and whole versions in the same clause; the processor fall-back is fitted against, and counted in, the disk other entries take; the torchmcubes tested-pins row records the README read; every CMake build must declare optional CUDA kernels or a required toolkit; the cases that the toolkit rule had bent were straightened and fetch-level cases added.
  - **Unverified:** nothing was installed, built or run. Pilots still needed are listed in `references/3d.md`.

- **2026-12-04. The maintainer's decisions of the day.** #325 (Wan 2.2 TI2V-5B in ComfyUI), #326 (runtime-archive listing pins) and #327 (TripoSR) are merged.
  - **Ratified:**
    - TripoSR's six deviations from the makers' requirements, as #327 lists them.
    - The one checksum read of the torchmcubes `README.md` for the locally built package.
    - Teams run targeted checks; CI runs the full suite.
  - **The 8 GB ComfyUI Wan 2.2 entry** keeps its recommendation mark while it is untested.
  - **Custom nodes:** none in the ComfyUI lanes. An exception needs the maintainer's ruling for that one node, after a security and maintenance check. In the maintainer's words: "Should almost always use ComfyUI's native nodes."
  - **MiniMax H3 video:** "Stays out, but add to a follow-up job."
    - The follow-up job: a ComfyUI entry on built-in nodes only, hidden for projects made in the EU, the UK, the Republic of Korea and the USA (the licence grants no use there), labelled untested.
    - Open points: the turbo LoRA's source (the official template points to an owner outside D23, and the bytes of the Comfy-Org copy are unverified); no sourced memory figure; a new slot for the audio VAE; a system-memory rule for about 42 GB of files.
  - **MiniMax H3 Image:** not offered. Its licence has the same territory terms, and nothing fits below 24 GB.
  - **MOSS Image:** a follow-up pull request on the stable-diffusion.cpp lane, labelled untested. Its prompting card is in PRM-2 batch 4.
  - **Qwen-Image 2.1:** offered as an alternative, never as the default pick, with one line saying the licence allows non-commercial use only, which it defines as research or evaluation only, and that commercial use needs a separate licence from the maker; the user decides. The turbo LoRAs are left out: their publisher is outside D23.
  - **Video upscaling:** no to the community node that runs Kandinsky ImageSR frame by frame. The maker's own video upscaler comes as a later pull request, after the Wan pilots.
  - **Pilots:**
    - The ComfyUI pilot uses a fresh ComfyUI copy.
    - Both Wan 2.2 pilots run on the maintainer's 16 GB machine.
    - The 60-minute limit is per pilot run; downloads and setup do not count.
    - The 3D pilots follow, TripoSR first.
    - Tests that need large new downloads may run on a second machine.

- **2026-12-04. PRM-2 batch 4 done: Z-Image, Ovis-Image, LLaDA-Image and MOSS Image.** The branch `claude/plan-053-prm2-batch4-49ef79` was cut at `dev` `030dc85b`.
  - **The cards:**
    - **The next cards in the research's order.** After the Turbo row that batch 3 took, the next ungated row of its sizes table is Z-Image (base). SD3.5 and the FLUX rows are gated (D50). Its Apache maker-card row continues with Ovis and LLaDA.
    - **MOSS Image was added** at the orchestrator's request.
    - **What they share:** all four use an LLM text encoder and take a real negative prompt at guided CFG (LLaDA-Image-Turbo excepted).
    - **No stack entry:** none of the four has one. MOSS Image gets one in Team 3D's later PR, which sets its Stack entry line, and the Qwen-Image 2.1 one.
    - **LingBot-Video is left for a video card of its own:** its model wants a JSON caption from a 27B rewriter.
  - **Checker ids:** `z-image`, `ovis-image`, `llada-image`, `llada-image-turbo` and `moss-image`.
    - **`moss-image`** blocks a missing `--diffusion-model`, `--llm`, `--tokenizer`, or `--vae`/`--tae`, and a size off the multiple of 16. It accepts the command lines of `docs/models/moss_image.md`.
    - **LLaDA** blocks a missing tokenizer or connectors file, an edit without `-r`, an edit off the multiple of 32, and editing with the published text-to-image-only connectors. It warns on a Base edit off 1024×1024. Turbo also warns outside 2 to 4 steps or at a CFG other than 1.
    - **Z-Image and MOSS** warn on a pixel area outside the makers' ranges. Z-Image also warns on a CFG outside 3.0 to 5.0.
    - **Unchanged:** existing ids behave as before.
  - **Sources (D50):** all read first-hand on 2026-12-04.
    - **Runtime:** from stable-diffusion.cpp at `0d71f963`, `docs/models/` `z_image.md`, `ovis_image.md`, `llada_image.md` and `moss_image.md`, plus six recipes, copied unchanged as fixtures.
    - **Makers:** the Hugging Face READMEs at recorded shas (Tongyi-MAI/Z-Image, ATH-MaaS/Ovis-Image-7B, inclusionAI/LLaDA-Image and -Turbo, OpenMOSS-Team/MOSS-Image-Base and -SFT), and the MOSS user guide in `OpenMOSS/MOSS-Image` at `a8b4ca1e`. All are Apache-2.0 and ungated.
    - **Comfy-Org:** the MOSS tutorial, and the `MOSSImageLayoutPrompt` node page. The node page says it was AI-generated, so it is used only where the maker agrees.
    - **Third party:** one user's post on film looks. It is cited only as "one user reports"; nothing is copied, and it sells a prompt pack.
    - **Not used:** the forum showcase thread, which this team did not read.
    - **No custom node** is named. The maker card's line about a ComfyUI Manager plugin is not used; Comfy's templates run MOSS on built-in nodes.
  - **Qwen-Image 2.1:** the card had no line saying its licence is non-commercial. It now says so, from the LICENSE file at the README's sha (`d26bb612`, the same bytes as `main` on 2026-12-04): non-commercial use only, which the licence defines as research or evaluation only, and any commercial use needs a separate licence from the maker. It also says that by repository policy the model is an alternative and never the default pick.
  - **Workers:**
    - **Build:** Antigravity Gemini (Neon orchestrator) through the router, from sources the lead had read. It could not run tests, so the lead ran them.
    - **Lead's check:** every card claim and number checked against the source text. It found one wrong sha (a 404) and two LLaDA phrases beyond the source, all fixed.
  - **Review:** Codex GPT-6.2 Astra, high, read-only, cross-host from the builder: 2 high, 5 medium and 5 low.
    - **Fixed:** file flags followed by another option count as missing; LLaDA edits refuse the text-to-image-only connectors; the new ids need `--diffusion-model` (not `-m`); the LLaDA Turbo step range is 2 to 4; Z-Image and MOSS warn on area, and Z-Image on CFG; the new parsing is scoped to the new ids; the tests now check per axis and per clause (two seeded errors that had passed now fail); the MOSS card separates its three image routes, moves the prompt-weight example into Numbers and attributes the layout controls source by source; the LLaDA edit square in `sizes.md` is Base-only guidance; the Qwen licence tag ends at the licence terms.
    - **Declined:** step warnings for Z-Image and MOSS, because the pinned recipes default to 20 steps, below the makers' ranges, and the cards say so.
    - The fix batch had no further outside review. Antigravity Gemini (Neon orchestrator, a paid tier, the same builder) made the checker fixes after the Codex review; the lead made the card-text fixes. The lead read the checker diff line by line, ran the targeted tests, and reverted two fixes one at a time; each turned its test red.
  - **Checks on the final tip:** `npm run typecheck`; `generative-media-prompting-skill`, `-checker` and `skill-layout` (413 passed); `skill-check` and `tested-pins` (346 passed, 5 skipped); `tested-pins.mjs --check` (274). Team 3D's planned `image.a.moss-image` command line passes `check-params.mjs --model moss-image` with no block or warning. The full suite was not run locally; CI runs it.
  - **Unverified:** no model ran a prompt from these cards, nothing was downloaded or run, and there was no WSL run.

- **2026-12-04. Low-VRAM video pilots: with a tiled decode ComfyUI stays within the runner mark, but stable-diffusion.cpp does not hold its cap (Team LOWVRAM).** Base: `dev` at `030dc85b` (#327 merged).
  - **Evidence label for every figure here:** measured on a 16 GB card held to an 8 GB budget, not run on a real 8 GB card.
  - **How the runs were done:**
    - One machine: an RTX 4080 SUPER (16,375 MiB) with 1.3 GiB of desktop use at idle.
    - One run at a time, each capped at 60 minutes.
    - The model files were checked against their pins before use.
  - **The pass mark:**
    - (1) the full clip finishes;
    - (2) the runner's own dedicated memory stays at or below 7.0 GiB above idle;
    - (3) Windows' shared graphics memory does not grow.
  - **Measurement:**
    - The runner's own per-process counters, including the child process that a venv launcher starts.
    - Whole-card samples from nvidia-smi as the cross-check.
    - Adapter and per-process Shared Usage.
    - Pilot A's per-process counter missed the runner; that was fixed before every later run.
  - **ComfyUI, five runs.** All used ComfyUI at `5f0c464` with no custom nodes and the pinned 5B template at 1280x704, 121 frames, 24 fps, 20 steps. Every clip finished, so mark 1 passed every time.
    - **Pilot A** (DynamicVRAM, `--reserve-vram 7.7`): failed marks 2 and 3. Sampling took about 9.45 GiB above idle and the untiled decode 12.54 GiB above idle, both whole card. The reserve is not a cap on this loader.
    - **Run 2** (DynamicVRAM, `--vram-headroom 8`): failed marks 2 and 3. Sampling held at 6.26 GiB, but the untiled decode took 11.60 GiB.
    - **Run 3** (older loader, `--disable-dynamic-vram --reserve-vram 9`): failed marks 2 and 3. Sampling took 8.77 GiB and decode 10.20 GiB. Why sampling sits that high is open.
    - **Run 4** (as run 2, with the core `VAEDecodeTiled` node at its defaults): **passed mark 2**. The runner peaked at 6.69 GiB for about one second at the hand-off from the text encoder to the diffusion model. Sampling held at 6.26 GiB and the decode took 3.85 GiB; the whole card peaked 6.81 GiB above idle. Mark 3 failed, with up to 10,887 MiB shared.
    - **Run 5** (run 4 plus `--disable-pinned-memory`, as a control): passed mark 2, with the runner at 6.53 GiB and the whole card 6.83 GiB above idle.
      - Shared memory stayed flat at 330 MiB, against 52 MiB at idle.
      - Step speed was unchanged at 10.45 s/it, and the clip was byte-identical to run 4's.
      - Comparing runs 4 and 5 puts most of run 4's shared-memory rise down to pinned host buffers, not a spill. The other runs' rises have the same shape, but no control run was made for them. The flat 278 MiB left over is unexplained, and it is still growth by the mark's wording.
  - **Verdict for ComfyUI:** the 8 GB entry decodes with `VAEDecodeTiled` (tile_size 512, overlap 64, temporal_size 64, temporal_overlap 8) in place of the template's `VAEDecode`. The change is in the entry's workflow text and in `references/video.md`, with a case.
    - The entry stays untested and keeps its mark, by the maintainer's ruling.
    - `--vram-headroom` was only the stand-in cap and `--disable-pinned-memory` only a control; neither is given to users.
    - For about one second, at the hand-off from the text encoder, the whole card stood at 8,320 and 8,336 MiB in total, 128 and 144 MiB above 8,192 MiB, with 1.3 GiB of desktop use. What a real 8 GB card does there is not verified.
  - **stable-diffusion.cpp, Pilot B:** f16 rung at the maker's size, segmented, with `--offload-to-cpu --max-vram 6 --vae-tiling --temporal-tiling`, at the pin `0d71f963`.
    - The clip finished in 12m11s, so mark 1 passed.
    - The log shows the 6,144 MiB budget, but the runner peaked at 10.49 GiB while loading the text encoder, then held up to 8.97 GiB: 8.92 to 8.97 GiB through sampling and decode. It dipped only at the hand-off to the decode (6.31 GiB) and at exit (4.49 GiB). Mark 2 failed.
    - Shared memory rose to 16,653 MiB. That matches in size the three models' pinned host buffers, 16,642 MiB. Mark 3 failed by its wording.
    - So the stable-diffusion.cpp lane keeps 832x480 on 8 GB, and there is no segmented-fit change.
    - **Corrected 2026-12-07:** the clip was not usable (the lower part of every frame near black), and its picture was not judged at the time. See the 2026-12-07 entry.
  - **Unverified:** nothing was run on a real 8 GB card. The cause of the 3 GiB that Pilot B held over its budget is unverified, and so is the reason for run 3's sampling level.

- **2026-12-04. MOSS Image and Qwen-Image 2.1 as image alternatives (Team 3D).** Base: `dev` at `030dc85b` (#327 merged); `dev` at `5c6c87f0` (#328, the cards) and `dev` at `9d59076a` (#329, the low-VRAM pilots) merged in, after which the MOSS Image and Qwen-Image 2.1 cards name these entries in their Stack entry lines. Both are documented for the pinned stable-diffusion.cpp build (`master-1117-0d71f96`, commit `0d71f963`), whose `docs/models/moss_image.md`, `docs/models/qwen_image_2.1.md` and server recipes name both models.
  - **Shape:** two option A entries, `image.a.moss-image` and `image.a.qwen-image-21`, each a static alternative with its own route, `untested` with a fit note that says it rests only on the file-size rule. The default picks and the mark do not change. Three packages each, Q8_0 to Q4_K, never lower; 13 new candidate pins (287 in all), sizes and SHA-256 from the Hub listings only, no file bytes read.
  - **MOSS Image:** Apache-2.0. A fourth slot, `tokenizer` (`--tokenizer`), holds the maker's `tokenizer/tokenizer.json`; the text encoder is unsloth's Qwen3.5-9B GGUF and the VAE the full FLUX.2 VAE from Comfy-Org.
  - **Qwen-Image 2.1, by the maintainer's decision:** the Qwen Research License (non-commercial, which it defines as research or evaluation only) is shown to everyone, company work included, with one line saying commercial use needs a separate licence from the maker; the user decides. A new licence field, `offerForCompany`, carries this, and the validation allows it only on a non-commercial licence of a non-Python entry that is an alternative, so it can never become the default pick, even after a pilot. TripoSG's licence, by contrast, stays hidden for company work, because the Python tier needs a recorded personal use. The turbo LoRAs are left out (publisher outside D23).
  - **Left out:** edits for both (Qwen would need its vision projector file; MOSS edits need LoRAs from outside D23), MiniMax H3 Image (region exclusion, no GGUF), mflux and ComfyUI entries.
  - **Unverified:** nothing was downloaded or run; every fit figure is the heuristic.

- **2026-12-06. Plan housekeeping.** Base: `dev` at `0246f272` (#330). Documentation only.
  - **What changed:** the Status paragraph, the Base line and the "Start here (next session)" section now match the Log, and `plans/README.md` gains a dated paragraph. No file outside `plans/` changed.
  - **Hand-over points:** "Start here" carries five points from the orchestrator's hand-over of 2026-12-05 that the Log does not record. Each is labelled where it stands.
  - **Builder and review:** Antigravity (Orchestrator (Neon): planner Gemini 4 Neon, executor Gemini 4 Hydrogen), through the router, wrote the text from a brief. The lead read it word by word against the Log and corrected twelve wordings. Codex (GPT-6.2 Sol, medium, read-only, cross-host from the builder) found 0 high, 4 medium and 5 low; all nine were taken. The lead made those fixes, and they had no further outside review.
  - **Check:** `tests/docs-links-and-plans-index.test.ts` alone, with both 30-second timeouts (5 passed). No typecheck and no full suite were run locally; CI runs them.
  - **Unverified:** the hand-over points themselves. Nothing was downloaded, installed or run.

- **2026-12-06. Fetch rechecks company use on every stack (Team FIX).** Base: `dev` at `fba4dee7` (#331 merged). Closes the follow-up the Codex review of #330 left open.
  - **What changed:** `fetch-stack.mjs` gains a use gate for entries outside the Python tier. A licence with commercial "no" is refused for company use, and for a missing or invalid use answer, unless it carries `offerForCompany` and the entry has a static alternative label; with that offer, fetch goes ahead as the triage offers it. The refusals name the licence and the model. Both answer levels count: the per-modality record and a top-level `triage.use`; company at either level refuses. On the orchestrator's request the same rule now holds on the Python tier: `pythonConsentProblem` in `fit-3d.mjs` counts both levels for `use`, `regionEuUkKr` and `regionUs`, and the most cautious present answer wins. Its messages and the TripoSG cases are unchanged. What the triage offers, every pin and every stack entry are unchanged. Shipped entries the new gate touches today: 0 (TripoSG is on the Python tier; Qwen-Image 2.1 carries `offerForCompany`). The triage flow writes these answers only under `triage.<modality>` (`references/asking.md`), so the two levels differ only in a stale or hand-edited record.
  - **Red first:** the fetch cases failed before the fix (56 passed, 2 failed: company use, and a missing use answer). With the review fixes and the gate undone, 5 failed. The Python-tier case failed before its fix (189 passed, 1 failed). The lead put back the old line for each region answer on its own and saw the case fail each time.
  - **Builder and review:** Claude Sonnet 5.5 subagents built it from the lead's briefs. A Claude Haiku 5.5 subagent ran the checks. The lead (Claude Opus 5.5) read every diff and reran the red runs. Codex (GPT-6.2 Sol, medium, read-only, through the router) reviewed the fetch gate and found 0 high, 1 medium and 1 low; both were taken. The medium was that a stale per-modality answer hid a company answer at the top level. The low asked for batch and several-licence cases and for exact message matches. Three further points from the orchestrator were taken: the comment order, the runtime lookup, and the count of touched entries. The Python-tier change had no outside review; the lead reviewed it alone.
  - **Checks (tip `55598412`, run by the Haiku worker):** the 17 `creative-tech-triage` case files with `node --test`, 848 tests, all passed on Windows and again in WSL (Node 22.14.0); among them fetch 61 and python-tier 190. `tests/creative-tech-triage.test.ts` passed 1 of 1 on each side, with both 30-second timeouts. `tests/docs-links-and-plans-index.test.ts` passed 5 of 5 on Windows. `npm run typecheck` exited 0. No pin changed, so `tests/tested-pins.test.ts` was not needed. No full suite was run locally; CI runs it.
  - **Open:** `convert-stack.mjs` has the same gap for 3D entries outside the Python tier. It runs a converter on files fetch already verified, without a use recheck. Codex noted it, and this slice did not change it.
  - **Unverified:** nothing was downloaded, installed or run against the network. No real project record was tried; every case uses the test harness.

- **2026-12-06. Convert rechecks company use outside the Python tier (Team FIX).** Base: `dev` at `01d40883` (#332 merged). Closes the gap the #332 entry left open.
  - **What changed:** the use gate from #332 now lives in `lib.mjs` as `companyUseProblem`, and fetch and convert share it. Fetch's messages and placement are unchanged. `convert-stack.mjs` calls it for entries outside the Python tier, straight after the licence check and before the approval checks. The refusal therefore lands before anything is written, on the dry run and the real run, `--delete-originals` included. The rule is the one from #332:
    - A licence with commercial "no" is refused for company use at either answer level, and for a missing or malformed answer.
    - `offerForCompany` with a text alternative label stays the one exception.
    - An explicit `null` answer now reads as malformed, both in this gate and in `pythonConsentProblem` (use and both region answers). Before, it was dropped, so a stale per-modality answer could stand alone.
    - No message text, pin, stack entry or triage offer changed.
    - Shipped entries the convert gate touches today: 0. The only 3D entry with a commercial "no" licence is TripoSG, on the Python tier.
  - **Red first:**
    - Convert cases against the `01d40883` scripts: 68 passed, 3 failed. That covers company use, a stale per-modality personal answer against a top-level company answer, and a missing or malformed answer. The lead also saw the real path go red on its own (68 passed, 3 failed).
    - The `null` cases failed one each before their fix: convert 72 with 1 failing, fetch 62 with 1 failing, python-tier 191 with 1 failing.
    - The deletion-approved refusal case failed against the old convert script.
  - **Builder and review:**
    - Claude Sonnet 5.5 subagents built it from the lead's briefs, and a Claude Haiku 5.5 subagent ran the checks. The lead (Claude Opus 5.5) read every diff and reran the red runs.
    - Codex (GPT-6.2 Sol, medium, read-only, through the router, one run) found 0 high, 2 medium and 2 low.
    - Taken: the explicit `null` (medium), exact missing-answer messages (low), and a byte check plus a deletion-approved refusal case (low).
    - Declined (medium): the record changing while a conversion runs. Convert reads all consent once at the start, for every gate, the Python tier included. The recheck before publishing guards the files, not consent.
    - The fixes made after the review had no further outside review.
  - **Checks (tip `a3d5712b`, run by the Haiku worker):**
    - The 17 `creative-tech-triage` case files with `node --test`: 855 tests, all passed on Windows and again in WSL (Node 22.14.0). Among them: convert 72, fetch 62, python-tier 191.
    - `tests/creative-tech-triage.test.ts` passed 1 of 1 on each side, with both 30-second timeouts.
    - `npm run typecheck` exited 0.
    - No pin changed. No full suite was run locally; CI runs it.
  - **Open:** none from this gap. A record edited while a conversion is running is not rechecked (declined above).
  - **Unverified:** nothing was downloaded, installed or run against the network. No real converter ran, and no real project record was tried; every case uses the test harness.

- **2026-12-06. MiniMax H3 base in ComfyUI (Team PIH3).** Base: `dev` at `01d40883`; `dev` at `1bc20532` (#333) merged in. Builds the follow-up job "MiniMax H3 video" of 2026-12-04 as one untested option A alternative, `video.a.minimax-h3.comfy`.
  - **The maintainer's rulings, quoted from the orchestrator's brief:**
    1. "Template set plus the 8-step turbo LoRA as an optional fifth file, from the Comfy-Org copy." The default stays LoRA off and 20 steps. The entry text says what "optional" means, and the memory, disk and download rules count the file.
    2. `minimumVramGiB` 16, labelled ours, with no 12 GB claim. The recommended size is 24, also ours. Both are to be revisited after the pilot.
    3. "Build now, untested": the entry is labelled "not yet tested by us" and carries no recommendation mark.
    4. Widen `comfy-offload` (orchestrator): an optional `audio_vae` slot and an optional `lora` slot; `int8-convrot` precision where the package's diffusion model file says so; the frame rule 17n+5 for 124 frames. Each relaxation has a test, and the shipped Wan entry is shown to still refuse a fourth file, INT8 and a bad frame count. Template commit `e7cd011d` is reused, and `minComfyui` is `>=0.36.0`, labelled ours.
    5. The entry is hidden for projects made in the EU, the UK, South Korea and the USA, and the licence carries the 20 million USD authorisation rule.
  - **Shape:**
    - Wan 2.2 stays the default (D33). H3 is a static alternative with its own route id, `minimax-h3`, in the same way as MOSS Image. It never takes the pick and does not change the mark.
    - The package is five files from `Comfy-Org/MiniMax-H3` at `4b53a351`: the INT8 ConvRot diffusion model, the NVFP4 text encoder, the INT8 video VAE, the FP32 audio VAE and the optional turbo LoRA. Together they are 42,030,035,159 bytes. The LoRA's SHA-256 equals the maker's copy (`lightx2v/Minimax-h3-Turbo`).
    - The triage shows the template's own 864x480 clip, 124 frames at 24 fps.
    - The package adds five candidate pins. Sizes and SHA-256 come from the Hub listings only, and no file bytes were read.
    - A lora file is refused outside `comfy-offload` entries.
    - Fetch now refuses an entry outside the Python tier whose licence excludes regions, unless both region answers are "no". It reads the answers the way `pythonConsentProblem` does, an explicit `null` as malformed since #333. No other shipped entry is newly refused.
  - **Red first:**
    - Widening: 0 of 9 cases passed before the change, 1 of 9 with it undone, and 9 of 9 with it in place.
    - Lora guard: 17 passed and 1 failed without it, 18 and 0 with it.
    - D33 alternative label: with the label removed, 12 passed and 7 failed.
    - Review fixes: 18 passed and 4 failed before them. The lead disabled the fetch region gate alone and saw its case fail.
  - **Builder and review:**
    - Claude Sonnet 5.5 subagents built it from the lead's briefs, and the lead (Claude Opus 5.5) read every diff.
    - The lead sent back the first version: it made H3 the option A pick ahead of Wan and changed how an old record is fetched. The revision restored both.
    - Antigravity (Orchestrator (Neon): planner Gemini 4 Neon, executor Gemini 4 Hydrogen, medium, read-only, through the router) reviewed the branch and found 5 points, unranked. It could not run shell commands, so it read files.
    - Taken, 3 points:
      - the route id collision, through which a stale `comfyui` route let fetch pass the alternative;
      - the missing region check in fetch outside the Python tier;
      - the shown clip, which said 1344x768 while the template ships 864x480.
    - Declined, 2 points:
      - The widened fit would also let a Wan-shaped `comfy-offload` entry carry these slots and the 17n+5 rule. Ruling 4 asked for that widening, and the shipped Wan refusals are tested.
      - With the USA answer unknown, H3 stays hidden and the USA question is not asked for it. This fails closed and is left to the maintainer.
    - The three fixes had no further outside review.
    - The orchestrator then asked for two fixes, both made: the Region bullet now says the USA question is not asked for this entry, and the explicit-`null` region answers have cases, red against the old filter (21 passed, 1 failed). The maintainer has since ruled that the triage should ask the USA question when H3 would show; that is a follow-up pull request.
  - **Checks (on the tip `7cd5e212`, after the computer's crash at about 12:39, the merge of #333 and the orchestrator's two fixes):**
    - The 18 `creative-tech-triage` case files passed with `node --test` on Windows: 877 tests, 0 failed. The same 877 passed in WSL (Node 22.14.0). The H3 file has 22 cases.
    - `tests/creative-tech-triage.test.ts`, `tests/tested-pins.test.ts` and `tests/docs-links-and-plans-index.test.ts` gave 105 passed, with both 30-second timeouts.
    - `page --check` exited 0 for the video, image, sound and 3d stacks, `scripts/tested-pins.mjs --check` exited 0, and `npm run typecheck` exited 0.
    - No full suite was run locally; CI runs it.
  - **Not verified:** the LoRA's own licence text, the licence label of the NVFP4 text encoder, and every memory and fit figure, which are heuristics. Nothing was run with these files. The pilot preparation (a fresh ComfyUI copy, the boot check and the downloads) is outside the repository and has its own go-aheads.

- **2026-12-06. Kandinsky ImageSR held until its pilot; helper card corrected (Team NODE).** Base: `dev` at `1bc20532` (#333 merged); `dev` at `fd2a636b` (#334 merged) merged in, no rebase. Follows the read-only check of the maker's ImageSR custom node at `ef545de2` (report in the side-session notes, not in the repository).
  - **Rulings (maintainer, 2026-12-06):**
    - Kandinsky 6.0 VSR 2.0 (`kandinsky6-sr`, the video upscaler node): pilot only, pinned at `45594943c2929538392ca3bf6272621b6dc7740c`, after the Wan and MiniMax H3 pilots, in a fresh ComfyUI copy. No pilot plan yet; nothing in the repository changed for it.
    - (a) ImageSR, hold until pilot: not shown as a pick until one capped pilot passes on the 16 GB NVIDIA card, in a fresh ComfyUI copy, with the package installed from the pinned commit, after the Wan and MiniMax H3 pilots. If it passes, it stays as a ruled custom-node exception.
    - (b) Full correction of the helper card now.
    - (c) follows from (a): the offer is held as data. (d) The pin is the commit `ef545de25a07f03b6dc2cc533b13ac73245fdb2d`, not a Comfy Registry version (no Registry version states its commit).
  - **What changed:**
    - `references/stacks/image.json`: the Kandinsky helper is `status: "held"` with a `holdReason`; every other field is unchanged. `image.md` regenerated with the Skill's `page` command and now shows "Held: …". No script change and no `SKILL.md` change: `fitComfyHelpers` already skips helpers that are not `candidate`.
    - `references/helpers.md`: the card says the offer is held and why; marks it a custom-node exception under the 2026-12-04 rule; gives the commit-pinned install (`pip install --dry-run` first, then the same command, then copy `comfyui/` from the same commit); says not to use ComfyUI Manager or the node's own `pyproject.toml` (it names the package from Git main with no commit); says the install runs pip in ComfyUI's Python with open dependency ranges; says why the **model** field must be the local bundle path (its default Hub id downloads from main, unpinned); notes ComfyUI PR #18117, a built-in route, open and unmerged; keeps the 8 GiB starting point labelled a heuristic.
    - `registry/tested-pins.json`: new row `kandinsky-image-sr-package` (git-commit `ef545de2`, MIT, candidate, monthly, next review 2027-01-06); `tested-pins.md` regenerated.
    - Tests: a new case, `the shipped image stack holds Kandinsky ImageSR until its pilot`. The floor, update-step and ordering cases now run on a copy of the stack with the helper set back to candidate, assertions unchanged (image cases, and one ltx case).
  - **Red first:** the new case failed against the unheld data (1 failed: the found-ComfyUI lookup still listed Kandinsky after SeedVR2).
  - **Builder and review:**
    - A Claude Sonnet 5.5 subagent built it from the lead's brief. The lead (Claude Opus 5.5) read every diff and checked each card statement against the node check.
    - Codex (GPT-6.2 Sol, medium, read-only, Windows, through the router, one run) found 0 high, 1 medium and 4 low. It confirmed the hold on every lookup path it read (found, below the floor, unreadable version, consented install, the stable-diffusion.cpp fallback, `options`, the page).
    - Taken, all five: the card no longer says Kandinsky is offered at 0.47.0 or that an update step is shown for it while held, and the pilot gate also applies if PR #18117 merges (medium); the new case also runs ComfyUI 0.46.0 and an unreadable version on the shipped stack, with no Kandinsky pick or update reason (low; the builder showed the new assertions fail on a candidate copy at 0.46.0); the BF16 byte count is attributed to the maker listing; the plan Status no longer lists ImageSR as offered; this entry says how the three JSON config hashes were obtained.
    - The fixes made after the review had no further outside review. After the orchestrator read the PR, one wording change followed (the custom-node exception is conditional on the pilot, and the install steps are for the pilot only), with no outside review. The merge of `dev` at `fd2a636b` afterwards (plan file only in conflict; both Log entries and both Status changes kept) had no outside review.
  - **Checks:**
    - The 17 `creative-tech-triage` case files with `node --test`: 856 tests, all passed on Windows and again in WSL (Node 22.14.0).
    - `tests/creative-tech-triage.test.ts` passed 1 of 1 on each side, with both 30-second timeouts. `tests/tested-pins.test.ts` 99 passed and `tests/docs-links-and-plans-index.test.ts` 5 passed on Windows.
    - `node scripts/tested-pins.mjs --check`: ok (288 entries). The image page `--check`: current.
    - No full suite was run locally; CI runs it.
  - **Open:** the ImageSR pilot (after the Wan and MiniMax H3 pilots); re-check PR #18117 before it. Whether ComfyUI 0.47.0 meets the package's `transformers` and `diffusers` ranges.
  - **Unverified:** nothing was downloaded, installed, converted or run. Sizes and the model-file hashes come from the owners' listings; the three JSON config hashes were computed from public bytes that matched the listed Git blob IDs and sizes (as recorded in registry/tested-pins.json). The install commands and the 8 GiB heuristic are untested until the pilot.
- **2026-12-06. The USA question for the MiniMax H3 alternative (Team PIH3).** Base: `dev` at `fd2a636b` (#334 merged); `dev` at `53906250` (#335) merged in, no rebase. This is the follow-up the #334 entry left to the maintainer.
  - **The maintainer's ruling, quoted from the orchestrator's brief:** "Ask when H3 would show (Recommended)." The triage raises the USA question when a static alternative that excludes the USA would otherwise be shown: it fits, the EU/UK/Korea answer is no, and the USA answer is not known. Once answered, yes hides the alternative and no shows it. Nothing else about when the question is asked changes; Wan stays the default (D33).
  - **Shape:**
    - In `buildOptions`, the per-label work is one local function that is run twice: once with the real answers, and once with the USA answer set to "no". The question is asked when that second run picks a static entry that excludes the USA and is not already shown. It is not asked when the new pick is any other entry, and the route-count check of the route question plays no part.
    - The default pick, the mark, the route question and the option order are unchanged. The fetch region gate from #334 is unchanged.
    - An explicit `null`, or any other value outside the allowed strings, for `regionUs` or `regionEuUkKr` is now refused by `buildOptions`. Before, a `null` USA answer acted like "no" and showed H3. `undefined` still means not given, as in #333.
    - `references/asking.md` says `regionUs` is also asked for such an alternative, and the Status and Region bullets of the H3 section in `references/video.md` say the same. `SKILL.md` is unchanged.
  - **Red first:**
    - U1 to U8 against the old `triage.mjs`: 27 passed and 3 failed (U1 the question is raised, U7 D33 in the asking situation, U8 null refused).
    - After the review, U9 and U11 against the first fix: 31 passed and 2 failed.
    - Mutations by the lead:
      - Dropping the "USA unknown" condition turns U5 red.
      - Dropping the "is the new pick static and USA-excluded" check turns U12 red (33 passed, 1 failed).
      - Dropping the "EU/UK/Korea is no" precondition turns nothing red: the second run already hides H3 when that answer is yes, so the precondition only saves work.
    - U10 and U12 are guards that cannot be red against the first fix. U12 needs a reordered route order, a copy of shipped data that no shipped stack uses.
  - **Builder and review:**
    - A Claude Sonnet 5.5 subagent built it from the lead's briefs, and the lead (Claude Opus 5.5) read every diff.
    - Codex (GPT-6.2 Sol, medium, read-only, Windows, through the router) reviewed `fd2a636b..7230bb6d`: 0 high, 4 medium, 2 low. Its first attempt could not run git in the worktree, so it read a diff file instead.
    - Taken, 5:
      - three mediums, all fixed by the exact rule above: a fallback entry under the same label, an unrelated pick appearing under "no", and the single-route check;
      - the Status bullet, which still promised no note;
      - U3, which now passes the USA answer explicitly.
    - Declined, 1: refusing an explicitly passed `undefined`, which means not given, as in #333.
    - The fixes had no further outside review.
  - **Checks (on the merged tip `d634b8bb`):**
    - The `creative-tech-triage` case files passed with `node --test` (30-second test timeout): 890 tests, 0 failed, on Windows (Node 24.18.0) and in WSL (Node 22.14.0). The H3 file has 34 cases.
    - `tests/creative-tech-triage.test.ts`, `tests/tested-pins.test.ts` and `tests/docs-links-and-plans-index.test.ts` gave 105 passed on each side, with both 30-second timeouts.
    - The video page `--check` exited 0, and `npm run typecheck` exited 0.
    - No full suite was run locally; CI runs it.
  - **Not verified:** no real triage session has asked the question yet. Nothing was downloaded, installed or run for this change.

- **2026-12-06. The Python tier downloads its locked wheels itself and resumes a stopped download (Team PILOT).** Base: `dev` at `1bc20532`; `dev` at `53906250` (#334, #335) and then at `47fe49dd` (#336) merged in. Cause: the TripoSR pilot's setup.
  - **The pilot so far** (RTX 4080 SUPER, Windows 11, the stand-alone uv 0.13.5):
    - Fetch: 7 files verified in 2,171 s, about 7.8 Mbit/s.
    - Setup: stopped by the fixed 20-minute cap on the `uv pip install` step, at about 12 Mbit/s, with 1.55 GB of a package set the heuristic puts at 6 GB.
    - Everything was cleaned up, so a retry would have started from zero and stopped again.
    - The torchmcubes build never started, so R3 (CMake 4.0.1) and R4 (MSVC 14.40 with CUDA 12.9) are still untested.
    - No retry until this change is merged and the maintainer gives a new go-ahead.
  - **Why not keep uv's cache:** uv's documentation does not say whether a cache hit is checked against `--require-hashes`. It also says the cache must never be modified directly, and uv 0.13.0 changed its format. So keeping that cache cannot be shown to keep the hash lock.
  - **What changed:**
    - Setup now reads the PEP 691 listing on PyPI for each distinct lock row and, only when PyPI has nothing fitting (403 or 404 count as absent), the lock index's PEP 503 HTML listing.
    - It picks one file per row whose SHA-256 is in the lock, by a fixed order. No tie is refused, musllinux never fits, and among equals the oldest manylinux, then the file name, decides.
    - File names are checked strictly before anything is written.
    - Files are accepted only over https from `files.pythonhosted.org` or `download-r2.pytorch.org` (the host the PyTorch index's links name), with no credentials, query or redirect.
    - Each file streams to a `.part` file, hashed on the way, under a no-progress rule. Both thresholds are ours: no bytes for 5 minutes, or 8 hours for one attempt's download step in all. A file is also limited to its listed size, or 4 GiB when the listing gives none.
    - `uv pip install` then runs `--offline --no-index --find-links <store> --require-hashes` with no network variables. Every store wheel is re-hashed just before the install.
    - The store `media/models/3d/.python/<entry>/downloads-<16 hex of the lock>/` is kept on every stop except a verification failure, and the message gives count, bytes and path.
    - A retry re-hashes the kept files and downloads only the missing ones. A leftover `.part` is deleted, so a cut-off file restarts from zero. `downloads.json` is a report only.
    - The store is removed on success and on any verification failure, including an unknown file or a link in the store.
    - The disk heuristic counts the environment twice (the store sits beside the environment until setup ends).
    - The dry run states the two limits and any kept files.
    - `setupDigest`, `pythonTierApproved`, the consents and the locks are unchanged.
  - **Proof against the real listings:** for TripoSR `windows-x86_64-cu126`, the lock the pilot uses, the branch's own selection code chose a file for 70 of 70 rows. Every chosen hash is in its lock row: 68 files are on files.pythonhosted.org and torch and torchvision are on download-r2.pytorch.org. The read was listing pages only, with no wheel requested. The orchestrator had earlier read the PyTorch listing itself between 14:42 and 14:46 (+01:00). Every other lock is not checked against a listing.
  - **Red first:** the cases were written before the code and run against stubs: 91 new cases failed and the 191 existing python-tier cases passed.
  - **Builder and review:**
    - Claude Sonnet 5.5 subagents wrote the cases and the code from the lead's briefs. The lead (Claude Opus 5.5) read every diff, fixed one test-helper slip (the new stream trap changed the shape of the shared call record, which broke nine video and image cases) and wrote the docs.
    - Codex (GPT-6.2 Sol, medium, read-only, through the router, one run) found 0 high, 9 medium and 2 low.
    - Taken: duplicate lock rows now select against the intersection of their hashes; the whole store is listed again right before the install; each write, rename and clean-up rechecks its path; the watchdog also covers the wait for headers and ignores empty chunks; a stream that never cancels no longer holds a stop back; short writes fail; the kept count comes from the files verified in this run; the setup disk check counts only what is still to download; a bare `?` in a wheel URL is refused; 3d.md now says what a killed run leaves.
    - Declined: a failure before setup reaches the store (a source file that does not verify, a listing) leaves an existing store alone, because it says nothing about the wheels; and the glibc floor, because the Skill does not know the host's glibc (now a stated limit in 3d.md).
    - Each fix got a case that was seen failing first. The fixes had no further outside review.
  - **Checks (merge tip `58215d81`; only this Log text changed after it):**
    - The 17 `creative-tech-triage` case files with `node --test`: 976 tests, all passed on Windows (Node 24.18.0) and in WSL (Node 22.14.0). Among them python-tier and the new wheel-store cases file.
    - `tests/creative-tech-triage.test.ts` passed 1 of 1 on Windows with both 30-second timeouts. In WSL the vitest wrapper cannot load this worktree's Windows-installed rollup, so the WSL evidence is the 17 case files above.
    - `npm run typecheck` exited 0.
    - No pin and no lock changed. `SKILL.md` did not change. No full suite was run locally; CI runs it.
  - **CI fix (no outside review):** the first CI run failed one test, `tests/skill-layout.test.ts`, because the new `scripts/wheel-store.mjs` was not named in `SKILL.md`. Every file under a Skill's `scripts/` must be, and the check has no way to declare an imported-only module. `SKILL.md` is at its character limit, so the module's code moved into `convert-stack.mjs`, its only user. The cases now import from there, and no behaviour changed. Checks on the fixed tip: `tests/skill-layout.test.ts` and `tests/creative-tech-triage.test.ts` passed on Windows (84 tests, both 30-second timeouts); the 17 case files passed 976 of 976 on Windows and in WSL (Node 22.14.0); `npm run typecheck` exited 0. In WSL the vitest files cannot run with this worktree's Windows-installed rollup.
  - **Follow-ups:**
    - The conversion route's own install (trellis.cpp's converter, `convert-stack.mjs` near line 816) still uses one `uv pip install` with network access and the 20-minute cap.
    - A killed run leaves the lock and its `run-*` folder behind, and setup refuses until they are deleted. That is not new, and the kept wheels survive it.
  - **Unverified:** nothing was installed or run against the network; no real wheel was downloaded and no real uv install ran. The selection proof read listing pages only. Whether uv accepts the store with `--find-links` for local-version wheels such as `torch-2.14.1+cu126` is shown only by the pilot retry, which needs the maintainer's new go-ahead after this merges.
- **2026-12-06. Setup retries a file on connection errors, keeps a failed tool's output, and binds the Visual Studio build of a CUDA extension (Team PILOT).** Base: `dev` at `bda4fd6a` (#337 merged). Cause: the TripoSR pilot's setup attempts after #337.
  - **The pilot after #337** (RTX 4080 SUPER, Windows 11, uv 0.13.5, CMake 4.0.1, MSVC 14.40.33807, CUDA 12.9):
    - Attempt 08: 57 of 68 files were downloaded and verified, torch (2,602,753,858 bytes) among them. Then a single `fetch failed` on the next file stopped setup with exit 4. The kept store worked as designed.
    - Attempt 08b: the 11 missing files arrived in under 3 minutes, and the offline install from the store passed, including the `+cu126` wheels. Then `uv build` of torchmcubes failed with exit code 2, and its output was lost: `call()` dropped it and the clean-up removed the run folder.
  - **Diagnostic builds by hand** (outside the Skill, with the Skill's own command, trimmed PATH and allowed environment, from the kept wheels, offline):
    - Run 1 repeated the failure. With no generator set, CMake chose "Visual Studio 17 2022". MSBuild then took the newest CUDA build customization in Visual Studio (13.0) instead of the bound 12.9 toolkit, and failed with "The CUDA Toolkit directory '' does not exist".
    - A Ninja variation failed for lack of `rc.exe` on the trimmed PATH. A variation with the Visual Studio generator and a `cuda=` toolset built the wheel.
    - Run 3, with this change's generator values, built the wheel but used the x86-hosted compiler. The reason is Visual Studio's `Microsoft.Cpp.ToolsetLocation.props`: it turns an x64 tool request back into x86 when `PROCESSOR_ARCHITECTURE` is not AMD64, and that variable was not in the allowed environment.
    - Run 4, with the final values, built the wheel with `HostX64\x64` at 14.40.33807 for cl, link and nvcc's `-ccbin`, and no x86-hosted tool in the log.
    - These are hand builds. The Skill's own setup run 08c is still what shows R3 (CMake 4.0.1) and R4 (MSVC 14.40 with CUDA 12.9) for the Skill. A successful Skill build keeps no build output, so 08c cannot show which compiler ran; the hand-build logs are that evidence.
  - **What changed in `creative-tech-triage`** (`convert-stack.mjs`, `references/3d.md`; `SKILL.md` unchanged):
    - **Retries:** a wheel download gets up to 3 tries on a rejected fetch, a read that throws, HTTP 5xx or 429, with waits of 2 s and 8 s inside the 8-hour limit.
      - A retried file starts again from zero; resuming a part-done large file is not done.
      - Never retried: a hash or size mismatch, a file larger than its limit, other 4xx, the idle and cap stops, a path recheck failure, and a part file that cannot be reset.
      - A failure at or past the deadline is the cap stop.
    - **A failed tool's output:** the runner keeps the tail of stdout and stderr in arrival order, on timeout and error too. A failed setup tool's message shows the last 40 lines, sanitized and labelled as data, not instructions. The whole sanitized output goes to `media/models/3d/.python/<entry>/last-failure.log`:
      - beside the downloads folder, never inside it;
      - created new and owner-only on Linux and macOS (on Windows it gets the project folder's rights);
      - replaced by the next failure, and removed on success or on a failure with no output.
      - Escape sequences (7-bit and C1), control characters and invisible format controls are removed, and the line, message and file caps hold for the final text.
    - **The Visual Studio build:** on Windows with a bound CUDA toolkit, setup sets CMAKE_GENERATOR, CMAKE_GENERATOR_INSTANCE, CMAKE_GENERATOR_PLATFORM and CMAKE_GENERATOR_TOOLSET (`cuda=<toolkit>,version=<MSVC version>,host=<host>`), all derived from the bound `cl.exe` path. It also passes `PROCESSOR_ARCHITECTURE` (AMD64, ARM64 or x86, checked against the compiler's host).
      - CMake 4.0's documentation for the environment variable CMAKE_GENERATOR_TOOLSET says: "This value is only applied if CMAKE_GENERATOR is set." So the values always go as a set.
      - Setup stops with exit 2 before any build when any value cannot be derived. That covers: an unknown Visual Studio folder; a path with two "Microsoft Visual Studio" segments; a comma or equals sign in the instance or toolkit path; a version that is not three numbers; a target that does not match the lock; a host other than x64 or x86; no bound cmake, or a bound cmake whose `-E capabilities` does not list the generator; and a missing, unknown or contradicting `PROCESSOR_ARCHITECTURE`. For x86 on an x64-hosted compiler, the message says to run setup with a 64-bit Node.
      - The values are in `setupDigest` and on the dry run's build line. Digests without these values are byte-identical. On the pilot machine the digest changes, so attempt 08c needs a new recorded approval on the merged code's dry run.
  - **Builder and review:**
    - A Claude Sonnet 5.5 subagent wrote the cases (each seen failing first) and the code, in four rounds, from the lead's briefs. The lead (Claude Opus 5.5) read every diff and changed the message label to "last N of M lines".
    - Codex run 1 (GPT-6.2 Sol, medium, read-only, through the router), on the retries and the kept output: 0 high, 5 medium, 5 low.
      - Taken: the runner keeps the tail and returns it on timeout; a temp file is removed only if this call created it; an unresettable part file ends the retries; the deadline is checked before counting tries; the sanitizer consumes C1 and string sequences and format controls; the caps hold for the final text and the log keeps whole lines; a stale log is removed.
      - Declined: an ancestor-directory swap race (the same threat model as the rest of setup); a Windows owner-only ACL (now a stated limit); a clean-up error that replaces the diagnostic, and the early lock release (both older than this change; follow-ups); an empty store removed after the first file fails 3 times; a verified file that settles a moment past the deadline is kept. Refused redirects stay retried.
    - Codex run 2 (the same model, narrow), on the generator binding only: 0 high, 4 medium, 3 low.
      - Taken: the bound cmake must list the generator; instance paths with a comma or equals sign, and paths with two "Microsoft Visual Studio" segments, are refused; the target must match the lock; hosts are limited to x64 and x86; the version must be three numbers.
      - Declined: an automated Windows build test with the real backend. It is not done; the hand builds stand in for it.
    - The no-bound-cmake stop and the `PROCESSOR_ARCHITECTURE` change came after both Codex runs: no outside review.
  - **Checks (tip `c4b4d01c`; only this Log text changed after it):**
    - The `creative-tech-triage` case files with `node --test`: 1081 tests, all passed on Windows (Node 24.18.0) and in WSL (Node 22.14.0).
    - `tests/skill-layout.test.ts` and `tests/creative-tech-triage.test.ts` passed on Windows (84 tests).
    - `npm run typecheck` exited 0.
    - No pin and no lock changed. No full suite was run locally; CI runs it.
  - **Follow-ups:**
    - A clean-up error after a failed tool replaces the tool's message, and the lock is released before the entry folder is pruned. Both are older than this change.
    - The conversion route's own `uv pip install` (trellis.cpp's converter) still has one networked step under the 20-minute cap.
    - An automated Windows build test with the real backend.
  - **Unverified:** the Skill's own setup run with this code (08c), which needs the maintainer's new recorded approval on the merged code's dry run. Whether CMake 4.0.1 handles a Visual Studio 2017 or 2019 instance, an ARM64 target, or a second Visual Studio 2022 instance through these values is not tried.
- **2026-12-06. The wheel check allows the `.gitignore` that uv build writes (Team PILOT).** Base: `dev` at `8c264941` (#338 merged). Cause: the TripoSR pilot's setup attempt 08c.
  - **Attempt 08c** ran the merged #338 code, with a new recorded approval (setupDigest `27e56a79…a8c2`).
    - It resumed from the 68 kept wheels; each passed its hash again.
    - The offline install passed. The torchmcubes build ran with the bound Visual Studio 17 2022 generator and returned success, so it got past the 08b failure.
    - The Skill's own check then refused with "build must produce exactly one wheel of the named package" (exit 4, 652 s wall, on a line shared with another download).
    - Nothing was installed or recorded: no `python-tier.json` row was written, and the run folder was removed. The store was kept. No `last-failure.log` was written, because no tool failed.
    - R3 and R4 are still not shown by a Skill run.
  - **Cause:** real uv (0.13.5) also writes a 1-byte `.gitignore` containing `*` into the `--out-dir`. The check counted every entry of the `wheels` folder.
    - The hand builds of the #338 diagnosis already showed that `.gitignore` beside the wheel (`wheels-v2` to `v4`). Neither the lead nor the orchestrator connected it with this check.
    - The case files' fake uv wrote no `.gitignore`, so no case could see it.
    - It is not proven for 08c itself, because setup removed the run folder. The hand builds and the code are the evidence.
  - **What changed in `creative-tech-triage`** (`convert-stack.mjs`, `references/3d.md`; `SKILL.md`, the pins and the locks unchanged):
    - The `wheels` folder may hold one extra entry: `.gitignore`, as a regular file (not a symbolic link, not a folder, not a hard link: `nlink` 1) of at most 64 bytes (`UV_GITIGNORE_MAX_BYTES`).
    - Everything else is as strict as before: exactly one wheel of the named package. Any other entry, a `.gitignore` that fails these tests, or one whose `lstat` throws, refuses with the same message and exit code.
    - The `.gitignore` is never read, installed or recorded, and goes with the run folder.
    - **setupDigest does not change.** It binds the stack entry, tools, build PATH, toolkit, generator values and the runner's hash, not `convert-stack.mjs` itself. So the recorded approval `27e56a79…a8c2` still holds on the pilot machine, and only the next setup attempt needs a new go-ahead.
  - **Other strict listings,** checked by reading (lead and Codex agree):
    - Only the wheel check lists a folder strictly after a real tool has written into it.
    - The venv, which uv also fills with `.gitignore`, `.lock` and `CACHEDIR.TAG`, is never listed.
    - The store is listed before the offline install, not after; uv only reads it.
    - The conversion route checks named outputs.
    - One unknown remains: `verifyCode` checks the maker code folder strictly before every tool call, and the smoke run uses that folder as its working directory. Whether the runner or a library writes a file there is not known until a smoke run.
  - **Hand rehearsal of the remaining steps** (outside the Skill, in the diagnostic folder, on the maintainer's go-ahead):
    - The Skill's own built-wheel install command, with its base environment, installed the run 4 wheel offline (exit 0, 0.6 s); the wheel's hash was the same before and after.
    - One `-I -B` import of `torchmcubes` printed its `site-packages` path (exit 0) with no warning.
  - **Builder and review:**
    - A Claude Sonnet 5.5 subagent wrote the cases and the code in two rounds from the lead's briefs. In round 1, 42 cases failed before the change: the 40 existing pass cases, once the fake uv writes `.gitignore`, the new pass case, and the 64-byte half of the size case. In round 2, the hard-link case failed first. The name and lstat cases already passed, since the check was exact before. The lead (Claude Opus 5.5) read every diff.
    - Codex (GPT-6.2 Sol, medium, read-only, through the router), one narrow run on the first commit: 0 high, 0 medium, 4 low.
      - Taken: a hard-linked `.gitignore` refuses; cases for `.GITIGNORE`, a trailing dot or space and a failed `lstat`, injected at the listing boundary; the install assertion counts exactly one install from the `wheels` folder and no `.gitignore` argument anywhere; the docs sentence names the `wheels` folder and every entry.
      - Declined: a second listing of the folder just before the install. A concurrent writer inside the run folder is the same threat model as the earlier declined races in this tier.
    - The round 2 fixes had no outside review.
  - **Checks (tip `d1896cc8`; only this Log text changed after it):**
    - The `creative-tech-triage` case files with `node --test --test-timeout=30000`: 1092 tests, all passed, none skipped, on Windows (Node 24.18.0) and in WSL (Node 22.14.0).
    - `tests/creative-tech-triage.test.ts` and `tests/skill-layout.test.ts`: 84 tests passed on Windows.
    - `npm run typecheck` exited 0.
    - No full suite was run locally; CI runs it.
  - **Follow-ups:**
    - From #338: in `sanitizeOutput`, the optional end of a string sequence is written `(?:\u0007|\u001b\|\u009c)` in the regex source. That means BEL, or the three-character sequence ESC, a literal bar, U+009C (the escaped bar is not an alternative). What was meant is BEL, or ESC followed by a backslash (the 7-bit string terminator), or U+009C alone; in the regex source that needs two backslashes before the bar: `(?:\u0007|\u001b\\|\u009c)`. Judged harmless in the #338 review; a stray backslash may be left in the shown output.
    - From #338: `RETRY_WAITS_MS` holds 30000, which is never used with `MAX_TRIES` 3, and the case-file comment says "(2, 8 and 30 seconds)".
    - From #338: the comment above `downloadWheel` that the `wheelFailure` rename changed.
    - Earlier follow-ups stand: the clean-up error that replaces a tool's message, the early lock release, the conversion route's networked install, and an automated Windows build test with the real backend.
  - **Unverified:** the Skill's own setup run with this code (attempt 08d, which needs its own go-ahead), and with it R3 and R4 for a Skill run. The hard-link refusal relies on `lstat`'s `nlink`, which was seen only on NTFS (Windows) and on the WSL side where the cases ran; other file systems are not tried. The size and content of uv's `.gitignore` are known for uv 0.13.5 only.

- **2026-12-07. Wan 2.2 TI2V-5B sampling flags on stable-diffusion.cpp, and the picture rule for pilots (Team NODE).** Base: `dev` at `5ecc15a2`. All the runs below took place on one machine with a 16 GB card. They used the f16 files (the same pins as Pilot B), the pin `0d71f963`, 20 steps, euler and the maker's standard negative prompt. Each run had the maintainer's go-ahead.
  - **Correction to Pilot B (S0):** Pilot B's clip in the 2026-12-04 entry was not usable: the lower part of every frame was near black. Its picture was not judged at the time; that entry recorded only time and memory marks, which stand.
  - **The picture rule, for every pilot from now on:** no pilot run counts as passed until its output has been looked at. The lead views it, and a contact sheet goes to the maintainer.
    - The picture mark used here: a five-frame contact sheet of the decoded clip, viewed by the lead, with a judgement in words on the whole picture (lit and natural, not only lit).
    - Two numbers sit beside it, on full-range luma: the median ratio r of the bottom third's mean to the top third's, and the lowest mean of the bottom sixth.
    - The numbers are a guide, not the gate. Here r ≥ 0.250 was set from one ComfyUI clip, and the bottom sixth had to be ≥ 9.
    - C3 missed r (0.2140) and is usable by its picture; F2 passed both numbers and was garish.
  - **Tiling isolation** (2026-12-06, cfg 6.0 and shift 3.0 as on the tool's Wan page; until this slice the catalog's smoke command passed the shift 3.0 and its flag paragraph named the cfg 6.0):
    - R0 used Pilot B's size and flags at 17 frames instead of its 121 (1280x704, `--offload-to-cpu --max-vram 6 --vae-tiling --temporal-tiling`; 22:18:04–22:19:53): r 0.0417, dark.
    - R1 to R4 (832x480, 33 frames; 22:21:07–22:29:09) dropped the flags one by one, down to none in R4. Each ended dark with the same final latent, r 0.0435 to 0.0430.
    - So `--vae-tiling`, `--temporal-tiling`, the `--max-vram` budget and the VAE decode are not the cause; the fault is already in the final latent.
    - F1 (seed 43; 22:49:59–22:50:38): r 0.0645, dark.
    - F2 (a bright prompt; 22:52:31–22:53:09): r 0.5214, lit but garish, so not usable.
    - F3 (480x832; 22:54:27–22:55:02): r 0.0017, dark.
    - F4 (the DiT's flash attention off; 22:56:09–22:57:00): r 0.0417, dark.
    - Seed, orientation and flash attention are not the cause either.
  - **The sampling pair** (cfg and shift changed together, so these runs do not separate which of the two matters):
    - G1 (cfg 5.0, shift 5.0, otherwise R4; 23:39:42–23:40:22): r 0.2632, lit and natural, usable.
    - C1 (seed 43; 2026-12-07 00:13:36–00:14:14): r 0.4263, usable.
    - C2 (the bright prompt; 00:15:13–00:15:48): r 0.6294, usable.
    - C3 (R0's case at the new pair; 00:16:52–00:18:40): r 0.2140, a dim scene, usable by its picture.
    - Reading the pinned source found no bug in the latent scaling, the positions or the tiler. The runtime's own default shift for this model is 5.0 (`src/model/integrations/wan.cpp` lines 117–127), which the page's 3.0 overrides.
  - **What changed:**
    - `references/video.md`: the Wan smoke command takes its sampling flags per model, and the 5B model gets the maker's `--cfg-scale 5.0 --flow-shift 5.0`, with the sources and the evidence.
    - A14B and the 1.3B model keep the Wan page's flags, marked unverified, with the maker's values named.
    - The smoke check names a clip that is lit at the top and near black below as the sign of wrong sampling flags seen here, to check first.
    - A new case in `creative-tech-triage-video.cases.mjs` pins the 5B pair and the per-model form.
  - **What the runs do not show:**
    - `--max-vram 6` on a 16 GB card is a weak stand-in for an 8 GB card: C3 peaked at 11,920 MiB (11.64 GiB) on the whole card.
    - The `proj` latent preview is not a reliable gate. It was dark in G1 and C3 while the clips were lit.
    - The `q6_k` rung, a real 8 or 12 GB card, a 121-frame clip, and A14B and the 1.3B model at the maker's values are untested.
  - **Builder and review:** a Claude Sonnet 5.5 subagent applied the lead's exact text and wrote the case in two rounds; the lead (Claude Opus 5.5) read every changed line of `video.md` word by word. The case failed first on a 6.0 / 3.0 pair, on a shared `--flow-shift 3.0` outside the per-model list and on a missing 1.3B clause.
    - Codex (GPT-6.2 Sol, medium, read-only, through the router), one run on the first commit: 0 high, 3 medium, 4 low.
      - Taken (5): the dark-lower-part sentence speaks of the 5B pilot and says to check the flags first, and the Log says that cfg and shift changed together; the case reads the smoke section only and pins the whole placeholder; the Log says what the old command passed; the Log says R0 used 17 frames (Pilot B 121); the Status line names this slice.
      - Declined as text this slice does not touch (follow-ups): the optional brackets around `--high-noise-diffusion-model`, which A14B needs; and the provenance of the example size and of `-i` for A14B image-to-video in the flag paragraph.
  - **Checks (tip `163a8a96`; only this Log text and the Status line changed after it, and `tests/docs-links-and-plans-index.test.ts` passed again on the final tip):** the `creative-tech-triage` case files with `node --test --test-timeout=30000`, 1093 tests, all passed on Windows (Node 24.18.0) and in WSL (Node 22.14.0); `tests/skill-layout.test.ts`, `tests/creative-tech-triage.test.ts` and `tests/docs-links-and-plans-index.test.ts`, 89 passed on Windows; `npm run typecheck` exited 0. No full suite was run locally; CI runs it.
  - **The maintainer's ruling (2026-12-07):** A14B and the 1.3B model keep the Wan page's flags, marked unverified ("Yes, leave them"). A test of those two models is a follow-up.

- **2026-12-07 to 2026-12-10. Kandinsky ImageSR 2.0 pilot (Team NODE).** Base: `dev` at `20ee38b0` (#340 merged). Follows the hold of 2026-12-06 (entry above). The pilot ran on one 16 GB NVIDIA card in a fresh ComfyUI copy at `5f0c464482f21e119f2c5e99ab37732d208ce079` (ComfyUI 0.47.0, Python 3.13.11, PyTorch 2.11.0+cu130), in a separate pilot folder outside the repository. Every download, install and run followed the orchestrator's decision under the maintainer's delegation of 2026-12-07, except the hf CLI transfer below (the maintainer's own test) and run 3 (the maintainer's go-ahead of 2026-12-10). The security search of 2026-12-07 (the Hub and GitHub at the pins, the Comfy Registry, OSV, a web search and the node's code) flagged nothing for ImageSR and flagged VSR (see "The VSR skip").
  - **Install path locked by hash:**
    - torch 2.11.0 and torchvision 0.26.0 from the cu130 build, and 86 PyPI packages, each installed from a hash-locked list (the lists were copied from an earlier pilot copy, SHA-256 equal; 71 s and 237 s). `pip check` was clean and the venv's freeze had 88 lines.
    - Dry run (49 s) of the package from the pinned commit `ef545de25a07f03b6dc2cc533b13ac73245fdb2d`: it would install 13 packages, with `huggingface_hub` 2.6.0 to 1.33.0 and `transformers` 5.26.0 to 5.24.1 as downgrades (as predicted) and `lazy-importer` 0.1.0 as one package the prediction missed (pulled in by `importlib_metadata` 10.2.0; one release, 2026-10-20, a PyPI provenance attestation for its GitHub repository). The freeze before and after the dry run was equal. OSV had no entries for the 12 PyPI versions or the 6 build-environment versions, and every hash in the report equalled the SHA-256 of that wheel on PyPI's listing (12 of 12).
    - A 12-line lock was built from the dry run's own archive hashes (SHA-256 of the file `7f759038…`, 1,173 bytes). The real install ran it with `--require-hashes --no-deps`, then the package from git at `ef545de2` with `--no-deps --build-constraint` (build backend hatchling 1.33.0 and five more build packages, from the cache). `pip check`: "No broken requirements found." Freeze: +13 lines (exactly the dry run's list) and −2 (the two downgrades); `hf-xet` stays 1.8.0. That is P7, shown.
    - The eight `comfyui/` files were hash-checked in staging against the 47-file listing at the pin (the plan had said 48) and copied to `custom_nodes\kandinsky-imagesr`; all matched (22,914 bytes).
  - **Model files:**
    - The INT8 ConvRot file (4,002,479,920 B, SHA-256 `0235bdb1…f084`) was downloaded with the hf CLI's xet transfer as the maintainer's own test: 2,236 s wall, 14.32 Mbit/s. Its script reported "FAILED" by its own bug (an empty exit code from `Start-Process` counted as non-zero), so nothing was moved; the file was then hash-checked in staging and placed (the orchestrator's decision under the maintainer's delegation of 2026-12-07), with the size and SHA-256 matching again in place. The aria2 fallback was withdrawn and not run.
    - The base repository's three JSON files and the VAE (167,666,902 B, `f5b59a26…40a3`) came by aria2 at the pinned revision, each with size and SHA-256 matching the pins.
  - **The hf CLI's unasked files:** in the pilot's `HF_HOME` it wrote `.agent_harnesses.json` (9,285 bytes), two update-check markers (`.check_for_update_done`, `.check_for_skill_update_done`, 0 bytes) and an empty xet staging folder. Nothing was deleted. Whether its update check went out is unverified: the xet log (hf_xet's own traffic only) names only the xet CAS server and the CDN, and the CLI's check would be a Python request that neither that log nor stderr shows. The 2.6.0 source that does it was replaced by 1.33.0 at the real install, so it was not read.
  - **The boot:** ComfyUI answered in about 63 s with the node; 708 node classes (706 before the node), the two new nodes `LoadKandinskyImageSR` and `KandinskyImageSRUpscale`; no traceback or import failure; the server listened on 127.0.0.1 only; no non-loopback connection; the `HF_HOME` unchanged (no `hub\models--*`); `pip check` clean.
  - **The three runs** (offline settings: `HF_HUB_OFFLINE=1`, `TRANSFORMERS_OFFLINE=1`, an `HF_HOME` that held only the hf CLI's own files (above) and no model cache; `model` and `transformer_weights` set to the local files; card idle 1,763 MiB for runs 1 and 2 and 1,787 MiB for run 3):
    - Run 1 (a synthetic 384x288 picture to 1536x1152, x4; 2026-12-07 02:51:50 to 02:53:39): "Prompt executed in" 11.39 s; card peak above idle +8,803.9 MiB (peak 10,567 MiB). PSNR against the truth picture 20.81 dB, against 20.70 dB for plain bicubic (a record, not a mark).
    - Run 2 (768x576 to 3072x2304, x4; 02:58:42 to 02:59:43): "Prompt executed in" 12.95 s; card peak above idle +8,932 MiB (peak 10,695 MiB); no out-of-memory error; no ground truth at this size, so no PSNR and a comparison with bicubic only.
    - Run 3 (2026-12-10 13:49:14 to 13:51:30; the maintainer's go-ahead of 2026-12-10, "A locally made picture" and "H3 clip frames"): one 1344x768 frame of an earlier MiniMax H3 pilot clip, made on this machine, was reduced with bicubic to a quarter of its side (336x192) and enlarged x4 back to 1344x768, so the original frame is the ground truth. "Prompt executed in" 10.03 s; card peak above idle +8,771 MiB (peak 10,558 MiB, idle 1,787 MiB). PSNR against the frame 25.72 dB, against 28.16 dB for plain bicubic (a record, not a mark). The frame is itself a video model's output, not a camera photo, and the person in it is generated.
    - Headroom: runs 1 and 2 differ by four times the pixels and about 130 MiB at the peak, which suggests the node works in tiles. That is two runs on one card, not a rule.
  - **P1 to P5 as shown; P6 (quality) is marked "Good, with a warning".** P1 (loads), P2 (a run finishes, 1536x1152, 3072x2304 and 1344x768, not blank, no NaN), P3 (local files), P4 (no fetch: no non-loopback connection seen by a once-a-second check in runs 2 and 3, and no Hub cache written), P5 (peak and time recorded; the peak stayed under the card's 16,376 MiB) are shown; P7 is shown above. The maintainer marked P6 "Good, with a warning" on 2026-12-10; the maintainer's words were "For your second question about image SR, also we can say good with a warning." The warning: ImageSR invents detail it cannot know (a face from about 500 input pixels came out as a different face), so it is for making pictures look sharp, not for recovering what was really there; photos were not tested. The maintainer then ruled on the other two points, the status (held to candidate) and the smallest card (12 GB), after the question "Should ImageSR also go from held to candidate, with 12 GB as the smallest card it is offered to?": "Update your image SR question. Yes, all three." The 12 GB floor is the maintainer's ruling of 2026-12-10, not a measurement on a 12 GB card, and no 12 GB card was run. It rests on three runs on one 16 GB card: peaks above idle of 8,803.9, 8,932 and 8,771 MiB (about 8.6 to 8.7 GiB) and whole-card peaks of 10,558 to 10,695 MiB, plus headroom. Candidate means every fit, size and speed figure here is a heuristic until a pilot runs on such a card.
  - **Run 1's lost connection lines:** the lead's own monitor held the run 1 log file open, so every later log line failed, including the connection check. This is a gap of the measurement, not of the node. P4 was shown by runs 2 and 3: the server's processes were checked once a second from the post to success, saw no non-loopback connection, and the Hub cache stayed empty. The planned 20-second mid-run listing never fired in any run, because each execution took under 20 s (11.39 s, 12.95 s and 10.03 s).
  - **What the pictures showed** (plainly, side by side with bicubic; sheets kept in the pilot folder):
    - Run 1: the rays are crisp away from the corner, with a soft glow at the apex. The 2 px checker stays flat grey: it was lost in the input and not invented back. The coarse checker comes back sharp. The rings come back as a sharpened moiré, not as rings. The grain is a new, finer, lower-contrast texture.
    - Run 2: the rays are thin and clean almost to the apex. The rings are crisp and brighter than bicubic. The coarse checker is sharp. The 1 px checker turned into an invented diagonal weave with blotches. The grain is mostly smoothed away, with finer grain only near one edge. There are faint broad tone shifts in the sky.
    - Run 3: the output is sharper than the soft frame everywhere, with a little more contrast. The face (about 20 px wide in the input) comes back as a sharp, plausible face that is not the frame's: an older-looking face with freckles and lines. On the shelves the frame's depth-of-field blur is gone and throwing rings are drawn on every pot; one coiled pot becomes a smooth one. In the window, the specks on the glass become more and different dots, and flowers appear in soft foliage. The hands, the vase and the wheel are closest to the frame: well-formed fingers, the vase's rings, the wheel's bands. Nothing was smeared; the model invented detail, which is why its PSNR is below bicubic's.
    - So the node sharpens what the input still holds and invents detail where the input lost it.
  - **Quality on photos is untested:** runs 1 and 2 use synthetic pictures and run 3 uses a generated video frame, not a camera photo. A photo test needs a picture whose rights are clear.
  - **The VSR skip:** Kandinsky 6.0 VSR 2.0 (`kandinsky6-sr` at `45594943…`) was skipped on the orchestrator's decision under the maintainer's delegation of 2026-12-07. The Comfy Registry flagged its versions 0.1.0 and 0.1.1 (both created 2026-10-05) with the reason "policy-v0.5: insecure-deserialization"; at the pin the loaders still call `torch.load` without `weights_only=True` (`algo/checkpoint.py:73` defaults to `False`; `algo/latent_upscaler.py:131` passes `False`). Nothing of VSR was downloaded, fetched, installed or run. The maintainer's ruling of 2026-12-10: keep it out and note it. It has no catalog entry, pin or card; the helper card file carries a short "Not offered" note, and the pack is looked at again when the maker fixes the loaders.
  - **What changed:**
    - `references/helpers.md`: the Kandinsky card says what the pilot showed (the card, the copy, the install, the peaks of 8,803.9, 8,932 and 8,771 MiB above idle, synthetic pictures and one generated video frame, quality on photos not marked) and says the quality mark with its warning, the candidate status (every fit, size and speed figure is a heuristic until a pilot runs on such a card) and where the 12 GB floor comes from; the "Not offered: Kandinsky 6.0 VSR 2.0" note follows it.
    - This Log entry and the Status paragraph. `registry/tested-pins.json` is unchanged: the pins stay `candidate` by the maintainer's decision of 2026-12-10 ("both now": one pull request per pilot). `references/stacks/image.json` sets the helper from `held` to `candidate`, removes `holdReason` and sets `minCudaGiB` from 8 to 12; `image.md` is regenerated with the Skill's `page` command.
    - The hold is lifted on the maintainer's ruling of 2026-12-10 ("Update your image SR question. Yes, all three.": quality "Good, with a warning", candidate, 12 GB). That change sits in commits on top of dev `e3cb3382`: the quality mark (text only); the hold-lift re-applied (the data, the page, the card, this entry, the Status and the tests); the review fixes, with the `caution` field in the lookup and on the page; the review record; and the last commit with the orchestrator's three fixes (the custom-node clause in the caution, this commit list, the checks and review lines). The case `the shipped image stack offers Kandinsky ImageSR on ComfyUI 0.47.0 or newer and not below it` replaces the hold case and runs on the nvidia-12 sheet; the case `the shipped image stack does not offer Kandinsky ImageSR below its 12 GB floor, even at ComfyUI 0.47.0` pins the floor on an 8 GB sheet and an 11 GB copy, even at ComfyUI 0.47.0, and the install path on the 8 GB sheet; the ltx case's comment says its copy sets the helper explicitly.
    - The warning is also written where a user sees it: helpers take an optional `caution` text (validated as non-empty text when present; set on the Kandinsky helper in `image.json`), the `helpers` lookup appends ` Caution for <label>: <caution>.` to the upscaling line for every listed helper that has one (ready, blocked and install paths, both lanes), and the stack page line repeats it (`image.md` regenerated). The caution also says the helper runs only through the maker's custom node and that its install runs pip in ComfyUI's Python, which can change packages other nodes use, and that the Skill does not run that install. The shipped-stack cases assert the caution in the 12 GB found output and on the update-step line, and its absence on the 8 GB outputs, where Kandinsky is not listed. `references/helpers.md` now says the update step for Kandinsky shows only on cards that meet the 12 GiB floor, and that an unreadable ComfyUI version lists it together with the step.
  - **Builder and review:**
    - Commits A (the quality mark) and B (the hold-lift, re-applied on dev `e3cb3382`) were built by a Claude Sonnet 5.5 worker from the lead's brief. Codex (GPT-6.2 Sol, medium, read-only, Windows, through the router, one run) reviewed them: 0 high, 2 medium, 4 low. Taken: the warning is now printed in the lookup output itself through a new `caution` field (medium); the card says when the update step names Kandinsky (medium); an 8 GiB install-path assertion restored and the copy's comment names both overrides (low); the floor test quoted by its real name (low); this record (low). Declined: the face wording ("about 500 input pixels", a face about 20 px wide), the PSNR sentence and the connection wording, all kept as the orchestrator asked. A second Sonnet 5.5 worker made the fixes; the lead (Claude Opus 5.5) read every diff and re-ran the checks. The commits after the Codex run (the review fixes, the review record and the orchestrator's three fixes) had no outside review; the orchestrator read the whole diff against dev `e3cb3382` at the review-record commit.
    - A Claude Sonnet 5.5 subagent built the first commits from the lead's brief. The lead (Claude Opus 5.5) read every diff, filled in run 3, and fixed two lines that no note backed (what `HF_HOME` held; a bfloat16 line, removed).
    - Codex (GPT-6.2 Sol, medium, read-only, Windows, through the router, one run) found 0 high, 3 medium and 5 low. It confirmed that the tree before the hold-lift commit keeps the helper held in the card, the data and the page, and that the hold-lift commit offers it at 0.47.0 and newer, not at 0.46.0, with the update step for an unreadable version.
    - Taken, all eight: the hold-lift commit also changes this Log entry and the Status, so the tree before it reads as held throughout (medium); the card says the open-range install commands are unverified, because the pilot ran a hash-locked install (medium); the VSR note reports the Registry status as recorded and no longer calls a default `torch.load` safe (medium); the Status no longer says the Log records no other pilot (low); the hold-lift commit's test also runs a version above the floor, its comments match what the lookup does, and an old test comment no longer says the shipped stack holds the helper (two low, both in the hold-lift commit); this entry reports the checks and observations instead of "clean", "tiles" and "no fetch" (low); a placeholder (low; filled in the hold-lift commit).
  - **Checks (Windows, Node 24.18.0, on this tip):**
    - The `creative-tech-triage` case files with `node --test --test-timeout=30000`: 1096 tests, all passed (the shipped-stack floor case is red with `minCudaGiB` set back to 8, and green at 12; with the `caution` field removed from `image.json`, three image cases fail: `the image stack page is generated and current`, `the image stack page shows Qwen offerForCompany sentence and MOSS tokenizer slot` and `the shipped image stack offers Kandinsky ImageSR on ComfyUI 0.47.0 or newer and not below it`, and all pass with it restored). The Sonnet 5.5 worker ran the case files, tested-pins, the page checks, the three vitest files, typecheck and diff --check on the review-fix commit. The lead (Claude Opus 5.5) re-ran the same on the review-record commit: 1096 case tests passed, tested-pins ok with 293 entries, both pages current, 89 vitest passed, typecheck 0, diff --check clean. On the last commit the Sonnet 5.5 worker ran the image and ltx case files (99 passed), the image page check (current), the plans test (5 passed), typecheck (0) and diff --check (clean), and showed three image cases red without the custom-node clause; the lead then re-ran all the case files (1096 passed), tested-pins (ok, 293 entries), both page checks (current), the three vitest files (89 passed) and typecheck (0) on it, before this line was filled in.
    - `node scripts/tested-pins.mjs --check`: ok (293 entries). The image page `--check`: current.
    - `tests/docs-links-and-plans-index.test.ts`, `tests/skill-layout.test.ts` and `tests/creative-tech-triage.test.ts`: 89 passed. `npm run typecheck` exited 0; `git diff --check` was clean.
    - No full suite was run locally, and there was no WSL run; CI runs the suite.
  - **Open:** a pilot on a 12 GB card (the floor is the maintainer's ruling, not a measurement); a photo test with a picture whose rights are clear; ComfyUI PR #18117 (open and unmerged, head `eca1dc8e`, on 2026-12-07; re-check before any pick); the install commands on the card are the open-range form, not the hash-locked form the pilot ran (the lock file is not in the repository); the maker's `main` moved on both Hub repositories and on the GitHub repository after the pins (read 2026-12-07; the pins stay); the 12 GB floor against more runs; VSR, when the maker fixes the loaders.
  - **Unverified:** whether the hf CLI's update check went out; run 1's connection lines (lost); the 20-second mid-run listings (never fired); headroom beyond these runs on one card; how the node treats photos; whether the xet transfer wrote the file sparsely (it cannot be told on Windows); the Registry zip against the commits (not downloaded); any run on a 12 GB card (none was run). Nothing here was run on a real 8 GB card.

- **2026-12-10. MiniMax H3 in ComfyUI: one run at each size and one with the turbo LoRA (Team PIH3).** Base: `dev` at `20ee38b0` (#340). Records the H3 runs on one machine and updates the entry's text. The five pins stay `candidate`; the pilot-record commit, `46daafbd`, adds the entry's pilot record (below).
  - **Go-aheads:**
    - The runs of 2026-12-07 (864x480 and 1344x768, the LoRA off) were the orchestrator's decisions under the maintainer's delegation of 2026-12-07.
    - The LoRA run of 2026-12-10 was the maintainer's ("Turbo only", 2026-12-10): no second ComfyUI copy, no pi-H3 adapter and no custom node pack.
    - The maintainer listened to both clips without the LoRA on 2026-12-10 and found the sound usable. The LoRA clip's sound was measured only.
  - **Setup, outside the repository:**
    - Machine: a 16 GB NVIDIA card (16,376 MiB) with 96 GiB (about 103 GB) of system memory, on Windows 11.
    - ComfyUI 0.47.0 in a fresh copy with its default loader (DynamicVRAM), custom and partner nodes off. Its boot check listed every class of the template.
    - The five files of the package at `4b53a351`, each hash-checked against its pin.
    - The text-to-video template at `e7cd011d`, its prompt replaced by one test prompt, its seed and every other setting as shipped.
    - One run per case, 60 minutes at most, no retry on an out-of-memory.
  - **Runs:**

    | Case | Size | Steps, LoRA | Queue to clip | Card peak (of 16,376 MiB) | ComfyUI working set peak |
    |---|---|---|---|---|---|
    | A, 2026-12-07 | 864x480 (selector 0.4, as shipped) | 20, off | 340.5 s | 15,533 MiB | 42,845 MiB |
    | A2, 2026-12-07 | 1344x768 (selector 0.98) | 20, off | 630 s | 15,545 MiB | 43,917 MiB |
    | A3, 2026-12-10 | 1344x768 (selector 0.98) | 8, on | 453 s | sampled 15,517 MiB at 5-second samples; one outside reading of 15,528 MiB | 43,904 MiB |

    - A3 changed one input against A2: the template's "Enable Lightning LoRA" switch. That switch routes the model through the LoRA loader and the step count from 20 to 8.
    - A3's log reads "208 patches attached" on the diffusion model (A2: 0) and ends "8/8 [03:24<00:00, 25.59s/it]".
    - Each step took the same time as A2's (about 25.5 s). Step 1 also showed about 2 minutes of "Model Initializing", which A2 did not; reading that as the LoRA being applied is the lead's, not verified.
    - So the LoRA saved time; the measured card and memory peaks were similar.
    - It also changed the picture: the same prompt and seed gave a different scene (clothes, room, props). A2 and A3 are two clips of one prompt, not one clip at two step counts.
  - **Clips:** each was looked at frame by frame by the lead and judged by the orchestrator: passed, with a usable clip and these defects.
    - **A:** the vase changes shape across the cut and does not rise; streaks at the fingertips at 3.2 s; the face cut off by the frame.
    - **A2:** the vase rises and keeps its shape across the cut, and the face is visible. An over-long, oddly bent finger at 4.0 to 5.0 s; a knob-like thumb tip.
    - **A3:** the vase rises, and the face is visible. A raised, slightly long index finger at 3.2 to 5.0 s; clay-coated fingers merging with the clay.
    - **A2 and A3:** the cut comes at 2.917 s instead of the prompted 3.000 s, and the close-up has no window light.
    - Loudness: A -34.2 LUFS, A2 -13.6 LUFS, A3 -12.1 LUFS.
  - **What changed:**
    - In `references/stacks/video.json`, the H3 entry's `fitNote`, `minimumNote` and `recommendedNote` now give these runs and what they do not cover. `stacks/video.md` was regenerated with the Skill's `page` command.
    - `references/video.md`: the H3 Status bullet says "run by us once at each size, on one machine; not a pilot record" (the pilot-record commit, `46daafbd`, replaces that bullet, below), and a new "Runs" bullet gives the figures, the defects and what was not tested. The Fit and LoRA bullets cite the runs.
    - The Status line and "Start here" in this plan.
    - The H3 case file's wording checks follow the new text.
    - The 16 and 24 GiB figures, the memory rule, `untested` and the pins are unchanged.
    - **The pilot record (the orchestrator's proposal of 2026-12-10; the maintainer's ruling of 2026-12-10 on keeping it in this pull request: "Keep it"):** `pilots` names `nvidia-16gb` on 2026-12-10, with the evidence above; it is the first entry on `dev` to fill `pilots`. The alternative label reads "Another model for video: MiniMax H3, one pilot on a 16 GB card". The H3 Status bullet in `references/video.md` becomes "one pilot on a 16 GB card" and says why `untested` stays. `untested: true` stays because it is the switch that shows the fit note with the figures and limits. Effect: a 16 GB machine no longer sees "unverified on nvidia-16gb" on the H3 card; a 24 GB machine still sees "unverified on nvidia-24gb"; no mark changes, since H3 is never the pick (D33). The class covers every 16 GB card whatever its system memory; the pilot machine had 96 GiB (about 103 GB), and less is not tested.
  - **What the runs do not show:**
    - any other card, or one below 16 GB;
    - less system memory (the rule asks for 47.06 GiB);
    - image to video;
    - the 4-step turbo LoRA;
    - a second run of any case.
  - **Builder and review:** a Claude Sonnet 5.5 subagent applied the exact texts written by the team lead (Claude Opus 5.5) for the entry text, the review fixes and the pilot record; the lead filled in this Builder, review and Checks text and corrected one sentence of the pilot record's Log text.
    - Codex (GPT-6.2 Sol, medium effort, read-only, through the router) reviewed the first two commits once: 0 high, 2 medium, 4 low. Taken (4): "same card peak" became "similar"; the evidence line records the later hash check; the Status line and "Start here" name all three runs; 0.98 is the selector's setting. Declined (2), as follow-ups, because the text was already on `dev` and this change does not touch it: the GB and GiB mix in "16 GB and up" and the 32 and 64 GB examples, and the formula `39.14 x 1.1 + 4 = 47.06`, which is rounded from the byte total. The review-fix commit and the pilot-record commit had no outside review.
  - **Checks:** on Windows (Node 24), on the pilot-record commit, `46daafbd` and red first for its new case (35 tests, 33 passed without the pilot item, 35 with it): the `creative-tech-triage` case files with `node --test --test-timeout=30000`, 1094 tests, all passed; `tests/creative-tech-triage.test.ts`, `tests/tested-pins.test.ts` and `tests/docs-links-and-plans-index.test.ts`, 105 passed; `page --check` current for video, image, sound and 3d; `scripts/tested-pins.mjs --check` ok (293 entries); `npm run typecheck` exited 0. Without the pilot-record commit the same case files gave 1093 of 1093. No full suite was run locally; CI runs it.

- **2026-12-10. MiniMax H3 under an 8 GB budget of card memory, and the maintainer's ruling "Option B" (C4, Team PIH3).** Base: `dev` at `fbeef1b4` (#342 merged). Records ten simulated sessions on one 16 GB card (seven under the 8 GB budget, one under a 7 GB budget, two without a budget), lowers the card floor of the H3 entry to 8 GiB on simulation, and corrects three phrases of the entry above. Every 8 GB figure below was simulated on a 16 GB card with 96 GiB of system memory; none was run on a real 8 GB card.
  - **Go-aheads (the maintainer's, 2026-12-10):**
    - "Yes, all four pairs";
    - for the first generation of each pair, "You don't need to run full video renders again for cold; only start and stop it on step 1. Then run the warm test.";
    - for the two runs without the budget, "Yes, add both";
    - for the control with pinned memory off, "Yes, add it.";
    - for the three further simulations (1344x768 under the 8 GB budget, a 7 GB budget at 864x480, a second run of 864x480 at 20 steps), "all three".
    - Each session started on the orchestrator's word that the card was free.
  - **Setup, outside the repository** (scripts, logs, clips and contact sheets are kept in a pilot folder outside the repository):
    - The same machine as the entry above: a 16 GB NVIDIA card (16,376 MiB) and 96 GiB (about 103 GB) of system memory, Windows 11.
    - ComfyUI 0.47.0 with its default loader (DynamicVRAM), custom and partner nodes off, the text-to-video template at `e7cd011d`, and the five pinned files.
    - `--vram-headroom 8` as the stand-in for an 8 GB card, as in the low-VRAM pilots of 2026-12-04; `--vram-headroom 9` for the one 7 GB session. Pinned memory stayed on, except in the control.
  - **Method:**
    - Each setting ran as a pair in one ComfyUI process: first a fresh start with seed 757358688076805, stopped by ComfyUI's interrupt after the first sampling step completed; then a full render with seed 20261210. No cold full render was measured.
    - s/step is the mean of steps 2 to n of the full render. The card was sampled every second (the whole card, desktop included, about 1.7 to 1.8 GB idle), system memory about every 1.3 s, and the websocket events were logged. No card window has a gap over 1.5 s.
    - "Cold" means a new ComfyUI process, not an empty disk cache: the machine has 96 GiB, and the model files were read earlier the same day. The full render is the first in its process to decode, so the audio and video VAE load for the first time inside it.
    - The session script's first line prints a fixed "8192 MiB gate on" in the 7 GB session, whose real gate was 7,168 MiB. The runner's launch line, the result's `capMib` and the done lines carry the real gate. In that session's result file the fields `over8192` and `over7936` mean "above the gate" and "above the gate minus 256".
  - **Pass rule:** every one-second sample of the whole card at or under 8,192 MiB (7,168 MiB for the 7 GB session). A sample above 7,936 MiB (above 6,912 MiB for the 7 GB session) would count as "fits, no margin".
  - **Runs** (ten sessions: seven under the 8 GB budget, one under a 7 GB budget, two without a budget; one each unless stated; full-render figures; the card peak is first start / full render):

    | Session | Setting | Budget | Full render | s/step | Card peak, first / full | Clip |
    |---|---|---|---|---|---|---|
    | p1b | 736x416, LoRA, 8 steps | 8 GB | 59.05 s | 4.06 | 8,007 / 7,911 MiB | usable |
    | p2 | 736x416, 20 steps | 8 GB | 75.83 s | 3.55 | 7,331 / 7,581 MiB | usable |
    | p3 | 864x480, LoRA, 8 steps | 8 GB | 59.92 s | 6.09 | 7,613 / 7,899 MiB | usable |
    | p4 | 864x480, 20 steps | 8 GB | 118.64 s | 5.58 | 7,355 / 7,421 MiB | usable |
    | u4 | 864x480, 20 steps | none | 118.62 s | 5.58 | 15,560 / 15,749 MiB | byte-identical to p4 |
    | u1 | 736x416, LoRA, 8 steps | none | 39.34 s | 3.67 | 15,532 / 15,828 MiB | byte-identical to p1b |
    | p1n | 736x416, LoRA, 8 steps, `--disable-pinned-memory` | 8 GB | 44.44 s | 4.97 | 7,489 / 7,729 MiB | byte-identical to p1b |
    | p4r | 864x480, 20 steps (p4 again) | 8 GB | 132.50 s | 5.58 | 7,366 / 7,302 MiB | byte-identical to p4 |
    | p4b7 | 864x480, 20 steps | 7 GB (`--vram-headroom 9`, gate 7,168 MiB) | 118.77 s | 5.58 | 6,888 / 6,536 MiB | byte-identical to p4 |
    | p5 | 1344x768, 20 steps, LoRA off | 8 GB | 518.12 s | 24.82 | 7,016 / 7,366 MiB | usable, a new scene |

    - p1b is the retry of a first session that failed to start (see "Failed starts"). p1b and u1 (both 736x416 with the LoRA) are not comparable on total time: p1b's first video VAE load took 21.6 s against 6.5 s in u1, which fits a disk read.
    - The 864x480 run at 20 steps ran three times under a budget (two at 8 GB, one at 7 GB), with three figures, not one: 118.64 s (p4), 118.77 s (p4b7, the 7 GB budget) and 132.50 s (p4r). The difference sat in the first video VAE decode (4.9 to 5.1 s against 18.6 s in p4r); possibly the VAE file read from disk again, not measured.
    - p5 ran 24.82 s per step (25.2 s on 18 of its 19 steps and one 17.6 s step). Its decode took 9.2 s. "About the same speed as without the budget" rests on run A2's uncapped progress line (25.27 s per step, 2026-12-07), a different run on a different day.
    - The 7 GB budget is one pair at 864x480 with 20 steps. It shows margin at that size only: no sample above 6,912 MiB, so at least 1 GB of margin under the 8 GB gate at that size on this machine. No other size was run at 7 GB.
  - **What it shows:**
    - Every budget run passed its rule. One sample, 8,007 MiB, fell in the 7,937 to 8,192 MiB band, at the first start of the day's first session (p1b).
    - The budget did not change the clip at any setting that has an uncapped partner (u4, u1), and the three runs of 864x480 at 20 steps (two at 8 GB, one at 7 GB) gave the same bytes.
    - It cost no speed at 864x480 with 20 steps, and about 11 % per step at 736x416 with the LoRA.
    - p5 fitted the 1344x768 size under the 8 GB budget, with the card at 7,366 MiB at most.
  - **System memory:**
    - ComfyUI's working set was about 42.7 to 43.9 GB in every full run with pinning; private bytes about 49 GB with the budget and 57 GB without.
    - The lowest available system memory was 31,268 to 32,956 MiB in those runs.
    - Windows reported up to 36,519 MiB (about 35.7 GiB) of shared GPU memory (p1b), with and without the budget. That fits ComfyUI's own pinned host memory ("Enabled pinned memory 39221.0", 40 % of RAM on Windows). The control p1n shows it is:
      - shared GPU memory at most 330 MiB, against 36,519 MiB with pinning;
      - the clip byte-identical to p1b's, card peaks 7,489 and 7,729 MiB;
      - 4.97 s/step against 4.06 with pinning and 3.67 without the budget, about 22 % slower than pinned;
      - ComfyUI's working set about 6.0 GB and private bytes 12.8 GB, against 42.7 and 48.9 GB; the lowest available system memory 69 GB;
      - the model files still came from the file cache of the 96 GiB machine, so a machine that cannot cache them is not measured.
    - A machine with 64 GiB passes the memory rule but would pin at most about 25.6 GiB (40 % of 64 GiB); that is not measured.
  - **First starts:**
    - With the files in the system's file cache, a fresh process reached the first completed step in 10 to 30 s (29.1 s at 1344x768).
    - The day's first session took 94.6 s, 70.9 s of it the turbo LoRA's first "Model Initializing".
    - No first-start full render was measured under the budget. An estimate (not a measurement) at 864x480 with 20 steps and cached files is about 129 s.
  - **Clips** (the orchestrator's looks at contact sheets; none was listened to):
    - The orchestrator judged the distinct budget clips (p1b, p2, p3, p4 and p5) usable.
    - p1b and p2, 736x416: the vase changes shape across the cut (a narrow cylinder or bottle, then a wider flared vase); in p1b the close-up has no window light and the camera drifts in. Team PIH3 read p1b's vase as consistent across the cut; the orchestrator's reading is the one recorded.
    - p3 and p4, 864x480: the face is out of frame in the wide shot, the cone becomes a ribbed vase across the cut, and a sponge appears that the prompt does not name.
    - p5, 1344x768 (the orchestrator's look): the pot changes from a short cylinder to a tall necked vase across the cut; a sponge appears that the prompt does not name; the hands in shot 2 are clay-coated, with merging fingers. The face is in frame.
    - Loudness, not a defect by itself: the 736x416 clips measure -32.4 and -32.9 LUFS, the 864x480 ones -12.0 and -13.3, p5 -13.6. Run A's -34.2 LUFS was heard and judged usable. No clip of these runs was listened to.
  - **Wan 2.2 5B beside it** (from the 2026-12-04 pilots, the same machine and budget, a different clip; a side-by-side, not a like-for-like comparison):
    - Wan needed the tiled decode, and peaked for about 1 s at 8,320 to 8,336 MiB of the whole card. H3's video VAE tiles internally, and its template needed no change; its highest sample was 8,007 MiB, once, and no other budget run went above 7,911 MiB.
    - 10.45 s per step for Wan's 1280x704 clip against 5.58 for H3's 864x480.
    - Shared GPU memory up to 10,887 MiB for Wan and 36,519 MiB for H3 (p1b); 330 MiB with pinning off in both control runs, with a byte-identical clip.
    - The download is 16.90 GiB for Wan against 39.14 GiB for H3; the memory rule 22.59 GiB against 47.06 GiB.
  - **Failed starts, kept as records:**
    - the first session's card sampler wrote nothing, and it stopped before ComfyUI started;
    - the first chain runner stopped on a script error (a variable clash) before any session.
    - Both were fixed, dry-tested and read before their next launch.
  - **The maintainer's ruling (2026-12-10):** to the orchestrator's sentence "I recommend (b) because the card evidence is stronger than Wan's was, the memory rule already keeps small-RAM machines out, and the control run showed H3 still works with far less pinned RAM. The 64 GB test can follow whenever you are at the machine.", the maintainer answered "Option B". Before that: "We don't have a 8GB VRAM machine to test it. So we should choose the simulation options. You can run this test." To the three further simulations (1344x768 under the 8 GB budget, a 7 GB budget at 864x480, a second run of 864x480 at 20 steps): "all three".
  - **What changed:**
    - `references/stacks/video.json`, entry `video.a.minimax-h3.comfy` only: `minimumVramGiB` 16 to 8; a new `minimumNote` ("Ours, not sourced, and on 8 GB cards resting on simulation only", with the limits); and a rewritten `fitNote` that starts with the simulation label, gives the 8 GB figures with their basis, keeps every figure of the old note, and names the ComfyUI 0.47.0 loader and the pinned-memory control. The formula is written `39.14 GiB x 1.1 + 4 ≈ 47.06 GiB`. The note has no "12 GB" or "12 GiB". `recommendedVramGiB` 24, `recommendedNote`, `untested: true`, `pilots` (`nvidia-16gb` only), the label "Another model for video: MiniMax H3, one pilot on a 16 GB card", `jobs`, the pins and the memory rule (47.06 GiB) are unchanged. `minComfyui` stays ">=0.36.0".
    - Effect: an 8 or 12 GB NVIDIA card with 47.06 GiB or more of system memory (in practice a machine sold with 64 GB) and region answers "no" sees the H3 alternative at 864x480 when the other fit checks pass (NVIDIA CUDA, disk space, a default pick to sit beside), `fits-offload`, "unverified on nvidia-8gb" or "nvidia-12gb"; one with 32 GiB does not (the memory rule). The default pick and the mark are unchanged (D33).
    - `references/stacks/video.md` regenerated with the Skill's `page` command; it does not print the fit heuristic, so it did not change; `page --check` is current.
    - `references/video.md`, the H3 section: the heading, the Status bullet, a Runs sub-bullet for the 8 GB budget, the Not-tested list, the Fit bullet, a new Pinned memory bullet, and the ComfyUI sentence in the Fit and Version-floor bullets: "Measured on ComfyUI 0.47.0 with its default loader (DynamicVRAM); older versions are not tested." The two review points declined in #342 are taken in this text: card sizes stay in GB as sold and rule figures in GiB, and the formula is written from the byte total (42,030,035,159 bytes, 39.1435 GiB, × 1.1 + 4 = 47.058 GiB, shown as 47.06).
    - `tests/skill-scripts/creative-tech-triage-comfy-h3.cases.mjs`: S1 (the 8 GiB floor and the new notes), S3 (an 8 GB card with 64 GiB joins the D33 loop), S4 (rewritten: 8 and 12 GB cards with 64 GiB get H3, with 32 GiB the memory rule refuses it), U4 (its "does not fit" machines now have 32 GiB), and a new case B1 (the user's view of option (b)). The wording checks of S2, S8 and P1 follow the new fit note. B1 failed on the unchanged data (floor 16) at its first `alt` assertion before the data changed.
    - The three corrections of the entry above (below) and, in this plan, the Status line and "Start here".
  - **Corrections to the entry above:** each was true when written and stopped being true after the "Keep it" commit and the merge.
    - Its first line says "the pilot-record commit, `46daafbd`, adds the entry's pilot record (below)" where it said "the last commit adds".
    - Its What-changed bullet says "(the pilot-record commit, `46daafbd`, replaces that bullet, below)".
    - Its Checks say "on the pilot-record commit, `46daafbd`" and "Without the pilot-record commit".
  - **Open:**
    - The 64 GB system-memory simulation (the boot option, with two restarts) stays open as the maintainer's own step. Until it runs, a machine sold with 64 GB is offered H3 on the memory rule alone.
    - A real 8 GB card: none is available to this project.
    - A first run with the files read from disk under the budget (disk-cold), and a machine that cannot keep the files cached.
    - Image to video under the budget, and the 4-step turbo LoRA.
    - Older ComfyUI versions: every figure is from 0.47.0 with its default loader (DynamicVRAM). The Wan 2.2 5B ComfyUI entry has the same gap (its pilots ran on one version); a follow-up, and nothing changed in that entry here.
  - **Builder and review:** a Claude Sonnet 5.5 subagent built the change from a draft written by the team lead (Claude Opus 5.5), who read the whole diff and had it corrected once; a Claude Haiku 5.5 subagent ran the checks; the lead filled in this Builder, review and Checks text.
    - Codex (GPT-6.2 Sol, medium effort, read-only, through the router) reviewed the first five commits once: 0 high, 4 medium, 8 low.
    - Its first finding was real: B1 had been deleted by the data commit when S4 was rewritten, so the green count then did not include it. B1 is restored unchanged and passes.
    - Taken (9): B1 restored; the byte-identical claim limited to the 20-step pair; the budget described as a setting and the 8,192 MiB result as one-second samples; the offer qualified by the other fit checks (NVIDIA CUDA, disk space, a default pick); S3's name; the session counts by budget; shared GPU memory in MiB with the run named; the 94.6 s first start without a cache claim; both timing measures named for the 1344x768 comparison.
    - Declined (3): leading the fit note with the 8 GiB floor (the floor is in the data, and the note leads with the simulation label); a test machine just below 8 GiB (no such sheet ships); 64 GiB controls beside U4's 32 GiB cases (B1 and S4 cover them). The last commit, which fills this text, had no outside review.
  - **Checks:** on Windows (Node 24), at `a1f5f230`, with B1 red first on the unchanged data (floor 16, its first `alt` assertion): the `creative-tech-triage` case files with `node --test --test-timeout=30000`, 1095 tests, all passed (the H3 file 36 of 36); `tests/creative-tech-triage.test.ts`, `tests/tested-pins.test.ts`, `tests/docs-links-and-plans-index.test.ts` and `tests/plan-033-no-local-paths.test.ts`, 107 passed; `page --check` current for video, image, sound and 3d; `scripts/tested-pins.mjs --check` ok (293 entries); `npm run typecheck` exited 0; `git diff --check` clean; no local path in the diff. No full suite was run locally; CI runs it.

- **2026-12-06 to 2026-12-10. TripoSR pilot, and grid 256 as its default (Team PILOT).** Base: `dev` at `fbeef1b4` (#342); `dev` at `e3cb3382` (#343) was merged in. Records the whole TripoSR pilot and changes the Skill's TripoSR mesh grid from 64 to 256. Everything ran on one 16 GB NVIDIA card on Windows 11, in a pilot folder outside the repository. TripoSR stays `untested`. Grid 256 first ran only as hand runs outside the Skill; on 2026-12-10 a new setup (setup 19) and two runs through the Skill (runs 20 and 21) followed, recorded below in their own part. Those two runs ran at checkout `9f72e3fb`; the pull request's tip differs from it in no file the setup or the runs read: the Skill's scripts folder is identical, and in 3d.json only `fitNote` and the `pilots` record changed (both outside the setupDigest); the other changes are in `references/3d.md`, the generated `stacks/3d.md`, one new test, this plan, and the merge of `dev`. By the maintainer's ruling of 2026-12-10 the two Skill runs at grid 256 are recorded as one pilot record for the `nvidia-16gb` class (below); `untested` is kept.
  - **Go-aheads:**
    - Each setup attempt and run 1 had its own yes from the maintainer, for example "Yes, resume" (08b), "Yes to both" (08c), "Yes, start 08d" and "Yes, start run 1".
    - 2026-12-10, the vase runs: "Yes, make the inputs from my two vase pictures and start runs V1, V2 and V3", with the words "coordinate with the Orchestrator first; there can be other running video generations currently". V4: "Yes, run it". S1 and S2: "Yes, simulate".
    - The two vase pictures: the maintainer pasted them with "You can use those vase pictures". Rights: given by the maintainer for this local test, no source named, they look like product photos. The pictures and everything made from them (the cut-outs, the meshes, the views pictures) stay on the local machine. None of it is in the repository.
    - Run 1 used a toad picture from the maintainer's ComfyUI output, rights not confirmed. The maintainer retired it ("Not mine, replace it"). Its five files are kept unused.
    - The diagnostic-build folder in the pilot folder (48,345 files, 10.4 GB): an earlier "Delete it" went to the orchestrator. Asked again in the session, the maintainer answered "Keep it" (2026-12-10). The folder is kept and nothing was deleted.
  - **Setup, five attempts on 2026-12-06 and 2026-12-07, one pass:**
    - The first attempt hit the Skill's 20-minute cap on a uv step (exit 4), on a slow line.
    - Attempt 08: one failed request stopped the download, with 57 of 68 files kept (exit 4).
    - 08b: all 68 files and the offline install passed, then the torchmcubes build failed at once (exit 2). A hand diagnostic build showed why: no CUDA toolset was named, so MSBuild took the CUDA 13.0 customization.
    - 08c: the build passed, then the Skill's own wheel check counted uv's 1-byte `.gitignore` (exit 4).
    - 08d: exit 0, wheel recorded, 460.7 s. CMake 4.0.1, MSVC 14.40.33807 (HostX64) and CUDA 12.9.41 were read from the kept build folder, so R3 and R4 are shown for a Skill run.
    - The fixes are the entries above: #337 (the Skill downloads its wheels itself and resumes), #338 (retries, kept tool output, the Visual Studio CUDA binding) and #339 (the `.gitignore`). Pass marks 1 and 2 are met.
  - **Runs.** Idle desktop use of the card was 1,724 MiB for run 1 to V4 and 1,848 MiB for S1 and S2. S1 and S2 are SIMULATED 8 GB: the 16 GB card held to an 8 GB budget with `torch.cuda.set_per_process_memory_fraction(0.3950, 0)` (8,192 minus an assumed 1,724 idle is 6,468 MiB). "Card above idle" is the whole card's peak; "counter" is the runner's own Dedicated Usage peak.

    | Run | What | Card above idle | Counter | Vertices, triangles | GLB (SHA-256) |
    |---|---|---|---|---|---|
    | Run 1 | Skill, grid 64, toad picture | not measured (a sampler defect) | not measured | 2,156, 4,254 | `b62fd01f…6bdc` |
    | V1 | Skill, grid 64, pre-cut vase 1 | +2,301 MiB (peak 4,025) | 2,413,326,336 B | 3,039, 6,012 | `cd20238a…376a` |
    | V2 | Skill, grid 64, vase 2 JPEG through the Skill's BiRefNet cut-out | +6,317 MiB (peak 8,041) | 6,624,440,320 B | 3,232, 6,416 | `5e17f0cb…09c4` |
    | V3 | hand run outside the Skill, grid 256, pre-cut vase 1 | +4,341 MiB (peak 6,065) | 3,382,218,752 B | 50,775, 101,360 | `51301af1…5550` |
    | V4 | hand run, grid 256, vase 2 through the cut-out | +8,845 MiB, 8.64 GiB (peak 10,569) | 9,275,260,928 B | 54,317, 108,451 | `a4bb6d1f…c232` |
    | S1 | simulated 8 GB, hand run, grid 64, vase 2 through the cut-out | +6,318 MiB (peak 8,166) | 6,624,440,320 B | as V2 | as V2 |
    | S2 | simulated 8 GB, hand run, grid 256, vase 2 through the cut-out | +6,532 MiB at 100 ms samples (peak 8,380) | 6,712,520,704 B | as V4 | as V4 |

    - Run 1, V1 and V2 are Skill runs: the recorded setup was reused (digest `27e56a79…a8c2`, runner `f0a91bf7…fc61`). V3, V4, S1 and S2 are hand runs outside the Skill. They are not in `python-tier.json`, and the recorded setup is unchanged. The hand runner differs from the recorded one in the grid line (and, in S1 and S2, in the added cap line).
    - Run 1, V1 and V2 exited 0 with "mesh written". V3 and V4 exited 0. S1 and S2 exited 0 with no out-of-memory error, and their GLBs are byte-identical to V2's and V4's (checked with `cmp`). Nothing was downloaded in any run; the runs are offline.
    - Runner times: run 1 about 38.5 s, V1 about 90.9 s, V2 about 22.9 s, V3 about 10.6 s, V4 about 82 s. S1 and S2 took 12.8 s and 13.8 s. Why they differ is not established.
  - **What the judge read** (the orchestrator, from the views pictures, which are plots of the mesh's points):
    - Run 1: a coarse blob of the right proportions, not a recognisable toad, coarse at grid 64.
    - V1: a recognisable vase profile (rim, narrow neck, round shoulder, narrowing body, small foot), coarse as grid 64 is.
    - V2: "the cut-out path ran and gave one closed body with no floor or shadow piece. The shape is only roughly right … V2 shows that the cut-out path works; it does not show quality on this vase."
    - V3: "a clear vase with flared rim, neck, shoulder, body and foot, and the picture's weathered colours; the round opening shows in the view along the axis. Usable as a quick asset."
    - V4: "one smooth body, flat at both ends, widest low and narrowing upward; … faint diagonal bands in the point colours on the side view. No rib relief and no twisted lobes."
    - All seven count as passed as runs. That means the run finished and wrote a mesh that looked as described. It is not a quality mark.
  - **What the runs show about card memory:**
    - With the Skill's own cut-out the peak is large: V2 held 6.2 GiB above idle at grid 64, and V4 held 8.6 GiB above idle at grid 256. The fit rule's need is 7 GiB (6 plus 1): V2 is just under it, and V4 is over it and over an 8 GB card's whole memory. A pre-cut picture needs less: V1 2.2 GiB at grid 64, V3 4.2 GiB at grid 256 (a hand run; run 20 through the Skill held 5.7 GiB for the same picture, see the last part of this entry).
    - Under the simulated 8 GB limit both grids finished. The runner's own counter stayed under 6,468 MiB (6,318 and 6,402 MiB), and no out-of-memory error came, so the limit was not reached as far as these samples show. These runs show "ran within 6,468 MiB". They do not show the least the run needs. PyTorch keeps freed memory, so a peak held on a large card is not a minimum.
    - Under the limit the two grids are almost the same on the card (84 MiB apart by the counter, 214 MiB by the 100 ms whole-card file). The large peaks came in the runs with the background removal (V2, V4, S1, S2), not in the pre-cut runs (V1, V3); which step makes them is not established, and the two groups used different pictures.
    - The edge: S2's whole card peaked at 8,380 MiB with the measured 1,848 MiB of desktop use, 188 MiB over 8,192 (with the 1,724 MiB the cap assumed it would be 8,256 MiB, 64 MiB over). S1 peaked at 8,166 MiB, 26 MiB under. The 100 ms file had 6 samples above 8,192 MiB, and the measured idle in S1 and S2 was 1,848 MiB, 124 MiB more than the cap assumed. So the cut-out path is at or just over the edge of an 8 GB card with a desktop on it. Grid 64 (+6,318) is just under it.
    - Not simulated: a real 8 GB card's driver and reserved memory, its speed, other programs, and spill into system memory. The per-process counter also showed the desktop window manager at about 6.5 GiB while the whole card read 1,848 MiB, so that counter is not a sum to trust for other processes.
  - **The ruling:**
    - The orchestrator recommended grid 256 as the default, with text saying that either grid with the Skill's own cut-out is at the edge of an 8 GB card with a desktop on it (on simulation) and that a pre-cut picture needs far less. The lead's earlier option was 64 as the default with 256 named beside it. After S1 and S2 the lead agreed with 256.
    - The maintainer, 2026-12-10: "Go with the recommended of Team Pilot and you." Grid 256 becomes TripoSR's default. A separate grid option on the command line was left out: it would be a new mechanism.
  - **What changed in `creative-tech-triage`:**
    - The runner text calls `extract_mesh` with `resolution=256`, the maker's own default, in place of the Skill's 64.
    - The TripoSR entry's `python.memory` is unchanged (the maker's claim, "about 6GB VRAM", and `cudaGiB` 6, so 7 GiB with the runtime overhead). The measured figures are not in it: two plain sentences at the end of the entry's `fitNote` give the two Skill runs at grid 256 (8.6 GiB above idle with the Skill's own background removal, 5.7 GiB for a PNG with the background already removed), name Windows 11 and the cu126 lock, and say that a separate hand run of the first picture under an 8 GB limit simulated on a 16 GB card finished with the whole card at 8,380 MiB, 188 MiB over 8 GiB (not a real 8 GB card). The full labelled figures (one run each, on one 16 GB card; the 8 GB figure a hand run, simulated) are in `references/3d.md`, which also now says what the one machine has shown and what is still open.
    - The plan's D29 line carries the grid-256 exception; ADRs 0088 and 0089 are left as written, as was done for the amendment of D34 on 2026-12-03, which the plan carries and the ADRs do not repeat.
    - The runner text changed (the entry's `python` block, which the digest binds, did not), so the setupDigest and the runner hash change. The recorded setup on the pilot machine no longer matched, so the next Skill run needed a new setup and its own go-ahead; setup 19 (below) is that setup.
    - The Status line and "Start here" in this plan.
  - **Builder and review:** Sonnet 5.5 workers built the change and wrote this entry, and a Haiku 5.5 worker ran the checks. The lead (Opus 5.5) judged the whole diff. A read-only outside review (Codex, GPT-6.2 Sol, medium effort, through the host-agent-router) found no stale grid-64 pin in tests or fixtures, and that the added lines hold no personal data. It also found that a first `python.memory.measured` key was read by nothing; on the orchestrator's read that key was removed again (it sat inside the setupDigest), and the figures moved to fitNote and references/3d.md. A second read-only Codex pass over that change found two wording points, both taken: the grid-64 figure in 3d.md is now marked as a Skill run (uncapped) and a separate hand run (capped), and the fitNote sentence now says "in one hand run" and "peaked" instead of a general need. A third read-only Codex pass covered everything after fea943fc up to 1aca6c6f (the texts from runs 20 and 21, the merge of `dev` and the pilot record). It confirmed the 3d.json diff against `dev`, that `pilots` and `fitNote` are outside the setupDigest, that the new test fails without the record and that no test was removed, and it raised four points, all taken: the card drops "unverified on nvidia-16gb" by machine class only (fitNote now names Windows 11 and the cu126 lock, and this entry says so); fitNote blurred the Skill run with the capped hand run (now kept apart, 188 MiB over 8 GiB); the Log said the card "reads verified"; and the Log's list of what the tip changes against the runs' checkout was stale. The merge of `dev` and the pilot record were built by Sonnet 5.5 workers and read by the lead. The last fix commits (2a170a30 and every commit after it, all text only) had no outside review. One nit of the first pass was left: it was about the maker's Kandinsky video upscaler line in "Start here", which is not this slice's text. The first pass raised four points, all taken:
    - D29 says lowest resolution: D29 now names the ruling for TripoSR.
    - Causal wording on the memory peak, and on the limit: softened to what the samples show.
    - The 8 GB edge is now led by the measured idle (188 MiB over), with the assumed idle beside it.
    - "First pilot record for grid 256" now reads "first grid-256 run through the Skill".
  - **Checks** (targeted, no full test run): `node --test`: on the first commit, the python-tier, fetch, 3d and convert case files, 480 of 480 passed; on the second commit's content, the five case files that read 3d.json or 3d.md (3d, archive-listing, convert, image, python-tier) 512 of 512, and with fetch added 574 of 574; on the third commit's content, python-tier and 3d, 343 of 343; on the fourth (text only), python-tier and 3d again, 343 of 343. The new case "TripoSR runner extracts its mesh on a 256 grid, not 64" failed before the change and passed after it. `page --check` on 3d.json: current. `npm run typecheck`: exit 0. No case was removed.
  - **Open:**
    - A real 8 GB card. None is at hand; every 8 GB figure here is simulated.
    - Why run 20 held more than V3 (see the last part of this entry).
    - The CPU path, and other kinds of pictures. Only two vase pictures and one toad picture were used.
    - Why the spiral ribs of vase 2 are missing in V2 and V4. The grid, the model and the picture are all possible. Nobody has opened a `.glb` in a viewer, and the views are point plots, not rendered surfaces.
    - Which step makes the peak (the cut-out, the model's forward pass or the meshing): one-second and 100 ms samples cannot tell them apart. That the 8,041 MiB level matches V2's peak and that the last jump in V4 is the meshing are readings, not measurements.
    - The runner times' cause.
    - Every figure is one attempt on one card.
  - **Setup 19 and runs 20 and 21 (2026-12-10, through the Skill at checkout `9f72e3fb`):** the same card, Windows 11, cu126 lock. The checkout holds the changed runner (SHA-256 `876baa71…ee9d`, setupDigest `ed3e1dbf…3a99`); the pull request's tip differs from it in no file the setup or the runs read: the Skill's scripts folder is identical, and in 3d.json only `fitNote` and the `pilots` record changed (both outside the setupDigest); the other changes are in `references/3d.md`, the generated `stacks/3d.md`, one new test, this plan, and the merge of `dev`. The first Skill run at grid 256 needed a new setup, since the runner text changed.
    - **Setup 19:** one attempt, exit 0, wall 693.4 s, "wheel recorded". torchmcubes 0.1.0 was built from the pinned source with MSVC 14.40 and CUDA 12.9.0; the wheel is 155,874 bytes. Bytes: the bytes fetched and the hosts are not logged. The setup downloads the 68 locked wheels by design, 2,852,949,642 bytes by the listings of the earlier attempt 08b, which is what the maintainer approved. That it ran faster than on 2026-12-06 is a reading from the wall time, not a measurement.
    - **Runs.** Idle was 1,853 MiB for run 20; "above idle" is the whole card's peak less idle, "counter" the runner's own peak.

      | Run | What | Wall | Card above idle | Counter | Vertices, triangles | GLB |
      |---|---|---|---|---|---|---|
      | Run 20 | Skill, grid 256, PNG with the background already removed (vase 1) | 49.9 s | +5,813 MiB (5.7 GiB; idle 1,853, peak 7,666), no limit | 6,095,953,920 B | 50,775, 101,360 | byte-identical to V3 |
      | Run 21 | Skill, grid 256, vase 2 JPEG through the Skill's BiRefNet cut-out | 28.5 s | +8,845 MiB (8.6 GiB; peak 10,698), no limit | 9,275,260,928 B (V4's, to the byte) | 54,317, 108,451 | byte-identical to V4 |

    - Run 20 exited 0 with "mesh written"; run 21 exited 0. Nothing was fetched in either run, and the seven model files were hashed again and equal their pins.
    - **The orchestrator's judgement:** both pass as runs, which is not a quality mark. Vase 1 is a clear vase with a flared rim, neck, shoulder, body and foot; vase 2 is one smooth body, flat at both ends, with no rib relief. Both are as V3 and V4.
    - **Not explained:** through the Skill the pre-cut PNG held +5,813 MiB (counter 6,095,953,920 B); the hand run V3 held +4,341 MiB (counter 3,382,218,752 B) with the same runner text and a byte-identical mesh. Why the hand run held less is not established. So 4,341 MiB is the figure of one hand run, not the need of a pre-cut PNG in general.
    - Both runs are one attempt each on one card.
    - **The pilot record (the maintainer's ruling of 2026-12-10):** `3d.a.triposr` now carries `pilots`: one line, `nvidia-16gb`, on 2026-12-10, with evidence that names the setup, the two grid-256 runs through the Skill (+5,813 MiB above idle, 49.9 s, and +8,845 MiB above idle, 28.5 s) and what was not run (other cards, a real 8 GB card, Linux, the cu130 lock, the processor path); no quality mark. `untested` stays true. The question was: "A pilot record for TripoSR on the 16 GB card class, as MiniMax H3 has, with 'untested' kept?" The answer, dictated ("SSR" means TripoSR): "For your first question, a pilot record for SSR, yes, add to record." The Skill's option card for TripoSR on a 16 GB NVIDIA card no longer adds "unverified on nvidia-16gb" (the card matches the pilot by machine class only, so it drops the note on Linux, the cu130 lock or the processor path too; the fitNote names Windows 11 and the cu126 lock); `references/3d.md` says the same, and the generated page `stacks/3d.md` now lists the pilots line. `pilots` is not part of the setupDigest.
    - **The digest:** a preview after a recorded setup prints the next setup's digest, because the planned run folder (in the build PATH) is part of it. The recorded row is unchanged: setup 19's row keeps `ed3e1dbf…3a99` with run `525577d2b506579b`.
    - **A broken file, restored:** commit `e8bf6767` wrote a broken `3d.json`; commit `d4d29e4d` restored it to its one-line `fitNote` change.
    - Checks on the pilot record: `node --test` on the 3d, archive-listing, convert, image, python-tier, fetch, comfy-h3 and creative-tech-triage case files, 684 of 684 passed (a new test in the python-tier file fails without the record); `page --check` on 3d.json: current after the page was regenerated; 3d.json parses.
    - Checks on the text change after the runs: `node --test` on the 3d, archive-listing, convert, image, python-tier and fetch case files, 574 of 574 passed; `page --check` on 3d.json: current; 3d.json parses; `python.memory` of the TripoSR entry is unchanged from `origin/dev`.

- **2026-12-10. Plan 053 housekeeping (Team NODE).** Base: `dev` at `947e4751` (#345 merged). Text only: no code, data, test or `minComfyui` change, and no earlier Log entry rewritten. The maintainer's yes ("Yes, all four", 2026-12-10) to the orchestrator's four recommendations.
  - **What changed:**
    - "Start here": the fix candidate from the review of #330 is marked done: #332 for fetch across stacks, #333 for conversion outside the Python tier, the Python tier on its own check (the Log entries and the gate in `lib.mjs`, `fetch-stack.mjs` and `convert-stack.mjs` cover every point it named).
    - "Start here" and the Status: the maker's video upscaler is no longer a later pull request; it is listed as kept out, as the Log entry of the ImageSR pilot ("The VSR skip") and `references/helpers.md` say.
    - The Status and the Base line: pull requests #308 to #345 merged, `dev` at `947e4751`; the built-since list names the code and pilot pull requests from #332 to #345 and the Wan sampling-flags slice (#340); the follow-up list drops only the closed items (the Wan version gap is recorded, the older-version test stays open; the VSR job is kept out). ImageSR's 12 GB floor now says it needs ComfyUI 0.47.0 or newer. "Start here" gains the ImageSR candidate among the pilots owed, and the measured-figures sentence names every pilot of the Log.
    - `references/video.md`, the Wan 2.2 TI2V-5B ComfyUI entry: the Version floor bullet now names the build the figures were measured on (ComfyUI 0.47.0, commit `5f0c464`) and says older versions within the floor are not tested. That records the tested build and adds no compatibility evidence; testing older versions stays open.
    - Reported, not changed: TripoSR's runner (a generated string in `convert-stack.mjs`) still prints "the BiRefNet cut-out is untested in this environment" when its cut-out fails. The maintainer ruled on 2026-12-10 that it is corrected with the next change to the runner text, not on its own, because that text is part of the setup digest (see "Start here").
  - **Builder and review:** a Claude Sonnet 5.5 worker built it from the lead's brief; the lead (Claude Opus 5.5) read every diff.
  - **Review:** Codex (GPT-6.2 Sol, medium, read-only, Windows, through the host-agent-router, one run) read the first commit: 0 high, 3 medium, 5 low. All eight taken in a second commit by the same worker: the Wan older-version follow-up restored; the company-use bullet split into fetch (#332) and conversion outside the Python tier (#333); the ComfyUI 0.47.0 floor beside ImageSR's 12 GB; the Wan note names ComfyUI 0.47.0 (commit `5f0c464`); the dropped H3 and Wan follow-up tests restored; the measured-figures sentence scoped per series; #340 named; this record. The second commit and this record had no outside review.
  - **Checks:** on the tip (Windows, Node 24.18.0), by the worker and re-run by the lead: `tests/docs-links-and-plans-index.test.ts` and `tests/tested-pins.test.ts` (104 passed); the comfy-wan, costs, ltx and video case files (120 passed); the video page `--check` (current); `npm run typecheck` (0); `git diff --check` (clean). No full suite.

- **2026-12-10. A Windows CUDA build without cmake no longer stops at the Visual Studio generator check (Team PILOT).** Base: `dev` at `947e4751`, with `7d01d1a9` (#346) merged in. The maintainer's yes ("Ues, build the fix", a typing slip for "Yes", 2026-12-10) covers the code slice only: no download, licence acceptance, setup or run.
  - **The defect:** on Windows with a bound CUDA toolkit, `pythonTools` in `convert-stack.mjs` always derived a Visual Studio CMake generator and required a bound cmake to list it, or stopped with "there is no bound cmake to check the Visual Studio generator against". But `resolvePythonTools` (`fit-3d.mjs`) binds cmake only when the build's `needs` lists it. TripoSG's diso build (`needs: ["c-compiler", "cuda-toolkit"]`) could therefore never be set up on Windows with an NVIDIA card; the Skill offered trellis.cpp instead. TripoSR's torchmcubes build lists cmake and did not hit it.
  - **How it was found:** by reading the code while writing the paper plan for a TripoSG pilot, and confirmed by the orchestrator's own read. Nothing was run to find it. The setup preview for TripoSG stops earlier, at the licence check (D22), before and after the fix, because the pilot project has not accepted TripoSG's licences.
  - **The build file:** diso's `setup.py` was read from the maker's repository (SarahWeiii/diso at `9792ad92`, the commit the entry's licence link names, version 0.1.4): setuptools with torch's `CUDAExtension` and `BuildExtension`, no CMake. It was not read from the pinned sdist, which has not been downloaded.
  - **The fix:** the CMake generator, the check against the bound cmake (`cmake -E capabilities`), the four `CMAKE_GENERATOR` variables and the `cmakeBuild` digest key now apply only to a build whose `needs` list cmake.
    - Every Windows build with a toolkit still gets CUDA_HOME and CUDA_PATH, has its compiler target checked against the lock and its host against x64 or x86 (a new helper, `msvcCompiler`, which `cmakeGenerator` also uses), and must have PROCESSOR_ARCHITECTURE set to AMD64, ARM64 or x86 (own keys only, so "constructor" is refused). x86 with an x64-hosted compiler is refused.
    - A build without cmake binds PROCESSOR_ARCHITECTURE into the setup digest (a new key, only when there is no `cmakeBuild`), and its preview prints a "build architecture" line instead of the generator line.
    - A build that needs cmake runs the same checks in the same order with the same messages, and its digest inputs are unchanged. No entry data changed (`references/stacks/` has no diff against `dev`), and no runner text changed.
    - `references/3d.md`, the paragraph on the Windows CUDA build, says what the code now does.
  - **Tests** (`creative-tech-triage-python-tier.cases.mjs`; none removed):
    - case "cmake generator 14" changed: a build that needs cmake, with no cmake on PATH, still stops (exit 2), now at the PATH lookup;
    - new cases 15 to 17: a build without cmake on Windows with a toolkit goes on (no cmake asked, no `CMAKE_` variable, the architecture line and binding); it still refuses a wrong compiler target, a wrong host, an unset, unknown or "constructor" PROCESSOR_ARCHITECTURE, and is not refused for CMake-only reasons; a build that needs cmake binds its generator values into the digest at the setup call.
    - Red before, green after: case 15 failed on the old code with the "no bound cmake" refusal. Case 17 was shown red with the call site's `cmakeBuild` replaced by null.
  - **Builder and review:** a Claude Sonnet 5.5 worker built it from the lead's brief; the lead (Claude Opus 5.5) read every diff.
  - **Review:** Codex (GPT-6.2 Sol, medium, read-only, Windows, through the host-agent-router, one run) read the first commit: 0 high, 1 medium, 4 low, plus one unverified build risk. Taken, in a second commit by the same worker: the compiler target check for a build without cmake (medium); PROCESSOR_ARCHITECTURE bound into the digest and shown in the preview; the own-key lookup; case 17 made to pin the call site; the `3d.md` wording. The second commit and this record had no outside review.
  - **Checks:** on the tip (Windows, Node 24.18.0), by the worker and re-run by the lead: the python-tier case file (315 passed), the 3d case file (32), the convert case file (75); the 3d page `--check` (current); `tests/docs-links-and-plans-index.test.ts`; `npm run typecheck`; `git diff --check`. No full suite. The TripoSG setup preview at the first fixed tip stopped at the licence check, as expected; it wrote nothing.
  - **What only a real build will show:** whether torch's `BuildExtension` finds MSVC on Windows through vcvarsall with the trimmed PATH (the tier sets neither DISTUTILS_USE_SDK nor MSSdk); whether ninja is used or the slower fallback (ninja is not in the lock); whether nvcc 12.9 through CUDA_HOME is accepted against torch's CUDA 12.6 (torch warns on a minor mismatch); whether a Windows SDK tool such as `rc.exe` is needed and found; and whether PROCESSOR_ARCHITECTURE is enough for vcvarsall-style setup. Above all, setuptools finds MSVC by its own search and may pick another installed Visual Studio toolset than the `cl` the Skill bound and recorded; until a real build shows which compiler ran, the recorded compiler of a build without cmake is the one found on PATH, not proven to be the one used. Each of these is a stop condition in the TripoSG pilot plan, not something to work around.

- **2026-12-11. TripoSG runs with the maker's settings, and its `prepare_image` call works (Team PILOT).** Base: `dev` at `42e35d14` (#347 merged). The maintainer's ruling, to the orchestrator's question "Should TripoSG's run settings be changed to the maker's own before the pilot?": "Yes, maker's settings." It covers this code slice only: no download, licence acceptance, setup or run.
  - **The settings:** the TripoSG runner now calls the pipeline as the maker's script does (VAST-AI-Research/TripoSG at `fc5c4099`, `scripts/inference_triposg.py`): 50 steps, guidance 7.0, seed 42 through `torch.Generator(device=pipe.device)`. It used 1 step, no seed and `dense_octree_depth=6`. That depth is dropped: the pipeline's default flash decoder does not use it.
  - **A second defect, fixed in the same slice:** the TripoSG runner as shipped could not write a mesh on any machine. It called `prepare_image(str(alpha_path), rmbg_net=None, device=device)`, but the maker's `scripts/image_process.py` (pinned, SHA-256 `d724e7c2…3f42`) defines `prepare_image(image_path, bg_color, rmbg_net=None)`: `bg_color` is required and there is no `device` parameter, so Python raises a TypeError before any model loads. The runner now passes `bg_color=np.array([1.0, 1.0, 1.0])` (white, as the maker's script does) and imports numpy. It was found by reading the maker's source while preparing the settings change; nothing was run. No test could catch it, because no test runs the Python runners.
  - **TripoSR's cut-out message,** on the maintainer's ruling of 2026-12-10, now reads: "TripoSR: the BiRefNet cut-out failed. It has run on one machine (Windows, a 16 GB NVIDIA card, the cu126 lock), not on every setup. A PNG with usable transparency (some pixels see-through, some solid) works without it." The variable name `cutout_untested` is kept, because renaming it would touch the shared imports and so every runner's hash. **This changes TripoSR's runner text, so its runner hash and setup digest change: a recorded TripoSR setup (such as the pilot's) is out of date, and TripoSR needs a new setup before its next run.**
  - **A read of the import chain** (a Claude Sonnet 5.5 worker, read-only, nothing run): every module the TripoSG runner, `image_process.py`, the pipeline and BiRefNet import is one of the 17 pinned code files, the standard library, a package in the cu126 lock, or diso; nothing is missing. `scripts/` and `triposg/` have no `__init__.py` upstream either and import as namespace packages from the code folder. The pipeline's `__call__` takes `image`, `generator`, `num_inference_steps` and `guidance_scale`; `result.samples[0]` is a (vertices, faces) pair of arrays on the flash path; loading with `torch_dtype=torch.float16` and then `.to("cuda")` ends in the same state as the maker's `.to(device, dtype)`. diso is needed at run time: the pipeline imports `inference_utils`, which imports `diso` at module top, and the default flash decoder calls `DiffDMC`.
  - **Known limits, written down and not guarded** (on the follow-up list in "Start here"):
    - the maker's `prepare_image` checks the cut-out's transparency after shrinking a picture over 2,000 pixels: if fewer than 1% of the pixels fall in the lowest or in the highest of 20 alpha bins, it calls a background-removal network, which the Skill does not pass, and the run fails with an unclear error. The Skill's own check (some see-through and some solid pixels) lets such a picture through. `references/3d.md` says so;
    - when diso's mesh extraction fails, the maker's code prints the error and returns no mesh, so the run then fails with an unclear `NoneType` error; the runner's log keeps the real one. An empty mesh is caught only if the file has no bytes.
  - **What only the pilot will show:** with 50 steps a run may pass the 10-minute run cap or the 9 GiB need (`references/3d.md` says so; no cap or figure was changed); whether diffusers 0.41.0 and transformers 5.20.2 load these classes (the BiRefNet code was written for transformers 4); whether the built diso works with torch 2.14.1+cu126.
  - **Tests** (`creative-tech-triage-python-tier.cases.mjs`; none removed): a new case pins the TripoSG settings and the `prepare_image` call's shape (a `bg_color=`, no `device=`, no `dense_octree_depth`); a new case pins TripoSR's message and the absence of "is untested in this environment"; the case that pinned the old message is retitled and updated. Each new case was shown red against the old runner text and green after.
  - **Builder and review:** a Claude Sonnet 5.5 worker built the two commits from the lead's brief; the lead (Claude Opus 5.5) read every diff. Codex (GPT-6.2 Sol, medium, read-only, Windows, through the host-agent-router, one run) read both commits: 0 high, 1 medium (the transparency limit above, already documented on the orchestrator's ruling), 1 low (the check runs after the shrink to 2,000 pixels, and "the pilot pictures do not exercise it" was unproven). The low point was taken in a third commit by the lead, which with this record had no outside review.
  - **Checks:** on the tip (Windows, Node 24.18.0), re-run by the lead: the python-tier case file (317 passed), the 3d case file (32), the convert case file (75); the 3d page `--check` (current); `tests/docs-links-and-plans-index.test.ts`; `npm run typecheck`; `git diff --check`. No full suite.
- **2026-12-11. SF3D run script read and the estimator key fix (Team NODE).** Base: `dev` at `2f2091ee`. Code slice only: no download, setup or run; nothing was changed in any runner but the one key.
  - **What was read:** the SF3D runner against the maker's source, Stability-AI/stable-fast-3d at `ff21fc491b4dc5314bf6734c7c0dabd86b5f5bb2`. A Claude Sonnet 5.5 worker did the first read. The lead (Claude Opus 5.5) re-read every maker line it cites at the same commit, and the orchestrator re-checked finding 3 itself.
  - **Four findings that would fail every run:**
    1. SF3D does not import without `uv_unwrapper`: `sf3d/models/mesh.py:17-26` imports it at module top and re-raises `ImportError("uv_unwrapper not found")`, and it is used on every path (`mesh.py:43`, `system.py:366`). The hold reason already says this.
    2. rembg is imported at module top in `sf3d/utils.py:5`, which `sf3d/system.py:30` and `sf3d/models/network.py:14` load at top level. The Skill never uses rembg (it cuts out with BiRefNet), so the lock must carry it all the same. The maker pins `rembg[gpu]==2.0.57` off macOS and `rembg==2.0.57` on macOS (`requirements.txt:9-10`).
    3. The runner set `cfg.image_estimator.pretrained` (`convert-stack.mjs`, SF3D runner), but the maker's Config field is `pretrain` (`clip_based_estimator.py:30`, default `laion2b_s34b_b79k`). `configure()` passes `self.cfg.pretrain` to `open_clip.create_model_and_transforms` (lines 44-46), and `parse_structured` (`sf3d/models/utils.py:48-51`) drops unknown keys with a printed note, so the runner's value never reached open_clip.
    4. Fifteen packages must be in the lock. Eleven are imported at module top in maker files the runner loads and pinned in the maker's `requirements.txt`; four more are imported at top but not listed there.

       | In the maker's `requirements.txt` | Imported at top, not listed there |
       |---|---|
       | einops, jaxtyping, omegaconf, transformers, open_clip_torch, trimesh, numpy, huggingface_hub, rembg, pynanoinstantmeshes, gpytoolbox | torch, torchvision, Pillow, safetensors |
  - **Six differences from the maker's settings** (`run.py` and `gradio_app.py` at `ff21fc49`). Open choices for the maintainer; none is decided and none was changed:
    - (a) No foreground crop at ratio 0.85 (`run.py:96`, default `run.py:31-33`); `prepare_image` squashes a non-square picture (`system.py:300`).
    - (b) Background removal by BiRefNet instead of rembg (a recorded design choice).
    - (c) Texture size 256 against the maker's 1024 (`run.py:42-47`).
    - (d) No bf16 autocast on CUDA (`run.py:119-121`); `generate_mesh` turns autocast off for the mesh and bake part anyway (`system.py:341-345`).
    - (e) Mesh export without `include_normals=True` (`run.py:137`).
    - (f) No `OmegaConf.resolve`, and a strict `load_state_dict(load_file(...))` where the maker uses `safetensors.torch.load_model` (`system.py:96-99`).
  - **Not established, because the maker's Hugging Face `config.yaml` is gated and was not read:** its sections and class keys; the isosurface resolution (it must be 160 for the one pinned tets file); the `pretrain` value; any `${}` interpolation; whether the strict load finds every key; whether `texture_baker` bakes on CPU; what an empty mesh exports as.
  - **What changed:** `scripts/convert-stack.mjs` (the one key, `pretrained` to `pretrain`); `references/stacks/3d.json` (two sentences added to the end of the `3d.a.sf3d` hold reason: rembg, and the fifteen packages; the ruling text is unchanged and the entry stays held); `references/stacks/3d.md` (regenerated); `references/3d.md` (the same two points in the SF3D row, and one sentence naming the six differences); `tests/skill-scripts/creative-tech-triage-python-tier.cases.mjs` (a new case for the key, and one more assertion on the hold reason for the rembg sentence).
  - **Test, red then green:** the new case "SF3D runner sets the estimator field the maker names (pretrain, not pretrained)" failed with the old line in place and passed after the fix. No existing case pinned the old line, a runner hash or a setup digest of SF3D.
  - **Said plainly:** the key fix is correct against the maker's source but changes nothing a user can see, because the entry is held and the run script stops at its first check (`extraWeights` is empty). It is not established whether open_clip 2.24.0 accepts a local file path there. The runner text is part of the setup digest, so the SF3D digest changes, but no setup of a held entry exists.
  - **Builder and review:** a Claude Sonnet 5.5 worker built the first commit from the lead's brief; the lead (Claude Opus 5.5) read every diff and, in a second commit, put the package table on its own lines and marked the SF3D read done in "Start here". No outside review: the code change is one key, and every maker line it rests on was read by the lead and the orchestrator.
  - **Checks:** on the tip (Windows, Node 24.18.0), re-run by the lead: the python-tier case file (318 passed), the 3d case file (32), the convert case file (75); the 3d page `--check` (current); `tests/docs-links-and-plans-index.test.ts` (5); `npm run typecheck`; `git diff --check`. The lead also re-ran the new case against the old key (failed) and the fixed key (passed). No full suite.
- **2026-12-11. A gzip answer's length no longer stops a pinned fetch, and the stop names the file (Team PILOT).** Base: `dev` at `6afd1d0a` (#349 merged). The orchestrator ruled the fix after the TripoSG pilot's setup stopped. Code slice only: no download, setup or run was part of it. The pilot's download, setup and runs rest on the maintainer's own words, recorded with the pilot outside the repository.
  - **The stop:** the first TripoSG setup on this machine (Windows, a 16 GB NVIDIA card, the `windows-x86_64-cu126` lock) printed its plan with the approved digest, then stopped after 45 seconds with exit 3 and the bare message "larger than the pinned size". It left nothing: no run folder, and the TripoSR setup untouched. No retry.
  - **How the cause was found:**
    - Reading the code placed the message in `fetchBytes`, passed through by the pinned-source fetch: one of the 17 code files from raw.githubusercontent.com, or the diso sdist. The message named no file.
    - The orchestrator compared the pins with the owners' listings: all 17 code sizes equal the GitHub tree at `fc5c4099`, and the sdist equals PyPI's size and SHA-256. So no pinned size was wrong. The 17 code files' SHA-256 pins were not checked against the owner here; the setup checks them after the fix.
    - It then read response headers only, with no file saved. raw.githubusercontent.com answers gzip, and the Content-Length is the encoded length: `triposg/models/autoencoders/__init__.py` comes as 68 bytes against its 52-byte pin.
    - `fetchBytes` compares that header with the decoded pin, which explains the stop. TripoSR never met this, because its smallest pinned files (870 and 1,237 bytes) get smaller under gzip.
    - Not shown by a run: that this exact file is where the setup stopped. Of the five smallest files whose headers were read, it is the only one whose gzip length is above its pin.
  - **The fix:**
    - `fetchBytes` is now the exported factory `makeFetchBytes`. Its Content-Length pre-check applies only to an answer with no Content-Encoding (or `identity`); the streamed count of decoded bytes stays the real limit, and the size and SHA-256 check after it is unchanged.
    - A non-200 answer now has its body cancelled before the status error, as the size stops already did (from the outside review).
    - It does not ask for `Accept-Encoding: identity`, because a server may ignore that and the check has to be right whatever comes back.
    - The pinned-source stops now name the file: "`<path>` is larger than the `<n>` bytes the stack pins" (exit 3), "`<path>` could not be downloaded (...)" (exit 4), and "source hash or size mismatch for `<path>`" (exit 3).
    - The converter-script fetch, the PyPI index fetch and the listings use the same `fetchBytes` and are covered. The wheel downloader's stream does no header check, so it has no such mistake.
  - **The approval stays valid:** paired setup previews for `3d.a.triposg` at `dev` `6afd1d0a` and at this slice's code commit both print setupDigest `94361d69…b222` and the same runner hash. No entry data, runner text or stack file changed.
  - **Still shown only by a real setup:** that the 17 files and the sdist now pass, and everything after them (the 72 wheels, the diso build, the compiler it uses).
  - **Tests, red then green:** eight new cases in the python-tier case file, none removed:
    - a gzip answer with a 68-byte header and a 52-byte body passes at 52;
    - an unencoded answer above the pin stops before its body is read;
    - a decoded body above the pin stops;
    - `identity`, in any case, is treated as unencoded, before the body is read;
    - a non-200 answer gives a status error and its body is cancelled;
    - a setup whose code-file fetch is too large, fails, or has the pinned size with other bytes stops and names the file;
    - an oversized sdist names its filename.
    Against the code without the fix the worker saw all eight fail (318 of 326), but five of them failed only because `makeFetchBytes` did not exist yet. So the lead also ran the cases with the factory kept and one part of the fix taken out at a time. With the old header check back, only the gzip case failed (325 of 326). With the header check and the cancel on a non-200 answer removed, the unencoded, `identity` and non-200 cases failed (323 of 326). All passed with the fix (326 of 326).
  - **Builder and review:** a Claude Sonnet 5.5 worker built the code commit from the lead's brief, and the lead (Claude Opus 5.5) read every diff. One read-only outside pass (Codex, GPT-6.2 Sol, medium effort) on the first two commits found no high or medium point and three low ones. All three are taken in a third commit: the cancel on a non-200 answer; two cases that passed without the behaviour in their titles (the `identity` case now has a body that fits, so only the header check can stop it, and the mismatch case keeps the pinned size, so only the SHA-256 catches it); and two claims in this entry that went further than the evidence, now narrowed.
  - **Checks:** on the tip (Windows, Node 24.18.0): the python-tier case file (326), the convert case file (75), the 3d case file (32), the wheel-store case file (80); `tests/docs-links-and-plans-index.test.ts`; `npm run typecheck`; `git diff --check`. No full suite.
- **2026-12-11. A Windows setuptools build uses the compiler the Skill bound, and refuses another Visual Studio environment (Team PILOT).** Base: `dev` at `51f604e9` (#350 merged). The orchestrator ruled the fix after the second TripoSG setup attempt stopped. Code slice only: no setup or run was part of it.
  - **The attempt, as it happened** (the maintainer's yes for a second attempt, after #350). A fresh preview at `51f604e9` printed the approved digest. The setup ran from 04:59:47 to 05:09:37 and ended with exit 4.
    - The gzip fix worked: the 17 code files and the diso sdist passed.
    - All 72 wheels arrived and were kept in the download store (2,851,606,162 bytes).
    - ninja was not found, so torch's `cpp_extension` used the distutils backend. torch warned that CUDA 12.9 has a minor version mismatch with the 12.6 PyTorch was built with.
    - nvcc then compiled `cudualmc.cu` with the include folders of **Visual Studio 18 BuildTools, MSVC 14.51.36231** ahead of everything else, and stopped at CUDA's `host_config.h(170)`: "unsupported Microsoft Visual Studio version! Only the versions between 2017 and 2022 (inclusive) are supported!".
    - The bound compiler was Visual Studio 2022 Community, MSVC 14.40.33807. No wheel was built.
    - The clean-up could not remove an empty scratch tree; its innermost folder, a WinINet cache folder, is Hidden and System. That gave "cleanup failed" (exit 4). The left folder was removed later on the maintainer's word.
  - **The cause, read from the locked sources** (setuptools 78.1.0 and torch 2.14.1+cu126, read from the kept wheels, nothing run):
    - setuptools' `_get_vc_env` uses the given environment whole only when `DISTUTILS_USE_SDK` is set; `MSSdk` is not read at this version.
    - Otherwise it runs `vswhere -latest -prerelease` and activates the newest Visual Studio with C++ tools.
    - torch then runs nvcc with `--use-local-env`, so nvcc took that Visual Studio's compiler.
    - The Skill passed INCLUDE, LIB and a build PATH with the bound compiler first, but did not set `DISTUTILS_USE_SDK`, so setuptools ignored them.
  - **The fix,** for a Windows build with a CUDA toolkit that does not use cmake (TripoSG's diso):
    - Setup sets `DISTUTILS_USE_SDK=1`. Before that it checks that INCLUDE and LIB are set, hold the bound compiler's own `VC\Tools\MSVC\<version>\include` and `lib\<target>` folders, and hold no entry under any other `VC\Tools\MSVC\` folder.
    - The check compares the folder names written in INCLUDE and LIB, after resolving `.` and `..` (from the outside review: an entry such as `<bound>\..\14.51…\include` passed before); it does not look inside the folders.
    - Otherwise it stops before anything is downloaded or built (exit 2) and says to start the setup from the developer environment of the bound compiler's host and target: the x64 Native Tools Command Prompt for an x64 compiler on x64, or `vcvarsall.bat <host>_<target>` for a cross compiler.
    - The preview prints a `build environment` line.
    - `DISTUTILS_USE_SDK`, the two folders and the full INCLUDE, LIB and (when set) LIBPATH values enter the setup digest. TripoSG's digest therefore moves, and the maintainer answers the setup question again. On the pilot machine the preview printed `94361d69…b222` before this slice, `888491b6…8952` at its first commit, and `31779ab3…d55d` at the review fixes (LIBPATH added).
    - Every other digest is byte-identical, and the cmake path (TripoSR) is unchanged.
  - **Not checked:** the Windows Kits entries in INCLUDE and LIB; LIBPATH (bound into the digest, not checked); whether diso's build needs rc.exe or mt.exe and finds them, since the build PATH adds no Windows Kits bin folder.
  - **Shown only by the next real build:** the link step, rc.exe and mt.exe on the trimmed PATH, and whether MSVC 14.40 with CUDA 12.9 builds diso.
  - **Read, not changed:**
    - The clean-up runs `fs.rmSync` on the scratch folder in a `finally`, and the tool runner kills the process tree only on a timeout, not on a failed exit. A process the build left behind, or the System attribute on the WinINet cache folder, can therefore make the clean-up fail.
    - A left run folder makes the next real setup refuse ("setup requires a fresh run directory"); the preview is not affected. The run id is fixed for a first setup; it is not a digest field of its own but enters through the venv folder in the build PATH.
    - Before this slice, a user whose environment had a compiler but no matching INCLUDE and LIB got no refusal, and setuptools chose a Visual Studio itself.
  - **A run and the environment** (asked by the orchestrator; read, and one case, `msvc env 7`):
    - A run binds the same tools and makes the same checks as setup, then compares the recorded digest with a fresh one. So a run must be started from the same developer environment as the setup, although it compiles nothing.
    - Started outside any developer prompt, with no `cl` on PATH, it stops with "compiler was not found on PATH" (exit 2). That was so before this slice.
    - Started with `cl` on PATH but without INCLUDE or LIB, it stops with this slice's message, which says to start the *setup* from the Native Tools prompt. For a run that misleads: the run, not a new setup, should start there. Reported to the orchestrator as a finding; not changed here.
    - With INCLUDE, LIB or LIBPATH changed (another prompt, or a Visual Studio or Windows SDK update that moves the Windows Kits folders), it stops with "setupDigest changed; preview setup and give the go-ahead again" (exit 2). The same environment as the setup's runs again; when that environment is gone, a new preview, the go-ahead and a new setup are the only way on.
    - `references/3d.md` says this.
  - **Tests, red then green:**
    - Twelve new cases fail against the unfixed code and pass with it: the good environment; the digest bound to INCLUDE, LIB and LIBPATH, one variable changed at a time in one fixture; nine refusals (INCLUDE or LIB missing or empty, the bound folder missing from either, another Visual Studio, an entry climbing out with `..`, another toolset); and the prompt wording by host and target. The worker's red run was 328 of 339; after the review fixes the lead ran the cases against the code before them (329 of 340, the eleven that changed failing) and with them (340 of 340), and showed directly that the old check passed a `..` entry and the new one refuses it.
    - Two guard cases pass both ways: the cmake path unchanged, and Linux and a Windows build without a toolkit unchanged.
    - One fixture (`cmakeProject`) now gives INCLUDE and LIB. No case was removed or weakened.
  - **Builder and review:** a Claude Sonnet 5.5 worker built the code commit from the lead's brief and the lead's source read. The lead (Claude Opus 5.5) read every diff. One read-only outside pass (Codex, GPT-6.2 Sol, medium effort) on the first two commits found two medium points (the `..` entry; a digest case that compared two fixtures, so it passed without LIB) and five low ones (the prompt for a cross compiler; LIBPATH outside the digest; refusal cases that compare a listing; and wording in this entry and `3d.md`). All are taken in a third commit except the listing comparison, kept as it is: the refusal comes before any download or write.
  - **Without an outside review:** the review-fix commit (`8ad39196`), the Log commit (`ae448d24`) and the commit with the run case and this text had no outside review: the lead and the orchestrator read the first two, and the lead the third, which the orchestrator reads before the merge.
  - **Checks:** on the tip (Windows, Node 24.18.0): the python-tier case file (341, with `msvc env 7`), the convert case file (75), the 3d case file (32), the wheel-store case file (80); the 3d page `--check` (current); `tests/docs-links-and-plans-index.test.ts`; `npm run typecheck`; `git diff --check`. No full suite.
- **2026-12-11. A Windows setuptools build gets the Windows SDK tool folder of its developer environment, so the linker finds rc.exe (Team PILOT).** Base: `dev` at `fee37b0c` (#351 merged). The orchestrator ruled the fix after the third TripoSG setup attempt stopped. Code slice only: no setup or run was part of it.
  - **The third attempt, as it happened** (the maintainer's typed approval of digest `31779ab3…d55d`; dev `fee37b0c`):
    - The setup ran from 07:11:47 to 07:14:14 (147 s) and ended with exit 4.
    - The 72 kept wheels were reused, each hashed again, with no download.
    - The build output names only the bound compiler, `…\2022\Community\VC\Tools\MSVC\14.40.33807\bin\HostX64\x64\cl.exe` and its `link.exe`. The full output (654 lines) has no hit for 14.51, Visual Studio 18, BuildTools or vswhere, so the previous slice's fix is shown by a real build.
    - ninja was not found and torch used the distutils backend.
    - Warnings:
      - CUDA 12.9 against 12.6, a minor version mismatch (a warning only);
      - nvcc #108-D in the Windows Kits 10.0.26100.0 `rpcndr.h`, and #177-D (an unused variable in `cumc.cu`);
      - cl C4661 (explicit template instantiation) and D9002 (ignoring `-O3`).
    - nvcc and cl compiled; `link.exe /DLL /MANIFEST:EMBED` then stopped with "LINK : fatal error LNK1158: cannot run 'rc.exe'". No wheel was built.
    - The clean-up removed the run folder this time and left only the download store and `last-failure.log`.
  - **The cause** (setuptools 78.1.0 and torch 2.14.1+cu126 read from the kept wheels; Visual Studio's `winsdk.bat`; the Microsoft Learn page for LNK1158; nothing run):
    - setuptools links an extension DLL with `/MANIFEST:EMBED,ID=2`. The linker then starts `rc.exe`, and it looks for it only in its own folder and on the PATH.
    - `rc.exe` (with `rcdll.dll`) lives in the Windows SDK tool folder, `%WindowsSdkVerBinPath%\<host architecture>`, which the developer prompt puts on its PATH. The Skill's build PATH is built, not inherited, and held no Windows Kits folder.
    - The other programs on this path are covered:
      - `cl`, `link`, `lib` and `cvtres` are in the bound MSVC bin;
      - nvcc's `cudafe++`, `ptxas`, `fatbinary`, `nvlink` and `bin2c` are in the toolkit bin, and `cicc` in `nvvm\bin`, found by nvcc itself;
      - setuptools starts `rc` and `mc` itself only for `.rc` and `.mc` sources (diso has none), and `mt` not at all.
  - **The fix,** for the same build only (Windows, a bound CUDA toolkit, no cmake):
    - The folder is taken from `WindowsSdkVerBinPath` for the bound compiler's host (x64 for HostX64), never searched for.
    - Setup stops before anything is downloaded (exit 2), saying to start from the developer environment of the bound Visual Studio, when:
      - the variable is missing, or is not a drive-rooted `<Windows Kits folder>\bin\<SDK version>`;
      - INCLUDE does not hold that Kits folder's `Include\<version>\um` and `\shared`, or LIB its `Lib\<version>\um\<target>` (the bound compiler's target, not its host);
      - INCLUDE and LIB name another SDK version, or more than one (UCRT folders are left out of this, since `winsdk.bat` may pick another UCRT version);
      - the folder lacks `rc.exe` or `rcdll.dll`;
      - the folder holds a file named like a tool taken from elsewhere (cl, link, lib, cvtres, nvcc, python, uv, the bound cmake or tar).
    - The folder goes on the build PATH right after the compiler's folder. The linker looks in its own folder first, so cl, link, lib and cvtres still come from the bound MSVC bin; the toolkit bin stays first for nvcc. Just before `uv build` (and at preflight) setup checks again that no build PATH folder before it holds `rc.exe` or `rcdll.dll`, that both are still in it (not hashed again), and that it holds none of the names above.
    - The folder, the version and the size and hash of `rc.exe` and `rcdll.dll` enter the setup digest, and the dry run prints a `Windows SDK tools` line. TripoSG's digest moves, and the maintainer answers the setup question again. On the pilot machine the preview at this slice prints `356b1264…3259` and passes the new check (`…\Windows Kits\10\bin\10.0.26100.0\x64`).
    - The cmake path is unchanged: MSBuild finds its SDK tools itself, and TripoSR built on this machine.
  - **Shown only by the next real build:** that the link step now completes and embeds the manifest; that `rc.exe` from the SDK folder runs with this PATH; and whether MSVC 14.40 with CUDA 12.9 gives a diso wheel that loads.
  - **Tests, red then green:**
    - With the first commit's cases and fixture in place, the unfixed code fails 27 of 368 and passes 341. The first commit passes 367 of 367; one redundant refusal row (cl.exe in capitals) was dropped after the red run.
    - The review fixes add cases. Against the first commit's code they fail 14 of 378 (364 pass); with the fixes, 378 of 378 pass.
    - New cases:
      - `sdk bin 1`: the PATH order and the preview line;
      - `sdk bin 2`: the digest bound to the hashes and the version, and a stale approval refused;
      - `sdk bin 3`: 29 refusal rows;
      - `sdk bin 4`: a shadowing tool appearing before the build;
      - `sdk bin 5`: cmake, Windows without a toolkit and Linux unchanged (passes both ways);
      - `sdk bin 6`: the x86 host folder, the target naming the lib folder, a `CMake.exe` shadow, and unit cases;
      - `sdk bin 7`: a UCRT folder of another version passes;
      - `sdk bin 8`: an `rc.exe` or `rcdll.dll` in the toolkit or MSVC bin is refused, at preflight and when it appears before the build;
      - `sdk bin 9`: `rc.exe` or `rcdll.dll` removed after preflight is refused before the build.
    - The fixture `cmakeProject` now sets `WindowsSdkVerBinPath` and fakes the SDK folder.
    - Two existing cases were changed, not weakened. `msvc env 2`'s loose environment gained Windows Kits entries. `msvc env 7` now moves the digest by an added entry and also checks the new version-mismatch refusal (with all Kits entries moved together).
    - `sdk bin 2` moves the digest by a same-size `rc.exe` of another hash. The version field cannot be moved alone, as the folder path holds the version.
  - **Builder and review:**
    - A Claude Sonnet 5.5 worker built both code commits from the lead's brief and source read. The lead (Claude Opus 5.5) read every diff.
    - One read-only outside pass (Codex, GPT-6.2 Sol, medium effort) on the first two commits found three medium points and several low ones. The medium points: a valid prompt with a different UCRT version was refused; an environment with another Kits root or an x86 `um` lib folder could pass; an `rc.exe` earlier on the PATH could run instead of the hashed one.
    - Taken in `976448de`: the three medium points; a drive-less rooted path; python and uv as shadow names; a same-size hash case and a `CMake.exe` case; and wording in `3d.md` about what is checked again and which message a changed SDK version gives.
    - Not taken, noted here: `link.exe` and `cvtres.exe` are not hashed on their own (this predates the slice; `cl.exe` is), and which copy of a DLL shared by name with System32 the Windows loader takes for a program in the SDK folder.
    - The review-fix commit and the Log commits after the review had no outside review; the lead and the orchestrator read them.
    - The preview on the pilot machine at the review fixes still passes, with the same digest `356b1264…3259` (`24j-triposg-preview-sdk-976448de.log`).
  - **Checks:** on the tip (Windows, Node 24.18.0): the python-tier case file (378), the convert case file (75), the 3d case file (32), the wheel-store case file (80); the 3d page `--check` (current); `tests/docs-links-and-plans-index.test.ts`; `npm run typecheck`; `git diff --check`. No full suite.
- **2026-12-11. TripoSG loads as the maker does, and a failed mesh extraction stops with a clear message (Team PILOT).** Base: `dev` at `b5ae8bec` (#352 merged). The orchestrator ruled the fix after the first TripoSG run stopped. Code slice only: no setup or run was part of it.
  - **Run 1, as it happened** (the maintainer's typed go-ahead for the setup of digest `356b1264…3259` and the runs, one at a time; the orchestrator's word for run 1; checkout at `b5ae8bec`; the run script `run-run5.ps1`, outside the repository):
    - The input was the cut-out vase 1 PNG (200,215 bytes). The digest check passed.
    - The run took 100.2 s and ended with exit 4.
    - The 50 denoising steps completed, at about 5.6 steps a second.
    - The flash mesh step then stopped at the first VAE query, in `autoencoder_kl_triposg.py:207` (`proj_query`), with "RuntimeError: mat1 and mat2 must have the same dtype, but got Float and Half". No mesh was written.
    - The card peaked at 6,522 MiB, 4,575 MiB above idle; the 1 s and the 100 ms samples agree. The runner process peaked at about 10.0 GiB of RAM.
    - The only warning: diffusers' "`torch_dtype` is deprecated … use `dtype`". The run stopped before diso's mesh extraction.
  - **The cause** (the orchestrator's read, checked by the lead against the installed diffusers 0.41.0; nothing run):
    - The runner loaded with `from_pretrained(..., torch_dtype=torch.float16).to("cuda")`. In diffusers, `torch_dtype` casts only the tensors in the checkpoint (`model_loading_utils.py:234-248`); the model is built under `init_empty_weights()`, which leaves buffers real; and nothing casts the whole model afterwards except for float8 (`modeling_utils.py:1526-1531`).
    - The VAE's point embedder builds its `frequencies` buffer with an explicit `dtype=torch.float32` and `persistent=False` (`embeddings.py:55-64`). So the buffer is not in the checkpoint and stays float32. The queries become float32 through it, and the next layer, `proj_query`, is float16.
    - The maker's script loads with `from_pretrained(dir).to(device, dtype)`. `DiffusionPipeline.to` with a device and a dtype casts every module, buffers included.
    - The import-chain read of the "maker's settings" Log entry above said the two loads end in the same state. That was wrong, and the orchestrator's review of that slice missed it too.
  - **The fix,** the TripoSG runner text in `convert-stack.mjs` only:
    - The load is the maker's: `from_pretrained(str(maker), use_safetensors=True, local_files_only=True).to("cuda", torch.float16)`. The offline, safetensors-only loading is kept; `torch_dtype` is dropped, as in the maker's call. The model now loads in float32 on the CPU before the cast, so host RAM may peak higher than in run 1.
    - A failed mesh extraction now stops with a clear message. The maker's `flash_extract_geometry` prints the error and returns `(None, None)`; its pipeline then fails at `pipeline_triposg.py:321` on `None.astype` before it returns. The runner catches an `AttributeError` from the pipeline call whose message is that one, and stops with "TripoSG: the mesh extraction failed (the maker's code printed the reason on standard output); no mesh was written"; any other `AttributeError` is raised as before. The match is on the message only, so an unrelated `AttributeError` with the same text inside the call would get the same stop (an outside review pointed this out; it was left as is so the shipped text stays the text the hand tests ran).
    - A result whose vertices or faces are `None`, or with no faces, stops before anything is written. An empty vertex array with faces is not checked.
    - The mesh line is the maker's, on the orchestrator's ruling under the maintainer's "maker's settings" answer: `trimesh.Trimesh(vertices.astype(np.float32), np.ascontiguousarray(faces))`, with trimesh's default processing (NaN or infinite vertices removed, duplicate vertices merged). The runner had `process=False`, which came in with the first build of the Python tier (`f01e8ded`, 2026-12-03) with no recorded reason. Vertex counts and watertightness can differ from a mesh written without it.
    - The runner hash changes, so the setup digest moves. The maintainer answers the setup question again, and the new setup downloads the 74 wheels again: a setup that succeeds drops its download store. The 13 model files stay in place and are checked again.
  - **A line-by-line read against the maker's script** (outside the repository, 16 points): apart from the load and the mesh line, every difference is the same in effect or deliberate (the offline verified files under D23; BiRefNet as the cut-out under D34 as amended 2026-12-03; the import path).
  - **Two hand tests of the fixed runner text** (hand tests, not pilot runs: one machine, Windows with a 16 GB NVIDIA card, one run each, outside the Skill; on the maintainer's typed go-ahead for up to three and the orchestrator's word for each):
    - **The setup:** a script outside the repository ran the existing setup's venv on a runner file. Lines 1-62 of that file are the recorded runner; the rest is this slice's runner block, byte for byte. The script took the run folder's file list before and after each run, and the lists matched both times. All 13 model files matched their pins after both runs.
    - **Vase 1** (the cut-out PNG): exit 0 after 32.0 s.
      - The mesh has 968,736 vertices and 1,937,440 triangles. It is watertight: every edge is in exactly two triangles, and no triangle is degenerate.
      - The card peaked at 10,150 MiB, 8,203 MiB above idle, in the mesh step. The runner process peaked at about 6.3 GiB of RAM, below run 1's 10.0 GiB.
    - **Vase 2** (the JPEG, through the BiRefNet cut-out): exit 0 after 33.8 s.
      - The cut-out's alpha ran from 0 to 255, with 83.1 % of pixels in the maker's lowest bin and 16.1 % in its highest. So the maker's `prepare_image` check passed and needed no background-removal network.
      - The mesh has 703,004 vertices and 1,406,008 triangles, watertight.
      - The card peaked at 12,456 MiB (10,509 above idle); BiRefNet ran in the same process. RAM peaked at about 6.9 GiB.
    - **The maker's output:** the extraction printed its grid size (505³) and no error. The warnings were:
      - diffusers' generic note on a module-wide cast, which names no module to keep in float32;
      - the maker's own deprecated-indexing warning from torch.

      The `torch_dtype` deprecation warning of run 1 is gone.
    - **The shapes**, read from shaded renders: both are the input's vase.
      - Vase 1 has a smooth body and a clean rim and foot.
      - Vase 2 has its twisted lobes, but its fine ribs come out as irregular ripples.
      - In both, the mouth is open over a shallow, lumpy floor inside the neck.
    - **Still owed:** the pilot runs through the Skill's own path, after a new setup.
  - **Tests:** a new case pins the load call (no `torch_dtype`), the order try / pipe call / handler, the exact `AttributeError` text, the empty-mesh stop before the mesh is written, and the maker's mesh line without `process=False`. It fails against the old runner text and passes after. The existing TripoSG settings case still passes, because the pipe call is now indented inside the `try`.
  - **Builder and review:** the lead (Claude Opus 5.5) built this slice from the orchestrator's rulings, and the orchestrator read the hand runner and its script. One read-only outside pass (Codex, GPT-6.2 Sol, medium effort) on the first three commits found no high or medium point and three low ones. Taken: the test now pins the pipeline's own `try` block (an earlier `try` in the cut-out helper could satisfy the old order check) and that the unpacking line exists; the Log wording on the handler and on the empty-mesh check was narrowed to what the code does. Not taken, so the runner text stays the text the hand tests ran: the handler matches on the message only, and an empty vertex array with faces is not checked. The review-fix commit had no outside review.
  - **Checks:** on the tip (Windows, Node 24.18.0): the python-tier case file (379), the convert case file (75), the 3d case file (32). No full suite.
- **2026-12-11. BiRefNet v1 and v2 helpers in the ComfyUI lane (Team NODE).** Base: `dev` at `3578bd67` (#353 merged). Follows the paper study of 2026-12-11 (side-session notes, not in the repository), which read the owners' listings, the DINOv3 licence file, the ComfyUI and workflow_templates sources and the docs, and changed nothing.
  - **Rulings (maintainer, relayed by the orchestrator, 2026-12-11):** "All recommended", for both rounds of questions. The first round settled four points: pin all four v2 files as candidates (general dis5k first, light second, large-photo hrsod and camouflage cod named for their cases); v1 beside v2 in the ComfyUI lane; name ComfyUI's built-in template and keep no copy; a small pilot after the slice merges. The second round settled eight decisions:
    - **L1, company use:** v2 is offered for company use with the licence notice; nothing in `companyUseProblem` changes.
    - **L2, the licence:** helpers get an optional `licence` object (name, url, commercial, condition), validated like an entry's licence. v2 needs a recorded acceptance of the DINOv3 License, in the shape entries use (`licenceAccepted: [{ entry, licence, on }]` in `triage.image`, with `entry` the helper's new `id`); v1 (MIT) and the laneless BiRefNet pick never need one.
    - **L3, the RMBG-2.0 wording:** re-worded to its real reasons (gated, non-commercial under CC BY-NC 4.0, a pickle file) in `helpers.md`, `runtimes/trellis-cpp.md` and the `makersNote` of `3d.a.trellis2`.
    - **N1, the v1 floor:** `>=0.48.0`, so one floor serves both versions.
    - **S1, the lookup line:** v2 general (or light when general does not fit) first, v1 for everyday cut-outs and soft edges, hrsod and cod named for their cases.
    - **S2, processor-only ComfyUI:** not offered; `fitComfyHelpers` still returns nothing without a graphics backend, now pinned by a case for background removal.
    - **W1, a reference pin for the templates:** an optional `workflow` object on the ComfyUI background-removal helpers (repo, commit, template path, SHA-256, licence, `customNodes: []`, docs source, read date) plus tested-pins rows; no copy of any workflow file.
    - **P1, the pilot:** a fresh ComfyUI copy at the v0.48.0 tag, its own go-ahead, no update of the maintainer's deploy copy.
  - **What changed:**
    - `references/stacks/image.json`: five new helpers after the laneless BiRefNet (which is unchanged and still first), all task background-removal, lane comfyui, status candidate, floor `>=0.48.0`, each with an `id`, a `licence` and a `workflow` object:
      - four v2 helpers from `Comfy-Org/BiRefNet-v2` at `cdde562a53680d340ea4ce19dd645c9b4d5079ea`, one file each, in the order dis5k, lite_dis5k, hrsod, cod, with the DINOv3 License and `needsAcceptance`;
      - v1 from `Comfy-Org/BiRefNet` at `884af709e9b795d89dafbf97f29c8d6a2386f5c6` (`background_removal/birefnet.safetensors`, 444,473,596 bytes, byte-identical to the existing ZhengPeng7/BiRefNet pin), MIT.
      - Sizes and SHA-256 were re-read the same day from the Hub API (`lfs.oid`) and equal the study's table; the two template hashes were re-computed from the raw bytes at the two commits and equal the study's. `image.md` is regenerated.
    - `scripts/lib.mjs`: `validateHelpers` allows the lane `comfyui` for background removal (the stable-diffusion.cpp lane stays upscaling only) and validates `id` (safe, unique), `licence`, `workflow` and the two lookup notes; `fitComfyHelpers` takes a task. `readRecord`, `projectPath` and `checkSafePath` moved from `fetch-stack.mjs` to `lib.mjs` unchanged, so the lookup reads the project record with the same reader; `helperAcceptance` is new. `scripts/fit-video.mjs` exports `workflowPinOk`, which the video entries and the helper `workflow` check now share.
    - `scripts/triage.mjs`: `renderHelperPicks` takes the task into account and has a ComfyUI branch for background removal (ready, below the floor or unreadable with the update step, not found with the install step, and the plain BiRefNet line otherwise); `helpers` takes `--project <dir>`; the page prints each helper's licence and pinned template and its fixed sentence now speaks of upscaling and background removal.
    - `references/helpers.md`: the ComfyUI lane of "Background removal" (the five files and their use, the floors and reasons, the fit heuristic, the two templates and their pins, the DINOv3 terms in short, the acceptance step, the RMBG-2.0 sentence, and a line that the maker still points to v1 for general use and matting). `references/asking.md` step 3 gains the helper acceptance sentence.
    - `registry/tested-pins.json` and `.md`: five `hf-file` rows (v2 with the `NOASSERTION` licence and a note, v1 MIT) and two `git-commit` rows for the template commits, all candidate.
    - Tests (`creative-tech-triage-image.cases.mjs`): 16 new cases (below). Six existing assertions changed (below).
  - **Red first:** of the 16 new cases, 15 failed against the unchanged code: validation of the ComfyUI background lane; the licence, id and workflow shapes; the shipped stack's five helpers; `fitComfyHelpers` by task; the Upscaling and background lines kept apart; the ready line with an accepted licence; the not-accepted line (nine kinds of missing or wrong record); the acceptance per helper id and the light pick; the update step below 0.48.0 or unreadable; the install step and the plain line; the `--project` folder check; the generated page; the cards and the RMBG-2.0 wording; the tested pins. One new case (no graphics backend gives the plain line) passed already, as a pin of existing behaviour. After the change the whole image case file passed (84).
  - **They bite:** with the task test in `fitComfyHelpers` removed, 13 cases failed (six new fit, separation and lookup cases, and seven existing helper cases that read the Upscaling line); with the acceptance lookup made to always answer "accepted", 5 cases failed (the not-accepted, per-id, below-floor, install and "never need" cases). Both lines were restored; the file is byte-identical to the one before.
  - **Existing assertions changed (none removed):** below ComfyUI 0.48.0 the background-removal line now carries its own "Step: update ComfyUI", so six assertions that said "no update step" for the whole lookup output now say it for the Upscaling line only (a `upscalingOf` helper): five in the image case file (the first lookup case at 0.47.0, "the ComfyUI helper picks first" at 0.47.0, the Apple 0.46.0 case, the sheet.tools case, the shipped Kandinsky case at 0.47.0) and one in the ltx case file (the sheet.tools case at 0.47.0). In the first commit four of them (the first lookup case, "the ComfyUI helper picks first", the Apple 0.46.0 case for install text, and the shipped Kandinsky case) lost their whole-output check for install and stable-diffusion.cpp text; it was restored in `628d7cb6` (below), so all six assert it again on the whole output. The cases at `image.cases.mjs` 582-613, 615-648, 715-723 and 725-747 and `ltx.cases.mjs` 686-700 otherwise pass unchanged.
  - **No setup digest moved (L3):** `makersNote` is read by no script (grep: only the case files read it). `3d.a.trellis2` is the trellis-cpp runtime and has no `python` block, so it is not on the Python tier. `setupDigest` in `convert-stack.mjs` hashes `id`, `maker`, `makers`, `packages` and `python` (and the device, lock, toolchain and runner), not `makersNote`; computing it for `3d.a.triposg` and `3d.a.trellis2` with the note changed gave the same digest. The TripoSG, TripoSR and SF3D entries are untouched, `3d.md` regenerates unchanged and its `page --check` passes.
  - **Builder and review:** built by a Claude Sonnet 5.5 worker; the lead (Claude Opus 5.5) read every line of the diff and re-ran the checks. Outside review, read-only: Codex (GPT-6.2 Sol, medium effort) through the host-agent-router. It found two medium and six low points; seven are fixed in a further commit, each with a case red before and green after: the large-photo and camouflage files are named as ready only with their own acceptance; `needsAcceptance` is refused outside ComfyUI background-removal helpers; a helper id may not equal an entry id; a helper workflow names exactly one template; the card says to pick the chosen file in the v2 template's loader (and 2048 for hrsod); each new helper's bullet on the page shows its file's full SHA-256; and an impossible date (2026-02-30) is among the not-accepted cases (`isValidDate` already refused it). Not changed: the lookup takes one fitting file per source before checking the version floor, so a newer-floor file could hide an older-floor sibling; the five shipped files share one floor, so it does not bite today.
  - **Orchestrator's read (two changes, `628d7cb6`):** the orchestrator read `8ca9e5ce` and asked for two changes, built by the same Sonnet worker and read by the lead. (1) On a found ComfyUI below 0.48.0, or with an unreadable version, the background-removal line had named only the ComfyUI picks and the update step, which lost the plain pick that N1's users keep; when no ComfyUI pick is ready the line now adds "Until then, use BiRefNet (the pick without ComfyUI)." (the label read from the stack), and the Floors paragraph of `helpers.md` says the same. One new case covers the below-floor and the unreadable-version lookups; it failed on the code before the change and passes after. (2) The whole-output check for install and stable-diffusion.cpp text was restored in the four narrowed cases that had lost it (named above); the other two had kept it.
  - **Checks:** Node 24.18.0, re-run by the lead on the final commit `628d7cb6`: `node --test` for the image (90), ltx (31), 3d (32), python-tier (379), convert (75) and fetch (62) case files, all passing; `triage.mjs page` `--check` for `image.json` and `3d.json`, both current; `tested-pins.mjs --check` ok (300 entries); `vitest run` of `docs-links-and-plans-index`, `tested-pins` and `creative-tech-triage` (105 passing); `npm run typecheck` exit 0; `git diff --check` clean. No full `npm test` (CI runs it).
  - **Open:** the pilot (P1): a fresh ComfyUI copy at the v0.48.0 tag with its own go-ahead; v2 dis5k, v2 lite and v1 on two or three inputs, at resolution 1024, one machine and one run. Nothing is marked measured until then. The sample images that ship with the template repository are not cleared for use (whether MIT covers them is not established).
  - **Unverified:** nothing was downloaded, installed or run; no run happened. Sizes and hashes come from the owners' listings and the raw template bytes. The memory figures (about 1.73 GiB for the 625 MB files, 1.08 GiB for the light file, 1.52 GiB for v1, from file GiB x 1.25 + 1) and the disk figure (1.2 times the bytes) are heuristics; "about twice as fast" for the light file is the ComfyUI docs' claim. The DINOv3 text was read from Meta's own repository because Meta's licence page could not be read by a tool.
- **2026-12-11. A Python tier setup keeps its original error and its finished setup when clean-up fails (Team PILOT).** Base: `dev` at `3578bd67` (#353 merged). Code slice only; the setups and runs below were pilot steps outside the repository.
  - **Setup 5, as it happened.** It ran on the maintainer's typed approval of the TripoSG setup digest `7d76f211…9263`, with checkout `3578bd67` and the pilot's setup script (outside the repository).
    - It ended with exit 4 after 738.7 s. The only error line was "cleanup failed; kept: work-…".
    - Log `25e-triposg-setup.log`, SHA-256 `dbbcfd2f…df49`.
    - **On disk afterwards:**
      - The download store was kept: 72 wheels plus its record, 2,851,606,162 bytes. So the downloads had finished, and the error was not a verification error.
      - The new run folder, with its venv, its wheel and its work folder, had been removed.
      - The setup record and the project file were unchanged. No lock was left.
    - **No tool failed:** the tool-failure log was not written. So the install, the build and the wheel install had all passed.
  - **Two defects,** read from the code:
    - **The error is lost:** a clean-up failure in `finally` replaced the original error message and code.
    - **A finished setup is thrown away:** after the build and every check, the work folder is removed and then the record is written. If that removal throws, the catch turns it into a failure, the record is never written, and `finally` removes the whole run folder.
    - Together they match what was on disk. The most likely throw was the removal of the work folder at the end of a good setup. The wheel-count, path and record checks just before it are not excluded, because their messages were lost too.
  - **What held the folder is not established.** The candidates:
    - the pilot's own setup script, which walked the `.python` folder every 20 s while the setup ran;
    - a compiler telemetry helper that the build starts and that lingers;
    - the virus scanner.
  - **Setup 6:** a copy of the setup script without the walk, same digest, re-run on the maintainer's typed word. It passed in 132.0 s and recorded the setup; its work folder was removed. That is one pass, not proof.
  - **What changed** (`convert-stack.mjs`, the Python tier setup and run path):
    - **Retries.** A removal that fails with EBUSY, ENOTEMPTY, EPERM or EACCES is tried again after 100, 200, 400, 800, 1,000 and 1,000 ms: 3,500 ms per removal. One clean-up removes up to three folders, so it waits about 10.5 s at worst.
      - The path is checked as safe before every try.
      - Any other code is not retried.
    - **A finished setup is kept** when only its work folder stays busy. The setup is recorded, and the notice says the setup is usable and names the folder as build left-overs that may be deleted.
      - A path that turns unsafe, or any code outside the retry list, still stops the setup.
      - The record's path and text are checked again just before it is written.
    - **The original error comes first.** A clean-up failure is appended to it; the code stays.
      - Every clean-up step, its checks included, is guarded, and the later steps still run.
      - Only what still exists is named.
    - **A run** that wrote its mesh but cannot remove its work folder now ends with exit 0, not exit 4. The notice says the folder holds the run's staged copies of the model files (several GiB) and may be deleted. The mesh is written and verified, so a busy temporary folder does not undo the run.
    - **A lock** that cannot be removed after a success gives exit 4, worded for a setup or a run.
    - The setup digest and the runner text do not change.
  - **Tests:** 17 new cases in the python-tier case file, and one case changed on purpose. Case 4 expected a removal failure with a code outside the list (EINVAL) to give a recorded setup; it now expects the setup to stop. No case was removed. Each new case that can bite failed before its fix and passed after; the cases that guard against movement pass both ways.
  - **Builder and review:**
    - A Sonnet worker built the slice from the lead's brief. The lead read every diff and ran the checks again.
    - One read-only outside pass (Codex, GPT-6.2 Sol, medium effort) found 1 high, 3 medium and 4 low points; all but one were taken. Its sandbox could not run the tests, so it was a reading of the code.
    - The orchestrator read the result and asked for three changes: an unsafe path stops the setup, the run notice says what the left folder holds, and this entry.
  - **Follow-ups:**
    - A Hidden+System cache folder under the work folder's home cannot be removed by retries. It is now named, and it no longer costs the setup.
    - Turning off the compiler's telemetry helper in the build environment would move the setup digest.
    - `scratch` is set before `makeDir` creates it. This predates the slice.
  - **Checks:** on the tip (Windows, Node 24.18.0): the python-tier case file (396), the convert case file (75), the 3d case file (32), the typecheck and `git diff --check`. No full suite. One machine; setups 5 and 6 and the runs were one launch each.
- **2026-12-11. TripoSG without a compile step, as a separate alternative entry (Team NODE).** Base: `dev` at `3578bd67` (#353 merged). Code, stack and test slice; no run, nothing installed or built.
  - **The rulings** (the maintainer's eight answers, as the orchestrator passed them on):
    - A separate entry, so the compile entry stays: "TripoSG without a compile step" is its own `alternative` entry, `3d.a.triposg-nocompile`. The compile entry `3d.a.triposg` is unchanged: its `python` block, its runner text and its setup digest did not move.
    - The route is `triposg-mc` and the entry has no `build` and no `buildRequirements`.
    - The entry points back to `3d.a.trellis2` when it does not fit (an entry-level `python.fallback`).
    - `diso` is an import name only: an in-memory stand-in is put in `sys.modules` before the maker's module is imported, and the runner passes `use_flash_decoder=False`. No depth arguments: the maker's defaults (8, then 9) apply.
    - The setup question is for wheels only.
    - Company use: "diso alone: open company use". The new entry is open outside the EU, the UK and South Korea, with the Tencent condition shown. The compile entry stays personal only.
    - An empty (`None`) mesh stops with a clear message. "No-compile only now" was the answer; see "The empty-mesh stop" below for why the compile runner already has it.
    - No pilot figure from the compile route goes into the new entry: its fit is the heuristic (the maker's 8 GiB claim plus 1 GiB).
  - **What changed:**
    - `3d.json`: the new entry, before `3d.a.sf3d`. It pins the same 13 model files, the same 17 code files and the same four locks (Linux and Windows, CUDA 12.6 and 13.0) as the compile entry, with no `diso` source and no diso licence row. Licences: MIT (TripoSG), MIT (BiRefNet) and the Tencent Hunyuan FlashVDM Community License on the maker's code (region exclusion, condition shown). `stacks/3d.md` is regenerated.
    - `lib.mjs`: `build` and `buildRequirements` come together or not at all; the runner `triposg-mc` is known; `python.fallback` names another option A entry and is allowed only without a build; `offerAlone` is `true` and needs an alternative label.
    - `fit-3d.mjs`: an entry without a build needs no compiler, CMake, tar or CUDA toolkit; disk counts the code files, not a build; the fallback text comes from `python.fallback`.
    - `convert-stack.mjs`: a route check (an entry marked `alternative` runs only when the record's `route` is its route); the wheels-only question; setup without a build (no `uv build`, no wheel recorded, no toolkit or build PATH line, only the code is fetched); the runner `triposg-mc`. The clean-up block of `pythonMode` is untouched; the one line directly above it that changed is the record row, which carries `wheel` only when a build made one.
    - `triage.mjs`: an entry marked `offerAlone` that serves a need the default entries do not is offered alone, with its route recorded after the pick and no route question. Static alternatives without the mark behave as before (offered only next to a default pick).
    - `references/3d.md`: a route-table row for the new route; the compiler, toolkit and tar lines say they apply to an entry with a build; one line says the no-compile route uses the maker's other decoder.
    - `tested-pins.json` and `.md`: 13 rows for the new entry's file pins (same pins as the compile entry's rows; the `stackRef` test needs one row per entry).
  - **Is an alternative offered alone when the default does not fit?** No, it was not: a static alternative was shown only next to a default pick, so with no compiler the maintainer would have been told option A does not fit. The new opt-in `offerAlone` fixes it for this entry only; the image and video alternatives are unaffected.
  - **The runner, compile against no-compile:** the no-compile runner is the compile runner plus three differences and nothing else. A `DiffDMC` class whose constructor stops with a message, `diso = types.ModuleType("diso")` with that class and `sys.modules["diso"] = diso`, all before the maker's pipeline module is imported; `, use_flash_decoder=False` on the pipeline call; one comment that names `hierarchical_extract_geometry` instead of `flash_extract_geometry`. A case removes the three and compares the rest with the compile text.
  - **The stand-in loads nothing.** It is an import name so that the maker's module can be imported; it fails loudly if the flash decoder is ever constructed.
  - **The setup digest of the compile entry did not move.** Computed before and after with fixed inputs (the same toolchain, toolkit and PATH values): Linux `9e2323161d75f2b0d6adfa1634da0d3442157dcb210986431efd72af394ecc0c` and Windows `ab20c011abc838ec0c91e1e010c0d5383a57c5cad21ced525a72e0bb2fed1c88`, and the compile runner hash `cec9704d44663562c5894a99a98333c31e5d98529be08444e38082de60487a55`; the new runner (`triposg-mc`) hash is `7c573d28308d02a8e12ea67107ea57d6d224ed4c64c783143da63d83016eed75`. A case pins all three. The new entry has its own id, `python` block and runner hash, so its digest is new: a project that approved the compile setup is asked again, with the wheels-only question, and the single approval slot per modality then holds the new entry's digest, so the compile entry would need its digest approved again.
  - **The empty-mesh stop.** The compile runner's check (an `AttributeError` from the pipeline with the maker's message, and a result with no faces) came with #353, before this slice, so answer 7 is already overtaken for the compile route. The no-compile runner has the same checks, because its text is the compile text.
  - **Red first, then green, and the two bite checks:**
    - The new cases were run against the files of the base commit with the new case file: 22 failed (the validator, fit, triage, runner and convert groups) and 381 passed. With the change: 403 of 403 in the python-tier case file.
    - Bite 1: the line that refuses a build without a build lock (and the reverse) was commented out by hand; the two cases "validator: a build without a build lock ..." and "validator: a build lock without a build ..." failed; the line was put back.
    - Bite 2: the route check in `convert-stack.mjs` was switched off by hand (`false &&`); the case "convert: an alternative entry runs only when the recorded route names it" failed; the line was put back.
  - **Existing case adapted:** in the convert case file, "guards: personal use goes ahead, and a licence offered for company work with a static alternative goes ahead" now records `route: 'trellis-cpp'`, because its trellis entry carries an `alternative` and the new route check would otherwise (rightly) refuse it.
  - **Pins re-read on 2026-12-11** (owners' listings, nothing downloaded): the three TripoSG and the one BiRefNet LFS file match by sha256; the small config files were hashed again and match; `birefnet.py` matched by size and git blob id only; the 17 code files of the maker's repository match by size and blob id. No difference from what the compile entry pins. The lock hashes were not read again; they are byte-identical copies of the compile entry's locks.
  - **Review round (Codex, read-only; one medium, four low), fixed in one further commit:**
    - Medium: on Windows triage cannot see a missing MSVC, and a missing CUDA toolkit only adds a note, so the compile route can look fit and then not set up. The compile entry's data is not touched. Cases show the route question still offers both ways, compile first, in both situations. `pythonUnavailableReason` now also names the `offerAlone` entry that needs no build when an entry with a build is refused for a compiler, CMake or CUDA toolkit; the setup digest does not read that text (a case checks it).
    - Low: the automatic route instruction is printed only when it is the single route choice; a stack may mark at most one `offerAlone` entry per task (validated).
    - Low: `references/3d.md` documents the single `pythonTierApproved` slot, and `references/asking.md` describes the automatic route recording.
    - Low: the packaging, setuptools and wheel point is corrected below. Low: no test runs the Python runner (see Unverified).
  - **Open for the maintainer, the order on Windows:** the answer was "the compile route first when a compiler and toolkit are present, otherwise the no-compile route alone". On Windows the triage cannot see whether MSVC is present, and a missing CUDA toolkit is only a note on any system, so there the no-compile entry is never offered alone for that reason: both ways are shown, the compile way first, and only the compile setup's refusal points to the no-compile way. Offered alone happens on Linux when no C compiler is found (the entry runs only on CUDA, so it never fits on macOS). No code change; the orchestrator puts the order on Windows to the maintainer once this route has a pilot.
  - **Builder and review:** built by a Claude Sonnet 5.5 worker; the lead (Claude Opus 5.5) read every line of the script diff, compared the new entry with `3d.a.triposg` field by field (packages, code, requirements, memory, devices, cutout and environment bytes identical; no `build`, no diso licence row) and re-ran the checks. Outside review, read-only: Codex (GPT-6.2 Sol, medium effort) through the host-agent-router: one medium and four low points, handled in `a9015979` (the "Review round" above); it found no unguarded use of `build` on the build-less path and confirmed that the compile entry's runner, `python` block and digest inputs are unchanged. Not changed: no test executes the Python runner (it imports torch and the maker's code, which the test setup does not install); the pilot covers it.
  - **Checks:** Node 24.18.0, re-run by the lead on the final code (`a9015979`): `node --test` for the python-tier (409), convert (75), 3d (32), fetch (62), image (68), ltx (31), makers (48), hardening (69) and base (73) case files, all passing; `triage.mjs page` `--check` for `3d.json` and `image.json`, both current; `tested-pins.mjs --check` ok (306 entries); `vitest run` of `docs-links-and-plans-index`, `tested-pins` and `creative-tech-triage` (105 passing); `npm run typecheck` exit 0; `git diff --check` clean. No full `npm test` (CI runs it); nothing installed or run.
  - **Merged with dev after #355 (Team PILOT's clean-up fix):** `convert-stack.mjs` conflicted at the record row. The merge keeps #355's success path (`scratch = null`, the work folder removed with retries, a setup whose work folder stays busy kept and named) and this slice's row, which carries `wheel` only when a build made one. A new case, "clean-up and no build", shows an entry without a build goes through that path: a work folder busy once is removed on the retry with no notice; a folder that stays busy is left and named, the record has no `wheel`, exit 0 and "environment recorded"; a run then skips the wheel match. It bites: with `wheel: builtWheel` always in the row, or with the run's wheel match not guarded by the build, the case fails. The python-tier case file also conflicted (both teams added cases at its end; both kept).
  - **The notice wording, changed on the orchestrator's read:** #355's notice said a left work folder "holds only build left-overs". The work folder (`work-<id>`) holds only `home`, `tmp` and `uv-cache`; the code, the venv, the source and the wheels sit beside it. So the words were untrue for an entry without a build, and loose even with one. The setup notice now says, for both kinds of entry, that the folder "holds only setup left-overs (the package cache and temporary files) and may be deleted". The two cases of #355 that pinned the old words now pin the new ones, and "clean-up and no build" pins the whole notice; the three fail with the old text. The run's notice ("staged copies of the model files") is unchanged. No digest reads the text: `setupDigest` hashes the entry, device, lock, toolchain, CUDA toolkit, build settings (path, CMake, architecture, MSVC) and runner hash, none of which holds a notice, and the pinned digests of the compile entry are unchanged. The entry of #355 above keeps its words as a record of that change.
  - **Open:** the pilot (two inputs), then the simulated 8 GB run, each with its own go-ahead and the maintainer's own setup approval.
  - **Unverified:** no run of any kind. Whether scikit-image 0.22.0 works with numpy 1.22.3. Whether `wheel` is needed at run time: all four locks of the no-compile entry already install `packaging` and `setuptools` (read from `3d.json` on 2026-12-11), so the open question is whether the maker's code needs any of the three at run time and whether `wheel`, which is not in the locks, is one of them. The Python runner has no test run: it imports torch and the maker's code, which the test setup must not install or run, so every line of it, the stand-in included, is open for the pilot.
- **2026-12-11. WeVisOne-VL as a prompt-driven background-removal helper in the ComfyUI lane (Team NODE).** Base: `dev` at `924f7e6c` (#354 merged). Follows the study of 2026-12-11 (side-session notes, not in the repository), section 2. Every figure below was re-read from the owners' own listings on 2026-12-11; nothing was taken from the study unchecked. Code and data slice only: no download, setup or run.
  - **Rulings (maintainer, relayed by the orchestrator, 2026-12-11):** the maintainer answered "All recommended" to six questions on the seven models of the study; for this slice two rulings apply:
    - WeVisOne-VL becomes a background-removal helper that asks what to cut out, with no new task.
    - The building team may read the workflow template files of the models a slice adds, once and without saving them, to record their checksums (for this slice, the one WeVisOne-VL template).
  - **What the orchestrator asked of the slice** (not the maintainer's rulings):
    - **Helper shape:** Source `Comfy-Org/WeVisOne-VL` at `135355350443103e34089dd39264fe0651691929`. Two candidates, INT8 first: 2B INT8 (the template's default) and 4B INT8 (the better-quality choice). The BF16 files are not pinned and not offered; the maker's `tencent/WeVisOne-VL-*` repositories are never a source (each holds a pickle-capable `mask_decoder.pt`). Floor `>=0.45.0`. Licence Apache-2.0, commercial yes, no acceptance. A `workflow` object for the template. The fit is the existing heuristic only; the pins are candidates. INT8 first follows the maintainer's standing rule for ComfyUI model files.
    - **BiRefNet stays the pick for plain background removal:** WeVisOne-VL is offered only where the user names what to cut out. It never displaces BiRefNet and never decides the "ready" set behind the plain-pick sentence.
    - **The prompt step:** the label, the helper card and the lookup line make the agent ask the user what to cut out before the workflow runs, and say that the model cuts out what the prompt names; one sentence in `asking.md`.
    - **The page:** `stacks/image.md` shows both bullets (lane, floor, licence, pinned template, files with the full SHA-256); regenerated.
    - **Tested pins:** two `hf-file` rows (Apache-2.0); the template commit `eabca39e` is already pinned by #354, so its row gains the WeVisOne template's evidence and is not duplicated.
    - **This entry** and a "Start here" line for the pilot.
  - **What was re-read (2026-12-11):**
    - Hugging Face API, `Comfy-Org/WeVisOne-VL`: revision `135355350443103e34089dd39264fe0651691929` is current `main`; `gated: false`, `private: false`; card tag `license:apache-2.0`; files `text_encoders/wevisone_vl_{2b,4b}_{int8_convrot,bf16}.safetensors`, `README.md`, `.gitattributes`; no pickle file. The two pinned files: 2B INT8 2,890,564,784 bytes, SHA-256 (`lfs.oid`) `88f3b1be21ff0828f20f0a711a14e00c55f401bceafad3c8943b7ce2c577a03e`; 4B INT8 5,290,417,304 bytes, `4acfe262119243f5cf1bf56e8f3035b2acd6857aef7c00053cc8c5146e8721d9`. The BF16 sizes and hashes equal the study's table; they are not pinned. No figure differed from the study.
    - The maker's repositories: `tencent/WeVisOne-VL-2B` at `fcf8c8ca7fa481b514005ef591c8b72bed39618a` and `-4B` at `6b44a45873b4bbc7dca383922504430dc60eca23`, ungated, tag `license:apache-2.0`, each with a `LICENSE` and a `mask_decoder.pt`. The LICENSE header says the model is licensed under Apache-2.0 except listed third-party components, which keep their own terms. The base models `Qwen/Qwen3-VL-2B-Instruct` and `-4B-Instruct` carry the tag `license:apache-2.0`.
    - ComfyUI: pull request #17632 ("feat: Support WeVisOne-VL (CORE-690)"), merged 2026-11-09, merge commit `540a82ee722bda1f32a1fbd97fcadadeb22d548b`. The GitHub compare API reports `v0.45.0` (tag object `989d93d0d968e704c589ce0146bb18c77f6b50cc`) as ahead of it (contains it) and `v0.44.0` as behind it (does not); `v0.44.1` and `v0.44.2` are diverged (not containing it). `comfy_extras/nodes_wevisone.py` exists at `v0.45.0` and not at `v0.44.0`. So the first release with the node is v0.45.0 (https://github.com/Comfy-Org/ComfyUI/pull/17632, https://github.com/Comfy-Org/ComfyUI/releases/tag/v0.45.0).
    - The template `templates/utility_image_segment_wevisone_vl.json`: before the read, the GitHub contents API gave size 32983 and git blob `2579f392456f520b0b54b8aebe6b7de307883184`, as the brief required; the commits API gives `eabca39e45ea28b45ebba760e0d39aad3433acfb` (2026-12-10) as the commit that last changed it (the one before it is `ff15d86b`, 2026-11-15). It was read once, in memory, at that commit: 32983 bytes, the same blob, SHA-256 `78b7825baabe3330bb4e04a922976daccb60a90b53ecfc88321c0c0d722614f6`. It was not saved. Its nodes: `LoadImage`, `MaskPreview`, `DrawBBoxes`, three `PreviewImage`, two `MarkdownNote` and one subgraph, "WeVisOne-VL Segment", holding `WeVisOneDetect`, `CLIPLoader`, `InvertMask` and two `JoinImageWithAlpha`. Each is core: `WeVisOneDetect` in `comfy_extras/nodes_wevisone.py`, `DrawBBoxes` in `nodes_rtdetr.py`, `JoinImageWithAlpha` in `nodes_compositing.py`, `InvertMask` and `MaskPreview` in `nodes_mask.py`, `CLIPLoader`, `LoadImage` and `PreviewImage` in `nodes.py` (at `v0.45.0`), and `MarkdownNote` is a frontend note node. It loads `wevisone_vl_2b_int8_convrot.safetensors` (type `stable_diffusion`) from `Comfy-Org/WeVisOne-VL` `resolve/main`, an unpinned address, so `helpers.md` tells the reader to put the file from the pinned revision, checked by its SHA-256, into `ComfyUI/models/text_encoders/` and to pick that local file in the `CLIPLoader`.
    - The docs page `https://docs.comfy.org/tutorials/utility/wevisone-vl` was read: "the template needs ComfyUI 0.45.0 or later", the 2B INT8 file is the workflow's, and "the 4B pair is heavier and slower, and the BF16 files trade size for precision" (the docs' claim; no memory figure).
  - **What changed:**
    - `references/stacks/image.json`: two helpers after BiRefNet v1, `image.helper.wevisone-vl-2b-int8` and `image.helper.wevisone-vl-4b-int8` (task background-removal, lane comfyui, status candidate, floor `>=0.45.0` with a reason naming `WeVisOneDetect`, Apache-2.0 without acceptance, the `workflow` object, `promptNote`; the 4B one also an `alsoNote` naming it the better-quality choice). `image.md` regenerated.
    - `scripts/lib.mjs`: `validateHelpers` knows `promptNote` (a non-empty text, only for ComfyUI background-removal helpers, never with a licence that needs acceptance); `fitComfyHelpers` takes `{ prompt }`: a helper with a `promptNote` is never returned for the plain task, and with `{ prompt: true }` only such helpers are.
    - `scripts/triage.mjs`: `promptHelperLine` and one line in `renderHelperPicks`: after the background-removal line the lookup adds a line of its own, "To cut out only what the user names: WeVisOne-VL 2B INT8 with ComfyUI (fit heuristic, unverified); ...", only when a prompt helper fits, meets its own floor on the found ComfyUI (an unreadable version does not meet it) or ComfyUI is not found and its install step is offered, and the task is background removal; it adds the install step only when the background-removal line did not.
    - `references/helpers.md`: a section "ComfyUI lane (WeVisOne-VL, to cut out what the user names)": BiRefNet stays the pick, the prompt step, the two files, why the BF16 files and the maker's repositories are out, the floor with the pull request and the tag, the template and its pin, the licence chain and the unverified state. `references/asking.md`: one sentence "Prompt helper:" after the helper acceptance sentence.
    - `registry/tested-pins.json` and `.md`: two `hf-file` rows (Apache-2.0, candidate); the existing row of commit `eabca39e` gained the WeVisOne template's size, blob, SHA-256 and node list as evidence (no second row).
    - Tests (`creative-tech-triage-image.cases.mjs`): 11 new cases.
  - **Why data alone was not enough:** `fitComfyHelpers` keeps the first fitting file per source and `backgroundComfyLine` names every ready pick, so WeVisOne, as plain data, would have joined the main background-removal line and the pick order. Worse, on ComfyUI 0.45.0 to 0.47.x (every copy on the maintainer's machine is 0.47.x) WeVisOne would be ready while every BiRefNet ComfyUI helper is below its 0.48.0 floor: the "Until then, use BiRefNet (the pick without ComfyUI)" sentence, which appears only when no ComfyUI pick is ready, would have disappeared and WeVisOne would have been the only named pick. Nothing in the data (a floor, a note) can say "never part of the ready set", so a marker (`promptNote`) and a separate line were needed.
  - **Red first:** the 11 new cases were written before the code; 10 failed against the unchanged code: the validation of `promptNote`; the shipped stack's two helpers; both fit (the exact line); a large card; ComfyUI 0.47.0; below the helper's own floor, unreadable version and no ComfyUI; a prompt helper never in the main pick; the page bullets; the cards; the tested pins. The eleventh (a small card where only BiRefNet fits) passed at once, because no WeVisOne data existed yet; it guards after the data (byte-identical output to the stack without WeVisOne). After the data and the code, all 11 pass.
  - **They bite:** (1) with the separation test (`Boolean(helper.promptNote) !== prompt`) removed from `fitComfyHelpers`, 11 cases failed: three of the new ones (both fit, 0.47.0, never part of the main pick) and eight existing BiRefNet lookup cases; restored. (2) With the floor check of `promptHelperLine` made to always pass, the "below its own floor" case failed; restored.
  - **Existing assertions changed (none removed):** one. "the shipped stack lists the five candidates, in order" filtered all background-removal helpers; it now filters those without a `promptNote`, because WeVisOne-VL is a background-removal helper of the stack too and has cases of its own. No assertion was weakened: it still pins the five BiRefNet helpers and the laneless one first.
  - **Outside review (Codex, read-only) and its fix commit:** taken: (1) `validateHelpers` now refuses a `promptNote` helper without a `licence` object or without an explicit `minComfyui` (one case for each); (2) `helpers.md` tells the reader to put the file from the pinned revision, checked by its SHA-256, into `ComfyUI/models/text_encoders/` and to pick that local file in the `CLIPLoader`, because the template's own link is `resolve/main`; (3) the install step is now printed once across all the helper lines (it was repeated when a BiRefNet helper and an upscaler both fit with ComfyUI absent and the install step offered; the fix is a few lines at the end of `renderHelperPicks`, and no existing case changed); (4) two cases added: a fixture where the 4B file has a higher floor than 2B (removing the 4B floor check fails it) and a prompt-only install case (the step appears once); (5) the BF16 guard is case-insensitive on the file paths of the WeVisOne repository (BiRefNet's own files are bf16 repacks, so the guard cannot span all helpers), and no helper or file source may be `tencent/WeVisOne-VL-*`; (6) wording: the lookup line is a conditional offer (the lookup takes no prompt), the model is for a cut-out of the named object or region, and the 4B file is "the better-quality choice per the ComfyUI docs (unverified)", also in the `alsoNote`. Red first: 8 cases failed before the code (two new, six that carry the new 4B wording); all pass after. **Not changed:** `fitComfyHelpers` takes the first file per source before checking the floor; the 2B and 4B files share one floor, as all BiRefNet files do, so it does not bite today, and #354 left it as it is for the same reason.
  - **Builder and review:** built by a Claude Sonnet 5.5 worker; the lead (Claude Opus 5.5) read every line of the script diff, re-read the two file pins, the revision, the gated flag and the licence tag from the Hugging Face API and the template's last commit from the GitHub API on 2026-12-11 (all equal), and re-ran the checks. Outside review, read-only: Codex (GPT-6.2 Sol, medium effort) through the host-agent-router; three medium and four low points, six fixed in `70014662`, one recorded as not changed (above).
  - **Checks:** Node 24.18.0, re-run by the lead on `70014662`: `node --test` for the image (104), ltx (31), 3d (32), python-tier (379), convert (75), fetch (62), makers (48), hardening (69) and base (73) case files, all passing; `triage.mjs page` `--check` for `image.json` and `3d.json`, both current; `tested-pins.mjs --check` ok (302 entries); vitest on the docs-links, tested-pins and creative-tech-triage files, 105 passing; `npm run typecheck` clean; `git diff --check` clean; no CR in the committed files. No full `npm test` (CI runs it).
  - **Open:** the pilot, with BiRefNet's (P1), on a fresh ComfyUI copy, with its own go-ahead: 2B INT8 and 4B INT8 with two or three prompts on a few inputs; nothing is marked measured until then. The sample images of the template repository are not cleared for use.
  - **Unverified:** nothing was downloaded, installed or run; no run happened. Sizes and hashes come from the owners' listings and the raw template bytes. The memory figures (2B INT8 about 4.37 GiB, 4B INT8 about 7.16 GiB, from file GiB x 1.25 + 1) and the disk figure (1.2 times the bytes) are the existing heuristic; "the 4B pair is heavier and slower" is the docs' claim, with no memory figure. Whether the template runs on the pinned 2B INT8 file is the docs' statement, not seen here.
- **2026-12-11. TripoSG pilot (Team PILOT).** Base: `dev` at `98d931f3` (#355 merged). One machine: Windows 11, a 16 GB NVIDIA card, 96 GiB of system memory, the windows-x86_64-cu126 lock. Every figure is one run. Each run had the maintainer's typed go-ahead in the lead's session and the orchestrator's word after its look at the one before.
  - **Setup 6:** exit 0 after 132.0 s; diso 0.1.4 was built from the pinned source with MSVC 14.40 and CUDA 12.9, reusing 72 kept wheels, and the setup was recorded at digest `7d76f211…9263` with the runner of #353 (`cec9704d…7a55`).
  - **The six runs** (the hand tests and the SIMULATED runs are outside the Skill, on the same runner text and the same setup's code):

    | Run | Input | Time | Idle | Card total peak | Above idle | Runner peak working set | Mesh SHA-256 | Seen by |
    |---|---|---|---|---|---|---|---|---|
    | Hand test 1 | vase 1 PNG, background removed | 32.0 s (runner) | 1,947 MiB | 10,150 MiB | 8,203 MiB | 6,776,934,400 B | `4df4433c…8060` | lead; orchestrator (log, picture) |
    | Hand test 2 | vase 2 JPEG, BiRefNet cut-out | 33.8 s (runner) | 1,947 MiB | 12,456 MiB | 10,509 MiB | 7,450,537,984 B | `5e3bad60…6081` | lead; orchestrator (log, picture) |
    | Run 1 (the Skill) | vase 1 PNG | 122.0 s (whole Skill call) | 1,971 MiB | 10,156 MiB | 8,185 MiB | 6,778,519,552 B | `4df4433c…8060` | lead; orchestrator (log, re-hash, picture) |
    | Run 2 (the Skill) | vase 2 JPEG | 142.0 s (whole Skill call) | 1,953 MiB | 12,462 MiB | 10,509 MiB | 7,451,422,720 B | `5e3bad60…6081` | lead; orchestrator (log, re-hash, picture) |
    | SIMULATED 8 GB (a 16 GB card held to an 8 GB budget), vase 1 | vase 1 PNG | 32.4 s (runner) | 1,953 MiB | 9,078 MiB | 7,125 MiB | 6,778,699,776 B | `4df4433c…8060` | lead; orchestrator (log, re-hash) |
    | SIMULATED 8 GB (a 16 GB card held to an 8 GB budget), vase 2 | vase 2 JPEG | 36.4 s (runner) | 1,933 MiB | 9,274 MiB | 7,341 MiB | 7,441,678,336 B | `5e3bad60…6081` | lead; orchestrator (log, re-hash) |

    No figure came from a worker. The run logs have 69, 69, 100 and 101 newline-terminated lines (runs 1 and 2, SIMULATED vase 1 and vase 2); the progress bars write lone carriage returns that some readers count as extra lines.
  - **Same input, same mesh:** each input gave the same mesh bytes in every run: the hand test, the Skill run and the SIMULATED run. Vase 1: 968,736 vertices, 1,937,440 triangles. Vase 2: 703,004 vertices, 1,406,008 triangles. Both are watertight. The SIMULATED runs used `torch.cuda.set_per_process_memory_fraction(0.3950, 0)`, a PyTorch budget of 6,468 MiB; neither stopped for lack of memory.
  - **Reading:**
    - **The open-card peaks are not the need.** The 8.0 and 10.3 GiB above idle include PyTorch's allocator cache.
    - **Under the cap the runner's own counter reached 7,126 and 7,342 MiB, above its 6,468 MiB PyTorch budget.** The cap limits PyTorch's allocator only. The rest is the CUDA context and memory outside the allocator (a reading, not taken apart further).
    - **Neither SIMULATED run is an 8 GB pass.** At these idles an 8 GB card leaves 6,239 and 6,259 MiB.
    - **The photo path needed about 216 MiB more than the PNG under the cap, against 2,324 MiB (about 2.3 GiB) on the open card.**
    - **The cut-out does not stay loaded.** BiRefNet runs before the pipeline loads, and its network is released when the cut-out function returns. What stays is PyTorch's cached memory, which plausibly explains most of that open-card gap; not measured further. An earlier statement that the cut-out model stays loaded beside the pipeline was wrong.
  - **The maintainer's decisions (2026-12-11, "All recommended", given in the orchestrator's session):**
    - The label keeps "9 GB or more", and a fit note says the maker says 8 GB but the SIMULATED runs did not fit; not run on a real 8 GB card.
    - No runner change to free the allocator's cache after the cut-out.
    - One more SIMULATED run with the photo. That was run, on the maintainer's word typed in the lead's session.
    - The quality verdict: "Good, with a warning": the shape is right, but fine surface detail comes out as ripples, and an open mouth gets a lumpy floor a short way inside.
    - One `pilots` line for nvidia-16gb dated 2026-12-11. The entry stays a candidate.
  - **What changed:**
    - **3d.json:** `3d.a.triposg` gets the `pilots` line, `untested: true`, `markedWhileUntested: true` and a `fitNote` (a fit note shows on the card only with `untested`; the entry had neither before, so "the fit note stays visible" rested on a wrong premise, the orchestrator's, corrected before the build).
    - **3d.md:** the TripoSG row, and a part "What one machine has shown (TripoSG)".
    - The generated stack page.
    - Four test cases.
  - **What the card says:**
    - On the shipped stack, triage's output for a realistic 3D need is unchanged on 8, 12, 16 and 24 GB NVIDIA sheets and on a processor-only sheet. TRELLIS.2 is picked wherever a pick is made, and TripoSG is never reached.
    - On a stack filtered to TripoSG alone, the pick, the order and the refusals are unchanged. The card prints the fit note, and on 16 GB it reads verified. Option A keeps its "recommended" mark through `markedWhileUntested: true`. The maintainer decided this on 2026-12-11, when asked "Should TripoSG keep its 'recommended' mark while it shows the new fit note?", answering "Keep the mark." The flag alone would have withheld the mark, as it does for TripoSR.
  - **The setup digest does not move.** `setupDigest` reads the entry's `id`, `maker`, `makers`, `packages` and `python`, none of which changed, and a case pins it. On the pilot, a run preview against the recorded folder at `98d931f3` printed `7d76f211…9263`.
    - A setup preview prints a different digest (`e58f345b…`): it computes the next setup's digest, and the build PATH it hashes names the next run folder.
    - So compare a recorded setup with a run preview, never with a setup preview.
  - **Builder and review:** a Sonnet worker built the slice from the lead's brief. The lead read every line and corrected two wordings: one idle figure given for two runs, and the fit-note premise. One read-only outside pass (Codex, medium) found no high point, two medium and three low; all five were fixed:
    - the SIMULATED runs "peaked" above idle and exceeded the headroom an 8 GB card would have had at those idles; they did not "need" it;
    - a pilot is matched by machine class only, so any 16 GB NVIDIA card reads "verified", though only Windows 11 with the cu126 lock ran;
    - the full SIMULATED label and "not run on a real 8 GB card" wherever those runs appear, and that the cap held PyTorch's allocator only;
    - 2,324 MiB (about 2.3 GiB), not "2.3 GB";
    - the tests also check the printed card and the pilot evidence.
  - **Checks:** the python-tier case file (400) and the 3d case file (32), the docs-links test and `git diff --check`, after the fixes. Before them, every other `creative-tech-triage-*` case file and the typecheck, on the worker's run. No full suite.
  - **Merged with dev after #356 (TripoSG without a compile step):** `references/3d.md` and this plan conflicted. The merge keeps #356's row names and its new row; the pilot text sits in the row "TripoSG, with a compile step", and the no-compile row keeps "no pilot yet" with no figure from this pilot. The intro names both routes, and the "What one machine has shown" part names the compile entry. The "Start here" 3D line says the compile route's pilot is done and the no-compile route's pilot is still owed. #356's Log entry stays whole before this one. `3d.json` merged cleanly: only this slice's four fields on `3d.a.triposg` differ from dev, and the compile entry's pinned setup digests hold (#356's case and this slice's).
- **2026-12-11. ComfyUI-lane background-removal pilot: BiRefNet v2 general, v2 light, v1 and WeVisOne-VL 2B INT8 (Team SCOUT).** Base: `dev` at `c6c8c570` (#358 merged). One machine: Windows 11, a 16 GB NVIDIA card shared with other programs (about 3.1 to 3.3 GiB in use at idle). The server was the maintainer's own running ComfyUI 0.48.2 (local git install), not a clean install: 18 custom node packs loaded, sage attention on, the latest frontend served (1.62.1) instead of the installed package (1.61.13). The lead started, updated and changed no ComfyUI copy. Each step that downloaded, uploaded or ran something had the maintainer's own line, typed in the lead's session. Every figure is one run.
  - **Before the runs:**
    - The pilot plan and its addendum were written outside the repository and accepted by the orchestrator.
    - The maintainer accepted the DINOv3 License for `image.helper.birefnet-v2-dis5k` ("I accept DINOv3"), recorded in the pilot project's `media/project.json`. The light file carries the same licence, but the Skill asks for a record under each helper's own id, and none was made for `image.helper.birefnet-v2-lite-dis5k`. The runs went to ComfyUI directly, not through the Skill, so its per-helper acceptance check was not applied to R2.
    - The four model files were downloaded by the lead on the maintainer's line and checked against their pins: each size and SHA-256 equals the stack's. The three pinned templates served by that ComfyUI were byte-identical to their pins.
    - ComfyUI v0.48.0 to v0.48.2 has eight commits ([comparison](https://github.com/Comfy-Org/ComfyUI/compare/v0.48.0...v0.48.2)). None touches the background-removal, WeVisOne or BiRefNet code; `requirements.txt` moves the template pack from 0.11.130 to 0.11.132.
    - The pictures were the maintainer's choice, typed in the lead's session: two pictures from `Comfy-Org/workflow_templates` (1920x1280 and 2048x1522) and one 900x900 picture from the ComfyUI docs, with the words "a glass mug frozen mid-air with its splash". They are not pinned (a branch and a CDN address); their sizes and SHA-256 are in the pilot record.
  - **The runs.** Memory figures are the highest whole-card increase above idle that nvidia-smi showed, sampled every 250 ms; it gave no per-process figure on this machine, so they include ComfyUI's own use and can miss a short peak. Times are from ComfyUI's own execution start to its execution success, as its history reports them. "Loading" is the first request after `POST /free`; "loaded" is a later one. R1 to R3 had three requests on two pictures: R1 ran picture 1, picture 1 again (answered from the cache) and picture 2; R2 and R3 ran picture 1, 2, 1. R4 had two on one picture.

    | Run | Helper | Loading | Loaded | Highest sampled increase | Fit figure | Outputs | The maintainer's verdict |
    | --- | --- | --- | --- | --- | --- | --- | --- |
    | R1 | BiRefNet v2 general (dis5k) | 4.03 s | 0.96 s | +1,701 MiB | about 1,770 MiB | clean cut-outs, a faint halo on fine hair, alpha at most 254 | "R1 output OK" |
    | R2 | BiRefNet v2 light (lite_dis5k) | 0.97 s | 0.81 to 0.90 s | at least +1,457 MiB (188, 914 and 1,457 sampled) | about 1,110 MiB | a little more halo than the general file | "R2 output OK" |
    | R3 | BiRefNet v1 (v1 template) | 1.05 s | 0.64 s | +2,137 to +2,184 MiB | about 1,550 MiB | cleaner hair, alpha reaches 255 | "R3 output OK" |
    | R4 | WeVisOne-VL 2B INT8 | 2.71 s | 0.96 s | +3,515 MiB | about 4,470 MiB | the cup, splash and droplets kept; the shadow and light streaks left out; the same pixels on both runs | "R4 output OK" |

    - The alpha cap of 254 in v2 comes from the `GrowMask` step of the v2 template; the v1 template reaches 255. The lead first gave another cause (the invert and join steps) and corrected it in the R3 report.
    - The ComfyUI docs say the light file is about twice as fast. Here, once loaded, it took 0.81 to 0.90 s a picture against 0.96 s for the general file. That claim stays the docs' own, beside this one figure.
    - Against the fit figures (file GiB x 1.25 + 1 GiB, unchanged): the general file's sampled increase stayed just below its figure, WeVisOne 2B's about 950 MiB below, v1's went about 600 MiB above, and the light file's at least about 350 MiB above. The orchestrator's brief said the others were under theirs; for the light file that was not so, and the Log says what was measured.
  - **The widget check** ("Go widget check"): the template's outer node `WeVisOne-VL Segment` promotes `task`, `query`, `individual_masks`, `max_length` and `clip_name`. A query set by script on the outer box reached `WeVisOneDetect` in the built workflow. Nothing was queued. Typing into the box by keyboard was not tested. The helper card now names the outer node's query box as the place for the user's words.
  - **Who saw what:**
    - The maintainer saw every output and typed each verdict quoted above.
    - The lead looked at every output (with a check of its alpha channel), measured the times and peaks, and wrote the reports.
    - The orchestrator read the lead's reports only; it saw no picture.
  - **Departures from the plan, each recorded when it happened:**
    - The four model files and the pictures were downloaded with curl. The maintainer's standing rule for hand downloads is aria2, one file over about 1 GB at a time. All four model hashes equal the pins.
    - The maintainer's own copies of the model files were not found on the machine, so the lead downloaded them on the maintainer's line.
    - Workflows were queued from the UI through `app.graphToPrompt` and `POST /prompt`, not with the Run button.
    - R1 had three runs, not two, because the maintainer asked to see both pictures. Its second run was answered from ComfyUI's cache, so the loaded figure comes from the other picture. From R2 on the order was picture 1, picture 2, picture 1, and for R4 the picture was uploaded under two names so the second run was not cached.
    - In R4 a query set on the inner `WeVisOneDetect` widget did not reach the built workflow; the subgraph kept its default. The maintainer's words were put into the built workflow directly. The widget check then showed that the outer box is the place.
    - The lead's session restarted between the plan and R1. The plan, its addendum, the licence acceptance, the picture choice and the model hashes were carried over in the pilot record.
  - **The Skill's own lookups (S1 to S3), at `98d931f3` and `31ba0316`, from the pilot project:**
    - **c**, the sheet as collected (ComfyUI "not found"): "Background removal: BiRefNet. See the helper card for use." and no ComfyUI line. This is the detection gap below.
    - **b**, with `--allow-comfyui-install`: the v2 general pick with ComfyUI, v1 as second pick, the large-photo and camouflage notes, the DINOv3 licence "accepted 2026-12-11", and at `31ba0316` the WeVisOne line. It also prints "Install the current ComfyUI release", which is wrong on a machine that has ComfyUI.
    - **The labelled simulation**, a copy of the sheet with ComfyUI set to found (folder, 0.48.2), marked as a simulation: the right lines with no install step, matching R1, R3 and R4.
  - **The detection gap.** The sheet said ComfyUI "not found" on a machine where it runs, because its folder is not named exactly `ComfyUI`. A proposal (outside the repository) gave four ways. The maintainer's decisions, typed in the lead's session:
    - On the proposal's four ways: "B with A": a folder the user names, through `collect --comfyui <folder>` or `COMFYUI_PATH`, plus folders whose name starts with `ComfyUI` and the Windows portable layout. No network probe.
    - To "Who should ask for the ComfyUI folder?": "Specialist asks".
    - Then, in the orchestrator's session, "All recommended" to its four points: the specialist asks only when the sheet says "not found" and the task could use ComfyUI, the coordinating agent collects again with the folder, and `COMFYUI_PATH` is honoured when the user set it (the Skill never sets it); the sheet keeps its schema with one more `via` value, `named folder`; this pilot write-up; and Team SCOUT builds both slices. The fix is the next slice.
  - **What changed:**
    - **lib.mjs:** `validPilot`, the one pilot rule, moved here unchanged from triage.mjs and exported. `validateHelpers` refuses a malformed helper `pilots` list with that same rule.
    - **triage.mjs:** imports `validPilot`, and the stack page adds "Pilots: nvidia-16gb (2026-12-11)." to a helper bullet that has a pilot. Nothing else.
    - **image.json:** one `pilots` line, nvidia-16gb, 2026-12-11, on each of the four helpers that ran, with the server's limits in the evidence. Status stays `candidate`, and no fit figure changes.
    - **helpers.md:** what the pilot showed, the light file's figure beside the docs' claim, the fit note, the outer query box, and what was not run.
    - The generated stack page and a new case file.
  - **Open for the maintainer:** a model entry with a pilot on the machine's class reads "verified" on the card. The helper lookup line keeps "(fit heuristic, unverified)" on nvidia-16gb, because the pilot ran on a server that was not a clean install. Whether a helper pilot should change that mark is the maintainer's choice; nothing was built for it (a case pins today's line).
  - **Nothing changes which helper is picked.** A script ran every helper lookup (twelve fixture sheets, five ComfyUI states, with and without the install step) and every image option card (its letters, availability, "recommended" mark, "verified" value and picks) at `c6c8c570` and on this branch: 180 outputs, the same SHA-256 on both (`0b506711…757c`). With a mutation that makes the fit skip a helper that has a pilot, the digest changes, and the new case HP5 fails.
  - **Tests first:** the new case file failed four of its five first cases before the code changed (no shared rule, no helper check, no records, no page text), and HP5 failed under the same mutation.
  - **Builder and review:** the lead built the slice and read every line. One read-only outside pass (Codex, medium) found no high point, two medium and three low; all five were taken:
    - the light file had no acceptance record of its own, and its run bypassed the Skill's per-helper check (said above);
    - HP5 compared one implementation with itself, so the parent comparison above was added; the pilot set is checked whole, the import is checked, and a case pins the unverified lookup line;
    - the picture and request counts are given apart, with the cached request named;
    - "peak" became the highest sampled increase, with the tool named; the eight-commit claim links its comparison.
    The reviewer could not run the case files in its sandbox (`spawn EPERM`).
  - **Checks:** the new case file (6), the image (104), lib (19), comfy-h3 (36) and 3d (32) case files, `page --check` on the image, 3d, sound and video stacks, and `git diff --check`; then, alone, the `creative-tech-triage` wrapper (all 18 case files, passed) and the two link tests (29 passed). No full suite.
- **2026-12-11. RMBG-3.0 as a personal-only ComfyUI background-removal alternative (Team NODE).** Base: `dev` at `31ba0316`. Code, stack, pin and test slice; no download, setup or run.
  - **Rulings (maintainer, relayed by the orchestrator, 2026-12-11):** "All recommended", to the orchestrator's question that listed RMBG-3.0 as a personal-only ComfyUI alternative, never the default pick, with its licences shown and accepted before use, and company projects refused:
    - RMBG-3.0 is never the default pick.
    - Its licences are shown and accepted before use.
    - Company projects are refused.
    - For the VAE file (`vae/flux2-vae.safetensors`), the maintainer's words: "FLUX Non-Commercial License v2.1". It is their ruling, not a shown identity: the listing shows the same byte count as BFL's gated FLUX.2-dev VAE but hides that file's hash.
    - Replaced the same day: the maintainer ruled that this file is under Apache-2.0, and it needs no acceptance (Log 2026-12-11, "RMBG-3.0's VAE under Apache-2.0").
  - **What the orchestrator asked of the slice:**
    - Helper `image.helper.rmbg-3-int8` in `references/stacks/image.json`: task `background-removal`, lane `comfyui`, status `candidate`, floor `>=0.46.0` (from ComfyUI docs page after verifying template core nodes at v0.46.0), source `briaai/RMBG-3.0-Comfy` at `63880aa074782b09e7ae17184960dfd6de70ab85`, three INT8 ConvRot files totaling 13,603,333,006 bytes (`diffusion_models/`, `text_encoders/`, `vae/`), BF16 files excluded, licences needing acceptance modeled on `entryLicences` (with `entry` set to the helper id and one acceptance record per licence that needs one; since the later ruling only CC BY-NC 4.0 needs one, Log 2026-12-11, "RMBG-3.0's VAE under Apache-2.0"), `workflow` pinned to `Comfy-Org/workflow_templates` at `eabca39e45ea28b45ebba760e0d39aad3433acfb` (`templates/utility_rmbg3_remove_background.json`, MIT, `customNodes: []`), and fit heuristic (about 16.84 GiB needed, so among the test machines it shows on `apple-silicon-32`, `apple-silicon-64`, and `nvidia-24`; a 20 GB card would pass the heuristic too).
    - Separate personal-only alternative line in the helper lookup so BiRefNet's lines and WeVisOne-VL's line stay byte-identical across every sheet fixture at ComfyUI 0.48.0, 0.47.0 and absent, and RMBG-3.0 never joins the main pick or "ready" set.
    - Generalised helper company-use refusal (and missing-use withholding, following `companyUseProblem`) without affecting BiRefNet v2 or WeVisOne-VL.
    - Docs, regenerated `stacks/image.md` and `registry/tested-pins.md`, `tested-pins.json` (three `hf-file` rows plus evidence added to the existing `eabca39e` `git-commit` row), this Log entry, and a "Start here" bullet next to WeVisOne-VL.
  - **What changed:**
    - `registry/skills/creative-tech-triage/scripts/lib.mjs`: added `readProjectRecord` (shared internal reader for `readRecord` and `readTriageRecord`), `readTriageRecord`, `helperLicences`, multi-licence `helperAcceptance`, `alternative` and scoped `licences` validation (non-commercial ComfyUI background-removal helpers require `alternative`, `alternative` requires a `commercial: "no"` licence, `licences` requires `alternative`, and every scope key in `licences` must match a pinned file `path`), `alternative` filtering in `fitComfyHelpers`, and shared `nonCommercialUseCheck` supporting both `companyUseProblem` and `helperCompanyUseProblem` (explicit `"company"` wins even when another level's `use` answer is missing or malformed).
    - `registry/skills/creative-tech-triage/scripts/triage.mjs`: added `alternativeHelperLines` (personal-only line, company refusal before showing licences, missing-use withholding, one-acceptance-per-licence gating), kept `backgroundComfyLine` and `promptHelperLine` identical to `dev` (validation enforces `alternative` on non-commercial ComfyUI background-removal helpers), updated `renderStackPage` to render all scoped helper licences, and updated `runCli` `helpers` to pass both `record` and `triage`.
    - `registry/skills/creative-tech-triage/references/stacks/image.json` and `image.md`: added `image.helper.rmbg-3-int8` with explicit VAE ruling-vs-identity wording in `licences["vae/flux2-vae.safetensors"].condition`, and regenerated the page.
    - `registry/skills/creative-tech-triage/references/helpers.md` and `asking.md`: added the RMBG-3.0 section (maker-attributed hair/fine-edges claim marked unverified here, plain ~16.84 GiB heuristic wording with the three matching sheet fixtures and 20 GB note) and updated step 3 for personal-only `use` gating, pre-licence company refusal, and per-licence `licenceAccepted` records in `triage.image`; kept RMBG-2.0 unchanged.
    - `registry/tested-pins.json` and `registry/tested-pins.md`: added `rmbg-3-int8-diffusion-comfy`, `rmbg-3-int8-text-encoder-comfy` and `rmbg-3-int8-vae-comfy`, appended template evidence to `birefnet-v1-comfy-workflow-template` (`eabca39e`), and regenerated the Markdown table (318 entries).
    - `tests/skill-scripts/creative-tech-triage-image.cases.mjs`: updated and expanded the RMBG-3.0 cases (validation rules with refused/accepted shapes and matching file paths, strengthened full-output byte-identity loop across all sheets and ComfyUI/project states including `--allow-comfyui-install`, exact fitting-sheet-set check, explicit-company-over-malformed case, malformed/missing record lookup cases, and updated doc/VAE wording checks) and kept the two `!h.alternative` filter updates.
  - **What was re-read, and when:**
    - On 2026-12-11 (by the lead, relayed in the worker brief; no worker web reads): Hugging Face API for `briaai/RMBG-3.0-Comfy` (`63880aa074782b09e7ae17184960dfd6de70ab85` current main, `ungated`, `private: false`, `license:cc-by-nc-4.0`, safetensors only, all sizes/hashes matching study; BF16 files unpinned); GitHub commits API (`eabca39e...`, previous `aa1d4254`), contents API (size 79966, blob `27c6bbfd40565450003204bf17aa667df9f6fad4`), and one in-memory read of `templates/utility_rmbg3_remove_background.json` (SHA-256 `3b4cfc46e32398e2e8bf508e552cb6fd9e3a7fb529d15897bda2b60c08928974`, core nodes only, no `BriaRemoveImageBackground`); ComfyUI source at `v0.46.0` (`TextGenerateV2`, `TextEncodeFibo2`, `ComfySwitchNode` present at `v0.46.0` and `v0.45.0`, so `>=0.46.0` comes from the docs page); public `LICENSE-FLUX-NON-COMMERICAL` at BFL `flux2@b56ac61450f56ea7d32374c2fa54e77a262067f6`; CC BY-NC 4.0 URL (`https://creativecommons.org/licenses/by-nc/4.0/`). Stack grep across all stack JSON/Markdown files confirmed no existing entry or helper carries `FLUX Non-Commercial License v2.1`.
  - **Red first and they bite** (run by the lead; the builder's sandbox could not run the case files): with the slice's `lib.mjs`, `triage.mjs` and `image.json` put back to the base commit and the new case file kept, 9 of 111 image cases failed. On the final code, three hand changes each failed cases and were put back: the company branch of `alternativeHelperLines` switched off (1 case), the `alternative` test removed from `fitComfyHelpers` (5 cases), and `helperCompanyUseProblem` made to return nothing (1 case).
  - **Builder and review:** built by Antigravity (Orchestrator: gemini-4-carbon-high planner, gemini-4-neon-medium executor) through the host-agent-router, in two runs (the slice, then the review fixes); the lead (Claude Opus 5.5) did the owner-listing reads and the one template read, read every line, ran the checks and committed. Outside review, read-only: Codex (GPT-6.2 Sol, medium effort) through the router, a host other than the builder's: four medium, four low and three nits. Taken: non-commercial ComfyUI background helpers must be `alternative` and every `alternative` needs a non-commercial licence, so the guards added to the BiRefNet and WeVisOne-VL lines were taken out again and those functions are as on `dev`; scoped `licences` only on an `alternative` and each scope names a pinned file; an explicit `company` answer refuses even beside a malformed answer (this also applies to stack entries, where it is the safer reading; no entry case changed); one shared reader behind `readRecord` and `readTriageRecord`; the fit wording names the fixtures the heuristic admits instead of "24 GB class"; a broader byte-identity case; the VAE condition, the hair claim, the `asking.md` sentence and this entry's red-first wording. Declined (nit): a separate marker for "untested" in the `alternative` text, which is used like an entry's `alternative` label.
  - **Orchestrator's read (four fixes, made by the lead in one commit):** validation now requires every non-commercial licence of an `alternative` helper to carry `needsAcceptance`, so the maintainer's "shown and accepted before use" does not hang on a data field (a new case, red before the line and green after); the pilot sentences in this entry and in "Start here" no longer point at a machine, since none at hand is admitted by the heuristic, and "Start here" names what the heuristic admits; the Rulings are headed as the maintainer's, with their words; the card's weights bullet says the Hub tag covers the text encoder file too and gives its base model's tag. Accepted as built: with no use answer the RMBG-3.0 line is absent, not announced.
  - **Against the parent code** (the lead, outside the case files): the lookup of the parent commit `c6c8c570` and of this branch were rendered for every sheet fixture (12), five ComfyUI states (0.48.0, 0.47.0, 0.45.0, unreadable, absent), install offered or not, and four project records (none, personal, personal with the BiRefNet v2 acceptances, company): 480 combinations. With the RMBG-3.0 line left out, all 480 are identical; the RMBG-3.0 line appears in 45.
  - **Builder and review:** built by Codex (GPT-6.2 Astra, high effort) through the host-agent-router, in two runs: the slice, then the fix round, whose run reached Codex's usage limit after its edits and before its report, so the lead checked the fix round's edits line by line. Read-only review by Antigravity (Orchestrator: gemini-4-neon-high planner, gemini-4-hydrogen-high executor) of `1bb8e6cf`; no high finding. Taken: a non-commercial depth helper passed validation and would have been offered to company projects (now refused, see above); the in-case comparison compared the new code with itself and a narrower set of states (widened to the lead's states, with the depth line's place and absence asserted; the parent-code comparison stays outside the case files); no case read the card or the page bullets (one added, with the four file checksums written out); the card's ComfyUI-only, no-line, update-step, disk and checksum sentences; Base and Small marked relative depth; "safetensors only" said of the model files. Left for the Marigold slice: the depth line names one source (the first that fits), so a second depth source needs `depthHelperLine` widened then; nothing here shuts it out.
  - **Red first, fix round:** with `lib.mjs`, `triage.mjs` and `helpers.md` put back to `1bb8e6cf` and the new cases kept, 3 of 123 failed. Hand changes on the final code, each put back: the non-commercial rule back to background removal only (1 failed); depth estimation added to `ALTERNATIVE_TASKS` (5 failed); the depth line before upscaling (4 failed).
  - **Checks:** Node 24.18.0, by the lead on the final code: `node --test` image (123), helper-pilots (6), python-tier (431), all passing; `triage.mjs page --check` current; `tested-pins.mjs --check` ok (322 entries); vitest docs-links, creative-tech-triage and tested-pins (105); typecheck clean; the parent-code comparison again 600 of 600 identical with the depth line in 360.
  - **Open:** a pilot, with its own go-ahead; Marigold V2 (three templates, a 27 GiB fit); MoGe (above); the video template.
  - **Unverified:** no run; every fit figure is a heuristic.
  - **Checks:** Node 24.18.0, run by the lead on the final code: `node --test` for the image (111), ltx (31), 3d (32), python-tier (431), convert (75), fetch (62), makers (48), hardening (69) and base (73) case files, all passing; `triage.mjs page --check` for `image.json` and `3d.json`, both current; `tested-pins.mjs --check` ok (318 entries); vitest on the docs-links, tested-pins and creative-tech-triage files, 105 passing; `npm run typecheck` clean; `git diff --check` clean; no CR in the committed files. No full `npm test` (CI runs it).
  - **Open:** the pilot, with its own go-ahead. No machine at hand is admitted by the heuristic: the machines at hand have 16 GB class cards, and the Skill's own figure for this helper is about 16.84 GiB, so the lookup would not show it there. The pilot is open without a place.
  - **Unverified:** no run; the fit is a heuristic; the identity of the VAE file is not shown (shown later through a signed-in listing, Log 2026-12-11, "RMBG-3.0's VAE under Apache-2.0").
- **2026-12-11. ComfyUI in a folder the user names, and folders named `ComfyUI…` in the usual places (Team SCOUT).** Base: `dev` at `c6c8c570` (#358 merged). Code, text and test slice. Its source is the detection gap of the ComfyUI-lane pilot: the sheet said "not found" on a machine that runs ComfyUI 0.48.2 from a folder with another name. The pilot's own Log entry is the one just above, "ComfyUI-lane background-removal pilot" (#359).
  - **The maintainer's decisions:**
    - In the lead's session: "B with A" (a folder the user names, plus the `ComfyUI` name prefix and the portable layout) and "Specialist asks".
    - In the orchestrator's session: "All recommended", which settles three points:
      - the specialist asks only when the sheet says "not found" and the task could use ComfyUI;
      - the coordinating agent collects again with the folder, and `COMFYUI_PATH` is honoured when the user set it (the Skill never sets it);
      - the sheet keeps schema 4, with one more `via` value, `named folder`, which may carry a version.
  - **What changed:**
    - **specs.mjs:**
      - `collect --comfyui <folder>` and `COMFYUI_PATH`, recorded as `via: named folder` with the version, never the path. `--comfyui` collects again; a folder that is not ComfyUI stops with exit 2 and writes nothing. A `COMFYUI_PATH` that holds no ComfyUI is ignored with a note.
      - After the exact name, folders whose name starts with `ComfyUI`, or their `ComfyUI` subfolder (the portable layout), in the working folder, home and `Documents`, as `via: folder`.
      - The addendum cannot record `named folder`.
      - The help text.
    - **The system-specs Skill:** version 1.4.0, one clause for the coordinating agent in an existing sentence (its SKILL.md had 8 characters left under the layout limit), and the sheet format (the `comfyui` field and the detection order).
    - **creative-tech-triage:** an edge case in SKILL.md that points to a part "The ComfyUI folder question" in `asking.md`, with the question in fixed words.
    - **ADR 0073:** an amendment, "A ComfyUI folder the user names".
  - **An older reader on a sheet with the new value.** This was run once on Windows with the scripts of `c6c8c570`, on a sheet that this branch's `collect --comfyui` wrote for a stand-in ComfyUI folder:
    - old `check`: "no usable sheet: run collect first" (exit 1);
    - old `triage.mjs helpers`: "the sheet is not a valid system-specs sheet" (exit 1);
    - old `collect`: collected again (exit 0) and wrote "not found".

    None misread it. The sheet the new code wrote held no part of the folder's path, in either file. Case N8 pins the property an older reader relies on: a `via` value outside the list is refused.
  - **Tests first:**
    - Ten new cases in `system-specs-media` (N1 to N10) failed nine of ten before the code changed. N9 passed before and after: it guards that the addendum keeps refusing `named folder` once the sheet allows it.
    - A new triage case file (NF1 to NF3). Run against the code of `c6c8c570`, NF2 and NF3 failed. NF1 passed there too: the lookup reads only the status and the version, so it guards that a named folder gives the same lines as a found folder.
  - **Review:** Codex (GPT-6.2 Sol, medium, read-only, through the router) read the commit; the lead read every line. No high finding. Taken:
    - a malformed argument could echo a folder (`--comfyui=<folder>`, a stray piece of an unquoted path): such arguments are now refused without being echoed (N11);
    - an unreadable version file in a named or prefixed folder made the whole result "not determined": the two entries now confirm the folder, with `version: null` (N12). The exact name keeps the earlier rule;
    - `--comfyui` checked the folder twice, so a folder gone in between could fall through to another source: the reading it checked is now recorded (N13);
    - `COMFYUI_PATH` is no longer trimmed: trimming only tests whether it is blank;
    - test gaps: the working folder in N6, a lowercase fixture with both entries in N7;
    - docs: quoting, the note text and where it is printed, the exit-2 line of the help.

    Left as they were: a drive-relative folder such as `D:tools` depends on the drive's current folder (the usual Windows rule); a short user name can survive in free text, which is an existing limit of the sheet, not of this change. The three new cases failed on the commit before the fixes.
  - **Not verified:** the prefix rule and `COMFYUI_PATH` on a live machine (fake-runner tests only); macOS and Linux; a ComfyUI Desktop install next to a named folder. A folder outside the three places that the user does not name stays "not found".
- **2026-12-11. Depth estimation in the ComfyUI lane: Depth Anything 3 (Team NODE).** Base: `dev` at `bb7774e8` (#360 and #361 merged). Code, stack, pin and test slice; no download, setup or run.
  - **Ruling (maintainer, relayed by the orchestrator, 2026-12-11):** "All recommended", to the orchestrator's question that listed a new depth helper task, Depth Anything 3 first and Marigold V2 after. The orchestrator approved the lead's design note as written, and answered its one question: the depth line appears by default where ComfyUI is found or the install switch is on and a file fits; no `--task` switch.
  - **What the orchestrator asked of the slice:** the new task in the ComfyUI lane only; the four Comfy-Org files, Mono-Large first and Metric-Large (depth in metres) named only as a further choice; the workflow pin widened to the new task without loosening its checks; the "also" naming shared with the WeVisOne-VL line, not copied; every existing lookup line byte-identical; a helper card that says what the task is for and what it is not; pilot records possible but none added; nothing that shuts Marigold V2 out (three templates, a 27 GiB fit), and nothing built for it yet.
  - **What changed:**
    - `lib.mjs`: the helper task `depth-estimation`, lane `comfyui` only and required; `WORKFLOW_TASKS` (background removal and depth estimation) for the workflow pin, every other pin check unchanged (one template, sha256, MIT, no custom node). `promptNote`, `alternative`, `licences` and `needsAcceptance` stay background removal only.
    - `triage.mjs`: `depthHelperLine`, the last line of the helper-task map, after upscaling, and left out when it has nothing to say; `alsoHelperNotes`, now used by both the WeVisOne-VL line and the depth line; the page's intro names depth estimation only when a depth candidate exists.
    - Ready for MoGe (the orchestrator's note after the maintainer's "V1 plus personal-only": MoGe 1 as a depth helper, MoGe 2 and 3 as personal-only alternatives, a later slice): the tasks that may carry personal-only alternatives with licence acceptance are one list, `ALTERNATIVE_TASKS` in `lib.mjs` (background removal today), read by validation and by `alternativeHelperLines`; widening it to depth estimation is one line and a case. A ComfyUI helper of any task but upscaling with a non-commercial licence must carry `alternative`, so a non-commercial depth helper is refused today (Antigravity's medium finding).
    - `image.json` and `image.md`: four helpers, Mono-Large (with the template pin), Base, Small, Metric-Large (with the `alsoNote`), floor `>=0.25.0`, Apache-2.0.
    - `helpers.md`: a "Depth estimation (Depth Anything 3)" section.
    - `tested-pins.json` and `.md`: four `hf-file` rows; the template's evidence on the existing `eabca39e` row.
    - The image cases: twelve new cases; two existing cases changed by one expectation each (the page intro, and the label list of "WeVisOne: on ComfyUI 0.47.0 only WeVisOne meets its floor, yet the plain BiRefNet sentence is still printed and WeVisOne is only the extra line", which gains "Depth estimation" at the end).
  - **What was re-read, and when** (2026-12-11, by the lead; the builder made no web read):
    - Hugging Face API, `Comfy-Org/Depth-Anything-3`: `8265be070134dc7459217308cdc03109bde199b0` (current main), ungated, `license:apache-2.0`, the model files are safetensors only (no pickle); the four files' sizes and SHA-256 as the study gives them; `convert_da3.py` is a script and is not pinned.
    - The maker's Hub tags: DA3-SMALL, DA3-BASE, DA3MONO-LARGE and DA3METRIC-LARGE apache-2.0; DA3-LARGE and DA3-GIANT cc-by-nc-4.0; DA3-LARGE-1.1 apache-2.0, against the maker's model-zoo table (ByteDance-Seed/Depth-Anything-3 at `3d835ec1`), which lists it as CC BY-NC 4.0.
    - ComfyUI: `LoadDA3Model`, `DA3Inference` and `DA3Render` in `comfy_extras/nodes_depth_anything_3.py`, present at v0.25.0 and absent at v0.24.0 and v0.23.0; PR #13853 (merge `5ece24e7`, 2026-06-10), contained in v0.25.0 and not in v0.24.0.
    - The template `templates/utility_depth_anything3_image_depth_estimation.json`: last changed in `eabca39e`; 19,951 bytes and blob `db804cce` on the listing, then read once in memory and not saved, as the maintainer allows for the models a slice adds: SHA-256 `42666ae9…1020`, it loads Mono-Large, every node core. The docs page answers with the title "Depth Anything 3 in ComfyUI".
  - **Red first and they bite:** the builder ran the new cases on the unchanged code: 10 of 119 failed. The lead's hand changes on the final code, each put back: the install step left off the depth line (1 failed); the depth line printed only with ComfyUI found (1 failed); a workflow allowed on upscaling (2 failed); Metric-Large named without its floor (1 failed).
  - **Against the parent code** (the lead, outside the case files): the lookup of `bb7774e8` and of this branch were rendered for every sheet fixture (12), five ComfyUI states (0.48.0, 0.47.0, 0.24.0, unreadable, absent), install offered or not, and five records (none; personal; personal with BiRefNet v2's acceptance; personal with every licence accepted; company with every licence accepted): 600 combinations. With the depth line dropped, all 600 are identical, the WeVisOne-VL line and the RMBG-3.0 lines included. The depth line appears in 360.
- **2026-12-11. RMBG-3.0's VAE under Apache-2.0 (Team SCOUT).** Base: `dev` at `f241d9a3` (#362 merged). Data, text and test slice; no code change, nothing downloaded, installed or run.
  - **Ruling (maintainer, relayed by the orchestrator, 2026-12-11):** "Revise to Apache 2.0". It replaces the same morning's ruling (FLUX Non-Commercial License v2.1) for `vae/flux2-vae.safetensors` of `briaai/RMBG-3.0-Comfy`. RMBG-3.0 stays a personal-only alternative through CC BY-NC 4.0, with that one licence shown and accepted, and company projects refused.
  - **What the ruling rests on** (read by the lead on 2026-12-11):
    - BFL's flux2 README at `50fe5162777813d869182b139e83b10743caef15` (blob `7ec6cfd4`): "The autoencoder is released under Apache 2.0", linking `ae.safetensors` of `black-forest-labs/FLUX.2-dev`.
    - A signed-in listing of that gated repository at `e8af80c9dd820ab07ee4171d024f03e5c4b3024b` gives `ae.safetensors` 336,211,292 bytes and SHA-256 `868fe7b343cc8f3a19dbcfcafbc3d5f888802be3f89bd81b65b3621a066ce8f3`, the same as the pinned VAE file. An anonymous reader cannot see that hash.
    - Not established: whether BFL means the grant to hold for copies inside other packages.
  - **What changed:**
    - `references/stacks/image.json`: the scoped licence of `vae/flux2-vae.safetensors` is now Apache-2.0, commercial use yes, no `needsAcceptance` and no `forbids`; its condition says what the ruling rests on and what is not established. The page `stacks/image.md` is regenerated.
    - `references/helpers.md` and `asking.md`: one licence to accept (CC BY-NC 4.0); the VAE bullet carries the ruling and its evidence; an older record that holds a FLUX Non-Commercial acceptance for this helper is ignored.
    - `registry/tested-pins.json` and `tested-pins.md`: the row `rmbg-3-int8-vae-comfy` is now `Apache-2.0`, with the README read added to its evidence.
    - This plan: the "Start here" line and the earlier RMBG-3.0 entry now point here.
  - **The scoped licence object is kept.** The row could drop it (the primary CC BY-NC 4.0 licence alone passes validation) but then the stack would no longer say that one file of the package is under another licence, or what that rests on. Kept, it carries the ruling's evidence onto the page, asks for no acceptance, and validation still holds: an `alternative` needs one licence with commercial "no" (CC BY-NC 4.0) and every such licence needs acceptance; the Apache-2.0 one needs neither.
  - **Red first and they bite** (run by the lead): the four changed RMBG-3.0 cases failed on the old row (stack shape, the one-acceptance line, the company sentence, the page, card and register). With the fix, putting `needsAcceptance` back on the VAE made the same four fail again. After the review, the card bullet put back to the FLUX link and an `asking.md` line saying two acceptances each failed the docs case.
  - **Review:** Antigravity (Orchestrator: gemini-4-carbon-high planner, gemini-4-neon-medium executor, read-only) reviewed the commit through the host-agent-router, because Codex had no headroom left. The lead read every line. There were no high or medium findings. Three low findings were taken, all of them test gaps:
    - "Apache-2.0" was looked for in the whole card, so the check could not fail; it is now checked inside the RMBG-3.0 section, with its link.
    - The check against the old FLUX wording could not match the card's link format; it now looks for the old link instead.
    - `asking.md` had no check that the new clause is there; one is added.

    The reviewer could not run commands in its sandbox, so the lead ran the tests.
  - **Checks:** Node 24.19.0, run by the lead on the final code, on `f241d9a3` after the cherry-pick:
    - all 21 `creative-tech-triage*.cases.mjs` files pass with `node --test`, image 123 of 123 included (111 of 111 on `bb7774e8` before);
    - `triage.mjs page --check` passes for every stack (image, 3d, sound, video);
    - `scripts/tested-pins.mjs --check` passes (322 entries).
  - **Not verified:** whether BFL means its grant to hold for copies inside other packages. No run.
- **2026-12-11. ComfyUI image entries, part 1: validation, the staged fit and the option card (Team NODE).** Base: the depth slice's tip `170b7c1b`, then `dev` at `f241d9a3` (#362 merged) merged in. Code, reference and test slice; no stack gains such an entry yet; no download, setup or run.
  - **Ruling (the orchestrator, approving the lead's design note, 2026-12-11), six points:**
    1. Keep the system-memory check and label it a heuristic; when it is the check that fails, the reason says `system memory`.
    2. Build licence acceptance for entries, but do not decide here that the conditional licences use it.
    3. `bestAt` is required: one short line with a length cap and no unsupported superlative; the first route choice reads "Default (Recommended)".
    4. The gate sentence must not change any existing gated entry's output.
    5. Precisions are written `int8`, `int8_convrot`, `nvfp4`, `fp16`, `bf16`, `fp32`; the nvfp4 refusal says why and that the int8 file is the pick anyway.
    6. AMD and Intel are "not offered", not "cannot run".

    The orchestrator allowed two pull requests. This is the first: validation, fit and card. The second is acceptance for entries, licences scoped to one file, and the fetch refusal; the orchestrator reads its fetch-refusal part first.
  - **Two corrections to the study's code claims** (Team SCOUT's ComfyUI image-generation study of 2026-12-11, side-session notes):
    - The dispatch of ComfyUI entries to the video checks is `validateVideoEntry` in `fit-video.mjs` (line 157), called from `validateEntryA`, not `lib.mjs` lines 571 to 575.
    - Image fit was `FITS.image = pickEntry`, and the shipped image stack has no `comfyui` runtime and no `routeOrder`: the cases use a fixture stack.
  - **What changed:**
    - `fit-image.mjs` (new):
      - `validateComfyImage`, for an image entry with `runtime: "comfyui"`, which must be `fit: "comfy-stage"`:
        - slots: exactly one diffusion model, one or two text encoders, exactly one VAE and at most one LoRA. A LoRA is `optional: true` unless an edit-only entry sets `loraRequired: true`, which then needs exactly one LoRA in every package, without `optional`.
        - files: `.safetensors`, D23 owners, full revisions, a `gated` boolean, and a precision from the maintainer's names; `fp32` only on an encoder or VAE.
        - refused: `w4a8`, `mixed` and `fp8` paths, and `nvfp4` with its reason.
        - packages in the order int8 / int8_convrot, fp16, bf16.
        - required: the workflow pin with one SHA-256 per template and its configuration text, `minComfyui` with its reason, dated evidence, and `bestAt`.
        - a gated file only from the maker's own repositories, with sign-in and a pinned model card.
        - `extras` as named prompt rewriters, never fetched or fitted.
      - `validateBestAt`: 90 characters at most, one line, no sentence break, no listed superlative. It applies to every option A entry that carries the field.
      - `comfyImageStages` and `pickComfyImage`. The largest loading stage × 1.25 + 1 GiB must fit the largest NVIDIA card with CUDA. The package × 1.1 + 4 GiB must fit system memory; when that is the check that fails, the reason says `system memory`. Disk is new files × 1.2.
      - The refusals: on any Mac "no ComfyUI image route on a Mac yet"; elsewhere without an NVIDIA card with CUDA "not offered without an NVIDIA card with CUDA"; with unknown memory, `unknown`.
      - `pickImage`: every non-ComfyUI image entry keeps `pickEntry`.
    - `fit-registry.mjs`: `FITS.image = pickImage`.
    - `lib.mjs`:
      - the dispatch by modality;
      - `comfy-stage` may carry a LoRA, and the message names both fits;
      - `isAllowedPrecision` takes the staged ComfyUI image precisions;
      - `isHttpsUrl` is exported.
    - `hf-fit.mjs`: ComfyUI image entries use the staged fit and their own heuristic wording.
    - `triage.mjs`:
      - Gate sentence: for ComfyUI image entries only, it names the gated repositories of the picked package, and falls back to the maker when that package has none.
      - Route choices: when one carries `bestAt`, the first reads "Default (Recommended)", and each choice gains "Best at: …" for the needs it changes, in the modality's need order.
      - `extras` add a note on the card, or a sentence on an alternative route's choice.
    - `fit-rules.md`: a section on the staged rule.
    - Cases:
      - `creative-tech-triage-comfy-image.cases.mjs` (new): 37 cases on a fixture stack, among them an "unchanged" case over every shipped stack, every sheet fixture, ComfyUI state, need set, use and region pair.
      - One expectation each changed in the makers cases (the image fit is `pickImage`) and the comfy-h3 cases (the LoRA message).
  - **Builder and review:**
    - Built by Cline (Kimi K3.1 Pro, high effort) through the host-agent-router, in two runs: the slice, then the fix round. The fix-round run reached Cline's usage limit after its edits and before its report, so the lead read every edit and ran every check. Codex was out of headroom.
    - The lead's own changes: line endings and a byte-order mark; the maker fallback in the gate sentence; the two changed expectations.
    - Read-only review by Antigravity (Orchestrator: gemini-4-neon-high planner, gemini-4-hydrogen-high executor) of `6853fd91`: 3 high, 4 medium, 3 low and 3 nits, every one on the new path, all taken.
      - High: `bestAt` from the first pick only, so its text depended on the request order and could borrow another need's line; a required edit LoRA could be missing or marked optional; the unchanged case compared a stored hash and ran half its matrix twice.
      - Medium: `hf-fit` would have thrown on a ComfyUI image entry and the precision gate refused the new precisions; `extras` were lost on an alternative route; a gated file could come from a mirror that fetch refuses; `bestAt` unchecked on other entries.
      - Low and nits: the Mac and unknown-memory edges, fields the page prints left unvalidated, case gaps, the LoRA message, the sentence-break rule and the reference text.
  - **Red first and they bite:**
    - The builder ran its first 29 cases on the unchanged code: 28 failed.
    - The fix round's red-first run is not recorded: the run's report was lost at the usage limit.
    - The lead's hand changes on the final code, each put back:
      - an optional LoRA counted in the diffusion stage (1 failed); the `system memory` reason dropped (2); unknown card memory not checked first (1); a required LoRA's count unchecked (1); a gated file allowed from a mirror (1); an alternative's `extras` dropped (1); `hf-fit` sent to the video fit (1); `bestAt` unchecked on other entries (1); the workflow configuration unchecked (1).
      - Narrowing an alternative's "Best at" to the needs it changes failed nothing: the alternative's picks already hold only its own entries, so the filter is a guard with no effect on output today.
  - **Against the parent code** (the lead, outside the case files): `buildOptions` of `170b7c1b` and of this branch, for every shipped stack (sound, image, video, 3D), every sheet fixture (12), four ComfyUI states (0.48.0, 0.24.0, unreadable, absent), three need sets per stack, personal and company use, and two region answers: 2,304 combinations, all identical. So no existing gated card changed: the gate sentence is limited to ComfyUI image entries, and none exists yet.
  - **Checks:** Node 24.18.0, by the lead on the final code:
    - `node --test`, all passing: comfy-image (37), image (123), makers (48), comfy-h3 (36), helper-pilots (6), python-tier (431), convert (75), fetch (62).
    - `triage.mjs page --check` current for all four stacks; `tested-pins.mjs --check` ok (322 entries).
    - vitest docs-links, creative-tech-triage and tested-pins: all passing; typecheck clean.
  - **Open:**
    - Part 2: licence acceptance for entries, licences scoped to one file, and the fetch refusal.
    - The first real entries, each with its own listing read.
  - **Unverified:** no run; every fit figure is a heuristic; the platform refusals are the cautious reading of ComfyUI's code, not a shown hardware limit.
  - **CI caught the layout test** (`tests/skill-layout.test.ts`), which the targeted checks had not included: `fit-image.mjs` was not named in SKILL.md through `${CLAUDE_SKILL_DIR}`. The fix adds it to the list of shared fit code in SKILL.md, and, on the orchestrator's approval, shortens three phrases of the same line to stay under the cap: SKILL.md now has 5,997 characters as the layout test counts them, three under its 6,000 cap, so the next slice that adds a script has to plan a trim. From now on the layout test is part of the targeted checks of any slice that adds a script.
- **2026-12-11. TripoSG without a compile step pilot (Team PILOT).** Base: `dev` at `f241d9a3`. One machine: Windows 11, one 16 GB NVIDIA card, 96 GiB of system memory, the windows-x86_64-cu126 lock, Python 3.10.11. A separate pilot folder outside the repository, with the same 13 pinned model files copied in and checked against their pins (nothing downloaded: the fetch check verified 13 files, 0 downloaded). Every figure is one run, on 2026-12-11.
  - **Approvals and setup (through the Skill):** the licence acceptance, the fetch check, the setup preview and the setup each ran on the maintainer's own words typed in the pilot lead's session.
    - Setup passed (wheels only: the setup log has no build, compiler or CMake line beyond the Skill's own no-build notice): 71 pinned requirements, 17 code files at the pinned commit, 1,010.3 s. Its recorded `setupDigest` is `f374f8ce…2836`; the runner text's SHA-256 equals the one in the Skill.
    - Free disk fell by 5,097,594,880 bytes; the finished run folder holds 4,935,290,504 bytes (the environment 4,935,052,041 bytes).
    - The download itself was not measured; the setup preview's own figure is "about 6000000000 bytes (heuristic)"; the same 71 wheels in the compile setup's log add up to about 2,851,560,303 bytes.
    - A C compiler (MSVC) was on that machine's ordinary PATH, so the pilot shows that the setup built nothing, not that the way works on a machine without a compiler.
  - **Runs through the Skill** (runner unchanged from the recorded setup; 50 steps, guidance 7.0, seed 42; mesh by marching cubes on the processor at the maker's default depths, a 512³ grid; both exited 0 with "mesh written"):

    | Run | Input | Time | Idle | Card total peak | Above idle | Vertices | Triangles | Mesh size |
    |---|---|---|---|---|---|---|---|---|
    | 1 | PNG with the background already removed | 125.5 s | 1,842 MiB | 8,437 MiB | 6,595 MiB | 999,821 | 1,999,636 | 35,994,276 bytes |
    | 2 | JPEG, through the BiRefNet cut-out | 128.2 s | 1,944 MiB | 8,350 MiB | 6,406 MiB | 723,683 | 1,447,382 | 26,053,568 bytes |

    - The maintainer's go-ahead for run 2 was first typed in the orchestrator's session, was not passed on as a go-ahead, and run 2 started only on the line typed in the pilot lead's session.
  - **SIMULATED 8 GB (a 16 GB card held to an 8 GB budget) hand runs,** outside the Skill, not run on a real 8 GB card, with the recorded runner plus one line `torch.cuda.set_per_process_memory_fraction(0.3950, 0)` (the same cap as the compile route's SIMULATED runs; it holds PyTorch's allocator only, not the CUDA context):

    | Run | Time | Idle | Card total peak | Above idle | Headroom an 8 GB card would have had at that idle | Over 8,192 MiB by |
    |---|---|---|---|---|---|---|
    | PNG | 36.5 s | 1,761 MiB | 8,311 MiB | 6,550 MiB | 6,431 MiB | 119 MiB |
    | JPEG | 41.0 s | 1,755 MiB | 8,307 MiB | 6,552 MiB | 6,437 MiB | 115 MiB |

    - Both had no out-of-memory error, and each SIMULATED mesh is byte-identical to the Skill run's mesh for the same input.
    - By the plan's fixed rule (the whole card's peak, read every second and every 100 ms, at most 8,192 MiB) neither is shown to fit 8 GB. The label stays "NVIDIA 9 GB or more (the maker says 8 GB)".
  - **Open runtime questions settled:** run 1 and run 2 exiting 0 with "mesh written" settled that the runner did not need `wheel` at run time, and that the pinned `packaging`, `setuptools`, scikit-image 0.22.0 and numpy worked together (no import trace was taken).
  - **Shaded views and verdicts:**
    - Vase 1 (run 1, the PNG): a whole, smooth vase with neck, open mouth and foot; two or three pin-point specks on the shoulder; a lumpy floor inside the bowl, seen only from above. The maintainer: "Looks good I think."
    - Vase 2 (run 2, the JPEG): a whole twisted, lobed vase with a narrow neck and an open mouth; fine ripples over the lobes, which cannot be judged against the photo from shaded views alone; specks on the side view; lumps inside the mouth from above. The maintainer: "Run 2 looks good".
    - Both verdicts were typed in the orchestrator's session and passed on.
  - **Operational findings and notes:**
    - **First run preview stopped (Skill finding, not fixed in this slice):** `convert-stack` refused with "use a project image and a new .glb output inside the project" because the output's parent folder did not exist (the new pilot folder had no `out` folder; `convert-stack.mjs` checks that the output's folder exists). The pilot lead's plan and the orchestrator's read both missed it. The refusal does not say that the output folder is missing, so a user would not know what to fix; left for a later small fix.
    - **Setup run id repeats (no fault):** `convert-stack.mjs` derives a first setup's run id from the saved one (`deps.runId(saved?.runId ?? '')`), so a first setup of any entry gets the same first run-folder name; no fault.
    - **Hub cache files during fetch check:** the Hub tooling wrote three files into the pilot's own new Hub cache folder during the fetch check (a 9,285-byte JSON file of tool information and two empty marker files); they were left unopened; no sign-in was asked for.
    - **Leftover compile pilot run folder:** a run folder from the morning's first compile setup attempt is still in the compile pilot's folder; nothing of this pilot wrote there; removing it is the maintainer's decision.
  - **What changed in this slice:**
    - **3d.json:** `3d.a.triposg-nocompile` gets one `pilots` line (`nvidia-16gb`, `2026-12-11`), `untested: true`, `markedWhileUntested: true` and `fitNote`. Nothing else in the entry changed; `setupDigest` does not move. `markedWhileUntested` follows from the maintainer's "Keep the mark." of 2026-12-11, given for TripoSG as the pick; that it covers this entry too is the orchestrator's reading, passed to the maintainer to correct.
    - **3d.md:** the "TripoSG without a compile step" table row, a new "What one machine has shown (TripoSG, without a compile step)" part with compile-route figures beside it, updated opening line and compile-part parenthesis, and a new "Still open" bullet.
    - **stacks/3d.md:** regenerated (`node scripts/triage.mjs page references/stacks/3d.json`).
    - **Tests:** four new cases in `tests/skill-scripts/creative-tech-triage-python-tier.cases.mjs` (pilot record, fit note and `3d.md` text, card behaviour and `markedWhileUntested` mark rule, and unchanged `setupDigest`, pinned to the digest of the entry as it stood at `f241d9a3`).
    - **Not changed in this slice:** the Skill's scripts, and the order of the two ways on Windows. Asked "Which way comes first on Windows?" (choices "No-compile first" and "Keep compile first", after a table of both pilots' figures), the maintainer answered in the orchestrator's session: "No-compile first". That change comes in its own step on top of this one.
- **2026-12-11. MoGe 2 and MoGe 3 as personal-only depth alternatives in the ComfyUI lane (Team SCOUT).** Base: `dev` at `f241d9a3` (#362 merged). Code, stack, pin and test slice; no download, setup or run.
  - **Ruling (maintainer, relayed by the orchestrator, 2026-12-11):** "V1 plus personal-only": MoGe 1 (MIT) as a normal depth helper; MoGe 2 and 3 as personal-only alternatives under the maker's CC BY-NC-SA 4.0, shown and accepted before use, company projects refused; files from Comfy-Org/MoGe only, with the mismatch against the package's MIT tag stated.
  - **What the orchestrator asked of this slice,** after the lead's design note: the personal-only part only, built to stand alone. One line per alternative helper, each with its own id, acceptance and company refusal (MoGe 2 ViT-L normal, MoGe 3 ViT-L, MoGe 3 ViT-G); the per-source dedupe dropped for alternatives only, with the RMBG-3.0 lines byte-identical; the order of the alternative lines stable and stated; a helper whose template loads another file by default carries a caution, printed with the lookup line. Everything about MoGe 1 waits.
  - **MoGe 1 is left out (maintainer, 2026-12-11, typed in the orchestrator's session):** to the question "What should happen with MoGe 1, now that its licence is in doubt?", with the choices "Leave MoGe 1 out" (recommended), "Ship it as MIT" and "Personal-only too", the maintainer answered "MoGe1 out." The doubt: the maker's README now puts all "Model Weights" under CC BY-NC-SA 4.0 with no version split, while MoGe 1's only maker repository (Ruicheng/moge-vitl) is still tagged mit, and the microsoft/ copy the README links does not exist. So no MoGe 1 helper, beside-note or pin is built. It can come back as a new slice with its own decision if the maker confirms MIT for version 1.
  - **What changed:**
    - `lib.mjs`: `ALTERNATIVE_TASKS` is background removal then depth estimation, which is also the order of the lines. `fitComfyHelpers` keeps one helper per source for a pick, as before, and fits alternatives per helper.
    - `triage.mjs`: an alternative line prints the helper's `caution`, after the install step and the accepted licences, before "See the helper card for use." The lines stay where they were: together, right after the background-removal lines.
    - `image.json` and `image.md`: three helpers after Depth Anything 3, from Comfy-Org/MoGe at `1484985258ba7ef45c314144fcf0e90924ffbf44`. MoGe 2 ViT-L normal (floor `>=0.22.0`, the depth template), MoGe 3 ViT-L and MoGe 3 ViT-G (floor `>=0.37.0`, both on the MoGe 3 template; ViT-L carries the caution). Each licence is CC BY-NC-SA 4.0, commercial use no, `needsAcceptance`, with ShareAlike and attribution in `forbids`; the condition quotes the maker's README and card, states that the package's `mit` tag and LICENSE file cover the code and not these weights, names the dataset notice, and says that no file identity is shown.
    - `helpers.md`: "MoGe 2 and MoGe 3 (personal-only alternatives)" at the end of the depth section, and the section's opening sentence about MoGe brought up to date.
    - `tested-pins.json` and `.md`: three `hf-file` rows, `CC-BY-NC-SA-4.0` with the mismatch in the note; the two templates' evidence on the existing `eabca39e` row.
    - The image cases: nine new cases; NODE's five cases changed on purpose (`alternative` allowed on depth helpers, needsAcceptance only on a depth alternative, the messages naming both tasks, `alternativeTask` true for depth); the Depth Anything 3 cases filter on helpers without `alternative`.
  - **What was re-read, and when** (2026-12-11, by the lead, clock read 16:51 to 16:54 UTC; a Sonnet 5.5 worker read first, and each figure it gave was read again):
    - Hugging Face API, `Comfy-Org/MoGe`: `1484985258ba7ef45c314144fcf0e90924ffbf44` (head), ungated, tag `license:mit`; the three files' sizes and LFS SHA-256; the package's LICENSE (12,500 bytes) is the maker's code licence, MIT then the Apache 2.0 text for DINOv2.
    - The maker: microsoft/MoGe README at `085eb036a49278290eb3d00e8d0d7b53b0fce8dc` lines 330-331; the cards of microsoft/moge-2-vitl-normal (`645fabb5`), microsoft/moge-3-vitl (`cad1078e`) and microsoft/moge-3-vitg (`338f3b63`), each tagged cc-by-nc-sa-4.0, ungated, each saying that the MIT license of the code does not apply to the weights and naming datasets with non-commercial or research-only terms.
    - ComfyUI: MoGe v1 and v2 from PR #13878 (merge `77e2ed5e`), `nodes_moge.py` absent at v0.21.1 and present at v0.22.0; MoGe 3 from PR #16381 (merge `a2f455c9`), not in v0.36.0, first in v0.37.0. Every node of the MoGe 2 template (`ComfyMathExpression`, `ComfySwitchNode`, `ResizeImageMaskNode`, `GetImageSize`, `ImageToMask` and the MoGe nodes) is defined at v0.22.0.
    - The templates at `eabca39e` (the same blobs at today's `f4eea648`): `utility_moge_depth_estimation.json` 40,243 bytes, blob `a0e759cd`, SHA-256 `9b15656c…a987`, loads MoGe 2; `utility_moge3_geometry_estimation.json` 16,293 bytes, blob `52cdb311`, SHA-256 `68d2257a…6fc6`, loads ViT-G. Read in memory, not saved. The docs page docs.comfy.org/tutorials/utility/moge answers.
  - **Red first and they bite:** the new and changed cases were run on `f241d9a3`'s code: 13 of 21 failed (NODE's five and the eight new ones); the Depth Anything 3 cases passed. The lead's hand changes on the final code, each put back byte for byte: the source dedupe kept for alternatives (5 failed); depth left out of `ALTERNATIVE_TASKS` (91 failed); the alternative order reversed (4 failed); the caution left off the lookup line (1 failed); a company project shown the licence (1 failed); the alternative floor ignored (2 failed); MoGe made the depth pick (4 failed).
  - **Against the parent code** (the lead, outside the case files): the lookup of `f241d9a3` and of this branch were rendered for every sheet fixture (12), seven ComfyUI states (0.48.0, 0.37.0, 0.36.0, 0.24.0, 0.22.0, unreadable, absent), install offered or not, and six records (none; personal; personal with BiRefNet v2's acceptance; personal with every licence accepted; company with every licence accepted; a top-level company answer with no image record): 1,008 combinations. With the MoGe lines dropped, all 1,008 are identical, the depth line, the WeVisOne-VL line and the RMBG-3.0 lines included. MoGe lines appear in 440 outputs, 840 lines: per helper and record 88 for MoGe 2 and 40 for each MoGe 3 file, matching the floors; the ViT-L caution is on all 120 of its non-company lines.
  - **Review:** Antigravity (Gemini orchestrator, read-only, through the router; Codex had no headroom) read the commit; the lead read every line. Taken:
    - high: adding depth to `ALTERNATIVE_TASKS` let a depth pick carry `needsAcceptance`, which the depth line never reads. Now only background-removal helpers and personal-only alternatives may carry it, and the two changed cases refuse it again;
    - medium: on a stack where no ComfyUI background-removal helper fits, a MoGe line could take the single install step from the upscaling or depth line. An alternative line now carries the step only when no other helper line does (a new case, on test-only stack copies). The shipped stack cannot reach this: BiRefNet v2 light (1.08 GiB) fits wherever MoGe 2 (1.77 GiB) fits;
    - low: the depth section's opening sentences now say that MoGe 2 and 3 also give depth in metres and normals, for personal projects only; the fit case names the surviving files at 3, 1.8 and 1.7 GiB.

    The two fixes bite: undoing either one makes its cases fail (1 and 2). After them all 21 triage case files pass (1,290 tests), the four vitest files that read the register or the card pass (158), and the 1,008 parent combinations are again identical with the MoGe lines dropped, with no output changed by the fixes.
  - **Not verified:** nothing has run; no pilot of any MoGe file. MoGe 1 is not built.
- **2026-12-11. ComfyUI image entries, part 2: licence acceptance for entries, file licences, one acceptance check for fetch and convert (Team NODE).** Base: `plan-053/comfy-image-format` at `9036fab1` (PR #364), with its layout fix `4be7c0a8` merged in, then `dev` at `f1d1883d` (#364 merged, with Team SCOUT's RMBG-3.0 VAE slice #363). Code, reference and test slice; no stack gains such an entry; no download, setup or run.
  - **What the orchestrator asked of it** (ruling point 2 of the part 1 entry): build licence acceptance for entries, licences scoped to one file, and the fetch refusal, without deciding that the conditional licences use acceptance; the fetch refusal is read by the orchestrator first.
  - **One finding that shaped it:** fetch and convert already refused an entry until every licence name that `entryLicences` returns had a dated acceptance for that entry (D22). So the "fetch refusal" is not a new gate: file licences join that list, the two scripts' identical inline loops become one function, and the refusal says what a licence that needs acceptance forbids.
  - **What changed:**
    - `lib.mjs`:
      - `licenceAcceptanceProblem(entry, record)`, the one D22 check for `fetch-stack.mjs` and `convert-stack.mjs` (convert keeps its `D22: ` prefix). Its text is new only for a file licence or a licence with `needsAcceptance`; that detail says what the licence forbids, to show it link first, and to record the acceptance only on the user's own yes.
      - `licenceAcceptance`, shared by `helperAcceptance` and the new `entryAcceptance`.
      - `entryLicences` appends the `fileLicences` items, with `file` set.
      - The rule that two licences of one entry with one name must have identical terms (so one acceptance never covers different terms) moved from `validateMakers` to every entry.
      - `needsAcceptance`, `forbids` and `fileLicences` are refused on every entry that is not a ComfyUI image entry, whatever its option.
      - `printable()`, for catalogue text printed whole: control, direction-override and backtick characters become spaces, nothing is cut. The orchestrator asked for `cleanLabel` on the new texts; `cleanLabel` turns `/` into `?` and cuts at 40 characters, so a url would not open and a long licence name would not match its recorded acceptance. The legacy texts are unchanged, except that a name from `licences` is now printed whole (see Cline's review below).
    - `fit-image.mjs`: for ComfyUI image entries,
      - `fileLicences` keys each name exactly one pinned file (a path in two repositories is refused);
      - every licence states `commercial` and an https url (`companyUseProblem` stops only commercial "no");
      - `needsAcceptance` needs `forbids`;
      - every commercial "no" licence needs `needsAcceptance` unless it has the existing `offerForCompany` + `alternative` exception;
      - no rule for conditional licences.
    - `triage.mjs`:
      - the card's steps open with one acceptance step per such licence, before the install, update and sign-in steps;
      - a route choice carries the same sentence;
      - the heads-up and the page name a file licence by its file.
    - `asking.md` step 3 and the ComfyUI image section of `fit-rules.md`.
    - The order of validation messages for an invalid helper changed: the acceptance-field messages now come before "needsAcceptance is enforced only for …". No shipped stack and no existing case is affected.
    - Convert refuses every stack but 3D before its licence check, so a ComfyUI image entry never reaches convert's use check. There is no convert case for it, and none is needed.
  - **Builder and review:**
    - Built by Antigravity through the host-agent-router in two runs: the slice (Orchestrator: gemini-4-carbon-high planner, gemini-4-neon-medium executor), then the fix round (Claude Sonnet 5.5, high). Neither run could run a check. Cline was at its limit, and Copilot's sandbox refused its first command for the fix round.
    - The lead's changes:
      - the `entryLicences` import that fetch still needs for its region check (its loss broke 73 cases);
      - a convert case that expected the wrong licence;
      - an unused helper;
      - `printable` in place of `cleanLabel`;
      - `asking.md` and `fit-rules.md` brought in line.
    - The orchestrator read the fetch, convert and `lib.mjs` diff of `df6d1d70` first and asked for five points, all taken: the user's own word; sanitised catalogue text; commercial terms on every licence; the helper lookup against the parent, plus a two-licence helper case; and this Log line on the message order.
    - Copilot (Fusion standard, gpt-6-luna) reviewed `df6d1d70` read-only. Its tools could neither run `git diff` nor the tests, so it read the files only. It found one low point (`needsAcceptance` and `forbids` on entries other than option A) and two case gaps (a `__proto__` key; the acceptance step against the sign-in step), all taken. It found no acceptance bypass.
    - Cline (Kimi K3.1 Pro, high) reviewed `9036fab1..9a0e3c03` and ran the comfy-image and fetch cases. It found no way for fetch or convert to go on with a missing, wrong-entry or invalid-date acceptance. Its four points, all taken in a second fix round, built by Antigravity (Orchestrator: gemini-4-neon-high planner, gemini-4-hydrogen-high executor), which again could run no check:
      - medium: a route choice that keeps default entries for the needs it does not cover gave no acceptance step for them; it now carries them, after its own (`CI-C12`);
      - medium: the card shows a licence name through `printable()`, but the record must hold the raw name; a ComfyUI image entry's licence names and `fileLicences` paths must now equal their printable form, so the name shown is the name recorded (`CI-V24`);
      - low: the refusal printed a name from `licences` through `cleanLabel`, cut at 40 characters with `/` and parentheses turned into `?`; it now prints it whole through `printable()` (`CI-L5`). This changes six shipped refusals, of TripoSG, TripoSG without a compile step and TripoSR, which now give the full name the record needs (such as "Tencent Hunyuan FlashVDM Community License", 42 characters). The lead's earlier claim that no shipped name was affected was wrong: it read the 3D licences in the wrong place;
      - low: `CI-L4` built its expected text with the function under test; it now asserts literal text, with a url over 40 characters.
    - The lead's changes in that round: one case's expected route (`comfyui`, not the entry id).
    - Merging `dev` at `f1d1883d`: `asking.md` step 3 conflicted with the RMBG-3.0 VAE slice; both kept (dev's sentence on the helper with several licences, and this slice's sentence on entry licences). That slice made the VAE licence Apache-2.0, which needs no acceptance, so `CI-A1` now expects no missing licence once CC BY-NC 4.0 is recorded, and `CI-A2` gives the VAE licence an acceptance on a test-only copy.
  - **Red first and they bite:**
    - The slice's new cases on `9036fab1`: 10 of 12 failed. The two that passed check unchanged behaviour.
    - The fix round's cases on `ee279df9`: 7 failed. `CI-V22` (`__proto__`) and `CI-A2` (the two-licence helper) passed, as that behaviour already existed.
    - The second fix round's cases on `9a0e3c03`: `CI-C12`, `CI-V24` and `CI-L5` failed; the rewritten `CI-L4` passed, as `printable()` already printed text whole.
    - The lead's hand changes on the final code, each put back: the commercial check removed (1 failed); the refusal on entries other than option A removed (2); `printable` returning text unchanged (2).
  - **Against the parent code** (`9036fab1`, and again against `dev` at `f1d1883d` after the merge, the lead, outside the case files; the same results both times):
    - The parent's inline D22 loop, copied verbatim, against `licenceAcceptanceProblem`, over the 30 shipped option A entries of the four stacks. The records: no field, a non-list, empty, all accepted, a wrong entry id, an invalid or null date, junk items, reversed order, each licence left out, each licence alone. 356 comparisons, 274 of them refusals: 350 identical; the six that differ are the TripoSG, TripoSG without a compile step and TripoSR refusals that now print the full licence name.
    - `buildOptions`: 2,304 combinations, identical.
    - The helper lookup (`renderHelperPicks`) over the shipped image stack: every sheet fixture × five ComfyUI states × install on or off × eight records (among them none, RMBG-3.0 accepted, a wrong-entry acceptance and invalid dates). 960 of 960 identical.
    - `helperAcceptance`: 168 of 168 identical.
    - The shipped stacks validate with 0 errors.
  - **Checks:** Node 24.18.0, by the lead on the final code:
    - `node --test`: comfy-image (57), image (124), makers (48), helper-pilots (6), python-tier (431), convert (76), fetch (62), comfy-h3 (36), all passing;
    - `page --check` current for all four stacks; `tested-pins --check` ok (322 entries);
    - vitest skill-layout, docs-links, creative-tech-triage and tested-pins (188), all passing; typecheck clean.
  - **Open:** the first real ComfyUI image entries, each with its own listing read; whether the conditional licences also record an acceptance is decided with those models' slices, with the maintainer.
  - **Unverified:** no run.
- **2026-12-11. TripoSG order on Windows (Team PILOT).** Asked: "Which way comes first on Windows?" The choices were "No-compile first" and "Keep compile first". The maintainer answered "No-compile first", typed in the orchestrator's session.
  - **What changed:**
    - `lib.mjs`: added `alternativeOn` validation (only on a Python option A entry without a static `alternative`; must carry its own `route` used by no other option A entry; not in a stack with `routeOrder`; keys from `windows`, `linux`, `macos`; non-empty labels; per-family checks for `offerForCompany`, `offerAlone` per task, and routes without repeating base-pass messages). Added `withAlternativeOn(stack, family, ids)` pure helper and `alternativeRefusal(entry)`. The route rule covers only entries with `alternativeOn`. A first version of this slice also refused a static alternative whose route a default way answers to. That static part came from the first version's view of the system in fetch and convert. With the gate unchanged it is not needed, because a default way never needs a route. It also conflicted with the ComfyUI image format merged in #364, whose static alternatives answer to the runtime `comfyui` next to a default ComfyUI entry. So it is dropped, and with it what the first review round had asked for there. Static alternatives and default ways may share a route id again, as before this slice. `defaultOn` was not needed because the existing `offerAlone` path in `triage.mjs` already offers the no-compile way alone when the compile way is demoted.
    - `triage.mjs` `buildOptions`: builds the static card first; on a sheet whose `os.family` is in an entry's `alternativeOn`, rebuilds with `withAlternativeOn` only when that entry was the static default pick for every asked need it serves. Where another default wins (TRELLIS.2 today), where the entry is the static pick for one asked need it serves but not another, or where `os.family` is absent or unknown, the static card is kept. The rebuilt card is kept only when each need of the demoted way is picked by the same model's way offered alone in its place (listed in `routeAlone`, same `python.code.repo`). Otherwise the static card stays, so the demoted way stays the pick: when the way meant to take its place does not fit, and when another default way would take the need (then both TripoSG ways would be shown as other ways, the compile way first).
    - `triage.mjs` `renderStackPage`: adds one line per `alternativeOn` family (`On Windows: shown as another way; TripoSG without a compile step comes first.`). Nothing else on the page changes.
    - `fetch-stack.mjs` and `convert-stack.mjs`: their consent gates stay unchanged; only the three refusals of an unchosen alternative now call `alternativeRefusal(entry)` from `lib.mjs`.
    - `fit-3d.mjs` `pythonUnavailableReason`: the pointer ("or choose …, which needs no compiler") now matches only a build-free `offerAlone` entry with the same `python.code.repo` sharing a task. TripoSR's refusal for a missing compiler changes: before, `"not offered here: no C compiler found; the Python tier never installs one; choose TripoSG without a compile step, which needs no compiler. The tier never installs uv, Python, a compiler or a CUDA toolkit and never uses sudo."`; after, `"not offered here: no C compiler found; the Python tier never installs one. The tier never installs uv, Python, a compiler or a CUDA toolkit and never uses sudo."`.
    - `references/stacks/3d.json`: `3d.a.triposg` gets `"route": "triposg"` and `"alternativeOn": { "windows": "..." }`. `3d.a.triposg-nocompile` is unchanged. Both setup digests (`4f24df8b…` and `fc9644a3…`) stay pinned.
    - `references/3d.md`: updated the TripoSG table rows and closing pilot paragraphs with the Windows/Linux/macOS card order and unchanged gate note, and replaced the diso build sentence with `"One Windows 11 setup built diso 0.1.4 from the pinned source with MSVC 14.40 and CUDA 12.9."`.
  - **History and catalogue impact:** a first version put a per-system view (and `defaultOn`) into `fetch-stack.mjs` and `convert-stack.mjs`. Two read-only Codex reviews found that the card lost the no-compile way where TRELLIS.2 wins and that the host then let the no-compile way through after the user picked Default. The orchestrator decided to keep the consent gate unchanged and put the ruling in the card only. With today's catalogue no card changes: TRELLIS.2 is the pick wherever TripoSG fits, and the no-compile way is already the TripoSG way shown beside it. Fetch and setup are unchanged: the no-compile way needs route `triposg-mc`, and the compile way needs no route, as before; that asymmetry is known and is not a weakening. On Linux the compile way stays first; macOS has no TripoSG way (both need an NVIDIA CUDA card, and the locks are for Windows and Linux only).
  - **Open:** the second question, about setup in a shell without the compiler, is not answered and nothing was run for it.
  - **Who built what:** the first version was built in three parts: part 1 (the fields and the per-system view in fetch and convert) on Antigravity, part 2 (triage, the data and the docs) on Copilot at its medium tier, which could run no commands, and its review round on Antigravity. This version, and its two fixes after the review and the orchestrator's read, were built on Antigravity. The lead read every line and ran every check, and removed from the docs a note that was meant for the builder.
  - **Checks:** red first: the new cases failed on the code and data before the change (creative-tech-triage 5, fetch 2, python-tier 4; the guards passed: the shipped stacks validate, the full 3D card is unchanged, the agreement with the gate, the pinned digests). After: creative-tech-triage 81, fetch 64, python-tier 441, image 124 pass; the two vitest files for the Skill and the docs links pass; typecheck and `git diff --check` are clean; the full suite runs in CI. Output does not change: `triage.mjs options`, text and `--json`, for the 12 test sheets as they are and set to Windows and to Linux, every need of each modality alone and all together, both uses (personal and company) and both answers to the EU, UK and South Korea question, on all four stacks (5,184 outputs), before and after: no output differs; only the 3D stack page gains its line. A check of every 3D card from that set, on the full stack and with TRELLIS.2 taken out (1,152 cards), against the unchanged gate: each pick passes with exactly the route the card prints for it or none, each way shown as another way passes with its printed route, and each is refused with no route except the compile way (12 cards, the known asymmetry above). With TRELLIS.2 taken out, on Windows the no-compile way is the pick (route `triposg-mc` printed) and the compile way the other way (route `triposg`); on the Linux test sheets, which have no compiler or CUDA toolkit, the no-compile way is offered alone, as before.
  - **Review:** a read-only pass on Copilot at its medium tier, a host that built none of this version (Codex and Cline were at their 5-hour limits), found no problem in the gate, the validation or the docs, and one gap: on Windows, where the compile way fits and the no-compile way does not, the rebuilt card would show no TripoSG way. Fixed (the static card is kept, see above), with a case that fails on the code before; the orchestrator's read then made the rule exact (same model's way offered alone), with one more such case; Antigravity built the fix, the lead read it and ran the checks again. The counts above are after the fix, with creative-tech-triage at 81.
- **2026-12-11. Z-Image Turbo as a ComfyUI image entry (Team NODE).** Base: `plan-053/comfy-image-format-2` (PR #368) at `42b058ec`, then at `60f950b0` (with `dev` at `030717fc`, MoGe #366) merged in. Catalogue, code, reference and test slice; the pin is `candidate`; nothing was downloaded, installed, converted or run.
  - **Listing reads, 2026-12-11** (nothing saved):
    - Comfy-Org/Z-Image-Turbo through the Hub API: revision `6fc90a3b1b653e935a0d175e260736de25b84df5`, ungated, card licence apache-2.0, base model Tongyi-MAI/Z-Image-Turbo. Sizes and SHA-256 as in Team SCOUT's study and as the existing VAE pin. The repository was renamed: `Comfy-Org/z_image_turbo` redirects to it, and the templates' download links still use the old name.
    - Packages: `split_files/diffusion_models/z_image_turbo_int8_convrot.safetensors` (6,201,001,296 bytes) and `…_bf16.safetensors` (12,309,866,400), each with `split_files/text_encoders/qwen_3_4b.safetensors` (8,044,982,048) and `split_files/vae/ae.safetensors` (335,304,388). There is no fp16 diffusion file. The nvfp4 file (4,509,509,600) is refused by the format today; the int8 file is the pick anyway. The fp8_mixed and fp4_mixed encoders and the distill-patch LoRA are not used.
    - **The encoder (bf16) and VAE (fp32) precisions are inferred from the file sizes, not read from the files.** The Hub API's model info gives no dtype, and a ranged header read is a download, which needs the maintainer's word. The pilot settles it.
    - Tongyi-MAI/Z-Image-Turbo at `f332072aa78be7aecdf3ee76d5c247082da564a6`: ungated, apache-2.0.
    - Comfy-Org/workflow_templates at `9c8a4c6118b70478780197f17be9685503c6d5c5`, MIT: `templates/image_z_image_turbo_int8.json` (28,646 bytes, sha256 `50627ccb…de48`) and `templates/image_z_image_turbo.json` (27,411 bytes, sha256 `64d8b089…7280`). Core nodes, a MarkdownNote and one subgraph; `index.json` says 0.11.0 for both. Each template was read twice, unsaved: once for its checksum, once for its nodes and file names; both reads gave the same hash.
  - **The ComfyUI floor, from listings only:** the int8_convrot merges #15035 (`3d41e3ea`) and #15334 (`bbda8364`) are first in v0.30.0 and v0.31.0 (GitHub compare: v0.29.2 and v0.30.2 diverge, v0.31.0 is ahead); v0.31.0 requires comfy-kitchen 0.2.28. The floor is the later of v0.31.0 and 0.48.0, so `>=0.48.0`. The reason says that no release is shown to load this file until the pilot at 0.48.2 runs.
  - **`bestAt`** "Photorealistic images with Chinese and English text, in 8 steps" rests on three lines of the maker's card at `f332072a`: "**Photorealistic Quality**: **Z-Image-Turbo** delivers strong photorealistic image generation", "**Accurate Bilingual Text Rendering**: **Z-Image-Turbo** excels at accurately rendering complex Chinese and English text", and "with only **8 NFEs**". The maker's "fits comfortably within 16G VRAM consumer devices" is about the maker's own pipeline, not this package, and is not in the entry.
  - **What changed:**
    - `image.json`:
      - the stack's first `comfyui` runtime and a `routeOrder`, as the video stack has them: ComfyUI when preferred, then stable-diffusion.cpp ("Route without ComfyUI: stable-diffusion.cpp"), then mflux;
      - the entry `image.a.z-image-turbo.comfy`: `sameModelAs` the stable-diffusion.cpp entry, `installWhen: "never"`, both templates pinned, licence Apache-2.0 as on the stable-diffusion.cpp entry.
    - The configuration text says which package uses which template: the int8 template for the int8_convrot package, with its CLIPLoader set to `qwen_3_4b.safetensors` (the template names the fp8_mixed encoder, and the maintainer's precision order has no fp8 or mixed); the plain template for the bf16 package as it is.
    - Fit (heuristic, the format's rule, largest stage × 1.25 + 1 GiB): int8_convrot, the encoder stage, 7.49 GiB, gives 10.37 GiB; bf16, the diffusion stage, 11.46 GiB, gives 15.33 GiB.
    - `installWhen: "never"` (`lib.mjs`, `triage.mjs`, `fit-rules.md`): the card never asks to install ComfyUI for that entry; it is offered only where ComfyUI is found. It still requires `sameModelAs`.
    - `tested-pins.json`: file pins for the int8 and bf16 diffusion files, the encoder and, under the new entry, the VAE (the pin test wants a pin per entry for a shared file), plus the workflow commit. 330 pins.
    - `asking.md` step 2: "pass them the same `--sheet` the options were built from, since they check the route against it." **A gap the texts already had:** fetch needed the sheet on three routes (ComfyUI, LTX on stable-diffusion.cpp, the Python tier) and no text said so. This slice makes it more likely to be hit, because every image stable-diffusion.cpp entry with a ComfyUI sibling is now behind the route gate.
  - **The orchestrator's rulings** on the lead's three questions after the first build:
    1. Without a found ComfyUI the card must not turn option A into "needs a step: install ComfyUI": stable-diffusion.cpp runs the same model with no step, so there is nothing to pay for the install. Hence `installWhen: "never"`.
    2. The Intel Mac with ComfyUI found keeps its changed reason text, without a code change. Both reasons are true and nothing is offered either way.
    3. The fetch gate stays; the cases pass `--sheet`.
  - **The before/after proof** (the branch's code, the image stack of `60f950b0` against this branch's; 12 sheets × ComfyUI found 0.48.2, found 0.24 and absent × image, image-edit and both × personal and company × four region answers; 864 cards): **128 change**.
    - 96 are NVIDIA 12, 16 and 24 GB with ComfyUI found (at 0.24 with the update step), where the default moves to the ComfyUI entry and stable-diffusion.cpp becomes the second way.
    - 32 are **the Intel Mac with ComfyUI found, the one change outside NVIDIA**: the card stays "not suitable", its reason reads "(no ComfyUI image route on a Mac yet)" instead of "(no runtime build)", and its notes gain one skip line (`CI-S6`).
    - All Apple silicon cards (0 of 216) and every card where ComfyUI is not found (0 of 216) are byte-identical.
    - Before `installWhen: "never"`, 48 more cards changed (install preferred on NVIDIA 12 GB and up); they are back to 0.
  - **The cases** changed for the fetch gate. Each keeps its assertion:
    - `creative-tech-triage-hardening.cases.mjs`: `setup` passes a copy of the nvidia-24 sheet with ComfyUI not found to every fetch. "review 3 (7)" passes a recorded `route: stable-diffusion-cpp` without a sheet instead, because a sheet would move its run off the 5 GB figure it asserts.
    - `creative-tech-triage-image.cases.mjs`: the three D23 cases pass such a sheet. In "a repository outside the maker…" the branch-revision mutation moved from the VAE to the encoder, because the VAE path is now pinned at another revision by the ComfyUI entry and a branch VAE fails the stack's target-collision check first. "a rung below Q4…" now shows the gate refusal without a sheet and keeps its two Q4-floor refusals through a recorded route, since a sheet would move the fetcher to q6_k.
    - New: the gate refusal without `--sheet`, and a sheet with ComfyUI found refusing without the recorded route and passing with it.
    - Elsewhere: `CI-F8` and `CI-U1` (legacy parity) leave out ComfyUI entries, as their titles say. New `CI-V25` and `CI-S1` to `CI-S6`.
  - **Builder and review:**
    - Built by Antigravity (Orchestrator: gemini-4-neon-high planner, gemini-4-hydrogen-high executor: the entry, the pins, the first cases), then Cline (GLM-5.3: `installWhen: "never"`, the Intel Mac case, the fetch-gate cases). Antigravity could run no check; Cline timed out after its edits.
    - The lead: the VAE pin under the new entry, the regenerated page and pins table, the asking.md clause the orchestrator approved word for word, both merges, every check.
    - Reviewed read-only by Copilot (Fusion standard, mai-code-2-flash), which found no defect. Its three points were not taken:
      - the `>=0.48.0` floor is the orchestrator's ruling, and its reason does not claim loading was checked;
      - `CI-F8` covers non-ComfyUI entries by its title, and `CI-S4` covers the new entry's fit;
      - the pin format has no per-template hash field, and the template hashes are checked in image.json.
  - **Checks:** Node 24.18.0, by the lead on the final code:
    - `node --test` on all 22 creative-tech-triage case files, all passing (comfy-image 64, image 135, hardening 69, python-tier 435, the others as on dev);
    - `page --check` current for all four stacks; `tested-pins --check` ok (330 entries);
    - vitest skill-layout, docs-links, creative-tech-triage and tested-pins (188), all passing; typecheck clean;
    - the four shipped stacks validate with 0 errors.
  - **CI on PR #369 at `98d21eb6`: 2 of 16,999 tests failed, both caused by the new entry's `promptGuide`** to the generative-media-prompting card. Fixed in `0d10a2e6`:
    - `generative-media-prompting-skill.test.ts`, "card z-image-turbo names the stack entries that point at it": the card's "Stack entry" line now names `image.a.z-image-turbo.comfy` (ComfyUI, candidate, with its own files and revisions) next to the mflux entry. The orchestrator gave the wording.
    - `generative-media-prompting-checker.test.ts`, "finds the four Option A image entries on stable-diffusion.cpp": the filter leaves out `comfyui` entries as it leaves out mflux, because `check-params.mjs` checks stable-diffusion.cpp command lines and a ComfyUI entry has none. The expected four stay; `check-params.mjs` is unchanged.
    - Why it was missed: the slice ran only the creative-tech-triage tests. From now on a slice that changes a stack or adds a field that points into another Skill runs every test file that reads that stack or that Skill's references; here also `external-skill-catalog-variants.test.ts`. The two generative-media-prompting files (332) and that file (72) pass.
    - The card was read once for ComfyUI: its prompt and negative-prompt rules hold there (the template also runs at CFG 1 with a zeroed negative), but its flags, its sampler row (`euler`, flow shift `auto`) and the step-count note are stable-diffusion.cpp's; the int8 template runs `res_multistep` with shift 3. The card's line 5 now says so in one sentence, in the orchestrator's wording: the flags, the sampler row and the step note are stable-diffusion.cpp's, and a ComfyUI run keeps the sampler, shift, steps and CFG of its pinned workflow template; nothing else on the card changed.
  - **Follow-ups:**
    - the existing stable-diffusion.cpp entry and its pins keep the repository name `Comfy-Org/Z-Image-Turbo`, which is current; the templates' links use the old `z_image_turbo`, which redirects;
    - the pilot on the 16 GB machine needs the maintainer's own go-ahead.
  - **Unverified:** no run; the encoder and VAE precisions; whether ComfyUI 0.48.x loads the int8_convrot file.
- **2026-12-12. Code creation first on the triage card (Team PILOT).** Base: `dev` at `e8d92b6f` (#369 merged). Code, stack, reference and test slice; nothing was downloaded, installed or run beyond tests. The maintainer decided it over three rounds of questions in the orchestrator's session, starting from: "we already have 3djs option as a separated skill for the 3d creative agent. Our first tech suggestion should be code creation always with supported skills for the specialist agent." The last answer, "Yes, build it", approved the rule below.
  - **The rule.** It applies to sound, image, video and 3D. The letters A to D stay; only the recommended mark moves. The mark goes, in this order:
    1. to external Skills (C) when they cover every need;
    2. else to native coding (D) when it covers every need, also when option A would fit well;
    3. else to option A when it is a full good fit (unchanged), else to connected services (B) that cover every need;
    4. else to the existing fallback: B when connected services cover what A leaves, else an available A, else D; a D mark becomes B when B covers every need after its connect step.
  - **The realism exception.** When a photo, live-action footage, a realistic 3D model or finished music is asked, C and D do not count as covering, so steps 1 and 2 are skipped.
    - For image, video and sound the specialist passes `triage.mjs options --realism yes|no`; unsaid counts as no, and another value is a usage error.
    - 3D keeps its `3d-realistic` need, and `--realism` is refused there.
    - With `--realism yes` the notes gain one line saying that a realistic result was asked; nothing is added when it is no or unsaid, or in 3D.
    - The answer is not recorded in the project record, and no other script reads it.
    - The image-creation Skill, which calls the triage for photographs, always passes `--realism yes`.
  - **What changed:**
    - `triage.mjs`:
      - the mark block of `buildOptionsForStack` is the order above;
      - `buildOptions` and the CLI take `realism`;
      - the HELP text names `--realism`;
      - the constant `UNTESTED_A_TAKES_FALLBACK_MARK` holds the untested-fallback decision in one place.
    - `lib.mjs`: `validateStack` refuses a stack that still sets `codingFirst` ("codingFirst is gone: the coding-first order applies to every stack").
    - `stacks/3d.json`:
      - `codingFirst` is removed;
      - `3d.d.threejs` no longer lists `3d-realistic`;
      - the stack note that named the flag is reworded;
      - the page `stacks/3d.md` is regenerated.
    - Texts:
      - `asking.md`: the mark list, a realism paragraph, line 43, and the sound example, regenerated, where the mark moves from A to C. The example's ElevenLabs cost line was stale on dev and now reads as the script prints it.
      - `method.md`: the triage step.
      - `3d.md`: the `3d-realistic` row reads "A only", the mixed-brief bullet changes, and there is the TripoSR sentence.
      - `video.md`: lines 26, 139, 169 and 170.
      - `image-creation/references/local-rung.md`: `--realism yes`.
      - The triage's `SKILL.md` and `fit-rules.md` are unchanged.
  - **The orchestrator's rulings on the design note:**
    - **Q1, a 3D mixed brief with realism:** one fallback for all four areas. The partial A takes the mark, and its card says D makes the rest. This replaces the "partial D before partial A" row settled on 2026-11-30.
    - **Q2, realistic 3D alone with an untested pick:** option A takes the mark, with its untested note shown. This reverses the earlier position (TripoSR not recommended while untested, python-tier case "TripoSR torchmcubes heads-up …"). The maintainer decided it on 2026-12-12 ("TripoSR, with note"). The reason: Three.js no longer lists realistic 3D, and 3D has no connected service, so nothing else can do the request. From 3d.json it concerns TripoSR only, since TRELLIS.2 is tested and both TripoSG ways carry `markedWhileUntested`. Setting the constant to false gives that mark to D.
    - **Q3:** with footage asked on a computer where A is too slow, B takes the mark with its connect step.
    - **The ruling of 2026-12-04 on video.md line 26** ("Option A still carries the mark here") is kept word for word. The new rule narrows it to the footage case: without `--realism yes`, native coding covers both video needs and takes the mark.
  - **Cases.** Under the new rule 47 cases and the 3D page test failed with realism unsaid; each was changed, none dropped:
    - **Per-sheet tables and mark-only cases** (base 8, i.e. 6 tables plus the ask-user label and the text output; sound 6; video 15): only the expected mark changed.
    - **Rule cases** (base 5, sound 1, video 2, image 1, comfy-wan 1, plus its L2 case, which kept its point by moving under realism): they keep their old assertion under `--realism yes` and gain one assertion without it.
    - **Two cases now assert something new:**
      - Base "option B is recommended only for a need no A entry covers …" asserted D while B is unconnected. Under realism, D does not count and the after-connect line gives B, so that assertion now reads B and the title says so; without realism it still asserts D.
      - Makers "without the flag nothing changes" had nothing left to test once the flag was gone. Its five assertions moved: two into the first makers case (C, then D over a full good A); its partial-A row into the realism cases, where it now gives D without realism and B with a connection under realism.
    - **Makers "neither covers all, no C and D covers no need"** keeps testing "B for what A leaves". For that, its fixture's ElevenLabs entry covers only sfx, since a B that covers every need now takes step 3.
    - **The 3D D34 cases:**
      - cases 2 and 4 mark A, and their D card says what it covers;
      - case 5 without the connection marks A;
      - case 1 adds `3d-realistic` to D to show that realism still marks A.
    - **python-tier:** case 107 (TripoSR) is the one case that names `UNTESTED_A_TAKES_FALLBACK_MARK`. The TripoSG case's withheld half now asserts the fallback mark.
    - **New:**
      - makers +5: C and D over a full good A; realism with A and B; the D-to-B line under realism; `codingFirst` refused; realism no equal to unsaid, with the one note, on image, video and sound; `--realism` refused on 3D and for a bad value;
      - video +1: a CPU-only laptop with footage asked marks B even with the catalog installed.
  - **Proof:**
    - **The method:**
      - Cards before (`git archive e8d92b6f registry`) and after (this branch), built in-process with `--json`.
      - All 12 sheets, each as-is and as Windows and Linux where the sheet names an OS.
      - Every need alone, every pair, and all needs together.
      - Personal and company × region yes and no × realism unsaid, no and yes (3D: the need only).
      - The shipped catalog and none × nothing connected and every B server connected.
      - 57,312 runs, 0 errors either side.
    - **Moved marks:**
      - 3D: 360 of 2,016 (all D to A: briefs with a realistic model).
      - Image: 456 of 1,728 with realism unsaid (A to C 184, A to D 208, B to D 40, A to B 24); with realism yes, 180 of 1,728 against the old card.
      - Sound: 1,404 of 12,672 unsaid (A to C 648, A to D 648, B to D 108); 324 of 12,672 with realism yes.
      - Video: 1,040 of 4,032 unsaid (A to C 360, A to D 432, B to D 216, A to B 32); 788 of 4,032 with realism yes.
      - Realism no equals unsaid on every card.
    - **Nothing else changed.** Outside the mark there are 0 other card differences, except the 3D D card's coverage line. That line changed on 1,152 of 2,016 cards, exactly those that ask for `3d-realistic`; its time estimate shrinks with the covered needs.
    - **The note** is on every realism-yes card once, on no other card, and the other notes are unchanged.
  - **Who built what:**
    - The design note and the throwaway count: Team PILOT.
    - The build: Codex (GPT-6.2 Astra, high effort, WSL), in one run.
    - The lead's own edits: the mark list in asking.md reworded, the constant's comment and the TripoSR sentence in 3d.md given the maintainer's decision.
  - **Checks:**
    - all 22 creative-tech-triage case files pass (1,384);
    - `page --check` is current for all four stacks;
    - vitest on the 29 files that read the four stacks, the triage, image-creation and the other changed texts, with skill-layout and docs-links: 963 pass, 1 skipped;
    - typecheck clean; `diff --check` clean.
  - **Review:**
    - A read-only pass on Antigravity (Gemini Orchestrator, high), a host that built none of this, read commit `9d898ef1`. It found six problems, all fixed in the next commit:
      - video.md line 26 said native coding takes the mark without footage; with the catalog it is external Skills (C), and D only where the catalog is not installed;
      - video.md lines 139 and 170 said "mark A where it fits" for footage on a Mac; A fits only slowly there, so a connected service comes first, then A;
      - asking.md said the note shows whenever realism is asked; it shows only with `--realism yes`, never in 3D;
      - 3d.md, the 3d.json note and the 3D page said a mixed brief marks A; that holds where A fits, else native coding is marked;
      - the sound case "a connected ElevenLabs makes option B available without a step" and the comfy-h3 cases S3, B1, U7 and P1 no longer compared option A's mark, because C or D now comes first. The comfy-h3 cases did not fail, so the first count missed them. They now run with footage asked (`buildFor` defaults to `realism: 'yes'`, and the CLI check passes `--realism yes`), and S3 gains the no-realism mark (D without the catalog). The sound case keeps its assertion under `--realism yes` and gains C without it.
    - The lead's own search for the same gap found one more: the fastmetal case "2. unheld copy on apple-silicon-16" keeps its assertions and gains one: with footage asked, the untested FastMetal A takes the fallback mark, by `UNTESTED_A_TAKES_FALLBACK_MARK`. That entry is held in the shipped stack, so no shipped card shows it.
    - The reviewer could run no commands; its findings were checked by hand against the code, and the regenerated sound example in asking.md matches the script's output line for line.

- **2026-12-12. MOSS-Image SFT as a ComfyUI image and edit alternative (Team SCOUT).** Base commit `e8d92b6f` (PR #369).
  - The candidate entry offers one int8_convrot package on the recorded `moss-image-comfy` route. The existing stable-diffusion.cpp entry covers text to image. On NVIDIA with ComfyUI found, the new route also covers image edits. Static route choices now honor `installWhen: "never"`. The prompt card names both entries.
  - The four file paths, sizes and LFS SHA-256 values match the [pinned Hub tree](https://huggingface.co/api/models/Comfy-Org/MOSS-Image/tree/2929efe3cdd506c0a430bcfca70a9a8d805cc095?recursive=true). Small VAE precision (fp32) is inferred from size. Apache-2.0 covers the model and the package. Model bytes, loading and speed are unverified. The lead runs the pilot.
  - Both [pinned workflow graphs](https://github.com/Comfy-Org/workflow_templates/tree/9c8a4c6118b70478780197f17be9685503c6d5c5/templates) were hashed from their GitHub blobs. Text to image uses 25 steps, er_sde/simple, CFG 2.5 and 1024 × 1024. Editing uses 30 steps, euler/normal, CFG 4 and the input aspect ratio at one megapixel. Both use the int8_convrot encoder override. The edit graph loads the rank-64 bf16 LoRA at strength 1 with LoraLoaderModelOnly. The combined package marks the LoRA optional because generation can omit it. Fetch includes the file for editing.
  - Core model support first shipped in [v0.42.0 (#17095)](https://github.com/Comfy-Org/ComfyUI/releases/tag/v0.42.0) and edit LoRA support in [v0.43.0 (#17296)](https://github.com/Comfy-Org/ComfyUI/releases/tag/v0.43.0). The pinned template index specifies 0.44.0 for text to image and 0.43.0 for editing. This lane keeps its 0.48.0 floor pending a pilot on a lower release.
  - The encoder is the largest stage at 9.08 GiB, including when the edit LoRA loads alongside the diffusion model. The heuristic requires 12.35 GiB of VRAM, so the 16 GB sheet qualifies and the 12 and 8 GB sheets do not. Apple remains outside this lane under D7.
  - Left out on purpose: the Base checkpoint for fine-tuning, the personal-only Color & Depth Control template requiring MoGe 3 (a later slice), the bf16 checkpoint and encoder pair for larger cards, and the w4a8 encoder outside the lane's precision order.
  - **Pilot (Team SCOUT, 2026-12-12, on the maintainer's approval of downloads and tests):** ComfyUI 0.48.2 on Windows, a 16 GB NVIDIA card (RTX 5070 Ti) and 96 GiB of system memory. The four files were downloaded one after another into a temporary folder with `hf download` and moved into place only after their sizes and SHA-256 equalled the pins. This departs from the maintainer's aria2 rule: aria2 is not installed on this machine, and installing it was not part of the approval. The safetensors headers give the VAE as F32 and the edit LoRA as BF16. The model and the encoder are I8 with BF16 and F32 parts.
    - Text to image, the pinned template with the int8_convrot encoder: 17 s on a first run that loads the models, 11 s with them loaded (25 steps, 1024 × 1024). The image follows the prompt and spells the marquee word correctly.
    - Edit, the pinned edit template with its sample image: 20 s first run, 16 s loaded (30 steps). The coat change is made, and faces, berets and glasses are kept.
    - Peak card memory, as read by nvidia-smi every half second: about 15.4 GiB, including about 2 GiB in use before the run. Less system memory is not tested. The entry records one `nvidia-16gb` pilot and the measured speed.
  - **Who did what:** a Codex worker drafted the entry, the pins, the register rows, the pages and cases CI-M1 to CI-M5, then ran out of credits before writing its report. The lead read and judged every change and fixed two older tests that removed the stable-diffusion.cpp MOSS entry but left the new one pointing at it. The lead also broke the `routeAlternatives` line once: four cases failed, and the line was restored.
  - **Review (Antigravity, read-only), and what was taken:**
    - HIGH, taken: with ComfyUI found below the floor (or its version unread), the MOSS route was still offered, and its route record carries no update step. The route is now offered only where the found version meets `minComfyui` (CI-M6, red first).
    - LOW, taken: a route whose one entry covers both image needs printed its Best at text twice. It is now said once, and fit-rules says so (CI-M7, red first).
    - MEDIUM, taken: the prompt card still said MOSS has no image input and that editing is not covered. Those lines now separate the text-to-image templates from the edit template, and the edit template is cited as [S9].
    - MEDIUM, taken: `bestAt` claimed edits "with up to four references", which the pinned edit template does not show. It now says "instruction edits".
    - LOW, taken: a second register row for the same templates revision was folded into the existing row.
    - LOW, not taken: `fetch-stack` does not itself refuse an `installWhen: "never"` route when ComfyUI is absent. This is shared with Z-Image Turbo and left for the format owner.
  - **Not verified:** other cards (12 GB and below, other vendors), ComfyUI releases below 0.48.2, the bounding-box templates, and image quality beyond the two sample prompts.

- **2026-12-12. Qwen-Image 2.1 as a ComfyUI image and edit alternative (Team SCOUT).**
  - **Changed:** added `image.a.qwen-image-21.comfy` (`qwen_image_21_int8_convrot` package with `diffusion_models/qwen_image_2.1_int8_convrot.safetensors`, `text_encoders/qwen3vl_8b_int8_convrot.safetensors` and `vae/qwen_image_2.1_vae_bf16.safetensors` under `Comfy-Org/Qwen-Image-2.1` at `aacf31a6d48e707f352ecba714cee0680da3479b`, plus optional PE-T2I / PE-I2I `extras` naming their file paths under the Qwen Research License Agreement; pinned `templates/image_qwen_image_2_1_t2i.json` and `templates/image_qwen_image_2_1_image_edit.json` at `Comfy-Org/workflow_templates` `9c8a4c6118b70478780197f17be9685503c6d5c5`; `>=0.48.0` floor; Qwen Research License Agreement with `offerForCompany: true` plus `fileLicences` Apache License 2.0 for `text_encoders/qwen3vl_8b_int8_convrot.safetensors`, `installWhen: "never"`, `sameModelAs: "image.a.qwen-image-21"`) to `registry/skills/creative-tech-triage/references/stacks/image.json` and regenerated `registry/skills/creative-tech-triage/references/stacks/image.md`. Added three `hf-file` rows (`hf-image-qwen-image-2-1-comfy-int8-convrot`, `hf-image-qwen-image-2-1-comfy-qwen3vl-8b` with Apache-2.0 and the pinned `Qwen/Qwen3-VL-8B-Instruct` README URL, `hf-image-qwen-image-2-1-comfy-vae`) and appended the two template evidence lines to `z-image-turbo-comfy-workflow-templates` in `registry/tested-pins.json`, and regenerated `registry/tested-pins.md`. Updated `registry/skills/generative-media-prompting/references/models/qwen-image-21.md` to name `image.a.qwen-image-21.comfy` on the Stack entry line, cite both pinned templates (`[S9]` and `[S10]`), and record the ComfyUI prompt-enhancer and edit-size rules. Added tests `CI-Q1` to `CI-Q9` in `tests/skill-scripts/creative-tech-triage-comfy-image.cases.mjs`, updated `withoutComfyImage` (`e.runtime !== 'comfyui'`) there and updated `e.id !== QWEN` filters in `tests/skill-scripts/creative-tech-triage-image.cases.mjs` to exclude `e.sameModelAs === QWEN` as well.
  - **Checked and how:** all network reads (the Hub tree of `Comfy-Org/Qwen-Image-2.1` at `aacf31a6...`, the two GitHub workflow templates at `9c8a4c61...`, the tutorial URL `https://docs.comfy.org/tutorials/image/qwen/qwen-image-2-1`, and the `Qwen/Qwen3-VL-8B-Instruct` Hub card at `0c351dd0...`) were made by the lead on 2026-12-12. This branch merged `plan-053/moss-image-comfy` (PR #371), so `routeAlternatives` already enforces the `minComfyui` floor rule and all creative-tech-triage image, comfy-image, and fetch case files plus `triage.mjs page ... --check` and `tested-pins.mjs --check` pass.
  - **Left out on purpose:** the Turbo checkpoint (a later step), the bf16 model files, the w4a8 text encoder, and the background-removal and Fun ControlNet templates.
  - **Pilot (lead, 2026-12-12):** ComfyUI 0.48.2 on Windows, a 16 GB NVIDIA card (RTX 5070 Ti) and 96 GiB of system memory. The three package files were downloaded one after another with `hf download` (aria2 is not installed here) and moved into place only after their sizes and SHA-256 equalled the pins; the safetensors headers give the VAE as BF16. Both pinned templates ran with their prompt rewriters off, as they ship: the API form drops the rewriter branch and feeds the prompt straight to the encoder, which is what the templates do when the switch is off. Text to image at 1024 x 1024 and 25 steps took 10.1 s with the models loading (the files had just been hashed, so a load from a cold disk will be slower) and 7.6 s loaded. The edit of the template sample (896 x 1152, one reference) took 15.1 s on its first run and 10.5 s on the next. Peak card memory, read by nvidia-smi every half second, was about 15.3 GiB. Both images follow their prompts, and the edit kept the source aspect. The entry records one `nvidia-16gb` pilot and the measured speed; test CI-Q9 was red first.
  - **Not verified:** the prompt rewriters, native 2K output, more than one edit reference, cards below 16 GB, ComfyUI below 0.48.2, and quality beyond the two template samples.

- **2026-12-12. FLUX 3 klein as a ComfyUI image and edit alternative (Team SCOUT).**
  - Added the distilled model as `image.a.flux3-klein.comfy`, a gated, English-language candidate for generation and reference edits. Its one package contains the int8_convrot diffusion model and encoder plus the full FLUX.2 VAE. Added the prompt card, three file pins and both distilled template hashes. With ComfyUI present at or above 0.48.0, the route is an alternative. Core support first appeared in v0.41.0 (PR #17064).
  - The lead read the maker’s gated listing, card, licence and the two Comfy-Org templates on 2026-12-12. The worker compared the saved listing at `09192d1abae1e57e1a2fcbc5b701cd1d9e2abd51` against each pin, including the extra. The encoder matches RMBG-3.0 and the VAE matches the existing full FLUX.2 VAE pins in both size and SHA-256. The saved template bytes at `9c8a4c6118b70478780197f17be9685503c6d5c5` match both hashes (55,784 bytes for generation, 38,847 for editing). The lead checked the core nodes and `flux3` loader type on 0.48.2.
  - The FLUX Kommunity License v1.0 allows free non-commercial use. Its commercial grant covers outputs only for users below US$5,000,000 gross annualized revenue including affiliates. Production use of the model is limited to generating those outputs (§1(e), §2(a)). Qualifying Users must filter content or review every output before sharing it, and disclose AI use where legally required (§2(e)). Outputs may not train or improve a model with similar functions (§4(b)). The maker may revoke the licence at any time on notice (§8(b)). Distribution of weights requires the licence and attribution notice (§3). The format’s `revenueUse: "commercial"` displays the threshold with the full outputs-only condition. The maker card identifies the encoder and the optional upsampler as Apache-2.0. The VAE follows the existing Apache-2.0 ruling.
  - The stock templates select the w4a8 upsampler. That precision is outside the lane order of int8 / int8_convrot, then fp16, then bf16. Under D6, the int8_convrot upsampler is an optional extra, excluded from fetch and fit. Users can point the second loader at that file or supply the full caption directly (generation switch off, edit switch true).
  - A standalone ComfyUI image alternative may now use `installWhen: "never"` without a same-model peer. The package uses the existing maker-scoped download layout so its gated VAE and the MOSS copy have distinct targets. CI-F1 through CI-F6 were red before adding the entry and green afterward. The staged heuristic estimates 7.78 GiB on the 16, 12 and 8 GB NVIDIA sheets. The Apple route is hidden.
  - Left out on purpose were the bf16 and nvfp4 diffusion files, the bf16 encoder, all base-model files and workflows, and the w4a8 and bf16 upsamplers.
  - The separate BFL diffusers repository containing the encoder licence file was gated. Its gate was not accepted and its licence file was not read.
  - **Pilot (2026-12-12, by the lead, Team SCOUT):** ComfyUI 0.48.2 on Windows with a 16 GB NVIDIA card (RTX 5070 Ti) and 96 GiB of system memory; all three package files were verified against their pinned sizes and SHA-256 before use, and their safetensors headers confirm the VAE as F32 (`fp32`) and the diffusion model and text encoder as `F32/BF16/I8/U8` (`int8_convrot`). Both pinned distilled templates ran in API form with the prompt-upsampler branch removed (the templates name the w4a8 file) and sampler settings unchanged (16 steps, CFG 1, euler, simple): text to image at 1024 × 1024 took 5.0 s loading and 3.2 s loaded (peak about 11.1 GiB), and editing a 1360 × 768 single-reference image took 7.2 s and 6.6 s (peak about 12.1 GiB, 12,074 MiB as read by nvidia-smi). Both outputs were viewed by the lead and followed their prompts; the entry records one `nvidia-16gb` pilot and the measured speed (test `CI-K7` was red first, earlier FLUX cases were renamed from `CI-F1`–`CI-F6` to `CI-K1`–`CI-K6`, and the Qwen pilot case from `CI-Q9` to `CI-Q10`).
  - **Not verified:** the prompt upsampler (any precision), layout boxes, multi-reference edits, the base (non-distilled) model, cards below 16 GB, ComfyUI releases below 0.48.2, and output quality beyond the two piloted prompts.
