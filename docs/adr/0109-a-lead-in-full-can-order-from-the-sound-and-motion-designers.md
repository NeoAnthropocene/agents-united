# ADR 0109: A lead in `full` can order from the sound and motion designers

- **Status**: Accepted, 2026-12-21.
- **Decided by**: the lead session, under the maintainer's "Yes, fix it" to the question whether a small fix should let a lead in `full` order from its sound and motion designers.
- **Extends**: [ADR 0056](0056-agency-motion-sound-production.md) (the two designers) and [ADR 0106](0106-the-creatives-share-one-crew-sheet.md) (the crew sheet).

## Context

`full` ships `subagent-sound-designer` and `subagent-motion-designer`, and the Skill `workflow-creative-production`. The crew sheet gives music, effects and voice orders to the sound designer and video to the motion designer. But no lead in `full` could hand them work.

- `orchestrator-digital-agency` is the only lead that names them. It is not in `full`.
- `orchestrator-marketing` is in `full`. Its text said that a craft the team does not have stays open work and that `digital-agency` has motion and sound, even when both designers were installed. Its Claude copy has a fixed `Agent(...)` list that is generated from the bundles of the marketing domain, and no marketing bundle held the designers.
- In `full` the two designers install under plain names, not the guarded `agency-*` copies.

## Decision

1. **A small add-on, `marketing-media-production`**, in the marketing domain, child of `growth-marketing`. It holds the two designers, the media Skills they need, `workflow-creative-production`, the two Skills both designers load to choose a tool and to write a prompt (`creative-tech-triage` and `generative-media-prompting`), and `nativeRoles` that map them to `agency-motion-designer` and `agency-sound-designer`.
2. **`full` gets the same two `nativeRoles` entries**, so it installs the guarded native copies.
3. **The marketing lead's `Agent(...)` list and its domain map are regenerated** (`UPDATE_NATIVE=1`), so they name both designers. As for the other marketing add-ons, a type that is not installed is listed, and the map tells the user which Bundle has it.
4. **One reworded paragraph, same words in the canonical file and the Claude copy**: order music, voice and effects from the sound designer and video from the motion designer when they are installed; a craft the team does not have stays open work, and the user is told that `marketing-media-production` or `digital-agency` has it.

## Options not chosen

- **Put `orchestrator-digital-agency` into `full`.** `nativeRoles` gives one native name per agent file in a bundle. The agency lead needs the `agency-*` names for the roles it shares with the marketing lead, which `full` installs as `marketing-*`. It would also bring a mode line, Agent Teams and personas into `full`. Too much for this gap.
- **Only add `nativeRoles` to `full`.** The designers would install guarded, but no lead could spawn them.
- **Edit the `Agent(...)` line of the Claude copy by hand.** It is generated and checked, so the next regeneration would undo it.

## Consequences

- Every marketing install now lists two more spawnable types, and the domain map has two more rows. The tests that pinned nine types now pin eleven.
- The bundle count goes from 37 to 38 entries (35 to 36 end-user bundles).
- The marketing lead's tool pool must keep the servers of the roles it spawns. The designers declare servers the lead already holds.
- `marketing-media-production` installed alone gives a marketing lead that can order film and sound, without the agency lead.
