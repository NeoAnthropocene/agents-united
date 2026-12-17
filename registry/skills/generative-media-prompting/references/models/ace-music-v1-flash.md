# ACE Music V1 Flash

Modes: [song](../modes/song.md), [instrumental](../modes/instrumental.md)
Runtime: ComfyUI >=0.49.0 (lane requirement, ComfyUI-only, no stable-diffusion.cpp entry). Template revision `9c8a4c6118b70478780197f17be9685503c6d5c5`. [S4]
Stack entry: `sound.a.ace-music-v1-flash.comfy` holds the template and checkpoint. Of the two ACE models the triage recommends ACE-Step 1.5 Turbo (audio.cpp, MIT, no revenue limit). This model is an extra choice, never the default: it is offered when ComfyUI 0.49.0 or newer is found and the checkpoint fits. With ComfyUI found, English songs default to MiniMax Music 3, and a language MiniMax does not list defaults to Turbo.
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
- **The song ends early or is cut in the middle.** **Maximum duration** decides the length. Every run so far ended within 5 seconds of it: the 60 s runs of the first pilot (2026-12-12, master 35415aed1) came to 59.2 to 59.7 s, and the four runs of 2026-12-17 (ComfyUI v0.49.0) to 90.0 s of 90, 145.5 of 150, 149.3 of 150 and 179.4 of 180. The runs suggest the song fills the cap and is not shortened to fit its lyrics. Lyrics that need more time are cut: a 42-line song was cut in its bridge at 150 s, and a 28-line song ended before its bridge at 90 s. The songs took about 5 s (29 lines before the cut), 6.4 s (28 lines in 179.4 s) and 8.6 s (17 lines in 145.5 s) per sung line, at 84 to 108 BPM. Count the lines, allow about 6 s each plus room for an intro and an ending, then set **Maximum duration** to that total, or cut lyrics. No run tested a much larger cap. The encoder's `seconds` output sets the actual length in `EmptyAceMusicFlashLatentAudio`. The timings are a listener's, see the pilot lines. [S4]
- **The song clips.** On v0.49.0 the decoded peaks of two songs reached +0.50 and +0.22 dBFS (levels -14.6 and -15.1 dBFS RMS), with short runs of samples at full scale. Check the peak and lower the level before mastering.
- **An outro line is sung more than once.** In one song a one-line outro was sung three times. Keep the outro to one short line, say in **Caption** that the song ends after it, and listen to the end.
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
- Pilot (2026-12-17, Team ENCORE, one 16 GB NVIDIA card, released ComfyUI 0.49.0, template settings, original lyrics, MP3 48 kHz stereo): an English song of 179.4 s took 56.1 s (peak 10,718 MiB) and an English song with a Spanish chorus of 145.5 s took 49.3 s (peak 10,842 MiB). Peaks are whole-card and include other programs, and the models were cached, so there is no cold figure. Levels were -14.6 and -15.1 dBFS RMS, with short clipping. One blind listener on another host (Antigravity) wrote down nearly every line of both songs, the Spanish chorus lines included, and heard no glitches; it was one listener, and the second song's outro line came three times. Take 1 (a 149.3 s song cut in its bridge and a 90.0 s song that ended before its bridge) is in the plan Log. The maintainer passed the listen on both songs on 2026-12-17.
