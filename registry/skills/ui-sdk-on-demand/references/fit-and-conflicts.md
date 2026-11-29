# Fit and conflicts

Read at step 3 of the runbook, before offering UI SDK.

## What it is

UI SDK is a headless behaviour layer: keyboard navigation, focus, selection, dismissal, popups, drag and drop and the ARIA they need. It has 55 components and `definePrimitive` for others. It is unstyled; state shows up as `data-*` attributes and CSS variables. It is a DOM-only beta.

## Framework floors

| Framework | Floor | Package |
| --- | --- | --- |
| React | React and React DOM 19 or later, `@types/react` 19.2.10 or later | `@ui-sdk/react` |
| Vue | 3.5 or later (Nuxt 4 or 5 optional) | `@ui-sdk/vue` |
| Svelte | 5.33 or later | `@ui-sdk/svelte` |
| Solid | `solid-js` 2 and `@solidjs/web` 2 | `@ui-sdk/solid` |
| Plain HTML | none | `@ui-sdk/web` (option A or B) |

All adapters need `@ui-sdk/core` at the same version. Never a fit: React Native, React 18 or older, static pages without interaction.

## Package sizes (state in option A)

Unpacked, `@ui-sdk/core` is about 6 MB and `@ui-sdk/react` is about 3.2 MB, most of it docs (`core.md` is over 300 KB). Imports are per component, so an app bundle takes only what it uses. `browser/` in `@ui-sdk/web` is 1.4 MB.

## Another headless layer

Keep what the project has and say why: Radix, shadcn/ui, React Aria, Base UI, Ark or Zag, Headless UI, Melt or Bits UI, Kobalte, MUI, Chakra. When the user still names UI SDK, warn once that two focus and ARIA systems will fight, then proceed only on a clear yes.

## Conflicts with our own Skills

- `frontend-component-design` has agents write keyboard models, focus traps and announcements by hand and suggests polymorphic `as` props, which UI SDK forbids. With UI SDK installed, use its parts and skip those hand-written phases.
- `interactive-prototype-builder` names Radix by name. With option B, use the pinned browser files instead.
- `accessibility-audit` still applies: a headless layer's test helper does not replace axe or the manual pass.

## When C is better

Choose C (no new dependency, `frontend-component-design`) for one simple control such as a toggle or a disclosure, for a project that must keep zero new dependencies, for a framework below its floor, or when the user declines the beta line.
