# Ideogram 4.6 dev

Modes: [t2i](../modes/t2i.md), [edit-single](../modes/edit-single.md), [edit-multi-ref](../modes/edit-multi-ref.md)
Playbook: [from the request to the function](../ideogram-playbook.md), with the script that runs it
Runtime: ComfyUI >=0.48.0 (ComfyUI-only; pilot on 0.48.2; RTX 20-series/Turing needs 0.48.1 or later; no stable-diffusion.cpp entry).
Stack entry: creative-tech-triage stack entry `image.a.ideogram-46.comfy`.
Prompt family: short natural language expanded by Magic Prompt into structured JSON captions, or hand-written JSON captions; instruction edits with snapback

Ideogram 4.6 dev runs in ComfyUI on a single-stream Diffusion Transformer, a `Qwen3-VL-8B` text encoder (`CLIPLoader` type `ideogram4`), and the `flux2-vae` autoencoder, without classifier-free guidance. Both pinned ComfyUI templates enable `Ideogram46MagicPrompt` by default (loading `qwen3vl_8b_ideogram_4.6_magic_prompt_lora_bf16.safetensors` onto the text encoder via `LoraLoader`) so plain requests expand into the structured JSON caption the backbone reads, while keeping the raw encoder free of the LoRA when encoding the expanded caption. Switch `ComfySwitchNode` off only when sending a hand-written literal prompt or JSON caption unchanged. The Magic Prompt seed is fixed at 42 and its caption is cached, so changing only the sampling seed reuses that caption; change the Magic Prompt seed for a new caption. Use English by default under the Skill's language rule. [S1] [S2] [S3] [S4]

## Prompt

Write clear natural-language briefs for Magic Prompt to expand, or supply a native structured JSON caption with `Ideogram46MagicPrompt` switched off. [S1] [S4]

- **Text to image (typography and layout)**: place words to print inside double quotes and say where each block sits on the canvas; prefer short headline copy over a brief standfirst. Specify hex color codes instead of generic color names, or pass a `color_palette` array of hex colors in JSON prompts. Structured JSON captions also accept `bbox` layout coordinates and `compositional_deconstruction` for explicit placement. [S1] [S4]
- **Image edits**: write only the requested change, never a re-description of the whole input image, and state what must stay intact. Make focused single edits one run at a time, and feed each result back when building multi-turn changes. Quote exact lettering revisions clearly, name both the starting and target material or style (such as from brushed steel to pale oak), and keep prompts concise. [S1] [S4]
- **Multiple references**: wire additional reference images to both `Ideogram46MagicPrompt` and `ReferenceMultiLatent` in the same order, keeping the picture being edited first, and name each image by position (for example image one, image two). [S1] [S4]

## Negative prompt

Classifier-free guidance is absent in Ideogram 4.6 dev (single transformer pass per step through `BasicGuider`). Do not add negative prompt inputs or CFG guidance nodes; describe desired colors, lettering, and preserved regions directly in the positive prompt or edit instruction. [S1] [S2] [S3]

## Modes and phrasing

