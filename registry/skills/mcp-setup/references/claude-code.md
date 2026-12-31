# Claude Code: provisioning MCP servers

Reference for the `mcp-setup` skill, for the digital-agency lead. Checked on Claude Code 2.1.291 (Windows 11), 2026-10-06, on 2.1.292, 2026-10-07 (the routes), and on 2.1.358, 2026-12-29 (plugin installs and hosted addresses, headless in an empty project; no sign-in and no plugin tool call), and plugin installs again on 2.1.358, 2026-12-31 (a throwaway home with no account); the older observations are in `host-library/claude/observations/2026-10-06-claude-2.1.291-hardening-h9.md`, `...-h9-retest.md` and `2026-10-07-claude-2.1.292-n1-routes.md`, the command shapes follow the host's own page (`host-library/claude/pages/mcp/mcp.md`). Where something was not run it says so.

## Routes: manual, plugin, connector

Take the first route that exists: what the user already has connected; else the service's own plugin or connector; else its hosted address; else a local server at a pinned version. A tool that works on this computer, and a user who wants a fixed version, get the local server. Playwright and Chrome DevTools stay local and pinned.

The routes give the same service under different names, and a role's `tools:` line names servers, so the route decides who can use the tools (see "Names by route"). "Manual" below is `claude mcp add`, with a hosted address or with a local command.

| Route | Who runs it | The tools are named | After it |
|---|---|---|---|
| **Connected**: the user already has it, as a connector, a plugin or a server | nobody | whatever it is called in the session | find it with `ToolSearch` |
| **Plugin**: `claude plugin install <name>@<marketplace> --scope project` | the lead, after the user's yes | `mcp__plugin_<plugin>_<server>__<tool>` | the user types `/reload-plugins --force` and the running session loads it: no restart (seen with context7, playwright and chrome-devtools-mcp) |
| **Connector**: a claude.ai directory page, authorised in a browser | the user | CLI `mcp__claude_ai_<Name>__<tool>`, desktop app `mcp__<id>__<tool>` | the lead checks with `ToolSearch` |
| **Hosted**: `claude mcp add --scope project --transport http <name> <url>` | the lead after the yes; the user when the command holds a key | `mcp__<name>__<tool>` | a `claude mcp add` server: restart, then sign in from `/mcp` if asked |
| **Manual**: `claude mcp add --scope project` with a local, pinned command | the lead, after the user's yes | `mcp__<name>__<tool>` | a running session never loads it: restart (seen) |

**What a plugin floats and brings.** Remember that a plugin's version is the marketplace's choice, not ours: on 2.1.358 the official marketplace installed firecrawl 2.0.0 (3 Skills, one server, about 230 tokens in every session) while the publisher's repository was at 2.22.0 (21 Skills and 6 commands, read 2026-12-29). So after an install, read `claude plugin details <name>`: it gives the Skills, agents, hooks, servers and the projected token cost (seen on 2.1.358). Tell the user what came.

**A connector is the user's own act: print its directory link**, say what it gives, and check afterwards. Claude Code matches plugins and connectors by address and keeps one of the two (the host docs, `host-library/claude/pages/mcp/mcp.md`; seen on 2.1.358 with Firecrawl: the connector stayed, the plugin's server did not appear, and the tools are `mcp__claude_ai_Firecrawl__*`). So a plugin on top of a connected connector gives no second set of tools.

### `agents connect`

This package has a command that uses the same routes, without the connector: `agents connect <names>` (for example `agents connect context7 figma`). You may offer it: the user runs it in the project folder, reads the exact commands and confirms. Do not run it yourself: in a shell without a terminal, names run without a question. Check first with `agents --help`, and offer it only when `connect` is in the list; else the command is not on this computer: follow the steps below, and download nothing for it.

It runs only Claude Code's own commands and writes no key; a service whose command needs one is only printed. It cannot see a connector, so leave out a service that the user has as one. It writes no `permissions.deny` rule: the rules under "Servers that need a sign-in or a key" are still yours to add after a yes.

### The plugin route, step by step

