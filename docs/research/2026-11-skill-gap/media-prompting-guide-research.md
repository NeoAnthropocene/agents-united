# Prompting best practices for image and video models: research for a new Skill

Thread "Research local image models for triage", round 3, 2026-11-29. Research only: nothing installed, run or committed.
Repo state checked: `dev` @ 55bbb70. Runtime checked: stable-diffusion.cpp (sd.cpp) @ fb226da.
Evidence tags: **VERIFIED** means read in a first-party source this session (maker repo, model card, maker docs, sd.cpp docs or code). **CLAIMED** means third-party, memory, or a search snippet.
Working notes behind this report (scratchpad, may be cleared): `notes/prompt-image.md`, `notes/prompt-video.md`, `notes/prompt-landscape.md`.

---

## 1. The short answer

Yes, it can be done, and it fits best as **one new Skill, `generative-media-prompting`**, that loads after `creative-tech-triage` has picked a model. Triage answers "which model and which files". The new Skill answers "how do I write the prompt, which mode and flags, which size, frames and settings, and which styles work".

Why a separate Skill and not more text in triage:
- The knowledge is large (about 25 image families and 10 video families, each with several modes). Only one model's file is needed per job, so it belongs in `references/` files read on demand.
- It is useful outside Option A too. Hosted models (Gemini, GPT Image, Seedream, Kling) follow the same principles, and the repo's `image-generation` Skill already holds the hosted recipes.

How it is categorised, the way you suggested:
1. **By prompt family** (how the text encoder reads text): tag prompts (SD1.5/SDXL), natural language with no negative prompt (FLUX, Z-Image Turbo), natural language with a real negative prompt (SD3.5, Qwen-Image, Chroma), instruction edit, Wan video, LTX video with audio, and structured prompts (LingBot JSON, MiniMax-H3 fields).
2. **By mode**: text-to-image, image-to-image, inpaint and outpaint, single and multi-reference edit, ControlNet, upscale; text-to-video, image-to-video, first-last-frame, reference-to-video, video edit (VACE), speech-to-video, video with audio. Each mode has one file with the phrasing rule and the sd.cpp flags.
3. **By model**: one short card per model with modes, prompt style, negative prompt, steps and cfg, sizes, frame rules, styles and known failures.

Three findings matter most:
- **sd.cpp runs none of the makers' prompt rewriters.** Z-Image, Qwen, FLUX.3, ERNIE, LongCat, Wan, LTX and Hunyuan all expand short prompts with an LLM. FLUX.3 Klein is "noticeably weaker" without it, and Qwen edits "may become unstable". So the Skill must teach the agent to do that expansion itself, using the makers' own rewriter rules. The Wan, LTX and Qwen rewriter prompts are Apache-2.0, so they can be quoted.
- **Few-step and distilled models take no negative prompt.** Z-Image Turbo, FLUX klein, the Turbo variants and Lightning LoRAs all run at `--cfg-scale 1`, where a negative prompt does nothing. Base models (cfg 3 to 6) do use one. One rule covers about 30 models.
- **Some models fail quietly when a flag or format is wrong.**
  - Qwen-Image-Edit-2511 degrades "significantly" without `--model-args qwen_image_zero_cond_t=true`.
  - LLaDA edits do nothing at 512 px.
  - LingBot-Video expects JSON captions.
  - In sd.cpp the Wan 2.2 A14B low-noise file goes in `--diffusion-model` and the high-noise file in `--high-noise-diffusion-model`.
  - Frame counts must be 4n+1 (Wan, Hunyuan, LingBot) or 8n+1 (LTX).

No public Skill covers this. Black Forest Labs publishes first-party Skills for FLUX (MIT, VERIFIED), and a few third-party ComfyUI Skills cover older models. None maps modes to sd.cpp flags or covers Wan, LTX, Z-Image or Qwen-Image together (section 9).

---

## 2. Where the Skill sits

| Step | Skill | Output |
|---|---|---|
| 1 | `creative-tech-triage` | Picks Option A to D and, for A, a model and quantisation from `references/stacks/image.md` or `video.md`. Each stack entry gets a new field `promptGuide: "models/z-image.md"`. |
| 2 | **`generative-media-prompting`** (new) | Reads `modes/<mode>.md` and `models/<model>.md`. Writes the final prompt, negative prompt, size, frames, fps and settings, and assembles the sd.cpp command line or `sd-server` request. |
| 3 | `image-generation`, `image-creation`, `video-generation` (existing) | Hosted calls, provenance, go-ahead rules and QA stay where they are. The new Skill links to them and does not copy them. |

**Target Bundles:** the same as `creative-tech-triage` (`digital-agency`, `full`). The new Skill could also go into `growth-marketing` and `performance-paid-acquisition`, where `image-generation` is already loaded, for the hosted principles. Question 3 in section 12.

