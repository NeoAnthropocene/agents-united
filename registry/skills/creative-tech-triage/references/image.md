# Image: the fit rule, the licence card and the smoke test

The image stack is [stacks/image.json](stacks/image.json), readable as [stacks/image.md](stacks/image.md) (generated). Its default runtime is [stable-diffusion.cpp](runtimes/stable-diffusion-cpp.md), including on Apple silicon. The two [mflux](runtimes/mflux.md) entries are offered as the second way to run option A on Apple silicon where they fit (FLUX.2 klein 4B from 32 GB, Z-Image Turbo from 64 GB, by the heuristic; never on 16 GB). The user's choice is recorded as `route: "mflux"`, and a fetch needs `--sheet`. The pins stay candidates. Needs: `image` (text to image) and `image-edit` (an edit of a supplied picture). The user reads them as "images" and "image edits". Nothing was run on a Mac. Every fit and speed figure here is a heuristic, **unverified** until a pilot runs on the machine class.

## The default set

| Need | Entry | Why |
|---|---|---|
| Images | Z-Image Turbo, 8 steps | Default generator. Apache-2.0, ungated. |
| Image edits (and images when Z-Image Turbo does not fit) | FLUX.2 klein 4B, 4 steps, reference edit with `-r` | Default editor. Apache-2.0, ungated. |

Each stable-diffusion.cpp package of the two default models is three files loaded together, each in its own slot: the diffusion model (`--diffusion-model`), the text encoder (`--llm`) and the VAE (`--vae`). The two models use different text encoders and VAEs, so a job that needs both downloads both sets. Option C points at the 14 illustration style Skills of the catalog (vector art, no model). Option D is art drawn in code (SVG and CSS), never a photograph. The [mflux card](runtimes/mflux.md) covers the second way to run option A on Apple silicon where it fits, and its speed comparison is a heuristic. On 2026-12-01, three tokenizer sidecars totaling 19,304 bytes were read once. Their sizes and git blob ids matched the Hugging Face listings at revisions `f332072aa78be7aecdf3ee76d5c247082da564a6` and `e7b7dc27f91deacad38e78976d1f2b499d76a294`. Nothing was run on a Mac. See the [helper card](helpers.md) for background removal and upscaling.

## The image alternatives

Two more models make images on the same stable-diffusion.cpp build. Each is a second way to make images that the user chooses after picking option A, never the default pick, so the default set above is unchanged. Both are **untested** here, so neither takes the recommendation mark.

