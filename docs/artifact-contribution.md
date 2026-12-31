# Contribute an artifact through a PR to dev

Use this route for upstream bundles, agents, skills, workflows and hooks. Local creation remains available without contribution (Plan 033 decision 7). **Decision amendment, 2026-10-08:** ADR 0046 Option A, a workspace source registry, is accepted; local installer/lockfile behavior remains unimplemented and requires separate reviewed work. The maintainer selected this guided upstream route on 2026-10-07. It does not start a new bundle or install a contribution skill.

## Existing entry points

The default [PR template](../.github/PULL_REQUEST_TEMPLATE.md) already covers branch targeting, TDD, verification and attribution. The [focused artifact template](../.github/PULL_REQUEST_TEMPLATE/artifact-contribution.md) adds host bindings, provenance, enforcement limits and evidence. On GitHub's compare page choose base `dev` and add `template=artifact-contribution.md` to the query string; inspect the resulting base and body. With `gh`, copy that template into a temporary body file, fill it in, then use `gh pr create --repo github.com/NeoAnthropocene/agents-universe --base dev --head <branch> --title '<Conventional Commit title>' --body-file <file>`.

The existing agent, skill, workflow and bundle issue forms in `.github/ISSUE_TEMPLATE/` can start a proposal. Some still describe legacy canonical paths or Antigravity-specific schema; use the current core, native host profiles/guides and conformance tests for the artifact actually being contributed. A proposal or template checklist does not waive those contracts. Follow [the repository workflow guide](workflow-guide.md), [skill intake](skill-intake.md) and [the foundation specification](agent-factory-foundation.md).

**Subagent requirement, 2026-10-08 ([ADR 0048](adr/0048-agent-factory-quality-and-contributor-tooling.md)):** a new subagent contribution includes or reuses its `registry/core/<role>.core.md` and companion `<role>.contract.json` alongside its native host addition. Add a missing pair; keep the four-field declaration basic and put host mechanics in the realization. A host-only port can reuse the existing pair and records the shared floor and any host delta. Contributions adding no subagent mark this requirement N/A with a reason. The planned contract-authoring helper skill and factory evaluator are not installed yet; current contributors use the existing validators and human review.

**Per-host review amendment, 2026-10-08:** review quality and evidence for each bundle on each contributed host; a passing review elsewhere does not establish this realization. The maintainer directs the review and approves combinations/removals of existing skills; the planned evaluator supplies findings alongside deterministic gates. The factory's own delivery order is Claude → Codex → Antigravity, with each stage reviewed independently and unimplemented hosts reported accurately.

## Proposed contribution workflow / skill

The future `prepare-artifact-contribution` runbook has these inputs: artifact types/names, local draft or existing authored source paths, intended hosts/surfaces, provenance evidence, associated plan/proposal, explicit upstream intent and publication authorization, test budget. Outputs: reviewed diff, contract/binding record, gates with exit codes, red/green evidence where behavior changes, sanitized host reports, completed template body, branch/commit and PR URL (or a reviewable prepared body if publication is not authorized). Never include credentials or raw private sessions.

1. **Discover**: read the repository instructions and search sources, tests, cores, profiles, guides, observations, ADRs and open AND closed PRs. Record reuse or the reason for a new artifact. Resolve host inputs and security holds; defer only work dependent on missing evidence.
2. **Design**: state the shared definition, permitted affordances, host bindings/deltas, loading roles and enforcement limits. Record significant decisions in an ADR and terms in `CONTEXT.md`. Local drafts stay outside managed outputs. A bundle proposal must name its roster, dependencies and lifecycle; this is design evidence, not permission to expand an authorized slice.
3. **Author and verify**: branch from fresh `origin/dev`; keep local changes safe. Write meaningful failing tests for behavior changes, commit red after inspecting `git diff --cached`, then make the minimal change and verify green. Documentation-only edits need review and applicable checks, not tests that repeat their text. Apply core/floor, native, skill-quality/licence/provenance and loading gates as applicable. Save commands, output and actual exit codes; run `npm run typecheck && npm test` before pushing.
4. **Review and prepare**: inspect the full diff, classify each claim as offline, live or unverified, and fill the focused template. Host sessions require explicit authorization and a cost/prompt/quota ledger including teammates. Unknown cost is unresolved. Do not turn a prose rule or headless result into a live guard claim.
5. **Submit when authorized**: before every push run `gh api "repos/NeoAnthropocene/agents-universe/pulls?state=all&head=<owner>:<branch>"` (it also works in a cloud session, where `gh pr` does not). When the maintainer asks, the `agent-factory` lead can prepare and open the draft PR after a yes to it (`references/pull-request.md` of `coordinate-artifact`). If this branch's PR has merged, make a fresh branch from `origin/dev` and carry the required commits. Push without force; open one scoped PR to `dev`, inspect CI logs and fix relevant failures. Merge is the maintainer's decision. On failure preserve the draft, evidence and exact next action; never roll back another contributor's files.

This is a design, not an installed workflow/skill. Its later realization follows the host's capabilities: Claude may script independent validation stages and stop at human review boundaries; Antigravity follows a skill runbook with native delegation. The existing maintainer `realize-for-host` and `host-update-sync` entry points remain. Future packaging belongs to the already ordered Plan 033 slices and requires its own reviewed PR. This foundation ships only the guide/template and basic contract validator.

## The agent-factory Bundle

