# Runtime card: stable-diffusion.cpp

The runtime behind option A for image and video. The pinned build list is in each stack's `runtimes` block (id `stable-diffusion-cpp`). Nothing here is specific to one modality.

| Field | Value |
|---|---|
| Repository | `leejet/stable-diffusion.cpp` |
| Pinned tag | `master-1117-0d71f96`, published 2026-11-22 |
| Commit | `0d71f963af9c94941f4a67e8ea145935651dd756` |
| Licence | MIT. Model weights keep their own licences. |
| Tested-pins row | `stable-diffusion-cpp-master-1117-0d71f96` (`candidate`) |
| Minimum age before `current` | 7 days (O7). This tag was 8 days old when it was pinned. |
| Setup | about 2 minutes to unpack and check, plus the download |

## Why one pinned tag

stable-diffusion.cpp cuts a release for every merged commit, and its README warns that the command-line options may change often. The Skill pins one tag, and every flag in the stacks and the smoke test is read from that tag's docs (`docs/models/z_image.md`, `docs/models/flux2.md` and, for video, `docs/models/wan.md`). Moving to a newer tag is a pin change. It goes through `tested-pins` with new evidence: the flags are read again and the SHA-256 of every asset is taken from the GitHub API.

## Builds of the pinned tag

| OS | Arch | Backend | Asset | Notes |
|---|---|---|---|---|
| Windows | x64 | CPU | `sd-master-0d71f96-bin-win-cpu-x64.zip` | |
| Windows | x64 | CUDA 12 | `sd-master-0d71f96-bin-win-cuda12-x64.zip` | Companion `cudart-sd-bin-win-cu12-x64.zip` (the CUDA runtime) is fetched and unpacked beside it. The release names no minimum driver. |
| Windows | x64 | Vulkan | `sd-master-0d71f96-bin-win-vulkan-x64.zip` | |
| Windows | x64 | ROCm 10.1.0 | `sd-master-0d71f96-bin-win-rocm-10.1.0-x64.zip` | |
| Linux | x64 | CPU | `sd-master-0d71f96-bin-Linux-Ubuntu-26.04-x86_64.zip` | Built on Ubuntu 26.04. |
| Linux | x64 | Vulkan | `sd-master-0d71f96-bin-Linux-Ubuntu-26.04-x86_64-vulkan.zip` | Also the route for NVIDIA cards on Linux: the release has no Linux CUDA build. |
| Linux | x64 | ROCm 10.1.0 | `sd-master-0d71f96-bin-Linux-Ubuntu-24.04-x86_64-rocm-10.1.0.zip` | |
| macOS | arm64 | Metal | `sd-master-0d71f96-bin-Darwin-macOS-26.7.2-arm64.zip` | Built on macOS 26.7.2. There is no Intel Mac build. |

Sizes and SHA-256 values are in the stack and in `registry/tested-pins.json`. They come from the GitHub releases API digest fields; nothing was downloaded.

## How it is fetched and unpacked

`fetch-stack.mjs --runtime` downloads the build for this computer, and its companion, from `https://github.com/leejet/stable-diffusion.cpp/releases/download/<tag>/<asset>`. It checks size and SHA-256 and unpacks into `media/runtimes/stable-diffusion-cpp/<tag>/<build>/`. Before unpacking, the script lists every member of the archive and refuses it whole when one could land outside the build folder: a link out of the folder or one that another member is written through, a special file, an absolute path, a path with `..` or a name Windows would rename. Every asset of this release is a zip. Windows and macOS unpack it with their own `tar` (bsdtar reads zip). Linux uses `unzip`, because GNU tar cannot read a zip. A missing `unzip` is reported as a machine-wide item, and the agent never installs it.

## What it does not do

- It has no model manager and checks no hashes. The stack carries the repository, revision, path, size and SHA-256 of every file, and `fetch-stack.mjs` checks them.
- It is slower than ComfyUI on large graphics cards (claimed in issues, not measured here). A ComfyUI the user already has is a later step (D28).

## Unverified

- No build of this tag was started on any machine. Metal on macOS versions older than 26.7.2, glibc on Linux distributions older than Ubuntu 26.04, and the driver floor of the CUDA 12 build are all unverified.
- Whether the Windows CUDA build needs the companion archive, or already carries the DLLs, is unverified. The companion is pinned so either reading works.

## Video

Video uses this same pinned tag and build list (stack entries in [video.json](../stacks/video.json)); there is no second runtime pin. The video command is `sd-cli -M vid_gen`, which the Wan page of the pinned tag requires even for one frame. The fit rule, the CPU-only class, the Mac note and the bounded smoke test are in [video](../video.md). On Apple silicon this runtime's Metal build is slow for video, so option C is recommended there until the MLX card of VID-3.
