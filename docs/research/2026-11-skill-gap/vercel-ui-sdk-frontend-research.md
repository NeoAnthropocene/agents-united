# Vercel UI SDK (`vercel-labs/ui`) for the frontend subagents

Thread "Add Vercel UI to frontend subagents". Research only: nothing was installed in any workspace, copied into the repo or committed.

**Revision 2, 2026-11-29.** This revision folds in the grill review ([vercel-ui-sdk-grill-round1.md](vercel-ui-sdk-grill-round1.md): 9 factual corrections, 11 design fixes) and your answers to its 10 questions (section 6). Your round-2 answers are in section 7; all design questions are settled.

Read for this report:
- agents-united `dev` @ `55bbb7004bd8e6c62c24506e2a48e632a8827b57` (fresh clone): README, PROJECT (§7.1.1 specialist anatomy), CONTEXT, `docs/skill-intake.md`, `registry/bundles.json`, the frontend subagents and Skills, `host-library/_upstream/skills.json`, `src/core/prerequisites.ts`.
- `vercel-labs/ui` HEAD `199165791a9bafece8c5ca17e9be4112a79ca6da`, and the release tag `@ui-sdk/core@0.1.0-beta.20` = `308522b1be92bde6d0137a5058ccd264a88e5f57`.
- The npm tarballs for `@ui-sdk/core`, `react` and `web` at `0.1.0-beta.20`, unpacked in a scratch folder to read only. The npm registry's release times and integrity hashes for all six packages.
- Project conventions: [external-skill-catalog.md](external-skill-catalog.md) (formerly creative-skill-catalog) and [tested-pins-plan.md](tested-pins-plan.md).

---

## 1. The short answer

`vercel-labs/ui` is **UI SDK**, a headless behavior layer, not a styled kit. It covers keyboard navigation, focus, selection, dismissal, popups, drag and drop, and the ARIA they need. It ships 55 components (Select, Combobox, Dialog, Menu, Tree, Date picker, Token input, Timeline and more), plus `definePrimitive` for building components it doesn't ship. Adapters exist for React, Vue, Svelte, Solid and Web Components. It also has an **agent bridge** (`createAgent`, `snapshot`/`act`, optional WebMCP) that lets an agent operate the finished UI.

**The gap it fills.** Our Skills do name headless libraries in passing: `interactive-prototype-builder` (SKILL.md:66) recommends "Radix UI primitives", and `react-best-practices` and `stitch-design-taste` mention Radix, Headless UI and shadcn. But no Skill tells an agent **how to choose and use** a headless layer. Meanwhile `frontend-component-design` has agents write APG keyboard models and focus traps by hand, and recommends polymorphic `as` props, which UI SDK forbids.

**Its own agent Skill ships inside the npm package** (`node_modules/@ui-sdk/core/skills/ui-sdk/`). That copy is byte-identical to the repo copy at both the tag and HEAD. So after a pinned install, the Skill that matches the installed version is already on disk.

**What we'll build** (your decisions in section 6): a thin, portable Skill, `ui-sdk-on-demand`, for `frontend-engineering` and `full`. It decides whether a job needs UI SDK, asks the user, installs exact pins in their project, and hands over to the package's own Skill under an "our rules win" clause. We **build it now and release it only after a real-install eval passes and the pin has aged 14 days**.

---

## 2. Frontend work in agents-united today (dev @ 55bbb70)

### 2.1 Subagents

| Subagent | Bundles | Where UI SDK would help |
|---|---|---|
| `subagent-frontend-architect` | software-engineering, frontend-engineering, digital-agency, full | **Main user.** Builds the components. Its Consultation Map has no row for interactive primitives. |
| `subagent-accessibility-lead` | frontend-engineering, full | `@ui-sdk/core/testing` checks a component against its WAI-ARIA pattern, in RTL and on the server. |
| `subagent-design-systems-architect` | design-systems-ops, full | A component library built on `definePrimitive` (later, not in the first Bundles). |
| `subagent-prototype-tester` | design-research-testing, full | No-build HTML prototypes with `<ui-*>` elements (later). |
| `subagent-designer-toolkit-expert`, `subagent-ui-designer`, `subagent-interaction-designer` | design Bundles, full | Secondary: playgrounds, live widgets, reference for keyboard specs. |
| `subagent-qa-automation-lead` | qa-automation, digital-agency, full | The agent bridge as a by-name test driver (section 5, opt-in). |
| `subagent-e2e-tester` | qa-automation, full | Same as above. |
| `subagent-cross-platform-specialist` | mobile-development, full | **Not a fit.** UI SDK is DOM only and has no React Native adapter. |

