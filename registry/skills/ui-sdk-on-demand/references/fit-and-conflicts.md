# Fit and conflicts

Read at step 3 of the runbook, before offering UI SDK.

## What it is

UI SDK is a headless behaviour layer: keyboard navigation, focus, selection, dismissal, popups, drag and drop and the ARIA they need. It has 56 components and `definePrimitive` for others. It is unstyled; state shows up as `data-*` attributes and CSS variables. It is a DOM-only beta.

## Framework floors

| Framework | Floor | Package |
| --- | --- | --- |
| React | React and React DOM 19 or later, `@types/react` 19.2.10 or later | `@ui-sdk/react` |
| Vue | 3.5 or later (Nuxt 4 or 5 optional) | `@ui-sdk/vue` |
| Svelte | 5.33 or later | `@ui-sdk/svelte` |
| Solid | `solid-js` 2 and `@solidjs/web` 2 | `@ui-sdk/solid` |
| Plain HTML | none | `@ui-sdk/web` (option A or B) |

All adapters need `@ui-sdk/core` at the same version. There is also `@ui-sdk/angular` since beta.26; we did not read or pin it, so do not offer it. Never a fit: React Native, React 18 or older, static pages without interaction.

## Package sizes (state in option A)

Unpacked, `@ui-sdk/core` is about 7.1 MB and `@ui-sdk/react` is about 3.8 MB, most of it docs (`core.md` is over 300 KB). Imports are per component, so an app bundle takes only what it uses. `browser/` in `@ui-sdk/web` is 1.4 MB.

## Another headless layer

Keep what the project has and say why: Radix, shadcn/ui, React Aria, Base UI, Ark or Zag, Headless UI, Melt or Bits UI, Kobalte, MUI, Chakra. When the user still names UI SDK, warn once that two focus and ARIA systems will fight, then proceed only on a clear yes.

## Conflicts with our own Skills

- `frontend-component-design`: uses the parts the installed headless layer provides. Run all phases for other widgets. Keep visible focus styling and check announcements.
- `interactive-prototype-builder`: uses the project's headless layer, if any. For option B, use the pinned browser files.
- `accessibility-audit` still applies: a headless layer's test helper does not replace axe or the manual pass.

## When C is better

Choose C (no new dependency, `frontend-component-design`) for one simple control such as a toggle or a disclosure, for a project that must keep zero new dependencies, for a framework below its floor, or when the user declines the beta line.

## Known limits

Checked on 2026-12-24 with a real install of the pin in a scratch React 19 app (Vite, TypeScript, Chromium): a customer Combobox, a row Menu and a confirmation AlertDialog. The same source and tests had passed with `0.1.0-beta.20` on 2026-12-17, when two independent reviewers read them. Say these before the user answers A, B or C.

- **Empty list in a Combobox.** When a filter matches nothing, an empty `listbox` stays next to the "nothing found" message. axe-core marks it "needs review" (`aria-required-children`). The package docs show no way to hide it. Tell the user, and do not hack around it. File an issue upstream only after the user has seen the text and said yes ([overrides.md](overrides.md)).
- **Not tested:** any real screen reader, touch, Firefox and WebKit; the Vue, Svelte and Solid adapters; a hosted preview page of a coding agent; and the other components. Tested: Combobox, Menu and AlertDialog, in React 19 with Vite and on one plain HTML page (option B).
- **AlertDialog inside a `<form>`.** UI SDK warns about it. The eval moved the dialog outside the form; do the same.
- **Moving from `0.1.0-beta.20`.** Three changes can touch existing code. A part that is not a button and has `press` now answers Enter and Space by itself, so an own key handler runs twice. A Segmented Control inside a Toolbar moves only the focus with the arrow keys. `setQuery()` for async options needs the change details.