1. **Search.** `node ${CLAUDE_SKILL_DIR}/scripts/find-plugin.mjs <word>` reads the two plugin catalogs on disk and prints the surfaces, the source and the install command (exit 1: no plugin matches). It changes nothing and needs no network; `claude plugin marketplace update` refreshes the catalogs. Offer the publisher's own plugin only, and check the source line.
2. **Install, after the user's yes:** `claude plugin install <name>@claude-plugins-official --scope project`, or `<name>@anthropic-plugin-directory` for a plugin of the built-in Anthropic Directory (seen with Apify on 2.1.358). No `marketplace add` was needed for either directory. Seen on 2.1.358, 2026-12-31: context7, figma, firecrawl, github and apify installed in project scope; with `--json` the answer is one line with `"outcome":"ok"`, a second install says "already installed", and an unknown name fails with exit 1. The install writes `enabledPlugins` into `.claude/settings.json` and a record in the user's plugin folder. The settings file is shared with the team, and a plugin that is enabled there but not installed for this project reports an error and does not load. If the user changes their mind after a manual install, remove the entries you added (`claude mcp remove <name> --scope project`) before the plugin install, so that the names do not double up: `/reload-plugins` does not load a server that `claude mcp add` added (seen: "0 plugin MCP servers"). On an older version without the built-in directory, Apify is `claude plugin marketplace add apify/apify-claude-code-plugin --scope project`, then `claude plugin install apify@apify --scope project` (not run).
3. **Ask for the reload.** Say: "type `/reload-plugins --force`", because only the user can type a slash command. The command warns and skips when the reload would change which MCP tools are loaded and invalidate the prompt cache (the host docs), so ask for `--force`. Seen on 2.1.291 in a session with no model turn yet: the plain command loaded the server, and `--force` changed nothing. Seen on 2.1.292 in a session with model turns: `/reload-plugins --force` loaded two plugin MCP servers (playwright and chrome-devtools-mcp), the lead found their tools with `ToolSearch`, and the team used them in the same session; the plain command was not tried there.
4. **Check.** Then check with `ToolSearch` and report what it lists. A server that needs authentication has no tools until the user signs in from `/mcp`: name that step, and never ask for a token. "connected" is not the check: seen on 2.1.358, the context7 and firecrawl plugin servers showed "needs-auth", and apify showed "connected" with no tools. `ToolSearch` must return the service's tools. If the status is unclear, have the user check the named server in `/mcp` as in **Check an install**. A plugin that ships no MCP server gives skills, not tools.
5. **If the server does not load,** use the restart message below: the plugin is stored in the user's plugin folder and the project settings, so a new session loads it.

## Per integration

Plugins checked on 2026-10-07 against the official marketplace and the plugins' own manifests; firecrawl and apify again on 2026-12-29. Local versions are pins. "Seen" means run.

| Integration | Plugin | Connector | Hosted address | Local (pinned) |
|---|---|---|---|---|
| github | `github@claude-plugins-official`, server `plugin:github:github`; it reads `GITHUB_PERSONAL_ACCESS_TOKEN` from the user's own environment, which the lead never sets or asks for | none | `https://api.githubcopilot.com/mcp/`, with a token the user supplies in `--scope local` | the publisher's Docker image `ghcr.io/github/github-mcp-server`, at a release tag the user picks (no tag was checked, not run) |
| firecrawl | `firecrawl@claude-plugins-official`, server `firecrawl` at `https://mcp.firecrawl.dev/v2/mcp-search`; installed 2.0.0 (seen on 2.1.358); needs a sign-in | `claude.ai/directory/firecrawl`; in the CLI the tools are `mcp__claude_ai_Firecrawl__*` (seen) | `https://mcp.firecrawl.dev/v2/mcp-oauth` (browser sign-in, Firecrawl's docs) | `firecrawl-mcp@3.43.1` with `FIRECRAWL_API_KEY`, which the user runs (`--scope local`); read what that section switches off |
| apify | `apify@anthropic-plugin-directory` (1.0.4, Apify, Apache-2.0, github.com/apify/apify-claude-code-plugin): one server, 5 Skills, 1 agent `apify`, no hooks, about 810 tokens (seen on 2.1.358); needs a sign-in | none | `https://mcp.apify.com`, sign-in by OAuth | `@apify/actors-mcp-server@0.25.0` with `APIFY_TOKEN`, which the user sets (not run) |
| context7 | `context7@claude-plugins-official`, server `plugin:context7:context7` (seen); needs authentication | `claude.ai/directory/context7` | `https://mcp.context7.com/mcp`, answers without a key (seen on 2.1.358) | `@upstash/context7-mcp@4.9.2`, no key |
| playwright | `playwright@claude-plugins-official`; it runs `@playwright/mcp@latest`, not pinned | none | none | **default:** `@playwright/mcp@0.0.83`, Chrome installed, no key |
| chrome-devtools-mcp | `chrome-devtools-mcp@claude-plugins-official`, server `plugin:chrome-devtools-mcp:chrome-devtools`; it pins 1.9.0 (read at its commit) | none | none | **default:** `chrome-devtools-mcp@1.10.1`, Chrome installed, no key |
| figma | `figma@claude-plugins-official`, the hosted server | `claude.ai/directory/figma` | `https://mcp.figma.com/mcp`; whether Figma admits clients outside its catalog is not confirmed (its guide, `figma/mcp-server-guide`, read 2026-12-29, says other tools with Streamable HTTP can connect) | `ai-figma-mcp@1.0.8` with `FIGMA_ACCESS_TOKEN`, a community package, which the user runs (`--scope local`) |
| comfyui | `comfy-cloud@comfy-skills`, Comfy's marketplace (cloud only; its `comfy-local` is not our route) | the link in [comfy-cloud.md](comfy-cloud.md), cloud | `https://cloud.comfy.org/mcp`, cloud, needs a subscription to generate | `comfy-mcp` with `comfy-cli`, the line in the Comfy section below |
| markitdown | no plugin in the official marketplace | none | none | `markitdown-mcp@0.0.1a7`, needs `uv` |
| stitch | no plugin | the user adds it in the app's connector settings; no public name was checked | `https://stitch.googleapis.com/mcp` with a key, which the user runs (`--scope local`) | none |

A run of an Apify Actor can use the user's Apify credits: ask before a run.

## Names by route

- **Manual:** `mcp__<name>__<tool>`; the server keeps the name given to `claude mcp add` (seen in every run of this plan).
- **Plugin:** the server is `plugin:<plugin>:<server>` (seen: `plugin:context7:context7` in `/mcp`), and its tools are `mcp__plugin_<plugin>_<server>__<tool>` (the host docs, `host-library/claude/pages/mcp/mcp.md`; seen on 2.1.292: `mcp__plugin_playwright_playwright__browser_navigate` and `mcp__plugin_chrome-devtools-mcp_chrome-devtools__list_console_messages`; the context7 server lists no tool until the user authenticates).
- **Connector:** in the CLI `mcp__claude_ai_<Name>__<tool>`, the display name's spaces turned into `_` (seen in earlier CLI sessions: Firecrawl, Vercel, Supabase, Claude Docs, Google Calendar, Gmail; on 2026-10-07 the CLI listed no claude.ai connector until the user ran `/login`, and after it Firecrawl's tools appeared in `ToolSearch`); in the desktop app's Code tab `mcp__<id>__<tool>`, with an id that belongs to the user's own set-up (seen on 2026-12-22: for most connectors it is not the id of the public listing). Never copy such an id from another computer or a document; read it in the tools of the user's own session.

