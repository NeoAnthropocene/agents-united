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
Decide whether UI SDK (`@ui-sdk/*`, Vercel Labs, Apache-2.0, a beta) fits the job, ask the user, install exact pins, then hand over to the package's own Skill under our rules. The package is never a required prerequisite. The pin is a `candidate`, not yet released: use this Skill only for the UI-2 real-install eval or when the user explicitly accepts a candidate pin (release no earlier than 2026-12-13).

## Execution Triggers
A job that needs one of the 55 components or a custom interactive widget. Floors, the layer list and when C is better: [references/fit-and-conflicts.md](references/fit-and-conflicts.md).

## Input/Output Requirements
Input: the job, project folder, workspace, package manager, framework and version, installed `@ui-sdk/*` versions. Output: the user's answer (A, B or C), each command run with its exit code, and a hand-over note naming the pin and the tests run.

## Step-by-Step Runbook
1. **Detect the layer.** If the project uses another headless layer (Radix, shadcn/ui, React Aria, Base UI, Ark, Headless UI, Bits UI, Kobalte, MUI, Chakra), keep it and say why. In a monorepo, work in the workspace the job touches.
2. **Check the version.** If `@ui-sdk/*` is installed, compare it with the pin. On a mismatch use the installed version for this job and offer the move to the pin as a separate step. Yarn PnP has no `node_modules`: use the catalog copy (step 6).
3. **Decide whether to offer.** Offer unprompted only with no headless layer, the framework floor met (or plain HTML) and a fitting job. Otherwise offer only when the user names UI SDK. Never for React Native, React 18 or older, or static pages. If another layer exists and the user insists, warn once about two focus and ARIA systems and proceed only on confirmation.
4. **Ask. Nothing is installed before the user's answer.**
   - **A, install**: name the packages and size. Add this line: "UI SDK is a beta under Vercel's beta terms (link in [references/source.md](references/source.md)); its APIs may change between releases."
   - **B, no-build page**: in a project, copy `browser/` from the pinned `@ui-sdk/web` tarball to `public/vendor/ui-sdk@0.1.0-beta.20/` with its LICENSE and check that folder's version on each use ([references/no-build.md](references/no-build.md)). In a Claude Artifact, use the variant below.
   - **C, no new dependency**: build by hand with `frontend-component-design`.
5. **Install, only after A.** Use the project's own package manager, in the right workspace, with exact versions: `npm install --save-exact @ui-sdk/core@0.1.0-beta.20 @ui-sdk/react@0.1.0-beta.20` (`pnpm add -E`, `yarn add -E` and `bun add -E` likewise; swap the adapter for the framework). Nuxt 4 or later also lists `@ui-sdk/vue` in `modules`. If the project's release-age policy blocks the pin, stop and ask; never weaken it.
6. **Hand over.** Read `node_modules/@ui-sdk/core/skills/ui-sdk/SKILL.md` and follow it. For option B or PnP read the catalog entry `vercel-ui/ui-sdk` at the pinned commit and the tarball's `docs/llms.txt`. Never install a Skill with the skills CLI.
7. **Our rules win** over that Skill; each one is in [references/overrides.md](references/overrides.md): exact pins for every package, file and test tool; reuse the project's test stack, else ask and install the pinned set in [references/test-set.md](references/test-set.md); always name controls, and add the bridge, `data-agent-*` marks and agent test only on request; `gh issue create` only after the user saw the text and said yes; `npm view` is allowed; report each command with its exit code.

## Code & Config Exemplars
Artifact variant of B (no project folder; Artifacts allow stylesheets only from Google Fonts, so `web.css`, 87 KB, is inlined in a `<style>` block, never linked):

```html
<script type="module" src="https://cdn.jsdelivr.net/npm/@ui-sdk/web@0.1.0-beta.20/browser/web.js"></script>
<style>/* web.css of @ui-sdk/web, Apache-2.0, Copyright 2026 Vercel, Inc. */ ...inlined...</style>
```

Worked example: a React 19 app with no headless layer needs a combobox. Offer A, B and C with the beta line, wait, install after A with the line in step 5 (exit code 0), read the package's Skill, build it, run the project's tests, hand over the pin and the commands.

Anti-patterns: installing before the answer; a floating tag or a range; UI SDK beside Radix (two focus and ARIA systems).

## Edge Cases & Error Recovery
- Install fails or the policy blocks it: stop, show the command and exit code, ask. Never change the policy.
- The pin is not yet released: use it only for the UI-2 eval or on the user's explicit acceptance, and say so.

## Verification Checklist
- [ ] The user answered A, B or C before any install or copy.
- [ ] Every `@ui-sdk/*` package, file and test tool is at an exact pin; none floats on a tag or range.
- [ ] No second headless layer was added without the one-time warning and a yes.
- [ ] Evidence recorded: each command, its exit code, the tests run.
- [ ] The hand-over names the pin and the Skill read.
