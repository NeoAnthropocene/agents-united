# Worked example of a follow-pins dry run

This example uses invented placeholder packages (`example-image-mcp`, `example-figma-mcp`) with mocked npm, Evidence and Security responses shaped like the workflow test. No real tested-pins row or release is described; live results are unverified.

## Inputs and phase results

- Set `today` to `2026-11-29` and `dryRun` to `true`. The fixture supplies two current npm pins, each on a weekly cadence with a 14-day minimum release age.
- Neither example has `track: "latest"`. With that policy and a recorded decision, each review would target the newest release without the age wait.
- **Detect** returned `example-image-mcp` pinned at `0.18.0` with a newer `0.19.0` published on `2026-11-05`. For `example-figma-mcp`, the pin and latest release were both `1.0.8`.
- **Evidence** returned green CI at the release commit for `example-image-mcp`, with empty regression, removed-flag and changed-path lists.
- **Security** returned an unchanged MIT licence and no findings for `example-image-mcp`. Evidence and Security ran only for the newer release.

## Decision report

```markdown
# Follow-pins report 2026-11-29

Verdict: Bumps decided (dry run)

| Entry | Decision | Pin | Latest | Reason |
| --- | --- | --- | --- | --- |
| example-image-mcp | bump | 0.18.0 | 0.19.0 | Release is 24 days old and clears the 14-day minimum. |
| example-figma-mcp | keep | 1.0.8 | 1.0.8 | no newer release |
```

The proposed `example-image-mcp` bump sets the next review to `2026-12-06` and moves the pin string of `example-image-mcp` from version `0.18.0` to `0.19.0` in each of these four `usedBy` files.

- `registry/skills/example-skill/references/setup.md`
- `registry/skills/example-skill/assets/example.mcp.template.json`
- `registry/skills/example-skill/references/parameters.md`
- `registry/skills/example-skill/references/providers.md`

The dry run changes zero files. Once the bump is prepared, the maintainer reviews the diff, runs `npx vitest run tests/tested-pins.test.ts`, and opens the bump pull request to `dev` through the `agent-factory` Bundle. A person merges it.
