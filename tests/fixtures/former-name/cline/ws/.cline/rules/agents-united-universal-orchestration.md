# Agents United — universal-orchestration Coordinator Rule
<!-- managed-by: agents-united | profile: cline | bundle: universal-orchestration | do not edit -->

> Installed bundle: **universal-orchestration** (project scope)
> Team Manifest: `.agents/plugins/universal-orchestration/agents-united/teams/universal-orchestration.yaml`
> Coordinator role: `orchestrator-universal` (`.agents/agents/orchestrator-universal.md`)

## Activation Protocol
1. At session start, read the Team Manifest (`.agents/plugins/universal-orchestration/agents-united/teams/universal-orchestration.yaml`) and coordinator role prompt (`.agents/agents/orchestrator-universal.md`).
2. Delegate specialist tasks using the configured `subagent_*` agent tools (projected under `.cline/agents/`) when available, assigning non-overlapping scopes; fall back to Agent Teams (`team_spawn_teammate`) or session subagents as needed.
3. For lightweight read-only research, use session subagents.
4. Only specialist roles declared in the Team Manifest are active in this workspace.



