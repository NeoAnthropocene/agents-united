# NOTICE — `codeql-scanning`

## Source

- Upstream: [trailofbits/skills](https://github.com/trailofbits/skills) — `static-analysis/codeql` by Trail of Bits
- Pinned commit: `0cc1c73a5e96749ab32d7ea5e14892fafa6972ae`
- Upstream path: [`plugins/static-analysis/skills/codeql`](https://github.com/trailofbits/skills/tree/0cc1c73a5e96749ab32d7ea5e14892fafa6972ae/plugins/static-analysis/skills/codeql)
- Licence: **CC-BY-SA-4.0** (Creative Commons Attribution-ShareAlike 4.0 International, https://creativecommons.org/licenses/by-sa/4.0/). The full text is in `LICENSE` in this folder,
  copied from the upstream file nearest to the skill.

## Licence terms for this folder

This folder is an adaptation and, as ShareAlike requires, the whole folder (including the new `SKILL.md` and this `NOTICE.md`) is released under CC-BY-SA-4.0. It is a separate work from the rest of agents-universe, which stays MIT.

## What changed

Adapted for agents-universe on 2026-09-28 (Plan 030):

- A new `SKILL.md` was written in this catalog's runbook format (PROJECT.md §7.2: Overview,
  Execution Triggers, Input & Output Requirements, Step-by-Step Execution Runbook,
  Code & Config Exemplars, Edge Cases & Error Recovery, Verification Checklist). It
  condenses the upstream method, adds boundaries against neighbouring agents-universe skills,
  and replaces host-specific tool names (AskUserQuestion, TaskCreate, `{baseDir}`) with
  host-neutral steps.
- The upstream `SKILL.md` body, frontmatter removed, is kept as `references/upstream-method.md`
  (or the file named below) so the full method stays available on demand.
- Every file under `references/` starts with a comment naming its upstream file and
  pointing here; relative links were rewritten to the new layout.
- Ported: the bash helpers are now Python 3 standard-library scripts so they run on Windows: build_log.sh -> scripts/build_log.py (subcommands step/cmd/result/run instead of sourced functions), find_databases.sh -> scripts/find_databases.py, generate_suite.sh -> scripts/generate_suite.py. Tests for the ports are in tests/skill-scripts/. Not shipped: upstream's own test files, agents/openai.yaml, assets/. Shipped unchanged: scripts/check_db_quality.py, scripts/verify_query_suite.py. workflows/*.md moved to references/workflow-*.md.

This is an adaptation, not an endorsement: the upstream authors have not reviewed it.
