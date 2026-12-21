# ADR 0107: Story animation is our own Skill, and each example picture names its model and licence

- **Status**: Proposed, 2026-12-21.
- **Written by**: an AI session (Team ANIMATION, reviewed by Team SCOUT).
- **Extends**: the triage of [ADR 0088](0088-creative-tech-triage.md) and the fixed brief lines of ADR 0100, ADR 0103 and [ADR 0105](0105-coded-music-has-one-guide-and-stands-beside-the-model.md).

## Context

The maintainer asked for a local way to make short animated stories: several shots with the same characters, 10 to 60 seconds, made with models or code on the user's own computer. They attached a Skill from another source as an idea. That Skill names no licence, so none of its text, prompts or pictures may enter this repository.

The agency had pieces of this job, but no single place for it. `creative-direction` has look cards for single pictures, but not for figures that must stay the same from shot to shot. `generative-media-prompting` makes one clip from one picture. `motion-design-direction` is for product films and moving type.

Style words without pictures were not enough. A reader cannot judge a look from its description, and the words often failed in ways only a picture shows: a word about figures in the look put people into an empty place, and words asking for a base and a bicycle gave the figure a base and a bicycle.

## Decision

1. **Our own Skill, `story-animation`, under Apache-2.0.** It has its own `LICENSE` file. Its text is written here. A check for shared runs of six words against the attached Skill finds none. The order is fixed: story, characters, the empty place, one picture for each shot, the user's yes, and only then clips.
2. **24 style pages with the same nine parts.** Each page has the look to paste into every prompt, the figures, light and camera, what to keep the same, a character prompt, a place prompt, what goes wrong, what code can do, and the pictures. No page names an artist, studio, film or brand. Each "It goes wrong as" section opens with a "How sure" line that says what was seen and what is only expected.
3. **Every page shows one figure sheet and one empty place, and names the model and licence of each picture.** They are small WebP files of at most 80,000 bytes each, 48 files and about 2.8 MB in all. Beside each picture the page names the model, the workflow, the seed and the licence, with the date it was read. The default route is MOSS-Image (Apache-2.0) at seed 11, with at most three tries. Recorded exceptions:
   - **Neon tubes, both pictures: Ideogram 4.6.** The maintainer chose it; it keeps tube shapes from turning into letters.
   - **Illuminated manuscript, both pictures: FLUX 3 klein.** The maintainer judged it closest to the look. The page names Ideogram 4.6 as a second route.
   - **Cel anime, the place: FLUX 3 klein.** Three MOSS-Image tries put people into the empty place. FLUX 3 klein is the second route that the batch's rule allows.
   - **Miniature diorama, the figure: Ideogram 4.6.** On 2026-12-21 the maintainer gave the order to try: new words, then other seeds, then FLUX 3 klein, then Ideogram 4.6. Only Ideogram 4.6 gave the figure alone on a plain ground.

   A page with such a picture says so in its `## Pictures` section. The note gives the terms as they were read, says that the picture is not under the Skill's Apache-2.0 licence, and says that the same terms go with it:
   - **Ideogram 4.6 Non-Commercial Model Agreement**, as summarised 2026-12-21: commercial use only below US$1,000,000 yearly revenue, no hosted service, and generated images may not be used to train a competing model.
   - **FLUX Kommunity License v1.0**, from the pinned `LICENSE.md` read 2026-12-12: commercial use only by users under US$5,000,000 yearly revenue with affiliates, every output filtered or reviewed before it is shared, AI use disclosed where the law asks, no use of outputs to train or improve a model that does a similar job, and the maker may end the licence on notice.

   The styles index names every look that has such a picture, with its model. A test fails if a page or the index loses its note.
4. **The pictures are references, not results.** The maintainer judges them by eye. An AI judge is not used to choose among them.
5. **The lead passes one fixed `Story animation` line** in the brief of each creative who makes a part of such a film. Both lead files hold it word for word, and the native brief template asks for it. A test pins all three.
6. **The Skill is in the `digital-agency` and `full` Bundles.**
7. **No hook in the crew Workflow yet.** The crew sheet of PR 424 (ADR 0106 in that PR) is not merged. The Skill already says to fill a crew sheet when one exists. The hook in the Workflow follows after that PR merges.

## Consequences

- **Some pictures in this Apache-2.0 repository are under other terms.** Six of the 48 are: both neon tube pictures, both manuscript pictures, the cel anime place and the diorama figure. Each says so where it is shown, and so does the index. A user who copies one takes its terms with it.
- **The Ideogram terms are a summary.** The licence file is behind a sign-in, and we did not read it. The maintainer gave the summary and said the pages may show the pictures. The note says "as summarised", with the date.
- **What the pictures prove is small.** Each look was tried with one seed and at most a few tries, by one judge. No style is tested in motion yet, and the "In code" grades are expected, not built.
- **The repository grows by about 2.8 MB of pictures.** A new style adds two files of at most 80,000 bytes each.
- **The second routes cost a look.** Ideogram 4.6 and FLUX 3 klein are not under Apache-2.0. A user who needs Apache-2.0 for every picture writes their own words for those four looks and checks the result.
