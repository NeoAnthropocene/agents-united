# ADR 0097: The picture idea comes before the style, and there is one choice

- **Status**: Proposed (2026-12-17). The maintainer asked to correct what went wrong in the third poster comparison first, to think again about the gallery, the looks and the 3D looks, and then to test once more. It waits for that test.
- **Written by**: an AI session (the team lead of Plan 054).
- **Changes**: [ADR 0095](0095-the-user-chooses-the-style-from-pictures.md), points 1, 2, 3 and 5, and [ADR 0096](0096-three-shelves-build-look-movement.md), points 1 and 5.

## Context

Another AI session compared nine posters on three briefs: `dev` without any style step (A), a style chosen by the user (B), and the same style with a look (C). The maintainer judged without labels: B beat A in none of the three briefs (one tie), and C came last in all three. A Gemini model judged the other way round for B. The rule that was fixed before the runs says: no gain.

What the records of the nine jobs show:

- The briefs of A told the designer what people see ("a spilled coffee has soaked a page; a clean copy stands beside it"). The briefs of B and C named a style and what it means, and no picture.
- With two lists, the lead took looks for styles in two of three jobs. With one list that never happened.
- Notes that the script printed "for you, not for the brief" reached the designer's brief once.
- A style and a look could contradict each other: "just before it happens" with mended pottery reads as "about to break again".
- Looks were offered that the job could not make well. The 3D designer once got the style in other words than the printed line.
- The lead read about 8,200 characters about styles in B, and 23,000 to 34,000 in C.

That the missing picture caused the weaker posters is our explanation. Three jobs do not prove it.

## Decision

1. **The idea comes first.** The lead writes three different picture ideas, each on what people see, before it opens the list of styles. Each idea then gets the one style that serves it, or none.
2. **One choice.** The user chooses an idea, changes one, or leaves it to the lead. The lead offers no looks, 3D looks or movements. Their pages stay for people who browse, and a user who names one gets it in their own words.
3. **The brief always carries the picture.** A `Picture` line stands in every brief of a piece that someone will see, also when nobody was asked. A `Direction` line stands under it only when there is a style or a wish. Where the two disagree, the picture wins.
4. **The script prints only what belongs in the brief.** It checks that there are three different ideas, that their styles come from different families, and that no look is taken for a style. It no longer draws styles by chance.
5. **The pages of ADR 0096 are not evidence.** They may come back into the lead's work only when a comparison shows that they help.

## Consequences

- Less to read for the lead: one list of about 6,000 characters.
- The quality now depends on the lead's three ideas. Two written tests help (a stranger gets it in three seconds; the team can make it), but no program can check them.
- The `dev` leads already offered picture ideas by themselves in that comparison. So the new step may turn out to be no better than `dev`. Then the gallery should leave the lead's work altogether and stay a page for people.
- The next comparison is `dev` against this version only, with new briefs, judged by the maintainer first and without labels, and it also asks which poster is less generic.
