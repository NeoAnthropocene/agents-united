# Fundamentals

<!-- Generated from libraries.json by scripts/ui-library-pages.mjs. Do not edit. -->

Checked on 2026-12-18 by Plan 055 lead (Claude Opus 5.5).

## Component base (`component-base`)

People say: buttons, modal, dropdown, tabs, accessible components, design system base, which UI kit.

| Order | Choice | When |
| --- | --- | --- |
| 1 | No new library. Keep the base it has. For one part, use the browser's dialog, popover or details element. | The project has a base already, or needs only one dialog or disclosure. |
| 2 | Keep what the project has | It already has something for this job |
| 3, default | shadcn/ui on Base UI | New React project with Tailwind |
| 4 | Base UI | No Tailwind, or all styling is your own |
| 5 | React Aria Components | Strict accessibility, many languages, date fields |

### shadcn/ui on Base UI

- **Use when:** A new React project with Tailwind that needs ready-styled parts whose code the team owns.
- **Not when:** The project already has a component base, or has no Tailwind.
- **Nearest rival:** Base UI alone. shadcn gives styled code to edit; Base UI alone gives behaviour only and leaves all styling to you.
- **Examples:** New internal tool: buttons, dialog, menu and tabs in one day; Client app whose look must be edited part by part.
- **Needs:** React >=18. Tailwind: Version 4. Other: Its CLI writes components.json, copies files and adds packages as ranges. Server: Renders on the server. Conflicts: A second base (Radix, React Aria, Headless UI) beside it.
- **Delivery:** npm package and copied code (`shadcn`, `@base-ui/react`, `class-variance-authority`, `tw-animate-css`, `cn`, `lucide-react`; versions at the end of this page). shadcn parts: button, dialog, dropdown-menu, select.
- **Licence:** MIT. Free to use and change in client work; keep the licence text.
- **Cost:** Free, no paid tier.
- **Size added (gzip):** 74 KB for four parts (Base UI included).
- **Accessibility:** Keyboard and focus come from Base UI; no axe finding on button, dialog, menu and select. Keyboard test passed: dialog, menu and select.
- **Reduced motion:** The dialog and drawer still move under reduced motion; add a guard.
- **Maintenance:** Active; our version is from 2026-12-03. Built and opened in a browser on 2026-12-18 with 4.24.0.
- **Not checked:** a screen reader, React below 19, other browsers than Chromium, parts outside the 23 we added, the look with tw-animate-css 1.5.0: the parts were built with 1.4.0, and 1.5.0 changes the look of negative zoom and spin and of start and end slides, and drops the default blur.
- **Source:** https://ui.shadcn.com/docs

### Base UI

- **Use when:** The project styles with its own CSS and needs accessible behaviour: select, popover, dialog, toast, autocomplete.
- **Not when:** You need a calendar or date picker: it has none.
- **Nearest rival:** React Aria Components. Base UI is smaller and easier to style; React Aria adds dates, tables and many languages.
- **Examples:** Settings screen in CSS modules with a select, a popover and a tooltip; Design system that must carry no outside styles.
- **Needs:** React >=17. Tailwind: Not needed. Other: None. Server: Renders on the server. Conflicts: A second component base.
- **Delivery:** npm package (`@base-ui/react`; versions at the end of this page).
- **Licence:** MIT. Free to use and change in client work; keep the licence text.
- **Cost:** Free, no paid tier.
- **Size added (gzip):** 59 KB for dialog, select and toast together.
- **Accessibility:** Keyboard and focus handled; no axe finding. Keyboard test passed: dialog, drawer, select and toast.
- **Reduced motion:** You write the animation, so you add the reduced-motion rule.
- **Maintenance:** Active; our version is from 2026-10-09. Built and opened in a browser on 2026-12-18 with 1.9.0.
- **Not checked:** a screen reader, React below 19, other browsers than Chromium.
- **Source:** https://base-ui.com

### React Aria Components

