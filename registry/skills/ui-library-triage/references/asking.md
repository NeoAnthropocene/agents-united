# The option card and the question

The specialist returns the card. The lead puts the question to the user word for word. A specialist never asks the user.

## The card

One card per job, in this order. Leave a letter out when it does not apply; the others keep theirs.

| Letter | Option | Always there |
| --- | --- | --- |
| A | No new library: what to do instead | Yes |
| B | Our default, or the option that fits this project | When one fits |
| C, D | The alternatives | At most two |

"Keep what the project has" replaces A when the project has something for the job. Mark exactly one option "(Recommended)". Each option has one or two plain sentences:

1. **What the user gets**, in their words, not the library's.
2. **The catch**: size, second base, licence limit, missing reduced motion, missing server output.
3. **Money**: free, or which part is paid.
4. **Licence for client work**, only when it limits something.

Then for the record: the exact package and version, what was not checked, and the fact that decided.

## Words

- Say "the parts your buttons and menus are built from", not "headless primitives".
- Say "adds 13 KB to the page", not "lightweight".
- Say "we did not test this with a screen reader", not "accessible".

## Example: a table

> The orders page needs sorting, filters and hidden columns.
>
> - **A. No new library.** A plain table. It cannot sort or filter.
> - **B. TanStack Table (Recommended).** Sorting, filters and column choice in your own look. Adds 13 KB. Free.
> - **C. AG Grid Community.** A finished grid that people can edit like a spreadsheet. Adds 334 KB. Free; row grouping and Excel export are paid.
>
> Which one should we use? May we also write the choice into the project's instructions file?

## Example: keep what is there

> The settings page needs a dialog, a select and a tooltip.
>
> - **A. Keep shadcn/ui on Radix, which the project uses (Recommended).** The three parts come from the same set.
> - **B. Base UI.** Not advised: it would be a second set beside the first, with its own focus handling and look.

## Example: the user names a refused library

> You asked for Vaul. Its author stopped maintaining it, so we do not install it. The Base UI Drawer does the same, also with dragging, and your project already has Base UI.

## When the answer is needed

- One option and no real choice (keep what is there, nothing installed): no question. Say what you do.
- An install, a copy, a second base, Tailwind, or a paid part: always a question, always before the step.
- Several jobs at once: one card per job, all in one message, with one question at the end.
- No answer: nothing is installed. Do the parts that need no library.
