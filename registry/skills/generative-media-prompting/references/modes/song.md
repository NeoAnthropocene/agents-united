# Song with lyrics (`song`)

Use when: generating a song with sung lyrics from a text request.
Cards that support it: see the [model index](../models/index.md) for cards that list this mode.

## How to phrase it
- Put genre and style tags in the style prompt. Describe instrumentation, mood and vocal delivery in musical terms.
- State the target length in seconds, the tempo in beats per minute and the language the singer should use. Take supported values from the card.
- Put the words to sing in a separate lyrics block. Mark sections with labels such as `[Verse]` and `[Chorus]` in the syntax the card specifies, and include each section in performance order.
- Lyrics must be the user's own or written fresh by the agent. Never use the lyrics of an existing song. Never use "in the style of" a named living artist in an example.
- Show the expanded prompt and the lyrics before every song run.

## ComfyUI template
- Put the style prompt, lyrics and settings into the fields named on the model card. If the card specifies a combined prompt, format the blocks in that order.

## Pitfalls
- Instructions inside the lyrics block can be sung. Keep production notes in the style prompt and write only the words to sing and supported section markers in the lyrics block.
