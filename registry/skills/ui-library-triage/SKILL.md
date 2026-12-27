---
name: ui-library-triage
description: "Use when a web front-end job may need an outside UI library: choosing one, comparing two, explaining the choice, or installing it at a version we inspected. Covers component bases, toasts, drawers, forms, dates, tables, charts, long lists, drag and drop, rich text, AI chat, uploads, carousels, icons and animation. Trigger phrases: which UI library, shadcn or Base UI, add a data table, date picker, kanban, chart library, command palette, landing page effect. Skip it for React Native, for work with no interface, and for a package that has nothing to do with the interface."
metadata:
  author: agents-universe
  version: 1.1.0
  license: MIT
---

# UI Library Triage

## Overview & Purpose
Choose the right outside UI library for a job, or none. Every option here was inspected on a date and pinned. "No new library" and "keep what you have" are always among the answers, and often the right ones.

## Execution Triggers
Load it before you name, compare or install a UI library, also when the user names one. If the user names UI SDK, load `ui-sdk-on-demand` instead; offer that Skill too when a React 19 project has no base and wants to write its own look.

## Input/Output Requirements
Input: the job in the user's words, and the project folder. Output: one option card per job ([references/asking.md](references/asking.md)), then after the yes: the commands with exit codes, and the recorded choice.

## Step-by-Step Runbook
1. **Read the project.** With a shell: `node ${CLAUDE_SKILL_DIR}/scripts/ui-libraries.mjs detect --project <folder>`. Without one: follow "Read the project by hand" in [references/installing.md](references/installing.md). Know the framework, the versions, the package manager, the component base and what is installed.
2. **Name the job.** Fundamentals: `component-base`, `colours-fonts`, `icons`, `toast`, `drawer` (sheet), `command-menu` (Cmd+K), `forms`, `dates`. Features: `data-table`, `charts`, `dashboard`, `long-lists`, `ai-chat`, `rich-text`, `drag-drop` (kanban), `file-upload`, `carousel`. Flair: `animated-numbers`, `component-motion`, `landing-effect`. Fundamentals first, then only the features the job needs, then at most one or two flair pieces, loaded only on their own page.
3. **Ask if a library is needed at all.** Each job has a "no new library" test. If it passes, stop there: that is the answer.
4. **Keep what is there.** A library in the project for this job stays, at its version. Never add a second component base without a warning and a separate yes.
5. **Get the options.** `node ${CLAUDE_SKILL_DIR}/scripts/ui-libraries.mjs options --job <id> --project <folder> --asked "<user's words>"`, or read the job's page through `references/pages/index.md`. One default, at most two alternatives. Facts and hashes: `references/libraries.json`.
6. **Check refused names** in [references/not-offered.md](references/not-offered.md). Say the reason and the replacement.
7. **Return the card; the lead asks.** A specialist never asks the user. Nothing is installed or copied before the yes.
8. **Install at the exact pin**, with the project's own package manager, as [references/installing.md](references/installing.md) says. Then do every step in the card's `afterInstall`. Never use `@latest` or a range. Never weaken a release-age rule. A role without a shell hands this step to the front-end architect.
9. **Copied code:** take the files at our commit, read them, keep the licence text beside them, add the reduced-motion guard. Check with `node ${CLAUDE_SKILL_DIR}/scripts/ui-libraries.mjs verify-copy <files>`.
10. **Record the choice** in the project's instructions file, if the yes covered it, so later sessions do not drift.

## Code & Config Exemplars
Worked example: "Show 'Profile saved', several can stack", in a shadcn project on Radix. The base is Radix, so the Base UI toast would be a second base. Card: A no new library (an inline message; does not stack), B Sonner (recommended), C Base UI toast (second base). The lead asks, the user says B, the architect installs the pinned Sonner, places its Toaster once, and records it.

Anti-patterns, with reasons:
- Installing first and asking later takes the choice away from the user.
- A library for one bar, one date or three swipe cards costs more than it gives.
- Mixing two bases gives two focus systems and two looks.
- Choosing by fame: Vaul and `ai-elements` are widely known, and both have ended.

## Edge Cases & Error Recovery
- The project has a newer version than ours: keep it. Never downgrade.
- The install is blocked by a release-age rule or fails: stop, show the command and the exit code, ask.
- The wanted library is not in our list: say that we did not inspect it, name our option, and let the lead ask. With a yes, check licence, age, install scripts and advisories first.
- Vue, Svelte, plain HTML: names only, no tested version (`references/pages/other-frameworks.md`).
- Paid parts and MCP servers are named, never the default; a server goes through `mcp-setup`.
- The script cannot run: the pages hold the same facts.

Hand over: look and mood to `frontend-design`, tokens to `design-system-tokens`, hand-built parts to `frontend-component-design`.

## Verification Checklist
- [ ] The project was read first, and its base and libraries were kept.
- [ ] "No new library" was on the card, and one option was marked recommended.
- [ ] The yes came before any install or copy, and through the lead.
- [ ] Every version is exact and from this Skill, or the project's own.
- [ ] Copied code was read, has its licence and its reduced-motion guard.
- [ ] Evidence to produce: the card, the user's answer, each command with its exit code, and the recorded choice.
