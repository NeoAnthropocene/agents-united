# ADR 0100: The request picks the Ideogram function, and a script runs it

- **Status**: Accepted, 2026-12-18.
- **Written by**: an AI session (Team RETOUCH, for Plan 053).
- **Extends**: the triage of [ADR 0088](0088-creative-tech-triage.md).

## Context

The maintainer asked that the creative agent use a playbook of Ideogram 4.6 functions by itself: swap a product, change clothes, make skin natural, change words, light or style. The user says what must change and names no model, no function and no LoRA.

The repository pinned the model files and described the two official ComfyUI templates. It did not say which settings belong to which request, and it had no way to run a template except by hand or through a connector. In a live run the creative took another model, wrote her own graph and masks, and reported a weak result.

Some settings also work against each other without any message:

- Snapback puts soft changes back. All 12 first skin edits came back as the source picture.
- The published two-step LoRA loads no key in ComfyUI. The picture is the same as without it.
- A caption in JSON that was cut short still renders.

## Decision

1. **One page goes from the request to the function**: `ideogram-playbook.md` in `generative-media-prompting`. It says first when Ideogram is not the pick.
2. **One script runs the function**: `run-ideogram.mjs`. It builds the graph of the two pinned templates with the settings of the table, talks only to ComfyUI on this computer, and refuses what is known to fail. It needs the user's accepted licence in `media/project.json`. It installs, starts and downloads nothing. A test keeps the table and the script the same.
3. **The lead passes one fixed line** in both briefs to the creative: open the playbook before you name a model. An earlier live check showed that a role file alone did not make a role open a Skill.
4. **Three LoRAs stay the user's own files.** The stack fetches none. `refit-ideogram-lora.mjs` changes the layout of the two-step LoRA, not its numbers.

## Consequences

- The agent no longer writes a ComfyUI graph for these jobs.
- When the templates or the stack entry get a new pin, the script must be checked against them.
- The licence is non-commercial. A commercial job without a licence takes the route of `creative-tech-triage`.
- The lead line and the designer line are in the Claude host files. Other hosts get the page and the script, but their lead does not pass the line yet.
- The settings were tried on one 16 GB NVIDIA card with one or two seeds each. They show what works there, not how often it fails.

### Checked live (2026-12-18)

Four ordinary requests went to the lead of the Claude agency (Sonnet, medium effort, nobody to ask), once with the Bundle of `dev` and once with this one. No request named Ideogram, a function or a LoRA. All ran on one 16 GB NVIDIA card with ComfyUI 0.49.0.

| Request | `dev` | This Bundle |
| --- | --- | --- |
| "Put our new jar in the hand" | own graph and masks, 8:39 | `replace`, 2:05 |
| "The portrait looks like plastic" | own graph and a grain script, 2:56, still painted | `skin` with the skin LoRA, 1:35 |
| "Rough variations: three jackets" | own graph, 2:48, every pixel of the photo redrawn | `outfit` as two-step drafts, 2:55, about 75 percent of the pixels exactly the source |
| "The small line must now say ..." | own graph and cut-in letters, 5:13 | `words`, 1:43 |

The lead passed the line word for word in every run with this Bundle, the creative opened the playbook in every run, and no run built its own graph. With `dev` all four built their own.

**The pictures were not better in every case.** One AI judge, blind to the source, saw six pairs from the first round: three for each side. The portrait and one coat were clearly better with this Bundle. The jar was clearly worse, and the new poster line ran to the edge in all three tries. We found both causes and changed the playbook: do not describe a product that has a photo, compare three seeds, and name what a longer line must end under. The times above are those of the second round for the jar and the poster. A fresh blind judge of the same model then saw those two jobs and took this Bundle both times: the jar clearly, the poster by a small margin.

Not checked: a real photograph of a person, other cards, the other agent programs, and more than one full run per request and Bundle.
