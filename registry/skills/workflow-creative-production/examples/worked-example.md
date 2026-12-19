# Worked example: a 15-second film for a teapot

A written case, not the record of a run. The request: "A 15-second film for our teapot. The same woman in the whole film, one spoken line, with music." Two pictures are supplied: the woman (made up) and the teapot.

Three crafts make it, picture, video and music, and the copy owner gives the words. The lead runs `new --job "..." --seconds 15 --crafts picture,video,music`, and the crew fills the file in:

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
    { "id": "s1", "from": 0, "to": 5, "see": "Wide: she sits at the table in morning light, the teapot and a white cup in front of her.", "moves": "Steam rises; she breathes and smiles a little.", "hear": "quiet room", "words": [] },
    { "id": "s2", "from": 5, "to": 10, "see": "Close: her hand, the teapot and the cup.", "moves": "She lifts the teapot and pours; the tea runs in a thin stream.", "hear": "pouring", "words": [] },
    { "id": "s3", "from": 10, "to": 15, "see": "Wide again: the teapot stands, the cup steams.", "moves": "She looks up at us, speaks, and rests.", "hear": "her voice, then quiet", "words": ["w1"] }
  ],
  "orders": [
    { "id": "still", "craft": "picture", "owner": "creative designer", "screens": ["s1"], "subject": "the woman, the teapot and a white cup on her kitchen table", "frame": "16:9, wide, the cup on the side of the spout, the handle free for her hand", "style": "photo, morning light from a window", "keep": "her face, glasses and cardigan; the teapot's shape, glaze and one spout", "from": ["assets/woman.png", "assets/teapot.png"], "file": "media/assets/still.png" },
    { "id": "clips", "craft": "video", "owner": "motion designer", "screens": ["s1", "s2", "s3"], "action": "Three shots, each from the still or a close crop of it, with a cut between them: she sits; close, she pours; she looks up and speaks.", "keep": "her face, glasses and cardigan; the teapot's shape and glaze; the same kitchen", "words": ["w1"], "from": ["still"], "file": "media/assets/clips.mp4" },
    { "id": "score", "craft": "music", "owner": "sound designer", "screens": ["s1", "s2", "s3"], "style": "solo piano with one soft string line", "mood": "unhurried, warm", "cues": [{ "at": 5, "what": "the tea starts to run: the strings enter" }, { "at": 10, "what": "the stream has stopped: only the piano is left, one held chord under her line" }, { "at": 14, "what": "the last chord dies away" }], "strongest": "s2", "quiet": ["s3"], "from": [], "file": "media/assets/score.wav" }
  ],
  "tools": [
    { "craft": "picture", "kind": "model", "tool": "ComfyUI", "with": "image_flux3_two_pictures", "reason": "", "open": "none", "yes": "", "agreed": "creative designer" },
    { "craft": "video", "kind": "model", "tool": "ComfyUI", "with": "clip-first-look for s1 and s2, talking-clip for s3", "reason": "", "open": "none", "yes": "", "agreed": "motion designer" },
    { "craft": "music", "kind": "code", "tool": "coded score", "with": "sampled piano and strings", "reason": "", "open": "none", "yes": "", "agreed": "sound designer" }
  ],
  "final": "media/assets/teapot-film.mp4",
  "heard": "the sound designer, on speakers; the user has not listened yet"
}
```

What the sheet settles, and what it would refuse:

- The still comes first and all three shots start from it, so the woman, the pot and the cup stand where they belong in every shot. No shot goes on from the last one.
- The two model crafts use one model runtime. The score is written in code, and that needs no reason. Had the sound creative chosen a voice model in audio.cpp beside it, `check` would ask for the reason in `reason`.
- The line is three words and takes a little over a second, so it fits. It is in the `words` of the clips and nowhere else. A voice order with the same line would be refused, because it would be heard twice.
- The music has its height where the tea runs and steps back at the end. Its cues fall on the changes of the picture, at 5 and 10 seconds.
- `heard` is honest. "nobody" is also allowed; then the lead asks the user to listen and names the places.

For a team without a motion or a sound creative: `new --job "three posts for the tea shop" --pictures 3 --crafts picture,music`, and the music order gets `"left": "no sound creative here; the digital-agency Bundle has one"`. An order that is left open needs no other field and no tool. The three pictures go into `file` as a list.
