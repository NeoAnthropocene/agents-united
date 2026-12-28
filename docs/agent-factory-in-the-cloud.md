# The Agents-Factory Bundle in a cloud session

A Claude Code cloud session is a fresh Linux computer with a clone of this repository. This guide gives it the `agent-factory` Bundle, with the factory lead as the main agent. The decision is [ADR 0124](./adr/0124-factory-in-the-cloud.md).

**State: Not tried in the cloud yet.** The scripts are tested on a normal computer and in CI. What only a cloud session can show is listed at the end.

## Two kinds of cloud session

| | Library check and factory work | Creative work |
| --- | --- | --- |
| Reads | many outside sites | the job's own material |
| The maintainer's computer | never gets access to the maintainer's computer | connected only when a job needs ComfyUI |
| Environment | its own, set up as below | another one, without this setup |

The app setting is "Let cloud sessions use this computer". Only the maintainer turns it on. On Windows the commands then run without a sandbox and can reach files outside the chosen folder. A session that reads outside sites must not have that reach.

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

1. The setup script installs the lead, its workers and the guards into the home folder of the cloud computer, before Claude starts. It writes no allow rule and trusts no folder. The cloud keeps a copy of the result for about two days.
2. The session start script of the repository builds the checkout and installs the Bundle of that branch into it. It also says when the lead in the kept copy is older than the branch. Then change the setup script (a comment is enough) and start a new session.
3. A session in another environment finds no marker and stays as it is. So do all sessions on a local computer.

## Differences from a local session

- **Guards.** The guard hooks in a project's agent files need a trusted folder, and a cloud session starts without trust. The setup therefore writes the guards into the user settings of the cloud computer, where they cover the lead and its workers. One of them limits which worker types the lead may start. The copies of the agent files in the home folder need no trust for their own hooks. After a resume Claude may use the copies in the checkout, whose hooks need trust; the guards in the user settings stay, and the lead still checks every review result itself.
- **GitHub.** Only the attached repository can be reached through the API. `gh pr` and `gh issue` do not work; use `gh api repos/{owner}/{repo}/...`.
- **One repository per session.** With two, the session start script does not run.
- **Not there:** a graphics card, ComfyUI, other signed-in command-line agents, personal settings and local notes.

## To check in the first cloud session

- [ ] The lead really is the main agent: it names itself and offers its workers: `factory-builder`, `factory-author`, `factory-triager`, `code-reviewer`, `deep-research`, `factory-realizer`, `factory-evaluator` and `factory-sync`.
- [ ] `/author-skill`, `/author-rule` and `/workflow-follow-pins` can be typed.
- [ ] A worker starts and hands back.
- [ ] The lead cannot start a worker outside its team, such as `general-purpose`.
- [ ] The guard blocks `git push --force --dry-run`.
- [ ] `git status` is clean after the start.
