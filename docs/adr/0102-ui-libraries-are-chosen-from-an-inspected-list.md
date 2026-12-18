# ADR 0102: UI libraries are chosen from an inspected list, and "none" is an answer

- **Status**: Proposed, 2026-12-18. The maintainer approved the list of libraries before anything was written.
- **Written by**: an AI session (the team lead of Plan 055).
- **Plan**: [Plan 055](../../plans/055-ui-library-triage.md), with the security, build and choice results.

## Context

Our front-end agents chose UI libraries from memory. In the choice test of Plan 055, fresh sessions without help named packages that have ended (Vaul, the old dnd-kit, `ai-elements`), wrote `shadcn@latest` in most install commands, and added parts to projects that needed none.

`ui-sdk-on-demand` decides about one library. `external-skill-catalog` lists outside Skills. Neither helps with a table, a chart or a date picker.

## Decision

1. **One Skill, `ui-library-triage`, holds the choice.** Twenty jobs, each with one default, at most two alternatives, and a test for "no new library". A library that is already in the project stays.
2. **Only inspected versions.** Every package has an exact version that is at least 14 days old, with its licence, install scripts and advisories read. Copied code has a commit at least 14 days old and a hash for each file. The pins are rows in `registry/tested-pins.json`, so `workflow-follow-pins` keeps them current.
3. **One source for the facts.** `references/libraries.json` holds them. The pages are generated from it, and a test fails when they differ. The script reads the project and prints the options; it installs nothing.
4. **The specialist returns a card, the lead asks, the front-end architect installs.** Nothing is installed or copied before the user's yes.
5. **The lead's brief names the Skill.** The roles have a row for it too, but a row alone did not make a role open a Skill in earlier live tests.
6. **Refused libraries are named with the reason and the replacement.** Paid parts are named and never the default.
7. **UI SDK stays with `ui-sdk-on-demand`.** The new Skill hands over to it.

## Consequences

- The list is short on purpose. A library outside it can still be used: the Skill says that we did not inspect it, and the lead asks.
- The list ages. New versions come in through the weekly pin check, copied code through the monthly one. Both need a new build test before the page may call them tested.
- shadcn's own registry has no versions. Its parts are compared by hash, and a changed part is shown to the user first. On 2026-12-18 its Base UI calendar ignored the arrow keys; the Skill names the fix.
- The "no new library" tests are ours. One of them disagreed with our own scenario: four icons in a Vue app.
- Vue, Svelte and plain HTML have names only, without a tested version.

## Not chosen

- **A larger catalogue.** It would decide less and age faster.
- **Adding the libraries to `external-skill-catalog`.** That catalogue pins Skills, which are instructions; a library is code in the user's product.
- **Letting the shadcn CLI fetch Magic UI, React Bits and affectUI.** It takes them from their live sites, so nobody could say which version was read.
