# MOSS Image

Modes: [t2i](../modes/t2i.md), [edit-single](../modes/edit-single.md) (ComfyUI only)
Runtime: checked against stable-diffusion.cpp master-1117-0d71f96 (docs/models/moss_image.md; recipes moss-image-base.json, moss-image-sft.json); ComfyUI's own templates run MOSS Image on built-in nodes only.
Stack entry: `image.a.moss-image` holds the stable-diffusion.cpp pins. The candidate `image.a.moss-image.comfy` holds the ComfyUI files, template revisions and edit LoRA. `image.a.moss-image-control.comfy` holds the personal-only Color & Depth Control template and weights.
Prompt family: natural language, tag sequences (Base) or JSON layout, with negative

MOSS Image (Base and SFT) uses a diffusion transformer, the Qwen3.5 9B text encoder with an external `tokenizer.json`, and the FLUX.2 VAE. The supervised fine-tuned **SFT** checkpoint gives clearer text grouping and more organized layouts, while **Base** has no post-training or CFG distillation and is intended for fine-tuning and LoRA work (the maker advises freezing the text encoder when post-training Base). The prompt and parameter guidance below covers text to image. For ComfyUI edits, use the pinned edit template and describe the change and what should stay in the picture. [S7] Three routes are outside the text-to-image guidance: stable-diffusion.cpp editing needs a LoRA (the edit LoRAs listed in `docs/models/moss_image.md` are from third parties, not the maker); the runtime's inline prompt images go through the Qwen3.5 vision weights and are not covered here; and in ComfyUI the `ref_image (for llm)` input reaches only the prompt enhancer, not the diffusion model. [S1] [S4] [S5] [S6] [S7]

## Prompt

Describe the finished image rather than writing a request such as "make me a poster" (the model was trained on image captions). MOSS Image accepts natural language, comma-separated tag sequences on Base (with any prompt enhancer turned off), and an experimental JSON layout format, up to the prompt token ceiling in Numbers. [S4] [S6] [S7]

- Language: the maker recommends English (which has the most training data), with Chinese and other languages also supported. Use English by default under the Skill's language rule. [S6]
- Rendered text and line breaks: the model can insert line breaks automatically, but to place breaks reliably, write real newlines or `\n` directly into the prompt where the break belongs. [S6] [S7]
- Tag sequences (Base): follow the maker's recommended tag order: `Quality -> Score -> Meta -> Year -> Character -> Series -> Artist -> General` (for example `best quality, highres, hatsune miku, vocaloid, @foo bar, 1girl, blue hair`). [S6]
- Prompt weighting (`stable-diffusion.cpp`): `docs/models/moss_image.md` documents a weighting syntax; see the prompt-weight row in Numbers. [S1]
- JSON layout (experimental): pass a JSON object with `summary.caption` and `items` (each holding `label`, `caption`, `bbox`, and `text` for text boxes), `bbox_format: "yxyx"` (`[y_min, x_min, y_max, x_max]`), and `bbox_coord_space: "abs_centralized"` (pixel coordinates with the canvas centre as origin, x increasing right and y increasing downward). The layout canvas dimensions must equal the generation dimensions: changing generation width and height does not rescale box coordinates. [S4] [S6]

## Negative prompt

Active at the guided CFG in Numbers. Keep the negative prompt short: the maker's User Guide recommends `"nsfw, worst quality, bad anatomy, watermark, jpeg artifact"` (also shipped in the ComfyUI templates). By default the runtime also applies negative-branch skip-layer guidance at the layer index in Numbers. [S1] [S6] [S7]

One user reports (robertcreative.com post on film looks, read 2026-12-04) that at the ComfyUI template's guidance the negative prompt steers strongly, and putting the opposite of the desired look or unwanted colour casts in `-n` helped photographic styles hold.

## Modes and phrasing

