# Runtime card: mflux

mflux uses MLX. This Skill covers Apple silicon only. stable-diffusion.cpp stays the default on Apple silicon. Both mflux entries are offered as the second way to run option A on Apple silicon where they fit (FLUX.2 klein 4B from 32 GB, Z-Image Turbo from 64 GB, by the heuristic; never on 16 GB). The user's choice is recorded as `route: "mflux"`, and a fetch needs `--sheet` to check the device and memory. The pins stay candidates, and nothing was run on a Mac. The speed comparison is a heuristic and has not been measured.

| Field | Value |
|---|---|
| Source | [filipstrand/mflux](https://github.com/filipstrand/mflux/tree/v.0.24.0) |
| Release | Tag `v.0.24.0`, published 2026-10-27 |
| Licence | MIT for the runtime. Model weights keep their own licences. |
| Package | [PyPI mflux version 0.24.0](https://pypi.org/project/mflux/0.24.0/), listing read 2026-12-01 |
| Python | 3.11 or newer |
| Wheel | `mflux-0.24.0-py3-none-any.whl` |
| Bytes | 1735010 |
| SHA-256 | `682368f04a1b2b0871144a8d57b7f7866e84dd0fd2bc3a765d1d57918e21237e` |
| Tested-pins row | `mflux-0-24-0` (candidate) |

## Shared Apple silicon check

Use this check once for any image or video card that needs MLX. With the lead's approval and after the environment exists, check that `uv --version` works, then use the project environment's Python to confirm it is native arm64 and that `import mlx.core` succeeds and `mlx.core.metal.is_available()` is true. Record the results once for the project. Each card sets its own minimum Python version and dependencies. A missing tool or a failed check goes to the lead before setup continues. The commands and Metal check are unverified here.

## Package dependencies

The PyPI listing for version 0.24.0, read 2026-12-01, declares the packages below. The platform and Python markers say when each applies. The installer also resolves transitive dependencies. These dependencies are not pinned by hash in this repository.

```text
filelock>=3.20.1
fonttools>=4.60.2
huggingface-hub<2.0,>=1.1.6
hf-transfer<1.0,>=0.1.9
matplotlib<4.0,>=3.9.2
mlx<0.33.0,>=0.32.0; sys_platform == "darwin"
mlx[cuda13]==0.32.2; sys_platform == "linux"
numpy<3.0,>=2.0.1
opencv-python<6.0,>=4.10.0
piexif<2.0,>=1.1.3
pillow>=13.0.0
platformdirs<5.0,>=4.0
regex>=2024.11.6
requests>=2.33.0
safetensors<1.0,>=0.4.4
sentencepiece<1.0,>=0.2.1
tokenizers>=0.20.3; python_full_version >= "3.13"
toml<1.0,>=0.10.2
torch<3.0,>=2.13.0
tqdm<5.0,>=4.66.5
transformers<6.0,>=5.5.0
urllib3>=2.8.0
protobuf<8.0,>=4.25.0
pyyaml<7.0,>=6.0
anyio<5.0,>=4.14.2
fsspec>=2026.6.0
```

## Model folders

The [image stack](../stacks/image.md) lists the available file digests from both makers' owner listings, read 2026-12-01. Both repositories were ungated and tagged Apache-2.0. The three tokenizer sidecars (`tokenizer/tokenizer_config.json` for each model and `tokenizer/chat_template.jinja` for FLUX.2 klein 4B) total 19,304 bytes. They were read once on 2026-12-01; their sizes and git blob ids matched the Hugging Face listings at the pinned revisions above: Z-Image Turbo `tokenizer/tokenizer_config.json` `417d038a63fa3de29cfde265caedae14d1a58d92`, FLUX.2 klein 4B `tokenizer/tokenizer_config.json` `ddaf69808214a44fdd26d3785b66c1367c78277a`, and `tokenizer/chat_template.jinja` `01be9b307daa2d425f7c168c9fb145a286e0afb4`.

| Model | Maker repository and revision |
|---|---|
| Z-Image Turbo | `Tongyi-MAI/Z-Image-Turbo`, `f332072aa78be7aecdf3ee76d5c247082da564a6` |
| FLUX.2 klein 4B | `black-forest-labs/FLUX.2-klein-4B`, `e7b7dc27f91deacad38e78976d1f2b499d76a294` |

Keep the layout under each model's own directory. In each folder, the complete set of `transformer/*.safetensors` provides the diffusion weights, `text_encoder/*.safetensors` encodes the prompt, and `vae/diffusion_pytorch_model.safetensors` handles image latents. `tokenizer/tokenizer.json` contains the fast tokenizer data. For FLUX.2 klein 4B, use the transformer in its subdirectory. The root safetensors is another copy of the transformer in a different layout. No pickle files are part of either folder.

The tagged [Z-Image definition](https://github.com/mflux-community/mflux/blob/v.0.24.0/src/mflux/models/z_image/weights/z_image_weight_definition.py) and [FLUX.2 definition](https://github.com/mflux-community/mflux/blob/v.0.24.0/src/mflux/models/flux2/weights/flux2_weight_definition.py) both enable chat templates. The [tokenizer loader](https://github.com/mflux-community/mflux/blob/v.0.24.0/src/mflux/models/common/tokenizer/tokenizer_loader.py) loads from the local tokenizer directory. These files identify and configure the tokenizer and supply prompt formatting. The tagged [weight loader](https://github.com/mflux-community/mflux/blob/v.0.24.0/src/mflux/models/common/weights/loading/weight_loader.py) can enumerate local safetensors shards. The need for any further small files is unverified until a complete local load. The pinned files cover only the listed files.

When the user picks option A and chooses the mflux route (`route: "mflux"`), the lead uses `fetch-stack.mjs` with `--sheet` to verify the model files under `media/models/image/<owner>/<model>/`. Pass the resulting existing filesystem directory to mflux as its model path. Set `HF_HUB_OFFLINE=1` and `TRANSFORMERS_OFFLINE=1` for inference and stop if any local file is missing. Inference must never use a Hub identifier or fetch from `main`. The wheel belongs in the project Python environment. The archive downloader fetches only the model files for this route.

## Fit heuristics and prerequisites

The repository's fit rule estimates about 39 GiB for Z-Image Turbo and 19.6 GiB for FLUX.2 klein 4B. These are heuristics, not measured runs. Against 65% of unified memory, the mflux entries are offered as the second way to run option A on Apple silicon where they fit: FLUX.2 klein 4B from 32 GB Macs and Z-Image Turbo from 64 GB Macs, never on 16 GB. The user's choice is recorded as `route: "mflux"`, and a fetch needs `--sheet`. The pins stay candidates.

Nothing was run on a Mac; no model files or wheel were downloaded or run. Initial load, peak memory, quantization and inference speed on Apple silicon are unverified. Every fit and speed figure is a heuristic.

## Smoke test

The commands below follow mflux's own documentation at tag `v.0.24.0` (commit `8a7fd0a486635f670ef90e02efe1c051ed3f133c`): the [top README](https://github.com/mflux-community/mflux/blob/v.0.24.0/README.md), [common model docs](https://github.com/mflux-community/mflux/blob/v.0.24.0/src/mflux/models/common/README.md) (sections "Local model paths" and "Output files"), [FLUX.2 docs](https://github.com/mflux-community/mflux/blob/v.0.24.0/src/mflux/models/flux2/README.md), and the model aliases in [model_config.py](https://github.com/mflux-community/mflux/blob/v.0.24.0/src/mflux/models/common/config/model_config.py).

```text
HF_HUB_OFFLINE=1 TRANSFORMERS_OFFLINE=1 mflux-generate-z-image-turbo --model media/models/image/Tongyi-MAI/Z-Image-Turbo --base-model z-image-turbo --width 512 --height 512 --steps 9 --seed 42 --prompt "<one plain test prompt>" --output media/specs/smoke-image-z-image-turbo.png
HF_HUB_OFFLINE=1 TRANSFORMERS_OFFLINE=1 mflux-generate-flux2 --model media/models/image/black-forest-labs/FLUX.2-klein-4B --base-model flux2-klein-4b --width 512 --height 512 --steps 4 --seed 42 --prompt "<one plain test prompt>" --output media/specs/smoke-image-flux2-klein-4b.png
```

The model folder is the folder `fetch-stack.mjs` writes (`media/models/image/<owner>/<model>/`, the maker's repository layout, which is what mflux asks for). The command runs from the project folder with the project environment's mflux. It makes one image under the same bounds as the stable-diffusion.cpp smoke test. The edit command (`mflux-generate-flux2-edit` with `--image-paths <picture>`) is not part of the smoke test. Whether the pinned files alone load offline is unverified until a first run on a Mac.

## Prompt cards

The two mflux entries name the prompt cards of the same models, generative-media-prompting/references/models/z-image-turbo.md and flux2-klein-4b.md. Those cards carry the prompt rules for each model. The runtime flags written on them are stable-diffusion.cpp's, not mflux's.
