import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * One pass mark for contrast (decided on 2026-12-22): 4.5:1 for normal text and 3:1 for large text and interface components, which is WCAG 2.1 AA and the
 * project's own rule. 7:1 (AAA) is the goal and never the reason that a deliverable fails. The design lead and the design systems architect asked for 7:1
 * while the roles that measure passed 4.5:1.
 */
const PASS = '4.5:1 for normal text and 3:1 for large text and interface components (WCAG 2.1 AA)';
const GOAL = '7:1 for normal text (AAA) is the goal';
const read = (file: string): string => fs.readFileSync(path.resolve(file), 'utf8').replace(/\r\n/g, '\n');
const FOLDERS = ['registry/agents', 'registry/core', 'registry/hosts/claude/agents', 'registry/hosts/antigravity/agents', 'registry/rules'];
const files = FOLDERS.flatMap(folder => fs.readdirSync(path.resolve(folder)).filter(name => name.endsWith('.md')).map(name => `${folder}/${name}`));

describe('one contrast pass mark for every design role', () => {
  it.each([
    'registry/core/orchestrator-design.core.md',
    'registry/agents/orchestrator-design.md',
    'registry/hosts/claude/agents/orchestrator-design.md',
    'registry/core/subagent-design-systems-architect.core.md',
    'registry/agents/subagent-design-systems-architect.md',
    'registry/hosts/claude/agents/design-systems-architect.md',
  ])('%s names the pass mark and the goal', file => {
    expect(read(file)).toContain(PASS);
    expect(read(file)).toContain(GOAL);
  });

  it('no role or rule asks for 7:1 or for AAA contrast as a minimum', () => {
    const offenders = files.flatMap(file =>
      read(file)
        .split('\n')
        .filter(line => /7:1/.test(line.replaceAll(GOAL, '')) || /(?<!AA\/)AAA/.test(line.replaceAll(GOAL, '')))
        .map(line => `${file}: ${line.slice(0, 160)}`),
    );
    expect(offenders).toEqual([]);
  });

  it('agrees with the accessibility rule that every project gets', () => {
    expect(read('registry/rules/quality-aesthetics-accessibility.md')).toContain('4.5:1 for normal text and 3:1 for large text and interactive components');
  });
});