- [t2i](../modes/t2i.md): pass `--diffusion-model` (Base or SFT), `--llm` (Qwen3.5 9B), `--tokenizer` (Qwen3.5 `tokenizer.json`, required because Qwen3.5 uses a different vocabulary from the embedded Qwen tokenizer), `--vae` (FLUX.2 VAE; `--tae` also satisfies the recipe's `vae`/`tae` requirement), `-p`, optional `-n`, and the Numbers values. `stable-diffusion.cpp` does not include prompt enhancement, so expand brief requests yourself before running (see `../expand-prompt.md`). [S1] [S2] [S3]
- Editing on stable-diffusion.cpp and inline prompt images: not covered by this card. Editing there requires a LoRA, and the edit LoRAs documented in `docs/models/moss_image.md` are from third parties rather than the maker; inline prompt images need the Qwen3.5 vision projector. [S1] For edits in ComfyUI, see "ComfyUI notes".

### ComfyUI notes

- ComfyUI's own templates run MOSS Image on built-in nodes only (no custom nodes are needed). [S7]
- Layout building: the built-in `MOSSImageLayoutPrompt` node, fed by `Create Bounding Boxes`, builds the JSON layout. The coordinate system (`yxyx`, pixels from the canvas centre) and the rule that the layout canvas must equal the generation size are the maker's. [S6] The ComfyUI controls come from the tutorial: draw the background box first and the foreground last (boxes are emitted in drawing order), check `character_boxes` against your own boxes, and keep `enable_prompt_enhancer` off so the JSON reaches the model unchanged. [S7] The node page ([S8], which says it was AI-generated) adds that `width` and `height` on the node must match the generated image; that agrees with the maker's canvas rule. [S6] [S8]
- Prompt enhancer: the text-to-image templates bundle a prompt enhancer running on the same Qwen3.5 text encoder. Switch `enable_prompt_enhancer` off to send your expanded prompt unchanged, because this Skill expands the prompt itself. [S7]
- Reference image input in the text-to-image templates: `ref_image (for llm)` feeds only the prompt enhancer (and is ignored when the enhancer is off); those templates give the diffusion model no image input and cannot copy a reference image. [S7]
- Edits (the pinned edit template of the stack entry `image.a.moss-image.comfy`): the template loads the edit LoRA from Comfy-Org/MOSS-Image with `LoraLoaderModelOnly` and passes the source image and the instruction through `TextEncodeMOSSImageEdit`; its sample instruction names the one change and lists what must stay unchanged. Write edit prompts the same way. [S9]
- Sampling differences: the ComfyUI templates ship different step, CFG and sampler defaults from the official maker values (both sets are in Numbers); keep flow shift at the official value in Numbers (manually added `ModelSamplingAuraFlow` nodes default lower). [S6] [S7]

### Color & Depth Control in ComfyUI

Start with a reference photo. MoGe estimates depth from it. To guide individual objects, paint a map at the output size and connect Painter to `color_map`. Give each region a flat colour and leave unspecified areas black. The colours identify regions. Describe each region's subject, material and intended colour in the prompt. For a hand-painted depth map, use white for near surfaces and black for distant ones. [S10] [S11]

The control end fraction sets when the maps stop guiding the image. End earlier to let the later steps change surfaces and lighting, or keep control longer to follow the geometry more closely. See Numbers for the template setting and the adapter maker's suggestions. This route is for personal projects only because the MoGe depth weights require a non-commercial licence. [S10] [S11] [S12]

## Styles

- Strong (maker and ComfyUI tutorial): English and Chinese typography, complex text rendering and structured layouts; SFT gives clearer text grouping and more organized layouts, while Base is suited for fine-tuning and LoRA work. [S4] [S5] [S7]
- Photographic and film looks: one user reports (robertcreative.com post on film looks, read 2026-12-04) that repeating the look description at both the start and end of the prompt helped, describing visible effects (such as colour casts, grain, contrast, vignette or haze) worked better than naming film stocks or pro cameras, and for monochrome or black-and-white looks colour words had to be removed from the scene description itself or coloured objects remained in colour.
- Weak: not listed by the maker. [S4] [S5] [S6]

## Failures and fixes

- Phrasing as a command ("make me ...") instead of describing the finished picture: rewrite as a concrete visual caption. [S7]
- Misplaced layout boxes or dropped JSON layout: ensure the layout canvas matches the generation width and height, and turn `enable_prompt_enhancer` off in ComfyUI so the JSON is not rewritten. [S6] [S7] [S8]
- Poor automatic text line breaks: insert explicit newlines or `\n` where breaks should occur. [S6] [S7]
- Undercooked output or weak adherence on short prompts: the pinned recipes and ComfyUI templates default below the maker's recommended step count, and short prompts on Base may need higher guidance within the maker's CFG range in Numbers. [S2] [S3] [S6] [S7]
- Missing `--tokenizer`: Qwen3.5 uses a different vocabulary from the embedded Qwen tokenizer, so `stable-diffusion.cpp` requires the external `tokenizer.json`. [S1]
- Colour bleeding into black-and-white looks: one user reports (robertcreative.com post on film looks, read 2026-12-04) that colour words left in the positive scene description still rendered in colour even with `-n`; remove colour words from the scene as well.
- Disabling skip-layer guidance: turning SLG off can look more realistic but may cause details to collapse. [S6] [S7]
- `scripts/check-params.mjs` (card id `moss-image`): blocks a missing diffusion model (`diffusion-model-missing`), a missing Qwen3.5 9B `--llm` text encoder (`llm-missing`), a missing `--tokenizer` (`tokenizer-missing`), a missing VAE or TAE (`vae-missing`), and dimensions not divisible by the size multiple in Numbers (`size-multiple`); warns on a non-blank negative prompt at explicit unit CFG (`negative-ignored`). [S1] [S2] [S3] [S6]

## Numbers

| Setting | Value | Source |
|---|---|---|
| Steps | `20` (`steps` in `moss-image-base.json`, recipe default) and `20` (`steps` in `moss-image-sft.json`, recipe default); maker default `50` and "Best results are achieved with >= 50 steps" (`num_inference_steps=50` in Diffusers examples); ComfyUI templates run `25` steps | [S2] [S3] [S4] [S5] [S6] [S7] |
| Pilot, layout boxes | ComfyUI `0.49.0`, 16 GB card, `2026-12-18`, one seed: a poster of `1024x1024` with six boxes in `17` s at `15.2` GB; every word right and in its box, four dumplings in place of three. | [S7] [P] |
| CFG scale | `3` (`cfg_scale` in `moss-image-base.json`, recipe default) and `3` (`cfg_scale` in `moss-image-sft.json`, recipe default); runtime doc CLI examples use `--cfg-scale 3.0`; maker default `3` (`3.0`), recommended range `3.0` to `6.0` (raise for short prompts); ComfyUI templates use CFG `2.5` | [S1] [S2] [S3] [S4] [S5] [S6] [S7] |
| Sampler | `euler` (`sampling_method` in `moss-image-base.json`, recipe default) and `euler` (`sampling_method` in `moss-image-sft.json`, recipe default); maker recommends Flow-matching `Euler`; ComfyUI templates use `er_sde` with `simple` scheduler | [S2] [S3] [S4] [S5] [S6] [S7] |
| Flow shift | `5.0` (`flow_shift` in `moss-image-base.json`, recipe default) and `5.0` (`flow_shift` in `moss-image-sft.json`, recipe default); runtime doc discrete scheduler defaults to flow shift `5` (`--flow-shift` overrides); maker default `5` (`5.0`); ComfyUI samples at shift `5.0` (a manually added `ModelSamplingAuraFlow` node defaults to `1.73`, set it to `5.0`) | [S1] [S2] [S3] [S4] [S5] [S6] [S7] |
| Size multiple | `16` (`size_multiple` in `moss-image-base.json`, recipe constraint) and `16` (`size_multiple` in `moss-image-sft.json`, recipe constraint); runtime doc, maker READMEs, maker User Guide and ComfyUI tutorial all require positive multiples of `16` | [S1] [S2] [S3] [S4] [S5] [S6] [S7] |
| Default size in recipe | `1024x1024` (`width` and `height` in `moss-image-base.json`, recipe default) and `1024x1024` (`width` and `height` in `moss-image-sft.json`, recipe default); runtime doc and maker Diffusers examples use `1024x1024` | [S1] [S2] [S3] [S4] [S5] |
| Recommended pixel counts | maker recommends `1M`, `1.5M`, or `2M` total pixels at arbitrary aspect ratios, with extrapolation from `0.25M` (`512x512`) to `4M` (`2K`); ComfyUI tutorial repeats `1 MP` to `2 MP` (`1 MP` default) and `0.25 MP` to `4 MP` extrapolation | [S6] [S7] |
| Skip layer guidance (SLG) | negative-branch skip layer `22` (zero-based: `skip_layers = [22]` in `docs/models/moss_image.md`, `uncond_skip_layers=[22]` in maker READMEs and User Guide, `SLG` toggle at layer `22` in ComfyUI); maker User Guide also notes layers `22`, `24` and `26` for two-pass `uncond skip` and standard SLG scale `3` (`0.01`–`1.0`); both recipes list `slg` in `features` | [S1] [S2] [S3] [S4] [S5] [S6] [S7] |
| Control end fraction | `end_percent` defaults to `0.6` in the template. The adapter maker suggests `0.5` for synthetic or mannequin inputs and `1.0` for maps from photos. | [S10] [S11] |
| Prompt weight syntax | `(phrase:1.2)` as the runtime doc's example of its weighting syntax | [S1] |
| Prompt length | up to about `4K` tokens (`4096` tokens `max_length` for the ComfyUI prompt enhancer) | [S7] |
| Required model flags and slots | `--diffusion-model` (Base or SFT), `--llm` (Qwen3.5 9B), `--tokenizer` (Qwen3.5 `tokenizer.json`), `--vae` (FLUX.2 VAE; `--tae` also fills the recipe's `vae`/`tae` requirement); optional `--offload-to-cpu` | [S1] [S2] [S3] |

## Sources

- [S1] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/docs/models/moss_image.md, MIT, read 2026-12-04
- [S2] tests/fixtures/sdcpp-recipes/master-1117-0d71f96/moss-image-base.json (copied from https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/examples/server/recipes/moss-image-base.json), MIT, read 2026-12-04
- [S3] tests/fixtures/sdcpp-recipes/master-1117-0d71f96/moss-image-sft.json (copied from https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/examples/server/recipes/moss-image-sft.json), MIT, read 2026-12-04
- [S4] https://huggingface.co/OpenMOSS-Team/MOSS-Image-Base/raw/85975793d8b3d432f1b6e27f352abaa4c2a4c0d3/README.md, Apache-2.0, read 2026-12-04
- [S5] https://huggingface.co/OpenMOSS-Team/MOSS-Image-SFT/raw/f972bd4b4b9e3852133cc5da954d87bc32cd8fb9/README.md, Apache-2.0, read 2026-12-04
- [S6] https://raw.githubusercontent.com/OpenMOSS/MOSS-Image/a8b4ca1e2b4b6e863fb9ba054addf084fa5a4484/USERGUIDE.md, Apache-2.0, read 2026-12-04
- [S7] https://docs.comfy.org/tutorials/image/moss-image/moss-image, Comfy-Org docs, read 2026-12-04
- [S8] https://docs.comfy.org/built-in-nodes/MOSSImageLayoutPrompt, Comfy-Org docs (page states it was AI-generated; used only where [S6] and [S7] confirm), read 2026-12-04
- [S9] https://github.com/Comfy-Org/workflow_templates/blob/9c8a4c6118b70478780197f17be9685503c6d5c5/templates/image_moss_image_edit.json, MIT, read 2026-12-12
- [S10] https://github.com/Comfy-Org/workflow_templates/blob/9c8a4c6118b70478780197f17be9685503c6d5c5/templates/image_moss_image_color_depth_control.json, MIT, read 2026-12-12
- [S11] https://huggingface.co/Comfy-Org/MOSS-Image/blob/2929efe3cdd506c0a430bcfca70a9a8d805cc095/README.md identifies the adapter maker. The archived maker card at https://web.archive.org/web/20261022100844/https://huggingface.co/darask0/MOSS-Image-color-depth-control gives the region and control-end guidance, Apache-2.0, both read 2026-12-12.
- [S12] https://huggingface.co/microsoft/moge-3-vitg/blob/338f3b634fe6f67af2481d74e923542ff994c57d/README.md, maker's weight licence CC BY-NC-SA 4.0, read 2026-12-11
- Third party, one user: https://www.robertcreative.com/blog/moss-image-film-camera-prompts, read 2026-12-04; prompts not copied (the page sells a prompt pack).
- Left out: image editing on stable-diffusion.cpp (the runtime doc lists third-party edit LoRAs), third-party plugins, a fixed size bucket list, a maker weak-style list, and ComfyUI release version numbers.
- [P] our own runs, 2026-12-18: one 16 GB card, ComfyUI 0.49.0, one seed each; not a source on the web and not a general result
