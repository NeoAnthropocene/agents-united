# ADR 0098: The job chooses the film renderer

- **Status**: Accepted, 2026-12-17.
- **Written by**: an AI session (the team lead of Plan 054).
- **Changes**: the renderer choice in [ADR 0056](0056-agency-motion-sound-production.md).

## Context

The maintainer said on 2026-12-17:

> For simple animation needs you can use this kind of coding; for the complex animations and longer length needs our creative agents should consider to suggest Remotion or HyperFrames lanes for movie/animation creation due to user preferred license.

Both trial films in the list test were simple six-second pieces. Both agency leads recommended Native and offered Remotion. Neither offered HyperFrames. Neither a Media Request nor the project record could hold that choice.

## Decision

Keep the user's choice. For one or two simple scenes up to about 15 seconds with few moving parts, use Native Claude motion graphics without a question or install.

For a longer film, several scenes or cuts, synced captions or voice, many moving parts, formats or versions, explain why and ask one question before timing. Offer three answers.

- Recommend HyperFrames when the licence preference is unknown. Its Apache-2.0 code is free for every company. It uses HTML and GSAP, which has its own no-charge licence.
- Recommend Remotion when the project uses it, the user holds its licence or the user is clearly eligible and prefers React. Check the [terms for the project version](../../registry/skills/remotion-production/references/preflight.md).
- Native needs no extra setup but takes more handwork on long films. If nobody can be asked, keep Native and report what another renderer would have added.

Motion flags a long or complex Native or undecided brief to the lead once and waits. The lead honours an explicit choice without asking again. HyperFrames goes through the Media Request and option C of `creative-tech-triage`. Install nothing before the user's yes.

### Amendment, 2026-12-19: HyperFrames first

The maintainer watched the same 45-second story in both renderers and said on 2026-12-18 that the HyperFrames animation is far better. Work on the Remotion film stopped. So the lead now recommends HyperFrames, and Remotion only when the project already uses it or the user asks for it. This replaces the second point above. Remotion stays in the question, with its licence terms.

This is one film in each renderer: six versions in HyperFrames and two in Remotion. Both draw their people with our own code, so the result does not prove that Remotion cannot do it.

Faulty figures were the main complaint. The lead therefore says before the timing that walking people and animals drawn in code often look stiff, and offers a story without them, or footage.

## Consequences

Both records now accept `hyperframes`. Timing, proof, audio and final export checks still apply. The Native and Remotion helpers cannot verify HyperFrames. They report “not checked”, as does the technique library for its missing mapping.

“About 15 seconds” is a starting value. We did not measure it. No live long film was made with this rule.

### The lead's question, checked live (2026-12-17)

Three film requests went to the lead of the Claude agency (Sonnet, low effort). It answered each once, with its questions before the work. No film was made.

| Request | The lead |
| --- | --- |
| Six-second loop, one scene | Native, no question about the renderer |
| 45 seconds, five scenes, captions, three formats | One question with the three answers and their licences, HyperFrames recommended |
| The same film, for forty people who pay for Remotion and use React | One question, Remotion recommended |

The second request first ran with a project note that forbade any install. The lead then recommended Native and named that note as the reason, so a rule of the project wins over this one. The table shows the run without the note.
