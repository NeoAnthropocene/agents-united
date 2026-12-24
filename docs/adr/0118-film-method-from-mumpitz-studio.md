# ADR 0118: Take the film method of Mickmumpitz Studio into our ComfyUI route

- **Status**: Accepted in part, 2026-12-24. The crew sheet, the clip check and the writing rules are built. The workflows for a cast are not, because the test did not support them. Work package 5 of [Plan 059](../../plans/059-creative-follow-ups.md).
- **Asked for by**: the maintainer, 2026-12-23: inspect the repository, bring it into our local ComfyUI route, and rewrite its agent for our creative subagents.
- **Builds on**: [ADR 0106](0106-the-creatives-share-one-crew-sheet.md) (the crew sheet) and the [ComfyUI workflow index](../../registry/skills/creative-tech-triage/references/workflows/index.md).

## Context

[Mickmumpitz Studio](https://github.com/mickmumpitz/mickmumpitz-studio) is a set of 11 ComfyUI workflows for realistic people on MiniMax H3, with an agent for Hermes that plans, renders and checks short films. Read on 2026-12-23 at commit `6868e4fa`. The repository was two days old, had no release and calls its agent a beta.

| Part | Licence | Use for us |
|---|---|---|
| Workflows, tools and agent code | MIT | May be adapted. Its copyright and licence text stay with what we take |
| The example cast (Lena, Grace, Taro) | Educational use only | **Never copied**, not for tests either. We make our own test people |
| MiniMax H3 models | MiniMax H3 Community License | Already in our stack. It leaves out the EU, the UK, South Korea and the USA. MiniMax has a [request form](https://platform.minimax.io/h3-license) for users there (read 2026-12-24; it names no price). A request is not a granted licence |
| Five extra node packs, one of them GPL-3.0 | Each its own | Third-party code. Allowed after a security check, and then pinned ([ADR 0119](0119-custom-comfyui-nodes-are-checked-pinned-and-compared-with-upstream.md)) |

### What it has and we do not

| Its method | Our route today |
|---|---|
| A cast first: portrait pair, character sheet and expressions for every person, used again in every shot | One picture of a person for one shot, or shots cut from one start picture |
| Several takes of a portrait, and the best face match is kept by measurement | The role looks at the result |
| Checks after each clip: is it the same face, were the right words spoken, did the camera do what was planned. A broken take is made again once | A picture of six frames to look at, and a line on whether there is sound |
| Staging as data: who stands where, which side, what stays the same | Free text in the crew sheet |
| Writing rules for H3, which has no negative prompt | A shorter list in `generative-media-prompting` |
| Turnaround of a person, a 360-degree place, a camera look at the end | None of ours |

Enlarging a clip with Kandinsky, a long take in parts, and a person with their own voice are already in our index. Ours stay unless a side-by-side test shows that its version is better.

Its central idea fits us well: the language model writes short descriptions and picks a step, and scripts do the numbers, file names, seeds and checks.

## Decision

1. **Rewrite, do not install.** No Hermes, no local chat model, none of its servers and none of its node packs. The example cast was not copied.
2. **People and staging are fields of the crew sheet.** Each person is written down once, with every piece of clothing. Each screen says who is there, on which side, and what they do. The check refuses a person without clothes, two people on one side, and sides that swap without a reason. The orders repeat the same full words for every shot. A piece without people is asked nothing.
3. **The writing rules for a shot with people** stand on the H3 card of `generative-media-prompting`.
4. **A clip check without a model** (`clip-check.mjs` of `audiovisual-review`) looks for cuts, black bars and dark grid lines. It stands beside looking at the clip and does not replace that.
5. **No workflows for a portrait pair, a character sheet and a shot with them.** The rule for this was fixed before the first clip, and the test did not reach it.
6. **No face check is shipped** for now. The numbers are below; the maintainer decides.
7. **Enlarging, long takes and a person's own voice** stay as they are.
8. **The source is named** in the notices of both Skills with its commit.

## What was tested

All on 2026-12-24, on one 16 GB card with ComfyUI 0.49.0. The people are invented, and the clips stay on the test computer.

### Does a character sheet keep a person the same?

One route used one portrait. The other used a front and side portrait plus a character sheet. Both had 8 steps, the same text with every piece of clothing named, three shots (walking, from the side, turning around) and four seeds each. A worker who saw only shuffled names counted wrong clothes, hair and scar in twelve frames of every clip. The rule: build the workflows only if the sheet has at least 4 faulty clips fewer of 12.

| 12 clips each | One portrait | Pair and sheet |
|---|---|---|
| Clips with wrong clothes, hair or scar | 1 (high boots for ankle boots) | 0 |
| Another defect that can be seen, not part of the rule | 1 (thin light lines over the hair) | 2 (the reference pictures shine through at the start; a second copy of her) |
| Seconds per clip, on average | 150 | 161 |

One fewer is not four fewer, so this part is closed. In the pilot before it, one portrait had wrong clothes in 2 of 6 clips; there the text did not name every piece. The shots were different, so the two sets cannot be compared directly.

### Does the clip check find broken clips?

It found planted cuts, black bars and lines in a bright scene. It missed a one-second cross-fade and a single line in a dark scene. On the 24 new clips it raised no false alarm, and it also passed all three clips with a defect in the last table: it cannot see those.

### Can a small model tell the person from another one?

Tried with YuNet (MIT) and AuraFace (Apache-2.0), on the processor, against the one portrait. The number is the mean likeness over a clip; higher is more alike.

| Clip of | Likeness |
|---|---|
| The right woman, 24 clips | 0.33 to 0.69 |
| Another woman made from the same words | 0.40 |
| A similar woman, a young woman, a man (one clip each) | 0.09, 0.13, 0.04 |

The two routes had the same numbers. The studio's line of 0.52 would refuse many good clips where the face is small or turned away. A line near 0.25 would refuse a clearly other person and no good clip of ours. No line separates the woman from a double of the same words, and that is the mistake that an eye misses too. One clip for each other person is little, and the line was read from these same clips.

### Enlarging and voice

One run each. The re-draw of the studio took 618 seconds for five seconds of film at 1344 x 768 and added little. `clip-twice-as-large` stays our choice for detail: it runs without its low-memory setting up to 864 x 480, and its row now says so. Both voice routes gave the same woman. Its route has no method for a long take, so there was nothing to compare.

### A story with two people, and a product clip without any

A 30-second story of six takes was made from one crew sheet, with one portrait for each person. By eye, both people keep their faces, clothes and sides in every take. All six takes pass the clip check, and a take with a planted cut was caught. The first joined film was refused by the check because of small gaps in its times; that is mended and has a test. The spoken line is there word for word: the maintainer heard "this was playing the night we met". The recogniser of Windows was unsure on the same clip, so its doubt is no proof of a bad line: a person listens.

The maintainer's verdict on 2026-12-24: "the quality of the video is usable", "as a proof of concept it works", with parts to remake. The radio is another one from shot to shot, a second case appears in the last shot, both people look into the camera in shot 4, and the woman waves away from the man who leaves. Only the two people had a reference picture; the radio had words, in three wordings.

One label was a trap: the orders printed "It says:" before the meaning of the piece, and it was taken for the spoken line once. The orders now say that this sentence is neither spoken nor written.

The sheet of a 5-second product clip asked nothing about people, and its orders name none. No clip was made from it.

## Not done

- The turnaround, the place in 360 degrees and the camera look were not rebuilt. A simpler form of the place, one picture of it empty, came later: [ADR 0121](0121-places-and-things-that-return-have-one-picture.md).
- A check of the spoken words is not built. The recogniser of Windows found the line in five of six clips of the pilot and was unsure on one.
- Real people were not tested. The user's word that they agreed is needed, as before.

## Consequences

A story with the same people costs no extra step before the first shot: one portrait and full words are enough. Somebody still has to look at the clothes in every clip.