**Overlap, checked in the repo** (VERIFIED, dev @ 55bbb70):
- `image-generation` has 16 hosted recipes (Gemini, OpenAI, Seedream), a parameter table and the "never generate" rules (no real people, logos, client products, text).
- `image-creation` has a prompt-parts table and a placement-to-ratio table (feed 4:5, story 9:16, banner 16:9).
- `video-generation` covers governance and QA only, with no model prompting.
- `motion-design-direction` is about HTML/Remotion direction. Its camera-move names can be reused.

**Gaps nothing in the repo covers:**
- local models, tag prompts and negative prompts;
- steps, cfg and shift;
- native sizes and multiples;
- frame and fps rules;
- phrasing for image-to-video, first-last-frame, reference-to-video, VACE and speech-to-video;
- sd.cpp flags.

**Side finding:** the repo's hosted model versions are one step behind. OpenAI's docs list gpt-image-2.6, while the repo pins 2.5. Seedream's docs list 5.5 and 1.5K sizes. A small update to `image-generation` (candidate 3).

---

## 3. Proposed layout

Repo layout rule (CONTEXT.md, VERIFIED): `SKILL.md` has at most 90 lines and 6,000 characters, its description starts with "Use when", and the Skill has `references/`, `examples/`, `scripts/` (Node `.mjs`) and `evals/evals.json`.

```
generative-media-prompting/
  SKILL.md                         router: model -> family -> mode -> size -> expand -> assemble -> check
  references/
    principles.md                  8 cross-model rules (section 4)
    expand-prompt.md               how to replace the maker's rewriter, per family (section 6)
    vocabulary.md                  shot sizes, angles, lenses, light, camera moves, styles (section 8)
    sizes.md                       image buckets per model, video frame/fps/multiple rules (section 7)
    sdcpp-flags.md                 flag matrix per mode, memory flags, DGL-only features (section 5)
    modes/
      t2i.md  i2i.md  inpaint-outpaint.md  edit-single.md  edit-multi-ref.md
      control.md  upscale.md  transparent-rgba.md
      t2v.md  i2v.md  first-last-frame.md  reference-to-video.md
      video-edit-vace.md  speech-to-video.md  video-with-audio.md  multi-shot.md
    families/
      clip-tags.md                 SD1.5, SD2, SDXL, Turbo, Anima, AnimateDiff
      natural-distilled.md         FLUX.1/.2/.3, Z-Image Turbo, all Turbo/Lightning variants
      natural-cfg.md               Z-Image base, SD3.5, Qwen-Image, Chroma, ERNIE, LongCat, Ovis, HiDream
      instruction-edit.md          Kontext, Qwen-Edit, FLUX.2/3 edit, LongCat-Edit, Mage-Flow-Edit, LLaDA
      wan.md  ltx.md  structured.md (LingBot JSON, MiniMax-H3 fields)
    models/                        one card per model (about 30 files, 40-80 lines each)
      z-image.md  flux2-klein.md  flux3-klein.md  flux1.md  kontext.md  qwen-image.md
      qwen-image-edit.md  qwen-image-2.1.md  sd15.md  sdxl.md  sd35.md  chroma.md ...
      wan21.md  wan22.md  wan-vace.md  wan-s2v.md  ltx2.md  hunyuan-video.md  lingbot.md  minimax-h3.md ...
    hosted.md                      pointer to image-generation recipes + principles for Gemini/GPT/Seedream/Kling
  examples/                        one worked prompt per mode, before/after expansion
  scripts/
    check-params.mjs               checks size multiples, frame rule, cfg vs negative prompt, required flags
  evals/evals.json
```

**Card template** for each `models/*.md` (it mirrors the research notes):
```
# <Model>  (modes: ...)            Source: <url>, <licence of text>, read <date>, VERIFIED/CLAIMED
Prompt: style | order | ideal length | encoder and token limit | languages | maker rewriter
Negative: yes/no | maker default (verbatim if quotable)
Settings per mode: steps | cfg | sampler | shift | sd.cpp flags
Sizes: buckets WxH | multiple | min/max ; video: frames rule | fps | max length
Styles: strong | weak
Mode phrasing: edit / reference / motion / first-last-frame templates
Failures and fixes
```

**Machine-readable defaults already exist.** sd.cpp ships 107 recipe JSONs in `examples/server/recipes/`, with `slots`, `defaults` (sampler, cfg, steps, width, height) and `features`, plus a `defaults.md` table (VERIFIED). But steps above 20 are clamped to 20 and sizes above 1024² are clamped to 1024², so they are floors, not the maker's numbers. Proposal: `check-params.mjs` reads the pinned recipe for the floor, and each card gives the maker's real numbers. That keeps the Skill small and keeps it in step with the sd.cpp pin. Small conflict seen: the Z-Image Turbo recipe says 9 steps while the sd.cpp guide says 8. That is the diffusers count (9) against the real forward passes (8). The card should explain this.