A grant in a role's `tools:` line names one server. The digital-agency roles and the lead name the manual form of each of their servers, the plugin form of each that has a plugin MCP server (github, playwright, context7, figma, chrome-devtools-mcp, firecrawl, apify), and Firecrawl's CLI connector form. They do not name the desktop app's ids, and no other connector name was seen: a connector connected there, or in the CLI under another name, is reachable by the lead, which sees every connected server (ADR 0112), and by the media-making specialists (ADR 0155), which have no `tools:` line either. Any other specialist asks its lead with a `use-server` request. A server that failed to connect or waits for approval does not show in the tools; the user looks in `/mcp`.

## Add a server

```bash
claude mcp add --scope project <name> -- <command> [args...]
```

- `--scope project` writes `.mcp.json` in the working folder. The user approves it at the next start. This is the only scope the lead runs. `--scope local` (the default) stores the server in `~/.claude.json` under this folder's path, private to the user; `--scope user` stores it for every folder. Both change the user's account file, so the lead never runs them.
- Claude's own options (`--scope`, `--env`, `--transport`, `--header`) go before the name; everything after `--` is the server's command. Without the `--`, flags such as `-y` are read as Claude's own and the server does not start.
- A remote server: `claude mcp add --scope project --transport http <name> <url>`.
- A name that the file already holds fails with exit 1, "already exists in .mcp.json".
- Undo: `claude mcp remove <name> --scope project`.

## Servers that need no account or key

Context7's hosted address needs no key: `claude mcp add --scope project --transport http context7 https://mcp.context7.com/mcp` (the address was seen to answer and list `resolve-library-id` and `query-docs` on 2026-12-29; this line was not run). The local commands below are the route for playwright, chrome-devtools-mcp and markitdown, and for a user who wants a fixed version of context7. The lead may run these after the user's yes, with the command given here and no other: a package chosen from memory is not this table. Name the package, its version, its source and what it downloads when you ask.

Versions pinned on 2026-10-06, so that an install is the same tomorrow. Refresh a pin with `npm view <package> version` (for markitdown-mcp, the page of the package on PyPI), after checking that the server still connects, and change this table. Seen working on 2.1.291: context7 4.1.1, `@playwright/mcp` 0.0.83, chrome-devtools-mcp 1.10.1 and markitdown-mcp 0.0.1a7 (H6 and the H9 retest). context7 moved to 4.9.2 on 2026-12-29 and was seen working on 2.1.358, without a key. Do not move it to 4.9.9 or newer without the user's yes: from there on it also sends the conversation id of the client to Context7.

| Server | Command | Needs | Downloads |
|---|---|---|---|
| context7 | `claude mcp add --scope project context7 -- npx -y @upstash/context7-mcp@4.9.2` | Node | the npm package |
| playwright | `claude mcp add --scope project playwright -- npx -y @playwright/mcp@0.0.83` | Node and Chrome installed | the npm package; no browser download |
| chrome-devtools-mcp | `claude mcp add --scope project chrome-devtools-mcp -- npx -y chrome-devtools-mcp@1.10.1` | Node and Chrome installed | the npm package (about 14 MB unpacked) |
| markitdown | `claude mcp add --scope project markitdown -- uvx markitdown-mcp@0.0.1a7` | `uv` | 81 Python packages, about 118 MB of wheels, on the first run |

**Playwright.** `@playwright/mcp` uses the installed Chrome (its `--browser` option takes chrome, firefox, webkit or msedge). In the H9 retest the team drove the browser with `mcp__playwright__browser_*` tools and no browser download appeared: no new build in the Playwright cache, only a profile folder for the server. If Chrome is not installed, say so and ask before anything is downloaded.

**The community server `@executeautomation/playwright-mcp-server` is retired (2026-12-25): do not set it up.** Its last release is of December 2025, it brings packages with known high advisories, and no fix exists. If a project already has it, say so and recommend the official server above; the user decides.