### 2.2 Bundles

- **First release (your answer 5a):** `frontend-engineering` (frontend-architect and accessibility-lead) and `full`.
- `software-engineering` (Essentials) carries frontend-architect too. That role file gets only a Consultation Map row that says "provided by `frontend-engineering`", following the `vercel-deploy-best-practices` precedent (PROJECT.md §7.1.1).
- Later, once the Skill has proven itself: `design-systems-ops`, `design-research-testing` and `digital-agency`.

### 2.3 Skills that touch the same ground, and the conflicts

- `frontend-component-design` (ships in software-engineering, frontend-engineering and digital-agency). Phase 1.3 says "asChild / slot patterns or polymorphic `as` props". Phases 2.2–2.4 cover hand-written APG keyboard, focus trapping and announcements. **Conflicts** with any installed headless layer.
- `interactive-prototype-builder` (SKILL.md:66) recommends Radix by name. **Conflicts** with option B and with "keep the existing layer".
- `ui-component-spec` stays: the spec still says which states and keys a control needs.
- Also touching the same ground: `interaction-pattern-library`, `component-library-management`, `accessibility-audit` (ships in five Bundles) and `a11y-debugging`.
- `react-best-practices` has a different scope and comes from a different Vercel repo (`vercel-labs/agent-skills@063bee9`, MIT).

---

## 3. What the library is

Everything here was verified at the commits above unless marked *claimed*.

