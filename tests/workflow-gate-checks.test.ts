import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

/**
 * A phase gate has to name something that really checks its criterion.
 *
 * `npx agents-universe doctor` checks the install: files, agent definitions, guards, the Claude Code
 * version and MCP servers. It does not read a report, a plan, a sitemap or an endpoint. Twenty-three
 * workflow Skills named it for such things, so a model could run it, see 0 errors and go on.
 */
const registry = path.resolve(process.cwd(), 'registry');
const read = (relative: string): string =>
  fs.readFileSync(path.join(registry, relative), 'utf8').replace(/\r\n/g, '\n');

interface Gate {
  skill: string;
  transition: string;
  check: string;
  criterion: string;
}

const gates = (): Gate[] =>
  fs
    .readdirSync(path.join(registry, 'skills'))
    .filter((skill) => fs.existsSync(path.join(registry, 'skills', skill, 'SKILL.md')))
    .flatMap((skill) =>
      read(`skills/${skill}/SKILL.md`)
        .split('\n')
        .filter((line) => line.startsWith('| Phase'))
        .map((line) => {
          const cells = line.split('|').map((cell) => cell.trim());
          return { skill, transition: cells[1], check: cells[3], criterion: cells[4] };
        }),
    );

describe('a phase gate names a check that really checks it', () => {
  const doctorGates = gates().filter(({ check }) => check.includes('agents-universe doctor'));

  it('still finds the gates where doctor does check the thing', () => {
    expect(doctorGates.length).toBeGreaterThan(40);
  });

  it('uses doctor only for the health of the install', () => {
    const wrong = doctorGates
      .filter(({ criterion }) => criterion !== 'Doctor health check succeeds with 0 errors')
      .map(({ skill, transition, criterion }) => `${skill}: ${transition}: ${criterion}`);
    expect(wrong).toEqual([]);
  });

  it('does not call a check automated in the flowchart when the gate is a reading', () => {
    const wrong = gates()
      .filter(({ transition, check }) => transition === 'Phase 2 -> Phase 3' && check.startsWith('Read '))
      .filter(({ skill }) => read(`skills/${skill}/SKILL.md`).includes('Automated Checks Pass?'))
      .map(({ skill }) => skill);
    expect(wrong).toEqual([]);
  });
});

describe('work is divided into vertical slices, in the same words wherever a lead reads it', () => {
  const RULE = 'modular vertical slices';
  const PLACES = [
    'core/orchestrator-engineering.core.md',
    'agents/orchestrator-engineering.md',
    'hosts/claude/agents/orchestrator-engineering.md',
    'hosts/codex/skills/software-engineering-lead/SKILL.md',
    'hosts/antigravity/agents/orchestrator-engineering.md',
    'skills/to-tickets/SKILL.md',
    'skills/workflow-spec/SKILL.md',
  ];

  for (const place of PLACES) {
    it(`${place} says "${RULE}"`, () => {
      expect(read(place)).toContain(RULE);
    });
  }

  it('to-tickets no longer orders the work by layer', () => {
    const text = read('skills/to-tickets/SKILL.md');
    expect(text).not.toMatch(/Foundation\s*->|Core Logic\s*->/);
    expect(text).toContain('Do not make one ticket for each layer.');
  });
});
