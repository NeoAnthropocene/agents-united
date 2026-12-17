---
name: ui-sdk-on-demand
description: "Use when a frontend job needs interactive components (select, combobox, dialog, menu, tree, date picker, drag and drop) or a custom widget and UI SDK, a headless behaviour layer, may fit. Trigger phrases: use UI SDK, headless components, accessible combobox, keyboard-navigable menu, no-build page with components. Skip it for React Native, React 18 or older, static pages, or a project that already has a headless layer when the user did not name UI SDK."
metadata:
  author: agents-united
  version: 1.0.0
  license: MIT
---

# UI SDK on Demand

## Overview & Purpose
Decide whether UI SDK (`@ui-sdk/*`, Vercel Labs, Apache-2.0, beta) fits, ask the user, install exact pins, then hand over to the package Skill under our rules. Never a required prerequisite. If a pin in `registry/tested-pins.json` is a `candidate` again, say so and use it only if the user accepts it.

## Execution Triggers
Needs one of the 55 components or a custom interactive widget. Floors, layer list and when C fits: [references/fit-and-conflicts.md](references/fit-and-conflicts.md).

## Input/Output Requirements
Input: job, project, workspace, package manager, framework/version, installed `@ui-sdk/*`. Output: user answer (A, B, C), commands with exit codes, and a hand-over note naming the pin and tests run.

## Step-by-Step Runbook
1. **Detect the layer.** If another headless layer is used (Radix, shadcn/ui, React Aria, Base UI, Ark, Headless UI, Bits UI, Kobalte, MUI, Chakra), keep it and say why. In a monorepo, work in the touched workspace.
2. **Check the version.** Compare installed `@ui-sdk/*` with the pin. On mismatch, use the installed version for this job and offer moving to the pin separately. Yarn PnP has no `node_modules`: use the catalog copy (step 6).
3. **Decide whether to offer.** Offer unprompted only with no headless layer, floor met (or plain HTML) and a fitting job; else only when named. Never for React Native, React 18 or older, or static pages. If another layer exists and the user insists, warn once about two focus/ARIA systems and wait for yes.
4. **Ask. Nothing is installed before the user's answer.** Say the known limits first ([references/fit-and-conflicts.md](references/fit-and-conflicts.md#known-limits)).
   - **A, install**: name packages and size ([references/fit-and-conflicts.md](references/fit-and-conflicts.md)). Add: "UI SDK is a beta under Vercel's beta terms (link in [references/source.md](references/source.md)); its APIs may change between releases."
   - **B, no-build page**: in a project, copy `browser/` from the pinned `@ui-sdk/web` tarball to `public/vendor/ui-sdk@0.1.0-beta.20/` with its LICENSE; check its version on each use ([references/no-build.md](references/no-build.md)). In a Claude Artifact, use the variant below.
   - **C, no new dependency**: build by hand with `frontend-component-design`.
5. **Install, only after A.** Use the project's package manager in the right workspace, exact versions: `npm install --save-exact @ui-sdk/core@0.1.0-beta.20 @ui-sdk/react@0.1.0-beta.20` (`pnpm`/`yarn`/`bun add -E`; swap adapter). Nuxt 4+ adds `@ui-sdk/vue` to `modules`. If release-age policy blocks it, stop and ask; never weaken it.
6. **Hand over.** Read `node_modules/@ui-sdk/core/skills/ui-sdk/SKILL.md` and follow it. For B or PnP, read catalog entry `vercel-ui/ui-sdk` at the pinned commit and the tarball's `docs/llms.txt`. Never use the skills CLI.
7. **Our rules win** ([references/overrides.md](references/overrides.md)): exact pins for every package, file and test tool; reuse the project's test stack, else ask and install [references/test-set.md](references/test-set.md); always name controls, add the bridge/`data-agent-*`/agent test only on request; `gh issue create` only after the user saw the text and said yes; `npm view` allowed; report commands and exit codes.

## Code & Config Exemplars
Artifact variant of B (no project folder; Artifacts allow stylesheets only from Google Fonts, so `web.css`, 87 KB, is inlined in `<style>`, never linked; read its bytes from the pinned tarball's `browser/web.css`, or `https://cdn.jsdelivr.net/npm/@ui-sdk/web@0.1.0-beta.20/browser/web.css` read as text and inlined, never linked):

```html
<script type="module" src="https://cdn.jsdelivr.net/npm/@ui-sdk/web@0.1.0-beta.20/browser/web.js"></script>
<style>/* web.css of @ui-sdk/web, Apache-2.0, Copyright 2026 Vercel, Inc. */ ...inlined...</style>
```

Worked example: a React 19 app with no headless layer needs a combobox. Offer A, B, C with the beta line, wait, install after A (step 5, exit code 0), read the package Skill, build it, run tests, hand over a note: pin, files, commands and exit codes.

Anti-patterns, with reasons:
- Installing before the answer takes the choice away from the user.
- A floating tag or a range moves the project onto an unreviewed beta.
- Adding UI SDK beside Radix gives two focus and ARIA systems.

## Edge Cases & Error Recovery
- Install fails or the policy blocks it: stop, show the command and exit code, ask. Never change the policy.
- Asked for the newest version? Before any install, name any newer beta (`npm view`). Explain that the pin is tested and a newer one needs the 14-day age and its own test. Install the pin only after the user agrees. Keep any newer version already installed.
- A `public/vendor/ui-sdk@<version>/` folder differs from the pin: use it for this job and offer moving to the pin as a separate step; stop only when a copied file fails its integrity check.

## Verification Checklist
- [ ] User answered A, B or C before any install or copy.
- [ ] Every `@ui-sdk/*` package, file and test tool is at an exact pin; none floats on a tag or range.
- [ ] No second headless layer was added without the one-time warning and a yes.
- [ ] Evidence recorded: each command, its exit code, the tests run.
- [ ] Hand-over names the pin and the Skill read.
