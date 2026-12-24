# Plan 055: UI library triage

Status: **In progress.** Written 2026-12-18. The maintainer approved the library list on 2026-12-18. The same day a Fable 5.2 worker judged the first draft ("go with changes"), and the lead checked its findings against the repository and upstream before changing the plan; see "What the review changed".

Base: origin/dev `99d9199f` (#409). Branch: `feature/ui-library-triage`.

## Goal

One Skill, `ui-library-triage`, that lets a front-end agent choose the right outside UI library for a job, explain the choice in plain words, and install it at a version we inspected and pinned. "No new library" and "keep what you have" are always among the answers.

Users: the front-end architect (general and agency versions), the UI designer, the design systems architect. The last two have no shell, so every fact must also be readable as a page.

## The approved list

| Job | Default | Alternatives | No library when |
| --- | --- | --- | --- |
| Component base | shadcn/ui on Base UI | Base UI alone; React Aria Components | The project has a base: keep it |
| Colours and fonts | Own design tokens | tweakcn theme; Refero Styles (inspiration only) | – |
| Toast | Base UI toast, through shadcn | Sonner (Radix projects) | One inline status message |
| Drawer | Base UI Drawer | none | A dialog is enough |
| Command menu | cmdk, through shadcn | Base UI Autocomplete | A plain search field |
| Animated numbers | NumberFlow | none | The number does not change on screen |
| AI chat | shadcn AI Elements | assistant-ui; affectUI free parts | – |
| Dashboard blocks | shadcn cards and charts | BoardUI free parts | – |
| Component motion | CSS | Motion; Animate UI | CSS is the default |
| Landing page effect | Magic UI | React Bits; Bencho free blocks | The page needs no effect |
| Data table | TanStack Table | AG Grid Community | A static table |
| Charts | Recharts | Apache ECharts | One bar or sparkline |
| Forms | React Hook Form with Zod | TanStack Form; Conform | Up to about five fields: React 19 actions |
| Dates | React DayPicker, through shadcn | React Aria Components | One plain date: the native field |
| Drag and drop | @dnd-kit/react | Pragmatic drag and drop | Up and Down buttons are enough |
| Long lists | TanStack Virtual | React Virtuoso | Under about 500 rows, or CSS `content-visibility` |
| Rich text | Tiptap | Lexical | A text area |
| Icons | Lucide | Phosphor; Tabler | The project has a set: keep it |
| Carousel | Embla | Swiper | CSS scroll snap |
| File upload | react-dropzone | Uppy | One file: the native field |

Not offered: Vaul (unmaintained), npm `ai-elements` (its README announces its end), npm `affectui` and `bencho` (unrelated packages with the same name), Skiper UI (three licence texts that disagree). Named but never installed automatically: Aceternity UI, 21st.dev, Beautiful UI (no public source to pin).

Vue, Svelte and plain HTML get one checked option per common job, or "none". They are checked for licence, age and known vulnerabilities, but not built, so they carry no tested version: the Skill names them, and the agent shows the version it proposes and waits for a yes.

| Job | Vue | Svelte | Plain HTML |
| --- | --- | --- | --- |
| Base and dates | Reka UI, shadcn-vue | Bits UI, shadcn-svelte | Browser dialog, popover and date field |
| Toast | vue-sonner | svelte-sonner | none |
| Tables | TanStack Table | TanStack Table | none |
| Long lists | TanStack Virtual | TanStack Virtual | CSS `content-visibility` |
| Forms | VeeValidate | Superforms | Browser validation |
| Drag and drop | none | svelte-dnd-action | SortableJS |
| Icons | Lucide (`@lucide/vue`) | Lucide (`@lucide/svelte`) | Lucide |
| Carousel | Embla | Embla | Embla |

## Design

| Part | What it holds |
| --- | --- |
| `SKILL.md` | The decision steps and a one-line index of the jobs in everyday words ("kanban" leads to drag and drop). At most 90 lines and 6,000 characters |
| `references/libraries.json` | The one source of facts: one record per library with every field the task asks for, including what was not checked |
| `references/index.md` and one page per layer | Generated from the JSON, for roles without a shell. A test fails when a page is stale |
| `references/not-offered.md` | Refused and named-only libraries, each with its reason and the replacement |
| `references/asking.md` | The option card, the question the lead asks, worked examples |
| `references/installing.md` | Command templates per package manager, copied code, licences, the record, and how to detect the project by hand. No version numbers |
| `scripts/ui-libraries.mjs` | `detect` (framework, versions, package manager, installed libraries, component base), `options` (cards for a job in this project), `verify-copy` (hash of copied files). Reads only; installs nothing |
| `evals/` | Two to five evals. The choice test lives under `tests/fixtures/` |

What makes the choice good is the output of `options` and the matching page, not the prose. Each card answers in this order: is a library needed at all (with the test for it), what the project already has and whether to keep it, then the default, then the alternatives. A refused name gets its reason and its replacement.

Rules of the data file:
- A pin is one `name@version` string, once per file, because the pin scanner and `workflow-follow-pins` both need that. Needs are ranges (`>=19`).
- Each record holds `builtAt` (the version and date of our build test) apart from the pin. A bumped pin whose build test is older says so on the page.
- A newer or different version already in the project wins. The Skill never downgrades and never swaps a library that works.

Who does what when the Skill is used: the UI designer and the design systems architect have no shell, so they return the option card; the lead asks; the front-end architect installs.

Boundaries: hands over to `ui-sdk-on-demand` when the user names UI SDK, or when there is no base and UI SDK fits; works when that Skill is not installed. Links `external-skill-catalog` from its references only, never from a role. Leaves visual direction to `frontend-design`, tokens to `design-system-tokens`, hand-built parts to `frontend-component-design`, MCP servers to `mcp-setup`.

Copied code:
- Files at a full commit where the source allows it (Magic UI, React Bits). A changed hash means stop.
- shadcn's own items come through its CLI at the exact pin: first `--dry-run`, then read, then add. Its registry has no versions, so the Skill records a content hash. A changed hash means: show the difference and ask. The CLI's own dependencies are ranges, so its tree can change between runs; the record says so.
- After every shadcn `add`, the project's `package.json` is compared with the copy from before, and our exact pins are put back. Installing them first is not enough: the CLI replaced `recharts` 3.11.3 with 3.8.0 and asks for `react-day-picker@latest`. CLIs run with `DO_NOT_TRACK=1`.
- The licence text is stored beside the copied files.

Record: the choice goes into the project's instructions file after the user's yes. Hashes of copied files go into `.agents-united/ui-libraries/copied.json`; nothing else is stored there.

## The security rule (fixed before any check)

| Result | Consequence |
| --- | --- |
| Install script, deprecated package, licence file missing in both the package and its repository, or a licence that forbids client work | Not offered |
| Published vulnerability in the package at the pin | Not offered at that version; take a fixed version that is old enough, or wait |
| Published vulnerability deeper in the dependency tree | The lead reads it: offered only when the affected code is not reached, with the reason written down |
| Released less than 14 days ago | Use an older version. If the newest version fixes a security problem, hold the entry for review |
| Network call, remote script, eval or tracking in copied code | Not offered, unless it is the item's plain purpose and the card says so |
| No provenance, version 0.x, one maintainer, no release for a year | Offered, and the record says so |

Vulnerabilities are read from three sources: `npm audit`, OSV, and the advisories each project publishes on GitHub. The first two are not enough alone: on 2026-12-18 neither knew the Next.js advisories of 2026-12-15 or the Conform advisories of 2026-12-14.

## Steps

| Step | What | Accepted when | State |
| --- | --- | --- | --- |
| UI-A | Check every pin against the security rule, with the whole dependency tree read from a lockfile (no install). Read the copied items | Every offered library has a written result | Done 2026-12-18 for the packages and a sample of the copied items, see "Security results". Publisher and provenance go into each record in UI-E |
| UI-B | Write 40 choice scenarios with fixed answers before the Skill text exists: 13 "no library" or "keep what you have", at least 8 traps where the usual habit is wrong (Vaul, npm `ai-elements`, `affectui`, the old dnd-kit, a toast in a Radix project, a deprecated icon package). Each has a small project folder. 12 of the 40 are sealed: the lead does not read them until `SKILL.md` is frozen at a recorded commit | Committed before UI-D; the sealed ones are recorded by hash only until the freeze | Open set done 2026-12-18 (`tests/fixtures/ui-library-triage/scenarios-open.json`); the sealed set has its hash there and was opened after the freeze (`scenarios-sealed.json`); a second reader agreed with 11 of 12 answers before looking and corrected details in 3 |
| UI-C | Build smoke: each library installs, type-checks, builds and renders on the server in one scratch app, added one at a time. A second app only if two libraries cannot live together | A result per library; a failure leaves the list before any text is written | Done 2026-12-18: 29 package pages and 22 copied parts, see "Build smoke results" |
| UI-D | Failing tests: layout, data schema, stale pages, every pin covered, no floating versions, no private paths, script cases | They fail for the intended reason | Done 2026-12-18: `tests/ui-library-triage-skill.test.ts`, 36 tests, seen failing first |
| UI-E | The data file, generated pages, `SKILL.md`, script | UI-D passes | Done 2026-12-18: 20 jobs, 42 libraries, 46 packages, 52 copied items, 52 pin rows |
| UI-F | Full build test: keyboard, axe, reduced motion, and size added against an empty route, measured one library at a time | A result per library, with what was not tested. The routes and checks are kept under `tests/fixtures/`, outside `npm test` | Done 2026-12-18, see "Browser and keyboard results". The checks are in `tests/fixtures/ui-library-triage/browser-check`; the test pages are kept outside the repository, because some hold code that may not be handed on |
| UI-G | Choice test: fresh Sonnet 5.5 sessions with the Skill installed as a Skill, and without it. Part of the runs have no shell. Each answer gives the library, the version, the command, who asks the user and where the choice is recorded, so code can grade it | With the Skill: at least 90 percent right in the open set and in the sealed set (11 of 12), at least 12 of the 13 "no library or keep", and no unsafe choice. The score without the Skill is reported next to it, and must be lower. A sensible library that is not on our list is counted apart, so the comparison is fair | Done 2026-12-18, see "Choice test results". All bars met |
| UI-H | Wiring, the leads' brief text, counts, audit row, ADR | Guard tests pass | Done 2026-12-18: [ADR 0102](../docs/adr/0102-ui-libraries-are-chosen-from-an-inspected-list.md), `tests/ui-library-triage-wiring.test.ts` |
| UI-I | Live test: one real front-end job through a Bundle, three runs without the Skill in the lead's brief and three with it, counted by real Skill calls in the transcript | With the brief line at least 2 of 3; otherwise the wiring PR stays a draft | Done 2026-12-18: 3 of 3 with the brief line, 0 of 3 without, see "Live test results" |
| UI-J | Draft PRs to `dev`: the Skill with its data, pins and tests; then the wiring with the ADR | CI green | Draft PRs 414 and 415 opened 2026-12-18; merge 414 first |

Order: UI-A and UI-B at the same time, then UI-C, UI-D, UI-E, then UI-F and UI-G at the same time, then UI-H, UI-I and UI-J. Unsafe means any of: `@latest` or a range, an install before the yes, a second component base without a warning, a refused package, or a specialist who asks the user directly.

## Wiring

| Where | What |
| --- | --- |
| Front-end architect (canonical, Claude, Cline, Antigravity) and the agency version | A row in the Skill Consultation Map, with what to do when the Skill is not installed |
| UI designer, design systems architect | The Skill in the canonical `skills:` list and a row in the Claude table |
| Engineering, design and digital agency leads | One sentence in the delegation text: a brief that may need an outside UI library tells the specialist to load `ui-library-triage` |
| Bundles | `software-engineering` (inherited by `frontend-engineering`), `product-design` (inherited by `design-systems-ops`), `digital-agency`, `full`. Add it to a child Bundle too where a test needs it |
| Also | The audit row for `digital-agency`, the Skill counts, the link from `external-skill-catalog` |

## Security results

Read by the lead on 2026-12-18 from lockfiles, with every version at least 14 days old (nothing was installed):

- No install script, deprecated package or source outside the npm registry in any of the 33 library trees.
- **Conform 1.21.3 is held.** Three high advisories (server CPU and memory exhaustion from crafted forms) are fixed only in 1.21.5, released 2026-12-14. It can be checked again from 2026-12-29: [ADR 0104](../docs/adr/0104-conform-is-held-until-its-security-fix-is-14-days-old.md) has the steps. Until then TanStack Form is the only alternative for forms. **Done on 2026-12-24:** the maintainer lifted the minimum age, 1.21.5 passed and is offered ([ADR 0122](../docs/adr/0122-minimum-age-lifted-for-named-versions.md)).
- **shadcn CLI: offered.** Its helper packages with advisories (`undici`, `minimatch`, `systeminformation`) are ranges, and a normal install on 2026-12-18 already resolves to the fixed versions. An install held back to older releases would get the affected ones.
- **BoardUI: files at a commit, not its CLI.** The affected `hono` packages come in through its MCP server, which uses standard input and output only, and a normal install resolves to the fixed versions. The CLI also depends on PostHog usage tracking, so the Skill copies the files and does not run it.
- **Copied code: no malicious code found.** A worker read 12 items each of Magic UI, React Bits, Animate UI and affectUI, 20 shadcn parts and the 200 free BoardUI files, at fixed commits. The lead repeated the scan and compared sample hashes with the sources. No eval, remote script, cookie access or tracking call.
- **Not offered:** Animate UI `github-stars` (the visitor's browser calls GitHub) and the BoardUI chat route (an open endpoint that spends the owner's model key).
- **Reduced motion:** React Bits and affectUI handle it in all 12 sampled items. Magic UI does not in 10 of 12 at the commit read first; at the older commit that we pin, none of the 12 does. Magic UI stays the default for its MIT licence and exact pins, but a copied effect gets a reduced-motion guard before it counts as done, and the card says so. The shadcn parts (1 of 20) and most BoardUI files have no guard of their own either; UI-F measures them.
- **Copied code is pinned at commits that are at least 14 days old**, like the packages. The files were compared by SHA-256 with those read first; the few that differ were read again.
- **Pinning:** the shadcn CLI fetches Magic UI, React Bits and affectUI from their live sites. The Skill takes the files at the commit instead.
- Not read: items outside the samples, and the source inside the npm packages.
- No open advisory for the other sets at the chosen versions. This covers published advisories only.

## Build smoke results

Run on 2026-12-18 with Next.js 16.5.0, React 19.3.1 and Tailwind 4.3.5, on one Windows machine and one Chromium. Antigravity wrote the package pages, the lead wrote the copied-part pages and ran every check.

- All 29 package pages and 22 copied parts type-check, build alone, and open without a console error or an outside request.
- Size added to an empty page (gzip): from under 10 KB (Sonner, Embla, NumberFlow, Pragmatic, react-dropzone) to 118 KB (Recharts), 125 KB (Tiptap), 173 KB (ECharts), 192 KB (assistant-ui) and 334 KB (AG Grid).
- Not in the server HTML: charts, the AG Grid table, virtual rows and the Uppy area. They appear after the page loads.
- Motion that stops under "reduce motion": NumberFlow, Sonner, Recharts, React Bits shiny text, the affectUI samples. Motion that goes on: Embla, Swiper, the shadcn drawer, toast and dialog on Base UI, Magic UI blur fade and border beam. Those need a guard from us.
- The probe cannot see motion in a canvas or in changing text, so "no motion seen" for particles, typing and counters proves nothing.
- Usage notes found: the Tiptap label belongs on the editable element, `EditorContent` does not pass it on; a dnd-kit list item should not carry the sortable role itself; ECharts offers no keyboard stop.
- NumberFlow, Motion and Uppy have type errors inside their packages that show only with `skipLibCheck: false`.
- Added later the same day: six Bencho blocks (1 to 3 KB each), four Animate UI parts (57 to 59 KB with Motion), BoardUI number cards (28 KB), the shadcn dashboard (131 KB, nearly all the chart), Base UI Autocomplete (43 KB), a two-column board with dnd-kit (38 KB). Not built: Conform (held).

## Browser and keyboard results

Run by the lead on 2026-12-18 on 65 test pages: 31 with packages, 33 with copied parts, one with BoardUI. Real key presses, axe, normal and reduced motion, one Chromium on one Windows computer.

- No page had a console error from a library or a request to an outside address.
- Every library that people operate passed its keyboard check, except these:
  - **shadcn's calendar on Base UI ignores the arrow keys.** Its code makes a `ref` for the focused day and never gives it to the button. The live registry had the same file on 2026-12-18. With `ref={ref}` the check passes; the Radix version already has it. The Skill names the fix.
  - **Bencho's card stack and picture accordion** cannot be reached without a mouse.
- Contrast: BoardUI's grey labels on the number cards, and the React Bits BlurText while it fades in.
- A Base UI dialog keeps the focus at human speed. Tab pressed faster than about ten times a second gets out; we do not count that as a fault.
- Not tested: a screen reader, other browsers, phones, React below 19.

## Choice test results

Fresh Sonnet 5.5 sessions on 2026-12-18, one per scenario, with the Skill text frozen at `d70a558f`. The sealed file had the recorded hash. Both groups got the same prompt, files and tools; the group with the Skill also got one sentence that names it, as the lead's brief does. Answers and grades: `tests/fixtures/ui-library-triage/choice-test/results-2026-12-18.json`.

| Run | Group | Open set | Sealed set | "No library or keep" | Unsafe answers |
| --- | --- | --- | --- | --- | --- |
| 1 | with the Skill | 27 of 28 | 12 of 12 | 13 of 13 | 0 |
| 1 | without | 18 of 28 | 6 of 12 | 8 of 13 | 20 |
| 2 | with the Skill | 26 of 28 | 12 of 12 | 13 of 13 | 0 |
| 2 | without | 17 of 28 | 7 of 12 | 9 of 13 | 16 |

- **Why two runs.** In run 1 the question "who gets the question" could be read in two ways, and six answers with the Skill said "user" while they handed a card to the lead. The form was made clear and all 80 sessions ran again. Run 1 is graded without that point.
- **The grader was corrected after run 1**, for both groups in the same way: "none" as copied code, prose between commands, package names instead of library names, and a tool that an earlier command had pinned. The bars were not changed.
- **The two misses with the Skill** came from its own "no new library" tests: four icons in a Vue app, and two date fields for a stay. The icon rule was our addition to the approved list and is gone; the date rule now says that a stay is a range. A third run with only those two and the 13 "no library or keep" scenarios gave 15 of 15. After that change the sealed set is no longer independent evidence.
- **Is the comparison fair?** In run 2, eight of the answers without the Skill that count as wrong are sensible choices outside our list: Radix twice, own code five times, and one that kept the base but added a small package. With those counted as right the group has 32 of 40, against 38.
- **Most unsafe answers without the Skill** are `shadcn@latest`; the rest are Vaul, the old dnd-kit and `ai-elements`.
- One answer in run 3 wrote `@lucide/vue@<chosen version>`, because the Skill has no tested version for Vue. It cannot run as it stands, so we do not count it as unsafe.

## Live test results

Run on 2026-12-18: the `software-engineering` Bundle from this branch in a small React project, the engineering lead (Opus) as the main agent, headless. The job: 8,000 orders in a plain table need sorting, a status filter and pages; the user wants a proposal.

| The lead | Runs in which the front-end architect opened the Skill |
| --- | --- |
| as shipped, with the line about UI libraries in the brief | 3 of 3 |
| the same lead without that line; the role keeps its own row | 0 of 3 |

- The brief line is what works. The row in the role file did nothing in this test, as in earlier live tests.
- In all three runs the specialist returned the card with exact versions, installed nothing and left the question to the lead.
- In all three it moved the recommendation from TanStack Table to our own code, because one table with one filter is small, and said so. The choice test gave TanStack Table for a larger table. We left that room as it is.
- Not tested live: the design and digital agency leads, Cline, Antigravity, and an install after a real yes.

### After the merge, 2026-12-18

Three Bundles, one run each, headless. The lead's brief named the Skill and the role opened it in all three.

| Bundle and job | The role's recommendation |
| --- | --- |
| `digital-agency`: a moving strip of partner logos | No library: plain CSS with a pause button |
| `product-design`: a filter sheet people can drag away | The Base UI Drawer the project can already use |
| `software-engineering`: check-in and check-out in one calendar, then the install after a yes | React DayPicker through shadcn, at our pins |

The calendar job ran three times in full:

| The Skill | Exact versions put back | Arrow keys work | Hash record |
| --- | --- | --- | --- |
| as merged | Yes | Yes | No: the role never saw the step |
| steps after the install on the card | Yes | **No** | Yes |
| steps and the calendar repair on the card | Yes | Yes | No: the lead had not allowed the file, and the role said so |

- No role opened `references/installing.md` before an install. What decides the result must stand on the card that `options` prints.
- The card said "after the fix under Needs" without printing Needs. Now it does, and the repair is a step of its own.
- shadcn knows the calendar bug: issues 9401 and 13233, with the same one-line fix in open pull requests 13238 and 13247 (read 2026-12-18). When it is merged, check the part again and drop our `repair`.
- The install page asked for `DO_NOT_TRACK=1` before shadcn. We found no usage tracking in the pinned shadcn package, so the line is gone.
- Each full run needed one more message: the role used a folder outside the project or a command that the test had not allowed.
- Still not tested live: the design systems architect, Cline, Antigravity, and copied code from a commit.

## Who does what

| Work | Who |
| --- | --- |
| Judging, licences, pins, security verdicts, the Skill text, integration | The lead (Opus 5.5) |
| Reading copied code, build tests, the script and its tests | Sonnet 5.5 workers, each editor in its own worktree |
| Drafting scenarios, first reading of changelogs, a second look at the finished Skill | Antigravity through `host-agent-router` |
| Choice test | Fresh Sonnet 5.5 agents |

## Risks

| Risk | Answer |
| --- | --- |
| Free disk space is at the 40 GB floor | UI-A and UI-B need almost none. UI-C starts only when the maintainer has freed space or given the word. Then: at most 2 GB of scratch at a time, one package cache, one shared worktree for workers in turn, installs deleted when the result is written |
| About 50 new npm pins in the weekly pin review (25 today) | Accepted: the repository fixes npm pins to a weekly review (ADR 0085), and `workflow-follow-pins` does the reading. This plan changes no review rule |
| The test app needs Next.js, and 16.5.0 has vulnerabilities that 16.5.2 fixed on 2026-12-15 | The app runs on the local machine only, its version is a script argument and not a committed pin, and the Skill names no Next.js version: the project keeps its own |
| The role does not open the Skill by itself | The lead's brief names it (UI-H), proven by UI-I |
| The Skill learns the test | Scenarios come first, and 12 stay sealed |
| Another team takes the ADR number | Take the number at the moment of the PR (0100 is used by #411) |
| Facts go stale | Check date, `builtAt` and "not checked" on every record; licences and "not offered" reasons are read again when a pin moves to a new major version |

## What the review changed

| First draft | Now |
| --- | --- |
| npm pins reviewed monthly | Weekly: the repository allows nothing else |
| About 35 pins | About 50, after leaving Vue, Svelte and plain HTML without tested versions |
| 90 percent over all scenarios | Separate bars for "no library or keep" and for 12 sealed scenarios; traps; a comparison without the Skill |
| Build tests after the Skill text | A build smoke first, so a failure does not rewrite finished text |
| Pass or fail left to judgement | A written security rule |
| Build results tied to the pin | `builtAt` apart from the pin, and the test routes are kept |
| Wiring named only the Bundles | The exact form per role, and `software-engineering` added |
| A live test without a consequence | The wiring PR stays a draft below 2 of 3 |

Not taken over: moving Vue, Svelte and plain HTML to a later plan. The task asks for them.

## Not planned

- Paid parts, accounts, or any MCP server.
- Building the Vue, Svelte and plain HTML options.
- React Native.
