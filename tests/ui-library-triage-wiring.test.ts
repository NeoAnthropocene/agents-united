import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/** Plan 055 UI-H, ADR 0102: who opens `ui-library-triage`, and who asks the user. */
const ROOT = path.resolve(import.meta.dirname, '..');
const SKILL = 'ui-library-triage';
const read = (file: string): string => fs.readFileSync(path.join(ROOT, file), 'utf8').replace(/\r\n/g, '\n');
const line = (file: string): string => read(file).split('\n').filter(item => item.includes(`\`${SKILL}\``)).join('\n');

const ARCHITECTS = [
  'registry/agents/subagent-frontend-architect.md', 'registry/hosts/claude/agents/frontend-architect.md', 'registry/hosts/claude/agents/agency-frontend-architect.md',
  'registry/hosts/cline/agents/frontend-architect.yml', 'registry/hosts/antigravity/agents/frontend-architect.md',
];
const LEADS = [
  'registry/agents/orchestrator-engineering.md', 'registry/agents/orchestrator-design.md', 'registry/agents/orchestrator-digital-agency.md',
  'registry/hosts/claude/agents/orchestrator-engineering.md', 'registry/hosts/claude/agents/orchestrator-design.md', 'registry/hosts/claude/agents/orchestrator-digital-agency.md',
  'registry/hosts/antigravity/agents/orchestrator-engineering.md',
];

describe('the roles that choose a UI library', () => {
  it.each(ARCHITECTS)('%s has one row with the card, the yes and what to do without the Skill', file => {
    const row = line(file);
    expect(row.split('\n')).toHaveLength(1);
    expect(row).toMatch(/^\|.*\|$/);
    expect(row).toMatch(/option card/);
    expect(row).toMatch(/nothing is installed or copied before the user's yes/);
    expect(row).toMatch(/not installed here/i);
  });

  it.each(['subagent-ui-designer', 'subagent-design-systems-architect'])('registry/agents/%s.md lists the Skill in its front matter', name => {
    expect(read(`registry/agents/${name}.md`).split('\n---\n')[0]).toMatch(new RegExp(`^  - ${SKILL}$`, 'm'));
  });

  it.each(['ui-designer', 'design-systems-architect'])('the Claude %s returns the card and installs nothing', name => {
    const row = line(`registry/hosts/claude/agents/${name}.md`);
    expect(row).toMatch(/^\|.*\|$/);
    expect(row).toMatch(/return the option card/);
  });
});

describe('the leads', () => {
  it.each(LEADS)('%s names the Skill in the brief, and asks the user itself', file => {
    const text = line(file);
    expect(text).toMatch(/outside UI library/);
    expect(text).toMatch(/load .{0,30}`ui-library-triage`/i);
    expect(text).toMatch(/option card/);
    expect(text).toMatch(/you ask the user|lead asks the user/);
  });
});

describe('the link to the catalogue of outside Skills', () => {
  it('points from the catalogue to this Skill', () => {
    expect(read('registry/skills/external-skill-catalog/references/picking.md')).toContain(`\`${SKILL}\``);
  });
});
