# Runtime card: FastMetal (FastVideo MLX)

FastMetal is `hao-ai-lab/FastVideo`'s MLX runtime for Wan video on Apple silicon. It covers text-to-video only. Both FastMetal entries in the [video stack](../stacks/video.md) are currently **held**, and nothing was run on a Mac.

| Field | Value |
|---|---|
| Source | [hao-ai-lab/FastVideo](https://github.com/hao-ai-lab/FastVideo/tree/da7e57344e8f2edc9f112c7c74ea7c89a3f674ec) |
| Commit | `da7e57344e8f2edc9f112c7c74ea7c89a3f674ec` (read 2026-12-03; a `main` commit, one day old when read and not a release: no release holds the MLX example scripts) |
| Tag / pin | `v0.2.1-pypi` / `fastvideo-0-2-1` (candidate) |
| Licence | Apache-2.0 for the runtime and model weights |
| Wheel | `fastvideo-0.2.1-py3-none-any.whl` |
| Bytes | 3743484 |
| SHA-256 | `47e97668dc7b9f3fdeef7f2790e8057646913d344b79d0ff807a0ddcf9e68738` |

## Held status and entries

The stack holds two entries, both marked **held**:

- `video.a.fastmetal-5b`: `FastVideo/FastMetal-5B-QAD` (revision `5e4819ec9c8dd062443cf015bd9022c700eca458`, 7 model files and 8 small configuration files, 704x1280, 81 frames at 24 fps, about 3 seconds).
- `video.a.fastmetal-14b`: `FastVideo/FastMetal-14B-QAD` (revision `fbc50323c677ee29a62d94204a62c996e505ac89`, 9 model files and 8 small configuration files; the `ema/` copy is left out, 480x832, 81 frames at 16 fps, about 5 seconds). Offered only through the follow-up question (`route: "fastmetal-14b"`); its download is about 27.08 GB and needs its own go-ahead.

Each entry also pins the two fast-mode files of `mlx-community/RIFE-4.25` (below).

The small configuration files had only a git id in the listings. On 2026-12-03, with the maintainer's go-ahead, they were read once, anonymously, and their sizes and git blob ids matched the listings. Their SHA-256 values are now pinned, and the blob ids are in each entry's evidence.

Both entries stay held for one reason: there is no hash-locked install path yet. The two example scripts and the FastVideo source have only a git id in the listings (a git id is not a pin). The FastVideo 0.2.1 wheel has a SHA-256, but whether it holds the MLX modules the scripts import is unverified.

## Shared Apple silicon check

Use this check once for any image or video card that needs MLX. With the lead's approval and after the environment exists, check that `uv --version` works, then use the project environment's Python to confirm it is native arm64 and that `import mlx.core` succeeds and `mlx.core.metal.is_available()` is true. Record the results once for the project. A missing tool or a failed check goes to the lead before setup continues. The commands and Metal check are unverified here.

## Decoder, fast mode, and offline rules

- **Always use `--decode-backend wan-vae`.** The default TAEHV decoder downloads a pickle file at run time and is refused. The makers' published memory and speed figures (on M4 Max 36 GB with TAEHV: 9.34 GiB peak and 151.42 s for 5B; 21.68 GiB peak and 601.82 s for 14B) were measured with that other decoder, so the `wan-vae` fit is not backed by a maker figure.
- **Fast mode (`--fast`) is offered** for the speed test and for drafts (D38); final clips use normal mode. It interpolates frames with RIFE, whose weights come from `mlx-community/RIFE-4.25` at `6b650eaa5664aab280119511fe944861491aa15e` (MIT): `model.safetensors` (22,674,262 bytes) and `config.json`. The maintainer allowed that one repository as an exception to D23 on 2026-12-03, for this fast mode only; it does not make `mlx-community` an allowed owner. The run sets `RIFE_MLX_WEIGHTS_DIR=media/models/video/mlx-community/RIFE-4.25`, the folder the vendored RIFE loader reads, so the loader's download fallback is never used. The makers report 47.24 s in fast mode against 151.42 s in normal mode for the 5B (211.14 s against 601.82 s for the 14B) on an M4 Max with 36 GB. Those are their claims, measured with the other decoder.
- **Offline only.** Every run sets `HF_HUB_OFFLINE=1` and `TRANSFORMERS_OFFLINE=1` and passes every local folder path explicitly (`--mlx-checkpoint` and either `--model-root` or both `--text-encoder-root` and `--vae-root`) under `media/models/video/`.

## Environment, Python, ffmpeg, and dependencies

- **Python 3.12:** Reuse Python 3.12 only if it is already on the Mac; otherwise ask through a shown step with its own go-ahead.
- **ffmpeg:** Never installed by us. The `imageio-ffmpeg` 0.8.2 wheel for macOS arm64 carries its own binary.
- **Install path reading:** Importing the scripts loads FastVideo's whole package: about 62 PyPI packages for Python 3.12 on macOS arm64, all with wheels and SHA-256 values on PyPI's listing (`torch` 2.12.0, `torchvision` 0.27.0, `transformers`, `diffusers`, `scipy`, `mlx` 0.32.5, and their dependencies, about 272 MB total). This list was read from the PyPI listings on 2026-12-03, not resolved by a tool, so it is not a lock. The disk figure on the option card counts only the 3.7 MB FastVideo wheel, not these dependencies.

## Smoke test (unverified and not run)

The smoke test uses normal mode. The speed test (D41) is one short fast-mode clip, capped at **10 minutes**: the 5B command below with `--fast` added and `RIFE_MLX_WEIGHTS_DIR=media/models/video/mlx-community/RIFE-4.25` set. Run from the project folder with the project environment's Python after consent and file verification; both commands are unverified until a first run on a Mac.

```text
HF_HUB_OFFLINE=1 TRANSFORMERS_OFFLINE=1 python examples/inference/basic/mlx_wan22_generate.py --mlx-checkpoint media/models/video/FastVideo/FastMetal-5B-QAD --text-encoder-root media/models/video/FastVideo/FastMetal-5B-QAD --vae-root media/models/video/FastVideo/FastMetal-5B-QAD/vae --decode-backend wan-vae --height 704 --width 1280 --num-frames 81 --prompt "<one plain test prompt>" --seed 42 --output-path media/specs/smoke-video-fastmetal-5b.mp4
HF_HUB_OFFLINE=1 TRANSFORMERS_OFFLINE=1 python examples/inference/basic/mlx_wan_prompt_to_video.py --model-root media/models/video/FastVideo/FastMetal-14B-QAD --mlx-checkpoint media/models/video/FastVideo/FastMetal-14B-QAD --decode-backend wan-vae --height 480 --width 832 --num-frames 81 --prompt "<one plain test prompt>" --seed 42 --output-path media/specs/smoke-video-fastmetal-14b.mp4
```
