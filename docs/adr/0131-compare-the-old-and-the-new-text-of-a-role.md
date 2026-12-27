# ADR 0131: Compare the old and the new text of a role

- **Status**: Proposed, 2026-12-27. The maintainer asked for the extension; this record is reviewed with its pull request.
- **Builds on**: [ADR 0128](0128-compare-results-with-and-without-a-skill.md) (results with and without a Skill, the run-count rule, the blind reader).

## Context

Texts of a role were compared before and after a change by hand, each time with a new set-up: [ADR 0113](0113-the-agency-lead-holds-rules-not-their-history.md) ("One run on each side is thin evidence"), [ADR 0115](0115-claude-3d-builds-as-a-code-route-for-the-3d-designer.md) (four questions to the lead) and the work on ADR 0130 (three rounds of 12 runs). `skill-host-eval` compared only with and without one Skill.

`claude plugin eval` (2.1.358) has two modes, with the plugin and without it. Its official page says that it starts in an empty folder and loads no project `.claude/`. It cannot put two versions side by side, or run a role as it is installed in a project.

## Decision

1. **Same Skill, second kind.** `skill-host-eval` gets a reference for the old against the new text of a role, lead, Skill or rule. With or without one Skill stays with `claude plugin eval`.
2. **One script**, `compare-text.mjs`, builds two copies of the same project that differ only in the text under test; a run whose project differs otherwise is an error. It takes the texts from git, shows the difference and the number of sessions, and starts nothing without `--yes`.
3. **A locked session**: Read, Glob, Grep and Skill only, no shell, no writes, no MCP server, no hooks, personal settings left out. Nothing in the run folder names the side, and a project that holds a second copy of a text under test, an install store or a settings file is refused. What cannot be tested that way is named, not guessed.
4. **The blind reader's PASS and FAIL are the grades.** The rule and the script that decide the verdict are those of ADR 0128, with the words "new text" and "old text".
5. A failed, stopped, missing or ungraded run gives CANNOT TELL. No run is dropped. A changed text that no run opened is named as not tested.
6. **A cut is never proved harmless.** The report says what was tried and that no loss was seen in it.

## What the first use showed

Claude Code 2.1.358, Windows, Sonnet, effort medium, made-up projects, 3 runs per side, one blind Sonnet reader per comparison. Tasks and pass rules were fixed before the first run; no run was repeated.

- **A change with a known effect** (the factory lead before and after its step for missing Skills, ADR 0130; two tasks): BETTER WITH THE NEW TEXT, 6 of 6 against 0 of 6, p = 0.0025. The tasks were chosen because the effect was known, so this tests the method and is no new evidence for that step.
- **The same text on both sides** (one task): NO DIFFERENCE SHOWN, 3 of 3 against 3 of 3. Every run passed, so this shows only that the method did not invent a difference there. A control whose task sometimes fails was not tried.
- **The reader could see the side by its form**: all six answers with the new text used the same table, and no answer with the old text did.
- **Found by a review after these runs**: the test projects still held the install store with a second copy of the old texts, open to both sides. No run read or matched one of those copies. The script now refuses such a project; the 18 runs were not repeated. Two more runs with a clean project and the corrected script finished; they were not graded.

## Consequences and open points

- Each comparison spends sessions on the person's own account.
- Hooks, file writes, shell work and work handed to other agents are outside this method. For a lead that mostly delegates, that is a large part of its work.
- One reader decides. At 3 runs per side a single grade can turn the verdict.
- Personal settings are left out of the runs, so a result does not hold for one person's set-up. The texts come from the source files, not from an installer run. Whether a `CLAUDE.md` in a folder above the temporary folder loads was not checked.
