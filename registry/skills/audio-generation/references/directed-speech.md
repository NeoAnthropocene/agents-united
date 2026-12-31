# Directing a synthetic voice

For speech that must carry feeling: an ad, a story film, a character. Neutral narration does not need this.

Evidence: one listener, one 18-second ad, in English, 2026-12-25. The same script without directions was "no emotions". With one direction for each line the local voice was "much more better", and the ElevenLabs takes were judged much better than the local ones. On 2026-12-26 the same listener heard two takes with four lines (about 14 s each), made with Qwen3-TTS from this guide, next to an earlier local take. One of the two was accepted as usable for an ad. Nothing is known here about acted speech in other languages.

The order for acted speech:

1. Any connected speech service that can be directed. When several are connected, the user chooses; name ElevenLabs as the one that a person here has heard act. A service that nobody here has heard act is offered beside the local route, not ahead of it.
2. On this computer: Qwen3-TTS.
3. VoxCPM2 is no longer advised for an acted ad.

## Write the direction first

Use the approved words. Write one mood for each line, and the word that carries it. Stay calm inside the line: the change happens between the lines.

| Line | Direction |
|---|---|
| No alarm this morning. | soft, quiet, fully voiced, close, low, a small private smile |
| Just a small light, slowly growing warmer. | quiet wonder, amazed and gentle, slow, opening up towards the word warmer |
| Lumo wakes you with slowly rising light, instead of an alarm. | smiling, happy and affectionate, lively melody, natural pace, stress on Lumo |
| Lumo. Good morning. | bright warm smile, loving, greeting somebody dear, stress on morning |

The table is the plan for the lines. A local model gets it through the voice description or the sample, not as a text for each line.

- Intimacy is a soft, quiet, fully voiced line, never a computed whisper. The listener heard one: "it sounds creepy instead intimate". No local model we tried (Qwen3-TTS, FireRedTTS 3, Ming) whispers when asked in words.
- Loudness steps of the accepted take: line 1 is 3 dB quieter than line 2, line 2 about 8 dB quieter than line 3, line 4 about as loud as line 3.
- Do not ask for "extreme" or "theatrical". Such a take moved a lot inside every line, without a story between the lines, and the listener said "toning is not quite right".

## With a connected service

These steps hold for any service.

1. First one yes from the user for the whole paid job: say how many takes, how many credits or what price, and that the words are sent to the service. Check its terms for commercial use.
2. Read the tool's own guide or schema to find how it takes direction: tags in the text, a style or instruction field, an emotion setting, or none. If it offers no direction at all, say so and offer the local route.
3. Use a library voice of the service, never a clone of a real person without their written consent. Put all lines in one request where the service allows it.
4. When nobody here has heard this service act, ask for one short line before the whole job, and a person listens.
5. Make three takes, give every candidate the same mix, and a person listens and chooses. Without a listener, say so.

### ElevenLabs, the worked example

1. Model `eleven_v4`, and a voice of the service that fits the part. The takes that were heard used the library voice "Hailey".
2. Put all lines in **one** request, so that the speaker and the mood stay together. Write the directions in square brackets before each line, and `[long pause]` between the lines. This is the exact text that was heard:

   ```text
   [whispers] [sleepy, tender] No alarm this morning. [long pause] [softly] [quiet wonder] Just a small light… slowly growing warmer. [long pause] [warmly] [happy, smiling voice] Lumo wakes you with slowly rising light, instead of an alarm. [long pause] [lovingly] Lumo. [short pause] Good morning.
   ```

3. Make three takes. The four lines above used 148 credits for each take.
4. Cut the take at the pauses, place each line at its time in the film, and mix as usual. Every candidate gets the same mix, so that the voice is compared and not the loudness.
5. A person listens and chooses. Without a listener, say so.

Use plain words without hyphens in a direction, and describe how the line is spoken, not what the person does: a direction can be read as a sound effect.

## On this computer, with Qwen3-TTS

Two takes were made from the recipe below. The listener called take 2 the best and "perfectly usable in an ad production". This is how it was made:

| Line | Model | Made from |
|---|---|---|
| 1 and 2, in one run | Qwen3-TTS Base, seed 10 | the soft sample, seed 25 (step 3) |
| 3 and 4 | Qwen3-TTS VoiceDesign, seed 28 | the first run (step 1), cut out, then only cleaned with the rest |

Only the sample and the Base seed were different in take 1:

| Take | Soft sample | Base seed | Pitch movement, line 1 / line 2 | Middle pitch, line 1 / line 2 | Length of line 1 |
|---|---|---|---|---|---|
| 1 | seed 32 | 5 | 7 / 5 semitones | 195 / 176 Hz | 1.49 s |
| 2, accepted | seed 25 | 10 | 10 / 8 semitones | 229 / 182 Hz | 1.24 s |

