/**
 * ADR 0155: the media-making specialists see every connected server. Their role files have no `tools` line; a `disallowedTools` line keeps
 * the built-in tools they held before, so each of them reaches a connector under any name and still cannot start another agent.
 */
import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { deniedToolsForSpecialist, KNOWN_BUILTIN_TOOLS, OPEN_SERVER_ROLES } from '../src/core/known-tools.js';
import { inspectNativeAgent, nativeGuardProblem, splitTools } from '../src/core/native-guard.js';

const read = (file: string): string => fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
const unwrap = (file: string): string => read(file).replace(/\s+/g, ' ');
const native = (role: string): string => read(`registry/hosts/claude/agents/${role}.md`);

/** The built-in tools each role's `tools` line named before ADR 0155, written out so that the new form is measured against them. */
const DESIGNER = ['Artifact', 'Bash', 'Edit', 'Glob', 'Grep', 'ListAgents', 'ListMcpResourcesTool', 'NotebookEdit', 'PowerShell', 'Read', 'ReadMcpResourceTool', 'SendMessage', 'Skill', 'SubagentHandback', 'TaskCreate', 'TaskGet', 'TaskList', 'TaskUpdate', 'TodoWrite', 'ToolSearch', 'WebFetch', 'WebSearch', 'Write'];
const FILM = ['Bash', 'Edit', 'Glob', 'Grep', 'ListAgents', 'ListMcpResourcesTool', 'Monitor', 'NotebookEdit', 'PowerShell', 'Read', 'ReadMcpResourceTool', 'SendMessage', 'Skill', 'SubagentHandback', 'TaskCreate', 'TaskGet', 'TaskList', 'TaskStop', 'TaskUpdate', 'TodoWrite', 'ToolSearch', 'WebFetch', 'WebSearch', 'Write'];
const BEFORE: Record<string, string[]> = {
  'agency-3d-designer': ['Artifact', 'Bash', 'Edit', 'Glob', 'Grep', 'ListAgents', 'ListMcpResourcesTool', 'Monitor', 'NotebookEdit', 'PowerShell', 'Read', 'ReadMcpResourceTool', 'SendMessage', 'Skill', 'SubagentHandback', 'TaskCreate', 'TaskGet', 'TaskList', 'TaskStop', 'TaskUpdate', 'TodoWrite', 'ToolSearch', 'Write'],
  'agency-creative-designer': DESIGNER,
  'agency-motion-designer': FILM,
  'agency-sound-designer': FILM,
  'marketing-creative-designer': DESIGNER,
};
const ROLES = Object.keys(BEFORE);
const KIND: Record<string, string> = { 'agency-3d-designer': '3D', 'agency-creative-designer': 'image', 'agency-motion-designer': 'video', 'agency-sound-designer': 'sound', 'marketing-creative-designer': 'image' };

/** The one wording of the consent rule, in every role file and in the text of each lead that starts such a role. */
const CONSENT = 'Connected is not consent: a call that spends credits, uploads a file, sends, publishes or changes an account needs the user\'s yes.';
const BRIEF_HOLDS = '(the service, what leaves this computer, the spend ceiling)';
const reach = (kind: string): string =>
  `Any connected ${kind} service counts, by any name: look for it with \`ToolSearch\` by what its tools do, not by its name. A server can finish connecting a little after you start, so search once more before you report it missing; when it is still not there, ask the lead (\`use-server\` under \`Requests for the lead\`), and never say that nothing is connected.`;
const ROLE_CONSENT = `${CONSENT} From a lead, that yes reaches a specialist only in its brief ${BRIEF_HOLDS}; without it, make no such call and ask the lead. With no lead, ask the user.`;
const LEAD_CONSENT = `${CONSENT} Write it into the brief ${BRIEF_HOLDS}; without it the specialist makes no such call.`;

describe('the media-making specialists (ADR 0155)', () => {
  it('are exactly these five', () => {
    expect([...OPEN_SERVER_ROLES].sort()).toEqual(ROLES);
  });

  it.each(ROLES)('%s holds the built-in tools it held before, every connected server, and nothing that starts an agent', role => {
    const facts = inspectNativeAgent(native(role));
    expect(facts.meta.tools).toBeUndefined();
    expect([...facts.tools].sort()).toEqual(BEFORE[role]);
    const denied = splitTools(facts.meta.disallowedTools);
    expect(denied).toEqual(deniedToolsForSpecialist(BEFORE[role]!));
    expect(denied).toEqual(expect.arrayContaining(['Agent', 'Task', 'Workflow']));
    expect(denied.filter(tool => tool.startsWith('mcp__'))).toEqual([]);
    // Every known built-in is either held or denied.
    expect(KNOWN_BUILTIN_TOOLS.filter(tool => !denied.includes(tool) && !BEFORE[role]!.includes(tool))).toEqual([]);
    expect([facts.seesAllServers, facts.unbounded, facts.holdsWriter, facts.guard, facts.teamTypes]).toEqual([true, false, true, 'destructive', undefined]);
    expect(nativeGuardProblem(facts)).toBeUndefined();
  });

  it('counts a deny list without a team guard as bounded only when it names every way to start an agent', () => {
    const file = (denied: string): string => `---\nname: probe\ndisallowedTools: ${denied}\n---\n`;
    for (const denied of ['Agent, Workflow', 'Agent, Task', 'Task, Workflow']) expect(inspectNativeAgent(file(denied)).unbounded, denied).toBe(true);
    expect(inspectNativeAgent(file('Agent, Task, Workflow')).unbounded).toBe(false);
  });

  it.each(ROLES)('%s looks for a service by what it does and calls nothing that goes out without a yes', role => {
    const text = native(role);
    expect(text).toContain(reach(KIND[role]!));
    expect(text).toContain(ROLE_CONSENT);
    expect(text).not.toContain('one you do not hold');
    expect(text).not.toMatch(/media server grants|bypass the allowlist/);
  });

  it.each(['orchestrator-digital-agency', 'orchestrator-marketing'])('%s writes the yes into the brief', lead => {
    expect(native(lead)).toContain(LEAD_CONSENT);
  });

  it('is what the shared skills say too', () => {
    const route = unwrap('registry/skills/mcp-setup/references/claude-code.md');
    expect(route).toContain('the media-making specialists (ADR 0155)');
    expect(route).not.toContain('and not by a specialist: that one asks its lead');
    expect(unwrap('registry/skills/mcp-setup/references/media-setup.md')).not.toContain('restricted subagents need that tool plus real MCP grants');
    expect(unwrap('registry/skills/workflow-agency-motion-production/references/lead-production.md')).not.toContain("in the delegated role's declared grant");
    expect(unwrap('registry/skills/creative-tech-triage/references/asking.md')).toContain('when the specialist does not find its tools, the lead relays the call.');
  });

  it('is recorded as a decision that ADR 0112 and ADR 0129 point to', () => {
    const adr = read('docs/adr/0155-the-media-specialists-see-every-connected-server.md');
    expect(adr).toContain('- **Status**: Proposed');
    expect(adr).toContain('- **Date**: 2026-12-31');
    for (const file of ['0112-the-leads-see-every-connected-server', '0129-any-connected-service-for-every-kind-of-creative-work']) {
      expect(read(`docs/adr/${file}.md`), file).toContain('ADR 0155');
    }
    expect(read('.claude/skills/host-update-sync/SKILL.md')).toContain('ADR 0155');
  });
});
