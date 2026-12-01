# Image: the fit rule, the licence card and the smoke test

The image stack is [stacks/image.json](stacks/image.json), readable as [stacks/image.md](stacks/image.md) (generated). Its default runtime is [stable-diffusion.cpp](runtimes/stable-diffusion-cpp.md), including on Apple silicon; both mflux entries are held again. Their files are fully pinned, including the three tokenizer files read once on 2026-12-01 with the maintainer's permission. What is missing is a way to choose mflux in the A to D option flow and an mflux smoke command. Needs: `image` (text to image) and `image-edit` (an edit of a supplied picture). The user reads them as "images" and "image edits". No model was run on a Mac. Every fit and speed figure here is a heuristic, **unverified** until a pilot runs on the machine class.

## The default set

| Need | Entry | Why |
|---|---|---|
| Images | Z-Image Turbo, 8 steps | Default generator. Apache-2.0, ungated. |
| Image edits (and images when Z-Image Turbo does not fit) | FLUX.2 klein 4B, 4 steps, reference edit with `-r` | Default editor. Apache-2.0, ungated. |

Each stable-diffusion.cpp package is three files loaded together, each in its own slot: the diffusion model (`--diffusion-model`), the text encoder (`--llm`) and the VAE (`--vae`). The two models use different text encoders and VAEs, so a job that needs both downloads both sets. Option C points at the 14 illustration style Skills of the catalog (vector art, no model). Option D is art drawn in code (SVG and CSS), never a photograph. The [mflux card](runtimes/mflux.md) covers a potential faster option on Apple silicon; mflux is held and its speed comparison is a heuristic. On 2026-12-01, three tokenizer sidecars totaling 19,304 bytes were read once. Their sizes and git blob ids matched the Hugging Face listings at revisions `f332072aa78be7aecdf3ee76d5c247082da564a6` and `e7b7dc27f91deacad38e78976d1f2b499d76a294`. Nothing was run on a Mac. See the [helper card](helpers.md) for background removal and upscaling.

## The fit rule

- **Memory needed** = the sum of the package's files (in GiB) × 1.25 + 1 GiB, at up to 1024 × 1024.
- **Memory available**, as for sound: the graphics card's memory, or on a processor total memory − 4 GiB, or on Apple silicon 65% of unified memory.
- **Offload.** When the whole set does not fit a graphics card (CUDA, ROCm or Vulkan), the text encoder and VAE stay in system memory (`--clip-on-cpu --vae-on-cpu --vae-tiling`, and `--offload-to-cpu` if needed). The card then needs only the diffusion model × 1.25 + 1 GiB, and system memory (total − 4 GiB) must hold the rest × 1.25. The verdict is `fits-offload`, and the user reads "on the graphics card with the text encoder in system memory". On a graphics card, each rung is tried with everything on the card first, then each rung with offload, and only then the processor. Apple silicon shares one memory, so offload does not apply there.
- **Rungs.** The highest rung that fits, never below Q4. On a processor the Q4 rung is tried first (`cpuPrefer`), because image models are memory-bound and Q8 doubles the memory for little visible gain.
- **Disk** = the sum of the files × 1.2 plus the runtime build.
- **Setup** = the download at 100 Mbit/s plus about 2 minutes to unpack the runtime and check every SHA-256. Above 20 GB the download needs its own go-ahead. Both Q8 sets plus the Windows CUDA build already pass that.

Worked figures (GiB): Z-Image Turbo sets need 14.0 (Q8_0), 10.4 (Q6_K) and 8.8 (Q4_K), or 8.7, 7.1 and 5.5 on the card with offload. FLUX.2 klein 4B sets need 11.4 (Q8_0) and 7.2 (Q4_0), or 6.0 and 3.9 with offload. So an 8 GB card makes images with Z-Image Turbo Q6_K with offload and edits with klein Q4_0 on the card. A 16 GB Mac runs both Q4 sets on the Apple graphics chip. A CPU-only 16 GB machine runs both Q4 sets slowly. An Intel Mac has no build, so option A is one "not suitable" line.

For mflux, the repository's fit rule estimates about 39 GiB for Z-Image Turbo and 19.6 GiB for FLUX.2 klein 4B. These are heuristics, not measured runs. Against 65% of unified memory, mflux would come into play only from 32 GB Macs for FLUX.2 klein 4B and from 64 GB Macs for Z-Image Turbo; it would never fit on a 16 GB Mac.

## Before these can be offered

- Add a way to choose mflux in the A to D flow, so it is not only text inside option A.
- Add an mflux smoke command; the image smoke test today runs `sd-cli`.
- Refuse a direct fetch of an mflux entry without a machine sheet, so the Apple and memory checks cannot be skipped.
- Add positive-fit test cases on 32 GB and 64 GB Apple sheets.
- Use plain wording, without internal identifiers, in fetch refusal texts.

## The licence card

| Entry | Licence | Commercial use | Heads-up |
|---|---|---|---|
| Z-Image Turbo (Tongyi-MAI) | Apache License 2.0 | yes | none |
| FLUX.2 klein 4B (Black Forest Labs) | Apache License 2.0 | yes | none |
| stable-diffusion.cpp (leejet) | MIT | yes | The runtime's licence. The weights keep their own. |

The licence is shown and accepted first, and the acceptance is recorded as `licenceAccepted: [{ entry, licence, on }]` in `triage.image` of the project record. A model whose licence forbids company use is skipped for company work and offered for personal work with "personal use only". A mirror does not change the licence. For company work, also tell the user: "AI-generated images may not be protected by copyright; the licence only allows their use." This is general context, not legal advice.

## Sources

Files come only from the maker's own repository or from the ungated mirrors by `leejet`, `unsloth` and `Comfy-Org` named in the stack. Each file is pinned by repository, 40-character revision, path, size and SHA-256. `fetch-stack.mjs` checks each repository live as ungated before downloading, then checks every file's size and SHA-256. A file that does not match is deleted and the run stops (exit 3). No pickle file (`.ckpt`, `.pt`, `.pth`, `.pkl`, `pytorch_model*.bin`) is ever pinned or fetched; the stack validation and the download script both refuse one.

## The smoke test

The stable-diffusion.cpp smoke test runs only after the pick, the licence acceptance and a verified download. It is one image, 512 × 512, with the entry's own step count. It runs once per picked entry, from the project folder, with the runtime's `sd-cli`. mflux has no smoke command yet:

```text
sd-cli --diffusion-model <diffusion file> --llm <text encoder file> --vae <vae file> -W 512 -H 512 --steps <8 or 4> -p "<one plain test prompt>" -o media/specs/smoke-image.png
```

Add `--clip-on-cpu --vae-on-cpu --vae-tiling` when the pick says `fits-offload`, so the placement matches the fit. Bounds:
- One image and no retry loop. Stop the run when it passes twice the estimate for the class (stated before the run, never as a measured figure).
- Do not write to the user's own folders. The image goes to `media/specs/`.
- Look at the image: a black or noise image means the rung or the build is wrong. Report it, and try one rung up only with the user's go-ahead.

Report the time, the peak memory if the system shows it, and whether the picture looks right. These are the first real figures for that machine class; until then every card says "unverified on <class>".
