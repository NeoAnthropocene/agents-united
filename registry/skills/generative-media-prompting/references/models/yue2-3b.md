# YuE2 3B

Personal use only. Refuse company projects. YuE2 and its SheetSage2 cover helper use CC-BY-NC-4.0. [S2] [S3] [S6]

Modes: [song](../modes/song.md), [music-cover](../modes/music-cover.md)
Runtime: ComfyUI >=0.48.2 (lane requirement, ComfyUI-only, no stable-diffusion.cpp entry). Template revision `9c8a4c6118b70478780197f17be9685503c6d5c5`. [S4] [S5]
Stack entry: `sound.a.yue2-3b.comfy` holds the text-to-music template and checkpoint. `sound.a.yue2-3b-cover.comfy` adds SheetSage2 for the cover template.
Prompt family: style and sectioned lyrics with an optional ABC score for a song, or a transcribed melody for a cover

## Prompt

Put the language, genre, vocal delivery, tempo and instruments in **Style**. In **Lyrics**, use the user's own lyrics or lyrics written fresh by the agent. Never use the lyrics of an existing song. Put the words under section markers such as `[Verse]` and `[Chorus]`. Set the time limit with `max_duration`. Show the expanded prompt and lyrics before every song or vocal cover run. [S1] [S4] [S5]

## Negative prompt

Put musical directions in **Style**. Both templates wire `ConditioningZeroOut` to the sampler's negative input. Neither exposes a negative text field. [S4] [S5]

## Modes and phrasing

- [song](../modes/song.md) — In `audio_yue2_text2music`, try “English, unhurried acoustic soul, soft alto, fingerpicked bass, handclaps in the chorus.” With ABC Planning on, `full` plans melody and chords before synthesis. Preview the ABC score to check the plan. Choose `melody` for freer accompaniment or turn ABC Planning off to generate directly from **Style** and **Lyrics**. [S1] [S4]
- [music-cover](../modes/music-cover.md) — The input recording must be the user's own or in the public domain. If it contains existing-song lyrics, ask for an instrumental recording or a take with original words. In `audio_yue2_music_cover`, load the recording into `LoadAudio`. SheetSage2 transcribes its melody to ABC. Review the score, keep `melody` mode and describe the new performance in **Style**, for example “solo baritone with accordion and a swaying bass line.” Fit the fresh lyrics to the melody's phrases and section order. [S1] [S5]

## Styles

The song template pairs a pop vocal with guitar, bass and drums. The cover template shifts to a small jazz ensemble. To change the arrangement while keeping the tune, specify who carries the melody, the feel of the beat and where the accompaniment changes. [S4] [S5]

## Failures and fixes

- **The cover loses a melodic phrase.** Check the ABC preview from `SheetSage2AudioToABC` against the recording before generating another take. If the score follows the tune but the words sound rushed, shorten the fresh lyric line to fit the phrase. [S1] [S5]
- **The song stops before the requested length.** Check the outer duration cap for the chosen workflow. The generator can finish earlier according to the lyrics and form. Include each intended section in **Lyrics** and listen through the ending. [S4] [S5]

## Numbers

| Setting | Value | Source |
|---|---|---|
| Duration | The maker gives no maximum song length. The ComfyUI song template sets the outer cap to `120` seconds. The cover template sets it to `360` seconds. | [S1] [S4] [S5] |
| Guidance by stage | The maker's semantic CFG defaults to `1.0` for full or melody planning and `1.01` for direct generation. Both ComfyUI templates use CFG `1` on the downstream audio sampler. | [S1] [S4] [S5] |
| Audio sampler | Both ComfyUI templates use `dpm_2` with `sgm_uniform`, `32` steps and denoise `1`. | [S4] [S5] |

## Sources

- [S1] https://huggingface.co/m-a-p/YuE2-3B/blob/8f24312f187763b9854adeec87e437e2b03bbff1/README.md (maker guide), read 2026-12-12
- [S2] https://huggingface.co/m-a-p/YuE2-3B/blob/8f24312f187763b9854adeec87e437e2b03bbff1/LICENSE (YuE2 weights), read 2026-12-12
- [S3] https://huggingface.co/m-a-p/SheetSage2/blob/fc5537d158e6045d5f45b3410c831fce638ca4c1/LICENSE (cover helper repository licence), read 2026-12-12
- [S4] https://github.com/Comfy-Org/workflow_templates/blob/9c8a4c6118b70478780197f17be9685503c6d5c5/templates/audio_yue2_text2music.json (song), read 2026-12-12
- [S5] https://github.com/Comfy-Org/workflow_templates/blob/9c8a4c6118b70478780197f17be9685503c6d5c5/templates/audio_yue2_music_cover.json (cover), read 2026-12-12
- [S6] https://huggingface.co/m-a-p/SheetSage2/blob/fc5537d158e6045d5f45b3410c831fce638ca4c1/README.md (licence tag for the SheetSage2 adapter), read 2026-12-12
- Left out: speed figures from the maker's own pipeline, https://huggingface.co/m-a-p/YuE2-3B/blob/8f24312f187763b9854adeec87e437e2b03bbff1/README.md, read 2026-12-12
- Pilot (2026-12-12, Team SCOUT, one 16 GB NVIDIA card, ComfyUI 0.48.2), with the templates above and `max_duration` 60: two 60-second songs with `full` ABC planning, cold and warm, in about 15 seconds each; and one 59.8-second `melody` cover whose input was a song made in the same pilot (no outside recording). Peak GPU memory stayed under 8 GB. Listen check: every output passed the maintainer's listen (2026-12-12).
