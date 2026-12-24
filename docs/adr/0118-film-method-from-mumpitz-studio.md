# ADR 0118: Take the film method of Mickmumpitz Studio into our ComfyUI route

- **Status**: Proposed, 2026-12-23. Nothing is built or installed. Work package 5 of [Plan 059](../../plans/059-creative-follow-ups.md).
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

## Proposed decision

1. **Rewrite, do not install.** No Hermes, no local chat model, and none of its servers. Its main server is one Python file of about one megabyte, written for one weak local model. Our roles run on a stronger one and need less of it.
2. **The method goes into what we have.** The cast and the staging become fields of the crew sheet, so its `check` can refuse a shot without them. The order of work goes into `workflow-creative-production`. The writing rules go into `generative-media-prompting`.
3. **Workflows are rebuilt from ComfyUI's own nodes** where that works, tried on a real machine, and added to the "ours" shelf. First three: the character sheet, a shot with cast references, and the check of a clip. Next, if the pilot is good: the turnaround, the place in 360 degrees and the camera look.
4. **A node pack where ComfyUI has no node of its own.** The maintainer allowed the install of these packs after a quick security check (2026-12-23). Each one that we use is pinned in our library. For users, ADR 0119 applies: they hear about a newer version and choose.
5. **Checks by script.** Face match and spoken words are measured with small models whose licence allows commercial use. A model without a stated licence is not used; its voice check has one like that.
6. **Real people** need the user's word that they agreed, as today.
7. **Who uses it.** The motion designer owns the film. The creative designer makes the cast and the places. The sound designer owns the voices. In a Bundle without them, the role that is there does the whole route.
8. **The source is named** in our notices with its commit, and the maker is credited.

## Open until the pilot

- Whether a cast sheet keeps a face the same across shots better than our present route, on a 24 GB card and above.
- Which of its workflows really need the extra nodes.
- Whether the checks find broken takes without refusing good ones.

## Consequences

Our local film route grows from single good shots to a story with the same people in it. It costs more time per film: a cast has to be made before the first shot. Short films without people skip it.
