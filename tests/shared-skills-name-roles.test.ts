import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/** The digital agency gives its specialists names. A Skill that another team ships too must say the role: that team has nobody of that name. */
const NAMES = /\b(?:Chris|Ava|Kaan|Jamileh|Yavuz|Jale|Selin|Deniz|Emre|Defne|Arda)\b/;
const bundles = (JSON.parse(fs.readFileSync('registry/bundles.json', 'utf8')) as { bundles: Record<string, { skills?: string[]; parentBundle?: string }> }).bundles;
/** The agency itself, its 3D Bundle, which ships the agency's own designer, and `full`, which holds everything. */
const isAgency = (name: string): boolean => ['full', 'digital-agency', 'agency-3d-production'].includes(name) || bundles[name]!.parentBundle === 'digital-agency';
const shared = [...new Set(Object.entries(bundles).filter(([name]) => !isAgency(name)).flatMap(([, bundle]) => bundle.skills ?? []))].filter(name => fs.existsSync(path.join('registry/skills', name))).sort();
/** Old values that a user's file may still hold: the check accepts them and no text recommends them. */
const ACCEPTED_DATA = 'const DEFECT_OWNERS = ';

const filesOf = (dir: string): string[] => fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => (entry.isDirectory() ? filesOf(path.join(dir, entry.name)) : [path.join(dir, entry.name)]));

describe('Skills that several teams ship', () => {
  it('name roles and no persona of the agency', () => {
    expect(shared.length).toBeGreaterThan(100);
    const found = shared.flatMap(skill => filesOf(path.join('registry/skills', skill)))
      .filter(file => /\.(?:md|mjs|js|json|py|txt|html|css|ya?ml)$/.test(file))
      .flatMap(file => fs.readFileSync(file, 'utf8').split(/\r?\n/).map((line, index) => ({ line, at: `${file.replace(/\\/g, '/')}:${index + 1}` })))
      .filter(({ line }) => NAMES.test(line) && !line.startsWith(ACCEPTED_DATA));
    expect(found.map(({ at }) => at)).toEqual([]);
  });

  it('use role words that the agency lead can match to its own people', () => {
    const lead = fs.readFileSync('registry/hosts/claude/agents/orchestrator-digital-agency.md', 'utf8');
    const line = lead.split(/\r?\n/).find(text => text.startsWith('Skills that other teams share name a role'))!;
    for (const pair of ['strategist is Ava', 'copywriter Kaan', 'designer Jamileh', 'editor Yavuz', 'campaign manager Jale', 'SEO specialist Selin', 'developer Deniz', 'tester Emre', 'compliance reviewer Defne', '3D designer Arda']) expect(line, pair).toContain(pair);
  });

  it('put design tokens before the screens that use them, as the design lead does', () => {
    const text = fs.readFileSync('registry/skills/workflow-design-orchestrate/SKILL.md', 'utf8');
    expect(text).toContain('UX Strategy -> Tokens -> Visual Design -> Micro-Interactions');
  });
});