- **Use when:** Strict accessibility needs, several languages or calendars, typed date fields, or tables and drag and drop in one base.
- **Not when:** A small app that needs three parts, or a project with another base.
- **Nearest rival:** Base UI. React Aria covers dates, tables and 13 calendars; Base UI is smaller.
- **Examples:** Public service form in five languages, one right to left; Booking tool with typed dates and a calendar.
- **Needs:** React >=16. Tailwind: Not needed. Other: None. Server: Renders on the server. Conflicts: A second component base.
- **Delivery:** npm package (`react-aria-components`; versions at the end of this page).
- **Licence:** Apache-2.0. Free to use and change in client work; keep the licence and notices.
- **Cost:** Free, no paid tier.
- **Size added (gzip):** 98 KB for select, dialog and date picker together.
- **Accessibility:** The widest documented support of the three; no axe finding. Keyboard test passed: dialog, select, typed date and calendar.
- **Reduced motion:** You write the animation, so you add the reduced-motion rule.
- **Maintenance:** Active; our version is from 2026-12-02. Built and opened in a browser on 2026-12-18 with 1.23.0.
- **Not checked:** a screen reader, React below 19, other browsers than Chromium.
- **Source:** https://react-spectrum.adobe.com/react-aria/

## Colours and fonts (`colours-fonts`)

People say: theme, brand colours, typography, looks like a template.

| Order | Choice | When |
| --- | --- | --- |
| 1 | No new library. Write the values as design tokens (Skill design-system-tokens). | Always: colours and fonts are tokens in the project, not a package. |
| 2 | Keep what the project has | It already has something for this job |
| 3, default | Own design tokens | There is a brand guide or a design |
| 4 | tweakcn theme | shadcn project without a brand, as a start to edit |
| 5 | Refero Styles | Looking for inspiration only |

### tweakcn theme

- **Use when:** A shadcn project wants a starting colour and font set to edit.
- **Not when:** A brand guide exists: use its values as tokens.
- **Nearest rival:** Own design tokens. tweakcn gives a quick start; your own tokens carry the brand.
- **Examples:** Prototype without a brand that must not look like plain shadcn; Trying three colour moods before the design starts.
- **Needs:** React (no range stated; tested with 19). Tailwind: Version 4. Other: A shadcn project; copy the CSS variables by hand. Server: Renders on the server. Conflicts: None found.
- **Delivery:** design reference.
- **Licence:** Apache-2.0. The colour values may be used in client work.
- **Cost:** Free to copy from; has a paid tier for its AI features.
- **Size added (gzip):** None: only CSS values.
- **Accessibility:** Check the contrast of every pair yourself.
- **Reduced motion:** Nothing moves by itself.
- **Maintenance:** Active website; our version is from 2026-12-18. Not built by us.
- **Not checked:** contrast of its themes, the paid tier, its install link, which we do not use.
- **Source:** https://tweakcn.com

### Refero Styles

- **Use when:** The team wants to look at real products before it sets its own tokens.
- **Not when:** You need something to install or to copy: it is a gallery of other companies' designs.
- **Nearest rival:** Own design tokens. Refero shows what others did; only your tokens go into the project.
- **Examples:** Collecting three references before a visual direction; Checking how others lay out a pricing page.
- **Needs:** React (no range stated; tested with 19). Tailwind: Not needed. Other: None; nothing goes into the project. Server: Renders on the server. Conflicts: None found.
- **Delivery:** design reference.
- **Licence:** No licence to reuse. Look only. Never copy a brand, its pictures or its exact look into client work.
- **Cost:** Free to look at in part; full access is paid.
- **Size added (gzip):** None.
- **Accessibility:** Not applicable: pictures only.
- **Reduced motion:** Nothing moves by itself.
- **Maintenance:** Active website; our version is from 2026-12-18. Not built by us.
- **Not checked:** its terms beyond the public page, the paid plan.
- **Source:** https://refero.design

## Icons (`icons`)

People say: toolbar icons, icon set, symbols.

| Order | Choice | When |
| --- | --- | --- |
| 1 | No new library. Keep the set. | The project has a set. |
| 2 | Keep what the project has | It already has one of: lucide-react, @phosphor-icons/react, @tabler/icons-react, @heroicons/react, react-icons, @mui/icons-material, @radix-ui/react-icons |
| 3, default | Lucide | The project has no set yet |
| 4 | Phosphor | Filled, thin or two-tone icons |
| 5 | Tabler Icons | Rare icons that Lucide lacks |

### Lucide

