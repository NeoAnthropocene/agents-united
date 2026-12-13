# Instrumental music (`instrumental`)

Use when: generating music without vocals.
Cards that support it: see the [model index](../models/index.md) for cards that list this mode.

## How to phrase it
- Open the style prompt with "instrumental, no vocals" and name the genre, lead instruments, rhythm, mood and arrangement. Describe how the arrangement builds or resolves if it matters.
- State the target length in seconds and tempo in beats per minute using the card's supported values.
- Lyrics must be the user's own or written fresh by the agent. Never use the lyrics of an existing song. Never use "in the style of" a named living artist in an example. Keep the lyrics field empty for this mode, following the card's convention for an empty field.

## ComfyUI template
- Put the musical description in the prompt field and use the instrumental setting if the card specifies one.

## Pitfalls
- A choir, chant or vocal sample in the style prompt can introduce voices. Describe the texture through instruments when the output needs to be instrumental.
