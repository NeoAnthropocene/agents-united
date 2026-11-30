# Video: the fit rule, the licence card and the smoke test

The video stack is [stacks/video.json](stacks/video.json), readable as [stacks/video.md](stacks/video.md) (generated). Its runtime is [stable-diffusion.cpp](runtimes/stable-diffusion-cpp.md), the same pinned tag as image, so there is no second runtime pin. Needs: `text-to-video` (a clip from a text prompt) and `image-to-video` (a clip from a still image). The user reads them as "video from a text prompt" and "video from a still image". Every figure here is a starting heuristic, **unverified** until a pilot runs on the machine class (O9).

## The default set (D33)

| Need | Entry | Why |
|---|---|---|
| Video from a text prompt or a still image, on a large graphics card | Wan 2.2 A14B (T2V and I2V, two experts each) | Highest quality of the Wan family. Apache-2.0, ungated. |
| Both needs on a mid-size card or a Mac | Wan 2.2 TI2V 5B | One model does both needs. 720p at 24 fps. |
| The smallest cards | Wan 2.1 T2V 1.3B | Text to video only. 480p at 16 fps. |

Each package is loaded in named slots: the diffusion model (`--diffusion-model`), for A14B the second expert (`--high-noise-diffusion-model`), the text encoder (`--t5xxl`) and the VAE (`--vae`). The two A14B experts run one after the other. LTX-2.5, HunyuanVideo 1.5 and the MiniMax family are not in this stack.

## The fit rule (a heuristic)

The video rule differs from the sound and image rules, because a clip's working memory grows with width × height × frames and can be larger than the model file.

- **Dedicated graphics card** (CUDA, ROCm or Vulkan): the **largest single file** × 1.25 + the activation allowance A (below) must fit the card's memory. For A14B that is one expert. System memory must hold the parked parts: the sum of all files × 1.1 + 4 GiB. Offload is always on (`--offload-to-cpu`), and `--vae-tiling` is added below 16 GB of card memory. The verdict is `fits-offload`.
- **Apple silicon** (Metal): the largest file × 1.25 + A must fit 65% of unified memory, and the sum of the files must fit memory − 4 GiB. Offload gains nothing in shared memory. The verdict is `fits-slow`, because stable-diffusion.cpp on Metal is slow for video. Until the MLX card of VID-3 exists, option C is the recommendation on a Mac.
- **Order.** Two passes over the entries in stack order (A14B, then the 5B, then the 1.3B), each with the highest rung that fits, never below Q4 (D26). Pass 1 tries each entry's first (largest) clip, but only for an entry that has more than one clip size; an entry with a single clip size (the 1.3B) is tried in pass 2. Pass 2 tries the smaller clips (and that single clip). So a 16 GB card gets the 5B at 720p rather than the A14B at 480p, and on 8 GB cards the 5B model at 832 × 480 (49 frames) is picked before the 1.3B model (33 frames): the 5B gives a longer clip from the newer model, which follows the research's pick (section 7 of `docs/research/2026-11-skill-gap/video-stack-research.md`: "wan22-5b.q4 at 480p, 2 to 3 s (or wan21-1.3b.f16 for speed)"). The pick says which clip size it fits.
- **Disk** and **setup** are as for image: files × 1.2 plus the build, and the download at 100 Mbit/s plus about 2 minutes. A file two picked sets share (same repository, revision and path, such as the A14B text encoder and VAE) is counted once.

### The activation allowance

| Clip | A (GiB) |
|---|---|
| 720p, about 5 s | 5 |
| 480p, about 5 s | 3 |
| 480p, up to 2 s | 2 |

**These figures are an estimate with no published source.** They come from section 6 of `docs/research/2026-11-skill-gap/video-stack-research.md`, which labels the rule an estimate to be tuned after the first smoke tests. The only measurement behind them is one claimed single run (the off-grid-ai benchmark): Wan 2.1 1.3B Q4 at 832 × 480 and 65 frames, everything on the card, peaked at **7.1 GiB** although its diffusion file is only 0.82 GB. Tune A after the first smoke tests and pilots.

Worked figures (GiB). A14B Q8_0: largest file 14.35, so 14.35 × 1.25 + 5 = 22.9 on the card, and 34.56 × 1.1 + 4 = 42.0 of system memory. TI2V 5B Q6_K at 832 × 480: 4.35 × 1.25 + 2 = 7.4 on the card, and 9.58 × 1.1 + 4 = 14.5 of system memory. So the heuristic predicts a fit for A14B at 720p on the 24 GiB fixture card with 64 GiB of system memory (a retail 24 GB card is 22.35 GiB, below the 22.9 GiB needed, so it is not a promise for every 24 GB card), and for the 5B model at 832 × 480 for about 2 s on an 8 GiB card. Neither is measured.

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

The Wan models allow company use. The licence is shown and accepted first (D22) and recorded as in [image](image.md). A model whose licence forbids company use is skipped for company work and offered for personal work with "personal use only". A mirror does not change the licence. Files come from the ungated mirrors named in the stack (`QuantStack`, `city96`, `Comfy-Org`), pinned by revision, size and SHA-256, and never a pickle (D26).

## Prompting

Each stack entry's `promptGuide` names the card to open before writing the prompt: `generative-media-prompting/references/models/wan22-a14b.md` for A14B and the 5B model (the 5B figures are in its table), and `wan21-1-3b.md` for the 1.3B model. They give the frame rule (4n + 1 frames), the size multiples and the sampler settings.

## The smoke test (D29)

Video is smoke-tested **only on a graphics card or a Mac**, never on a processor. It is **written and bounded here, and not run** by this slice. It runs after the pick, the licence acceptance and a verified download, once per picked entry, with the smallest set that fits, from the project folder:

```text
sd-cli -M vid_gen --diffusion-model <diffusion file> [--high-noise-diffusion-model <second expert>] --t5xxl <text encoder file> --vae <vae file> [-i <input image>] -p "<one plain test prompt>" -W 832 -H 480 --video-frames 33 --offload-to-cpu --vae-tiling --sampling-method euler --flow-shift 3.0 -o media/specs/smoke-video
```

`-i <input image>` is added for image-to-video only (the flag the stack records as `init_image`; not checked against the Wan page, so unverified for the A14B I2V and 5B image input). The other flags are those of the pinned [Wan page](https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/docs/models/wan.md): `-M vid_gen` is required, 832 × 480 and 33 frames are its example size, and A14B adds `--steps 10 --high-noise-steps 8 --cfg-scale 3.5`, while the 5B and 1.3B models use `--cfg-scale 6.0`. The page does not show the output file extension, so read the output name from the run and do not assume `.mp4` (unverified). Bounds:
- One clip of 33 frames (about 2 s) and no retry loop.
- A time cap of **20 minutes**. State the estimate for the class before the run, and stop when the projected time is more than twice that estimate. The projection comes from the progress lines the runtime prints.
- Do not write to the user's own folders. The clip goes to `media/specs/`.
- Look at the clip: a black or noise clip means the rung or the build is wrong. Report it, and try one rung up only with the user's go-ahead.

Report the time, the peak memory if the system shows it, and whether the clip looks right. These are the first real figures for that machine class; until then every card says "unverified on <class>".