---

## 4. Cross-model principles (`principles.md`)

1. **Know the encoder before writing.**
   - CLIP (SD1.5/SDXL): tags, 77-token chunks, `(word:1.2)` weights.
   - T5, LLM or VL encoders (FLUX, Qwen, Z-Image, Wan, LTX, Hunyuan): full sentences, and long prompts are welcome.
   - Z-Image Turbo truncates at 512 tokens by default.
   - FLUX.2 likes 30 to 80 words; Wan 80 to 200; LTX 4 to 8 sentences (150 to 220 words when the enhancer is used).
2. **Most important first.** Subject, then action, setting, light, camera/lens, style, then details.
   - BFL: "Subject + Action + Style + Context", front-loaded.
   - Wan 2.2: the style goes first, then up to 4 lighting, shot or composition keywords, then the prose.
   - Hunyuan: Subject + Motion + Scene + [Shot] + [Camera] + [Light] + [Style] + [Atmosphere].
   - Gemini: Subject + Action + Location + Composition + Style.
3. **Negative prompts only when cfg is above 1.** For distilled or Turbo models (`--cfg-scale 1`), describe the wanted state in positive words ("an empty street", not "no cars"). For base models, use the maker's default negative. Wan's is in Chinese and is used with English prompts too. Chroma, Anima, Qwen-Image-2512 and LingBot have their own.
4. **Visible things only.** Write no "masterpiece" or "beautiful" for natural-language models; FLUX.3 and Wan 2.2 say so explicitly. Turn emotions into physical cues ("eyebrows angle downward"): LTX, Hunyuan.
5. **Text in images:** put the exact words in quotes, then the placement, font style and colour. LongCat only renders quoted text. Qwen edits use English double quotes and keep the original language. For brand or client work, still add real text as an overlay (repo rule).
6. **Edits:** (1) name the target so only one thing matches, (2) say what changes into what, (3) list what must stay. Refer to references by position ("image 1"; MiniMax uses `<Picture 1>`, Kling `@Image1`). Put the base image first, and give each image a role (subject, product, setting, style).
7. **Video:** state the camera in every prompt, or say "the camera remains static". Use one main move per clip with a speed and an end framing. Dolly, zoom and pan are different moves, so name the one you mean. For image-to-video, describe only what moves; don't describe the picture again.
8. **Iterate one change at a time.** Keep the seed fixed while tuning the prompt. Z-Image Turbo gives nearly the same image for every seed, so vary the prompt instead.

---

## 5. Mode matrix with sd.cpp flags (`sdcpp-flags.md`, `modes/*.md`)

All VERIFIED in `examples/common/common.cpp`, `docs/guides/edit.md` and `docs/models/*.md` @ fb226da, unless marked.

### 5.1 Image modes

| Mode | sd.cpp flags | How to phrase it | Models that support it |
|---|---|---|---|
| text-to-image | `-p -n -W -H --steps --cfg-scale --sampling-method --seed` (`--guidance 3.5` for FLUX.1 dev) | per family | all |
| image-to-image | `-i in.png --strength S` (default 0.75) | Describe the whole target image. Strength 0.2-0.4 retouch, 0.5-0.7 recompose, 0.8+ nearly new (CLAIMED rule of thumb) | SD family, FLUX, most DiTs |
| inpaint | `-i in.png --mask m.png` (+ `--strength`); server `inpainting_mask_invert` | Describe only the new content of the masked area. White = repaint (CLAIMED from the DGL script) | SD1.5/SDXL inpaint checkpoints best; instruction-edit models need no mask |
| outpaint | Qwen-Edit template "Extend the image beyond its boundaries using outpainting. The original caption is: ..." | | Qwen-Image-Edit, VACE for video |
| edit, single reference | `-r in.png`; `--img-cfg-scale` | target + change + keep | Kontext, FLUX.2/3, Qwen-Edit, LongCat-Edit, Mage-Flow-Edit, LLaDA, HiDream-O1, MiniMax-H3 |
| edit, multi-reference | repeat `-r` (order = image 1, 2, ...); `--llm_vision mmproj.gguf` for Qwen 2509/2.1, Mage-Flow, LLaDA | "Replace the girl of picture 1 with the boy of picture 2, keeping picture 2's background unchanged" (Qwen rewriter) | FLUX.2 (about 6 on dev), FLUX.3 (10), Qwen-Edit 2509+ (best with 1-3), Qwen 2.1 (10) |
| refs inline in the prompt | `<image:path>` in `-p` (Qwen-VL encoders, needs `--llm_vision`, max 32) | They do not become edit sources | Qwen-family encoders |
| ControlNet | `--control-net --control-image --control-strength 0.9 [--control-type]` | prompt as for t2i | SD1.5, SDXL (Union needs `--control-type`), SD3.5; Z-Image ControlNet only via a DGL script |
| LoRA | `--lora-model-dir` + `<lora:name:w>` in the prompt | trigger words from the LoRA card | most |
| high-res fix | `--hires --hires-scale 2 --hires-steps N --hires-denoising-strength D --hires-upscaler` | | SD family mostly |
| upscale | `-M upscale --upscale-model X.pth --upscale-tile-size 128` | none (no prompt) | ESRGAN, MoSR; SeedVR2 and RelayVSR are DGL only |
| transparent (RGBA) | Qwen 2.1 template "This is an RGBA image with transparency. <...>. The image has alpha channel and the background is transparent." Save as PNG/WebP | | Qwen-Image 2.1 only |

