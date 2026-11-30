# Worked example of a follow-pins dry run

This example uses npm responses recorded on 2026-11-29 and mocked Evidence and Security responses from the workflow test. Live results are unverified.

## Inputs and phase results

- Set `today` to `2026-11-29` and `dryRun` to `true`. The fixture supplies two current npm pins, each on a weekly cadence with a 14-day minimum release age.
- **Detect** returned `mcp-image` pinned at `0.18.0` with a newer `0.19.0` published on `2026-11-05`. For `ai-figma-mcp`, the pin and latest release were both `1.0.8`.
- **Evidence** returned green CI at the release commit for `mcp-image`, with empty regression, removed-flag and changed-path lists.
- **Security** returned an unchanged MIT licence and no findings for `mcp-image`. Evidence and Security ran only for the newer release.

## Decision report

```markdown
# Follow-pins report 2026-11-29

Verdict: Bumps decided (dry run)

| Entry | Decision | Pin | Latest | Reason |
| --- | --- | --- | --- | --- |
| mcp-image | bump | 0.18.0 | 0.19.0 | Release is 24 days old and clears the 14-day minimum. |
| ai-figma-mcp | keep | 1.0.8 | 1.0.8 | no newer release |
```

The proposed `mcp-image` bump sets the next review to `2026-12-06` and replaces `mcp-image@0.18.0` with `mcp-image@0.19.0` in each of these four `usedBy` files.

- `registry/skills/mcp-setup/references/claude-code.md`
- `registry/skills/mcp-setup/assets/claude-desktop-image-gen.mcp.template.json`
- `registry/skills/image-generation/references/parameters.md`
- `registry/skills/image-generation/references/providers.md`

The dry run changes zero files. Once the bump is prepared, the maintainer reviews the diff, runs `npx vitest run tests/tested-pins.test.ts`, and opens the bump pull request to `dev` through the `agent-factory` Bundle. A person merges it.
