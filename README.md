![Agents Universe](.assets/image/agents-universe-lockup.png)
![Agents Universe](.assets/image/agents-united-hero-banner_diagram.jpg)

# Agents Universe

[![npm version](https://img.shields.io/npm/v/agents-universe.svg?color=blue)](https://www.npmjs.com/package/agents-universe)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![Tests: Vitest](https://img.shields.io/badge/tests-1000%2B%20passing-brightgreen.svg)](https://vitest.dev/)
[![TypeScript: Strict](https://img.shields.io/badge/TypeScript-Strict-blue.svg)](https://www.typescriptlang.org/)

**Ready-made teams of AI agents for your coding project, curated by AI engineers.**

[![Watch the film: Agents Universe in 30 seconds](.assets/image/agents-universe-film.png)](https://github.com/user-attachments/assets/598d53c9-bcaa-4b0f-be72-abbf5ebc184d)<br>
Press the picture to watch the film (30 seconds, with sound).

One command adds a whole team to your project: a lead, its specialists, and the guides and rules they work by. You talk to the lead. The lead plans with you, gives the work to the specialists, and checks the result.

Agents Universe works with **Claude Code** today. [Other tools come later](#which-tools-it-works-with).

## Why use it

- **You do not write the agents yourself.** Each role has a clear job, limits, and a fixed way to report back.
- **You start small.** Begin with one basic team. When a task needs more, the lead names the team to add and asks you first.
- **You stay in control.** The team lives in your project as plain text files. You can read them, update them and remove them.
- **You get a safety net.** A guard blocks some dangerous commands, such as `git push --force`. [See what it blocks](#is-it-safe).

## Start

You need [Node.js](https://nodejs.org) 24 or newer and [Claude Code](https://code.claude.com/docs/en/overview) 2.1.295 or newer.

### 1. Open your project

A team lives in one project, so begin in your project folder:

```bash
cd my-project
npx agents-universe
```

This opens the menu. You do not have to install anything on your computer first: npm asks once if it may load the program. The team you choose is written into the `.claude/` folder of this project only. Each project gets just the teams it needs. You can commit them to Git, so that your colleagues have them too: [what to commit](docs/safety.md#share-a-team-through-git).

**Do you use it often?** Then install the command `agents` once: `npm install -g agents-universe`. This puts only the program on your computer. Your teams still go into the project where you run it. The examples below use `agents`. Without the install, write `npx agents-universe` in its place, for example `npx agents-universe doctor`.

<details>
<summary><b>From the source (for developers)</b></summary>

Use this if you want to improve a team, build your own, or contribute to this repository. You get the branch `dev`, which can be ahead of the release.

```bash
git clone -b dev https://github.com/NeoAnthropocene/agents-universe.git
cd agents-universe
npm ci
npm run build
npm link
```

`npm link` makes `agents` run your own copy. For newer work, run `git pull`, `npm ci` and `npm run build`. Next: [For developers](#for-developers).

</details>

### 2. Add a team

The menu looks like this:

```text
┌  Agents Universe
│
│  This project   nothing installed yet
│  Harness        Claude Code found
│
◆  What do you want to do?
│  ● Set up a team: add a Bundle (35 in 9 departments)
│  ○ Look through the catalogue
│  ○ Check this project
│  ○ Help and all commands
│  ○ Leave
└
```

Choose the first line, or type `agents add`. Pick a department, or search in all of them. Mark one or more teams with Tab and press Enter. You then see what will be written, and one question:

```text
│  Bundle    Software Engineering Team
│  Where     this project, 207 files in .claude/
│  Guard     on: blocks git push --force, .env writes and vercel --prod in plain
│            Claude sessions, via .claude/settings.json
│
◆  Install this Bundle?
│  ● Install
│  ○ Change settings (home folder, session guard)
│  ○ Cancel, change nothing
└
```

Nothing is written before you choose Install.

Do you know the name already? Then skip the questions:

```bash
agents add software-engineering -y --session-guard
```

`--session-guard` turns on the guard for your normal Claude Code sessions in this project too. In the menu it is already on. With `-y` alone it stays off.

### 3. Give the team a task

```bash
agents start software-engineering "Add a login page with tests"
```

This opens Claude Code with the lead of the team. The first time, Claude Code asks if you trust the folder. Several agents at work use more of your Claude limits than one.

## What you can install

A **Bundle** is one team with everything it needs. There are 35 Bundles in 9 departments. Most departments have one Bundle to start with and more to add later.

| Department | Start with | Add later |
| :--- | :--- | :--- |
| Software engineering | `software-engineering` | `frontend-engineering`, `backend-distributed-systems`, `mobile-development`, `qa-automation`, `devops-engineering`, `ai-ml-engineering` |
| System architecture | `system-architecture` | `sysops-sre`, `system-architecture-cloud`, `system-architecture-data`, `system-architecture-finops` |
| Product design | `product-design` | `design-systems-ops`, `design-research-testing` |
| Marketing | `growth-marketing` | `seo-content-marketing`, `performance-paid-acquisition`, `product-led-growth`, `lifecycle-email-marketing`, `marketing-media-production` |
| Security | `security-operations` | `secops-cloud-security`, `secops-application-security`, `secops-compliance-grc` |
| Research | `deep-research` | `deep-research-analytics` |
| Business | `business-strategy` | `business-financial-modeling`, `business-market-intelligence`, `business-operations-legal` |
| Organization | `digital-agency` | |
| Universal | `universal-skills` | `universal-orchestration`, `full` |
| *For contributors* | `agent-factory` (under construction) | See [For developers](#for-developers) |

To add one, type its name after `agents add`, for example `agents add product-design`.

`digital-agency` is a full agency in one Bundle: strategy, copy, design, web, film, sound and 3D. `universal-skills` has no agents, only Skills that help with any work. `universal-orchestration` finds the right team for you. `full` holds almost everything; most projects do not need it.

Look around before you choose:

```bash
agents list              # all Bundles, by department
agents find playwright   # search Bundles, agents, Skills and workflows
```

The [catalogue](docs/catalogue.md) shows who is in each team.

## How a team works

| Part | What it is |
| :--- | :--- |
| **Lead** | The agent you talk to. It plans, gives out the work and checks it |
| **Specialist** | An agent for one kind of work, such as a code reviewer |
| **Skill** | A guide that an agent opens when it needs it |
| **Workflow** | Fixed steps for a bigger job, such as a review |
| **Rule** | Something that always holds, such as "never commit to `main`" |

A task goes like this:

1. The lead asks what is not clear and makes a plan with you.
2. It gives each specialist one part. Parts that do not depend on each other run at the same time.
3. Each specialist reports back in the same short form.
4. The lead puts the results together, checks them and reports to you.

You can also use Skills and workflows without the lead. Open Claude Code in your project and type `/` to see them. A few workflows need "Dynamic workflows" switched on in `/config`; on Claude Pro this is off at first.

Some roles work better with outside services, such as current library documentation or GitHub. These services are optional. `agents connect` shows them and adds the ones you choose.

## Everyday commands

| Command | What it does |
| :--- | :--- |
| `agents` | Opens the menu, with what is installed and its health |
| `agents add` | Adds one or more teams |
| `agents start <bundle>` | Starts a team in Claude Code |
| `agents connect` | Adds optional services |
| `agents doctor` | Checks the install and can repair it |
| `agents update` | Brings your teams up to date with the installed program. Update that first: `npm install -g agents-universe@latest` |
| `agents remove <bundle>` | Removes a team |
| `agents list`, `agents find` | Show and search the catalogue |

Add `--dry-run` to `add`, `start`, `connect`, `update` or `remove` to see what would happen. Nothing is changed then.

When a file is missing or changed, `agents doctor` names it. If it can repair it, it asks you first.

All commands and options are in the [command reference](docs/cli.md).

## Which tools it works with

A tool that runs AI agents is called a **harness**. Claude Code is the pilot: the first harness, and the only one you can choose today.

| Harness | Status |
| :--- | :--- |
| **Claude Code** | Works today (pilot) |
| **Codex**, **Antigravity**, **OpenCode**, **Grok** | TBA, in this order |
| **DeepSeek**, **Kimi** | TBA, after these four |

TBA means "to be announced". There is no date. `agents add` refuses them and writes nothing.

`agents connect --host codex` already sets up services for Codex; teams for Codex are not yet offered.

## Is it safe?

**Your files**

- A team goes into the `.claude/` folder of your project. This is the recommended place. `-g` puts it into your home folder, for every project, and is for the rare case.
- Adding a team copies files from the package. No AI model runs while it does this.
- If one of your own files is in the way, the program stops and changes nothing.
- If you changed a file of a team, `update` and `remove` first save your version in `.agents-universe-backup/`.
- `agents remove` deletes only what the program installed.

**The guard**

The guard is a small script. Claude Code runs it before a command or a file change. It blocks the usual forms of:

- `git push --force`
- writes to `.env` files
- `vercel --prod`
- `rm -rf /`, `rm -rf ~` and `rm -rf .`
- `sudo`, shutdown and disk formatting
- `gcloud projects delete` and `az group delete`

Every role has a guard. The session guard covers your normal Claude Code sessions too.

**The guard is a seat belt, not a wall.** It only reads the text of a command, and some forms of a command get past it. Read what an agent wants to do before you say yes.

**Keys and passwords:** the program never asks for them and never writes them down. If a service needs a key, you set it yourself.

More about the guard, its limits and your backups is in [Safety](docs/safety.md). Did you find a security problem? Please [report it in private](SECURITY.md).

## Learn more

- [Command reference](docs/cli.md): every command and option
- [Catalogue](docs/catalogue.md): every team, its agents and Skills
- [Organization Bundles](docs/organization-bundles.md): how `digital-agency` works, and how to build your own
- [Safety](docs/safety.md): the guard, edited files and backups
- [Harnesses](docs/harnesses.md): what is written where, and older installs
- [Release notes](https://github.com/NeoAnthropocene/agents-universe/releases) and [roadmap](ROADMAP.md)

## For developers

Three ways to take part:

- **Improve a team:** change its agents, Skills or rules in `registry/`, and send a pull request to the branch `dev`.
- **Build your own Bundle:** start from [the template for organization Bundles](docs/organization-bundles.md#build-your-own).
- **Contribute to this repository:** [CONTRIBUTING.md](CONTRIBUTING.md) has the setup, the tests and the pull request route. Ideas and bug reports go to [the issues](https://github.com/NeoAnthropocene/agents-universe/issues).

**The contributor Bundle `agent-factory`** is a team for this work. Its lead plans with you, and its workers create or change agents, Skills and workflows, propose Bundles, and test the changes. Tests in real sessions use your own Claude account. It can prepare a draft pull request; a person decides about the merge.

It is still under construction, so you must allow that when you add it. [Install from the source](#1-open-your-project) first, then run this in your clone:

```bash
agents add agent-factory --allow-under-construction --copy --session-guard local -y
agents start agent-factory "Improve the code reviewer"
```

`-y` skips the questions, and `local` keeps the guard in a settings file that Git ignores. [The artifact guide](docs/artifact-contribution.md) lists the parts of the Bundle. The reasons behind big decisions are in [docs/adr](docs/adr).

## Thank you

Agents Universe builds on the work of many people who share their Skills and ideas in the open. Each author, project and licence is named in [CREDITS.md](CREDITS.md).

## Licence

[MIT](LICENSE) © NeoAnthropocene and the Agents Universe contributors. Some Skills come from other authors and keep their own licence, which is in the folder of that Skill.
