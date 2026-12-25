# Directing a synthetic voice

For speech that must carry feeling: an ad, a story film, a character. Neutral narration does not need this.

Evidence: one listener, one 18-second ad, in English, 2026-12-25. The same script without directions was "no emotions". With one direction for each line the local voice was "much more better", and usable if its sound quality improves. The ElevenLabs takes below were judged much better than the local ones. Nothing is known here about other languages.

## Write the direction first

Use the approved words. For each line write one feeling, the pace and the one word that carries the line. Give each line its own. These are the directions that the local voice got; the ElevenLabs text is below.

| Line | Direction |
|---|---|
| No alarm this morning. | soft, sleepy and close, almost a whisper, tender, slow, stress on No |
| Just a small light, slowly growing warmer. | quiet wonder, amazed and gentle, slow, opening up towards the word warmer |
| Lumo wakes you with slowly rising light, instead of an alarm. | smiling, happy and affectionate, lively melody, natural pace, stress on Lumo |
| Lumo. Good morning. | bright warm smile, loving, greeting somebody dear, stress on morning |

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

## On this computer, with VoxCPM2

1. Choose one designed take as the reference voice and use it for every line. Do not send its transcript: with a transcript the voice also copies the mood of the reference.
2. Write the direction in round brackets before the line: `(soft, sleepy and close, almost a whisper, tender, slow, stress on No)No alarm this morning.`
3. Use `num_inference_steps` 30 and `guidance_scale` 3.0: the noise measured lower than with the defaults 10 and 2.0, which made the takes that were heard. Make two or three takes per line.
4. Listen for noise above 8 kHz in the vowels. The model hears the reference only up to 8 kHz and makes the rest itself, so a clean reference makes the noise weaker but does not remove it (measured on 2026-12-25, no listener). A dynamic cut from about 7.5 kHz that leaves s and sh alone hides it; say so when you use one.

Never use audio from ElevenLabs or another service as the reference for a local model, and never the voice of a real person without their written consent.
