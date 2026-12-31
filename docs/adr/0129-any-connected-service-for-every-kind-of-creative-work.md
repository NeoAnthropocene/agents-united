# ADR 0129: Any connected service counts for every kind of creative work

## Status

Accepted, 2026-12-26.

## Context

ADR 0127 was widened so that any connected sound service is offered, not only the ones the stack lists. Images, video and 3D kept an exception: an unlisted service got no card, only a line beside the question. The lists were an accident of which services we had documented (image: `image-gen` and Comfy Cloud; video: Higgsfield, Kling AI and Comfy Cloud; 3D: none), and a connected service was easy to miss.

## Decision

- One rule in `creative-tech-triage` `references/asking.md` for sound, images, video and 3D: the lead looks for connected services by what their tools do. An unlisted one gets its place on the option card through `triage.mjs options --service`, with cost and terms not checked.
- The creative, motion and 3D designers request such a service through the lead, as the sound designer does. Changed on the Claude host by ADR 0155: these roles see every connected server.
- `media/project.json` takes provider `other` with a name for video as well as audio, by MCP only and with the footage opt-in. Pictures and 3D are recorded in the provenance file beside the asset.
- A picture from another service is a hosted route of `image-creation`, with its own go-ahead, the same content and file rules, and `route: "service"` in its record.
- Claude's own 3D Builds page type is not a connected service and stays behind `--host claude --page-types`.
- Connected is not consent: price, commercial licence and what leaves the computer are read before the paid yes.

## Consequences

- A user sees the services they already have. The card claims nothing about an unlisted one.
- The price may be in credits only; a record then says so instead of a number.
- Which server counts is the lead's judgment from its tools. No script checks it.

## What is not verified

No real job was made with an unlisted image, video or 3D service; this was not verified live. The rules and the card are tested offline only.
