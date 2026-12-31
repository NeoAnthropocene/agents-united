/**
 * ADR 0112 — every built-in tool Claude Code is known to give a main agent. A lead has no `tools` line, so its role file denies each
 * known tool it does not hold, and what it holds is this list minus that line. A test keeps the list and the tool catalogue
 * (`registry/hosts/claude/tool-policy.json`) in step. A built-in tool a later version adds reaches the leads and the specialists of
 * `OPEN_SERVER_ROLES` (ADR 0155) until it is listed here.
 */

/**
 * Built-ins the host gave a main agent without a `tools` line (observed on Claude Code 2.1.346, 2026-12-22) that the catalogue does not
 * list: it is held to the host's documented tool table, which names none of them. No role holds one.
 */
export const UNCATALOGUED_TOOLS: readonly string[] = ['ArtifactComments', 'ArtifactData', 'DesignSync', 'McpTaskCheck'];

export const KNOWN_BUILTIN_TOOLS: readonly string[] = [
  'Agent', 'Artifact', 'ArtifactComments', 'ArtifactData', 'AskUserQuestion', 'Bash', 'CronCreate', 'CronDelete', 'CronList', 'DesignSync',
  'Edit', 'EndConversation', 'EnterPlanMode', 'EnterWorktree', 'ExitPlanMode', 'ExitWorktree', 'Glob', 'Grep', 'LSP', 'ListAgents',
  'ListMcpResourcesTool', 'McpTaskCheck', 'Monitor', 'NotebookEdit', 'PowerShell', 'PushNotification', 'Read', 'ReadMcpResourceTool',
  'RemoteTrigger', 'ReportFindings', 'ScheduleWakeup', 'SendFeedback', 'SendMessage', 'SendUserFile', 'ShareOnboardingGuide', 'Skill',
  'SubagentHandback', 'TaskCreate', 'TaskGet', 'TaskList', 'TaskOutput', 'TaskStop', 'TaskUpdate', 'TodoWrite', 'ToolSearch',
  'WaitForMcpServers', 'WebFetch', 'WebSearch', 'Workflow', 'Write',
];

/** ADR 0155: the media-making specialists. No `tools` line, so each sees every connected server, whatever its name. */
export const OPEN_SERVER_ROLES: readonly string[] = [
  'agency-3d-designer', 'agency-creative-designer', 'agency-motion-designer', 'agency-sound-designer', 'marketing-creative-designer',
];

/** The tool names that start other agents. A specialist never does: `Task` is the host's former name of `Agent`. */
export const SPAWN_TOOLS: readonly string[] = ['Agent', 'Task', 'Workflow'];

/** The `disallowedTools` of a specialist without a `tools` line: every known built-in outside the tools it holds, and `Task`. */
export function deniedToolsForSpecialist(held: readonly string[]): string[] {
  const denied = new Set([...deniedToolsFor(held), 'Task']);
  return [...KNOWN_BUILTIN_TOOLS, 'Task'].filter(tool => denied.has(tool)).sort();
}

/** The `disallowedTools` of a lead: every known built-in outside the tools it holds. */
export function deniedToolsFor(held: readonly string[]): string[] {
  const names = new Set(held.map(tool => tool.split('(')[0]));
  return KNOWN_BUILTIN_TOOLS.filter(tool => !names.has(tool));
}
