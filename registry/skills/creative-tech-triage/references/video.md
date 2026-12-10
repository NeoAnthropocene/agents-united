# Video: the fit rule, the licence card and the smoke test

The video stack is [stacks/video.json](stacks/video.json), readable as [stacks/video.md](stacks/video.md) (generated). Wan shares its [stable-diffusion.cpp](runtimes/stable-diffusion-cpp.md) pin with image. Wan needs: `text-to-video` (a clip from a text prompt) and `image-to-video` (a clip from a still image). The user reads them as "video from a text prompt" and "video from a still image". Every figure here is a starting heuristic, **unverified** until a pilot runs on the machine class (O9). The one exception is the capped ComfyUI runs, which are measured figures and carry their own label.

## The default set (D33)

| Need | Entry | Why |
|---|---|---|
| Video from a text prompt or a still image, on a large graphics card | Wan 2.2 A14B (T2V and I2V, two experts each) | Highest quality of the Wan family. Apache-2.0, ungated. |
| Both needs on a mid-size card or a Mac | Wan 2.2 TI2V 5B | One model does both needs. 720p at 24 fps. |
| The smallest cards | Wan 2.1 T2V 1.3B | Text to video only. 480p at 16 fps. |

Each Wan package is loaded in named slots: the diffusion model (`--diffusion-model`), for A14B the second expert (`--high-noise-diffusion-model`), the text encoder (`--t5xxl`) and the VAE (`--vae`). The two A14B experts run one after the other. HunyuanVideo 1.5 and the pi-H3 variant of MiniMax H3 are not in this stack; the MiniMax H3 base model is, as a ComfyUI entry (below).

## Wan 2.2 TI2V-5B in ComfyUI (8 GB and up)

Entry `video.a.wan22-ti2v-5b.comfy` runs `templates/video_wan2_2_5B_ti2v.json` at the maker's 1280x704, 121-frame, 24 fps size using three comfy-core files: `wan2.2_ti2v_5B_fp16.safetensors` (`Comfy-Org/Wan-2.2`), `umt5_xxl_fp8_e4m3fn_scaled.safetensors` (`Comfy-Org/Wan-2.1`), and the shared `wan2.2_vae.safetensors`. It decodes with the core `VAEDecodeTiled` node (tile_size 512, overlap 64, temporal_size 64, temporal_overlap 8, the node's defaults) in place of the template's `VAEDecode`; the capped runs below show why.

> "The Wan2.2 5B version should fit well on 8GB vram with the ComfyUI native offloading." — [Comfy-Org Wan 2.2 tutorial](https://docs.comfy.org/tutorials/video/wan/wan2_2) (read 2026-12-03)

- **Fit.** The minimum is 8 GiB of NVIDIA memory, from the sentence above. The 16 GiB recommendation is ours, not sourced. System memory must hold the three files × 1.1 + 4 GiB, about 22.6 GiB, on every card: the files total 16.90 GiB, more than a 16 GB card holds. So 32 GB machines qualify, and 16 GB machines keep today's result.
- **When it is the default way.**
  - With ComfyUI found, it is the default wherever stable-diffusion.cpp would pick the same 5B, a later entry or nothing. A card that fits Wan 2.2 A14B (24 GB) keeps the A14B.
  - Without ComfyUI, it is the default only where stable-diffusion.cpp would run the 5B below the maker's size (8 GB cards). Then the ComfyUI install step is shown, and stable-diffusion.cpp at 832x480 is the "Route without an install". A 12 GB card without ComfyUI keeps stable-diffusion.cpp at the maker's size.
- **Version floor.** The template's nodes are stamped with ComfyUI 0.3.45. That is recorded as the floor; no older core was checked.
- **Status:** **not yet tested by us** on a real 8 GB card. Option A still carries the mark here, by the maintainer's ruling of 2026-12-04.
- **Capped runs, 2026-12-04:** measured on a 16 GB card held to an 8 GB budget, not run on a real 8 GB card.
  - **Setup:**
    - ComfyUI at `5f0c464` with the default loader (DynamicVRAM, comfy-aimdo 0.6.0);
    - `--vram-headroom 8` as the stand-in cap on a 16,375 MiB RTX 4080 SUPER;
    - this template at 1280x704, 121 frames, 24 fps and 20 steps.
  - **With the template's untiled `VAEDecode`:** one run. Sampling stayed within the budget, but the decode alone took about 11.6 GiB in the ComfyUI process.
  - **With the tiled decode above:** two runs.
    - The ComfyUI process stayed within 7.0 GiB above idle.
    - The whole card peaked at 6.81 to 6.83 GiB above idle, which is 8,320 and 8,336 MiB in total.
    - The tiled decode took at most 4.98 GiB in the ComfyUI process.
    - A clip took about 4 minutes 15 seconds.
  - **Shared GPU memory (an observation, not advice):** ComfyUI's pinned host memory shows in Windows as shared GPU memory. In our capped runs, the tiled run with pinned memory on showed up to 10,887 MiB of shared GPU memory. A control run with pinned memory switched off showed 330 MiB, against 52 MiB at idle. The step speed was the same, and the clip was byte-identical. So in these runs the shared figure was not a spill.
  - **Caveat:** for about one second, at the hand-off from the text encoder to the diffusion model, the whole card stood 128 to 144 MiB above 8,192 MiB, with 1.3 GiB of desktop use in that total. What a real 8 GB card does at that point is not verified.

## MiniMax H3 (base) in ComfyUI (16 GB and up, NVIDIA CUDA only)

Entry `video.a.minimax-h3.comfy` runs `templates/video_minimax_h3_t2v.json` or `templates/video_minimax_h3_i2v.json` (Comfy-Org/workflow_templates at `e7cd011d`, MIT) with every node comfy-core and no custom node pack. The template's defaults are kept: res_multistep with the simple scheduler, BasicGuider, 20 steps, 124 frames at 24 fps (frames follow the rule 17n+5 here, not Wan's 4n+1), 864x480 by default. The triage shows the template's own clip, 864x480 (0.4 MP), and that is the only size the fit counts. 1344x768 (the official 768p size) is a setting the user changes in the template; the stack lists it second, for information only, and the fit does not read it. The five files come from `Comfy-Org/MiniMax-H3` at one pinned revision: the INT8 ConvRot diffusion model, the NVFP4 text encoder, the INT8 video VAE, the FP32 audio VAE and the optional turbo LoRA.