**Moved to DGL scripts** (`-M dgl --script x.dgl`), so they are not CLI flags any more: IP-Adapter, PhotoMaker, PuLID, ADetailer, SeedVR2, AnimateDiff, Z-Image ControlNet. `--image-preprocess` and `--ref-image-args` are removed. The Skill's DGL file covers these.

### 5.2 Video modes (all need `-M vid_gen`)

| Mode | sd.cpp flags | How to phrase it | Models |
|---|---|---|---|
| text-to-video | `--video-frames N --fps F` | per family (Wan, LTX, Hunyuan formula) | Wan 2.1/2.2, LTX-2.3/2.5, HunyuanVideo 1.5, LingBot, MiniMax-H3, AnimateDiff (DGL) |
| image-to-video | `-i first.png` | Only motion and camera; Wan 2.2 at most 100 words; LTX's first sentence must match the image | Wan 2.1 I2V (+ `--clip_vision`), Wan 2.2 I2V-A14B and TI2V-5B, LTX, Hunyuan I2V, LingBot, H3 |
| first-last-frame | `--init-img a.png --end-img b.png` | Describe the change between the frames: "walks in, appears, turns into, camera moves left" (Wan rewriter). Wan 2.1 FLF2V prefers Chinese prompts (maker) | Wan 2.1 FLF2V (720p), Wan 2.2 via the I2V experts, LTX-2.3, H3 (FL2VA). No model supports an end frame alone |
| reference-to-video | Wan VACE: `-i ref.png`; H3: `--ref-image/--ref-video/--ref-audio` (not with `-i`/`--end-img`) | Describe the output video and name the reference subject: "Use the cat from `<Picture 1>` as the main character. Keep ... identity consistent" (H3) | Wan VACE, MiniMax-H3 Ref2VA |
| video edit (VACE) | `--control-video dir/ --vace-strength`; masks need DGL | Describe the output, not the edit ("Use descriptive prompt instead of instructions", VACE guide). Mask white = generate, grey 127 = missing frames | Wan 2.1 VACE 1.3B/14B, Wan 2.2 VACE-Fun A14B |
| speech-to-video | `--audio speech.wav --audio-encoder wav2vec2...` | Short scene: "a person is talking/singing". The audio sets the timing. 16 fps is forced; at most one chunk (77-81 frames, about 5 s) | Wan 2.2 S2V-14B |
| video with audio | add `--audio-vae` (without it the video has no sound track) | Write the soundscape in the same paragraph: ambient sound, music, dialogue in quotes with language/accent (LTX). H3: `(S1)` speaker tags, `<d>[English] ...</d>` | LTX-2.3/2.5, MiniMax-H3 |
| multi-shot | one prompt | LTX-2.5: one chronological paragraph, 2-4 shots, name each cut ("A hard cut transitions to..."), re-establish the shot and light after each cut. H3: `[Shot 1] ... [Shot 2]` fields | LTX-2.5, MiniMax-H3 |
| two-stage hires | `--hires --hires-upscaler NAME --hires-steps 4-6` (`-W/-H` = pre-upscale size) | | LTX (spatial x2), H3 |
| Wan 2.2 MoE pair | `--diffusion-model <LOW-noise> --high-noise-diffusion-model <high-noise> [--high-noise-steps N]` | | Wan 2.2 A14B, VACE-Fun A14B |

---

## 6. Replacing the maker's prompt rewriter (`expand-prompt.md`)

sd.cpp sends the prompt to the model as typed. The makers expect an expanded prompt. The Skill should tell the agent (Claude) to expand it with the maker's rules, because Claude is already a stronger rewriter than the small LLMs the makers use.