| Alternative | Route | Licence | Files per package |
|---|---|---|---|
| MOSS Image SFT (OpenMOSS-Team), 20 steps | `moss-image` | Apache License 2.0 | four: the diffusion model, the Qwen3.5-9B text encoder (`--llm`), the tokenizer (`--tokenizer`, `tokenizer/tokenizer.json` from the maker's repository) and the full FLUX.2 VAE |
| Qwen-Image 2.1 (Qwen), 20 steps | `qwen-image-21` | Qwen Research License Agreement, non-commercial (research or evaluation only) | three: the diffusion model, the maker's Qwen3-VL-8B-Instruct GGUF text encoder and the VAE |

- The user's choice is recorded as `route: "moss-image"` or `route: "qwen-image-21"`, and a fetch of either entry is refused without it.
- Qwen-Image 2.1 is shown for company work too, with one line: "non-commercial use only, which the licence defines as research or evaluation only; commercial use needs a separate licence from the maker". The line is in the option text and in the question that asks which way to run option A. The user decides. Its licence carries `offerForCompany: true`, which the stack validation allows only on a non-commercial licence of an entry that is an alternative, so it stays an alternative even after a later pilot.
- On stable-diffusion.cpp both cover `image` only. Qwen-Image 2.1 edits there would need the vision projector file, and MOSS Image edits there need LoRAs from a publisher outside the allowed sources, so neither stable-diffusion.cpp entry is offered for `image-edit`. The Qwen-Image 2.1 turbo LoRAs are left out for the same reason. Editing with either model is offered only through its ComfyUI entry (`image.a.moss-image.comfy` or `image.a.qwen-image-21.comfy`), which covers `image` and `image-edit` from the files pinned there; see the generated page [stacks/image.md](stacks/image.md).
- The pinned build documents both (nothing was run here): [docs/models/moss_image.md](https://github.com/leejet/stable-diffusion.cpp/blob/0d71f963af9c94941f4a67e8ea145935651dd756/docs/models/moss_image.md), [docs/models/qwen_image_2.1.md](https://github.com/leejet/stable-diffusion.cpp/blob/0d71f963af9c94941f4a67e8ea145935651dd756/docs/models/qwen_image_2.1.md), and the server recipes [moss-image-sft.json](https://github.com/leejet/stable-diffusion.cpp/blob/0d71f963af9c94941f4a67e8ea145935651dd756/examples/server/recipes/moss-image-sft.json) and [qwen-image-21.json](https://github.com/leejet/stable-diffusion.cpp/blob/0d71f963af9c94941f4a67e8ea145935651dd756/examples/server/recipes/qwen-image-21.json), at commit `0d71f963af9c94941f4a67e8ea145935651dd756` (`master-1117-0d71f96`).

## Guided pictures (`image-control`)

One entry covers the need `image-control`, a picture laid out from a reference photo's depth and, when the user paints them, flat colour regions: MOSS-Image Color & Depth Control in ComfyUI (`image.a.moss-image-control.comfy`), on ComfyUI 0.48.0 or newer with the pinned Comfy-Org template. stable-diffusion.cpp and mflux have no entry for this need.

- **Personal use only.** The model is under the Apache License 2.0, but the MoGe 3 depth weights it loads are CC BY-NC-SA 4.0, non-commercial, so the triage offers it for personal projects only (`fileLicences` in the stack): for a company project, option A has no entry for this need.
- **Depth only, as shipped.** The pinned template wires the depth branch; its colour-map input stays unconnected until the user paints regions with `Painter` and connects them. The generated page [stacks/image.md](stacks/image.md) has the steps.
- **One pilot.** The depth branch ran on one machine with a 16 GB NVIDIA card on Windows and ComfyUI 0.48.2. Colour-map control, region prompts and every other machine class are untested.
- Prompts follow the `moss-image` card of the `generative-media-prompting` Skill.

## The fit rule

- **Memory needed** = the sum of the package's files (in GiB) × 1.25 + 1 GiB, at up to 1024 × 1024.
- **Memory available**, as for sound: the graphics card's memory, or on a processor total memory − 4 GiB, or on Apple silicon 65% of unified memory.
- **Offload.** When the whole set does not fit a graphics card (CUDA, ROCm or Vulkan), the text encoder and VAE stay in system memory (`--clip-on-cpu --vae-on-cpu --vae-tiling`, and `--offload-to-cpu` if needed). The card then needs only the diffusion model × 1.25 + 1 GiB, and system memory (total − 4 GiB) must hold the rest × 1.25. The verdict is `fits-offload`, and the user reads "on the graphics card with the text encoder in system memory". On a graphics card, each rung is tried with everything on the card first, then each rung with offload, and only then the processor. Apple silicon shares one memory, so offload does not apply there.
- **Rungs.** The highest rung that fits, never below Q4. On a processor the Q4 rung is tried first (`cpuPrefer`), because image models are memory-bound and Q8 doubles the memory for little visible gain.
- **Disk** = the sum of the files × 1.2 plus the runtime build.
- **Setup** = the download at 100 Mbit/s plus about 2 minutes to unpack the runtime and check every SHA-256. Above 20 GB the download needs its own go-ahead. Both Q8 sets plus the Windows CUDA build already pass that.

Worked figures (GiB): Z-Image Turbo sets need 14.0 (Q8_0), 10.4 (Q6_K) and 8.8 (Q4_K), or 8.7, 7.1 and 5.5 on the card with offload. FLUX.2 klein 4B sets need 11.4 (Q8_0) and 7.2 (Q4_0), or 6.0 and 3.9 with offload. So an 8 GB card makes images with Z-Image Turbo Q6_K with offload and edits with klein Q4_0 on the card. A 16 GB Mac runs both Q4 sets on the Apple graphics chip. A CPU-only 16 GB machine runs both Q4 sets slowly. An Intel Mac has no build, so option A is one "not suitable" line.

The alternatives, by the same rule (heuristic; neither maker nor Comfy-Org gives a memory figure): MOSS Image needs 19.1 (Q8_0), 13.3 (Q6_K) and 11.9 (Q4_K), or 7.6, 6.3 and 4.9 on the card with offload. Qwen-Image 2.1 needs 20.9, 14.6 and 12.5, or 9.9, 8.0 and 5.9 with offload. The Q6_K and Q4_K sets share the Q4_K_M text encoder: Qwen3-VL-8B-Instruct GGUF has no Q6_K, and for MOSS Image the Q4_K_M encoder was chosen to keep one encoder download for both lower rungs (unsloth also lists a Qwen3.5-9B Q6_K, not pinned). These figures hold at up to 1024 × 1024; Qwen-Image 2.1's native size is 2048 × 2048, which needs more than the rule counts.

For mflux, the repository's fit rule estimates about 39 GiB for Z-Image Turbo and 19.6 GiB for FLUX.2 klein 4B. These are heuristics, not measured runs. Against 65% of unified memory, the entries are offered as the second way to run option A on Apple silicon where they fit: FLUX.2 klein 4B from 32 GB Macs and Z-Image Turbo from 64 GB Macs, never on 16 GB. The user's choice is recorded as `route: "mflux"`, and a fetch needs `--sheet`. The pins stay candidates, and nothing was run on a Mac.

## The licence card

| Entry | Licence | Commercial use | Heads-up |
|---|---|---|---|
| Z-Image Turbo (Tongyi-MAI) | Apache License 2.0 | yes | none |
| FLUX.2 klein 4B (Black Forest Labs) | Apache License 2.0 | yes | none |
| MOSS Image SFT (OpenMOSS-Team), alternative | Apache License 2.0 | yes | none |
| Qwen-Image 2.1 (Qwen), alternative | Qwen Research License Agreement | no (non-commercial means research or evaluation only) | "non-commercial use only, which the licence defines as research or evaluation only; commercial use needs a separate licence from the maker"; shown for company work too, and the user decides |
| Qwen3-VL-8B-Instruct GGUF (Qwen), Qwen-Image 2.1's text encoder | Apache License 2.0 (card licence; no LICENSE file) | yes | accepted on its own, as a second licence of the entry |
| stable-diffusion.cpp (leejet) | MIT | yes | The runtime's licence. The weights keep their own. |

The licence is shown and accepted first, and the acceptance is recorded as `licenceAccepted: [{ entry, licence, on }]` in `triage.image` of the project record. A model whose licence forbids company use is skipped for company work and offered for personal work with "personal use only". The one exception is a licence marked `offerForCompany` (today Qwen-Image 2.1): it is offered as an alternative for both, with the non-commercial heads-up, and never as the default pick. A mirror does not change the licence. For company work, also tell the user: "AI-generated images may not be protected by copyright; the licence only allows their use." This is general context, not legal advice.

## Sources

Files come only from the maker's own repository or from the ungated mirrors by `leejet`, `unsloth` and `Comfy-Org` named in the stack. Each file is pinned by repository, 40-character revision, path, size and SHA-256. `fetch-stack.mjs` checks each repository live as ungated before downloading, then checks every file's size and SHA-256. A file that does not match is deleted and the run stops (exit 3). No pickle file (`.ckpt`, `.pt`, `.pth`, `.pkl`, `pytorch_model*.bin`) is ever pinned or fetched; the stack validation and the download script both refuse one.

## The smoke test

The smoke test runs only after the pick, the licence acceptance and a verified download. It is one image, 512 × 512, with the entry's own step count. It runs once per picked entry, from the project folder.

For stable-diffusion.cpp, run the runtime's `sd-cli`:

```text
sd-cli --diffusion-model <diffusion file> --llm <text encoder file> --vae <vae file> -W 512 -H 512 --steps <8 or 4> -p "<one plain test prompt>" -o media/specs/smoke-image.png
```

For MOSS Image, add `--tokenizer <tokenizer file>`; both alternatives use 20 steps. Add `--clip-on-cpu --vae-on-cpu --vae-tiling` when the pick says `fits-offload`, so the placement matches the fit.

For mflux, run from the project folder with the project environment's mflux (commands follow mflux at tag `v.0.24.0`, commit `8a7fd0a486635f670ef90e02efe1c051ed3f133c`: [README](https://github.com/mflux-community/mflux/blob/v.0.24.0/README.md), [common model docs](https://github.com/mflux-community/mflux/blob/v.0.24.0/src/mflux/models/common/README.md), [FLUX.2 docs](https://github.com/mflux-community/mflux/blob/v.0.24.0/src/mflux/models/flux2/README.md), and [model_config.py](https://github.com/mflux-community/mflux/blob/v.0.24.0/src/mflux/models/common/config/model_config.py)):

```text
HF_HUB_OFFLINE=1 TRANSFORMERS_OFFLINE=1 mflux-generate-z-image-turbo --model media/models/image/Tongyi-MAI/Z-Image-Turbo --base-model z-image-turbo --width 512 --height 512 --steps 9 --seed 42 --prompt "<one plain test prompt>" --output media/specs/smoke-image-z-image-turbo.png
HF_HUB_OFFLINE=1 TRANSFORMERS_OFFLINE=1 mflux-generate-flux2 --model media/models/image/black-forest-labs/FLUX.2-klein-4B --base-model flux2-klein-4b --width 512 --height 512 --steps 4 --seed 42 --prompt "<one plain test prompt>" --output media/specs/smoke-image-flux2-klein-4b.png
```

The model folder is the folder `fetch-stack.mjs` writes (`media/models/image/<owner>/<model>/`, the maker's repository layout, which is what mflux asks for). It makes one image under the same bounds as the stable-diffusion.cpp smoke test. The edit command (`mflux-generate-flux2-edit` with `--image-paths <picture>`) is not part of the smoke test. Whether the pinned files alone load offline is unverified until a first run on a Mac.

Bounds:
- One image and no retry loop. Stop the run when it passes twice the estimate for the class (stated before the run, never as a measured figure).
- Do not write to the user's own folders. The image goes to `media/specs/`.
- Look at the image: a black or noise image means the rung or the build is wrong. Report it, and try one rung up only with the user's go-ahead.

Report the time, the peak memory if the system shows it, and whether the picture looks right. These are the first real figures for that machine class; until then every card says "unverified on <class>".
