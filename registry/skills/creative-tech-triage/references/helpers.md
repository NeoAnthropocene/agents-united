# Image helpers

Use this card for background removal or upscaling after choosing the image route. The [image stack](stacks/image.md#image-helpers) shows the current picks and holds. To print just the picks, run the read-only helper lookup.

```text
node "${CLAUDE_SKILL_DIR}/scripts/triage.mjs" helpers "${CLAUDE_SKILL_DIR}/references/stacks/image.json" --sheet <sheet.json>
```

## Background removal

The pick is BiRefNet. Reuse the existing [candidate weight pin](stacks/3d.md) for `ZhengPeng7/BiRefNet`, revision `e2bf8e4460fc8fa32bba5ea4d94b3233d367b0e4`, `model.safetensors` (444473596 bytes, SHA-256 `9ab37426bf4de0567af6b5d21b16151357149139362e6e8992021b8ce356a154`). The existing evidence is dated 2026-11-30 and records an ungated MIT listing. The README links to the project's code under the same account handle. This work reads the maker-source rule as allowing that account to count as the component maker's repository. This is a cut-out model recommendation. A standalone runner and smoke test are unverified.

RMBG-2.0 is never used. Its repository is gated, uses a non-MIT licence, and ships a pickle file. See the [3D runtime card](runtimes/trellis-cpp.md) for the existing source decision.

## Upscaling

### ComfyUI lane

The lookup uses the sheet's ComfyUI detection and graphics hardware. A found ComfyUI is the first lane; if it is found but no ComfyUI helper fits, no stable-diffusion.cpp fallback is shown. When ComfyUI is not found, the lookup offers stable-diffusion.cpp SeedVR2 where its pinned graphics build and memory fit. `--allow-comfyui-install` shows an install step only after the user agrees to see it: `Install the current ComfyUI release from Comfy-Org/ComfyUI (GPL-3.0).` ComfyUI core (`comfyanonymous/ComfyUI`, now `Comfy-Org/ComfyUI`) is exempt from version pinning as an unpinned exception (decided 2026-12-02) because it is highly active and tested on each commit and one pin cannot fit every custom node's needs; the accepted risk is that a core update may break a custom node. Custom nodes and model files stay pinned. Feature requirements are stated as version floors: built-in SeedVR2 requires ComfyUI version 0.28.0 or newer, and Kandinsky ImageSR 2.0 INT8 ConvRot requires ComfyUI version 0.47.0 or newer (for Comfy Kitchen version 0.2.42 or newer). The Kandinsky offer is a candidate since its pilot (see its card below): the lookup offers it in the ComfyUI lane when its ComfyUI floor is met and the NVIDIA card has 12 GB or more. The ComfyUI update step for Kandinsky shows only on cards that meet the 12 GiB floor; below it, Kandinsky is not listed and no update step names it. When the installed ComfyUI version cannot be read, Kandinsky is listed together with the update step, because compatibility is then unverified. The lookup prints the warning in its upscaling line (a `caution` field on the helper) and the page repeats it. Read 2026-12-10. When a found ComfyUI is older than a floor of an offered helper, or its installed version could not be read, the lookup prints an `update ComfyUI` step with the reason rather than failing silently. Desktop installers, runtime archives and general Python dependencies are outside the pin list. Read 2026-12-02. [Releases](https://github.com/Comfy-Org/ComfyUI/releases) · [Licence](https://github.com/Comfy-Org/ComfyUI/blob/master/LICENSE) · [Native SeedVR2 support](https://github.com/Comfy-Org/ComfyUI/pull/14424)

**SeedVR2.** The Comfy-Org card says “Repackaged model files for ComfyUI.” Its front matter says “license: apache-2.0” and lists `ByteDance-Seed/SeedVR2-3B` and `ByteDance-Seed/SeedVR2-7B` as its base models. Both originals also say Apache-2.0 and supply pickle checkpoints. Use the ungated Comfy-Org safetensors at revision `a31b4bb015e3c4c5e0f518cfbe071c808e3929ce`. Put the selected diffusion model and the shared VAE under `ComfyUI/models/`, keeping the listed subfolders. In ComfyUI use the built-in SeedVR2 workflow, which uses the regular diffusion and VAE loaders and the native SeedVR2 preprocessing, conditioning and postprocessing nodes. Read 2026-12-01. [Mirror card](https://huggingface.co/Comfy-Org/SeedVR2/blob/a31b4bb015e3c4c5e0f518cfbe071c808e3929ce/README.md) · [Original 3B](https://huggingface.co/ByteDance-Seed/SeedVR2-3B/tree/37255ff8cccfb01071b87f635a5948ca8d53117c) · [Original 7B](https://huggingface.co/ByteDance-Seed/SeedVR2-7B/tree/eb0c4281d41ba3767d4f14370f0e37e9e9180c16) · [Native workflow guide](https://github.com/Comfy-Org/docs/blob/main/tutorials/utility/seedvr2.mdx)

| Pick order | Pinned path |
|---|---|
| 7B FP16 | `diffusion_models/seedvr2_7b_fp16.safetensors` |
| 7B FP8 | `diffusion_models/seedvr2_7b_fp8_e4m3fn.safetensors` |
| 3B FP16 | `diffusion_models/seedvr2_3b_fp16.safetensors` |
| 3B INT8 ConvRot | `diffusion_models/seedvr2_3b_int8_convrot.safetensors` |
| Shared VAE | `vae/seedvr2_ema_vae_fp16.safetensors` |

The lookup takes the first SeedVR2 variant that fits. The image fit heuristic counts the selected model and VAE together, multiplies their size in GiB by 1.25, and adds 1 GiB. It uses dedicated VRAM with detected NVIDIA CUDA or AMD ROCm, or 65% of Apple silicon unified memory. The disk heuristic reserves 1.2 times the model and VAE sizes when free space is known. Installation space and running performance are unverified. These offers are for GPU or Apple silicon use.

**Kandinsky ImageSR 2.0 INT8 ConvRot.** The offer was held until one capped pilot passed on a 16 GB NVIDIA card in a fresh ComfyUI copy (maintainer's ruling, 2026-12-06). The pilot ran from 2026-12-07 to 2026-12-10 (see "What the pilot showed" below). On 2026-12-10 the maintainer ruled on all three points: quality "Good, with a warning", status from held to candidate, and 12 GB as the smallest card it is offered to. **Warning:** ImageSR invents detail it cannot know (a face from about 500 input pixels came out as a different face), so it is for making pictures look sharp, not for recovering what was really there; photos were not tested. Candidate means every fit, size and speed figure here is a heuristic until a pilot runs on such a card. The 12 GB floor is the maintainer's ruling of 2026-12-10, not a measurement on a 12 GB card, and no 12 GB card was run. It rests on three runs on one 16 GB card: peaks above idle of 8,803.9, 8,932 and 8,771 MiB (about 8.6 to 8.7 GiB) and whole-card peaks of 10,558 to 10,695 MiB, plus headroom. The maker's ungated MIT export pins `Kandinsky-ImageSR-2.0-INT8-ConvRot.safetensors` at revision `3d159c9842944eb509e954cc718c5ec83f88df15`. Its listed LFS SHA-256 agrees with the maker's SHA256SUMS. The repository and its `comfyui` folder each have an MIT licence. Read 2026-12-01. [Export](https://huggingface.co/kandinskylab/Kandinsky-ImageSR-2.0-INT8-ConvRot/tree/3d159c9842944eb509e954cc718c5ec83f88df15) · [Maker checksum](https://huggingface.co/kandinskylab/Kandinsky-ImageSR-2.0-INT8-ConvRot/blob/3d159c9842944eb509e954cc718c5ec83f88df15/SHA256SUMS) · [Node](https://github.com/kandinskylab/kandinsky-image-sr/blob/ef545de25a07f03b6dc2cc533b13ac73245fdb2d/comfyui/__init__.py) · [Folder licence](https://github.com/kandinskylab/kandinsky-image-sr/blob/ef545de25a07f03b6dc2cc533b13ac73245fdb2d/comfyui/LICENSE)

It runs only through a custom node: the maker's `comfyui` folder of `kandinskylab/kandinsky-image-sr`. It is a custom-node exception (the custom-node rule of 2026-12-04) that the maintainer ruled on 2026-12-06 on one condition: the pilot passes. It ran, and the exception stands. The Skill does not run the install steps below. The node and its Python package are pinned to the same commit, `ef545de25a07f03b6dc2cc533b13ac73245fdb2d`. Read 2026-12-06. [Package](https://github.com/kandinskylab/kandinsky-image-sr/tree/ef545de25a07f03b6dc2cc533b13ac73245fdb2d/src/kandinsky_image_sr) · [Package pyproject](https://github.com/kandinskylab/kandinsky-image-sr/blob/ef545de25a07f03b6dc2cc533b13ac73245fdb2d/pyproject.toml)

Install in this order, with ComfyUI's own Python. The pilot did not run these open-range commands: it installed the dependencies from a hash-locked list and the package with `--no-deps` (that list is not in this repository), so these commands are unverified. First see what would change, then run the same command without `--dry-run`, then copy the repository's `comfyui` folder from that same commit to `ComfyUI/custom_nodes/kandinsky-imagesr`.

```
python -m pip install --dry-run "kandinsky-image-sr[convrot] @ git+https://github.com/kandinskylab/kandinsky-image-sr.git@ef545de25a07f03b6dc2cc533b13ac73245fdb2d"
python -m pip install "kandinsky-image-sr[convrot] @ git+https://github.com/kandinskylab/kandinsky-image-sr.git@ef545de25a07f03b6dc2cc533b13ac73245fdb2d"
```

Do not use ComfyUI Manager or the node's own pyproject. The node's `comfyui/pyproject.toml` names the package as `kandinsky-image-sr @ git+https://github.com/kandinskylab/kandinsky-image-sr.git` with no commit, so it follows the main branch. The Registry versions 0.1.0 to 0.1.2 do not state their commit. [Node pyproject](https://github.com/kandinskylab/kandinsky-image-sr/blob/ef545de25a07f03b6dc2cc533b13ac73245fdb2d/comfyui/pyproject.toml)

The install runs pip in ComfyUI's Python with open dependency ranges (`transformers>=5.20,<6`, `diffusers>=0.41.0`, `huggingface-hub>=1.32,<2`, `accelerate>=0.31.0`, `torch>=2.6`, `comfy-kitchen>=0.2.42,<1`, and others). It can upgrade packages that ComfyUI and other nodes use. Read 2026-12-06.

The node's **model** field defaults to the Hugging Face id `kandinskylab/Kandinsky-ImageSR-2.0`. Left unchanged, it downloads that repository from its main branch, unpinned. That is why the model field must be the absolute path of the local four-file bundle below. Read 2026-12-06.

Built-in route in progress: ComfyUI pull request #18117 would load the maker's BF16, INT8 ConvRot and W4A8 ConvRot files with the built-in Load Diffusion Model. It was open and unmerged on 2026-12-06. If it merges, the offer would move to built-in nodes, and a pilot of that route would come first. [Pull request](https://github.com/Comfy-Org/ComfyUI/pull/18117)

Set the node's **model** field to the existing absolute path of a local bundle and **transformer_weights** to the absolute path of the pinned INT8 file. Use the following files from the maker's MIT base bundle revision `2b5a3acd2f42c87d9a5125c51cc15a47e21bffe2` and preserve their paths. The loader reads the transformer config and supplies a transformer built from the INT8 file to the pipeline. The base transformer's BF16 weight file (7,929,931,224 bytes in the maker's listing, not pinned here) is unnecessary in this path. All four base files are pinned. The three JSON files' SHA-256 values were computed from public bytes that matched the listed Git blob IDs and sizes. [Base bundle](https://huggingface.co/kandinskylab/Kandinsky-ImageSR-2.0/tree/2b5a3acd2f42c87d9a5125c51cc15a47e21bffe2) · [Quantized loader](https://github.com/kandinskylab/kandinsky-image-sr/blob/ef545de25a07f03b6dc2cc533b13ac73245fdb2d/src/kandinsky_image_sr/quantization.py)

- `model_index.json`
- `transformer/config.json`
- `vae/config.json`
- `vae/diffusion_pytorch_model.safetensors`

The node checks for CUDA with native bfloat16 support. Confirm native bfloat16 before using this offer. The lookup uses a floor of at least 12 GiB of NVIDIA CUDA VRAM (the maintainer's ruling of 2026-12-10, a heuristic) and counts the pinned model bundle in the image fit rule. The maker reports 7.43 GiB peak PyTorch allocation and a 2.78 s median warmed run for a 384 × 288 image at ×4 and Creativity 4 on an H100 with CUDA 12.8. Those are maker claims for that setup, unverified here. The pilot's card peak above idle (8,803.9, 8,932 and 8,771 MiB, below) is above 8 GiB, so an 8 GiB card is not shown to be enough; the 12 GiB floor is the maintainer's ruling, not a measurement on a 12 GB card, and no 12 GB card was run. [Maker benchmark](https://huggingface.co/kandinskylab/Kandinsky-ImageSR-2.0-INT8-ConvRot/blob/3d159c9842944eb509e954cc718c5ec83f88df15/README.md#h100-validation)

Kandinsky requires Comfy Kitchen version 0.2.42 or newer. The loader uses its quantized tensor layout and backend registry. The source tag `v0.2.42` is Apache-2.0, and the PyPI version and wheel listing are recorded as a candidate. ComfyUI tag `v0.47.0` (2026-12-01) is the first release whose `requirements.txt` provides Comfy Kitchen version 0.2.42, so Kandinsky is offered in the ComfyUI lane when ComfyUI version 0.47.0 or newer is present (or after installing the current ComfyUI release), and otherwise, on a card that meets the 12 GiB floor, the lookup shows an `update ComfyUI` step with this reason (below the floor Kandinsky is not listed and no step names it; with an unreadable version it is listed together with the step). The pilot copy at ComfyUI 0.47.0 ran with the package's own `transformers` 5.24.1 and `diffusers` 0.43.0, and `pip check` was clean (below). Read 2026-12-02 and 2026-12-10. [Comfy Kitchen licence](https://github.com/Comfy-Org/comfy-kitchen/blob/v0.2.42/LICENSE) · [PyPI wheel listing](https://pypi.org/project/comfy-kitchen/0.2.42/#files) · [ComfyUI requirements](https://github.com/Comfy-Org/ComfyUI/blob/v0.47.0/requirements.txt)

What the pilot showed (2026-12-07 to 2026-12-10, one 16 GB NVIDIA card, a fresh ComfyUI copy, the commit-pinned install above):

- The install changed only what the dry run listed: 13 packages were installed (the package, 10 new dependencies and two downgrades: `huggingface_hub` 2.6.0 to 1.33.0 and `transformers` 5.26.0 to 5.24.1), `pip check` clean. The pilot ran it from a hash-locked list and the package from the pinned commit with `--no-deps`; this card's commands are the open-range form and were not the ones run.
- ComfyUI booted with the node, listed 708 node classes including `LoadKandinskyImageSR` and `KandinskyImageSRUpscale`, and listened on 127.0.0.1 only.
- Three runs with the local files, offline settings and no Hub cache written. A 384 x 288 picture at x4 gave 1536 x 1152 in 11.39 s; a 768 x 576 picture at x4 gave 3072 x 2304 in 12.95 s; a 336 x 192 picture at x4 gave 1344 x 768 in 10.03 s. The card peak above idle was 8,803.9, 8,932 and 8,771 MiB (about 8.6 to 8.7 GiB); the whole-card peaks were 10,567, 10,695 and 10,558 MiB, with about 1,760 to 1,790 MiB already in use by the desktop; there was no out-of-memory error. Four times the pixels cost about 130 MiB more at the peak. That is runs on one card, not a rule.
- Pictures: two inputs were synthetic test pictures and one was a reduced frame of a generated video, not a camera photo. Fine rays and coarse checkers came back sharp. Detail already lost in the input was not recovered; it came back as invented detail, for example a 1 px checker became a diagonal weave, and a face about 20 px wide came back as a sharp face that was not the original's. On the video frame the output was sharper than the original and scored below plain bicubic on PSNR (25.72 against 28.16 dB). ImageSR invents detail it cannot know: a face from about 500 input pixels came out as a different face. It is for making pictures look sharp, not for recovering what was really there. How the node treats photos was not tested, and the maintainer's quality mark is "Good, with a warning" (2026-12-10).

**Not offered: Kandinsky 6.0 VSR 2.0.** The maker's video upscaler (`kandinsky6-sr`, repository `kandinskylab/kandinsky-video-sr`, pinned commit `45594943c2929538392ca3bf6272621b6dc7740c`) has no card, catalog entry or pin here. The Comfy Registry flagged its versions 0.1.0 and 0.1.1 (both created 2026-10-05) with the reason "policy-v0.5: insecure-deserialization", read 2026-12-07. Versions 0.1.2 to 0.1.4 carry the status Active, recorded as "Passed automated checks". At the pinned commit the loaders still call `torch.load` without `weights_only=True`: `algo/checkpoint.py:73` defaults `weights_only` to `False`, and `algo/latent_upscaler.py:131` passes `weights_only=False`. Two more calls (`components/video_kvae/cached_model.py:30` and `:100`) pass no argument and so depend on PyTorch's default, which is `weights_only=True` from PyTorch 2.6 on. The pack is looked at again when the maker fixes the loaders. [Registry versions](https://api.comfy.org/nodes/kandinsky6-sr/versions?include_status_reason=true&statuses=NodeVersionStatusFlagged&statuses=NodeVersionStatusActive) · [checkpoint.py](https://github.com/kandinskylab/kandinsky-video-sr/blob/45594943c2929538392ca3bf6272621b6dc7740c/comfyui/kandinsky6_vsr/runtime/core/algo/checkpoint.py#L73) · [latent_upscaler.py](https://github.com/kandinskylab/kandinsky-video-sr/blob/45594943c2929538392ca3bf6272621b6dc7740c/comfyui/kandinsky6_vsr/runtime/core/algo/latent_upscaler.py#L131)

### stable-diffusion.cpp lane

**SeedVR2.** Upstream says, “Support is experimental.” Source: `docs/models/seedvr2.md` at commit `0d71f963af9c94941f4a67e8ea145935651dd756`, read 2026-12-01. It describes image and video upscaling through DGL scripts; the video path processes frame windows. The DGL workflow was tested with 3B and 7B Sharp on Vulkan. That does not establish image quality or throughput on every backend. Nothing was run here.

Use `diffusion_models/seedvr2_3b_int8_convrot.safetensors` or `diffusion_models/seedvr2_7b_sharp_int8_convrot.safetensors`, with the shared `vae/seedvr2_ema_vae_fp16.safetensors`. The files are pinned to Comfy-Org/SeedVR2 revision `a31b4bb015e3c4c5e0f518cfbe071c808e3929ce`.

The helper lookup offers SeedVR2 through stable-diffusion.cpp when ComfyUI is not found and the pinned build and memory fit. It offers 3B INT8 ConvRot where it fits, and 7B Sharp INT8 only where its larger memory requirement fits. These fit figures are heuristics, not measurements. The fit rule counts the diffusion model and shared VAE together, multiplies their size by 1.25 and adds 1 GiB; known free disk must hold 1.2 times the files and the runtime build.

The documentation identifies Vulkan as tested, including Vulkan builds for AMD and NVIDIA. CUDA and ROCm are not named as tested, but either may be offered when a pinned graphics build matches the machine sheet and the fit rule allows it. The processor is never offered for SeedVR2 in this lane, even when system memory would fit. On Mac, stable-diffusion.cpp uses Metal, which the documentation does not support for SeedVR2; it is not offered here. Nothing in this entry claims that untested backends produce acceptable quality or throughput.

The smoke check is the upstream image example at [the pinned script path](https://github.com/leejet/stable-diffusion.cpp/blob/0d71f963af9c94941f4a67e8ea145935651dd756/docs/dgl/seedvr2/seedvr2-3b-image-upscale.dgl). The script itself is not included here. Run from the build directory:

**Windows (PowerShell)**

```powershell
.\bin\Release\sd-cli.exe -M dgl --script ..\docs\dgl\seedvr2\seedvr2-3b-image-upscale.dgl --check
```

**Linux**

```sh
./bin/sd-cli -M dgl --script ../docs/dgl/seedvr2/seedvr2-3b-image-upscale.dgl --check
```

The documentation says `--check` validates syntax and types without loading weights. The commands and all model/backend behavior are unverified here.

**Real-ESRGAN-ncnn-vulkan.** This upscaler is held pending archive hashes. [The owner release](https://github.com/xinntao/Real-ESRGAN-ncnn-vulkan/releases/tag/v0.2.0) lists tag `v0.2.0`, published 2022-04-24. The [licence at that tag](https://github.com/xinntao/Real-ESRGAN-ncnn-vulkan/blob/v0.2.0/LICENSE) is MIT. The release and licence were read 2026-12-01. The release is from 2022-04-24; no maximum age is set for it. The hold rests on the missing SHA-256 values for the archives, and recording one would require a download.

| Asset at `v0.2.0` | Bytes |
|---|---:|
| `realesrgan-ncnn-vulkan-v0.2.0-macos.zip` | 8532236 |
| `realesrgan-ncnn-vulkan-v0.2.0-ubuntu.zip` | 3654741 |
| `realesrgan-ncnn-vulkan-v0.2.0-windows.zip` | 2159606 |

**SeedVR2 support in the pinned build.** The stable-diffusion.cpp release `master-1117-0d71f96` points to commit `0d71f963af9c94941f4a67e8ea145935651dd756`. Its documentation and DGL example load the Comfy-Org 3B INT8 model and shared VAE directly. Its source defines a SeedVR2 runner. The helper lookup uses ComfyUI when ComfyUI is found (with an update step if below a floor or unreadable); otherwise it offers the stable-diffusion.cpp route where the pinned graphics build and memory fit. Read 2026-12-01. [Pinned documentation](https://github.com/leejet/stable-diffusion.cpp/blob/0d71f963af9c94941f4a67e8ea145935651dd756/docs/models/seedvr2.md) · [Image DGL example](https://github.com/leejet/stable-diffusion.cpp/blob/0d71f963af9c94941f4a67e8ea145935651dd756/docs/dgl/seedvr2/seedvr2-3b-image-upscale.dgl) · [Runner](https://github.com/leejet/stable-diffusion.cpp/blob/0d71f963af9c94941f4a67e8ea145935651dd756/src/model/integrations/seedvr2.cpp)
