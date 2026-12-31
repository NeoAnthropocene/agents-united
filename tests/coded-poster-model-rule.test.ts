import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';

// ADR 0117: a blind test gave Opus at low effort to one craft, the poster drawn in code.
const agents = path.resolve('registry/hosts/claude/agents');
const read = (name: string): string => fs.readFileSync(path.join(agents, `${name}.md`), 'utf8').replace(/\r\n/g, '\n');
const HEADING = '**A poster drawn in code runs on Opus.**';
const LEADS: ReadonlyArray<readonly [string, string]> = [
  ['orchestrator-digital-agency', 'agency-creative-designer'],
  ['orchestrator-marketing', 'marketing-creative-designer'],
];
const rule = (lead: string): string => read(lead).split('\n').filter((line) => line.includes(HEADING)).join('\n');

describe('the lead starts a coded poster on Opus at low effort (ADR 0117)', () => {
  it.each(LEADS)('%s sets both values on the call for %s', (lead, role) => {
    const text = rule(lead);
    expect(text.split(HEADING)).toHaveLength(2);
    expect(text).toContain(`\`${role}\``);
    expect(text).toContain('`model: opus` and `effort: low`');
    expect(text).toContain('Say so to the user in one line');
  });

  it.each(LEADS)('%s keeps everything else on the role\'s own setting', (lead) => {
    const text = rule(lead);
    expect(text).toContain('film, 3D and music, also when they are written in code');
    expect(text).toContain('If the call offers no `effort` setting, set neither');
    expect(text).toContain('The user can switch this off or ask for Opus elsewhere');
  });

  it('is worded the same in both leads, apart from the role', () => {
    const [agency, marketing] = LEADS.map(([lead, role]) => rule(lead).slice(rule(lead).indexOf(HEADING)).replaceAll(role, 'ROLE'));
    expect(agency).not.toBe('');
    expect(agency).toBe(marketing);
  });

  it.each(['agency-creative-designer', 'marketing-creative-designer', 'agency-motion-designer', 'agency-3d-designer', 'agency-sound-designer'])(
    '%s itself stays on Sonnet at medium effort',
    (role) => {
      const meta = parse(read(role).split('---\n')[1]) as { model?: string; effort?: string };
      expect([meta.model, meta.effort]).toEqual(['sonnet', 'medium']);
    },
  );
});
