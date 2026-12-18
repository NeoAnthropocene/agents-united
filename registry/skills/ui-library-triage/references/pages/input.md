# Fundamentals: input

<!-- Generated from libraries.json by scripts/ui-library-pages.mjs. Do not edit. -->

Checked on 2026-12-18 by Plan 055 lead (Claude Opus 5.5).

## Forms (`forms`)

People say: validation, wizard, multi-step form, field errors.

| Order | Choice | When |
| --- | --- | --- |
| 1 | No new library. Use React 19 form actions (useActionState) with browser checks, and check again on the server. | Up to about five fields without steps or fields that depend on each other. |
| 2 | Keep what the project has | It already has one of: react-hook-form, @tanstack/react-form, @conform-to/react, formik, react-final-form |
| 3, default | React Hook Form with Zod | Long, stepped or changing forms |
| 4 | TanStack Form | Full type safety, or a TanStack project |

### React Hook Form with Zod

- **Use when:** More than about five fields, steps, fields that depend on each other, or lists of fields.
- **Not when:** A contact form: React 19 form actions are enough.
- **Nearest rival:** TanStack Form. React Hook Form has the widest use and shadcn recipes; TanStack Form has stricter types.
- **Examples:** Supplier form: 30 fields in 4 steps; Invoice editor with a growing list of lines.
- **Needs:** React >=16. Tailwind: Not needed. Other: None. Server: Fields render on the server; checking runs in the browser, so check again on the server. Conflicts: None found.
- **Delivery:** npm package (`react-hook-form`, `@hookform/resolvers`, `zod`; versions at the end of this page).
- **Licence:** MIT. Free to use and change in client work; keep the licence text.
- **Cost:** Free, no paid tier.
- **Size added (gzip):** 43 KB with Zod.
- **Accessibility:** You connect each error to its field (aria-invalid, aria-describedby); our test form had no axe finding. Keyboard test passed: an empty form shows its errors.
- **Reduced motion:** Nothing moves by itself.
- **Maintenance:** Active; our version is from 2026-11-11. Built and opened in a browser on 2026-12-18 with 7.92.0.
- **Not checked:** a screen reader, React below 19, other browsers than Chromium.
- **Source:** https://react-hook-form.com

### TanStack Form

- **Use when:** A large form where full type safety matters, or a project already on TanStack.
- **Not when:** You want ready shadcn recipes quickly.
- **Nearest rival:** React Hook Form with Zod. TanStack Form types every field name and takes Zod without an adapter.
- **Examples:** Insurance form with deeply nested data; TanStack Start app with server checks.
- **Needs:** React >=17. Tailwind: Not needed. Other: None. Server: Fields render on the server; check again on the server. Conflicts: None found.
- **Delivery:** npm package (`@tanstack/react-form`, `zod`; versions at the end of this page).
- **Licence:** MIT. Free to use and change in client work; keep the licence text.
- **Cost:** Free, no paid tier.
- **Size added (gzip):** 45 KB with Zod.
- **Accessibility:** You connect each error to its field; our test form had no axe finding. Keyboard test passed: an empty form shows its errors.
- **Reduced motion:** Nothing moves by itself.
- **Maintenance:** Active; our version is from 2026-11-26. Built and opened in a browser on 2026-12-18 with 1.33.6.
- **Not checked:** a screen reader, React below 19, other browsers than Chromium.
- **Source:** https://tanstack.com/form

## Dates (`dates`)

People say: date picker, calendar, date range, booking.

| Order | Choice | When |
| --- | --- | --- |
| 1 | No new library. Use the browser's date field: input type="date", with min and max. | One plain date, such as a birthday or a due date. A stay from one day to another is a range: use the calendar. |
| 2 | Keep what the project has | It already has one of: react-day-picker, react-aria-components, react-datepicker, @mui/x-date-pickers |
| 3, default | React DayPicker | Ranges, blocked days, month view |
| 4 | React Aria Components (dates) | Typed dates, other calendars, or a React Aria project |

### React DayPicker

