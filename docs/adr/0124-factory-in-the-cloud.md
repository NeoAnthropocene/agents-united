# ADR 0124: The agent factory in a cloud session

- **Status**: Proposed, 2026-12-25. The maintainer asked for the cloud part on 2026-12-25 and chose two of its rules: no schedule, and nothing is tried in the cloud before their yes. Decisions 1 to 5 are the team's proposal.
- **Context**:
  - A cloud session is a fresh Linux computer with a clone of the repository. The factory's installed files are not in the repository (`/.claude/*` is ignored), and no `--agent` flag can be given there.
  - Read in the Claude Code documentation on 2026-12-25 (cloud-environments, claude-code-on-the-web, sub-agents, hooks, permissions, settings-reference):
    - An `agent` key works in any settings file. In the committed settings it would change every session in this repository, also on the maintainer's computer.
    - A setup script belongs to one cloud environment, runs before Claude starts and may write under `~/.claude`. Its result is kept for about two days.
    - A running session watches an agents folder only if the folder existed when the session started. The session start hook of the repository runs too late to create it.
    - Hooks in the agent files of a project need a trusted folder. A cloud session starts without trust. Hooks in agent files under `~/.claude/agents` do not need it.
- **Decision**:
  1. **An environment of its own chooses the factory.** Its setup script runs `scripts/cloud-factory.mjs setup`, which writes the main agent, the workers and the guards into the home folder of the cloud computer. The committed settings stay as they are.
  2. **The branch supplies the rest.** At each session start, `scripts/cloud-session-start.sh` installs the Bundle of the checkout, but only when the setup left its marker. It says when the kept lead is older than the branch.
     - Added on 2026-12-29: the start script first brings an old, clean `dev` up to date by a fast-forward, only at the start of a new session. Why: a session can start from a kept copy with an old `dev`, and the script would then build and install old files.
     - Rejected for this: a reset or a stash, because local work must never be lost; and an update after resume or compact, because the checkout must not change under a running conversation.
  3. **Guards are added, trust is not.** The destructive-operation guard goes into the user settings of the cloud computer, so it covers the lead and its workers. The script writes no allow rule, no trust entry and no server.
  4. **Two kinds of cloud session, never mixed.** The library check reads many outside sites and never gets access to the maintainer's computer. Creative work connects to that computer only when a job needs ComfyUI, in another environment, and only the maintainer turns that on.
  5. **No schedule.** The maintainer starts each session.
- **Rejected**:
  - The `agent` key in the committed settings: it changes every session.
  - Committing the installed files: they would load in every local session too, could drift from their source, and their guards would not run in the cloud.
  - Marking the folder as trusted in the setup script: it would also switch on what a branch brings in its settings.
- **Consequences**:
  - Positive: one pasted script sets up the cloud, and no other session changes.
  - Limits: the kept lead can be up to about two days older than the branch. A failed setup stops the session from starting, which is better than a session that only looks like the factory.
  - Unverified: what no cloud session has shown yet. The [guide](../agent-factory-in-the-cloud.md) lists what is confirmed and what is open.
