# ADR 0104: Conform is held until its security fix is 14 days old

- **Status**: Accepted, 2026-12-18. The follow-up below is open.
- **Written by**: an AI session (the team lead of Plan 055), on the maintainer's word.
- **Look again**: from 2026-12-29.
- **Related**: [ADR 0102](0102-ui-libraries-are-chosen-from-an-inspected-list.md), [Plan 055](../../plans/055-ui-library-triage.md)

## Context

Conform is a form library. The maintainer approved it for `ui-library-triage` as the second alternative for the job `forms`, for forms that also work without JavaScript and are checked on the server.

On 2026-12-14 its authors published three high advisories. A crafted form can use up the server's processor or memory:

| Advisory | Packages | Affected | Fixed in |
| --- | --- | --- | --- |
| GHSA-59qx-6m7x-gp43 | `@conform-to/dom` | 1.21.4 and older | 1.21.5 |
| GHSA-9399-w7vh-cm69 | `@conform-to/dom`, `@conform-to/react` | 1.21.4 and older | 1.21.5 |
| GHSA-x5vv-57q7-hxg3 | `@conform-to/dom` | 1.21.4 and older | 1.21.5 |

Version 1.21.5 came out on 2026-12-14 at 22:57 UTC. The Skill offers only versions that are at least 14 days old, so no version passes both rules before 2026-12-28, 22:57 UTC.

## Decision

1. **Conform is held, not refused.** `libraries.json` lists it under `refused` with the kind `held`, the reason and the replacement: React Hook Form with Zod, or TanStack Form.
2. **No exception to the 14-day rule.** Two good options exist for the same job, so nobody has to wait.
3. **A project that already has Conform keeps it.** The script shows the reason, and the role says that 1.21.4 and older need an update to 1.21.5 or later. The project's owner decides.

## Follow-up, from 2026-12-29

Nothing starts by itself. Do these in order, and stop at the first that fails:

1. Read the advisories on the project's GitHub page again, not only `npm audit`: on 2026-12-18 neither `npm audit` nor OSV knew these three.
2. Choose the newest version that is at least 14 days old and has no open high advisory. Check licence, install scripts and the whole dependency tree with the rule in Plan 055.
3. Build it in a test page: install, type check, build, server rendering, size, keyboard, axe, and one form sent without JavaScript.
4. If all pass, move it in `references/libraries.json` from `refused` to `libraries`, add it to the alternatives of `forms`, and pin `@conform-to/react` and `@conform-to/zod`, with their rows in `registry/tested-pins.json`. Run `node scripts/ui-library-pages.mjs` and `node scripts/tested-pins.mjs`.
5. Add a choice scenario for a form that must work without JavaScript.
6. Set this ADR to Superseded or write the result here.

If it fails, write the new reason and the next date here. If it is still held after two checks, take it off the list and give it the kind `not offered`.

## Consequences

- `forms` has one alternative instead of two until then.
- The weekly pin check does not cover Conform, because a held library has no pin. This ADR is the only reminder.
