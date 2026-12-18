# ADR 0101: The workflow index starts from the job, and a script runs what it names

- **Status**: Accepted, 2026-12-18.
- **Written by**: an AI session (Team RETOUCH, for Plan 053).
- **Extends**: the triage of [ADR 0088](0088-creative-tech-triage.md) and the function script of [ADR 0100](0100-the-request-picks-the-ideogram-function.md).

## Context

The maintainer asked that the workflow index of `creative-tech-triage` cover the whole range of ComfyUI workflows, use the official templates as a source of knowledge for where to use which, store our own tuned workflows, and be known and used by the creative agents.

The index was a list of five 3D files. The stacks pinned about 30 official templates, each inside its own entry. The official repository held 860 templates on 2026-12-18. The agents knew none of this by job: for "make this picture larger" a creative wrote a graph from memory, or went to a code library.

A workflow file is also not a job for ComfyUI's server. The page stores it in another format, so an agent without the Comfy MCP server had to rebuild the graph by hand.

## Decision

1. **The index starts from the job**, in the words of a user: 47 jobs in five groups. Each official template belongs to one job.
2. **Three shelves, in this order.** *Ours*: changed or tuned here and tried on a real machine. *Pinned*: an official template that a stack entry pins, with checked files and a known licence. *Standard*: every other official template, untested here, with the licence of its model open.
3. **Data, then a page.** `jobs.json` is written by hand, `standard.json` is made from the official list at a pinned commit, and the pinned shelf is read from the stacks. `workflow-catalog.mjs` makes `index.md` from the three, and a test keeps them the same.
4. **`find` asks the user's own ComfyUI.** It says what is ready, names each missing file, and takes the same model in another precision when the user already has it. It downloads nothing.
5. **`run-template.mjs` runs a workflow as it is.** It turns the file into a job with the node list of the running server, changes only what the caller sets, and writes a record beside the result. Beside a clip it puts a picture of six frames, because an agent often has no player. It refuses paid nodes, a standard template without a licence that somebody read, the sample text of a template, and a file whose stored values it cannot place.
6. **Our tuned settings are stored as settings**, not as a copied file: a name, the official template, the values, the licence and the date. `clip-first-look` is the first. A file of our own stays for a graph that we changed, such as `image_seedvr2_keep_grain.json`: the official enlarger with one step that puts the colours and the grain of the source back.
7. **The lead passes one fixed line** in both briefs, as in ADR 0100, and the four creative roles start a ComfyUI job at the index.

## Consequences

- A new tuned workflow is one line in `jobs.json` and one run of `page`.
- The official list ages. `build` reads a newer one; the pinned commit and the date are on the page.
- The jobs are sorted by rules from the official names and tags, so a template can sit under a neighbouring job.
- The Comfy MCP server stays the other way to run a template, when the user opted into it.
- The lead line and the role lines are in the Claude host files. Other hosts get the index and the scripts, but their lead does not pass the line yet.