- [t2i](../modes/t2i.md): load the text-to-image template, pick an aspect ratio and megapixel target in `ResolutionSelector` (generating latents on the pixel multiple in Numbers through `EmptyFlux2LatentImage`), write the brief in `PrimitiveStringMultiline`, and sample with `Ideogram4Scheduler`, `KSamplerSelect` (`euler`), `BasicGuider`, and `SamplerCustomAdvanced`. Higher megapixel presets keep small lettering sharper at extra sampling time. [S2] [S4]
- [edit-single](../modes/edit-single.md): load the edit template, connect the picture to edit into `LoadImage` and wire it as the edit target into `Ideogram46MagicPrompt`, `ReferenceMultiLatent` (with `flux2-vae` connected and `"keep resolution"` enabled), and `Ideogram46Snapback`. Align custom inputs to the latent grid multiple in Numbers (the template includes a bypassed `ResizeImageMaskNode` configured for that multiple). `Ideogram46Snapback` restores pixels whose blurred mean RGB change remains under the threshold in Numbers so skin, hair, and untouched backgrounds remain unchanged. [S3] [S4]
- **Blending a pasted object (FUSION LoRA, bring your own)**: for a photo with a cut-out object pasted on it, a community LoRA, FUSION (`IG46_FUSION_v0.1.safetensors`, `85,272,664` bytes, SHA-256 `7ea5cf5aea494bacf2a2419bc120b9f24bc7ad3a9e1604c31e9b579e55bcd00b`), relights the object and grounds it in the scene. Its repository states no licence; the maintainer decided on 2026-12-12 to treat it as under the Ideogram 4.6 Non-Commercial Model Agreement, so it needs the same acceptance as the base model and carries the same revenue conditions. The stack does not fetch it (an Ideogram package holds one LoRA, the Magic Prompt LoRA): the user brings it into `ComfyUI/models/loras/`, and its hash is checked against the one above. The workflow is the pinned edit template, unchanged except for one `LoraLoaderModelOnly` node between `UNETLoader` and `BasicGuider` at the strength in Numbers. Start the prompt with the trigger sentence "Blend the object into the image seamlessly", then add light or placement words ("add sun rimlight from behind", "fix perspective"), and switch Magic Prompt off so the sentence reaches the encoder as written. The maker calls it an early version that does not match his newer H3 work, but says it shifts no pixels or colours. [S3] [S5]
- **Natural skin (skin LoRA, bring your own)**: `ID46dev_NB3_000001400.safetensors` (`211,734,048` bytes, SHA-256 `c390c3b27166e311a49689ba4bf770aea19c7acc76b69de0e9a21c5d6695649f`) puts pores and fine lines on faces that came out waxy. Trigger word: `skntxtr`, at the start or end of the prompt. Its maker says to switch Snapback off, to leave out words such as smooth, flawless or softbox, and that it can shift eyes, nose and mouth a little: lower the strength in Numbers when the face must match. It was trained on pictures made by Google's Nano Banana 3. Its card says "license: other" and names no licence; the maintainer decided on 2026-12-18 to treat it, like FUSION, as under the Ideogram 4.6 Non-Commercial Model Agreement, so it needs the same acceptance as the base model and carries the same revenue conditions. Tell the user that the card itself names no licence before it is used in paid work. [S6]
- **Two-step drafts (speed LoRA, bring your own)**: `ideogram_4.6_dev_dmd2_2steps_linoyts.safetensors` (`pytorch_lora_weights.safetensors` in its repository, `80,249,680` bytes, SHA-256 `be7ea57b8dbdf21ef669451fb28c0fa5a6d41babc2696f4c8c7a9537441da6f4`), under the Ideogram 4.6 Non-Commercial Model Agreement like the base model. It is published for diffusers; ComfyUI loads none of its keys until `scripts/refit-ideogram-lora.mjs` has re-laid it (the playbook has the command). Use it to choose between variations, not for delivery. [S7]
- **Commercial vs non-commercial use**: Ideogram 4.6 dev weights sit in a gated Hugging Face repository under the Ideogram Non-Commercial Model Agreement. Commercial use is allowed only while your Annual Revenue with affiliates is under US$1,000,000 and, separately, any employer you use the Model for or client or third party for whom you operate, host, deploy or fine-tune it is also under the threshold. Commercial use cannot offer a Model Service, charge for access to the model itself, or evade the threshold; charging for your own products, services or outputs is allowed. Keep qualifying records and, within 30 days of a written request (at most once a year unless breach is suspected), provide an authorized-officer-signed certification and reasonable supporting documentation. If eligibility stops at a calendar month's end, rights continue for 60 days after that month then end absent a separate agreement; rights return when you qualify again, and outputs made while you qualified remain commercially usable. [S1]

## Styles

- **Strong (maker and ComfyUI tutorial)**: readable typography on posters, covers, and packaging; explicit hex-palette and layout-driven graphics; precise local object, color, material, and lettering edits while preserving untouched details; colorways and multi-turn refinements. [S1] [S4]
- **Weak styles**: none listed as a fixed list in the maker card or ComfyUI tutorial; the maker notes that the hosted API behaves differently from the open weights on the same prompt and references. [S1]

## Failures and fixes

- **Edit changes the whole picture or ignores reference**: check that `flux2-vae` is connected to `ReferenceMultiLatent` (without it references are ignored silently) and write only the requested delta rather than describing the unchanged scene. [S4]
- **Edit smears small details outside the target area**: verify `Ideogram46Snapback` is active and keep changes to one focus per run. [S3] [S4]
- **Unwanted rewriting of custom JSON captions**: toggle Magic Prompt off (`PrimitiveBoolean` / `ComfySwitchNode` set to false) so the literal caption reaches `CLIPTextEncode`. [S1] [S2] [S4]
- **Misspelled text or drifting palette**: quote exact copy, cut down long paragraphs into a few headline words, and use explicit hex codes rather than loose color names. [S4]
- **A pasted object changes colour or material in an edit**: without a blending LoRA the model may repaint the object; add the FUSION LoRA above and keep the trigger sentence first. [S5]
- **A skin, light or style change disappears**: Snapback compares blurred colours and puts soft changes back. Switch it off for these, as the playbook does. [S6]
- **A LoRA changes nothing at all**: look for "lora key not loaded" in ComfyUI's log; the file is in another library's layout. Re-lay the speed LoRA as above. [S7]
- **Gate or older ComfyUI errors**: sign in, open the repository page, and click **Agree and access repository** to accept its terms; signing in alone is not enough. Then `hf` can fetch. Update ComfyUI to meet the floor in `Runtime`; RTX 20-series (Turing) cards need 0.48.1 or later. [S1] [S4]

## Numbers

