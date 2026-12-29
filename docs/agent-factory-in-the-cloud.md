# The Agents-Factory Bundle in a cloud session

A Claude Code cloud session is a fresh Linux computer with a clone of this repository. This guide gives it the `agent-factory` Bundle, with the factory lead as the main agent. The decision is [ADR 0124](./adr/0124-factory-in-the-cloud.md).

**State: Tried in the cloud on 2026-12-29.** Claude Code 2.1.358. In the first session (`dev` at b9b76631) the setup script worked, but the session start script ended at once with exit code 3 and no text. PR 502 repaired it. In a new session after the merge (`dev` at 2fcc3ac8) the repaired script ran by itself, and the factory lead was the main agent. The update of an old `dev` at the start is newer than these two sessions: it is tested only with throwaway repositories. In a later session (`dev` at 577befb1) `dev` was already current, so there was nothing to update. What is confirmed and what is open is listed at the end. The scripts are also tested with stand-ins on a normal computer and in CI.

## What the maintainer does

1. Check that `dev` holds the version of the factory that you want to try: the setup script and the session both take it from there, and `main` does not hold these scripts.
2. Create an environment of its own for the factory at claude.ai/code, if there is none yet.
3. Set its network access as under [Set up the environment](#set-up-the-environment-once-by-the-maintainer).
4. Paste the setup script from the same section.
5. Turn on the Firecrawl connector.
6. Start an ordinary cloud session (not a thread of a Claude project) with this repository only, on the branch `dev`, in that environment.
7. Type as the first sentence: `Small job on the short path: make one unclear sentence in README.md clearer, show me the diff, and open no pull request.`
8. Go through the open boxes under [To check in a cloud session](#to-check-in-a-cloud-session).
9. Send back the result of each of them, what the session said at its start, and the text of every error. Send no token and no key.

## Which session may reach your computer

| | Library check | Factory work | Creative work |
| --- | --- | --- | --- |
| Reads | many outside sites | what the job needs | the job's own material |
| The maintainer's computer | never gets access to the maintainer's computer | only when a job needs it, and then the session does not read outside sites | only when a job needs ComfyUI |
| Environment | the factory's, set up as below | the same | another one, without this setup |

A factory session that is connected to the computer takes what it needs from outside from its job file ([ADR 0135](./adr/0135-the-agent-factory-is-the-development-environment.md), section 8). "Does not read outside sites" is an instruction; no guard enforces it.

The app setting is "Let cloud sessions use this computer" (not confirmed: no snapshot in `host-library/claude/` names it). Only the maintainer turns it on. On Windows the commands then run without a sandbox and can reach files outside the chosen folder. A session that reads outside sites must not have that reach.

The maintainer starts every session. There is no schedule.

## Set up the environment (once, by the maintainer)

Create an environment of its own for the factory at claude.ai/code. Do not use it for other work: every session in it starts as the factory lead.

1. **Network access**: Limited, with "Allow package managers" on, and these allowed domains:

```text
api.osv.dev
osv.dev
huggingface.co
*.huggingface.co
```

   The package registries and `raw.githubusercontent.com` are on the default list. Connectors need no entry.

2. **Setup script**:

   ```bash
   #!/bin/bash
   set -e
   export PATH="/opt/node24/bin:$PATH"
   rm -rf /opt/agents-universe-setup
   git clone --depth 1 --branch dev https://github.com/NeoAnthropocene/agents-universe.git /opt/agents-universe-setup
   cd /opt/agents-universe-setup
   npm ci --ignore-scripts
   npm run build
   node scripts/cloud-factory.mjs setup --home "$HOME"
   ```

3. **Connectors**: turn on Firecrawl for the library check. Turn off those that the work does not need.
4. Put no key into the environment: everybody who uses it can read its variables and its setup script.

## What happens at the start

1. The setup script installs the lead, its workers, the saved workflow `workflow-follow-pins` and the guards into the home folder of the cloud computer, before Claude starts. It writes no allow rule and trusts no folder. The cloud keeps a copy of the result for about two days (not confirmed).
2. The session start script of the repository first checks whether the checkout is old. Then it builds the checkout and installs the Bundle of that branch into it.
   - At the start of a new session (`"source": "startup"`) it brings `dev` up to date, but only when `dev` is checked out, clean (no change or new file that is not committed) and only behind `origin/dev`.
   - Otherwise it leaves the checkout as it is. When the checkout is old, the session says so and why.
   - It fetches `dev` for this. The fetch ends after 30 seconds. When it fails, nothing is changed: the session says that the check was not possible, or that the checkout was already old at the last fetch.
   - After an update the script starts itself again, at most once.
   - After resume, clear, compact or fork it does not update the checkout.

   The script also says when the lead in the kept copy is older than the branch. Then change the setup script (a comment is enough) and start a new session. A copy kept from before the update step holds the old script and cannot update itself: after the merge of that step, change the setup script once in the same way.
3. A session in another environment finds no marker and stays as it is. So do all sessions on a local computer.

## Differences from a local session

- **Guards.** The guard hooks in a project's agent files need a trusted folder, and a cloud session starts without trust. The setup therefore writes the guards into the user settings of the cloud computer, where they cover the lead and its workers. One of them limits which worker types the lead may start, and allows it no other saved workflow than `workflow-follow-pins` and no script of its own ([ADR 0136](./adr/0136-the-team-guard-also-holds-saved-workflows.md)). The copies of the agent files in the home folder need no trust for their own hooks. After a resume Claude may use the copies in the checkout, whose hooks need trust; the guards in the user settings stay, and the lead still checks every review result itself.
- **GitHub.** Only the attached repository can be reached through the API. `gh pr` and `gh issue` do not work; use `gh api repos/{owner}/{repo}/...`.
- **One repository per session.** With two, the session start script does not run.
- **Job file.** The lead writes it as usual, but in the cloud the file ends with the session. What remains is the branch, once it is pushed, and the report.
- **Permission modes:** Accept edits, Plan and Auto; file edits are approved without a question (`host-library/claude/pages/permissions/permission-modes.md`).
- **Waiting.** A background command ends after 30 minutes unless the call names a longer time, at most 2 hours (`host-library/claude/pages/tools/tools-reference.md`). The wait for the checks of a pull request needs that time named.
- **Not there:** a graphics card, ComfyUI, other signed-in command-line agents, personal settings and local notes.

## The library check in the cloud

The steps are in the Skill's [cloud reference](../registry/skills/workflow-follow-pins/references/cloud.md). In the first cloud session (2026-12-29) `git ls-remote` on another public GitHub repository worked, and `gh api` on another repository was refused. Tried with stand-ins that refuse every other repository:

- `detect-pins.mjs --due` reads the list only and works.
- A row whose repository is refused ends as "not read", never as "nothing newer". That covers commit and release rows, and npm and PyPI rows that name a GitHub repository. Model files need `huggingface.co` only.
- Pages of `api.github.com` can be fetched by a connected server and handed in with `--answers`. Where `git ls-remote` is refused, a release row stays "not read". Do not add `--gh`.
- `/workflow-follow-pins` uses those answers only when it is started with `{ "answers": "<the folder>" }`.

## To check in a cloud session

The snapshots in `host-library/claude/` do not settle these. Confirmed in the first session, on 2026-12-29:

- a cloud session reads the settings which the setup script wrote into the home folder of the cloud computer: the main agent from there was in force, and so were the guards: the one against destructive Git commands and the team guard each refused a call;
- a hook of the main session gets the lead's name in the cloud when the `agent` setting chose it: the team guard acts only on that name, and it acted;
- `/opt/node24` exists;
- `api.osv.dev`, `osv.dev`, `huggingface.co`, `raw.githubusercontent.com`, `registry.npmjs.org` and `pypi.org` answered, and the proxy refused a site outside the list with 403;
- `git fetch origin` and `git ls-remote` on another public GitHub repository work; `gh api` answers on this repository and is refused (403) on another; `gh pr list` is refused, because GraphQL is not available.

Not confirmed: that the cloud keeps a copy of the setup result for about two days, and that a subdomain under `*.huggingface.co` answers (none was tried). Also not confirmed, but possible: Claude may have read `CLAUDE.md` and the settings of the old checkout before the script runs.

- [x] The lead really is the main agent: it names itself and offers its workers: `factory-builder`, `factory-author`, `factory-triager`, `code-reviewer`, `deep-research`, `factory-realizer`, `factory-evaluator` and `factory-sync`. Yes, on 2026-12-29.
- [x] `/author-skill` and `/author-rule` are in the list of typed commands. Yes, on 2026-12-29 in the second session: the maintainer typed `/author` and saw both. Nobody ran them.
- [x] `/workflow-follow-pins` can be typed. Yes, on 2026-12-29: the maintainer typed `/workflow` and saw it in the list.
- [x] A worker starts and hands back. Yes, on 2026-12-29: `factory-triager`, later `factory-builder`.
- [x] The lead cannot start a worker outside its team, such as `general-purpose`, and cannot run `Workflow` with a script of its own. Both were refused on 2026-12-29.
- [x] The guard blocks `git push --force --dry-run`. Yes, on 2026-12-29 in the second session: it was refused before Git ran.
- [x] `git status` is clean after the start. Yes, on 2026-12-29, in the second session also with the Bundle installed.
- [x] `git fetch origin` works, and the lead can make the job's worktree from `origin/dev`. Yes, on 2026-12-29.
- [x] `gh api repos/NeoAnthropocene/agents-universe --jq .full_name` answers. Without it `pull-request.mjs` cannot open a pull request. Yes, on 2026-12-29.
- [x] In a job that asks for a pull request, the push of the job's own branch is accepted. Yes, on 2026-12-29: branch `fix/cloud-session-start`, PR 502, merged.
- [x] A new cloud session starts right by itself with the repaired script: Node 24, packages, build and the Bundle in the checkout. Yes, on 2026-12-29 in the second session: exit 0 after 11.8 seconds, Node 24.24.0 through nvm, packages, build, Bundle installed, "The lead is current.", `git status` clean.
- [ ] A session from a kept copy with an old `dev` brings itself up to date. Open: tested only with throwaway repositories. In a session on 2026-12-29 the start said "The lead is current." and nothing about an old checkout; `dev` was at 577befb1, the same as `origin/dev`, and the reflog showed no update.