| Model | Maker's rewriter (VERIFIED) | Rules the agent should copy | Licence of the rewriter text |
|---|---|---|---|
| Z-Image Turbo | PE template `pe.py` (HF Space, now 404) | long, detailed, concrete; world knowledge resolved into visible details; up to 512 tokens | Apache repo; `pe.py` not read (only on web.archive) |
| Qwen-Image | `prompt_utils.rewrite` | under 200 words; subject, style, spatial relations, shot; quote text with its position and style; keep the language; magic suffix ", Ultra HD, 4K, cinematic composition." | Apache, quotable |
| Qwen-Image-Edit | `polish_edit_prompt` | task type + target + position + quantity + attributes; "Replace Y with X" + X's features; keep identity in person edits; style description last; fixed restore/inpaint/outpaint templates | Apache, quotable |
| Qwen-Image 2.1 | fine-tuned PE and PE-I2I models | also picks the aspect ratio; rendered text stays in one language | Qwen Research Licence: paraphrase |
| FLUX.3 Klein | `flux-3-image-klein-pup` (mandatory) | medium/style first, then subjects with positions, light, colour, background; visible things only; full scene caption | BFL docs proprietary: paraphrase |
| ERNIE, LongCat | `use_pe`, `enable_prompt_rewrite` | dense layout text; LongCat: every rendered word in quotes | Apache cards |
| Wan 2.1 | `LM_EN_SYS_PROMPT`, `VL_EN_SYS_PROMPT`, FLF2V multi-image prompt | 80-100 words; motion and camera; simple direct verbs; documentary photo style by default | Apache, quotable |
| Wan 2.2 A14B | `T2V_A14B_EN_SYS_PROMPT`, `I2V_A14B_EN_SYS_PROMPT` | style first; at most 4 keywords from fixed lists (time, light source, intensity, tone, light angle, shot size, camera angle, composition); no literary mood phrases; add idle motion; 60-200 words; image-to-video only describes motion, at most 100 words | Apache, quotable |
| LTX-2.x | Gemma enhancer system prompts (T2V, I2V) | start with the action; objective observation; exactly one shot type; always state the camera; full soundscape; chronological ("Initially... A moment later..."); one paragraph of 150-220 words, no labels; image-to-video first sentence matches the image | repo Apache, quotable; docs.ltx.io proprietary: paraphrase |
| HunyuanVideo 1.5 | Qwen3-235B rewrite (system prompt not read) | formula from section 4; a process in time ("First... then... finally..."); spatial words; distinguish characters by attribute | Tencent Community Licence: paraphrase |
| LingBot-Video | Rewriter-Base + Adapter LoRA ("Json") | output must be the JSON caption (`comprehensive_description`, `camera_info`, `prominent_elements[]`) | Apache card |

---

## 7. Sizes and frame rules (`sizes.md`)

### 7.1 Image sizes

| Model | Native and buckets (W x H) | Multiple | Notes | Evidence |
|---|---|---|---|---|
| SD1.5 / SD2 | 512x512 (SD2-768: 768x768); stay 384-768 | 8 (64 safest) | larger sizes duplicate subjects: use `--hires` | CLAIMED |
| SDXL | 1024x1024, 1152x896, 896x1152, 1216x832, 832x1216, 1344x768, 768x1344, 1536x640, 640x1536 | 64 | about 1 MP buckets | CLAIMED (paper, from memory) |
| SD/SDXL-Turbo | 512x512 | 64 | 1 step, cfg 1 | VERIFIED card |
| SD3.5 | about 1 MP, e.g. 1024x1024; Medium up to 2 MP (1920x1080) | 64 | | CLAIMED |
| Z-Image (Turbo and base) | any ratio from 512x512 to 2048x2048 area; 1024x1024 default; 720x1280, 1280x720 | 16 (CLAIMED) | | VERIFIED README |
| FLUX.2 (klein, dev) | 1024x1024, 1536x1536, 1536x864 (16:9), 864x1536, 1536x1152 (4:3), 2048x864 (21:9) | 16 | min 64, max 4 MP, best at 2 MP or less; 1920x1080 must become 1920x1088 | VERIFIED BFL |
| FLUX.3 Klein | 1k class; API 256-6256 px per side, ratios up to 8:1 | 16 | 768² for drafts | VERIFIED BFL |
| FLUX.1 / Kontext | about 1 MP; 1024², 1344x768, 768x1344; Kontext output follows the input | 16 (Kontext 32) | | partly CLAIMED |
| Qwen-Image / Edit | 1328x1328, 1664x928, 928x1664, 1472x1104, 1104x1472, 1584x1056, 1056x1584 | 16 | edit output follows the first reference | VERIFIED Apache README |
| Qwen-Image 2.1 | 2048x2048, 2400x1792, 1792x2400, 2528x1696, 1696x2528, 2752x1536, 1536x2752 | 32 | | VERIFIED |
| ERNIE-Image | 1024x1024, 848x1264, 1264x848, 768x1376, 1376x768, 896x1200, 1200x896 | 16 | | VERIFIED card |
| LongCat-Image | 1344x768 example | 16 | | VERIFIED card |
| Anima | 512² to 1536² | 64 | | VERIFIED card |
| MiniMax-H3-Image | start at 1024x1024 | 32 | sd.cpp rounds up | VERIFIED sd.cpp |
| LLaDA-Image | edit at 1024x1024 (not 512) | 16 | | VERIFIED card + sd.cpp |
| Mage-Flow | 512-2048 | 16 | | VERIFIED sd.cpp |

