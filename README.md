![Agents Universe](.assets/image/agents-universe-lockup.png)

# Agents Universe

**Ready-made teams of AI agents for your coding project, curated by AI engineers.**

One command adds a whole team to your project: a lead, its specialists, and the guides and rules they work by. You talk to the lead. The lead plans with you, gives the work to the specialists, and checks the result.

Agents Universe works with **Claude Code** today. [Other tools come later](#which-tools-it-works-with).

## Why use it

- **You do not write the agents yourself.** Each role has a clear job, limits, and a fixed way to report back.
- **You start small.** Begin with one basic team. When a task needs more, the lead names the team to add and asks you first.
- **You stay in control.** The team lives in your project as plain text files. You can read them, update them and remove them.
- **You get a safety net.** A guard blocks some dangerous commands, such as `git push --force`. [See what it blocks](#is-it-safe).

## Start

You need [Node.js](https://nodejs.org) 24 or newer and [Claude Code](https://code.claude.com/docs/en/overview) 2.1.295 or newer.

### 1. Get the program

> [!IMPORTANT]
> **The first real release is still to come.** Version 0.1.0 on npm only holds the name. Until [npm](https://www.npmjs.com/package/agents-universe) shows a higher version, install from the source.

From the source:

```bash
git clone -b dev https://github.com/NeoAnthropocene/agents-universe.git
cd agents-universe
npm ci
npm run build
npm link
```

From npm, after the first release:

```bash
npm install -g agents-universe
```

Both ways give you the command `agents`.

### 2. Add a team

Go to your project folder and type `agents`. A menu opens:

```text
┌  Agents Universe
│
│  This project   nothing installed yet
│  Harness        Claude Code found
│
◆  What do you want to do?
│  ● Set up a team: add a Bundle (36 in 9 departments)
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

A **Bundle** is one team with everything it needs. There are 36 Bundles in 9 departments. Most departments have one Bundle to start with and more to add later.

| Department | Start with | More Bundles for |
| :--- | :--- | :--- |
| Software engineering | `software-engineering` | frontend, backend, mobile, testing, DevOps, AI and machine learning |
| System architecture | `system-architecture` | cloud, data, reliability, cloud costs |
| Product design | `product-design` | design systems, user research and testing |
| Marketing | `growth-marketing` | SEO and content, paid ads, product-led growth, email, film and sound |
| Security | `security-operations` | cloud, applications, compliance |
| Research | `deep-research` | statistics, literature and patents |
| Business | `business-strategy` | finance, market research, legal and operations |
| Organization | `digital-agency` | 3D production |
| Universal | `universal-skills` | `universal-orchestration` finds the right team for you |

`digital-agency` is a full agency in one Bundle: strategy, text, design, code, testing, film and sound. `universal-skills` has no agents, only Skills that help with any work. `full` holds almost everything; most projects do not need it.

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
| `agents update` | Brings your teams up to date with the installed program |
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
| **Kimi** | TBA, after these four |

TBA means "to be announced". There is no date. `agents add` refuses them and writes nothing.

## Is it safe?

**Your files**

- A team goes into the `.claude/` folder of your project. With `-g` it goes into your home folder, for all your projects.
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
- [Changelog](CHANGELOG.md) and [roadmap](ROADMAP.md)

## Contribute

Ideas, bug reports and new Skills are welcome. [Open an issue](https://github.com/NeoAnthropocene/agents-universe/issues), or read [CONTRIBUTING.md](CONTRIBUTING.md) to change something yourself. The reasons behind big decisions are in [docs/adr](docs/adr).

## Thank you

Agents Universe builds on the work of many people who share their Skills and ideas in the open. Each author, project and licence is named in [CREDITS.md](CREDITS.md).

## Licence

[MIT](LICENSE) © NeoAnthropocene and the Agents Universe contributors. Some Skills come from other authors and keep their own licence, which is in the folder of that Skill.
