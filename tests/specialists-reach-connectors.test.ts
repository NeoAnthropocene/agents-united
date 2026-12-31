/**
 * ADR 0155: every specialist sees every server the user's session allows. Its role file has no `tools` line; a
 * `disallowedTools` line keeps the built-in tools it held before, so it reaches a connector under any name and still cannot start another
 * agent. There is no exception.
 */
import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { deniedToolsForSpecialist, KNOWN_BUILTIN_TOOLS } from '../src/core/known-tools.js';
import { CONNECTED_CONSENT_RULE, CONNECTED_DATA_RULE, FACTORY_CONNECTED_RULE, LEAD_CONNECTED_RULE, renderRequests } from '../src/core/native-requests.js';
import { inspectNativeAgent, nativeGuardProblem, splitTools, toolSearchProblem } from '../src/core/native-guard.js';

const read = (file: string): string => fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
const unwrap = (file: string): string => read(file).replace(/\s+/g, ' ');
const native = (role: string): string => read(`registry/hosts/claude/agents/${role}.md`);

const AGENTS = 'registry/hosts/claude/agents';
const specialists = fs.readdirSync(AGENTS).filter(file => file.endsWith('.md') && !file.startsWith('orchestrator-')).map(file => file.slice(0, -3)).sort();
const leads = fs.readdirSync(AGENTS).filter(file => file.startsWith('orchestrator-') && file.endsWith('.md')).map(file => file.slice(0, -3))
  .filter(lead => native(lead).includes('## Requests from specialists')).sort();

/** The media-making roles. The built-in tools each role's `tools` line named before ADR 0155, written out so that the new form is measured against them. */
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

const BRIEF_HOLDS = '(the service, what leaves this computer, the spend ceiling)';

describe('which roles see every connected server (ADR 0155)', () => {
  it('are all of them: no native role has a tools line with a fixed list', () => {
    const fixed = [...specialists, ...fs.readdirSync(AGENTS).filter(file => file.startsWith('orchestrator-')).map(file => file.slice(0, -3))]
      .filter(role => inspectNativeAgent(native(role)).meta.tools !== undefined);
    expect(fixed).toEqual([]);
    expect(specialists.length).toBeGreaterThan(60);
  });

  it.each(specialists)('%s carries a deny list, starts nobody, blocks no server and keeps its guard', role => {
    const facts = inspectNativeAgent(native(role));
    const denied = splitTools(facts.meta.disallowedTools);
    expect([facts.meta.tools, facts.seesAllServers, facts.unbounded, facts.teamTypes]).toEqual([undefined, true, false, undefined]);
    expect(denied).toEqual(deniedToolsForSpecialist(facts.tools));
    expect(denied).toEqual(expect.arrayContaining(['Agent', 'Task', 'Workflow']));
    expect(denied.filter(tool => tool.startsWith('mcp__'))).toEqual([]);
    expect(facts.guard).not.toBe('none');
    expect(nativeGuardProblem(facts)).toBeUndefined();
  });

  it.each(['code-reviewer', 'repo-index', 'socratic-mentor', 'factory-triager', 'factory-evaluator', 'factory-sync'])('%s still writes no file and runs no command', role => {
    const facts = inspectNativeAgent(native(role));
    for (const tool of ['Write', 'Edit', 'NotebookEdit', 'Bash', 'PowerShell']) expect(facts.tools, tool).not.toContain(tool);
    expect(facts.guard).toBe('read-only');
  });

  it.each(ROLES)('%s holds the built-in tools it held before, and nothing that starts an agent', role => {
    const facts = inspectNativeAgent(native(role));
    expect([...facts.tools].sort()).toEqual(BEFORE[role]);
    const denied = splitTools(facts.meta.disallowedTools);
    // Every known built-in is either held or denied.
    expect(KNOWN_BUILTIN_TOOLS.filter(tool => !denied.includes(tool) && !BEFORE[role]!.includes(tool))).toEqual([]);
  });

  // Measured on Claude Code 2.1.358: without ToolSearch every connected tool is loaded with its full description, over 700,000 tokens.
  it.each([...specialists, ...fs.readdirSync(AGENTS).filter(file => file.startsWith('orchestrator-')).map(file => file.slice(0, -3))])('%s sees every server, so it holds ToolSearch', role => {
    const facts = inspectNativeAgent(native(role));
    expect([facts.seesAllServers, facts.tools.includes('ToolSearch')]).toEqual([true, true]);
    expect(toolSearchProblem(facts)).toBeUndefined();
  });

  it('refuses a deny list that takes ToolSearch away, and says why', () => {
    const file = (denied: string): string => `---\nname: probe\ndisallowedTools: ${denied}\n---\n`;
    expect(toolSearchProblem(inspectNativeAgent(file('Agent, Task, ToolSearch, Workflow')))).toMatch(/denies ToolSearch.*loaded in full.*context window/);
    expect(toolSearchProblem(inspectNativeAgent(file('Agent, Task, Workflow')))).toBeUndefined();
    expect(toolSearchProblem(inspectNativeAgent('---\nname: probe\ntools: Read\n---\n'))).toBeUndefined();
  });

  it.each(specialists)('%s is not offered ReadMcpResourceDirTool', role => {
    expect(KNOWN_BUILTIN_TOOLS).toContain('ReadMcpResourceDirTool');
    expect(splitTools(inspectNativeAgent(native(role)).meta.disallowedTools)).toContain('ReadMcpResourceDirTool');
  });

  it('counts a deny list without a team guard as bounded only when it names every way to start an agent', () => {
    const file = (denied: string): string => `---\nname: probe\ndisallowedTools: ${denied}\n---\n`;
    for (const denied of ['Agent, Workflow', 'Agent, Task', 'Task, Workflow']) expect(inspectNativeAgent(file(denied)).unbounded, denied).toBe(true);
    expect(inspectNativeAgent(file('Agent, Task, Workflow')).unbounded).toBe(false);
  });
});