**Placement to size:** the repo's `image-creation` placement table (feed 4:5, story 9:16, banner 16:9, square) maps to the closest bucket of the chosen model. Example on Qwen-Image: 4:5 has no bucket, so use 1104x1472 (3:4) and crop. `check-params.mjs` can pick the nearest bucket by ratio.

### 7.2 Video frames, fps and sizes

| Model | Frame rule | fps | Typical clip | Sizes | Multiple |
|---|---|---|---|---|---|
| Wan 2.1 T2V/I2V/FLF2V/VACE | 4n+1 (33, 49, 81) | 16 | 81 = 5 s | 832x480, 480x832, 1280x720, 720x1280; I2V and FLF2V take the aspect from the image at a target area; 1.3B is stable only at 480p | 16 |
| Wan 2.2 A14B | 4n+1 | 16 | 81 = 5 s | same four sizes | 16 |
| Wan 2.2 TI2V-5B | 4n+1 | 24 | 121 = 5 s | 1280x704, 704x1280 ("720p" is 704) | 32 |
| Wan 2.2 S2V | about audio seconds x 16, max 77-81 | 16 (forced) | about 5 s | 832x480, 1024x704 | 16 |
| LTX-2.3 / 2.5 | 8n+1 (97, 121, 193, 241) | 24 | 121 = 5.04 s | 1280x720 in sd.cpp; two-stage final size divisible by 64; UHD 3840x2176 | 32 (64 final) |
| HunyuanVideo 1.5 | 4n+1 (33, 49, 81, 121) | 24 (CLAIMED) | 121 | 480p and 720p tiers; 16:9, 4:3, 1:1, 3:4, 9:16 | 16 |
| LingBot-Video | 4n+1 | 24 | 33-81 | 832x480 | 16 |
| MiniMax-H3 | not stated (56 in docs) | 24 | about 2.3 s | 864x480 | 32 |
| AnimateDiff | 16 best (8-32) | playback only | 16 frames | 512x512 (v3), 256/384 for older modules | 8 |

**sd.cpp note:** `--video-frames` defaults to 6 "before model alignment", and `--control-video` is decoded at `--fps` (default 16). The Skill should always set both values explicitly.

---

## 8. Styles and vocabulary (`vocabulary.md`, the Styles line on each card)

### 8.1 What each model does well (summary of first-party claims)

| Strong at | Models | Weak at |
|---|---|---|
| Photorealism | Z-Image Turbo (best per maker), FLUX.2, Qwen-Image-2512, Chroma | SD1.5 at large sizes |
| Text and typography in images | Qwen-Image (EN/ZH flagship), Qwen 2.1, ERNIE (dense layouts), LongCat (needs quotes), Ovis, FLUX.2, Z-Image (bilingual) | SDXL ("cannot render legible text", VERIFIED card), SD-Turbo |
| Product and brand colour | FLUX.2 (hex codes tied to one object: "The car is #FF0000") | |
| Anime and illustration | Anima (Danbooru tags, `@artist`), SDXL fine-tunes, Wan (2D: skip cinema terms) | Z-Image (photo bias, CLAIMED) |
| Transparent assets | Qwen-Image 2.1 RGBA | everything else (use matting) |
| Cinematic live-action video | LTX (strongest per maker), Wan 2.2 (trained on aesthetic labels), Hunyuan | chaotic physics, crowded frames, mixed light sources (LTX docs) |
| Text inside video | Wan (first with EN+ZH text), Hunyuan (glyph encoder), LTX-2.5 (improved, not guaranteed) | |
| Stylised video | LTX (stop-motion, claymation, pixel, painterly), Hunyuan (Ghibli, low-poly, ink wash) | |

### 8.2 Shared vocabulary (one table that every maker understands)

- **Shot size** (Wan 2.2 list = LTX list): extreme wide, wide, medium wide, medium, medium close-up, close-up, extreme close-up. LTX: pick exactly one.
- **Angle:** eye level, low angle, high angle, overhead/top-down, aerial, Dutch angle, over-the-shoulder, POV.
- **Camera move** (meaning, then the words that work):

| Move | Words that work | Note |
|---|---|---|
| static | "the camera remains static" | |
| dolly in / out | "pushes in", "pulls back", "moves forward/back" | travel, with parallax |
| zoom | "zoom in/out" | focal length only, no travel; say "not a dolly" if it matters (Higgsfield, VERIFIED) |
| pan | "pans left/right" | rotation only |
| tilt | "tilts up/down" | |
| truck | "moves to the left/right" | lateral travel |
| pedestal / crane | "moves upward/downward", "rising like a crane" | |
| tracking | "follows", "tracks" | |
| orbit | "circles around", "360-degree orbit" | |
| roll | | |
| handheld | | |

  Add a speed ("slow", "steady") and where the subject ends up after the move (LTX).
