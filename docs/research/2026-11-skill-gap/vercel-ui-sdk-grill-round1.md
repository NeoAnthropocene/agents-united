# Grill review, round 1: `ui-sdk-on-demand` proposal

2026-11-29. A Fable 5.2 worker reviewed [vercel-ui-sdk-frontend-research.md](vercel-ui-sdk-frontend-research.md) using the batch-grill-me method, checking it against the local clones (agents-united dev @ 55bbb70, vercel-labs/ui @ 1991657, npm tarballs at 0.1.0-beta.20). The thread lead spot-checked items A1, A3, A5 and B6, and they hold. These questions replace the report's section 6.

## A. Factual corrections to the report

1. **18 betas in 17 days, not 20.** beta.11 and beta.15 were never published (npm `time` and `git tag`).
2. **The pin is from the same day.** beta.20 was published 2026-11-29 12:09 UTC.
3. **The npm minimum release age is 14 days, not 7.** `tested-pins-plan.md` §4.2 sets a weekly check with a 14-day minimum age for npm. The 7 days applies to sd.cpp.
4. **Upstream's quick start says nothing about a release-age policy.** The report claimed it did. The only mention is in upstream's own `pnpm-workspace.yaml:10` (`minimumReleaseAge: 1440`).
5. **Some of our Skills do name headless libraries.**
   - `interactive-prototype-builder/SKILL.md:66` recommends "Radix UI primitives".
   - `react-best-practices` and `stitch-design-taste/DESIGN.md` name Radix, Headless UI and shadcn.

   What holds is narrower: no Skill gives guidance on using a headless layer. And this is a second conflict to fix.
6. **The jsdelivr `web.css` link breaks the Artifact rules,** which allow stylesheets only from Google Fonts. The stylesheet (87 KB) must be inlined, with the Apache notice.
7. **`design-artifact-publishing` is the wrong home for the no-build pointer.** That Skill is Claude Code only, skips HTML that stays in the project, and ships in 21 Bundles.
8. **The reason given for parking candidate 3 is weak.** The agent bridge works without WebMCP: upstream drove it from Claude Code (`docs/agents.md:111-117`).
9. **Two table errors in §2.1.** `e2e-tester` is not in `digital-agency`, and `cross-platform-specialist` is also in `full`.

## B. Design fixes settled from evidence

1. **Add a precedence clause, "our rules win".** Upstream's Skill installs test deps without pins, loads unpinned `ui-sdk.dev/web.js`, installs without exact versions, and runs `npm view` / `gh issue create`. Each of these needs a listed override.
2. **Agent-ready is mandatory upstream.** Every path in the upstream Skill ends with an agent test, so candidate 1 already pulls in half of candidate 3.
3. **Option B needs its own hand-over source,** since nothing is in `node_modules` there. Read the Skill from the catalog at the pinned commit, and the docs from `@ui-sdk/web@<pin>/docs/llms.txt`.
4. **Use a Consultation Map row only, with no frontmatter `skills:` entry.** This follows PROJECT.md §7.1.1 and the `vercel-deploy-best-practices` precedent.
5. **Edits to shared Skills must not name the library.** `frontend-component-design` and `accessibility-audit` ship in several Bundles, so write "if a headless layer is installed…".
6. **A Claude overlay is needed after all.** CDN rules differ by host: Claude Artifacts need inline CSS, and `generative-ui` blocks all CDNs. Artifact specifics go in the native overlay.
7. **Catalog entry fixes.**
   - It should say `"option": "C"` (the coded route), not `"A"`.
   - The catalog Skill ships only in `agency-3d-production`, `digital-agency` and `full`, so it must also reach the frontend Bundles.
   - Add the LICENSE-fetch step.
8. **Pins entry fixes.**
   - Use one entry with six `assets` and their integrity hashes, plus `publishedAt`.
   - Note that npm attestations are present.
   - The planned test regex must accept `-beta.N`.
9. **Step 1 must check versions.** If an installed version differs from the pin, it needs a decision before continuing. Yarn PnP has no `node_modules`, so it falls back to the catalog fetch.
10. **Bundle scope contradicted itself** between candidate 1 and open question 1. Question 5 below settles it.
11. **Evals to add:** upstream override, option B, version mismatch, release-age stop, bug-report consent, and choosing the workspace in a monorepo. SKILL.md must stay within 90 lines and 6,000 characters (`docs/skill-intake.md:116`).

## C. Round-1 questions for the person (recommended option marked ★)

1. **Ship during beta?** (replaces report Q1)
   - a) Ship now.
   - b) ★ Build now, but release only after a real-install eval passes and the pin has aged.
   - c) Wait for 1.0.
2. **Minimum pin age while in beta?** (replaces report Q3)
   - a) 14 days, the plan's npm rule. It would trail about 10 releases.
   - b) ★ 3 days, with a weekly check.
   - c) 1 day.
3. **Skill scope?** (report Q2)
   - a) ★ UI SDK only, plus "keep whatever layer is already there".
   - b) A full headless-library triage. Effort L, and it needs new research.
4. **When should agents offer it?** (new)
   - a) On any job with interactive components.
   - b) ★ Unprompted only when no headless layer exists and the framework floor is met; otherwise only when the user names it.
   - c) Only when the user names it.
5. **Which Bundles first?** (replaces report Q6)
   - a) ★ `frontend-engineering` and `full`.
   - b) Also `design-systems-ops` and `design-research-testing`.
   - c) Also `digital-agency`.
6. **Vercel beta terms?** (report Q4)
   - a) Covered by your risk acceptance; cite only.
   - b) ★ Cite, and show one line with the link in option A.
   - c) Block until GA.
7. **No-build route (option B)?** (new)
   - a) Pinned jsdelivr.
   - b) ★ Copy `browser/` (1.4 MB) from the pinned tarball into the project, and use the CDN script only in Claude Artifacts, with the CSS inlined.
   - c) Drop option B for now.
8. **Upstream's mandatory agent-ready step?** (new)
   - a) Follow it fully.
   - b) ★ Always name controls; make the `createAgent` bridge and the agent test opt-in.
   - c) Skip it.
9. **Test dependencies that upstream demands?** (new)
   - a) ★ Reuse the project's test stack. If it has none, ask, then install a pinned set that is added to tested-pins.
   - b) Always add a pinned set.
   - c) Skip tests when the project has no stack.
10. **Catalog home?** (report Q5)
    - a) ★ One shared catalog, renamed, and shipped to the frontend Bundles.
    - b) A separate frontend catalog.

## D. Likely round-2 questions

- **If 1b:** who approves the scratch install, and what counts as a pass?
- **If 3a:** when another headless layer exists and the user still insists on UI SDK, do we refuse or warn? What do we offer React 18 projects?
- **Version mismatch:** do we leave the installed version, offer the pinned one, or stop?
- **If 7b:** where do the copied files live, and who updates them when the pin bumps?
- **After 8:** does `qa-automation` get the agent bridge as a test driver now?
- **If 10a:** the catalog's new name, whether `preferLocal` stays, and whether frontend Bundles get the whole catalog or a slice.
- **After 2:** may a security-fix release skip the minimum age?
