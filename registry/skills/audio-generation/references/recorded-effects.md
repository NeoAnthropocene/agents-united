# Recorded effects for everyday sounds

Read this when a cue is a thing people know from life: a pencil on paper, footsteps, a door, a crate, a shop bell.

## Record or find it; do not synthesise it

Synthesis suits sounds that belong to no real object: a tick, a pulse, a riser, an interface tone. For a real object, use, in this order:

1. a recording the user supplies or allows you to make;
2. a licensed library the project already has;
3. single free recordings, as below;
4. synthesis, and say in the hand-off that it is a stand-in.

Tuning a synthetic pencil does not make it a pencil. On one 45-second film, a full round of better strokes, brightness and levels improved every measurement, while an AI listener's scores for pencil, crate, pins and footsteps stayed low.

## Single free recordings

FSD50K is a public set of labelled sound recordings. The whole set is several gigabytes, but a copy on Hugging Face serves each file alone, usually under 2 MB, without sign-in. The download still needs the user's yes: name the number of files and the total size.

- Dataset `Fhrozen/FSD50k` at commit `ccf1acaff12f3f4a4c10052dddafbb6d22152c9b`. A file is `https://huggingface.co/datasets/Fhrozen/FSD50k/resolve/ccf1acaff12f3f4a4c10052dddafbb6d22152c9b/clips/eval/<number>.wav` (or `clips/dev/`).
- Start with `labels/eval.csv` (1 MB: labels such as `Writing` or `Walk_and_footsteps`) and `metadata/eval_clips_info_FSD50K.json` (4.5 MB: title, description, tags, `license`, `uploader`). The `dev` metadata is 22 MB; fetch it only when `eval` has no match.
- **Read the `license` of each recording, not the licence of the set.** Take only `http://creativecommons.org/publicdomain/zero/1.0/` (CC0). Fewer than half of the `eval` recordings have it; others are `by`, `sampling+` or `by-nc`, which forbids commercial use.
- Read the description too. When the author asks for credit or a notice, give it or take another recording.
- Record number, title, author, licence, address, size and SHA-256 in the source ledger, and delete the recordings you did not use.

When nothing fits, choose a stand-in with the same material and gesture, and name it as one: wood blocks and a chest lid for a crate, a knife landing in wood for a pin.

## Keep it recognisable

- **Cut as little as you can.** Keep natural starts and ends, with short fades. For a walk, prefer longer pieces of one real walk, stretched or shifted a little to meet the cues, over single steps placed one by one. In the film above, the untouched walk was recognised at once; after it was cut into single steps and processed, it read as woody taps.
- **Give it its own place.** If the music sits where the effect sits, the effect is lost. Move the effect or thin the music in that band.
- **Let the music step back about 3 dB or less.** A dip of 12 dB under footsteps was heard as pumping.
- **Put it in the same room** as the music, with the same short reverb.
- **Not every step needs a sound.** One clear walk reads better than a crowd of taps.

Then listen, or have someone listen. A measurement cannot say whether a pencil sounds like a pencil: see `audiovisual-review`, `references/ai-listening.md`.

Source of the film facts: one film, 2026-12-18, nine sound rounds in the digital-agency Bundle, with one AI listener. Read them as leads, not as measured laws.