[CONTRIBUTING.md](../CONTRIBUTING.md#the-agent-factory-and-the-repo-doctor) says how to install the `agent-factory` Bundle and how its lead works. This part says what the Bundle contains and what each of its routes needs.

### What it contains

The lead develops this repository through workers: `factory-builder` (code and tests), `factory-author` (Skills, role texts and other artifacts) and `factory-triager` (sorting saved issues), with the shared `code-reviewer` and `deep-research`. It also keeps the checked draft way described below.

The under-construction `agent-factory` Domain Bundle contains `author-skill` for one complete skill folder, `author-contract` for a shared definition/contract pair, `author-rule` for one canonical rule and its bundle entry, `author-workflow` for one native Claude workflow for an existing Skill, and the bounded `factory-realizer` worker with its required `realize-artifact` runbook. The realizer prepares one Claude agent draft from a supplied shared pair and checked job. The read-only `factory-evaluator` with its required `evaluate-artifact` runbook supplies a separately checked opinion protocol for shared pairs, Skills, Claude agents, rules and workflows. The read-only `factory-sync` worker with its required `sync-host` runbook supplies read-only host-update sync planning: the coordinator starts it and runs its checker before and after.

Four more Skills belong to it:

- `author-bundle` proposes a Domain or Organization Bundle. It only proposes.
- `repo-doctor` reports whether this repository is consistent. Each finding has evidence and a proposed fix. It changes nothing but its git-ignored report.
- `skill-host-eval` runs the same small tasks with and without one Skill on Claude Code and says whether it made a difference.
- `live-try` installs the changed Bundle into an empty project, starts real sessions with a user's own request after a yes to their number, and reports what the records show.

### Where it installs

It installs only for the Claude Code CLI, in a project, as the native package. Other harnesses, `--global`, `--plugin`, `--canonical-store` and `--no-native` are refused, and `--force` and `--allow-under-construction` do not change that. Beside a translated Claude Code install, run `agents update --native` first.

Contributor tools stay out of `full`, out of ordinary department installs and out of ordinary recommendations. `agents add domain:contributor` is refused. Look at the toolkit with `agents list`, `agents list --json` or `agents find agent-factory`.

Loading and file integrity are checked offline. How the workers behave in a real session, and how useful their judgments are, stays **unverified** where no dated record says otherwise.

### A new Skill: `/author-skill`

Give it the complete task record: intended user and role, target host and surface, local or upstream intent, absolute source and output roots, references, constraints and evidence budget. The native entry forks Claude's built-in `general-purpose` role. It reads its installed attribution rule before it inspects an external source or writes a draft.

The validator commands need a reviewed source checkout that you name, and Node.js 24 or later. Those checkout tools are not installed with the Skill. A local intent ends with a draft you can review; an upstream intent prepares the evidence for a contribution to `dev`. Installing `author-skill` directly brings the complete factory Bundle; the other factory Skills cannot be installed on their own.

### A shared pair: `/author-contract`

It uses the built-in foreground `general-purpose` fork with a complete fixed job. Its installed `scripts/draft-pair.mjs` applies create, reuse or update data that is already written, and keeps the bounded baseline. The caller checks the returned inventory, hashes and diffs, then runs `agents contract-check --registry <absolute-draft> --definition <stem>` on the final bytes. This check covers the shared pair only. It proves neither native delivery nor quality or live behaviour.

### A Claude agent draft: `factory-realizer`

The caller gives the fixed job and its retained digest in a foreground `Agent` call. `realize-artifact` is preloaded guidance, not a slash command. Installed record helpers check the actual pins, scope, baseline, inventory and receipts. The caller then checks the final bytes with the `factory-check` command of the selected checkout. Quality review and live behaviour are not part of this route.

### A quality review: `factory-evaluator`

The caller starts it in the foreground with the fixed review job and the retained digests of the job and the candidate. Its required `evaluate-artifact` preload supplies the rubric. The worker returns data with the pins it was given and source citations. The caller saves `result.json` and runs:

```bash
node <installed-evaluate-artifact>/scripts/check-review.mjs --job <absolute-job.json> --result <absolute-result.json>
```

The checker compares paths, bytes, hashes, coverage, citations and selected caller receipts by itself. It runs no recorded command and no reviewer. Consistent records still leave quality pending, live and execution proof unverified, and `acceptedDraft` false.

### A host update: `factory-sync`

For host-update sync planning, the coordinator assembles a fixed sync job and runs `node <installed-sync-host>/scripts/check-sync.mjs --job <absolute-job.json>` for the preflight digest. It then starts a foreground read-only `factory-sync` with that job path and digest. The required `sync-host` preload supplies the join rules.

The worker returns one adaptation plan. The coordinator saves it in the evidence folder and runs the same checker with `--result <absolute-plan.json>`, which computes the plan again from the job and the listed target records. A plan only proposes: nothing is realized, no library page is refreshed and no hold is cleared. The caller supplies the target list.

### What a past session did

The program also has `agents-session-report <absolute-lead.jsonl> --host claude [--json]` and its checked `trim` route. It reads the records of a finished Claude Code session, with an explicit record scope and pins for input and output. It starts no session and proves nothing about running processes. [The reader guide](session-report.md) has the limits, partial records and the review before sharing.

### Design and evidence

The dated records are [the realizer](plan-033-p2-verification-2026-10-28.md), [the contract helper](plan-033-p3b-verification-2026-10-28.md) and [the evaluator](plan-033-p5-verification-2026-10-29.md). The decisions are [the contributor catalog boundary](adr/0050-contributor-catalog-boundary.md), [the delivery gates](adr/0052-slice-3-attribution-first-skill-and-delivery-gates.md) and [the factory as the development environment](adr/0135-the-agent-factory-is-the-development-environment.md).
