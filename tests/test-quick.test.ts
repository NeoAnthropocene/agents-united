import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
// @ts-ignore
import { nameOf, parseArgs, selectSlow, TOO_COMMON, vitestArgs } from '../scripts/test-quick.mjs';

/** ADR 0139: `npm run test:quick` leaves out the slow test files that do not seem to touch the change. */

const slow = ['tests/alpha-skill.test.ts', 'tests/installer.test.ts', 'tests/other.test.ts'];
const texts: Record<string, string> = {
  'tests/alpha-skill.test.ts': "read('registry/skills/alpha-skill/SKILL.md')",
  'tests/installer.test.ts': "import { install } from '../src/core/install-engine.js';",
  'tests/other.test.ts': "read('registry/bundles.json')",
};
const pick = (changed: string[]): string[] => selectSlow(slow, changed, (file: string) => texts[file]).run;

describe('the name of a changed file', () => {
  it.each([
    ['registry/skills/alpha-skill/references/a.md', 'a.md'],
    ['registry\\skills\\alpha-skill\\SKILL.md', 'alpha-skill'],
    ['src/core/install-engine.ts', 'core/install-engine'],
    ['src/cli.ts', 'src/cli'],
    ['registry/bundles.json', 'bundles.json'],
  ])('%s', (file, name) => {
    expect(nameOf(file)).toBe(name);
  });
});

describe('which slow test files run', () => {
  it('picks the slow test that names a changed Skill', () => {
    expect(pick(['registry/skills/alpha-skill/SKILL.md'])).toEqual(['tests/alpha-skill.test.ts']);
  });

  it('picks the slow test that imports a changed source file', () => {
    expect(pick(['src/core/install-engine.ts'])).toEqual(['tests/installer.test.ts']);
  });

  it('picks none for an unrelated change and for no change', () => {
    expect(pick(['docs/unrelated-page.md'])).toEqual([]);
    expect(pick([])).toEqual([]);
  });

  it('matches whole names only', () => {
    expect(pick(['registry/skills/skill/SKILL.md'])).toEqual([]);
    expect(pick(['docs/old/json'])).toEqual([]);
  });

  it('does not choose by a name that many slow files hold, and says which', () => {
    const many = Array.from({ length: TOO_COMMON + 1 }, (_, i) => `tests/many-${i}.test.ts`);
    const read = (): string => "read('package.json')";
    expect(selectSlow(many, ['package.json', many[2]], read)).toEqual({ run: [many[2]], common: ['package.json'] });
    expect(selectSlow(many.slice(1), ['package.json'], read)).toEqual({ run: many.slice(1), common: [] });
  });

  it('picks a changed slow test itself', () => {
    expect(pick(['tests/other.test.ts'])).toEqual(['tests/other.test.ts']);
  });

  it('does not fail on a deleted file, changed or slow', () => {
    expect(pick(['src/core/gone-module.ts', 'tests/gone.test.ts'])).toEqual([]);
    const read = (file: string): string => fs.readFileSync(path.resolve(file), 'utf8');
    expect(selectSlow(['tests/gone.test.ts'], ['src/core/gone-module.ts'], read).run).toEqual([]);
  });
});

describe('arguments', () => {
  it('takes --base and hands what follows -- to Vitest', () => {
    expect(parseArgs([])).toEqual({ base: 'origin/dev', rest: [] });
    expect(parseArgs(['--base', 'main', '--', '--maxWorkers=2'])).toEqual({ base: 'main', rest: ['--maxWorkers=2'] });
  });

  it.each([[['--base']], [['--bass', 'main']]])('refuses %j', argv => {
    expect(() => parseArgs(argv)).toThrow();
  });

  it('excludes only the left-out files, and a value given by hand replaces the default', () => {
    const { scripts } = JSON.parse(fs.readFileSync(path.resolve('package.json'), 'utf8'));
    expect(scripts['test:quick']).toBe('node scripts/test-quick.mjs');
    expect(scripts['pretest:quick']).toBe('npm run build');
    expect(vitestArgs(['tests/other.test.ts'], [])).toEqual(
      ['run', '--testTimeout=120000', '--hookTimeout=120000', '--maxWorkers=50%', '--exclude', 'tests/other.test.ts']);
    expect(vitestArgs([], ['--maxWorkers=2'])).toEqual(['run', '--testTimeout=120000', '--hookTimeout=120000', '--maxWorkers=2']);
  });
});
