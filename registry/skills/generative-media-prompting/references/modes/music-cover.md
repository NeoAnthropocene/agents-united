# Music cover (`music-cover`)

Use when: generating a new performance of a song from an input recording.
Cards that support it: see the [model index](../models/index.md) for cards that list this mode.

## How to phrase it
- The input recording must be the user's own or in the public domain.
- State what should carry over from the recording, such as melody or section order, and describe the new performance through genre, instruments, arrangement and vocal delivery.
- State the target length in seconds and tempo in beats per minute using the card's supported values. For a vocal cover, also state the language and place the words to sing in the lyrics block as the card specifies.
- Lyrics must be the user's own or written fresh by the agent. Never use the lyrics of an existing song. Never use "in the style of" a named living artist in an example.
- For a vocal cover, show the expanded prompt and lyrics before the run.

## ComfyUI template
- Load the recording into the audio input named on the card. Put the performance instructions in the prompt and supply any lyrics through the documented lyrics input.

## Pitfalls
- Inspect the recording as well as the lyrics block for existing-song lyrics. Ask for an instrumental input or a recording with the user's own or freshly written lyrics if the recording would pass existing-song lyrics into the cover.
