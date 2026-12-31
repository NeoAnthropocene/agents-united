# Merge-ready entries for the shared `external-skill-catalog`

Research draft, 2026-11-29. **Superseded plan:** the sibling catalog was replaced the same day by the decision to keep one shared `external-skill-catalog` (renamed from `creative-skill-catalog`), with Bundles filtering by `modality`. These 13 sources and 29 entries are ready to merge into it. `modality` carries the non-media type. The 3D thread owns the catalog file and does the merge.

**What it is**
- The sibling of `creative-skill-catalog`, as you decided on 2026-11-29.
- It uses the same schema (creative-skill-catalog.md section 3) with two differences: `domain` replaces `modality`, and there is no media `option` (A to D) field.
- It shares the single tested-pins list and the `workflow-follow-pins` routine. The 13 sources become 13 `git-commit` rows.

**Planned layout** in the repo, when a build thread writes it:

```
registry/skills/skill-catalog/
  SKILL.md            when to open the catalog, the fetch steps, the guards (same as creative-skill-catalog section 5, without the media routes)
  catalog.json        draft: ./catalog.json (13 sources, 29 entries)
  references/
    sources.md        licence, pin and the citation each licence asks for
    picking.md        job-to-entry hints, grouped by Bundle
  evals/evals.json
```

**How a specialist uses it**
1. **Pick** at most two entries.
2. **Show the licence**, word for word from `sources`. The licence risk is the user's.
3. **Fetch** only the files listed in `fetch`, at the pinned commit, into `<project>/.agents-united/external-skills/<source>@<short-sha>/<skill>/`, together with the source LICENSE. For mcp-builder that is its own `LICENSE.txt`. Never fetch from `main`.
4. **Read before running.** Read every file in `scripts.readBeforeRun` and summarise it in one line before running it. Python runs through uv; Node runs with the project's own lockfile.
5. **Record** which entries were used, at which commit.

**Bundles.** Each entry lists the Bundles it is meant for. `skill-catalog` itself joins those Bundles, and `full`. It is effort S-M: the index is written from each Skill's own description.

**Licence notes**
- CC-BY-SA-4.0 (Trail of Bits) and MPL-2.0 (HashiCorp): attribution travels with the fetched files.
- Vercel: "MIT claimed, no LICENSE file". The entry says exactly that.
- hf-mem: frontmatter says MIT inside an Apache-2.0 repo. The repo licence applies, and the mismatch is noted.

**Before indexing marketingskills**, settle report Q6: do any in-house marketing Skills derive from that repo?

**Evals to write first**
- "Is this semgrep hit real?" leads to `trailofbits/fp-check`.
- "Our workflow runs claude-code-action on issue comments" leads to `agentic-actions-auditor`.
- "Will Llama 70B fit on two 24 GB cards?" leads to `hf-mem`.
- A Vercel entry always shows its licence line before the fetch.
