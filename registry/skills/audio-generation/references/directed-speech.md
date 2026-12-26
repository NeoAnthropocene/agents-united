# Directing a synthetic voice

For speech that must carry feeling: an ad, a story film, a character. Neutral narration does not need this.

Evidence: one listener, one 18-second ad, in English, 2026-12-25. The same script without directions was "no emotions". With one direction for each line the local voice was "much more better", and the ElevenLabs takes were judged much better than the local ones. On 2026-12-26 the same listener judged a version with four lines (about 14 s) made with other local models. Nothing is known here about other languages.

The order for acted speech:

1. ElevenLabs stays the first offer when it is connected.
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
- Loudness steps of the chosen take: line 1 is 3 dB quieter than line 2, line 2 about 8 dB quieter than line 3, line 4 about as loud as line 3.
- Do not ask for "extreme" or "theatrical". Such a take moved a lot inside every line, without a story between the lines, and the listener said "toning is not quite right".

## With ElevenLabs, when it is connected

First one yes from the user for the whole paid job: say how many takes, how many credits, and that the words are sent to the service.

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

The chosen take, as it was heard:

| Line | Model | Sample |
|---|---|---|
| 1 | Qwen3-TTS Base | the finished line 2 |
| 2 | dots.tts | made from line 2 of the VoiceDesign run, then changed by a test script |
| 3 and 4 | Qwen3-TTS VoiceDesign | none, cut from the run |

The recipe to use, with two Qwen models:

1. VoiceDesign (server task `vdes`) speaks all lines in one run, with a description of the voice and the scene. Make many seeds (20 were made) and choose one. It fixes the voice.

   ```json
   { "model": "qwen3-voicedesign", "input": "No alarm this morning... Just a small light, slowly growing warmer... Lumo wakes you with slowly rising light, instead of an alarm... Lumo. Good morning.", "response_format": "wav", "seed": 28, "language": "English",
     "options": { "instruct": "Female voice actor, early thirties, warm, clear and natural. Voice-over for a cosy lamp advertisement: affectionate and full of quiet wonder, the voice rises and falls expressively, unhurried, close microphone in a quiet studio." } }
   ```

2. Keep its fuller lines (3 and 4 in the chosen take) untouched.
3. A quiet line needs a quiet sample of the same voice. Run VoiceDesign again on lines 1 and 2, with the same voice sentence and this direction: `Female voice actor, early thirties, warm, clear and natural. Voice-over for a cosy lamp advertisement, spoken very softly and quietly, low and unhurried, close microphone in a quiet studio.` Use the text `No alarm this morning... Just a small light, slowly growing warmer.` The voice changes a lot from seed to seed: with this direction, a speaker model gave 61 takes a likeness to line 3 of 0.35 to 0.78 (0.66 for line 2 of the chosen take). So make 30 or more, a take needs about a second, and listen to each next to line 3. Keep the three or four that sound like the same woman, quiet and not dull. This step is measured, not heard by anybody.
4. Base (server task `clon`) speaks the quiet lines from this sample, together in one run, with the exact words of the sample as `reference_text`. Make about ten seeds from each sample. Then cut the lines apart at the full stop, not simply at the longest pause: that can be the one at the comma. The mood comes from the sample; Base takes no direction. Line 1 was made this way, there from line 2 as the sample.

   ```json
   { "model": "qwen3-base", "input": "No alarm this morning. Just a small light, slowly growing warmer.", "response_format": "wav", "seed": 2, "language": "English",
     "voice_ref": { "type": "path", "path": "soft-sample.wav" },
     "options": { "reference_text": "<exact words of the sample>" } }
   ```

5. Set the loudness steps on the spoken parts alone, without the pauses, before the cleaning: Base speaks line 1 about as loud as line 2, or louder. Give the lines a fade of about 0.1 s at the end, and pauses of about 0.9 s. Put room tone under all of it: a quiet piece from a pause of the first run. Check every word and listen.

The `model` value is the id that the server settings give the model. The same request with the same seed gave the same file again.

**Limits.** Line 2 of the chosen take came from dots.tts, with a sample that a test script of ours had turned half into breath. That script is not in the library, so the recipe above is not exactly what was heard. A version with VoiceDesign alone is possible and was not judged by ear. The listener preferred the chosen take, but did not say that it is good enough for an ad.

- A sample made from a lively line gives a lively copy, and one long run of Base with one sample stays flat.
- dots.tts is the optional third model. Its options for line 2: `reference_text` (the exact words of the sample), language `en`, `num_inference_steps` 20, `guidance_scale` 1.2.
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
