# Organization Bundles

An organization Bundle such as `digital-agency` runs a whole team across functions. `digital-agency` is a capable, full-service digital product agency: strategy, copy, design, web, film, sound and 3D. Its lead is Chris. The team has 12 specialists, and you install it with `agents add digital-agency`. The lead starts only the specialists that a job needs.

The team works with the services (MCP servers) that you have set up. Installing it prints a report of what was found, partly found or missing. A missing service does not block the install. [`agents connect`](cli.md#agents-connect) helps you add one.

## Three modes

The lead names its mode before it asks you anything.

| Mode | Needs | What you get |
| :--- | :--- | :--- |
| **Fully Operational** | Signed-in MCP tools (`github`, `firecrawl`, `context7`, `playwright`, `chrome-devtools-mcp`, `figma`); `markitdown` and `stitch` are optional extras that the lead reports when it can call them | Live browser work, crawling, design tokens, pull requests |
| **Limited Operational** | Free services that need no sign-in, and local tools | Real work with a local browser and terminal |
| **Brainstorming** | No services | Strategy, text and specifications from the tools of your workspace, with a notice |

Image, video and voice services are optional too. You can install with `--mode brainstorming`.

## How the team plans

The lead of a department Bundle plans alone with you, then gives out the work ([ADR 0015](adr/0015-planner-orchestrator-mode-for-domain-bundles.md)). The lead of `digital-agency` plans with you and the team ([ADR 0014](adr/0014-subagent-first-planning-loop.md)):

1. It questions you until the brief is clear, with at most two planning helpers.
2. It asks the specialists that matter for a short statement of their part. You can waive this.
3. It shows you a **Delegation Map**: who does what, which files, and what counts as done.
4. Nothing is produced until you accept the map.

The planning is limited:

| Limit | Value | Meaning |
| :--- | :--- | :--- |
| `maxPlanningRounds` | 2 | Planning rounds for a task |
| `maxPeerExchangesPerPair` | 2 | Directed questions for each pair of specialists |
| `summaryWordCap` | 1000 | Upper limit for each statement; the Claude Code lead asks for 120 words or fewer |
| `maxIterations` | 100 | Turn limit of the lead's role file in a `--no-native` install |

Then the work runs in order:

```text
Ava (growth)
  │ audience brief, economics, core offer
  ▼
Kaan (conversion copy) + Jamileh (design) + Yavuz (content)
  │ design tokens, hooks, article topics
  ▼
Deniz (frontend) + Selin (SEO) + Jale (campaigns)
  │ components, tracking, ads
  ▼
Emre (testing) + Defne (compliance)
```

Every lead works the same way: agree with you, plan, send independent parts to specialists at the same time, collect one report from each, then put the results together and check them. A specialist's role is short: its job, a list of which Skill to open for which work, its steps, safety rules and report form.

## Film, sound and 3D

The agency includes Skills for motion and sound. The Motion Designer owns storyboard, animation, timing and integration. The Sound Designer owns sound direction, sources and final audio. The lead collects what each needs, and asks you to accept the plan and then the timing.

- A short, simple film (up to about 15 seconds) uses plain HTML, SVG or canvas (**Native**). For a longer or complex one, the lead asks once before timing: HyperFrames, Remotion or Native. It recommends by licence and keeps your choice ([ADR 0098](adr/0098-the-job-chooses-the-film-renderer.md)).
- Audio can use your own recordings, or a local, API or mixed route. Outside footage is a separate choice.
- Installing the Skills installs no renderer and connects no provider. Saved preferences and a budget allow no paid job.
- A sound-only job, such as a sonic logo, needs no video.
- Sound may use a lower peak than your approved ceiling, to leave room for the codec, never a higher one. The final file is measured again.
- Checks of structure and measurements, viewing and listening, and rights are separate. One does not stand for another.

Real team runs with these roles, other ways of installing, and real media providers are **unverified**.

Arda is the 3D designer of the team. Chris gives the 3D work to Arda, and you can also start Arda directly with a complete brief. The 3D work is not part of `full`. Arda can draw from a reference image, build from a text brief with Three.js, or make a mesh from a photo with a local model. The result is a GLB file, a viewer and a still. The routes through `img2threejs`, Three.js and TRELLIS.2 are **unverified**; the other local model routes are candidates, tried on one machine only.

## Build your own

Organization Bundles are the most open area for contributors. The registry keeps one template, `mock-organization-under-construction` in [`registry/bundles.json`](../registry/bundles.json). It is not a real team. It is not shown in lists or searches.

- Copy its entry and give it a new name.
- Remove `internal`. A real Bundle is not internal.
- Replace the example values. Keep `tier: "organization"`. Keep `status: "under-construction"` while you build, and use `experimental` later.
- Name your team: `orchestrator` is the lead, `agents` are the specialists, `skills` are what they can open, and `aliases` are short names for the Bundle.
- Add `prerequisites` (`requiredMcps`, packages, environment variables). Mark an extra with `optional: true` when the team can work without it, as `digital-agency` does for `markitdown` and `stitch`; the doctor and the install gate do not count it.
- Describe the three `modes`: `operational`, `limited-operational` and `brainstorming`.
- Set `planningLoop`: `mode: "subagent-first"`, a budget that limits the planning, and the number of planning helpers in `sidekicks`.
- Use `personaAliases` to give your roles personal names.
- Use `nativeRoles` to give an agent its own role name in Claude Code for this team.
- Try your Bundle without writing anything: `agents add <your-bundle> --allow-under-construction --mode brainstorming --dry-run`. The template itself runs the same way under its exact name.

You can ask `agent-factory` to draft the proposal from this template. Keep the template: tests use it. For new Skills follow [Skill intake](skill-intake.md), and read [CONTRIBUTING](../CONTRIBUTING.md).
