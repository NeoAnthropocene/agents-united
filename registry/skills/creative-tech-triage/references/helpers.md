# Image helpers

Use this card for background removal or upscaling after choosing the image route. The [image stack](stacks/image.md#image-helpers) shows the current picks and holds. To print just the picks, run the read-only helper lookup.

```text
node "${CLAUDE_SKILL_DIR}/scripts/triage.mjs" helpers "${CLAUDE_SKILL_DIR}/references/stacks/image.json"
```

## Background removal

The pick is BiRefNet. Reuse the existing [candidate weight pin](stacks/3d.md) for `ZhengPeng7/BiRefNet`, revision `e2bf8e4460fc8fa32bba5ea4d94b3233d367b0e4`, `model.safetensors` (444473596 bytes, SHA-256 `9ab37426bf4de0567af6b5d21b16151357149139362e6e8992021b8ce356a154`). The existing evidence is dated 2026-11-30 and records an ungated MIT listing. The README links to the project's code under the same account handle. This work reads the maker-source rule as allowing that account to count as the component maker's repository. This is a cut-out model recommendation. A standalone runner and smoke test are unverified.

RMBG-2.0 is never used. Its repository is gated, uses a non-MIT licence, and ships a pickle file. See the [3D runtime card](runtimes/trellis-cpp.md) for the existing source decision.

## Upscaling

Neither held upscaler is offered; today the card offers no upscaler. The generated stack page and helper lookup show the offer status from the same data.

**Real-ESRGAN-ncnn-vulkan.** This is the chosen upscaler. Its hold is on pinning. [The owner release](https://github.com/xinntao/Real-ESRGAN-ncnn-vulkan/releases/tag/v0.2.0) lists tag `v0.2.0`, published 2022-04-24. The [licence at that tag](https://github.com/xinntao/Real-ESRGAN-ncnn-vulkan/blob/v0.2.0/LICENSE) is MIT. The release and licence were read 2026-12-01. The release is from 2022-04-24; no maximum age is set for it. The hold rests on the missing SHA-256 values for the archives, and recording one would require a download.

| Asset at `v0.2.0` | Bytes |
|---|---:|
| `realesrgan-ncnn-vulkan-v0.2.0-macos.zip` | 8532236 |
| `realesrgan-ncnn-vulkan-v0.2.0-ubuntu.zip` | 3654741 |
| `realesrgan-ncnn-vulkan-v0.2.0-windows.zip` | 2159606 |

**SeedVR2 through mflux.** The [tagged mflux configuration](https://github.com/mflux-community/mflux/blob/v.0.24.0/src/mflux/models/common/config/model_config.py) points to `numz/SeedVR2_comfyUI`, a third-party conversion outside the approved mirror list. The [maker repository](https://huggingface.co/ByteDance-Seed/SeedVR2-3B/tree/37255ff8cccfb01071b87f635a5948ca8d53117c) lists only pickle weights and embeddings (`seedvr2_ema_3b.pth`, `ema_vae.pth`, `pos_emb.pt` and `neg_emb.pt`). The listed revisions read 2026-12-01 were `09ced71023636e9bc8cdf9cdecfb2625d1e691e8` for the conversion and `37255ff8cccfb01071b87f635a5948ca8d53117c` for the maker. Neither source supplies a route allowed by the source and file-format rules.
