# Sound and times: what the sheet remembers

For the lead, the motion creative and the sound creative. A film was once made longer in the middle of the work: its new part had no music and a line was missing, and every check passed. This page is how the sheet prevents that.

## Who does what

1. **The lead** starts the sheet with the length, the size, the place of showing and the language. `loudness` stays at -16 LUFS and -1 dBTP unless the place asks for something else.
2. **The sound creative makes one or two short takes** of the voice and gives their paths to the lead. The lead gives them to the user and asks. The user's words go into `chosen`. When the user declines to listen, write that. When nobody can answer, write "nobody heard it yet, the lead went on": the end then says so.
3. **The sound creative places the chosen voice in the film** and hands it over with the measured start and end of every line, in seconds of the film: `deliver --order voice --file media/voice.wav --times w1=0.5-3.9,w2=5.3-9`. The file is as long as the film and starts at zero. Give two decimals and measure where the sound begins (`speech-words.mjs times` of the Skill `audio-generation` prints this list; `measure-onset.mjs` of the Skill `audiovisual-review` measures one start): the final check allows one frame. When a video model speaks the line, the video order gives the times.
4. **The motion creative times the picture** from `media/timeline.json` and `media/captions.srt`. The music can be made at the same time.
5. **The sound creative mixes** and hands over the mix with its layers and the measured loudness: `deliver --mix <wav> --stems vo=<wav>,music=<wav>,sfx=<wav> --lufs <n> --peak <n>`. This also writes `media/audio-manifest.json`.
6. **The motion creative joins** picture and mix, runs `deliver --final <mp4>` and then `film-sync.mjs --project . --film <mp4>` of the Skill `audiovisual-review`. It measures whether the film holds this mix and when each line starts.

## After a change

Change the sheet first, never a written file. Then run `check`:

- `AGAIN  order music: ... the length: it was made for "15 s", now it is "18 s"`: the owner makes it again. `orders --for` repeats the reason and names the lines that stay.
- `AGAIN  word w3: ...`: the line is right, its place is not. Move it and hand the voice over with new times.
- A corrected measurement of the same file makes nothing old, up to a tenth of a second. When `film-sync.mjs` says that a line starts some frames early or late and it sounds right, hand the same voice file over again with the measured time.
- `AGAIN  mix` and `AGAIN  final`: a part under them changed.
- A line whose time says "only planned" has no measured time yet.

When a file really still fits, hand the same file over with `--same "<why>"`. The reason stays in the sheet.

## Limits

- The script compares words, times and files. It does not listen, and it does not know whether the voice says the right words: `speech-words.mjs check` proposes that, and a person listens.
- A timeline, captions or a manifest that somebody else wrote are never replaced. The script says so; rename that file so that the sheet leads.
- An older sheet has none of this. Fill in what the note names, write `"schema": "crew-sheet/2"`, and hand the files over again.
