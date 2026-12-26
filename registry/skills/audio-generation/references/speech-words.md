# Word check and word times

`scripts/speech-words.mjs` runs a local recogniser and a local aligner. Nothing leaves the computer. It proposes; a person listens and approves ([the contract](local-models.md)).

| You need | Command |
| --- | --- |
| What a recording says | `hear take.wav --language tr` |
| Which words differ from the approved text | `check take1.wav take2.wav --words media/crew.json --language en` |
| When each line and word is spoken | `times media/voice.wav --words media/crew.json --language en --out media/word-times.json` |

Add `--engine <folder with audiocpp_server>` to each call. The models come from `creative-tech-triage`: ask for `transcription`, and for `times` also `word-times`. `--words` also takes a list of `{ "id", "text" }` or a text file with one line for each spoken line.

## Read the result

- **Other words:** listen at that line. A dropped ending is real; an invented name or a number is often only written differently. Never change the approved text to fit.
- **`times`** checks the words first and stops when they differ, because the aligner gives times to any text. When a person heard the take and it is right, add `--heard`.
- **"Probably not spoken":** the recogniser can write a likely word that the voice left out. `check` alone misses that; `times` finds it when the word lands on the next line after a silence. Run both on a final voice.
- **Crew sheet:** run `times` on the placed voice file, which starts at zero and is as long as the film. It prints the `--times` for `crew.mjs deliver`; the sheet then writes the timeline and the captions.
- **No crew sheet:** `--captions media/captions.srt` writes captions with the approved text.
- **Motion and 3D:** the `--out` file has `words` with seconds and the frame at `--fps`, and `cues` in the form of the timeline. Use a word's frame as a proposal for a movement and check it in the film.

## Limits

- A word is right to about 0.1 s. The start and end of a line come from the sound when there is a pause before it, otherwise the script says so.
- One recording for `times` stays under two minutes; cut a longer one in a pause.
- Turkish works but the maker of the aligner does not list it. Other languages outside its list are untested.
- Tested with Qwen3-ASR 1.7B. Phonon-2, Parakeet and Qwen3-ASR 0.6B are accepted but have not run here.
- Check the voice alone. Under music the recogniser still worked in one test, but line edges then come from the music.