- **Light** (Wan 2.2 lists): daylight, artificial, moonlight, practical, firelight, fluorescent, overcast, sunny; soft or hard; warm, cool or mixed tones; top, side, under or edge light; plus golden hour, backlight/silhouette, neon, rim light. Keep one coherent light logic (LTX).
- **Composition:** centre, balanced, left-heavy, right-heavy, symmetrical, short-side, rule of thirds.
- **Photo realism cues** (BFL): name the camera, lens or film ("Shot on Fujifilm X-T5, 35mm f/1.4", "Kodak Portra 400", "2000s digicam").
- **Pacing and transitions (video):** slow motion, time-lapse, lingering shot, hard cut, match cut, dissolve, fade.
- **Anime tags** (Anima card): `[quality/meta/year/safety] [1girl] [character] [series] [@artist] [general tags]`, lowercase, spaces not underscores.

Reusing `motion-design-direction`'s camera names keeps the repo's vocabulary consistent.

---

## 9. Sources found, and what may be copied

| Source | First-party? | Licence of the text | Use in the Skill |
|---|---|---|---|
| sd.cpp `docs/models/*.md`, `docs/guides/*`, `examples/server/recipes/*.json` | runtime maker | MIT | quote; recipe JSON as the default floor |
| black-forest-labs/skills (10 Skills incl. `flux-image-best-practices` with rules for t2i, i2i, multi-reference, JSON prompts, hex colours, typography, negative-prompt alternatives; `flux-3-video`, `flux-3-keyframes-continuation`, `flux-3-prompt-doctor`) @8907d51 | YES | **MIT** (VERIFIED LICENSE file, "Copyright (c) 2026 Black Forest Labs Inc.") | adapt the FLUX cards from it with the MIT notice, or link it as an optional upstream |
| docs.bfl.ai / docs.bfl.ml prompting guides | YES | proprietary docs | paraphrase |
| Tongyi-MAI/Z-Image README | YES | Apache-2.0 | quote |
| QwenLM/Qwen-Image README + `prompt_utils.py` | YES | Apache-2.0 | quote, incl. the rewriter rules |
| QwenLM/Qwen-Image-2.1 README + PE prompts | YES | Qwen Research Licence | paraphrase |
| Wan-Video/Wan2.1, Wan2.2 (configs, `system_prompt.py`, `prompt_extend.py`), ali-vilab/VACE UserGuide | YES | Apache-2.0 | quote, incl. the negative prompt and rewriter prompts |
| Lightricks/LTX-2 (pipeline docs, constants, Gemma enhancer prompts) | YES | Apache-2.0 code | quote |
| docs.ltx.io prompting guide | YES | proprietary | paraphrase |
| Tencent-Hunyuan/HunyuanVideo-1.5 Prompt Handbook | YES | Tencent Hunyuan Community Licence (not open source; excludes the EU, UK and South Korea) | paraphrase only |
| HF cards: ERNIE, LongCat, Chroma, Ovis, LLaDA, LingBot | YES | Apache-2.0 | quote |
| HF card Anima | YES | CircleStone Non-Commercial | paraphrase |
| MiniMax-H3 `VIDEO_PROMPT_WRITING_GUIDE_base_en.md` | YES | not checked | paraphrase; re-read the raw file before using its syntax |
| Google Gemini image docs, OpenAI image-prompting guide, BytePlus Seedream guide, Kling guides, Higgsfield camera blog | YES (hosted) | proprietary | paraphrase, in `hosted.md` only |
| SlavaSexton/ComfyUI-Agent-Kit `MODELS.md` (freshest per-model table, 2026-11-02) | no | Apache-2.0 | cross-check list only |
| mckruz/comfyui-expert (FLUX.1, SDXL, SD1.5, Wan; stale since 2026-03) | no | MIT | ideas only |
| iamyoki/qwen-image-2.1-skill (intent routing) | no | Apache-2.0 | pattern for routing |
| calesthio/openmontage video prompting | no | AGPL-3.0 | **do not copy** |

---

## 10. Ways to build it

| Way | What | Pros | Cons |
|---|---|---|---|
| **A. Write our own, from first-party sources (recommended)** | Cards, modes and families written from the sources in section 9. Numbers only from maker or sd.cpp text. Each row tagged with its source and read date | one voice, fits the repo layout and sd.cpp flags, licence-clean | M-L effort; needs a refresh with each sd.cpp pin |
| B. Vendor BFL Skills for FLUX | Copy `flux-image-best-practices/rules/*` with the MIT notice into `models/flux2*.md` | first-party, rich (JSON, hex, typography, multi-ref) | written for the BFL API (no sd.cpp flags); only covers FLUX |
| C. Adapt third-party ComfyUI Skills | Use mckruz or ComfyUI-Agent-Kit tables as the start | fast | ComfyUI-shaped, partly stale, numbers conflict with makers |
| D. Generate from sd.cpp recipes | Script turns the 107 recipe JSONs into card stubs (slots, defaults), filled in by hand | always in step with the pin | the recipes hold no prompting knowledge, and steps and sizes are clamped |

