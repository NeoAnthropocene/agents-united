# Plan 052: The agent factory as the maintainer's and contributors' workbench

Status: **In progress.** Written 2026-11-26 from a `/grill-with-docs` session with the maintainer. Built since: steps 1 to 5. `repo-doctor`, `CONTRIBUTING.md`, the first real journeys, the pull request route, and routes for rules (`author-rule`) and workflows (`author-workflow`); a hook is code with tests and goes to `factory-builder` ([ADR 0135](../docs/adr/0135-the-agent-factory-is-the-development-environment.md)). Step 6 is a proposed design only ([ADR 0083](../docs/adr/0083-workspace-source-registry-design-for-review.md)). Step 7 stands as a reference of the lead (`coordinate-artifact/references/contribution.md`), not as a Skill of its own. How the factory works now is decided in ADR 0135. For step 1 the maintainer chose on 2026-11-26: fast checks run by the Skill, slow results only read, and an untracked, git-ignored `.repo-doctor-report.md` at the checkout root.
Decisions: [ADR 0080](../docs/adr/0080-factory-maintainer-workbench.md) (Proposed).
Base: origin/dev `24dcc77c` (#287).

## Why

The maintainer wants the `agent-factory` bundle (native Claude lane) to help him:

1. develop new Skills;
2. change and create bundles, Skills, agents, rules and workflows inside this repository;
3. create pull requests to `dev`;
4. guide contributors to keep their own local bundle versions and to open pull requests to `dev`;

and, added in this session, to keep the repository healthy (a repo doctor) and documented for maintainers and contributors.

## Where the factory stands (2026-11-26, read from dev)

- **Install:** `agents add agent-factory -t claude --native --allow-under-construction --copy -y`. Bundle status `under-construction`; Claude Code CLI, workspace scope only (`registry/bundles.json`, `hostAvailability`).
- **Roles:** `orchestrator-agent-factory` (lead) with `factory-realizer`, `factory-evaluator` and `factory-sync` (`registry/hosts/claude/agents/`).
- **Skills:** `author-skill`, `realize-artifact`, `author-contract`, `evaluate-artifact`, `author-bundle`, `coordinate-artifact`, `sync-host`, plus `host-agent-router`, `handoff`, `git-guardrails`. One rule: `skill-attribution.md`.
- **Read-only CLI checks it uses:** `skill-check`, `contract-check`, `factory-check`, `bundle-check`; and `npm run hostlib:verify`.
- **Plan 033 Claude stage:** merged in #219 (2026-11-17) and closed by the maintainer on 2026-11-18; 12 of 13 rows "closed with limit" (each route shown once or a few times), see `docs/plan-033-completion-matrix.md`. The Codex, Antigravity and Cline stages have not started.

| Need | Today | Gap |
|---|---|---|
| New Skills | `author-skill` drafts or repairs one Skill with quality and attribution evidence; `skill-check`; `evaluate-artifact` reviews. Shown live. | Shown once per route; no repeat on the merged version. |
| Change/create in the repo | Shared pair (`author-contract`), Claude agent draft (`realize-artifact` / `coordinate-artifact`), Bundle **proposal** for manual import (`author-bundle`), host-update plan (`sync-host`, read-only). | No route for rules, workflows or hooks; no agent realization for other hosts; Bundle route does not edit `bundles.json`. |
| Pull requests | Prepares a PR body against `dev` and stops (`sent: false`). | Does not push or open the PR. |
| Contributors' local versions and PRs | `references/contribution.md` installed for the lead; `docs/artifact-contribution.md` is a design. | ADR 0046 Workspace Source Registry accepted 2026-10-08 but not implemented; `prepare-artifact-contribution` runbook not built. |
| Repo health | Separate checks and the test suite; `agents doctor` checks an **installed workspace**, not the repository. | No single repo health review. |
| Maintainer/developer docs | User-facing `README.md`; `PROJECT.md`, `CONTEXT.md`, `AGENTS.md`, `CLAUDE.md`, `TEST_INFRA.md`, `ROADMAP.md`. | No maintainer/contributor guide. |

## Decisions of 2026-11-26 (the maintainer, through question dialogs)

- **D1. Repo doctor is a factory Skill**, not a CLI command.
- **D2. It reports, then proposes fixes.** It changes nothing; each fix goes through the normal factory route (tests first, independent review, the maintainer's word).
- **D3. The maintainer/contributor guide is a new root `CONTRIBUTING.md`.** It serves maintainers and outside contributors, with a maintainer section; `README.md` stays user-facing and links to it.
- **D4. Order:** the repo doctor and `CONTRIBUTING.md` come first, then the rest (below).
- **D5. The factory runs the repo doctor as a gate before preparing a PR**, and the PR body records its result.
- **D6. PR creation:** the factory may push its branch and open the PR to `dev` after it shows the maintainer the gated diff and he says yes. It never merges, force-pushes, rebases or commits to a protected branch.

## Steps

Each step: its own branch from fresh `origin/dev` and worktree; tests first; focused tests for a local change, the full gate (serial suite, addon matrix, `hostlib:verify`, typecheck) for a cross-area change; one independent read-only review; push and PR only at the maintainer's word; Linux CI read once.

1. **Repo doctor Skill (`repo-doctor`).**
   - Prep, read-only: list every consistency the repository already checks (tests, `hostlib:verify`, the four `*-check` commands, regeneration with `UPDATE_NATIVE=1` showing no diff, README/PROJECT counts, ADR numbering against open PRs, `CONTEXT.md` terms, stale references to removed files) and which have no check yet. Read `registry/skills/author-skill` and the factory bindings to follow the existing Skill shape.
   - Build: the Skill (SKILL.md, references, a deterministic script for the mechanical reads where possible), its place in the `agent-factory` bundle, tests. Built as a plain shared Skill: the standard native Claude projection installs it with its support files, as for `handoff`, so it needed no binding, overlay or installer change. Output: a report with findings, each with evidence and a proposed fix; no write outside its report.
   - Prep questions, answered by the maintainer on 2026-11-26: the Skill runs the fast checks and the no-write quick gates itself and only reads the full suite and CI results; its report is the untracked, git-ignored `.repo-doctor-report.md` at the checkout root.
2. **`CONTRIBUTING.md`.** Setup (Node 24, `npm ci`, build); the gates (focused vs full, the serial flags inside Claude Code); regenerating native files; the line-ending traps on Windows; the factory workflow and the repo doctor; the PR route to `dev` (branch, tests first, review, no force push); where decisions live (ADRs, `CONTEXT.md`, plans); a maintainer section. `README.md` links to it. A test pins the links and the commands it names, so it cannot go stale silently.
3. **Reinstall the factory workspace from dev and run one real journey** ("author a Skill", end to end) on the merged version. Record who sat it, what was shown and not shown, in a host-library observation.
4. **PR creation (D6)** in the contribution route: show the gated diff and the repo doctor result, ask, then push the branch and open the PR to `dev`; read CI once. Tests for the refusal paths (no word, protected branch, merged PR, force).
5. **Routes for rules, workflows and hooks:** authoring Skills in the shape of `author-skill`, each with its checker and evaluator rubric. Prep decides whether one Skill covers all three or one each.
6. **Local bundle versions for contributors (ADR 0046 Workspace Source Registry):** the selector and the installer, lockfile and doctor behaviour. The largest step; needs its own design review before building.
7. **Contributor runbook (`prepare-artifact-contribution`)** as an installed Skill, from `docs/artifact-contribution.md`, using the repo doctor (D5) and PR creation (D6).

## What the first journeys showed (2026-12-25)

Step 3 and step 4 ran on the merged version, on the maintainer's PC, in sessions without a window (`claude -p`, Sonnet 5.6). A team lead session wrote all messages to the factory lead; no person typed them.

**Journey 1, one new rule, up to the question.** Wish, brief, typed `/author-rule`, own check, independent review, commit, clean branch, `prepare`, question. It stopped there on purpose. It led to these fixes in PRs 475 and 477: writing a rule no longer starts the full test suite; the reviewer sees which Bundle gets the rule; the repo doctor script writes the commit into its report, not the lead.

**Journey 2, the zod security fix, from finding to merge (PR 480).** The library check found the advisory. A worker made the change, a second one reviewed it, both outside the factory lead. The lead took it from the gate to the draft. The maintainer merged it.

| What worked | Seen |
|---|---|
| The lead read the diff, ran the gate and the repo doctor, and wrote the body with its limits | first try, 91 seconds |
| It named what it had not run again and that the branch had no separate red commit | yes |
| It stopped at the question and named the digest | twice |
| A corrected line in the body gave a new digest, and the lead said that the old one no longer counts | yes |
| `open` pushed one commit and opened a draft to `dev` with the approved text | first try, no refusal |
| CI on Linux | passed, 11 minutes after the draft was opened |

**How long the prepared state stayed valid:** `prepare` ran at 16:25:20 UTC and `open` at 17:04:58 UTC, 39 minutes and 38 seconds later, with the same digest. There is no time limit in the script. The state is valid until the commit, the body, the diff or `dev` changes. `dev` did not move in that time; on a busy day a merge in between makes `open` refuse, and the lead must prepare and ask again.

**What needed a person or another session:**

- The start: the maintainer chose this fix as the first pull request, and starts the library check.
- The yes to `open`. The maintainer delegated this one to the orchestrating session, which inspected the change and decided. The lead recorded that it could not check the delegation itself. The script cannot see a yes at all.
- One wrong number in the body. The lead took it from the facts it was given; the team lead noticed that the comparison was older than the commit. The lead checks that facts fit the diff, not whether a measurement is out of date.
- The code change itself. No factory route changes a dependency; the factory prepared and opened the pull request only.
- The merge, always the maintainer.

**Not shown yet:** a session with a window; the guard hooks in the agent files (a session without a window skips them, a guard in the settings was used); `open` in the cloud; a refusal by `open` in a real journey (tests cover it); the Skill, contract, Bundle, workflow and host-sync routes on this version.

## Not in scope

The Codex, Antigravity and Cline factory stages (Plan 033 order); any merge; changes to how `agents doctor` checks an installed workspace.

## Start here (next session)

1. `git fetch`; confirm no open PR touches the factory; read ADR 0080, this plan, `docs/plan-033-completion-matrix.md`, ADRs 0045, 0046, 0048, 0067, 0070, 0072.
2. Start step 1 with the read-only prep; bring its findings and the open questions to the maintainer before building.