- **Status: one pilot on a 16 GB card (`pilots`: `nvidia-16gb`, 2026-12-10).** Wan 2.2 stays the default (D33): this entry is only ever shown as the alternative "Another model for video: MiniMax H3, one pilot on a 16 GB card" beside the default, never as the pick, and it does not change the mark or how an old record is fetched. Its pins stay `candidate`. It keeps `untested: true` on purpose: that flag is what shows the fit note, with the run figures and their limits, on the card, so here it does not mean "never run". The pilot covers the class `nvidia-16gb` only, whatever the computer's system memory: the pilot machine had 96 GiB (about 103 GB), and less is not tested. A 24 GB card is still "unverified on nvidia-24gb". Where it does not fit or the region rule hides it, it is left out without a note, except that the USA question is asked as the Region bullet says.
- **Runs, 2026-12-07 and 2026-12-10:** measured on one machine, one run each. Not run on any other card.
  - **Setup:** a 16 GB NVIDIA card (16,376 MiB) with 96 GiB (about 103 GB) of system memory, Windows 11, ComfyUI 0.47.0 with its default loader (DynamicVRAM), custom and partner nodes off, the text-to-video template at `e7cd011d` with the five files of the package above, its own prompt changed to one test prompt, the seed and every other setting as shipped.
  - **864x480 (the template's size), 20 steps, LoRA off:** 340.5 s from queue to clip. The card peaked at 15,533 MiB; the ComfyUI process's working set peaked at 42,845 MiB.
  - **1344x768 (the official 768p size, set with the template's resolution selector, megapixels setting 0.98), 20 steps, LoRA off:** 630 s. The card peaked at 15,545 MiB; the working set at 43,917 MiB.
  - **1344x768, the "Enable Lightning LoRA" switch on, 8 steps:** 453 s. Sampled card peak 15,517 MiB at 5-second samples, with one outside reading of 15,528 MiB; working set 43,904 MiB. Each step took the same time as without the LoRA (about 25.5 s), so the LoRA saved time; the measured card and memory peaks were similar to the run without it. It also changed the picture: the same prompt and seed gave a different scene, so it is not the same clip sooner.
  - **Clips:** usable, with these defects. Hands: an over-long or raised finger in the close-up, and clay-coated fingers that merge with the clay. The prompted cut came at 2.917 s instead of 3.000 s at 1344x768, and the close-up had no window light. At 864x480 the vase changed shape across the cut, it did not rise, and the face was cut off by the frame. The maintainer listened to the two clips without the LoRA and found the sound usable; the LoRA clip's sound was measured only (-12.1 LUFS).
  - **Not tested:** any other card, a card below 16 GB, less system memory (the rule asks for 47.06 GiB), image to video, the 4-step turbo LoRA, and a second run of any case.
- **Fit.** The minimum is 16 GiB of NVIDIA memory and the recommended size is 24 GiB; both are ours, not sourced. The Comfy documentation lists builds by file size ([MiniMax H3 page](https://docs.comfy.org/tutorials/video/minimax/minimax-h3)) but names no card for this build. The recommendation is to be revisited: the runs above fitted the template's clip on a 16 GB card with 96 GiB (about 103 GB) of system memory, which is one machine. System memory must hold all the files × 1.1 + 4 GiB, about 47.06 GiB, so a 16 GB card with 32 GB of system memory is refused by the memory rule and one with 64 GB is not. Mac, AMD and CPU-only machines are refused: the lane needs NVIDIA CUDA.
- **The optional LoRA.** `minimax_h3_fl2v_turbo_8step_v1.0_comfyui_bf16.safetensors` is downloaded with the package, so the download, memory and disk rules count it: five files, 42,030,035,159 bytes (39.14 GiB), disk × 1.2. "Optional" means the workflow runs without it. The template ships with its "Enable Lightning LoRA" switch off and 20 steps; switching it on gives 8 steps. In our one run at 1344x768 that took 453 s against 630 s, with a similar card peak, and gave a usable clip of a different scene. The file is pinned from the Comfy-Org copy; its SHA-256 equals the maker's copy (`lightx2v/Minimax-h3-Turbo`).
- **Version floor.** ComfyUI 0.36.0 or newer, a floor that is ours: the Comfy documentation gives 0.30.0 or newer for the base templates and says the int8 video VAE decodes about 2x faster on 0.36.0 or newer. No stated floor for the int8 VAE was found.
- **Region.** The licence does not grant use in the EU, the UK, the Republic of Korea or the USA, so the entry is hidden for projects made there. It is hidden when the first region answer is yes for the EU, the UK or Korea, and when the USA answer is yes. With the USA answer unknown, the triage asks the USA question when the entry would otherwise be shown (it fits and the EU/UK/Korea answer is no): yes keeps it hidden, and no shows it. It is only ever an alternative, never the pick.
- **Licence.** MiniMax H3 Community License Agreement. Commercial use is conditional: a yearly revenue above 20 million USD needs a separate prior written authorisation from MiniMax (licence IV.1), which is not a paid licence. The credit line "MiniMax H3" is shown (IV.2). Downstream users must be bound to terms at least as protective (V.2); outputs must not be used to train other AI models (V.3); machine-generated content must be disclosed when published (acceptable use policy 12). [Pinned licence](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/12253298adb81e36757eabebb81d2ba1c0cc70cc/LICENSE), read 2026-12-06.
- **Sizes and hashes** come from the owners' Hugging Face listings (API tree, `lfs.oid`), read 2026-12-06; nothing was downloaded.

## LTX-2.5 (ComfyUI)

For `video-with-audio`, use the pinned native Text-to-Video or Image-to-Video template with prompt enhancement off. Both graphs use ComfyUI core nodes and built-in Markdown notes. No custom node pack is required. Register the project's `media/models/video` as an extra model path after approval. Keep the generated soundtrack as source material for the Sound Designer. [Maker's integration guide](https://docs.ltx.io/open-source-model/integration-tools/comfy-ui) and [pinned templates](https://github.com/Comfy-Org/workflow_templates/tree/e7cd011d4ded3411c2f481200544f0be6fdc962e/templates), read 2026-12-01.

Use a found ComfyUI install (sheet tool or read-only probe), or show the install step and ask separately: `Install the current ComfyUI release from Comfy-Org/ComfyUI (GPL-3.0).` On Windows the Desktop build is that release. ComfyUI core is unpinned (`comfyui-core`); workflow templates and model files stay pinned. No minimum ComfyUI version floor is recorded for LTX-2.5 yet because neither this card nor the pinned workflow templates states one (unverified); when a ComfyUI video entry sets a version floor, an older or unreadable installed ComfyUI gets an `update ComfyUI` step with the reason. This lane requires NVIDIA CUDA and excludes Mac, AMD and CPU-only systems. **Fit heuristic, unverified:** 24 GiB VRAM recommended. From 16 GiB up to 24 GiB, enable offloading and budget system RAM at 1.1 times the sum of the files plus 4 GiB (about 44.68 GiB here). Below 16 GiB the lane is unavailable. The five-file download budget is about 39.71 GB, a heuristic that triggers the separate go-ahead above 20 GB. [Fit research, section 6](https://github.com/NeoAnthropocene/agents-united/blob/823db53d8e6f227d9ee596b51cefaee1f22bfc63/docs/research/2026-11-skill-gap/video-stack-research.md) and [pinned listing](https://huggingface.co/Lightricks/LTX-2.5/tree/69ecadd4932572caf956135d41cbcdbd697aa442), read 2026-12-01.

Both LTX routes require acceptance of the LTX-2.x Community License Agreement. Commercial use at or above USD 10,000,000 in annual revenue requires a paid licence, counting entities under common control. The maker's card names the licence and links to `main`. The catalog pins the licence text at `c3a7efb18256cba2d76cc32f5b47811d7c9ad642`. [Pinned licence, sections 1.6 and 2.1–2.2](https://raw.githubusercontent.com/Lightricks/LTX-2/c3a7efb18256cba2d76cc32f5b47811d7c9ad642/LICENSE-2_x), read 2026-12-01.

When you click “Agree and Access”, Hugging Face shares your contact details with Lightricks. Lightricks says it may “process and use them for marketing and targeted ads”. You can opt out at any time as described in section 4(i) of its privacy policy. Show this notice before asking the user to agree on the maker's page and type `hf auth login` in their own terminal. Record only the sign-in answer. [Pinned model card](https://huggingface.co/Lightricks/LTX-2.5/blob/69ecadd4932572caf956135d41cbcdbd697aa442/README.md), read anonymously 2026-12-02. [Hugging Face access](hf-access.md).

**Bounded smoke test, unverified and not run.** After consent and file verification, use a fitting NVIDIA machine. Queue one hand clap in the T2V template at its fixed five-second default. Use its smallest supported landscape preset, keep the prompt enhancer off, and save under `media/specs/`. State the class estimate before queuing. Stop if progress projects more than twice that estimate or at the existing 20-minute video cap, whichever comes first. Check visible motion, audible impact and synchronisation, record elapsed time and peak memory if available, then stop. [Pinned T2V settings](https://github.com/Comfy-Org/workflow_templates/blob/e7cd011d4ded3411c2f481200544f0be6fdc962e/templates/video_ltx2_5_t2v.json) and [video timing heuristics, section 7](https://github.com/NeoAnthropocene/agents-united/blob/823db53d8e6f227d9ee596b51cefaee1f22bfc63/docs/research/2026-11-skill-gap/video-stack-research.md), read 2026-12-01.

## LTX-2.5 in stable-diffusion.cpp (experimental)

For synced sound, prefer a found ComfyUI. Without it, try the sd.cpp route before offering a ComfyUI install. At the pinned commit (`0d71f963af9c94941f4a67e8ea145935651dd756`), the loader detects `VERSION_LTXAV` and registers its video runner. The stack uses the `dev` checkpoint rather than `distilled`, following the pinned guide's LTX-2.5 single-stage `dev` recipe (`-M vid_gen`, `--cfg-scale 3.0`, `--sampling-method euler`, `--video-frames 121`, `--fps 24`, `--offload-to-cpu`, `-o ...webm`). Four files are loaded at inference: the `dev` GGUF transformer (`--diffusion-model`), the locally quantized LTX-specific Gemma 4 12B encoder with bundled projection (`--llm ...gemma4-12b-with-proj-ltx-2.5-Q8_0.gguf`, no separate `--embeddings-connectors`), the convolutional video VAE (`--vae ...ltx-2.5-video-vae-conv-bf16.safetensors`), and the audio VAE (`--audio-vae ...ltx-2.5-audio-vae-bf16.safetensors`). [Loader, lines 582–589](https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/src/model_loader.cpp), [runner, lines 19–25 and 33–44](https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/src/model/integrations/ltxav.cpp) and [model guide](https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/docs/models/ltx2.md).

**Guide limits (pinned commit):**
- Google's stock Gemma 4 is not a substitute for `gemma4-12b-with-proj-ltx-2.5-bf16.safetensors` (projection is bundled in).
- The convolutional video VAE (`ltx-2.5-video-vae-conv-bf16.safetensors`) is required; the default diffusion decoder (`ltx-2.5-video-vae-bf16.safetensors`) is not implemented.
- The duration head (`--auto-duration`) is not implemented; always pass `--video-frames` explicitly.

**Local text encoder conversion (one-time, separate go-ahead).** The pinned Unsloth listing provides the text encoder only in BF16 (`26,263,858,182` bytes). `fetch-stack.mjs --dry-run` prints the conversion plan. A real run downloads the model files with their own approvals; only with `encoderConversionApproved: true` and the pinned runtime build available does it run the conversion once with that build's `sd-cli` (no fetched conversion code runs):

```text
sd-cli -M convert -m media/models/video/unsloth/LTX-2.5-GGUF/text_encoders/gemma4-12b-with-proj-ltx-2.5-bf16.safetensors --type q8_0 -o media/models/video/unsloth/LTX-2.5-GGUF/text_encoders/gemma4-12b-with-proj-ltx-2.5-Q8_0.gguf
```

The pinned `docs/models/ltx2.md` documents only `--type q8_0` for this LTX-2.5 text encoder conversion, so only `q8_0` is offered here. After the first successful conversion, its path, byte count, SHA-256 and conversion time are recorded in `manifest.json`; the output is not pinned.

**Rungs, Unsloth quality claims, and D26 floor.** Four transformer rungs are pinned from the ungated `unsloth/LTX-2.5-GGUF` listing (sharing the BF16 encoder and VAEs). Below are the metrics reported on Unsloth's model card as **Unsloth's claim** (averaged vs BF16, unverified here; [Unsloth model card](https://huggingface.co/unsloth/LTX-2.5-GGUF/blob/ac3c540c6025903784336e99b2dc179385c4c3b7/README.md)):

| Rung | Size (GB) | LPIPS (lower better) | PSNR dB (higher better) | Status |
|---|---|---|---|---|
| `Q8_0` | 22.78 | 0.169 | 23.4 | Offered |
| `Q6_K` | 17.81 | 0.180 | 21.2 | Offered |
| `Q5_K_M` | 15.63 | 0.208 | 20.1 | Offered |
| `UD-Q4_K_XL` | 14.00 | 0.183 | 21.4 | Offered (Unsloth's claimed recommendation for most cards) |
| `UD-Q3_K_XL` / `Q3_K_M` / `UD-Q2_K_XL` (9.50 GB) / `Q2_K` | — | `UD-Q2_K_XL`: 0.354 | `UD-Q2_K_XL`: 16.6 | **not offered: below D26's Q4 floor** (Unsloth recommends `UD-Q2_K_XL` for small cards as Unsloth's claim) |

`Q4_K_M` is not offered: it needs the same card memory as `UD-Q4_K_XL`, while Unsloth's own table rates it near Q2 quality.

Both routes follow the maker's sign-in and licence step above. The guide includes Windows and Linux/macOS examples. `--offload-to-cpu` is passed on every platform, including Mac examples; it gains nothing in unified memory. This route covers NVIDIA and Apple silicon with Metal; AMD remains unverified and is excluded because the LTX guide gives no AMD-specific support. [Pinned Unsloth listing](https://huggingface.co/api/models/unsloth/LTX-2.5-GGUF/tree/ac3c540c6025903784336e99b2dc179385c4c3b7?recursive=true), read 2026-12-02.

**Fit heuristic, unverified.** Before the first local encoder conversion is recorded, its staged size uses an assumed upper bound, not a measured size: `ceil(26,263,858,182 × 0.55) = 14,445,122,001` bytes (`13.45 GiB` / `14.45 GB`). The factor 0.55 is an assumption above Q8_0's `34/64` (`0.53125`) weight block ratio to allow for non-quantized tensors kept at 16/32 bits and GGUF metadata/alignment overhead; it is not measured. BF16 stays on disk during inference. With `--offload-to-cpu`, the card holds `largest staged GiB × 1.25 + activation allowance` (`3 GiB` at 480p, `5 GiB` at 720p) and system RAM holds `sum staged GiB × 1.1 + 4 GiB`:

The card sizes below are the nominal fixture sizes in GiB. A retail "24 GB" card is 22.35 GiB, so it does not reach the 23.x GiB rows.

| Rung | 480p VRAM (GiB) | 720p VRAM (GiB) | System RAM (GiB) | Qualifies on 64 GiB RAM | Qualifies on 32 GiB RAM |
|---|---|---|---|---|---|
| `Q8_0` | 29.52 | 31.52 | 44.00 | 32, 48 GiB (480p & 720p) | None |
| `Q6_K` | 23.73 | 25.73 | 38.90 | 24 GiB (480p only); 32, 48 GiB (480p & 720p) | None |
| `Q5_K_M` | 21.20 | 23.20 | 36.67 | 24, 32, 48 GiB (480p & 720p) | None |
| `UD-Q4_K_XL` | 19.82 | 21.82 | 35.01 GiB | 24, 32, 48 GiB (480p & 720p) | None |

8, 12, and 16 GiB VRAM cards do not qualify for any rung under this heuristic (even 480p needs `19.82 GiB` VRAM and `35.01 GiB` RAM). Upstream claim (unverified here): the maintainer reports that 16 GB VRAM may work with small quantizations, offloading and reduced frame size or length, calls 24 GB realistic and recommends 32 GB for more headroom, citing at least 32 GB system RAM and preferring 64 GB for offload; a user reported quality limits on longer clips.

**Run and bounded smoke recipe (D29, GPU or Mac only, unverified and not run).** Full `dev` run uses 1280 × 720, 121 frames at 24 fps with `--offload-to-cpu`. Bounded smoke test uses one 33-frame clip at 832 × 480 and 24 fps, capped at 20 minutes and written under `media/specs/`:

```text
sd-cli -M vid_gen --diffusion-model media/models/video/unsloth/LTX-2.5-GGUF/ltx-2.5-22b-dev-UD-Q4_K_XL.gguf --vae media/models/video/unsloth/LTX-2.5-GGUF/vae/ltx-2.5-video-vae-conv-bf16.safetensors --audio-vae media/models/video/unsloth/LTX-2.5-GGUF/vae/ltx-2.5-audio-vae-bf16.safetensors --llm media/models/video/unsloth/LTX-2.5-GGUF/text_encoders/gemma4-12b-with-proj-ltx-2.5-Q8_0.gguf -p "<one plain test prompt with sound>" --cfg-scale 3.0 --sampling-method euler -W 832 -H 480 --video-frames 33 --fps 24 --offload-to-cpu -o media/specs/smoke-ltx.webm
```

## Apple silicon: FastMetal (held)

On Apple silicon, option A follows a fixed runtime order: FastMetal first where it fits, then ComfyUI when it is already found, and then `stable-diffusion.cpp` (which is slow on a Mac). A later way is offered only as a recorded second way when an earlier runtime already covers the asked needs. Both FastMetal entries are currently held; see [the FastMetal runtime card](runtimes/fastmetal.md) for the pins, decoder rule, dependencies, and hold reason.

## The fit rule (a heuristic)

The video rule differs from the sound and image rules, because a clip's working memory grows with width × height × frames and can be larger than the model file.

- **Dedicated graphics card** (CUDA, ROCm or Vulkan): the **largest single file** × 1.25 + the activation allowance A (below) must fit the card's memory. For A14B that is one expert. System memory must hold the parked parts: the sum of all files × 1.1 + 4 GiB. Offload is always on (`--offload-to-cpu`), and `--vae-tiling` is added below 16 GB of card memory. The verdict is `fits-offload`.
- **Apple silicon** (Metal): the largest file × 1.25 + A must fit 65% of unified memory, and the sum of the files must fit memory − 4 GiB. Offload gains nothing in shared memory. The verdict is `fits-slow`, because stable-diffusion.cpp on Metal is slow for video. Until the MLX card of VID-3 exists, option C is the recommendation on a Mac.
- **Order.** Two passes over the entries in stack order (A14B, then the 5B, then the 1.3B), each with the highest rung that fits, never below Q4 (D26). Pass 1 tries each entry's first (largest) clip, but only for an entry that has more than one clip size; an entry with a single clip size (the 1.3B) is tried in pass 2. Pass 2 tries the smaller clips (and that single clip). So a 16 GB card gets the 5B at 720p rather than the A14B at 480p, and on 8 GB cards the 5B model at 832 × 480 (49 frames, below the maker's sizes, which the card says) is picked before the 1.3B model (33 frames): the 5B gives a longer clip from the newer model, which follows the research's pick (section 7 of `docs/research/2026-11-skill-gap/video-stack-research.md`: "wan22-5b.q4 at 480p, 2 to 3 s (or wan21-1.3b.f16 for speed)"). The pick says which clip size it fits.
- **Disk** and **setup** are as for image: files × 1.2 plus the build, and the download at 100 Mbit/s plus about 2 minutes. A file two picked sets share (same repository, revision and path, such as the A14B text encoder and VAE) is counted once.

### The activation allowance

| Clip | A (GiB) |
|---|---|
| 720p, about 5 s | 5 |
| 480p, about 5 s | 3 |
| 480p, up to 2 s | 2 |

**These figures are an estimate with no published source.** They come from section 6 of `docs/research/2026-11-skill-gap/video-stack-research.md`, which labels the rule an estimate to be tuned after the first smoke tests. The only measurement behind them is one claimed single run (the off-grid-ai benchmark): Wan 2.1 1.3B Q4 at 832 × 480 and 65 frames, everything on the card, peaked at **7.1 GiB** although its diffusion file is only 0.82 GB. Tune A after the first smoke tests and pilots.

Worked figures (GiB). A14B Q8_0: largest file 14.35, so 14.35 × 1.25 + 5 = 22.9 on the card, and 34.56 × 1.1 + 4 = 42.0 of system memory. TI2V 5B Q6_K at 832 × 480: 4.35 × 1.25 + 2 = 7.4 on the card, and 9.58 × 1.1 + 4 = 14.5 of system memory. So the heuristic predicts a fit for A14B at 720p on the 24 GiB fixture card with 64 GiB of system memory (a retail 24 GB card is 22.35 GiB, below the 22.9 GiB needed, so it is not a promise for every 24 GB card), and for the 5B model at 832 × 480 for about 2 s on an 8 GiB card. Neither is measured.

**The 8 GiB job is below the maker's sizes.** 832 × 480 is smaller than the sizes the maker of TI2V-5B supports (1280 × 704 and 704 × 1280): the maker's SUPPORTED_SIZES for ti2v-5B lists only those two and its README speaks of 720P, and only the stable-diffusion.cpp example uses 480 × 832. So quality at 832 × 480 may be lower, and it is unverified. The job and the pick stay, and option A says so in plain words wherever that job is offered (`makerSize: false` on the job in the stack). Team KEY's parameter checker (generative-media-prompting `check-params.mjs`, run by hand over every job of every Wan entry) raises no block for any job; its one warning is this same fact, `size-unusual` for 832x480 on TI2V-5B (outside the listed 1280x704 and 704x1280). TI2V-5B has no model card of its own: it is checked as `wan22-ti2v-5b` and prompted from a section of the A14B card.

The alternative is 1280 × 704 or 704 × 1280 with fewer frames. By the fit rule, no package at 1280 × 704 fits an 8 GiB card with the 720p allowance of 5 GiB: the smallest package, Q4_K_M, needs 3.40 × 1.25 + 5 = 9.26 GiB, more than 8 GiB, so no package at 1280 × 704 fits with the 720p allowance (Q5_K_M needs 9.83, Q6_K 10.43, Q8_0 12.04 and f16 16.64 GiB). A shorter clip needs a smaller allowance, and the table above has no figure for 720p under 5 s. If A is scaled from 5 GiB at 121 frames in proportion to the frame count, that figure is an extrapolation, not in the table, and probably a high one, because the table's own 480p figures grow more slowly than the frames (2 GiB at 49 frames, 3 GiB at 81). On that extrapolation Q4_K_M fits up to 89 frames (about 3.7 s at 24 fps: 3.40 × 1.25 + 3.68 = 7.93 of 8 GiB) and Q6_K up to 61 frames (about 2.5 s: 7.95 of 8 GiB). A 49-frame clip (about 2 s, A = 2.02) fits Q6_K at 7.45 GiB, with system memory 9.58 × 1.1 + 4 = 14.5 GiB. None of this is measured.

### The frame rate of each job

Every job carries its frame count and its frame rate (`fps`) in the stack. The rate is the maker's `sample_fps`: 16 for Wan 2.2 A14B (`wan/configs/shared_config.py`, Wan-Video/Wan2.2 at commit 1ea34ff48f87168174e12956e200b1d908b1c5ff), 24 for TI2V-5B (`wan/configs/wan_ti2v_5B.py`, same commit, which also sets `frame_num` 121), and 16 for Wan 2.1 1.3B (`wan/configs/shared_config.py`, Wan-Video/Wan2.1 at commit 9737cba9c1c3c4d04b33fcad41c111989865d315). stable-diffusion.cpp takes the count as `--video-frames` and the rate as `--fps`; its `--fps` default is 24, which is wrong for the 16 fps models, so the rate is always passed. The card says "49 frames at 24 fps" next to the clip size.

## Too slow for generated video

A computer with no graphics card, or with only integrated graphics (an Intel Mac included), is classed **too slow for generated video** by its type, before any entry is looked at. No fit is worked out and nothing is tried. A processor with shared memory is one to two orders of magnitude slower, and one user log shows a 19 GB VAE buffer for 33 frames without tiling. The estimate for the record is 1 to 3 hours for one 2-second 480p clip, and no CPU timing exists.

- Option A is **one line** (O1): "Not suitable on this computer: it is too slow for generated video without a graphics card or Apple silicon." It is kept, not hidden, and not repeated for each entry.
- A machine that has a dedicated graphics card but no usable driver or backend for the runtime gets its own one line instead (so does a card whose operating system has no build of the runtime): "Not suitable on this computer: the graphics card has no usable driver or backend for stable-diffusion.cpp (<backends checked>); generated video is too slow on the processor alone." Installing the driver is the fix.
- Option C is recommended: HyperFrames and the other video entries of the catalog. They run on any processor and are fully editable. Their limit, said plainly: **composed motion** (HTML, titles, motion graphics), not photoreal footage. Option D is the same kind of composed motion.
- On a Mac, stable-diffusion.cpp on Metal is slow for video, so C is recommended there until the MLX card of VID-3.

## The large-download go-ahead (O2)

A download above 20 GB needs its own go-ahead after the pick. For video the count is across runs: what the project already holds for video plus this run. The Wan 2.2 A14B sets (23 to 37 GB) need it alone. A 5B q8_0 set (12.9 GB) and then the 1.3B set with the Q8_0 encoder (9.1 GB) pass it together, because both hold the same Q8_0 text encoder (6.0 GB), which counts once: the project then holds about 15.95 GB. The 5B f16 set (17.45 GB) and then that 1.3B set make 20.54 GB, and are refused without the go-ahead. `fetch-stack.mjs` refuses before writing anything until `largeDownloadApproved` is recorded ([asking](asking.md)).

## The licence card

| Entry | Licence | Commercial use | Heads-up |
|---|---|---|---|
| Wan 2.2 A14B, T2V and I2V (Wan-AI) | Apache License 2.0 | yes | none |
| Wan 2.2 TI2V 5B (Wan-AI) | Apache License 2.0 | yes | none |
| Wan 2.1 T2V 1.3B (Wan-AI) | Apache License 2.0 | yes | none |
| stable-diffusion.cpp (leejet) | MIT | yes | The runtime's licence. The weights keep their own. |

The Wan models allow company use. The licence is shown and accepted first (D22) and recorded as in [image](image.md). A model whose licence forbids company use is skipped for company work and offered for personal work with "personal use only". A mirror does not change the licence. Wan files come from the ungated mirrors named in the stack (`QuantStack`, `city96`, `Comfy-Org`), pinned by revision, size and SHA-256, and never a pickle (D26).

## Prompting

Each Wan entry's `promptGuide` names the card to open before writing the prompt: `generative-media-prompting/references/models/wan22-a14b.md` for A14B and the 5B model (the 5B figures are in its table), and `wan21-1-3b.md` for the 1.3B model. They give the frame rule (4n + 1 frames), the size multiples and the sampler settings.

## The Wan smoke test (D29)

Video is smoke-tested **only on a graphics card or a Mac**, never on a processor. It is **written and bounded here, and not run** by this slice. It runs after the pick, the licence acceptance and a verified download, once per picked entry, with the smallest set that fits, from the project folder:

```text
sd-cli -M vid_gen --diffusion-model <diffusion file> [--high-noise-diffusion-model <second expert>] --t5xxl <text encoder file> --vae <vae file> [-i <input image>] -p "<one plain test prompt>" -W 832 -H 480 --video-frames 33 --fps <16 for A14B and the 1.3B model, 24 for the 5B model> --offload-to-cpu --vae-tiling --sampling-method euler <sampling flags: --cfg-scale 5.0 --flow-shift 5.0 for the 5B model; --steps 10 --high-noise-steps 8 --cfg-scale 3.5 --flow-shift 3.0 for A14B; --cfg-scale 6.0 --flow-shift 3.0 for the 1.3B model> -o media/specs/smoke-video
```

`-i <input image>` is added for image-to-video only (the flag the stack records as `init_image`; not checked against the Wan page, so unverified for the A14B I2V and 5B image input). The other flags are those of the pinned [Wan page](https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/docs/models/wan.md): `-M vid_gen` is required, and 832 × 480 and 33 frames are its example size. The page does not show the output file extension, so read the output name from the run and do not assume `.mp4` (unverified). The sampling flags differ by model:
- **The 5B model: `--cfg-scale 5.0 --flow-shift 5.0`.** These are the maker's guidance and shift ([`wan_ti2v_5B.py`, lines 33–35](https://raw.githubusercontent.com/Wan-Video/Wan2.2/1ea34ff48f87168174e12956e200b1d908b1c5ff/wan/configs/wan_ti2v_5B.py)), and 5.0 is also the runtime's own default shift for this model ([`wan.cpp`, lines 117–127](https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/src/model/integrations/wan.cpp)). The Wan page's 5B example uses `--cfg-scale 6.0 --flow-shift 3.0`. In our pilot that pair gave no usable clip in nine runs: lit at the top and near black below, or blown out with a bright prompt. The maker's pair gave a usable clip in four runs out of four (two seeds, two prompts, 832 × 480 and 1280 × 704), on one machine with a 16 GB card, the f16 files, 20 steps and euler. That is a heuristic, not a guarantee: the `q6_k` rung, a real 8 or 12 GB card and a 121-frame clip are untested.
- **A14B and the 1.3B model keep the Wan page's flags.** They differ from the maker's values and are unverified: we have not run them. The maker gives 40 steps, shift 12.0 and guidance 3.0 and 4.0 for A14B text-to-video ([`wan_t2v_A14B.py`, lines 34–37](https://raw.githubusercontent.com/Wan-Video/Wan2.2/1ea34ff48f87168174e12956e200b1d908b1c5ff/wan/configs/wan_t2v_A14B.py)), 40 steps, shift 5.0 and guidance 3.5 for image-to-video ([`wan_i2v_A14B.py`, lines 34–37](https://raw.githubusercontent.com/Wan-Video/Wan2.2/1ea34ff48f87168174e12956e200b1d908b1c5ff/wan/configs/wan_i2v_A14B.py)), and guidance 6 with a shift of 8 to 12 for the 1.3B model ([README, line 180](https://raw.githubusercontent.com/Wan-Video/Wan2.1/9737cba9c1c3c4d04b33fcad41c111989865d315/README.md)).

Bounds:
- One clip of 33 frames (about 2 s at 16 fps, 1.4 s at 24 fps) and no retry loop. The 5B model at 832 × 480 is below the maker's sizes, so a poor look there may be the size and not the rung.
- A time cap of **20 minutes**. State the estimate for the class before the run, and stop when the projected time is more than twice that estimate. The projection comes from the progress lines the runtime prints.
- Do not write to the user's own folders. The clip goes to `media/specs/`.
- Look at the clip: a black or noise clip means the rung or the build is wrong. Report it, and try one rung up only with the user's go-ahead. A clip lit at the top and near black below came from the sampling flags in our 5B pilot, not from the rung or the build: check the flags against the list above first.

Report the time, the peak memory if the system shows it, and whether the clip looks right. These are the first real figures for that machine class; until then every card says "unverified on <class>".
