# FLUX 3 Image Klein (distilled)

Modes: [t2i](../modes/t2i.md), [edit-single](../modes/edit-single.md), [edit-multi-ref](../modes/edit-multi-ref.md)
Runtime: ComfyUI >=0.48.0 (ComfyUI-only; no stable-diffusion.cpp entry). The node types were checked on the core release in Numbers. One text-to-image and one edit pilot ran on that release with the upsampler off (date and version in Numbers).
Stack entry: `image.a.flux3-klein.comfy` in creative-tech-triage holds the distilled weights, workflow revisions and licence conditions.
Prompt family: a natural-language caption of the finished scene, with optional layout boxes

## Prompt

Describe the finished image in English. Give the framing, subject, background and light. For an edit, describe the reference as it should look after the change. Include the details that should remain in frame. A short instruction alone can change the framing. [S1]

For a planned layout, tag the subject in the caption with an identifier such as `<lantern>`. Give the corresponding box the same identifier and describe what belongs inside it. The coordinate order and scale are in Numbers. [S1]

## Negative prompt

Leave the negative prompt empty for generation. The edit template zeroes the text conditioning on the negative branch. Use the positive caption to specify the result with the distilled guidance setting in Numbers. [S1] [S2] [S3]

## Modes and phrasing

- [t2i](../modes/t2i.md) takes a scene caption. For boxes, draw the layout in `CreateBoundingBoxes`, then connect the text from `Flux3LayoutPrompt` to the generation subgraph’s prompt input. The shipped layout branch ends at a preview. [S1] [S2]
- [edit-single](../modes/edit-single.md) takes the source image through `ReferenceMultiLatent`. Describe the replacement in context, including its material, position and relationship to the rest of the scene. The edit graph can draw a box directly on the source. [S1] [S3]
- [edit-multi-ref](../modes/edit-multi-ref.md) takes additional images on the reference node. Identify each reference by input order and say which content to use from each. For box edits, identify the source reference with `from`, the source region with `src_bbox` and the destination with `tgt_bbox`. A null destination requests removal. If the upsampler is active, give its image batch the same references in order. [S1] [S3]

### ComfyUI notes

The maker recommends expanding short requests into scene captions. Both templates select a rewriter by default. The triage package leaves it optional. With a full caption, turn off `enable_prompt_upsampler` for generation. For editing, set `ComfySwitchNode` to true to select the layout caption directly. To use the optional rewriter, select the extra from Numbers in the second encoder loader. [S1] [S2] [S3]

## Styles

For a style transfer, describe the visible palette, stroke and surface texture you want from the reference. Include the intended framing in the caption even when the reference already shows it. [S1]

## Failures and fixes

- If the edit reframes the scene, expand the instruction into a caption that includes the original viewpoint and surroundings. [S1]
- If a box edit spills beyond its boundary, review the surrounding pixels. Boxes guide position and scale. Small subjects may disappear and rendered lettering may distort. [S1]
- Letters that nobody asked for appear on books, signs and dials: say "no text" and name the surface. [P]
- "The same woman now sits on a bench" frames her close. Say "full figure" and where she stands in the frame. [P]
- It did not turn a teapot to another side, and did turn a carton. For a new angle see [the local scenarios](../local-scenarios.md). [P]
- If a generation ignores the drawn boxes, check that the layout text reaches the sampler subgraph. If an edit has an unexpected aspect ratio, inspect the latent output of the reference node. [S2] [S3]

## Numbers

| Setting | Value | Source |
|---|---|---|
| Core node check | ComfyUI `0.48.2`, checked by Team SCOUT for the node types in both templates | [S2] [S3] |
| Pilot | ComfyUI `0.48.2`, ran on `2026-12-12` (one text-to-image and one edit pilot with the upsampler off; `1024 x 1024` generation and `1360 x 768` single-reference edit) | [S2] [S3] |
| Pilot, `2026-12-18` | ComfyUI `0.49.0`, 16 GB card, int8, one seed each: text to image `4` to `5` s; an edit from one picture `7` to `9` s, from two `12` to `15` s; at most `11.6` GB. A person was taken out cleanly, a pencil sketch became a photograph, and one person replaced another in a kept scene. | [S2] [S3] [P] |
| Distilled sampling | Both templates use `16` steps, CFG `1`, `euler`, `simple` and denoise `1`. The text-to-image instance overrides the nested sampler’s saved `15` steps and `er_sde`. | [S1] [S2] [S3] |
| Canvas | Generation selects `1:1` at `1 MP`, giving `1024 x 1024`. In editing, the `1024 x 1024` empty latent is disconnected. The sampler uses the reference latent resized to `1 MP`. | [S2] [S3] |
| References | The maker supports up to `10`. The edit graph ships with `1` image. Refer to the first as `<ref_image_0>`, then `<ref_image_1>` and so on. | [S1] [S3] |
| Layout coordinates | Each box gives `[top, left, bottom, right]`, normalized to `0–1000`. | [S1] |
| Optional upsampler | Both templates name `qwen3.5_9b_flux3_prompt_upsampler_w4a8.safetensors`. The lane skips that file and lists `qwen3.5_9b_flux3_prompt_upsampler_int8_convrot.safetensors` as a separate extra. | [S1] [S2] [S3] |

## Sources

- [S1] https://huggingface.co/black-forest-labs/flux-3-image-klein-comfy/blob/09192d1abae1e57e1a2fcbc5b701cd1d9e2abd51/README.md, maker model card, read 2026-12-12
- [S2] https://github.com/Comfy-Org/workflow_templates/blob/9c8a4c6118b70478780197f17be9685503c6d5c5/templates/image_flux3_klein_distilled_t2i.json, MIT, read 2026-12-12
- [S3] https://github.com/Comfy-Org/workflow_templates/blob/9c8a4c6118b70478780197f17be9685503c6d5c5/templates/image_flux3_klein_distilled_image_edit.json, MIT, read 2026-12-12
- Left out: the base checkpoint and its workflows, which use different sampling settings.
- [P] our own runs, 2026-12-18: one 16 GB card, ComfyUI 0.49.0, one seed each; not a source on the web and not a general result
