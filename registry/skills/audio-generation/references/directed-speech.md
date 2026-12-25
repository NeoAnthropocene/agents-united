# Directing a synthetic voice

For speech that must carry feeling: an ad, a story film, a character. Neutral narration does not need this.

Evidence: one listener, one 18-second ad, in English, 2026-12-25. The same script without directions was "no emotions". With one direction for each line the local voice was "much more better", and usable if its sound quality improves. The ElevenLabs takes below were judged much better than the local ones. Nothing is known here about other languages.

## Write the direction first

Use the approved words. For each line write one feeling, the pace and the one word that carries the line. The lines of one ad differ: four lines with the same direction sound flat.

| Line | Direction |
|---|---|
| No alarm this morning. | sleepy, close, almost a whisper |
| Just a small light, slowly growing warmer. | quiet wonder, slow, weight on "warmer" |
| Lumo wakes you with slowly rising light, instead of an alarm. | a smile at the name, clear |
| Lumo. Good morning. | warm, awake, a real good morning |

## With ElevenLabs, when it is connected

Sending the words and spending credits need the user's yes first.

1. Model `eleven_v4`, and a voice of the service that fits the part.
2. Put all lines in **one** request, so that the speaker and the mood stay together. Write the direction in square brackets before each line, and `[long pause]` between the lines:
   `[sleepy, close, almost whispering] No alarm this morning. [long pause] [quiet wonder, slow] Just a small light, slowly growing warmer.`
3. Make three takes. The four lines above used 148 credits for each take.
4. Cut the take at the pauses, place each line at its time in the film, and mix as usual. Every candidate gets the same mix, so that the voice is compared and not the loudness.
5. A person listens and chooses. Without a listener, say so.

A direction can be read as a sound effect: describe the voice ("low, soft voice"), not a noise.

## On this computer, with VoxCPM2

1. Choose one designed take as the reference voice and use it for every line. Do not send its transcript: with a transcript the voice also copies the mood of the reference.
2. Write the direction in round brackets before the line: `(sleepy, close to the microphone, slow)No alarm this morning.`
3. Use `num_inference_steps` 30 and `guidance_scale` 3.0. Make two or three takes per line.
4. Listen for noise above 8 kHz in the vowels. The model hears the reference only up to 8 kHz and makes the rest itself, so a clean reference makes the noise weaker but does not remove it (measured on 2026-12-25, no listener). A dynamic cut from about 7.5 kHz that leaves s and sh alone hides it; say so when you use one.

Never use audio from ElevenLabs or another service as the reference for a local model, and never the voice of a real person without their written consent.