**Recommendation:** A, with D for the card stubs and B for the FLUX cards (MIT, credited). Start with the default models from the triage reports: Z-Image Turbo, FLUX.2 klein 4B, Qwen-Image/Edit, SDXL, Wan 2.2 (A14B, TI2V-5B), LTX-2.3. Write the remaining cards short.

**Evals** (`evals/evals.json`), one case per failure in this report:
- negative prompt sent to a cfg-1 model;
- Wan frames not 4n+1;
- LTX frames not 8n+1;
- Qwen-Edit-2511 without `zero_cond_t`;
- image-to-video prompt that describes the picture again;
- first-last-frame prompt that does not describe the change;
- Wan 2.2 high/low files swapped;
- text not in quotes on LongCat;
- 1920x1080 on FLUX.2.

---

## 11. Candidates

| # | Candidate | Purpose | Target Bundles | Overlap | Licence and provenance | Effort | Priority |
|---|---|---|---|---|---|---|---|
| 1 | **`generative-media-prompting`** (new Skill) | Prompt, mode, size, frame and setting guidance per image and video model, with sd.cpp flag assembly and a parameter checker | `digital-agency`, `full` (with triage); optional `growth-marketing`, `performance-paid-acquisition` | links to `image-generation`, `image-creation`, `video-generation`, `creative-tech-triage`; reuses `motion-design-direction` camera names | in-house text from Apache/MIT sources (quoted) and proprietary docs (paraphrased); BFL MIT notice | **L** (about 30 cards, 16 mode files, script, evals); M for a first cut with 8 cards | **P1** |
| 2 | `promptGuide` field in triage stack entries | Link each stack entry to its card, so step 1 hands over to step 2 | with triage | `creative-tech-triage` | in-house | **S** | P1, with 1 |
| 3 | Refresh `image-generation` hosted versions | gpt-image-2.6, Seedream 5.5 and 1.5K sizes, Gemini 3.1 Flash Image 0.5K | the four image Bundles | `image-generation` | provider docs (paraphrase) | **S** | P2 |
| 4 | `check-params.mjs` | Validates sizes, frames, cfg vs negative prompt, required flags against the pinned recipe JSON + card | with 1 | none | in-house, reads MIT recipe JSON | **S-M** | P1, with 1 |
| 5 | Prompting section in `video-generation` | A one-line pointer from the shot sheet ("subject, action/camera ...") to the new Skill's video mode files | `digital-agency`, `full` | `video-generation` | in-house | **S** | P2 |

### Top five
1. `generative-media-prompting` with the eight default-model cards, all 16 mode files, `principles.md`, `expand-prompt.md`, `sizes.md` and `vocabulary.md`.
2. `check-params.mjs` plus evals for the silent failures.
3. `promptGuide` field in the triage stack entries.
4. FLUX cards adapted from BFL's MIT Skills.
5. Refresh of the hosted versions in `image-generation`.

---

## 12. Gaps and open questions

**Not verified yet** (marked CLAIMED in the notes; to be checked before writing those cards):
- SD1.5/SDXL token limits and SDXL buckets (from memory);
- SD3.5 settings (gated card returned 401);
- FLUX.1 T5 limits and FLUX.1 dev steps;
- the Kontext dev card (gated);
- the Krea 2 card (gated);
- Z-Image `pe.py` (only on web.archive);
- Hunyuan rewrite system prompts;
- LTX's default negative prompt in the official pipeline;
- the MiniMax-H3 guide (read through a summariser) and its licence;
- HunyuanVideo fps;
- the inpaint mask polarity in sd.cpp (white = repaint, read from a DGL script, not run).

**Open questions for you:**
1. **One Skill or two?** One `generative-media-prompting` for image and video (recommended: shared principles, vocabulary and sd.cpp flags), or separate image and video Skills.
2. **Should the agent expand prompts by itself?** Proposed default: yes, always for natural-language models, and it shows you the expanded prompt before a long video run. Or only when your prompt is short.
3. **Bundles:** only with triage (`digital-agency`, `full`), or also in `growth-marketing` and `performance-paid-acquisition` for the hosted principles?
4. **Hosted models:** keep `hosted.md` as a pointer to `image-generation` (recommended, no duplication), or move the hosted recipes into the new Skill?
5. **BFL Skills:** adapt their FLUX rules into our cards with the MIT notice (recommended), or tell users to install BFL's Skills as an external Option C item?
6. **Language of prompts:** Wan FLF2V and some Chinese models prefer Chinese prompts. Should the agent write Chinese prompts for them when quality matters, and show you an English translation?