Both takes passed the checks: the same speaker, the right words, no hard cuts. So between samples that pass the checks, prefer the livelier one over the calmest. This rule is drawn from one choice.

The recipe, with two Qwen models:

1. VoiceDesign (server task `vdes`) speaks all lines in one run, with a description of the voice and the scene. Make many seeds (20 were made) and choose one. It fixes the voice.

   ```json
   { "model": "qwen3-voicedesign", "input": "No alarm this morning... Just a small light, slowly growing warmer... Lumo wakes you with slowly rising light, instead of an alarm... Lumo. Good morning.", "response_format": "wav", "seed": 28, "language": "English",
     "options": { "instruct": "Female voice actor, early thirties, warm, clear and natural. Voice-over for a cosy lamp advertisement: affectionate and full of quiet wonder, the voice rises and falls expressively, unhurried, close microphone in a quiet studio." } }
   ```

2. Keep its fuller lines (3 and 4 in the accepted take) untouched.
3. A quiet line needs a quiet sample of the same voice. Run VoiceDesign again on lines 1 and 2, with the same voice sentence and this direction: `Female voice actor, early thirties, warm, clear and natural. Voice-over for a cosy lamp advertisement, spoken very softly and quietly, low and unhurried, close microphone in a quiet studio.` Use the text `No alarm this morning... Just a small light, slowly growing warmer.` The voice changes a lot from seed to seed: with this direction, a speaker model gave 61 takes a likeness to line 3 of 0.35 to 0.78 (0.78 for the sample of the accepted take, 0.77 for take 1). So make 30 or more, a take needs about a second, and listen to each next to line 3. Keep the three or four that sound like the same woman, quiet and not dull.
4. Base (server task `clon`) speaks the quiet lines from this sample, together in one run, with the exact words of the sample as `reference_text`. Make about ten seeds from each sample. Then cut the lines apart at the full stop, not simply at the longest pause: that can be the one at the comma. The mood comes from the sample; Base takes no direction.

   ```json
   { "model": "qwen3-base", "input": "No alarm this morning. Just a small light, slowly growing warmer.", "response_format": "wav", "seed": 10, "language": "English",
     "voice_ref": { "type": "path", "path": "soft-sample.wav" },
     "options": { "reference_text": "<exact words of the sample>" } }
   ```

5. Set the loudness steps on the spoken parts alone, without the pauses, before the cleaning: Base speaks line 1 about as loud as line 2, or louder. Give the lines a fade of about 0.1 s at the end, and pauses of about 0.9 s. Put room tone under all of it: a quiet piece from a pause of the first run. Check every word with [`speech-words.mjs check`](speech-words.md), and listen.

The `model` value is the id that the server settings give the model. The same request with the same seed gave the same file again.

**Limits.** The verdict covers one English ad, one listener, 2026-12-26. Other languages, other voices and long texts were not judged, and the take was not compared with ElevenLabs. A version with VoiceDesign alone is possible and was not judged by ear.

- A sample made from a lively line gives a lively copy, and one long run of Base with one sample stays flat.
- dots.tts is the optional third model; the accepted take does not use it. Its options for a quiet line: `reference_text` (the exact words of the sample), language `en`, `num_inference_steps` 20, `guidance_scale` 1.2.
- The models ran on audio.cpp 0.9.4, not on the pinned 0.9.6.
- Sizes (bf16): about 4.2 GB each for the two Qwen models, 4.8 GB for dots.tts.
- Triage entries: `sound.a.qwen3-tts-1-7b-voicedesign`, `sound.a.qwen3-tts-1-7b-base`, `sound.a.dots-tts-soar`.

## VoxCPM2

For acted speech, use it only for a language that Qwen3-TTS does not speak, for example Turkish. Its voice was rejected for the ad: the lines did not sound like one voice, and flaws remained.

- Put the direction in round brackets before the line. Use one reference voice for every line, without its transcript: with it, the voice also copies the mood.
- Use the default `num_inference_steps` 10 and `guidance_scale` 1.5 to 2.0. Make three takes or more.
- Clean the reference first: `ffmpeg -i reference.wav -af "firequalizer=gain='if(gt(f,7000),-90,0)':delay=0.05" -ar 16000 -ac 1 reference-16k.wav`. The model reads it at 16 kHz and copies its noise.
- Repair hiss with a cleaner reference or another take, not with a cleaning tool afterwards.

## For every model

Lines spoken in separate runs drift apart in pitch, loudness and brightness. Where the model allows it, speak all lines in one run with pauses in the text, then cut. Choose takes as a set that fits together. Clean the result as [cleaning a voice](voice-cleanup.md) says.

Never use audio from ElevenLabs or another service as the reference for a local model, and never the voice of a real person without their written consent.