- **Use when:** The project has no icon set. shadcn uses it too.
- **Not when:** The project has a set, or the design asks for filled or two-tone icons.
- **Nearest rival:** Phosphor. Lucide has one clean line style; Phosphor has six weights.
- **Examples:** Toolbar with save, undo, trash and search; Navigation icons in a shadcn app.
- **Needs:** React >=16. Tailwind: Not needed. Other: None. Server: Renders on the server. Conflicts: None found.
- **Delivery:** npm package (`lucide-react`; versions at the end of this page).
- **Licence:** ISC. Free to use and change in client work; keep the licence text.
- **Cost:** Free, no paid tier.
- **Size added (gzip):** About 0.4 KB per icon.
- **Accessibility:** Hidden from screen readers by default; an icon-only button needs its own label.
- **Reduced motion:** Nothing moves by itself.
- **Maintenance:** Active; our version is from 2026-12-03. Built and opened in a browser on 2026-12-18 with 1.87.0.
- **Not checked:** keyboard use by hand, a screen reader, React below 19, other browsers than Chromium.
- **Source:** https://lucide.dev

### Phosphor

- **Use when:** The design needs several weights or two-tone icons from one family.
- **Not when:** A plain line set is enough, or the project has a set.
- **Nearest rival:** Lucide. Choose Phosphor only for its weights; it has had no release since May 2025.
- **Examples:** Brand that uses filled icons for the active state; Two-tone icons on a landing page.
- **Needs:** React >=16. Tailwind: Not needed. Other: None. Server: Use the /ssr entry in server components. Conflicts: None found.
- **Delivery:** npm package (`@phosphor-icons/react`; versions at the end of this page).
- **Licence:** MIT. Free to use and change in client work; keep the licence text.
- **Cost:** Free, no paid tier.
- **Size added (gzip):** 0 KB in server components through /ssr.
- **Accessibility:** Give an icon-only button its own label.
- **Reduced motion:** Nothing moves by itself.
- **Maintenance:** Quiet: no release for over a year; our version is from 2025-05-22. Built and opened in a browser on 2026-12-18 with 2.1.10.
- **Not checked:** keyboard use by hand, a screen reader, React below 19, other browsers than Chromium.
- **Source:** https://phosphoricons.com

### Tabler Icons

- **Use when:** An unusual icon is missing in Lucide; Tabler has almost 7,000.
- **Not when:** Lucide has what you need, or the project has a set.
- **Nearest rival:** Lucide. Tabler has more icons in a similar line style; Lucide comes with shadcn.
- **Examples:** Admin tool with many device and vehicle icons; Map legend with rare symbols.
- **Needs:** React >=16. Tailwind: Not needed. Other: None. Server: Renders on the server. Conflicts: None found.
- **Delivery:** npm package (`@tabler/icons-react`; versions at the end of this page).
- **Licence:** MIT. Free to use and change in client work; keep the licence text.
- **Cost:** Free, no paid tier.
- **Size added (gzip):** 0 KB when used in server components.
- **Accessibility:** Give an icon-only button its own label.
- **Reduced motion:** Nothing moves by itself.
- **Maintenance:** Active; our version is from 2026-12-01. Built and opened in a browser on 2026-12-18 with 3.55.0.
- **Not checked:** keyboard use by hand, a screen reader, React below 19, other browsers than Chromium.
- **Source:** https://tabler.io/icons

## Toast (`toast`)

People say: notification, snackbar, "saved" message, confirmation that disappears.

| Order | Choice | When |
| --- | --- | --- |
| 1 | No new library. Show the text next to the action, in an element with role="status" (or "alert" for an error). | One message in one place, or an error people must act on. |
| 2 | Keep what the project has | It already has one of: sonner, react-hot-toast, react-toastify, notistack |
| 3, default | Base UI toast | Project on Base UI, or without a base |
| 4 | Sonner | Project on Radix or another base |

### Base UI toast

- **Use when:** The project is on Base UI or shadcn with Base UI, or has no base yet.
- **Not when:** The project is on Radix or another base: use Sonner.
- **Nearest rival:** Sonner. Base UI toast needs no extra package in a Base UI project; Sonner fits any base.
- **Examples:** "Profile saved" messages that stack and go away; Undo button after deleting a row.
- **Needs:** React >=17. Tailwind: Not needed. Other: Through shadcn: the part `toast`. Server: Renders on the server. Conflicts: A second component base in a Radix project.
- **Delivery:** npm package and copied code (`@base-ui/react`; versions at the end of this page). shadcn parts: toast.
- **Licence:** MIT. Free to use and change in client work; keep the licence text.
- **Cost:** Free, no paid tier.
- **Size added (gzip):** 27 KB through shadcn.
- **Accessibility:** Announced to screen readers by design; no axe finding. Keyboard test passed: show a toast.
- **Reduced motion:** Still slides under reduced motion; add a guard.
- **Maintenance:** Active; our version is from 2026-10-09. Built and opened in a browser on 2026-12-18 with 1.9.0.
- **Not checked:** a screen reader, React below 19, other browsers than Chromium.
- **Source:** https://base-ui.com/react/components/toast

