# NOTICE: `audiovisual-review`

## Source of the clip check

- Upstream: [mickmumpitz/mickmumpitz-studio](https://github.com/mickmumpitz/mickmumpitz-studio)
- Upstream files: `agent/check_clip.py` (the black bar and grid line rules) and `agent/h3r_cuts.py` (the cut rules)
- Pinned commit: `6868e4fae18ea4f1cd2e26aeb6ddf8d7cda92957`
- Licence: **MIT** (Copyright (c) 2026 Mickmumpitz). The full text is below.

The rest of this Skill was written for agents-universe and is not covered by this notice.

## What was taken and what was rewritten

Taken as an idea, with the thresholds and the reasons for them: the flat black band with a straight edge; the row or column darker than its neighbours, counted when it stays in the same place in two pictures; the jump in pixels and colours; the comparison of the pictures on both sides of a point; the dip through black.

Rewritten: `scripts/clip-check.mjs` is new code in Node without dependencies. No upstream code is copied and no upstream file is shipped.

Changed from the upstream rules:

- A band over half of the picture is not a bar, so a black picture is not reported.
- Bars and lines are read from 11 pictures spread over any clip length.
- A line is a fault only from edge to edge, judged over the places light enough to show a dark line. A shorter one is a note to look at.
- A step twice as large as the two steps before and after it is also a cut, whatever the colours.
- A change found only by comparing both sides of a point is a note to look at, not a fault.
- A dip absorbs the changes around it.
- Not taken: face identity, models, the render and re-roll loop.

## Licence of the upstream (MIT)

```text
MIT License

Copyright (c) 2026 Mickmumpitz

This license covers the workflows (workflows/*.json), the tools (workflows/tools/) and the Mumpitz Studio agent code
(agent/) of Mickmumpitz Studio. The H3R nodes the workflows use are part of ComfyUI-Mickmumpitz-Nodes (MIT, with its
own third-party notices), not of this pack. It does NOT cover the
example cast in examples (see examples/LICENSE.txt), the MiniMax H3 models (see workflows/LICENSE_MiniMax-H3.txt)
or any other third-party model, node pack or program, which keep their own licenses.

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```
