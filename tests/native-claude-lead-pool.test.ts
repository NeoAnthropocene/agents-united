import fs from 'node:fs';
import yaml from 'yaml';
import { describe, expect, it } from 'vitest';
import { nativeText, NATIVE_AGENTS_DIR, NATIVE_ROLES } from './helpers/native-roles.js';

/**
 * Sitting T (2026-10-12, Claude Code 2.1.296): the digital-agency lead could never find the image server's tool, however often the maintainer restarted. Its `tools` is an allowlist,
 * the session's tool pool was cut to it (the session had five servers connected, three of them outside the allowlist, and the pool held tools of two), and Jamileh, a teammate with
 * `mcp__image-gen__generate_image` in her own `tools`, searched the same pool and found nothing. The host says why: "Subagents inherit the built-in tools and MCP tools available in
 * the main conversation" (host-library/claude/pages/agent/sub-agents.md, "Available tools"), and a subagent's `tools` is resolved against that pool, so a role cannot hold an MCP
 * tool that the coordinator which spawns it does not hold. The image route was written (S19) and tested only with Jamileh as the main agent, where her own allowlist is the pool.
 * This suite pins the rule for every coordinator: each MCP tool a role it may spawn holds is covered by the coordinator's own `tools`.
 */

const frontmatter = (role: string): Record<string, any> => yaml.parse(/^---\n([\s\S]*?)\n---\n/.exec(nativeText(role))![1]!);
const split = (list: string): string[] => list.split(/,\s*(?![^()]*\))/).map(t => t.trim()).filter(Boolean);
const toolsOf = (role: string): string[] => split(String(frontmatter(role).tools));
const spawnable = (role: string): string[] => {
  const entry = toolsOf(role).find(t => t.startsWith('Agent('));
  return entry ? entry.slice('Agent('.length, -1).split(',').map(r => r.trim()).filter(Boolean) : [];
};
const exists = (role: string): boolean => fs.existsSync(`${NATIVE_AGENTS_DIR}/${role}.md`);
/**
 * Gaps that exist and are NOT closed, so that the suite states them instead of hiding them: closing one widens a coordinator, which is the maintainer's call. None is open.
 * The one found on 2026-10-12 (`frontend-architect` holds `mcp__stitch`, `orchestrator-engineering` did not) was closed by the maintainer's decision of 2026-12-22: the engineering lead holds Stitch.
 */
const KNOWN_GAPS: Record<string, string[]> = {};
/** A coordinator's entry covers a role's entry when it is the same, or it names the whole server (`mcp__github` covers `mcp__github__search_code`). */
const covers = (held: string[], wanted: string): boolean => held.some(h => h === wanted || wanted.startsWith(`${h}__`));

describe('the pool of a coordinator: a teammate gets the MCP tools of the main conversation', () => {
  for (const lead of ['orchestrator-business', 'orchestrator-design', 'orchestrator-digital-agency', 'orchestrator-engineering', 'orchestrator-marketing', 'orchestrator-research', 'orchestrator-system-architecture']) {
    it(`${lead} holds every MCP tool that a role it may spawn holds`, () => {
      const roles = spawnable(lead).filter(exists);
      expect(roles.length, `the roles ${lead} may spawn that have a native file`).toBeGreaterThan(2);
      const held = toolsOf(lead).filter(t => t.startsWith('mcp__'));
      const missing: string[] = [];
      for (const role of roles) {
        for (const tool of toolsOf(role).filter(t => t.startsWith('mcp__'))) if (!covers(held, tool)) missing.push(`${role}: ${tool}`);
      }
      expect(missing, `MCP tools that a spawned role holds and ${lead} does not, so that the role never gets them`).toEqual(KNOWN_GAPS[lead] ?? []);
    });
  }

  // Every native lead, derived so that none can be forgotten: a role named orchestrator-* whose tools line has an Agent(...) list.
  const leads = NATIVE_ROLES.map(entry => entry.role).filter(role => role.startsWith('orchestrator-') && spawnable(role).length > 0);

  it('derives the leads from the roster, none of them missing', () => {
    expect(leads).toEqual(expect.arrayContaining(['orchestrator-business', 'orchestrator-design', 'orchestrator-digital-agency', 'orchestrator-engineering', 'orchestrator-marketing', 'orchestrator-research', 'orchestrator-system-architecture']));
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
    expect(toolsOf(lead)).toContain('mcp__claude_ai_Claude_Docs');
  });

  it.each(leads)('%s holds the Claude Docs connector exactly when a role it may spawn does (the other direction of the pool rule, ADR 0078)', lead => {
    const connector = 'mcp__claude_ai_Claude_Docs';
    const holders = spawnable(lead).filter(exists).filter(role => toolsOf(role).includes(connector));
    expect(toolsOf(lead).includes(connector), `${lead} may spawn ${holders.join(', ') || 'no role that holds the connector'}`).toBe(holders.length > 0);
  });

  it('names the image tool in the lead, and as the one tool and not the server', () => {
    const held = toolsOf('orchestrator-digital-agency');
    expect(held).toContain('mcp__image-gen__generate_image');
    expect(held).not.toContain('mcp__image-gen');
  });
});

describe('the engineering lead holds Stitch for its front-end role (maintainer decision of 2026-12-22)', () => {
  it('holds the whole server, checks it before a brief that needs it, and has a way on when it is not connected', () => {
    expect(toolsOf('frontend-architect')).toContain('mcp__stitch');
    expect(toolsOf('orchestrator-engineering')).toContain('mcp__stitch');
    const line = nativeText('orchestrator-engineering').split('\n').find(l => l.startsWith('- You hold `mcp__stitch`'));
    expect(line).toBeDefined();
    expect(line).toContain('`frontend-architect`');
    expect(line).toContain('`ToolSearch`');
    expect(line).toMatch(/When it is not listed, .*without it/);
  });
});

describe('the marketing lead holds the image tool of its creative designer (ADR 0079)', () => {
  it('holds the one tool and not the server, because the marketing creative designer holds it and a teammate gets the tools of the main conversation', () => {
    expect(toolsOf('marketing-creative-designer')).toContain('mcp__image-gen__generate_image');
    const held = toolsOf('orchestrator-marketing');
    expect(held).toContain('mcp__image-gen__generate_image');
    expect(held).not.toContain('mcp__image-gen');
    expect(held.filter(t => t.includes('image-gen'))).toEqual(['mcp__image-gen__generate_image']);
  });
});
