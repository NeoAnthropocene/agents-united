# Reference-to-video (`reference-to-video`)

Use when: generating a new video that preserves a subject, object or style from reference inputs without pinning the exact first frame.
Cards that support it: none of the first eight cards; later cards (PRM-2) add models (Wan VACE and MiniMax-H3 Ref2VA).

## How to phrase it
- Describe the output video scene, motion and camera, naming the reference subject and stating which identity traits must stay consistent (see `models/wan21-1-3b.md`).
- Several shots of one film: people, places and things each get one picture and one description, used word for word in every shot. Read `references/film-consistency.md` of the Skill `workflow-creative-production`.
- Once a PRM-2 card is available, expand the prompt in that model's family and show the expanded prompt to the user before every video run (plan decision D44).

## stable-diffusion.cpp flags
- `-M vid_gen --video-frames <N> --fps <F>`: required base video flags `[S1][S2]`.
- Wan 2.1 VACE takes `-i <ref.png>` for reference conditioning `[S1]`.
- Reference flags for other PRM-2 models (such as MiniMax-H3) are not sourced at the pinned tag yet and belong to the PRM-2 cards.
- Model-specific frame counts, frame rates and syntax belong to the PRM-2 cards.

## Pitfalls
- Passing `-i <ref.png>` to `wan22-a14b` expecting subject preservation; on `wan22-a14b`, `-i` runs first-frame animation ([i2v](i2v.md)) `[S1]`.

## Sources
- [S1] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/docs/models/wan.md, MIT, read 2026-11-30
- [S2] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/examples/common/common.cpp, MIT, read 2026-11-30
