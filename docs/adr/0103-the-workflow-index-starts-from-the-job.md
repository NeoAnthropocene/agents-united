# ADR 0103: The workflow index starts from the job, and a script runs what it names

- **Status**: Accepted, 2026-12-18.
- **Written by**: an AI session (Team RETOUCH, for Plan 053).
- **Extends**: the triage of [ADR 0088](0088-creative-tech-triage.md) and the function script of [ADR 0100](0100-the-request-picks-the-ideogram-function.md).

## Context

The maintainer asked that the workflow index of `creative-tech-triage` cover the whole range of ComfyUI workflows, use the official templates as a source of knowledge for where to use which, store our own tuned workflows, and be known and used by the creative agents.

The index was a list of five 3D files. The stacks pinned about 30 official templates, each inside its own entry. The official repository held 860 templates on 2026-12-18. The agents knew none of this by job: for "make this picture larger" a creative wrote a graph from memory, or went to a code library.

A workflow file is also not a job for ComfyUI's server. The page stores it in another format, so an agent without the Comfy MCP server had to rebuild the graph by hand.

## Decision

1. **The index starts from the job**, in the words of a user: 49 jobs in five groups. Each official template belongs to one job.
2. **Three shelves, in this order.** *Ours*: changed or tuned here and tried on a real machine. *Pinned*: an official template that a stack entry pins, with checked files and a known licence. *Standard*: every other official template, untested here, with the licence of its model open.
3. **Data, then a page.** `jobs.json` is written by hand, `standard.json` is made from the official list at a pinned commit, and the pinned shelf is read from the stacks. `workflow-catalog.mjs` makes `index.md` from the three, and a test keeps them the same.
4. **`find` asks the user's own ComfyUI.** It says what is ready, names each missing file, and takes the same model in another precision when the user already has it. It downloads nothing.
5. **`run-template.mjs` runs a workflow as it is.** It turns the file into a job with the node list of the running server, changes only what the caller sets, and writes a record beside the result. Beside a clip it puts a picture of six frames, because an agent often has no player. It refuses paid nodes, a standard template without a licence that somebody read, the sample text of a template, and a file whose stored values it cannot place.
6. **Our tuned settings are stored as settings**, not as a copied file: a name, the official template, the values, the licence and the date. `clip-first-look` is the first. A file of our own stays for a graph that we changed, such as `image_seedvr2_keep_grain.json`: the official enlarger with one step that puts the colours and the grain of the source back, and `video_own_sound.json`, which puts a sound on a clip without ffmpeg.
7. **The lead passes one fixed line** in both briefs, as in ADR 0100, and the four creative roles start a ComfyUI job at the index.

## Consequences

- A new tuned workflow is one line in `jobs.json` and one run of `page`.
- The official list ages. `build` reads a newer one; the pinned commit and the date are on the page.
- The jobs are sorted by rules from the official names and tags, so a template can sit under a neighbouring job.
- The Comfy MCP server stays the other way to run a template, when the user opted into it.
- The lead line and the role lines are in the Claude host files. Other hosts get the index and the scripts, but their lead does not pass the line yet.

### Checked live (2026-12-18)

Four ordinary requests went to the lead of the Claude agency (Sonnet, medium effort, nobody to ask), with the Bundle before the index and with the index. No request named a workflow. All ran on one 16 GB NVIDIA card with ComfyUI 0.49.0.

| Request | Before the index | First index | After the corrections |
| --- | --- | --- | --- |
| A larger poster for print | 8:16, own graph | 1:55, but the paper grain was gone | 2:24, grain kept |
| Cut out the jar | 2:35, own graph | 1:39, equal result | not repeated |
| Two seconds of film from a photo, with room sound | 6:04, own graph | 2:43, weak movement, blurred last frame, which nobody noticed | 9:31, a clear lift and the asked sound in one file |
| Twelve seconds of piano | 2:20, own graph | 4:31, three versions compared | 3:31, one version |

Before the index all four runs built their own graph. With it none did: a creative used `find` and `run-template.mjs` in every run, and opened the index page first in all but one.

**The first index was faster and, in two cases, worse.** What we changed for it:

- The official enlarger loses grain and shifts colour. In a flat area of the poster the grain fell from 2.94 to 0.59 (standard deviation); `image_seedvr2_keep_grain.json` keeps 2.4.
- An agent without a player did not see a blurred frame. Now six frames lie beside each clip. With them the agents turned down weak takes and said what was wrong.
- Two more clip runs ended with the sound in a separate file, because there was no ffmpeg. Now the runner names `video_own_sound` after each clip, and the last run used it.
- "Slowly lifts" hardly moved. A wording with the distance and the end did, after six takes. `clip-to-a-place` stopped at the given last picture in two of two tries.

The film row shows the last of four runs with the index. The one before took 3:08 and left the sound apart. The second one found a script of the first run in its folder, so it is not in the table.

The lead passed the line in every run of the poster, the jar and the film, and in no run of the piano. There the Sound Designer came to the index or to `find` through the role file.

The maintainer listened to the last film clip and the last piano piece on 2026-12-18 and found both good.

Not checked: other cards, the other agent programs, how the sounds of the earlier runs sound, more than one full run of each version, and the results of nearly all official templates. 745 of the 754 templates of this ComfyUI can be turned into a job; the other nine are paid or need nodes of others.