## The local Comfy MCP (`comfy-mcp`)

Offered unasked only when the System Specs sheet has `comfyui.status` `found`, also once the user picks a ComfyUI route in `creative-tech-triage`, and whenever the user asks for ComfyUI by name; the body is `references/comfy-local.md`, which also holds the Codex, Antigravity, Cursor and Claude Desktop Chat forms. Comfy Cloud is [comfy-cloud.md](comfy-cloud.md). Needs `uv`, an existing ComfyUI and, for execution, a running one (started by the user). No key, token or account.

**Not the `comfy-local` plugin:** Comfy's own plugin (0.1.0, read at commit `919ca17d`) starts `comfy-mcp>=0.11,<0.12`, an older server without `comfy-cli` (so `comfy` must be on PATH), with no telemetry opt-out and nothing denied. This is the exception to "plugin first".

On 2026-12-12 Team SCOUT piloted `comfy-mcp` 0.11.0 with `comfy-cli` 1.26.0 through a plain MCP client and Codex. Claude Code itself was not run. A second pilot with `comfy-cli` 1.29.0 used a plain MCP client to list 41 tools, confirm the `COMFY_PROJECT` workspace, run a cached Z-Image Turbo API workflow, and copy its output.

With `comfy-mcp` 0.12.0 and `comfy-cli` 1.29.0, a plain MCP client listed 43 tools, ran a fresh Z-Image Turbo workflow with a new seed in 3.2 s and copied the 1,054,056-byte image.

The server follows the latest release by the maintainer's decision (ADR 0090). The two tools added in 0.12.0 are read-only. `check_template` checks for required models. `workflow_models` requires `comfy-cli` 1.31.0 or newer, so the pinned 1.33.0 has it; an older CLI answers `No such command 'models'`. The move to 1.33.0 on 2026-12-24 was checked with a plain MCP client and a stand-in server, without a generation. Its suggested `download_model` calls stay denied.

On 2026-12-29 (2.1.358), 0.14.0 was registered with the line below and a headless session showed it connected with 44 tools. A plain MCP client then made a Z-Image Turbo picture with 0.14.0 on a running ComfyUI 0.49.0 in 7.9 seconds.

| Step | Command | Who runs it |
|---|---|---|
| 1 | `uvx --from comfy-mcp==0.14.0 --with comfy-cli==1.33.0 comfy --version` | the lead, after one yes that names both packages, their versions and PyPI as the source; telemetry variables set |
| 2 | `claude mcp add --scope project comfy-mcp --env DO_NOT_TRACK=1 --env COMFY_NO_TELEMETRY=1 -- uvx --from comfy-mcp==0.14.0 --with comfy-cli==1.33.0 comfy-mcp` | the lead, after the same yes |
| 3 | the eight `permissions.deny` rules of the card (`mcp__comfy-mcp__download_model`, `mcp__comfy-mcp__install_comfyui` and the rest) in the project's `.claude/settings.json` | the lead, merged into the file with the user's own rules kept |

## The Blender Lab MCP (opt-in)

Offered only when the user asks to connect Blender, never by default and never by the 3D designer; the body is `references/blender-lab.md`. The lead first says Blender's own warning (it "will execute LLM generated code in Blender without any guards": a machine without sensitive data, ideally a virtual machine). No key, token or account. Not run here: read 2026-12-29 from projects.blender.org.

| Step | What | Who does it |
|---|---|---|
| 1 | The pinned release `v1.0.3` from https://projects.blender.org/lab/blender_mcp/releases: the `.mcpb` bundle, or the add-on plus the `blender-mcp` server (Claude Desktop users add the "Blender" connector in the app instead) | the user downloads and installs it; the add-on is enabled inside Blender by the user |
| 2 | `claude mcp add --scope project blender -- <the exact command line of the user's installed blender-mcp>` | the lead, only after the user gives that exact command line and says yes; no command is guessed |

## Servers that need a sign-in or a key

**A hosted address with a browser sign-in** holds no secret, so the lead may run it after the yes (project scope), and the user signs in from `/mcp` after the restart. Documented by each service, not run here:

```bash
claude mcp add --scope project --transport http firecrawl https://mcp.firecrawl.dev/v2/mcp-oauth
claude mcp add --scope project --transport http apify https://mcp.apify.com
claude mcp add --scope project --transport http figma https://mcp.figma.com/mcp
```

**A key or a token.** The lead never runs these and never asks for the value in the chat. It prints the command with the placeholder for the user to run in their own terminal. They use `--scope local`, so the key stays in the user's own file and not in a `.mcp.json` that is shared with the team. Not run here: github, firecrawl, stitch and figma.

```bash
claude mcp add --scope local --transport http github https://api.githubcopilot.com/mcp/ --header "Authorization: Bearer <your-token>"
claude mcp add --scope local firecrawl --env FIRECRAWL_API_KEY=<your-api-key> --env FIRECRAWL_MCP_LIBRARY_SKILLS=false -- npx -y firecrawl-mcp@3.43.1
claude mcp add --scope local --transport http stitch https://stitch.googleapis.com/mcp --header "X-Goog-Api-Key: <your-key>"
claude mcp add --scope local figma --env FIGMA_ACCESS_TOKEN=<your-token> -- npx -y ai-figma-mcp@1.0.8
```

