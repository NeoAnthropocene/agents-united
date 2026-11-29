# Tested pins: one list of everything users download, and an agent-factory routine that follows new releases

Thread "Research local image models for triage", 2026-11-29. This answers open question 6 of the image report. Research only: nothing was installed, run or committed.
Repo state read: `dev` @ 55bbb70 (fresh fetch, unchanged).

**Your decision (2026-11-29):**
- Keep one test list of every pinned library we tell users to download (sd.cpp, audio.cpp, `mcp-image@0.18.0`, and so on).
- The agent factory checks each new upstream release. It collects regression evidence from the upstream repo itself (we don't run anything each time), runs security controls and routine check-ups, and pins the new release when the workflow runs.
- Write a plan for building this.

**Your follow-up decisions (2026-11-29, 13:47):**
- **One shared list.**
- **A maintainer opens each bump pull request, using the `agent-factory` Bundle.**
- **The orchestrator holds a new workflow that checks every repo we suggest to users.** The orchestrator is `orchestrator-agent-factory`, and the workflow is `workflow-follow-pins` (section 4).

**Your shared-rule update (2026-11-29, 13:19):**
- **timm joins the allowed download owners** (now leejet, city96, unsloth, QuantStack, Comfy-Org, timm). First use: the 3D helper model that trellis.cpp needs, instead of Meta's hand-approved gated download.
- **uv is the package manager for every Python tool** we tell users to install. List entries of kind `pypi` record the uv command (`uv tool install <name>==<version>`, or `uvx <name>==<version>` for one-off runs), never pip. `workflow-follow-pins` flags any Skill text that still says `pip install`.

---

## 1. The short answer

Three parts:

1. **A tested-pins list** (`registry/tested-pins.json`, plus a generated Markdown view). Every external thing a Skill tells a user to download gets one entry: runtime binaries, npm and PyPI packages, model files, and the remote services we cannot pin. Each entry holds:
   - the exact version and its SHA-256;
   - the licence;
   - which Skill references use it;
   - when and how it was checked;
   - the next review date.
2. **A repo test** that keeps Skills and the list in step. Every pinned string in `registry/skills/**` must have a list entry, and every list entry must still be used. A Skill can then never point users at a version nobody checked.
3. **A new workflow, `workflow-follow-pins`, held by `orchestrator-agent-factory`.** It covers every repo in the list: runtimes, packages, model repos, outside Skills and remote services. For each entry it:
   - finds newer releases;
   - collects regression evidence from upstream (CI result, changelog, changed flags, new bug reports);
   - runs the security controls (licence, maintainers, provenance, install scripts, new hosts, advisories, hashes);
   - decides keep, bump or hold, and for each bump prepares the change: the list entry, the Skill references and their tests, changed together.

   The maintainer then opens the pull request from the same `agent-factory` session, and a person merges it. The workflow never merges, never publishes, and never runs a download on our side.

This copies a rule the repo already has. `mcp-setup/references/claude-code.md` pins `mcp-image@0.18.0` with a "Why this version" paragraph and a manual review: what changed, a scan for subprocess, eval, network and file use, and the dependencies. It ends with "Refresh the pin as for the others ... then change this section and its test together" (VERIFIED). The plan turns that one-off review into a listed, scheduled and checked routine for every pin.

---

## 2. What is pinned today, or will be soon

| Kind | Item | Pin | Where it is used | Source |
|---|---|---|---|---|
| npm (MCP server) | `mcp-image` | 0.18.0 | `mcp-setup`, `image-generation` | VERIFIED, repo |
| npm | `@playwright/mcp` | 0.0.83 | `mcp-setup` | VERIFIED, repo |
| npm | `@upstash/context7-mcp` | 4.1.1 | `mcp-setup` | VERIFIED, repo |
| npm | `firecrawl-mcp` | 3.27.3 | `mcp-setup` | VERIFIED, repo |
| npm | `chrome-devtools-mcp` | 1.10.1 | `mcp-setup` | VERIFIED, repo |
| npm | `ai-figma-mcp` | 1.0.8 | `mcp-setup` | VERIFIED, repo |
| npm | `@executeautomation/playwright-mcp-server` | 1.0.12 | `mcp-setup` | VERIFIED, repo |
| npm | `playwright` | 1.57.0 | `mcp-setup` | VERIFIED, repo |
| PyPI (uvx) | `markitdown-mcp` | 0.0.1 | `mcp-setup` | VERIFIED, repo (grep) |
| npm | `remotion` (and its packages) | 4.0.539 / 4.0.540 / 4.0.541 | `remotion-production` | VERIFIED by the video thread on dev 55bbb70 |
| npm | `playwright` (second pin) | 1.62.1 | `native-motion-production` | VERIFIED by the video thread. **Differs from `mcp-setup`'s 1.57.0**, so the list carries two Playwright entries until one is aligned |
| GitHub release binary | `leejet/stable-diffusion.cpp` (image + video) | one tag, e.g. `master-1151-d68f288` (2026-11-28); research read `fb226da` | `creative-tech-triage` runtime card | proposed |
| GitHub release binary | `0xShug0/audio.cpp` (sound) | v0.9.6 (`f4e28c7`) | `creative-tech-triage` runtime card | proposed (sound report) |
| GitHub release binary | `pwilkin/trellis.cpp` (3D) | v0.8.1 | `creative-tech-triage` runtime card | proposed (3D report) |
| PyPI (uv tool) | `mflux` (Apple option) | v0.24.0 | runtime card | proposed |
| PyPI (uv tool) | `comfy-cli` (local ComfyUI engine) | 1.29.0 (GPL-3.0) | image section 2.5, video section 1a | proposed; only when a ComfyUI is found and the user says yes |
| PyPI (uv tool) | `comfy-mcp` (official local Comfy MCP) | 0.11.0, 2026-11-16 (AGPL-3.0-or-later or Comfy commercial) | image section 2.5, `mcp-setup` | proposed; same condition |
| App range | ComfyUI (user's own install) and `city96/ComfyUI-GGUF` | tested version range; GGUF node commit | image section 2.5, video section 1a | proposed; never installed by us |
| PyPI (uv tool) | `rembg` (background removal) | to choose | image helper card | proposed |
| Model files | every `stacks/*.json` file: repo @ revision, path, bytes, SHA-256 | per file | `creative-tech-triage` stacks | proposed; the list refers to the stack files and does not copy them |
| Agent Skills from outside | `heygen-com/hyperframes` (video), `Comfy-Org/comfy-skills` (MIT; one commit shared by image and video), BFL `skills` (MIT) | commit SHA | Option C and B cards | proposed |
| Later (Mac video) | MLX ports FastMetal-QAD, Phosphene | release or commit | video runtime cards | proposed by the video thread (video-stack-research.md, section 8a) |
| Remote services (cannot be pinned) | Higgsfield, Kling, Comfy Cloud MCP, `image-gen` providers | none: track the changelog and the price page date | Option B cards | proposed |

---

## 3. The list format

**One shared file**, `registry/tested-pins.json`. Skills point at entries by `id` and do not repeat the facts. A script writes `registry/tested-pins.md` for people to read; the triage Skill's reference links to it.

```json
{
  "schema": "tested-pins/1",
  "entries": [
    {
      "id": "sd-cpp",
      "kind": "github-release",
      "name": "leejet/stable-diffusion.cpp",
      "source": "https://github.com/leejet/stable-diffusion.cpp",
      "pin": { "tag": "master-1151-d68f288", "commit": "d68f288", "publishedAt": "2026-11-28" },
      "assets": [
        { "file": "sd-master-1151-d68f288-bin-win-avx2-x64.zip", "bytes": 0, "sha256": "<from release page>" }
      ],
      "licence": { "spdx": "MIT", "fileSha256": "<LICENSE hash at pin>" },
      "usedBy": ["registry/skills/creative-tech-triage/references/runtimes/stable-diffusion-cpp.md"],
      "checked": {
        "on": "2026-11-28",
        "method": "upstream-evidence",
        "regression": ["upstream CI green on d68f288", "flags table diff vs previous pin: none removed", "no open regression issues naming our models"],
        "security": ["licence unchanged", "same maintainers", "asset SHA-256 matches release page", "no advisories (OSV, GitHub)"]
      },
      "policy": { "track": "release", "minAgeDays": 7, "cadence": "monthly", "autoMerge": false },
      "nextReview": "2026-12-28",
      "status": "current"
    }
  ]
}
```

`status` takes one of these values:
- `current`: the pin users get;
- `candidate`: a newer release under review;
- `held`: a problem was found, so we stay on the old pin;
- `retired`: no Skill uses it any more.

`kind` takes one of these values: `github-release`, `npm`, `pypi`, `hf-file` (or a reference to a stack file), `git-commit` (Skills), `remote-service`.

**The test** (proposed name `tests/tested-pins.test.ts`, written like the existing `mcp-setup-claude-reference.test.ts`). It checks four things:
- every `@x.y.z`, `==x.y.z`, release tag or HF revision written in `registry/skills/**` matches a `current` entry;
- every `current` entry has at least one `usedBy` path that still contains it;
- `nextReview` is not in the past by more than 30 days, which makes the test report that the list is stale;
- the JSON matches the schema.

---

## 4. The `workflow-follow-pins` routine (held by `orchestrator-agent-factory`)

**Where it lives** (all VERIFIED on `dev` @ 55bbb70). The repo already has the parts this needs:
- **The orchestrator.** `orchestrator-agent-factory` is a shared core pair: `registry/core/orchestrator-agent-factory.core.md` and `.contract.json`, with the native agent `registry/hosts/claude/agents/orchestrator-agent-factory.md`. Its contract has an empty `"workflows": []` list.
- **The workflow pattern.** A workflow is a portable Skill named `workflow-<name>` plus a native Claude workflow script `registry/hosts/claude/workflows/workflow-<name>.js` with an `export const meta = { name, description, whenToUse, phases }` block. `workflow-implement`, `workflow-review` and `workflow-test` are the examples, and `orchestrator-engineering` names them in its agent file.
- **The authoring tool.** The `agent-factory` Bundle's own `author-workflow` Skill writes such a script and checks it with `workflow-check`.

The new files:
- `registry/skills/workflow-follow-pins/SKILL.md` (90 lines max), with `references/controls.md` (the security list), `references/kinds.md` (how to read each kind of entry) and `evals/evals.json`;
- `registry/hosts/claude/workflows/workflow-follow-pins.js`, with phases Detect, Evidence, Security and Decide. It fans out one agent per group of entries (runtimes, npm/PyPI packages, model repos, outside Skills, remote services) and is sized `small` / `medium` / `large` like `workflow-implement`;
- `"workflow-follow-pins"` added to the `workflows` list of `orchestrator-agent-factory.contract.json` and of the `agent-factory` Bundle in `registry/bundles.json`;
- one line in `orchestrator-agent-factory.md` saying when to run it.

**Why the orchestrator fits.** Its scope already says "Do not ... install, publish, contact another session or spend an external account allowance". It returns checked evidence and the next action. So the workflow prepares the evidence and the change. The maintainer, working in the same `agent-factory` session, opens the pull request. `sync-host` (read-only update planning from records) and `repo-doctor` (repository health) are its closest neighbours, and it reuses their caller-checked record style.

### 4.1 Steps for each entry

| Step | What it does | Sources it reads (no local run) |
|---|---|---|
| 1. Detect | Finds releases newer than the pin. Skips releases younger than `minAgeDays`, unless the release fixes a security advisory. | GitHub releases API, `npm view <pkg> versions time`, PyPI JSON, HF `api/models/<repo>` (sha, gated, licence) |
| 2. Regression evidence | Upstream CI result for the release commit; changelog or commit list since the pin; **removed or renamed flags** (for sd.cpp, diff of `examples/cli/README.md` and the option table in `examples/common/common.cpp` between the two commits); issues opened since the release with "regression", "crash", "black image" or our model names; for model files, a changed revision or file SHA-256 | GitHub check runs and issues APIs, raw files at both commits, HF tree API |
| 3. Security controls | Checks each of these:<br>• licence text hash unchanged;<br>• owner or maintainer change, repo transfer;<br>• npm provenance or attestation present or lost;<br>• new install scripts;<br>• new or changed dependencies;<br>• static scan of the package for new subprocess, `eval`, network hosts and file writes (the `mcp-image` review method);<br>• OSV and GitHub advisories for both versions;<br>• release asset SHA-256 published and matching;<br>• asset size jump over 25%;<br>• typosquat check on new dependency names. | npm tarball (read, not run), GitHub API, osv.dev API, release page |
| 2b. sd.cpp model docs | For sd.cpp, also diffs `docs/models/*.md` for every family in our stacks, including the video guides (`wan`, `ltx2`, `hunyuan_video`, `minimax_h3`, `lingbot_video`), between the pinned and the candidate tag | raw files at both tags |
| 2c. Download sources | Flags any stack file whose repo, at one of the six allowed owners (leejet, city96, unsloth, QuantStack, Comfy-Org, timm) or a maker repo, **changed revision, became gated or disappeared**. Example of a mirror that matters: `unsloth/LTX-2.5-GGUF` serves the LTX Gemma 4 encoder (bf16, 26.26 GB), the conv video VAE and the audio VAE ungated, so LTX-2.5 needs no Hugging Face account once the licence is accepted (video thread) | `hf models info <repo> --revision <sha> --expand gated --format json` (CLI only, decided 2026-11-29); a gated or missing mirror falls back to the maker's original with the sign-in flow in [hf-sign-in-and-download.md](hf-sign-in-and-download.md) |
| 4. Decide | One line per entry: **keep**, **bump** (all checks pass) or **hold** (the reason). A security finding always means hold. | The step 1 to 3 records |
| 5. Prepare the pin | For each "bump", prepares one change that updates, together:<br>• the entry (new pin, SHA-256, `checked` record);<br>• every `usedBy` reference (version strings, the "Why this version" paragraph);<br>• the tests that name the version.<br>**The maintainer opens the pull request to `dev`** from the `agent-factory` session, with the evidence attached. A person merges. | repo files |
| 6. Report | Writes a dated report: what moved, what is held and why, the next review date per entry. | |

### 4.2 Schedule ("routine check-ups")

- **The maintainer runs `workflow-follow-pins`** through `orchestrator-agent-factory` on a fixed rhythm (proposed: weekly, and before every release of the repo). The workflow does steps 1 to 6, and the maintainer opens the bump pull requests it prepared.
- **Optional cheap pre-check:** a read-only GitHub Actions job, `.github/workflows/pins-watch.yml`, on a weekly cron. The repo has `ci.yml`, `release.yml` and `sync-main-to-dev.yml` and no scheduled job today (VERIFIED). It runs only step 1 (`node scripts/pins-check.mjs`, public APIs, no agents, no write access) and posts "N entries have newer releases" as an artifact. The maintainer then knows when a workflow run is worth starting.
- **Cadence per kind:**
  - sd.cpp releases on every commit (about 10 in 20 hours), so its policy is "monthly, or sooner when a needed model or a security fix lands", with a 7-day minimum age;
  - npm MCP servers: weekly check, 14-day minimum age (the rule the repo used before 0.18.0);
  - model files: monthly;
  - remote services: monthly check of the changelog and the price page date.

### 4.3 What "tested" means without running

Most pins can't be run in CI: they need GPUs, user keys, or gigabytes of models. So a pin counts as "tested" through three things:
- **upstream evidence**: green upstream CI, no regression reports, no removed flags we use;
- **our own static checks**: the steps above;
- **the user-side smoke test** the triage Skill already allows (the 5-second test, or one 512 px image). That result stays on the user's machine in `media/project.json`; nothing is sent back. If the smoke test fails on a current pin, the Skill tells the user and suggests reporting it, so a maintainer can hold that pin.

---

## 5. Build plan

| Phase | Work | Output | Effort |
|---|---|---|---|
| 1 | Write `registry/tested-pins.json` with the nine `mcp-setup` pins (section 2), each with the facts already in the "Why this version" paragraphs | list + generated `.md` | S |
| 2 | `tests/tested-pins.test.ts`: two-way match between Skill text and the list, schema, staleness | failing test whenever a pin and its list entry differ | S |
| 3 | `workflow-follow-pins`: portable Skill + native Claude workflow script, written with `author-workflow` and checked with `workflow-check`; listed in `orchestrator-agent-factory`'s contract and agent file and in the `agent-factory` Bundle | evidence report + prepared bump changes; the maintainer opens the pull requests | M |
| 4 | Optional: `scripts/pins-check.mjs` (step 1 only) + `pins-watch.yml` weekly cron | "newer releases exist" artifact | S |
| 5 | Add the media runtimes (sd.cpp, audio.cpp, trellis.cpp, mflux) and model-file references when `creative-tech-triage` is built | full list | S per runtime |
| 6 | Sound, video and 3D threads adopt the same list (one file for all modalities) | one routine for all | S |

---

## 6. Open points

1. ~~Name and place.~~ **Settled 2026-11-29:** one shared list, `registry/tested-pins.json`.
2. ~~Who opens the bump pull request.~~ **Settled 2026-11-29:** the maintainer, through the `agent-factory` Bundle. `orchestrator-agent-factory` holds `workflow-follow-pins`, which checks every repo we suggest.
3. **Minimum release age** (still open): 7 days for sd.cpp and 14 days for npm packages, as proposed, or one rule for all? Until you decide, the plan uses the proposed values.
