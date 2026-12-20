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
    { "id": "s1", "from": 0, "to": 5, "see": "Wide: she sits on a chair behind the table in morning light, the teapot and a white cup in front of her.", "moves": "She takes the handle and lifts the pot above the cup.", "hear": "quiet room", "words": [] },
    { "id": "s2", "from": 5, "to": 10, "see": "Close: her hand, the teapot and the cup.", "moves": "She tips the pot; the tea runs in a thin stream until the cut.", "hear": "pouring", "words": [] },
    { "id": "s3", "from": 10, "to": 15, "see": "Wide again: the teapot stands, the cup steams.", "moves": "She looks up at us, speaks, and rests.", "hear": "her voice, then quiet", "words": ["w1"] }
  ],
  "orders": [
    { "id": "still", "craft": "picture", "owner": "creative designer", "screens": ["s1"], "subject": "the woman, the teapot and a white cup on her kitchen table", "frame": "16:9, wide, the pot beside her right hand, the spout towards the cup in front of her, both hands in plain sight on the table", "style": "photo, morning light from a window", "keep": "her face, glasses and cardigan; the teapot's shape, glaze and one spout", "from": ["assets/woman.png", "assets/teapot.png"], "file": "media/assets/still.png" },
    { "id": "ends", "craft": "picture", "owner": "creative designer", "screens": ["s1", "s2", "s3"], "subject": "three more pictures, each one edit of the still. Lifted: she leans forward, her fist round the top of the handle, the pot level above the cup, her eyes on the spout, her left hand at the saucer. Pouring: she bends lower, the tea runs, her eyes on the cup. Full: the pot stands again, both hands round the full cup, she bends over it and smells the tea", "frame": "the same as the still", "style": "the same as the still", "keep": "who she is: face shape, age, hair, glasses, cardigan; the pot with one spout on the same side; the cup with its handle; the room and the camera", "from": ["still"], "file": ["media/assets/lifted.png", "media/assets/pouring.png", "media/assets/full.png"] },
    { "id": "clips", "craft": "video", "owner": "motion designer", "screens": ["s1", "s2", "s3"], "action": "Three shots with a cut between them, camera still: from the still to lifted; a close crop, from lifted to pouring; from full, she looks up and speaks in the low, warm voice of a woman of seventy.", "keep": "her face, glasses and cardigan; the teapot's shape and glaze; the same kitchen", "words": ["w1"], "from": ["still", "ends"], "file": "media/assets/clips.mp4" },
    { "id": "score", "craft": "music", "owner": "sound designer", "screens": ["s1", "s2", "s3"], "style": "solo piano with one soft string line", "mood": "unhurried, warm", "cues": [{ "at": 5, "what": "the tea starts to run: the strings enter" }, { "at": 10, "what": "the stream has stopped: only the piano is left, one held chord under her line" }, { "at": 14, "what": "the last chord dies away" }], "strongest": "s2", "quiet": ["s3"], "from": [], "file": "media/assets/score.wav" }
  ],
  "tools": [
    { "craft": "picture", "kind": "model", "tool": "ComfyUI", "with": "quick-photo for the empty kitchen, image_flux3_two_pictures for her and then the pot, photo-edit for the other three", "reason": "", "open": "none", "yes": "", "agreed": "creative designer" },
    { "craft": "video", "kind": "model", "tool": "ComfyUI", "with": "picture-to-picture for s1 and s2, talking-clip for s3, then clip-twice-as-large", "reason": "", "open": "none", "yes": "", "agreed": "motion designer" },
    { "craft": "music", "kind": "code", "tool": "coded score", "with": "sampled piano and strings", "reason": "", "open": "none", "yes": "", "agreed": "sound designer" }
  ],
  "final": "media/assets/teapot-film.mp4",
  "heard": "the sound designer, on speakers; the user has not listened yet"
}
```

What the sheet settles, and what it would refuse:

- The still comes first, and the other three pictures are edits of it, so the woman, the pot and the cup stand where they belong in every shot. The first two shots also know where they end. No shot goes on from the last one.
- The two model crafts use one model runtime. The score is written in code, and that needs no reason. Had the sound creative chosen a voice model in audio.cpp beside it, `check` would ask for the reason in `reason`.
- The line is three words and takes a little over a second, so it fits. It is in the `words` of the clips and nowhere else. A voice order with the same line would be refused, because it would be heard twice.
- The music has its height where the tea runs and steps back at the end. Its cues fall on the changes of the picture, at 5 and 10 seconds.
- `heard` is honest. "nobody" is also allowed; then the lead asks the user to listen and names the places.

For a team without a motion or a sound creative: `new --job "three posts for the tea shop" --pictures 3 --crafts picture,music`, and the music order gets `"left": "no sound creative here; the digital-agency Bundle has one"`. An order that is left open needs no other field and no tool. The three pictures go into `file` as a list.
