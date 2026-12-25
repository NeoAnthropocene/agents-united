# Worked example: a 15-second film for a teapot

A written case, not the record of a run. The request: "A 15-second film for our teapot. The same woman in the whole film, one spoken line, with music." Two pictures are supplied: the woman (made up) and the teapot.

Three crafts make it, picture, video and music, and the copy owner gives the words. The lead runs `new --job "..." --seconds 15 --crafts picture,video,music --size 1344x768`, and the crew fills the file in:

```json
{
  "schema": "crew-sheet/2",
  "job": "a 15-second film for our teapot",
  "seconds": 15,
  "language": "English",
  "where": "our web page and Instagram, to people who drink tea",
  "format": { "fps": 24, "width": 1344, "height": 768 },
  "loudness": { "lufs": -16, "peak": -1 },
  "theme": {
    "says": "Good tea needs no hurry.",
    "feeling": "calm and warm, a quiet morning",
    "words": [{ "id": "w1", "text": "Take your time.", "use": "spoken" }]
  },
  "cast": [
    { "id": "p1", "who": "a woman of about 70, slim, oval face with deep smile lines, light skin, grey-blue eyes, short silver hair, round tortoiseshell glasses", "wears": "a sage green knitted cardigan, a cream linen shirt buttoned to the collar, dark brown wool trousers, brown leather slippers", "from": "assets/woman.png" }
  ],
  "screens": [
    { "id": "s1", "from": 0, "to": 4.5, "see": "Wide: she sits on a chair behind the table in morning light, the teapot and a white cup in front of her.", "moves": "She looks at the pot, takes the handle and carries it above the cup.", "hear": "quiet room", "words": [], "place": "her kitchen, at the table", "stage": [{ "who": "p1", "side": "centre", "does": "reaches for the pot and lifts it", "holds": "the teapot" }] },
    { "id": "s2", "from": 4.5, "to": 8.5, "see": "The same view: she bends over the cup.", "moves": "The tea runs in a thin stream, her eyes follow it.", "hear": "pouring", "words": [], "place": "her kitchen, at the table", "stage": [{ "who": "p1", "side": "centre", "does": "bends over the cup and pours", "holds": "the teapot" }] },
    { "id": "s3", "from": 8.5, "to": 15, "see": "The same view: the pot stands at its old place, the cup steams in her hands.", "moves": "She sets the pot down, lifts the cup, looks up at us, speaks and smiles.", "hear": "the pot on the wood, her voice, then quiet", "words": ["w1"], "place": "her kitchen, at the table", "stage": [{ "who": "p1", "side": "centre", "does": "lifts the cup, looks up and speaks", "holds": "the white cup" }] }
  ],
  "orders": [
    { "id": "still", "craft": "picture", "owner": "creative designer", "screens": ["s1"], "subject": "the woman, the teapot and a white cup on her kitchen table", "frame": "16:9, wide, the pot beside her right hand, the spout towards the cup in front of her, both hands in plain sight on the table", "style": "photo, morning light from a window", "keep": "her face, glasses and cardigan; the teapot's shape, glaze and one spout", "from": ["assets/woman.png", "assets/teapot.png"], "file": "media/assets/still.png" },
    { "id": "clips", "craft": "video", "owner": "motion designer", "screens": ["s1", "s2", "s3"], "action": "One take of 15 seconds from the still, without a cut, camera still. 0 to 2 s she looks at the pot and reaches for it; at 3 s it leaves the table; 4.5 to 8.5 s the tea runs, she bends over the cup; by 10 s the pot stands at its old place; then both hands lift the cup; at 12.5 s she looks up and speaks in the low, warm voice of a woman of seventy; she smiles. Each movement flows into the next, she breathes and blinks.", "keep": "her face, glasses and cardigan; the teapot's shape and glaze, the spout on its side; one cup", "words": ["w1"], "from": ["still"], "file": "media/assets/take.mp4" },
    { "id": "score", "craft": "music", "owner": "sound designer", "screens": ["s1", "s2", "s3"], "style": "solo piano with one soft string line", "mood": "unhurried, warm", "cues": [{ "at": 4.5, "what": "the tea starts to run: the strings enter" }, { "at": 8.5, "what": "the stream has stopped: only the piano is left" }, { "at": 12.5, "what": "one held chord under her line" }, { "at": 14, "what": "the last chord dies away" }], "strongest": "s2", "quiet": ["s3"], "from": [], "file": "media/assets/score.wav" }
  ],
  "tools": [
    { "craft": "picture", "kind": "model", "tool": "ComfyUI", "with": "quick-photo for the empty kitchen, image_flux3_two_pictures for her and then the pot", "reason": "", "open": "none", "yes": "", "agreed": "creative designer" },
    { "craft": "video", "kind": "model", "tool": "ComfyUI", "with": "one-long-take, then video_twice_as_large", "reason": "", "open": "none", "yes": "", "agreed": "motion designer" },
    { "craft": "music", "kind": "code", "tool": "coded score", "with": "sampled piano and strings", "reason": "", "open": "none", "yes": "", "agreed": "sound designer" }
  ],
  "final": "media/assets/teapot-film.mp4",
  "heard": "the sound designer, on speakers; the user has not listened yet"
}
```

What the sheet settles, and what it would refuse:

- She is described once, in `cast`, with every piece of clothing down to the shoes. `orders` puts these words into the picture and video orders, so that every shot says them.
- The still comes first, and the whole action is one take from it. The three screens are parts of the story, not three clips: they tell the sound creative when the tea runs and when she speaks.
- The music is fitted at the end to the take that was chosen: the model keeps the order of the actions, and the seconds only roughly.
- The two model crafts use one model runtime. The score is written in code, and that needs no reason. Had the sound creative chosen a voice model in audio.cpp beside it, `check` would ask for the reason in `reason`.
- The line is three words and takes a little over a second, so it fits. It is in the `words` of the clips and nowhere else. A voice order with the same line would be refused, because it would be heard twice.
- The music has its height where the tea runs and steps back at the end. Its cues fall on the changes of the story, at 4.5 and 8.5 seconds.
- `deliver` adds what is not shown here: the measured time of the line in `words`, the mix, and `made`, which says for which length, words and cues each file was made.
- `heard` is honest. "nobody" is also allowed; then the lead asks the user to listen and names the places.

For a team without a motion or a sound creative: `new --job "three posts for the tea shop" --pictures 3 --crafts picture,music`, and the music order gets `"left": "no sound creative here; the digital-agency Bundle has one"` and, after the user was asked, `"told": "pictures without music, 2026-12-25"`. An order that is left open needs no other field and no tool. The three pictures go into `file` as a list.
