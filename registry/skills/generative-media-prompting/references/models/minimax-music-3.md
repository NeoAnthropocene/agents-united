# MiniMax Music 3

Modes: [song](../modes/song.md), [instrumental](../modes/instrumental.md)
Runtime: ComfyUI >=0.48.2 (lane requirement, ComfyUI-only, no stable-diffusion.cpp entry). Template revision `9c8a4c6118b70478780197f17be9685503c6d5c5`. [S3]
Stack entry: `sound.a.minimax-music-3.comfy` holds the song template and weights.
Prompt family: a music caption for the performance and arrangement, with a separate block for lyrics

Under the MiniMax-Music3 Community License, display `MiniMax-Music3` prominently in the interface of a commercial product or service that uses it. Obtain prior written permission from MiniMax if annual revenue from those products and services across you and your affiliates exceeds US$20 million. Before letting third parties generate music, put technical and organizational safeguards in place to prevent prohibited uses and rights violations. Maintain, test and regularly review those safeguards. [S2]

Tell the user to label any output shared in public settings clearly and prominently as machine-generated (Exhibit A item 11). [S2]

## Prompt

In `audio_minimax_music_3`, put the musical brief in **Caption**. Give the genre, tempo, key and mood, describe how the singer delivers the words, then say where instruments enter or drop out. Put the singing language in the brief. Set the length in seconds with the outer `max_duration` control. [S1] [S3]

In **Lyrics**, use the user's own lyrics or lyrics written fresh by the agent. Never use the lyrics of an existing song. Put each section tag on its own line, followed by the words in performance order. Show the expanded prompt and the lyrics before every song run. [S1] [S3]

## Negative prompt

Describe the wanted sound in **Caption**. The template supplies the sampler's negative input through `ConditioningZeroOut` and exposes no negative text field. [S3]

## Modes and phrasing

- [song](../modes/song.md) — For example, write “English folk waltz, close alto and fingerpicked guitar in the verse, bowed bass joining at the chorus.” Put the fresh line “I hung my coat where the tide leaves a mark” under `[Verse]` in **Lyrics**. Use `[Chorus]` for the refrain. [S1] [S3]
- [instrumental](../modes/instrumental.md) — Clear the template's sample lyrics. Open **Caption** with “instrumental, no vocals” and give the melody to an instrument. For example, “Instrumental, no vocals. Felt piano carries a lilting tune. Muted trumpet takes it up as the piano falls quiet.” Do not leave **Lyrics** empty: the track length follows the lyrics. Put section tags without words there, one per line (`[Intro]`, `[Instrumental]`, `[Solo]`, `[Bridge]`, `[Outro]`), enough to fill the wanted length. (pilot)

## Styles

The maker suggests specifying how a sound develops across sections. For a chamber-folk brief, “dry cello plucks under the verse, long bowed notes under the refrain” gives the arranger a part to change. The template illustrates a different palette with swung drums, electric piano and tape noise. [S1] [S3]

## Failures and fixes

- **A take is much shorter than `max_duration`.** The length follows the lyrics: short or empty lyrics give a short track under the same cap. Add verses, or for an instrumental more wordless section tags. (pilot)
- **A take ends early or misses a cue.** Treat the duration as a cap. Listen for the requested words and section changes. Put a missed arrangement cue in **Caption** and keep the section markers with the words in **Lyrics**. The maker reports that form, lyrics, key and tempo can drift. [S1] [S3]
- **A prompt edit is hard to compare.** Fix the shared outer seed before comparing takes. The template starts in randomize mode and feeds that seed to both the encoder and the sampler. [S3]

## Numbers

| Setting | Value | Source |
|---|---|---|
| Duration | The maker describes songs up to `5` minutes. The ComfyUI template sets the outer `max_duration` to `60` seconds and uses the encoder's returned duration for the latent. | [S1] [S3] |
| Sampling | The maker gives no recommended sampler settings. The ComfyUI template uses `euler` with `simple`, `30` steps, CFG `1.7` and denoise `1`. | [S1] [S3] |
| Commercial permission threshold | Above US$20 million in combined annual revenue from the covered products and services, including affiliates. | [S2] |

## Sources

- [S1] https://huggingface.co/MiniMaxAI/MiniMax-Music3/blob/1b525ccb685ae809f33027c51c351eeb5833cf72/README.md (maker guide), read 2026-12-12
- [S2] https://huggingface.co/MiniMaxAI/MiniMax-Music3/blob/1b525ccb685ae809f33027c51c351eeb5833cf72/LICENSE (commercial terms, safeguards and Exhibit A), read 2026-12-12
- [S3] https://github.com/Comfy-Org/workflow_templates/blob/9c8a4c6118b70478780197f17be9685503c6d5c5/templates/audio_minimax_music_3.json (ComfyUI workflow), read 2026-12-12
- Left out: the maker's memory figures for its own inference pipeline, https://huggingface.co/MiniMaxAI/MiniMax-Music3/blob/1b525ccb685ae809f33027c51c351eeb5833cf72/README.md, read 2026-12-12
- Pilot (2026-12-12, Team SCOUT, one 16 GB NVIDIA card, ComfyUI 0.48.2), with the template above: two 60-second songs, cold and warm, about 75 seconds each. With empty **Lyrics** the instrumental came out at 19.7 seconds; with four wordless section tags, 27.6 seconds; with seven, 59.9 seconds but about 15 dB quieter than the songs. Peak GPU memory reached about 15.5 GB of 16 GB in every run. Listen check: every output passed the maintainer's listen (2026-12-12).
