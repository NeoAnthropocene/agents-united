# Contributing to Agents Universe

This guide is for maintainers and contributors who change this repository. If you only want to install and use agent teams, read [README.md](./README.md) instead.

The architecture is in [PROJECT.md](./PROJECT.md), the domain terms are in [CONTEXT.md](./CONTEXT.md), and the reading order for an AI session is in [docs/session-start.md](./docs/session-start.md). Where this guide and the code disagree, the code wins: fix this guide in the same pull request.

## Setup

You need Node.js 24 or later (`engines` in [package.json](./package.json), pinned in [.nvmrc](./.nvmrc)), npm and Git.

```bash
git clone https://github.com/NeoAnthropocene/agents-universe.git
cd agents-universe
npm ci
npm run build
```

`npm run build` writes `dist/`. `npm test` builds first on its own (`pretest`). Python 3 on `PATH` is needed for the `tests/skill-scripts` suites; they are skipped without it.

In Claude Code on the web, [.claude/settings.json](./.claude/settings.json) runs [scripts/cloud-session-start.sh](./scripts/cloud-session-start.sh) at session start. It installs Node 24, runs `npm ci` and builds. On a local machine it does nothing. To run a cloud session as the agent factory, see [the factory in a cloud session](./docs/agent-factory-in-the-cloud.md).

## The gates

Pick the gate by the size of the change.

**A local change** (one doc, one test file, one Skill, one config line): run the type check and the quick tests.

```bash
npm run typecheck                      # build, then tsc over src, tests and the two script trees
npm run test:quick                     # builds, then the tests that are fast or seem to touch your change
```

To run one file: `npx vitest run tests/<the-test-you-changed>.ts`. CI then runs every test on the pull request, in six parallel parts.

`npm run test:quick` leaves out the slow files of [tests/slow-test-files.json](./tests/slow-test-files.json) unless a slow file is changed or names a changed file. That is a guess, so a green quick run does not replace CI. It compares with `origin/dev`; `-- --base <ref>` changes that.

**A cross-area change** (source in `src/`, the registry, the installer, several Bundles): run the same two commands, and these when they apply. If you do not want to wait for CI, you can also run the whole suite with `npm test`.

```bash
AGENTS_CI_FULL=1 npx vitest run tests/e2e-domain-conformance.test.ts
npm run hostlib:verify                 # host-library lock hashes and guide citations
```

- CI runs the type check, the conformance files and the whole suite (`npm test`).
- The `AGENTS_CI_FULL=1` run is the full addon lifecycle matrix. It takes a few minutes and CI does not run it, so run it yourself when you touch install or removal behaviour.
- `npm run hostlib:verify` checks the host docs library under [host-library/](./host-library). Run it when you touch `host-library/` or a native artifact that cites it.

Read the exit code of the command itself. A run piped through `grep` or `tail` exits 0 even when a test failed.

### Running the suite inside Claude Code

Inside a Claude Code session the plain suite can fail for reasons that are not in your change: the session sets `CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS`, and parallel test files compete for the machine. Unset the variable and run serially:

```bash
env -u CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS npm test -- --maxWorkers=1 --fileParallelism=false
env -u CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS npx vitest run tests/<file>.ts --maxWorkers=1 --fileParallelism=false
```

The serial full suite is slow (an hour or more). On a busy computer many tests reach their limit of 5 seconds, on an untouched `dev` too: add `--testTimeout=60000 --hookTimeout=60000`. When nothing else runs, several workers with a long limit are much faster: `--maxWorkers=8 --testTimeout=120000 --hookTimeout=120000` took 16 minutes for the whole suite on a computer with 20 threads (2026-12-29). Run nothing else heavy while it runs; a timing failure under load is not a reason to change code. Rerun the failing file alone, then the whole gate.

### CI is Linux only

[CI](./.github/workflows/ci.yml) runs [the suite workflow](./.github/workflows/tests.yml) on `ubuntu-latest` with Node 24. One job runs `npm run typecheck` and the conformance files (`tests/semantic-core.test.ts`, `tests/native-conformance.test.ts`, `tests/native-invariant-coverage.test.ts`). Six jobs run `npm test` at the same time, one sixth of the files each. The required check `test` passes only when all of them passed ([ADR 0139](./docs/adr/0139-ci-runs-the-suite-in-parallel-parts.md)).

A green run on Windows is not a green run on CI. The usual differences:

