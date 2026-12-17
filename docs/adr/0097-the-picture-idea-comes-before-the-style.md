# ADR 0097: The picture idea comes before the style, and there is one choice

- **Status**: Accepted, 2026-12-17. The maintainer decided that the question belongs to every visible piece. The `Making` line was taken out again on the same day, after the list test below. The fourth comparison tested points 1 to 5 and showed no gain by the rule that was set before it. The maintainer said "Improve and retest"; points 6 to 8 are that improvement. Two trials on the old briefs showed no better layouts, so no new test was started. The offer with styles and the `Layout` line are replaced by the repair below. The fifth comparison gave it a hint, not a clear gain.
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

1. **The idea comes first.** The lead writes three different picture ideas, each on what people see, before it opens the list of styles. Each idea then gets the one style that serves it, or none (replaced by the picture alone below).
2. **One choice.** The user chooses an idea, changes one, or leaves it to the lead. The lead offers no looks, 3D looks or movements. Their pages stay for people who browse, and a user who names one gets it in their own words (for 3D and movement, replaced for a time by `Making` below).
3. **The brief always carries the picture.** A `Picture` line stands in every brief of a piece that someone will see, also when nobody was asked. A `Direction` line stands under it only when there is a style or a wish. Where the two disagree, the picture wins.
4. **The script prints only what belongs in the brief.** It checks that there are three different ideas, that their styles come from different families, and that no look is taken for a style. The family check is replaced by the ban on styles in offers below. It no longer draws styles by chance.
5. **The pages of ADR 0096 are not evidence.** They may come back into the lead's work only when a comparison shows that they help.

## After the fourth comparison (2026-12-17)

Five new briefs, `dev` against points 1 to 5, the lead deciding in both. The maintainer, without labels, would send ours in two of five and found ours less generic in three, `dev` in one. Codex would send ours in three, found ours less generic in four, and found the typography and layout of `dev` better in four. What the records show:

- In the jobs that were read, the lead sent the first version back once, each time for a detail of the picture (a sign, a hand, a heap), and never for the headline or the layout.
- The style added things to the picture: scenery to a tin-can telephone, a heap to thirty bottles that could no longer be counted.
- The printed line said "the user chose this idea" although the user had left it to the lead. One poster had a colour that was not approved, in a small ring.

So:

6. **Simple pictures win over rich ones.** An idea has one main subject, can be made well with the means of the job, and keeps a number countable. A style has to make the idea simpler or clearer; `none` is as good.
7. **The headline is half of the poster.** A printed `Layout` line (replaced by `Words` below) asks for two quick layouts, compared 270 px wide, before any detail, and for clear space and an even margin around the smaller lines. In a first trial of this line the headlines grew and the smaller lines were squeezed in. The lead looks at the small copy first, and a layout fault comes before a detail.
8. **The record and the brief say who chose**, the user or the lead.

### The trials of points 6 to 8 (2026-12-17)

The five old briefs again, against the `dev` posters of the fourth comparison, without labels. The judges were Codex, twice with the sides changed, and Antigravity, once. The maintainer did not judge these. The count is how often a judge took the new poster.

| | Would send | Less generic | Better made | Better typography and layout |
| --- | --- | --- | --- | --- |
| First trial, five briefs | 9 of 15 | 12 of 15 | 9 of 15 | 5 of 15 |
| Second trial, this text (more words on margins and craft), four briefs | 3 of 12 | 8 of 12 | 7 of 12 | 4 of 12 |

- The step makes posters less generic, and it costs typography and layout. More instructions did not repair that. The judges most often named a second line that was too small, or squeezed in.
- The maintainer then looked at the second trial, knowing which it was, and liked its story telling and originality best of all, apart from type and layout. So the second text is the one that is kept. Its fifth job, the bakery, was not judged: it was still building a 3D loaf after more than fifteen minutes.
- These counts are weak evidence. The briefs were the ones that the text was improved on, there was one poster for each, and Codex changed its "would send" in two of five pairs of the first trial when the sides were changed.
- In every recorded job that used the step, the lead read the list of styles and nobody opened an example picture or a gallery page. All four posters of the second trial were made with no style. The creatives are never led to the looks, 3D looks or movements. So these results say nothing yet about what the gallery can do; whether it helps or only confuses is under review.

## The repair after an advisor's review (2026-12-17)

In 17 recorded offers, no agent opened an example picture. One style appeared in 12 offers, another in 9. All four posters the maintainer liked best had no style.

- Both leads ask one question with three pictures and a recommendation. When the user leaves it to the lead or nobody can be asked, the lead records its best idea with `--by lead`.
- Every brief gets `Picture`. Only a style or wish the user named adds `Direction`. The picture wins. The lead sends the first proof back once for the most serious fault.
- Only the maker setting the words gets `Words` and checks the small copy. Through `Making`, the motion and 3D designers choose a movement or 3D look that fits, open its picture before building and report their choice. The motion designer includes the sound.