- **Use when:** A range, blocked days or a month view.
- **Not when:** One plain date such as a birthday: the browser field is faster to fill in.
- **Nearest rival:** React Aria Components. DayPicker is a calendar in any base; React Aria also gives typed date fields and other calendars.
- **Examples:** Check-in and check-out without past days; Report filter from one day to another.
- **Needs:** React >=16. Tailwind: Not needed. Other: Through shadcn: the part `calendar`. shadcn asks for the newest version, so put our pin back. Its Base UI version ignores the arrow keys (seen 2026-12-18): pass ref={ref} to the Button inside CalendarDayButton. The Radix version has it. Server: Renders on the server. Conflicts: None found.
- **Delivery:** npm package and copied code (`react-day-picker`, `date-fns`; versions at the end of this page). shadcn parts: calendar.
- **Licence:** MIT. Free to use and change in client work; keep the licence text.
- **Cost:** Free, no paid tier.
- **Size added (gzip):** 20 KB, 36 KB with the shadcn part.
- **Accessibility:** Arrow keys choose a day in the plain calendar, and in the shadcn part after the fix under Needs. axe reports that the day button label ("Tuesday, December 1st") does not contain the visible "1" as shown. Keyboard test passed: move to a day and choose it.
- **Reduced motion:** Nothing moves by itself.
- **Maintenance:** Active; our version is from 2026-09-30. Built and opened in a browser on 2026-12-18 with 10.0.2.
- **Not checked:** a screen reader, React below 19, other browsers than Chromium.
- **Source:** https://daypicker.dev

### React Aria Components (dates)

- **Use when:** People type dates, use another calendar or language, or the project is on React Aria.
- **Not when:** The project is on another base and needs one calendar.
- **Nearest rival:** React DayPicker. React Aria has typed date fields and 13 calendars, but brings a whole base.
- **Examples:** Hospital form where staff type dates; Planner with Hijri and Gregorian dates.
- **Needs:** React >=16. Tailwind: Not needed. Other: None. Server: Renders on the server. Conflicts: A second component base.
- **Delivery:** npm package (`react-aria-components`; versions at the end of this page).
- **Licence:** Apache-2.0. Free to use and change in client work; keep the licence and notices.
- **Cost:** Free, no paid tier.
- **Size added (gzip):** 98 KB for select, dialog and date picker together.
- **Accessibility:** The widest documented support; no axe finding. Keyboard test passed: typed date and calendar.
- **Reduced motion:** Nothing moves by itself.
- **Maintenance:** Active; our version is from 2026-12-02. Built and opened in a browser on 2026-12-18 with 1.23.0.
- **Not checked:** a screen reader, React below 19, other browsers than Chromium.
- **Source:** https://react-spectrum.adobe.com/react-aria/DatePicker.html

## Versions we inspected

Install these and no other version. If the project has a package already, its version stays.

| Package | Released | Licence | Signed build | Security check |
| --- | --- | --- | --- | --- |
| `shadcn@4.24.0` | 2026-12-03 | MIT | Yes | No install script. No advisory for this version in npm audit, OSV or the repository on 2026-12-18. Its own dependencies are ranges; a normal install on that day resolved to fixed versions. |
| `react-aria-components@1.23.0` | 2026-12-02 | Apache-2.0 | No | No install script. No advisory for this version in npm audit, OSV or the repository on 2026-12-18. |
| `react-hook-form@7.92.0` | 2026-11-11 | MIT | No | No install script. No advisory for this version in npm audit, OSV or the repository on 2026-12-18. |
| `@hookform/resolvers@7.0.10` | 2026-11-30 | MIT | No | No install script. No advisory for this version in npm audit, OSV or the repository on 2026-12-18. |
| `zod@4.6.7` | 2026-10-12 | MIT | Yes | No install script. No advisory for this version in npm audit, OSV or the repository on 2026-12-18. |
| `@tanstack/react-form@1.33.6` | 2026-11-26 | MIT | Yes | No install script. No advisory for this version in npm audit, OSV or the repository on 2026-12-18. |
| `react-day-picker@10.0.2` | 2026-09-30 | MIT | Yes | No install script. No advisory for this version in npm audit, OSV or the repository on 2026-12-18. |
| `date-fns@4.4.0` | 2026-05-29 | MIT | No | No install script. No advisory for this version in npm audit, OSV or the repository on 2026-12-18. |