- **Path separators.** Code that builds a record path with `path.join` gives `\` on Windows and `/` on Linux. A test that compares paths must hold on both.
- **Line endings.** A test that compares text read from a CRLF checkout against an LF string passes or fails depending on the platform. Normalise (`.replace(/\r\n/g, '\n')`) before you compare or hash.
- **Case.** Linux file names are case sensitive; Windows file names are not.

After you push, read the pull request's CI result once it finishes.

## Code standards

- **Strict TypeScript:** no implicit or explicit `any`. Shared interfaces live in `src/core/types.ts`.
- **Decoupled core:** business logic is in `src/core/`, terminal input and output in `src/cli.ts`.
- **Idempotent and reversible:** install and remove record everything in `agents-universe.json`.
- **Test-driven:** write the failing test in `tests/` first. Tests are deterministic, with no arbitrary sleeps, and run in four tiers, from unit tests to audits of the full catalogue.

## Line endings on Windows

The index stores LF. With `core.autocrlf=true` (the Git for Windows default), files are checked out as CRLF and stored back as LF. [.gitattributes](./.gitattributes) pins LF only for the files where bytes matter (`registry/bundles.json`, `.nvmrc`, `scripts/cloud-session-start.sh`, the frozen skill-quality corpus) and turns conversion off for `host-library/**`.

The traps:

- **A generator writes LF into a CRLF working tree.** Git then shows the whole file as modified although no line changed. Check with `git diff --ignore-cr-at-eol --name-only`: a file that is not in that list changed only its line endings, so restore it with `git checkout -- <file>`.
- **A scripted edit anchors on `\n`.** On a CRLF checkout the anchor misses. Normalise the text, require exactly one match, then write it back.
- **A pinned hash.** Hash the committed LF blob (`git show HEAD:<file>`), not the CRLF working file.

## Regenerating native files

Native host files under `registry/hosts/` carry generated blocks (the Contract Floor, tools line, hooks, requests, publishing and roster blocks). Do not edit those blocks by hand. Change the source, then regenerate:

```bash
UPDATE_NATIVE=1 npx vitest run tests/native-claude-agents.test.ts
```

The other hosts have the same switch in `tests/native-antigravity-agents.test.ts` and `tests/native-antigravity-rules.test.ts`.

On Windows the generator rewrites every file with LF, so many files look modified. Keep only the files that changed in content:

```bash
git diff --ignore-cr-at-eol --name-only    # the real changes: keep these
git checkout -- <every other modified file>
```

Then run the same test file without `UPDATE_NATIVE` and check that it passes.

## Traps that cost time before

- **Many texts are held word for word.** Tests compare sentences of role files, Skills and guides. Before you change or move a sentence, search for a few of its words: `git grep -n "<words>" tests src scripts`. A sentence in a lead's file can also belong to a rule that every lead carries.
- **A worktree under `.claude/worktrees/` uses the packages of the checkout above it.** They can be older than the lock file. A type error that an untouched `dev` shows there too is not yours. A change of the lock file needs its own `npm ci` in that worktree.
- **An automatic worktree of a worker starts at the default branch `main`,** without `dev` and without your commits. Make it yourself from `origin/dev` or from the job's branch.
- **`claude -p` does not run the hooks in a role file.** A try without `--session-guard` shows nothing about the guards. It also stops a background worker 10 minutes after the lead's last turn; `CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS=0` waits (seen on Claude Code 2.1.358).

## The agent factory and the repo doctor

The `agent-factory` Bundle is the contributor toolkit for authoring artifacts in this repository: Skills, shared definition and contract pairs, Claude agent drafts, Bundle proposals and host-update plans. It also compares the results with and without one Skill ([`skill-host-eval`](./registry/skills/skill-host-eval/SKILL.md), [ADR 0128](./docs/adr/0128-compare-results-with-and-without-a-skill.md)): ask the lead, which says how many sessions this uses on your own account and waits for your yes; its check is the Skill's verdict script. Ask the lead "Which Skills do we miss?" to get at most four rows ordered by recorded evidence, or "none"; it changes nothing, and you choose ([ADR 0130](./docs/adr/0130-which-skills-are-missing-starts-from-recorded-failures.md)). The Bundle is under construction and installs for the Claude Code CLI, workspace scope, native lane only (beside a translated Claude Code install, run `agents update --native` first):

```bash
agents add agent-factory -t claude --allow-under-construction --copy --session-guard local -y
```

`--session-guard local` writes the guards into `.claude/settings.local.json`, which Git ignores here. Without it, nothing limits which workers the lead can start with `claude -p` or in a folder you have not trusted ([ADR 0112](./docs/adr/0112-the-leads-see-every-connected-server.md)). Do not use `project` in this repository: it would change the tracked `.claude/settings.json`.

Its lead is `orchestrator-agent-factory`. It works in two ways ([ADR 0135](./docs/adr/0135-the-agent-factory-is-the-development-environment.md)). To develop the repository, name a goal. The lead shows a plan and waits for your yes, gives the parts to `factory-builder`, `factory-author`, `factory-triager`, `code-reviewer` and `deep-research`, joins their branches and has the whole branch reviewed. A yes to a plan that names a draft pull request covers that one and its repairs. The lead looks after the pull request until a person merges it. A small job needs no plan. A changed role, Skill, rule or Bundle is tried in real sessions with [`live-try`](./registry/skills/live-try/SKILL.md), as many as the plan names, on your own account. "Sort the issues" gives a table with proposed answers; nothing is posted before a yes to the rows you name. In a fork, name the goal the same way: the lead takes `dev` of this repository and opens the pull request from your fork (tried with local repositories only). The state of a running job stands in `scratch/factory-jobs/`, which Git ignores; in a new session say "go on with the job". For a checked draft and the host sync, it uses `factory-realizer`, `factory-evaluator` and `factory-sync`. Each checked route ends with a read-only check that you can also run yourself from a built checkout:

```bash
node dist/cli.js skill-check --help
node dist/cli.js contract-check --help
node dist/cli.js factory-check --help
node dist/cli.js bundle-check --help
```

Background: [docs/agent-factory-foundation.md](./docs/agent-factory-foundation.md), the upstream contribution route in [docs/artifact-contribution.md](./docs/artifact-contribution.md), and the plan for the factory as a workbench in [plans/052-factory-maintainer-workbench.md](./plans/052-factory-maintainer-workbench.md).

The repository health review is the [`repo-doctor` Skill](./registry/skills/repo-doctor/SKILL.md) of the agent-factory Bundle. Its script runs the fast checks (catalogue counts, relative links, the plans index, ADR numbers, and ADR numbers of open pull requests), it runs the quick gates that write nothing, and it reads the latest CI result with its commit and age. It writes only the git-ignored `.repo-doctor-report.md`, each finding with its evidence and a proposed fix; each fix goes through the normal route below. Run it before a pull request, on the commit you want to send. When the factory's pull request script prepares or opens a pull request, it refuses without a report about that commit, made without uncommitted changes, and without the doctor's result in the pull request body. The script checks which commit the report is about, not what the doctor found, and it does not run the doctor. Later pushes to the open pull request are not checked for a report ([ADR 0080](./docs/adr/0080-factory-maintainer-workbench.md)).

To see whether a changed text of a role, Skill or rule works better than the old one, ask the lead to compare the old and the new text. It uses [`skill-host-eval`](./registry/skills/skill-host-eval/SKILL.md) too ([ADR 0131](./docs/adr/0131-compare-the-old-and-the-new-text-of-a-role.md)), and starts nothing before your yes to the number of sessions.

`agents doctor` is a different tool: it checks an installed workspace, not this repository.

## Check the library pins

Nothing starts this check by itself. Open a Claude Code session in the folder of this repository and type:

```text
Check the library pins as CONTRIBUTING.md says.
```

You get a short report: first the pins that stay on a version with a known advisory and until when, then what moved, what is held and why, and what needs your decision. The moves are prepared on a branch, and nothing is merged.

For the session: work on a new branch from `origin/dev`, follow [the route for tested pins](./registry/skills/coordinate-artifact/references/on-request.md), and let `/workflow-follow-pins` check the rows that need a reader: type it, or let the factory lead start it after your yes. When it is not installed, give those rows to read-only workers. To see only what is due, run `node registry/skills/workflow-follow-pins/scripts/detect-pins.mjs --due`.

## Host docs library and host updates

Each harness has a documentation library under [host-library/](./host-library), which is not in the npm package: the vendor's `llms.txt` index, its changelog, chosen page snapshots and a lockfile of content hashes. A native agent, Skill, hook or plugin starts there, never from memory. The library feeds the [Host Primitive Matrix](./docs/host-primitive-matrix.md).

```bash
npm run hostlib:check            # changelog first: what did each harness ship since the last sync?
npm run hostlib:refresh -- --host claude --types hook,tools --advance-changelog
npm run hostlib:verify           # snapshots still match their lockfile hashes
npm run hostlib:audit -- <dir>   # security audit of a quarantined upstream Skill folder
npm run hostlib:provenance       # pin each third-party Skill to its upstream repository, path and commit
```

The `host-update-sync` maintainer Skill in `.claude/skills/` turns a new upstream release into a pull request with an adaptation plan, against `dev`. Refreshed snapshots and upstream Skills enter the repository only after a security audit: a scan for prompt injection, hidden code and risky scripts, plus a read-only review. The audit runs before the licence check. Details: [ADR 0025](./docs/adr/0025-native-host-packages-and-host-docs-library.md).

## Add or adapt a Skill

Follow the checklist in [docs/skill-intake.md](./docs/skill-intake.md). In short:

1. **Check the licence first.** Some licences may be vendored with credit, some only with extra files, some never. The checklist has the list, and a test enforces it for the whole catalogue.
2. **Declare the metadata** in the `SKILL.md` frontmatter: `author`, `version`, `source` and `license` under `metadata`.
3. **Credit the source** in [CREDITS.md](./CREDITS.md).
4. **Show how to verify it:** validation commands, error recovery and code examples.

## The pull request route

A security hole does not go into a public issue or pull request: see [SECURITY.md](./SECURITY.md).

All work lands on `dev` through a reviewed pull request. `main` receives releases only. The full branch and release flow is in [docs/workflow-guide.md](./docs/workflow-guide.md).

1. **Branch from a fresh `origin/dev`.**

   ```bash
   git fetch origin
   git checkout -b feat/<short-name> origin/dev
   ```

   In a clone of your fork, `origin/dev` is your fork's and can be old. Take the newest one from here:

   ```bash
   git fetch https://github.com/NeoAnthropocene/agents-universe.git dev
   git checkout -b feat/<short-name> FETCH_HEAD
   ```

2. **Tests first.** Write the failing test, run it and see it fail for the intended reason, commit it, then write the minimal change that makes it pass.
3. **Run the gate** that fits the change (see [The gates](#the-gates)).
4. **Inspect what you stage.** Run `git diff --cached` before every commit. Never stage `.env` files, keys, tokens or credentials. Commit only real changes, not line-ending noise.
5. **Commit with a Conventional Commit message** (`feat:`, `fix:`, `docs:`, `test:`, ...). The type drives the release notes.
6. **Get one independent review** of the diff before the pull request is merged (Plan 052 asks for one read-only review per step).
7. **Open the pull request against `dev`**, never `main`.

Never:

- force-push (`git push --force` or `-f`);
- rewrite pushed history (rebase or amend a commit that is already pushed): add a new commit instead;
- commit to `main`, `master`, `production` or `release/*`;
- push a follow-up to a branch whose pull request is already merged: it never reaches `dev`. Check `gh pr list --state all` first, and start a new branch from `origin/dev` if it is merged.

## Where decisions live

- **ADRs** in [docs/adr/](./docs/adr): one numbered file per significant decision (`NNNN-<slug>.md`) with Status, Context, Decision and Consequences. Before you take a number, check `origin/dev` and the open pull requests for the next free one.
- **Terms** in [CONTEXT.md](./CONTEXT.md): use its words exactly (Bundle, Skill, Host, Native Lane, ...). A new term goes there.
- **Plans** in [plans/](./plans), indexed in [plans/README.md](./plans/README.md). Progress goes into the plan's dated log; corrections are added, not silently rewritten.
- **Standing rules** in [registry/rules/](./registry/rules) (git guardrails, test-driven development, clean code, domain modeling, multi-agent coordination, quality and accessibility). An installed workspace has them in `.claude/rules/`, which is not tracked here.
- **Host knowledge** in [host-library/](./host-library): each host's docs snapshots and dated observations. A native artifact is authored from there, never from memory.
- **Guides** in [docs/](./docs): [the workflow guide](./docs/workflow-guide.md) for branches and releases, [guard testing](./docs/guard-testing.md) for proof that a guard hook fires, and [the Semantic Core](./docs/creation-engine.md), the floor of every native role.
- **What comes next** in [ROADMAP.md](./ROADMAP.md), and what was released on the [releases page](https://github.com/NeoAnthropocene/agents-universe/releases) ([CHANGELOG.md](./CHANGELOG.md) up to 0.15.1).
- **User pages:** [README.md](./README.md) stays short and is for a first-time reader. Details go to [docs/cli.md](./docs/cli.md), [docs/safety.md](./docs/safety.md), [docs/harnesses.md](./docs/harnesses.md), [docs/catalogue.md](./docs/catalogue.md) and [docs/organization-bundles.md](./docs/organization-bundles.md), and credits to [CREDITS.md](./CREDITS.md).
- **AI agents** start from [CLAUDE.md](./CLAUDE.md) (Claude Code) or [AGENTS.md](./AGENTS.md) (Codex and others).

## For maintainers

- **Before a pull request:** `npm run typecheck` and `npm run test:quick`, for a cross-area change also the addon matrix and `npm run hostlib:verify` when they apply, and the repo doctor's report.
- **After a push:** read the pull request's CI result once, when it finishes. Fix a red run on the same branch with a new commit.
- **Merging is the maintainer's.** The maintainer merges pull requests to `dev`. An agent never merges, and pushes or opens a pull request only at the maintainer's word ([ADR 0080](./docs/adr/0080-factory-maintainer-workbench.md), decision 6). The maintainer's yes to a plan that names a pull request is that word.
- **Live host sessions** (on any harness, for example Claude Code, Codex or Antigravity) spend the maintainer's account. Keep each run bounded and read the host's own records afterwards: see [docs/live-test-protocol.md](./docs/live-test-protocol.md).
- **Say what was verified and what was not.** Write "unverified" plainly in pull requests, plans and ADRs.