| Setting | Value | Source |
|---|---|---|
| Steps | `12` (`Ideogram4Scheduler` default in both ComfyUI templates and maker `V4_6_TURBO_12` preset) | [S1] [S2] [S3] [S4] |
| CFG scale | None (`BasicGuider`, single pass per step, no classifier-free guidance) | [S1] [S2] [S3] |
| Sampler and schedule | `euler` (`KSamplerSelect`), `Ideogram4Scheduler` with `mu: 1.25`, `std: 2.25`, `alpha: 0.25` | [S2] [S3] [S4] |
| Default t2i canvas | `ResolutionSelector` preset `2:3 (Portrait Photo)` at `2 MP`, latent size multiple `32` (`EmptyFlux2LatentImage`) | [S2] [S4] |
| Supported sizes and aspect | Up to `4096x4096` total area (`4K`), sides `256` to `8192` in multiples of `16` (maker) or `32` (ComfyUI reference latent grid), aspect ratio up to `6:1`, up to `20480` total reference tokens | [S1] [S4] |
| Default edit resolution | `ReferenceMultiLatent` set to `"keep resolution"` matching `LoadImage`; optional bypassed resize multiple `32` | [S3] |
| Magic Prompt LoRA strengths | `LoraLoader` `strength_model: 0`, `strength_clip: 1`; `Ideogram46MagicPrompt` enabled (`true`) with `seed: 42`, `max_length: 8192`, `temperature: 0.7`, `top_k: 20`, `top_p: 0.8` | [S2] [S3] |
| Edit Snapback defaults | `Ideogram46Snapback` `change_threshold: 15`, `blur: 8`, `feather: 60`, `shade_match: true` | [S3] [S4] |
| FUSION LoRA strength | `0.7` to `1.4` (`LoraLoaderModelOnly` `strength_model`) | [S5] |
| Skin LoRA strength | `0.75` to `0.80` close-up, `0.60` to `0.65` three-quarter or full body, `0.45` to `0.55` when the face must match | [S6] |
| Speed LoRA | strength `1`, `2` steps | [S7] |
| Licence commercial revenue cap | Your Annual Revenue with affiliates and, separately, an employer or client must each be under `1,000,000` USD; rights continue `60` days after the end of the month eligibility stops | [S1] |

## Sources

- [S1] https://huggingface.co/ideogram-ai/Ideogram-4.6-dev/blob/3293483fef40536b15b2edbb9696ecb870432493/README.md (Model Card and Prompting Guide), read 2026-12-12
- [S2] https://github.com/Comfy-Org/workflow_templates/blob/9c8a4c6118b70478780197f17be9685503c6d5c5/templates/image_ideogram_4_6_text_to_image.json, MIT, read 2026-12-12
- [S3] https://github.com/Comfy-Org/workflow_templates/blob/9c8a4c6118b70478780197f17be9685503c6d5c5/templates/image_ideogram_4_6_image_edit.json, MIT, read 2026-12-12
- [S4] https://docs.comfy.org/tutorials/image/ideogram/ideogram-4-6, Comfy-Org docs, read 2026-12-12
- [S5] https://huggingface.co/siraxe/FUSION_ideogram_4.6/blob/65b3d908daab05ea60c11c96aac18645d9764ff6/README.md (FUSION Ideogram-4.6 card; no licence stated), read 2026-12-12
- Pilot (2026-12-12, Team SCOUT, one 16 GB NVIDIA card, ComfyUI 0.48.2): a copper teapot cut out and pasted onto a sunlit desert photo, edited with the pinned template, Magic Prompt off and the trigger sentence alone, one seed. Without the LoRA the teapot came back silver; with FUSION at strength 1.0 and 0.7 it stayed copper, took the warm light of the scene and got a shadow on the sand, each run about 7 s once loaded. One picture, one seed: not a measure of quality.
- [S6] https://huggingface.co/rdg0409/ideogram-4.6-dev-skin-texture-lora/blob/8949ffd476bdd3505fb8014133c69f8498117bde/README.md (skin LoRA card; "license: other", no name), read 2026-12-18
- [S7] https://huggingface.co/linoyts/Ideogram-4.6-dev-DMD2-2steps/blob/71a948e610c03e1945822c07a99b6876291c0327/README.md (speed LoRA card), read 2026-12-18
- Pilot (2026-12-18, Team RETOUCH, one 16 GB NVIDIA card, ComfyUI 0.49.0): every function of the playbook, one or two seeds each; results and limits are on the playbook page. The speed LoRA as published gave the same picture, byte for byte, as no LoRA; re-laid it works.
- Left out: bf16 diffusion (`18,563,372,656` bytes) and bf16 text encoder (`17,534,334,616` bytes) weights, older Ideogram 4 templates (`image_ideogram4_*`), fp8/nf4 variants, OpenRouter/Hive external API options, and unmeasured runtime speed benchmarks.
