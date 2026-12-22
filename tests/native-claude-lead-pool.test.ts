import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { heldTools, seesEveryServer } from './helpers/held-tools.js';
import { nativeText, NATIVE_AGENTS_DIR, NATIVE_ROLES } from './helpers/native-roles.js';

/**
 * Sitting T (2026-10-12, Claude Code 2.1.296): the digital-agency lead could never find the image server's tool, however often the maintainer restarted. Its `tools` is an allowlist,
 * the session's tool pool was cut to it (the session had five servers connected, three of them outside the allowlist, and the pool held tools of two), and Jamileh, a teammate with
 * `mcp__image-gen__generate_image` in her own `tools`, searched the same pool and found nothing. The host says why: "Subagents inherit the built-in tools and MCP tools available in
 * the main conversation" (host-library/claude/pages/agent/sub-agents.md, "Available tools"), and a subagent's `tools` is resolved against that pool, so a role cannot hold an MCP
 * tool that the coordinator which spawns it does not hold. The image route was written (S19) and tested only with Jamileh as the main agent, where her own allowlist is the pool.
 * ADR 0112 closes it by another way: a lead has no `tools` line and sees every connected server, so nothing a role holds can be missing from
 * the pool. This suite pins that, and for a coordinator that keeps a `tools` line the old rule.
 */

const toolsOf = (role: string): string[] => heldTools(nativeText(role));
const spawnable = (role: string): string[] => {
  const entry = toolsOf(role).find(t => t.startsWith('Agent('));
  return entry ? entry.slice('Agent('.length, -1).split(',').map(r => r.trim()).filter(Boolean) : [];
};
const exists = (role: string): boolean => fs.existsSync(`${NATIVE_AGENTS_DIR}/${role}.md`);
describe('the pool of a coordinator: a teammate gets the MCP tools of the main conversation', () => {
  // The factory delegates to three workers. Universal routes to another session and has no Agent list.
  const leads = fs.readdirSync(NATIVE_AGENTS_DIR).filter(file => /^orchestrator-.*\.md$/.test(file))
    .map(file => file.slice(0, -3)).filter(role => spawnable(role).length > 0);

  for (const lead of leads) {
    it(`${lead} sees every MCP server, so every tool a role it may spawn holds is in the pool`, () => {
      expect(spawnable(lead).filter(exists).length, `the roles ${lead} may spawn that have a native file`).toBeGreaterThan(2);
      // Also the factory lead keeps its `tools` line (ADR 0112); it names every server tool its workers hold.
      const held = toolsOf(lead).filter(t => t.startsWith('mcp__'));
      const missing = spawnable(lead).filter(exists).flatMap(role => toolsOf(role).filter(t => t.startsWith('mcp__') && !held.some(h => h === t || t.startsWith(`${h}__`))).map(t => `${role}: ${t}`));
      if (!seesEveryServer(nativeText(lead))) expect(missing, lead).toEqual([]);
      expect(seesEveryServer(nativeText(lead))).toBe(lead !== 'orchestrator-agent-factory');
    });
  }

  it('covers every coordinator with a worker list', () => {
    const expected = NATIVE_ROLES.filter(entry => entry.coordinator && spawnable(entry.role).length > 0);
    expect(leads.sort()).toEqual(expected.map(entry => entry.role).sort());
  });

  it.each(leads)(
    '%s holds Artifact when a role it may spawn does, so that the role keeps the tool (ADR 0077)',
    lead => {
      const publishers = spawnable(lead).filter(exists).filter(role => toolsOf(role).includes('Artifact'));
      if (publishers.length > 0) expect(toolsOf(lead), `${lead} may spawn ${publishers.join(', ')}`).toContain('Artifact');
    },
  );

  it('has the system-architecture lead hold Artifact and the Claude Docs connector, because its roster holds a role that publishes pages and a role that fills a sheet through the connector (ADR 0078)', () => {
    const lead = 'orchestrator-system-architecture';
    const publishers = spawnable(lead).filter(exists).filter(role => toolsOf(role).includes('Artifact'));
    expect(publishers.sort()).toEqual(['finops-cost-engineer', 'system-architect']);
    expect(toolsOf(lead)).toContain('Artifact');
    expect(toolsOf('finops-cost-engineer')).toContain('mcp__claude_ai_Claude_Docs');
    expect(seesEveryServer(nativeText(lead))).toBe(true);
  });

  it('names no server tool in a lead that has no tools line, the connector and the image tool included', () => {
    for (const lead of leads.filter(role => role !== 'orchestrator-agent-factory')) expect(toolsOf(lead).filter(t => t.startsWith('mcp__')), lead).toEqual([]);
  });
});

describe('the engineering lead passes Stitch on to its front-end role (maintainer decision of 2026-12-22, ADR 0112)', () => {
  it('sees every server and denies none, checks Stitch before a brief that needs it, and has a way on when it is not connected', () => {
    expect(toolsOf('frontend-architect')).toContain('mcp__stitch');
    const lead = nativeText('orchestrator-engineering');
    expect(seesEveryServer(lead)).toBe(true);
    expect(/^disallowedTools: (.*)$/m.exec(lead)![1]).not.toContain('mcp__');
    expect(lead).not.toMatch(/^tools:/m);
    expect(spawnable('orchestrator-engineering')).toContain('frontend-architect');
    const line = lead.split('\n').find(l => l.startsWith('- ') && l.includes('`mcp__stitch`') && l.includes('`frontend-architect`'));
    expect(line).toBeDefined();
    expect(line).toContain('`ToolSearch`');
    expect(line).toMatch(/When it is not listed, .*without it/);
  });
});

describe('the marketing lead reaches the image tool of its creative designer (ADR 0079, ADR 0112)', () => {
  it('sees every server, the image server with its tool among them', () => {
    expect(toolsOf('marketing-creative-designer')).toContain('mcp__image-gen__generate_image');
    for (const lead of ['orchestrator-marketing', 'orchestrator-digital-agency']) expect(seesEveryServer(nativeText(lead)), lead).toBe(true);
  });
});
