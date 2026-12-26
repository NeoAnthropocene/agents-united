# Cleaning a voice

First get a clean source, then clean. A cleaning tool also takes something away from the voice.

## A generated voice

For speech from a model, do only this:

1. Clarity step (MossFormer2, see below).
2. Tone: `ffmpeg -i in.wav -af "bass=g=3.5:f=160,equalizer=f=400:t=q:w=1.2:g=1.5,equalizer=f=280:t=q:w=0.9:g=-1.5,treble=g=2.5:f=9000,treble=g=1:f=10000,deesser" out.wav`
3. Measure the whole voice with `ffmpeg -i out.wav -af ebur128 -f null -`, then one gain to -19 LUFS and a limiter: `-af "volume=<gain>dB,alimiter=limit=0.84:level=false"`. Without `level=false` the limiter raises the level again.

Leave out DeepFilterNet3. It muted sentence ends within about 20 ms, where the raw voice fades over 60 to 100 ms: 11, 10, 16 and 11 hard cuts in four takes, against 0, 1, 2 and 0 before. A limit of 12 dB on it did not help. The listener heard "harsh digital sounds at the end of the sentences"; without it the endings were clean.

When lines differ in loudness on purpose, use no leveling and no compression. In one take they cut the difference between lines from 10.8 to 2.3 dB. The listener heard one take both ways and preferred it without them.

Leave the clarity step off a whispered or breathy line: it took 15 dB from a whispered line. A soft, fully voiced line lost 0.2 dB, a line with half breath 0.7 dB, normal lines 0.0 dB.

## Choose by the fault

| Fault | Do this |
|---|---|
| Hiss on the vowels of a synthetic voice | Repair the source: a cleaner reference, lower guidance or another take ([directing a voice](directed-speech.md)) |
| Other sound behind one voice | Voice Isolator through `creative-tech-triage` (need `isolation`) |
| A real recording with room noise, echo or an uneven level, or that needs mastering | CrispVoice, below |
| A lost or clipped word | A new recording or take |

Never use CrispVoice to hide hiss that a speech model made. It took most of that hiss for part of the voice and kept it, and it lowered s sounds and breaths by up to 25 dB. On takes made from a cleaned reference it kept the s sounds. This was measured on one English ad on 2026-12-25. One listener heard the loss on the takes with hiss.

## CrispVoice

[CrispVoice](https://github.com/Francium-Tech/CrispVoice) (code MIT) is for room noise, echo, uneven level and mastering. It works on this computer and sends no audio anywhere. Read commit `0367de4e94bb590b46f27dee2824383c51a59b73`. It has four stages; each can be left out.

The full chain is for real recordings with noise, not for a generated voice. It was not tested on a real noisy recording, so check the ends of the sentences.

1. **Clarity**: MossFormer2_SE_48K (Apache-2.0) lowers noise and echo.
2. **Denoise**: DeepFilterNet3, as the program `deep-filter` 0.5.6.
3. **Leveling**: lifts phrases that are quieter than the rest.
4. **Mastering**: an ffmpeg chain with equalizer, de-esser, gentle compression and -19 LUFS.

Ask before you install: `setup.sh` needs `mise` and downloads about 1.5 GB. It is made for macOS; its authors say that Linux x86_64 should work.

### Windows

`setup.sh` does not support Windows. The four stages ran there one by one on 2026-12-25, with the clarity model in its own Python environment on the CPU. There is no ready script for this in the library.

- `deep-filter-0.5.6-x86_64-pc-windows-msvc.exe` from the [DeepFilterNet release](https://github.com/Rikorose/DeepFilterNet/releases/tag/v0.5.6) is not signed. Use it only when it has 26,912,256 bytes and this SHA-256: `75e11fa16445f560cb6b021521ddb89e89270d13b83089705d98776f58fd7915`. The release page gives no hash; this one is of the file that ran in our test.
- audio.cpp 0.9.9 runs the clarity model without Python: `audiocpp_cli --task s2s --family mossformer2 --model mossformer2-se-48k-f32.gguf --backend cpu --audio in.wav --out out.wav --out-format float32`. On four clean synthetic takes of about 12 seconds its output differed from the original program by 64 to 71 dB under the speech, in under 2 seconds each. On two takes with added room echo and noise the two outputs differed by 44 to 51 dB, and both made the pauses about 10 dB quieter. Not tested on a real noisy recording. audio.cpp 0.9.4 cannot do this: it knows only the 16 kHz speaker separation.

## After cleaning

- Keep the original, and record which stages ran.
- Compare original and result at the same loudness: s sounds, breaths, the ends of words, and the feeling of the line.
- The mastering stage already sets the loudness. Leave it out when `audio-post-production` does the final mix, so that the voice is not compressed twice.
