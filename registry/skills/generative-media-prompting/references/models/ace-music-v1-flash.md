# ACE Music V1 Flash

Modes: [song](../modes/song.md), [instrumental](../modes/instrumental.md)
Runtime: ComfyUI: the first release that includes #18379 (none yet; piloted on master commit 35415aed1). ComfyUI-only, no stable-diffusion.cpp entry. Both #18379 and #18386 reached master on 2026-12-11. [S5] [S6] Template revision `9c8a4c6118b70478780197f17be9685503c6d5c5`. [S4]
Stack entry: no stack entry yet
Prompt family: a natural-language caption and separate lyrics, with a YAML plan and an ABC score

Under the ACE Music v1 Flash Community License Agreement, commercial use is allowed (§4.1). [S2]

- When your annual gross revenue including affiliates first exceeds US$500,000, notify ACE in writing within 30 days. After 90 days from that crossing, you need a separate written licence to continue existing uses (§4.2). Count all sources over the preceding year. Include a client's revenue if you host or deploy the model for them or give them a copy. Exclude it if they receive only finished tracks or ordinary access to your product. [S2]
- A service whose main purpose is generating music or audio for others from their inputs needs a separate written licence regardless of revenue (§4.3). Exceptions cover incidental generation, operator-directed work delivering only finished tracks without automated or self-service access, and free, non-monetized research or demos outside production or API use. [S2]
- For a product or service shown to anyone outside your company, display [ACE Music](https://acemusic.ai) on the music creation or playback screen, on any about or credits page and on the main listing or project page (§3). For a tool without a graphical interface, include the name and address in help or version output and in the documentation. Individual tracks need no link. [S2]

## Prompt

In `audio_ace_music_flash`, fill **Caption** with the genre, mood, tempo in BPM, key and metre. Name the singing language and vocal delivery for a song. Describe which instrument carries the tune and how the arrangement changes. Set **Maximum duration** in seconds. [S1] [S4]

In **Lyrics**, use the user's own lyrics or lyrics written fresh by the agent. Never use the lyrics of an existing song. Put each section marker on its own line, then the words in performance order. Keep production notes in **Caption**. Show the expanded prompt and the lyrics before every song run. [S4]

## Negative prompt

Describe the wanted sound in **Caption**. The template feeds `ConditioningZeroOut` to the sampler's negative input and has no negative text field. [S4]

## Modes and phrasing

- [song](../modes/song.md) — Try “Spanish folk pop, a soft alto over nylon guitar in the verse, handclaps and a doubled vocal in the chorus.” In **Lyrics**, put “La tarde dobla el mapa del puerto” under `[Verse]` and the refrain under `[Chorus]`. [S1] [S4]
- [instrumental](../modes/instrumental.md) — Clear **Lyrics** completely, including section markers. Try “Instrumental, no vocals. A muted trumpet picks out a slow bolero over brushed drums. The guitar takes up the melody as the drums fade.” [S4]

## Styles

The template's pop-rock example builds from a music box to a full band. For a similar lift in a quieter song, name the change at the refrain, such as “the guitar switches from fingerpicking to broad strums as the bass enters.” [S4]

## Failures and fixes

- **Tempo or singing language drifts.** Supply a YAML plan with the exact BPM or language in `AceMusicFlashGenerateABC`. Keep its plan and ABC score connected to `TextEncodeAceMusicFlash` and leave the encoder's `plan_mode` on `use supplied plan`. Choosing `generate` there discards the incoming plan. [S4]
- **The song ends early.** Check the outer duration cap and listen through the last section. The encoder's `seconds` output sets the actual length in `EmptyAceMusicFlashLatentAudio`. Raising the cap alone cannot guarantee a longer take. [S4]
- **The user wants a cover.** This graph takes no reference recording. Choose a workflow that supports [music-cover](../modes/music-cover.md). [S4]

## Numbers

| Setting | Value | Source |
|---|---|---|
| Duration | The maker supports up to `10` minutes. The ComfyUI template caps the song at `60` seconds by default and allows up to `600` seconds. | [S1] [S4] |
| Text budget | The maker gives no character limit. The ComfyUI template allows `4,096` characters across Caption and Lyrics together. | [S1] [S4] |
| Singing and audio | The maker lists `30` singing languages and `48` kHz stereo. | [S1] |
| Sampling | The maker gives no sampler preset. The ComfyUI template uses `ab3` with `simple`, `15` steps, CFG `1` and denoise `1`. | [S1] [S4] |
| Seed | The ComfyUI template fixes the shared seed at `42` for the ABC generator, encoder and sampler. | [S4] |
| Checkpoint | The ComfyUI template loads the Comfy repack `ace_music_v1_flash_int8_convrot.safetensors` from `models/checkpoints`. | [S3] [S4] |

## Sources

- [S1] https://huggingface.co/ACE-Music/ACE-Music-V1-Flash/blob/24af681c6be59f85cca8213a898de2e0b854ea04/README.md (maker guide), read 2026-12-12
- [S2] https://huggingface.co/ACE-Music/ACE-Music-V1-Flash/blob/24af681c6be59f85cca8213a898de2e0b854ea04/LICENSE (attribution and commercial terms), read 2026-12-12
- [S3] https://huggingface.co/Comfy-Org/ACE-Music-V1-Flash/blob/2af5ac7828712fb1cffb6aece3b57726e5cb9e3d/README.md (Comfy repack), read 2026-12-12
- [S4] https://github.com/Comfy-Org/workflow_templates/blob/9c8a4c6118b70478780197f17be9685503c6d5c5/templates/audio_ace_music_flash.json (ComfyUI workflow), read 2026-12-12
- [S5] https://github.com/Comfy-Org/ComfyUI/commit/7ab6aa1b07c516cc8fdd8fad32b1dce1a91c3c99 (ACE support, #18379), read 2026-12-12
- [S6] https://github.com/Comfy-Org/ComfyUI/commit/35415aed11de69d5aee991790e29648e3dabfacd (pilot build, #18386), read 2026-12-12
- Left out: hardware estimates for the maker's own application, https://huggingface.co/ACE-Music/ACE-Music-V1-Flash/blob/24af681c6be59f85cca8213a898de2e0b854ea04/README.md, read 2026-12-12
- Pilot (2026-12-12, Team SCOUT, one 16 GB NVIDIA card, ComfyUI master 35415aed1): two 60-second songs with original lyrics, cold and warm, in about 26 and 22 seconds; peak GPU memory about 9.8 GB. An instrumental with empty **Lyrics** still ran 59.2 seconds at a normal level (unlike MiniMax Music 3, whose length follows its lyrics). Listen check: every output passed the maintainer's listen (2026-12-12).
