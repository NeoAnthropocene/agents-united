# Qwen-Image-Layered

Modes: none of the sixteen; related: [transparent-rgba](../modes/transparent-rgba.md), [edit-single](../modes/edit-single.md) (layer decomposition, see Modes and phrasing)
Runtime: checked against stable-diffusion.cpp master-1117-0d71f96 (docs/guides/edit.md; recipe qwen-image-layered.json).
Stack entry: no stack entry yet; the files are named when the stack adds one.
Prompt family: natural-language image caption with negative

## Prompt

Supply the source image. If the user provides a caption, expand it in English into a description of the source scene. Name the foreground, background and the relationship between visible objects. For example, “A cyclist stands in front of a shop window. The sign behind the cyclist reads ‘REPAIRS’.” This description gives the model context for decomposition. The maker's Diffusers example omits the caption and selects English for automatic captioning. Automatic captioning is documented for the maker pipeline only in the sources checked here. [S1] [S2] [S3] [S4]

## Negative prompt

The CLI takes `-n`. The maker's guided Diffusers example uses a single space as its negative prompt (see Numbers for the distinct recipe and maker settings). Leave it blank as a starting point. Use the reference and caption to identify the content, and remove unwanted elements after decomposition by editing the affected layer. [S2] [S3] [S4]

## Modes and phrasing

- [transparent-rgba](../modes/transparent-rgba.md): the maker describes decomposing an existing image into multiple RGBA layers and saves each layer as a PNG in the Diffusers example. This use starts with the whole image, including its background, and separates its components. The pinned CLI help documents the layer-count flag and the resulting output count (see Numbers). The pinned runtime sources do not document whether it writes separate RGBA files or how those files are named. [S1] [S2] [S3] [S4]
- [edit-single](../modes/edit-single.md): reuse its single-reference input pattern. Supply the image with `-r`, and load the recipe's required diffusion model, text encoder and dedicated layered VAE with `--diffusion-model`, `--llm` and `--vae`. The edit guide says this model indexes reference positions in descending order. Describe the source scene for decomposition. In the maker's example, instruction edits to a particular layer happen afterward with Qwen-Image-Edit. [S1] [S2] [S3] [S4]

## Styles

- The maker shows separating subjects and signage into editable layers. It also shows recolouring, moving and resizing individual layers, and says an extracted layer can be decomposed again. [S4]

## Failures and fixes

- If the caption reads like a list of layer assignments, rewrite it as a description of the full input scene. For decomposition, supply the source image as in the maker example and the pinned recipe. [S3] [S4]
- If the image is passed as `-i`, switch to `-r` to follow the documented reference path. Check that `--vae` points to the dedicated layered VAE. [S1] [S2] [S3]
- To set a layer count in the pinned CLI, use `--qwen-image-layers` and read its output-count rule in Numbers. The maker's `layers` setting belongs to the Diffusers example. [S2] [S4]
- `scripts/check-params.mjs` blocks a missing source image (`-r` or `--ref-image` with a path) in every mode, a missing diffusion model, a missing `--llm` text encoder, a missing `--vae` (`--tae` does not count) and a layer count that is not a positive integer. It warns on a nonblank negative prompt at explicit unit CFG. Layered has no size-multiple or bucket check. [S1] [S3] [S4]

## Numbers

| Setting | Value | Source |
|---|---|---|
| Steps | `20` (recipe default in `qwen-image-layered.json`); `50` (maker's Diffusers example, higher than the recipe default) | [S3] [S4] |
| CFG scale | `4` (recipe default in `qwen-image-layered.json`); `4.0` (maker's Diffusers `true_cfg_scale` example, matching the recipe numerically) | [S3] [S4] |
| Sampler | `euler` (recipe default in `qwen-image-layered.json`) | [S3] |
| Flow shift | `3.0` (recipe default in `qwen-image-layered.json`) | [S3] |
| Width and height | `640x640` (recipe default in `qwen-image-layered.json`) | [S3] |
| Resolution buckets | `640` and `1024` (maker's Diffusers `resolution` choices); the maker recommends `640` and uses it in the example. These are scalar settings. | [S4] |
| Layer count | `3` (pinned CLI default for `--qwen-image-layers`), with latent/output count `layers + 1`; `4` (maker's Diffusers `layers` example, distinct from the CLI default). The recipe supplies no layer-count default. | [S2] [S3] [S4] |

## Sources

- [S1] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/docs/guides/edit.md, MIT, read 2026-11-30
- [S2] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/examples/common/common.cpp, MIT, read 2026-11-30
- [S3] tests/fixtures/sdcpp-recipes/master-1117-0d71f96/qwen-image-layered.json (copied from https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/examples/server/recipes/qwen-image-layered.json), MIT, read 2026-11-30
- [S4] https://huggingface.co/Qwen/Qwen-Image-Layered/raw/8f0ca708dfff6ba1dd5f2d85d78f8c108a040bcf/README.md, Apache-2.0, read 2026-11-30
- Left out: size multiples and dimension buckets because the recipe gives no multiple and the maker gives scalar resolutions. The pinned sources give no prompt length limit, layer-count range or runtime RGBA export details.
