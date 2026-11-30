# Transparent RGBA (`transparent-rgba`)

Use when: generating an isolated foreground asset with a real alpha transparency channel rather than a solid backdrop.
Cards that support it: none of the first eight cards; later cards (PRM-2) add models (Qwen-Image 2.1).

## How to phrase it
- State clearly in the prompt that the output is an RGBA asset with an alpha channel and a transparent background, then describe only the isolated foreground subject [S1].
- Paraphrase this pattern in your own words; model-specific wording templates and sizes belong to the PRM-2 card [S1].

## stable-diffusion.cpp flags
- Save the output as PNG or WebP so the alpha channel is preserved.
- Model-specific flags and sizes belong to the PRM-2 card; do not run transparent RGBA generation against the first eight cards [S1].

## Pitfalls
- Saving the result as JPEG strips the alpha channel.
- Prompting any of the first eight cards for a transparent background paints a fake grey-and-white checkerboard instead of alpha; generate on a plain solid background and run a matting tool instead [S1].

## Sources
- [S1] https://github.com/QwenLM/Qwen-Image-2.1, Qwen Research Licence, read 2026-11-29
