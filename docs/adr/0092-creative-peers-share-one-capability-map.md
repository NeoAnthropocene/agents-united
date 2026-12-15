# ADR 0092: The digital-agency creatives share one capability map and ask each other for assets through the lead

- **Status**: Proposed, 2026-12-14. The decisions were taken by the coordinating AI session and are the maintainer's to overturn.
- **Builds on**: [ADR 0054](0054-a-native-claude-role-reaches-its-own-team-only.md) (a role reaches its own team only), [ADR 0076](0076-capability-requests-go-through-the-lead.md) (the `delegate` request type) and [ADR 0088](0088-creative-tech-triage.md) (the four options of `creative-tech-triage`).

## Context

The `digital-agency` Bundle has four creative roles: the creative designer (images, no shell), the motion designer (video and animation), the sound designer (speech, music and effects) and the 3D designer, Arda, who also ships alone in `agency-3d-production`. Each role knew its own media and named the others only as owners ("Motion owns composition, Sound owns audio"). None said what a peer can make, from which inputs, or which local routes `creative-tech-triage` offers that peer. A role that needed a still, a clip, a cue or a render had no rule for asking: the roles' `Working with peers` sections define relay mode, team mode, the exchange limits and the shutdown protocol, and ADR 0076 defines the `delegate` request, but nothing tied them to assets, to a hand-over record or to an order of dependencies.

## Decision

1. **One map, in a Skill the creatives already share.** The capability map and the asset request protocol live in one reference, `registry/skills/audiovisual-review/references/creative-peers.md`, not in four role bodies. `audiovisual-review` is the media-contract Skill that the motion, sound and 3D designers and the lead already load, both Bundles ship it, and it already owns the timeline fingerprint and the Motion event hand-over that the protocol reuses. `creative-tech-triage` was the other candidate; it was left alone because it is about choosing routes, not peers, and two open pull requests are rewriting it.
2. **The map names every local route.** Each creative's row names every option A need and runtime that its `creative-tech-triage` stack offers (held entries left out). A test reads the stacks and fails when a stack gains a need or runtime the map does not name.
3. **Relay mode is the default.** Work for a peer is a `delegate` entry under `Requests for the lead`; a question about an existing asset goes under `Open items`. The lead routes the request to the owner inside the accepted plan and returns the owner's hand-over to the requester as the answer.
4. **Team mode only when the brief names the peer**, with the limits the peers sections already set (two exchanges per pair, one directed question per peer per planning round). One request and its hand-over count as one exchange. An asset outside the peer's accepted scope still goes through the lead.
5. **One hand-over record.** Every asset carries its path and revision, its measured format, its rights and provenance, the timeline fingerprint, scene, frame range and source hashes when it is bound to the film, and what was checked. A role with no shell hands over without a hash.
6. **The lead routes by ownership and order.** Words before speech or text; still, then image-to-video, then sound; mesh, then render, then motion; an upstream change invalidates what was made from it.
7. **Host words stay in the host projections.** The canonical roles and the reference say "team mode" and "your host's peer-messaging tool". The Claude projections say `SendMessage` and Agent Teams (the bundle starts with `CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS` on). Cline, Antigravity and Codex have no hand-written projection of these roles: Cline renders `.cline/agents/<role>.yml` from the canonical body, Antigravity copies the canonical file as it is, and Codex lists it from `AGENTS.md` (read from `src/core/cline-projector.ts`, `src/core/installer.ts` and `src/core/projector.ts`). None of the three has a documented way to make these Bundle roles teammates (Cline's Agent Teams uses `team_send_message` between its own teammates, Antigravity's `send_message` answers the invoking agent, Codex routes follow-ups through the parent), so there they run in relay mode, which the canonical text already makes the default. The canonical text therefore names no host tool.
8. **Each role's text is short.** Each of the four roles and the lead gains one section that points at the reference and names what that role hands over; the map itself is not copied. The cores (`registry/core/*.core.md`) are unchanged: they already hold "Message a peer directly only in team mode, when the brief lists that peer" and the exchange limits, which the protocol builds on, and the motion, sound and 3D contracts already list `audiovisual-review`.

## Consequences

- A new need or runtime in an image, video, sound or 3D stack now also fails the map's test until the map names it. The 3D row names the ComfyUI 3D lane that ADR 0091 added (`3d-from-views`, `3d-refine`, `3d-texture`), merged from dev before this change landed.
- The creative designer now loads `audiovisual-review` for this one reference, although its review runbook stays a motion and sound Skill. Its canonical `skills:` list does not name it: the two marketing Bundles install the same role, a declared Skill must ship in every Bundle that installs its role (`tests/bundle-skill-refs.test.ts`), and media Skills stay out of the marketing Bundles (`tests/agency-media-roles.test.ts`). The section is scoped to the digital-agency Bundle. Cline scopes a Configured Agent's Skill discovery to the declared list, so on Cline this role does not list `audiovisual-review` among its Skills, as with her other agency-only Skills; on the hosts without that filter she loads it where the Bundle ships it.
- A direct exchange in team mode coordinates; the formal delivery of an asset still goes to the lead in the owner's report, as the sound and motion roles already require. A role's own proof frames, contact sheets and scratch material are not a peer's asset type.
- The 3D designer installed alone has no creative peers: it names a missing input under `Open items`, or asks the user in direct standalone use.
- An independent review of the first draft by another model (Codex, GPT-6.2 Sol, read-only) found ten problems that this version fixes. One more is left for later: the creative designer's and the lead's older canonical sections still name host tools in the bodies other hosts read (`registry/agents/subagent-marketing-creative-designer.md`, `Parallel Work`; `registry/agents/orchestrator-digital-agency.md`, the delegation protocol).
- The protocol is text only. The first live runs are recorded in the amendment below.