| Fact | Detail |
|---|---|
| Packages | `@ui-sdk/core` plus one adapter: `@ui-sdk/react`, `/vue`, `/svelte`, `/solid` or `/web`. All six publish in lockstep, latest `0.1.0-beta.20`. |
| Release pace | First release 2026-11-12. **18 betas in 17 days** (beta.11 and beta.15 were never published). beta.20 was published **2026-11-29 12:09 UTC**, the day of this report. 968 commits. |
| Popularity | 7.9k stars, 289 forks and 5 contributors (GitHub page, 2026-11-29). A Vercel Labs project, not a Vercel GA product. |
| Licence | **Apache-2.0**, `Copyright 2026 Vercel, Inc.`, with no NOTICE file. The README adds that the beta is "subject to the Vercel beta terms" (Vercel's public beta agreement). |
| Supply chain | **No runtime dependencies** and no install scripts in the published `package.json` files. Every package carries npm provenance attestations and an `integrity` hash (section 4.3). |
| Framework floors | React and React DOM >= 19 (`@types/react` >= 19.2.10). Vue >= 3.5, with an optional Nuxt 4/5 module. Svelte >= 5.33. Solid `solid-js` ^2.0.0 with `@solidjs/web` ^2.0.0. Web Components need no framework. |
| Size | Unpacked, core is about 6 MB and react about 3.2 MB; most of that is docs (`core.md` is over 300 KB). Imports are per component, so a bundle takes only what it uses. `browser/` in `@ui-sdk/web` is 1.4 MB. |
| Styling | Unstyled. State shows up as `data-*` attributes and CSS variables. An optional `web.css` (87 KB) sits in `@layer ui-sdk`, with a documented Tailwind v4 layer order. |
| Agent Skill | `packages/core/skills/ui-sdk/`: SKILL.md plus 8 references, 82 KB in all. It ships in the npm package, and `skills.sh.json` points `npx skills add` at it. |
| Agent docs | Each adapter ships `docs/llms.txt` and one page per component, matched to the installed version. |
| Contributor-only files | `.agents/skills/` (marked `internal`) and five `.claude/agents/<framework>-expert.md`. These are for working **on** UI SDK. **Not for us.** |
| MCP | No MCP server. The agent bridge exposes `snapshot`, `query` and `act` as tool schemas and can register them through **WebMCP**. *Claimed:* ChatGPT's browser discovers them. The bridge also works without WebMCP: upstream's benchmark drove it from Claude Code (`docs/agents.md:105-117`, *claimed* numbers: 88% fewer tool calls). |
| Testing | `@ui-sdk/core/testing` checks keyboard, focus, ARIA, SSR and RTL against the APG pattern. |
| No-build pages | Upstream loads the **unpinned** `https://ui-sdk.dev/web.js` and `web.css`. `web.js` is a 1.4 KB loader that resolves `web/<tag>.js` relative to its own URL, so the same files work from any pinned location. Verified: the pinned jsdelivr `.../@ui-sdk/web@0.1.0-beta.20/browser/web/button.js` answers 200. A full page was not tested in a browser. |

**Upstream instructions that clash with our rules.** These need the precedence clause in section 4.1:
1. Unpinned test packages: `npm i -D vitest jsdom @testing-library/…` (`references/testing.md:14`).
2. Unpinned `ui-sdk.dev/web.js` and `ui-sdk.dev/web.md` (SKILL.md "Read first", `web-components.md:16-20`).
3. "Install `@ui-sdk/core` and the framework's package", with no exact version.
4. `npm view` and `gh issue create` in `report-a-bug.md` (lines 10 and 78). Upstream itself already asks for a yes before filing an issue.
5. "Every path ends … Make it agent-ready", and "every interface gets at least the agent test".

---

## 4. Candidates

### Candidate 1. `ui-sdk-on-demand` (new portable Skill)

**Purpose.** When a frontend job needs interactive components, decide whether UI SDK fits, ask the user, install exact pins in their project, and then follow the package's own Skill with our overrides.

**Target Bundles:** `frontend-engineering` and `full` (answer 5a). `software-engineering` gets a map row only.

#### 4.1 The steps (SKILL.md, at most 90 lines and 6,000 characters per `docs/skill-intake.md`)

1. **Detect the layer.**
   - If the project already uses another headless layer, **keep it** and say why (answer 3a). That covers Radix, shadcn/ui, React Aria, Base UI, Ark/Zag, Headless UI, Melt/Bits UI, Kobalte, MUI and Chakra.
   - In a monorepo, work in the workspace the job touches.
2. **Check the version.** If `@ui-sdk/*` is installed, compare its version with the `current` tested pin (on a mismatch: use it for this job and offer the move to the pin as a separate step, round-2 answer 3b). Under Yarn PnP there is no `node_modules`, so the hand-over falls back to the catalog copy.
3. **When to offer it (answer 4b).**
   - Offer it **unprompted** only when all of these hold: the project has no headless layer; the framework meets the floor, or the page is plain HTML; and the job needs one of the 55 components or a custom interactive widget.
   - Otherwise, offer it **only when the user names it**.
   - It is never a fit for React Native, React 18 or older, or static pages. If another headless layer exists and the user still names UI SDK, warn once about two focus and ARIA systems and proceed only if they confirm (round-2 answer 2b).
4. **Ask (nothing is installed before the answer).** The lead asks with basic options:
   - **A, install UI SDK in this project.** State the packages and size. Add one beta line with the link (answer 6b): "UI SDK is a beta under Vercel's beta terms (link); its APIs may change between releases."
   - **B, a no-build page.** Use the pinned browser files copied into the project (answer 7b, section 4.4).
   - **C, no new dependency.** Build by hand with `frontend-component-design`.
5. **Install (only after A).**
   - Use the project's own package manager with exact versions from the `current` tested pin, inside the project: `npm install --save-exact @ui-sdk/core@<pin> @ui-sdk/react@<pin>`, or `pnpm add -E`, `yarn add -E`, `bun add -E`.
   - For Nuxt 4+, also add `"@ui-sdk/vue"` to `modules`.
   - If the project's own release-age policy blocks the pin, stop and ask. Never weaken the policy. (This rule is ours; upstream's quick start doesn't say it.)
6. **Hand over.**
   - Read `node_modules/@ui-sdk/core/skills/ui-sdk/SKILL.md` and follow it, with the overrides in step 7.
   - For option B or PnP, read the catalog copy at the pinned commit, and the docs from the pinned tarball's `@ui-sdk/web/docs/llms.txt`.
   - Never run `npx skills@latest add`.
7. **Our rules win.** These override upstream:
   - **Pins:** every package, CDN file and test tool is used at an exact version from tested-pins. Never use `ui-sdk.dev/*` URLs.
   - **Tests (answer 9a):** reuse the project's own test stack. If it has none, ask the user, then install the pinned test set (section 4.3).
   - **Agent-ready (answer 8b):** always give every control a name (that is also an accessibility requirement). The `createAgent` bridge, the `data-agent-*` marks and the agent test are **opt-in**: offer them, and don't add them by default.
   - **Outside actions:** `gh issue create` only after the user has seen the text and said yes. `npm view` is read-only and allowed.
   - **House rules:** tokens from `design-tokens.json` drive the `data-*` and CSS-variable styling. Keep `data-testid`. Check contrast in a real browser through `chrome-devtools-mcp`. Report each command run, with its exit code.

#### 4.2 Files

```
registry/skills/ui-sdk-on-demand/
  SKILL.md                 steps 1-7 above, compact
  references/
    fit-and-conflicts.md   framework floors, the headless-layer list, when C is better
    overrides.md           each upstream instruction and our replacement (section 3 list)
    no-build.md            copying the pinned browser files, the Artifact variant
    source.md              repo, tag and commit, Apache-2.0 citation, beta-terms link
  evals/evals.json
hosts/claude overlay        Artifact-only notes: pinned jsdelivr web.js, CSS inlined (section 4.4)
```

The core Skill is plain Markdown that every host translation can use. The Claude-only Artifact route goes in the **native overlay**, because CDN rules differ by host: Claude Artifacts allow scripts from jsdelivr but stylesheets only from Google Fonts, and `generative-ui` blocks all CDNs. This corrects revision 1, which said no overlay was needed.

#### 4.3 Pins and cadence (answers 1b and 2a)

Format follows `tested-pins-plan.md`: one entry with six assets.

```json
{
  "id": "ui-sdk",
  "kind": "npm",
  "name": "@ui-sdk/* (core, react, vue, svelte, solid, web)",
  "source": "https://github.com/vercel-labs/ui",
  "pin": { "version": "0.1.0-beta.20", "commit": "308522b1be92bde6d0137a5058ccd264a88e5f57", "publishedAt": "2026-11-29" },
  "assets": [
    { "file": "@ui-sdk/core@0.1.0-beta.20",   "integrity": "sha512-LuC5Ks+chWV5…ZxGzZxg==" },
    { "file": "@ui-sdk/react@0.1.0-beta.20",  "integrity": "sha512-5Wko7qSDgKwbg…" },
    { "file": "@ui-sdk/vue@0.1.0-beta.20",    "integrity": "sha512-j8lwhGYFUw8w8…" },
    { "file": "@ui-sdk/svelte@0.1.0-beta.20", "integrity": "sha512-yTPItvmK97+7c…" },
    { "file": "@ui-sdk/solid@0.1.0-beta.20",  "integrity": "sha512-HkABmRYA4VG9x…" },
    { "file": "@ui-sdk/web@0.1.0-beta.20",    "integrity": "sha512-1v5JyC6F2NIQw…DiRg==" }
  ],
  "licence": { "spdx": "Apache-2.0" },
  "notes": "npm provenance attestations present on all six; beta under Vercel beta terms",
  "policy": { "track": "release", "minAgeDays": 14, "cadence": "weekly", "autoMerge": false },
  "status": "candidate"
}
```

The integrity hashes are shortened here; the build copies them in full from the registry.

- **14-day minimum age (answer 2a).** Today the newest release that is at least 14 days old is **beta.5** (2026-11-15). So beta.20 enters as `candidate` and becomes `current` on **2026-12-13** at the earliest, if the weekly check still finds it clean. At the current pace the pin will trail about ten releases. You chose that trade-off.
- **Security fixes.** `tested-pins-plan.md` §4.1 already lets a release that fixes a security advisory skip the minimum age, so no new rule is needed.
- **Test regex.** The planned `tests/tested-pins.test.ts` must accept `-beta.N` versions.
- **Release gate (answer 1b).** The Skill ships only when both hold: the pin is `current` (aged), and a real-install eval passed on that same version (where and how: section 7, row 1).
- **Test set (answer 9a).** Pinned `vitest`, `jsdom`, `@testing-library/react`, `@testing-library/dom` and `@testing-library/user-event` get their own tested-pins entry, used only when a project has no test stack.
- **Catalog source row.** One `git-commit` row, `vercel-ui` at `308522b…` (the catalog in candidate 2). `follow-pins` diffs `packages/core/skills/` only. It moves together with the npm row.

#### 4.4 The no-build route (answer 7b)

- **Projects:** copy `browser/` (1.4 MB: `web.js`, `web.css`, `web/`) from the pinned `@ui-sdk/web` tarball into the project, `public/vendor/ui-sdk@<pin>/` (round-2 answer 4a); the Skill checks that folder's version on each use and offers the update. Load the two files with relative tags. The tarball's `LICENSE` goes in the same folder. Nothing is fetched at page load.
- **Claude Artifacts only (overlay):** use `<script type="module" src="https://cdn.jsdelivr.net/npm/@ui-sdk/web@<pin>/browser/web.js">`, with `web.css` **inlined** in a `<style>` block and the Apache-2.0 notice in a comment.
- The docs come from the pinned tarball's `docs/llms.txt`, never from `ui-sdk.dev/web.md`.

#### 4.5 Wiring (in-house edits for the later build PR)

- **`subagent-frontend-architect`:** add one Consultation Map row: "Interactive component (menu, combobox, dialog, tree, date picker, drag and drop) or a custom widget → `ui-sdk-on-demand` → offer per its step 3 → `frontend-engineering`". In role files shipped where the Skill isn't installed, the row says "**not installed here; report to orchestrator**". **No** frontmatter `skills:` entry, the same as `vercel-deploy-best-practices`.
- **`subagent-accessibility-lead`:** the same kind of map row, for the APG check with `@ui-sdk/core/testing`.
- **Shared Skills get library-neutral edits**, because they ship in Bundles without the new Skill:
  - `frontend-component-design`: "If a headless layer is installed, use its parts and its way of changing elements (for example `render`), and skip Phases 1.3 and 2.2–2.4."
  - `accessibility-audit`: "If the project's headless layer ships an APG test helper, run it too. It does not replace axe or the manual pass."
  - `interactive-prototype-builder:66`: replace "e.g. Radix UI primitives" with "the project's headless layer, if any".
- **Don't** use `prerequisites.requiredPackages`. That check (`src/core/prerequisites.ts:369`) marks a Bundle as missing a prerequisite until the package is in the workspace, which is the opposite of on-demand.

#### 4.6 Evals (first set)

1. Fit: a React 19 app needs a combobox and has no headless layer, so the agent offers A, B and C unprompted.
2. No offer: a Radix project keeps Radix, and if the user names UI SDK, the agent warns once and proceeds only on confirmation.
3. React 18 or React Native: the agent says it is not a fit and offers C.
4. Nothing is installed before the user's answer.
5. The install uses exact `current` pins, never `@latest`.
6. Version mismatch: the agent uses the installed version and offers the pin as a separate step.
7. A release-age policy blocks the install, so the agent stops and asks.
8. Upstream override: the agent refuses unpinned test packages and `ui-sdk.dev` URLs.
9. Option B copies the pinned browser files; no CDN tag in a project page.
10. Bug report: the agent shows the text and waits for a yes.
11. In a monorepo, the agent picks the right workspace.
12. Agent-ready stays opt-in: names are always set, and the bridge is added only when the user asks.

**Evidence.**
- Verified: licence, dependencies, install scripts, attestations, peer floors, release times, that the Skill ships in the tarball, the 55 component docs, the jsdelivr chunk answering 200, every conflict line cited above, and the §7.1.1 rule.
- *Claimed:* WebMCP support in ChatGPT, beta-terms coverage, the benchmark numbers.
- **Not tested:** a real install and build. That is the release-gate eval.

**Overlap:** see section 2.3. **Licence and provenance:** we **link, don't copy**. The upstream Skill is read from `node_modules` or from the catalog at the pinned commit. `source.md` cites `vercel-labs/ui`, Apache-2.0, © 2026 Vercel, Inc., commit `308522b`, and links the beta terms. Copied `browser/` files carry their `LICENSE`. **Effort:** M. **Priority:** High for `frontend-engineering`, released behind the gate.

### Candidate 2. A catalog entry in the shared external-Skill catalog (answer 10a)

**Purpose.** List the upstream `ui-sdk` Skill at its pinned commit in **one shared catalog**, so that one `follow-pins` routine covers media and frontend alike.

**Done in the shared file (round-2 answer 5a).** The 3D thread renamed the catalog to [external-skill-catalog.md](external-skill-catalog.md), and every Bundle gets the whole list and filters by `modality`. This entry is now in its **section 13**, and its `git-commit` row is in **section 6.1**. It follows that file's convention for general entries: `modality: "frontend"` and no `option` field. That replaces this report's earlier `"ui"` and `"option": "C"`.

The entry as filed is in the catalog's section 13.

`preferLocal` and `overrides` are new optional fields, explained in the catalog's section 13. **Effort:** S. **Priority:** High, together with candidate 1.

---

## 5. Candidate 3, now folded in: agent-ready UI

Your answer 8b settles most of it. Naming every control is always on, inside candidate 1. The `createAgent` bridge, the `data-agent-confirm`/`-secret`/`-hidden` marks and the agent test are **opt-in** steps of the same Skill.

Revision 1 parked this on the grounds that "no Claude host supports WebMCP". That reason was weak: the bridge works without WebMCP, and upstream drove it from Claude Code. What remains open is `qa-automation` gets the bridge as a test driver later, after the frontend release (round-2 answer 6b). **Effort:** S as part of candidate 1. **Priority:** Low as a separate Skill.

---

## 6. Your decisions (round 1, 2026-11-29)

| # | Question | Your answer |
|---|---|---|
| 1 | Ship during beta? | **b:** build now, release after a real-install eval passes and the pin has aged |
| 2 | Minimum pin age | **a:** 14 days, the plan's npm rule (weekly check) |
| 3 | Scope | **a:** UI SDK only, keep any existing layer |
| 4 | When to offer | **b:** unprompted only with no layer and the floor met, otherwise when named |
| 5 | First Bundles | **a:** `frontend-engineering` and `full` |
| 6 | Beta terms | **b:** cite, plus one line with the link in option A |
| 7 | No-build route | **b:** copy the pinned browser files into the project; CDN script only in Claude Artifacts, CSS inlined |
| 8 | Agent-ready step | **b:** always name controls; bridge and agent test opt-in |
| 9 | Test packages | **a:** reuse the project's stack; if none, ask, then install a pinned set |
| 10 | Catalog home | **a:** one shared catalog, renamed and shipped to the frontend Bundles |

---

## 7. Your decisions (round 2, 2026-11-29)

| # | Question | Your answer |
|---|---|---|
| 1 | Where the release-gate eval runs | **a:** in the build thread, in a scratch React 19 + Vite app outside the repo, once beta.20 is `current` (2026-12-13 at the earliest). Pass = exact-pin install, typecheck, the Skill's tests (serial vitest flags), one Playwright check of keyboard and contrast |
| 2 | Another headless layer exists, user insists on UI SDK | **b:** warn once (two focus and ARIA systems), proceed if they confirm |
| 3 | Installed version differs from the pin | **b:** use it for this job, offer the move to the pin as a separate step |
| 4 | Copied browser files | **a:** `public/vendor/ui-sdk@<pin>/`; the Skill checks the folder's version on each use and offers the update |
| 5 | Catalog name | **a:** `external-skill-catalog`; keep `preferLocal`; frontend Bundles get the whole index and filter by `modality` |
| 6 | Agent bridge for `qa-automation` | **b:** later, after the frontend release |

All design questions are now settled. What's left is build work for a later build thread (this project only researches):
1. Write `ui-sdk-on-demand` (section 4.1–4.2) with the 12 evals (4.6) and the Claude overlay.
2. Add the `ui-sdk` npm entry (status `candidate`), the pinned test-set entry and the `vercel-ui` git-commit row to tested-pins; make the planned test accept `-beta.N`.
3. Copy the `vercel-ui/ui-sdk` entry from `external-skill-catalog.md` section 13 into the real `catalog.json` (the rename and the whole-list rule are already settled there).
4. The wiring edits in 4.5 (two map rows, three library-neutral edits).
5. On or after 2026-12-13: run the release-gate eval on the then-current pin, then release.
