# Stable Audio 3 Medium

Modes: [instrumental](../modes/instrumental.md), [sound-effect](../modes/sound-effect.md)
Runtime: ComfyUI >=0.48.2 (lane requirement, ComfyUI-only, no stable-diffusion.cpp entry). Template revision `9c8a4c6118b70478780197f17be9685503c6d5c5`. [S3]
Stack entry: `sound.a.stable-audio-3-medium.comfy` holds the template, checkpoint and both text encoders.
Prompt family: one English text description of the sound, music or part, with the length set separately in seconds

Under the Stability AI Community License, register commercial use with Stability AI. When you and your affiliates together pass the revenue threshold in the Numbers table, the licence ends and an enterprise licence from Stability AI is needed. Anyone who distributes the model, or a product or service that uses it, must pass on the licence, keep the Notice text and prominently show "Powered by Stability AI". Use must follow Stability AI's Acceptable Use Policy. Never use the model or its outputs to create or improve another foundational generative AI model. [S2]

The maker repository is gated: the user accepts the licence on Hugging Face. The T5Gemma text encoder falls under the Gemma Terms of Use. [S1]

## Prompt

In `audio_stable_audio_3_medium`, write the idea in **user_input**, set the length in seconds in **duration** and pick a **category**: Music, Instrument, SFX or One-shot. With **use_reprompt** on, Qwen 3.5 expands a short idea into a full description with the category's template. Turn it off to send a description you wrote in full as it stands. [S3] [S6]

Write in English. Give the genre, the instruments and how each one sounds, the mood and energy, and the tempo as a BPM figure. Write a description in sentences, or add the maker's dataset tags such as `TrackType: Music, VocalType: Instrumental`, `Genre:` and `Instruments:`. [S1] [S5]

The model sings no words; it can leave unintelligible vocal textures. [S5] Lyrics have no place in this prompt: the user's own lyrics or lyrics written fresh by the agent go to a song card, and never use the lyrics of an existing song. Show the expanded prompt before every run.

Choose a length that fits what is described: short for an effect, longer for a full track. [S5]

## Negative prompt

Describe the wanted sound positively. The template exposes no negative text field. [S3]

## Modes and phrasing

- [instrumental](../modes/instrumental.md) — Name the genre, the lead and supporting instruments, the energy and the tempo. For example, "A warm downtempo instrumental at 90 BPM: brushed drums, a round upright bass, a muted Rhodes playing slow chords, and a flugelhorn taking the melody in the second half." For an isolated part, start with `TrackType: Instrument`, as in "TrackType: Instrument, a solo nylon-string guitar, fingerpicked, recorded close in a small wooden room." Use the Instrument category in the template for such a part. [S3] [S5]
- [sound-effect](../modes/sound-effect.md) — Name the source, the action and how it ends, then the recording space and any processing. For example, "TrackType: SFX, a heavy iron gate swings shut and latches, a short metallic ring, recorded outdoors in a quiet courtyard." Keep the length short and use the SFX category, or One-shot for a single hit. [S3] [S5]

## Styles

The maker's guide suggests choosing words close to the text of its training data, recordings from Freesound and AudioSparx with their metadata, and naming technique, recording space and effects, which appear in that metadata. Describe how each instrument sounds or feels, not only its name. [S1] [S5]

## Failures and fixes

- **The take comes back with a vocal-like texture.** The model cannot sing intelligibly. Add `TrackType: Music, VocalType: Instrumental`, which the maker says gives cleaner, more coherent instrumental output, and describe the lead instrument. [S5]
- **An effect runs on after the event.** The length is a target the model fills: shorten **duration** and say how the sound ends. [S5]
- **A prompt edit is hard to compare.** The template's seed starts in randomize mode. Fix the seed before comparing takes. [S3] [S5]
- **The run stops with an out-of-memory error on a card smaller than 16 GB.** GPU memory grows with **duration**: the template's default length came close to a 16 GB card's limit, while a one-minute track used about two thirds of it. Shorten **duration** first. (pilot)
- **The expanded prompt drifts from the idea.** Read the Qwen expansion before the run. Turn **use_reprompt** off and send a full description yourself. [S3]

## Numbers

| Setting | Value | Source |
|---|---|---|
| Length | The maker's library table gives up to `380` seconds for Medium; its prompting guide says up to `6m 20s`. The ComfyUI template's **duration** defaults to `150` seconds. | [S4] [S5] [S3] |
| Sampling | The maker's example uses `8` steps, CFG `1.0` and the `pingpong` sampler. The ComfyUI template uses `8` steps, CFG `1`, `lcm` with `simple`, and denoise `1`. | [S1] [S3] |
| Reprompt | The template's Qwen 3.5 2B expansion uses up to `256` tokens at temperature `0.7`. | [S3] |
| Model | `1.4B` parameters; runs on a CUDA GPU. | [S4] |
| Commercial threshold | Above US$1,000,000 in annual revenue of you and your affiliates, an enterprise licence is needed. | [S2] |

## Sources

- [S1] https://huggingface.co/stabilityai/stable-audio-3-medium/blob/d4d3579395a8ac0df4ab13b5b1d7138ce7290f81/README.md (maker card, gated), read 2026-12-13
- [S2] https://huggingface.co/stabilityai/stable-audio-3-medium/blob/d4d3579395a8ac0df4ab13b5b1d7138ce7290f81/LICENSE.md (Stability AI Community License, Last Updated July 5, 2024), read 2026-12-13
- [S3] https://github.com/Comfy-Org/workflow_templates/blob/9c8a4c6118b70478780197f17be9685503c6d5c5/templates/audio_stable_audio_3_medium.json (ComfyUI workflow), read 2026-12-13
- [S4] https://github.com/Stability-AI/stable-audio-3/blob/4007b6f2987bcb760626c2b4ae3e3541753984e9/README.md (maker library and model table), read 2026-12-13
- [S5] https://github.com/Stability-AI/stable-audio-3/blob/4007b6f2987bcb760626c2b4ae3e3541753984e9/docs/guides/prompting.md (maker prompting guide), read 2026-12-13
- [S6] https://github.com/comfy-org/docs/blob/fab8968594950cc1b1acd76d7313560382398bb2/tutorials/audio/stable-audio/stable-audio-3.mdx (ComfyUI tutorial), read 2026-12-13
- Left out: the maker's H200 and Mac timings and peak memory, and its init-audio, inpainting and continuation modes, which the pinned template does not use, https://github.com/Stability-AI/stable-audio-3/blob/4007b6f2987bcb760626c2b4ae3e3541753984e9/README.md, read 2026-12-13
- Pilot (2026-12-13, Team SCOUT, one 16 GB NVIDIA card, ComfyUI 0.48.2), with the template above: two 60-second tracks with the reprompt on, in 6.4 seconds with the models not yet in GPU memory and 3.3 seconds warm; a 10-second door-creak effect with the reprompt off in 2.0 seconds; the template's 150-second default in 9.1 seconds. Peak GPU memory reached about 10.5 GB for the 60-second tracks and about 15.5 GB for 150 seconds. Listen check: every output passed the maintainer's listen (2026-12-13).