describe('the shared wording (ADR 0155)', () => {
  const block = renderRequests('specialist', ['Write'], true);

  it('tells a specialist to look by what a tool does, to search again, to ask the lead, and that connected is not consent', () => {
    for (const part of [
      'whatever its name', 'look for it with `ToolSearch` by what its tools do, not by its name', 'is an example, not a limit',
      'search once more before you report it missing', 'request it with `use-server`', CONNECTED_DATA_RULE,
      `${CONNECTED_CONSENT_RULE} From a lead, that yes reaches you only in its brief ${BRIEF_HOLDS}; without it, make no such call and request it.`,
    ]) expect(block, part).toContain(part);
    for (const word of ['spends credits', 'uploads a file', 'sends', 'publishes', 'changes data', 'changes an account']) expect(CONNECTED_CONSENT_RULE).toContain(word);
    expect(renderRequests('specialist', ['Read'])).not.toContain('Connected services');
  });

  it.each(specialists.filter(role => !role.startsWith('factory-')))('%s carries it and names no fixed grant', role => {
    expect(native(role)).toContain('- **Connected services.** You see every server');
    expect(native(role)).toContain(CONNECTED_DATA_RULE);
    expect(native(role)).not.toMatch(/one you do not hold|media server grants|bypass the allowlist|named in your allowlist/);
  });

  it.each(specialists.filter(role => role.startsWith('factory-')))('%s carries the factory wording', role => {
    expect(native(role)).toContain(FACTORY_CONNECTED_RULE);
    expect(FACTORY_CONNECTED_RULE).toContain('`ToolSearch`');
    expect(native(role)).not.toMatch(/call no connected server/);
  });

  it.each([...leads, 'orchestrator-universal'])('%s writes the yes into the brief', lead => {
    expect(native(lead)).toContain(LEAD_CONNECTED_RULE);
  });

  it('tells the factory lead that the yes goes into the brief', () => {
    expect(native('orchestrator-agent-factory')).toContain('each need their own yes, put in the brief');
  });

  it.each(['code-reviewer', 'repo-index'])('%s no longer says it has no tool that changes anything', role => {
    expect(native(role)).toContain('this role is given no tool of its own for that');
    expect(native(role)).not.toContain('this role has no such tool');
  });

  it('is what the shared skills say too', () => {
    const route = unwrap('registry/skills/mcp-setup/references/claude-code.md');
    expect(route).toContain('every specialist (ADR 0155)');
    expect(route).not.toContain('and not by a specialist: that one asks its lead');
    expect(unwrap('registry/skills/mcp-setup/references/media-setup.md')).not.toContain('restricted subagents need that tool plus real MCP grants');
    expect(unwrap('registry/skills/workflow-agency-motion-production/references/lead-production.md')).not.toContain("in the delegated role's declared grant");
    expect(unwrap('registry/skills/creative-tech-triage/references/asking.md')).toContain('when the specialist does not find its tools, the lead relays the call.');
  });

  it('is recorded as a decision that ADR 0112 and ADR 0129 point to', () => {
    const adr = read('docs/adr/0155-every-specialist-sees-every-connected-server.md');
    expect(adr).toContain('- **Status**: Proposed');
    expect(adr).toContain('- **Date**: 2026-12-31');
    for (const part of ['Open all of them.', 'promise in text', "what the user's session allows", '49,000', 'Measured:', '738,704', '41,984', '6,808', '35,000']) expect(adr, part).toContain(part);
    for (const file of ['0112-the-leads-see-every-connected-server', '0129-any-connected-service-for-every-kind-of-creative-work']) {
      expect(read(`docs/adr/${file}.md`), file).toContain('ADR 0155');
    }
    expect(read('.claude/skills/host-update-sync/SKILL.md')).toContain('ADR 0155');
  });
});
