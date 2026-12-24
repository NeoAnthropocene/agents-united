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
5. **The rule is data**: `references/workflows/licence-regions.json` of `creative-tech-triage` names the licence, the regions and the model files. The runner looks at the files that a workflow really loads. So the rule also covers the official templates of ComfyUI, and the next licence of this kind needs a new row and no new code.
6. **One record.** The runner and the triage read the same two fields. The film project helper now accepts a `media/project.json` that holds these answers and adds its own choices to it; before, it refused the file.
7. **We do not judge the answer and give no legal advice.** A user who is not sure is told to take Yes.

## Consequences

- A film job on a user's own ComfyUI gets one more question, once per project, and only when such a model would be used.
- A graph that somebody builds and starts by hand, past our runner, is not stopped by this rule.
- `triage.mjs` does not know a licence of the user's own yet: it still hides the model on Yes. The runner and the download script do know it.
- Only MiniMax H3 is in the list. Other licences with left-out regions are held by the stack entries of the triage. A template of ComfyUI that uses such a model gets the question once somebody has read that licence and added its row.
