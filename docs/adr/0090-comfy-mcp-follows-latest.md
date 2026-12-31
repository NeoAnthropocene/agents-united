# ADR 0090: Comfy MCP follows the latest release

- **Status**: Accepted, 2026-12-12, by the maintainer.
- **Amends**: [ADR 0085](0085-one-tested-pins-list-and-the-follow-pins-routine.md), decisions 2, 4 and 5 for package age.

## Context

Comfy's first-party MCP server changes quickly. Its fixes reach agents directly. For example, 0.12.0 tells an agent why a tool failed, so it can identify a missing model or an invalid workflow. The usual 14-day wait would delay those fixes.

## Decision

At each weekly review, pin the newest release of `comfy-mcp` on PyPI. Keep the exact version, publication date, evidence and matching install commands in the [tested pins list](../../registry/tested-pins.json).

An npm or PyPI entry may replace `minAgeDays` with `track: "latest"` only with a recorded `decided` object naming the decision maker (`by`), date (`on`) and an existing ADR file (`adr`). This decision covers only `comfy-mcp`. Every other npm and PyPI pin, including `comfy-cli`, keeps the 14-day minimum.

## Consequences

The maintainer accepts the risk of taking a regression before a release has had 14 days of public use. Check the licence and run a pilot with the pinned CLI before each move. Record the results before accepting the change. The upstream-only review can prepare a change but cannot perform that pilot.

Keep all seven tools denied as listed on the [local Comfy MCP card](../../registry/skills/mcp-setup/references/comfy-local.md#the-eight-denied-tools) (eight since 2026-12-29, ADR 0138). In particular, `workflow_models` can suggest arguments for `download_model`, which stays denied. A new tool may require a newer CLI and remain unavailable until the CLI clears its own age check.
