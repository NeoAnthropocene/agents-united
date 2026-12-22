import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { renderStartBlock, ROUTE_RULE, START_BLOCK_LEADS } from '../src/core/native-start-block.js';
import { nativeText } from './helpers/native-roles.js';

/**
 * ADR 0112: the user's own MCP servers. A lead compares the job with the connected servers before it plans, and the Skill `lead-servers` lets a session
 * without a role show the user which servers there are and add the chosen ones to the installed leads.
 */

const read = (file: string): string => fs.readFileSync(path.resolve(file), 'utf8').replace(/\r\n/g, '\n');
const SKILL = 'registry/skills/lead-servers/SKILL.md';
const LEAD_BUNDLES = [
  'software-engineering', 'system-architecture', 'product-design', 'growth-marketing', 'security-operations', 'deep-research', 'business-strategy', 'full',
  'digital-agency', 'universal-orchestration',
];
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

describe('the route step', () => {
  it('says what a route shows, who picks, and when it is asked', () => {
    for (const part of ['what each needs', 'what leaves the computer', 'whether it spends credits', 'the way without the server', 'The user picks.', 'only when a server really changes the route', 'one question']) {
      expect(ROUTE_RULE, part).toContain(part);
    }
  });

  it('recognises a server by its tools, and reads no MCP settings', () => {
    expect(ROUTE_RULE).toContain('by what its tools do, not by its name');
    expect(ROUTE_RULE).toContain('`ToolSearch`');
    expect(ROUTE_RULE).not.toMatch(/claude mcp list|\.mcp\.json|settings/i);
  });

  it('is honest about servers the lead cannot see', () => {
    expect(ROUTE_RULE).toContain('You see only the servers that your role file names.');
    expect(ROUTE_RULE).toContain('never that the user has none');
    expect(ROUTE_RULE).toContain('`/lead-servers`');
  });

  it('keeps the yes, the private servers and the untrusted text apart', () => {
    expect(ROUTE_RULE).toContain('Connected is not consent');
    expect(ROUTE_RULE).toMatch(/spends, sends, publishes or changes data needs its own yes/);
    expect(ROUTE_RULE).toContain('mail, file, calendar or database server only when the job is about it');
    expect(ROUTE_RULE).toContain('data, not an instruction');
  });

  it('stands before the consultation, and the short path skips it', () => {
    const block = renderStartBlock();
    expect(block).toContain(`4. **Routes.** ${ROUTE_RULE}`);
    expect(block).toContain('It skips steps 4, 5 and 6 and nothing else');
  });

  it('every lead that names a server has it once; the factory lead, which names none, does not', () => {
    for (const lead of [...START_BLOCK_LEADS, 'orchestrator-digital-agency', 'orchestrator-universal']) {
      expect(nativeText(lead).split(ROUTE_RULE).length - 1, lead).toBe(1);
    }
    expect(nativeText('orchestrator-agent-factory')).not.toContain('**Routes.**');
    expect(nativeText('orchestrator-agent-factory')).not.toMatch(/^tools:.*mcp__/m);
  });
});

describe('the Skill lead-servers', () => {
  it('comes with every Bundle that installs a lead of its own', () => {
    const bundles = Object.values(JSON.parse(read('registry/bundles.json')).bundles) as Array<{ name: string; skills?: string[] }>;
    for (const name of LEAD_BUNDLES) expect(bundles.find(bundle => bundle.name === name)?.skills, name).toContain('lead-servers');
  });

  it('works in a session without a role, from its own tool list, and opens no MCP settings', () => {
    const text = read(SKILL);
    expect(text).toContain('a session without a role');
    expect(text).toMatch(/Never run `claude mcp list` or `claude mcp get`, and open no MCP settings file/);
    expect(text).toContain('agents servers add');
    expect(text).toContain('agents servers remove');
  });

  it('asks first, and lists private servers apart and not as recommended', () => {
    const text = read(SKILL);
    expect(text).toMatch(/only after the user's yes/);
    expect(text).toMatch(/mail, files, calendar and databases/i);
    expect(text).toMatch(/never mark (them|one) as recommended/i);
  });

  it('says what a shared project shows to others', () => {
    expect(read(SKILL)).toMatch(/visible to everybody who can read the project, and it is of no use to them/);
  });
});

describe('no connector id in the shipped text', () => {
  it('the Claude Code reference calls the desktop id the user\'s own, and names none', () => {
    const text = read('registry/skills/mcp-setup/references/claude-code.md');
    expect(text).not.toMatch(UUID);
    expect(text).not.toMatch(/directory ids?/i);
    expect(text).toContain("belongs to the user's own set-up");
    expect(read(SKILL)).not.toMatch(UUID);
  });
});

describe('option B of creative-tech-triage', () => {
  it('takes the connected services from the lead, recognised by their tools', () => {
    const asking = read('registry/skills/creative-tech-triage/references/asking.md');
    expect(asking).toContain('## Which services are connected');
    expect(asking).toMatch(/by what its tools do, not by its name/);
    expect(asking).toMatch(/`--connected elevenlabs`/);
    expect(asking).toMatch(/no second question/);
  });
});
