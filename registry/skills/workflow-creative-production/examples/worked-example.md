# Worked example: a 15-second film for a teapot

A written case, not the record of a run. The request: "A 15-second film for our teapot. The same woman in the whole film, one spoken line, with music." Two pictures are supplied: the woman (made up) and the teapot.

Two crafts make it, video and music, and the copy owner gives the words. The lead runs `new --job "..." --seconds 15 --crafts video,music`, and the crew fills the file in:

```json
{
  "schema": "crew-sheet/1",
  "job": "a 15-second film for our teapot",
  "seconds": 15,
  "theme": {
    "says": "Good tea needs no hurry.",
    "feeling": "calm and warm, a quiet morning",
    "words": [{ "id": "w1", "text": "Take your time.", "use": "spoken" }]
  },
  "screens": [
    { "id": "s1", "from": 0, "to": 5, "see": "Wide: the kitchen in morning light. She sets the teapot on the table.", "moves": "She walks in from the left; steam rises.", "hear": "steps, the teapot on wood", "words": [] },
    { "id": "s2", "from": 5, "to": 10, "see": "Closer: she pours into a white cup and looks up.", "moves": "The tea runs in a thin stream.", "hear": "pouring, then her voice", "words": ["w1"] },
    { "id": "s3", "from": 10, "to": 15, "see": "The cup in the light, her hands around it.", "moves": "A slow push in.", "hear": "quiet room", "words": [] }
  ],
  "orders": [
    { "id": "clips", "craft": "video", "owner": "motion designer", "screens": ["s1", "s2", "s3"], "action": "She brings the teapot, pours, holds the cup. Three shots that go on from each other.", "keep": "her face, glasses and cardigan; the teapot's shape and glaze; the same kitchen", "words": ["w1"], "from": [], "file": "media/assets/clips.mp4" },
    { "id": "score", "craft": "music", "owner": "sound designer", "screens": ["s1", "s2", "s3"], "style": "solo piano with one soft string line", "mood": "unhurried, warm", "cues": [{ "at": 5, "what": "the tea starts to run: the strings enter" }, { "at": 7.5, "what": "she speaks: the piano holds one chord" }, { "at": 10, "what": "only the piano is left" }], "strongest": "s2", "quiet": ["s3"], "from": [], "file": "media/assets/score.wav" }
  ],
  "tools": [
    { "craft": "video", "kind": "model", "tool": "ComfyUI", "with": "person-and-product, then video_h3_next_shot_same_people", "reason": "", "open": "none", "yes": "", "agreed": "motion designer" },
    { "craft": "music", "kind": "code", "tool": "coded score", "with": "sampled piano and strings", "reason": "", "open": "none", "yes": "", "agreed": "sound designer" }
  ],
  "final": "media/assets/teapot-film.mp4",
  "heard": "the sound designer, on speakers; the user has not listened yet"
}
```

What the sheet settles, and what it would refuse:

- The two crafts use one model runtime. The score is written in code, and that needs no reason. Had the sound creative chosen a voice model in audio.cpp beside it, `check` would ask for the reason in `reason`.
- The line is three words and takes a little over a second, so it fits. It is in the `words` of the clips and nowhere else. A voice order with the same line would be refused, because it would be heard twice.
- The music has its height where the tea runs and steps back at the end. Its cues fall on the changes of the picture, at 5 and 10 seconds.
- `heard` is honest. "nobody" is also allowed; then the lead asks the user to listen and names the places.

For a team without a motion or a sound creative: `new --job "three posts for the tea shop" --pictures 3 --crafts picture,music`, and the music order gets `"left": "no sound creative here; the digital-agency Bundle has one"`. An order that is left open needs no other field and no tool. The three pictures go into `file` as a list.
