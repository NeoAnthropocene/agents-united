// What the audit of the four agency creatives found missing (2026-12-21): a crew line for the 3D designer, the crew
// Workflow in the contracts of Motion and Sound, coded art in the base creative designer.
import fs from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (file: string): string => fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
const contract = (role: string): { skills: string[] } => JSON.parse(read(`registry/core/${role}.contract.json`)) as { skills: string[] };
const CREW = /When the project has a crew sheet \(`media\/crew\.json`\), run the Skill `workflow-creative-production` and take your part from it/;

describe('every creative takes its part from the crew sheet', () => {
  it.each([
    'registry/agents/subagent-marketing-creative-designer.md', 'registry/agents/subagent-motion-designer.md',
    'registry/agents/subagent-sound-designer.md', 'registry/agents/subagent-3d-designer.md',
    'registry/hosts/claude/agents/agency-creative-designer.md', 'registry/hosts/claude/agents/agency-motion-designer.md',
    'registry/hosts/claude/agents/agency-sound-designer.md', 'registry/hosts/claude/agents/agency-3d-designer.md',
  ])('%s', file => { expect(read(file)).toMatch(CREW); });

  it('the 3D designer has the same line in both files, with what an order names and what to do without the Skill', () => {
    const line = (file: string): string => read(file).split('\n').find(text => CREW.test(text)) ?? '';
    const base = line('registry/agents/subagent-3d-designer.md');
    expect(line('registry/hosts/claude/agents/agency-3d-designer.md')).toBe(base);
    // the four words that crew.mjs asks for in an order of the craft "3d"
    for (const word of ['object', 'angle', 'light', 'use']) expect(base).toContain(word);
    expect(base).toMatch(/not installed/);
  });

  it.each(['subagent-motion-designer', 'subagent-sound-designer'])('the contract of %s lists the crew Workflow, as its role file does', role => {
    expect(contract(role).skills).toContain('workflow-creative-production');
    expect(read(`registry/agents/${role}.md`)).toContain('\n  - workflow-creative-production\n');
  });
});

describe('the base creative designer knows coded art', () => {
  const base = read('registry/agents/subagent-marketing-creative-designer.md');
  const line = base.split('\n').find(text => text.includes('`coded-art-production`')) ?? '';

  it('loads the Skill when it is installed, and says what to do without it or without a shell', () => {
    expect(line).toMatch(/When the Skill `coded-art-production` is installed/);
    expect(line).toMatch(/SVG[\s\S]*HTML[\s\S]*shader/);
    expect(line).toMatch(/Without the Skill or a shell/);
    expect(line).toMatch(/never a photograph/);
  });

  it('does not declare it, because the marketing Bundles install the same role without it', () => {
    const frontmatter = base.split(/^---$/m)[1] ?? '';
    expect(frontmatter).not.toContain('coded-art-production');
    expect(read('docs/adr/0094-the-creative-designer-renders-and-looks-at-coded-art.md')).toMatch(/2026-12-21[\s\S]*base/);
  });
});