### Sonner

- **Use when:** The project is on Radix or another base and needs messages that stack.
- **Not when:** The project is on Base UI: its own toast is there.
- **Nearest rival:** Base UI toast. Sonner stands alone and brings no base.
- **Examples:** Save messages in a shadcn project on Radix; Upload progress message in a Headless UI app.
- **Needs:** React >=18. Tailwind: Not needed. Other: Place its Toaster once in the layout. Server: Renders on the server. Conflicts: None found.
- **Delivery:** npm package (`sonner`; versions at the end of this page).
- **Licence:** MIT. Free to use and change in client work; keep the licence text.
- **Cost:** Free, no paid tier.
- **Size added (gzip):** 9 KB.
- **Accessibility:** Uses a live region; no axe finding. Keyboard test passed: show a toast.
- **Reduced motion:** Stops under reduced motion.
- **Maintenance:** Active; our version is from 2026-08-09. Built and opened in a browser on 2026-12-18 with 2.0.8.
- **Not checked:** a screen reader, React below 19, other browsers than Chromium.
- **Source:** https://sonner.emilkowal.ski

## Drawer (`drawer`)

People say: bottom sheet, side panel, slide-over, swipe to close.

| Order | Choice | When |
| --- | --- | --- |
| 1 | No new library. Use the dialog the project has, or the browser's dialog element. | A question or short form in the middle of the screen. |
| 2 | Keep what the project has | It already has something for this job |
| 3, default | Base UI Drawer | Panel from an edge that can be dragged away |

If no choice fits the project: Use the dialog of the base the project has, placed at the edge (in shadcn: the part "sheet"). Offer the Base UI Drawer only when dragging it away is a must, with the warning about a second base and a separate yes.

### Base UI Drawer

- **Use when:** A panel slides in from an edge and the user can drag it away, mostly on phones.
- **Not when:** A question in the middle of the screen: that is a dialog.
- **Nearest rival:** Vaul. Vaul is unmaintained. On Base UI, shadcn replaced it with this one; its Radix version still installs Vaul.
- **Examples:** Product filters as a sheet on phones; Cart that slides in from the right.
- **Needs:** React >=17. Tailwind: Not needed. Other: Through shadcn on Base UI: the part `drawer`. Server: Renders on the server. Conflicts: A second component base in a Radix project. Never add the shadcn part `drawer` there: it installs Vaul.
- **Delivery:** npm package and copied code (`@base-ui/react`; versions at the end of this page). shadcn parts: drawer.
- **Licence:** MIT. Free to use and change in client work; keep the licence text.
- **Cost:** Free, no paid tier.
- **Size added (gzip):** 43 KB through shadcn.
- **Accessibility:** Keeps focus inside and closes with Escape by design; no axe finding. Keyboard test passed: open, focus stays inside, Escape.
- **Reduced motion:** Still slides under reduced motion; add a guard.
- **Maintenance:** Active; our version is from 2026-10-09. Built and opened in a browser on 2026-12-18 with 1.9.0.
- **Not checked:** a screen reader, React below 19, other browsers than Chromium.
- **Source:** https://base-ui.com/react/components/drawer

## Command menu (`command-menu`)

People say: Cmd+K, command palette, quick switcher, find by typing.

| Order | Choice | When |
| --- | --- | --- |
| 1 | No new library. Add a plain search field that filters the list. | A short list on one page, under about 50 entries, without actions. |
| 2 | Keep what the project has | It already has one of: cmdk, kbar |
| 3, default | cmdk | Palette with pages and actions |
| 4 | Base UI Autocomplete | Field with suggestions in a Base UI project |

### cmdk

