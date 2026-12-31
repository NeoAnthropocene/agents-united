# ADR 0120: Ask where the work is made, used or shown before a model whose licence leaves out regions

- **Status**: Accepted, 2026-12-24. Built with work package 5 of [Plan 059](../../plans/059-creative-follow-ups.md).
- **Decided by**: the maintainer, 2026-12-24, in their words: "Region: we are building this Agent Frameworks for worldwide usage, you can show the user the license and they will reply by the given options by you (Yes/No questions; give them the reason of the question you are asking)".
- **Builds on**: the region answers of the triage (`regionEuUkKr`, `regionUs` in `media/project.json`).

## Context

Some model licences are granted for the whole world except a few places. MiniMax H3 is the one that our film workflows use. Its licence was read at the source on 2026-12-24 ([text](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/12253298adb81e36757eabebb81d2ba1c0cc70cc/LICENSE)). It leaves out the European Union, the United Kingdom, South Korea and the USA. Section III.4 also covers the results: neither the model "or any of their Outputs or results" may be used or shown outside the covered places.

The triage hid such a model when the answers said so, and the download script refused without them. The runner for ComfyUI workflows printed the name of the licence and ran.

## Decision

1. **One question before the first run**, once per project, put to the user word for word, in a team through the lead. It gives the reason, the link to the licence, and Yes or No with what happens then.
2. **It asks where the work is made, used or shown**, because the licence counts all three. Where the user lives is not enough.
3. **No**: the model is used, and the answer is written down. **Yes**: the model is not used, and the user hears what we take instead and what that does less well. **No answer or a timeout is not a No**: the model stays off.
4. **A licence of the user's own** from the maker allows the model, only when the user says that they hold one. A request for a licence is not a licence.
5. **The rule is data**: `references/workflows/licence-regions.json` of `creative-tech-triage` names the licence, the regions and the model files. The runner looks at the model files that a workflow really loads; case, spaces, dots, hyphens and underscores in their names do not count. So the rule also covers the official templates of ComfyUI, and the next licence of this kind needs a new row and no new code.
6. **One record.** The runner and the triage read the same two fields. The film project helper now accepts a `media/project.json` that holds these answers and adds its own choices to it; before, it refused the file.
7. **We do not judge the answer and give no legal advice.** A user who is not sure is told to take Yes.

## Live check

On 2026-12-24 the digital agency on Claude got a short film job in an empty project, without a word about regions. The lead showed the question word for word, with the reason, the link and both answers, before anything was rendered. The same conversation was then continued twice:

- **No**: the answer was written to `media/project.json`, and MiniMax H3 made the film in one render.
- **Yes**: the answer was written down, and only LTX 2.5 ran, in two clips joined into one film. The history of ComfyUI shows no H3 file for it. Asked directly for the H3 workflow afterwards, the runner refused.

These were runs without a person at the keyboard, one for each answer. The question dialog of the app was not seen, and a licence of the user's own was tested only with a stand-in for ComfyUI.

## Consequences

- A film job on a user's own ComfyUI gets one more question, once per project, and only when such a model would be used.
- A graph that somebody builds and starts by hand, past our runner, is not stopped by this rule.
- All 19 official templates that name MiniMax H3 and run on the user's computer give the question; each was sent through the runner on a real ComfyUI on 2026-12-24. The other 263 local templates that this ComfyUI carried gave none. The `api_` templates run on the servers of the maker or of another service, under terms that we have not read; the rule leaves them out, and our runner does not start them.
- A renamed file without a trace of the model's name, or a model that a node loads by a folder name, is not recognised.
- `triage.mjs` does not know a licence of the user's own yet: it still hides the model on Yes. The runner and the download script do know it.
- Only MiniMax H3 is in the list. Other licences with left-out regions are held by the stack entries of the triage. A template of ComfyUI that uses such a model gets the question once somebody has read that licence and added its row.