## Amendment, 2026-12-15: a role must meet the map, not look for it

Two audits by other hosts (Codex, GPT-6.3 Astra; Antigravity, its Neon orchestrator; both read-only) and two live runs on Claude Code 2.1.332 led to these changes. A third run then tested relay mode, and two interactive runs tested a coordinated Agent Team.

1. **The lead's brief carries the map.** In the first run each role's file already said to read the map when a brief arrives, and none of the three creatives opened it. Their report was that the film could move the poster's cloth from the still. The lead's brief now has a "Peer assets" line. In the second run, with the same prompt, all three opened the map; the motion designer asked for a loopable cloth layer or a shader that matches the poster and for a mark with separate strokes, and the creative designer answered with named layers.
2. **The map has a list "Easy to miss"**: what to ask for, whom, and what to send along. Its rows also name outside routes and licensed stock.
3. **One set of request fields for both modes**, and the owner replies to the asker with the hand-over record.
4. **An asset that an accepted piece needs is inside the plan**, also when nobody listed it. In the first run the lead declined such a request as a wider scope.
5. **An idea outside the plan** is marked as such, and the lead puts it to the user instead of dropping it.
6. **The lead keeps an asker alive** while a peer's answer is open, and continues an owner that already works instead of launching a second one. These two rules, and the test in item 4, are generated for every native lead (`src/core/native-requests.ts`).
7. **The lead copies the "Peer assets" line word for word.** In the first Agent Team run it left the line out of two briefs and added "if you can load it" to the third, and none of the three opened the map. With the exact-copy rule all three briefs carried the line and all three opened the map.

**Relay mode, seen live once** (third run, Agent Teams off). The lead started only the motion designer. It opened the map and filed two `delegate` entries: a moving cloth that matches the poster, and the brand mark as an SVG with separate groups. The lead started the creative designer for them, took the hand-over back to the same motion designer, and the storyboard was updated from it. The job's text allowed other creatives to work when needed.

**Team mode, seen live** (interactive session; the host forms a team only there, so the first two runs were ordinary subagents that messaged each other by name all the same). The session records show three `in_process_teammate` members of one team.

- First team run: direct questions and answers, but no file. The test was started without Node.js on the `PATH`, so the roles' guard hook could not start, and it blocks when it fails.
- Second team run, with Node.js: three files written. The motion designer asked for a loopable cloth, a mark in separate strokes, a scratch narration and a timed transcript; the creative designer answered with named layers and four stroke paths. Two different frames for the finished mark (72 and 54) were settled between the peers, and the creative designer corrected its own earlier answer.

Limits: each form of the text was run once, and the runs wrote text only, so no asset file changed hands. The 3D designer took part in none of them.

## Second amendment, 2026-12-15: ask before you imitate

The runs above were paper jobs. Four more runs on the same day made real files: a poster and a three-second film with sound, for one brief (a wooden button on a knitted cloth), with code only and nothing generated or downloaded during the job. Claude Code 2.1.332, Sonnet, low effort.

**Agent Team, one run, with the 3D designer.** Four creatives, all opened the map. The 3D designer delivered a GLB, a transparent picture and 90 turning frames at the place and size that the creative designer named; the creative designer put the picture on its cloth; the motion designer built the film from both; the sound designer moved its effect to the frame that the motion designer gave. Checked on the files: the 90 frames in the film's sources are byte-identical to the delivered ones, and the poster equals the cloth plus the delivered button. The lead noticed that a late change of the button had made the poster stale and had it rebuilt.

**Relay mode, one poster job, three runs with the same prompt.** Only the creative designer was started.

| Run | What happened | What changed after it |
|---|---|---|
| 1 | It opened the map, named the 3D designer as the owner of such an object, and drew a flat button itself without asking | The map says "Ask before you imitate" and has a row for solid objects that must look real; only approved words go into a picture; the lead's brief names the peer assets it expects |
| 2 | It asked. The lead had written "none expected" and declined, because the poster was "complete without it" | A stand-in is no reason to decline; the lead goes through the piece part by part and names each owner |
| 3 | The lead named the 3D designer in the brief, passed the request on, and returned the render; the poster was made again with it | |

Decision: an imitation by the asker is a stand-in, never a reason to skip or to decline the request.

Limits: the last form of the text ran once, and its wording uses a button as an example, the same object as in the test. In run 3 the lead left the map line out of the brief of the 3D designer, the second one it wrote. The 3D designer wrote its own renderer in both jobs, because the bundled one gives an opaque white background only.
