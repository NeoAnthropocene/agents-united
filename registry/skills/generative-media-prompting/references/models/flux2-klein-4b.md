# FLUX.2 klein 4B

Modes: [t2i](../modes/t2i.md), [i2i](../modes/i2i.md), [edit-single](../modes/edit-single.md), [edit-multi-ref](../modes/edit-multi-ref.md)
Runtime: checked against stable-diffusion.cpp master-1117-0d71f96 (docs/models/flux2.md, docs/guides/edit.md, docs/models/sd.md, examples/common/common.cpp; flags not confirmed there are marked).
Stack entry: creative-tech-triage stack entry `image.a.flux2-klein-4b` holds the files and revisions.
Prompt family: natural language without negative

## Prompt

Write front-loaded natural-language prose adapted from Black Forest Labs guidance (paraphrased from `docs.bfl.ai` and adapted from `black-forest-labs/skills`, MIT, Copyright (c) 2026 Black Forest Labs Inc.): place subject first, then action, style, and context. Keep prompts within the word range in Numbers and omit quality buzzwords. Name concrete camera, lens, or film stock cues for photographic scenes. Tie hex colour codes directly to a single named object for brand colour control. Enclose exact rendered typography in quotation marks with placement and style. Use English by default (D47).

## Negative prompt

Ignored: FLUX.2 klein 4B is step- and guidance-distilled and runs at unit cfg in Numbers, so `-n` has no effect. Describe unwanted elements by stating the desired positive state instead.

## Modes and phrasing

- [t2i](../modes/t2i.md): front-loaded prose using `--diffusion-model`, `--llm`, and `--vae` from `image.a.flux2-klein-4b` at the distilled step count and cfg setting in Numbers.
- [i2i](../modes/i2i.md): pass `-i in.png` and `--strength`; describe the complete target image.
- [edit-single](../modes/edit-single.md): pass `-r in.png`; name one unambiguous target, state what changes into what, and list what must remain unchanged.
- [edit-multi-ref](../modes/edit-multi-ref.md): repeat `-r` in order (first is image 1, second is image 2) and assign each reference a clear role (subject, product, setting, or style).

## Styles

- Strong (maker claim, paraphrased): photorealism, product and brand colour accuracy via hex codes, quoted typography, and reference edits.
- Weak: not separately documented by the maker for klein 4B.

## Failures and fixes

- Dimensions not matching the pixel multiple in Numbers (especially standard 1080p height): blocked by `check-params.mjs`; round height up to the valid multiple in Numbers.
- Exceeding the pixel-area ceiling in Numbers: stay at or below the recommended megapixel ceiling.
- Sending `-n`: silently ignored at unit cfg; rewrite exclusions in positive terms.
- Over-stepping a distilled checkpoint: use the distilled step count in Numbers rather than multi-dozen step counts.
- Omitting preservation clauses in `-r` edits: state what stays fixed to reduce unintended scene drift.

## Numbers

| Setting | Value | Source |
|---|---|---|
| Steps | `4` (Klein 4B/9B default in `docs/models/flux2.md`, `flux2-klein-4b.json`, and `image.a.flux2-klein-4b`; Klein Base uses `20`) | [S1] [S2] [S5] |
| CFG scale | `--cfg-scale 1.0` (`cfg_scale: 1` in `flux2-klein-4b.json`; guidance-distilled, no negative prompt; Klein Base uses `--cfg-scale 4.0`) | [S1] [S2] [S5] |
| Required model flags | `--diffusion-model`, `--llm`, `--vae` (slots in `flux2-klein-4b.json`, flags in `image.a.flux2-klein-4b`); `-r` for reference edits (`docs/models/flux2.md`, `docs/guides/edit.md`); optional `--img-cfg-scale` | [S1] [S5] [S6] |
| Native and bucket sizes | `1024x1024` (default in `flux2-klein-4b.json`), `1536x1536`, `1536x864` (16:9), `864x1536`, `1536x1152` (4:3), `2048x864` (21:9) | [S3] [S5] |
| Size multiple | `16` (confirmed by `size_multiple: 16` in `flux2-klein-4b.json`; min `64` px; max `4` MP, best at `2` MP or less; `1920x1080` must become `1920x1088`) | [S3] [S4] [S5] |
| Recommended prompt length | `30` to `80` words (FLUX.2 guidance) | [S3] |
| Multi-reference limit | about `6` images stated for FLUX.2 dev; klein 4B specific ceiling not sourced yet | [S3] |
| Sampler / shift | `--sampling-method euler` (Klein edit in `docs/models/flux2.md`, default in `flux2-klein-4b.json`, default for Flux in `common.cpp`); `--flow-shift` default `auto` (`flow_shift` feature in `flux2-klein-4b.json`) | [S1] [S5] [S7] |

## Sources

- [S1] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/docs/models/flux2.md, MIT, read 2026-11-30
- [S2] https://huggingface.co/black-forest-labs/FLUX.2-klein-4B, Apache-2.0, read 2026-11-30 (via web search)
- [S3] https://docs.bfl.ai/, proprietary (paraphrased), read 2026-11-29 (research thread, not re-read)
- [S4] https://github.com/black-forest-labs/skills, MIT (Copyright (c) 2026 Black Forest Labs Inc.), read 2026-11-30 (via web search)
- [S5] tests/fixtures/sdcpp-recipes/master-1117-0d71f96/flux2-klein-4b.json (copied from https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/examples/server/recipes/flux2-klein-4b.json), MIT, read 2026-11-30
- [S6] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/docs/guides/edit.md, MIT, read 2026-11-30
- [S7] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/examples/common/common.cpp, MIT, read 2026-11-30
