# ADR 0086: An on-demand Skill catalog beside the copy route

- **Status**: Accepted, 2026-11-29, the maintainer's decisions D4 to D10 of Plan 053.
- **Builds on**:
  - [ADR 0023](0023-host-primitive-matrix-and-skill-intake.md) point 5: third-party Skills enter only through the intake procedure.
  - [ADR 0024](0024-licence-tiered-skill-intake.md): the licence tiers of that intake.
  - [`docs/skill-intake.md`](../skill-intake.md): the copy procedure itself.
  - [Plan 053](../../plans/053-creative-triage-catalog-pins-and-gap-skills.md): stream CAT (CAT-0 to CAT-2) and the decisions D4 to D10.
  - [ADR 0085](0085-one-tested-pins-list-and-the-follow-pins-routine.md): one tested-pins list and the follow-pins routine.

## Context

An outside Skill enters the repository today only by being copied into `registry/skills/` with provenance: ADR 0023 point 5, the licence tiers of ADR 0024 and the procedure `docs/skill-intake.md`. A copied Skill follows that procedure for licence, provenance, adaptation, host check, Bundle placement and wiring; the only other form ADR 0024 allows is a link-only pointer, for a blocked licence. That route is right for a Skill the repository adapts, and every copy is upkeep.

The Skill-gap research of 2026-11-27 to 2026-11-29 (`docs/research/2026-11-skill-gap/external-skill-catalog.md`) found many outside Skills worth offering that the repository should not adapt: about 194 entries for 3D alone, plus image, video, sound, frontend and general work. The research is a record; Plan 053 decides. Its stream CAT adds a second route: outside Skills are pinned through a catalog, not copied. The catalog is one Skill, built in step CAT-1 as `registry/skills/external-skill-catalog/`, wired first into the Bundles its entries name and `full`, and into every Bundle in CAT-2.

Each source carries a `git-commit` pin. The shared tested-pins list those pins live in is recorded by [ADR 0085](0085-one-tested-pins-list-and-the-follow-pins-routine.md); nothing of it is built here. This record is step CAT-0 of Plan 053 and changes documents only.

## Decision

1. **Two routes, one rule.** A copy in `registry/skills/` stays the route for Skills the repository adapts; ADR 0023 point 5, the tiers of ADR 0024 and `docs/skill-intake.md` apply to it unchanged. The catalog is the route for Skills the repository only points to: nothing of a pointed-to Skill is stored in the repository except its index entry, and the repository's duty there is the citation, not redistribution. If the repository later copies or adapts a pointed-to Skill, the copy goes through the intake procedure; a catalog entry for the same upstream stays only where it serves a different use, as D46 keeps one for the maker's hosted service beside the repository's own FLUX cards.

2. **One shared catalog (D4).** One catalog, `external-skill-catalog`, for all domains. Every Bundle carries it (Plan 053 CAT-2); it is first wired into the Bundles its entries name and `full` (CAT-1). A job opens only the entries file for its domain.

3. **Layout (D5).** `registry/skills/external-skill-catalog/` holds `SKILL.md`, `sources.json`, `entries/` with one file per domain or modality, `references/sources.md`, `references/picking.md` and `evals/`. Each source has a full 40-character commit in `sources.json` and one `git-commit` row in the tested-pins list of [ADR 0085](0085-one-tested-pins-list-and-the-follow-pins-routine.md).

4. **The fetch (D6).** One Skill is fetched on demand into `.agents-united/external-skills/` inside the user's project, in a folder named by source and short commit. Git is never required: text files come as plain downloads at the pinned commit, and a Skill with assets comes from GitHub's archive of that exact commit. Never from a branch name. The source's LICENSE file always comes along. A fetched copy is deleted once no project record names its commit.

5. **Licence (D7).** The licence risk is the user's; the repository's duty is the citation. Before a fetch the user sees one line with name, licence and pinned version for permissive licences, and a yes/no question only for share-alike or file-level copyleft (CC-BY-SA-4.0, MPL-2.0); a "no" skips that Skill. A missing LICENSE file is said as it is ("MIT claimed in frontmatter; no LICENSE file in repo").

6. **Scripts (D8).** Scripts in a fetched Skill are read before they are run. Python runs through `uv`. Three.js and GSAP come from the project's own pins, never from a CDN link in the fetched Skill.

7. **Version 1 content (D9).** Paid-service entries are in version 1 with `visible: false`, so the pin routine keeps tracking them. The 94 Blender Skills stay out of version 1; five Blender-free reference files are in.

8. **The marketing entries (D10).** The repository's marketing Skills count as in-house (no reference to `coreyhaines31/marketingskills` was found), so its two catalog entries are shown.

9. **The entries rule.** From CAT-1 on, each stream adds its own entries file; a source it introduces gets its `sources.json` row and its `git-commit` pin row in the same pull request. No entry without a source row, a full commit and a pin row (the "Catalog source" release gate of Plan 053).

10. **Checks.** The schema test checks sources, entries and Bundle names offline: every entry's source exists, every source has a pin row, and every Bundle an entry names exists in `registry/bundles.json`. That every path is present at the pinned commit is checked once at build time, outside CI (CAT-1 uses the GitHub API), and recorded in `references/sources.md`; the schema test stays offline so CI never depends on upstream.

## Consequences

- Less upkeep than a copy: an entry is a few lines naming a pinned commit, where a copy is a Skill to adapt, test and re-read at every upstream move.
- The follow-pins routine (Plan 053 PIN-2, monthly for Skill repositories) keeps the pins current. A bump that changes scripts, CDN links, hooks or lockfiles waits for a person's review.
- Listing cost: from CAT-2 the Skill sits in every Bundle, so its installed size per Bundle is measured in CAT-2 before that step merges.
- A pinned upstream can disappear. The fetch then fails and says so; there is no fallback to a branch.

## Alternatives considered

- **Copy every Skill in through the intake procedure.** The status quo. Right for adaptation, but a copy of that many Skills would be pure upkeep, and ADR 0024 blocks copying some licences outright.
- **One catalog per domain.** It would repeat sources and pin rows, and a job that spans domains (image and 3D share one source) would open several catalogs. D4 chose one shared catalog.
- **Unpinned links, a branch name or `main`.** A moving target: no reproducible fetch and no pin row for the routine to follow. Refused by D6.
- **A machine-wide cache of fetched Skills.** Fetched copies would outlive the project record that names their commit. D6 keeps them inside the project, deleted when no record names them.

## Not verified

No fetch has been run by a model; the fetch steps are written from the research, not executed. Model behaviour (picking an entry, showing the licence line, staying dormant until a job asks for an outside Skill) is unverified until a pilot (Plan 053 CAT-2).