- **Use when:** A Cmd+K palette: jump to pages and run actions by typing.
- **Not when:** A short list to filter: a search field is enough.
- **Nearest rival:** Base UI Autocomplete. cmdk ranks fuzzy matches and groups them; Autocomplete is a field with suggestions.
- **Examples:** Palette over 100 pages and actions; Quick switcher between customers.
- **Needs:** React >=18. Tailwind: Not needed. Other: Through shadcn: the part `command`. Carries a Radix dialog inside. Server: Renders on the server. Conflicts: None found.
- **Delivery:** npm package and copied code (`cmdk`; versions at the end of this page). shadcn parts: command.
- **Licence:** MIT. Free to use and change in client work; keep the licence text.
- **Cost:** Free, no paid tier.
- **Size added (gzip):** 17 KB alone, 51 KB with the shadcn part.
- **Accessibility:** Keyboard use is its purpose; give it a label; no axe finding. Keyboard test passed: type, choose, Enter.
- **Reduced motion:** Nothing moves by itself.
- **Maintenance:** Quiet: no release since March 2025; our version is from 2025-03-14. Built and opened in a browser on 2026-12-18 with 1.1.1.
- **Not checked:** a screen reader, React below 19, other browsers than Chromium.
- **Source:** https://github.com/pacocoursey/cmdk

### Base UI Autocomplete

- **Use when:** A search field with suggestions in a Base UI project, without another package.
- **Not when:** A full palette with actions and fuzzy ranking.
- **Nearest rival:** cmdk. Autocomplete adds no package to a Base UI project.
- **Examples:** Jump-to-customer field in the header; City field with suggestions.
- **Needs:** React >=17. Tailwind: Not needed. Other: None. Server: Renders on the server. Conflicts: A second component base in a Radix project.
- **Delivery:** npm package (`@base-ui/react`; versions at the end of this page).
- **Licence:** MIT. Free to use and change in client work; keep the licence text.
- **Cost:** Free, no paid tier.
- **Size added (gzip):** 43 KB.
- **Accessibility:** No axe finding. Keyboard test passed: type, arrow, Enter.
- **Reduced motion:** You write the animation, so you add the reduced-motion rule.
- **Maintenance:** Active; our version is from 2026-10-09. Built and opened in a browser on 2026-12-18 with 1.9.0.
- **Not checked:** a screen reader, React below 19, other browsers than Chromium.
- **Source:** https://base-ui.com/react/components/autocomplete

## Versions we inspected

Install these and no other version. If the project has a package already, its version stays.

| Package | Released | Licence | Signed build | Security check |
| --- | --- | --- | --- | --- |
| `shadcn@4.24.0` | 2026-12-03 | MIT | Yes | No install script. No advisory for this version in npm audit, OSV or the repository on 2026-12-18. Its own dependencies are ranges; a normal install on that day resolved to fixed versions. |
| `@base-ui/react@1.9.0` | 2026-10-09 | MIT | Yes | No install script. No advisory for this version in npm audit, OSV or the repository on 2026-12-18. |
| `class-variance-authority@0.7.1` | 2024-11-26 | Apache-2.0 | No | No install script. No advisory for this version in npm audit, OSV or the repository on 2026-12-18. |
| `tw-animate-css@1.5.0` | 2026-12-15 | MIT | Yes | No install script. No advisory for this version in OSV or the repository on 2026-12-29. |
| `cn@0.5.2` | 2026-11-02 | MIT | Yes | No install script. No advisory for this version in npm audit, OSV or the repository on 2026-12-18. |
| `lucide-react@1.87.0` | 2026-12-03 | ISC | Yes | No install script. No advisory for this version in npm audit, OSV or the repository on 2026-12-18. |
| `react-aria-components@1.23.0` | 2026-12-02 | Apache-2.0 | No | No install script. No advisory for this version in npm audit, OSV or the repository on 2026-12-18. |
| `sonner@2.0.8` | 2026-08-09 | MIT | No | No install script. No advisory for this version in npm audit, OSV or the repository on 2026-12-18. |
| `cmdk@1.1.1` | 2025-03-14 | MIT | No | No install script. No advisory for this version in npm audit, OSV or the repository on 2026-12-18. |
| `@phosphor-icons/react@2.1.10` | 2025-05-22 | MIT | No | No install script. No advisory for this version in npm audit, OSV or the repository on 2026-12-18. |
| `@tabler/icons-react@3.55.0` | 2026-12-01 | MIT | Yes | No install script. No advisory for this version in npm audit, OSV or the repository on 2026-12-18. |