**Firecrawl: one switch and two rules.** The command sets `FIRECRAWL_MCP_LIBRARY_SKILLS=false`, because otherwise a tool, `firecrawl_save_skill`, can overwrite or disable the saved instructions of a team.

After the user's yes, the lead adds the `permissions.deny` rules `mcp__firecrawl__people_company_search` and `mcp__firecrawl__people_company_enrich` to the project's `.claude/settings.json`, merged into the file with the user's own rules kept, because both spend credits though they are marked read-only, and enrich has no cap when `max_credits` is left out. A user who wants people searches leaves these two rules out. `jobs_search` also spends credits and is marked read-only; it is not denied by these rules, and it stops at 200 credits a call when `max_credits` is left out (package README of 3.43.1).

The hosted address above is not pinned, so its tool set can change without a review. The server has the same name, so the rules apply if its tools have the same names; that was not checked on the hosted address. For the hosted server add `mcp__firecrawl__firecrawl_save_skill` as a third rule, because the environment switch belongs to the local package only. The plugin and the connector name the tools differently ([Names by route](#names-by-route)), so these rules do not cover them.

Read on 2026-12-29 and not run with a key. Still open in the packages that 3.43.1 brings are three known advisories: one in `zod` and two in `axios`.

`@modelcontextprotocol/server-github` is deprecated and archived on npm ("Archived and unmaintained", read 2026-12-29): do not set it up. GitHub's remote server above is the one the host's own page uses (`host-library/claude/pages/mcp/mcp.md`, "Connect to GitHub for code reviews"). Stitch is an HTTP server. Its header `X-Goog-Api-Key` is the one in the README of `google-labs-code/stitch-skills` (read 2026-12-29 through Context7); it was not run.

## Photographic images: the optional `image-gen` server

An optional extra for the creative designer, never part of the required list: the bundles that hold her list it as an optional extra, so the doctor and the install gate leave it out, and the Antigravity sync does not write it (Antigravity has its own `generate_image` tool). It gives her one tool, `mcp__image-gen__generate_image`, which makes an image with the models of Google (Gemini, the default), OpenAI or BytePlus (Seedream), from the user's own keys, and saves it in the project. Offer it only when a plan holds photograph-like assets that nobody supplied and the user wants them generated. Once it is connected, the designer follows two skills: `image-creation` (whether to generate, the look, the record) and `image-generation` (the rules, the provider, the call).

The server must be named `image-gen`: the role's grant names it, and any other name leaves her without the tool. The lead never runs it and never asks for a key in the chat. In CLI and VS Code, it asks which provider keys the user has, prints this command, after a `cd` into the project folder, with the placeholders of those providers, and the user runs it in their own terminal. For Desktop Code image setup, use the dedicated subsection below. The base command is for Gemini, with a key from `aistudio.google.com/apikey` in a Google project that has billing:

```bash
cd <absolute path of the project>
claude mcp add --scope local image-gen --env GEMINI_API_KEY=<your-ai-studio-key> --env IMAGE_PROVIDER=gemini --env SKIP_PROMPT_ENHANCEMENT=true --env IMAGE_OUTPUT_DIR=<absolute path of the project>/assets/generated -- npx -y mcp-image@0.20.1
```

To wire another provider, add one `--env` pair for each other provider the user has a key for, before the `--`:

| Provider | Pair to add | Where the user gets the key, and what the account needs |
|---|---|---|
| OpenAI | `--env OPENAI_API_KEY=<your-openai-key>` | `platform.openai.com/api-keys`; billing; the GPT Image models may need organization verification at OpenAI |
| BytePlus Seedream | `--env ARK_API_KEY=<your-byteplus-ark-key>` | `console.byteplus.com`, ModelArk, an API key made in the AP region (ap-southeast-1); billing |

Set `IMAGE_PROVIDER` to the provider used when a call names none: `gemini` (stated in the base command), `openai` or `seedream`. A user with no Gemini key leaves out the Gemini pair and sets `IMAGE_PROVIDER` to the provider they have. A call that names a provider without its key fails with a message that asks for that key and a restart: that is the lead's to fix with this section, never the designer's.

**One other provider only.** A user who has the key of one other provider and none of Gemini prints one of these two commands instead of the Gemini one (that provider's key pair, its own `IMAGE_PROVIDER`, and nothing of another provider):

```bash
cd <absolute path of the project>
claude mcp add --scope local image-gen --env OPENAI_API_KEY=<your-openai-key> --env IMAGE_PROVIDER=openai --env SKIP_PROMPT_ENHANCEMENT=true --env IMAGE_OUTPUT_DIR=<absolute path of the project>/assets/generated -- npx -y mcp-image@0.20.1
```

```bash
cd <absolute path of the project>
claude mcp add --scope local image-gen --env ARK_API_KEY=<your-byteplus-ark-key> --env IMAGE_PROVIDER=seedream --env SKIP_PROMPT_ENHANCEMENT=true --env IMAGE_OUTPUT_DIR=<absolute path of the project>/assets/generated -- npx -y mcp-image@0.20.1
```

Both shapes were started and called on 2026-10-13 with a made-up key, with version 0.18.0 (not repeated with 0.20.1, whose configuration code is unchanged): the server reached the provider and the provider answered 401; a call that names a provider whose key is not set is refused with "not configured", a request for that key and a restart; with the three keys on one server the provider named in a call answers, and a call that names none goes to `IMAGE_PROVIDER`. So the key variable and `IMAGE_PROVIDER` are read as written. **No image was made with OpenAI or Seedream**, because nobody on the project holds their keys: the first image is the real test, and it is on the ROADMAP (`host-library/claude/observations/2026-10-13-mcp-image-0.18.0-provider-wiring-smoke.md`).

`--scope local` keeps the keys in the user's own file and the server out of the `.mcp.json` that is shared with the team. Write the path in the form of the user's shell (`C:\work\petpal\assets\generated` in PowerShell, `C:/work/petpal/assets/generated` in Git Bash).

**Run it in the project folder.** A `--scope local` server belongs to the folder it is added from: Claude Code keeps it in the user's own `~/.claude.json`, under that folder's entry, and a session loads the servers of the folder it was started in. A terminal opens in the home folder, so every printed block starts with `cd <absolute path of the project>`, the folder the team is started in (observed on 2.1.296, Sitting X, 2026-10-13: the command was first run in the home folder, and the session started in the project had no `image-gen`; after a `cd` into the project and a second run, `image-gen` showed Connected there). Ask the user to check `image-gen` in `/mcp` and expect Connected. If they prefer a terminal, the user can run `claude mcp list` from that folder themselves. Warn them that the output can hold credentials of other servers. Ask for only the status of the named server. A command run in the wrong folder leaves the key in that folder's entry until the user removes it there with `claude mcp remove image-gen --scope local`. In `cmd.exe` the `cd` needs `/d` to change drive; PowerShell and Git Bash do not.

| Setting | Why |
|---|---|
| `GEMINI_API_KEY`, `OPENAI_API_KEY`, `ARK_API_KEY` | The user's own keys, one for each provider they chose. Each account is billed per image |
| `IMAGE_PROVIDER=gemini` | The provider used when a call names none, stated so that the route is in the command |
| `SKIP_PROMPT_ENHANCEMENT=true` | The server would otherwise rewrite the designer's prompt with a second model call. Off, the prompt she writes is the prompt that is sent and recorded, and an image costs one call (Seedream still optimises the prompt on BytePlus's side) |
| `IMAGE_OUTPUT_DIR` | Absolute, and inside the project. The designer holds no shell and cannot move a file, so the picture has to land where the design can use it. The server creates the folder and overwrites a file of the same name |

**Why this version.** `mcp-image@0.20.1` was published 2026-12-09. The maintainer moved the pin to it on 2026-12-29, 20 days after its release, for the security updates of its packages (0.18.2 updates the Gemini, MCP and OpenAI SDKs and their packages for known vulnerabilities, and 0.20.1 updates `ws` and `cross-spawn` after security advisories); the 139 packages of a fresh install showed no advisory at osv.dev that day. The pin before was 0.18.0, taken when the maintainer asked for the `latest` tag on 2026-10-09. It is pinned to the number and not to the floating tag, so that a later release cannot run with the user's keys before anyone has read it. MIT, one publisher, no install script, no npm provenance attestation. It asks for Node 22.23.4 or later in 22, 24.22.1 or later in 24, or 26.12.1 and later. Three dependencies (`@google/genai`, `openai`, `@modelcontextprotocol/sdk`), the same three as before, as ranges that `npx` resolves on the day. Read, not run: the difference of its `dist` to 0.18.0 (new model ids, the options `transparentBackground` and `category`, a new text for prompt enhancement; no subprocess, no `eval`, no new address). It reaches Google and OpenAI through their SDKs and BytePlus with one `fetch` (`ark.ap-southeast.bytepluses.com`); it reads a file only when a call names input images (`inputImagePaths`: PNG, JPEG or WebP, at most 10 MiB each), which go to the provider; it writes one image per call into `IMAGE_OUTPUT_DIR`. **It has no check that the path is inside the project**: it resolves links and asks for an absolute path, an image extension and a regular file, and nothing more, so the rule for input files is the skill `image-generation`'s (`references/input-images-and-paths.md`). Its command line has a `skills install` that copies a skill folder; the server never runs it and nothing here uses it. Run on 2026-12-29 (Node 24.24.0, Linux, installed with `--ignore-scripts`): one Gemini image, `fast`, 1K, 1:1, from `gemini-nano-banana-3`, 1024 x 1024, in 5.3 seconds; asked for `.png`, it came back and was saved as `.jpg`. Not run here: OpenAI, Seedream, reference images, a transparent background, 2K and 4K. Refresh the pin as for the others: `npm view mcp-image version time`, read what changed, then change this section and its test together.

**Cost.** Image models have no free tier at any of the three providers: each account needs billing, and each call is charged. Gemini costs about $0.03 to $0.11 an image depending on the size: `fast`, `balanced` and `quality` call one model at one price per image, and text and thinking output is billed by token on top. Seedream costs $0.045 or $0.09, and OpenAI is billed by token with no published price per image (its first image is a probe). The dated table and the arithmetic are in the `image-generation` skill (`references/providers.md`). Suggest a budget alert on each account.

**Check.** Have the user check image-gen in this client's `/mcp` UI and report only the connection status. For a terminal check, follow the warning above. Never run `claude mcp get`, read credential-bearing MCP configuration or dump environment variables for this server; redacting afterwards still leaves the key in your context and the transcript. After the restart below, `ToolSearch` lists `mcp__image-gen__generate_image` for a role whose `tools` names it: the lead holds it so that the designer's pool has it (a teammate gets the MCP tools of the main conversation, `host-library/claude/pages/agent/sub-agents.md`, "Available tools"; observed on 2.1.296, Sitting T: a lead that did not hold it listed nothing however often the user restarted, and the designer found nothing either). A role that does not hold it never lists it, whatever `claude mcp list` says. A `--scope local` server needs no approval. A project-scoped server waits for approval (below). Report what was seen. A running session does not load a server added after it started.

**Undo.** `claude mcp remove image-gen --scope local`, and revoke the keys at their providers when they are no longer wanted.

### Desktop Code image setup

Accepted by the maintainer on 2026-10-14, including the shared Local environment scope. Live verification of this new route is pending; the completed Desktop test used terminal registration. This route prepares a **credential-free project definition** through `/mcp-setup`; the user enters keys directly in Desktop's UI. It is an image-server exception to the terminal credential route above, not permission to read or write secret values.

1. Confirm **Desktop Code**, Local mode, the actual folder and selected providers (`gemini`, `openai`, `seedream`). If already supplied, use those choices without asking again. Ask only for missing choices. Explain that the Local environment editor stores variables encrypted on this machine and supplies **all local sessions and preview servers**; honor an acceptance already given in the conversation.
2. Read the bundled `assets/claude-desktop-image-gen.mcp.template.json`. It holds references for all three providers. **Remove every key mapping for an unselected provider** and set `IMAGE_PROVIDER` to the user's default among the selected providers. Do not keep an unset reference as an optional key: Claude Code may pass the literal `${VAR}` string to the server. Keep `image-gen`, `npx -y mcp-image@0.20.1` and `SKIP_PROMPT_ENHANCEMENT=true`. Replace the output placeholder with this project's absolute `assets/generated` path, escaping JSON backslashes or using forward slashes.
3. With the user's setup request, write `.mcp.json` only when absent or known credential-free, preserving existing entries. If an existing configuration may hold credentials, **provide a separate template for the user to merge privately**; do not read or overwrite it. Do not change `~/.claude.json`, Chat configuration or any environment value. A same-name Chat or user-scope definition can win in Desktop: have the user confirm the selected definition/output folder; stop on a collision.
4. Tell the user to open the environment dropdown, hover over **Local**, click its gear, and add only the selected rows below. The user types the values in that editor, never in chat or in a shared MCP file. A user who set them up before the rename has them as `AGENTS_UNITED_…`: map those names instead of asking for the keys again. Do not request screenshots, raw configuration or environment output containing keys.

| Provider | Holder in Desktop's Local editor | Reference mapped to the server |
| --- | --- | --- |
| Gemini | `AGENTS_UNIVERSE_GEMINI_API_KEY` | `GEMINI_API_KEY` |
| OpenAI | `AGENTS_UNIVERSE_OPENAI_API_KEY` | `OPENAI_API_KEY` |
| BytePlus Seedream | `AGENTS_UNIVERSE_ARK_API_KEY` | `ARK_API_KEY` |

The pinned image server calls the third provider **Seedream** (`seedream`), not Seedance. Holders are variable names, never credential values. A user with OpenAI alone gets only its key mapping and `IMAGE_PROVIDER=openai`; likewise for Seedream. With all three selected, retain all three mappings and the chosen default.

5. Start a fresh **Code conversation in the same folder** with the intended native agent; explain that this project-scoped definition may need server approval. Do not send the user to a terminal to restart this GUI flow. Check `mcp__image-gen__generate_image` with `ToolSearch` and the user's selected-server status. Setup makes no provider call and does not establish valid billing or credentials; generation needs its separate go-ahead. Coordinated-team support is not established by this setup.
6. To undo, remove only the project entry this flow added (or provide a private removal patch if the file's safety is unknown), preserving other servers. Removing its definition does not delete the shared Local-editor holders; the user removes those in the UI when they no longer want them available to local sessions.

Sources: [Desktop skills](https://code.claude.com/docs/en/desktop#use-skills), [Local environment editor](https://code.claude.com/docs/en/desktop#local-sessions), [Desktop precedence](https://code.claude.com/docs/en/desktop#shared-configuration), [project variable expansion](https://code.claude.com/docs/en/mcp#environment-variable-expansion-in-mcpjson); pinned snapshots are in `host-library/claude/pages/mcp/`. OpenAI and Seedream image generation remain unverified with real credentials; the existing made-up-key wiring observation above is unchanged.

## Check an install

- Run `claude mcp get <name>` only for the server you just installed and only when it needs no credential. Its command and arguments must contain no secrets.
- In the session, `ToolSearch` lists a server's tools as `mcp__<name>__<tool>`, for a role whose `tools` names the server or the tool (a role never lists tools outside its own `tools`, and a teammate gets only what the lead holds). A role can use only the tools it sees there.
- If `ToolSearch` cannot tell the status, ask the user to check the named server in `/mcp`. If they prefer a terminal, the user can run `claude mcp list` themselves. Warn them that the output can hold credentials of other servers. Ask for only the status of the named server. It can be Connected, Failed or **Pending approval** if the user has yet to approve a project-scoped server.
- Credentialed servers use the user's `/mcp` connection status and the session's `ToolSearch`. Do not run `claude mcp get`, read MCP configuration or inspect environment values for them.
- The lead reports what it saw, not what it expects.

## What a running session sees (observed on 2.1.291)

This section is about a project-scoped server (`.mcp.json`); a `--scope local` server, such as the image server, has no approval step. A session that is already running does not list a server that `claude mcp add` added after it started (a plugin's server is the exception: see the plugin route above): `/mcp` does not list it, and `/mcp reconnect playwright` answers `MCP server "playwright" not found`. The user may see Pending approval in another terminal. The way in is a restart: after `/exit` and `claude --continue`, Claude Code asks **New MCP server found in this project: playwright** with three choices, "Use this MCP server", "Use this and all future MCP servers in this project" and "Continue without using this MCP server"; after the first, `/mcp` shows the server under Project MCPs. `/mcp reconnect <name>` is for a server that is loaded and failed.

A resume does not restore in-process teammates, so the team starts only after the restart.

## The restart message

The lead gives the user the command, what to expect, and a starting prompt (the accepted plan in at most 25 lines, the servers just installed, "check them with `ToolSearch`, recreate the task list, then spawn the team"). In the H9 retest the user ran `agents start digital-agency --host claude`: a new session on the lead's pinned model (Opus, medium effort), whose first message was the pasted starting prompt, and the lead re-checked the servers and ran the team.

PowerShell:

```powershell
$env:CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS='1'; $env:CLAUDE_CODE_ENABLE_TODO_TOOLS='1'
claude --continue --agent orchestrator-digital-agency
```

A POSIX shell:

```bash
export CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS=1 CLAUDE_CODE_ENABLE_TODO_TOOLS=1
claude --continue --agent orchestrator-digital-agency
```

A bare `claude --continue` keeps the session and the agent (seen on 2.1.292: the same session id, and the agent setting written again after the resume) but not the model: the first start had `--model sonnet` and the resumed session ran on Opus, which is both this account's default and the agent's pinned model, so the record cannot say which. Add the `--model` and `--effort` the session ran on to keep them (`claude --continue --agent orchestrator-digital-agency --model sonnet --effort low` was accepted as written and kept the session on 2026-10-06). The two team variables are the shell's, not the session's: set them before `claude --continue`; the lead checks them with `echo` before it spawns. The starting prompt makes the restart work either way, because it carries the plan. Unverified: the desktop app. There, start a new session in the same folder, approve the server when asked, and paste the starting prompt.

## Where this runs

**GUI scope check, 2026-10-14.** [VS Code](https://code.claude.com/docs/en/vs-code#connect-to-external-tools-with-mcp) uses the same MCP configuration as the CLI; start a new conversation after setup. The [Desktop documentation](https://code.claude.com/docs/en/desktop#shared-configuration) also describes importing Chat servers into local Code sessions, with a same-name Chat definition winning. Have the user confirm the client, actual working folder, selected image-gen definition and output directory in the UI, reporting only non-secret status and paths. If a same-name Chat server overrides this project's setup, stop before generation and report it; do not change another configuration or read credential files. Each installed GUI client remains unverified live until tested. Desktop Code does not support coordinated agent teams according to these docs; image/MCP access there does not establish CLI team parity.

- **The CLI** (Claude Code 2.1.291 and 2.1.292, and 2.1.358, Windows 11): everything above that says "seen" was run there. The installs of 2026-12-31 were not run on Windows.
- **The desktop app's Code tab** runs the same engine and reads `.mcp.json` and `~/.claude.json`. Its connectors carry ids of the user's own set-up in their tool names, and the host docs say `/reload-plugins` there runs only on input typed into the session and does not apply plugin MCP server changes: use the manual route and a new session, as in the restart message above. Not verified.
- **The VS Code extension** runs the same engine; what it shows for connectors and plugins is not in the host library, and it was not run: not verified.

## Windows

`npx` and `uvx` ran as written on 2.1.291, with no wrapper. If a server fails with "Connection closed", a possible cause on native Windows is that `npx` is a `.cmd` file, and a workaround people use is `cmd /c npx` in place of `npx` (`claude mcp add --scope project <name> -- cmd /c npx -y <package>`). That form is not in the host library snapshot (its changelog only mentions a removed "Windows requires cmd /c wrapper" warning), it was not needed here, and it is not verified.