- The renderer of `coded-art-production` measures the words: size, contrast and distance from the edge. On 14 finished posters of the earlier trials it warned about three, each for a line that a person can see is too small or squeezed in.

### The trials of this form (2026-12-17)

The five old briefs again, against the same `dev` posters, without labels. Codex and Antigravity judged, each twice with the sides changed. The maintainer did not judge these.

| New poster preferred | Would send | Less generic | Better made | Typography and layout |
| --- | --- | --- | --- | --- |
| Third trial, five briefs | 11 of 20 | 16 of 20 | 12 of 20 | 9 of 20 |
| Fourth trial, the kept text, five briefs | 16 of 20 | 18 of 20 | 17 of 20 | 8 of 20 |

- In one film job and one 3D job, every maker listed its own shelf, opened one entry and looked at its picture before building. The maintainer watched the film: usable, with one fault, no driver in the bus.
- In the third trial all five headlines stood at the top left, and two of seven records said that the user chose what the lead chose. So `Words` now lets the picture place the block, and `pick` refuses to record without `--by user` or `--by lead`. All five records of the fourth trial were right.
- Typography and layout stay level with `dev` at best.
- The evidence is still weak: the same five briefs that the text was improved on, one poster for each, and two AI judges that do not agree with each other (Codex would send 6 of 10, Antigravity 10 of 10).

### The fifth comparison (2026-12-17)

Another AI session ran it: five new briefs that the writer of this text had not seen, `dev` (`d3a3af98`) against `ff0e4904`, one poster each, the lead decides. The maintainer judged first and without labels, Codex after. The rule was set before: "would send" in four of five is a clear gain, three is a hint.

| New poster preferred | Would send | Less generic | Typography and layout |
| --- | --- | --- | --- |
| Maintainer | 3 of 5 | 5 of 5 | not asked |
| Codex, the same in both rounds | 4 of 5 | 4 of 5 | 1 of 5 |

- So it is a hint, not a clear gain. Three of five can be chance.
- The maintainer named the picture idea as the main reason in all five, for and against.
- In both posters that lost, the picture does not show what the words are about: no smoke alarm above "Test your smoke alarm every month", and a sleeping dog under "He already knows his name". This is the reading of the AI session that wrote this text, not a reason that the maintainer gave.
- The five jobs took about 21 minutes against 9 for `dev`.
- All lines reached the right makers word for word, every record said that the lead chose, and no final poster had a word warning left.
- Not tested: whether the posters get better when a user chooses the picture. In every comparison of this form the lead decided.

The session that ran the test advised to offer the step on request only. The maintainer knew that and the result, and chose the question for every visible piece. The complaint that started this work was generic pictures, and the new version was less generic in all five.

### The list test: the makers' own lists go out of the briefs (2026-12-17)

Two films and two 3D objects, each made twice from the merged version: with the `Making` line and without it. The picture idea was fixed and the same in both. The maintainer judged first and without labels, then Codex and Antigravity from frames and pictures. The rule was set before the first job: one win or none for `Making` takes the line out.

| Piece | Entry that the maker took | Maintainer sends | Reason | Codex and Antigravity send |
| --- | --- | --- | --- | --- |
| Clock film | `held-still` | without | the drawing | without |
| Tomato film | `time-passes` | without | the movement | without |
| Toy boat, 3D | `soft-balloon` | without | the composition | with |
| Teapot, 3D | none, "no entry fits" | no difference | | without |

- The teapot says nothing about the lists, because no entry was used. In the three others `Making` won none, and the maintainer found the chosen one less generic each time.
- A likely reason: both movements say that the camera stands still. The tomato film without the list starts close at the seed and pulls back, and that movement is why it was chosen. A ready recipe took the place of the maker's own answer to the picture. This is a reading by the AI session.
- So no printed line sends a maker to a list. The pages stay for people who browse and for a user who names an entry. The pointer to the film libraries stays, as the line `Film`.
- Limits: three pairs that count, one model at low effort. On 3D there is only one such pair, and the two AI judges saw it the other way.

## Consequences

- Less to read for the lead: one list of about 6,000 characters.
- The quality now depends on the lead's three ideas. Two written tests help (a stranger gets it in three seconds; the team can make it), but no program can check them.
- The `dev` leads already offered picture ideas by themselves in that comparison. So the new step may turn out to be no better than `dev`. Then the gallery should leave the lead's work altogether and stay a page for people.
- Five more pairs of the same kind would not settle the question. The next useful evidence is real work, where a user chooses the picture.
